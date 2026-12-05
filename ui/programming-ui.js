// Giao diện dây chuyền dùng bản nháp riêng và bản thực thi chụp tại lúc MotorOrder.start().
function initializeProgramming({$,order,runtimes,route,labels,refresh,overview,selectStation,currentIndex,view,notify}){
  const panel=$('motorProgramming'), source=$('mpSource'), colors=$('mpColors'), numbers=$('mpNumbers');
  const storeKey='hcmut-motor-programs-v1';
  const startupErrors=[];
  try{
    const saved=JSON.parse(localStorage.getItem(storeKey)??'null');
    if(saved?.version===1&&Array.isArray(saved.stations)){
      saved.stations.slice(0,4).forEach((program,i)=>{
        try{order.setProgram(i,program.source,program.points);}
        catch(e){startupErrors.push(`Robot 0${i+1} · ${e.message}`);}
      });
    }
  }catch(e){startupErrors.push(e.message);}
  const drafts=route.map((_,i)=>({...order.getPrograms(i)}));
  const notices=route.map(()=>null);
  let stage=0, snapshot=false, renderedKey='', lastFollow='';
  const tabs=labels.map((label,i)=>{
    const button=document.createElement('button');
    button.textContent=label.replace('STATION','ROBOT');
    button.id='mpTab'+i;
    button.setAttribute('role','tab');button.setAttribute('aria-controls','mpPanel');
    button.onclick=()=>choose(i);
    button.onkeydown=e=>{
      const target={ArrowLeft:(i+3)%4,ArrowRight:(i+1)%4,Home:0,End:3}[e.key];
      if(target===undefined)return;
      e.preventDefault();choose(target);tabs[target].focus();
    };
    $('mpTabs').append(button);
    return button;
  });
  const lane=()=>order.lanes[stage];
  const runtime=()=>runtimes[route[stage]];
  const shown=()=>snapshot?(lane()?.program.source??order.getPrograms(stage).source):drafts[stage].source;
  const dirty=()=>JSON.stringify(drafts[stage])!==JSON.stringify(order.getPrograms(stage));
  const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
  const message=(value,error=false,line=null)=>{notices[stage]={value,error,line};render();};
  const syncScroll=()=>{colors.scrollTop=numbers.scrollTop=source.scrollTop;colors.scrollLeft=source.scrollLeft;};
  function showSource(){
    source.value=shown();source.scrollTop=source.scrollLeft=0;renderedKey='';syncScroll();
  }
  function fillPoint(){
    const name=$('mpPoints').value;
    const point=order.pointsFor(stage,drafts[stage].points)[name];
    $('mpPointName').value=name;
    $('mpPointTCP').value=point?.tcp?.map(n=>(n*1000).toFixed(2)).join(' ')??'';
  }
  function fillPoints(selected=''){
    $('mpPoints').replaceChildren();
    for(const name of [''].concat(Object.keys(order.pointsFor(stage,drafts[stage].points)))){
      const option=document.createElement('option');option.value=name;option.textContent=name||'Điểm mới';
      $('mpPoints').append(option);
    }
    $('mpPoints').value=selected;fillPoint();
  }
  function choose(i){
    stage=i;showSource();fillPoints();render();view(route[i]);
  }
  function drawLines(execution,matching){
    const active=matching?execution?.line:null, error=snapshot?null:notices[stage]?.line;
    const done=matching?[...execution?.completed??[]]:[];
    const key=JSON.stringify([source.value,active,error,done,order.status,execution?.error]);
    if(key===renderedKey)return;
    renderedKey=key;
    colors.replaceChildren();numbers.replaceChildren();
    source.value.split('\n').forEach((raw,index)=>{
      const n=index+1,row=document.createElement('span'),line=document.createElement('span');
      const marked=n===error||(n===active&&execution?.error);
      const state=marked?'error':n===active?(order.status==='running'?'running':'held'):done.includes(n)?'complete':'waiting';
      row.dataset.state=line.dataset.state=state;
      row.textContent=`${String(n).padStart(2,'0')} ${marked?'!':n===active?'▶':done.includes(n)?'✓':' '}`;
      const start=raw.match(/^\s*[^\s#]+/)?.[0]??'';
      const end=raw.indexOf('#');
      const keyword=document.createElement('b'),comment=document.createElement('i');
      keyword.textContent=start;comment.textContent=end<0?'':raw.slice(end);
      line.append(keyword,document.createTextNode(raw.slice(start.length,end<0?undefined:end)),comment);
      colors.append(line);numbers.append(row);
    });
    const follow=active||error;
    const followKey=`${stage}:${follow}:${snapshot}`;
    if(follow&&lastFollow!==followKey&&document.activeElement!==source)source.scrollTop=Math.max(0,(follow-4)*22);
    lastFollow=followKey;syncScroll();
  }
  function render(){
    const l=lane(), execution=l?.execution, state=runtime().state, robot=state.robots[0], tcp=kinematics(robot).tip;
    const matching=!!l&&(snapshot||drafts[stage].source===l.program.source);
    if(snapshot&&source.value!==shown())showSource();
    source.readOnly=snapshot;
    tabs.forEach((button,i)=>{
      button.setAttribute('aria-selected',String(i===stage));button.tabIndex=i===stage?0:-1;
    });
    $('mpPanel').setAttribute('aria-labelledby',tabs[stage].id);
    text('mpVersion',snapshot?(l?'Bản thực thi':'Bản đã lưu'):dirty()?'Bản nháp có thay đổi':'Khớp bản đã lưu');
    text('mpSnapshot',snapshot?'Xem bản nháp':'Xem bản thực thi');
    const notice=notices[stage];
    text('mpMessage',notice?.value??'');
    $('mpMessage').dataset.error=String(!!notice?.error);
    const seconds=execution?.line?order.elapsed-execution.started:execution?.seconds;
    const safety=[state.estop&&'E-stop đang kích hoạt',state.door&&'Cửa bảo vệ đang mở',!state.servo&&'Servo OFF'].filter(Boolean);
    const status={idle:'Sẵn sàng',running:'Đang chạy',paused:'Tạm dừng',interlock:'Dừng liên động',fault:'Lỗi thiết bị',error:'Lỗi chương trình',stopped:'Đã dừng',complete:'Hoàn thành'}[order.status];
    text('mpLive',[
      `Robot 0${stage+1} · ${status} · Phôi ${l?.part?.code??execution?.part??'—'}`,
      `Dòng ${execution?.line??'—'} · ${seconds?.toFixed(2)??'0.00'} s · Tốc độ ${Math.round((execution?.speed??state.speed)*100)}%`,
      `J1–J6  ${robot.q.map(q=>q.toFixed(1)+'°').join('  ')}`,
      `TCP (mm)  ${tcp.map(v=>(v*1000).toFixed(1)).join('  ')}`,
      `Cảm biến phôi ${l?.part&&execution&&!l.action?.belt?'ON':'OFF'} · Đầu gắp ${robot.grip?'ĐÓNG':'MỞ'} · Servo ${state.servo?'ON':'OFF'}`,
      [execution?.error,l?.action?.label,...safety,order.status!=='running'&&order.message].filter(Boolean).join(' · ')
    ].join('\n'));
    if(panel.open)drawLines(execution,matching);
    const active=order.active, running=order.status==='running', busy=runtimes.some(r=>r.running||r.state.conveyor);
    const ready=!busy&&runtimes.every(r=>r.state.mode==='AUTO'&&r.state.servo&&!r.state.door&&!r.state.estop);
    $('mpRun').disabled=$('mpRunAll').disabled=active||!ready;
    $('mpStep').disabled=active?!(order.practice?.stage===stage&&order.status==='paused'):!ready;
    $('mpPause').disabled=!running;
    $('mpResume').disabled=!active||running;
    $('mpStop').disabled=!active;
    $('mpReset').disabled=active||busy;
    $('mpSave').disabled=$('mpDefault').disabled=active||snapshot;
    $('mpPointSave').disabled=$('mpPointReset').disabled=active||snapshot;
    $('mpTeach').disabled=active||busy;
    $('mpCapture').disabled=active||runtime().running;
  }
  const act=fn=>()=>{try{fn();}catch(e){message(e.message,true,e.line);notify(e.message,true);}refresh();};
  function persist(program){
    const previous=order.getPrograms(stage);
    const warnings=order.setProgram(stage,program.source,program.points);
    try{localStorage.setItem(storeKey,JSON.stringify({version:1,stations:order.programs}));}
    catch(e){order.setProgram(stage,previous.source,previous.points);throw Error(`Không lưu được trong trình duyệt · ${e.message}`);}
    drafts[stage]={...order.getPrograms(stage)};
    showSource();fillPoints();
    message(['Đã lưu chương trình.',...warnings].join(' '));
  }
  function open(scroll=true){
    panel.open=true;render();
    if(scroll)panel.scrollIntoView?.({block:'nearest'});
  }
  function observeRun(i){
    snapshot=true;showSource();open(false);view(route[i]);
  }
  const name=()=>$('mpPointName').value.trim().toUpperCase();
  function updatePoint(point){
    const key=name();
    const points={...drafts[stage].points,[key]:point};
    order.validateProgram(stage,order.defaultPrograms[stage],points);
    drafts[stage].points=points;fillPoints(key);
    message(`Đã ghi ${key} vào bản nháp. Bấm Lưu chương trình để áp dụng.`);
  }
  $('motorProgramNav').onclick=()=>{overview();open();};
  $('mpPoints').onchange=fillPoint;
  $('mpPointSave').onclick=act(()=>{
    const field=$('mpPointTCP').value.trim().split(/\s+/);
    if(field.length!==3||field.some(v=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)))throw Error('Nhập X Y Z (mm), cách nhau bằng khoảng trắng');
    updatePoint({tcp:field.map(v=>Number(v)/1000)});
  });
  $('mpPointReset').onclick=act(()=>{drafts[stage].points={};fillPoints();message('Đã khôi phục điểm trong bản nháp');});
  $('mpTeach').onclick=act(()=>{
    if(!name())throw Error('Nhập tên điểm trước khi mở Teach Pendant');
    selectStation(route[stage]);runtime().setMode('TEACH');$('manualPanel').scrollIntoView?.({block:'center'});
  });
  $('mpCapture').onclick=act(()=>{
    if(currentIndex()!==route[stage])throw Error('Mở Teach Pendant từ tab robot dây chuyền tương ứng');
    runtime().requireTeach();
    if(order.active||runtime().running)throw Error('Dừng chuyển động trước khi ghi điểm');
    const robot=runtime().state.robots[0];
    updatePoint({tcp:[...kinematics(robot).tip],q:[...robot.q]});
    notify(notices[stage].value);
  });
  $('mpSnapshot').onclick=()=>{snapshot=!snapshot;showSource();render();};
  source.oninput=()=>{if(!snapshot){drafts[stage].source=source.value;notices[stage]=null;render();}};
  source.onscroll=syncScroll;
  panel.ontoggle=render;
  $('mpValidate').onclick=act(()=>{
    const program=snapshot?(lane()?.program??order.getPrograms(stage)):drafts[stage];
    const checked=order.validateProgram(stage,program.source,snapshot?(program.savedPoints??program.points):program.points);
    message([`Hợp lệ · ${checked.code.length} lệnh sau khi mở rộng.`,...checked.warnings].join(' '));
  });
  $('mpSave').onclick=act(()=>persist(drafts[stage]));
  $('mpDefault').onclick=act(()=>persist({source:order.defaultPrograms[stage],points:{}}));
  $('mpCopy').onclick=async()=>{
    try{await navigator.clipboard.writeText(source.value);message('Đã sao chép mã chương trình');}
    catch{source.focus();source.select();message('Nhấn Ctrl+C để sao chép đoạn mã đã chọn');}
  };
  $('mpExport').onclick=act(()=>{
    const program=snapshot?(lane()?.program??order.getPrograms(stage)):drafts[stage];
    const payload={version:1,robot:stage+1,source:program.source,points:program.savedPoints??program.points};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download=`robot-0${stage+1}.json`;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  $('mpImport').onclick=()=>$('mpFile').click();
  $('mpFile').onchange=async()=>{
    const input=$('mpFile'),file=input.files?.[0],i=stage;
    if(!file)return;
    try{
      if(file.size>120000)throw Error('Tệp vượt quá 120 KB');
      const raw=await file.text();
      const program=/\.json$/i.test(file.name)?JSON.parse(raw):{source:raw,points:drafts[i].points};
      if(/\.json$/i.test(file.name)&&(program.version!==1||program.robot!==i+1))throw Error('JSON phải đúng phiên bản và số robot đang chọn');
      const checked=order.validateProgram(i,program.source,program.points);
      drafts[i]={source:program.source,points:checked.savedPoints};
      notices[i]={value:['Đã nhập vào bản nháp.',...checked.warnings].join(' ')};
      if(i===stage){snapshot=false;showSource();fillPoints();}
    }catch(e){notices[i]={value:e.message,error:true,line:null};}finally{input.value='';render();}
  };
  $('mpRun').onclick=act(()=>{order.startProgram(stage);observeRun(stage);});
  $('mpStep').onclick=act(()=>{order.stepProgram(stage);observeRun(stage);});
  $('mpPause').onclick=act(()=>{if(order.status==='running')order.togglePause();});
  $('mpResume').onclick=act(()=>{if(order.active&&order.status!=='running')order.togglePause();});
  $('mpStop').onclick=act(()=>{if(order.active)order.end('stopped','Đã dừng chương trình');});
  $('mpReset').onclick=act(()=>{order.clear();$('motorFault').value='none';});
  $('mpRunAll').onclick=act(()=>{
    order.start(Number($('orderQuantity').value),$('orderDefects').checked,false,$('orderDefects').checked?'':$('motorRecipe').value);
    $('motorFault').value='none';snapshot=true;showSource();
  });
  panel.hidden=$('motorProgramNav').hidden=$('mpCapture').hidden=false;
  showSource();fillPoints();
  if(startupErrors.length)message(`Phục hồi mặc định cho bản lưu lỗi · ${startupErrors.join(' | ')}`,true);
  return {render};
}
