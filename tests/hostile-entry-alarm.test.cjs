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

test('Each Chapter IV raid actually recurs, then rings the distinct Town Hall arrival bell once', {timeout:60000},async t=>{
 const {p,check}=await launch(t,{width:1140,height:720});
 await p.evaluate(()=>{
  audioUpdateAt=Infinity;
  const original=AudioParam.prototype.setValueAtTime;window.townBellTones=0;
  AudioParam.prototype.setValueAtTime=function(value,time){if(value===467)window.townBellTones++;return original.call(this,value,time)};
  S.progression.chapter=3;S.progression.journal.firstRaid=true;S.growingTownThreat={version:1,firstRaidResolved:true,nextDay:500,cycle:0};
  S.day=24;S.time=10;
  const b={id:31,type:'barracks',realm:'Overworld',x:6,z:0,hp:100,progress:1,level:1,rotation:0};S.buildings.push(b);
  const w=S.workers[0];setRole(w,'Guard');w.workplaceId=b.id;
  if(!readyDefence())throw Error('Expected a staffed barracks');
  const g=hostileSchedule();g.ready=true;g.nextRaid=calendarNow();g.nextMob=Infinity;
  hostileTick();
  if(!scheduledRaidNotice()||hostileArrival())throw Error('Warning is not arrival');
  BlockshireAudio.updateScene({paused:false,...raidCueState()});
 });
 await p.mouse.click(20,20);
 await p.evaluate(()=>{BlockshireAudio.set('effects',true);BlockshireAudio.updateScene({paused:false})});
 const arrive=()=>p.evaluate(()=>{
  const notice=scheduledRaidNotice();if(!notice)throw Error('Expected scheduled notice');
  S.elapsed=notice.earliest+.1;hostileTick();renderHostileArrival();
  const id=hostileArrival()?.id;BlockshireAudio.updateScene({arrivalAlert:id,paused:false,...raidCueState()});
  return {id,due:hostileSchedule().nextRaid,now:calendarNow(),wave:S.events.length}
 });
 const first=await arrive();assert.ok(first.id&&first.due-first.now>=4&&first.wave>=1);
 await p.locator('#townHallAlarm').waitFor({state:'visible'});
 await p.waitForFunction(()=>window.townBellTones===3);
 await p.evaluate(()=>{BlockshireAudio.updateScene({arrivalAlert:hostileArrival().id,paused:false});renderHostileArrival()});
 assert.equal(await p.evaluate(()=>window.townBellTones),3);
 await p.evaluate(()=>{
  S.events=[];renderHostileArrival();if(!$('townHallAlarm').hidden)throw Error('Expected cleared active alarm');
  const g=hostileSchedule();S.day=Math.floor(g.nextRaid)+1;S.time=(g.nextRaid%1)*24+.001;
  hostileTick();if(!scheduledRaidNotice()||hostileArrival())throw Error('Expected a later warning with no live arrival');
 });
 await p.waitForTimeout(950);
 const second=await arrive();assert.notEqual(second.id,first.id);assert.ok(second.wave>=1);
 await p.waitForFunction(()=>window.townBellTones===6);
 await p.evaluate(()=>{BlockshireAudio.set('effects',false);S.events=[{id:999,realm:'Overworld',hp:10,kind:'raid',mobType:'zombie'}];BlockshireAudio.updateScene({arrivalAlert:hostileArrival().id,paused:false});renderHostileArrival()});
 assert.equal(await p.evaluate(()=>window.townBellTones),6);
 assert.match(await p.locator('#townHallAlarm').innerText(),/hostile mobs/i);
 check();
});
