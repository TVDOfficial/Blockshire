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

test('A Village adviser builds two-wide local roads and repairs within approved surpluses', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const fixture=await p.evaluate(()=>{
  S.progression.chapter=1;kingdomState().rank=1;S.day=2;S.time=10;S.events=[];S.r={...S.r,wood:200,stone:190,food:200,gold:150,quartz:150};
  S.buildings=[];S.roads=[];const town=townPosition(),a=S.workers[0];
  const hall={...town,id:400,type:'civic',realm:'Overworld',progress:1,hp:100,fire:0,level:1,rotation:0};S.buildings.push(hall);
  const builder=newWorker(401);Object.assign(builder,townLocal(0,2.6),{id:401,name:'Nora Builder',realm:'Overworld',hp:100,role:'Builder',primaryRole:'Builder',phase:'seek'});S.workers=[a,builder];S.seq=450;navRevision++;
  let chosen;
  for(let d=5;d<=10&&!chosen;d++)for(let off=-4;off<=4&&!chosen;off++)for(const rot of [2,1,3,0]){
   const x=Math.round(town.x+off),z=Math.round(town.z+d);if(canBuild('house',x,z,null,null,rot))continue;
   const b={x,z,id:402,type:'house',realm:'Overworld',progress:1,hp:100,fire:0,level:1,rotation:rot};S.buildings.push(b);navRevision++;
   const plan=mayorAccessPlan('house',b,false,true);
   if(plan&&plan.length>=4&&plan.some(q=>plan.some(r=>r.x===q.x+1&&r.z===q.z)&&plan.some(r=>r.x===q.x&&r.z===q.z+1)&&plan.some(r=>r.x===q.x+1&&r.z===q.z+1))){chosen=b;break}
   S.buildings.pop();navRevision++;
  }
  if(!chosen)throw Error('No legal two-wide road fixture');
  openGovernance();return {house:chosen.id,adviser:a.id,builder:builder.id};
 });
 await p.locator('#mayorCandidate').selectOption(String(fixture.adviser));
 await p.getByRole('button',{name:'Appoint',exact:true}).click();
 await p.getByRole('button',{name:'Planning',exact:true}).click();
 await p.getByRole('switch',{name:'Build roads and bridges'}).waitFor();
 assert.equal(await p.getByRole('switch',{name:'Build roads and bridges'}).getAttribute('aria-checked'),'true');
 await p.getByLabel('Approved path material').selectOption('quartz');
 const locked=await p.evaluate(()=>{mayorTick();const g=governance();return [g.roadStatus,S.buildings.filter(b=>ROAD_TYPES.has(b.type)).length,mayorDelegationUnlocked()]});
 assert.match(locked[0],/not unlocked/i);assert.equal(locked[1],0);assert.equal(locked[2],false);
 await p.getByLabel('Approved path material').selectOption('road');
 const reserved=await p.evaluate(()=>{
  const reserve=adviserReserves().wood;S.r.wood=reserve;mayorTick();
  return {left:S.r.wood,reserve,status:governance().roadStatus,count:S.buildings.filter(b=>b.type==='road').length};
 });
 assert.equal(reserved.left,reserved.reserve);assert.equal(reserved.count,0);assert.match(reserved.status,/saving/i);
 await p.getByLabel('Approved path material').selectOption('auto');
 const built=await p.evaluate(()=>{
  S.r.wood=200;S.r.stone=200;S.r.quartz=60;mayorTick();
  const jobs=S.buildings.filter(b=>ROAD_TYPES.has(b.type)),left={...S.r};
  const twice=jobs.some(q=>jobs.some(r=>r.x===q.x+1&&r.z===q.z)&&jobs.some(r=>r.x===q.x&&r.z===q.z+1)&&jobs.some(r=>r.x===q.x+1&&r.z===q.z+1));
  const connected=jobs.every(q=>jobs.some(r=>Math.abs(r.x-q.x)+Math.abs(r.z-q.z)===1));
  return {tiers:[...new Set(jobs.map(b=>b.type))],n:jobs.length,twice,connected,left,action:governance().actions[0],bridges:S.buildings.filter(b=>isBridge(b.type)).length}
 });
 assert.ok(built.twice&&built.connected);assert.deepEqual(built.tiers,['cobble']);assert.equal(built.left.stone,200-2*built.n);assert.equal(built.left.wood,200);assert.equal(built.bridges,0);assert.match(built.action,/queued/i);
 const repaired=await p.evaluate(async({house,builder})=>{
  for(const road of S.buildings.filter(b=>ROAD_TYPES.has(b.type)))finishBuilding(road);
  const h=S.buildings.find(b=>b.id===house),w=S.workers.find(w=>w.id===builder),g=governance();h.hp=74;
  const before={...S.r};S.elapsed+=10;g.next=0;mayorTick();
  const sent=w.buildSite===h.id&&g.recoveryStatus.includes('repair'),spot=builderApproaches(w,h).find(q=>exactRoute(w,q)!==null);
  if(spot)Object.assign(w,spot);
  for(let i=0;i<100&&h.hp<100;i++){S.elapsed+=.1;builderTick(w,.1);if(i%8===0)await new Promise(r=>setTimeout(r,25))}
  const done=h.hp===100,spent=[before.wood-S.r.wood,before.stone-S.r.stone];
  h.hp=70;clearBuildJob(w);S.r.stone=adviserReserves().stone;S.elapsed+=10;mayorTick();
  const kept=w.buildSite==null&&S.r.stone===adviserReserves().stone&&/saving/i.test(g.recoveryStatus);
  openGovernance();return {sent,done,spent,kept}
 },fixture);
 assert.deepEqual(repaired,{sent:true,done:true,spent:[3,3],kept:true});
 await p.getByRole('button',{name:'Activity',exact:true}).click();
 await p.getByText(/Saving wood and stone for repairs/).waitFor();
 assert.deepEqual(errors,[]);
});

test('Adviser repairs only standing buildings, in daylight and after the attack; damage remains visible',{timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const checks=await p.evaluate(async()=>{
  S.progression.chapter=1;kingdomState().rank=1;S.day=2;S.time=10;S.events=[];
  S.r={...S.r,wood:200,stone:200,food:160,gold:150};
  const town=townPosition(),a=S.workers[0],g=governance();
  Object.assign(a,{role:'Mayor',primaryRole:'Mayor'});g.mayorId=a.id;g.policies.repairs=true;
  const w=newWorker(701);Object.assign(w,townLocal(0,2.6),{id:701,realm:'Overworld',role:'Builder',primaryRole:'Builder',phase:'seek'});S.workers=[a,w];
  const mk=(type,id,x,z,hp=100)=>({x,z,id,type,realm:'Overworld',hp,progress:1,level:1,rotation:0,fire:0});
  S.buildings=[mk('civic',700,town.x,town.z)];S.roads=[];navRevision++;
  let h=null;for(let d=4;d<=12&&!h;d++)for(let off=-5;off<=5&&!h;off++){
   const x=Math.round(town.x+off),z=Math.round(town.z+d);if(canBuild('house',x,z,null,null,0))continue;
   h=mk('house',702,x,z,54);S.buildings.push(h);navRevision++;
   if(!builderApproaches(w,h).some(p=>exactRoute(w,p)!==null)){S.buildings.pop();h=null;navRevision++}
  }
  if(!h)throw Error('No cottage with front access.');
  const safe=mk('house',703,h.x+5,h.z,100),ruin=mk('house',704,h.x-5,h.z,0);
  S.buildings.push(safe,ruin);navRevision++;
  worldObjects();distance=25;target=[h.x,ground(h.x,h.z)+1,h.z];selected=null;moveId=null;overlayKey='';
  const bars=buildingConditionBars().map(r=>r.damage.id);
  const crackCount=b=>{const d=batches(()=>modelBuilding(b));let n=0;for(let i=0;i<d.length;i+=9)if(Math.abs(d[i+6]-52/255)<.0001&&Math.abs(d[i+7]-38/255)<.0001&&Math.abs(d[i+8]-31/255)<.0001)n++;return n};
  const cracks=[h,safe,ruin].map(crackCount);
  drawPlacementOverlay();const ov=$('placementOverlay'),rgba=ov.getContext('2d').getImageData(0,0,ov.width,ov.height).data;
  let coloredBar=false;for(let i=0;i<rgba.length;i+=4)if(rgba[i]===239&&rgba[i+1]===202&&rgba[i+2]===121&&rgba[i+3]===255){coloredBar=true;break}
  const assess=()=>{const wood=S.r.wood,stone=S.r.stone,hp=h.hp;g.nextRepairReview=0;const ordered=mayorRecovery(g);
   for(let i=0;i<5;i++){S.elapsed+=.1;builderTick(w,.1)}
   return {ordered,unchanged:h.hp===hp&&S.r.wood===wood&&S.r.stone===stone,reason:g.recoveryStatus,marked:!!h.adviserRepair}
  };
  S.time=20;const dusk=assess();S.time=10;S.events=[{realm:'Overworld',hp:100}];const attack=assess();
  S.events=[];g.policies.repairs=false;const off=assess();g.policies.repairs=true;g.nextRepairReview=0;
  const start=[S.r.wood,S.r.stone],ordered=mayorRecovery(g),duplicate=mayorRecovery(g);
  let approach=builderApproaches(w,h).find(p=>exactRoute(w,p)!==null);
  if(approach)Object.assign(w,approach);
  for(let i=0;i<140&&h.hp<=59;i++){S.elapsed+=.1;builderTick(w,.1);if(i%8===0)await new Promise(r=>setTimeout(r,25))}
  const worked=h.hp>59&&h.hp<100,once=S.workers.filter(v=>v.buildSite===h.id).length===1;
  S.events=[{realm:'Overworld',hp:90}];const interrupted=assess();S.events=[];
  S.time=3;const overnight=assess();S.time=10;g.nextRepairReview=0;mayorRecovery(g);
  for(let i=0;i<200&&h.hp<100;i++){S.elapsed+=.1;builderTick(w,.1);if(i%8===0)await new Promise(r=>setTimeout(r,25))}
  worldObjects();const after=buildingConditionBars().length;
  g.nextRepairReview=0;const autoRuins=mayorRecovery(g);const ruinUntouched=ruin.hp===0&&!ruin.rebuildRequest;
  return {bars,cracks,coloredBar,dusk,attack,off,ordered,duplicate,worked,once,interrupted,overnight,after,autoRuins,ruinUntouched,finished:h.hp===100&&!h.adviserRepair,spent:[start[0]-S.r.wood,start[1]-S.r.stone]};
 });
 assert.deepEqual(checks.bars,[702]);assert.ok(checks.cracks[0]>0);assert.deepEqual(checks.cracks.slice(1),[0,0]);assert.equal(checks.coloredBar,true);
 for(const [x,reason] of [[checks.dusk,/daylight/i],[checks.attack,/attack/i],[checks.off,/off/i],[checks.interrupted,/attack/i],[checks.overnight,/daylight/i]]){
  assert.equal(x.ordered,false);assert.equal(x.unchanged,true);assert.match(x.reason,reason);
 }
 assert.equal(checks.dusk.marked,false);assert.equal(checks.attack.marked,false);assert.equal(checks.off.marked,false);
 assert.ok(checks.ordered&&!checks.duplicate&&checks.worked&&checks.once&&checks.interrupted.marked&&checks.overnight.marked);
 assert.ok(checks.finished&&checks.ruinUntouched&&!checks.autoRuins);assert.equal(checks.after,0);assert.deepEqual(checks.spent,[5,5]);assert.deepEqual(errors,[]);
});

test('Adviser joins the actual bridge mouths: 3 tiles then 2, two stay two, and one stays dry',{timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const cases=await p.evaluate(()=>{
  speed=0;closeModal();S.progression.chapter=2;kingdomState().rank=1;S.day=2;S.time=10;S.events=[];S.terrainVersion=1;delete S.overworldBiomesVersion;
  S.r={...S.r,wood:200,stone:200,food:200,gold:160};S.terrainEdits={};
  S.owned.Overworld=[];for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++)S.owned.Overworld.push(x+','+z);worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  const cases=[];
  for(const axis of ['z','x'])for(const width of [1,2,3])for(const constrained of [false,true]){
   const xy=(along,cross)=>axis==='z'?{x:cross,z:along}:{x:along,z:cross},pos=q=>axis==='z'?q.z:q.x,lat=q=>axis==='z'?q.x:q.z;
   const cross=[0,1,2].slice(0,width).map(i=>i+2),from=axis==='z'?5:-34,to=axis==='z'?25:-23;
   const spans=[];
   for(let a=from;a<=to;a++)if(cross.some(c=>{const q=xy(a,c);return wet(q.x,q.z)}))spans.push(a);
   const near=Math.min(...spans)-1,far=Math.max(...spans)+1,center=cross[Math.floor(cross.length/2)],roads=[];
   const road=(a,c,type='road')=>({...xy(a,c),type,realm:R()});
   for(let a=near;a<=far;a++)for(const c of cross)roads.push(road(a,c,'bridge'));
   for(let a=near-6;a<near;a++)roads.push(road(a,center));
   const touching=road(far,cross[0]-1);roads.push(touching);
   S.townPosition={...xy(near-9,center),rotation:axis==='z'?0:1};
   for(let a=near-9;a<=far+12;a++)for(let c=-3;c<=9;c++){
    const q=xy(a,c);S.terrainEdits[R()+':'+q.x+','+q.z]=0
   }
   const hall={...S.townPosition,type:'civic',id:990,level:1,realm:R(),progress:1,hp:100};
   const home={...xy(far+8,center),type:'house',id:991,level:1,realm:R(),progress:1,hp:100,rotation:axis==='z'?2:3};
   const wall=(a,c,i)=>({...xy(a,c),type:'wall',id:1000+i,realm:R(),progress:1,hp:100});
   S.buildings=[hall,home];S.roads=roads;navRevision++;
   if(constrained)S.buildings.push(...cross.filter(c=>c!==center).map((c,i)=>wall(far+2,c,i)),wall(far+4,center-1,8),wall(far+4,center+1,9));
   navRevision++;
   const network=adviserRoadNetwork(roads),report={},plan=mayorAccessPlan('house',home,false,true,report)||[];
   function row(a){return plan.filter(q=>pos(q)===a).map(lat).sort((a,b)=>a-b)}
   cases.push({axis,width,constrained,first:row(far+1),taper:row(far+2),choke:row(far+4),center,cross,cornerConnected:network.has(adviserRoadKey(touching)),allDry:plan.every(q=>!wet(q.x,q.z)),geometry:plan.every(q=>!canBuild(q.type,q.x,q.z)),duplicate:plan.some(q=>roads.some(r=>r.x===q.x&&r.z===q.z)),actualMouths:adviserBridgeMouths(roads).runs.map(r=>r.map(v=>[pos(v.deck),lat(v.deck)])),chains:plan.length});
  }
  return cases;
 });
 for(const c of cases){
  const desc=JSON.stringify(c);assert.deepEqual(c.first,c.cross,desc);
  assert.equal(c.taper.length,c.constrained?1:Math.min(2,c.width),desc);
  if(c.constrained)assert.deepEqual(c.choke,[c.center],desc);
  assert.ok(c.allDry&&c.geometry&&!c.duplicate&&!c.cornerConnected,desc);
 }
 assert.deepEqual(errors,[]);
});

test('Road adviser can afford a one-wide route with three spare wood but saves rather than thinning a bridge landing',{timeout:85000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  speed=0;closeModal();S.progression.chapter=2;kingdomState().rank=1;S.day=2;S.time=10;S.elapsed=140;S.events=[];
  S.r={...S.r,wood:200,stone:200,food:200,gold:160};S.owned.Overworld=['0,0','1,0','-1,0','0,1','1,1','-1,1','0,-1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  S.townPosition={x:0,z:-6,rotation:0};S.terrainEdits={};
  const make=(id,type,x,z,rotation=0)=>({id,type,x,z,realm:R(),progress:1,hp:100,level:1,rotation});
  const hall=make(313,'civic',0,-6),home=make(314,'house',0,1.5,2);
  const adviser=S.workers[0],builder={...newWorker(10),role:'Builder',primaryRole:'Builder',x:2,z:-2};S.workers=[adviser,builder];S.seq=350;
  const road=(x,z,type='road')=>({x,z,type,realm:R()});
  const g=governance();g.mayorId=adviser.id;g.pathMaterial='road';S.buildings=[hall,home];
  let original=null,wide=null,minimum=null;
  for(let z=-5;z<3&&!original;z++)for(let x=-2;x<=2&&!original;x++){
   S.roads=[road(x,z)];navRevision++;
   const report={},q=mayorAccessPlan('house',home,false,true,report);
   if(q?.length>=4&&report.roadRoute.minimum.length===2){original=S.roads.map(q=>({...q}));wide=q;minimum=report.roadRoute.minimum}
  }
  if(!original)throw Error('Fixture should give a two-tile centerline and four-tile preferred route');
  const reserve=adviserReserves().wood;S.r.wood=reserve+3;
  const queued=mayorRoadTick(g,[home],builder);
  const actual=S.buildings.filter(b=>b.progress<1).map(({x,z,type})=>({x,z,type})),left=S.r.wood,status=g.roadStatus,manual=S.roads;
  const remembered=home.adviserRoadShoulder?.map(adviserRoadKey)||[];
  for(const site of S.buildings.filter(b=>b.progress<1))finishBuilding(site);
  const held=!adviserResumeRoadShoulder(mayorRoads(),builder,g);
  S.r.wood=reserve+remembered.length;
  const resumed=adviserResumeRoadShoulder(mayorRoads(),builder,g),added=S.buildings.filter(b=>b.mayorTag==='road-shoulder').map(adviserRoadKey);
  delete home.adviserRoadShoulder;
  let near=0,far=0;
  S.terrainVersion=1;delete S.overworldBiomesVersion;
  S.owned.Overworld=[];for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++)S.owned.Overworld.push(x+','+z);worldBounds();
  const lanes=[2,3,4],wetRows=[];
  for(let z=7;z<24;z++)if(lanes.some(x=>wet(x,z)))wetRows.push(z);
  near=Math.min(...wetRows)-1;far=Math.max(...wetRows)+1;
  S.townPosition={x:3,z:near-9,rotation:0};Object.assign(hall,S.townPosition);
  Object.assign(home,{x:3,z:far+8,rotation:2});delete home.roadPlanRetry;
  for(let x=-3;x<=9;x++)for(let z=near-9;z<=far+11;z++)S.terrainEdits[R()+':'+x+','+z]=0;
  S.buildings=[hall,home];S.roads=[];
  for(let z=near;z<=far;z++)for(const x of lanes)S.roads.push(road(x,z,'bridge'));
  for(let z=near-5;z<near;z++)S.roads.push(road(3,z));
  navRevision++;
  const probe={};S.r.wood=200;
  const bridgeWide=mayorAccessPlan('house',home,false,true,probe);
  if(!bridgeWide||!probe.roadRoute)throw Error('No bridge fixture '+JSON.stringify({near,far,mouths:adviserBridgeMouths(S.roads).runs.map(r=>r.map(l=>l.bank)),probe}));
  const bridgeMin=probe.roadRoute.minimum,landing=bridgeMin.filter(q=>q.z===far+1).map(q=>q.x);
  S.r.wood=reserve+bridgeMin.length-1;
  const saved=mayorRoadTick(g,[home],builder),savedStatus=g.roadStatus,nothing=S.buildings.length===2;
  S.r.wood=reserve+bridgeMin.length;delete home.roadPlanRetry;
  const viable=mayorRoadTick(g,[home],builder),bridgeStatus=g.roadStatus,bridgeOrders=S.buildings.filter(b=>b.progress<1);
  return {wide,minimum,queued,actual,left,reserve,status,manual,original,remembered,held,resumed,added,landing,saved,savedStatus,nothing,viable,bridgeStatus,
   bridgeActual:bridgeOrders.length,bridgeMinimum:bridgeMin.length,bridgePreferred:bridgeWide.length,lastWood:S.r.wood,allDry:bridgeOrders.every(q=>!wet(q.x,q.z))};
 });
 assert.ok(result.wide.length>=4);assert.equal(result.minimum.length,2);assert.equal(result.queued,true);
 assert.deepEqual(result.actual,result.minimum);assert.equal(result.left,result.reserve+1);assert.match(result.status,/one-wide.*reserve/);assert.deepEqual(result.manual,result.original);
 assert.ok(result.remembered.length>=2);assert.equal(result.held,true);assert.equal(result.resumed,true);assert.deepEqual(result.added,result.remembered);
 assert.deepEqual(result.landing,[2,3,4]);assert.equal(result.saved,false);assert.equal(result.nothing,true);assert.match(result.savedStatus,/Saving.*aligned bridge landing/);
 assert.equal(result.viable,true);assert.equal(result.bridgeActual,result.bridgeMinimum);assert.ok(result.bridgeActual<result.bridgePreferred);
 assert.match(result.bridgeStatus,/one-wide.*aligned bridge landing/);assert.ok(result.allDry);assert.equal(result.lastWood,result.reserve);
 assert.deepEqual(errors,[]);
});

test('Rendered road planner keeps one coherent shoulder and repairs an interior hole without replacing player paving',{timeout:65000},async t=>{
 const {p,errors}=await launch(t,true);
 const result=await p.evaluate(()=>{
  S.progression.chapter=2;kingdomState().rank=1;S.r={...S.r,wood:200,stone:200,food:200,gold:160};
  S.owned.Overworld=['0,0','1,0','-1,0','0,1','1,1','-1,1','0,-1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  S.townPosition={x:0,z:-7,rotation:0};S.terrainEdits={};
  const builder=newWorker(401);Object.assign(builder,{id:401,role:'Builder',primaryRole:'Builder',x:4,z:-3});
  const adviser=S.workers[0];S.workers=[adviser,builder];S.buildings=[{...S.townPosition,id:412,type:"civic",hp:100,progress:1,realm:R(),level:1}];governance().mayorId=adviser.id;governance().pathMaterial='road';
  const tile=(x,z,type='road')=>({x,z,type,realm:R()});
  for(let x=2;x<=12;x++)for(let z=-7;z<=2;z++)S.terrainEdits[R()+':'+x+','+z]=0;
  const spine=[[4,-5],[5,-5],[6,-5],[6,-4],[6,-3]].map(q=>tile(...q));
  const shoulder=[], keys=new Set(spine.map(adviserRoadKey));
  adviserWidenPath(spine,shoulder,keys,new Map(),()=>true);
  const outerCorner=shoulder.some(q=>q.x===7&&q.z===-6),sideCells=shoulder.map(adviserRoadKey);
  const line=[[4,-3],[5,-3],[6,-3],[7,-3],[8,-3]].map(q=>tile(...q));
  const broken=[];
  adviserWidenPath(line,broken,new Set(line.map(adviserRoadKey)),new Map(),q=>q.x<=5?q.z===-2:q.z===-4);
  const manual=[];
  for(let x=4;x<=8;x++)for(let z=-4;z<=-2;z++)if(x!==6||z!==-3)manual.push(tile(x,z,(x+z)%2?'road':'cobble'));
  S.roads=manual;navRevision++;
  const related=adviserRoadNetwork(mayorRoads()),connectedBoth=related.has('5,-3')&&related.has('7,-3');
  const saved=JSON.stringify(manual),before=S.r.wood, repaired=mayorRepairRoadGap(mayorRoads(),builder),unchanged=JSON.stringify(S.roads)===saved;
  const orders=S.buildings.filter(b=>b.type!=="civic").map(({x,z,type,mayorTag})=>({x,z,type,mayorTag}));
  const spent=before-S.r.wood;
  S.buildings=S.buildings.filter(b=>b.type==="civic");S.r.wood=200;S.terrainEdits[R()+':6,-3']=2;navRevision++;
  const rejectedSteep=!mayorRepairRoadGap(mayorRoads(),builder);
  return {outerCorner,sideCells,broken:broken.map(q=>q.z),connectedBoth,repaired,unchanged,orders,spent,rejectedSteep};
 });
 assert.ok(result.outerCorner&&result.sideCells.includes('7,-4'),JSON.stringify(result));
 assert.ok(result.broken.length>0&&new Set(result.broken).size===1,JSON.stringify(result));
 assert.ok(result.connectedBoth&&result.repaired&&result.unchanged&&result.rejectedSteep,JSON.stringify(result));
 assert.deepEqual(result.orders,[{x:6,z:-3,type:'road',mayorTag:'road-gap'}]);
 assert.equal(result.spent,1);assert.deepEqual(errors,[]);
});

test('Adviser reviews a stranded role pair only when its alternative has open and reachable real work',{timeout:80000},async t=>{
 const {p,errors}=await launch(t);
 const fixture=await p.evaluate(async()=>{
  speed=0;S.progression.chapter=2;kingdomState().rank=1;S.day=8;S.time=10;S.events=[];S.roads=[];
  const t=townPosition(),g=governance(),make=(id,type,x,z,hp=100)=>({id,type,x,z,realm:R(),hp,progress:1,fire:0,level:1,rotation:0});
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  S.owned.Overworld=['0,0','1,0','-1,0','0,-1','1,-1','-1,-1'];worldBounds();
  for(let x=-12;x<12;x++)for(let z=-14;z<=6;z++)if(!wet(x,z))S.terrainEdits[R()+':'+x+','+z]=0;
  S.buildings=[make(400,'civic',t.x,t.z)];S.r.wood=140;S.r.stone=140;S.r.food=5;
  const a={...newWorker(0),role:'Mayor',primaryRole:'Mayor'},idle=(i,x)=>({...newWorker(i),x,z:-2,role:'Woodcutter',primaryRole:'Woodcutter',backupRole:'Builder',mayorBackup:true}),w=idle(1,3),
   pinned={...idle(2,1),backupManual:true},personal={...idle(3,5),playerProfession:true},optOut={...idle(4,7),mayorBackup:false};
  S.workers=[a,w,pinned,personal,optOut];g.mayorId=a.id;g.policies.roles=true;g.policies.backups=true;S.elapsed=100;navRevision++;
  const available=q=>!q.backupActive&&(q.mayorRoleNext||0)<=S.elapsed,run=async(n=9)=>{for(let i=0;i<n;i++){adviserIdleWorkforce(g,localAdults(),available);S.elapsed+=6;await new Promise(r=>setTimeout(r,25))}};
  await run();
  const missing=adviserIdleWorkText(w),workerMarkup=workerTaskHtml(w),styles=idleAdviserReview.has(pinned)||idleAdviserReview.has(personal)||idleAdviserReview.has(optOut);
  const farm=make(401,'farm',4.5,-8.5);S.buildings.push(farm);farm.wheat={seededAt:S.elapsed,readyAt:S.elapsed+1000};
  navRevision++;await run(3);
  const unripe=w.role==='Woodcutter';
  farm.wheat.readyAt=S.elapsed;await run(7);
  return {missing,workerMarkup,styles,unripe,active:w.backupActive,role:w.role,primary:w.primaryRole,backup:w.backupRole,workplace:w.workplaceId,other:[personal,pinned,optOut].map(q=>[q.role,q.backupRole]),logged:g.actions.some(text=>text.includes('switched to farmer'))}
 });
 assert.match(fixture.missing,/No alternate job is ready/);assert.match(fixture.workerMarkup,/No alternate job is ready/);assert.ok(!fixture.styles&&fixture.unripe);
 assert.deepEqual([fixture.active,fixture.role,fixture.primary,fixture.backup,fixture.workplace,fixture.logged],[true,'Farmer','Woodcutter','Farmer',401,true]);
 assert.deepEqual(fixture.other,[['Woodcutter','Builder'],['Woodcutter','Builder'],['Woodcutter','Builder']]);assert.deepEqual(errors,[]);
});

test('Paid rebuild and Adviser maintenance use distinct eligibility rules and clear both stale flags on destruction',{timeout:50000},async t=>{
 const {p,errors}=await launch(t);
 const data=await p.evaluate(()=>{
  speed=0;S.progression.chapter=1;kingdomState().rank=1;S.day=9;S.time=11;S.events=[];
  S.r.wood=200;S.r.stone=200;
  const c=townPosition(),a=S.workers[0],g=governance();
  Object.assign(a,{role:'Mayor',primaryRole:'Mayor'});g.mayorId=a.id;g.policies.repairs=true;
  const make=(id,type,x,hp,progress=1)=>({id,type,realm:'Overworld',x:c.x+x,z:c.z+4,hp,progress,level:1,rotation:0,fire:0});
  const hall={...make(801,'civic',0,100),z:c.z},standing={...make(802,'house',-4,57),adviserRepair:true};
  const paid={...make(803,'house',4,75,.4),playerRebuildOrder:{requestedAt:S.elapsed,startedAt:S.elapsed}};
  const destroyed=make(804,'house',10,0);
  S.buildings=[hall,standing,paid,destroyed];navRevision++;
  const jobs=()=>[buildJob(standing),buildJob(paid),buildJob(destroyed)];
  const day=jobs();g.policies.repairs=false;const policyOff=jobs();g.policies.repairs=true;
  S.events=[{realm:'Overworld',hp:60}];const assault=jobs();S.events=[];S.time=2;const night=jobs();
  paid.hp=0;paid.adviserRepair=true;buildingIncident(paid,'raider','Fixture collapse');
  return {day,policyOff,assault,night,cleanup:!paid.adviserRepair&&!paid.playerRebuildOrder&&paid.destroyedBy?.cause==='raider',destroyed:destroyed.hp===0&&!destroyed.rebuildRequest}
 });
 assert.deepEqual(data,{day:[true,true,false],policyOff:[false,true,false],assault:[false,false,false],night:[false,false,false],cleanup:true,destroyed:true});
 assert.deepEqual(errors,[]);
});
test('Raised bridge approaches continue straight to a coherent crest even beside a tempting uphill side spur',{timeout:85000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.progression.chapter=2;kingdomState().rank=1;S.terrainVersion=1;delete S.overworldBiomesVersion;
  S.r={...S.r,wood:200,stone:200,food:200,gold:160};S.owned.Overworld=[];
  for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++)S.owned.Overworld.push(x+','+z);worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  const lanes=[2,3,4],river=[];
  for(let z=7;z<24;z++)if(lanes.some(x=>wet(x,z)))river.push(z);
  const near=Math.min(...river)-1,far=Math.max(...river)+1;
  S.townPosition={x:3,z:near-9,rotation:0};S.terrainEdits={};
  const edit=(x,z,y)=>S.terrainEdits[R()+':'+x+','+z]=y;
  for(let x=-3;x<=9;x++)for(let z=near-9;z<=far+11;z++)edit(x,z,z>=far+5?1.4:z>=far+4?.7:0);
  const civic={...S.townPosition,id:981,type:'civic',level:1,realm:R(),progress:1,hp:100};
  const house={id:982,type:'house',x:3,z:far+9,rotation:2,level:1,realm:R(),progress:1,hp:100};
  S.buildings=[civic,house];const road=(x,z,type='road')=>({x,z,type,realm:R()});
  S.roads=[];for(let z=near;z<=far;z++)for(const x of lanes)S.roads.push(road(x,z,'bridge'));
  for(let z=near-5;z<near;z++)S.roads.push(road(3,z));navRevision++;
  const report={},plan=mayorAccessPlan('house',house,false,true,report),plannedRows=[];
  for(let d=1;d<=6;d++)plannedRows.push(plan?.filter(p=>p.z===far+d).map(p=>p.x).sort((a,b)=>a-b)||[]);
  // One saved high side spur, built by the player, competes with the
  // longitudinal stair. It must survive without redirecting the flight.
  const saved=road(1,far+3,'cobble');edit(1,far+3,.5);edit(0,far+3,.5);
  S.roads.push(saved,road(0,far+3));
  for(const q of plan||[])S.roads.push(road(q.x,q.z,q.type));
  const reference=S.roads.map(x=>({...x}));navRevision++;
  const flights=[far+3,far+4].flatMap(z=>[2,3].map(x=>{
   const r=roadLookup().roads.get(x+','+z),s=r&&stairDirection(r),bounds=s&&roadStairBounds(r,s);
   return {x,z,dx:s?.dx,dz:s?.dz,bounds}
  }));
  const walking=flights.map(q=>roadStepHeight(q.x,q.z+.49));
  const crossable=[2,3].every(x=>Array.from({length:9},(_,i)=>far-3+i)
   .every(z=>landEdge(navData(),x,z,LAND_DIRS.findIndex(([dx,dz])=>dx===0&&dz===1),false)));
  terrainDirty=objectsDirty=true;
  return {plannedRows,flights,walking,crossable,savedUnchanged:JSON.stringify(reference)===JSON.stringify(S.roads),dry:plan?.every(q=>!wet(q.x,q.z)),landing:report.roadRoute?.landing};
 });
 assert.deepEqual(result.plannedRows.slice(0,6),[[2,3,4],[2,3],[2,3],[2,3],[2,3],[2,3]]);
 assert.ok(result.flights.every(q=>q.dx===0&&q.dz===1),JSON.stringify(result));
 assert.equal(result.flights[0].bounds.hi,.5);assert.equal(result.flights[1].bounds.lo,-.5);
 assert.ok(result.walking.every(y=>y>0)&&result.walking[2]>result.walking[0]);
 assert.ok(result.savedUnchanged&&result.dry&&result.landing&&result.crossable);assert.deepEqual(errors,[]);
});

test('Angled desktop drag and phone taps queue the same shore-anchored flat bridge', {timeout:85000},async t=>{
 for(const mobile of [false,true]){
  const {p,errors}=await launch(t,mobile);
  const fixture=await p.evaluate(()=>{
   S.progression.chapter=2;kingdomState().rank=1;S.terrainVersion=1;delete S.overworldBiomesVersion;
   S.r={...S.r,wood:200,stone:200,food:200,gold:160};S.owned.Overworld=['0,0','0,1','0,2'];worldBounds();
   for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
   S.terrainEdits={};
   const x=3,water=[];
   for(let z=7;z<24;z++)if(wet(x,z))water.push(z);
   const a=Math.min(...water)-1,b=Math.max(...water)+1;
   for(let xx=0;xx<=7;xx++)for(let z=a-2;z<=b+2;z++)S.terrainEdits[R()+':'+xx+','+z]=z<a||z>=b?1:wet(xx,z)?-.6:1;
   S.buildings=[];S.roads=[];S.day=2;S.time=12;S.events=[];navRevision++;
   const w=S.workers[0],helper=newWorker(2);S.workers=[w,helper];
   Object.assign(w,{x,z:a-1});Object.assign(helper,{x:x+1,z:a-1});
   setRole(w,'Builder');setRole(helper,'Builder');
   az=.67;el=.65;distance=22;target=[x,1,a+3];
   mode='bridge';updatePlacementControls();renderTouchPlacement();
   const proj=projectionOverlay(canvas.clientWidth,canvas.clientHeight);
   return {a,b,x,water:proj([x,-.49,a+2]),start:proj([x,1.045,a]),end:proj([x,1.045,b]),stock:S.r.wood};
  });
  const use=async(xy)=>mobile?p.touchscreen.tap(...xy):p.mouse.click(...xy);
  await use(fixture.water);
  assert.equal(await p.evaluate(()=>lineDraw),null);
  if(mobile){await use(fixture.start);await use(fixture.end)}
  else{await p.mouse.move(...fixture.start);await p.mouse.down();await p.mouse.move(...fixture.end,{steps:12});await p.mouse.up()}
  const draft=await p.evaluate(()=>({start:lineDraw?.start,last:lineDraw?.last,err:lineCheck().err,cells:lineCheck().cells.length}));
  assert.deepEqual(draft,{start:{x:fixture.x,z:fixture.a},last:{x:fixture.x,z:fixture.b},err:'',cells:fixture.b-fixture.a+1},JSON.stringify({mobile,fixture}));
  await p.locator(mobile?'#touchBuildConfirm':'#roadBatchBuild').click();
  const queued=await p.evaluate(async touch=>{
   const orders=S.buildings.filter(b=>isBridge(b.type)),heights=orders.map(b=>bridgeDeckHeight(b.x,b.z));
   const data=orders.map(b=>b.deckPlan),end=orders.at(-1),start=orders[0],cost=S.r.wood;
   if(touch)for(const b of [...orders])finishBuilding(b);
   else{
    resetTools();
    for(let i=0;i<1400&&S.roads.filter(q=>isBridge(q.type)).length<orders.length;i++){
     S.elapsed+=.08;
     for(const w of S.workers)workerTick(w,.08);
     if(i%4===0)await new Promise(r=>setTimeout(r,10));
    }
   }
   const extension=bridgeAnchor(end),finished=S.roads.filter(q=>isBridge(q.type));
   return {data,heights,cost,completed:finished.length,crossable:segmentClear(start.x,start.z-1,end.x,end.z+1),finished:finished.every(q=>bridgeDeckHeight(q.x,q.z)===data[0][2]),extension:extension?.y,
    ordered:orders.every((q,i)=>q.z===start.z+i&&q.bridgeOrder[0]===start.id)};
  },mobile);
  assert.equal(queued.data.length,draft.cells);assert.ok(queued.data.every(d=>JSON.stringify(d)===JSON.stringify([0,1,1.045])));
  assert.equal(queued.completed,draft.cells,JSON.stringify({mobile,queued}));assert.ok(queued.crossable);
  assert.ok(queued.heights.every(y=>y===1.045)&&queued.finished&&queued.ordered);assert.equal(queued.extension,1.045);
  assert.equal(queued.cost,fixture.stock-draft.cells*3);assert.deepEqual(errors,[]);
 }
});

test('Both perpendicular edges of a bridge jog are railed without fencing the through lane or shore', {timeout:85000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.terrainVersion=1;delete S.overworldBiomesVersion;S.roads=[];S.buildings=[];S.terrainEdits={};
  S.owned.Overworld=['0,0','0,1','0,2'];worldBounds();
  const water=[];for(let z=7;z<24;z++)if([2,3,4].every(x=>wet(x,z)))water.push(z);
  if(water.length<3)throw Error('Need a wet side offset fixture');
  const pivot=water[1],a=water[0]-3,b=water.at(-1)+3;
  for(const x of [2,3,4])for(let z=a-1;z<=b+1;z++)S.terrainEdits[R()+':'+x+','+z]=wet(x,z)?-.6:0;
  const add=(x,z,type='bridge')=>S.roads.push({x,z,type,realm:R(),deckPlan:[0,1,.045]});
  for(let z=a;z<=b;z++)add(3,z);
  for(let z=a;z<=pivot;z++)add(2,z);
  for(let z=pivot;z<=b;z++)add(4,z);
  add(3,a-1,'road');add(3,b+1,'road');navRevision++;
  const rail=(x,z,sign)=>{
   const r=roadLookup().roads.get(x+','+z),profile=bridgeProfile(x,z),mesh=batches(()=>bridgeDecorations(r,profile));
   let count=0;
   for(let i=0;i<mesh.length;i+=9)if(Math.abs(mesh[i+2]-(z+sign*.43))<.05
    &&mesh[i+1]>.20&&Math.abs(mesh[i]-x)>.30)count++;
   return {edge:bridgeEndDrop(r,profile,sign),count};
  };
  return {turns:[rail(2,pivot,1),rail(4,pivot,-1)],open:[rail(3,pivot,-1),rail(3,pivot,1),rail(3,a,-1),rail(3,b,1)].map(r=>r.edge),
   crossable:segmentClear(3,a-1,3,b+1)};
 });
 assert.ok(result.turns.every(r=>r.edge&&r.count>0),JSON.stringify(result));
 assert.ok(result.open.every(v=>!v)&&result.crossable);assert.deepEqual(errors,[]);
});
