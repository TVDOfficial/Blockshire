/* Exact layout from a disposable, normally played Day 5 Village.
 * Local: CHROMIUM_PATH=... node --test tests/town-hall-storage.test.cjs
 * To repeat the recorded original: BLOCKSHIRE_STORAGE_REPLAY=<owned test export>.
 * To record the same failure on an unmodified checkout: BLOCKSHIRE_DIR=<base>
 * BLOCKSHIRE_STORAGE_BASELINE=1 node --test tests/town-hall-storage.test.cjs.
 */
'use strict';
const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const blocked=process.env.BLOCKSHIRE_STORAGE_BASELINE==='1';
const real=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_STORAGE_REPLAY||path.join(__dirname,'fixtures/town-hall-supplies.json'),'utf8'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.mp3':'audio/mpeg'};
const files=/^[a-z0-9-]+\.(?:html|js|css|svg|webp)$/i;
const soundtrack=/^music\/(?:across-the-meadow|embers-in-the-hall|lanterns-by-the-river|morning-at-the-mill)\.mp3$/;
const supplyIds=[2,3];
let server,browser,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||(f!=='pathfinding.worker.js'&&!files.test(f)&&!soundtrack.test(f)))return res.writeHead(404).end();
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
async function boot(t,raw,disableWorker=false){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',deviceScaleFactor:1});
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
 },{raw,disableWorker});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+new URL(r.url()).pathname)});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 return {page,out,missing,errors};
}
const read=page=>page.evaluate(()=>{
 const hall=civicCore(), logs=S.diagnosticLog||[];
 return {
  speed,live:!document.hidden,allowed:simulationAllowed(),isFallback:routeWorkerBroken,
  elapsed:S.elapsed,day:S.day,r:{...S.r},storage:[storageUsed(),storageCapacity()],
  materialRoom:typeof storageIntakeFree==='function'?Object.fromEntries(['wood','food','grain'].map(k=>[k,storageIntakeFree(k)])):null,
  roles:S.workers.map(w=>[w.id,w.role]), mayor:S.governance.mayorId,preset:S.governance.preset,
  plots:S.owned.Overworld.slice(),roads:S.roads.map(r=>[r.realm,r.type,r.x,r.z]), buildings:S.buildings.map(b=>[b.id,b.type,b.x,b.z,b.level,b.progress]),
  payloads:S.workers.filter(w=>[2,3].includes(w.id)).map(w=>({id:w.id,carry:w.carry,x:w.x,z:w.z,reason:w.waitReason,last:w.lastDeliveryAt,distance:w.walkDistance||0})),
  chest:campChest(),freeChest:storageSites(S.workers.find(w=>w.id===2)).filter(p=>p.chest&&walkable(p.x,p.z)).length,
  approaches:typeof hallStorageApproaches==='function'?hallStorageApproaches().map(p=>[p.depot,p.x,p.z]):null,
  cacheStable:typeof hallStorageApproaches==='function'&&hallStorageApproaches()===hallStorageApproaches(),
  routes:{...routeMetrics},
  priorHistory:S.council.history.map(h=>h.choice),
  drops:logs.filter(e=>e.message==='Delivery completed'&&[2,3].includes(e.data?.worker)).map(e=>({at:e.elapsed,id:e.data.worker,carried:e.data.cargo,using:e.data.storage})),
  rejected:logs.filter(e=>e.message==='No accessible drop-off'&&[2,3].includes(e.data?.worker)).map(e=>({at:e.elapsed,id:e.data.worker})),
  recovered:logs.filter(e=>e.message==='Recovered blocked walker'&&[2,3].includes(e.data?.worker)).map(e=>e.data.worker),
  hall:hall?.id
 }
});
function fromFixture(raw){
 return {
  roles:raw.workers.map(w=>[w.id,w.role]),plots:raw.owned.Overworld,roads:raw.roads.map(r=>[r.realm,r.type,r.x,r.z]),
  buildings:raw.buildings.map(b=>[b.id,b.type,b.x,b.z,b.level,b.progress]),
  mayor:raw.governance.mayorId,preset:raw.governance.preset,
  priorHistory:raw.council.history.map(h=>h.choice)
 }
}
function matchingScene(raw,result){
 for(const [k,v] of Object.entries(fromFixture(raw)))A.deepEqual(result[k],v,k);
}
function clean(o){
 A.deepEqual(o.out,[],'must not talk to the deployed game or any other service');
 A.deepEqual(o.missing,[]);A.deepEqual(o.errors,[]);
}
async function waitOrdinary(page,elapsed){
 await page.waitForFunction(endsAt=>S.elapsed>=endsAt,elapsed,{timeout:50000});
}
async function waitForBothCargo(page){
 await page.waitForFunction(()=>{
  const relevant=(S.diagnosticLog||[]).filter(e=>e.message==='Delivery completed');
  return [2,3].every(id=>relevant.some(e=>e.data?.worker===id));
 },null,{timeout:52000});
}
async function pause(page){
 await page.locator('button[data-speed="0"]').filter({visible:true}).first().tap();
}
function countStock(start,end,deltas){
 for(const k of new Set([...Object.keys(start.r),...Object.keys(end.r),...Object.keys(deltas)]))A.equal(end.r[k]??0,(start.r[k]??0)+(deltas[k]??0),k);
}
function verifyPaidPackets(o,raw,start,end,expectedDepot){
 A.equal(start.speed,1);A.equal(start.live,true);A.equal(start.allowed,true);
 A.equal(end.day,start.day);A.ok(end.elapsed-start.elapsed>0);
 A.deepEqual(start.payloads.map(w=>[w.id,w.carry]),[[2,{food:6}],[3,{wood:7}]]);
 A.deepEqual(end.drops.map(e=>[e.id,e.carried,e.using]).sort((a,b)=>a[0]-b[0]),[[2,{food:6},expectedDepot],[3,{wood:7},expectedDepot]]);
 A.ok(end.drops.every(e=>e.at>start.elapsed),'both are new receipts, not saved diagnostics');
 A.deepEqual(end.recovered,[],'no blocked-walker rescue was used for a delivery');
 for(const before of start.payloads){
  const after=end.payloads.find(w=>w.id===before.id);
  A.ok(after.distance-before.distance>2,'each actor physically walked its delivery');
 }
 // Chapter II already produces half of a Farmer's food delivery as grain.
 countStock(start,end,{wood:7,food:6,grain:3});
 matchingScene(raw,end);clean(o);
}
function stateReport(start,end){
 return {simulationSeconds:+(end.elapsed-start.elapsed).toFixed(2),day:end.day,
  startStorage:start.storage,endStorage:end.storage,freeChest:start.freeChest,approaches:start.approaches,
  cached:start.cacheStable,routes:end.routes,fallback:end.isFallback,drops:end.drops,blockedWorkers:end.rejected.map(a=>a.id),
  roles:end.roles,adviser:end.mayor,food:end.r.food,wood:end.r.wood,grain:end.r.grain??0,
  distanceDelta:end.payloads.map(w=>+(w.distance-start.payloads.find(p=>p.id===w.id).distance).toFixed(2))};
}
for(const disable of [false,true]){
 test('recorded Day 5 cargo · '+(disable?'no path Worker':'normal path Worker'),{timeout:70000},async t=>{
  const o=await boot(t,real,disable),start=await read(o.page);
  A.equal(start.freeChest,0);A.equal(start.hall,13);
  if(start.materialRoom){A.ok(start.materialRoom.food>=6);A.ok(start.materialRoom.wood>=7);A.ok(start.materialRoom.grain>=3)}else A.ok(start.storage[0]<start.storage[1]);
  A.equal(start.speed,1);A.equal(start.allowed,true);
  if(blocked){
   // Observe the actual old hang at ordinary speed without failing a successful diagnostic.
   await waitOrdinary(o.page,start.elapsed+18);
   await pause(o.page);
   const end=await read(o.page);
   A.deepEqual(end.payloads.map(w=>[w.id,w.carry,w.reason]),[
     [2,{food:6},'Storage route blocked · retrying'],[3,{wood:7},'Storage route blocked · retrying']
   ]);
   A.deepEqual(end.drops,[]);
   A.deepEqual([...new Set(end.rejected.map(e=>e.id))].sort(),supplyIds);
   countStock(start,end,{});matchingScene(real,end);clean(o);
   t.diagnostic('ordinary exact baseline '+JSON.stringify(stateReport(start,end)));return;
  }
  A.ok(start.approaches.length>0);A.equal(start.cacheStable,true);
  await waitForBothCargo(o.page);
  await waitOrdinary(o.page,(await read(o.page)).elapsed+1.5);
  await pause(o.page);
  const end=await read(o.page);
  verifyPaidPackets(o,real,start,end,'Town Hall');
  A.equal(end.isFallback,disable);
  t.diagnostic('ordinary exact candidate '+JSON.stringify(stateReport(start,end)));
 });
}
if(!blocked){
 test('ordinary free supply-chest approach still takes priority with a farm and Town Hall',{timeout:70000},async t=>{
  const clear=structuredClone(real);
  const farm=clear.buildings.find(b=>b.type==='farm');
  // Synthetic positive control: preserve farm and resident jobs, but give the
  // usual crate a clear approach in already-owned territory.
  Object.assign(farm,{x:4,z:-5.5});
  const o=await boot(t,clear),start=await read(o.page);
  A.ok(start.freeChest>0);
  await waitForBothCargo(o.page);await pause(o.page);
  const end=await read(o.page);
  verifyPaidPackets(o,clear,start,end,'Town supplies');
  t.diagnostic('ordinary normal chest '+JSON.stringify(stateReport(start,end)));
 });
 test('a walled-off Town Hall still cannot receive cargo through an occupied choke',{timeout:70000},async t=>{
  const seal=structuredClone(real);
  // Synthetic negative control: walls join the two existing houses immediately
  // north of the Hall, closing the only remaining supply-side doorway.
  for(const x of [-1,0,1])seal.buildings.push({id:seal.seq++,type:'wall',x,z:-3,realm:'Overworld',progress:1,hp:100,level:1});
  const o=await boot(t,seal),start=await read(o.page);
  A.equal(start.freeChest,0);A.deepEqual(start.approaches,[]);
  await waitOrdinary(o.page,start.elapsed+12);await pause(o.page);
  const end=await read(o.page);
  A.deepEqual(end.drops,[]);
  A.deepEqual(end.payloads.map(w=>[w.id,w.carry,w.reason]),[
    [2,{food:6},'Storage route blocked · clear a path or bridge'],[3,{wood:7},'Storage route blocked · clear a path or bridge']
  ]);
  A.deepEqual(end.payloads.map(w=>[w.x,w.z]),start.payloads.map(w=>[w.x,w.z]),'cargo carriers did not cross occupied land or teleport');
  countStock(start,end,{});matchingScene(seal,end);clean(o);
  t.diagnostic('ordinary synthetic closed choke '+JSON.stringify(stateReport(start,end)));
 });
}
