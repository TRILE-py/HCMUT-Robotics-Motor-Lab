/* Dependency-free scene renderer and simplified six-axis forward kinematics. */
(function(global){
const rad=Math.PI/180, add=(a,b)=>a.map((v,i)=>v+b[i]), mul=(a,s)=>a.map(v=>v*s), sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>mul(a,1/(Math.hypot(...a)||1));
const rot=(p,axis,t)=>{let c=Math.cos(t),s=Math.sin(t);return axis===0?[p[0],p[1]*c-p[2]*s,p[1]*s+p[2]*c]:axis===1?[p[0]*c+p[2]*s,p[1],-p[0]*s+p[2]*c]:[p[0]*c-p[1]*s,p[0]*s+p[1]*c,p[2]]};
const armLengths = Object.freeze([.35,.94,.77,.22,.19,.16]);
// FK dùng góc khớp (độ), vị trí đế và chiều dài khâu để trả các điểm, basis và tip trong hệ tọa độ ô robot.
// Hệ trục tích lũy theo từng khớp; IK, truyền động và renderer cùng sử dụng kết quả này.
function kinematics(robot) {
  let basis = [[1,0,0],[0,1,0],[0,0,1]];
  let p = [robot.x,robot.y,.85];
  const points = [p], frames = [];
  const axes = [2,1,1,0,1,2];
  for (let i = 0; i < axes.length; i++) {
    const parent = basis;
    basis = parent.map((_, j) => {
      const local = rot(parent.map((_, k) => Number(j === k)), axes[i], robot.q[i] * rad);
      return local.reduce((world, value, k) => add(world, mul(parent[k], value)), [0,0,0]);
    });
    // The final wrist offset leads to the flange, where J6 spins the tool.
    const linkBasis = i === 5 ? parent : basis;
    const direction = i < 2 || i === 5 ? 2 : 0;
    p = add(p, mul(linkBasis[direction], armLengths[i] * (i === 5 ? -1 : 1)));
    points.push(p);
    frames.push(linkBasis);
  }
  return { points, frames, basis, tip: p };
}
global.labArmLengths = armLengths;
class LabScene{
constructor(canvas,state){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.state=state;this.yaw=-.7;this.pitch=.40;this.zoom=1;this.faces=[];this.drag=null;canvas.addEventListener('pointerdown',e=>{this.drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(!this.drag)return;this.yaw+=(e.clientX-this.drag[0])*.008;this.pitch=Math.max(.08,Math.min(1.5,this.pitch+(e.clientY-this.drag[1])*.006));this.drag=[e.clientX,e.clientY]});canvas.addEventListener('pointerup',()=>this.drag=null);canvas.addEventListener('pointercancel',()=>this.drag=null);canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom=Math.max(.65,Math.min(1.8,this.zoom-e.deltaY*.001))},{passive:false});new ResizeObserver(()=>this.resize()).observe(canvas);this.resize()}
resize(){const r=this.canvas.getBoundingClientRect();this.w=r.width;this.h=r.height;this.canvas.width=r.width*devicePixelRatio;this.canvas.height=r.height*devicePixelRatio;this.ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0)}
project(p){let x=p[0],y=p[1],z=p[2]-1.35,c=Math.cos(this.yaw),s=Math.sin(this.yaw),a=x*c-y*s,b=x*s+y*c;return [this.w*.49+a*this.scale,this.h*.53+(b*Math.sin(this.pitch)-z*Math.cos(this.pitch))*this.scale,b*Math.cos(this.pitch)+z*Math.sin(this.pitch)]}
face(points,color){const p=points.map(v=>this.project(v));this.faces.push({p,color,depth:p.reduce((s,v)=>s+v[2],0)/p.length})}
box(x,y,z,w,d,h,color){let v=[[x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z],[x-w/2,y-d/2,z+h],[x+w/2,y-d/2,z+h],[x+w/2,y+d/2,z+h],[x-w/2,y+d/2,z+h]];[[0,1,2,3],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0],[4,7,6,5]].forEach((f,i)=>this.face(f.map(j=>v[j]),this.shade(color,[.65,.78,.88,.70,.85,1.12][i])))}
shade(hex,k){if(!hex.startsWith('#')||hex.length!==7)return hex;let n=parseInt(hex.slice(1),16);return '#'+[n>>16,(n>>8)&255,n&255].map(v=>Math.min(255,Math.round(v*k)).toString(16).padStart(2,'0')).join('')}
tube(a,b,r,color,r2=r){let n=norm(sub(b,a)),u=norm(cross(n,Math.abs(n[2])>.9?[1,0,0]:[0,0,1])),v=cross(n,u),aa=[],bb=[];for(let i=0;i<12;i++){let t=i/12*Math.PI*2,d=add(mul(u,Math.cos(t)),mul(v,Math.sin(t)));aa.push(add(a,mul(d,r)));bb.push(add(b,mul(d,r2)))}for(let i=0;i<12;i++){let j=(i+1)%12;this.face([aa[i],aa[j],bb[j],bb[i]],this.shade(color,.72+.25*Math.sin(i/12*Math.PI*2)))}this.face(aa,color);this.face(bb,this.shade(color,1.16))}
render(time){this.scale=Math.min(this.w/6.7,this.h/4.6)*this.zoom;this.faces=[];const s=this.state;this.box(0,0,-.12,7.5,5.7,.1,'#dfe5ed');for(let x=-3.5;x<=3.5;x+=.5)this.box(x,0,-.012,.008,5.5,.004,'#ccd6e2');for(let y=-2.5;y<=2.5;y+=.5)this.box(0,y,-.012,7,.008,.004,'#ccd6e2');
// Machine cabinet, conveyor and aluminum enclosure.
this.box(0,0,.03,4.3,2.5,.55,'#e9edf3');this.box(0,-1.257,.14,3.95,.012,.33,'#d0d9e5');this.box(0,0,.58,4.5,2.65,.07,'#adb9c7');for(let x of [-1.85,1.85])for(let y of [-1,1])this.box(x,y,0,.14,.14,.1,'#344359');
for(let x of [-2.17,2.17])for(let y of [-1.3,1.3]){this.box(x,y,.65,.055,.055,2.45,'#b4c2d0');this.box(x-.025,y-.03,.65,.014,.012,2.45,'#eef3f8')}
for(let z of [.7,3.1]){for(let y of [-1.3,1.3])this.box(0,y,z,4.4,.06,.06,'#bcc8d4');for(let x of [-2.17,2.17])this.box(x,0,z,.06,2.6,.06,'#a8b8c8')}
for(let x of [-.65,.65]){this.box(x,0,.68,.09,.7,.45,'#b7c3d0');this.box(x,0,1.1,.15,.8,.07,'#d4dce5')}
this.box(0,0,1.15,3.55,.63,.13,'#66788d');this.box(0,0,1.28,3.4,.52,.025,'#273b4c');for(let y of [-.35,.35])this.box(0,y,1.29,3.6,.055,.075,'#c5d0db');for(let x=-1.7;x<1.7;x+=.16){let u=x+(s.conveyor?(time*.00045*s.speed)% .16:0);this.box(u,0,1.307,.015,.48,.003,'#415767')}
this.box(.22,-.43,1.28,.1,.1,.18,'#283c52');this.box(.22,-.485,1.35,.045,.02,.04,s.sensor?'#e74547':'#7396b4');
s.robots.forEach((r,index)=>{let color=index?'#267eaf':'#1760d4';this.box(r.x,r.y,.65,.67,.64,.12,'#a6b7ca');this.tube([r.x,r.y,.77],[r.x,r.y,1.03],.25,color);const k=kinematics(r);k.points.forEach((p,i)=>{if(i<6){this.tube(p,k.points[i+1],[.21,.19,.145,.105,.085,.065][i],color,[.18,.14,.11,.08,.06,.05][i]);this.tube(add(p,[0,-.09,0]),add(p,[0,.09,0]),[.21,.18,.14,.10,.08,.06][i],color)}});let tip=k.tip;this.tube(tip,add(tip,[0,0,-.12]),.065,'#384b63');let gap=r.grip?.045:.11;for(let dx of [-gap,gap])this.box(tip[0]+dx,tip[1],tip[2]-.23,.035,.08,.13,'#5c6c7f');if(r.held)this.box(tip[0],tip[1],tip[2]-.28,.20,.20,.16,'#e9a345')});
for(let part of s.parts)this.box(part.x,part.y,1.33,.21,.21,.16,'#efa749');for(let i=0;i<s.placed;i++)this.box(1.55+(i%3)*.18,.65+Math.floor((i%9)/3)*.18,.7,.15,.15,.14,'#e9a345');this.box(1.73,.85,.67,.72,.7,.025,'#7b92aa');
// Front glass and hinged access door.
this.box(-.55,-1.31,.72,.045,.05,2.35,'#b6c5d3');this.box(.55,-1.31,.72,.045,.05,2.35,'#b6c5d3');if(s.door){this.box(0,-1.8,.73,.055,1.05,2.34,'#c6d4df')}else{this.box(0,-1.31,.73,1.1,.012,2.32,'rgba(193,220,242,.055)');this.box(.4,-1.36,1.65,.045,.06,.28,'#27384c')}
// HMI cabinet and programming station.
this.box(2.72,.05,1.22,.6,.3,1.05,'#d8e1eb');this.box(2.72,-.115,1.59,.39,.025,.31,'#263b51');this.box(2.72,-.133,1.62,.32,.008,.24,'#a5d5d6');for(let j=0;j<3;j++)this.box(2.65,-.14,1.65+j*.06,.12,.008,.025,j===0?'#3bb6a2':'#6ca3c1');this.tube([2.73,.05,2.27],[2.73,.05,2.45],.04,'#8094aa');this.box(2.73,.05,2.43,.09,.09,.1,s.estop?'#e64f50':'#32b88d');this.box(2.95,-.14,1.93,.065,.035,.065,'#df4d4e');
this.box(-.2,-2.2,.02,2.1,.76,.07,'#d4dce6');for(let x of [-1.1,.7])for(let y of [-2.48,-1.93])this.box(x,y,.05,.055,.055,.65,'#879bad');this.box(-.2,-2.2,.7,2.2,.88,.07,'#d8bfa0');this.box(-.2,-2.09,.77,.15,.15,.19,'#51657e');this.box(-.2,-2.1,.95,.93,.065,.59,'#273b53');this.box(-.2,-2.137,1,.82,.008,.47,'#13334f');for(let j=0;j<7;j++)this.box(-.37+j%2*.12,-2.144,1.38-j*.045,.32+(j%3)*.09,.006,.014,j%3?'#72b6cd':'#5694d4');this.box(-.2,-2.4,.78,.67,.18,.025,'#4b6079');
this.faces.sort((a,b)=>b.depth-a.depth);let ctx=this.ctx;ctx.clearRect(0,0,this.w,this.h);let bg=ctx.createLinearGradient(0,0,0,this.h);bg.addColorStop(0,'#edf2f7');bg.addColorStop(1,'#dce5ef');ctx.fillStyle=bg;ctx.fillRect(0,0,this.w,this.h);for(let f of this.faces){ctx.beginPath();f.p.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fillStyle=f.color;ctx.fill();if(!f.color.startsWith('rgba')){ctx.strokeStyle='rgba(38,62,91,.065)';ctx.lineWidth=.45;ctx.stroke()}}
this.label([-1.3,.72,2.35],'ROBOT A');this.label([1.25,.7,2.35],'ROBOT B');this.label([2.72,0,2.6],'HMI');}
label(p,text){let xy=this.project(p),c=this.ctx;c.font='8px monospace';let w=c.measureText(text).width;c.fillStyle='#ffffffd9';c.fillRect(xy[0]-w/2-7,xy[1]-10,w+14,18);c.fillStyle='#5c7390';c.fillText(text,xy[0]-w/2,xy[1]+2)}
}
global.LabScene=LabScene;global.kinematics=kinematics;
const labTool = Object.freeze({ faceOffset: .18, partHeight: .23, beltSurface: 1.343, traySurface: .745, tableSurface: .825 });
global.labTool = labTool;
global.labPartSizes = Object.freeze([Object.freeze([.19,.14]), Object.freeze([.27,.13])]);
global.labPartTcpZ = surface => surface + labTool.partHeight + labTool.faceOffset;
global.labPartSlot = (x,y,slot) => {
  // The tray shows two columns and two levels while production totals keep accumulating.
  const position = slot % 4;
  return {
    x:x+(position%2 ? .15 : -.15),
    y,
    z:labTool.traySurface+Math.floor(position/2)*labTool.partHeight
  };
};
})(globalThis);

//Tính vị trí và hướng đầu robot khi đã biết góc quay của 6 khớp (động học thuận – FK).