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
