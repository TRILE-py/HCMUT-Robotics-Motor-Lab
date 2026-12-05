export const cartonCapacity = 6;
const cartonHeight = .319;
export const parcelRoute = [2, 1, 3, 0];
export const parcelTasks = [
  'Gắp kiện lên băng tải',
  'Kiểm ngoại quan và gạt kiện lỗi',
  'Đóng kiện đạt vào thùng',
  'Nhập thùng vào tủ xuất hàng',
];

export const parcelSurfaceColors = ['#c99864', '#fff0cf', '#4b2a23'];
const samples = ['ok', 'ok', 'tear', 'ok', 'seal', 'ok', 'crush', 'ok'];
const rejectionLabels = {
  tear: 'Rách mặt kiện',
  seal: 'Thiếu tem niêm phong',
  crush: 'Móp góc kiện',
};

// Images are orthographic samples of the simulated top face.
export function parcelSurface(sample) {
  return Array.from({ length: 144 }, (_, index) => {
    const x = index % 12, y = Math.floor(index / 12);
    if (sample === 'crush' && x + y < 5) return 2;
    if (sample === 'tear' && y >= 6 && y <= 10 && x === y - 2) return 2;
    return sample !== 'seal' && x >= 4 && x <= 7 && y >= 2 && y <= 5 ? 1 : 0;
  });
}

export function inspectParcel(frame) {
  const corner = frame.filter((color, i) => color === 2 && i % 12 + Math.floor(i / 12) < 5).length;
  const damage = frame.filter(color => color === 2).length;
  const seal = frame.filter(color => color === 1).length;
  const reason = corner >= 6 ? 'crush' : damage >= 3 ? 'tear' : seal < 12 ? 'seal' : null;
  return { reason, label: rejectionLabels[reason] ?? 'Ngoại quan đạt' };
}

export const inspection = [.56, 0, 1.343];
export const rejectCapacity = 5;
export const rejectTrayCount = 5;
export const rejectPitch = .33;
export const exportCabinet = [-1.84, 1.0, .78];
const exportSlot = slot => [
  exportCabinet[0] + (slot % 2 - .5) * .32,
  exportCabinet[1] + (Math.floor(slot / 2) - .5) * .24,
  exportCabinet[2],
];
const packing = [-1.55, .47, .745];
const jointMoveTime = (from, to) =>
  Math.max(.26, ...to.map((value, i) => Math.abs(value - from[i]) / 100));
const ease = t => t * t * t * (10 + t * (-15 + 6 * t));
const mix = (from, to, t) => from.map((value, i) => value + (to[i] - value) * t);

export class LabParcelOrder {
  constructor(runtimes) {
    Object.assign(this, { runtimes, parts: [], cartons: [], counts: [0, 0, 0, 0], elapsed: 0, serial: 0, status: 'idle' });
  }

  get rejectTrayCapacity() { return rejectCapacity; }

  get active() { return this.status === 'running' || this.status === 'paused'; }

  start(quantity, allDefective = false) {
    if (this.active) throw Error('Đã có đơn hàng đang chạy');
    if (!Number.isInteger(quantity) || quantity < 4 || quantity > 24) throw Error('Đơn hàng cần từ 4 đến 24 kiện');
    if (this.runtimes.some(r => r.running || r.state.conveyor || r.state.mode !== 'AUTO' || !r.state.servo || r.state.door || r.state.estop)) {
      throw Error('Cần cả bốn trạm dừng, ở AUTO, cửa đóng và servo bật');
    }

    this.serial++;
    this.stationStopReasons = null;
    this.camera = null;
    this.elapsed = 0;
    this.counts = [0, 0, 0, 0];
    this.rejected = 0;
    this.rejectTrays = Array.from({length: rejectTrayCount}, () => []);
    this.rejectIndex = 0;
    this.rejectPosition = 0;
    this.cabinetOpening = 0;
    this.cabinetSlots = Array(4).fill(null);
    this.cartons = [];
    this.openCarton = null;
    this.parts = Array.from({ length: quantity }, (_, index) => ({
      code: 'DH' + this.serial + '-' + String(index + 1).padStart(3, '0'),
      surface: parcelSurface(allDefective ? 'tear' : samples[index % samples.length]),
      inspection: null,
      history: [],
    }));
    for (const runtime of this.runtimes) {
      const speed = runtime.state.speed;
      runtime.reset();
      runtime.state.speed = speed;
      runtime.state.parts = [];
      runtime.orderManaged = true;
    }
    this.status = 'running';
    this.inbox = [null, null, null, null];
    this.push = 0;
    this.lanes = [this.feed(), this.inspect(), this.pack(), this.store()].map(steps => ({ steps }));
    this.tick(0);
  }

  note(part, event) {
    part.history.push({ seconds: this.elapsed, event });
  }

  *feed() {
    for (const part of this.parts) {
      part.stage = 0;
      part.position = [-1.65, .82, .825];
      yield this.carry(0, part, inspection, .115);
      this.counts[0]++;
      this.note(part, 'Robot cấp kiện · Đã đặt lên băng tải');
      yield* this.send(part, 1);
    }
  }

  *inspect() {
    while (true) {
      yield { label: 'Chờ kiện từ trạm cấp', ready: () => this.inbox[1] || this.lanes[0].done };
      const part = this.inbox[1];
      if (!part) return;
      this.camera = { part, result: null };
      yield { label: 'Đang kiểm ngoại quan', duration: .7 };
      part.inspection = inspectParcel(part.surface);
      this.camera.result = part.inspection;
      this.counts[1]++;
      const { reason, label } = part.inspection;
      this.note(part, 'Camera · ' + label);
      if (reason) {
        let tray = this.rejectTrays[this.rejectIndex];
        if (tray.length === rejectCapacity) {
          const next = this.rejectIndex + 1;
          if (next === rejectTrayCount) throw Error('Hết khay loại trống. Kiện lỗi đang chờ dưới camera.');
          yield { label: 'Khay đầy, đang đổi khay', duration: .85, animate: t => { this.rejectPosition = this.rejectIndex + t; } };
          this.rejectIndex = next;
          tray = this.rejectTrays[next];
        }
        const slot = tray.length;
        const target = [.46 + (slot % 3) * .10, -.74 - Math.floor(slot / 3) * .105, 1.15];
        yield {
          label: 'Đang gạt kiện lỗi',
          duration: .8,
          animate: t => {
            this.push = Math.min(1, t * 4, (1 - t) * 4);
            part.position = t < .5
              ? mix(inspection, [.56, -.58, 1.15], t * 2)
              : mix([.56, -.58, 1.15], target, t * 2 - 1);
          },
        };
        part.rejectTray = this.rejectIndex;
        tray.push(part);
        this.rejected++;
        this.note(part, 'Xi lanh gạt · Đã đưa vào khay loại ' + (this.rejectIndex + 1));
      } else {
        yield* this.send(part, 2);
      }
      this.inbox[1] = null;
    }
  }

  *pack() {
    while (true) {
      yield { label: 'Chờ kiện đạt từ camera', ready: () => this.inbox[2] || this.lanes[1].done };
      const part = this.inbox[2];
      if (!part) break;
      if (!this.openCarton) {
        this.openCarton = { stage: 2, position: [...packing], parcels: [], number: this.cartons.length + 1 };
        this.cartons.push(this.openCarton);
      }
      const carton = this.openCarton;
      const slot = carton.parcels.length;
      const offset = [(slot % 3 - 1) * .095, (Math.floor(slot / 3) - .5) * .105, .018];
      yield this.carry(2, part, packing.map((value, i) => value + offset[i]), .115);
      part.carton = carton;
      part.offset = offset;
      carton.parcels.push(part);
      this.counts[2]++;
      this.note(part, 'Robot đóng thùng · Đã đóng vào thùng ' + carton.number);
      if (carton.parcels.length === cartonCapacity) yield* this.dispatchCarton();
      this.inbox[2] = null;
    }
    if (this.openCarton) yield* this.dispatchCarton();
  }

  *dispatchCarton() {
    const carton = this.openCarton;
    carton.closed = true;
    yield this.carry(2, carton, inspection, cartonHeight);
    yield* this.send(carton, 3);
    this.openCarton = null;
  }

  *store() {
    while (true) {
      yield { label: 'Chờ thùng từ trạm đóng gói', ready: () => this.inbox[3] || this.lanes[2].done };
      const carton = this.inbox[3];
      if (!carton) return;
      const slot = this.cabinetSlots.indexOf(null);
      if (slot < 0) throw Error('Tủ xuất hàng đã đầy. Thùng đang chờ trên băng tải.');
      yield { label: 'Đang mở nắp tủ', duration: .65, animate: t => { this.cabinetOpening = t; } };
      yield this.carry(3, carton, exportSlot(slot), cartonHeight, .82);
      this.cabinetSlots[slot] = carton;
      carton.cabinetSlot = slot + 1;
      const robot = this.runtimes[parcelRoute[3]].state.robots[0];
      const from = [...robot.q];
      const parked = globalThis.solveRobotPose(robot, [inspection[0], inspection[1], 2.02]);
      yield {
        label: 'Đang đóng nắp tủ',
        duration: Math.max(.9, jointMoveTime(from, parked)),
        animate: t => {
          robot.q = mix(from, parked, ease(t));
          this.cabinetOpening = 1 - t;
        },
      };
      this.counts[3]++;
      for (const part of carton.parcels) this.note(part, 'Tủ xuất hàng · Thùng ' + carton.number + ' đã lưu tại ô ' + carton.cabinetSlot);
      this.inbox[3] = null;
    }
  }

  *send(item, stage) {
    yield { label: `Chờ vị trí nhận tại trạm 0${parcelRoute[stage] + 1} trống`, ready: () => !this.inbox[stage] };
    yield this.transfer(item, stage);
    this.inbox[stage] = item;
  }

  transfer(item, stage) {
    const fromStage = item.stage;
    const from = [...item.position];
    return {
      label: `Đang chuyển đến trạm 0${parcelRoute[stage] + 1}`,
      duration: 2,
      animate: t => {
        item.transit = { fromStage, stage, from, to: inspection, t };
        if (t === 1) {
          item.transit = null;
          item.stage = stage;
          item.position = [...inspection];
        }
      },
    };
  }

  carry(stage, item, target, height, dropClearance = .18) {
    const robot = this.runtimes[parcelRoute[stage]].state.robots[0];
    robot.cartonTool = Boolean(item.parcels);
    const start = [...robot.q];
    const from = [...item.position];
    const tcp = (position, clearance) => [
      position[0], position[1], position[2] + height + globalThis.labTool.faceOffset + clearance,
    ];
    const pickup = tcp(from, 0);
    const lift = tcp(from, .18);
    const above = tcp(target, dropClearance);
    const drop = tcp(target, 0);
    const targets = [lift, pickup, lift, above, drop, above];
    const angles = [start];
    for (const point of targets) {
      angles.push(globalThis.solveRobotPose({ ...robot, q: angles.at(-1) }, point));
    }
    const durations = angles.slice(1).map((pose, i) => jointMoveTime(angles[i], pose));
    const duration = durations.reduce((total, time) => total + time, 0);
    return {
      label: ['Đang gắp kiện lên băng tải', '', item.parcels ? 'Đang đưa thùng lên băng tải' : 'Đang đặt kiện vào thùng', 'Đang nhập thùng vào tủ'][stage],
      duration,
      animate: t => {
        let elapsed = t * duration;
        let span = 0;
        while (span < durations.length - 1 && elapsed >= durations[span]) elapsed -= durations[span++];
        const progress = ease(t === 1 ? 1 : Math.min(1, elapsed / durations[span]));
        const reference = mix(angles[span], angles[span + 1], progress);
        // Keep the cup directly over its contact point when descending or retracting.
        robot.q = span === 0 || span === 3 ? reference :
          globalThis.solveRobotPose({ ...robot, q: reference }, mix(targets[span - 1], targets[span], progress));
        robot.grip = span >= 2 && span <= 4;
        if (robot.grip) {
          const [x, y, z] = globalThis.kinematics(robot).tip;
          item.position = [x, y, z - height - globalThis.labTool.faceOffset];
        } else if (span === 5) item.position = [...target];
      },
    };
  }

  get busyStages() {
    return this.lanes?.flatMap((lane, stage) => lane.action?.duration ? [stage] : []) ?? [];
  }

  get stageStatuses() {
    return parcelRoute.map((station, stage) => {
      const lane = this.lanes?.[stage];
      if (this.status === 'complete' || lane?.done) return 'Hoàn tất công đoạn';
      if (this.status === 'stopped' || this.status === 'error') return this.stationStopReasons?.[station] ?? 'Dây chuyền đã dừng';
      const label = lane?.action?.label ?? 'Sẵn sàng';
      return this.status === 'paused' ? `Tạm dừng · ${label}` : label;
    });
  }

  tick(dt) {
    if (!this.active) return;
    const reasons = this.runtimes.map(({state}) => [
      state.door && 'cửa mở', state.estop && 'dừng khẩn đang bật',
      !state.servo && 'servo tắt', state.mode !== 'AUTO' && 'chưa ở AUTO',
    ].filter(Boolean).join(', '));
    if (reasons.some(Boolean)) {
      this.stationStopReasons = reasons.map(reason => reason ? `Liên động · ${reason}` : null);
      const affected = reasons.flatMap((reason, station) => reason ? [`Trạm 0${station + 1}: ${reason}`] : []);
      this.end('stopped', `Đã dừng do liên động · ${affected.join(' · ')}`);
      return;
    }
    if (this.status === 'paused') return;
    this.elapsed += dt;
    for (const runtime of this.runtimes) runtime.state.beltOffset = (this.elapsed * .45) % .15;
    try {
      // Downstream releases its work position before upstream tries to transfer.
      for (let stage = this.lanes.length - 1; stage >= 0; stage--) {
        const lane = this.lanes[stage];
        if (lane.done) continue;
        if (lane.action?.duration) {
          lane.time += dt;
          const progress = Math.min(1, lane.time / lane.action.duration);
          lane.action.animate?.(progress);
          if (progress < 1) continue;
          lane.action = null;
        }
        while (!lane.action || (lane.action.ready && lane.action.ready())) {
          const { value, done } = lane.steps.next();
          lane.action = value;
          lane.done = done;
          lane.time = 0;
          if (done) break;
        }
      }
      if (this.lanes.every(lane => lane.done)) this.end('complete', 'Đã hoàn tất lô bưu kiện');
      else this.message = 'Dây chuyền đang chạy · ' + this.busyStages.length + '/4 công đoạn hoạt động';
    } catch (error) {
      this.end('error', error.message);
    }
  }

  togglePause() {
    if (this.active) this.status = this.status === 'paused' ? 'running' : 'paused';
  }

  end(status, message) {
    Object.assign(this, { status, message, lanes: null, push: 0 });
    for (const runtime of this.runtimes) {
      runtime.orderManaged = false;
      runtime.state.robots[0].grip = false;
      delete runtime.state.robots[0].cartonTool;
      runtime.state.beltOffset = 0;
    }
  }

  traceCsv() {
    const report = this.report();
    const cartonsByPart = new Map();
    for (const carton of report.cartons) {
      for (const code of carton.parcels) cartonsByPart.set(code, carton);
    }
    const rows = [['Mã kiện', 'Kết quả camera', 'Nhận xét', 'Thùng', 'Ô tủ xuất hàng', 'Thời gian sự kiện (s)', 'Sự kiện']];
    for (const part of report.parts) {
      const carton = cartonsByPart.get(part.code);
      const details = [part.code, part.inspection ? (part.inspection.reason ? 'NG' : 'OK') : 'Chưa kiểm',
        part.inspection?.label, carton?.number, carton?.cabinetSlot];
      for (const entry of part.history.length ? part.history : [{}]) {
        rows.push([...details, entry.seconds?.toFixed(2), entry.event]);
      }
    }
    return '\uFEFF' + rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
  }

  report() {
    return { order: this.serial, status: this.status, seconds: this.elapsed, fed: this.counts[0],
      inspected: this.counts[1], rejected: this.rejected, packed: this.counts[2], stored: this.counts[3],
      rejectTrays: this.rejectTrays?.map(tray => tray.map(part => part.code)) ?? [],
      cartons: this.cartons.map(({ number, closed, parcels, cabinetSlot }) => ({
        number, closed: Boolean(closed), cabinetSlot: cabinetSlot ?? null, parcels: parcels.map(part => part.code),
      })),
      parts: this.parts.map(({ code, inspection, history }) => ({
        code, inspection, history,
      })) };
  }
}
