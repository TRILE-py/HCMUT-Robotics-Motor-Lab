const displayStation=id=>globalThis.stationCode?.(id)??String(id+1).padStart(2,'0');
const $=id=>document.getElementById(id);
const stationInfo=LabProduction.profiles;
const storageKey=id=>`hcmut-lab-station-${id}-program`;
const runtimes=stationInfo.map((info,id)=>{let source=LabProduction.source(id);try{source=localStorage.getItem(storageKey(id))||(id===0?localStorage.getItem('yaskawa-lab-program'):null)||source}catch{}return new LabRuntime(id,source)});
const Order = globalThis.MotorOrder ?? globalThis.LabParcelOrder ?? LabOrder;
const order = new Order(runtimes);
let current=0,focusMode=false,lastLogs='',lastLine='',scene,training,renderExercises,programming;
const rt=()=>runtimes[current];
const sampleRuns=new WeakMap();
function startRequirements(runtime){
  const {mode,servo,door,estop}=runtime.state;
  return [estop&&'nhả dừng khẩn cấp',door&&'đóng cửa an toàn',
    !servo&&'bật servo',mode!=='AUTO'&&'chọn AUTO'].filter(Boolean);
}
function renderMode(){
  for(const [id,active] of [['labTab',!focusMode],['practiceTab',focusMode]]){
    $(id).classList.toggle('active',active);
    $(id).setAttribute('aria-pressed',String(active));
  }
}
const productionSetup=stationInfo.map(profile=>({recipe:profile.options[0][0],quantity:'6'}));
let productionStation=-1, productionKey='';
function renderProduction() {
  const runtime=rt(), state=runtime.state, setup=productionSetup[current];
  if(productionStation!==current){
    $('productionTitle').textContent=stationInfo[current].name;
    $('productionRecipe').replaceChildren();
    for(const [key,label] of stationInfo[current].options){
      const option=document.createElement('option');
      option.value=key;
      option.textContent=label;
      $('productionRecipe').append(option);
    }
    $('productionRecipe').value=setup.recipe;
    $('productionQuantity').value=setup.quantity;
    productionStation=current;
  }
  const values=LabProduction.readout(current,state);
  const key=JSON.stringify(values);
  if(key!==productionKey){
    $('productionReadout').replaceChildren();
    for(const [label,value] of values){
      const item=document.createElement('div');
      const name=document.createElement('dt');
      const number=document.createElement('dd');
      name.textContent=label;
      number.textContent=value;
      item.append(name,number);
      $('productionReadout').append(item);
    }
    productionKey=key;
  }
  $('productionMessage').textContent=current===2 && state.mc.tablePart
    ? (state.mc.stage ? 'Servo đang chuyển phôi' : 'Đã nạp phôi vào mâm')
    : state.production.pressStart!==null
      ? LabProduction.pressPhase(state)
      : state.production.message;
  $('swapPallet').hidden=current!==0;
  $('swapPallet').disabled=order.active||state.door||state.estop||!state.servo||
    state.production.load!==4||state.robots[0].held||
    (runtime.running&&state.production.message!=='Pallet đầy · chờ đổi');
  const run=$('runProduction');
  const requirements=startRequirements(runtime);
  const runningSample=runtime.running&&sampleRuns.get(runtime)===runtime.token;
  const blocked=order.active||requirements.length>0;
  run.disabled=blocked||(runtime.running&&!(runningSample&&runtime.paused));
  run.textContent=runningSample?(runtime.paused?'▶ Tiếp tục mẫu':'● Đang chạy mẫu'):'▶ Chạy mẫu';
  $('tryPractice').disabled=blocked||runningSample||(runtime.running&&!runtime.paused);
  $('editPractice').disabled=order.active||runtime.running;
  $('tryPractice').textContent=runtime.paused&&!runningSample?'▶ Tiếp tục chạy thử':'▶ Chạy thử';
  $('practiceHint').textContent=order.active?'Dừng đơn hàng để thực hành trạm':
    requirements.length?'Cần '+requirements.join(', '):'';

  $('loadProduction').disabled=order.active||runtime.running;
  $('productionDetails').hidden=current!==1&&current!==2;
  $('productionDetails').textContent=current===2?'Mở tín hiệu I/O':'Mở camera';
  $('runAll').disabled=!runtimes.some(canStartProduction);
}
const canStartProduction=r=>!r.orderManaged&&!r.running&&!startRequirements(r).length;
$('productionRecipe').onchange=()=>{productionSetup[current].recipe=$('productionRecipe').value;};
$('productionQuantity').oninput=()=>{productionSetup[current].quantity=$('productionQuantity').value;};
$('loadProduction').onclick=()=>attempt(()=>{
  const {recipe,quantity}=productionSetup[current];
  rt().setSource(LabProduction.source(current,Number(quantity),recipe));
  $('code').value=rt().source;
  lineNumbers();
  saveSource();
  toast('Đã nạp mẫu vào trình soạn thảo. Bấm Chạy thử để chạy mã.');
});
$('swapPallet').onclick=()=>attempt(()=>LabProduction.changePallet(rt()));
$('productionDetails').onclick=()=>openExercise(current===2?'mcExercise':'visionExercise');
$('runAll').onclick=()=>{
  const ready=runtimes.filter(canStartProduction);
  ready.forEach(runtime=>runtime.run());
  renderUI();
  toast(`Đã gửi lệnh chạy tới ${ready.length} trạm đủ điều kiện`);
};
function toast(text,error=false){$('toast').textContent=text;$('toast').dataset.error=error;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,3600)}
function attempt(fn){try{fn();renderUI()}catch(e){rt().log(e.message,'error');toast(e.message,true);renderUI()}}
function saveSource(silent=true){try{localStorage.setItem(storageKey(current),rt().source);$('saveState').textContent='Đã lưu trên thiết bị';if(!silent)toast(`Đã lưu chương trình trạm ${displayStation(current)}`)}catch{$('saveState').textContent='Chưa lưu được';if(!silent)toast('Trình duyệt không cho phép lưu cục bộ',true)}}
function lineNumbers(){let n=$('code').value.split('\n').length;$('lineNumbers').textContent=Array.from({length:n},(_,i)=>String(i+1).padStart(2,'0')).join('\n')}
function selectStation(index){if(!Number.isInteger(index)||!runtimes[index])return;if(order.kind==='motor'&&order.active){scene?.setView(`station${index}`);return;}if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});current=index;focusMode=true;document.body.dataset.mode='station';renderMode();lastLogs='';lastLine='';let r=rt(),info=stationInfo[index];$('code').value=r.source;lineNumbers();$('code').scrollTop=0;$('lineNumbers').scrollTop=0;$('stationTitle').textContent=`Trạm ${displayStation(index)} · ${info.name}`;$('stationDescription').textContent=info.description;$('studioStation').textContent=`CELL ${displayStation(index)} / PROGRAMMING`;$('fileName').textContent=`◧  CELL_${displayStation(index)}.lab`;$('stationPicker').value=index;$('example').value='';$('speed').value=Math.round(r.state.speed*100);scene?.setView(`station${index}`);scene?.setSelectedStation(index);training?.onSelect();renderUI();$('practiceFlow').scrollIntoView?.({behavior:'smooth',block:'nearest'})}
function overview(){focusMode=false;document.body.dataset.mode='overview';renderMode();scene?.setSelectedStation(null);scene?.setView('overview');renderUI();$('orderHeading').scrollIntoView?.({behavior:'smooth',block:'nearest'})}
function renderLogs(){let r=rt(),key=`${current}:${r.logVersion}`;if(key===lastLogs)return;lastLogs=key;$('console').replaceChildren();r.logs.forEach(item=>{let el=document.createElement('div');el.className=item.type;el.textContent=`${item.time}  ${item.text}`;$('console').append(el)});$('console').scrollTop=1e9}
function drawJoints(){const names=['S','L','U','R','B','T'];$('joints').replaceChildren();names.forEach((name,i)=>{let el=document.createElement('div');el.className='joint';let label=document.createElement('label');label.textContent=`J${i+1} ${name}`;label.htmlFor=`joint${i}`;let input=document.createElement('input');input.type='range';input.id=`joint${i}`;input.min=LabLimits[i][0];input.max=LabLimits[i][1];input.step=.1;input.setAttribute('aria-label',`Khớp ${name} của robot đang chọn`);input.oninput=()=>attempt(()=>rt().manual((s,r)=>r.q[i]=+input.value));let output=document.createElement('output');output.id=`angle${i}`;el.append(label,input,output);$('joints').append(el)})}
const ioConfig=[['Băng tải','DO 01','conveyor'],['Nam châm','DO 02','magnet'],['Cảm biến phôi','DI 01','sensor']];
ioConfig.forEach(([name,address,key])=>{let row=document.createElement('div');row.className='io-row';let label=document.createElement('span');let lamp=document.createElement('i');lamp.id=`lamp${key}`;label.append(lamp,document.createTextNode(name));let right=document.createElement(key==='conveyor'?'button':'b');right.id=`io${key}`;if(key==='conveyor')right.onclick=()=>attempt(()=>rt().manual(s=>s.conveyor=!s.conveyor));right.title=address;row.append(label,right);$('io').append(row)});
function renderUI(){let r=rt(),s=r.state,robot=s.robots[r.selected];for(let i=0;i<6;i++){let input=$(`joint${i}`);input.disabled=r.running||s.door||s.estop;input.value=robot.q[i];$(`angle${i}`).textContent=robot.q[i].toFixed(1)+'°'}$('gripBtn').textContent=robot.grip?'Tắt nam châm':'Bật nam châm';let values={conveyor:s.conveyor,magnet:robot.grip,sensor:s.sensor};Object.entries(values).forEach(([key,v])=>{$(`lamp${key}`).className=v?'on':'';$(`io${key}`).textContent=v?'ON':'OFF'});$('cycles').textContent=String(s.cycles).padStart(2,'0')+' chu kỳ';$('elapsed').textContent=`${Math.floor(s.elapsed/60).toString().padStart(2,'0')}:${Math.floor(s.elapsed%60).toString().padStart(2,'0')}`;$('speedText').textContent=Math.round(s.speed*100)+'%';let label=s.estop?'DỪNG KHẨN':s.door?'CỬA MỞ':r.paused?'TẠM DỪNG':r.running?'ĐANG CHẠY':r.phase==='error'?'CẦN KIỂM TRA':r.phase==='complete'?'HOÀN THÀNH':'SẴN SÀNG';$('status').textContent='● '+(focusMode?`TRẠM ${displayStation(current)} · `:'')+label;$('status').dataset.level=s.estop||s.door||r.phase==='error'?'error':r.running?'running':'ready';$('robotState').textContent=s.estop||s.door?'Servo OFF':r.paused?'Tạm dừng':r.motion?'Đang di chuyển':'Servo ON';$('safetyText').textContent=s.door?'● Cửa an toàn đang mở':'● Cửa an toàn đã đóng';$('doorBtn').textContent=s.door?'Đóng cửa':'Mở cửa';$('estop').textContent=s.estop?'↺ NHẢ DỪNG KHẨN CẤP':'⏻ DỪNG KHẨN CẤP';['stepBtn','homeBtn','gripBtn','teachBtn','example','ioconveyor','importBtn'].forEach(id=>$(id).disabled=r.running);$('runBtn').disabled=(r.running&&!r.paused)||s.door||s.estop;$('pauseBtn').disabled=!r.running||r.paused;$('code').readOnly=order.active||r.running;$('runBtn').textContent=r.paused?'▶ Tiếp tục':r.running?'● Đang chạy…':r.pc?'▶ Tiếp tục':'▶ Chạy chương trình';$('lineState').textContent=r.message;$('lineState').dataset.error=r.phase==='error';$('progress').value=r.program?r.pc:r.phase==='complete'?1:0;$('progress').max=r.program?r.program.length:1;$('progressText').textContent=r.program?`${r.pc} / ${r.program.length} lệnh`:r.phase==='complete'?'Hoàn thành':'Sẵn sàng';
  if(!order.active&&sampleRuns.get(r)!==r.token&&r.active&&lastLine!==`${current}:${r.active.line}:${r.token}`){lastLine=`${current}:${r.active.line}:${r.token}`;let raw=$('code').value.split('\n'),start=raw.slice(0,r.active.line-1).join('\n').length+(r.active.line>1?1:0);$('code').setSelectionRange(start,start+(raw[r.active.line-1]?.length||0));$('code').scrollTop=Math.max(0,(r.active.line-5)*23);$('lineNumbers').scrollTop=$('code').scrollTop}
  renderLogs();runtimes.forEach((runtime,i)=>{let b=$(`stationCard${i}`),phase=runtime.state.estop?'Dừng khẩn':runtime.state.door?'Cửa mở':runtime.paused?'Tạm dừng':runtime.running?'Đang chạy':runtime.phase==='error'?'Có lỗi':runtime.phase==='complete'?'Hoàn thành':'Sẵn sàng';b.classList.toggle('selected',focusMode&&current===i);b.dataset.running=runtime.running&&!runtime.paused;$(`stationStatus${i}`).textContent=phase+` · ${runtime.state.cycles} chu kỳ`;b.setAttribute('aria-pressed',String(focusMode&&current===i));});let count=runtimes.filter(r=>r.running&&!r.paused).length;$('activityText').textContent=count?`${count} trạm đang chạy`:'04 trạm sẵn sàng';$('backRoom').hidden=!focusMode;$('stopAll').disabled=!order.active&&!runtimes.some(r=>r.running||r.state.conveyor);training?.render();
  renderExercises?.();
  renderProduction();
  renderOrder();
  programming?.render();
  if(order.kind==='motor'){
    const labels=['Kiểm định EOL','Ép vòng bi & nắp','Lắp rotor','Siết vít tự động'];
    for(let i=0;i<4;i++){
      $('motorStationName'+i).textContent=focusMode?stationInfo[i].name:labels[i];
      if(!focusMode&&order.parts.length){const stage=motorRoute.indexOf(i);$('stationStatus'+i).textContent=`${order.stageStatuses[stage]} · ${order.counts[stage]} SP`;}
    }
    if(order.active){$('activityText').textContent=`${order.busyStages.length}/4 robot hoạt động`;if(order.status==='fault')$('status').textContent='● LỖI THIẾT BỊ';else if(order.status==='interlock')$('status').textContent='● LIÊN ĐỘNG';else if(order.status==='paused')$('status').textContent='● TẠM DỪNG';else $('status').textContent='● ĐANG SẢN XUẤT';$('status').dataset.level=['interlock','fault'].includes(order.status)?'error':order.status==='running'?'running':'ready';}
  }
  if(order.active){
    for(const id of ['runBtn','pauseBtn','stepBtn','stopBtn','resetBtn','example','loadExample','homeBtn','gripBtn','teachBtn','ioconveyor','importBtn','importProject','mcUnload','pcHold','pcMove']){
      const button=$(id);
      if(button) button.disabled=true;
    }
  }else{
    for(const id of ['stopBtn','resetBtn','loadExample','importProject']){
      const button=$(id);
      if(button) button.disabled=false;
    }
  }
}
function edited(){attempt(()=>rt().setSource($('code').value));lastLine='';lineNumbers();saveSource()}
$('code').addEventListener('input',edited);$('code').addEventListener('scroll',()=>$('lineNumbers').scrollTop=$('code').scrollTop);$('code').addEventListener('keydown',e=>{if(e.key==='Tab'&&!rt().running){e.preventDefault();$('code').setRangeText('  ',$('code').selectionStart,$('code').selectionEnd,'end');edited()}});
$('runProduction').onclick=()=>attempt(()=>{
  const runtime=rt();
  if(order.active||startRequirements(runtime).length)return;
  if(runtime.paused&&sampleRuns.get(runtime)===runtime.token){
    runtime.resume();
    return;
  }
  if(!canStartProduction(runtime))return;
  const {quantity,recipe}=productionSetup[current];
  const source=LabProduction.source(current,Number(quantity),recipe);
  const result=runtime.run(false,source);
  const token=runtime.token;
  sampleRuns.set(runtime,token);
  result.finally(()=>{
    if(sampleRuns.get(runtime)===token)sampleRuns.delete(runtime);
    renderUI();
  });
});
$('tryPractice').onclick=()=>$('runBtn').click();
$('runBtn').onclick=()=>{rt().run();renderUI()};$('pauseBtn').onclick=()=>{rt().pause();renderUI()};$('stepBtn').onclick=()=>{rt().run(true);renderUI()};$('stopBtn').onclick=()=>{rt().stop();renderUI()};$('resetBtn').onclick=()=>{rt().reset();renderUI();toast(`Đã đặt lại mô phỏng trạm ${displayStation(current)}`)};
$('example').onchange=()=>{let name=$('example').value;if(!LabSamples[name])return;attempt(()=>{rt().setSource(LabSamples[name]);$('code').value=rt().source;lineNumbers();saveSource();rt().log('Đã nạp bài mẫu','ok');toast('Bài mẫu đã sẵn sàng. Nhấn Chạy để bắt đầu.')})};
$('homeBtn').onclick=()=>{rt().home();renderUI()};$('gripBtn').onclick=()=>attempt(()=>rt().manual((s,r)=>{if(r.held)throw Error('Dùng PLACE để đặt phôi đang giữ');r.grip=!r.grip}));$('teachBtn').onclick=()=>attempt(()=>{rt().requireTeach();if(rt().running)return;let line=`ROBOT A\nMOVE ${rt().state.robots[rt().selected].q.map(v=>v.toFixed(1)).join(' ')}\n`;$('code').setRangeText(line,$('code').selectionStart,$('code').selectionEnd,'end');rt().setSource($('code').value);lineNumbers();saveSource();rt().log('Đã ghi robot và tư thế hiện tại vào chương trình','ok');toast('Đã chèn điểm MOVE tại con trỏ')});
$('doorBtn').onclick=()=>{rt().toggleDoor();renderUI()};$('estop').onclick=()=>{rt().toggleEstop();renderUI()};$('speed').oninput=()=>{rt().state.speed=+$('speed').value/100;renderUI()};$('saveBtn').onclick=()=>saveSource(false);$('downloadBtn').onclick=()=>{let url=URL.createObjectURL(new Blob([LabProject.portableSource(rt())],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`CELL_${displayStation(current)}.lab`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('importBtn').onclick=()=>$('importFile').click();$('importFile').onchange=async()=>{let station=current,file=$('importFile').files[0];if(!file)return;try{if(file.size>200000)throw Error('Chương trình quá lớn (tối đa 200 KB)');let source=await file.text();if(runtimes[station].running)throw Error('Dừng trạm trước khi nhập chương trình');runtimes[station].setSource(source);try{localStorage.setItem(storageKey(station),source)}catch{}if(station===current){$('code').value=source;lineNumbers()}toast(`Đã nhập ${file.name} vào trạm ${station+1}`)}catch(e){toast(e.message,true)}$('importFile').value='';renderUI()};
$('clearLog').onclick=()=>{rt().logs=[];rt().logVersion++;renderUI()};$('helpBtn').onclick=()=>$('help').showModal();$('closeHelp').onclick=()=>$('help').close();$('labTab').onclick=overview;$('backRoom').onclick=overview;$('stationPicker').onchange=()=>selectStation(+$('stationPicker').value);$('practiceTab').onclick=()=>selectStation(current);$('focusControls').onclick=()=>$('manualPanel').scrollIntoView({behavior:'smooth',block:'center'});
scene=new LabScene($('scene'),runtimes.map(r=>r.state));scene.order=order;scene.onStationSelect=(index,robot,component)=>{
  if (order.active || order.kind==='motor'&&!focusMode) { scene.setView(`station${index}`); return; }
  selectStation(index,robot);
  if(component==='pendant') $('manualPanel').scrollIntoView({behavior:'smooth',block:'center'});
  if(component==='camera') openExercise('visionExercise');
  if(component==='controller') openExercise('mcExercise');
};
function openExercise(id){
  $('programTab').click();
  const panel=$(id);
  panel.open=true;
  panel.scrollIntoView({behavior:'smooth',block:'center'});
}
$('lesson1').onclick=()=>{
  if(!focusMode) selectStation(current);
  $('manualPanel').scrollIntoView({behavior:'smooth',block:'center'});
};
$('editPractice').onclick=$('pendantProgram').onclick=()=>{
  $('programTab').click();
  const editor=$('code');
  editor.scrollIntoView({behavior:'smooth',block:'center'});
  editor.focus?.({preventScroll:true});
};
for(const [lesson,panel,sample] of [
  [2,'mcExercise','mc'],[3,'mcExercise','motion'],[4,'desktopExercise'],[5,'visionExercise','vision']
]){
  $('lesson'+lesson).onclick=()=>{
    if(!focusMode) selectStation(current);
    openExercise(panel);
    if(sample) $('example').value=sample;
  };
}
$('loadExample').onclick=()=>$('example').onchange();
$('viewIso').onclick=overview;$('viewFront').onclick=()=>scene.setView('front');$('viewTop').onclick=()=>scene.setView('top');$('resetView').onclick=()=>focusMode?scene.setView(`station${current}`):overview();
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{let view=button.dataset.view;if(view.startsWith('station')){if(order.kind==='motor'&&!focusMode)scene.setView(view);else selectStation(+view.slice(7));}else if(view==='cell')selectStation(current);else if(view==='overview')overview();else scene.setView(view)});
$('stopAll').onclick=()=>{if(order.active)order.end('stopped','Đã dừng đơn hàng theo yêu cầu');runtimes.filter(r=>r.running||r.state.conveyor).forEach(r=>r.stop());renderUI();toast('Đã dừng tất cả các trạm')};
$('fullscreenBtn').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('scene').parentElement.requestFullscreen()}catch{toast('Trình duyệt không hỗ trợ toàn màn hình',true)}};
document.addEventListener('keydown',e=>{let typing=['TEXTAREA','INPUT','SELECT'].includes(document.activeElement?.tagName);if(e.key==='Escape'&&!$('help').open)overview();if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&focusMode&&!order.active&&!$('help').open){e.preventDefault();rt().run();renderUI()}if(!order.active&&e.code==='Space'&&!typing&&!['BUTTON','A'].includes(document.activeElement?.tagName)&&focusMode&&!$('help').open){e.preventDefault();attempt(()=>rt().paused?rt().resume():rt().pause())}});
training=initializeTraining({$,runtimes,rt,currentIndex:()=>current,toast,refresh:renderUI,getScene:()=>scene,lineNumbers,saveSource});
renderExercises=LabExperiments.initializeExercises($,rt,attempt);
initializeOrderUI();
drawJoints();$('code').value=rt().source;lineNumbers();document.body.dataset.mode='overview';renderUI();let last=performance.now(),ui=0;function tick(now){let dt=Math.min(.05,(now-last)/1000);last=now;runtimes.forEach(r=>r.tick(dt));if(order.kind==='motor'){
    const scale=Number($('motorClock').value)||1;
    const steps=Math.max(1,Math.ceil(scale));
    for(let i=0;i<steps;i++)order.tick(dt*scale/steps);
  }else order.tick(dt);
  scene.render(now);if(now-ui>90){renderUI();ui=now}requestAnimationFrame(tick)}requestAnimationFrame(tick);

function initializeOrderUI(){
  $('orderStart').onclick=()=>attempt(()=>{if(order.kind==='motor'){overview();order.start(Number($('orderQuantity').value),$('orderDefects').checked,$('orderSequential').checked,$('orderDefects').checked?'':$('motorRecipe').value);$('motorFault').value='none';}else order.start(Number($('orderQuantity').value),$('orderDefects').checked);});
  if(order.kind==='motor') initializeMotorUI();
  $('orderPause').onclick=()=>attempt(()=>order.togglePause());
  function downloadOrder(content, type, extension){
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([content],{type}));
    link.href=url;
    link.download=`HCMUT-DH${order.serial}.${extension}`;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  $('orderExport').onclick=()=>downloadOrder(JSON.stringify(order.report(),null,2),'application/json','json');
  $('orderCsv').onclick=()=>downloadOrder(order.traceCsv(),'text/csv;charset=utf-8','csv');
}

function renderOrder(){
  if(order.kind==='motor'){renderMotorOrder();return;}
  $('orderStart').disabled=order.active||!runtimes.every(canStartProduction)||runtimes.some(r=>r.state.conveyor);
  $('orderPause').disabled=!order.active;
  $('orderPause').textContent=order.status==='paused'?'Tiếp tục đơn':'Tạm dừng đơn';
  $('orderExport').disabled=!order.parts.length;
  $('orderQuantity').disabled=order.active;
  $('orderDefects').disabled=order.active;
  const camera = order.camera;
  $('orderCamera').hidden = !camera;
  if (camera && (renderOrder.cameraPart !== camera.part || renderOrder.cameraResult !== camera.result)) {
    const frame = $('orderFrame').getContext('2d');
    camera.part.surface.forEach((color, i) => {
      frame.fillStyle = globalThis.parcelSurfaceColors[color];
      frame.fillRect(i % 12, Math.floor(i / 12), 1, 1);
    });
    const result = $('orderCameraResult');
    result.textContent = camera.part.code + ' · ' + (camera.result ? (camera.result.reason ? 'NG · ' : 'OK · ') + camera.result.label : 'Đang chụp');
    result.dataset.result = camera.result ? (camera.result.reason ? 'ng' : 'ok') : '';
    renderOrder.cameraPart = camera.part;
    renderOrder.cameraResult = camera.result;
  }
  const blocked=runtimes.findIndex(runtime=>!canStartProduction(runtime)||runtime.state.conveyor);
  if(!order.active&&blocked!==-1){
    const requirements=startRequirements(runtimes[blocked]);
    const reason=requirements.length?'cần '+requirements.join(', '):'cần dừng chương trình hoặc băng tải';
    const previousStop = order.status === 'stopped' ? `${order.message} · ` : '';
    $('orderStatus').textContent=previousStop+stationInfo[blocked].name+' · '+reason;
  }else{
    $('orderStatus').textContent=order.serial?(order.status==='paused'?'Đã tạm dừng · ':'')+order.message:'Sẵn sàng chạy đơn hàng';
  }
  const [fed, , packed, stored] = order.counts ?? [0, 0, 0, 0];
  const rejected = order.rejected ?? 0;
  const passed = order.parts.filter(part => part.inspection && !part.inspection.reason).length;
  $('orderEvidence').hidden = !order.serial || typeof order.traceCsv !== 'function';
  if (!$('orderEvidence').hidden) {
    const inspected = order.counts[1];
    const yieldLabel = inspected ? `${(100 * passed / inspected).toLocaleString('vi-VN', {maximumFractionDigits: 1})}%` : '—';
    $('orderMetrics').textContent = `Quy mô lô ${order.parts.length} kiện · Đã kiểm ${inspected} · Tỷ lệ đạt ${yieldLabel} · ${order.elapsed.toFixed(1)} giây mô phỏng`;
  }
  if (order.serial) {
    $('orderTotals').textContent = `DH${order.serial} · ${packed} kiện đã đóng · ${rejected} kiện đã loại · ${stored} thùng trong tủ`;
  }
  const tasks = globalThis.parcelTasks ?? LabOrderNames;
  const trayNumber = order.rejectIndex ?? 0;
  const tray = order.rejectTrays?.[trayNumber];
  const capacity = order.rejectTrayCapacity;
  const rejectStatus = !tray ? '' : order.rejectPosition > trayNumber
    ? ' · Đang đổi khay' : ` · Khay ${trayNumber + 1}: ${tray.length}/${capacity}${tray.length === capacity ? ' (đầy)' : ''}`;
  const labels = [
    `${fed} kiện đã cấp`,
    `${passed} đạt · ${rejected} loại${rejectStatus}`,
    `${packed} kiện đã đóng`,
    `${stored} thùng trong tủ`,
  ];
  const busy = order.busyStages ?? [];
  const statuses = order.stageStatuses ?? [];
  const key = JSON.stringify([labels, busy, order.status, statuses]);
  if (renderOrder.stageKey !== key) {
    $('orderStages').replaceChildren();
    tasks.forEach((task, index) => {
      const card = document.createElement('div');
      const robot = document.createElement('strong');
      const description = document.createElement('span');
      const count = document.createElement('small');
      const status = document.createElement('span');
      robot.textContent = ['Robot cấp kiện', 'Camera + xi lanh', 'Robot đóng thùng', 'Robot nhập tủ'][index];
      description.textContent = task;
      count.textContent = labels[index];
      status.textContent = statuses[index] ?? '';
      if (order.status === 'running' && busy.includes(index)) card.dataset.active = 'true';
      card.append(robot, description, count, status);
      $('orderStages').append(card);
    });
    renderOrder.stageKey = key;
  }
  if($('orderTrace').open){
    const traceKey=`${order.serial}:${order.parts.map(part=>part.history.length).join(',')}`;
    if(traceKey!==renderOrder.traceKey){
      const rows=$('orderRows');
      const expanded=new Set([...rows.children].filter(row=>row.open).map(row=>row.dataset.code));
      rows.replaceChildren();
      for(const part of order.parts){
        const row=document.createElement('details');
        row.dataset.code=part.code;
        row.open=expanded.has(part.code);
        const head=document.createElement('summary');
        head.textContent=`${part.code} · ${part.history.at(-1)?.event??'Chờ cấp kiện'}`;
        const history=document.createElement('ol');
        for(const {seconds,event} of part.history){
          const item=document.createElement('li');
          item.textContent=`${seconds.toFixed(1)} s · ${event}`;
          history.append(item);
        }
        row.append(head,history);
        rows.append(row);
      }
      renderOrder.traceKey=traceKey;
    }
  }
}

// V8 line dashboard; practice mode above is unchanged.
// HMI dây chuyền: ánh xạ thao tác người dùng vào MotorOrder và bốn runtime.
function initializeMotorUI(){
  $('motorControls').hidden=false;$('motorResults').hidden=false;
  const setSpeeds=values=>motorRoute.forEach((id,i)=>{runtimes[id].state.speed=values[i];});setSpeeds([1,1,1.5,1]);
  $('motorBalance').onclick=()=>attempt(()=>setSpeeds([1,1,1.5,1]));$('motorEqual').onclick=()=>attempt(()=>setSpeeds([1,1,1,1]));
  motorRoute.forEach((id,stage)=>{const label=document.createElement('label'),title=document.createElement('span'),line=document.createElement('div'),slider=document.createElement('input'),out=document.createElement('output');title.textContent=motorLabels[stage];slider.type='range';slider.min='10';slider.max='200';slider.step='10';slider.value=String(runtimes[id].state.speed*100);slider.id='motorSpeed'+stage;slider.setAttribute('aria-label','Tốc độ '+motorLabels[stage]);out.id='motorSpeedOut'+stage;out.textContent=slider.value+'%';slider.oninput=()=>{runtimes[id].state.speed=Number(slider.value)/100;out.textContent=slider.value+'%';};line.append(slider,out);label.append(title,line);$('motorSpeeds').append(label);});
  for(let i=0;i<3;i++){const span=document.createElement('span');span.id='motorBuffer'+i;$('motorBuffers').append(span);}
  $('motorEstop').onclick=()=>attempt(()=>{const releasing=runtimes.some(r=>r.state.estop);for(const r of runtimes){if(releasing){if(r.state.estop)r.toggleEstop();}else{r.toggleEstop();r.setServo(false);}}order.tick(0);});
  $('motorServo').onclick=()=>attempt(()=>{if(runtimes.some(r=>r.state.estop||r.state.door))throw Error('Đóng cửa và nhả E-stop trước khi bật servo');const on=runtimes.some(r=>!r.state.servo);runtimes.forEach(r=>r.setServo(on));order.tick(0);});
  $('motorGuard').onclick=()=>attempt(()=>{const r=runtimes[Number($('motorGuardStation').value||2)];r.toggleDoor();if(r.state.door)r.setServo(false);order.tick(0);});
  $('motorGuardStation').onchange=renderUI;
  $('motorFault').onchange=()=>attempt(()=>{order.faultInput=$('motorFault').value;order.tick(0);});
  $('motorReset').onclick=()=>attempt(()=>{order.clear();$('motorFault').value='none';});
  // Read-only diagnostics for external verification and data analysis.
  globalThis.motorLabReport=()=>order.report();
  programming=globalThis.initializeProgramming?.({$,order,runtimes,route:motorRoute,labels:motorLabels,
    refresh:renderUI,overview,selectStation,currentIndex:()=>current,view:id=>scene?.setView(`station${id}`),notify:toast});
}
function drawProcessPlot(canvas,series,xMax,yMax,xLabel,yLabel){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,L=43,R=w-13,T=12,B=h-31;
  c.clearRect(0,0,w,h);c.fillStyle='#102031';c.fillRect(0,0,w,h);c.font='10px Arial';c.lineWidth=1;c.strokeStyle='#30475d';c.fillStyle='#9eb7c9';
  for(let i=0;i<=4;i++){const y=B-(B-T)*i/4,x=L+(R-L)*i/4;c.beginPath();c.moveTo(L,y);c.lineTo(R,y);c.stroke();c.fillText((yMax*i/4).toFixed(yMax<10?1:0),5,y+4);c.fillText((xMax*i/4).toFixed(xMax<10?1:0),x-8,B+14);}
  c.fillText(xLabel,R-65,h-3);c.fillText(yLabel,L+5,10);
  for(const {samples,x,y,color} of series){c.strokeStyle=color;c.lineWidth=2;c.beginPath();let first=true;for(const p of samples){const u=L+(R-L)*Math.max(0,Math.min(1,p[x]/xMax)),v=B-(B-T)*Math.max(0,Math.min(1,p[y]/yMax));if(first)c.moveTo(u,v);else c.lineTo(u,v);first=false;}c.stroke();}
  if(!series.some(s=>s.samples.length)){c.fillStyle='#7794ab';c.fillText('Chưa có dữ liệu',L+30,(T+B)/2);}
}
// Vẽ biểu đồ từ mẫu lực, mômen, kiểm định và thời gian đã ghi trong đơn hàng.
function drawMotorCharts(){
  if(!$('motorCharts').open)return;
  const latest=predicate=>order.parts.filter(predicate).at(-1);
  const press=latest(p=>p.forceCurve.length),screw=latest(p=>p.torqueCurves.length),test=latest(p=>p.testCurve.length);
  const curves=screw?.torqueCurves??[],last=curves.at(-1);const samples=test?.testCurve??[];
  drawProcessPlot($('forcePlot'),[{samples:press?.forceCurve??[],x:'mm',y:'kN',color:'#57d2b7'}],12,5,'mm','kN');$('forceInfo').textContent=press?`${press.code} · ${press.force?.toFixed(2)??'đang đo'} kN · Ngưỡng 2.0–3.6 kN`:'Chưa có phép đo';
  drawProcessPlot($('torquePlot'),[{samples:last?.samples??[],x:'angle',y:'Nm',color:'#e8b65f'}],last?.attempt===2?180:540,3,'độ','Nm');$('torqueInfo').textContent=screw?`${screw.code} · Vít ${last.bolt} · Lần ${last.attempt} · Ngưỡng 1.8–2.2 Nm`:'Chưa có phép đo';
  drawProcessPlot($('speedPlot'),[{samples,x:'seconds',y:'rpm',color:'#6abcf8'}],3,3400,'s','rpm');$('speedInfo').textContent=test?`${test.code} · ${test.inspection?.rpm??'đang thử'} rpm · Ngưỡng 2850–3150 rpm`:'Chưa có phép đo';
  drawProcessPlot($('testPlot'),[{samples,x:'seconds',y:'A',color:'#6abcf8'},{samples,x:'seconds',y:'mm_s',color:'#f1a259'}],3,6,'s','A / mm/s');$('testInfo').textContent=test?`${test.code} · Xanh: dòng (A) · Cam: rung (mm/s) · ${test.inspection?.label??'đang thử'}`:'Chưa có phép đo';
  const cv=$('ganttPlot'),c=cv.getContext('2d'),w=cv.width,h=cv.height,margin=64,span=w-margin-14,elapsed=Math.max(1,order.elapsed);c.clearRect(0,0,w,h);c.fillStyle='#102031';c.fillRect(0,0,w,h);c.font='11px Arial';
  motorRoute.forEach((id,i)=>{const y=12+i*27;c.fillStyle='#9eb7c9';c.fillText('Trạm '+displayStation(id),8,y+13);c.fillStyle='#354c60';c.fillRect(margin,y,span,18);c.fillStyle=['#4baecf','#55b6a8','#c7a15a','#7aa9d5'][i];for(const t of order.timeline?.[i]??[]){c.fillRect(margin+span*t.start/elapsed,y,Math.max(1,span*(t.end-t.start)/elapsed),18);}});
  c.fillStyle='#9eb7c9';for(let i=0;i<=5;i++)c.fillText((elapsed*i/5).toFixed(0)+' s',margin+span*i/5-12,h-8);
}
function renderMotorOrder(){
  const active=order.active,safe=runtimes.every(canStartProduction)&&!runtimes.some(r=>r.state.conveyor);
  $('orderStart').disabled=active||!safe;$('motorRecipe').disabled=active;$('orderPause').disabled=!active;$('orderPause').textContent=order.status==='running'?'Tạm dừng':'Tiếp tục lô';$('orderQuantity').disabled=active;$('orderDefects').disabled=active;$('orderSequential').disabled=active;$('orderExport').disabled=!order.parts.length;$('orderCamera').hidden=true;$('motorReset').disabled=active;
  $('orderStatus').textContent=!active&&!safe?'Cần cả 4 trạm ở AUTO, servo ON, cửa đóng và chương trình dừng.':order.status==='paused'?'Tạm dừng · Có thể tiếp tục tại công đoạn hiện tại':order.message;
  const locked=runtimes.some(r=>r.state.estop),bad=runtimes.some(r=>r.state.door||!r.state.servo||r.state.mode!=='AUTO');$('motorEstop').textContent=locked?'↺ NHẢ E-STOP':'⏻ E-STOP TẤT CẢ';$('motorEstop').dataset.armed=String(locked);$('motorServo').textContent=runtimes.every(r=>r.state.servo)?'TẮT SERVO 4 TRẠM':'BẬT SERVO 4 TRẠM';$('motorServo').disabled=runtimes.some(r=>r.state.estop||r.state.door);$('motorGuard').textContent=runtimes[Number($('motorGuardStation').value||2)].state.door?'Đóng cửa':'Mở cửa';$('motorFault').disabled=!active;$('motorSafety').textContent=locked?'Dừng khẩn · Chuyển động bị khóa':bad?'Kiểm tra cửa, servo và AUTO':order.status==='interlock'?'Đã khôi phục liên động · Nhấn Tiếp tục lô':'AUTO · Servo ON · Cửa đóng';
  motorRoute.forEach((id,i)=>{const input=$('motorSpeed'+i),out=$('motorSpeedOut'+i);if(document.activeElement!==input)input.value=String(Math.round(runtimes[id].state.speed*100));out.textContent=input.value+'%';});
  for(let i=0;i<3;i++){const b=order.buffers[i],reserved=order.reserved[i],el=$('motorBuffer'+i);el.textContent=`BUF ${i+1}→${i+2} · ${b?'1/1 '+b.code:reserved?'Đang nhận':'0/1 READY'}`;el.dataset.full=String(Boolean(b||reserved));}
  const debug=$('motorDebug').open;
  scene?.setMotorDebug?.(debug);
  if(debug){
    const data=order.lanes.map((lane,i)=>[
      motorLabels[i], order.stageStatuses[i], lane.part?.code, 
      lane.tcpTarget&&'TCP '+lane.tcpTarget.map(v=>v.toFixed(3)).join(', '),
      lane.tcpTarget&&'Δ '+(1000*lane.tcpError).toFixed(2)+' mm'
    ].filter(Boolean).join(' · '));
    if(order.sorting)data.push('Sorter '+JSON.stringify(order.sorting));
    $('motorDebugData').textContent=data.join('\n');
  }
  const done=order.passed+order.rejected,total=order.parts.length,inspected=order.counts[3],yieldRate=done?order.passed/done*100:0,rate=order.elapsed?done*3600/order.elapsed:0;
  $('orderEvidence').hidden=!total;$('orderTotals').textContent=total?`Lô M${order.serial} · ${done}/${total} hoàn thành · ${order.passed} OK · ${order.rejected} NG`:'Chưa có lô động cơ';
  $('orderMetrics').textContent=`${order.elapsed.toFixed(1)} s mô phỏng · ${inspected} đã kiểm định · Khay OK: ${order.trayStatus.OK??'trống'} · NG: ${order.trayStatus.NG??'trống'} · Chế độ ${order.sequential?'tuần tự':'pipeline'}`;
  const kpis=[['Năng suất',rate.toFixed(1),'động cơ/h (OK + NG)'],['Tỷ lệ đạt',done?yieldRate.toFixed(1)+'%':'—',`${order.passed} OK / ${done} hoàn thành`],['WIP',String(order.parts.filter(p=>p.position&&!p.result).length),'Đang xử lý / trung chuyển'],['Phối hợp',`${order.maxParallel}/4`,`${order.reworks??0} lần siết lại`]];
  const kpiKey=JSON.stringify(kpis);if(renderMotorOrder.kpiKey!==kpiKey){renderMotorOrder.kpiKey=kpiKey;$('motorKpis').innerHTML=kpis.map(([label,value,note])=>`<div class="motor-kpi"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`).join('');}
  const statuses=order.stageStatuses,busy=order.busyStages,labels=order.counts.map(n=>n+' động cơ hoàn tất');const key=JSON.stringify([statuses,busy,labels,order.status]);
  if(renderMotorOrder.key!==key){$('orderStages').replaceChildren();motorTasks.forEach((task,i)=>{const card=document.createElement('div'),robot=document.createElement('strong'),description=document.createElement('span'),count=document.createElement('small'),status=document.createElement('span');robot.textContent=motorLabels[i];description.textContent=task;count.textContent=labels[i];status.textContent=statuses[i];card.dataset.active=String(busy.includes(i));card.append(robot,description,count,status);$('orderStages').append(card);});renderMotorOrder.key=key;}
  if($('motorCharts').open){const mean=order.metrics.map(m=>m.cycles.length?m.cycles.reduce((a,b)=>a+b,0)/m.cycles.length:0);$('motorUtil').innerHTML=motorRoute.map((id,i)=>{const m=order.metrics[i],u=order.elapsed&&m?100*m.busy/order.elapsed:0;return `<div><b>${motorLabels[i]} · ${u.toFixed(0)}%</b><progress max="100" value="${Math.min(100,u)}"></progress><small>Chu kỳ TB ${mean[i]?.toFixed(1)??'—'} s${order.bottleneck===i+1?' · Nút thắt hiện tại':''}<br>Chờ bộ đệm ${m?.blocked.toFixed(1)??0} s · Chờ phôi ${m?.starved.toFixed(1)??0} s</small></div>`;}).join('');drawMotorCharts();}
  if($('orderTrace').open){const traceKey=`${order.serial}:${order.parts.map(p=>p.history.length).join(',')}`;if(traceKey!==renderOrder.traceKey){const rows=$('orderRows'),expanded=new Set([...rows.children].filter(r=>r.open).map(r=>r.dataset.code));rows.replaceChildren();for(const p of order.parts){const row=document.createElement('details'),head=document.createElement('summary'),history=document.createElement('ol');row.dataset.code=p.code;row.open=expanded.has(p.code);head.textContent=`${p.code} · ${p.result??p.history.at(-1)?.event??'Chờ cấp vỏ'}`;for(const {seconds,event} of p.history){const item=document.createElement('li');item.textContent=`${seconds.toFixed(1)} s · ${event}`;history.append(item);}row.append(head,history);rows.append(row);}renderOrder.traceKey=traceKey;}}
}
