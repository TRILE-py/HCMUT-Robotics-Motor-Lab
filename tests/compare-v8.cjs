// So sánh mô hình ở từng tick bằng mã V8 đọc trực tiếp từ bản sao lưu tar.gz.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {execFileSync}=require('node:child_process');
for(const file of ['robot/engine.js','equipment/experiments.js','equipment/production.js','robot/runtime.js']){
  vm.runInThisContext(fs.readFileSync(file,'utf8'),{filename:file});
}

(async()=>{
  const archive=process.argv[2];
  if(!archive)throw Error('Dùng: node tests/compare-v8.cjs <bản-sao-lưu-V8.tar.gz>');
  const source=execFileSync('tar',['-xOzf',archive,'./production/motors.js']);
  const {MotorOrder:V8}=await import('data:text/javascript;base64,'+source.toString('base64'));
  const {MotorOrder:V81}=await import('../production/motors.js');
  const make=Order=>new Order([0,1,2,3].map(i=>{
    const runtime=new LabRuntime(i,LabProduction.source(i));
    runtime.state.speed=i===3?1.5:1;
    return runtime;
  }));
  const snapshot=order=>[
    order.status,order.elapsed,order.counts,order.maxParallel,
    order.runtimes.map(r=>[r.state.robots[0].q,r.state.robots[0].grip,r.state.beltOffset]),
    order.lanes.map(l=>['press','pressTravel','pressApproach','pressReturn','clamp','probe'].map(k=>l[k]??0)),
    order.parts.map(p=>[p.rotor,p.cap,p.bolts,p.boltPresent,p.position,p.transit,p.component,p.boltDepth,p.toolSpin,p.spin,p.result]),
    order.sorting
  ];
  for(const n of [1,12,24]){
    const a=make(V8),b=make(V81);a.start(n);b.start(n);
    let ticks=0;
    while(a.active&&ticks<20000){
      a.tick(.05);b.tick(.05);ticks++;
      assert.deepEqual(snapshot(b),snapshot(a),`Sai khác mô hình lô ${n}, tick ${ticks}`);
    }
    assert.equal(b.status,'complete',b.message);
    assert.deepEqual(b.parts.map(p=>[p.force,p.stroke,p.torques,p.inspection,p.forceCurve,p.torqueCurves,p.testCurve]),
      a.parts.map(p=>[p.force,p.stroke,p.torques,p.inspection,p.forceCurve,p.torqueCurves,p.testCurve]));
    console.log(`${n} động cơ / ${ticks} tick · ${b.elapsed.toFixed(2)} s · ${b.passed} OK, ${b.rejected} NG · mô hình và phép đo trùng V8`);
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
