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



async function denseVillage(p){
 return p.evaluate(()=>{
  S.day=8;S.time=5.05;S.elapsed=3897;S.autoSkipNight=false;S.events=[];
  S.owned.Overworld=['0,0','-1,0','1,0','0,1','-1,1'];
  S.workers=[...Array(4)].map((_,i)=>newWorker(i));
  const home=(id,x)=>({id,type:'house',x,z:-5.5,realm:R(),rotation:0,hp:100,progress:1,level:1});
  const depot={...home(40,-6.5),type:'storage',level:2},hall={...home(41,0),type:'civic',z:-.35};
  S.buildings=[...[-14.5,-10.5,-2.5,1.5,5.5,9.5,13.5,17.5,21.5].map((x,i)=>home(10+i,x)),depot,hall];
  Object.assign(S.r,{wood:80,stone:40,food:45});
  Object.assign(S.workers[1],{x:4.14,z:-14.14,role:'Miner',primaryRole:'Miner',homeId:13,phase:'return',carry:{food:6},sleepState:'going',sleepHome:13,sleepSince:S.elapsed-100,sleepFallback:true});
  Object.assign(S.workers[2],{x:4.2,z:-12.2,role:'Woodcutter',primaryRole:'Woodcutter',homeId:15,phase:'return',carry:{wood:7},sleepState:'going',sleepHome:15,sleepSince:S.elapsed-100,sleepFallback:true});
  S.progression.tutorialDismissed=true;navRevision++;saveGame(true);renderUI();
  return S.workers[1].id
 })
}
test('old dense village layout has a genuine longer route when the local route rejects it',async t=>{
 const {p}=await launch(t);
 await denseVillage(p);
 const out=await p.evaluate(async()=>{
  const w=S.workers[1],p=depotFrontApproaches(buildings().find(b=>b.type==='storage'))[0];
  const wait=async t=>{for(let i=0;i<800&&!t.done;i++)await new Promise(r=>setTimeout(r,5));return t.result};
  const local=await wait(requestLandRoute(w,p));
  const wide=await wait(requestLandRoute(w,p,44));
  const bed=await wait(requestLandRoute(w,buildingEntrance(bedroom(w),.6),44));
  return {local:!!local,wide:wide?.final,beyond:Math.max(...(wide?.route||[]).map(q=>dist2(q,w))),bed:bed?.final,free:storageFree(),front:p.front}
 });
 assert.deepEqual({local:out.local,wide:out.wide,bed:out.bed,front:out.front},{local:false,wide:true,bed:true,front:true});
 assert.ok(out.free>300&&out.beyond>20,JSON.stringify(out));
});

for(const mobile of [false,true])test('old Day 8 save reaches bed and then delivers intact via the storage front '+(mobile?'on touch':'on desktop'),{timeout:50000},async t=>{
 const {p,errors}=await launch(t,mobile),id=await denseVillage(p);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();renderUI()});
 const night=await p.evaluate(async id=>{
  const w=S.workers.find(q=>q.id===id),from={x:w.x,z:w.z},seen=new Set(),goods={...w.carry},doors=sleepDoorApproaches(bedroom(w));
  let far=0;
  for(let i=0;i<1350&&w.sleepState!=='indoors'&&w.sleepState!=='camp';i++){
   S.elapsed+=.08;workerTick(w,.08);far=Math.max(far,dist2(w,from));seen.add(workerStatus(w));
   if(i%4===0)await new Promise(r=>setTimeout(r,0));
  }
  return {far,state:w.sleepState,where:w.sleepHome,goods,carry:w.carry,seen:[...seen],doors};
 },id);
 assert.equal(night.state,'indoors',JSON.stringify(night));assert.equal(night.where,13);
 assert.ok(night.far>20,JSON.stringify(night));assert.deepEqual(night.carry,{food:6});
 assert.ok(night.seen.includes('Heading to bed'),JSON.stringify(night.seen));
 const day=await p.evaluate(async id=>{
  const w=S.workers.find(q=>q.id===id),peer=S.workers[2],loaded=[w,peer];
  S.time=10;const food=S.r.food,wood=S.r.wood;
  const targets=new Set();
  for(let i=0;i<1450&&loaded.some(q=>q.carry);i++){
   S.elapsed+=.08;
   for(const q of loaded){
    if(q.carry)workerTick(q,.08);
    if(q.dropChoice)targets.add((q.dropChoice.front?'front:':'other:')+q.dropChoice.depot);
   }
   if(i%4===0)await new Promise(r=>setTimeout(r,0));
  }
  return {food:S.r.food-food,wood:S.r.wood-wood,remaining:loaded.map(q=>q.carry),targets:[...targets],status:loaded.map(workerStatus)};
 },id);
 assert.deepEqual(day.remaining,[null,null],JSON.stringify(day));assert.deepEqual(day.targets,['front:40']);
 assert.deepEqual([day.food,day.wood],[7,8]);assert.deepEqual(errors,[]);
});

test('a real walled-in worker reports blocked routes, keeps cargo, and walks out after an entrance opens', {timeout:55000},async t=>{
 const {p,errors}=await launch(t,true),id=await denseVillage(p);
 const result=await p.evaluate(async id=>{
  const w=S.workers.find(q=>q.id===id);
  Object.assign(w,{x:4,z:-14});const origin={x:w.x,z:w.z};const ring=[];
  for(let x=2;x<=6;x++)for(let z=-16;z<=-12;z++)if(x===2||x===6||z===-16||z===-12)ring.push({id:100+x*30-z,type:'wall',hp:100,progress:1,level:1,x,z,realm:R()});
  S.buildings.push(...ring);navRevision++;
  async function advance(limit,goal){
   for(let i=0;i<limit&&!goal();i++){S.elapsed+=.1;workerTick(w,.1);if(i%4===0)await new Promise(r=>setTimeout(r,0))}
  }
  await advance(450,()=>/Bed and camp routes blocked|Resting safely outdoors/.test(workerStatus(w)));
  const atNight=workerStatus(w),stillHere=dist2(w,origin)<.05;
  S.time=10;
  await advance(650,()=>/Storage route blocked/.test(workerStatus(w)));
  const withLoad=w.carry,atDawn=workerStatus(w);
  S.buildings=S.buildings.filter(b=>!(b.type==='wall'&&b.z===-12&&b.x>=3&&b.x<=5));navRevision++;
  const food=S.r.food;
  await advance(1500,()=>!w.carry);
  return {atNight,atDawn,withLoad,stillHere,after:!!w.carry,wood:S.r.food-food,walk:w.walkDistance};
 },id);
 assert.match(result.atNight,/Bed and camp routes blocked|Resting safely outdoors/);
 assert.match(result.atDawn,/Storage route blocked/);
 assert.deepEqual(result.withLoad,{food:6});assert.ok(result.stillHere&&!result.after&&result.wood===7&&result.walk>20,JSON.stringify(result));
 assert.deepEqual(errors,[]);
});

test('Villager details distinguish blocked, checking and actual storage assignments for carried materials',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  const w=S.workers[0];w.carry={redstone:5,stone:2};w.phase='return';w.waitReason='Storage route blocked · clear a path or bridge';inspectWorker(w.id);
 });
 const panel=p.locator('#selection');
 await panel.getByText('Task details',{exact:true}).click();
 await panel.getByText('No reachable storage · load kept',{exact:true}).waitFor();
 await panel.getByText('Connect a path or bridge to a storage entrance. The villager keeps the load.',{exact:true}).waitFor();
 await p.evaluate(()=>{const w=S.workers[0];w.dropChecking=true;w.waitReason='Checking routes to storage';renderSelection(true)});
 await panel.getByText('Checking storage routes',{exact:true}).waitFor();
 await p.evaluate(()=>{const w=S.workers[0];w.dropChecking=false;w.dropChoice={chest:true};w.waitReason='Delivering to Town supplies';renderSelection(true)});
 await panel.getByText('Town supplies',{exact:true}).waitFor();
 assert.deepEqual(await p.evaluate(()=>S.workers[0].carry),{redstone:5,stone:2});assert.deepEqual(errors,[]);
});

test('Automatic wild work beyond the claim waits for a material-compatible real return route',async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(async()=>{
  S.time=8;S.owned.Overworld=['0,0','0,1','0,2'];
  const w=S.workers[0];Object.assign(w,{x:-5,z:42.5,role:'Woodcutter',primaryRole:'Woodcutter'});
  const nearby=baseNodes('Overworld').filter(n=>!own(n.x,n.z)&&n.x>=-12&&n.x<=9&&n.z>40&&n.z<55).sort((a,b)=>dist2(w,a)-dist2(w,b));
  const wood=nearby.find(n=>n.type==='wood'),stone=nearby.find(n=>['stone','redstone','ore'].includes(n.type));if(!wood||!stone)throw Error('need forest and minerals');
  for(const n of baseNodes('Overworld'))if(n!==wood&&n!==stone)S.cleared[n.id]=true;navRevision++;
  const choose=async(n,role)=>{
   let check;
   for(let i=0;i<560;i++){S.elapsed+=.05;check=probeGatheringJob(w,[n],role);if(check.status==='ready'||check.status==='unloadBlocked')return check.status;if(i%2===0)await new Promise(r=>setTimeout(r,4))}
   return check?.status
  };
  const noRoute=await choose(wood,'Woodcutter');
  S.buildings.push({id:841,type:'lumber',x:-4,z:35.5,realm:'Overworld',hp:100,progress:1,level:1,rotation:0});navRevision++;
  const lumber=await choose(wood,'Woodcutter'),notMiner=await choose(stone,'Miner');
  for(let z=6;z<20;z++)if(wet(-4,z))S.roads.push({x:-4,z,realm:'Overworld',type:'bridge',material:'cobblebridge'});navRevision++;
  const bridge=await choose(stone,'Miner');
  const before=routeMetrics.searches;
  for(let i=0;i<80;i++)probeGatheringJob(w,[stone],'Miner');
  return {noRoute,lumber,notMiner,bridge,newRequests:routeMetrics.searches-before,carrying:w.carry??null};
 });
 assert.deepEqual(r,{noRoute:'unloadBlocked',lumber:'ready',notMiner:'unloadBlocked',bridge:'ready',newRequests:0,carrying:null});
 assert.deepEqual(errors,[]);
});
test('An unresolved return probe does not prevent a second automatic target whose return is verified',async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(async()=>{
  S.time=8;S.owned.Overworld=['0,0','0,1','0,2'];
  const w=S.workers[0];Object.assign(w,{x:-5,z:42.5,role:'Woodcutter',primaryRole:'Woodcutter'});
  const wood=baseNodes('Overworld').filter(n=>n.type==='wood'&&!own(n.x,n.z)&&n.x>=-7&&n.x<=0&&n.z>41&&n.z<49).sort((a,b)=>dist2(a,w)-dist2(b,w)).slice(0,2);
  if(wood.length<2)throw Error('need two outside targets');
  for(const n of baseNodes('Overworld'))if(!wood.includes(n))S.cleared[n.id]=true;navRevision++;
  const original=gatheringReturnStatus;gatheringReturnStatus=n=>n===wood[0]?'checking':'ready';
  try{
   let chosen;
   for(let i=0;i<350&&!chosen;i++){
    const check=probeGatheringJob(w,wood,'Woodcutter');
    chosen=check.target?.id;if(i%2===0)await new Promise(r=>setTimeout(r,5));
   }
   return {chosen,expected:wood[1].id}
  }finally{gatheringReturnStatus=original}
 });
 assert.equal(r.chosen,r.expected);assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('worker diagnostics enable only the actual safe route retry on '+(mobile?'320px touch':'desktop'),{timeout:80000},async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
 const id=await p.evaluate(()=>{
  const w=S.workers[0];
  speed=0;S.time=12;S.autoSkipNight=false;S.progression.tutorialDismissed=true;S.progression.onboardingGraduated=true;S.storageMaterialLimits={wood:1000};
  S.buildings.push({id:79,type:'windmill',realm:R(),x:8,z:4,rotation:0,progress:1,hp:100,level:1});
  Object.assign(w,{role:'Miner',primaryRole:'Miner',phase:'return',carry:{food:6},sleepState:'going',sleepHome:31,waitReason:'Heading to bed'});
  inspectWorker(w.id);return w.id
 });
 await act(p.locator('#selection').getByRole('button',{name:'Help',exact:true}));
 const dialog=p.locator('#dialog'),button=dialog.locator('#workerRouteRetry'),reason=dialog.locator('#workerRouteReason');
 await dialog.getByRole('heading',{name:/Work status/}).waitFor();
 assert.equal(await button.isDisabled(),true);assert.match(await reason.innerText(),/heading to bed/);
 const set=extra=>p.evaluate(({id,extra})=>{
  speed=0;const w=S.workers.find(w=>w.id===id);Object.assign(w,extra);refreshWorkerDiagnostics();
  return {disabled:document.getElementById('workerRouteRetry').disabled,reason:document.getElementById('workerRouteReason').textContent};
 },{id,extra});
 let current=await set({sleepState:null,mineEntry:{id:77}});
 assert.equal(current.disabled,true);assert.match(current.reason,/mine manages/);
 current=await set({mineEntry:null,ferryOrder:{id:78}});
 assert.equal(current.disabled,true);assert.match(current.reason,/harbour journey/);
 current=await set({ferryOrder:null,manualOrder:{kind:'tree',previous:'Miner'}});
 assert.equal(current.disabled,true);assert.match(current.reason,/Work orders/);
 await set({manualOrder:null,role:'Miller',primaryRole:'Miller',workplaceId:79,carry:{food:6},phase:'return'});
 assert.equal(await button.innerText(),'Retry delivery route');assert.equal(await button.isEnabled(),true);
 assert.deepEqual(await p.evaluate(id=>{
  const w=S.workers.find(w=>w.id===id);w.sleepState='going';const accepted=retryWorkerJob(id);
  return {accepted,sleep:w.sleepState,cargo:w.carry,disabled:document.getElementById('workerRouteRetry').disabled};
 },id),{accepted:false,sleep:'going',cargo:{food:6},disabled:true});
 await set({sleepState:null,role:'Miller',primaryRole:'Miller',workplaceId:79,waitReason:'Storage route blocked',dropRetry:9999,dropFailures:{old:9999},dropChecking:true});
 await act(button);
 const rerouted=await p.evaluate(id=>{
  const w=S.workers.find(w=>w.id===id);
  return [w.role,w.primaryRole,w.phase,w.carry,w.dropRetry??null,w.dropFailures??null,w.dropChecking??null,w.waitReason];
 },id);
 assert.deepEqual(rerouted,['Miller','Miller','return',{food:6},null,null,null,'Retrying delivery route']);
 await set({role:'Woodcutter',primaryRole:'Woodcutter',phase:'seek',carry:null,target:{id:'failed'},jobFailures:{old:9999},jobRetryAt:9999});
 assert.equal(await button.innerText(),'Retry gathering route');assert.equal(await button.isEnabled(),true);
 await act(button);
 assert.deepEqual(await p.evaluate(id=>{
  const w=S.workers.find(w=>w.id===id);return [w.target,w.jobRetryAt,w.jobFailures??null,w.waitReason];
 },id),[null,0,null,'Retrying gathering route']);
 await set({role:'Smith',primaryRole:'Smith'});
 assert.equal(await button.isDisabled(),true);assert.match(await reason.innerText(),/profession does not use a gathering route/);
 assert.deepEqual(errors,[]);
});
