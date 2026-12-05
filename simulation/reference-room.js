import * as THREE from '../vendor/three.module.js';

// Dimensions are illustrative. Arrangement follows the supplied classroom photo.
// Left to right: picking, inspection, packing, palletizing.
export const LAB_LAYOUT = [6.75, -2.25, -6.75, 2.25].map(x => ({ x, y: 3.05, scale: .82 }));

export function buildReferenceRoom(){
  const B=(...args)=>this.box(...args),L=(a,b,r,c)=>this.line(a,b,r,c);
  this.scene.background=new THREE.Color('#e7e9e8');
  this.scene.fog=new THREE.Fog('#e7e9e8',32,75);
  // Procedural oak: board joints, varied tones and fine longitudinal grain.
  let canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;
  let ctx=canvas.getContext('2d'),seed=729;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  ctx.fillStyle='#ba9367';ctx.fillRect(0,0,1024,1024);
  for(let row=0;row<8;row++){let y=row*128,shift=row%2?180:0;for(let x=-512+shift;x<1024;x+=512){let tone=Math.round(random()*20);ctx.fillStyle=`rgb(${180+tone},${140+tone},${95+tone})`;ctx.fillRect(x+1,y+1,510,126);for(let j=0;j<25;j++){ctx.fillStyle=`rgba(93,56,27,${.015+random()*.045})`;ctx.fillRect(x+random()*50,y+3+random()*120,100+random()*420,.5+random()*1.3)}ctx.fillStyle='#86694855';ctx.fillRect(x,y,1,128)}}
  let wood=new THREE.CanvasTexture(canvas);wood.colorSpace=THREE.SRGBColorSpace;wood.wrapS=wood.wrapT=THREE.RepeatWrapping;wood.repeat.set(5,4);
  let floor=B(0,.5,-.12,19.2,13.7,.12,'#b79773');floor.material=new THREE.MeshStandardMaterial({map:wood,roughness:.48,metalness:.02});floor.castShadow=false;
  // Continuous blue band at shoulder height, white lower wall and ceiling zone.
  B(0,7.28,0,19.4,.18,4.7,'#eeefec');B(0,7.17,1.1,19.1,.025,1.65,'#2356a1');B(0,7.12,.06,19.1,.08,.09,'#a4a6a6');
  B(-9.68,.5,0,.18,13.7,4.7,'#ebeeeb');B(-9.57,.5,1.1,.025,13.5,1.65,'#2356a1');B(-9.52,.5,.06,.08,13.5,.09,'#a4a6a6');
  // Right wall is complete at eye level; cutaway views hide it automatically.
  this.rightWall=new THREE.Group();this.scene.add(this.rightWall);
  this.box(9.68,.5,0,.18,13.7,4.7,'#eef0ed',this.rightWall);this.box(9.57,.5,1.1,.025,13.5,1.65,'#2356a1',this.rightWall);
  // Wide striped roller blinds, as in the reference, rather than isolated skylights.
  for(let y of [-3.65,.5,4.65]){
    B(-9.52,y,1.05,.06,3.65,2.6,'#b7c8cb');
    for(let z=1.08;z<3.62;z+=.115){B(-9.41,y,z,.055,3.59,.065,'#a8a89a');B(-9.40,y,z+.067,.025,3.59,.039,'#d1d2bd')}
    for(let yy of [y-1.88,y+1.88])B(-9.39,yy,1.02,.11,.06,2.7,'#e6e7dc');
    B(-9.36,y,3.7,.18,3.88,.15,'#d9ddd9');B(-9.33,y,1,.27,3.9,.06,'#f1f1e6');
    L([-9.25,y+1.7,3.6],[-9.25,y+1.7,1.25],.008,'#c5c5b9');
  }
  // Suspended acoustic ceiling with a 60 cm grid and square recessed luminaires.
  this.ceiling=new THREE.Group();this.scene.add(this.ceiling);
  let ceilingMat=this.mat('#e3e5e2',0,.92);
  for(let x=-9.6;x<9.6;x+=1.2)for(let y=-6.35;y<7.25;y+=1.2){let tile=this.mesh(new THREE.BoxGeometry(1.18,1.18,.055),ceilingMat,this.ceiling);tile.position.set(x+.6,y+.6,4.63);tile.castShadow=false}
  for(let x of [-6,-2,2,6])for(let y of [-3.4,.2,3.8]){
    this.box(x,y,4.57,1.12,1.12,.05,'#c4c9c7',this.ceiling);
    let light=this.box(x,y,4.56,1.02,1.02,.015,'#ffffff',this.ceiling);light.material=new THREE.MeshStandardMaterial({color:'#fffffb',emissive:'#fff8e4',emissiveIntensity:2.4});light.castShadow=false;
  }
  // Photo-inspired sign: Yaskawa wordmark above the i³ Mechatronics identity.
  B(-.6,7.01,2.88,7.2,.10,1.55,'#fafbf8');
  this.wallSign('YASKAWA Mechatro Lab',-.45,6.945,4.05,6.6,.43,'#174580','#fafbf8',76);
  this.wallSign('i³-Mechatronics',.2,6.942,3.46,4.1,.42,'#404b64','#fafbf8',98);
  this.wallSign('New value with i³ cube · digital data solution',.35,6.941,3.14,4.4,.17,'#56616b','#fafbf8',38);
  // Three connected geometric cubes evoke the board's diagram without claiming an exact logo.
  for(let [x,z] of [[-2.65,3.37],[-2.3,3.65],[-1.95,3.37]]){let cube=B(x,6.91,z,.35,.045,.35,'#308bc0');cube.rotation.y=Math.PI/4}
  const logo=new THREE.TextureLoader().load('./assets/hcmut-logo.png');
  logo.colorSpace=THREE.SRGBColorSpace;
  // Crop the transparent border of the source PNG to the same bounds as the UI logo.
  logo.repeat.set(1717/3508,1734/2481);
  logo.offset.set(909/3508,(2481-260-1734)/2481);
  const mark=this.mesh(new THREE.PlaneGeometry(.43,.435),new THREE.MeshBasicMaterial({map:logo,alphaTest:.5,side:THREE.DoubleSide}));
  mark.position.set(3.25,6.94,3.99);mark.rotation.x=Math.PI/2;mark.castShadow=false;
  this.wallSign('ĐẠI HỌC BÁCH KHOA',4.53,6.94,3.98,2.04,.28,'#27517c','#eeefec',76);
  // Framed engineering diagrams visible above the machine rows.
  for(let x of [-6.6,6.6]){
    B(x,7.05,3.02,1.95,.1,1.22,'#2f3437');B(x,6.99,3.10,1.78,.025,1.06,'#e6ebe9');
    this.wallSign(x<0?'MOTION':'i³ · INTEGRATED AUTOMATION',x,6.963,3.2,1.6,.12,'#25517b','#e6ebe9',64);
    for(let i=0;i<4;i++){B(x-.63+i*.4,6.95,3.53,.21,.012,.35,i%2?'#6e8f9b':'#9dadb1');B(x-.63+i*.4,6.93,3.47,.27,.012,.04,'#46728f');}
  }
  // HVAC and a wall clock preserve the everyday classroom character.
  for(let x of [-6.5,6.5]){B(x,6.98,4.28,2.2,.35,.3,'#f1f2ec');for(let i=0;i<5;i++)B(x,6.79,4.31+i*.027,1.9,.015,.008,'#aab6b9')}
  this.cylinder(new THREE.Vector3(8.35,7.02,3.72),new THREE.Vector3(8.35,6.96,3.72),.29,.29,'#f5f6ee');L([8.35,6.91,3.72],[8.35,6.91,3.91],.012,'#4c5255');L([8.35,6.91,3.72],[8.50,6.91,3.68],.012,'#4c5255');
  // Plain instrument tables and cabinets to the right, matching the photo.
  for(let x of [-8.6,8.6]){B(x,5.9,.03,1.1,.7,1.32,'#dedfd7');for(let dx of [-.26,.26]){B(x+dx,5.535,.10,.5,.035,1.18,'#f2f1e8');B(x+dx+.15,5.51,.65,.018,.02,.20,'#8c969b')}B(x,5.9,1.36,1.15,.73,.04,'#bcaf95')}
  B(-8.1,-1.4,.8,2.2,.85,.065,'#c5b18c');for(let x of [-9,-7.2])for(let y of [-1.72,-1.08])B(x,y,.04,.05,.05,.76,'#c4c8c8');
  for(let x of [-8.65,-8.1,-7.55])this.stool(x,-2.2);

}

export function stool(x,y,parent=this.scene){
  const V=(a,b,c)=>new THREE.Vector3(a,b,c);
  this.cylinder(V(x,y,.54),V(x,y,.61),.28,.28,'#235ba7',parent);
  this.cylinder(V(x,y,.515),V(x,y,.54),.29,.29,'#bac0bf',parent);
  for(let a of [0,Math.PI/2,Math.PI,Math.PI*1.5])this.line([x+Math.cos(a)*.19,y+Math.sin(a)*.19,.52],[x+Math.cos(a)*.28,y+Math.sin(a)*.28,.03],.018,'#b7c2c7',parent);
  let ring=this.mesh(new THREE.TorusGeometry(.225,.014,8,32),this.mat('#b5c0c5',.8,.22),parent);ring.position.set(x,y,.23);
}

export function cable(points,color='#343a40',radius=.018,parent=this.scene){
  let curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  return this.mesh(new THREE.TubeGeometry(curve,28,radius,6,false),this.mat(color,0,.75),parent);
}
