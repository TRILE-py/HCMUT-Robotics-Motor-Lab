(function (global) {
  const profiles = [
    {
      name: 'Xếp pallet',
      sign: 'PALLETIZING',
      color: '#1483b0',
      description: 'Robot gắp phôi và xếp hai tầng. Khi pallet đủ bốn phôi, chuyền đưa pallet ra và cấp pallet rỗng.',
      options: [['auto', 'Tự đổi pallet'], ['hold', 'Giữ pallet để kiểm tra']],
      body: ['PACKREADY', 'CONVEYOR ON', 'WAIT SENSOR', 'CONVEYOR OFF', 'PICK', 'PACK', 'HOME'],
    },
    {
      name: 'Kiểm phẩm camera',
      sign: 'VISION INSPECTION',
      color: '#147b70',
      description: 'Camera đo tâm, góc và tỷ lệ kích thước từ ảnh. Robot phân loại phôi ngắn, phôi dài và phôi vượt ngưỡng góc.',
      options: [['wide', 'Góc cho phép ±55°'], ['strict', 'Góc cho phép ±30°']],
      body: ['CONVEYOR ON', 'WAIT SENSOR', 'CONVEYOR OFF', 'VISIONPICK', 'VISIONINSPECT', 'HOME'],
    },
    {
      name: 'Trung chuyển servo',
      sign: 'SERVO TRANSFER',
      color: '#8c5c18',
      description: 'Robot nạp mâm xoay. Các trục A/B/C phối hợp xoay, nâng và chuyển phôi khi nhận tín hiệu bắt tay.',
      options: [['auto', 'Trung chuyển tự động'], ['hold', 'Chờ lấy phôi bằng DI_24']],
      setup: ['MCSTART'],
      body: ['MCPICK', 'MCPLACE', 'HOME', 'MCTRANSFER'],
    },
    {
      name: 'Ép chốt & thử lực',
      sign: 'PRESS FIT',
      color: '#a44245',
      description: 'Robot nạp đồ gá, rút về HOME rồi máy ép hạ đầu ép, giữ lực và hồi. Robot chuyển phôi theo kết quả đo.',
      options: [['normal', 'Kiểm tra lực chuẩn'], ['tight', 'Kiểm tra lực dung sai hẹp']],
      body: ['MCSTART', 'MCPICK', 'MCPLACE', 'MCPAUSE', 'HOME', 'PRESS', 'PRESSUNLOAD', 'HOME'],
    },
  ];
  const commands = ['PACKREADY', 'PACK', 'PALLETCHANGE', 'VISIONINSPECT', 'MCPAUSE', 'PRESS', 'PRESSUNLOAD', 'LINEFEED'];

  function source(id, quantity = 6, recipe = profiles[id].options[0][0]) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw Error('Số chu kỳ phải từ 1 đến 20');
    const profile = profiles[id];
    if (!profile.options.some(([key]) => key === recipe)) throw Error('Cấu hình quy trình không hợp lệ');
    let body = profile.body;
    if (id === 0 && recipe === 'hold') {
      body = body.map(op => ['PACKREADY', 'PACK'].includes(op) ? op + ' HOLD' : op);
    }
    if (id === 1) body = body.map(op => op === 'VISIONINSPECT' ? 'VISIONINSPECT ' + (recipe === 'strict' ? 30 : 55) : op);
    if (id === 2 && recipe === 'hold') body = body.map(op => op === 'MCTRANSFER' ? 'MCUNLOAD' : op);
    if (id === 3 && recipe === 'tight') body = body.map(op => op === 'PRESS' ? 'PRESS TIGHT' : op);
    return [`# ${profile.name.toUpperCase()}`, 'ROBOT A', 'HOME', ...(profile.setup ?? []),
      `REPEAT ${quantity}`, ...body.map(op => '  ' + op), '  CYCLE', 'END'].join('\n');
  }

  function makeState() {
    return { packed: 0, load: 0, pallets: 0, short: 0, long: 0, rejected: 0,
      pressGood: 0, pressBad: 0, force: null, forceTarget: 0, pressStart: null, message: 'Sẵn sàng' };
  }

  function validCommand(op, args) {
    if (op === 'VISIONINSPECT') return args.length === 1 && ['30', '55'].includes(args[0]);
    if (['PACKREADY', 'PACK', 'PRESS'].includes(op)) return !args.length || (args.length === 1 && args[0] === (op === 'PRESS' ? 'TIGHT' : 'HOLD'));
    return args.length === 0;
  }

  function changePallet(runtime) {
    runtime.safe();
    const { state } = runtime;
    const system = state.production;
    if (runtime.running && !['PACK', 'PACKREADY', 'PALLETCHANGE'].includes(runtime.active?.op)) {
      throw Error('Chờ quy trình pallet dừng hoặc báo đầy');
    }
    if (system.load !== 4 || state.robots[0].held) throw Error('Chỉ đổi pallet đầy khi robot đã nhả phôi');
    state.placedParts = state.placedParts.filter(part => part.process !== 'pallet');
    system.load = 0;
    system.pallets++;
    system.message = 'Đã cấp pallet rỗng';
    runtime.log(system.message, 'ok');
  }

  async function place(runtime, x, y, slot, process, kind) {
    const { state, token } = runtime;
    const robot = state.robots[0];
    if (!robot.held) throw Error('Robot chưa giữ phôi');
    const target = global.labPartSlot(x, y, slot);
    const joints = global.solveRobotPose(robot, [target.x, target.y, global.labPartTcpZ(target.z)]);
    const straighten = process === 'short' || process === 'long';
    await runtime.move(straighten ? global.LabExperiments.orientWrist(robot, joints, 0) : joints);
    if (token !== runtime.token) return false;
    state.placedParts.push({ ...robot.held, robot: 0, x, y, slot, process, angle: straighten ? 0 : robot.held.angle, kind: kind ?? robot.held.kind });
    state.placed++;
    robot.held = false;
    robot.grip = false;
    robot.visionPart = null;
    return true;
  }

  async function returnToBelt(runtime, kind, angle = 0) {
    const { state, token } = runtime;
    const robot = state.robots[0];
    const x = .22;
    await runtime.move(global.LabExperiments.orientWrist(robot,
      global.solveRobotPose(robot, [x, 0, global.labPartTcpZ(global.labTool.beltSurface)]), angle));
    if (token !== runtime.token) return false;
    state.lineOutput = { ...robot.held, x, y: 0, angle, kind };
    robot.held = false;
    robot.grip = false;
    robot.visionPart = null;
    return true;
  }

  async function execute(runtime, { op, args }) {
    const { state, token } = runtime;
    const system = state.production;
    const robot = state.robots[0];
    const mc = state.mc;

    if (op === 'LINEFEED') {
      const part = mc.linePart;
      if (!state.lineEnabled || !part || robot.held || robot.grip) throw Error('Chưa có phôi từ bộ trung chuyển');
      await runtime.move(global.solveRobotPose(robot, [part.x, part.y, global.labPartTcpZ(global.labTool.tableSurface)]));
      if (token !== runtime.token) return;
      mc.linePart = null;
      robot.held = part;
      robot.grip = true;
      await returnToBelt(runtime, part.kind, part.angle);
      return;
    }

    if (op === 'MCPAUSE') {
      mc.enabled = false;
      state.conveyor = false;
      return;
    }
    if (op === 'PACKREADY') {
      if (system.load !== 4) return;
      if (args[0] === 'HOLD') {
        system.message = 'Pallet đầy · chờ đổi';
        await runtime.wait(120, false, () => system.load === 0);
      } else {
        changePallet(runtime);
      }
      return;
    }
    if (op === 'PALLETCHANGE') return changePallet(runtime);
    if (op === 'PACK') {
      if (system.load === 4) throw Error('Pallet đầy. Hãy đổi pallet trước khi gắp.');
      if (!await place(runtime, -1.65, .82, system.load, 'pallet', state.lineEnabled ? robot.held?.kind : 0)) return;
      system.packed++;
      system.load++;
      system.message = system.load === 4 ? 'Pallet đầy' : 'Đã xếp phôi';
      if (system.load === 4) {
        // Clear the robot from the pallet before it can be exchanged.
        await runtime.execute({ op: 'HOME', args: [] });
        if (token !== runtime.token) return;
        if (args[0] === 'HOLD') {
          system.message = 'Pallet đầy · chờ đổi';
          await runtime.wait(120, false, () => system.load === 0);
        } else {
          await runtime.wait(.45);
          if (token === runtime.token) changePallet(runtime);
        }
      }
      return;
    }
    if (op === 'VISIONINSPECT') {
      if (!robot.visionPart) throw Error('Gắp phôi bằng VISIONPICK trước khi kiểm phẩm');
      const { angle, kind } = robot.visionPart;
      const reject = Math.abs(angle) > Number(args[0]);
      const lane = reject ? 'rejected' : kind ? 'long' : 'short';
      const y = reject ? .43 : kind ? 1.15 : .82;
      const released = state.lineEnabled && !reject
        ? await returnToBelt(runtime, kind)
        : await place(runtime, -1.74, y, system[lane], lane);
      if (!released) return;
      system[lane]++;
      system.message = reject ? 'NG · Vượt ngưỡng góc' : kind ? 'OK · Phôi dài' : 'OK · Phôi ngắn';
      runtime.log(`${system.message} · ${angle.toFixed(1)}°`, reject ? '' : 'ok');
      return;
    }
    if (!mc.tablePart || mc.stage || mc.enabled) throw Error('Cần phôi đứng yên trên đồ gá và MCPAUSE trước khi ép');
    if (op === 'PRESS') {
      if (robot.held || robot.q.some((value, i) => Math.abs(value - [0, 20, -55, 0, 35, 0][i]) > .01)) {
        throw Error('Đưa robot về HOME trước khi ép');
      }
      if (mc.tablePart.pressPassed !== undefined) throw Error('Phôi đã ép. Hãy lấy phôi khỏi đồ gá.');
      const force = [1.9, 2.15, 2.38, 2.82][(system.pressGood + system.pressBad) % 4];
      system.forceTarget = force;
      system.pressStart = state.elapsed;
      system.message = 'Đang ép chốt';
      await runtime.wait(2.4);
      if (token !== runtime.token) return;
      system.pressStart = null;
      const passed = args[0] === 'TIGHT' ? force >= 2 && force <= 2.4 : force >= 1.8 && force <= 2.6;
      system.force = force;
      mc.tablePart.pressPassed = passed;
      system.message = passed ? 'Lực ép đạt' : 'Lực ép ngoài dung sai';
      runtime.log(`${system.message} · ${force.toFixed(2)} kN`, passed ? 'ok' : '');
      return;
    }
    const part = mc.tablePart;
    if (part.pressPassed === undefined || robot.held || robot.grip) throw Error('Cần phôi đã ép và đầu gắp trống');
    await runtime.move(global.solveRobotPose(robot, [part.x, part.y, global.labPartTcpZ(global.labTool.tableSurface)]));
    if (token !== runtime.token) return;
    mc.tablePart = null;
    robot.held = part;
    robot.grip = true;
    const result = part.pressPassed ? 'pressGood' : 'pressBad';
    const released = state.lineEnabled && part.pressPassed
      ? await returnToBelt(runtime, part.kind)
      : await place(runtime, -1.9, part.pressPassed ? .45 : 1.16, system[result], result);
    if (released) system[result]++;
  }

  function pressStroke(state) {
    if (state.production?.pressStart == null) return 0;
    const elapsed = state.elapsed - state.production.pressStart;
    return Math.max(0, Math.min(1, elapsed / .8, (2.4 - elapsed) / .8));
  }

  function pressPhase(state) {
    const elapsed = state.elapsed - state.production.pressStart;
    return elapsed < .8 ? 'Đầu ép đang hạ' : elapsed < 1.6 ? 'Đang giữ lực' : 'Đầu ép đang hồi';
  }

  function readout(id, state) {
    const p = state.production;
    return [
      [['Phôi đã xếp', p.packed], ['Pallet hiện tại', p.load + '/4'], ['Pallet xuất', p.pallets]],
      [['Phôi ngắn', p.short], ['Phôi dài', p.long], ['Loại NG', p.rejected]],
      [['Xung thả phôi', state.mc.pulseCount], ['Đã chuyển', state.mc.delivered], ['A / B / C', `${state.mc.angle.toFixed(0)}° / ${state.mc.slide.toFixed(0)} / ${state.mc.lift.toFixed(0)} mm`]],
      [[p.pressStart === null ? 'Lực gần nhất' : 'Lực đang ép', p.pressStart === null
        ? (p.force === null ? '—' : p.force.toFixed(2) + ' kN')
        : (p.forceTarget * pressStroke(state)).toFixed(2) + ' kN'], ['Đạt', p.pressGood], ['Loại NG', p.pressBad]],
    ][id];
  }

  global.LabProduction = { profiles, commands, source, makeState, validCommand, execute, changePallet, pressStroke, pressPhase, readout };
})(globalThis);
