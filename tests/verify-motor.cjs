// Integration tests for the V8 scheduler and actual Three.js object graph (no GPU required).
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const f of ['robot/engine.js','equipment/experiments.js','equipment/production.js','robot/runtime.js','production/order.js'])vm.runInThisContext(fs.readFileSync(f,'utf8'));
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})}),createElementNS:()=>({addEventListener(){},removeEventListener(){},set src(v){}}),querySelectorAll:()=>[],getElementById:()=>({textContent:''})};
(async()=>{
  const {MotorOrder,motorRoute,motorSpec,stationCode,sorter}=await import('../production/motors.js');
  const mk=(speed=[1,1,1.5,1])=>{const rs=Array.from({length:4},(_,i)=>new LabRuntime(i,'HOME'));motorRoute.forEach((id,i)=>rs[id].state.speed=speed[i]);return new MotorOrder(rs);};
  const advance=(o,predicate,max=50000)=>{for(let k=0;k<max&&!predicate();k++){assert.equal(o.status,'running',o.message);o.tick(.05);assert.notEqual(o.status,'error',o.message);assert.ok(o.buffers.every((b,i)=>!b||!o.reserved[i]));const tracked=[...o.lanes.map(l=>l.part).filter(Boolean),...o.buffers.filter(Boolean)];assert.equal(new Set(tracked).size,tracked.length,'Duplicate station/buffer owner');for(const r of o.runtimes){const q=r.state.robots[0].q;assert.ok(q.every((v,i)=>v>=LabLimits[i][0]&&v<=LabLimits[i][1]));assert.ok(kinematics(r.state.robots[0]).points.every(([x,y,z])=>Math.abs(x)<=2.05&&Math.abs(y)<=1.15&&z>=.69&&z<=2.84));}}assert.ok(predicate(),`Timeout ${o.message}`);};
  const lot=(n,all=false,seq=false,speed)=>{const o=mk(speed);o.start(n,all,seq);advance(o,()=>!o.active);assert.equal(o.status,'complete',o.message);assert.deepEqual(o.counts,Array(4).fill(n));assert.equal(o.passed+o.rejected,n);assert.equal(new Set([...o.output.OK,...o.output.NG]).size,n);assert.ok(o.parts.every(p=>p.rotor&&p.cap&&p.bolts.every(Boolean)&&p.boltPresent.every(Boolean)&&p.inspection&&p.result));assert.ok(o.parts.every(p=>p.forceCurve.length>0&&p.torqueCurves.length>=4&&p.testCurve.length>0));assert.ok(o.parts.filter(p=>p.result==='OK').every(p=>p.pressed&&p.inspection.rpm>=motorSpec.speedMin&&p.inspection.A<=motorSpec.currentMax&&p.inspection.mm_s<=motorSpec.vibrationMax));assert.ok(o.parts.every(p=>p.history.every((x,j)=>j===0||x.seconds>=p.history[j-1].seconds)));assert.ok(o.metrics.every(m=>m.busy<=o.elapsed+1e-6));assert.ok(o.buffers.every(b=>!b));assert.ok(o.traceCsv().includes(o.parts[0].code));console.log(`V8 lot ${n}${all?' all-NG':''}${seq?' sequential':''}: ${o.elapsed.toFixed(2)} s, OK=${o.passed}, NG=${o.rejected}, max robots=${o.maxParallel}, rework=${o.reworks}`);return o;};
  const one=lot(1);assert.equal(one.passed,1);
  const ten=lot(10);assert.equal(ten.passed,8);assert.equal(ten.reworks,1);
  const big=lot(24);assert.equal(big.passed,20);assert.equal(big.rejected,4);assert.equal(big.reworks,2);assert.equal(big.maxParallel,4);assert.ok(big.metrics.some(m=>m.blocked>0));
  const allNG=lot(24,true);assert.equal(allNG.rejected,24);assert.equal(allNG.passed,0);
  const serial=lot(12,false,true),pipe=lot(12),equal=lot(12,false,false,[1,1,1,1]);assert.equal(serial.maxParallel,1);assert.equal(pipe.maxParallel,4);assert.ok(pipe.elapsed<serial.elapsed&&pipe.elapsed<equal.elapsed);console.log(`V8 balanced pipeline saving ${((1-pipe.elapsed/serial.elapsed)*100).toFixed(1)}% vs sequential, ${((1-pipe.elapsed/equal.elapsed)*100).toFixed(1)}% vs equal-speed pipeline.`);
  const o=mk();o.start(10);advance(o,()=>o.elapsed>5&&o.parts[0].component!==null);const snap=()=>JSON.stringify([o.elapsed,o.parts.map(p=>[p.position,p.component,p.history]),o.runtimes.map(r=>r.state.robots[0].q),o.counts]);
  o.togglePause();const before=snap();o.tick(.05);assert.equal(snap(),before);assert.equal(o.status,'paused');o.togglePause();o.tick(.05);assert.notEqual(snap(),before);
  o.runtimes[2].toggleEstop();o.tick(.05);assert.equal(o.status,'interlock');const estopped=snap();for(let i=0;i<50;i++)o.tick(.05);assert.equal(snap(),estopped);assert.throws(()=>o.togglePause());o.runtimes[2].toggleEstop();assert.throws(()=>o.togglePause());o.runtimes[2].setServo(true);o.togglePause();assert.equal(o.status,'running');
  o.runtimes[1].toggleDoor();o.tick(.05);assert.equal(o.status,'interlock');o.runtimes[1].toggleDoor();o.runtimes[1].setServo(true);o.togglePause();
  for(const fault of ['sensor','supply','press','driver']){o.faultInput=fault;o.tick(.05);assert.equal(o.status,'fault');const frozen=snap();o.tick(.05);assert.equal(snap(),frozen);assert.throws(()=>o.togglePause());o.faultInput='none';o.togglePause();o.tick(.05);assert.equal(o.status,'running');}
  advance(o,()=>o.elapsed>40);o.runtimes[3].state.speed=.8;advance(o,()=>!o.active);assert.equal(o.passed+o.rejected,10);assert.equal(o.parts.filter(p=>p.result).length,10);console.log('V8: pause, E-stop + manual servo recovery, guard, four fault types, speed change, WIP conservation and trace verified.');
  assert.deepEqual(motorRoute.map(stationCode),['01','02','03','04']);
  assert.deepEqual(big.report().stations.map(s=>[s.station,s.cellId]),[[1,2],[2,1],[3,3],[4,0]]);
  const output=mk();output.start(3,true);
  advance(output,()=>output.sorting?.phase==='PUSH'&&output.sorting.face<.1);
  const stoppedPart=output.lanes[3].part;
  assert.ok(Math.abs(output.sorting.face-stoppedPart.position[1]-sorter.contact)<1e-9);
  assert.equal(stoppedPart.position[0],sorter.x);
  assert.equal(stoppedPart.position[2],sorter.z);
  assert.equal(output.rejected,0);
  output.runtimes[0].toggleEstop();output.tick(.05);
  const frozenPush=JSON.stringify([output.sorting,stoppedPart.position,output.elapsed]);
  for(let j=0;j<8;j++)output.tick(.05);
  assert.equal(JSON.stringify([output.sorting,stoppedPart.position,output.elapsed]),frozenPush);
  output.runtimes[0].toggleEstop();output.runtimes[0].setServo(true);output.togglePause();
  advance(output,()=>output.sorting?.phase==='TRAY_FULL');
  assert.equal(output.trays.NG,stoppedPart);
  assert.equal(output.rejected,1);
  advance(output,()=>!output.active);
  assert.equal(output.rejected,3);
  assert.ok(output.output.NG.every(p=>p.position[1]===sorter.ngY&&p.position[2]===sorter.ngZ));
  assert.equal(output.output.NG.filter(p=>!p.archived).length,1);
  output.start(4);
  output.parts.forEach(p=>p.fault='none');
  advance(output,()=>!output.active);
  assert.equal(output.passed,4);
  assert.ok(output.output.OK.every(p=>p.position[0]===sorter.okX&&p.position[1]===0));
  const recipes=mk();recipes.start(9);
  const checks=['press-offset','missing-bearing','press-unclamped','press-sensor','press-short','press','missing-screw','jammed-screw','torque-high'];
  recipes.parts.forEach((p,i)=>p.fault=checks[i]);
  advance(recipes,()=>!recipes.active);
  assert.equal(recipes.rejected,checks.length);
  assert.ok(recipes.parts.slice(0,4).every(p=>p.pressIssue&&p.forceCurve.length===0));
  assert.equal(recipes.parts[4].stroke,6);
  assert.equal(recipes.parts[6].boltPresent[1],false);
  assert.ok(recipes.parts[7].boltDepth[1]<1);
  console.log('V8 sorter: contact, frozen E-stop, receipt, tray exchange, repeat lots, all-OK and process reject recipes verified.');
  const interrupted=mk();interrupted.start(3);
  advance(interrupted,()=>interrupted.parts.some(p=>p.transit?.t>0));
  const transit=interrupted.parts.find(p=>p.transit?.t>0);
  const transitSnapshot=JSON.stringify(transit.transit);
  interrupted.end('stopped','Manual stop');interrupted.tick(.05);
  assert.equal(JSON.stringify(transit.transit),transitSnapshot);
  assert.equal(interrupted.status,'stopped');
  for(const failure of ['IK','collision']){
    const blocked=mk();blocked.start(1);
    const originalIK=globalThis.solveRobotPose, originalFK=globalThis.kinematics;
    try{
      if(failure==='IK')globalThis.solveRobotPose=()=>{throw Error('IK không có nghiệm');};
      else globalThis.kinematics=()=>({points:[[0,.6,1.25],[0,-.6,1.25]]});
      advance(blocked,()=>blocked.elapsed>=1.55);
      for(let step=0;step<10&&blocked.active;step++)blocked.tick(.05);
      assert.equal(blocked.status,'error');
      assert.match(blocked.message,failure==='IK'?/Trạm 01.*IK/:/Trạm 01.*Va chạm/);
      assert.equal(blocked.passed+blocked.rejected,0);
      assert.ok(blocked.parts[0].position);
    }finally{
      globalThis.solveRobotPose=originalIK;globalThis.kinematics=originalFK;
    }
  }
  const THREE=await import('../vendor/three.module.js');const {ThreeLabScene}=await import('../simulation/room.js');const {LAB_LAYOUT}=await import('../simulation/reference-room.js');const sceneOrder=mk();const room=Object.create(ThreeLabScene.prototype);Object.assign(room,{order:sceneOrder,scene:new THREE.Scene(),materials:new Map(),robotModels:[],belts:[],cells:[],keys:new Set(),states:sceneOrder.runtimes.map(r=>r.state),camera:new THREE.PerspectiveCamera(47,1,.08,100),controls:{target:new THREE.Vector3(),update(){}},renderer:{render(){}},view:'overview',selectedStation:null,canvas:{getBoundingClientRect:()=>({left:0,top:0,width:1000,height:1000})},ray:new THREE.Raycaster()});room.camera.up.set(0,0,1);room.buildRoom();room.buildStations();room.setView('overview',true);room.render(0);
  assert.deepEqual(room.cells.map(c=>[c.group.position.x,c.group.position.y,c.group.scale.x]),LAB_LAYOUT.map(c=>[c.x,c.y,c.scale]));assert.equal(room.robotModels.length,4);assert.ok(room.cells.every(c=>c.motorGroup.visible&&c.lineOnly.every(x=>!x.visible)&&c.partMeshes.every(x=>!x.visible)));assert.ok(room.robotModels.every(m=>m.motorTool.visible&&m.head.visible));
  sceneOrder.start(3);let lastComponent=null;for(let k=0;k<12000&&sceneOrder.active;k++){sceneOrder.tick(.05);if(k%7===0){room.render(k*50);for(const [p,m] of room.motorMeshes){assert.equal(m.userData.rotor.visible,p.rotor);assert.equal(m.userData.cap.visible,p.cap);assert.ok(m.userData.bolts.every((b,j)=>b.visible===p.boltPresent[j]));assert.ok(m.position.toArray().every(Number.isFinite));if(p.component){assert.ok(m.userData.component?.visible);lastComponent=m.userData.component;}}}}
  room.render(100000);assert.equal(sceneOrder.status,'complete');assert.equal(room.motorMeshes.size,3);assert.ok([...room.motorMeshes.values()].every(m=>m.userData.rotor.visible&&m.userData.cap.visible&&m.userData.bolts.every(b=>b.visible)&&m.userData.flag.visible));
  sceneOrder.start(1);advance(sceneOrder,()=>sceneOrder.parts[0].component!==null);room.render(100001);lastComponent=room.motorMeshes.get(sceneOrder.parts[0]).userData.component;sceneOrder.end('stopped','test');sceneOrder.clear();room.render(100002);assert.equal(room.motorMeshes.size,0);assert.equal(lastComponent.parent,null);room.setSelectedStation(2);room.setView('station2',true);room.render(100003);assert.ok(room.cells.every(c=>!c.motorGroup.visible));assert.ok(room.robotModels.every(m=>!m.motorTool.visible&&m.magnetic.visible));console.log('V8 scene graph: original LAB_LAYOUT, 4 visible robot tools, progressive assembly, all bolts, output flags, stop/reset cleanup and legacy practice restored.');
})().catch(e=>{console.error(e);process.exitCode=1});
