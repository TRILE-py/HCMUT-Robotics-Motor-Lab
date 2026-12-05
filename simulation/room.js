import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { LAB_LAYOUT, buildReferenceRoom, stool, cable } from './reference-room.js';
import { buildMotorCell, updateMotorCell, renderMotors } from './motor-scene.js';
import { motorRoute, stationCode, motorLabels, sorter } from '../production/motors.js';
import { exportCabinet, parcelRoute, parcelSurfaceColors, rejectPitch, rejectTrayCount } from '../production/parcels.js?build=7';

// World coordinates use Z up, matching the robot's forward kinematics.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

export class ThreeLabScene {
  constructor(canvas,state){
    this.canvas=canvas;this.states=state;this.cells=[];this.selectedStation=null;this.hoveredStation=null;this.robotModels=[];this.belts=[];this.materials=new Map();this.view='overview';this.keys=new Set();
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#dbe6ed');this.scene.fog=new THREE.Fog('#dbe6ed',28,65);
    this.camera=new THREE.PerspectiveCamera(47,1,.08,100);this.camera.up.set(0,0,1);
    try{this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});}catch(e){
      document.getElementById('sceneNotice').textContent='Không khởi tạo được WebGL. Hãy bật tăng tốc đồ họa trong trình duyệt.';throw e;
    }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.2;
    this.controls=new OrbitControls(this.camera,canvas);this.controls.enableDamping=true;this.controls.dampingFactor=.08;this.controls.minDistance=2;this.controls.maxDistance=34;this.controls.maxPolarAngle=Math.PI*.49;this.controls.target.set(0,1,1);
    this.scene.add(new THREE.HemisphereLight('#e4f3ff','#75849a',2.4));
    let sun=new THREE.DirectionalLight('#ffedda',3.1);sun.position.set(-7,-4,14);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.5,far:40});sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;this.scene.add(sun);
    let fill=new THREE.DirectionalLight('#92c8ff',1.1);fill.position.set(9,6,8);this.scene.add(fill);
    this.buildRoom();this.buildStations();
    this.setView('overview',true);this.resize();new ResizeObserver(()=>this.resize()).observe(canvas);
    canvas.tabIndex=0;canvas.addEventListener('pointerdown',()=>canvas.focus({preventScroll:true}));
    canvas.addEventListener('keydown',e=>{if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(e.key.toLowerCase())){e.preventDefault();this.keys.add(e.key.toLowerCase())}});canvas.addEventListener('keyup',e=>this.keys.delete(e.key.toLowerCase()));canvas.addEventListener('blur',()=>this.keys.clear());
    this.ray=new THREE.Raycaster();
    canvas.addEventListener('pointerdown',e=>{this.pointerStart={x:e.clientX,y:e.clientY,button:e.button};this.destination=null});
    canvas.addEventListener('pointerup',e=>{let start=this.pointerStart;this.pointerStart=null;if(start&&start.button===0&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<6){let device=this.pickStation(e);if(device)this.onStationSelect?.(device.station,device.robot,device.component)}});
    canvas.addEventListener('pointercancel',()=>this.pointerStart=null);
    canvas.addEventListener('pointermove',e=>{if(e.buttons)return;let time=performance.now();if(time-(this.hoverTime||0)<70)return;this.hoverTime=time;let device=this.pickStation(e);this.hoveredStation=device?.station??null;canvas.style.cursor=device?'pointer':'grab';let label=document.getElementById('hoverLabel');label.hidden=!device;if(device){let rect=canvas.getBoundingClientRect();label.textContent=`Trạm ${stationCode(device.station)} · ${device.robot!==undefined?'Robot':device.component==='pendant'?'Teach Pendant':device.component==='camera'?'Camera':device.component==='controller'?'Machine Controller':'Mở trạm thực hành'}`;label.style.left=Math.max(10,Math.min(rect.width-230,e.clientX-rect.left+16))+'px';label.style.top=Math.max(12,Math.min(rect.height-150,e.clientY-rect.top-55))+'px'}});
    canvas.addEventListener('pointerleave',()=>{this.hoveredStation=null;document.getElementById('hoverLabel').hidden=true});
    document.getElementById('sceneNotice').textContent='Bấm máy để lập trình · Kéo để xoay · Cuộn để thu phóng · WASD để dịch';
  }
  isVisible(object){while(object){if(!object.visible)return false;object=object.parent}return true}
  pickStation(event){let rect=this.canvas.getBoundingClientRect();this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);this.ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),this.camera);let hit=this.ray.intersectObjects(this.scene.children,true).find(h=>h.object.isMesh&&this.isVisible(h.object)&&!h.object.userData.ignorePicking&&!(h.object.material.transparent&&h.object.material.opacity<.2));return hit?.object.userData.station!==undefined?hit.object.userData:null}
  setMotorDebug(enabled){
    if(enabled&&!this.motorDebug){
      this.motorDebug=this.robotModels.map(model=>{
        const cell=this.cells[model.id],root=new THREE.Group(),axes=new THREE.AxesHelper(.22);
        cell.group.add(root);model.head.add(axes);
        const base=new THREE.AxesHelper(.30);
        base.position.set(model.robot.x,model.robot.y,.85);
        root.add(base);
        const bounds=new THREE.Box3(V(-2.05,-1.15,.69),V(2.05,1.15,2.84));
        root.add(new THREE.Box3Helper(bounds,'#77becc'));
        const belt=new THREE.Box3(V(-1.775,-.30,1.135),V(1.775,.30,1.378));
        root.add(new THREE.Box3Helper(belt,'#ffc46e'));
        const target=new THREE.AxesHelper(.16);
        root.add(target);
        const guide=new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([V(),V()]),
          new THREE.LineBasicMaterial({color:'#60edb6'})
        );
        root.add(guide);
        if(model.id===motorRoute[3]){
          const route=new THREE.Line(new THREE.BufferGeometry().setFromPoints([
            V(sorter.okX,0,sorter.z),V(sorter.x,0,sorter.z),
            V(sorter.x,sorter.releaseY,sorter.z),V(sorter.x,sorter.ngY,sorter.ngZ)
          ]),new THREE.LineBasicMaterial({color:'#ffe286'}));
          root.add(route);
        }
        return {model,root,axes,target,guide};
      });
    }
    this.motorDebug?.forEach(entry=>{entry.axes.visible=entry.root.visible=enabled;});
  }
  updateMotorDebug(){
    this.motorDebug?.forEach(({model,root,target,guide})=>{
      if(!root.visible)return;
      const lane=this.order?.lanes[motorRoute.indexOf(model.id)];
      const point=lane?.tcpTarget;
      target.visible=guide.visible=Boolean(point);
      if(!point)return;
      target.position.set(...point);
      const points=guide.geometry.attributes.position;
      points.setXYZ(0,...model.head.position.toArray());
      points.setXYZ(1,...point);
      points.needsUpdate=true;
      guide.geometry.computeBoundingSphere();
    });
  }
  setSelectedStation(index){this.selectedStation=index}
  setQuality(quality){this.renderer.shadowMap.enabled=quality!=='low';this.renderer.setPixelRatio(quality==='low'?1:Math.min(devicePixelRatio,1.7));this.resize()}
  focusRobot(index,robot){this.setView(`station${index}`);this.destination.target.x+=(robot ? .45 : -.45)}
  mat(color,metalness=0,roughness=.6){let key=color+metalness+roughness;if(!this.materials.has(key))this.materials.set(key,new THREE.MeshStandardMaterial({color,metalness,roughness}));return this.materials.get(key)}
  mesh(geo,mat,parent=this.scene){let m=new THREE.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
  box(x,y,z,w,d,h,color,parent=this.scene,metal=0){let m=this.mesh(new THREE.BoxGeometry(w,d,h),this.mat(color,metal,metal?.32:.65),parent);m.position.set(x,y,z+h/2);return m}
  cylinder(a,b,r1,r2,color,parent=this.scene){let delta=b.clone().sub(a),len=delta.length();let m=this.mesh(new THREE.CylinderGeometry(r2,r1,Math.max(len,.001),20),this.mat(color,.35,.28),parent);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());return m}
  line(a,b,r,color,parent=this.scene){return this.cylinder(V(...a),V(...b),r,r,color,parent)}
  sign(text,w,h,color='#17334c',background='#edf5fa',font=58){let c=document.createElement('canvas');c.width=1024;c.height=Math.round(1024*h/w);let ctx=c.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`600 ${font}px Arial`;let lines=text.split('\n');lines.forEach((t,i)=>ctx.fillText(t,512,c.height/2+(i-(lines.length-1)/2)*font*1.65,970));let tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return this.mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}))}
  wallSign(text,x,y,z,w,h,color,bg,font,parent=this.scene){let m=this.sign(text,w,h,color,bg,font);parent.add(m);m.rotation.x=Math.PI/2;m.position.set(x,y,z);m.castShadow=false;return m}
  floorText(text,x,y,w,h){let m=this.sign(text,w,h,'#7894a4','#dbe3e5',48);m.position.set(x,y,.015);return m}
  buildRoom(){buildReferenceRoom.call(this)}
  stool(...args){return stool.call(this,...args)}
  cable(...args){return cable.call(this,...args)}
  buildStations(){
    LAB_LAYOUT.forEach((p,i)=>this.buildCell(p.x,p.y,p.scale,i,true));
  }
  buildCell(x,y,scale,index,active=false){
    let g=new THREE.Group();g.position.set(x,y,0);g.scale.setScalar(scale);this.scene.add(g);g.userData.station=index;let state=this.states[index];
    const B=(...a)=>this.box(...a,g),L=(a,b,r,c)=>this.line(a,b,r,c,g);
    B(0,0,.07,4.6,2.7,.56,'#d8e2e9');B(0,0,.63,4.7,2.8,.065,'#7c93a5');
    for(let xx of [-1.2,1.2]){B(xx,-1.36,.15,2.18,.03,.39,'#edf3f6');B(xx,-1.39,.29,.18,.025,.035,'#738a9b')}
    for(let xx of [-2.24,2.24])for(let yy of [-1.34,1.34]){B(xx,yy,0,.13,.13,.07,'#425a6d');B(xx,yy,.69,.055,.055,2.35,'#b2c5d2');B(xx-.025,yy-.03,.7,.012,.01,2.32,'#f6fcff')}
    for(let z of [.72,3.02]){for(let yy of [-1.34,1.34])B(0,yy,z,4.55,.065,.065,'#b3c7d5');for(let xx of [-2.24,2.24])B(xx,0,z,.065,2.72,.065,'#b3c7d5')}
    let glass=new THREE.MeshPhysicalMaterial({color:'#c9e5ef',transparent:true,opacity:.09,roughness:.08,metalness:.1,depthWrite:false,side:THREE.DoubleSide});
    for (const xx of [-2.24, 2.24]) {
      // Leave a guarded pass-through where the shared belt crosses the enclosure.
      for (const [yy, zz, depth, height] of [[-.88,1.87,.89,2.22],[.88,1.87,.89,2.22],[0,.92,.87,.32],[0,2.36,.87,1.24]]) {
        const panel = this.mesh(new THREE.BoxGeometry(.012,depth,height),glass,g);
        panel.position.set(xx,yy,zz);
        panel.castShadow = false;
      }
    }
    let doorGroup=new THREE.Group();doorGroup.position.set(-.58,-1.35,.75);g.add(doorGroup);for(let xx of [0,1.16])this.box(xx,0,0,.04,.04,2.24,'#bfced7',doorGroup);this.box(.58,0,2.2,1.16,.04,.04,'#bfced7',doorGroup);this.box(1.02,-.08,.85,.04,.05,.26,'#2b4355',doorGroup);let doorGlass=this.mesh(new THREE.BoxGeometry(1.1,.01,2.15),glass,doorGroup);doorGlass.position.set(.58,0,1.1);doorGlass.castShadow=false;
    for(let xx of [-.7,.7]){B(xx,0,.7,.1,.65,.43,'#b4c6d2');B(xx,0,1.12,.2,.73,.05,'#e1eaf0')}
    B(0,0,1.17,3.65,.65,.14,'#6c8191');B(0,0,1.31,3.48,.53,.025,'#283e4b');const frontRail = B(0,-.35,1.29,3.7,.05,.075,'#b8cad7');
    const rearRail=B(0,.35,1.29,3.7,.05,.075,'#b8cad7');
    let slats=[];for(let i=0;i<24;i++)slats.push(B(-1.72+i*.15,0,1.338,.014,.5,.005,'#47616f'));this.belts.push({slats,index});
    B(.22,-.43,1.28,.08,.12,.16,'#2c4658');let sensor=B(.22,-.5,1.36,.035,.008,.035,'#e65850');
    const robotStart = g.children.length;
    this.buildRobot(g,state.robots[0],index,true);
    const inspectionRobot = index === 1 ? g.children.slice(robotStart) : [];
    B(-1.65,.85,.72,.65,.6,.025,'#6c8ba1');
    const table = new THREE.Group();
    table.position.set(-1.65,.82,.75);
    g.add(table);
    this.line([0,0,0],[0,0,.075],.27,'#7b95a4',table);
    this.box(.12,0,.074,.18,.05,.012,'#f4be55',table);
    const slide = new THREE.Group();
    g.add(slide);
    this.box(0,0,0,.24,.14,.08,'#54778d',slide);
    this.box(0,0,.07,.085,.10,.24,'#9db7c7',slide);
    const lift = this.box(0,-.05,.12,.16,.21,.045,'#365b72',slide);
    B(-1.48,1.14,.72,.60,.08,.035,'#aebfcc');
    for(let xx of [-2.1,2.1]){B(xx,-1.39,1.5,.13,.04,.3,'#273e4c');B(xx,-1.42,1.58,.06,.008,.08,'#e6be4f')}
    // Side control cabinet with touch HMI and physical emergency switch.
    const cabinetStart = g.children.length;
    B(2.65,-.05,1.1,.66,.35,1.05,'#e1e9ec');B(2.65,-.235,1.48,.43,.025,.36,'#273f50');B(2.65,-.252,1.52,.36,.008,.27,'#8dbcbf');for(let j=0;j<4;j++)B(2.57,-.26,1.56+j*.047,.13,.008,.023,j%2?'#45a7aa':'#4fba93');L([2.65,-.05,2.16],[2.65,-.05,2.42],.028,'#7c94a6');let tower=B(2.65,-.05,2.34,.085,.085,.13,'#2fc9a3');B(2.94,-.24,1.87,.065,.04,.065,'#d34a43');
    const cabinet = new THREE.Group();
    cabinet.add(...g.children.slice(cabinetStart));
    g.add(cabinet);
    let title=this.wallSign(`CELL ${stationCode(index)}  /  YASKAWA`,0,-1.38,2.88,2,.15,'#edf8ff','#165f9d',67,g);title.userData.station=index;
    const profile = globalThis.LabProduction?.profiles[index];
    const profileSign = this.wallSign(profile?.sign ?? 'ROBOT / ELECTROMAGNET',0,-1.38,.43,2.5,.15,'#ffffff',profile?.color ?? '#42657b',55,g);
    const trainingFixtures = g.children.length;
    let pressHead, inspectionLamp;
    if (profile) {
      if (index === 0) {
        for (const yy of [.61, 1.04]) B(-1.65, yy, .73, .64, .12, .025, '#ad8058');
        for (const xx of [-1.92, -1.38]) B(xx, .82, .695, .11, .58, .035, '#8c674a');
        this.wallSign('PALLET · 4',-1.72,.52,.78,.48,.10,'#fff9ed','#7a5434',65,g);
        B(-1.65,1.21,.74,.62,.06,.055,profile.color);
      } else if (index === 1) {
        for (const [yy, color, label] of [[.43,'#b55358','NG'],[.82,'#298c91','NGẮN'],[1.15,'#277ab0','DÀI']]) {
          B(-1.74,yy,.72,.64,.32,.025,color);
          B(-2.05,yy,.74,.035,.32,.08,color);
          const tag = this.sign(label,.43,.15,'#ffffff',color,245);
          g.add(tag);
          tag.position.set(-2.10,yy,.84);
          tag.castShadow=false;
        }
        inspectionLamp=B(.56,0,2.39,.29,.21,.014,'#5ce3ba');
      } else if (index === 2) {
        B(-1.27,1.16,.70,.45,.31,.04,'#ac7934');
        B(-1.27,1.28,.74,.45,.035,.09,'#bd8c42');
        this.wallSign('A / B / C',-1.57,1.18,1.33,.43,.12,'#fff5de',profile.color,62,g);
      } else {
        B(-1.58,1.21,.73,.63,.10,.07,'#495766');
        for (const xx of [-1.93,-1.34]) B(xx,1.22,.78,.08,.08,.88,'#526372');
        B(-1.65,1.03,1.62,.69,.47,.11,profile.color);
        pressHead=B(-1.65,.82,1.46,.14,.14,.16,'#606c79');
        B(-1.9,.45,.72,.55,.30,.025,'#378778');
        B(-1.9,1.16,.72,.55,.28,.025,'#ab5556');
        this.wallSign('PRESS / kN',-1.65,.78,1.68,.53,.105,'#fff1ec',profile.color,63,g);
      }
    }
    const trainingOnly = [title, profileSign, ...g.children.slice(trainingFixtures)];
    const fixturesStart = g.children.length;
    let pusher, rejectConveyor, exportLids, exportLamp;
    if (index === 2) {
      B(-1.65,.82,.72,.52,.38,.105,'#3484a4');
      this.wallSign('CẤP KIỆN',-1.65,.62,.77,.48,.08,'#ffffff','#246987',70,g);
    } else if (index === 1) {
      B(-.69,-.35,1.29,2.32,.05,.075,'#b8cad7');
      B(1.27,-.35,1.29,1.16,.05,.075,'#b8cad7');
      const chute = B(.56,-.435,1.22,.25,.41,.025,'#9a4141');
      chute.rotation.x = .53;
      B(.56,-.80,1.075,1.68,.25,.045,'#677d88');
      rejectConveyor = new THREE.Group();
      g.add(rejectConveyor);
      for (let i = 0; i < rejectTrayCount; i++) {
        const x = .56 + i * rejectPitch;
        const color = i % 2 ? '#a94c43' : '#843931';
        this.box(x,-.80,1.12,.308,.245,.03,color,rejectConveyor);
        for (const dy of [-.118,.118]) this.box(x,-.8+dy,1.15,.308,.012,.04,color,rejectConveyor);
        for (const dx of [-.148,.148]) this.box(x+dx,-.8,1.15,.012,.245,.04,color,rejectConveyor);
        this.wallSign(String(i+1),x,-.927,1.151,.085,.053,'#ffffff',color,105,rejectConveyor);
      }
      B(.56,.49,1.356,.18,.24,.11,'#d98d31');
      pusher = new THREE.Group();
      pusher.position.set(.56,.08,1.395);
      g.add(pusher);
      this.line([0,0,0],[0,.42,0],.018,'#cbd5df',pusher);
      this.box(0,0,-.024,.15,.04,.048,'#d98d31',pusher);
      this.wallSign('KHAY LOẠI · NG',.56,-1.065,1.18,.51,.10,'#ffffff','#932e32',62,g);
    } else if (index === 3) {
      B(-1.55,.47,.72,.54,.42,.025,'#389285');
      this.wallSign('ĐÓNG THÙNG',-1.55,.25,.77,.52,.09,'#ffffff','#236f64',64,g);
    } else {
      const [x, y, z] = exportCabinet;
      B(x,y,.727,.69,.50,z-.727,'#536f82');
      for (const dx of [-.339,.339]) B(x+dx,y,z,.025,.50,.39,'#7598ac');
      B(x,y+.247,z,.69,.025,.39,'#7598ac');
      const window = this.mesh(new THREE.BoxGeometry(.67,.018,.345),glass,g);
      window.position.set(x,y-.246,z+.175);
      window.castShadow = false;
      exportLids = [-1,1].map(side => {
        const hinge = new THREE.Group();
        hinge.position.set(x+side*.34,y,1.17);
        g.add(hinge);
        const lid = new THREE.Group();
        lid.position.x = -side*.17;
        hinge.add(lid);
        const window = this.mesh(new THREE.BoxGeometry(.30,.47,.012),glass,lid);
        window.position.z = .012;
        window.castShadow = false;
        for (const dx of [-.16,.16]) this.box(dx,0,0,.018,.51,.025,'#39869c',lid);
        for (const dy of [-.246,.246]) this.box(0,dy,0,.32,.018,.025,'#39869c',lid);
        this.box(side*.102,-.246,.025,.09,.035,.019,'#a9d3dd',lid);
        return hinge;
      });
      exportLamp = B(x+.30,y-.262,1.115,.046,.027,.038,'#30c5a0');
      this.wallSign('TỦ XUẤT HÀNG',x,y-.266,.833,.60,.095,'#ffffff','#24536b',67,g);
    }
    const tasks = ['4 · NHẬP TỦ XUẤT HÀNG', '2 · KIỂM CAMERA', '1 · GẮP KIỆN', '3 · ĐÓNG THÙNG'];
    this.wallSign(tasks[index],0,-1.415,2.88,2.05,.19,'#fff','#155675',68,g);
    const lineOnly = g.children.slice(fixturesStart);
    const rack = g.children.length;
    // Training rack: controller, drive modules and terminal strips.
    B(-1.94,1.12,.92,.48,.075,1.72,'#e8e8de');
    for(let z of [1.1,1.55,2]){B(-1.94,1.065,z,.4,.025,.035,'#86949a');for(let i=0;i<4;i++)B(-2.1+i*.1,1.035,z+.05,.07,.055,.24,i%2?'#c2cbc8':'#a3b2b5')}
    for(let i=0;i<5;i++){B(-2.09+i*.077,1.01,2.37,.035,.03,.07,['#41a97c','#d85b4e','#d8b34e','#5c96b0','#344c62'][i]);this.cable([[-2.08+i*.07,1.01,1.14],[-2.08+i*.07,.96,.95],[-1.7+i*.08,.94,.88]],'#3b4651',.008,g)}
    this.wallSign('MACHINE CONTROLLER',-1.94,1.055,2.58,.45,.09,'#dff3ff','#244959',95,g);
    g.children.slice(rack).forEach(object=>{object.userData.component='controller'});
    if (index === 0) trainingOnly.push(...g.children.slice(rack));
    this.buildPendant(g);
    const camera = g.children.length;
    B(.56,.66,1.35,.07,.07,1.30,'#a9bdcc');
    B(.56,.33,2.60,.07,.72,.07,'#a9bdcc');
    B(.56,0,2.47,.31,.23,.16,'#25394a');
    L([.56,0,2.40],[.56,0,2.48],.08,'#111d26');
    this.wallSign('CAMERA',.56,-.12,2.49,.23,.055,'#e1faff','#23495e',110,g);
    this.cable([[.70,0,2.54],[.64,.66,2.62],[.61,.68,1.49]],'#283946',.015,g);
    g.children.slice(camera).forEach(object=>{object.userData.component='camera'});
    this.wallSign('i³-Mechatronics',0,-1.38,3.18,1.7,.23,'#39516b','#fafbf6',83,g);
    g.traverse(o=>{if(o.isMesh)o.userData.station=index});
    let outline=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(4.95,3.05,.025)),new THREE.LineBasicMaterial({color:'#70d6ff',transparent:true,opacity:.8}));outline.position.set(0,0,.04);outline.visible=false;g.add(outline);this.cells[index]={group:g,fixedCamera:g.children.slice(camera).filter(o=>o.userData.component==='camera'),door:doorGroup,sensor,tower,cabinet,outline,table,slide,lift,pressHead,inspectionLamp,trainingOnly,lineOnly,frontRail,rearRail,pusher,rejectConveyor,exportLids,exportLamp,inspectionRobot,partMeshes:[]};
    buildMotorCell(this,this.cells[index],index);

  }
  buildPendant(parent){
    const pendant=new THREE.Group();
    pendant.position.set(-1.92,-1.44,1.04);
    parent.add(pendant);
    const box=(...args)=>this.box(...args,pendant);
    box(0,0,0,.39,.14,.63,'#253543');
    for(const x of [-.195,.195]) box(x,0,.015,.065,.17,.56,'#142532');
    box(0,-.079,.26,.29,.022,.22,'#121f30');
    box(0,-.094,.284,.25,.014,.165,'#86baa7');
    for(let row=0;row<4;row++) for(let col=0;col<4;col++){
      box((col-1.5)*.069,-.088,.05+row*.045,.054,.027,.034,row===3?'#64ad99':'#a0b7c6');
    }
    this.line([.115,-.052,.63],[.115,-.052,.65],.062,'#eeb83c',pendant);
    this.line([.115,-.052,.65],[.115,-.052,.69],.047,'#d93832',pendant);
    this.cable([[0,0,0],[.08,-.01,-.36],[.45,.24,-.47],[.67,.48,-.37]],'#26333d',.018,pendant);
    pendant.traverse(object=>{if(object.isMesh)object.userData.component='pendant'});
  }
  buildRobot(parent,robot,id,active){
    const blue = '#174bb0', seam = '#123371';
    const {x,y} = robot;
    this.box(x,y,.7,.60,.57,.055,'#a4b0bb',parent,.55);
    this.cylinder(V(x,y,.755),V(x,y,1.04),.23,.177,blue,parent);
    this.line([x,y,1.005],[x,y,1.055],.183,seam,parent);
    this.box(x,y-.184,.78,.19,.075,.14,'#263440',parent,.35);
    for (const dx of [-.055,0,.055]) {
      this.line([x+dx,y-.217,.88],[x+dx,y-.23,.88],.017,'#aab6c1',parent);
    }
    const points = globalThis.kinematics(robot).points;
    const pieces = [.19,.187,.145,.10,.079,.071].map((radius,i) => {
      const length = V(...points[i]).distanceTo(V(...points[i+1]));
      const geometry = i === 1 || i === 2
        ? this.robotArmShell(length,radius,i === 1)
        : new THREE.SphereGeometry(1,20,12).scale(radius,length/2+radius*.35,radius*.84);
      const link = this.mesh(geometry,this.mat(blue,.27,.22),parent);
      const joint = this.mesh(new THREE.SphereGeometry(1,24,16).scale(radius*1.08,radius*1.08,radius*.93),
        this.mat(blue,.27,.22),parent);
      const cap = this.mesh(new THREE.CylinderGeometry(radius*.60,radius*.60,.016,24).rotateX(Math.PI/2),
        this.mat(seam,.35,.28),joint);
      cap.position.z = radius*.90;
      if (i === 0 || i === 3 || i === 5) {
        cap.rotation.x = 0;
        cap.position.set(0, radius*.98, 0);
        cap.geometry.rotateX(-Math.PI/2);
      }
      if (i === 2) {
        const mark = this.sign('YASKAWA',.39,.069,'#ffffff',blue,134);
        link.add(mark);
        mark.rotation.z = Math.PI/2;
        mark.position.z = radius*.72+.003;
        mark.castShadow = false;
        this.cable([[-.10,-.34,.08],[-.15,-.25,.12],[-.155,.13,.11],[-.10,.34,.09]],'#202a35',.012,link);
      }
      if (i === 1) {
        const warning = this.sign('⚠',.069,.11,'#222b33','#efd36f',800);
        link.add(warning);
        warning.position.set(.093,-.225,radius*.72+.003);
        warning.castShadow = false;
      }
      return {link,joint};
    });
    const head = new THREE.Group();
    parent.add(head);
    const magnetic = new THREE.Group();
    head.add(magnetic);
    const face = -globalThis.labTool.faceOffset;
    const ring = (bottom, top, lower, upper, color) =>
      this.cylinder(V(0,0,bottom), V(0,0,top), lower, upper, color, magnetic);
    ring(-.038,.063,.088,.102,blue);
    ring(-.060,-.030,.064,.077,'#526171');
    ring(face+.029,-.057,.029,.034,'#252e37');
    const pole = ring(face,face+.033,.067,.066,'#303b45');
    this.cable([[.084,.022,.035],[.129,.024,.008],[.115,.025,-.057],[.033,.011,-.074]],'#222b33',.009,magnetic);
    const vacuum = new THREE.Group();
    head.add(vacuum);
    this.box(0,0,-.05,.096,.086,.11,'#587687',vacuum);
    const cup = (x, radius) => {
      const group = new THREE.Group();
      group.position.x = x;
      vacuum.add(group);
      this.line([0,0,face+.025],[0,0,-.05],.015,'#a4b8c4',group);
      this.cylinder(V(0,0,face),V(0,0,face+.034),radius,.017,'#30343b',group);
      return group;
    };
    const parcelCup = cup(0,.034);
    const cartonCups = [-.077,.077].map(x => cup(x,.035));
    const vacuumBar = this.box(0,0,-.078,.206,.053,.033,'#bad0d9',vacuum);
    const indicator = this.box(0,-.062,-.049,.022,.012,.009,'#33414d',head);
    const held = this.buildSteelPart(parent);
    held.visible=false;
    const model={robot,pieces,head,magnetic,vacuum,parcelCup,cartonCups,vacuumBar,pole,indicator,held,active,id};
    this.robotModels.push(model);
    this.updateRobot(model,0);
    for (const group of [...pieces.flatMap(Object.values),head,held]) group.traverse(mesh => {
      if (mesh.isMesh) mesh.userData.robot = 0;
    });
  }
  robotArmShell(length,width,open) {
    const end = length/2;
    const shape = new THREE.Shape();
    shape.moveTo(-width*.72,-end);
    shape.bezierCurveTo(-width,-end*.60,-width*.94,end*.65,-width*.68,end);
    shape.quadraticCurveTo(0,end+.094,width*.67,end);
    shape.bezierCurveTo(width*.89,end*.65,width*.75,-end*.58,width*.92,-end*.83);
    shape.quadraticCurveTo(width*.96,-end-.08,0,-end-.085);
    shape.quadraticCurveTo(-width*.60,-end-.09,-width*.72,-end);
    if (open) {
      const hole = new THREE.Path();
      hole.absellipse(-width*.13,0,width*.43,length*.28,0,Math.PI*2,true);
      shape.holes.push(hole);
    }
    const bevel = .022;
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth:2*(width*.72-bevel), bevelThickness:bevel, bevelSize:bevel,
      bevelSegments:3, curveSegments:12
    });
    return geometry.translate(0,0,bevel-width*.72);
  }
  updateRobot(model,time){let r=model.robot;if(!model.active){r={...r,q:[...r.q]};r.q[0]+=Math.sin(time*.00015+model.id)*8;r.q[1]+=Math.sin(time*.0002+model.id)*5}
    const k = globalThis.kinematics(r);
    const frame = new THREE.Matrix4();
    model.pieces.forEach(({link,joint},i) => {
      const a = V(...k.points[i]), b = V(...k.points[i+1]);
      const [x,y,z] = k.frames[i].map(axis => V(...axis));
      // The meshes run along local Y, while the arm links use local Z or X.
      if (i < 2) frame.makeBasis(x,z,y.negate());
      else if (i === 5) frame.makeBasis(x,z.negate(),y);
      else frame.makeBasis(z,x,y);
      link.position.copy(a).lerp(b,.5);
      link.quaternion.setFromRotationMatrix(frame);
      joint.position.copy(i === 5 ? b : a);
      joint.quaternion.copy(link.quaternion);
    });
    const { faceOffset, partHeight } = globalThis.labTool;
    model.head.position.set(...k.tip);
    model.head.quaternion.setFromRotationMatrix(frame.makeBasis(...k.basis.map(axis => V(...axis))));
    const lineView = this.isParcelView();
    const enabled = this.order?.kind==='motor' || !lineView || model.id !== 1;
    model.head.visible = enabled;
    model.pieces.forEach(({link,joint}) => { link.visible = joint.visible = enabled; });
    model.magnetic.visible = !lineView;
    model.vacuum.visible = lineView;
    const cartonTool = model.id === 0 || Boolean(r.cartonTool);
    model.parcelCup.visible = !cartonTool;
    model.vacuumBar.visible = cartonTool;
    model.cartonCups.forEach(cup => { cup.visible = cartonTool; });
    model.held.visible=Boolean(!lineView && r.held);
    model.indicator.material = this.mat(r.grip ? '#50e8bb' : '#475666');
    if (r.held) {
      const bottom = model.head.position.clone().addScaledVector(V(...k.basis[2]), -faceOffset-partHeight);
      this.positionSteelPart(model.held, r.held, ...bottom);
      const yawOffset = (r.held.angle ?? 0) - r.q[0] - r.q[5];
      model.held.quaternion.copy(model.head.quaternion);
      model.held.rotateZ(yawOffset * Math.PI / 180);
    }
  }
  buildSteelPart(parent) {
    const group = new THREE.Group();
    parent.add(group);
    this.steelGeometries ??= globalThis.labPartSizes.map(([width, depth]) => {
      const bevel = .012;
      const x = width/2-bevel, y = depth/2-bevel;
      const shape = new THREE.Shape();
      shape.moveTo(-x,-y);
      shape.lineTo(x,-y);
      shape.lineTo(x,y);
      shape.lineTo(-x,y);
      shape.closePath();
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth:globalThis.labTool.partHeight-2*bevel,
        bevelThickness:bevel, bevelSize:bevel, bevelSegments:1, steps:1
      });
      return geometry.translate(0,0,bevel);
    });
    this.mesh(this.steelGeometries[0], [
      this.mat('#c2ced6',.52,.29),
      this.mat('#778b9b',.46,.34)
    ], group);
    return group;
  }
  positionSteelPart(group, part, x, y, bottom) {
    group.position.set(x,y,bottom);
    group.rotation.z = (part.angle ?? 0) * Math.PI / 180;
    group.children[0].geometry = this.steelGeometries[part.kind === 1 ? 1 : 0];
  }
  isParcelView(){
    return Boolean(this.order?.cartons || this.order?.kind==='motor') && (this.order.active || this.selectedStation === null || this.view === 'export' || this.view === 'reject');
  }
  setView(name,instant=false){let views={overview:[[0,-11.8,8.5],[0,3.05,1.1]],dollhouse:[[16,-21,15],[0,1,1.1]],walk:[[-7,-4.6,1.75],[1,4,1.7]],cell:[[4.5,-5.7,3.6],[0,0,1.45]],top:[[0,.5,25],[0,.5,0]],front:[[0,-11,3.2],[0,1,1.7]]};this.cells.forEach((cell,i)=>{let p=cell.group.position,s=cell.group.scale.x;views[`station${i}`]=i<=1 ? [[p.x-2.65*s,p.y-3.5*s,5.0*s],[p.x-.48*s,p.y+.16*s,1.35*s]] : [[p.x+4.5*s,p.y-5.7*s,3.6*s],[p.x,p.y,1.45*s]]});const p=this.cells[0].group.position,s=this.cells[0].group.scale.x;
    views.export=this.order?.kind==='motor'?[[p.x+2.45*s,p.y-3.2*s,4.65*s],[p.x+1.3*s,p.y-.28*s,1.35*s]]:[[p.x-2.08*s,p.y-.4*s,5.5*s],[p.x-.65*s,p.y+.34*s,1.24*s]];
    const check=this.cells[1].group.position;
    views.reject=[[check.x+1.45*s,check.y-2.0*s,4.85*s],[check.x+.42*s,check.y-.27*s,1.45*s]];
    if(!views[name])return;this.view=name;if(this.ceiling)this.ceiling.visible=!['top','dollhouse','overview'].includes(name);if(this.rightWall)this.rightWall.visible=!['top','dollhouse','overview'].includes(name);this.destination={position:V(...views[name][0]),target:V(...views[name][1])};if(instant){this.camera.position.copy(this.destination.position);this.controls.target.copy(this.destination.target);this.destination=null}this.controls.maxPolarAngle=name==='top'?Math.PI*.499:Math.PI*.49;document.querySelectorAll('.view-switch [data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===name||b.dataset.view==='cell'&&name.startsWith('station')));let names={export:this.order?.kind==='motor'?'Trạm 04 / Kiểm định và phân luồng':'Tủ xuất hàng / Nhập thùng carton',reject:this.order?.kind==='motor'?'Trạm 02 / Ép vòng bi':'Kiểm lỗi / Camera và xi lanh gạt',overview:'Toàn cảnh phòng thí nghiệm',dollhouse:'Toàn cảnh dây chuyền / Cắt mái',walk:'Trong phòng / Tầm mắt',cell:'Trạm đang chọn',top:'Mặt bằng phòng',front:'Góc nhìn trước'};document.getElementById('cameraName').textContent=names[name]||(this.isParcelView()&&this.order?.kind==='motor'?motorLabels[motorRoute.indexOf(Number(name.slice(-1)))]:`Trạm ${stationCode(Number(name.slice(-1)))} / Lập trình & điều khiển`);}
  buildOrderBelt(){
    const group = new THREE.Group();
    this.scene.add(group);
    const route = this.order.kind==='motor' ? motorRoute : this.order.cartons ? parcelRoute : globalThis.LabOrderRoute;
    this.orderZones = route.slice(0,-1).map((id,index) => {
      const {x, y, scale} = LAB_LAYOUT[id];
      const next = LAB_LAYOUT[route[index+1]].x;
      const middle = (x + next) / 2;
      const gap = next - x;
      const surface = globalThis.labTool.beltSurface * scale;
      this.box(middle,y,1.17*scale,gap-3.65*scale,.65*scale,.14*scale,'#6c8191',group);
      this.box(middle,y,1.31*scale,gap-3.48*scale,.53*scale,.025*scale,'#283e4b',group);
      for (const side of [-1,1]) {
        this.box(middle,y+side*.35*scale,1.29*scale,gap-3.7*scale,.05*scale,.075*scale,'#b8cad7',group);
      }
      this.box(middle,y,0,.12,.42,1.17*scale,'#718290',group);
      const meshes = Array.from({length:globalThis.LabOrderCapacity}, () => {
        const mesh = this.buildSteelPart(group);
        mesh.scale.setScalar(scale);
        mesh.visible = false;
        return mesh;
      });
      return {from:x+.22*scale,to:next-1.5*scale,y,surface,meshes};
    });
    group.traverse(mesh => { mesh.userData.ignorePicking = true; });
  }
  renderOrderBelt(){
    if(!this.order) return;
    if(!this.orderZones) this.buildOrderBelt();
    if(this.order.kind==='motor'){renderMotors(this);return;}
    if(this.order.cartons) {
      this.renderParcelOrder();
      return;
    }
    this.orderZones.forEach(({from,to,y,surface,meshes},index) => {
      const items = this.order.links[index];
      meshes.forEach((mesh,i) => {
        const item = items[i];
        mesh.visible = Boolean(item);
        if(!item) return;
        this.positionSteelPart(mesh,item.part,from+(to-from)*item.progress,y,surface);
      });
    });
  }
  renderParcelOrder() {
    const order = this.order;
    if (this.parcelSerial !== order.serial) {
      this.parcelMeshes?.forEach(mesh => {
        mesh.removeFromParent();
        mesh.traverse(object => {
          object.geometry?.dispose();
          if (object.userData.parcelTexture) {
            object.material.map.dispose();
            object.material.dispose();
          }
        });
      });
      this.parcelMeshes = new Map();
      this.parcelSerial = order.serial;
    }
    if (!order.serial) return;

    const scale = LAB_LAYOUT[0].scale;
    const world = (stage, [x, y, z]) => {
      const cell = LAB_LAYOUT[parcelRoute[stage]];
      return V(cell.x + x * scale, cell.y + y * scale, z * scale);
    };
    const position = item => {
      if (item.carton) return position(item.carton).add(V(...item.offset).multiplyScalar(scale));
      if (!item.transit) {
        const location = world(item.stage, item.position);
        if (item.rejectTray !== undefined) location.x += (item.rejectTray - order.rejectPosition) * rejectPitch * scale;
        return location;
      }
      const { fromStage, stage, from, to, t } = item.transit;
      return world(fromStage, from).lerp(world(stage, to), t);
    };
    for (const item of [...order.cartons, ...order.parts]) {
      if (!item.position) continue;
      let group = this.parcelMeshes.get(item);
      if (!group) {
        group = new THREE.Group();
        this.scene.add(group);
        this.parcelMeshes.set(item, group);
        group.scale.setScalar(scale);
        if (item.parcels) {
          const kraft = '#b98752';
          this.box(0, 0, 0, .31, .23, .018, kraft, group);
          for (const side of [-1, 1]) {
            this.box(0, side * .11, 0, .31, .012, .305, kraft, group);
            this.box(side * .149, 0, 0, .012, .21, .305, kraft, group);
          }
          const lid = new THREE.Group();
          group.add(lid);
          group.userData.lid = lid;
          this.box(0, 0, .305, .31, .23, .014, kraft, lid);
          this.box(0, 0, .319, .052, .23, .001, '#e2b678', lid);
          this.box(.074,-.117,.211,.089,.002,.052,'#f7ead6',lid);
        } else {
          this.box(0, 0, 0, .082, .09, .115, parcelSurfaceColors[0], group);
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 12;
          const surface = canvas.getContext('2d');
          item.surface.forEach((color, i) => {
            surface.fillStyle = parcelSurfaceColors[color];
            surface.fillRect(i % 12, Math.floor(i / 12), 1, 1);
          });
          const map = new THREE.CanvasTexture(canvas);
          map.colorSpace = THREE.SRGBColorSpace;
          map.magFilter = THREE.NearestFilter;
          const face = this.mesh(new THREE.PlaneGeometry(.082, .09), new THREE.MeshBasicMaterial({map}), group);
          face.position.z = .116;
          face.castShadow = false;
          face.userData.parcelTexture = true;
        }
        group.traverse(mesh => { mesh.userData.ignorePicking = true; });
      }
      group.position.copy(position(item));
      if (item.parcels) group.userData.lid.visible = Boolean(item.closed);
      else group.visible = !item.carton?.closed;
    }
  }
  resize(){let r=this.canvas.getBoundingClientRect();this.renderer.setSize(r.width,r.height,false);this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix()}
  // Đọc pose, cảm biến và trạng thái đơn hàng để cập nhật Three.js cho khung hình hiện tại.
  render(time){
    if(this.destination){this.camera.position.lerp(this.destination.position,.065);this.controls.target.lerp(this.destination.target,.065);if(this.camera.position.distanceTo(this.destination.position)<.015)this.destination=null}
    if(this.keys.size){this.destination=null;let forward=this.controls.target.clone().sub(this.camera.position);forward.z=0;forward.normalize();let right=forward.clone().cross(V(0,0,1)),delta=V();if(this.keys.has('w')||this.keys.has('arrowup'))delta.add(forward);if(this.keys.has('s')||this.keys.has('arrowdown'))delta.sub(forward);if(this.keys.has('a')||this.keys.has('arrowleft'))delta.sub(right);if(this.keys.has('d')||this.keys.has('arrowright'))delta.add(right);delta.multiplyScalar(.06);if(Math.abs(this.camera.position.x+delta.x)<9.5&&Math.abs(this.camera.position.y+delta.y)<7.5){this.camera.position.add(delta);this.controls.target.add(delta)}}
    this.robotModels.forEach(m=>{m.robot=this.states[m.id].robots[0];this.updateRobot(m,time)});
    this.updateMotorDebug();
    this.cells.forEach((cell,index)=>{let state=this.states[index];cell.door.rotation.z=state.door?-1.15:0;cell.sensor.material=this.mat(state.sensor?'#ff5953':'#334f60');cell.tower.material=this.mat(state.estop?'#ef4e46':state.door?'#e6aa42':'#30c5a0');cell.outline.visible=this.selectedStation===index||this.hoveredStation===index;cell.outline.material.color.set(this.selectedStation===index?'#23bcfc':'#b4eaff');
      const lineView = this.isParcelView();
      if (index === 1) {
        cell.inspectionRobot.forEach(object => { object.visible = !lineView || this.order?.kind==='motor'; });
        cell.frontRail.visible = !lineView || this.order?.kind==='motor';
        cell.pusher.position.y = .08 - (this.order?.push ?? 0) * .36;
        cell.rejectConveyor.position.x = -(this.order?.rejectPosition ?? 0) * rejectPitch;
      }
      if (index === 0) {
        const opening = this.order?.cabinetOpening ?? 0;
        cell.exportLids.forEach((lid, i) => { lid.rotation.y = (i ? 1 : -1) * opening * Math.PI / 2; });
        cell.exportLamp.material = this.mat(opening ? '#f6ce64' : '#30c5a0');
      }
      cell.cabinet.position.y = lineView ? -.72 : 0;
      cell.trainingOnly.forEach(object => { object.visible = !lineView || (this.order?.kind!=='motor'&&object === cell.inspectionLamp); });
      const motorView=lineView && this.order?.kind==='motor';
      if(index===0){cell.frontRail.visible=!motorView;cell.rearRail.visible=!motorView;}
      cell.lineOnly.forEach(object => { object.visible = lineView && !motorView; });
      cell.fixedCamera.forEach(object=>{object.visible=!motorView;});
      updateMotorCell(this,cell,index,motorView);
      const mc = state.mc;
      if(state.production){
        cell.table.visible=!lineView&&(index>=2||mc.enabled||Boolean(mc.tablePart));
        cell.slide.visible=!lineView&&(index===2||Boolean(mc.stage));
        if(cell.pressHead) cell.pressHead.position.z=1.54-.40*globalThis.LabProduction.pressStroke(state);
        if(cell.inspectionLamp) {
          const camera = this.order?.camera;
          const inspecting = lineView && this.order.active && this.order.busyStages?.includes(1) && camera;
          cell.inspectionLamp.material=this.mat(inspecting ? (camera.result?.reason ? '#f3665e' : camera.result ? '#5ce3ba' : '#f6ce64') : state.sensor ? '#5ce3ba' : '#416477');
        }
      }
      if (mc.tablePart) cell.table.position.x = mc.tablePart.x;
      else if (!mc.pulseCount) cell.table.position.x = -1.65;
      cell.table.rotation.z = mc.angle * Math.PI / 180;
      cell.slide.position.set(cell.table.position.x + mc.slide / 1000, 1.14, .75);
      cell.lift.position.z = .1425 + mc.lift / 1000;
      const { beltSurface, tableSurface } = globalThis.labTool;
      const tray = new Map();
      for (const part of state.placedParts.slice(-36)) {
        const position = globalThis.labPartSlot(part.x,part.y,part.slot);
        tray.set(`${position.x},${position.y},${position.z}`, {...part, ...position});
      }
      const parts = motorView?[]:[
        ...state.parts.map(p => ({...p, z:beltSurface})),
        ...tray.values()
      ];
      if (!motorView && mc.tablePart) parts.push({ ...mc.tablePart, x:mc.tablePart.x+mc.slide/1000, z:tableSurface+mc.lift/1000, angle:mc.angle });
      if (!motorView && mc.linePart) parts.push({ ...mc.linePart, z:tableSurface });
      if (!motorView && state.lineOutput) parts.push({ ...state.lineOutput, z:beltSurface });
      while (cell.partMeshes.length < parts.length) {
        const mesh = this.buildSteelPart(cell.group);
        mesh.children[0].userData.station = index;
        cell.partMeshes.push(mesh);
      }
      cell.partMeshes.forEach((mesh,i) => {
        const part = parts[i];
        mesh.visible = Boolean(part);
        if (!part) return;
        this.positionSteelPart(mesh, part, part.x, part.y, part.z);
      });
    });
    this.belts.forEach(({slats,index})=>{let state=this.states[index],offset=state.beltOffset||0;slats.forEach((m,i)=>m.position.x=-1.72+i*.15+offset)});
    this.renderOrderBelt();
    this.controls.update();this.renderer.render(this.scene,this.camera);
  }
}
