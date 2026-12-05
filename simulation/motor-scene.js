// The room shell, robot bases and kinematic meshes are not altered.
import * as THREE from '../vendor/three.module.js';
import { LAB_LAYOUT } from './reference-room.js';
import { motorRoute, work, supply, screwSupply, boltOffsets, motorLabels, sorter } from '../production/motors.js';
const V=(...a)=>new THREE.Vector3(...a);
const colors={blue:'#23658b',steel:'#a9b7c0',dark:'#374853',orange:'#c79049',green:'#328a70',red:'#b44945'};
const group=parent=>{let g=new THREE.Group();parent.add(g);return g;};
function ring(scene,parent,outer,inner,height,color,z=0,holes=[]){
  const shape=new THREE.Shape(),hole=new THREE.Path();shape.absarc(0,0,outer,0,Math.PI*2,false);hole.absarc(0,0,inner,0,Math.PI*2,true);shape.holes.push(hole);for(const [x,y,r] of holes){const h=new THREE.Path();h.absarc(x,y,r,0,Math.PI*2,true);shape.holes.push(h);}
  const mesh=scene.mesh(new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:24}),scene.mat(color,.48,.42),parent);mesh.position.z=z;return mesh;
}
function cyl(scene,parent,x,y,z,h,r,color){return scene.cylinder(V(x,y,z),V(x,y,z+h),r,r,color,parent);}
function rotor(scene,parent){const g=group(parent);cyl(scene,g,0,0,0,.265,.023,'#d5dbe0');cyl(scene,g,0,0,.032,.15,.087,'#798b99');for(let i=0;i<12;i++){let a=i*Math.PI/6;scene.box(.083*Math.cos(a),.083*Math.sin(a),.032,.011,.011,.15,'#be9153',g);}return g;}
function cap(scene,parent){let g=group(parent);ring(scene,g,.175,.032,.024,'#aebec9',0,boltOffsets.map(([x,y])=>[x,y,.011]));ring(scene,g,.054,.024,.035,'#d4dce0');ring(scene,g,.043,.035,.035,'#566b78');return g;}
function looseScrew(scene,parent){const g=group(parent);cyl(scene,g,0,0,0,.018,.009,'#a6b0b5');cyl(scene,g,0,0,.018,.010,.013,'#384955');scene.box(0,0,.027,.015,.004,.002,'#d0dae1',g);return g;}
function makeMotor(scene,parent){
  let g=group(parent);ring(scene,g,.157,.103,.195,colors.blue);ring(scene,g,.162,.026,.018,'#7d929f');ring(scene,g,.175,.103,.018,'#879ba9',.182,boltOffsets.map(([x,y])=>[x,y,.011]));ring(scene,g,.102,.093,.145,'#bd8040',.025);ring(scene,g,.054,.023,.023,'#d2d8dd',.008);
  // Stator housing cooling fins; open top until rotor and cap are installed.
  for(let i=0;i<16;i++){let a=i*Math.PI/8;const f=scene.box(.163*Math.cos(a),.163*Math.sin(a),.025,.024,.014,.145,colors.blue,g);f.rotation.z=a;}
  for(let i=0;i<4;i++)ring(scene,g,.16,.103,.009,'#587f95',.04+i*.04);
  scene.box(0,.165,.045,.115,.075,.090,'#405866',g);scene.box(0,.169,.135,.125,.085,.012,'#99abb3',g);
  const r=rotor(scene,g);r.position.z=.018;r.visible=false;const c=cap(scene,g);c.position.z=.212;c.visible=false;
  const bolts=boltOffsets.map(([dx,dy])=>{const b=group(g);b.position.set(dx,dy,.245);cyl(scene,b,0,0,-.018,.018,.009,'#a6b0b5');cyl(scene,b,0,0,0,.010,.013,'#384955');scene.box(0,0,.009,.015,.004,.002,'#d0dae1',b);b.visible=false;return b;});
  const flag=scene.box(0,-.162,.08,.10,.012,.045,'#9eabb0',g);flag.visible=false;
  g.userData={rotor:r,cap:c,bolts,flag};g.traverse(o=>{if(o.isMesh)o.userData.ignorePicking=true;});return g;
}
// Dựng thiết bị trong hệ local của ô robot; dùng cùng cấu hình hình học với điều phối V8.
export function buildMotorCell(scene,cell,index){
  const stage=motorRoute.indexOf(index),g=group(cell.group);g.visible=false;cell.motorGroup=g;
  const B=(...a)=>scene.box(...a,g),L=(a,b,r,c)=>scene.line(a,b,r,c,g);
  const [x,y,z]=work;
  // Locating jaws at the belt edges; keep the center free for transport.
  cell.motorClamps=[-1,1].map(side=>{B(x,side*.265,z-.045,.40,.09,.045,colors.dark);return B(x,side*.205,z,.20,.035,.055,'#b8c8ce');});
  scene.wallSign(motorLabels[stage],0,-1.438,2.88,3.45,.21,'#fff','#155675',55,g);
  if(stage!==3)scene.wallSign(['CẤP ROTOR','CẤP NẮP / VÒNG BI','BỘ CẤP VÍT'][stage],supply[0],supply[1]-.27,.79,.49,.095,'#fff','#24536b',68,g);else scene.wallSign('TEST ĐIỆN / CƠ',.30,.45,1.49,.40,.08,'#fff','#24536b',72,g);
  if(stage<2){B(supply[0],supply[1],.695,.40,.34,.050,'#8194a3');B(supply[0],supply[1],.745,.51,.45,.064,'#506777');ring(scene,g,.175,.10,.016,'#a0aeb7',.809).position.set(supply[0],supply[1],.809);}
  if(stage===0){ // Small fixed camera beside the station, not over the insertion path.
    B(.95,.48,1.34,.07,.07,.70,'#aabcc4');B(.85,.47,2.0,.25,.12,.10,colors.dark);L([.85,.43,1.99],[.85,.37,1.99],.038,'#19262e');
    B(supply[0]+.245,supply[1],.825,.035,.40,.12,'#627b88');
  }
  if(stage===1){
    // Press parks at x=1.02 until the robot has withdrawn. Its tool is independent of robot motion.
    for(const xx of [x-.24,1.28])B(xx,.48,z,.075,.075,.93,'#667d8c');
    B(.65,.48,2.24,1.31,.16,.10,'#8194a2');B(.65,.22,2.24,1.31,.08,.08,'#acbdc8');
    const carriage=group(g);carriage.position.set(1.02,0,0);B(1.02,.28,2.32,.27,.43,.08,'#445b6e');scene.box(0,.08,2.16,.21,.31,.14,'#536f84',carriage);cyl(scene,carriage,0,0,1.99,.25,.071,'#304a61');const ram=group(carriage);cyl(scene,ram,0,0,1.86,.23,.029,'#d2dce4');ring(scene,ram,.14,.05,.035,'#61727e',1.825);cell.motorPress={carriage,ram};
    scene.wallSign('SERVO PRESS · kN',.76,.35,2.43,.68,.10,'#fff','#536f84',73,g);
  }
  if(stage===2){B(supply[0],supply[1],.695,.49,.41,.24,colors.dark);B(supply[0],supply[1],.935,.41,.35,.024,'#7894a6');for(let j=0;j<5;j++)cyl(scene,g,supply[0]-.14+.07*j,supply[1]+.11,.96,.035,.012,'#d2d9dd');ring(scene,g,.028,.014,.005,'#283d4a',.959).position.set(screwSupply[0],screwSupply[1],.959);scene.wallSign('SCREW FEEDER',supply[0],supply[1]-.22,.87,.45,.085,'#fff','#2f536b',80,g);}
  if(stage===2){cell.motorHose=Array.from({length:5},()=>scene.line([0,0,0],[0,0,1],.013,'#c6a259',g));}
  if(stage===3){
    B(.30,.62,1.34,.45,.33,.16,'#526b7b');B(.30,.62,1.50,.35,.23,.06,'#244354');
    const probe=group(g);probe.position.set(.30,.44,1.43);scene.box(0,0,0,.15,.25,.08,'#a7bac6',probe);for(let dx of [-.045,0,.045])scene.line([dx,0,.036],[dx,-.18,.036],.008,'#e7bf4d',probe);cell.motorProbe=probe;
    const {x,z,releaseY,ngY,ngZ,okX,halfAperture}=sorter;
    const rail=(a,b,y)=>B((a+b)/2,y,1.29,b-a,.05,.075,'#b8cad7');
    rail(-1.85,x-halfAperture,-.35);rail(x+halfAperture,okX+.23,-.35);
    rail(-1.85,x-halfAperture,.35);rail(x+halfAperture,okX+.23,.35);
    B(x,(-.25+releaseY)/2,z-.04,.46,-.25-releaseY,.04,'#a5b8c4');
    const chuteEnd=ngY+sorter.bodyHalfWidth;
    const run=releaseY-chuteEnd,rise=z-ngZ,angle=Math.atan2(rise,run);
    const chute=B(x,(releaseY+chuteEnd)/2+.018*Math.sin(angle),(z+ngZ)/2-.018,.46,Math.hypot(run,rise),.036,'#a5b8c4');
    chute.rotation.x=angle;chute.position.z-=.018*Math.cos(angle);
    B((1.71+okX)/2,0,z-.06,okX-1.71,.49,.06,'#47616f');
    for(const [cx,cy,level,color,label] of [[okX,0,z,colors.green,'OK'],[x,ngY,ngZ,colors.red,'NG']]){
      B(cx,cy,level-.04,.46,.43,.04,color);
      if(label==='OK')B(cx+.22,cy,level,.02,.43,.07,color);
      else B(cx,cy-.21,level,.46,.02,.07,color);
      for(const dx of [-.19,.19])B(cx+dx,cy,.70,.046,.046,level-.74,'#7a909e');
      scene.wallSign(label,cx,cy-.229,level-.02,.26,.073,'#fff',color,110,g);
    }
    for(const y of [.52,.98]){
      B(x,y,.695,.065,.065,z-.76,'#7a909e');
      B(x,y,z-.065,.18,.14,.045,'#536f84');
    }
    L([x,.39,z+.025],[x,1.08,z+.025],.057,'#668395');

    const shoe=group(g);
    scene.box(0,.02,-.018,.23,.04,.036,'#cf963e',shoe);
    const rod=L([x,0,z+.025],[x,1,z+.025],.018,'#b4bec5');
    const sensor=B(x+.21,.25,z+.029,.035,.048,.046,'#475666');
    cell.motorDiverter={shoe,rod,sensor};

  }
  g.traverse(o=>{if(o.isMesh)o.userData.station=index;});
  // Replace the end effector, not the robot or its kinematics.
  const model=scene.robotModels.find(m=>m.id===index),tool=group(model.head);tool.visible=false;model.motorTool=tool;
  cyl(scene,tool,0,0,-.055,.11,.072,colors.dark);
  if(stage<2){scene.box(0,0,-.10,.15,.095,.055,'#6c8799',tool);model.motorJaws=[-1,1].map(side=>{const jaw=group(tool);jaw.position.x=side*.07;scene.box(0,0,-.18,.025,.068,.09,'#bbc8d0',jaw);scene.box(-side*.017,0,-.183,.038,.06,.02,'#586a75',jaw);return jaw;});}
  if(stage===2){cyl(scene,tool,0,0,-.13,.09,.046,'#d4a24e');const bit=group(tool);cyl(scene,bit,0,0,-.18,.06,.009,'#e0e6e9');scene.box(0,0,-.167,.027,.008,.018,'#a4b5bf',bit);model.motorBit=bit;}
  if(stage===3){scene.box(0,0,-.145,.135,.115,.11,'#263c49',tool);cyl(scene,tool,0,0,-.180,.035,.038,'#111e29');ring(scene,tool,.049,.039,.005,'#84cae3',-.18);}
  tool.traverse(o=>{if(o.isMesh){o.userData.robot=0;o.userData.station=index;}});
}
export function updateMotorCell(scene,cell,index,visible){
  cell.motorGroup.visible=visible;const i=motorRoute.indexOf(index),lane=scene.order?.lanes?.[i];
  const model=scene.robotModels.find(m=>m.id===index);model.motorTool.visible=visible;
  if(visible){model.vacuum.visible=false;model.magnetic.visible=false;
    if(model.motorJaws){const gap=i===0?(model.robot.grip?.027:.067):(model.robot.grip?.174:.202);model.motorJaws.forEach((j,k)=>j.position.x=(k===0?-1:1)*gap);}
    if(model.motorBit)model.motorBit.rotation.z=lane?.part?.toolSpin??0;
    if(cell.motorHose){const w=model.head.position;const end=V(.049,0,.015).applyQuaternion(model.head.quaternion).add(w);const a=V(supply[0],supply[1],1.00);const points=[a,V(a.x+.10,a.y,1.45),V(a.x+.15,a.y-.05,2.05),V((a.x+end.x)/2,.70,Math.min(2.82,Math.max(2.25,end.z+.25))),V(end.x+.04,end.y+.12,end.z+.16),end];cell.motorHose.forEach((m,j)=>{const d=points[j+1].clone().sub(points[j]);m.position.copy(points[j]).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.clone().normalize());m.scale.y=Math.max(.001,d.length());});}
    if(cell.motorPress){
      cell.motorPress.carriage.position.x=1.02-(1.02-work[0])*(lane?.pressTravel??0);
      const approach=(1.825-(work[2]+.247))*(lane?.pressApproach??0);
      const insertion=.012*(lane?.press??0);
      cell.motorPress.ram.position.z=-(approach+insertion)*(1-(lane?.pressReturn??0));
    }
    const clamped=i===1?lane?.clamp:i===3?lane?.probe:0;
    cell.motorClamps.forEach((jaw,j)=>jaw.position.y=(j===0?-1:1)*(.205-.013*(clamped??0)));
    if(cell.motorProbe)cell.motorProbe.position.y=.44-.08*(lane?.probe??0);
    if(cell.motorDiverter){
      const {shoe,rod,sensor}=cell.motorDiverter,state=scene.order.sorting;
      const face=state?.face??sorter.retracted,anchor=.46;
      shoe.position.set(sorter.x,face,sorter.z+.025);
      rod.position.y=(anchor+face+.04)/2;
      rod.scale.y=anchor-face-.04;
      sensor.material=scene.mat(state?.sensor?'#50e8bb':'#475666');
    }
  }
}
// Chuyển tọa độ local sang world qua LAB_LAYOUT; nội suy world giữa hai ô khi phôi đang bàn giao.
export function renderMotors(scene){
  const order=scene.order;if(scene.motorSerial!==order.serial){scene.motorMeshes?.forEach(m=>{m.userData.component?.removeFromParent();m.userData.component?.traverse(o=>o.geometry?.dispose());m.removeFromParent();m.traverse(o=>o.geometry?.dispose());});scene.motorMeshes=new Map();scene.motorSerial=order.serial;}
  const scale=LAB_LAYOUT[0].scale;
  const world=(stage,p)=>{const c=LAB_LAYOUT[motorRoute[stage]];return V(c.x+p[0]*scale,c.y+p[1]*scale,p[2]*scale);};
  for(const p of order.parts){if(!p.position)continue;let m=scene.motorMeshes.get(p);
    if(!m){m=makeMotor(scene,scene.scene);m.scale.setScalar(scale);scene.motorMeshes.set(p,m);}
    m.visible=!p.archived&&scene.isParcelView();m.position.copy(p.transit?world(p.transit.fromStage,p.transit.from).lerp(world(p.transit.stage,p.transit.to),p.transit.t):world(p.stage,p.position));
    const u=m.userData;u.rotor.visible=p.rotor;u.rotor.rotation.z=p.spin??0;u.cap.visible=p.cap;u.cap.position.z=.212-.012*(p.pressProgress??0);
    u.bolts.forEach((b,j)=>{b.visible=p.boltPresent[j];b.position.z=.245-.020*(p.boltDepth?.[j]??0);b.rotation.z=(p.boltDepth?.[j]??0)*3*Math.PI;});
    u.flag.visible=Boolean(p.inspection);if(p.inspection)u.flag.material=scene.mat(p.inspection.reason?colors.red:colors.green);
    if(p.component){
      if(u.component&&u.componentKind!==p.component.kind){u.component.removeFromParent();u.component.traverse(o=>o.geometry?.dispose());u.component=null;}
      if(!u.component){u.componentKind=p.component.kind;u.component=p.component.kind==='rotor'?rotor(scene,scene.scene):p.component.kind==='cap'?cap(scene,scene.scene):looseScrew(scene,scene.scene);u.component.scale.setScalar(scale);u.component.traverse(o=>{if(o.isMesh)o.userData.ignorePicking=true;});}
      u.component.visible=m.visible;u.component.position.copy(world(p.stage,p.component.position));
    }else if(u.component){u.component.removeFromParent();u.component.traverse(o=>o.geometry?.dispose());u.component=null;}
  }
}
