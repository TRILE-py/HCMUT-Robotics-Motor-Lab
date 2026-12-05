const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const makeCameraCanvas = require('./verify-camera-fixture.cjs');
const document = { createElement: () => makeCameraCanvas() };
const context = vm.createContext({ document });
for (const file of ['robot/engine.js', 'equipment/experiments.js', 'equipment/production.js', 'robot/runtime.js', 'production/order.js']) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), context);
}

async function verify() {
  const { LabRuntime, LabOrder } = context;
  const runtimes = Array.from({ length: 4 }, (_, id) => new LabRuntime(id, 'HOME'));
  const order = new LabOrder(runtimes);
  const advance = async predicate => {
    for (let tick = 0; tick < 30000 && !predicate(); tick++) {
      runtimes.forEach(runtime => runtime.tick(.05));
      order.tick(.05);
      await Promise.resolve();
      assert.ok(order.links.every(link => link.length <= 2));
      for (const link of order.links) {
        if (link.length === 2) assert.ok(link[0].progress - link[1].progress >= .15 - 1e-9);
      }
      assert.notEqual(order.status, 'stopped', order.message);
    }
    assert.ok(predicate(), 'Line did not reach expected state: ' + order.message);
  };

  order.start(24);
  order.armFault();
  await advance(() => order.fault === 'blocked' && order.links[1].length === 2);
  const beforePause = JSON.stringify(order.report());
  const beforePositions = JSON.stringify(order.links);
  order.togglePause();
  let pausedTicks = 0;
  await advance(() => pausedTicks++ >= 40);
  assert.equal(JSON.stringify(order.links), beforePositions);
  assert.equal(order.elapsed, JSON.parse(beforePause).elapsedSeconds);
  order.clearFault();
  order.togglePause();
  await advance(() => !order.active);
  assert.equal(order.status, 'complete');
  assert.equal(order.finished, 24);
  assert.equal(new Set(order.parts.map(part => part.code)).size, 24);
  for (const part of order.parts) {
    const handoffs = part.history.filter(entry => entry.event.startsWith('Băng tải')).length;
    assert.equal(handoffs, part.status === 'packed' ? 3 : part.press ? 2 : 1);
    assert.ok(part.vision);
    if (part.status === 'packed') assert.equal(part.press.passed, true);
  }
  assert.deepEqual(runtimes.map(runtime => runtime.state.cycles), [15, 24, 24, 20]);
  assert.ok(runtimes.every(runtime => !runtime.orderManaged && !runtime.state.lineOutput));

  order.start(4);
  order.tick(.05);
  runtimes[1].toggleDoor();
  order.tick(.05);
  assert.equal(order.status, 'stopped');
  assert.ok(order.parts.every(part => part.status === 'cancelled'));
  assert.ok(runtimes.every(runtime => !runtime.running && !runtime.orderManaged));
  console.log('Shared conveyor: 24 parts, three handoffs, press recovery, pause and door interlock.');
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
