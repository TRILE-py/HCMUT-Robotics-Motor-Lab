const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const context=vm.createContext({});for(let file of ['robot/engine.js','equipment/experiments.js','robot/runtime.js','ui/training-ui.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
const {LabRuntime,LabProject,compileLabScript}=context;
async function drive(r){for(let i=0;i<15000;i++){r.tick(.05);await Promise.resolve();if(!r.running)return}throw Error('Motion timed out')}
(async()=>{
  let r=new LabRuntime(0,'ROBOT A\nMOVE P001\nCYCLE');assert.throws(()=>r.validateProgram(),/P001/);assert.throws(()=>r.capturePoint('P001'),/TEACH/);r.setMode('TEACH');assert.equal(r.state.speed,.25);r.capturePoint('P001');let saved=[...r.points.P001.q];r.manual((s,robot)=>robot.q[0]=20);assert.equal(r.points.P001.q[0],saved[0]);r.goPoint('P001');await drive(r);assert.deepEqual([...r.state.robots[0].q],saved);console.log('Taught points: independent copy, robot ownership and go-to motion verified.');
  let tip=context.kinematics(r.state.robots[0]).tip;r.jogCartesian(2,.01);await drive(r);let moved=context.kinematics(r.state.robots[0]).tip;assert.ok(Math.abs(moved[2]-tip[2]-.01)<.001);assert.equal(r.phase,'ready');
  for (const [frame, angle, direction] of [
    ['user', 90, [0, 1, 0]],
    ['tool', 0, context.kinematics(r.state.robots[0]).basis[0]]
  ]) {
    const before = context.kinematics(r.state.robots[0]).tip;
    r.jogCartesian(0, .01, frame, angle);
    await drive(r);
    const after = context.kinematics(r.state.robots[0]).tip;
    after.forEach((value, i) => assert.ok(Math.abs(value - before[i] - .01 * direction[i]) < .001));
  }
  const transfer = new LabRuntime(2, context.LabSamples.motion);
  transfer.run();
  let sawLift = false;
  for (let i = 0; i < 15000 && transfer.running; i++) {
    transfer.tick(.05);
    sawLift ||= transfer.state.mc.lift > 0;
    await Promise.resolve();
  }
  assert.equal(transfer.phase, 'complete');
  assert.ok(sawLift && transfer.state.mc.delivered > 0);
  assert.deepEqual([transfer.state.mc.angle, transfer.state.mc.slide, transfer.state.mc.lift], [0, 0, 0]);
  for (const [kind, halfWidth, halfHeight] of [[0, 7.6, 5.6], [1, 10.8, 5.2]]) {
    const width = 288, height = 110;
    const data = new Uint8ClampedArray(width * height * 4);
    const angle = Math.PI / 6;
    for (let y = 43; y < 67; y++) for (let x = 148; x < 175; x++) {
      const dx = x + .5 - 161.6, dy = y + .5 - 55;
      const u = dx * Math.cos(angle) - dy * Math.sin(angle);
      const v = dx * Math.sin(angle) + dy * Math.cos(angle);
      if (Math.abs(u) < halfWidth && Math.abs(v) < halfHeight) {
        data.fill(195, (y * width + x) * 4, (y * width + x) * 4 + 3);
      }
    }
    const measured = context.LabExperiments.measureCamera({ data, width, height });
    assert.equal(measured?.kind, kind);
    assert.ok(Math.abs(measured.angle - 30) < 6);
  }
  r.setSource('CYCLE');await r.run();assert.equal(r.phase,'error');assert.equal(r.state.cycles,0);assert.match(r.message,/AUTO/);r.setMode('AUTO');r.acknowledgeAlarm();r.setSource('MOVE P001\nCYCLE');r.run();await drive(r);assert.equal(r.phase,'complete');assert.equal(r.state.cycles,1);console.log('TEACH/AUTO interlocks, teach speed and Cartesian jog verified.');
  r.setSource('MOVE 90 40 -70 0 20 0');r.run();await Promise.resolve();r.tick(.05);r.setServo(false);await Promise.resolve();assert.equal(r.running,false);assert.equal(r.motion,null);assert.throws(()=>r.safe(),/Servo/);r.toggleDoor();assert.throws(()=>r.setServo(true),/cửa/);r.toggleDoor();r.setServo(true);assert.doesNotThrow(()=>r.safe());console.log('Servo off interrupts motion and refuses activation with an open guard.');
  r.points.P002={robot:1,q:[150,20,-55,0,35,0]};r.setSource('ROBOT A\nMOVE P002');assert.throws(()=>r.validateProgram(),/robot B/);r.setSource('POINT P003 A 5 20 -55 0 35 0\nROBOT A\nMOVE P003\nCYCLE');r.run();await drive(r);assert.equal(r.phase,'complete');assert.equal(r.points.P003.q[0],5);assert.equal(compileLabScript('REPEAT 2\nPOINT P004 A 0 20 -55 0 35 0\nMOVE P004\nEND').length,4);
  r.setSource('ROBOT A\nMOVE P001');let portable=LabProject.portableSource(r),fresh=new LabRuntime(1,portable);fresh.run();await drive(fresh);assert.equal(fresh.phase,'complete');assert.equal(fresh.points.P001.robot,0);console.log('POINT declarations and portable program export run without an external point library.');
  let backup={schema:'hcmut-lab-workspace',version:1,stations:Array.from({length:4},(_,id)=>({id,source:'CYCLE',points:{P001:{robot:0,q:saved}},mode:'AUTO',speed:1}))};assert.equal(LabProject.validateWorkspace(backup).length,4);let corrupt=JSON.parse(JSON.stringify(backup));corrupt.stations[3].points.P001.q[0]=999;assert.throws(()=>LabProject.validateWorkspace(corrupt),/P001/);backup.stations[0].source='# draft still being written';assert.equal(LabProject.validateWorkspace(backup)[0].source,backup.stations[0].source);console.log('Workspace validation accepts drafts and rejects malformed robot points before restoration.');
  let fault=new LabRuntime(3,'CONVEYOR ON\nWAIT SENSOR\nCONVEYOR OFF\nPICK');fault.state.sensorMode='off';fault.run();await drive(fault);assert.equal(fault.phase,'error');assert.ok(fault.state.alarm);assert.equal(fault.state.conveyor,false);fault.acknowledgeAlarm();assert.equal(fault.state.alarm,null);fault.setSource('WAIT SENSOR\nPICK');fault.state.sensorMode='on';fault.run();await drive(fault);assert.equal(fault.state.placed,0);assert.equal(fault.phase,'error');console.log('Sensor failure exercises raise alarms; a stuck signal cannot create or pick a nonexistent part.');
})().catch(e=>{console.error(e);process.exitCode=1});
