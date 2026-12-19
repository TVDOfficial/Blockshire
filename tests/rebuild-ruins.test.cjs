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

for(const mobile of [false,true])test('old destroyed Cottage can queue unpaid, explain the blocker and rebuild once on '+(mobile?'touch':'desktop'),{timeout:100000},async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click(),panel=p.locator('#selection');
 const cost=await p.evaluate(()=>{
  speed=0;S.day=24;S.time=12;S.events=[];S.incoming=null;S.progression.tutorialDismissed=true;S.progression.chapter=1;S.seq=500;
  S.owned.Overworld=['0,0','1,0','0,-1','1,-1'];worldBounds();S.roads=[];
  for(const n of makeNodes(R()))if(n.type!=='animals'&&Math.abs(n.x)<14&&n.z>=-12&&n.z<4)permanentlyClear(n);
  for(let x=-10;x<=14;x++)for(let z=-12;z<=3;z++)if(!wet(x,z))S.terrainEdits[R()+':'+x+','+z]=0;
  const cottage={id:98,type:'house',x:6.5,z:-5.5,realm:R(),progress:1,hp:0,rotation:2,level:2};
  S.buildings=[cottage];S.roads=[{x:7,z:-5,type:'road',realm:R()}];
  const [w]=S.workers;Object.assign(w,{x:0,z:-5,role:'Idle',primaryRole:'Idle',target:null,phase:'seek'});
  S.r.wood=1;S.r.stone=0;navRevision++;saveGame(true);selectBuilding(98);
  return rebuildCost(cottage);
 });
 await panel.getByText('Cause unknown',{exact:true}).waitFor();
 assert.match(await panel.innerText(),/Keep existing roads clear · X 7 · Z -5/);
 assert.match(await panel.innerText(),new RegExp('Need '+(cost.wood-1)+' wood.*'+cost.stone+' stone'));
 const queue=panel.getByRole('button',{name:'Queue rebuild',exact:true});
 assert.equal(await queue.isEnabled(),true);
 await act(queue);
 await panel.getByText('Rebuild queued',{exact:true}).waitFor();
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.r.stone,S.buildings[0].hp,!!S.buildings[0].rebuildRequest]),[1,0,0,true]);
 await act(panel.getByRole('button',{name:'Cancel queued rebuild'}));
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.r.stone,!!S.buildings[0].rebuildRequest]),[1,0,false]);
 await act(queue);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();selectBuilding(98)});
 await panel.getByText('Rebuild queued',{exact:true}).waitFor();
 await p.evaluate(()=>{
  S.roads=[];S.r.wood=100;S.r.stone=100;navRevision++;renderSelection(true);
 });
 assert.match(await panel.innerText(),/Waiting for an available Builder/);
 await p.evaluate(()=>{
  const b=S.buildings.find(q=>q.id===98),w=S.workers[0],pos=buildingEntrance(b,.68);
  for(const x of [5,6,7,8])S.buildings.push({id:S.seq++,x,z:Math.round(pos.z),type:'wall',realm:R(),progress:1,hp:100});
  Object.assign(w,{x:1,z:-6,role:'Builder',primaryRole:'Builder',phase:'seek',carry:null});
  navRevision++;renderSelection(true)
 });
 assert.match(await panel.innerText(),/Cottage entrance · X [0-9]+ · Z -[0-9]+/);
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.r.stone,S.buildings[0].hp]),[100,100,0]);
 await p.evaluate(()=>{
  S.buildings=S.buildings.filter(b=>b.type!=='wall');navRevision++;renderSelection(true);
 });
 const progress=await p.waitForFunction(()=>{
  const b=S.buildings.find(b=>b.id===98),w=S.workers[0];
  for(let j=0;j<3;j++){S.elapsed+=.08;workerTick(w,.08)}
  return b.hp>0?{x:w.x,z:w.z,wood:S.r.wood,stone:S.r.stone}:false
 },null,{timeout:26000,polling:16});
 assert.equal((await progress.jsonValue()).wood,100-cost.wood);
 const after=await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===98),w=S.workers[0],front=builderAtFront(b,w,.20);
  for(let i=0;i<8;i++){S.elapsed+=.1;workerTick(w,.1)}
  const saved=JSON.parse(localStorage.getItem('blockshire-save-v2')).buildings.find(b=>b.id===98);
  return {id:b.id,front,level:b.level,rotation:b.rotation,queued:!!b.rebuildRequest,cost:b.paidCost,stocks:[S.r.wood,S.r.stone],stockOnDisk:saved.paidCost,active:w.buildSite}
 });
 assert.deepEqual(after,{id:98,front:true,level:2,rotation:2,queued:false,cost,stocks:[100-cost.wood,100-cost.stone],stockOnDisk:cost,active:98});
 assert.deepEqual(errors,[]);
});

test('Queued cottage rebuilds and urgent repairs get the next Builder without interrupting work or cargo',{timeout:80000},async t=>{
 const {p,errors}=await launch(t);
 const fixture=await p.evaluate(()=>{
  speed=0;S.day=27;S.time=14;S.events=[];S.roads=[];S.progression.chapter=2;S.progression.tutorialDismissed=true;
  S.owned.Overworld=['0,0','1,0','-1,0','0,-1','1,-1','-1,-1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  for(let x=-14;x<=14;x++)for(let z=-16;z<=5;z++)if(!wet(x,z))S.terrainEdits[R()+':'+x+','+z]=0;
  const make=(id,type,x,z,hp=100,progress=1)=>({id,type,x,z,realm:R(),hp,progress,fire:0,level:1,rotation:0});
  const ruined={...make(98,'house',6.5,-6.5,0),level:2,rebuildRequest:{requestedAt:S.elapsed-75}},
   healthy=make(16,'house',-8.5,-7.5),repair=make(21,'house',-4.5,-10.5,55),
   old=make(22,'bench',12,-6,0),active={...make(601,'road',-4,-4,100,.35),priority:3},
   waiting={...make(602,'road',8,-2,100,0),priority:3};
  old.rebuildRequest={requestedAt:S.elapsed-200};
  S.buildings=[ruined,healthy,repair,old,active,waiting];S.seq=620;
  S.workers=Array.from({length:4},(_,i)=>({...newWorker(i),name:'Builder '+i,role:'Builder',primaryRole:'Builder',x:5+i*.4,z:-1,phase:'seek'}));
  const [busy,carrying,free,spare]=S.workers;
  busy.buildSite=active.id;busy.x=-4;busy.z=-3;
  carrying.phase='return';carrying.carry={wood:4};
  Object.assign(spare,{x:-4.5,z:-5.5});
  S.r.wood=130;S.r.stone=120;navRevision++;
  const ready=ruinRebuildError(ruined),row=ruinsRebuildMarkup(ruined),damage=homeRepairMarkup(repair);
  workerTick(busy,.01);const still=busy.buildSite;
  const keepCargo=playerRebuildTick(carrying,.01)===false&&carrying.carry?.wood===4;
  workerTick(free,.01);const selected=playerRebuildWalks.get(free)?.site.id;
  builderTick(spare,.01);const next=spare.buildSite;
  return {ready,row,damage,still,keepCargo,selected,next,oldRequest:!!old.rebuildRequest,healthy:healthy.hp,prices:rebuildCost(ruined)};
 });
 assert.equal(fixture.ready,'');assert.match(fixture.row,/Priority rebuild/);assert.match(fixture.damage,/Urgent home repair/);
 assert.equal(fixture.still,601);assert.equal(fixture.keepCargo,true);assert.equal(fixture.selected,98);assert.equal(fixture.next,21);
 assert.equal(fixture.oldRequest,true);assert.equal(fixture.healthy,100);
 const paid=await p.waitForFunction(()=>{
  const later=S.buildings.find(b=>b.id===98),active=S.buildings.find(b=>b.id===601),w=S.workers[2];
  for(let i=0;i<4;i++){
   S.elapsed+=.06;
   if(!window.testRoadRevision&&playerRebuildWalks.get(w)?.point){
    finishBuilding(active);window.testRoadRevision=true;
   }
   workerTick(w,.06);
  }
  return later.hp>0?{active:w.buildSite,front:builderAtFront(later,w,.20),wood:S.r.wood,stone:S.r.stone,
   paid:later.paidCost,revision:window.testRoadRevision,roadStillWaiting:S.buildings.find(b=>b.id===602).progress===0}:false
 },null,{timeout:28000,polling:16});
 const data=await paid.jsonValue();
 assert.deepEqual(data,{active:98,front:true,wood:130-fixture.prices.wood,stone:120-fixture.prices.stone,paid:fixture.prices,revision:true,roadStillWaiting:true});
 assert.deepEqual(errors,[]);
});

test('An idle Woodcutter with Adviser-assigned Builder backup takes a real queued home despite cooldown',{timeout:80000},async t=>{
 const {p,errors}=await launch(t),panel=p.locator('#selection');
 const data=await p.evaluate(()=>{
  S.day=34;S.time=9.93;S.elapsed=17966.194;S.events=[];S.roads=[];S.incoming=null;S.progression.chapter=2;
  S.owned.Overworld=['0,0','1,0','-1,0','0,-1','1,-1','-1,-1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  for(let x=-23;x<=14;x++)for(let z=-16;z<=6;z++)if(!wet(x,z))S.terrainEdits[R()+':'+x+','+z]=0;
  const h={id:98,type:'house',x:-18.5,z:-5.5,realm:R(),progress:1,hp:0,rotation:0,level:2,style:2};
  const w={...newWorker(35),id:36,name:'Willow',role:'Woodcutter',primaryRole:'Woodcutter',backupRole:'Builder',mayorBackup:true,
   x:-2.80064,z:5,phase:'seek',backupBlockedSince:17839.962,backupCheck:18028.1578,backupNext:18028,
   waitReason:'No available resources within gathering range'};
  const busy={...newWorker(36),role:'Builder',primaryRole:'Builder',carry:{wood:4},phase:'return',x:-2,z:2};
  S.workers=[w,busy];S.buildings=[h];S.r.wood=21;S.r.stone=4;navRevision++;
  selectBuilding(h.id);return rebuildCost(h)
 });
 await panel.getByRole('button',{name:'Queue rebuild'}).click();
 const holds=await p.evaluate(cost=>{
  const [w,busy]=S.workers,b=S.buildings[0],desc=()=>pendingRebuildStatus(b);
  const onShort=backupRebuildText(w);
  S.r.wood=cost.wood;S.r.stone=cost.stone;S.events=[{realm:'Overworld',hp:12}];
  const attack=desc(),noAttackWork=playerRebuildTick(w,.1)===false&&b.hp===0;
  S.events=[];S.time=19.04;const dusk=desc(),noDuskWork=playerRebuildTick(w,.1)===false&&b.hp===0;
  S.time=9.93;
  // A route probe can report the primary ready while the worker is still
  // idle. The explicit player order must not depend on that planner's result.
  const ordinary=professionReady;let asked=false;professionReady=(person,role)=>{
   if(person===w&&role==='Woodcutter'){asked=true;return true}
   return ordinary(person,role)
  };
  const claimed=playerRebuildTick(w,.1)&&playerRebuildWalks.get(w)?.site===b;
  professionReady=ordinary;
  return {onShort,attack,noAttackWork,dusk,noDuskWork,claimed,asked,cargo:busy.carry,cost:b.rebuildRequest?.cost};
 },data);
 assert.match(holds.onShort,/Need \d+ wood.*\d+ stone/i);assert.match(holds.attack,/attack ends/i);assert.match(holds.dusk,/daylight/i);
 assert.ok(holds.noAttackWork&&holds.noDuskWork&&holds.claimed&&!holds.asked);assert.deepEqual(holds.cargo,{wood:4});assert.deepEqual(holds.cost,data);
 const started=await p.waitForFunction(()=>{
  const b=S.buildings[0],w=S.workers[0];for(let j=0;j<4;j++){S.elapsed+=.07;workerTick(w,.07)}
  return b.progress>0&&b.hp>0?{role:w.role,primary:w.primaryRole,backup:w.backupActive,id:w.buildSite,front:builderAtFront(b,w,.20),stocks:[S.r.wood,S.r.stone],cost:b.paidCost}:false
 },null,{timeout:26000,polling:16});
 assert.deepEqual(await started.jsonValue(),{role:'Builder',primary:'Woodcutter',backup:true,id:98,front:true,stocks:[0,0],cost:data});
 const pause=await p.evaluate(()=>{
  const b=S.buildings[0],w=S.workers[0],before=b.progress;S.events=[{realm:'Overworld',hp:10}];for(let i=0;i<4;i++){S.elapsed+=.1;workerTick(w,.1)}
  return {paused:b.progress===before,priority:w.priorityBuildId,hold:w.waitReason,stillPaid:b.paidCost,repeated:b.rebuildRequest!=null};
 });
 assert.ok(pause.paused&&!pause.repeated);assert.equal(pause.priority,98);assert.match(pause.hold,/attack/i);assert.deepEqual(pause.stillPaid,data);
 const resumed=await p.waitForFunction(()=>{
  const b=S.buildings[0],w=S.workers[0];S.events=[];S.time=14;
  for(let j=0;j<4;j++){S.elapsed+=.09;workerTick(w,.09)}
  return b.progress===1?{stocks:[S.r.wood,S.r.stone],marker:b.playerRebuildOrder||false}:false
 },null,{timeout:26000,polling:16});
 assert.deepEqual(await resumed.jsonValue(),{stocks:[0,0],marker:false});
 assert.deepEqual(errors,[]);
});
