(function (global) {
  const route = [2, 1, 3, 0];
  const names = ['Cấp phôi', 'Kiểm phẩm', 'Ép chốt', 'Xếp pallet'];
  const capacity = 2;
  const transit = 2.4;
  const recipes = route.map(id => {
    const source = global.LabProduction.source(id, 1);
    return id === 2 ? source.replace('  MCTRANSFER', '  MCTRANSFER\n  LINEFEED\n  HOME') : source;
  });

  class LabOrder {
    constructor(runtimes) {
      this.runtimes = runtimes;
      this.parts = [];
      this.links = [[], [], []];
      this.waitingForBuffer = [0, 0, 0];
      this.jobs = route.map(() => null);
      this.status = 'idle';
      this.elapsed = 0;
      this.serial = 0;
      this.fault = 'none';
      this.message = '';
      this.pressSamples = [];
      this.lastPress = null;
    }

    get active() { return this.status === 'running' || this.status === 'paused'; }
    get finished() { return this.parts.filter(part => ['packed', 'rejected'].includes(part.status)).length; }

    start(quantity) {
      if (this.active) throw Error('Đã có đơn hàng đang chạy');
      if (!Number.isInteger(quantity) || quantity < 4 || quantity > 24) throw Error('Đơn hàng cần từ 4 đến 24 chi tiết');
      if (this.runtimes.some(r => r.running || r.state.conveyor || r.state.mode !== 'AUTO' || !r.state.servo || r.state.door || r.state.estop)) {
        throw Error('Cần cả bốn trạm dừng, ở AUTO, cửa đóng và servo bật');
      }
      this.serial++;
      this.elapsed = 0;
      this.links = [[], [], []];
      this.waitingForBuffer = [0, 0, 0];
      this.jobs = route.map(() => null);
      this.fault = 'none';
      this.status = 'running';
      this.message = 'Đang sản xuất';
      this.pressSamples = [];
      this.lastPress = null;
      this.parts = Array.from({ length: quantity }, (_, i) => ({
        code: `DH${String(this.serial).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}`,
        kind: i % 2, angle: [16, -32, 46, 63, -12, 28][i % 6], status: 'waiting', history: [],
      }));
      for (const runtime of this.runtimes) {
        const speed = runtime.state.speed;
        runtime.reset();
        runtime.state.speed = speed;
        runtime.state.parts = [];
        runtime.state.lineEnabled = true;
        runtime.orderManaged = true;
      }
    }

    record(part, text) {
      part.history.push({ seconds: Number(this.elapsed.toFixed(2)), event: text });
    }

    dispatch(stage, part) {
      const runtime = this.runtimes[route[stage]];
      const p = runtime.state.production;
      part.status = 'processing';
      this.record(part, names[stage] + ' · vào trạm');
      this.jobs[stage] = { part, rejected: p.rejected, pressBad: p.pressBad, done: false };
      runtime.state.parts = [{ x: -1.5, y: 0, code: part.code, kind: part.kind, angle: part.angle }];
      runtime.state.sensor = false;
      runtime.run(false, recipes[stage]);
    }

    finishStage(stage, job, runtime) {
      const { part } = job;
      if (stage === 1) {
        const measurement = runtime.state.vision;
        part.vision = { angle: Number(measurement.angle.toFixed(1)), kind: measurement.kind };
        if (runtime.state.production.rejected > job.rejected) {
          part.status = 'rejected';
          this.record(part, 'Camera · NG do góc vượt ±55°');
          return;
        }
        part.kind = measurement.kind;
        part.angle = 0;
        this.record(part, 'Camera · đạt, đã căn hướng');
      } else if (stage === 2) {
        const force = runtime.state.production.force;
        const rejected = runtime.state.production.pressBad > job.pressBad;
        part.press = { peak: force, passed: !rejected, samples: this.pressSamples.slice() };
        this.lastPress = part;
        this.pressSamples = [];
        if (rejected) {
          part.status = 'rejected';
          this.record(part, `Ép · NG, ${force.toFixed(2)} kN`);
          return;
        }
        this.record(part, `Ép · đạt, ${force.toFixed(2)} kN`);
      } else if (stage === 3) {
        part.status = 'packed';
        this.record(part, 'Đã xếp vào pallet thành phẩm');
        return;
      }
      part.status = 'transfer';
    }

    togglePause() {
      if (!this.active) return;
      this.status = this.status === 'paused' ? 'running' : 'paused';
      for (const [stage, id] of route.entries()) {
        if (this.status === 'paused') this.runtimes[id].pause();
        else if (stage !== 2 || this.fault !== 'blocked') this.runtimes[id].resume();
      }
    }

    armFault() {
      if (this.status !== 'running' || this.fault !== 'none') return;
      this.fault = 'armed';
      this.message = 'Lỗi sẽ xuất hiện khi đầu ép bắt đầu hạ';
    }

    clearFault() {
      if (this.fault !== 'blocked') return;
      const press = this.runtimes[3];
      press.safe();
      this.fault = 'none';
      this.message = 'Đã khôi phục máy ép';
      if (this.jobs[2]) this.record(this.jobs[2].part, 'Ép · đã giải trừ lỗi');
      if (this.status === 'running') press.resume();
    }

    end(status, message) {
      this.status = status;
      this.message = message;
      this.fault = 'none';
      for (const runtime of this.runtimes) {
        if (runtime.running || runtime.state.conveyor) runtime.stop('Đã kết thúc điều phối đơn hàng');
        runtime.state.lineEnabled = false;
        runtime.state.lineOutput = null;
        runtime.state.mc.linePart = null;
        runtime.orderManaged = false;
      }
      if (status !== 'complete') {
        this.parts.filter(part => ['processing', 'transfer', 'waiting'].includes(part.status)).forEach(part => {
          part.status = 'cancelled';
          this.record(part, message);
        });
      }
      this.links = [[], [], []];
      this.jobs = route.map(() => null);
    }

    tick(dt) {
      if (!this.active) return;
      for (const runtime of this.runtimes) {
        const s = runtime.state;
        if (s.door || s.estop || !s.servo) {
          this.end('stopped', `Dừng đơn do liên động tại trạm ${runtime.id + 1}`);
          return;
        }
      }
      if (this.status === 'paused') return;
      this.elapsed += dt;
      this.links.forEach((link, stage) => {
        const inletOccupied = this.runtimes[route[stage + 1]].state.parts.some(part => part.x < -1);
        link.forEach((item, index) => {
          const limit = index === 0 ? (inletOccupied ? .85 : 1) : Math.max(0, link[index - 1].progress - .15);
          if (item.progress < limit) item.progress = Math.min(limit, item.progress + dt / transit);
          if (item.progress === 1 && item.arrived === undefined) item.arrived = this.elapsed;
        });
        if (link.length >= capacity && (!this.jobs[stage] || this.jobs[stage].done)) {
          this.waitingForBuffer[stage] += dt;
        }
      });
      const press = this.runtimes[3];
      const p = press.state.production;
      if (this.fault === 'armed' && press.active?.op === 'PRESS' && p.pressStart !== null) {
        this.fault = 'blocked';
        press.pause();
        this.message = 'Máy ép đang lỗi · các trạm khác tiếp tục khi có phôi hoặc chỗ trống';
        this.record(this.jobs[2].part, 'Ép · mô phỏng lỗi truyền động');
      }
      if (p.pressStart !== null && !press.paused) {
        const time = press.state.elapsed - p.pressStart;
        if (!this.pressSamples.length || time - this.pressSamples.at(-1).time >= .08) {
          const stroke = global.LabProduction.pressStroke(press.state);
          this.pressSamples.push({ time, stroke, force: p.forceTarget * stroke });
        }
      }
      for (let stage = 3; stage >= 0; stage--) {
        const runtime = this.runtimes[route[stage]];
        const job = this.jobs[stage];
        const output = this.links[stage];
        if (job && !runtime.running) {
          if (runtime.phase !== 'complete') {
            this.end('stopped', `Trạm ${runtime.id + 1} · ${runtime.message}`);
            return;
          }
          if (!job.done) {
            this.finishStage(stage, job, runtime);
            job.done = true;
          }
          if (job.part.status !== 'transfer') this.jobs[stage] = null;
          else if (output.length < capacity) {
            output.push({ part: job.part, progress: 0 });
            runtime.state.lineOutput = null;
            this.record(job.part, 'Băng tải · chuyển đến ' + names[stage + 1]);
            this.jobs[stage] = null;
          }
        }
        if (this.jobs[stage] || (output && output.length >= capacity) || (stage === 2 && this.fault === 'blocked')) continue;
        const input = this.links[stage - 1];
        if (input) {
          const next = input[0];
          if (next?.arrived !== undefined) {
            const waiting = this.elapsed - next.arrived;
            if (waiting > .1) this.record(next.part, `Chờ vùng đệm ${waiting.toFixed(1)} s`);
            this.dispatch(stage, input.shift().part);
          }
        } else {
          const next = this.parts.find(part => part.status === 'waiting');
          if (next) this.dispatch(stage, next);
        }
      }
      if (this.finished === this.parts.length) this.end('complete', 'Đã hoàn tất đơn hàng');
    }

    stageStatus(stage) {
      const job = this.jobs[stage];
      if (stage === 2 && this.fault === 'blocked') return 'Lỗi máy ép';
      if (job && !job.done) return job.part.code;
      if (this.links[stage]?.length >= capacity) return 'Chờ vùng đệm';
      return this.active ? 'Chờ phôi' : '—';
    }

    report() {
      return { order: this.serial, status: this.status, elapsedSeconds: this.elapsed, bufferWaitSeconds: this.waitingForBuffer, parts: this.parts };
    }
  }

  Object.assign(global, { LabOrder, LabOrderRoute: route, LabOrderNames: names, LabOrderCapacity: capacity, LabOrderTransit: transit });
})(globalThis);
