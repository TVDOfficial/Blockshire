const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const real=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_STORAGE_REPLAY||path.join(__dirname,'fixtures/town-hall-supplies.json'),'utf8'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const files=/^[a-z0-9-]+\.(?:html|js|css|svg)$/i;
let server,browser,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||(f!=='pathfinding.worker.js'&&!files.test(f)))return res.writeHead(404).end();
  try{
   const file=fs.readFileSync(path.join(app,f));
   res.writeHead(200,{'Content-Type':types[path.extname(f)],'Cache-Control':'no-store'}).end(file);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
   args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
test.after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function boot(t,raw,device={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}){
 const context=await browser.newContext({...device,serviceWorkers:'block'});
 t.after(()=>context.close());
 const out=[],missing=[],errors=[];
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
  out.push(u.origin);return route.abort();
 });
 await context.addInitScript(({raw,disableWorker})=>{
  if(disableWorker)window.Worker=function(){throw new DOMException('Test disables the route Worker','NotSupportedError')};
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...raw,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[]}));
 },{raw,disableWorker:false});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+new URL(r.url()).pathname)});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 return {page,out,missing,errors};
}

for(const phone of [false,true])test('old-save carrying farmer unloads only what fits and rests · '+(phone?'touch':'desktop'),{timeout:45000},async t=>{
 const o=await boot(t,real,phone?undefined:{viewport:{width:1200,height:780}});
 const result=await o.page.evaluate(()=>{
  const w=S.workers.find(w=>w.id===2),p=hallStorageApproaches()[0];
  if(!p)throw new Error('fixture has no delivery approach');
  for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  S.storageMaterialLimits={food:2};delete w.manualOrder;delete w.clearOrder;delete w.sleepState;S.time=10;
  Object.assign(w,{x:p.x,z:p.z,role:'Farmer',primaryRole:'Farmer',phase:'return',carry:{food:6}});
  clearWorkerRoute(w);w.routeKey=routeKeyFor(p);w.route=[];const old=dropPoint;dropPoint=()=>p;
  const before=S.harvest;try{workerTick(w,.1)}finally{dropPoint=old}
  const after={carry:w.carry,food:S.r.food,free:storageFree('food'),credited:S.harvest-before,overflow:S.storageOverflow?.food||0,status:w.waitReason};
  const task=workerTask(w);
  const ready={...w,carry:null,phase:'seek',target:{id:'old-target'}};
  return {after,paused:storagePause(ready,.1),target:ready.target,task};
 });
 A.deepEqual(result.after,{carry:{food:4},food:2,free:0,credited:1,overflow:0,status:'Material limit reached · waiting with supplies'});
 A.equal(result.task.status,result.after.status);A.equal(result.task.blocked,true);A.equal(result.target,null);A.equal(result.paused,true);
 A.deepEqual(o.errors,[]);
});

test('capacity excludes unfinished Storage but survives relocation; construction payment legitimately frees room',{timeout:45000},async t=>{
 const o=await boot(t,real);
 const result=await o.page.evaluate(()=>{
  const start=storageCapacity();for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  S.r.wood=Math.floor(start*.72);S.r.stone=Math.floor(start*.60);
  const room=()=>[storageFree('wood'),storageFree('stone')],full=room();pay(specs.storage.cost);
  const b={id:999999,type:'storage',hp:100,progress:.55,realm:R(),level:1};S.buildings.push(b);
  const unfinished=[storageCapacity(),...room()];
  b.progress=1;const completed=[storageCapacity(),...room()];
  b.progress=0;b.relocating=true;const moving=[storageCapacity(),...room()];
  b.hp=0;const ruined=[storageCapacity(),...room()];
  return {start,full,unfinished,completed,moving,ruined};
 });
 const {start}=result;A.deepEqual(result,{start,full:[0,0],unfinished:[start,18,5],completed:[start+750,558,455],moving:[start+750,558,455],ruined:[start,18,5]});
 A.deepEqual(o.errors,[]);
});

test('parallel arrivals do not overfill; protected and inaccessible loads are retained',{timeout:45000},async t=>{
 const o=await boot(t,real);
 const result=await o.page.evaluate(()=>{
  for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  S.storageMaterialLimits={wood:2,food:1,stone:0,iron:0};
  const a={id:101,role:'Woodcutter',carry:{wood:2}},b={id:102,role:'Farmer',carry:{food:4}},ra={},rb={};
  depositCargo(a,null,ra);depositCargo(b,null,rb);
  const w=S.workers.find(w=>w.id===2),p=hallStorageApproaches()[0];delete w.sleepState;S.time=10;
  Object.assign(w,{x:p.x,z:p.z,role:'Farmer',primaryRole:'Farmer',phase:'return',carry:{food:6}});
  const old=checkedSettlementArrival;checkedSettlementArrival=()=>({state:'blocked'});
  try{
   for(const k of ['dropChoice','dropRetry','dropFailures','dropChecking','dropAttempted'])delete w[k];
   dropSearches.delete(w);
   for(let i=0;i<16&&!/route blocked/.test(w.waitReason||'');i++)workerTick(w,.1);
  }finally{checkedSettlementArrival=old}
  const protectedWorker={id:103,role:'Miner',deepMineCargo:true,carry:{stone:2,iron:1}},pr={};
  const protectedDone=depositCargo(protectedWorker,null,pr);
  const manual={id:104,role:'Forager',manualOrder:{id:1},carry:{food:3}},manualDone=depositCargo(manual,null,{});
  return {ra,rb,used:storageUsed(),unloaded:{wood:S.r.wood,food:S.r.food,grain:S.r.grain,stone:S.r.stone,iron:S.r.iron||0},partial:b.carry,blocked:w.waitReason,blockedCargo:w.carry,protectedDone,protectedCargo:protectedWorker.carry,manualDone,manualCargo:manual.carry};
 });
 A.deepEqual(result.ra,{gains:{wood:2},discarded:{}});A.deepEqual(result.rb,{gains:{food:1},discarded:{}});A.deepEqual(result.partial,{food:3});
 A.equal(result.used,4);A.deepEqual(result.unloaded,{wood:2,food:1,grain:1,stone:0,iron:0});A.match(result.blocked,/route blocked/);A.deepEqual(result.blockedCargo,{food:6});
 A.equal(result.protectedDone,false);A.deepEqual(result.protectedCargo,{stone:2,iron:1});
 A.equal(result.manualDone,false);A.deepEqual(result.manualCargo,{food:3});A.deepEqual(o.errors,[]);
});

test('phone storage demolition previews exact losses, refuses stale figures, and confirms once',{timeout:45000},async t=>{
 const o=await boot(t,real),p=o.page;
 const initial=await p.evaluate(()=>{
  speed=0;
  for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  const cap=storageCapacity(),woodCap=Math.floor(cap*.72),stoneCap=Math.floor(cap*.60);S.r.wood=woodCap+11;S.r.stone=stoneCap+9;
  const b={id:999,type:'storage',x:0,z:0,hp:100,progress:1,realm:R(),level:1};S.buildings.push(b);
  selectBuilding(b.id);return {woodCap,stoneCap,wood:S.r.wood,stone:S.r.stone};
 });
 const selector=p.getByRole('button',{name:'Demolish',exact:true});
 await selector.tap();let dialog=p.getByRole('dialog');
 A.match(await dialog.innerText(),/Wood × 11/);A.match(await dialog.innerText(),/Stone × 9/);
 await dialog.getByRole('button',{name:'Cancel',exact:true}).tap();
 A.deepEqual(await p.evaluate(()=>({exists:S.buildings.some(b=>b.id===999),wood:S.r.wood,stone:S.r.stone})),{exists:true,wood:initial.wood,stone:initial.stone});
 await p.evaluate(()=>selectBuilding(999));await selector.tap();
 await p.evaluate(()=>{S.r.stone++});
 await dialog.getByRole('button',{name:'Confirm',exact:true}).tap();
 A.match(await dialog.innerText(),/numbers changed/i);A.match(await dialog.innerText(),/Stone × 10/);
 A.equal(await p.evaluate(()=>S.buildings.some(b=>b.id===999)),true);
 await dialog.getByRole('button',{name:'Confirm',exact:true}).tap();
 A.deepEqual(await p.evaluate(()=>{window.confirmStorageRemoval();return {exists:S.buildings.some(b=>b.id===999),used:storageUsed(),wood:S.r.wood,stone:S.r.stone}}),{exists:false,used:initial.woodCap+initial.stoneCap,wood:initial.woodCap,stone:initial.stoneCap});
 A.deepEqual(o.errors,[]);
});
test('desktop cancellation shows exact unrefunded construction costs, not false stock loss',{timeout:45000},async t=>{
 const o=await boot(t,real,{viewport:{width:1200,height:780}}),p=o.page;
 const old=await p.evaluate(()=>{
  speed=0;for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  const b={id:999,type:'storage',x:0,z:0,hp:100,progress:.5,realm:R(),level:1,paidCost:{wood:18,stone:5}};S.buildings.push(b);selectBuilding(b.id);return storageCapacity();
 });
 await p.getByRole('button',{name:'Cancel construction',exact:true}).click();
 const dialog=p.getByRole('dialog'),copy=await dialog.innerText();
 A.match(copy,/No stored supplies will be lost/);A.match(copy,/Wood × 9/);A.match(copy,/Stone × 2/);A.match(copy,/Stone × 3/);
 await dialog.getByRole('button',{name:'Confirm',exact:true}).click();
 A.deepEqual(await p.evaluate(()=>[S.buildings.some(b=>b.id===999),storageCapacity(),S.r.wood,S.r.stone]),[false,old,9,2]);
 A.deepEqual(o.errors,[]);
});

for(const phone of [false,true])test('storage deliveries use real rotated front approaches and can reach a bay · '+(phone?'touch':'desktop'),{timeout:45000},async t=>{
 const o=await boot(t,real,phone?undefined:{viewport:{width:1200,height:780}}),p=o.page;
 const setup=await p.evaluate(()=>{
  speed=0;S.time=10;S.events=[];
  const w=S.workers.find(w=>w.id===2);const depot={id:999,type:'storage',x:0,z:0,hp:100,progress:1,level:1,realm:R(),rotation:0};
  const fixtures=[];
  for(let rot=0;rot<4;rot++){
   depot.rotation=rot;
   let site=null;
   for(let x=-8;x<=8&&!site;x++)for(let z=-8;z<=8&&!site;z++){
    if(canBuild(depot.type,x,z))continue;
    Object.assign(depot,{x,z});S.buildings.push(depot);navRevision++;
    const slots=depotFrontApproaches(depot);
    if(slots.length===3&&slots.every(a=>{
     const f=buildingEntrance(depot,.68);
     return Math.hypot(a.x-f.x,a.z-f.z)<=.66&&a.front;
    })){
     // Start a short, legal walk outward from the center bay.
     const front=slots[0],s=buildingEntrance(depot,2.2);
     if(walkable(s.x,s.z)&&segmentClear(s.x,s.z,front.x,front.z))site={x,z,rot,slots,start:s}
    }
    S.buildings.pop();navRevision++;
   }
   if(!site)throw new Error('could not find a clear four-way fixture at rotation '+rot);
   fixtures.push(site);
  }
  const chosen=fixtures[2];Object.assign(depot,{x:chosen.x,z:chosen.z,rotation:chosen.rot});S.buildings.push(depot);navRevision++;
  const candidates=storageSites({...w,...chosen.start,carry:{food:6}}).filter(a=>a.depot===depot.id);
  const blocked=walkable;walkable=(x,z,...rest)=>chosen.slots.some(q=>Math.hypot(x-q.x,z-q.z)<.1)?false:blocked(x,z,...rest);
  let noSide;try{noSide=storageSites({...w,...chosen.start,carry:{food:6}}).every(a=>a.depot!==depot.id)}finally{walkable=blocked}
  S.workers=[w];delete w.manualOrder;delete w.clearOrder;delete w.sleepState;clearWorkerRoute(w);
  Object.assign(w,{...chosen.start,role:'Farmer',primaryRole:'Farmer',phase:'return',carry:{food:6},walkDistance:0});
  let before=S.r.food;
  return {before,noSide,start:chosen.start,candidates,fixtures:fixtures.map(a=>a.slots.length)};
 });
 A.deepEqual(setup.fixtures,[3,3,3,3]);A.equal(setup.noSide,true);A.equal(setup.candidates.length,3);
 const play=p.locator('button[data-speed="1"]').filter({visible:true}).first();
 if(phone)await play.tap();else await play.click();
 await p.waitForFunction(()=>S.diagnosticLog?.some(e=>e.message==='Delivery completed'&&e.data?.worker===2),null,{timeout:21000});
 const actual=await p.evaluate(()=>{const w=S.workers[0],e=S.diagnosticLog.find(e=>e.message==='Delivery completed'&&e.data?.worker===2);
  return {x:w.x,z:w.z,cargo:w.carry,distance:w.walkDistance,storage:e.data.storage,food:S.r.food}});
 A.equal(actual.storage,'Storage');A.equal(actual.cargo,null);A.equal(actual.food,setup.before+6);A.ok(actual.distance>1);
 A.ok(setup.candidates.some(a=>Math.hypot(a.x-actual.x,a.z-actual.z)<.6));
 A.deepEqual(o.errors,[]);
});

test('desktop cottage demolition returns only 10% of paid material, once, after explicit confirmation',{timeout:45000},async t=>{
 const o=await boot(t,real,{viewport:{width:1200,height:780}}),p=o.page;
 await p.evaluate(()=>{
  speed=0;for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  S.r.gold=100;S.buildings.push({id:990,type:'house',x:0,z:0,hp:100,progress:1,realm:R(),level:1,paidCost:{wood:19,stone:21,planks:1,gold:80}});
  selectBuilding(990);
 });
 const button=p.getByRole('button',{name:'Demolish',exact:true}),dialog=p.getByRole('dialog');
 await button.click();
 const copy=await dialog.innerText();A.match(copy,/10%/);A.match(copy,/Wood × 1/);A.match(copy,/Stone × 2/);A.doesNotMatch(copy,/Gold ×|Planks ×/);
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 A.deepEqual(await p.evaluate(()=>[S.buildings.some(b=>b.id===990),S.r.wood,S.r.stone,S.r.gold]),[true,0,0,100]);
 await p.evaluate(()=>selectBuilding(990));await button.click();await dialog.getByRole('button',{name:'Confirm',exact:true}).click();
 A.deepEqual(await p.evaluate(()=>{window.confirmStorageRemoval();return[S.buildings.some(b=>b.id===990),S.r.wood,S.r.stone,S.r.gold]}),[false,1,2,100]);
 A.deepEqual(o.errors,[]);
});

test('phone storage demolition shows returned and unavailable salvage and confirms only current quote',{timeout:45000},async t=>{
 const o=await boot(t,real),p=o.page;
 const cap=await p.evaluate(()=>{
  speed=0;for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  const base=storageCapacity(),cap={food:Math.floor(base*.66),wood:Math.floor(base*.72),stone:Math.floor(base*.60)};S.r.food=cap.food-1;S.r.wood=cap.wood-1;S.r.stone=cap.stone;
  S.buildings.push({id:990,type:'storage',x:0,z:0,hp:100,progress:1,realm:R(),level:1,paidCost:{wood:28,stone:12}});
  selectBuilding(990);return cap
 });
 const dialog=p.getByRole('dialog');await p.getByRole('button',{name:'Demolish',exact:true}).tap();
 let copy=await dialog.innerText();A.match(copy,/you’ll recover:[\s\S]*Wood × 1[\s\S]*won’t fit:[\s\S]*Wood × 1[\s\S]*Stone × 1/);
 await p.evaluate(()=>{S.r.food+=2;S.r.wood++});
 await dialog.getByRole('button',{name:'Confirm',exact:true}).tap();
 copy=await dialog.innerText();A.match(copy,/numbers changed/i);A.match(copy,/Food × 1/);A.match(copy,/No recovered materials fit/);
 A.equal(await p.evaluate(()=>S.buildings.some(b=>b.id===990)),true);
 await dialog.getByRole('button',{name:'Confirm',exact:true}).tap();
 A.deepEqual(await p.evaluate(()=>[S.buildings.some(b=>b.id===990),storageUsed(),S.r.food,S.r.wood,S.r.stone,S.storageOverflow?.wood||0]),[false,cap.food+cap.wood+cap.stone,cap.food,cap.wood,cap.stone,0]);
 A.deepEqual(o.errors,[]);
});
test('known paid upgrades count only when completed; no legacy guess, free tier, or ruin refund',{timeout:45000},async t=>{
 const o=await boot(t,real),p=o.page;
 const actual=await p.evaluate(()=>{
  speed=0;const b={id:990,type:'house',x:0,z:0,hp:100,progress:1,realm:R(),level:1,paidCost:{wood:19,stone:5}};
  const old=demolitionSalvage(b),legacy=demolitionSalvage({...b,level:3,paidCost:undefined});
  b.upgrade={progress:.5,to:2,paidCost:{wood:11,stone:5,gold:100}};
  const inProgress=demolitionSalvage(b);finishUpgrade(b);S.buildings.push(b);saveGame(true);
  const recorded=demolitionSalvage(b);
  b.upgrade={progress:1,to:3};finishUpgrade(b);
  const devUpgrade=demolitionSalvage(b),ruin=demolitionSalvage({...b,hp:0}),relocating=demolitionSalvage({...b,progress:0,relocating:true});
  return {old,legacy,inProgress,recorded,devUpgrade,ruin,relocating};
 });
 A.deepEqual(actual,{old:{wood:1},legacy:{},inProgress:{wood:1},recorded:{wood:3,stone:1},devUpgrade:{wood:3,stone:1},ruin:{},relocating:{}});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 A.deepEqual(await p.evaluate(()=>demolitionSalvage(S.buildings.find(b=>b.id===990))),{wood:3,stone:1});
 A.deepEqual(o.errors,[]);
});
