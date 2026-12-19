'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg|webp)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,f)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t,{mobile=false,width=mobile?844:520,height=mobile?390:350}={}){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 const errors=[],external=[];
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false,time:9,seq:100,realm:'Overworld',realmGovernment:{rank:1}});
   Object.assign(seed.r,{wood:42,stone:20,food:30,gold:20});
   Object.assign(seed.progression,{chapter:1,tutorialDismissed:true});
   seed.owned.Overworld=['0,0'];
   seed.buildings=[{id:11,type:'civic',realm:'Overworld',x:0,z:-5,progress:1,hp:100,level:1,rotation:0}];
   const make=(id,name,role,x,z)=>({...seed.workers[0],id,name,role,primaryRole:role,x,z,homeId:null,phase:'seek',carry:null,autoBuild:false,previous:null,walkDistance:0,ageStage:'adult',parents:[],children:[],partnerId:null,sleepState:null});
   seed.workers=[make(1,'Ada','Woodcutter',2,0),make(2,'Arthur','Forager',-2,0)];
   for(let x=-22;x<=22;x++)for(let z=-4;z<=5;z++){
    seed.cleared['Overworld:'+x+','+z]=true;
    seed.terrainEdits??={};seed.terrainEdits['Overworld:'+x+','+z]=0;
   }
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
 const ready=()=>p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await ready();
 await p.evaluate(()=>{speed=0;closeModal()});
 const check=()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[])};
 return {p,check};
}

test('A Forager backup wakes for a real fire, keeps Well assignment and delivers the same cargo after', {timeout:60000},async t=>{
 const {p,check}=await launch(t,{width:1140,height:720});
 const result=await p.evaluate(async()=>{
  const w=S.workers[0],well={id:82,type:'well',x:5,z:0,realm:R(),progress:1,hp:100,level:1,rotation:0},house={id:83,type:'house',x:8,z:0,realm:R(),progress:1,hp:100,level:1,rotation:2,fire:0};
  S.buildings.push(well,house);navRevision++;S.time=11;
  setRole(w,'Firefighter');w.workplaceId=well.id;w.backupManual=true;w.backupRole='Forager';
  const node=makeNodes(R()).find(n=>n.type==='food'&&own(n.x,n.z));
  if(node){delete S.cleared[node.id];delete S.depleted[node.id];navRevision++}
  for(let i=0;i<280&&!w.backupActive;i++){S.elapsed+=.1;workerTick(w,.1);if(i%5===0)await new Promise(r=>setTimeout(r,5))}
  const started=[w.role,w.primaryRole,w.primaryWorkplaceId];
  w.x=4;w.z=2;clearWorkerRoute(w);w.carry={food:5};w.phase='return';w.sleepState='camp';S.time=23;house.fire=.5;
  let answered=false,unchanged=true,after=0;
  for(let i=0;i<280&&house.fire>0;i++){
   S.elapsed+=.1;workerTick(w,.1);answered||=!w.sleepState&&/fire/i.test(w.waitReason||'');
   unchanged&&=w.carry?.food===5&&w.primaryWorkplaceId===well.id&&w.backupRole==='Forager';
   if(i%5===0)await new Promise(r=>setTimeout(r,5));
  }
  S.time=11;
  for(let i=0;i<280&&w.carry;i++){S.elapsed+=.1;workerTick(w,.1);if(i%5===0)await new Promise(r=>setTimeout(r,5))}
  return {started,answered,unchanged,extinguished:house.fire===0,role:w.role,delivery:!w.carry&&w.lastDeliveryAt>0,why:w.waitReason};
 });
 assert.deepEqual(result.started,['Forager','Firefighter',82],JSON.stringify(result));
 assert.ok(result.answered&&result.unchanged&&result.extinguished&&result.delivery,JSON.stringify(result));
 assert.equal(result.role,'Forager');
 check();
});

test('The audible bell queues once per incident and waits for unlock, mute, pause and visibility', {timeout:45000},async t=>{
 const {p,check}=await launch(t,{width:1140,height:720});
 await p.evaluate(()=>{
  audioUpdateAt=Infinity; // Drive the scene clock explicitly, leaving real Web Audio in place.
  const unpatched=AudioParam.prototype.setValueAtTime;window.fireTones=0;
  AudioParam.prototype.setValueAtTime=function(value,time){if(value===988)window.fireTones++;return unpatched.call(this,value,time)};
  const b={id:83,type:'house',x:8,z:0,realm:R(),progress:1,hp:100,level:1,rotation:2,fire:.5};
  S.buildings.push(b);BlockshireAudio.updateScene({fireAlerts:fireCueState(),paused:true});
 });
 assert.deepEqual(await p.evaluate(()=>BlockshireAudio.fireStatus),{pending:1,playing:0});
 await p.mouse.click(20,20);
 await p.evaluate(()=>{BlockshireAudio.set('effects',true);BlockshireAudio.updateScene({paused:false})});
 await p.waitForFunction(()=>BlockshireAudio.state==='running'&&BlockshireAudio.fireStatus.playing===1);
 await p.evaluate(()=>BlockshireAudio.updateScene({fireAlerts:fireCueState()}));
 await p.waitForTimeout(1000);
 assert.equal(await p.evaluate(()=>window.fireTones),3);
 await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===83);
  BlockshireAudio.set('effects',false);
  b.fire=0;BlockshireAudio.updateScene({fireAlerts:fireCueState()});
  b.fire=.3;BlockshireAudio.updateScene({fireAlerts:fireCueState()});
  Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));
  BlockshireAudio.set('effects',true);
 });
 assert.deepEqual(await p.evaluate(()=>BlockshireAudio.fireStatus),{pending:1,playing:0});
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
 await p.waitForFunction(()=>BlockshireAudio.fireStatus.playing===1);
 assert.equal(await p.evaluate(()=>window.fireTones),6);
 check();
});
