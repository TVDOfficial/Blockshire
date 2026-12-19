'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
const gpu=process.env.BRIDGE_GPU||'';
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking',...(gpu?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-gpu'])]});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:640}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>{
  const url=r.request().url();
  if(gpu==='three'&&url==='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js')return r.fulfill({path:process.env.THREE_BUNDLE,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
  return new URL(url).origin===origin?r.continue():r.abort()
 });
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+(gpu==='three'?'/?graphics=1':gpu==='native'?'/?native=1&offline=1':'/?cpu=1&offline=1'),{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 if(gpu)assert.equal(await p.evaluate(()=>renderer.name),gpu==='native'?'WebGL2 offline':'Three.js'); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}
test('Guards split their shifts, wake to defend, and preserve calm night skip', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const evening=townLocal(0,2.6),night=S.workers[0],day=newWorker(99);day.id=99;
  for(const w of [night,day])Object.assign(w,evening,{realm:'Overworld',role:'Guard',primaryRole:'Guard',phase:'seek',hp:100});
  S.workers.push(day);S.time=22;
  const watches=[guardShift(night).name,guardShift(day).name];
  const fullGuard=nightWatch(night),offWatch=!nightWatch(day),dayRests=sleepTick(day,.05),nightRests=sleepTick(night,.05);
  day.sleepState='camp';const nightInfo=sleepReadiness();
  const lights=activeLights().filter(l=>l.power===.44).length;
  S.events=[{id:913,realm:'Overworld',x:day.x+.55,z:day.z,hp:99,maxhp:99,kind:'raid',mobType:'zombie'}];
  const unsafe=sleepReadiness().ready;const alertDoesNotSkip=skipNight()===false;
  workerTick(day,.05);
  const dayResponds=!day.sleepState&&day.defenceTarget===913;
  S.events=[];workerTick(day,.05);
  const resumedSleep=day.sleepState==='going'||day.sleepState==='camp';
  day.sleepState='camp';const calm=skipNight();
  S.time=6.5;const morningNightRests=sleepTick(night,.05),morningDayRests=sleepTick(day,.05);
  S.time=13;workerTick(night,.05);
  const offDuty=guardDuty(night)==='off'&&night.role==='Guard'&&!night.sleepState&&/Off duty/.test(night.waitReason);
  const guards=[night,day];
  for(let i=0;i<6;i++){const w=newWorker(100+i);Object.assign(w,evening,{id:100+i,role:'Guard',primaryRole:'Guard',realm:'Overworld',hp:100});S.workers.push(w);guards.push(w)}
  S.time=22;const torchCap=activeLights().filter(l=>l.power===.44).length;
  const split=guards.map(w=>guardShift(w).name);
  S.buildings.push({id:974,type:'barracks',realm:R(),hp:100,progress:1,level:3,x:-5.5,z:-4.5});navRevision++;
  window.inspectWorker(night.id);
  return {watches,fullGuard,offWatch,dayRests,nightRests,nightInfo,lights,unsafe,alertDoesNotSkip,dayResponds,resumedSleep,calm,morningNightRests,morningDayRests,offDuty,torchCap,split,inspectorText:document.querySelector('#selection').textContent};
 });
 assert.deepEqual(result.watches,['Night','Day']);
 assert.ok(result.fullGuard&&result.offWatch&&result.dayRests&&!result.nightRests);
 assert.deepEqual([result.nightInfo.total,result.nightInfo.asleep,result.nightInfo.onWatch,result.nightInfo.ready],[0,0,1,true]);
 assert.equal(result.lights,1);assert.equal(result.unsafe,false);assert.ok(result.alertDoesNotSkip&&result.dayResponds&&result.resumedSleep&&result.calm);
 assert.ok(result.morningNightRests&&!result.morningDayRests&&result.offDuty);
 assert.equal(result.torchCap,3);assert.deepEqual(result.split,['Night','Day','Night','Day','Night','Day','Night','Day']);
 assert.match(result.inspectorText,/Night watch.*rests in the early morning/);
 assert.deepEqual(errors,[]);
});

test('Maintain defence fills only coverage gaps and sends temporary volunteers home after danger', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const crowd=[S.workers[0]];for(let n=1;n<8;n++){const w=newWorker(100+n);w.id=100+n;S.workers.push(w);crowd.push(w)}
  const spare=crowd[2],manual=crowd[1];manual.playerProfession=true;
  crowd[3].role=crowd[3].primaryRole='Woodcutter';crowd[3].playerProfession=true;
  S.buildings.push({id:902,type:'barracks',realm:R(),progress:1,level:3,hp:100,x:-5.5,z:-4.5});navRevision++;
  const g=governance(),available=w=>!w.sleepState;g.policies.defence=false;
  S.time=12;const off=mayorStaffDefence(g,crowd,available);
  g.policies.defence=true;const needs=defenceStaffing(crowd),first=mayorStaffDefence(g,crowd,available),extra=mayorStaffDefence(g,crowd,available);
  const calmGuards=crowd.filter(w=>w.role==='Guard').length;
  S.events=[{id:901,realm:R(),kind:'raid',hp:100,x:-4,z:3}];
  const threat=defenceStaffing(crowd),respond=mayorStaffDefence(g,crowd,available),notAll=mayorStaffDefence(g,crowd,available);
  const temporary=spare.temporaryDefence&&spare.role==='Guard';
  S.events=[];const stoodDown=mayorStaffDefence(g,crowd,available);
  return {cap:jobCapacity('Guard'),off,base:needs.goal,first,extra,calmGuards,urgent:threat.goal,respond,notAll,temporary,stoodDown,spare:spare.role,manual:manual.role,wood:crowd[3].role,after:crowd.filter(w=>w.role==='Guard').length};
 });
 assert.ok(result.cap>2);
 assert.deepEqual({...result,cap:undefined},{cap:undefined,off:false,base:1,first:true,extra:false,calmGuards:1,urgent:2,respond:true,notAll:false,temporary:true,stoodDown:true,spare:'Idle',manual:'Idle',wood:'Woodcutter',after:1});
 assert.deepEqual(errors,[]);
});
