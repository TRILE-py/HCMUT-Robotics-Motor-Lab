// Exercise actual UI handlers against IDs from the delivered HTML.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const makeCameraCanvas = require('./verify-camera-fixture.cjs');
const elements=new Map();
function element(tag='div'){let id='',classes=new Set();return {tagName:tag.toUpperCase(),dataset:{},style:{},children:[],listeners:{},value:'',textContent:'',scrollTop:0,selectionStart:0,selectionEnd:0,hidden:false,open:false,get id(){return id},set id(v){id=v;elements.set(v,this)},classList:{toggle(k,v){v?classes.add(k):classes.delete(k)},contains:k=>classes.has(k)},append(...v){this.children.push(...v)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(type,fn){this.listeners[type]=fn},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b},setRangeText(text,a,b){this.value=this.value.slice(0,a)+text+this.value.slice(b);this.selectionStart=this.selectionEnd=a+text.length},scrollIntoView(){},showModal(){this.open=true},close(){this.open=false},click(){this.onclick?.()}}}
const html=fs.readFileSync('index.html','utf8');for(let m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"[^>]*>/g)){let e=element(m[1]);e.id=m[2];let view=m[0].match(/data-view="([^"]+)"/);if(view)e.dataset.view=view[1]}
let views=[...elements.values()].filter(e=>e.dataset.view);for(let name of ['overview','walk','cell']){let e=element('button');e.dataset.view=name;views.push(e)}
const $=id=>{assert.ok(elements.has(id),`UI references missing #${id}`);return elements.get(id)},stored=new Map();let frame,now=0;
const document={body:element('body'),activeElement:null,getElementById:$,createElement:tag=>tag==="canvas"?makeCameraCanvas(element(tag)):element(tag),createTextNode:t=>t,querySelectorAll:()=>views,addEventListener(){}};
class FakeScene{constructor(canvas,states){this.states=states}render(){}setView(view){this.view=view}setSelectedStation(i){this.selected=i}focusRobot(i,r){this.robot=r}}

for(const id of ['forcePlot','torquePlot','speedPlot','testPlot','ganttPlot']){const el=$(id);el.width=480;el.height=190;el.getContext=()=>({clearRect(){},fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}});}
$('motorGuardStation').value='2';$('motorFault').value='none';
const context=vm.createContext({console,document,LabScene:FakeScene,localStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v)},performance:{now:()=>0},requestAnimationFrame:fn=>frame=fn,setTimeout:()=>1,clearTimeout(){},Blob,URL});
(async()=>{
  for(const f of ['robot/engine.js','equipment/experiments.js','equipment/production.js','robot/runtime.js','production/order.js','ui/training-ui.js'])vm.runInContext(fs.readFileSync(f,'utf8'),context);
  Object.assign(globalThis,{kinematics:context.kinematics,labTool:context.labTool,LabLimits:context.LabLimits,solveRobotPose:context.solveRobotPose});
  Object.assign(context,await import('../production/motors.js'));context.LabScene=FakeScene;vm.runInContext(fs.readFileSync('ui/app.js','utf8'),context);
  const evalIn=s=>vm.runInContext(s,context),report=()=>evalIn('motorLabReport()'),step=(n=1)=>{for(let i=0;i<n;i++){now+=50;frame(now);}};
  assert.equal(report().status,'idle');assert.equal($('motorControls').hidden,false);assert.equal($('motorSpeed2').value,'150');assert.equal($('orderStart').disabled,false);
  $('motorEqual').click();assert.equal($('motorSpeed2').value,'100');$('motorBalance').click();assert.equal($('motorSpeed2').value,'150');
  $('orderQuantity').value='3';$('orderDefects').checked=false;$('orderSequential').checked=false;$('orderStart').click();assert.equal(report().status,'running');step(50);assert.equal($('orderStart').disabled,true);assert.equal($('orderQuantity').disabled,true);
  $('orderPause').click();const t=report().seconds;step(20);assert.equal(report().seconds,t);assert.equal(report().status,'paused');
  $('motorEstop').click();assert.equal(report().status,'interlock');$('motorEstop').click();$('orderPause').click();assert.equal(report().status,'interlock');$('motorServo').click();$('orderPause').click();assert.equal(report().status,'running');
  $('motorGuard').click();assert.equal(report().status,'interlock');$('motorGuard').click();$('motorServo').click();$('orderPause').click();assert.equal(report().status,'running');
  $('motorFault').value='supply';$('motorFault').onchange();assert.equal(report().status,'fault');$('orderPause').click();assert.equal(report().status,'fault');$('motorFault').value='none';$('motorFault').onchange();$('orderPause').click();assert.equal(report().status,'running');
  $('motorCharts').open=true;$('orderTrace').open=true;$('stationCard2').click();assert.equal(evalIn('scene.view'),'station2');assert.equal(document.body.dataset.mode,'overview');
  for(let i=0;i<10000&&report().status==='running';i++)step();step(3);assert.equal(report().status,'complete',report().message);assert.equal(report().quantity,3);assert.equal(report().OK+report().NG,3);assert.equal($('orderRows').children.length,3);assert.match($('orderTotals').textContent,/3\/3 hoàn thành/);assert.match($('forceInfo').textContent,/kN/);assert.match($('torqueInfo').textContent,/Vít/);assert.match($('testInfo').textContent,/Xanh/);
  $('motorReset').click();assert.equal(report().status,'idle');assert.equal(report().quantity,0);$('practiceTab').click();assert.equal(document.body.dataset.mode,'station');$('backRoom').click();assert.equal(document.body.dataset.mode,'overview');
  console.log('V8 UI: real handlers with a DOM/canvas test double; balancing, start, pause, manual E-stop/servo recovery, guard, fault, station view, charts, trace, reset and practice passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
