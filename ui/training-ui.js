(function(global){
function validatePoints(input){if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length>100)throw Error('Thư viện điểm không hợp lệ');let points={};for(let [name,p] of Object.entries(input)){if(!/^P\d{3}$/.test(name)||!p||p.robot!==0||!Array.isArray(p.q)||p.q.length!==6||p.q.some((v,i)=>typeof v!=='number'||!Number.isFinite(v)||v<global.LabLimits[i][0]||v>global.LabLimits[i][1]))throw Error(`Điểm ${name} không hợp lệ`);points[name]={robot:p.robot,q:[...p.q]}}return points}
function validateWorkspace(data){if(data?.schema!=='hcmut-lab-workspace'||data.version!==1||!Array.isArray(data.stations)||data.stations.length!==4)throw Error('Đây không phải bản sao lưu phòng thí nghiệm hợp lệ');return data.stations.map((station,i)=>{if(!station||station.id!==i||typeof station.source!=='string'||station.source.length>200000)throw Error(`Chương trình trạm ${i+1} không hợp lệ`);let points=validatePoints(station.points||{}),mode=station.mode||'AUTO',speed=station.speed??1;if(!['AUTO','TEACH'].includes(mode)||!Number.isFinite(speed)||speed<.1||speed>2||mode==='TEACH'&&speed>.25)throw Error(`Cấu hình trạm ${i+1} không hợp lệ`);return {id:i,source:station.source,points,mode,speed}})}
global.LabProject={validatePoints,validateWorkspace,portableSource(r){let lines=Object.entries(r.points).sort(([a],[b])=>a.localeCompare(b)).map(([name,p])=>'POINT '+name+' '+'A'+' '+p.q.map(v=>v.toFixed(3)).join(' '));return (lines.length?lines.join('\n')+'\n':'')+r.source}};
global.initializeTraining=function(context){
  const {$,runtimes,rt,currentIndex,toast,refresh,getScene,lineNumbers,saveSource}=context;
  let activeTab='program',pointsKey='',persistedVersions=new Map(),validation=new Map();
  const pointsStorage=id=>`hcmut-lab-station-${id}-points`;
  function savePoints(r){try{localStorage.setItem(pointsStorage(r.id),JSON.stringify(r.points));persistedVersions.set(r.id,r.pointsVersion)}catch{toast('Chưa lưu được thư viện điểm trên trình duyệt',true);persistedVersions.set(r.id,r.pointsVersion)}}
  runtimes.forEach(r=>{try{let stored=localStorage.getItem(pointsStorage(r.id));if(stored){r.points=validatePoints(JSON.parse(stored));r.pointsVersion++}}catch{r.log('Bỏ qua thư viện điểm đã lưu bị hỏng','error')}persistedVersions.set(r.id,r.pointsVersion)});
  function action(fn){try{fn()}catch(e){rt().log(e.message,'error');toast(e.message,true)}refresh()}
  function download(filename,data){let url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function tab(name){activeTab=name;['program','points','diagnostics'].forEach(key=>{$(key+'Panel').hidden=key!==name;$(key+'Tab').setAttribute('aria-selected',String(key===name))})}
  ['program','points','diagnostics'].forEach(name=>$(name+'Tab').onclick=()=>tab(name));
  $('operationMode').onchange=()=>action(()=>rt().setMode($('operationMode').value));
  $('servoBtn').onclick=()=>action(()=>rt().setServo(!rt().state.servo));
  $('validateBtn').onclick=()=>action(()=>{let r=rt();try{let code=r.validateProgram();validation.set(r.id,{source:r.source,pointsVersion:r.pointsVersion,text:`Hợp lệ · ${code.length} lệnh sau khi mở rộng vòng lặp`});r.log('Kiểm tra cú pháp và điểm: hợp lệ','ok');toast('Chương trình hợp lệ về cú pháp và điểm đã dạy')}catch(e){validation.set(r.id,{source:r.source,pointsVersion:r.pointsVersion,text:e.message});tab('diagnostics');throw e}});
  $('capturePoint').onclick=()=>action(()=>{let name=$('pointName').value.trim().toUpperCase(),r=rt();r.capturePoint(name);savePoints(r);toast(`Đã lưu ${name}`);for(let i=1;i<=999;i++){let next='P'+String(i).padStart(3,'0');if(!r.points[next]){$('pointName').value=next;break}}});
  const frames = new WeakMap();
  const frame = () => {
    const runtime = rt();
    if (!frames.has(runtime)) frames.set(runtime, { coordinate: 'joint', angle: '0' });
    return frames.get(runtime);
  };
  $('pendantCoord').onchange = () => action(() => { frame().coordinate = $('pendantCoord').value; });
  $('userFrameAngle').oninput = () => { frame().angle = $('userFrameAngle').value; };
  $('pendantMode').onclick = () => action(() => rt().setMode(rt().state.mode === 'TEACH' ? 'AUTO' : 'TEACH'));
  for (const [key, control] of [['Servo','servoBtn'],['Start','runBtn'],['Hold','pauseBtn'],['Stop','estop']]) {
    $('pendant' + key).onclick = () => $(control).click();
  }
  ['X','Y','Z'].forEach((axis,index)=>['Minus','Plus'].forEach((direction)=>$('jog'+axis+direction).onclick=()=>action(()=>{
    const { coordinate, angle } = frame();
    const distance = (direction === 'Minus' ? -1 : 1) * Number($('tcpStep').value) / 1000;
    rt().jogCartesian(index, distance, coordinate, angle.trim() === '' ? NaN : Number(angle));
  })));
  function renderPendant() {
    const r = rt(), s = r.state;
    const { coordinate, angle } = frame();
    $('pendantCoord').value = coordinate;
    if (document.activeElement !== $('userFrameAngle')) $('userFrameAngle').value = angle;
    $('userFrameLabel').hidden = coordinate !== 'user';
    $('joints').hidden = coordinate !== 'joint';
    $('pendantJog').hidden = coordinate === 'joint';
    $('pendantMode').disabled = r.running;
    $('pendantMode').textContent = s.mode === 'TEACH' ? 'Sang PLAY' : 'Sang TEACH';
    $('pendantServo').dataset.on = s.servo;
    $('pendantServo').textContent = s.servo ? 'SERVO ON' : 'SERVO OFF';
    $('pendantStart').disabled = $('runBtn').disabled;
    $('pendantHold').disabled = $('pauseBtn').disabled;
    $('pendantStop').textContent = s.estop ? 'NHẢ E-STOP' : 'E-STOP';
    $('pendantStatus').textContent = [
      'Trạm ' + (r.id + 1), 'Robot',
      s.mode === 'AUTO' ? 'PLAY' : 'TEACH',
      s.estop ? 'DỪNG KHẨN' : s.door ? 'CỬA MỞ' : r.paused ? 'HOLD' : coordinate.toUpperCase()
    ].join(' · ');
  }
  $('sensorMode').onchange=()=>action(()=>{rt().state.sensorMode=$('sensorMode').value;rt().log('Cảm biến: '+$('sensorMode').value);toast('Đã đổi chế độ cảm biến của trạm')});
  $('ackAlarm').onclick=()=>action(()=>rt().acknowledgeAlarm());
  $('graphicsQuality').onchange=()=>getScene()?.setQuality?.($('graphicsQuality').value);
  $('exportProject').onclick=()=>download('HCMUT-LAB-workspace.json',{schema:'hcmut-lab-workspace',version:1,createdAt:new Date().toISOString(),stations:runtimes.map(r=>({id:r.id,source:r.source,points:r.points,mode:r.state.mode,speed:r.state.speed}))});
  $('importProject').onclick=()=>$('projectFile').click();
  $('projectFile').onchange=async()=>{let file=$('projectFile').files[0];if(!file)return;try{if(file.size>1000000)throw Error('Bản sao lưu vượt quá 1 MB');let prepared=validateWorkspace(JSON.parse(await file.text()));if(runtimes.some(r=>r.orderManaged||r.running||r.state.conveyor))throw Error('Dừng tất cả các trạm trước khi mở bản sao lưu');prepared.forEach((p,i)=>{let r=runtimes[i];r.reset();r.setSource(p.source);r.points=p.points;r.pointsVersion++;r.setMode(p.mode);r.state.speed=p.speed;r.state.servo=false;try{localStorage.setItem(`hcmut-lab-station-${i}-program`,r.source)}catch{r.log('Program could not be saved locally','error')}savePoints(r)});$('code').value=rt().source;lineNumbers();pointsKey='';toast('Đã mở bản sao lưu · Bật servo tại trạm trước khi thực hành')}catch(e){toast(e.message,true)}$('projectFile').value='';refresh()};
  $('exportReport').onclick=()=>download('HCMUT-LAB-session-report.json',{schema:'hcmut-lab-report',createdAt:new Date().toISOString(),note:'Kết quả mô phỏng giáo dục; không phải báo cáo vận hành robot thật.',stations:runtimes.map(r=>({id:r.id,mode:r.state.mode,phase:r.phase,cycles:r.state.cycles,placed:r.state.placed,simulationSeconds:r.state.elapsed,production:global.LabProduction?.readout(r.id,r.state),alarm:r.state.alarm,robots:r.state.robots,logs:r.logs}))});
  function renderPoints(r,canTeach){let key=`${r.id}:${r.pointsVersion}:${r.running}:${canTeach}`;if(key===pointsKey)return;pointsKey=key;$('pointsList').replaceChildren();let entries=Object.entries(r.points);if(!entries.length){let empty=document.createElement('div');empty.className='point-empty';empty.textContent='Chưa có điểm · Chỉnh robot trong TEACH rồi lưu P001.';$('pointsList').append(empty)}entries.sort(([a],[b])=>a.localeCompare(b)).forEach(([name,p])=>{let row=document.createElement('div');row.className='point-row';let title=document.createElement('div'),strong=document.createElement('strong'),owner=document.createElement('span');strong.textContent=name;owner.textContent='ROBOT '+'A';title.append(strong,owner);let q=document.createElement('output');q.textContent=p.q.map(v=>v.toFixed(1)+'°').join(' / ');let actions=document.createElement('div');actions.className='point-actions';let go=document.createElement('button'),insert=document.createElement('button'),remove=document.createElement('button');go.textContent='↗ Đến điểm';go.disabled=!canTeach;go.onclick=()=>action(()=>r.goPoint(name));insert.textContent='＋ Chèn';insert.disabled=r.running;insert.onclick=()=>action(()=>{let line=`POINT ${name} ${p.robot?'B':'A'} ${p.q.map(v=>v.toFixed(3)).join(' ')}\nROBOT ${p.robot?'B':'A'}\nMOVE ${name}\n`;$('code').setRangeText(line,$('code').selectionStart,$('code').selectionEnd,'end');r.setSource($('code').value);lineNumbers();saveSource();tab('program');toast(`Đã chèn khai báo và lệnh đi đến ${name}`)});remove.textContent='Xóa';remove.disabled=r.running;remove.onclick=()=>action(()=>{if(r.running)throw Error('Dừng chương trình trước khi xóa điểm');delete r.points[name];r.pointsVersion++;savePoints(r)});actions.append(go,insert,remove);row.append(title,q,actions);$('pointsList').append(row)})}
  function render(){let r=rt(),s=r.state,canTeach=s.mode==='TEACH'&&s.servo&&!s.door&&!s.estop&&!r.running;$('operationMode').value=s.mode;$('operationMode').disabled=r.running;$('servoBtn').textContent=s.servo?'● Servo ON':'○ Servo OFF';$('servoBtn').dataset.on=s.servo;$('speed').max=s.mode==='TEACH'?25:200;$('speed').value=Math.round(s.speed*100);$('teachHint').textContent=s.mode==='TEACH'?'TEACH · Jog và dạy điểm · Giới hạn tốc độ 25%':'Chọn TEACH để chỉnh khớp, jog TCP và lưu điểm.';let tip=global.kinematics(s.robots[r.selected]).tip;$('tcpPosition').textContent=tip.map((v,i)=>`${['X','Y','Z'][i]} ${(v*1000).toFixed(1)}`).join(' / ');for(let i=0;i<6;i++)$('joint'+i).disabled=!canTeach;['homeBtn','gripBtn','teachBtn','ioconveyor','capturePoint','jogXMinus','jogXPlus','jogYMinus','jogYPlus','jogZMinus','jogZPlus'].forEach(id=>$(id).disabled=!canTeach);$('runBtn').disabled=(!r.paused&&r.running)||s.mode!=='AUTO'||!s.servo||s.door||s.estop;$('stepBtn').disabled=r.running||!s.servo||s.door||s.estop;$('robotState').textContent=!s.servo||s.door||s.estop?'Servo OFF':r.paused?'Tạm dừng':r.motion?'Đang di chuyển':'Servo ON';$('alarmText').textContent=s.alarm?`${s.alarm.code} · ${s.alarm.message}`:'Không có lỗi';$('ackAlarm').disabled=!s.alarm;$('sensorMode').value=s.sensorMode;let checked=validation.get(r.id);$('validationText').textContent=checked&&checked.source===r.source&&checked.pointsVersion===r.pointsVersion?checked.text:'Chưa kiểm tra bản hiện tại';$('readinessList').replaceChildren();for(let [text,ok] of [['Cửa an toàn đã đóng',!s.door],['Dừng khẩn đã nhả',!s.estop],['Servo đã bật',s.servo],['Cảm biến ở chế độ thường',s.sensorMode==='normal']]){let li=document.createElement('li');li.dataset.ok=ok;li.textContent=(ok?'✓ ':'○ ')+text;$('readinessList').append(li)}runtimes.forEach(runtime=>{if(persistedVersions.get(runtime.id)!==runtime.pointsVersion)savePoints(runtime)});renderPoints(r,canTeach);renderPendant()}
  return {render,onSelect(){tab('program');pointsKey=''},activeTab:()=>activeTab};
};
})(globalThis);
