// Kiểm thử Chrome thật qua CDP, không cần cài Playwright hoặc tải trình duyệt.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');

const root=path.resolve(__dirname,'..');
const mimes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
    if(!file.startsWith(root+path.sep))throw Error('outside');
    const data=await fs.readFile(file);
    res.writeHead(200,{'Content-Type':mimes[path.extname(file)]??'application/octet-stream'});
    res.end(data);
  }catch{res.writeHead(404);res.end();}
});
async function until(fn,label,timeout=25000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
    const result=await fn();
    if(result)return result;
    await delay(100);
  }
  throw Error('Hết thời gian: '+label);
}

(async()=>{
  const profile=await fs.mkdtemp(path.join(root,'.webgl-profile-'));
  const chromePath=process.env.CHROME_PATH??(process.platform==='win32'?path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'):'google-chrome');
  let child,ws;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    child=spawn(chromePath,[
      '--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
      '--disable-extensions','--disable-crash-reporter','--disable-dev-shm-usage','--enable-unsafe-swiftshader',
      '--disable-gpu-shader-disk-cache','--disable-gpu-program-cache','--disable-gpu-watchdog',
      '--renderer-process-limit=1','--disable-features=OptimizationHints,MediaRouter,Translate,BackForwardCache',
      '--disable-domain-blocking-for-3d-apis','--disable-accelerated-2d-canvas',
      '--enable-logging=stderr','--log-level=0',`--use-angle=${process.env.HCMUT_CHROME_ANGLE??'swiftshader'}`,
      '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
    ],{windowsHide:true,env:{...process.env,TEMP:profile,TMP:profile},stdio:['ignore','ignore','pipe']});
    child.stderr.setEncoding('utf8');
    let stderr='', launchError;
    child.stderr.on('data',s=>{stderr=(stderr+s).slice(-4000);});
    child.on('error',err=>{launchError=err;});
    const port=await until(async()=>{
      if(launchError)throw launchError;
      if(child.exitCode!==null)throw Error('Chrome đã thoát · '+stderr);
      const marker=await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8').catch(()=>null);
      return marker?.split('\n')[0];
    },'Chrome DevToolsActivePort');
    const targets=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());
    ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    await once(ws,'open');
    let id=0;
    const pending=new Map(),errors=[];
    ws.addEventListener('message',({data})=>{
      const m=JSON.parse(data);
      if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);
      if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error'){
        console.error('Chrome:',...m.params.args.map(a=>a.description??a.value));
      }
      pending.get(m.id)?.(m);
    });
    const cdp=(method,params={})=>new Promise((resolve,reject)=>{
      const request=++id,timer=setTimeout(()=>{pending.delete(request);reject(Error('CDP timeout · '+method));},40000);
      pending.set(request,m=>{
        clearTimeout(timer);pending.delete(request);
        if(m.error)reject(Error(JSON.stringify(m.error)));else resolve(m.result);
      });
      ws.send(JSON.stringify({id:request,method,params}));
    });
    const page=async expression=>{
      const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
      return result.result.value;
    };
    await cdp('Page.enable');await cdp('Runtime.enable');
    await cdp('Emulation.setDeviceMetricsOverride',{width:1540,height:1240,deviceScaleFactor:1,mobile:false});
    await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
      const observer=new MutationObserver(()=>{
        const quality=document.getElementById('graphicsQuality');
        if(quality?.onchange){
          quality.value='low';
          quality.dispatchEvent(new Event('change'));
          observer.disconnect();
        }
      });
      observer.observe(document,{childList:true,attributes:true,subtree:true});
    `});
    const navigate=async()=>{
      await cdp('Page.navigate',{url:origin});
      try{
        await until(()=>page("!!(document.getElementById('motorProgramming')&&!document.getElementById('motorProgramming').hidden&&window.motorLabReport)"),'giao diện lập trình');
      }catch(e){
        throw Error(`${e.message} · ${await page("document.getElementById('sceneNotice')?.textContent")} · ${JSON.stringify(errors)} · ${stderr}`);
      }
    };
    const click=id=>page(`document.getElementById(${JSON.stringify(id)}).click()`);
    const get=id=>page(`document.getElementById(${JSON.stringify(id)}).textContent`);
    const action=()=>get('mpLive');
    const joint=async()=>((await action()).split('\n')[2]);
    async function change(id,value,type='input'){
      await page(`(()=>{const el=document.getElementById(${JSON.stringify(id)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event(${JSON.stringify(type)},{bubbles:true}));})()`);
    }
    await navigate();
    assert.ok(await page("!!document.getElementById('scene').getContext('webgl2')"));
    await change('graphicsQuality','low','change');
    let rendered=true;
    try{
      await until(()=>page("!document.getElementById('scene').getContext('webgl2').isContextLost()"),'kết nối WebGL2',15000);
    }catch(e){
      if(process.env.HCMUT_CHROME_UI_ONLY!=='1')throw Error(`${e.message} · ${stderr}`);
      rendered=false;console.warn('Chrome UI only: WebGL context was lost; checking the application and editor without a rendered frame.');
    }
    await click('motorProgramNav');
    const base=await page("document.getElementById('mpSource').value");
    await change('mpSource',base.replace('SPEED PANEL','SPEED'));
    await click('mpValidate');
    assert.match(await get('mpMessage'),/Dòng 3/);
    assert.equal(await page("document.querySelectorAll('#mpNumbers [data-state=error]').length"),1);
    const edited=base.replace('SPEED PANEL','SPEED 40\nWAIT 4');
    await change('mpSource',edited);
    await click('mpSave');
    assert.match(await get('mpMessage'),/Đã lưu/);
    assert.equal(await page("JSON.parse(localStorage.getItem('hcmut-motor-programs-v1')).stations[0].source"),edited);
    await change('motorClock','4','change');
    await click('mpRun');
    await until(async()=>/WAIT · Chờ/.test(await action()),'WAIT theo bản đã lưu');
    const atWait=await joint();
    await delay(250);
    assert.equal(await joint(),atWait);
    await until(async()=>/MOVEJ · PICK_APPROACH/.test(await action())&&await joint()!==atWait,'góc khớp đổi trong Chrome');
    assert.match(await action(),/40%/);
    await click('mpPause');
    await until(async()=>/Tạm dừng/.test(await action()),'pause');
    const frozen=await joint();
    await delay(250);assert.equal(await joint(),frozen);
    await page(`window.scrollTo(0,document.querySelector('${rendered?'.scene-wrap':'#motorProgramming'}').getBoundingClientRect().top+window.scrollY-20)`);
    await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}).then(({data})=>fs.writeFile(path.join(root,'evidence','v8.1-robot-programming.png'),Buffer.from(data,'base64')));
    await click('mpResume');
    await until(()=>page("['complete','error'].includes(motorLabReport().status)"),'hoàn tất chương trình Robot 01',60000);
    assert.equal(await page("motorLabReport().parts[0].rotor"),true);
    await click('mpSnapshot');await click('mpDefault');
    assert.equal(await page("document.getElementById('mpSource').value"),base);

    // Nhập điểm tọa độ và chương trình cho trạm camera, rồi chạy riêng tới vị trí đã dạy.
    await click('mpTab3');
    const camera=await page("document.getElementById('mpSource').value");
    const upload={version:1,robot:4,source:camera.replace('MOVEJ CAMERA_1','MOVEJ EXTRA\nWAIT 4\nMOVEJ CAMERA_1'),points:{EXTRA:{tcp:[.28,.06,1.99]}}};
    await page(`(()=>{const input=document.getElementById('mpFile'),files=new DataTransfer();files.items.add(new File([${JSON.stringify(JSON.stringify(upload))}],'robot-04.json'));input.files=files.files;input.dispatchEvent(new Event('change'));})()`);
    await until(async()=>/Đã nhập/.test(await get('mpMessage')),'nhập JSON');
    await click('mpSave');await click('mpRun');
    await until(async()=>/WAIT · Chờ/.test(await action()),'camera đến điểm nhập');
    assert.match(await action(),/TCP \(mm\)\s+280\.0\s+60\.0\s+1990\.0/);
    await click('mpStop');
    assert.equal(await page('motorLabReport().status'),'stopped');
    await navigate();
    await click('motorProgramNav');
    await click('mpTab3');
    assert.equal(await page("document.getElementById('mpSource').value"),upload.source);
    assert.equal(errors.length,0,JSON.stringify(errors));
    if(rendered)assert.ok(await page("!document.getElementById('scene').getContext('webgl2').isContextLost()"));
    console.log(`Chrome ${rendered?'WebGL':'UI'}: syntax line, saved source after reload, WAIT, SPEED, live joint changes, pause/resume, restore, validated JSON point import, and stop passed.`);
  }finally{
    ws?.close();
    if(child?.pid&&child.exitCode===null){
      const exited=once(child,'exit');
      child.kill();await exited;
    }
    server.close();
    const resolved=await fs.realpath(profile);
    const workspace=await fs.realpath(root);
    if(path.dirname(resolved)===workspace&&path.basename(resolved).startsWith('.webgl-profile-')){
      await fs.rm(resolved,{recursive:true,force:true,maxRetries:10,retryDelay:150});
    }
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
