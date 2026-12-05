// V8: event-driven motor assembly line. Positions are in each original cell's local coordinates.
import { compileStation, pointName, programError, stageDefaults } from './station-programs.js';
// PHẦN 1 — Cấu hình và ánh xạ: chỉ số mảng là thứ tự công nghệ, giá trị là ID ô robot.
export const motorRoute = [2,1,3,0];
export const motorTasks = ['Lắp rotor vào stator','Lắp nắp + vòng bi trên, kiểm lực ép','Siết 4 vít theo đường chéo','Quét camera + kiểm định điện/cơ'];
export const stationCode=id=>String(motorRoute.indexOf(id)+1).padStart(2,'0');
export const stationNames=['ROTOR & STATOR ASSEMBLY','BEARING & PRESS FIT','AUTOMATIC SCREW FASTENING','END OF LINE TESTING'];
export const motorLabels=motorRoute.map((id,i)=>`STATION ${stationCode(id)} – ${stationNames[i]}`);
export const sorter=Object.freeze({x:1.42,z:1.343,retracted:.32,contact:.175,halfAperture:.23,bodyHalfWidth:.175,releaseY:-.455,ngY:-.96,ngZ:1.23,okX:2.14});
export const work = [.30,0,1.343], supply = [-.25,.82,.825];
export const screwSupply = [supply[0],supply[1],.964];
export const boltOffsets = [[.105,.105],[-.105,-.105],[.105,-.105],[-.105,.105]];
export const motorSpec = {housingHeight:.20, rotorHeight:.265, capHeight:.035, torqueMin:1.8, torqueMax:2.2, forceMin:2.0, forceMax:3.6, speedMin:2850, speedMax:3150, currentMax:1.8, vibrationMax:2.8};
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const smooth=t=>t*t*(3-2*t);
const at=(p,z)=>[p[0],p[1],p[2]+z];
const home=[0,20,-55,0,35,0];
// Slab test on the link centerline against the belt envelope with clearance.
// PHẦN 2 — Kiểm tra chuyển động: giao đoạn tâm khâu với hộp bao băng tải, có khoảng hở.
const beltBounds=[[-1.775,1.775],[-.30,.30],[1.135,1.378]];
function crossesBelt(a,b){
  let enter=0,exit=1;
  for(let i=0;i<3;i++){
    const d=b[i]-a[i],[min,max]=beltBounds[i];
    if(Math.abs(d)<1e-9){if(a[i]<min||a[i]>max)return false;continue;}
    const t1=(min-a[i])/d,t2=(max-a[i])/d;
    enter=Math.max(enter,Math.min(t1,t2));
    exit=Math.min(exit,Math.max(t1,t2));
    if(exit<enter)return false;
  }
  return true;
}
const validatePose=(r,q)=>{
  if(!q.every((v,i)=>Number.isFinite(v)&&v>=globalThis.LabLimits[i][0]&&v<=globalThis.LabLimits[i][1]))throw Error('Giới hạn khớp');
  const {points}=globalThis.kinematics({...r,q});
  if(points.some(([x,y,z])=>Math.abs(x)>2.05||Math.abs(y)>1.15||z<.69||z>2.84))throw Error('Giới hạn vùng làm việc của trạm');
  if(points.some((a,i)=>i>0&&crossesBelt(points[i-1],a)))throw Error('Va chạm dự kiến giữa cánh tay robot và băng tải');
};
const applyPose=(r,q)=>{validatePose(r,q);r.q=q;};
const readyState=r=>!r.state.door&&!r.state.estop&&r.state.servo&&r.state.mode==='AUTO';
const faults=['none','none','none','press','none','torque','none','bearing','none','none','none','none'];
const cameraOffsets=[[-.20,0],[0,0],[.20,0],[0,-.20]];
const crossOrder=[1,3,2,4];
const partHeight=[.265,.035];
const pressInvalid=p=>({ 'press-offset':'Lệch trục', 'missing-bearing':'Thiếu vòng bi', 'press-unclamped':'Đồ gá chưa kẹp', 'press-sensor':'Cảm biến chưa xác nhận vị trí' }[p.fault]);
function stationPoints(stage){
  const points={HOME:{q:[...home]}};
  if(stage<2){
    const height=partHeight[stage],bottom=stage===0?.018:.212;
    const contact=height+globalThis.labTool.faceOffset;
    const target=at(work,bottom);
    Object.assign(points,{
      PICK_APPROACH:{tcp:at(supply,contact+.18)}, PICK_CONTACT:{tcp:at(supply,contact)},
      PICK_LIFT:{tcp:at(supply,contact+.22)}, ASSEMBLY_APPROACH:{tcp:at(target,contact+.22)},
      ASSEMBLY_CONTACT:{tcp:at(target,contact)}, RETRACT:{tcp:at(target,contact+.22)}
    });
  }
  if(stage===2)boltOffsets.forEach(([dx,dy],j)=>{
    const target=[work[0]+dx,work[1]+dy,work[2]+.257+globalThis.labTool.faceOffset];
    points[`BOLT_${crossOrder[j]}_APPROACH`]={tcp:at(target,.13)};
  });
  if(stage===3)cameraOffsets.forEach(([dx,dy],j)=>{
    points[`CAMERA_${j+1}`]={tcp:[work[0]+dx,work[1]+dy,work[2]+.62]};
  });
  return points;
}
// PHẦN 3 — Điều phối đơn hàng và trạng thái dùng chung.
export class MotorOrder {
  constructor(runtimes){Object.assign(this,{kind:'motor',runtimes,parts:[],serial:0,status:'idle',elapsed:0,counts:[0,0,0,0],message:'Sẵn sàng',lanes:[],buffers:[null,null,null],reserved:[false,false,false],output:{OK:[],NG:[]},history:[],maxParallel:0,metrics:[]});this.programs=stageDefaults.map(source=>({source,points:{}}));}
  get defaultPrograms(){return stageDefaults.slice();}
  getPrograms(stage){return this.programs[stage];}
  pointsFor(stage,overrides=this.programs[stage].points){return {...stationPoints(stage),...overrides};}
  validateProgram(stage,source,overrides=this.programs[stage].points){
    const defaults=stationPoints(stage),points={...defaults};
    const robot=this.runtimes[motorRoute[stage]].state.robots[0];
    if(!overrides||typeof overrides!=='object'||Array.isArray(overrides)||Object.keys(overrides).length>100)throw Error('Danh sách điểm không hợp lệ (tối đa 100 điểm)');
    const savedPoints={};
    for(const [name,point] of Object.entries(overrides)){
      if(!pointName.test(name)||['HOME','PICK_CONTACT','ASSEMBLY_CONTACT'].includes(name))throw Error(`Không thể ghi đè điểm ${name}`);
      if(!point||!Array.isArray(point.tcp)||point.tcp.length!==3||!point.tcp.every(Number.isFinite))throw Error(`${name} · Cần ba tọa độ hữu hạn`);
      const {tcp,q}=point;
      if(Math.abs(tcp[0])>2.05||Math.abs(tcp[1])>1.15||tcp[2]<.69||tcp[2]>2.84)throw Error(`${name} · Tọa độ ngoài vùng làm việc`);
      try{
        const solve=globalThis.solveRobotPose({...robot,q:home},tcp);
        validatePose(robot,solve);
        if(q!==undefined){
          if(!Array.isArray(q)||q.length!==6)throw Error('Cần đủ sáu góc khớp');
          validatePose(robot,q);
          if(Math.hypot(...globalThis.kinematics({...robot,q}).tip.map((v,j)=>v-tcp[j]))>.002)throw Error('Tọa độ TCP không khớp với góc đã dạy');
        }
      }catch(e){throw Error(`${name} · ${e.message}`);}
      savedPoints[name]={tcp:[...tcp],...(q?{q:[...q]}:{})};
      points[name]=savedPoints[name];
    }
    return {...compileStation(source,stage,points),source,points,savedPoints};
  }
  setProgram(stage,source,points){
    if(this.active)throw Error('Dừng chu trình trước khi thay chương trình đã lưu');
    const checked=this.validateProgram(stage,source,points);
    this.programs[stage]={source,points:checked.savedPoints};
    return checked.warnings;
  }
  startProgram(stage,step=false){
    if(!Number.isInteger(stage)||!motorRoute.includes(stage))throw Error('Robot không hợp lệ');
    this.start(1,false,false,'',{stage,step});
  }
  stepProgram(stage){
    if(!this.active){this.startProgram(stage,true);return;}
    if(this.practice?.stage!==stage||this.status!=='paused')throw Error('Chỉ STEP khi robot này đang tạm dừng trong phiên chạy riêng');
    this.togglePause();
    this.practice.budget=this.lanes[stage].execution?.line?0:1;
    this.tick(0);
  }
  get active(){return this.status==='running'||this.status==='paused'||this.status==='interlock'||this.status==='fault';}
  get busyStages(){if(this.status!=='running')return [];return this.lanes.flatMap((l,i)=>l.action?.duration&&!l.done&&l.action.robot!==false?[i]:[]);}
  get stageStatuses(){return motorRoute.map((id,i)=>{const l=this.lanes[i];return ['stopped','error'].includes(this.status)?'STOPPED':this.status==='fault'?'FAULT · '+(l?.action?.label??'Chờ'):this.status==='interlock'?'INTERLOCK · '+(l?.action?.label??'Chờ'):l?.done?'COMPLETE':l?.action?.label??(this.status==='complete'?'COMPLETE':'READY');});}
  get passed(){return this.output.OK.length;}
  get rejected(){return this.output.NG.length;}
  get trayStatus(){return {OK:this.trays?.OK?.code??null,NG:this.trays?.NG?.code??null};}
  get bottleneck(){
    const averages=this.metrics.map(m=>m.service.length?(m.busy+m.machine+m.transfer)/m.service.length:0);
    const max=Math.max(0,...averages);
    return max>0?averages.indexOf(max)+1:null;
  }
  // Khởi tạo một lô từ số lượng, chế độ cấp phôi và kịch bản lỗi; tạo một generator cho mỗi trạm.
  start(n,allDefective=false,sequential=false,firstFault='',practice=null){
    if(this.active)throw Error('Dây chuyền đang hoạt động');
    if(!Number.isInteger(n)||n<1||n>24)throw Error('Số lượng phải từ 1 đến 24 động cơ');
    if(this.runtimes.some(r=>r.running||r.state.conveyor||!readyState(r)))throw Error('Cần cả bốn trạm dừng, AUTO, cửa đóng, servo ON');
    const executable=this.programs.map(({source,points},i)=>this.validateProgram(i,source,points));
    this.practice=practice?{stage:practice.stage,budget:practice.step?1:Infinity}:null;
    this.serial++; this.elapsed=0; this.status='running'; this.message='Đang sản xuất'; this.sequential=!!sequential; this.counts=[0,0,0,0]; this.buffers=[null,null,null]; this.reserved=[false,false,false]; this.output={OK:[],NG:[]};this.trays={OK:null,NG:null};this.sorting=null;this.history=[];this.maxParallel=0;this.reworks=0;this.timeline=motorRoute.map(()=>[]);this.inputIndex=0;this.interlockReason='';this.faultInput='none';
    this.parts=Array.from({length:n},(_,i)=>({code:`M${this.serial}-${String(i+1).padStart(3,'0')}`,fault:allDefective?'bearing':(i===0&&firstFault)||faults[i%faults.length],history:[],rotor:false,cap:false,pressed:false,bolts:[false,false,false,false],boltPresent:[false,false,false,false],torques:[null,null,null,null],forceCurve:[],torqueCurves:[],testCurve:[],inspection:null,spin:0,stage:-1,position:null,component:null}));
    this.metrics=motorRoute.map(()=>({busy:0,blocked:0,starved:0,transfer:0,machine:0,cycles:[],service:[],start:0}));
    this.runtimes.forEach(r=>{
      const {speed,robots}=r.state;
      const q=[...robots[0].q];
      r.reset();r.state.speed=speed;r.state.robots[0].q=q;r.state.parts=[];r.orderManaged=true;
    });
    this.lanes=motorRoute.map((_,i)=>({steps:this.practice?this.practiceProcess(i):this.process(i),program:executable[i],time:0,done:false,action:null,part:null,press:0,probe:0}));
    this.tick(0);
  }
  note(part,event){part.history.push({seconds:this.elapsed,station:this.processingStage+1,event});}
  // FSM một trạm: nhận phôi, gọi công đoạn, chờ buffer rồi giao phôi.
  // Buffer chỉ nhận sau khi chuyển xong; reserved khóa chỗ trong suốt hành trình.
  *process(i){
    const lane=this.lanes[i], runtime=this.runtimes[motorRoute[i]];
    while(true){
      yield {label:i===0?'STARVED · Chờ cấp vỏ':'STARVED · Chờ bán thành phẩm',ready:()=>i===0?this.inputIndex>=this.parts.length||(!this.sequential||this.passed+this.rejected===this.inputIndex):this.buffers[i-1]||this.lanes[i-1].done};
      const p=i===0?this.parts[this.inputIndex++]:this.buffers[i-1];if(!p)return;
      lane.part=p;lane.execution=null;this.metrics[i].start=this.elapsed;
      if(i===0){p.stage=0;p.position=[-1.55,0,work[2]];this.note(p,'Cấp cụm vỏ, stator và vòng bi dưới (đã lắp sẵn)');yield this.slide(p,work,1.6,'Băng tải đưa vỏ vào đồ gá');}
      else {this.buffers[i-1]=null; yield this.slide(p,work,1.2,'Băng tải đưa phôi từ bộ đệm vào đồ gá');}
      this.note(p,motorTasks[i]+' · Bắt đầu');
      yield* this.executeProgram(i,p);
      this.counts[i]++;runtime.state.cycles++;this.metrics[i].cycles.push(this.elapsed-this.metrics[i].start);
      this.note(p,motorTasks[i]+(this.stationPassed(i,p)?' · Hoàn thành':' · Kết thúc với công đoạn thiếu hoặc NG'));
      if(i<3){
        yield {label:'BLOCKED · Chờ bộ đệm trống',ready:()=>!this.buffers[i]&&!this.reserved[i]};
        this.reserved[i]=true;
        const from=[...p.position],to=[-1.55,0,work[2]];
        yield {label:'TRANSFER · Chuyển sang trạm kế',duration:2.6,robot:false,belt:true,animate:t=>{p.transit={fromStage:i,stage:i+1,from,to,t};if(t===1){p.stage=i+1;p.position=to;p.transit=null;}}};
        this.buffers[i]=p;this.reserved[i]=false;
      }else yield* this.unload(p);
      this.finishInstruction(lane.execution);
      this.metrics[i].service.push(this.elapsed-this.metrics[i].start);
      lane.part=null;
    }
  }
  stationPassed(i,p){return [p.rotor,p.cap&&p.pressed,p.bolts.every(Boolean),p.inspection&&!p.inspection.reason][i];}
  // Dùng cùng đồng hồ và executor nhưng chỉ cấp một phôi mẫu, không chuyển sang trạm khác.
  *practiceProcess(i){
    if(i!==this.practice.stage)return;
    const p=this.parts[0],lane=this.lanes[i];
    Object.assign(p,{stage:i,position:[...work],rotor:i>0,cap:i>1,pressed:i>1});
    if(i===3){p.bolts.fill(true);p.boltPresent.fill(true);}
    lane.part=p;
    this.note(p,'THỰC HÀNH · Phôi mẫu có sẵn các công đoạn trước');
    yield* this.executeProgram(i,p);
    this.counts[i]++;
    if(i===3){yield* this.unload(p);this.finishInstruction(lane.execution);}
    lane.part=null;
  }
  *executeProgram(i,p){
    const lane=this.lanes[i];
    const run=lane.execution={part:p.code,line:null,completed:new Set(),speed:null,scans:new Set(),screws:new Set()};
    for(const instruction of lane.program.code){
      if(this.practice?.budget===0){
        this.status='paused';this.message='STEP · Chờ lệnh kế tiếp';
        yield {label:'STEP · Chờ lệnh kế tiếp',ready:()=>this.status==='running'};
      }
      if(this.practice)this.practice.budget--;
      run.line=instruction.line;run.started=this.elapsed;run.seconds=0;
      try{yield* this.executeInstruction(i,p,instruction);}
      catch(e){run.error=e.message;throw programError(instruction.line,e.message);}
      if((!this.practice&&instruction.op==='TRANSFER NEXT')||instruction.op==='SORT OK_NG')return;
      this.finishInstruction(run);
    }
  }
  finishInstruction(run){
    run.seconds=this.elapsed-run.started;run.completed.add(run.line);run.line=null;
  }
  *executeInstruction(i,p,{op,value}){
    const lane=this.lanes[i],r=this.runtimes[motorRoute[i]].state.robots[0];
    const run=lane.execution,points=lane.program.points;
    const homeSafe=()=>r.q.every((q,j)=>Math.abs(q-home[j])<.01);
    const tcpNear=(target,tolerance=.002)=>Math.hypot(...globalThis.kinematics(r).tip.map((v,j)=>v-target[j]))<=tolerance;
    switch(op){
      case 'WAIT PART': if(lane.part!==p)throw Error('Sản phẩm chưa đến trạm');break;
      case 'SPEED': run.speed=value==='PANEL'?null:value/100;break;
      case 'WAIT': if(value>0)yield {label:'WAIT · Chờ theo chương trình',duration:value,robot:false,dwell:true};break;
      case 'HOME': case 'MOVEJ': case 'MOVEL': {
        if(lane.clamp)throw Error('Nhả đồ gá trước khi di chuyển robot');
        const point=points[value??'HOME'];
        const carry=run.holding?robot=>{
          const [x,y,z]=globalThis.kinematics(robot).tip;
          p.component.position=[x,y,z-(partHeight[i]+globalThis.labTool.faceOffset)];
        }:undefined;
        if(op==='MOVEL')yield this.moveLinear(i,point.tcp,'MOVEL · '+value,carry,value==='ASSEMBLY_CONTACT'?1.5:.35);
        else yield this.move(i,point.q??point.tcp,'MOVEJ · '+(value??'HOME'),carry);
        run.arrival=op;break;
      }
      case 'GRIP OPEN':
        if(run.holding)throw Error('Đưa linh kiện đến vị trí lắp trước khi nhả đầu gắp');
        r.grip=false;break;
      case 'GRIP CLOSE':
        if(p.component&&!run.holding){
          if(run.arrival!=='MOVEL'||!tcpNear(points.PICK_CONTACT.tcp))throw Error('Đầu gắp chưa đến điểm lấy linh kiện bằng MOVEL');
          run.holding=true;
        }
        r.grip=true;break;
      case 'PREPARE ROTOR': case 'PREPARE CAP': {
        const kind=i===0?'rotor':'cap';
        if(p[kind]||p.component)throw Error('Linh kiện đã được cấp hoặc lắp');
        if(lane.clamp)throw Error('Nhả đồ gá trước khi cấp linh kiện');
        p.component={kind,position:[...supply]};break;
      }
      case 'INSERT ROTOR': case 'PLACE CAP':
        if(!run.holding||!r.grip||!p.component)throw Error('Chưa gắp linh kiện');
        if(run.arrival!=='MOVEL'||!tcpNear(points.ASSEMBLY_CONTACT.tcp))throw Error('Chưa đến điểm lắp bằng MOVEL');
        p.component=null;r.grip=false;run.holding=false;
        if(i===0){p.rotor=true;this.note(p,'Rotor đã lắp đồng trục; vòng bi dưới thuộc cụm đầu vào');}
        else p.cap=true;
        break;
      case 'CLAMP ON':
        if(!p.cap||!homeSafe())throw Error('Cần đặt nắp và đưa robot về HOME trước khi kẹp');
        if(pressInvalid(p)){p.pressIssue=pressInvalid(p);break;}
        yield {label:'PRESS · Kẹp và xác nhận vị trí',duration:.25,robot:false,animate:t=>{lane.clamp=smooth(t);}};break;
      case 'PRESS START':
        if(!p.cap||!homeSafe())throw Error('Máy ép chưa sẵn sàng: cần có nắp và robot ở HOME');
        if(!pressInvalid(p)&&lane.clamp!==1)throw Error('Đồ gá chưa kẹp');
        if(p.force!==undefined)throw Error('Chu trình ép đã thực hiện');
        yield* this.press(p);break;
      case 'CLAMP OFF':
        if(lane.clamp){
          const travel=lane.pressTravel??0;
          yield {label:'PRESS · Đỗ đầu ép và nhả kẹp',duration:.42,robot:false,animate:t=>{lane.pressTravel=travel*(1-smooth(t));lane.clamp=1-smooth(t);}};
          lane.pressApproach=lane.press=lane.pressReturn=0;
          if(p.force!==undefined)this.note(p,`Ép: ${p.force.toFixed(2)} kN / ${p.stroke} mm · ${p.pressIssue??'OK'}`);
        }
        break;
      case 'SCREW':
        if(run.screws.has(value))throw Error(`Vít ${value} đã được xử lý`);
        run.screws.add(value);
        yield* this.tighten(p,crossOrder.indexOf(value));break;
      case 'CAMERA SCAN': {
        const index=cameraOffsets.findIndex((_,j)=>tcpNear(points[`CAMERA_${j+1}`].tcp)&&tcpNear(stationPoints(3)[`CAMERA_${j+1}`].tcp,.08));
        if(index<0)throw Error('Camera chưa ở điểm quét hợp lệ');
        yield {label:'VISION · Kiểm tra linh kiện/vít',duration:.45};
        run.scans.add(index);break;
      }
      case 'MOTOR TEST':
        if(!homeSafe())throw Error('Rút camera về HOME trước khi chạy thử động cơ');
        if(p.inspection)throw Error('Đã thử động cơ');
        yield* this.test(p,value);break;
      case 'CHECK ALIGNMENT': this.note(p,p.rotor?'Đồng trục · OK':'Chưa lắp rotor');break;
      case 'CHECK FORCE': this.note(p,p.force===undefined?'Chưa đo lực ép':`Lực ép · ${p.force} kN`);break;
      case 'CHECK STROKE': this.note(p,p.stroke===undefined?'Chưa đo hành trình':`Hành trình · ${p.stroke} mm`);break;
      case 'CHECK TORQUE': this.note(p,`Vít đạt mômen · ${p.bolts.filter(Boolean).length}/4`);break;
      case 'CHECK SPEED': case 'CHECK CURRENT': case 'CHECK VIBRATION': case 'CHECK QUALITY': {
        const field={'CHECK SPEED':'rpm','CHECK CURRENT':'A','CHECK VIBRATION':'mm_s','CHECK QUALITY':'label'}[op];
        this.note(p,`${op} · ${p.inspection?.[field]??'Chưa thử động cơ'}`);break;
      }
      case 'TRANSFER NEXT':
        if(lane.clamp||r.grip||p.component)throw Error('Nhả đồ gá và đầu gắp trước khi bàn giao');
        {
          const [x,y,z]=globalThis.kinematics(r).tip;
          if(Math.hypot(x-work[0],y-work[1])<.24&&z<work[2]+.32+globalThis.labTool.faceOffset)throw Error('Rút đầu công tác khỏi phôi trước khi bàn giao');
        }
        break;
      case 'SORT OK_NG':
        if(!homeSafe())throw Error('Rút camera về HOME trước khi phân loại');
        if(!p.inspection)p.inspection={reason:'Chưa thử động cơ',label:'Chưa thử động cơ'};
        if(run.scans.size!==4){
          p.inspection.reason=[p.inspection.reason,'Chưa đủ bốn điểm quét'].filter(Boolean).join('; ');
          p.inspection.label=p.inspection.reason;
        }
        break;
    }
  }
  // PHẦN 4 — Các thao tác di chuyển dùng chung.
  slide(p,target,duration,label){const from=[...p.position];return{label,duration,robot:false,belt:true,animate:t=>{p.position=lerp(from,target,smooth(t));}};}
  // MoveJ: nhận góc đích hoặc vị trí TCP, lấy mẫu kiểm tra rồi nội suy góc theo smoothstep.
  move(i,target,label,callback,minimum=.35){
    const r=this.runtimes[motorRoute[i]].state.robots[0],from=[...r.q];
    this.lanes[i].tcpTarget=null;
    const to=Array.isArray(target)&&target.length===6?target:globalThis.solveRobotPose(r,target);
    if(!to.every((q,j)=>Number.isFinite(q)&&q>=globalThis.LabLimits[j][0]&&q<=globalThis.LabLimits[j][1]))throw Error('Giới hạn khớp');
    for(let k=0;k<=12;k++)validatePose(r,lerp(from,to,k/12));
    const duration=Math.max(minimum,...to.map((q,j)=>Math.abs(q-from[j])/85));
    return{label,duration,animate:t=>{applyPose(r,lerp(from,to,smooth(t)));callback?.(r,t);}};
  }
  // MoveL: lấy mẫu đoạn thẳng TCP, chọn nghiệm IK gần tư thế trước và kiểm tra sai số/hướng.
  // Trả descriptor để tick() áp dụng tư thế theo tiến độ thời gian, có callback mang linh kiện.
  moveLinear(i,target,label,callback,minimum=.35){
    const r=this.runtimes[motorRoute[i]].state.robots[0],from=globalThis.kinematics(r).tip;
    let q=[...r.q],maxStep=0;
    const distance=Math.hypot(...target.map((x,j)=>x-from[j]));
    const samples=Math.max(8,Math.ceil(distance/.012));
    const solve=(seed,point)=>{
      const pose=globalThis.solveRobotPose({...r,q:seed},point);
      validatePose(r,pose);
      const {tip,basis}=globalThis.kinematics({...r,q:pose});
      if(Math.hypot(...tip.map((x,j)=>x-point[j]))>.002||basis[2][2]<.999)throw Error('Sai số vị trí hoặc hướng TCP');
      return pose;
    };
    for(let k=1;k<=samples;k++){
      const next=solve(q,lerp(from,target,k/samples));
      maxStep=Math.max(maxStep,...next.map((v,j)=>Math.abs(v-q[j])));
      q=next;
    }
    if(maxStep>20)throw Error('Nghiệm IK không liên tục trên đường thẳng');
    const duration=Math.max(minimum,distance/.25,1.5*maxStep*samples/125);
    const lane=this.lanes[i];
    return{label,duration,animate:t=>{
      const point=lerp(from,target,smooth(t));
      applyPose(r,solve(r.q,point));
      lane.tcpTarget=point;
      lane.tcpError=Math.hypot(...globalThis.kinematics(r).tip.map((v,j)=>v-point[j]));
      callback?.(r,t);
    }};
  }
  // PHẦN 5 — Chương trình công nghệ; các generator yield từng thao tác cho tick().
  // Trạm 02: các pha kẹp, tiếp cận, ép, thu và nhả. Lực mô phỏng tăng theo tiến độ lũy thừa 1,7.
  *press(p){
    const lane=this.lanes[1];
    const max=p.fault==='press'?4.6:2.65+(Number(p.code.slice(-3))%5)*.12;
    const stroke=p.fault==='press-short'?6:12;
    const invalid=pressInvalid(p);
    p.forceCurve=[];
    if(invalid){p.pressIssue=invalid;this.note(p,`Không kích hoạt máy ép · ${invalid}`);return;}
    yield {label:'PRESS · Định vị đầu ép',duration:.42,robot:false,animate:t=>{lane.pressTravel=smooth(t);}};
    yield {label:'PRESS · Tiếp cận cụm vòng bi',duration:.36,robot:false,animate:t=>{lane.pressApproach=smooth(t);}};
    yield {label:'PRESS · Đo lực theo hành trình',duration:.70,robot:false,animate:t=>{
      const fraction=smooth(t);
      p.pressProgress=lane.press=stroke/12*fraction;
      p.forceCurve.push({mm:stroke*fraction,kN:max*fraction**1.7});
    }};
    yield {label:'PRESS · Thu đầu ép',duration:.36,robot:false,animate:t=>{lane.pressReturn=smooth(t);}};
    p.force=max;p.stroke=stroke;
    p.pressed=stroke===12&&max>=motorSpec.forceMin&&max<=motorSpec.forceMax;
    p.pressIssue=p.pressed?null:stroke<12?'Thiếu hành trình':'Quá lực';
  }

  // Trạm 03: lần lượt cấp và siết vít ở bốn offset chéo; ghi mômen/góc và siết lại nếu thiếu mômen.
  *tighten(p,j){
    const i=2,r=this.runtimes[motorRoute[i]].state.robots[0];
    {
      const [dx,dy]=boltOffsets[j],target=[work[0]+dx,work[1]+dy,work[2]+.257+globalThis.labTool.faceOffset];
      const contact=.030+globalThis.labTool.faceOffset;
      const approach=this.lanes[i].program.points[`BOLT_${crossOrder[j]}_APPROACH`].tcp;
      yield this.move(i,approach,`Định vị vít ${j+1}`);
      if(p.fault==='missing-screw'&&j===1){this.note(p,`Vít ${j+1} · Không có vít ở đầu cấp`);return;}
      const tip=()=>globalThis.kinematics(r).tip;
      // Automatic pneumatic feeder injects a screw into the head, eliminating a return trip to the feeder.
      yield {label:`FEED · Cấp vít ${j+1} qua ống dẫn`,duration:.36,animate:t=>{const [x,y,z]=tip();p.component={kind:'screw',position:[x,y,z-contact+.032*(1-t)]};}};
      r.grip=true;
      const carry=robot=>{const [x,y,z]=globalThis.kinematics(robot).tip;p.component.position=[x,y,z-contact];};
      yield this.moveLinear(i,target,`MOVEL · Đưa vít ${j+1} vào lỗ`,carry);
      p.boltPresent[j]=true;p.component=null;r.grip=false;
      let peak=j!==1?2+(j%2?.04:-.04):({torque:1.35,'torque-high':2.65,'jammed-screw':2.65}[p.fault]??2.04);
      const travel=p.fault==='jammed-screw'&&j===1?.26:1;let curve=[];p.torqueCurves.push({bolt:j+1,attempt:1,samples:curve});
      yield {label:`TORQUE · Siết vít ${j+1}/4`,duration:1.05,animate:t=>{p.boltDepth??=[0,0,0,0];p.boltDepth[j]=travel*t;p.toolSpin=travel*t*3*Math.PI;applyPose(r,globalThis.solveRobotPose(r,at(target,-.020*travel*t)));curve.push({angle:540*travel*t,Nm:peak*t*t});}};
      if(peak<motorSpec.torqueMin){
        this.note(p,`Vít ${j+1} thiếu mômen (${peak.toFixed(2)} Nm) · REWORK`);this.reworks++;peak=2.02;curve=[];p.torqueCurves.push({bolt:j+1,attempt:2,samples:curve});
        yield {label:`REWORK · Siết lại vít ${j+1}`,duration:.8,animate:t=>{p.toolSpin=(3+t)*Math.PI;curve.push({angle:180*t,Nm:1.35+(peak-1.35)*t});}};
      }
      p.torques[j]=peak;p.bolts[j]=peak>=motorSpec.torqueMin&&peak<=motorSpec.torqueMax;p.toolSpin=0;
      this.note(p,`Vít ${j+1} · ${peak.toFixed(2)} Nm`);yield this.moveLinear(i,approach,'MOVEL · Rút đầu siết');
    }
  }
  // Trạm 04: quét theo điểm, tính RPM/dòng/rung từ tình trạng lắp ráp và lưu quyết định kiểm định.
  *test(p,duration){
    const i=3,lane=this.lanes[i];
    const boltFaults=p.bolts.filter(ok=>!ok).length;
    const bearingFault=p.fault==='bearing'||p.fault==='missing-bearing';
    const speed=bearingFault?2680:3000-(p.pressed?0:220);
    const current=(bearingFault?2.25:p.pressed?1.22:1.98)+.09*boltFaults;
    const vibration=(bearingFault?4.7:p.pressed?1.3:3.4)+.55*boltFaults;
    yield {label:'TEST · Kết nối đầu đo',duration:.6,robot:false,animate:t=>{lane.probe=t;}};
    yield {label:'TEST · Chạy thử động cơ',duration,robot:false,animate:t=>{
      const ramp=.2, decel=.8,f=Math.min(t/ramp,1,(1-t)/(1-decel));
      const integral=t<ramp?t*t/(2*ramp):t<decel?t-ramp/2:t-ramp/2-(t-decel)**2/(2*(1-decel));
      p.spin=speed/60*2*Math.PI*duration*integral;
      p.testCurve.push({seconds:duration*t,rpm:speed*f,A:current*f,mm_s:vibration*f});
    }};
    yield {label:'TEST · Ngắt điện và rút đầu đo',duration:.6,robot:false,animate:t=>{lane.probe=1-t;}};
    const reasons=[];if(!p.rotor||!p.cap||p.bolts.some(x=>!x))reasons.push('Thiếu linh kiện/vít');if(!p.pressed)reasons.push(p.pressIssue??'Ép NG');if(speed<motorSpec.speedMin||speed>motorSpec.speedMax)reasons.push('Tốc độ NG');if(current>motorSpec.currentMax)reasons.push('Dòng điện NG');if(vibration>motorSpec.vibrationMax)reasons.push('Độ rung NG');
    p.inspection={reason:reasons.length?reasons.join('; '):null,label:reasons.join('; ')||'Đạt toàn bộ ngưỡng',rpm:speed,A:current,mm_s:vibration};
    this.note(p,`${speed} rpm · ${current.toFixed(2)} A · ${vibration.toFixed(2)} mm/s · ${reasons.length?'NG: '+p.inspection.reason:'OK'}`);
  }
  // Trạm 04: dùng quyết định kiểm định chọn khay. Trong pha đẩy, mặt xi lanh bám theo Y của phôi cộng khoảng tiếp xúc.
  // Chỉ ghi nhận đầu ra khi tọa độ đích khớp và khay còn chỗ.
  *unload(p){
    const result=p.inspection.reason?'NG':'OK';
    yield this.slide(p,[sorter.x,0,sorter.z],1,'Băng tải đưa động cơ đến cảm biến phân loại');
    if(sorter.halfAperture<sorter.bodyHalfWidth||sorter.releaseY>-.265-sorter.bodyHalfWidth){
      throw Error('Va chạm dự kiến tại cửa ra NG');
    }
    const state=this.sorting={part:p.code,result,sensor:true,face:sorter.retracted,phase:'DETECTED'};
    this.note(p,'Cảm biến phân loại xác nhận động cơ; băng tải dừng');
    if(this.trays[result]){
      state.phase='TRAY_FULL';
      yield {label:`BLOCKED · Đổi khay ${result} đầy`,duration:1,robot:false};
      this.trays[result].archived=true;
      this.trays[result]=null;
    }
    if(result==='OK'){
      state.phase='BELT';
      yield this.slide(p,[sorter.okX,0,sorter.z],1.15,'Băng tải đưa động cơ thẳng vào khay OK');
    }else{
      state.phase='APPROACH';
      yield {label:'Xi lanh tiến đến thân động cơ',duration:.28,robot:false,animate:t=>{
        state.face=sorter.retracted+(sorter.contact-sorter.retracted)*smooth(t);
      }};
      state.phase='PUSH';
      yield {label:'Xi lanh đẩy NG ngang qua mép băng tải',duration:.72,robot:false,animate:t=>{
        p.position=[sorter.x,sorter.releaseY*smooth(t),sorter.z];
        state.face=p.position[1]+sorter.contact;
      }};
      state.phase='CHUTE';
      yield {label:'Máng dốc đưa động cơ vào khay NG',duration:.8,robot:false,animate:t=>{
        const distance=(sorter.releaseY-sorter.ngY)*smooth(t);
        const chuteRun=sorter.releaseY-sorter.ngY-sorter.bodyHalfWidth;
        const rise=(sorter.z-sorter.ngZ)*Math.max(0,(distance-sorter.bodyHalfWidth)/chuteRun);
        p.position=[sorter.x,sorter.releaseY-distance,sorter.z-rise];
      }};
    }
    const target=result==='OK'?[sorter.okX,0,sorter.z]:[sorter.x,sorter.ngY,sorter.ngZ];
    if(p.position.some((value,i)=>Math.abs(value-target[i])>1e-6)||this.trays[result])throw Error('Khay chưa xác nhận nhận sản phẩm');
    state.sensor=false;
    p.result=result;
    this.trays[result]=p;
    this.output[result].push(p);
    this.lanes[3].part=null;
    this.note(p,`Cảm biến xác nhận đã nhập khay ${result}`);
    if(result==='NG'){
      state.phase='RETRACT';
      const from=state.face;
      yield {label:'Thu xi lanh về vị trí ban đầu',duration:.4,robot:false,animate:t=>{
        state.face=from+(sorter.retracted-from)*smooth(t);
      }};
    }
    this.sorting=null;
  }
  // PHẦN 6 — Đồng hồ, xử lý lỗi và an toàn.
  // Kiểm tra liên động trước khi tăng thời gian. Duyệt từ đầu ra về đầu vào để xử lý trạm nhận trước.
  tick(dt){
    if(!this.active)return;
    const bad=this.runtimes.flatMap((r,i)=>{
      const {door,estop}=r.state;
      if(door||estop)r.state.servo=false;
      const reason=estop?'E-stop đang kích hoạt':door?'Cửa bảo vệ đang mở':!r.state.servo?'Servo đang tắt':r.state.mode!=='AUTO'?'Cần chế độ AUTO':null;
      return reason?[`Trạm ${stationCode(i)}: ${reason}`]:[];
    });
    if(bad.length){this.status='interlock';this.interlockReason=bad.join(', ');this.message='Dừng liên động · '+this.interlockReason;return;}
    if(this.faultInput&&this.faultInput!=='none'){this.status='fault';this.message='FAULT · '+({sensor:'Mất tín hiệu cảm biến nhận phôi',supply:'Thiếu linh kiện tại bộ cấp',press:'Máy ép không sẵn sàng',driver:'Đầu siết vít không sẵn sàng'}[this.faultInput]??'Lỗi thiết bị');return;}
    if(this.status!=='running')return;
    dt=Math.max(0,Math.min(.1,Number(dt)||0));this.elapsed+=dt;
    let stage=0;
    try{
      for(let i=3;i>=0;i--){
        stage=i;this.processingStage=i;
        const l=this.lanes[i],r=this.runtimes[motorRoute[i]],m=this.metrics[i];if(l.done)continue;
        if(l.action?.duration){
          if(l.action.label.startsWith('BLOCKED'))m.blocked+=dt;
          else if(l.action.robot===false){if(l.action.belt)m.transfer+=dt;else if(!l.action.dwell)m.machine+=dt;}else {m.busy+=dt;const intervals=this.timeline[i],last=intervals.at(-1);if(last&&last.code===l.part?.code&&Math.abs(last.end-(this.elapsed-dt))<1e-7)last.end=this.elapsed;else intervals.push({code:l.part?.code,start:this.elapsed-dt,end:this.elapsed});}
          l.time+=dt*(l.action.robot===false?1:Math.max(.1,l.execution?.speed??r.state.speed));r.state.elapsed+=dt;
          const t=Math.min(1,l.time/l.action.duration);l.action.animate?.(t);
          if(l.action.belt)r.state.beltOffset=(r.state.beltOffset+dt*.45)%.15;
          if(t<1)continue;l.action=null;
        }
        while(!l.action||(l.action.ready&&l.action.ready())){const n=l.steps.next();l.action=n.value;l.done=n.done;l.time=0;if(n.done)break;if(l.action?.duration){l.action.animate?.(0);break;}}
        if(l.action?.ready){if(l.action.label.startsWith('BLOCKED'))m.blocked+=dt;else m.starved+=dt;}
      }
      this.maxParallel=Math.max(this.maxParallel,this.busyStages.length);
      if(this.lanes.every(l=>l.done))this.end('complete',this.practice?'Hoàn tất chạy riêng':'Hoàn tất lô động cơ');else if(this.status==='running')this.message=`Đang chạy · ${this.busyStages.length}/4 robot/công đoạn công nghệ · WIP ${this.parts.filter(p=>p.position&&!p.result).length}`;
    }catch(e){const run=this.lanes[stage].execution;if(run?.line)run.error??=e.message;this.end('error',`Trạm ${stationCode(motorRoute[stage])} · ${e.line||!run?.line?e.message:`Dòng ${run.line} · ${e.message}`}`);}
  }
  togglePause(){if(!this.active)return;if(this.status==='running'){this.status='paused';return;}if(this.runtimes.some(r=>!readyState(r)))throw Error('Khôi phục cửa, servo, E-stop và AUTO trước khi tiếp tục');if(this.faultInput&&this.faultInput!=='none')throw Error('Khắc phục lỗi mô phỏng trước khi tiếp tục');if(this.practice)this.practice.budget=Infinity;this.status='running';this.interlockReason='';this.message='Đang tiếp tục';}
  end(status,message){this.status=status;this.message=message;this.runtimes.forEach(r=>{r.orderManaged=false;if(status==='complete')r.state.robots[0].grip=false;});}
  clear(){if(this.active)throw Error('Dừng lô trước khi đặt lại');const settings=this.runtimes.map(r=>({speed:r.state.speed,mode:r.state.mode,servo:r.state.servo,door:r.state.door,estop:r.state.estop}));this.runtimes.forEach((r,i)=>{r.reset();Object.assign(r.state,settings[i]);});this.serial++;this.parts=[];this.counts=[0,0,0,0];this.lanes=[];this.metrics=[];this.timeline=[];this.buffers=[null,null,null];this.reserved=[false,false,false];this.output={OK:[],NG:[]};this.trays={OK:null,NG:null};this.sorting=null;this.maxParallel=0;this.reworks=0;this.faultInput='none';this.elapsed=0;this.status='idle';this.message='Sẵn sàng chạy lô mới';}
  // PHẦN 7 — KPI và xuất dữ liệu. Năng suất dùng số phôi đã vào khay, kể cả NG; utilization dùng thời gian robot bận.
  report(){return{version:8,order:this.serial,status:this.status,message:this.message,mode:this.sequential?'sequential':'pipeline',seconds:this.elapsed,quantity:this.parts.length,counts:this.counts,OK:this.passed,NG:this.rejected,reworks:this.reworks??0,throughput:this.elapsed?(this.passed+this.rejected)*3600/this.elapsed:0,maxParallel:this.maxParallel,sorter:this.sorting?{...this.sorting}:null,trays:this.trayStatus,bottleneck:this.bottleneck,timeline:this.timeline??[],stations:this.metrics.map((m,i)=>({...m,station:i+1,cellId:motorRoute[i],name:stationNames[i],utilization:this.elapsed?m.busy/this.elapsed:0,meanCycle:m.cycles.length?m.cycles.reduce((a,b)=>a+b,0)/m.cycles.length:0})),parts:this.parts.map(({code,fault,rotor,cap,pressed,bolts,torques,force,stroke,forceCurve,torqueCurves,testCurve,inspection,pressIssue,result,history})=>({code,fault,rotor,cap,pressed,bolts,torques,force,stroke,forceCurve,torqueCurves,testCurve,inspection,pressIssue,result,history}))};}
  traceCsv(){const rows=[['ID','Result','Force kN','Torque 1','Torque 2','Torque 3','Torque 4','RPM','A','mm/s','Time s','Station','Event']];for(const p of this.parts)for(const h of p.history.length?p.history:[{}])rows.push([p.code,p.result,p.force,...p.torques,p.inspection?.rpm,p.inspection?.A,p.inspection?.mm_s,h.seconds?.toFixed(2),h.station,h.event]);return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');}
}
