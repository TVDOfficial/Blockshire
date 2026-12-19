'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg',...['across-the-meadow','embers-in-the-hall','lanterns-by-the-river','morning-at-the-mill'].map(s=>'music/'+s+'.mp3')]);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',mp3:'audio/mpeg'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(40000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}

test('live farm rates use credited deliveries and active elapsed time, surviving a reload', {timeout:180000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  speed=0;S.time=12;S.events=[];S.r.food=20;S.progression.chapter=1;delete S.farmOutput;
  const w=S.workers[0],wheat={x:5,z:0,id:91,type:'farm',realm:'Overworld',progress:1,hp:100,level:1},trees={x:-5,z:0,id:92,type:'treefarm',realm:'Overworld',progress:1,hp:100,level:1};
  const totals=b=>farmOutputRates(b).totals;
  S.buildings.push(wheat,trees);
  const start=farmOutputRates(wheat),wheatHtml=()=>farmBuildingRateText(wheat);
  const before=wheatHtml();
  // Set measured active frames directly; 60 real seconds corresponds to 2 game hours of simulation.
  for(let i=0;i<60;i++)farmOutputRealStep(1);
  farmOutputMeter().world=2;
  w.role='Farmer';
  const originalFood=S.r.food,originalGrain=S.r.grain||0;
  w.carry={food:6};farmOutputMarkOrigin(w,wheat,w.carry);w.role='Woodcutter';let receipt={};depositCargo(w,null,receipt);w.carry=null;
  const grain=(S.r.grain||0)-originalGrain,food=S.r.food-originalFood;
  w.role='Woodcutter';w.carry={wood:14};farmOutputMarkOrigin(w,trees,w.carry);depositCargo(w,null);w.carry=null;
  w.carry={wood:7};depositCargo(w,null);w.carry=null; // wild wood is not farm output.
  S.r.wood+=20;S.r.food+=40; // trading/debug stocks likewise are not production receipts.
  const crop=totals(wheat),forestry=totals(trees),settlement=farmOutputRates(null,0),shown=wheatHtml();
  S.time=22;w.sleepState='camp';const skipped=skipNight();
  const unchanged=farmOutputRates(null,0);saveGame(true);
  return {crop,forestry,settlement,shown,before,start,grain,food,skipped,unchanged};
 });
 assert.match(result.before,/Measuring production/);
 assert.deepEqual(result.crop,[0,result.grain,6]);assert.equal(result.food,6);assert.equal(result.grain,3);
 assert.deepEqual(result.forestry,[14,0,0]);assert.deepEqual(result.settlement.totals,[14,result.grain,6]);
 assert.equal(result.settlement.real,60);assert.equal(result.settlement.world,2);
 assert.match(result.shown,/360 \/ real hr · 3 \/ game hr/);
 assert.equal(result.skipped,true);assert.deepEqual(result.unchanged,result.settlement);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 const after=await p.evaluate(()=>{speed=0;closeModal();openEconomy();return farmOutputRates(null,0)});
 assert.deepEqual(after.totals,result.settlement.totals);assert.ok(after.real>=60&&after.real<65);assert.ok(after.world>=2&&after.world<2.5);
 await p.getByRole('heading',{name:'Farm production by settlement',exact:true}).waitFor();
 assert.match(await p.locator('#farmEconomyRates').innerText(),/Wood\s+[0-9,.]+ \/ real hr · [0-9,.]+ \/ game hr/);
 const bounded=await p.evaluate(()=>{for(let i=0;i<1200;i++)farmOutputRealStep(1);return {n:farmOutputMeter().buckets.length,data:farmOutputRates(null,0).totals}});
 assert.deepEqual(bounded,{n:15,data:[0,0,0]});assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('A ripe staffed Level 2 wheat farm in an old save identifies full stores and resumes either output independently on '+(mobile?'touch':'desktop'), {timeout:125000},async t=>{
 const {p,errors}=await launch(t,mobile);
 await p.evaluate(()=>{
  speed=0;S.day=22;S.time=12;S.elapsed=12186;S.events=[];S.progression.chapter=2;
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  S.buildings=[];S.owned.Overworld=['0,0','1,0','0,1','1,1'];worldBounds();
  const b={id:5,x:6,z:3,type:'farm',realm:R(),level:2,progress:1,hp:100,rotation:0};
  S.buildings=[b];S.seq=100;
  S.workers=['Sage','Hugo','Clover'].map((name,i)=>({...newWorker(i),name,x:6+(i-1)*.3,z:7.2,role:'Farmer',primaryRole:'Farmer',workplaceId:5,phase:'seek'}));
  S.r.food=1639;S.r.grain=712;delete S.farmOutput;navRevision++;
  saveGame(true);
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 const before=await p.evaluate(()=>{
  speed=0;closeModal();selectBuilding(5);
  for(let i=0;i<35;i++)farmOutputRealStep(1);
  farmOutputMeter().world=1.2;
  const farm=S.buildings.find(b=>b.id===5);
  for(const w of S.workers)workerTick(w,.1);
  return {stage:wheatStage(farm),staff:workplaceStaff(farm,'Farmer').length,cargo:S.workers.map(w=>w.carry),state:farmCropStatus(farm)};
 });
 assert.equal(before.stage,3);assert.equal(before.staff,3);assert.ok(before.cargo.every(v=>v==null));
 assert.match(before.state,/Waiting for storage.*Food 1,639.*Wheat 712/);
 await p.locator('#selection').getByText('No recent output',{exact:true}).first().waitFor();
 await p.evaluate(()=>{S.r.grain=0});
 const carrying=await p.waitForFunction(()=>{
  for(let i=0;i<4;i++){
   S.elapsed+=.06;
   for(const w of S.workers)workerTick(w,.06);
   if(S.workers.some(w=>w.carry?.grain)){saveGame(true);return true}
  }
  return false
 },{},{timeout:25000});
 await carrying.dispose();
 const picked=await p.evaluate(()=>S.workers.filter(w=>w.carry).map(w=>w.carry));
 assert.deepEqual(picked,[{grain:4}]);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal()});
 await p.waitForFunction(()=>{
  for(let i=0;i<4;i++){S.elapsed+=.06;for(const w of S.workers)workerTick(w,.06)}
  return S.r.grain===4
 },{},{timeout:25000});
 const grains=await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===5),first={counts:[S.r.food,S.r.grain],measure:farmOutputRates(b).totals};
  S.r.grain=storageMaterialCap('grain');S.r.food=10;S.elapsed=b.wheat.readyAt+.1;
  return {...first,notice:wheatStorageLine(b)}
 });
 assert.deepEqual(grains.counts,[1639,4]);assert.deepEqual(grains.measure,[0,4,0]);
 assert.match(grains.notice,/Harvesting food only.*Wheat storage/);
 await p.waitForFunction(()=>{
  for(let i=0;i<4;i++){S.elapsed+=.06;for(const w of S.workers)workerTick(w,.06)}
  return S.r.food>10
 },{},{timeout:25000});
 const ending=await p.evaluate(()=>({counts:[S.r.food,S.r.grain],cap:storageMaterialCap('grain'),measure:farmOutputRates(S.buildings.find(b=>b.id===5)).totals}));
 assert.deepEqual(ending.counts,[19,ending.cap]);assert.deepEqual(ending.measure,[0,4,9]);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('automatic crops and productive pens report only actual foreground credits on '+(mobile?'touch':'desktop'),{timeout:80000},async t=>{
 const {p,errors}=await launch(t,mobile);
 const state=await p.evaluate(()=>{
  speed=0;S.time=9;S.events=[];S.progression.tutorialDismissed=true;S.storageOverflow={};S.storageMaterialLimits={food:100};
  S.r.food=60;delete S.farmOutput;
  const b=(id,type,x,z,extra={})=>({id,type,x,z,realm:'Overworld',level:1,hp:100,fire:0,progress:1,rotation:0,...extra});
  const farm=b(990,'autofarm',-4,-5,{autoFarmTime:37.8}),lever=b(991,'lever',-1,-5,{on:false});
  const pen=b(992,'pen',5,-5,{animals:4,livestock:['cow','cow','chicken','chicken']});
  const horseOnly=b(993,'pen',5,-12,{animals:0,horses:[{id:1},{id:2}]});
  const unbuilt=b(994,'pen',-9,-12,{progress:.4,animals:4});
  S.buildings.push(farm,lever,pen,horseOnly,unbuilt,b(995,'storage',8,-7));navRevision++;
  if(storageMaterialCap('food')!==100)throw Error('Fixture requires 100 food capacity');
  for(let i=0;i<45;i++)farmOutputRealStep(1);
  const meter=farmOutputMeter();meter.world=2;
  const totals=b=>farmOutputRates(b).totals[2],before=S.r.food;
  tickGrinders(.3);
  const off={food:S.r.food,billed:totals(farm),powered:isPowered(farm)};
  lever.on=true;navRevision++;
  const online=isPowered(farm);tickGrinders(.3);
  const farmCount={bal:S.r.food-before,billed:totals(farm)};
  tickGrinders(.3);
  const afterSecond=totals(farm);
  const credits=[], dawn=()=>{
   S.time=23.995;
   advanceClock(.2);
   credits.push(totals(pen))
  };
  dawn();
  S.r.food=99;dawn(); // room for one of two generated food
  S.r.food=100;dawn();
  const overflow=S.storageOverflow.food,readyBefore=totals(farm);
  farm.autoFarmTime=38;tickGrinders(.3);
  const full={farm:totals(farm),pen:totals(pen)};
  // A skipped midnight still feeds the existing economy but never changes
  // the numerator. A horse-only stable and a construction site add nothing.
  S.r.food=50;S.time=23.5;
  const clocks=[meter.real,meter.world];for(const w of S.workers)w.sleepState='camp';const skipped=skipNight();
  const afterSkipPath=totals(pen);
  flushStorageOverflow();
  const afterDrain=totals(pen),afterClock=[meter.real,meter.world];
  selectBuilding(farm.id);
  return {off,online,farmCount,afterSecond,credits,overflow,readyBefore,full,skipped,afterSkipPath,afterDrain,clocks,afterClock,horse:totals(horseOnly),unbuilt:totals(unbuilt),town:farmOutputRates(null,0).totals}
 });
 assert.deepEqual(state.off,{food:60,billed:0,powered:false});
 assert.equal(state.online,true);assert.deepEqual(state.farmCount,{bal:8,billed:8});assert.equal(state.afterSecond,8);
 assert.deepEqual(state.credits,[2,3,3]);assert.equal(state.overflow,3);
 assert.deepEqual(state.full,{farm:8,pen:3});assert.equal(state.readyBefore,8);
 assert.deepEqual(state.clocks,state.afterClock);assert.equal(state.skipped,true);assert.equal(state.afterSkipPath,3);assert.equal(state.afterDrain,3);
 assert.equal(state.horse,0);assert.equal(state.unbuilt,0);assert.deepEqual(state.town,[0,0,11]);
 const panel=p.locator('#selection .farm-output');
 await panel.getByText('Measured production').waitFor();
 assert.match(await panel.innerText(),/Food.*640.*real hr.*4.*game hr/s);
 await p.evaluate(()=>selectBuilding(992));
 assert.match(await panel.innerText(),/Food.*240.*real hr.*1.5.*game hr/s);
 await p.evaluate(()=>openEconomy());
 assert.match(await p.locator('#farmEconomyRates').innerText(),/Food.*880.*real hr.*5.5.*game hr/s);
 assert.deepEqual(errors,[]);
});
