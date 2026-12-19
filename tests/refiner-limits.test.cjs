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
for(const touch of [false,true])test((touch?'Touch':'Desktop')+' refinery amounts, percentage targets, reserves and bounded extra batches survive reload',{timeout:120000},async t=>{
 const {p,errors}=await launch(t,touch),act=e=>touch?e.tap():e.click();
 await p.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.progression.tutorialDismissed=true;
  Object.assign(S.r,{wood:48,grain:24,flour:0,planks:0});
  S.storageMaterialLimits={planks:24};
  baseNodes(R()).splice(0);delete S.progression.tutorialStone;
  const site=(id,type)=>{
   for(let x=4;x<=10;x++)for(let z=-9;z<=9;z++){
    if(S.buildings.some(b=>dist2(b,{x,z})<4))continue;
    const b={id,type,x,z,realm:R(),level:1,progress:1,hp:100,rotation:0};S.buildings.push(b);navRevision++;
    const door=buildingEntrance(b,.7);
    if(walkable(door.x,door.z)&&footprintCells(x,z,specs[type].size).every(q=>!wet(q.x,q.z)))return b;
    S.buildings.pop();navRevision++;
   }
   throw Error('Test could not find a dry workshop entrance');
  };
  site(901,'sawmill');site(902,'sawmill');site(903,'windmill');
  const venue=S.buildings.slice(-3);
  S.workers=venue.map((b,i)=>Object.assign(newWorker(601+i),buildingEntrance(b,.7),{id:601+i,realm:R(),role:i===2?'Miller':'Sawyer',workplaceId:b.id,phase:'seek'}));
  navRevision++;selectBuilding(901);
 });
 const open=async()=>{await act(p.locator('#selection').getByRole('button',{name:'Set production limits'}));assert.deepEqual(errors,[]);await p.locator('#dialog[data-window=refiner-limits]').waitFor({timeout:5000})};
 const box=p.locator('#dialog'),mode=()=>box.locator('#refiner-mode-planks'),value=()=>box.locator('#refiner-target-planks'),queued=()=>box.locator('#refiner-order-planks'),reserve=()=>box.locator('#refiner-reserve-wood');
 const submit=()=>act(box.getByRole('button',{name:'Save limits'}));
 await open();
 await mode().selectOption('amount');await value().fill('8');await reserve().fill('40');await submit();
 await p.evaluate(()=>selectBuilding(902));
 await open();await mode().selectOption('percent');await value().fill('50');await reserve().fill('40');await submit();
 const first=await p.evaluate(()=>{
  const tick=w=>{const b=assignedWorkplace(w),point=buildingEntrance(b,.7);Object.assign(w,point);w.routeKey=routeKeyFor(point);w.route=[];w.timer=10;advancedWorker(w,.05);return w.waitReason};
  const [a,b,m]=S.workers,first=S.buildings.find(x=>x.id===901),second=S.buildings.find(x=>x.id===902);
  tick(a);tick(b);const reserved=refinerDecision(second,refinerRecipes(second)[0]).reason;tick(m);
  return [S.r.wood,S.r.grain,refinerStock('planks'),refinerStock('flour'),refinerTarget(first,'planks'),refinerTarget(second,'planks'),reserved]
 });
 assert.deepEqual(first.slice(0,6),[40,21,8,3,8,12]);assert.match(first[6],/reserve/i);
 await open();await queued().fill('2');await submit();
 const second=await p.evaluate(()=>{
  const tick=w=>{const b=assignedWorkplace(w),point=buildingEntrance(b,.7);Object.assign(w,point);w.routeKey=routeKeyFor(point);w.route=[];w.timer=10;advancedWorker(w,.05);return w.waitReason};
  const [a,b]=S.workers;const venue=S.buildings.find(x=>x.id===902);
  S.r.planks=12;tick(b);
  if(b.carry){for(const [k,n] of Object.entries(b.carry))S.r[k]+=n;b.carry=null;b.phase='seek'}
  tick(b);const blocked=refinerDecision(venue,refinerRecipes(venue)[0]).reason;tick(a);
  saveGame(true);
  return [S.r.wood,refinerStock('planks'),refinerOrders(venue,'planks'),blocked,venue.refining.reserve.wood];
 });
 assert.deepEqual(second.slice(0,3),[36,24,1]);assert.match(second[3],/storage space/i);assert.equal(second[4],40);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const data=await p.evaluate(()=>{
  speed=0;closeModal();const b=S.buildings.find(x=>x.id===902),stock=S.r.wood,output=refinerStock('planks');
  offlineWork(300);
  return {target:b.refining.target.planks,orders:b.refining.orders.planks,guarded:[stock,S.r.wood,output,refinerStock('planks')],result:refinerDecision(b,refinerRecipes(b)[0]).reason};
 });
 assert.deepEqual(data.target,{mode:'percent',value:50});assert.equal(data.orders,1);assert.deepEqual(data.guarded,[36,36,24,24]);assert.match(data.result,/storage space/i);
 await p.evaluate(()=>selectBuilding(902));await open();await act(box.getByRole('button',{name:'Reset defaults'}));
 assert.equal(await p.evaluate(()=>S.buildings.find(x=>x.id===902).refining??null),null);
 assert.deepEqual(errors,[]);
});
for(const touch of [false,true])test((touch?'Touch':'Desktop')+' minimum finished stock draws on the raw reserve, scales by percentage and keeps older limits working',{timeout:120000},async t=>{
 const {p,errors}=await launch(t,touch),act=e=>touch?e.tap():e.click();
 await p.evaluate(()=>{
  speed=0;closeModal();S.progression.tutorialDismissed=true;
  Object.assign(S.r,{wood:32,planks:0});S.storageMaterialLimits={planks:40};
  const b={id:901,type:'sawmill',x:6,z:-6,realm:R(),level:1,progress:1,hp:100,rotation:0,refining:{target:{planks:{mode:'amount',value:20}},reserve:{wood:30},orders:{}}};
  S.buildings.push(b);navRevision++;selectBuilding(901);
 });
 const decide=planks=>p.evaluate(planks=>{const b=S.buildings.find(b=>b.id===901);S.r.planks=planks;return [refinerMinimum(b,'planks'),refinerTarget(b,'planks'),refinerDecision(b,refinerRecipes(b)[0]).reason]},planks);
 const old=await decide(0);assert.deepEqual(old.slice(0,2),[0,20]);assert.match(old[2],/Keeping 30 Wood in reserve/i,'limits saved before minimums existed behave as before');
 const box=p.locator('#dialog'),open=async()=>{await act(p.locator('#selection').getByRole('button',{name:'Set production limits'}));await p.locator('#dialog[data-window=refiner-limits]').waitFor({timeout:5000})};
 const submit=()=>act(box.getByRole('button',{name:'Save limits'}));
 await open();
 const layout=await p.evaluate(()=>{const d=$('dialog'),r=d.getBoundingClientRect();return {over:d.scrollWidth-d.clientWidth,tight:[...d.querySelectorAll('.refiner-card')].filter(c=>parseFloat(getComputedStyle(c).paddingLeft)<8).length,out:[...d.querySelectorAll('input,select,button')].filter(e=>{const q=e.getBoundingClientRect();return q.width&&(q.left<r.left||q.right>r.right+1)}).length}});
 assert.deepEqual(layout,{over:0,tight:0,out:0});
 const low=box.locator('#refiner-minimum-planks');
 await low.fill('25');await submit();
 assert.equal(await box.locator('#refiner-minimum-planks').count(),1,'a minimum above the maximum keeps the dialog open');
 await low.fill('8');await submit();
 assert.deepEqual(await decide(0),[8,20,'']);
 assert.match((await decide(8))[2],/reserve/i);
 assert.match((await decide(20))[2],/target met/i);
 await p.evaluate(()=>selectBuilding(901));await open();
 await box.locator('#refiner-mode-planks').selectOption('percent');await box.locator('#refiner-target-planks').fill('75');await low.fill('25');await submit();
 assert.deepEqual(await decide(9),[10,30,'']);
 await p.evaluate(()=>saveGame(true));await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 assert.deepEqual(await p.evaluate(()=>S.buildings.find(b=>b.id===901).refining.minimum),{planks:{mode:'percent',value:25}});
 assert.deepEqual(errors,[]);
});
