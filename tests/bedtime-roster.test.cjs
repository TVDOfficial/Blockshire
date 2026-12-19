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
for(const touch of [false,true])test((touch?'Touch':'Desktop')+' bedtime summary lists sleepers, tracks real blockers, locates residents, and excludes guards and expeditions', {timeout:90000},async t=>{
 const {p,errors}=await launch(t,touch);
 const ids=await p.evaluate(()=>{
  S.time=22;S.events=[];S.autoSkipNight=false;const base=townLocal(0,2.6),pool=[];
  S.buildings.push({id:412,type:'barracks',realm:R(),level:3,progress:1,hp:100,x:-5.5,z:-4.5});navRevision++;
  for(const [i,name] of ['Sleepy','Walking Home','Blocked Beth','Delivery Drew','Ferry Faye','No Bed Nell','Night Guard','Day Guard','Scout Sam'].entries()){
   const w=newWorker(i+20);Object.assign(w,base,{id:i+20,name,realm:R(),hp:100,role:'Idle',primaryRole:'Idle',homeId:null});pool.push(w)
  }
  const [a,b,c,d,e,f,g,h,j]=pool;
  a.sleepState='camp';b.sleepState='going';b.sleepRouteStatus='Heading to bed';c.sleepState='going';c.sleepRouteStatus='Bed and camp routes blocked · retrying';
  d.carry={wood:3};d.phase='return';e.ferryOrder={from:2,to:3};
  for(const w of [g,h])Object.assign(w,{role:'Guard',primaryRole:'Guard',workplaceId:412});
  j.regionalDuty='scout';S.workers=pool;
  renderUI();return {walking:b.id,blocked:c.id,delivery:d.id,ferry:e.id,noBed:f.id};
 });
 const open=p.locator('#sleepStatus'),click=l=>touch?l.tap():l.click();
 assert.equal(await open.textContent(),'1/6 asleep');
 const line=await p.evaluate(()=>{
  const buttons=['[data-speed="0"]','[data-speed="1"]','#autoNight'].map(sel=>document.querySelector('.time-row '+sel).getBoundingClientRect());
  const rows=buttons.map(r=>r.top+r.height/2),note=$('sleepStatus').getBoundingClientRect();
  return {variation:Math.max(...rows)-Math.min(...rows),noteBelow:note.top>=buttons[2].bottom-1,noteVisible:note.left>=0&&note.right<=innerWidth+1};
 });
 assert.ok(line.variation<=3,JSON.stringify(line));assert.equal(line.noteBelow,true);assert.equal(line.noteVisible,true);
 await click(open);
 const preview=p.locator('#bedtimeRoster');
 await p.getByRole('heading',{name:'Bedtime status',exact:true}).waitFor();
 for(const [name,why] of [
  ['Walking Home','Heading to bed'],['Blocked Beth','Bed and camp routes blocked'],['Delivery Drew','Carrying a load'],['Ferry Faye','Ferry trip resumes after bedtime'],['No Bed Nell','No bed assigned']
 ])await preview.locator('.bedtime-person').filter({hasText:name}).getByText(why,{exact:false}).waitFor();
 await preview.getByRole('heading',{name:'Guards · not counted',exact:true}).waitFor();
 await preview.getByText('Scout Sam',{exact:true}).waitFor();
 const loc=preview.getByRole('button',{name:'Locate Blocked Beth',exact:true});
 await click(loc);
 assert.deepEqual(await p.evaluate(()=>({kind:selected.kind,id:selected.id})),{kind:'worker',id:ids.blocked});
 await p.evaluate(ids=>{
  window.gameHUD?.hidePanels();for(const w of S.workers)if([ids.walking,ids.blocked,ids.delivery,ids.ferry,ids.noBed].includes(w.id))w.sleepState='camp';
  renderUI()
 },ids);
 assert.equal(await open.textContent(),'6/6 asleep');
 assert.equal(await p.evaluate(()=>sleepReadiness().ready),true,'the awake off-duty guard does not block skipping');
 await click(open);
 await p.evaluate(()=>{S.events.push({id:600,realm:R(),kind:'raid',hp:20,x:1,z:4});renderClock()});
 await preview.getByText(/Cannot skip: hostiles are active/).waitFor();
 assert.equal(await p.evaluate(()=>skipNight()),false);
 await p.evaluate(()=>{S.events=[];S.buildings[0].fire=.8;renderClock()});
 await preview.getByText(/Cannot skip: a fire is burning/).waitFor();
 assert.equal(await p.evaluate(()=>skipNight()),false);
 assert.deepEqual(errors,[]);
});

test('Blocked bed attempts retry and may rest on safe owned ground without teleporting', {timeout:60000},async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(()=>{
  S.time=22;S.events=[];const w=S.workers[0],p=townLocal(0,2.6);
  Object.assign(w,p);if(!own(p.x,p.z)||!walkable(p.x,p.z))throw Error('Fixture is not safe owned ground');
  const before={x:w.x,z:w.z};let attempts=0;
  const old=checkedSettlementArrival;
  checkedSettlementArrival=()=>{attempts++;return {state:'blocked'}};
  try{
   sleepTick(w,.05);const retry=w.sleepRetryAt,waiting=w.sleepRouteStatus,first=attempts;
   sleepTick(w,.05);const throttled=attempts===first;
   S.elapsed=Math.max(S.elapsed+6,retry+.04);sleepTick(w,.05);
   return {waiting,throttled,rest:w.sleepState,field:w.sleepField,stayed:w.x===before.x&&w.z===before.z,hint:workerStatus(w),ready:sleepReadiness().ready};
  }finally{checkedSettlementArrival=old}
 });
 assert.match(r.waiting,/camp route blocked · retrying/);
 assert.ok(r.throttled&&r.field&&r.stayed&&r.ready);
 assert.equal(r.rest,'camp');assert.match(r.hint,/Resting safely outdoors/);
 assert.deepEqual(errors,[]);
});

test('Chapter III calm autoplay rests an archer and a land-side ferry traveller without losing cargo or changing realms',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(async()=>{
  S.time=22;S.day=12;S.events=[];S.autoSkipNight=true;S.progression.chapter=2;
  S.growingTownThreat={version:1,cycle:0,nextDay:24};
  for(const n of baseNodes('Overworld'))if(own(n.x,n.z))S.cleared[n.id]=true;
  const house={id:810,type:'house',realm:'Overworld',x:-4,z:4,rotation:0,progress:1,hp:100,level:1};
  const tower={id:811,type:'tower',realm:'Overworld',x:4,z:-4,rotation:0,progress:1,hp:100,level:1};
  S.buildings.push(house,tower);navRevision++;
  const archer=S.workers[0],traveller=newWorker(842),away=newWorker(843,'Nether'),other=newWorker(844,'Nether'),guard=newWorker(845);
  const start=townLocal(2.7,2.7),foot=buildingEntrance(tower,.8),cargo={wood:3};
  Object.assign(archer,foot,{role:'Archer',primaryRole:'Archer',workplaceId:tower.id,station:tower.id,homeId:house.id});
  Object.assign(traveller,start,{role:'Woodcutter',primaryRole:'Woodcutter',ferryOrder:{from:901,to:902},carry:cargo,phase:'return',homeId:null});
  Object.assign(away,{regionalDuty:'portal',realm:'Nether'});Object.assign(other,{realm:'Nether'});
  Object.assign(guard,townLocal(-2.4,-3),{role:'Guard',primaryRole:'Guard',realm:'Overworld'});
  S.workers=[archer,traveller,away,other,guard];
  const initial=sleepReadiness().total;let archerReleased=false,landSlept=false,maxStep=0;
  for(let i=0;i<320&&nightHours();i++){
   const prev={x:traveller.x,z:traveller.z};
   sim(.12);maxStep=Math.max(maxStep,dist2(prev,traveller));
   archerReleased||=archer.sleepState==='going'&&archer.station==null;
   landSlept||=['camp','indoors'].includes(traveller.sleepState);
   if(i%3===0)await new Promise(r=>setTimeout(r,9));
  }
  return {initial,arched:archerReleased,landSlept,maxStep,time:S.time,day:S.day,cargo:traveller.carry===cargo,ferry:traveller.ferryOrder?.from,away:other.sleepState??null,rested:S.log.some(s=>s.includes('rested until sunrise'))}
 });
 assert.equal(result.initial,2);assert.equal(result.arched,true,JSON.stringify(result));assert.equal(result.time,6,JSON.stringify(result));assert.equal(result.day,13);
 assert.equal(result.cargo,true);assert.equal(result.ferry,901);assert.equal(result.away,null);assert.equal(result.rested,true);assert.ok(result.maxStep<=.42,JSON.stringify(result));
 assert.deepEqual(errors,[]);
});
test('Slow route checks cannot keep a calm safe villager awake forever; the same fallback waits for hazards and never covers an active sail',async t=>{
 const {p,errors}=await launch(t,true);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0],p=townLocal(0,2.6),off=S.elapsed;Object.assign(w,p,{carry:{stone:2},phase:'return'});
  S.progression.chapter=2;S.time=21.25;S.day=12;S.growingTownThreat={version:1,cycle:1,nextDay:12};S.events=[];
  const old=checkedSettlementArrival;checkedSettlementArrival=()=>({state:'checking'});
  try{
   sleepTick(w,.05);S.elapsed=off+16;sleepTick(w,.05);
   const scheduled={state:w.sleepState,skip:skipNight(),reason:sleepReadiness().scheduled};
   S.growingTownThreat.nextDay=20;S.events.push({id:998,realm:'Overworld',hp:12});S.elapsed+=1;
   sleepTick(w,.05);const hostile={state:w.sleepState,skip:skipNight()};
   S.events=[];await new Promise(resolve=>setTimeout(resolve,1250));S.elapsed+=1;sleepTick(w,.05);
   const calm={state:w.sleepState,field:w.sleepField,same:dist2(w,p)===0,ready:sleepReadiness().ready,cargo:w.carry.stone};
   w.boatTrip={points:[{x:p.x+1,z:p.z}],index:0};
   const afloat={ready:sleepReadiness().ready,why:awakeSleepReason(w),skip:skipNight()};delete w.boatTrip;
   return {scheduled,hostile,calm,afloat}
  }finally{checkedSettlementArrival=old}
 });
 assert.deepEqual(result,{scheduled:{state:'going',skip:false,reason:'griefer'},hostile:{state:'going',skip:false},calm:{state:'camp',field:true,same:true,ready:true,cargo:2},afloat:{ready:false,why:'Finishing ferry travel before going to bed',skip:false}});
 assert.deepEqual(errors,[]);
});

test('Distant carriers actually walk a bridge and deliver from the reported 45–48 tile range when the route exists',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(async()=>{
  S.time=8;S.events=[];S.owned.Overworld=['0,0','0,1','0,2','0,3'];
  for(const n of baseNodes('Overworld'))S.cleared[n.id]=true;
  const w=S.workers[0];Object.assign(w,{x:-7,z:47.6,role:'Miner',primaryRole:'Miner',phase:'return',carry:{stone:6,ore:1}});
  for(let z=8;z<20;z++)if(wet(-4,z))S.roads.push({x:-4,z,realm:'Overworld',type:'bridge',material:'cobblebridge'});
  navRevision++;
  const camp=storageSites(w).find(q=>q.chest),old=()=>requestLandRoute(w,camp,44);
  while(!old()?.done)await new Promise(r=>setTimeout(r,8));
  const oldFinal=old().result?.final||false,dist=dist2(w,camp),stock=S.r.stone;
  let first=null,crossed=false,maxStep=0;
  for(let i=0;i<690&&w.carry;i++){
   S.elapsed+=.12;const prev={x:w.x,z:w.z};workerTick(w,.12);
   first??=w.dropChoice?.full;crossed||=w.z<12;maxStep=Math.max(maxStep,dist2(prev,w));
   if(i%4===0)await new Promise(r=>setTimeout(r,5));
  }
  return {oldFinal,dist,first,crossed,maxStep,cargo:w.carry,added:S.r.stone-stock}
 });
 assert.equal(result.oldFinal,false);assert.ok(result.dist>44);assert.ok(result.first>44,JSON.stringify(result));
 assert.equal(result.crossed,true);assert.ok(result.maxStep<=.42,JSON.stringify(result));assert.equal(result.cargo,null);assert.equal(result.added,6);
 assert.deepEqual(errors,[]);
});
test('A worker cut off across the real river sleeps on unclaimed dry ground without a teleport, then still holds the load at dawn',async t=>{
 const {p,errors}=await launch(t);
 const found=await p.evaluate(async()=>{
  const w=S.workers[0],at={x:-7,z:47.6},cargo={stone:6,ore:1};Object.assign(w,at,{role:'Miner',primaryRole:'Miner',phase:'return',carry:cargo});
  for(const n of baseNodes('Overworld'))S.cleared[n.id]=true;
  navRevision++;S.time=22;S.day=13;S.events=[];S.autoSkipNight=true;S.progression.chapter=2;S.growingTownThreat={version:1,cycle:0,nextDay:20};
  const outside=!own(w.x,w.z);let maxWalk=0;
  for(let i=0;i<255&&nightHours();i++){
   sim(.12);maxWalk=Math.max(maxWalk,dist2(w,at));
   if(i%3===0)await new Promise(r=>setTimeout(r,10));
  }
  return {outside,maxWalk,time:S.time,day:S.day,stock:w.carry===cargo,rested:S.log.some(s=>s.includes('rested until sunrise'))};
 });
 assert.deepEqual(found,{outside:true,maxWalk:0,time:6,day:14,stock:true,rested:true});
 assert.deepEqual(errors,[]);
});

test('Last resort waits through fresh blocked daylight checks, then rescues the cut-off carrier to a safe Town Hall entrance once',async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(async()=>{
  S.time=8;S.day=21;S.events=[];S.progression.chapter=2;S.growingTownThreat={version:1,cycle:0,nextDay:50};
  S.buildings.push({id:846,type:'civic',realm:'Overworld',x:0,z:-.35,progress:1,hp:100,level:1});
  for(const n of baseNodes('Overworld'))S.cleared[n.id]=true;
  const w=S.workers[0],at={x:-7,z:47.6},cargo={stone:6,ore:1},t0=S.elapsed;
  Object.assign(w,at,{role:'Miner',primaryRole:'Miner',backupRole:'Builder',phase:'return',carry:cargo,movedAt:t0-3100});navRevision++;
  const run=async until=>{for(let i=0;S.elapsed<until&&i<1500;i++){S.elapsed+=.18;workerTick(w,.18);if(i%3===0)await new Promise(r=>setTimeout(r,5));if(w.civicRescueAt!=null)break}};
  const restore=checkedSettlementArrival;
  checkedSettlementArrival=()=>({state:'checking'});
  await run(t0+34);checkedSettlementArrival=restore;
  const stayedWhileChecking=dist2(w,at)===0&&w.civicRescueAt==null;
  S.events.push({id:311,realm:'Overworld',hp:10});await run(t0+70);S.events=[];
  const stayedInDanger=dist2(w,at)===0&&w.civicRescueAt==null;
  const cleared=S.elapsed;await run(t0+91);
  const bounded=dist2(w,at)===0&&w.civicRescueAt==null;
  await run(t0+150);
  const safelyAtHall=own(w.x,w.z)&&walkable(w.x,w.z)&&!wet(w.x,w.z)&&dist2(w,{x:0,z:-.35})<5;
  const ack={stayedWhileChecking,stayedInDanger,bounded,safelyAtHall,recovered:w.civicRescueAt>=cleared+30&&w.civicRescueAt<=cleared+80,
   cargo:w.carry===cargo,work:[w.role,w.primaryRole,w.backupRole],logs:S.log.filter(s=>s.includes('was rescued to Town Hall')).length};
  for(let i=0;i<150&&w.carry;i++){S.elapsed+=.12;workerTick(w,.12);if(i%3===0)await new Promise(r=>setTimeout(r,6))}
  return {...ack,deposited:w.carry===null&&S.r.stone>=6,stillOnce:S.log.filter(s=>s.includes('was rescued to Town Hall')).length};
 });
 assert.deepEqual(r,{stayedWhileChecking:true,stayedInDanger:true,bounded:true,safelyAtHall:true,recovered:true,cargo:true,work:['Miner','Miner','Builder'],logs:1,deposited:true,stillOnce:1});
 assert.deepEqual(errors,[]);
});
