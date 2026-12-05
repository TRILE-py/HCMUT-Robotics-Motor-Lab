/* Virtual machine controller and desktop exercises. No hardware transport. */
(function (global) {
  const commands = ['MCSTART', 'MCPICK', 'MCPLACE', 'MCUNLOAD', 'MCTRANSFER', 'VISIONPICK', 'VISIONSORT'];
  const travel = 300;
  const sensed = state => state.sensorMode === 'on' ||
    (state.sensorMode !== 'off' && state.parts.some(part => Math.abs(part.x - .22) < .14));

  function makeController() {
    return { enabled: false, ready: false, tablePart: null, pulse: 0, pulseCount: 0, angle: 0, slide: 0, lift: 0, stage: '', delivered: 0 };
  }

  function scanController(state, dt) {
    const mc = state.mc;
    if (!mc.enabled) return;
    mc.ready = sensed(state);
    mc.pulse = Math.max(0, mc.pulse - dt);
    state.conveyor = !mc.ready;
    if (mc.stage === 'rotate') {
      mc.angle = Math.min(180, mc.angle + 120 * dt);
      if (mc.angle === 180) mc.stage = 'lift';
    } else if (mc.stage === 'lift') {
      mc.lift = Math.min(120, mc.lift + 200 * dt);
      if (mc.lift === 120) mc.stage = 'extend';
    } else if (mc.stage === 'extend') {
      mc.slide = Math.min(travel, mc.slide + 200 * dt);
      if (mc.slide === travel) mc.stage = 'lower';
    } else if (mc.stage === 'lower') {
      mc.lift = Math.max(0, mc.lift - 200 * dt);
      if (mc.lift === 0) {
        if (state.lineEnabled) mc.linePart = { ...mc.tablePart, x: mc.tablePart.x + travel / 1000 };
        mc.tablePart = null;
        mc.delivered++;
        mc.stage = 'return';
      }
    } else if (mc.stage === 'return') {
      mc.slide = Math.max(0, mc.slide - 200 * dt);
      mc.angle = Math.max(0, mc.angle - 120 * dt);
      if (!mc.slide && !mc.angle) mc.stage = '';
    }
  }

  async function executeController(runtime, op) {
    const { state, selected } = runtime;
    const token = runtime.token;
    const mc = state.mc;
    const robot = state.robots[selected];
    if (op === 'MCSTART') {
      mc.enabled = true;
      return;
    }
    if (!mc.enabled) throw Error('Bật Machine Controller bằng MCSTART trước');
    if (op === 'MCPICK') {
      await runtime.wait(30, false, () => mc.ready && !mc.tablePart && !mc.stage);
      if (token !== runtime.token) return;
      await runtime.execute({ op: 'PICK', args: [] });
    } else if (op === 'MCPLACE') {
      if (mc.tablePart || mc.stage) throw Error('Mâm xoay đang bận');
      if (!robot.held) throw Error('Robot chưa giữ phôi');
      const x = selected ? 1.65 : -1.65;
      await runtime.move(global.solveRobotPose(robot, [x, .82, global.labPartTcpZ(global.labTool.tableSurface)]));
      if (token !== runtime.token) return;
      runtime.safe();
      mc.tablePart = { ...robot.held, x, y: .82 };
      robot.held = false;
      robot.grip = false;
      mc.pulse = .1;
      mc.pulseCount++;
    } else if (op === 'MCUNLOAD') {
      await runtime.wait(60, false, () => !mc.tablePart);
    } else {
      if (!mc.tablePart || mc.stage) throw Error('Cần một phôi trên mâm xoay trước khi chuyển');
      mc.stage = 'rotate';
      await runtime.wait(30, false, () => !mc.stage);
    }
  }

  function unload(runtime) {
    runtime.safe();
    const mc = runtime.state.mc;
    if (!mc.tablePart || mc.stage) throw Error('Chỉ lấy phôi khi mâm xoay đã dừng và có phôi');
    mc.tablePart = null;
    mc.delivered++;
    runtime.log('DI_24 · Đã lấy phôi khỏi mâm xoay', 'ok');
  }

  function moveCartesian(runtime, target) {
    runtime.safe();
    if (runtime.state.mode !== 'AUTO') throw Error('Chọn AUTO để điều khiển từ máy tính mô phỏng');
    if (runtime.running) throw Error('Robot đang bận');
    if (target.some(value => !Number.isFinite(value))) throw Error('Nhập đủ ba tọa độ hợp lệ');
    const robot = runtime.state.robots[runtime.selected];
    return runtime.moveTo(global.solveRobotPosition(robot, target, .0006), 'Máy tính · Đang đến tọa độ XYZ', false);
  }

  const visionScale = 80;
  const visionOrigin = [144, 55];
  const steelSizes = global.labPartSizes;
  const pickWindow = part => Math.abs(part.x - .22) < .14;
  function drawCamera(canvas, parts) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#263746';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const part of parts) {
      ctx.save();
      ctx.translate(visionOrigin[0] + part.x * visionScale, visionOrigin[1] - part.y * visionScale);
      ctx.rotate(-(part.angle ?? 0) * Math.PI / 180);
      const [width, height] = steelSizes[part.kind ?? 0].map(size => size * visionScale);
      ctx.fillStyle = '#bfc5cb';
      ctx.fillRect(-width / 2, -height / 2, width, height);
      ctx.restore();
    }
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  function measureCamera({ data, width, height }) {
    let count = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    const center = visionOrigin[0] + .22 * visionScale;
    const left = Math.floor(center - .28 * visionScale);
    const right = Math.ceil(center + .28 * visionScale);
    for (let y = 0; y < height; y++) {
      for (let x = left; x < right; x++) {
        const offset = (y * width + x) * 4;
        if (data[offset] < 145 || data[offset + 1] < 145 || data[offset + 2] < 145) continue;
        count++;
        sx += x + .5;
        sy += y + .5;
        sxx += (x + .5) ** 2;
        sxy += (x + .5) * (y + .5);
        syy += (y + .5) ** 2;
      }
    }
    if (count < 130 || count > 255) return null;
    const u = sx / count, v = sy / count;
    const xx = sxx / count - u * u;
    const yy = syy / count - v * v;
    const xy = sxy / count - u * v;
    const angle = -.5 * Math.atan2(2 * xy, xx - yy);
    const spread = Math.hypot(xx - yy, 2 * xy);
    const kind = (xx + yy + spread) / (xx + yy - spread) > 2.9 ? 1 : 0;
    const x = (u - visionOrigin[0]) / visionScale;
    return pickWindow({ x }) ? { u, v, x, y: (visionOrigin[1] - v) / visionScale, angle: angle * 180 / Math.PI, kind } : null;
  }

  function orientWrist(robot, joints, angle) {
    const [forward] = global.kinematics({ ...robot, q: joints }).basis;
    const heading = Math.atan2(forward[1], forward[0]) * 180 / Math.PI;
    joints[5] = ((joints[5] + angle - heading + 540) % 360) - 180;
    return joints;
  }

  async function executeVision(runtime, op) {
    const { state, selected, token } = runtime;
    const robot = state.robots[selected];
    if (op === 'VISIONPICK') {
      if (state.conveyor || robot.grip || robot.held) throw Error('Dừng băng tải và tắt nam châm trước khi chụp để gắp');
      const canvas = document.createElement('canvas');
      canvas.width = 288;
      canvas.height = 110;
      const inFrame = state.parts.filter(pickWindow);
      const frame = drawCamera(canvas, inFrame);
      const detected = measureCamera(frame);
      if (inFrame.length !== 1 || !detected) throw Error('Camera cần thấy đúng một khối sắt tại vùng gắp');
      const part = inFrame.find(part => Math.hypot(part.x - detected.x, part.y - detected.y) < .03);
      if (!part) throw Error('Tọa độ ảnh lệch khỏi phôi trong mô hình');
      const joints = global.solveRobotPose(robot, [detected.x, detected.y, global.labPartTcpZ(global.labTool.beltSurface)]);
      await runtime.move(orientWrist(robot, joints, detected.angle));
      if (token !== runtime.token) return;
      state.parts.splice(state.parts.indexOf(part), 1);
      robot.held = { ...part, angle: detected.angle };
      robot.grip = true;
      robot.visionPart = detected;
      state.vision = detected;
    } else {
      if (!robot.held || !robot.visionPart) throw Error('Robot chưa giữ phôi đã đo bằng camera');
      const kind = robot.visionPart.kind;
      const x = selected ? 1.65 : -1.65;
      const y = kind === 0 ? .65 : 1.02;
      const slot = state.placedParts.filter(part => part.robot === selected && part.kind === kind).length;
      const target = global.labPartSlot(x,y,slot);
      await runtime.move(orientWrist(robot, global.solveRobotPose(robot, [target.x, target.y, global.labPartTcpZ(target.z)]), 0));
      if (token !== runtime.token) return;
      state.placedParts.push({ x, y, z: .83, robot: selected, slot, kind, sorted: true });
      state.placed++;
      robot.grip = false;
      robot.held = false;
      robot.visionPart = null;
    }
  }

  function initializeExercises($, currentRuntime, attempt) {
    const connected = new WeakSet();
    const readings = new WeakMap();
    const controllerReadings = new WeakMap();
    const coordinates = ['pcX', 'pcY', 'pcZ'].map($);
    const onOff = value => value ? 'ON' : 'OFF';
    let shownRuntime;

    $('mcUnload').onclick = () => attempt(() => unload(currentRuntime()));
    $('mcRequest').onclick = () => attempt(() => {
      const runtime = currentRuntime();
      const { state } = runtime;
      const sequence = (controllerReadings.get(state.mc)?.sequence ?? 0) + 1;
      const status = state.estop ? 'E-STOP' : state.door ? 'CỬA MỞ' : state.servo ? 'SERVO ON' : 'SERVO OFF';
      const movement = runtime.paused ? 'HOLD' : runtime.running ? 'BUSY' : 'IDLE';
      controllerReadings.set(state.mc, {
        sequence, text: `#${sequence} · READ STATUS → ${status} / ${movement} / ${state.mode}`
      });
    });
    $('pcConnect').onclick = () => attempt(() => {
      const runtime = currentRuntime();
      if (connected.has(runtime)) connected.delete(runtime);
      else connected.add(runtime);
    });
    $('pcServo').onclick = () => attempt(() => {
      const runtime = currentRuntime();
      if (connected.has(runtime)) runtime.setServo(!runtime.state.servo);
    });
    $('pcHold').onclick = () => attempt(() => {
      const runtime = currentRuntime();
      if (!connected.has(runtime) || !runtime.running) return;
      if (runtime.paused) runtime.resume();
      else runtime.pause();
    });
    $('pcRead').onclick = () => attempt(() => {
      const runtime = currentRuntime();
      if (!connected.has(runtime)) return;
      const robot = runtime.state.robots[runtime.selected];
      const xyz = global.kinematics(robot).tip.map(value => (value * 1000).toFixed(1));
      readings.set(runtime, {
        xyz, text: `Robot ${runtime.selected ? 'B' : 'A'} · TCP ${xyz.join(' / ')} mm · Khớp ${robot.q.map(value => value.toFixed(1)).join(' / ')}°`
      });
      coordinates.forEach((input, i) => { input.value = xyz[i]; });
    });
    $('pcMove').onclick = () => attempt(() => {
      const runtime = currentRuntime();
      if (!connected.has(runtime)) return;
      return moveCartesian(runtime, coordinates.map(input => input.value === '' ? NaN : Number(input.value) / 1000));
    });

    return function renderExercises() {
      const runtime = currentRuntime();
      const { state } = runtime;
      const mc = state.mc;
      const safe = state.servo && !state.door && !state.estop;
      const online = connected.has(runtime);
      const reading = readings.get(runtime);
      if (shownRuntime !== runtime) {
        coordinates.forEach((input, i) => { input.value = reading?.xyz[i] ?? ''; });
        shownRuntime = runtime;
      }
      $('mcBelt').textContent = onOff(state.conveyor);
      $('mcReady').textContent = onOff(mc.enabled && mc.ready);
      $('mcTable').textContent = onOff(mc.tablePart);
      $('mcPulse').textContent = `${onOff(mc.pulse > 0)} · ${mc.pulseCount} xung`;
      $('mcAxes').textContent = `${mc.angle.toFixed(0)}° / ${mc.slide.toFixed(0)} mm / ${mc.lift.toFixed(0)} mm`;
      $('mcReply').textContent = controllerReadings.get(mc)?.text ?? 'Chưa đọc trạng thái.';
      $('mcDelivered').textContent = mc.delivered;
      $('mcUnload').disabled = !safe || !mc.tablePart || Boolean(mc.stage);
      $('pcConnect').textContent = online ? 'Đóng phiên' : 'Mở phiên';
      $('pcRead').disabled = !online;
      $('pcServo').disabled = !online || state.door || state.estop;
      $('pcServo').textContent = state.servo ? 'Tắt servo' : 'Bật servo';
      $('pcHold').disabled = !online || !safe || !runtime.running;
      $('pcHold').textContent = runtime.paused ? 'Tiếp tục' : 'HOLD';
      $('pcStatus').textContent = online
        ? `Robot ${runtime.selected ? 'B' : 'A'} · ${state.mode} · ${runtime.paused ? 'HOLD' : runtime.message}`
        : 'Phiên đã đóng.';
      $('pcMove').disabled = !online || !safe || runtime.running || state.mode !== 'AUTO';
      $('pcReadout').textContent = online ? reading?.text ?? 'Phiên mô phỏng đang mở.' : '';
      if ($('visionExercise').open) {
        const canvas = $('visionFrame');
        const frame = drawCamera(canvas, state.parts);
        const ctx = canvas.getContext('2d');
        const left = visionOrigin[0] + (.22 - .14) * visionScale;
        const width = .28 * visionScale;
        ctx.strokeStyle = '#c2ecff';
        ctx.strokeRect(left, 14, width, canvas.height - 28);
        const part = measureCamera(frame);
        if (part) {
          const heading = -part.angle * Math.PI / 180;
          ctx.beginPath();
          ctx.moveTo(part.u - Math.cos(heading) * 15, part.v - Math.sin(heading) * 15);
          ctx.lineTo(part.u + Math.cos(heading) * 15, part.v + Math.sin(heading) * 15);
          ctx.stroke();
        }
        const d = state.vision;
        $('visionReadout').textContent = d
          ? `Phép đo gần nhất · ${d.kind ? 'Khối sắt dài' : 'Khối sắt ngắn'} · X ${(d.x * 1000).toFixed(0)} mm · Y ${(d.y * 1000).toFixed(0)} mm · Góc ${d.angle.toFixed(1)}°`
          : 'Chưa có phép đo tại vị trí gắp.';
      }
    };
  }

  Object.assign(global, { LabExperiments: {
    commands, makeController, scanController, executeController, executeVision, unload, moveCartesian, orientWrist, drawCamera, measureCamera, initializeExercises
  } });
})(globalThis);
