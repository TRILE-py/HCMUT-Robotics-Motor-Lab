/* One independent interpreter and simulation clock per physical station. */
(function(global){
const { commands, makeController, scanController, executeController, executeVision } = global.LabExperiments;
const production=global.LabProduction;
const HOME=[0,20,-55,0,35,0];
const LIMITS=[[-170,170],[-85,150],[-170,170],[-180,180],[-125,125],[-180,180]];
const SAMPLES={pick:`# GẮP VÀ ĐẶT PHÔI · ROBOT A
ROBOT A
HOME
REPEAT 3
  MAGNET OFF
  CONVEYOR ON
  WAIT SENSOR
  CONVEYOR OFF
  PICK
  WAIT 0.3
  PLACE
  HOME
  CYCLE
END`,jog:`# LÀM QUEN VỚI CÁC KHỚP ROBOT
ROBOT A
HOME
MOVE 30 30 -60 0 25 0
WAIT 0.5
MOVE -30 40 -70 0 30 0
WAIT 0.5
HOME
CYCLE`,empty:'# Viết chương trình tại đây\nROBOT A\nHOME\n'};
SAMPLES.mc = `# LAB 2 - I/O HANDSHAKE
ROBOT A
HOME
MCSTART
REPEAT 2
  MCPICK
  MCPLACE
  MCUNLOAD
  HOME
  CYCLE
END`;
SAMPLES.motion = SAMPLES.mc.replace('LAB 2 - I/O HANDSHAKE', 'LAB 3 - SERVO TRANSFER')
  .replace('MCUNLOAD', 'MCTRANSFER');
SAMPLES.vision = `# LAB 5 - VISION SORTING
ROBOT A
HOME
REPEAT 4
  CONVEYOR ON
  WAIT SENSOR
  CONVEYOR OFF
  VISIONPICK
  VISIONSORT
  HOME
  CYCLE
END`;
function makeState(){return {production:production?.makeState(),mc:makeController(),vision:null,robots:[{x:-1.08,y:.65,q:[...HOME],grip:false,held:false}],parts:[{x:-1.5,y:0,kind:0,angle:28}],placed:0,placedParts:[],conveyor:false,beltOffset:0,sensor:false,sensorMode:'normal',door:false,estop:false,servo:true,mode:'AUTO',alarm:null,speed:1,cycles:0,elapsed:0}}
// PHẦN 1 — Biên dịch Lab Script và kiểm tra lệnh, tham số, phạm vi vòng lặp.
function compileBase(source){let out=[],stack=[];source.split('\n').forEach((raw,i)=>{let line=raw.split('#')[0].trim().toUpperCase();if(!line)return;let a=line.split(/\s+/),op=a.shift(),args=a;const fail=m=>{throw Error(`Dòng ${i+1}: ${m}`)};if(op==='REPEAT'){if(a.length!==1||!/^\d+$/.test(a[0])||+a[0]<1||+a[0]>100)fail('REPEAT cần số lần từ 1–100');if(stack.length>=6)fail('Lồng vòng lặp quá sâu');stack.push({start:out.length,n:+a[0],line:i+1});return}if(op==='END'){if(a.length)fail('END không nhận tham số');if(!stack.length)fail('END không có REPEAT');let loop=stack.pop(),body=out.slice(loop.start);if(out.length+body.length*(loop.n-1)>10000)fail('Chương trình vượt 10.000 lệnh');for(let k=1;k<loop.n;k++)out.push(...body.map(x=>({...x})));return}switch(op){case 'ROBOT':if(a.length!==1||a[0]!=='A')fail('Mỗi trạm có một robot: dùng ROBOT A');break;case 'MOVE':if(a.length!==6||a.some((n,j)=>!Number.isFinite(+n)||+n<LIMITS[j][0]||+n>LIMITS[j][1]))fail('MOVE cần 6 góc trong giới hạn khớp');args=a.map(Number);break;case 'MAGNET':if(a.length!==1||!['ON','OFF'].includes(a[0]))fail('MAGNET ON / OFF');break;case 'GRIP':if(a.length!==1||!['OPEN','CLOSE'].includes(a[0]))fail('Dùng GRIP OPEN / CLOSE');break;case 'CONVEYOR':if(a.length!==1||!['ON','OFF'].includes(a[0]))fail('Dùng CONVEYOR ON / OFF');break;case 'WAIT':if(a.length!==1||(a[0]!=='SENSOR'&&(!Number.isFinite(+a[0])||+a[0]<0||+a[0]>60)))fail('WAIT cần SENSOR hoặc số giây 0–60');break;case 'HOME':case 'PICK':case 'PLACE':case 'CYCLE':if(a.length)fail(`${op} không nhận tham số`);break;default:if(production?.commands.includes(op)){if(!production.validCommand(op,a))fail('Tham s? kh?ng h?p l? cho '+op);break}if(commands.includes(op)&&!a.length)break;fail(`Lệnh không được hỗ trợ: ${op}`)}out.push({op,args,line:i+1});if(out.length>10000)fail('Chương trình quá dài')});if(stack.length)throw Error(`Dòng ${stack[0].line}: REPEAT thiếu END`);if(!out.length)throw Error('Chương trình chưa có lệnh');return out}
function compile(source){
  let replacements=new Map();
  let normalized=source.split('\n').map((raw,index)=>{let text=raw.split('#')[0].trim().toUpperCase(),a=text.split(/\s+/),op=a.shift();
    if(op==='POINT'){if(a.length!==8||!/^P\d{3}$/.test(a[0])||a[1]!=='A'||a.slice(2).some((n,j)=>!Number.isFinite(+n)||+n<LIMITS[j][0]||+n>LIMITS[j][1]))throw Error('Line '+(index+1)+': POINT P001 A S L U R B T');replacements.set(index+1,{op:'POINT',args:[a[0],a[1],...a.slice(2).map(Number)]});return 'HOME'}
    if(op==='MOVE'&&a.length===1&&/^P\d{3}$/.test(a[0])){replacements.set(index+1,{op:'MOVE',args:[a[0]]});return 'HOME'}return raw;
  }).join('\n');
  return compileBase(normalized).map(cmd=>replacements.has(cmd.line)?{...replacements.get(cmd.line),line:cmd.line}:cmd);
}
// PHẦN 2 — IK: tìm theo tọa độ từ nhiều tư thế khởi tạo cho jog vị trí.
function solvePosition(r,target,tolerance=.005){const error=q=>{let tip=global.kinematics({...r,q}).tip;return tip.reduce((s,v,i)=>s+(v-target[i])**2,0)};let result,best=Infinity;let heading=Math.atan2(target[1]-r.y,target[0]-r.x)*180/Math.PI;for(let seed of [r.q,[heading,30,-40,0,0,0],[heading,80,-80,0,40,0],[heading,-40,60,0,-40,0],[heading,120,90,0,0,0]]){let q=[...seed];for(let step of [30,15,7,3,1,.4,.15,.05,.015])for(let iter=0;iter<35;iter++){let changed=false;for(let i of [0,1,2,3,4]){let current=error(q),chosen=q[i];for(let d of [-step,step]){let test=[...q];test[i]=Math.max(LIMITS[i][0],Math.min(LIMITS[i][1],q[i]+d));let e=error(test);if(e<current){current=e;chosen=test[i];changed=true}}q[i]=chosen}if(!changed)break}let e=error(q);if(e<best){best=e;result=q}if(best<tolerance*tolerance*.25)break}if(best>tolerance*tolerance)throw Error('Điểm đích nằm ngoài vùng với của robot');return result}
// With J4 neutral, J5 cancels the arm pitch and keeps the tool face level.
// IK giải tích cho TCP hướng xuống: thử hai hướng tiếp cận và hai nghiệm khuỷu, rồi chọn góc hợp lệ gần tư thế hiện tại.
function solve(r, target) {
  const [base, upper, forearm, roll, bend, flange] = global.labArmLengths;
  const lower = forearm + roll;
  const dx = target[0] - r.x, dy = target[1] - r.y;
  const reach = Math.hypot(dx, dy);
  const height = target[2] - .85 - base + flange;
  const wrap = angle => ((angle + 540) % 360) - 180;
  const heading = reach < 1e-9 ? r.q[0] : Math.atan2(dy, dx) * 180 / Math.PI;
  let best, bestTravel = Infinity;
  for (const sign of [1, -1]) {
    const distance = sign * reach - bend;
    const cosine = (distance ** 2 + height ** 2 - upper ** 2 - lower ** 2) / (2 * upper * lower);
    if (Math.abs(cosine) > 1 + 1e-9) continue;
    const elbow = Math.acos(Math.max(-1, Math.min(1, cosine)));
    for (const turn of [elbow, -elbow]) {
      const shoulder = Math.atan2(distance, height) - Math.atan2(lower * Math.sin(turn), upper + lower * Math.cos(turn));
      const q2 = wrap(shoulder * 180 / Math.PI);
      const q3 = wrap(turn * 180 / Math.PI - 90);
      const yaw = wrap(heading + (sign < 0 ? 180 : 0));
      const q = [yaw, q2, q3, 0, wrap(-q2 - q3), wrap(r.q[0] + r.q[5] - yaw)];
      if (!q.every((angle, i) => angle >= LIMITS[i][0] && angle <= LIMITS[i][1])) continue;
      const travel = q.reduce((sum, angle, i) => sum + (angle - r.q[i]) ** 2, 0);
      if (travel < bestTravel) {
        bestTravel = travel;
        best = q;
      }
    }
  }
  if (!best) throw Error('Robot không thể tới điểm đích với đầu gắp hướng xuống');
  return best;
}
class LabRuntime {
  constructor(id,source=SAMPLES.pick){Object.assign(this,{id,source,state:makeState(),selected:0,program:null,pc:0,token:0,running:false,paused:false,motion:null,waiter:null,active:null,spawn:0,phase:'ready',logs:[],logVersion:0,points:{},pointsVersion:0,message:'Sẵn sàng thực thi'});this.log('Trạm đã sẵn sàng. Chọn bài mẫu hoặc điều khiển thủ công.','ok')}
  log(text,type=''){this.logs.push({text,type,time:new Date().toLocaleTimeString('vi-VN')});if(this.logs.length>150)this.logs.shift();this.logVersion++}
  // Kiểm tra liên động cửa, dừng khẩn và servo trước thao tác của robot.
  safe(){if(this.state.estop)throw Error('Đang dừng khẩn cấp. Nhả nút để tiếp tục.');if(this.state.door)throw Error('Cửa an toàn đang mở. Hãy đóng cửa.');if(!this.state.servo)throw Error('Servo đang tắt. Bật servo trước khi chuyển động.')}
  setMode(mode){if(!['AUTO','TEACH'].includes(mode))throw Error('Chế độ không hợp lệ');if(this.orderManaged||this.running)throw Error('Dừng chương trình hoặc đơn hàng trước khi đổi chế độ');this.state.mode=mode;if(mode==='TEACH')this.state.speed=Math.min(this.state.speed,.25);this.log(`Đã chuyển sang chế độ ${mode}`)}
  setServo(on){if(on){if(this.state.door||this.state.estop)throw Error('Đóng cửa và nhả dừng khẩn cấp trước khi bật servo');this.state.servo=true;this.log('Đã bật servo','ok')}else{this.stop('Servo OFF · Đã dừng chuyển động');this.state.servo=false}}
  requireTeach(){this.safe();if(this.state.mode!=='TEACH')throw Error('Chuyển sang TEACH để điều khiển thủ công')}
  validateProgram(source=this.source){let program=compile(source),points={...(this.points||{})},robot=this.selected;for(let cmd of program){if(cmd.op==='ROBOT')robot=cmd.args[0]==='A'?0:1;if(cmd.op==='POINT')points[cmd.args[0]]={robot:cmd.args[1]==='A'?0:1,q:cmd.args.slice(2)};if(Object.keys(points).length>100)throw Error('Mỗi trạm lưu tối đa 100 điểm');if(cmd.op==='MOVE'&&typeof cmd.args[0]==='string'){let point=points[cmd.args[0]];if(!point)throw Error(`Dòng ${cmd.line}: chưa khai báo điểm ${cmd.args[0]}`);if(point.robot!==robot)throw Error(`Dòng ${cmd.line}: ${cmd.args[0]} thuộc robot ${point.robot?'B':'A'}`)}}return program}
  capturePoint(name){this.requireTeach();if(this.running)throw Error('Dừng chuyển động trước khi ghi điểm');if(!/^P\d{3}$/.test(name))throw Error('Tên điểm phải có dạng P001 đến P999');this.points??={};if(!this.points[name]&&Object.keys(this.points).length>=100)throw Error('Mỗi trạm lưu tối đa 100 điểm');this.points[name]={robot:this.selected,q:[...this.state.robots[this.selected].q]};this.pointsVersion=(this.pointsVersion||0)+1;this.log(`Đã ghi ${name} cho robot ${this.selected?'B':'A'}`,'ok')}
  async moveTo(q,message,teach=true){if(this.orderManaged||this.running)return;let mine=++this.token;try{if(teach)this.requireTeach();else this.safe();this.program=null;this.pc=0;this.running=true;this.phase='running';this.message=message;await this.move(q);if(mine!==this.token)return;this.running=false;this.paused=false;this.phase='ready';this.message='Đã đến vị trí yêu cầu';this.log(this.message,'ok')}catch(e){if(mine===this.token)this.stop(e.message,true)}}
  goPoint(name){let p=this.points?.[name];if(!p)throw Error('Điểm không tồn tại');this.requireTeach();if(this.running)throw Error('Dừng chuyển động trước khi gọi điểm');this.selected=p.robot;return this.moveTo([...p.q],`Đang đến ${name}`)}
  jogCartesian(axis, distance, frame = 'cartesian', userAngle = 0) {
    this.requireTeach();
    if (this.running) throw Error('Dừng chuyển động trước khi jog');
    if (!Number.isInteger(axis) || axis < 0 || axis > 2 || !Number.isFinite(distance) || Math.abs(distance) > .05) {
      throw Error('Bước jog TCP không hợp lệ');
    }
    const robot = this.state.robots[this.selected];
    const { tip, basis } = global.kinematics(robot);
    let direction = [0, 0, 0];
    direction[axis] = 1;
    if (frame === 'tool') {
      direction = basis[axis];
    } else if (frame === 'user') {
      if (!Number.isFinite(userAngle) || Math.abs(userAngle) > 180) throw Error('USER Z: -180° đến 180°');
      const angle = userAngle * Math.PI / 180;
      const [x, y, z] = direction;
      direction = [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z];
    } else if (frame !== 'cartesian') {
      throw Error('COORD: CARTESIAN / TOOL / USER');
    }
    const target = tip.map((value, i) => value + distance * direction[i]);
    return this.moveTo(solvePosition(robot, target, .0006), 'Jog TCP');
  }
  acknowledgeAlarm(){if(this.state.estop||this.state.door||!this.state.servo)throw Error('Khôi phục cửa, dừng khẩn và servo trước khi xác nhận lỗi');this.state.alarm=null;this.phase='ready';this.message='Đã xác nhận lỗi · Sẵn sàng';this.log(this.message,'ok')}
  setSource(source){if(this.running)throw Error('Dừng chương trình trước khi sửa lệnh');this.source=source;this.program=null;this.pc=0;this.phase='ready';this.message='Đã chỉnh sửa · Sẵn sàng thực thi'}
  move(q){this.safe();let r=this.state.robots[this.selected];return new Promise((resolve,reject)=>{this.motion={r,from:[...r.q],to:q,t:0,duration:Math.max(.3,...q.map((v,i)=>Math.abs(v-r.q[i])/70)),resolve,reject}})}
  wait(seconds,sensor=false,condition=null){return new Promise((resolve,reject)=>{this.waiter={seconds,t:0,sensor,condition,resolve,reject}})}
  async execute(cmd){this.safe();if(production?.commands.includes(cmd.op))return production.execute(this,cmd);if(cmd.op.startsWith('MC'))return executeController(this,cmd.op);if(cmd.op.startsWith('VISION'))return executeVision(this,cmd.op);let s=this.state,r=s.robots[this.selected];switch(cmd.op){case 'ROBOT':this.selected=cmd.args[0]==='A'?0:1;break;case 'POINT':this.points[cmd.args[0]]={robot:cmd.args[1]==='A'?0:1,q:cmd.args.slice(2)};this.pointsVersion++;break;case 'MOVE':{let point=typeof cmd.args[0]==='string'?this.points[cmd.args[0]]:null;if(typeof cmd.args[0]==='string'&&!point)throw Error('Unknown taught point '+cmd.args[0]);if(point&&point.robot!==this.selected)throw Error('Point belongs to robot '+(point.robot?'B':'A'));await this.move(point?point.q:cmd.args);break;}case 'HOME':await this.move([...HOME]);break;case 'CONVEYOR':s.conveyor=cmd.args[0]==='ON';break;case 'MAGNET':case 'GRIP':{const on=['ON','CLOSE'].includes(cmd.args[0]);if(!on&&r.held)throw Error('Đang giữ phôi: dùng PLACE để đặt vào khay');r.grip=on;break;}case 'WAIT':await this.wait(cmd.args[0]==='SENSOR'?30:+cmd.args[0],cmd.args[0]==='SENSOR');break;case 'PICK':{if(s.conveyor)throw Error('Dừng băng tải trước khi gắp');let part=s.parts.find(p=>Math.abs(p.x-.22)<.14);if(!part)throw Error('Chưa có phôi tại cảm biến');if(r.grip||r.held)throw Error('Tắt nam châm trước khi gắp');await this.move(solve(r,[part.x,part.y,global.labPartTcpZ(global.labTool.beltSurface)]));this.safe();s.parts.splice(s.parts.indexOf(part),1);s.sensor=false;r.grip=true;r.held={...part};break}case 'PLACE':{if(!r.held)throw Error('Robot chưa giữ phôi');const count=s.placedParts.filter(p=>p.robot===this.selected).length;const target=global.labPartSlot(this.selected?1.65:-1.65,.82,count);await this.move(solve(r,[target.x,target.y,global.labPartTcpZ(target.z)]));this.safe();const {kind,angle}=r.held;r.held=false;r.grip=false;s.placedParts.push({x:this.selected?1.65:-1.65,y:.82,z:.83,robot:this.selected,slot:count,kind,angle});s.placed++;break}case 'CYCLE':s.cycles++;break}}
  async run(single=false,orderSource){if(this.orderManaged&&!orderSource)return;if(this.running){this.resume();return}let mine;try{this.safe();if(!single&&this.state.mode!=='AUTO')throw Error('Chuyển sang AUTO để chạy toàn bộ chương trình');if(orderSource!==undefined||!this.program||this.pc>=this.program.length){this.program=this.validateProgram(orderSource);this.pc=0}this.running=true;this.paused=false;this.phase='running';mine=++this.token;do{this.active=this.program[this.pc];this.message=`Dòng ${this.active.line} · ${this.active.op} ${this.active.args.join(' ')}`;await this.execute(this.active);if(mine!==this.token)return;this.pc++;if(single)break;while(this.paused){await new Promise(resolve=>this.unpause=resolve);if(mine!==this.token)return}}while(this.pc<this.program.length);this.running=false;this.paused=false;this.active=null;if(this.pc>=this.program.length){this.state.conveyor=false;this.state.mc.enabled=false;this.phase='complete';this.message='Đã hoàn thành chương trình';this.log(this.message,'ok');this.program=null;this.pc=0}else{this.phase='stepping';this.message=`Chờ bước tiếp · dòng ${this.program[this.pc].line}`;this.log(`Đã thực thi dòng ${this.program[this.pc-1].line}`)}}catch(e){if(mine!==undefined&&mine!==this.token)return;this.stop(e.message,true)}}
  pause(){if(!this.running||this.paused)return;this.paused=true;this.phase='paused';this.message='Đã tạm dừng · Tiếp tục để chạy từ vị trí hiện tại';this.log('Đã tạm dừng chuyển động và thời gian mô phỏng')}
  resume(){if(!this.paused)return;this.safe();this.paused=false;this.phase='running';this.message=this.active?`Dòng ${this.active.line} · ${this.active.op}`:'Đang tiếp tục';if(this.unpause){let resume=this.unpause;this.unpause=null;resume()}this.log('Đã tiếp tục chương trình','ok')}
  stop(reason='Đã dừng · Chạy để bắt đầu lại',error=false){this.token++;this.running=false;this.paused=false;this.active=null;this.state.conveyor=false;this.state.mc.enabled=false;this.state.mc.pulse=0;if(this.state.production?.pressStart!=null){this.state.production.pressStart=null;this.state.production.message='Chu trình ép đã ngắt';}this.phase=error?'error':'stopped';this.message=reason;if(error)this.state.alarm={code:'SIM-PROGRAM',message:reason,time:new Date().toISOString()};this.program=null;this.pc=0;if(this.motion){let m=this.motion;this.motion=null;m.reject(Error('Đã ngắt chuyển động'))}if(this.waiter){let w=this.waiter;this.waiter=null;w.reject(Error(w.condition?'Machine Controller: timeout':'Đã ngắt chờ'))}if(this.unpause){let resume=this.unpause;this.unpause=null;resume()}this.log(reason,error?'error':'')}
  reset(){this.stop('Đã đặt lại trạm');Object.assign(this.state,makeState());this.selected=0;this.spawn=0;this.phase='ready';this.message='Sẵn sàng thực thi'}
  toggleDoor(){this.state.door=!this.state.door;if(this.state.door)this.stop('Cửa mở · Đã ngắt servo');else this.log('Cửa đã đóng','ok')}
  toggleEstop(){this.state.estop=!this.state.estop;if(this.state.estop)this.stop('Dừng khẩn cấp · Đã ngắt servo',true);else{this.phase='ready';this.message='Đã nhả dừng khẩn cấp';this.log(this.message,'ok')}}
  manual(fn){if(this.orderManaged||this.running)throw Error('Nhấn Dừng trước khi điều khiển thủ công');this.requireTeach();this.program=null;this.pc=0;fn(this.state,this.state.robots[this.selected]);this.phase='ready'}
  async home(){if(this.orderManaged||this.running)return;let mine=++this.token;try{this.requireTeach();this.program=null;this.pc=0;this.running=true;this.phase='running';this.message='Đang đưa robot về HOME';await this.execute({op:'HOME',args:[]});if(mine!==this.token)return;this.running=false;this.phase='ready';this.message='Robot đã về HOME';this.log(this.message,'ok')}catch(e){if(mine===this.token)this.stop(e.message,true)}}
  // Đồng hồ bài thực hành: tiến nội suy góc, băng tải và chờ cảm biến theo tốc độ trạm.
  tick(dt){let s=this.state;if(s.door||s.estop||!s.servo||this.paused)return;let t=Math.max(0,Math.min(.1,dt))*s.speed;if(this.running)s.elapsed+=t;scanController(s,t);if(this.motion){let m=this.motion;m.t+=t;let f=Math.min(1,m.t/m.duration),ease=f*f*(3-2*f);m.r.q=m.from.map((v,i)=>v+(m.to[i]-v)*ease);if(f===1){this.motion=null;m.resolve()}}if(s.conveyor){s.beltOffset=(s.beltOffset+t*.42)%.15;s.parts.forEach(p=>p.x+=t*.42);s.parts=s.parts.filter(p=>p.x<1.65);this.spawn+=t;if(!this.orderManaged&&this.spawn>2.6&&(!s.parts.length||Math.min(...s.parts.map(p=>p.x))>-.65)){const serial=(s.partSerial??0)+1;s.partSerial=serial;s.parts.push({x:-1.5,y:0,kind:serial%2,angle:(serial*37)%140-70});this.spawn=0}}s.sensor=s.sensorMode==='on'||s.sensorMode!=='off'&&s.parts.some(p=>Math.abs(p.x-.22)<.14);if(this.waiter){let w=this.waiter;w.t+=t;if(w.condition?w.condition():w.sensor?s.sensor:w.t>=w.seconds){this.waiter=null;w.resolve()}else if((w.sensor||w.condition)&&w.t>=w.seconds){this.waiter=null;w.reject(Error(w.condition?'Machine Controller: timeout':'Hết thời gian chờ cảm biến phôi'))}}}
}
Object.assign(global,{LabRuntime,LabSamples:SAMPLES,LabLimits:LIMITS,createLabState:makeState,compileLabScript:compile,solveRobotPose:solve,solveRobotPosition:solvePosition});
})(globalThis);

//Tính góc quay các khớp để đầu robot đến vị trí yêu cầu (động học nghịch – IK); chạy chương trình thực hành robot.