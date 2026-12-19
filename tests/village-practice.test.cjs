'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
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
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false,options={}){
 const ctx=await browser.newContext({viewport:options.viewport||(mobile?{width:844,height:390}:{width:1120,height:720}),hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(({seed,hidden})=>{
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key+'-graphics'))localStorage.setItem(key+'-graphics','{"preset":"Low"}');
  if(seed&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...seed,offlineAt:Date.now(),offlineEligible:false}));
  if(hidden)localStorage.setItem(key+'-quest-hidden','1');
 },{seed:options.seed??null,hidden:!!options.hidden});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 if(!options.seed){
  await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
  const start=p.getByRole('button',{name:'Start guided game',exact:true});
  await (mobile?start.tap():start.click());
 }
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:36000});
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}


for(const mobile of [false,true])test('optional village projects follow the story on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 await p.evaluate(()=>{openObjectives()});
 await p.getByRole('button',{name:'Optional village quests',exact:true}).waitFor({state:'hidden'});
 await p.evaluate(()=>{S.r.wood=storageAutoCap('wood');window.selectTownCore();openObjectives()});
 await p.getByRole('button',{name:'Optional village quests',exact:true}).click();
 const d=p.getByRole('heading',{name:'Village projects'});
 await d.waitFor();
 assert.equal(await p.getByText('Room to spare',{exact:false}).count(),1);
 assert.equal(await p.getByText('Storage is full.',{exact:false}).count(),1);
 assert.equal(await p.getByRole('button',{name:'Show Storage in Build'}).count(),0);
 assert.equal(await p.getByText('From river to table',{exact:false}).count(),0);
 await p.evaluate(()=>{
  S.progression.goals.cottage=true;S.r.wood=20;S.r.stone=10;openObjectives();
 });
 await p.getByRole('button',{name:'Optional village quests',exact:true}).click();
 await p.getByRole('button',{name:'Show Storage in Build',exact:true}).click();
 assert.equal(await p.evaluate(()=>mode),null);
 await p.locator('#mobileNav [data-mobile-tab="build"]').click();
 const village=p.locator('#tabs').getByRole('button',{name:'Village',exact:true});if(await village.isVisible())await village.click();
 await p.locator("#tiles [onclick=\"choose('storage')\"]").click();
 assert.ok(await p.evaluate(()=>mode==='storage'));
 const stages=await p.evaluate(()=>{
  const b=(id,type,x,z,extra={})=>({id,type,x,z,realm:'Overworld',hp:100,progress:1,level:1,...extra});

  const read=()=>({...Object.fromEntries(VILLAGE_PRACTICE.map(q=>[q.id,practiceDone(q)])),grinder:grinderStoryComplete()});
  S.buildings=[b(901,'storage',0,0),b(902,'fishdock',2,0)];
  S.roads=[0,2,4].map(x=>({x,z:3,realm:'Overworld',type:'road'}));const scattered=read();
  S.roads=[0,1,2].map(x=>({x,z:3,realm:'Overworld',type:'road'}));
  depositCargo({carry:{food:6},role:'Farmer'},S.buildings[0]);const farm=read();
  depositCargo({carry:{food:6},role:'Fisher',fishCargo:1},S.buildings[0]);
  S.buildings.push(b(903,'grinder',4,3),b(904,'lever',5,3,{on:false}));tickGrinders(25);
  const off=read();S.buildings.at(-1).on=true;tickGrinders(25);const on=read();
  openVillagePractice();saveGame(true);
  return {scattered,farm,off,on,story:S.progression.goals,stored:JSON.parse(localStorage.getItem(KEY)).progression.journal};
 });
 assert.equal(stages.scattered.paths,false);assert.equal(stages.farm.paths,true);
 assert.equal(stages.farm.fishing,false);assert.equal(stages.off.fishing,true);
 assert.equal(stages.off.grinder,false);assert.equal(stages.on.grinder,true);
 assert.deepEqual(stages.on,{storage:true,treefarm:false,paths:true,fishing:true,pen:false,grinder:true});
 assert.equal(stages.stored.villagePractice_paths,true);assert.equal(stages.stored.villagePractice_grinder,true);
 assert.equal(stages.story.defence,undefined);assert.deepEqual(errors,[]);
});

const getOffer=(p,material='wood')=>p.evaluate(material=>({
 used:storageUsed(),free:storageIntakeFree(material),materialCap:storageAutoCap(material),cap:storageCapacity(),foodRoom:storageIntakeFree('food'),gold:S.r.gold,stock:S.r[material]||0,quest:activeQuest()?.id,chapter:chapterIndex(),
 cottage:!!S.progression.goals.cottage,farmLock:techLocked('farm'),storageLock:techLocked('storage'),
 offer:!!S.progression.journal?.villagePractice_storageOffered,seen:!!S.progression.journal?.villagePractice_storageSeen,
 done:!!S.progression.journal?.villagePractice_storage,log:(S.diagnosticLog||[]).filter(x=>x.message==='Optional quest offered: Build Storage').length
}),material);
async function evidence(p,name){
 if(!process.env.BLOCKSHIRE_EVIDENCE)return;
 await fs.mkdir(process.env.BLOCKSHIRE_EVIDENCE,{recursive:true});
 await p.screenshot({path:path.join(process.env.BLOCKSHIRE_EVIDENCE,name+'.png')})
}

for(const touch of [false,true])test('one genuine full delivery offers an attainable early Storage side quest on '+(touch?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,touch),act=l=>touch?l.tap():l.click();
 await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{role:'Woodcutter',primaryRole:'Woodcutter',carry:null});
  // Clearing the obstacle is already complete in this starter fixture. A
  // real placement changes navigation, so don't depend on today's best obstacle.
  S.progression.goals.clearObstacle=true;
  S.harvest=1;S.time=12;S.r.wood=storageAutoCap('wood')-1;S.r.stone=20;S.r.food=8;
  window.gameHUD?.hidePanels();renderUI();
 });
 const before=await getOffer(p),tracker=p.locator('[data-storage-quest="tracker"]');
 assert.equal(before.free,1);assert.equal(before.offer,false);assert.equal(before.chapter,0);assert.equal(before.quest,'cottage');
 assert.match(before.storageLock,/Build a cottage/);assert.equal(await tracker.count(),0);
 assert.match(await p.evaluate(()=>villageAlerts()[0][0]),/nearly full/);
 const fill=await p.evaluate(()=>{
  const w=S.workers[0],receipt={};w.carry={wood:1};
  const ok=depositCargo(w,null,receipt);if(ok)w.carry=null;
  renderUI();
  return {ok,receipt,alert:villageAlerts()[0][0]};
 });
 assert.deepEqual(fill,{ok:true,receipt:{gains:{wood:1},discarded:{}},alert:'A material store is full'});
 await tracker.waitFor();
 assert.ok(await tracker.evaluate(e=>{
  const b=e.getBoundingClientRect(),t=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
  return b.height>=44&&t?.closest('[data-storage-quest="tracker"]')===e&&b.top>=document.querySelector('.top').getBoundingClientRect().bottom-1
 }));
 const full=await getOffer(p);
 assert.equal(full.free,0);assert.ok(full.foodRoom>0);assert.equal(full.offer,true);assert.equal(full.log,1);
 assert.equal(full.quest,before.quest);assert.equal(full.farmLock,before.farmLock);assert.equal(full.storageLock,'');
 await evidence(p,touch?'touch-first-full-quest':'desktop-first-full-quest');
 // Clearing a little room and reloading must not silently drop the optional project.
 await p.evaluate(()=>{pay({wood:2});renderUI();saveGame(true)});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();window.gameHUD?.hidePanels();renderUI()});
 const recovered=await getOffer(p);
 assert.equal(recovered.free,2);assert.equal(recovered.offer,true);assert.equal(recovered.log,1);
 assert.equal(recovered.quest,before.quest);
 // The one-time announcement must not rerun on reload. The actual quest is still open.
 assert.equal(await tracker.count(),0);
 await p.evaluate(()=>{openObjectives()});
 await act(p.locator('[data-storage-quest="journal"]'));
 await p.getByRole('heading',{name:'Build Storage',exact:true}).waitFor();
 await act(p.getByRole('button',{name:'Show Storage in Build',exact:true}));
 assert.equal(await p.evaluate(()=>mode),null);
 await act(p.locator('#mobileNav [data-mobile-tab="build"]'));
 const village=p.locator('#tabs').getByRole('button',{name:'Village',exact:true});if(await village.isVisible())await act(village);
 await act(p.locator("#tiles [onclick=\"choose('storage')\"]"));
 await p.waitForFunction(()=>mode==='storage');
 const site=await p.evaluate(touch=>{
  const rect=canvas.getBoundingClientRect();
  for(let x=-5.5;x<=5.5;x++)for(let z=-5.5;z<=5.5;z++){
   if(canBuild('storage',x,z))continue;
   target=[x,ground(x,z),z];az=.28;el=.91;distance=17;
   const xy=projectionOverlay(rect.width,rect.height)([x,ground(x,z),z]),X=rect.left+xy[0],Y=rect.top+xy[1];
   const q=placementPoint('storage',rayGround(X,Y));
   if(!q||q.x!==x||q.z!==z)continue;
   if(!touch&&document.elementFromPoint(X,Y)!==canvas)continue;
   hover={x,z,rawX:x,rawZ:z};overlayKey='';touchBuildStatusKey='';updatePlacementControls();
   return {x,z,X,Y,wood:S.r.wood,stone:S.r.stone}
  }
 },touch);
 assert.ok(site,'an accessible site must exist without the normal cottage unlock');
 if(touch){
  await p.locator('#touchBuildFind').tap();
  await p.waitForFunction(()=>$('touchBuildConfirm')&&!$('touchBuildConfirm').disabled);
  await p.locator('#touchBuildConfirm').tap();
 }else await p.mouse.click(site.X,site.Y);
 const queued=await p.evaluate(({x,z})=>{
  const b=buildings().find(b=>b.type==='storage'&&b.x===x&&b.z===z);
  return {id:b?.id,progress:b?.progress,wood:S.r.wood,stone:S.r.stone,duplicate:buildLimit('storage'),cap:storageCapacity()};
 },site);
 assert.ok(queued.id&&queued.progress<1);assert.equal(queued.cap,before.cap);assert.equal(await p.evaluate(()=>storageAutoCap('wood')),before.materialCap);assert.match(queued.duplicate,/limit: 1/i);
 assert.equal(site.wood-queued.wood,18);assert.equal(site.stone-queued.stone,5);
 await p.evaluate(()=>{openObjectives()});
 await act(p.locator('[data-storage-quest="journal"]'));
 assert.equal(await p.getByRole('button',{name:'Show Storage in Build',exact:true}).count(),0);
 await act(p.getByRole('button',{name:'Show construction',exact:true}));
 assert.equal(await p.evaluate(()=>selected?.id),queued.id);
 await p.evaluate(id=>{
  const b=buildings().find(q=>q.id===id);
  finishBuilding(b);renderUI();saveGame(true);
 },queued.id);
 const finished=await getOffer(p);
 assert.equal(finished.done,true);assert.equal(finished.cap,before.cap+750);assert.equal(finished.materialCap,before.materialCap+150);assert.equal(finished.quest,before.quest);
 // Full again after the original project, even if the original depot is gone.
 await p.evaluate(id=>{
  S.buildings=S.buildings.filter(b=>b.id!==id);
  S.r.wood=storageAutoCap('wood');renderUI();openObjectives();
 },queued.id);
 assert.equal(await p.locator('[data-storage-quest="journal"]').count(),0);
 assert.equal((await getOffer(p)).log,1);
 await act(p.getByRole('button',{name:'Optional village quests',exact:true}));
 assert.equal(await p.getByText('✓ Room to spare',{exact:true}).count(),1);
 assert.deepEqual(errors,[]);
});

for(const alreadyDone of [false,true])test('pre-feature full save '+(alreadyDone?'with a completed project does not repeat it':'persists the new offer and exposes it with the tracker hidden'),async t=>{
 const seed=structuredClone(require('./fixtures/town-hall-supplies.json'));
 // Level-one Town Hall grants 216 Auto Wood capacity; legacy save has no per-material settings.
 seed.r={wood:216,stone:20,food:5,gold:60};seed.time=12;seed.diagnosticLog=[];seed.storageOverflow={};seed.events=[];seed.trader=null;
 if(alreadyDone)seed.progression.journal.villagePractice_storage=true;
 const {p,errors}=await launch(t,true,{seed,hidden:true,viewport:{width:320,height:568}});
 const s=await getOffer(p);
 assert.equal(s.free,0);assert.ok(s.foodRoom>0);assert.equal(s.offer,!alreadyDone);assert.equal(s.log,alreadyDone?0:1);
 assert.equal(await p.locator('#questGuide').isVisible(),false);
 const badge=p.locator('#questTrackerToggle');
 assert.equal(await badge.evaluate(b=>b.classList.contains('storage-quest-unread')),!alreadyDone);
 const menu=p.locator('#mobileNav [data-mobile-tab="tools"]');
 await menu.tap();
 await p.getByRole('button',{name:/Quest journal/i}).tap();
 const card=p.locator('[data-storage-quest="journal"]');
 if(alreadyDone)assert.equal(await card.count(),0);
 else{
  await card.tap();await p.getByRole('heading',{name:'Build Storage',exact:true}).waitFor();
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).progression.journal);
  assert.equal(saved.villagePractice_storageOffered,true);assert.equal(saved.villagePractice_storageSeen,true);
  assert.equal(await p.getByRole('button',{name:'Show Storage in Build',exact:true}).isVisible(),true);
 }
 assert.deepEqual(errors,[]);
});

test('an oversized trader purchase with free capacity is not a full-storage quest',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  S.time=12;S.r.stone=storageAutoCap('stone')-3;S.r.food=8;S.r.gold=120;
  S.trader={id:909,phase:'trading',realm:'Overworld',name:'Fixture trader',x:3,z:3};
  renderUI();
 });
 const before=await getOffer(p,'stone');
 assert.equal(before.free,3);assert.equal(before.offer,false);
 // Enter the existing merchant window in the fixture; the purchase itself is a trusted click.
 await p.evaluate(()=>openTrader());
 await p.getByRole('button',{name:'Buy',exact:true}).first().click();
 const stone=p.locator('#dialog .row.line').filter({hasText:'Buy 10 stone'}).getByRole('button',{name:'Buy',exact:true});
 await stone.click();
 await p.getByText('Not enough room for that material in storage.',{exact:true}).waitFor();
 const after=await getOffer(p,'stone');
 assert.equal(after.free,before.free);assert.equal(after.gold,before.gold);assert.equal(after.stock,before.stock);assert.equal(after.offer,false);assert.equal(after.log,0);
 assert.deepEqual(errors,[]);
});
