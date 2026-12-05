const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({});for(let f of ['robot/engine.js','equipment/experiments.js','robot/runtime.js'])vm.runInContext(fs.readFileSync(f,'utf8'),context);globalThis.kinematics=context.kinematics;
for (const name of ['labTool','labPartSizes','labPartTcpZ','labPartSlot']) globalThis[name] = context[name];
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})}),createElementNS:()=>({addEventListener(){},removeEventListener(){},set src(v){}}),querySelectorAll:()=>[],getElementById:()=>({textContent:''})};
(async()=>{const THREE=await import('../vendor/three.module.js');const {ThreeLabScene}=await import('../simulation/room.js');let room=Object.create(ThreeLabScene.prototype);Object.assign(room,{scene:new THREE.Scene(),materials:new Map(),robotModels:[],belts:[],cells:[],keys:new Set(),states:Array.from({length:4},()=>context.createLabState()),camera:new THREE.PerspectiveCamera(47,1,.08,100),controls:{target:new THREE.Vector3(),update(){}},renderer:{render(){}},canvas:{getBoundingClientRect:()=>({left:0,top:0,width:1000,height:1000})},ray:new THREE.Raycaster()});room.camera.up.set(0,0,1);room.buildRoom();room.buildStations();assert.equal(room.robotModels.length,4);assert.equal(room.robotModels.filter(m=>m.active).length,4);assert.equal(room.cells.length,4);assert.equal(new Set(room.cells.map(cell=>cell.group.position.y)).size,1);assert.ok(room.states.every(state=>state.robots.length===1));
for(let view of ['overview','dollhouse','walk','cell','top','front','station0','station1','station2','station3']){room.setView(view,true);room.render(1000)}
room.setView('top',true);assert.equal(room.ceiling.visible,false);assert.equal(room.rightWall.visible,false);room.setView('overview',true);assert.equal(room.ceiling.visible,false);assert.ok(room.camera.position.z>4.6);room.setView('walk',true);assert.equal(room.ceiling.visible,true);for(let i=0;i<4;i++){room.states[i].door=true;room.states[i].robots[0].q[0]=40+i;room.setSelectedStation(i);room.render(2000);assert.equal(room.cells[i].door.rotation.z,-1.15);assert.equal(room.cells[i].outline.visible,true);assert.equal(room.robotModels[i].robot,room.states[i].robots[0]);}
// Actual raycast through a robot link, not a mocked selection callback.
room.scene.updateMatrixWorld(true);for(let i=0;i<4;i++){let mesh=room.robotModels[i].pieces[1].link;let target=mesh.localToWorld(new THREE.Vector3(.14,0,0));room.camera.position.copy(mesh.localToWorld(new THREE.Vector3(.14,0,.55)));room.camera.lookAt(target);room.camera.updateMatrixWorld(true);let hit=room.pickStation({clientX:500,clientY:500});assert.equal(hit?.station,i,`Raycast failed for station ${i+1}`);assert.equal(hit?.robot,0)}
for (const [index, cell] of room.cells.entries()) {
  let pendant;
  cell.group.traverse(object => { if (!pendant && object.userData.component === 'pendant') pendant = object; });
  assert.ok(pendant);
  const target = pendant.getWorldPosition(new THREE.Vector3());
  room.camera.position.copy(target).add(new THREE.Vector3(0, -.45, 0));
  room.camera.lookAt(target);
  assert.equal(room.pickStation({clientX:500,clientY:500})?.component, 'pendant');
  assert.equal(room.pickStation({clientX:500,clientY:500})?.station, index);
}
const model = room.robotModels[0];
const lowerArm = model.pieces[1].link;
const holeOrigin = lowerArm.localToWorld(new THREE.Vector3(-.024,0,.55));
const holeTarget = lowerArm.localToWorld(new THREE.Vector3(-.024,0,0));
const holeRay = new THREE.Raycaster(holeOrigin,holeTarget.sub(holeOrigin).normalize());
assert.equal(holeRay.intersectObject(lowerArm,false).length,0);
const originalPose = [...model.robot.q];
const toolUp = () => new THREE.Vector3(0, 0, 1).applyQuaternion(model.head.quaternion);
const originalUp = toolUp();
model.robot.q[3] += 30;
room.updateRobot(model, 3000);
assert.ok(toolUp().distanceTo(originalUp) > .1, 'J4 rotates the downstream wrist');
const wristPosition = model.head.position.clone();
const wristUp = toolUp();
const wristForward = new THREE.Vector3(1, 0, 0).applyQuaternion(model.head.quaternion);
model.robot.q[5] += 45;
room.updateRobot(model, 3000);
assert.ok(model.head.position.distanceTo(wristPosition) < 1e-9, 'J6 spins about the flange');
assert.ok(toolUp().distanceTo(wristUp) < 1e-9);
assert.ok(new THREE.Vector3(1, 0, 0).applyQuaternion(model.head.quaternion).distanceTo(wristForward) > .1);
model.robot.q = originalPose;
const part = room.states[0].parts[0];
part.kind = 1;
room.render(3000);
const beltPart = room.cells[0].partMeshes[0];
assert.equal(beltPart.position.z, globalThis.labTool.beltSurface);
model.robot.held = part;
model.robot.grip = true;
room.render(3000);
assert.ok(model.held.visible);
assert.equal(model.held.children[0].geometry, beltPart.children[0].geometry);
const poleBottom = new THREE.Box3().setFromObject(model.pole).min.z;
const heldTop = new THREE.Box3().setFromObject(model.held).max.z;
assert.ok(Math.abs(poleBottom-heldTop) < 1e-6);
globalThis.LabOrderRoute = [2, 1, 3, 0];
globalThis.LabOrderCapacity = 2;
room.order = { links: [[{ part, progress: 1 }], [], []] };
room.renderOrderBelt();
for (const [index, zone] of room.orderZones.entries()) {
  const source = room.cells[globalThis.LabOrderRoute[index]].group;
  const target = room.cells[globalThis.LabOrderRoute[index + 1]].group;
  assert.equal(zone.from, source.position.x + .22 * source.scale.x);
  assert.equal(zone.to, target.position.x - 1.5 * target.scale.x);
  assert.equal(zone.y, source.position.y);
  assert.equal(zone.y, target.position.y);
  assert.equal(zone.surface, labTool.beltSurface * target.scale.z);
  assert.ok(zone.to > zone.from);
}
assert.ok(room.orderZones[0].meshes[0].visible);
assert.equal(room.orderZones[0].meshes[0].position.x, room.orderZones[0].to);
let count=0;room.scene.traverse(o=>{if(o.isMesh){count++;assert.ok(o.position.toArray().every(Number.isFinite));assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))}});console.log(`Room: ${count} meshes, 4 controllable robots, 4 independent cells, real raycasts select robots and pendants.`);
const { LabParcelOrder, exportCabinet, rejectCapacity, parcelSurface } = await import('../production/parcels.js');
globalThis.solveRobotPose = context.solveRobotPose;
const runtimes = Array.from({ length: 4 }, (_, index) => new context.LabRuntime(index));
room.states = runtimes.map(runtime => runtime.state);
room.orderZones[0].meshes[0].visible = false;
const order = room.order = new LabParcelOrder(runtimes);
order.start(24);
assert.equal(order.stageStatuses[1], 'Chờ kiện từ trạm cấp');
order.tick(.05);
order.togglePause();
assert.match(order.stageStatuses[0], /^Tạm dừng · /);
const elapsed = order.elapsed;
order.tick(.05);
assert.equal(order.elapsed, elapsed);
order.togglePause();
let parallel = 0;
let observedCartonGrip = false;
let openedCabinet = false;
let verticalCabinetSamples = 0;
for (let frame = 0; frame < 5000 && order.active; frame++) {
  order.tick(.05);
  parallel = Math.max(parallel, order.busyStages.length);
  assert.equal(runtimes[1].state.robots[0].grip, false);
  openedCabinet ||= order.cabinetOpening === 1;
  const stackRobot = runtimes[0].state.robots[0];
  if (stackRobot.grip) {
    observedCartonGrip = true;
    assert.equal(order.cabinetOpening, 1);
    const {tip: [x, y, z], basis} = kinematics(stackRobot);
    assert.ok(Math.hypot(basis[2][0], basis[2][1], basis[2][2] - 1) < 1e-9);
    if (Math.abs(x - (exportCabinet[0] - .16)) < 1e-9 &&
        Math.abs(y - (exportCabinet[1] - .12)) < 1e-9) verticalCabinetSamples++;
    const carton = order.inbox[3];
    assert.ok(Math.abs(carton.position[0] - x) < 1e-6);
    assert.ok(Math.abs(carton.position[1] - y) < 1e-6);
    assert.ok(Math.abs(carton.position[2] + .319 + labTool.faceOffset - z) < 1e-6);
  }
  if (frame % 10 === 0) room.render(3000 + frame * 50);
}
room.render(6000);
assert.equal(order.status, 'complete');
assert.deepEqual(order.counts, [24, 24, 15, 3]);
assert.ok(parallel >= 3);
assert.ok(observedCartonGrip);
assert.ok(openedCabinet);
assert.ok(verticalCabinetSamples > 2);
assert.equal(order.cabinetOpening, 0);
assert.equal(order.report().stored, 3);
assert.deepEqual(order.cartons.map(carton => carton.cabinetSlot), [1, 2, 3]);
assert.deepEqual(order.rejectTrays.map(tray => tray.length), [5, 4, 0, 0, 0]);
room.setView('export', true);
room.render(6000);
assert.equal(room.robotModels.find(robot => robot.id === 0).vacuum.visible, true);
assert.equal(room.robotModels.find(robot => robot.id === 1).head.visible, false);
room.camera.aspect = 2;
room.camera.updateProjectionMatrix();
room.camera.lookAt(room.controls.target);
room.camera.updateMatrixWorld(true);
assert.equal(order.rejected, 9);
assert.deepEqual(order.cartons.map(carton => carton.parcels.length), [6, 6, 3]);
assert.equal(room.parcelMeshes.size, 27);
room.scene.updateMatrixWorld(true);
for (const carton of order.cartons) {
  assert.equal(carton.stage, 3);
  assert.equal(carton.position[2], exportCabinet[2]);
  const top = room.parcelMeshes.get(carton).position.clone().add(new THREE.Vector3(0, 0, .319 * room.cells[0].group.scale.z));
  const projected = top.clone().project(room.camera);
  assert.ok(Math.abs(projected.x) < .85 && Math.abs(projected.y) < .85);
  {
    const origin = room.camera.position;
    const ray = new THREE.Raycaster(origin, top.clone().sub(origin).normalize());
    const hit = ray.intersectObjects(room.scene.children, true)
      .find(({ object }) => room.isVisible(object) && !object.material.transparent);
    assert.ok(hit?.object.parent === room.parcelMeshes.get(carton).userData.lid, JSON.stringify({number: carton.number, hit: hit?.point, distance: hit?.distance, toTop: origin.distanceTo(top), mesh: hit?.object.geometry.type}));
  }
  assert.equal(room.parcelMeshes.get(carton).userData.lid.visible, true);
}
assert.ok(order.parts.filter(part => part.inspection.reason).every(part => part.stage === 1 && !part.carton));
assert.deepEqual(new Set(order.parts.map(part => part.inspection.reason)),
  new Set([null, 'tear', 'seal', 'crush']));
assert.equal(order.report().cartons.flatMap(carton => carton.parcels).length, 15);
const trace = order.traceCsv();
assert.ok(trace.startsWith('\uFEFF"Mã kiện"'));
assert.match(trace, /"DH1-001","OK","Ngoại quan đạt","1","1","[\d.]+","Tủ xuất hàng/);
assert.match(trace, /"DH1-003","NG","Rách mặt kiện","","","[\d.]+","Xi lanh gạt/);
console.log(`Parcel lot (default, 24): ${order.elapsed.toFixed(2)} simulated seconds.`);
order.start(4);
room.render(6001);
assert.equal(room.parcelMeshes.size, 1);
runtimes[1].state.door = true;
order.tick(.05);
assert.equal(order.status, 'stopped');
assert.match(order.message, /Trạm 02: cửa mở/);
assert.match(order.stageStatuses[1], /Liên động · cửa mở/);
assert.equal(order.stageStatuses[0], 'Dây chuyền đã dừng');
assert.ok(order.traceCsv().includes('"DH2-004","Chưa kiểm","","","","",""'));
assert.ok(runtimes.every(runtime => !runtime.orderManaged));
runtimes[1].toggleDoor();
runtimes[1].setServo(true);
order.start(24, true);
let observedTrayChangeStatus = false;
for (let frame = 0; frame < 5000 && order.active; frame++) {
  order.tick(.05);
  observedTrayChangeStatus ||= order.stageStatuses[1] === 'Khay đầy, đang đổi khay';
  assert.ok(order.rejectTrays.every(tray => tray.length <= rejectCapacity));
}
assert.equal(order.status, 'complete');
assert.ok(observedTrayChangeStatus);
assert.ok(order.stageStatuses.every(status => status === 'Hoàn tất công đoạn'));
assert.deepEqual(order.rejectTrays.map(tray => tray.length), [5, 5, 5, 5, 4]);
assert.equal(new Set(order.report().rejectTrays.flat()).size, 24);
assert.equal(order.rejectPosition, 4);
assert.equal(order.report().stored, 0);
console.log(`Parcel lot (all defective, 24): ${order.elapsed.toFixed(2)} simulated seconds.`);
room.setView('reject', true);
room.render(6100);
assert.ok(room.cells[1].rejectConveyor.position.x < 0);
order.start(24);
for (const part of order.parts) part.surface = parcelSurface('ok');
for (let frame = 0; frame < 5000 && order.active; frame++) order.tick(.05);
assert.equal(order.status, 'complete');
assert.equal(order.report().stored, 4);
assert.deepEqual(order.cartons.map(carton => carton.cabinetSlot), [1, 2, 3, 4]);
console.log('Parcel order: 24 consecutive rejects, tray changes, cabinet interlock, pause and safety verified.');
})().catch(e=>{console.error(e);process.exitCode=1});
