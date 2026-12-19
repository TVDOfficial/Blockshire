'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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
test('Iron golems respect population, a persisted cooldown and the global cap, and are readable in Defence', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(async()=>{
  const p=townLocal(0,2.6),roster=[];
  for(let i=0;i<45;i++){let w=newWorker(i+80);Object.assign(w,p,{id:i+80,name:'Resident '+i,realm:R(),hp:100,role:'Idle',primaryRole:'Idle'});roster.push(w)}
  S.workers=roster.slice(0,14);S.day=10;S.events=[];S.golems=[];delete S.golemNextDay;S.seq=400;
  const tooSmall=golemCalendarTick()===false&&!S.golemNextDay;
  S.workers=roster.slice(0,15);golemCalendarTick();
  const firstDelta=S.golemNextDay-S.day,schedule=S.golemNextDay;
  S.day=schedule-1;const early=golemCalendarTick()===false;
  S.day=schedule;const first=golemCalendarTick();
  const onlyOne=ironGolems().length,newDelta=S.golemNextDay-S.day,again=golemCalendarTick()===false;
  S.workers=roster;
  for(let i=0;i<4;i++){S.day=S.golemNextDay;golemCalendarTick()}
  const cap=ironGolems().length,ok=ironGolems().every(g=>own(g.x,g.z)&&walkable(g.x,g.z)&&!wet(g.x,g.z)&&!g.sleepState&&g.realm==='Overworld');
  const firstGolem=ironGolems()[0],mesh=batches(()=>ironGolemModel(firstGolem)).length;
  const oldFood=dailyFoodNeeded();const oldWorkers=S.workers.length;
  const rules={buildings:new Set(Object.keys(specs)),roles:new Set(roles)};
  const decoded=await BlockshireSaveCode.decode(await BlockshireSaveCode.encode(S,rules),rules),world=JSON.parse(decoded.raw);
  S.golems=[...S.golems,{...firstGolem},{...firstGolem,id:700,realm:'Nether'}];migrateIronGolems();
  const dedup=S.golems.length;
  const playerNeeds={food:dailyFoodNeeded(),people:S.workers.length};
  openMilitary();return {tooSmall,firstDelta,early,first,onlyOne,newDelta,again,cap,ok,mesh,oldFood,oldWorkers,dedup,playerNeeds,saved:world.golems.length,persisted:world.golemNextDay===S.golemNextDay};
 });
 assert.ok(result.tooSmall&&result.early&&result.first&&result.again&&result.ok&&result.persisted,JSON.stringify(result));
 assert.ok(result.firstDelta>=5&&result.firstDelta<=15&&result.newDelta>=5&&result.newDelta<=15);
 assert.equal(result.onlyOne,1);assert.equal(result.cap,3);assert.equal(result.saved,3);assert.equal(result.dedup,3);
 assert.ok(result.mesh>100);assert.deepEqual(result.playerNeeds,{food:result.oldFood,people:result.oldWorkers});
 await p.getByRole('heading',{name:'Defence',exact:true}).waitFor();
 await p.getByText(/one friendly Iron golem per 15 living residents/).waitFor();
 await p.getByText(/5–15 in-game days/).waitFor();
 await p.getByText(/Nearby attackers prefer a golem they can reach/).waitFor();
 assert.deepEqual(errors,[]);
});

test('Reachable nearby golems intercept attackers and defend without chasing across realms', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.time=11;const c=townPosition();
  const p=golemGroundPoint({...c,id:0},0,[]);
  if(!p)throw Error('No safe defender fixture');
  const q=[{x:p.x+.95,z:p.z},{x:p.x-.95,z:p.z},{x:p.x,z:p.z+.95},{x:p.x,z:p.z-.95}].find(q=>walkable(q.x,q.z)&&segmentClear(q.x,q.z,p.x,p.z,true));
  if(!q)throw Error('No adjacent attacker fixture');
  const g={...p,id:410,realm:'Overworld',settlementId:0,hp:180,timer:0,patrolIndex:0};
  Object.assign(S.workers[0],q,{hp:100});S.golems=[g];
  const e={...q,id:411,realm:'Overworld',kind:'raid',hp:30,maxhp:30,age:1,timer:0};
  S.events=[e];
  const chose=golemForAttacker(e)===g;
  const starter={...e,id:501,encounter:'starter'};S.events=[starter];golemTick(.05);
  const starterUntouched=golemForAttacker(starter)===null&&starter.hp===30;S.events=[e];
  const farRejected=golemForAttacker({...e,x:e.x+10})===null;
  const foreignRejected=golemForAttacker({...e,realm:'Nether'})===null;
  const old=segmentClear;let blockedRejected;
  try{segmentClear=()=>false;blockedRejected=golemForAttacker(e)===null}finally{segmentClear=old}
  attackNearbyGolem(e,.05);const damagedGolem=g.hp;const safeResident=S.workers[0].hp;
  golemTick(.05);const afterOne=e.hp;
  g.timer=0;golemTick(.05);const defeated=e.hp<=0;
  const freshGuardCount=jobStaff('Guard').length;
  selected={kind:'golem',id:g.id};revealInspector();renderUI();
  return {starterUntouched,chose,farRejected,foreignRejected,blockedRejected,damagedGolem,safeResident,afterOne,defeated,freshGuardCount,bounds:!!selectionBounds()};
 });
 assert.ok(result.starterUntouched&&result.chose&&result.farRejected&&result.foreignRejected&&result.blockedRejected&&result.defeated&&result.bounds,JSON.stringify(result));
 assert.equal(result.safeResident,100);assert.equal(result.damagedGolem,172);assert.equal(result.afterOne,9);assert.equal(result.freshGuardCount,0);
 await p.locator('#selection').getByText('Iron golem',{exact:true}).waitFor();
 await p.locator('#selection').getByText(/Golems never sleep/).waitFor();
 assert.deepEqual(errors,[]);
});

test('Chapter III intro raiders target a reachable golem but still retreat and resolve on time', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.time=22;
  const c=townPosition(),p=golemGroundPoint({...c,id:0},0,[]);
  if(!p)throw Error('No safe defender fixture');
  const q=[{x:p.x+.95,z:p.z},{x:p.x-.95,z:p.z},{x:p.x,z:p.z+.95},{x:p.x,z:p.z-.95}].find(q=>walkable(q.x,q.z)&&segmentClear(q.x,q.z,p.x,p.z,true));
  if(!q)throw Error('No adjacent attacker fixture');
  const g={...p,id:410,realm:'Overworld',settlementId:0,hp:180,timer:0,patrolIndex:0};
  const raider={...q,id:411,realm:'Overworld',kind:'raid',introHazard:'griefers',hp:30,maxhp:30,age:1,timer:0};
  S.golems=[g];S.events=[raider];S.growingTownThreat={firstRaidActive:[raider.id]};
  eventTick(.05,null);
  const targeted=raider.golemTargetId===g.id&&g.hp<180&&!S.growingTownThreat.firstRaidResolved;
  raider.age=42;
  eventTick(.05,null);
  return {targeted,retreated:!S.events.includes(raider),resolved:!!S.growingTownThreat.firstRaidResolved};
 });
 assert.deepEqual(result,{targeted:true,retreated:true,resolved:true});
 assert.deepEqual(errors,[]);
});

test('Archers use local day and night shifts, rest off-station, and wake only for credible threats', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const a=S.workers[0],town=townPosition(),suitable=golemGroundPoint({...town,id:0},0,[]);
  if(!suitable)throw Error('No dry tower fixture');
  const tower={...suitable,id:410,type:'tower',realm:'Overworld',progress:1,hp:100,level:2,fire:0,rotation:0};
  S.buildings.push(tower);++navRevision;
  const post=buildingEntrance(tower,.8);
  Object.assign(a,post,{role:'Archer',primaryRole:'Archer',workplaceId:tower.id,station:tower.id,timer:0,phase:'seek'});
  S.events=[];S.r.arrows=20;S.time=10;
  const soloDay=archerShift(a)==='Day'&&archerDuty(a)==='patrol'&&archerPostStatus(tower).includes('On station');
  // Leaving the platform is a real climb down the ladder, so rest starts once the archer is on the ground.
  const climbDown=w=>{let ticks=0;while((w.perch||w.station!=null)&&ticks<400){const h=perchHeight(w);workerTick(w,.05);ticks++;if(h!==null&&w.perch&&Math.abs(w.perch.h-h)>.11)throw Error('Archer skipped part of the ladder')}return ticks};
  S.time=22;const descent=climbDown(a);workerTick(a,.1);
  const soloNight=descent>40&&!!a.sleepState&&a.station==null&&sleepReadiness().sleepers.includes(a)&&S.r.arrows===20&&archerPostStatus(tower).includes('Resting off duty');
  S.events=[{id:411,x:a.x+30,z:a.z,realm:'Overworld',kind:'raid',hp:30,timer:0}];workerTick(a,.05);
  const ignoredDistant=!!a.sleepState&&a.station==null&&S.r.arrows===20;
  S.events=[{id:412,x:a.x+.8,z:a.z,realm:'Overworld',kind:'raid',hp:30,timer:0}];workerTick(a,.05);
  const wakes=!a.sleepState&&archerDuty(a)==='alert'&&a.defenceTarget===412;
  S.events=[];S.r.arrows=20;workerTick(a,.1);
  const returnsToRest=!!a.sleepState&&a.station==null&&S.r.arrows===20;
  const b=newWorker(420);
  Object.assign(b,post,{id:420,name:'Night archer',realm:'Overworld',role:'Archer',primaryRole:'Archer',workplaceId:tower.id,station:tower.id,timer:0,phase:'seek'});
  S.workers.push(b);
  const alternating=archerShift(a)==='Day'&&archerShift(b)==='Night'&&archerDuty(b)==='patrol'&&sleepReadiness().archers.includes(b)&&!sleepReadiness().sleepers.includes(b);
  const q=newWorker(421),other={...tower,id:422,x:tower.x+30,z:tower.z,level:1},outpost={...other,id:423,x:other.x+8,type:'outpost'};
  Object.assign(q,other,{id:421,name:'Outpost archer',role:'Archer',primaryRole:'Archer',workplaceId:other.id,phase:'seek'});
  S.buildings.push(other,outpost);S.workers.push(q);
  const isolated=archerShift(q)==='Day'&&archerDuty(q)==='rest';
  b.regionalDuty='scout';const absent=archerShift(a)==='Day'&&!sleepReadiness().archers.includes(b);delete b.regionalDuty;
  S.time=8;climbDown(b);workerTick(b,.05);
  const morningRest=archerDuty(b)==='rest'&&!!b.sleepState&&b.station==null;
  S.time=13;workerTick(b,.05);
  const afternoonOff=archerDuty(b)==='off'&&!b.sleepState&&b.station==null;
  S.time=22;Object.assign(b,post,{station:tower.id});selected={kind:'building',id:tower.id};revealInspector();renderUI();
  return {soloDay,soloNight,ignoredDistant,wakes,returnsToRest,alternating,isolated,absent,morningRest,afternoonOff};
 });
 assert.deepEqual(result,{soloDay:true,soloNight:true,ignoredDistant:true,wakes:true,returnsToRest:true,alternating:true,isolated:true,absent:true,morningRest:true,afternoonOff:true});
 await p.locator('#selection').getByText('Archer watch',{exact:true}).waitFor();
 await p.locator('#selection').getByText(/Night archer · Night watch · On station/).waitFor();
 assert.deepEqual(errors,[]);
});

test('Defence and diagnostics explain the exact settlement cap, cooldown, failed site, arrival and withdrawal', {timeout:75000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.day=10;S.events=[];S.golems=[];delete S.golemReview;delete S.golemNextDay;
  const town=townPosition(),outpost={id:490,type:'outpost',realm:'Overworld',x:town.x+34,z:town.z,hp:100,level:1,progress:1,fire:0};
  S.buildings.push(outpost);navRevision++;kingdomState().settlements[490]={name:'Oakford'};
  const worker=(i,where,realm='Overworld')=>Object.assign(newWorker(i),where,{id:500+i,realm,hp:100,role:'Idle',primaryRole:'Idle',ageStage:'adult'});
  const local=Array.from({length:15},(_,i)=>worker(i,town)),far=Array.from({length:4},(_,i)=>worker(30+i,outpost)),foreign=Array.from({length:5},(_,i)=>worker(60+i,outpost,'Nether'));
  S.workers=[...local.slice(0,14),...far,...foreign];S.seq=650;
  for(let i=0;i<5;i++)golemCalendarTick();
  const below=golemDiagnostics(),initialLogs=below.recent.length;
  S.workers.push(local[14]);golemCalendarTick();
  const waiting=golemDiagnostics(),planned=S.golemNextDay;
  const eligibleLogs=waiting.recent.filter(e=>e.code==='eligible').length;
  S.day=planned-1;golemCalendarTick();
  const before=golemDiagnostics().settlements[0].nextAttempt;
  const actualPoint=golemGroundPoint;
  try{golemGroundPoint=()=>null;S.day=planned;golemCalendarTick()}finally{golemGroundPoint=actualPoint}
  const failed=golemDiagnostics(),failedDay=failed.settlements[0].last?.day,next=failed.settlements[0].nextAttempt;
  for(let i=0;i<6;i++)golemCalendarTick();
  const failedCount=golemDiagnostics().recent.filter(e=>e.code==='noGround').length;
  S.day=next;golemCalendarTick();const success=golemDiagnostics();
  S.workers=S.workers.filter(w=>w!==local[14]);S.day++;golemCalendarTick();
  const report=diagnosticReport(),removed=report.golems;
  openMilitary();
  return {initialLogs,initial:below.settlements.map(x=>[x.residents,x.permitted,x.active,x.status,x.nextAttempt]),eligibleLogs,planned,before,failedDay,next,failedCount,reason:failed.settlements[0].last?.reason,success:[success.active,success.settlements[0].status,success.settlements[0].last?.code,success.golems[0]?.realm],removed:[removed.active,removed.settlements[0].status,removed.settlements[0].last?.code],diagnostic:report.logs.filter(x=>x.category==='golem').map(x=>x.data.code),audio:'audio' in report}
 });
 assert.equal(result.initialLogs,0);
 assert.deepEqual(result.initial,[[14,0,0,'belowPopulation',null],[4,0,0,'belowPopulation',null]]);
 assert.equal(result.eligibleLogs,1);assert.equal(result.planned,result.before);assert.equal(result.failedDay,result.planned);
 assert.ok(result.next-result.failedDay>=5&&result.next-result.failedDay<=15);
 assert.equal(result.failedCount,1);assert.match(result.reason,/No safe, dry, claimed space/);
 assert.deepEqual(result.success,[1,'localFull','arrived','Overworld']);
 assert.deepEqual(result.removed,[0,'belowPopulation','withdrew']);
 assert.deepEqual(result.diagnostic,['eligible','noGround','arrived','withdrew','belowPopulation']);
 assert.equal(result.audio,true);
 await p.locator('.golem-settlement').getByText('Blockshire',{exact:true}).waitFor();
 await p.getByText(/14 living Overworld residents · 0 \/ 0 permitted golems/).waitFor();
 await p.getByText(/Last change.*golem withdrew/i).waitFor();
 await p.locator('.golem-settlement').getByText('Oakford',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
});

test('The Day 35 dawn arrival announces once; the rendered golem is clickable with live health',{timeout:80000},async t=>{
 const {p,errors}=await launch(t);
 const points=await p.evaluate(()=>{
  S.day=35;S.time=5.95;S.golemNextDay=35;S.events=[];S.golems=[];
  const t=townPosition();S.workers=Array.from({length:15},(_,i)=>({...newWorker(i+400),...t,id:i+400,role:'Idle',primaryRole:'Idle'}));S.seq=460;
  const before=localIronGolems().length;advanceClock(1);
  const g=localIronGolems()[0];if(!g)throw Error('Dawn failed to spawn');
  $('toast').hidden=true;closeModal();window.gameHUD?.hidePanels();renderGolemArrivalNotice();
  const text=$('toast').textContent,after=localIronGolems().length;golemCalendarTick();renderGolemArrivalNotice();
  const announced=JSON.parse(localStorage.getItem('blockshire-save-v2')).golemArrivalNotices;
  g.hp=73.2;g.waitReason='Resting on watch';g.patrolRestUntil=S.elapsed+10;
  target=[g.x,guardGround(g.x,g.z)+1.40,g.z];az=-.7;el=.60;distance=11;
  objectsDirty=true;dynamicGeometry(performance.now());
  const r=canvas.getBoundingClientRect(),q=projectionOverlay(r.width,r.height)([g.x,guardGround(g.x,g.z)+1.60,g.z]);
  const x=r.left+q[0],y=r.top+q[1],pick=pickWorld(x,y);
  const saved=buildingPickGeometry,ray=screenRay(x,y),d=pick?.d-2;
  const cross=ray.eye.map((o,i)=>o+ray.dir[i]*d);
  if(pick?.kind==='golem'){
   const mesh=batches(()=>cube(cross[0],cross[1]-1,cross[2],1,2,1,'#626a65'));
   buildingPickGeometry={world:S,realm:R(),mesh,ranges:[{start:0,end:mesh.length,id:199,kind:'building'}]};
  }
  const obscured=pickWorld(x,y)?.kind;
  buildingPickGeometry=saved;
  return {before,after,text,announced,hit:pick?.kind,obscured,x,y};
 });
 assert.deepEqual([points.before,points.after,points.hit,points.obscured],[0,1,'golem','building']);
 assert.match(points.text,/Iron Golem arrived · Now protecting/);assert.deepEqual(points.announced,[]);
 await p.mouse.click(points.x,points.y);
 const inspector=p.locator('#selection');
 await inspector.getByText('Iron golem',{exact:true}).waitFor();
 await inspector.getByText(/Resting on watch · 74 \/ 180 HP/).waitFor();
 assert.equal(await inspector.getByRole('meter',{name:'Iron golem health'}).getAttribute('aria-valuenow'),'74');
 await inspector.getByRole('switch',{name:'Automatic maintenance'}).click();
 await inspector.getByText('Automatic maintenance is off.').waitFor();
 const same=await p.evaluate(()=>{const g=localIronGolems()[0];$('toast').hidden=true;$('toast').textContent='';renderGolemArrivalNotice();return [g.careAllowed,S.golemArrivalNotices.length,$('toast').hidden]});
 assert.deepEqual(same,[false,0,true]);assert.deepEqual(errors,[]);
});

test('A single Forager completes phased maintenance for proportional food, without breach of the reserve or payment on abort',{timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(async()=>{
  const t=townPosition();S.day=35;S.time=12;S.events=[];S.roads=[];S.buildings=[];navRevision++;
  const here=golemGroundPoint({...t,id:0},0,[]),other=golemGroundPoint({...t,id:0},7,[here]);
  if(!here||!other)throw Error('Cannot arrange dry fixture golems');
  const g={...here,id:930,settlementId:0,realm:R(),hp:1.8,patrolRestUntil:S.elapsed+12},z={...other,id:931,settlementId:0,realm:R(),hp:120,patrolRestUntil:S.elapsed+12};
  const w={...newWorker(930),...t,role:'Forager',primaryRole:'Forager'},busy={...newWorker(931),...t,role:'Forager',primaryRole:'Forager',phase:'return',carry:{food:5}},spare={...newWorker(932),...t,role:'Forager',primaryRole:'Forager'},disabled={...newWorker(933),...t,role:'Forager',primaryRole:'Forager',mayorBackup:false};
  S.workers=[w,busy,spare,disabled];S.golems=[g,z];
  const reserve=golemCareReserve();S.r.food=reserve;
  golemCareReview();const reserveBlocked=!golemCareState().probe&&!golemCareState().job;S.r.food=reserve+120;let initial=S.r.food;
  const cycle=async(who,until)=>{for(let i=0;i<1500&&!until();i++){
   S.elapsed+=.14;golemCareReview();
   if(who)golemCareWorkerTick(who,.14);
   if(i%5===0)await new Promise(r=>setTimeout(r,10))
  }};
  await cycle(null,()=>golemCareState().job);
  const one=golemCareState().job,winner=one?.w;
  const accepted=Boolean(one?.g===g&&[w,spare].includes(winner));if(!accepted)throw Error('No reachable approved Forager');
  const noDouble=golemCareWorkerTick(winner===w?spare:w,.1)===false&&!golemCareWorkerTick(busy,.1)&&busy.carry.food===5;
  await cycle(winner,()=>golemCareState().job?.stage==='deliver');
  const freePickup=S.r.food===initial&&g.hp===1.8;
  S.events=[{realm:'Overworld',hp:5}];golemCareReview();
  const abort=!golemCareState().job&&S.r.food===initial&&g.hp===1.8;
  S.events=[];z.careAllowed=false;
  const receipts=[];for(let k=0;k<13&&g.hp<180;k++){
   // Advance to the next permitted stop without simulating the unrelated daily food bill.
   S.elapsed=Math.max(S.elapsed,g.careNextAt||0);g.patrolRestUntil=S.elapsed+90;
   await cycle(null,()=>golemCareState().job);
   const job=golemCareState().job;
   if(!job)break;
   const before=S.r.food;
   await cycle(job.w,()=>!golemCareState().job);
   receipts.push(before-S.r.food);
  }
  return {one:accepted,noDouble,reserveBlocked,freePickup,abort,receipts,cost:initial-S.r.food,hp:g.hp,untreated:z.hp,remaining:S.r.food,reserve,loaded:busy.carry.food};
 });
 assert.ok(result.one&&result.noDouble&&result.reserveBlocked&&result.freePickup&&result.abort,JSON.stringify(result));
 assert.deepEqual(result.receipts,[8,8,8,8,8,8,8,8,8,8,8,8,3]);
 assert.equal(result.cost,99);assert.equal(result.hp,180);assert.equal(result.untreated,120);assert.ok(result.remaining>=result.reserve);assert.equal(result.loaded,5);
 assert.deepEqual(errors,[]);
});

test('A golem and a patrol guard stay still between checkpoints but respond to nearby danger',{timeout:60000},async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(()=>{
  S.time=12;S.events=[];const t=townPosition(),spot=golemGroundPoint({...t,id:0},0,[]);
  const g={...spot,id:950,realm:R(),settlementId:0,hp:180,timer:0,patrolIndex:1,patrolRestUntil:S.elapsed+5};
  const w={...newWorker(950),...spot,role:'Guard',primaryRole:'Guard',patrol:2,patrolRestUntil:S.elapsed+4};
  S.workers=[w];S.golems=[g];S.patrol=[];
  golemTick(.1);workerTick(w,.1);
  const rest=[g.waitReason,w.waitReason],still=dist2(g,spot)===0&&dist2(w,spot)===0;
  const hit=[{x:g.x+.9,z:g.z},{x:g.x-.9,z:g.z},{x:g.x,z:g.z+.9},{x:g.x,z:g.z-.9}].find(p=>walkable(p.x,p.z)&&segmentClear(g.x,g.z,p.x,p.z));
  if(!hit)throw Error('No combat spot');
  const e={...hit,id:951,realm:R(),kind:'raid',hp:100,timer:10};
  S.events=[e];golemTick(.1);workerTick(w,.1);
  return {rest,still,idG:g.defenceTarget,idW:w.defenceTarget,health:e.hp,gRest:g.patrolRestUntil||0,wRest:w.patrolRestUntil||0}
 });
 assert.match(r.rest[0],/Resting/);assert.match(r.rest[1],/Resting/);assert.ok(r.still&&r.health<90);assert.deepEqual([r.idG,r.idW,r.gRest,r.wRest],[951,951,0,0]);assert.deepEqual(errors,[]);
});

test('A storage-blocked reserve Forager never doubles as a Golem caregiver, and only an actual threat interrupts care',{timeout:55000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.time=13;S.events=[];S.roads=[];S.buildings=[];S.elapsed+=40;navRevision++;
  let post=null,door=null;
  for(let x=-7;x<=7&&!post;x++)for(let z=-7;z<=7&&!post;z++){
   if(dist2({x,z},townPosition())<4)continue;
   const b={id:971,type:'barracks',x,z,realm:R(),hp:100,progress:1,level:1,rotation:0},pt=buildingEntrance(b,.8);
   if(!walkable(pt.x,pt.z)||wet(x,z))continue;
   S.buildings.push(b);navRevision++;
   if(walkable(pt.x,pt.z)){post=b;door=pt}else{S.buildings.pop();navRevision++}
  }
  if(!door)throw Error('Cannot arrange a reachable Barracks door');
  const w={...newWorker(970),...door,id:970,role:'Forager',primaryRole:'Forager',backupManual:true,backupRole:'Guard',backupSiteId:post.id,
   reserveDefenceApproved:true,backupBlockedSince:S.elapsed-12,carry:null,phase:'seek',target:null};
  S.workers=[w];
  const near={x:door.x+.4,z:door.z},g={...near,id:930,settlementId:0,realm:R(),hp:60,patrolRestUntil:S.elapsed+12};
  S.golems=[g];S.r.food=golemCareReserve()+30;S.storageMaterialLimits={food:S.r.food};
  golemCareState().job={g,w,stage:'collect',since:S.elapsed,from:door,at:near};
  const before=S.r.food;
  workerTick(w,.08);
  const kept=[w.role,golemCareState().job?.w===w,w.reserveDefenceDuty??false,S.r.food===before,w.waitReason];
  S.events=[{id:299,realm:R(),x:near.x,z:near.z+.7,kind:'raider',hp:8}];S.elapsed+=1;
  workerTick(w,.08);
  const alert=[w.role,w.primaryRole,w.reserveDefenceDuty,w.workplaceId,golemCareState().job==null,S.r.food===before,g.hp];
  return {kept,alert}
 });
 assert.deepEqual(result.kept.slice(0,4),['Forager',true,false,true],JSON.stringify(result));
 assert.match(result.kept[4],/food for Iron golem/);
 assert.deepEqual(result.alert,['Guard','Forager',true,971,true,true,60]);
 assert.deepEqual(errors,[])
});

test('Weathered Iron Golem stays readable and selectable from either side in day and night',{timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  const home=townPosition(),spot=golemGroundPoint({...home,id:0},5,[]);
  if(!spot)throw Error('No safe art fixture');
  const g={...spot,id:999,realm:R(),settlementId:0,hp:147.5,angle:0,timer:0,patrolIndex:0,waitReason:'Resting on watch'};
  S.owned.Overworld=['0,0','0,-1','0,1','-1,0','1,0','-1,-1','1,-1','1,1','-1,1'];worldBounds();
  S.golems=[g];S.events=[];S.day=35;S.time=12;S.elapsed=60;S.incoming=null;window.gameHUD?.hidePanels();closeModal();resetTools();selected=null;
  S.workers=[];S.progression.tutorialDismissed=true;questTrackerHidden=true;tutorialClear();
  for(const n of makeNodes(R()))if(n.type!=='animals'&&dist2(n,g)<9)permanentlyClear(n);
  navRevision++;
  target=[g.x,guardGround(g.x,g.z)+1.13,g.z];distance=7.0;el=.22;
  terrainDirty=objectsDirty=uiDirty=true;lastDynamic=0
 });
 const poses=[];
 for(const [name,angle,hour] of [['front-day',.32,12],['back-day',Math.PI+.39,12],['front-night',.32,22.55],['back-night',Math.PI+.39,22.55]]){
  const pos=await p.evaluate(([a,h])=>{
   az=a;S.time=h;terrainDirty=objectsDirty=true;lastDynamic=0;
   const g=localIronGolems()[0],mesh=batches(()=>ironGolemModel(g)),box=ironGolemBounds(g,mesh);
   const r=canvas.getBoundingClientRect(),q=projectionOverlay(r.width,r.height)([g.x,guardGround(g.x,g.z)+1.49,g.z]);
   const x=r.left+q[0],y=r.top+q[1],rays=[pickWorld(x,y)?.kind,pickWorld(x+15,y)?.kind];
   const low=guardGround(g.x,g.z),height=box.hi[1]-low;
   return {x,y,rays,height,span:box.hi[0]-box.lo[0],faces:mesh.length/27};
  },[angle,hour]);
  poses.push(pos);
  if(process.env.GOLEM_ART_EVIDENCE){
   await p.waitForTimeout(400);
   const canvas=p.locator('#game');
   if(await canvas.count())await canvas.screenshot({path:path.join(process.env.GOLEM_ART_EVIDENCE,name+'.png')});
   else await p.screenshot({path:path.join(process.env.GOLEM_ART_EVIDENCE,name+'.png')});
  }
 }
 assert.ok(poses.every(x=>x.rays.includes('golem')&&x.height>=2.2&&x.height<2.45&&x.span>=1.65&&x.span<=2.25&&x.faces<1040),JSON.stringify(poses));
 await p.mouse.click(poses.at(-1).x,poses.at(-1).y);
 const panel=p.locator('#selection');
 await panel.getByText('Iron golem',{exact:true}).waitFor();
 await panel.getByText(/Resting on watch · 148 \/ 180 HP/).waitFor();
 assert.equal(await panel.getByRole('meter',{name:'Iron golem health'}).getAttribute('aria-valuenow'),'148');
 if(process.env.GOLEM_ART_EVIDENCE)await p.screenshot({path:path.join(process.env.GOLEM_ART_EVIDENCE,'inspector-night.png')});
 assert.deepEqual(errors,[]);
});

test('Forged Golem castings have outward normals, closed seams, and crowns from above',{timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const checked=await p.evaluate(()=>{
  const built=batches(()=>golemCasting(1,2,3,1.22,.813,.704,'#b6b2a1','#c7c0ac',.092));
  const center=[1,2+.813*.50,3],edge=new Map();
  const xyz=i=>Array.from(built.slice(i,i+3)),key=v=>v.map(n=>n.toFixed(6)).join(',');
  let top=0,bottom=0,side=0,winding=true,outward=true,area=0;
  for(let i=0;i<built.length;i+=27){
   const verts=[xyz(i),xyz(i+9),xyz(i+18)],normals=[xyz(i+3),xyz(i+12),xyz(i+21)];
   const [a,b,c]=verts,normal=normals[0],raw=cross(sub(b,a),sub(c,a));
   winding&&=dot(raw,normal)>1e-5&&normals.every(n=>dot(n,normal)>.99999);
   outward&&=dot(normal,sub(a,center))>.01;
   if(verts.every(v=>Math.abs(v[1]-(2+.813))<.00001)){top++;winding&&=normal[1]>.9999;area+=Math.abs(raw[1])*.5}
   else if(verts.every(v=>Math.abs(v[1]-2)<.00001)){bottom++;winding&&=normal[1]<-.9999}
   else side++;
   for(let j=0;j<3;j++){
    const from=key(verts[j]),to=key(verts[(j+1)%3]),id=from<to?from+'|'+to:to+'|'+from;
    const e=edge.get(id)||{count:0,balance:0};e.count++;e.balance+=from<to?1:-1;edge.set(id,e)
   }
  }
  const home=townPosition(),spot=golemGroundPoint({...home,id:0},5,[]);
  if(!spot)throw Error('No safe art fixture');
  const g={...spot,id:999,realm:R(),settlementId:0,hp:147.5,angle:0,timer:0,patrolIndex:0,waitReason:'Resting on watch'};
  S.owned.Overworld=['0,0','0,-1','0,1','-1,0','1,0','-1,-1','1,-1','1,1','-1,1'];worldBounds();
  S.golems=[g];S.events=[];S.day=35;S.time=12;S.elapsed=60;S.incoming=null;S.workers=[];
  window.gameHUD?.hidePanels();closeModal();resetTools();selected=null;S.progression.tutorialDismissed=true;questTrackerHidden=true;tutorialClear();
  for(const n of makeNodes(R()))if(n.type!=='animals'&&dist2(n,g)<11)permanentlyClear(n);
  navRevision++;terrainDirty=objectsDirty=uiDirty=true;lastDynamic=0;
  const groundY=guardGround(g.x,g.z),mesh=batches(()=>ironGolemModel(g));
  const crownX=g.x-.013,crownZ=g.z+.166,eye=[crownX,groundY+6,crownZ];
  const d=rayMeshDepth({eye,dir:[0,-1,0]},mesh,0,mesh.length,8);
  return {winding,outward,top,bottom,side,area,closed:[...edge.values()].every(e=>e.count===2&&e.balance===0),headSurface:Number.isFinite(d)?eye[1]-d-groundY:-1}
 });
 assert.deepEqual([checked.top,checked.bottom,checked.side],[6,6,32]);
 assert.ok(checked.winding&&checked.outward&&checked.closed&&checked.area>.55,JSON.stringify(checked));
 assert.ok(Math.abs(checked.headSurface-2.304)<.005,JSON.stringify(checked));
 for(const [name,a,e] of [['crown-front-oblique',.50,.69],['crown-back-oblique',Math.PI+.46,.78],['crown-side-elevated',Math.PI*.58,1.05]]){
  const pose=await p.evaluate(([a,e])=>{
   const g=localIronGolems()[0],y=guardGround(g.x,g.z);
   target=[g.x,y+1.14,g.z];distance=5.5;az=a;el=e;terrainDirty=objectsDirty=true;lastDynamic=0;
   const r=canvas.getBoundingClientRect(),q=projectionOverlay(r.width,r.height)([g.x-.013,y+2.304,g.z+.166]);
   const x=q[0]+r.left,yClick=q[1]+r.top,hit=pickWorld(x,yClick);
   return {x,y:yClick,hit:hit?.kind}
  },[a,e]);
  assert.equal(pose.hit,'golem',name);
  if(process.env.GOLEM_ART_EVIDENCE){await p.waitForTimeout(400);await p.screenshot({path:path.join(process.env.GOLEM_ART_EVIDENCE,name+'.png')})}
 }
 assert.deepEqual(errors,[]);
});
