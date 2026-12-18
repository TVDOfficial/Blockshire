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
  const w=S.workers.find(w=>w.id===2),p=hallStorageApproaches()[0],cap=storageCapacity();
  if(!p)throw new Error('fixture has no delivery approach');
  for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  S.r.wood=cap-2;delete w.manualOrder;delete w.clearOrder;delete w.sleepState;S.time=10;
  Object.assign(w,{x:p.x,z:p.z,role:'Farmer',primaryRole:'Farmer',phase:'return',carry:{food:6}});
  clearWorkerRoute(w);w.routeKey=routeKeyFor(p);w.route=[];const old=dropPoint;dropPoint=()=>p;
  const before=S.harvest;try{workerTick(w,.1)}finally{dropPoint=old}
  const after={carry:w.carry,food:S.r.food,free:storageFree(),credited:S.harvest-before,overflow:S.storageOverflow?.food||0};
  workerTick(w,.1);selected={kind:'worker',id:w.id};renderSelection(true);
  return {after,status:w.waitReason,target:w.target,paused:storagePause(w,.1),inspector:document.body.innerText.includes('Storage full · waiting for space')};
 });
 A.deepEqual(result.after,{carry:null,food:2,free:0,credited:1,overflow:0});
 A.equal(result.status,'Storage full · waiting for space');A.equal(result.target,null);A.equal(result.paused,true);
 A.deepEqual(o.errors,[]);
});

test('capacity excludes unfinished Storage but survives relocation; construction payment legitimately frees room',{timeout:45000},async t=>{
 const o=await boot(t,real);
 const result=await o.page.evaluate(()=>{
  const start=storageCapacity();for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  S.r.wood=start-5;S.r.stone=5;
  const full=storageFree();pay(specs.storage.cost);
  const b={id:999999,type:'storage',hp:100,progress:.55,realm:R(),level:1};S.buildings.push(b);
  const unfinished=[storageCapacity(),storageFree()];
  b.progress=1;const completed=storageCapacity();
  b.progress=0;b.relocating=true;const moving=storageCapacity();
  b.hp=0;const ruined=storageCapacity();
  return {start,full,unfinished,completed,moving,ruined};
 });
 const {start}=result;A.deepEqual(result,{start,full:0,unfinished:[start,23],completed:start+750,moving:start+750,ruined:start});
 A.deepEqual(o.errors,[]);
});

test('parallel arrivals do not overfill; protected and inaccessible loads are retained',{timeout:45000},async t=>{
 const o=await boot(t,real);
 const result=await o.page.evaluate(()=>{
  for(const k of Object.keys(S.r))if(storedResource(k))S.r[k]=0;
  const cap=storageCapacity();S.r.stone=cap-3;
  const a={id:101,role:'Woodcutter',carry:{wood:2}},b={id:102,role:'Farmer',carry:{food:4}},ra={},rb={};
  depositCargo(a,null,ra);depositCargo(b,null,rb);
  const w=S.workers.find(w=>w.id===2),p=hallStorageApproaches()[0];delete w.sleepState;S.time=10;
  Object.assign(w,{x:p.x,z:p.z,role:'Farmer',primaryRole:'Farmer',phase:'return',carry:{food:6}});
  const old=dropPoint;dropPoint=()=>null;try{workerTick(w,.1)}finally{dropPoint=old}
  const protectedWorker={id:103,role:'Miner',deepMineCargo:true,carry:{stone:2,iron:1}},pr={};
  const protectedDone=depositCargo(protectedWorker,null,pr);
  const manual={id:104,role:'Forager',manualOrder:{id:1},carry:{food:3}},manualDone=depositCargo(manual,null,{});
  return {ra,rb,used:storageUsed(),cap,blocked:w.waitReason,blockedCargo:w.carry,protectedDone,protectedCargo:protectedWorker.carry,manualDone,manualCargo:manual.carry};
 });
 A.deepEqual(result.ra,{gains:{wood:2},discarded:{}});A.deepEqual(result.rb,{gains:{food:1},discarded:{food:3}});
 A.equal(result.used,result.cap);A.match(result.blocked,/route blocked/);A.deepEqual(result.blockedCargo,{food:6});
 A.equal(result.protectedDone,false);A.deepEqual(result.protectedCargo,{stone:2,iron:1});
 A.equal(result.manualDone,false);A.deepEqual(result.manualCargo,{food:3});A.deepEqual(o.errors,[]);
});
