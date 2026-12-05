const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
for(const file of ['robot/engine.js','equipment/experiments.js','equipment/production.js','robot/runtime.js']){
  vm.runInThisContext(fs.readFileSync(file,'utf8'),{filename:file});
}

(async()=>{
  const {MotorOrder,motorRoute}=await import('../production/motors.js');
  const make=()=>new MotorOrder(motorRoute.map((_,i)=>new LabRuntime(i,LabProduction.source(i))));
  const advance=(order,until=()=>!order.active)=>{
    for(let i=0;i<40000&&!until();i++)order.tick(.05);
    assert.ok(until(),order.message);
  };
  const done=order=>{advance(order);assert.equal(order.status,'complete',order.message);};
  const edit=(o,stage,fn,points)=>o.setProgram(stage,fn(o.getPrograms(stage).source),points);

  for(let i=0;i<4;i++){
    const o=make();o.startProgram(i);done(o);
    assert.deepEqual(o.counts,motorRoute.map((_,j)=>+(i===j)));
    assert.ok(o.stationPassed(i,o.parts[0]),o.message);
  }
  const baseline=make();baseline.startProgram(0);done(baseline);
  const wait=make();
  edit(wait,0,s=>s.replace('SPEED PANEL','SPEED PANEL\nREPEAT 2\nWAIT 1.5\nEND'));
  wait.startProgram(0);done(wait);
  assert.ok(Math.abs(wait.elapsed-baseline.elapsed-3)<.051);
  const slow=make();
  edit(slow,0,s=>s.replace('SPEED PANEL','SPEED 50'));
  slow.startProgram(0);done(slow);
  assert.ok(slow.elapsed>baseline.elapsed*1.9);

  const points=make(),target=[.28,.06,1.99];
  edit(points,3,s=>s.replace('MOVEJ CAMERA_1','MOVEJ CUSTOM\nWAIT 2\nMOVEJ CAMERA_1'),{CUSTOM:{tcp:target}});
  points.startProgram(3);
  advance(points,()=>points.lanes[3].action?.dwell||!points.active);
  assert.equal(points.status,'running',points.message);
  const position=kinematics(points.runtimes[motorRoute[3]].state.robots[0]).tip;
  assert.ok(Math.hypot(...position.map((v,i)=>v-target[i]))<.002);
  done(points);
  assert.throws(()=>edit(points,3,s=>s,{OUTSIDE:{tcp:[4,0,1.7]}}),/ngoài vùng/);
  assert.throws(()=>edit(points,3,s=>s,{BAD:{tcp:target,q:[999,0,0,0,0,0]}}),/khớp/);
  assert.throws(()=>edit(points,0,s=>s.replace('MOVEJ PICK_APPROACH','MOVEJ __PROTO__')),e=>e.line===6);
  assert.throws(()=>edit(points,0,s=>s.replace('SPEED PANEL','SPEED')),e=>e.line===3);
  assert.throws(()=>edit(points,0,()=> 'WAIT PART\nREPEAT 2\nWAIT 0'),/Thiếu END/);
  assert.throws(()=>edit(points,2,s=>s.replace('SCREW 3','SCREW 1')),/nhiều lần/);

  const reversed=make();
  edit(reversed,2,s=>s.replace('SCREW 1\nSCREW 3\nSCREW 2\nSCREW 4','SCREW 4\nSCREW 2\nSCREW 3\nSCREW 1'));
  reversed.startProgram(2);done(reversed);
  assert.deepEqual(reversed.parts[0].torqueCurves.map(c=>c.bolt),[4,3,2,1]);

  const omitted=make();
  omitted.setProgram(0,'WAIT PART\nTRANSFER NEXT');
  edit(omitted,2,s=>s.replace('SCREW 4\n',''));
  omitted.start(1);done(omitted);
  assert.equal(omitted.rejected,1);
  assert.equal(omitted.parts[0].rotor,false);
  assert.equal(omitted.parts[0].bolts[3],false);
  assert.match(omitted.parts[0].inspection.reason,/Thiếu linh kiện/);
  assert.ok(!omitted.parts[0].history.some(h=>h.station===1&&h.event.includes('Hoàn thành')));
  omitted.setProgram(0,omitted.defaultPrograms[0],{});
  omitted.setProgram(2,omitted.defaultPrograms[2],{});
  omitted.start(1);done(omitted);assert.equal(omitted.passed,1);

  const pressure=make();
  edit(pressure,1,s=>s.replace('CLAMP ON\n',''));
  pressure.startProgram(1);advance(pressure);
  assert.equal(pressure.status,'error');
  assert.match(pressure.message,/Dòng .*Đồ gá chưa kẹp/);
  assert.equal(pressure.parts[0].forceCurve.length,0);
  const malformed=make();
  edit(malformed,0,s=>s.replace('MOVEL PICK_CONTACT\n',''));
  malformed.startProgram(0);advance(malformed);
  assert.match(malformed.message,/Đầu gắp chưa đến/);

  const stepped=make();
  stepped.stepProgram(0);
  assert.equal(stepped.status,'paused');
  assert.deepEqual([...stepped.lanes[0].execution.completed],[2]);
  stepped.stepProgram(0);assert.deepEqual([...stepped.lanes[0].execution.completed],[2,3]);
  stepped.stepProgram(0);stepped.stepProgram(0);stepped.stepProgram(0);
  assert.equal(stepped.status,'running');
  assert.throws(()=>stepped.setProgram(0,stepped.defaultPrograms[0]),/Dừng chu trình/);
  stepped.tick(.05);stepped.togglePause();
  const r=stepped.runtimes[motorRoute[0]], from=[...r.state.robots[0].q],t=stepped.elapsed;
  stepped.tick(.05);assert.equal(stepped.elapsed,t);assert.deepEqual(r.state.robots[0].q,from);
  stepped.togglePause();
  for(const type of ['estop','door','servo']){
    const q=[...r.state.robots[0].q];
    r.state[type]=type!=='servo';stepped.tick(.05);
    assert.equal(stepped.status,'interlock');assert.deepEqual(r.state.robots[0].q,q);
    r.state.estop=r.state.door=false;
    assert.throws(()=>stepped.togglePause(),/servo/);
    r.setServo(true);stepped.togglePause();
  }
  done(stepped);

  const blocked=make();
  edit(blocked,1,s=>s.replace('SPEED PANEL','SPEED PANEL\nWAIT 30'));
  blocked.start(12);
  advance(blocked,()=>blocked.lanes[0].action?.label.startsWith('BLOCKED')||!blocked.active);
  assert.equal(blocked.status,'running');assert.ok(blocked.buffers[0]);
  done(blocked);assert.equal(blocked.passed+blocked.rejected,12);
  console.log('V8.1: 4 isolated programs, waits/speed/points, syntax, reordering, skipped operations, press guard, step, pause, interlocks, full buffer, restore and 12-product pipeline passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
