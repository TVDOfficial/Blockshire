'use strict';
const test=require('node:test'), A=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const app=path.join(__dirname,'..'), fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','town-hall-supplies.json')));
let browser,server,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!type||!/^[\w.\-]+$/.test(file))return res.writeHead(404).end();
  try{const content=fs.readFileSync(path.join(app,file));res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(content)}catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
});
test.after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))});
async function boot(t,isMobile=false,overrides={}){
 const context=await browser.newContext({viewport:isMobile?{width:390,height:844}:{width:1280,height:800},isMobile,hasTouch:isMobile,serviceWorkers:'block'});
 t.after(()=>context.close());
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await context.addInitScript(({fixture,overrides})=>{
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...fixture,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[],events:[],incoming:null,arrivalDue:null,...overrides}));
 },{fixture,overrides});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{
   speed=0;closeModal();S.autoSkipNight=false;S.governance.preset='manual';
   for(let key of Object.keys(S.governance.policies))S.governance.policies[key]=false;
   S.progression.goals={profession:true,resources:true,cottage:true,settler:true,farm:true,territory:true,...S.progression.goals};
 });
 return {page,errors};
}

test('complete staffed Barracks gates the starter; the Guard actually gets a first kill and unlocks Chapter II',async t=>{
 const goals={...fixture.progression.goals};delete goals.defence;
 const {page,errors}=await boot(t,true,{kills:0,progression:{...fixture.progression,chapter:0,goals},hostileSchedule:{version:1,barracksAt:0,nextMob:0}});
 const gates=await page.evaluate(()=>{
   const guard=S.workers.find(w=>w.role==='Guard'), post=S.buildings.find(b=>b.type==='barracks');
   const none=[];
   post.progress=.9;
   none.push([!!hostileTick(),S.events.length]);
   post.progress=1;guard.role='Idle';none.push([!!hostileTick(),S.events.length]);
   const assigned=setRole(guard,'Guard');guard.regionalDuty=1;none.push([!!hostileTick(),S.events.length]);delete guard.regionalDuty;
   S.time=9;
   const ready=!!hostileTick(), delay=hostileSchedule().nextMob-calendarNow();
   S.time+=delay*24+.01;
   hostileTick();
   return {none,assigned,ready,delay,events:S.events.map(e=>[e.encounter,e.mobType,e.hp])};
 });
 A.deepEqual(gates.none,[[false,0],[false,0],[false,0]]);
 A.equal(gates.assigned,true);A.equal(gates.ready,true);A.ok(gates.delay>0 && gates.delay<.25);
 A.deepEqual(gates.events,[['starter','zombie',20]]);
 await page.evaluate(()=>{speed=3});
 await page.waitForFunction(()=>S.kills===1&&S.progression.goals.defence&&S.progression.chapter===1,undefined,{timeout:30000});
 const check=await page.evaluate(()=>({losses:S.replacementQueue?.length||0,stillActive:S.events.length,known:S.log.some(l=>l==='A zombie was defeated.')}));
 A.deepEqual(check,{losses:0,stillActive:0,known:true});A.deepEqual(errors,[]);
});

test('quiet village only gets one scheduled zombie, and it withdraws when its last active Guard is lost',async t=>{
 const {page,errors}=await boot(t);
 const out=await page.evaluate(()=>{
   S.time=6;
   const guard=hostileTick(), schedule=hostileSchedule(), delay=schedule.nextMob-calendarNow();
   schedule.nextMob=calendarNow()-.01;
   hostileTick();hostileTick();
   const events=S.events.map(e=>[e.encounter,e.mobType]);
   const next=schedule.nextMob-calendarNow();
   guard.role='Idle';delete guard.workplaceId;
   eventTick(.05,hostileTick());
   return {events,delay,next,remaining:S.events.length,withdrawal:S.log[0]};
 });
 A.deepEqual(out.events,[['wanderer','zombie']]);
 A.ok(out.delay>=1.79&&out.next>=1.79&&out.next<=3.21);
 A.equal(out.remaining,0);A.match(out.withdrawal,/withdrew/);A.deepEqual(errors,[]);
});

for(const noCottage of [false,true])test('a fatal zombie hit queues a persistent new adult, '+(noCottage?'using camp if all homes are taken':'preferring the previous empty cottage'),async t=>{
 const {page,errors}=await boot(t);
 const loss=await page.evaluate(async ({noCottage})=>{
   S.time=8;
   const guard=S.workers.find(w=>w.role==='Guard'), victim=S.workers.find(w=>w.role==='Farmer');
   const vacant=victim.homeId||S.buildings.find(b=>b.type==='house').id;
   victim.homeId=vacant;
   for(const w of S.workers)if(w!==victim&&w.homeId===vacant)w.homeId=null;
   if(noCottage)for(const b of S.buildings.filter(b=>b.type==='house'&&b.id!==vacant))b.hp=0;
   if(noCottage)S.workers.find(w=>w.role==='Woodcutter').homeId=vacant;
   const coords=[];
   for(let x=-5;x<=5;x+=.5)for(let z=-12;z<8;z+=.5)if(walkable(x,z)&&walkable(x+1,z)&&segmentClear(x,z,x+1,z,true))coords.push({x,z});
   const hit=coords[0];
   for(const w of S.workers)if(w!==victim)Object.assign(w,coords[coords.length-1]);
   Object.assign(victim,{x:hit.x+1,z:hit.z,hp:6,sleepState:null,boatTrip:null});
   S.events.push({id:S.seq++,kind:'raid',encounter:'wanderer',mobType:'zombie',realm:'Overworld',x:hit.x,z:hit.z,origin:hit,age:0,timer:0,hp:27});
   eventTick(.05,guard);
   const ages=[...S.workers];
   const role=ages.some(w=>w.id===victim.id)?'still alive':'lost';
   const q=S.replacementQueue?.[0];
   if(q){ S.time+=.01;immigrationTick(.04);saveGame(true) }
   const disk=JSON.parse(localStorage.getItem(KEY));
   const rules=saveTransferOptions().rules; const imported=await BlockshireSaveCode.decode(await BlockshireSaveCode.encode(disk,rules),rules);
   return {role,q,delay:q?.due-calendarNow(),beforeDue:S.incoming?.replaces??null,queueOnDisk:disk.replacementQueue, importedQueue:JSON.parse(imported.raw).replacementQueue,ids:ages.map(w=>w.id),width:vacant};
 },{noCottage});
 A.equal(loss.role,'lost');A.equal(loss.q.role,'Farmer');A.ok(loss.delay>1.99&&loss.delay<=2);
 A.equal(loss.beforeDue,null);A.deepEqual(loss.queueOnDisk,[loss.q]);A.deepEqual(loss.importedQueue,[loss.q]);
 await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 const start=await page.evaluate(()=>{
   speed=0;closeModal();S.governance.preset='manual'; for(const k of Object.keys(S.governance.policies))S.governance.policies[k]=false;
   S.autoSkipNight=false;Object.assign(councilState(),{nextDay:100,pending:null});const q=S.replacementQueue[0]; S.day=Math.floor(q.due)+1;S.time=(q.due%1)*24+.05;
   // Schedule no other combat in this focused progression fixture.
   Object.assign(hostileSchedule(),{ready:true,nextMob:calendarNow()+4,nextRaid:calendarNow()+8});
   S.incoming=null;S.arrivalRetry=0;immigrationTick(.04);speed=5;
   return {old:q.id, new:S.incoming?.id,due:S.incoming?.replaces,home:S.incoming?.destination};
 });
 A.equal(start.old,loss.q.id);A.equal(start.due,start.old);A.ok(start.new>Math.max(loss.q.id,...loss.ids));
 A.equal(start.home,noCottage?null:loss.width);
 try{await page.waitForFunction(id=>S.workers.some(w=>w.id===id),start.new,{timeout:13500})}
 catch(e){console.log('settler debug',await page.evaluate(()=>({speed,elapsed:S.elapsed,visible:!document.hidden,dialog:document.querySelector('#modal')?.textContent.slice(0,100),allowed:simulationAllowed(),incoming:S.incoming, queue:S.replacementQueue, routes:routeMetrics, log:S.log})));throw e}
 const finished=await page.evaluate(id=>{const w=S.workers.find(w=>w.id===id);return {id:w.id,name:w.name,age:w.ageStage,role:w.role,home:w.homeId,queue:S.replacementQueue.length}},start.new);
 A.equal(finished.age,'adult');A.equal(finished.role,'Farmer');A.equal(finished.home,noCottage?null:loss.width);
 A.equal(finished.queue,0);A.notEqual(finished.name,loss.q.name);A.deepEqual(errors,[]);
});

test('the last population slot is held for the queued replacement, not consumed by an ordinary arrival or birth',async t=>{
 const {page,errors}=await boot(t);
 const out=await page.evaluate(()=>{
  const cap=populationCap(), home=S.buildings.find(b=>b.type==='house');
  home.level=3;const [a,b]=S.workers;initFamily(a);initFamily(b);
  for(const w of S.workers)if(w!==a&&w!==b&&w.homeId===home.id)w.homeId=null;
  a.homeId=b.homeId=home.id;a.partnerId=b.id;b.partnerId=a.id;
  a.children=[];b.children=[];a.nextBaby=b.nextBaby=calendarNow()-.01;
  S.r.food=1000;
  while(S.workers.length<cap-1){const w=newWorker(nextPersonId()-1,'Overworld');w.role='Builder';S.workers.push(w)}
  const old=nextPersonId();
  S.replacementQueue=[{id:old,realm:'Overworld',home:home.id,role:'Farmer',name:'Elara',due:calendarNow()+2}];
  const free=vacantHouses()[0];
  S.incoming={...newWorker(old,R()),destination:free?.id,kind:'immigrant'};
  immigrationTick(.05);
  const incoming=!!S.incoming;
  familyTick();const reserved=S.workers.length;
  S.replacementQueue=[];familyTick();const released=S.workers.length;
  return {cap,incoming,reserved,released};
 });
 A.equal(out.incoming,false);A.equal(out.reserved,out.cap-1);A.equal(out.released,out.cap);A.deepEqual(errors,[]);
});
