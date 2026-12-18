'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,f)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function launch(t,{mobile=false,width=mobile?844:520,height=mobile?390:350}={}){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 const errors=[],external=[];
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false,time:9,seq:100,realm:'Overworld',realmGovernment:{rank:1}});
   Object.assign(seed.r,{wood:42,stone:20,food:30,gold:20});
   Object.assign(seed.progression,{chapter:1,tutorialDismissed:true});
   seed.owned.Overworld=['0,0'];
   seed.buildings=[{id:11,type:'civic',realm:'Overworld',x:0,z:-5,progress:1,hp:100,level:1,rotation:0}];
   const make=(id,name,role,x,z)=>({...seed.workers[0],id,name,role,primaryRole:role,x,z,homeId:null,phase:'seek',carry:null,autoBuild:false,previous:null,walkDistance:0,ageStage:'adult',parents:[],children:[],partnerId:null,sleepState:null});
   seed.workers=[make(1,'Ada','Woodcutter',2,0),make(2,'Arthur','Forager',-2,0)];
   for(let x=-22;x<=22;x++)for(let z=-4;z<=5;z++){
    seed.cleared['Overworld:'+x+','+z]=true;
    seed.terrainEdits??={};seed.terrainEdits['Overworld:'+x+','+z]=0;
   }
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const p=await ctx.newPage();p.setDefaultTimeout(5500);p.on('pageerror',e=>errors.push(e.message));
 const ready=()=>p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await ready();
 await p.evaluate(()=>{speed=0;closeModal()});
 const click=l=>mobile?l.tap():l.click(),button=name=>p.getByRole('button',{name,exact:true});
 const close=()=>click(button('Close window'));
 const check=()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[])};
 const snapshot=()=>p.evaluate(()=>({food:S.r.food,gold:S.r.gold,exp:regionalWorld().expeditions,
  explored:regionalWorld().explored||[],revealed:regionalWorld().factions.filter(f=>f.discovered).map(f=>f.id),
  people:S.workers.map(w=>({id:w.id,name:w.name,x:w.x,z:w.z,role:w.role,duty:w.regionalDuty??null})),quest:activeQuest()?.id}));
 const step=({sector,phase})=>p.waitForFunction(({sector,phase})=>{
  const world=regionalWorld();
  for(let i=0;i<4;i++){
   S.elapsed+=.05;regionalTick();
   for(const e of world.expeditions.filter(e=>e.kind==='scout')){
    const w=S.workers.find(q=>q.id===e.units[0]);if(w)workerTick(w,.05);
   }
   const e=world.expeditions.find(e=>e.kind==='scout'&&e.sector===sector);
   if(!e&&phase!=='done')throw Error('Scout ended before '+phase+' · '+JSON.stringify(world.log.slice(0,4)));
   if((e?.phase||'done')===phase)return true;
  }
  return false;
 },{sector,phase},{polling:16,timeout:45000}).catch(async error=>{throw Error(error+' '+JSON.stringify(await snapshot()));});
 return {p,click,button,close,check,ready,snapshot,step};
}
async function openAtlas(f){
 const {p,click}=f;
 await click(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
 await click(p.locator('#managementDock [onclick="openRegionalWorld()"]'));
 await p.getByRole('heading',{name:'World map',exact:true}).waitFor();
}
async function chooseSector(f,sector){
 const {p,click}=f,radio=p.getByRole('radio',{name:sector,exact:true});
 // The touch target is the authored compass tick, not the visually hidden radio.
 const id=await radio.getAttribute('id');
 const target=id?p.locator('label[for="'+id+'"]'):radio.locator('xpath=..');
 await click(target);
 assert.equal(await radio.isChecked(),true);
}
for(const mobile of [false,true])test('actual atlas selects without charging, dispatches named parties, and reads a genuine empty report '+(mobile?'on phone':'on desktop'),{timeout:100000},async t=>{
 const f=await launch(t,{mobile}),{p,click,snapshot,step,close}=f;
 await p.evaluate(()=>{
  const w=regionalWorld();
  // This old foreign-fixture terrain is flattened for precise Scout routing.
  // Start with its earlier River requirement already satisfied, as in a
  // grandfathered save; both actual River outcomes have their own suite.
  riverStoryState().grandfathered=true;
  w.factions=w.factions.filter(f=>scoutSector(f)!==4);
  renderUI();
 });
 assert.equal(await p.evaluate(()=>activeQuest()?.id),'scout');
 await openAtlas(f);
 const initial=await snapshot();
 const send=p.locator('#scoutSend');
 await p.locator('#scoutCandidate').selectOption('1');
 await chooseSector(f,'East');
 assert.deepEqual(await snapshot(),initial);
 await click(send);
 const east=await snapshot();assert.equal(east.exp.length,1);assert.deepEqual(east.exp[0].units,[1]);
 assert.equal(east.food,initial.food-8);assert.equal(east.gold,initial.gold-5);
 assert.equal(east.people[1].duty,null);assert.deepEqual(east.revealed,[]);
 await p.locator('#scoutCandidate').selectOption('2');
 await chooseSector(f,'West');
 assert.deepEqual(await snapshot(),east);
 await click(send);
 const west=await snapshot();assert.deepEqual(west.exp.map(e=>e.units[0]),[1,2]);assert.equal(west.food,initial.food-16);assert.equal(west.gold,initial.gold-10);
 assert.match(await p.locator('#dialog').innerText(),/Ada/);assert.match(await p.locator('#dialog').innerText(),/Arthur/);
 assert.equal(await p.locator('#dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
 await close();
 const tracker=p.locator('#questGuide');await tracker.waitFor();
 assert.equal(await p.evaluate(()=>activeQuest().id),'scout');
 const box=await tracker.boundingBox();
 assert.ok(box.x>=0&&box.x+box.width<=(mobile?844:520)&&box.height<=108&&(await tracker.locator('.quest-short-summary').boundingBox()).height<=58,JSON.stringify(box));
 assert.match(await tracker.locator('.quest-short-copy').innerText(),/Wait for a scout report/);
 // The small HUD keeps its original quick action reachable; expanded details
 // preserve the live two-scout count and the same destination.
 const viewScouts=tracker.getByRole('button',{name:'View scouts'});
 assert.ok(await viewScouts.evaluate(e=>{const b=e.getBoundingClientRect();return b.height>=44&&e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}));
 await click(viewScouts);
 await p.getByRole('heading',{name:'World map',exact:true}).waitFor();
 assert.equal(await p.locator('#scoutExpeditions .scout-card').count(),2);
 await close();
 await step({sector:4,phase:'survey'});
 const travelling=await snapshot();assert.ok(Math.abs(travelling.people[1].x-west.people[1].x)>5);assert.deepEqual(travelling.revealed,[]);
 // The existing survey spends .65 of an in-game day off-map. Advance
 // only the fixture clock to its deadline; the real pathfinder still walks home.
 await p.evaluate(()=>{
   const w=regionalWorld(),west=w.expeditions.find(e=>e.sector===4),east=w.expeditions.find(e=>e.sector===0);
   if(east?.phase==='survey'&&east.arrive<=west.arrive+20)east.arrive=west.arrive+DAY_SECONDS*.25;
   S.elapsed=west.arrive-.03;
 });
 await step({sector:4,phase:'done'});
 const done=await snapshot();assert.deepEqual(done.explored,[4]);assert.deepEqual(done.revealed,[]);assert.equal(done.people[1].duty,null);assert.equal(done.people[1].role,'Forager');
 assert.equal(await p.evaluate(()=>storyQuests().find(q=>q.id==="scout").done),true);
 assert.equal(await p.evaluate(()=>regionalWorld().factions.some(f=>scoutSector(f)===4&&f.discovered)),false);
 await openAtlas(f);
 assert.match(await p.locator('#dialog').innerText(),/no settlement found|no discovery|empty/i);
 f.check();
});

test('legacy scout resumes after reload, elapsed travel changes estimates, and People recall restores work without a report',{timeout:105000},async t=>{
 const f=await launch(t,{mobile:true,width:390,height:844}),{p,click,snapshot,step,close,ready}=f;
 const original=await snapshot();
 await p.evaluate(()=>{
  const world=regionalWorld(),w=S.workers.find(w=>w.id===1);
  const home={x:w.x,z:w.z},eid=world.seq++;
  const exit=scoutExit(w,0)[0];
  if(!exit)throw Error('fixture lacks usable east exit');
  Object.assign(w,exit,{regionalDuty:-eid});
  world.expeditions.push({id:eid,kind:'scout',sector:0,units:[w.id],phase:'survey',points:[exit],index:0,home,deadline:S.elapsed+DAY_SECONDS*2,arrive:S.elapsed+DAY_SECONDS*.65,exit});
  saveGame(true);
 });
 await p.reload({waitUntil:'domcontentloaded'});await ready();await p.evaluate(()=>{speed=0;closeModal()});
 assert.match(await p.evaluate(()=>storyQuests().find(q=>q.id==='scout').title),/Wait for a scout report/);
 await openAtlas(f);
 const eta=()=>p.locator('[data-scout-eta]').innerText().then(v=>Number(v.match(/\d+/)?.[0]));
 const initialETA=await eta();assert.ok(initialETA>7);
 await close();
 await p.evaluate(()=>{S.elapsed+=DAY_SECONDS*.33;regionalTick()});
 await click(p.locator('#mobileNav [data-mobile-tab=people]'));
 const scoutStatus=p.locator('.people-scout-status:visible');
 await click(scoutStatus);
 assert.ok((await eta())<initialETA);
 const recall=p.getByRole('button',{name:'Recall scout',exact:true});
 const parked=await snapshot();
 p.once('dialog',d=>d.dismiss());await click(recall);
 assert.deepEqual(await snapshot(),parked);
 p.once('dialog',d=>d.accept());await click(recall);
 const returning=await snapshot();
 assert.equal(returning.exp[0].phase,'return');assert.equal(returning.exp[0].recalled,true);
 assert.equal(returning.people[0].x,parked.people[0].x);assert.equal(returning.people[0].z,parked.people[0].z);
 assert.deepEqual(returning.explored,[]);assert.deepEqual(returning.revealed,[]);
 await close();
 await step({sector:0,phase:'done'});
 const finish=await snapshot();assert.deepEqual(finish.explored,[]);assert.deepEqual(finish.revealed,[]);
 assert.equal(finish.food,original.food);assert.equal(finish.gold,original.gold);
 assert.equal(finish.people[0].role,'Woodcutter');assert.equal(finish.people[0].duty,null);
 assert.ok(Math.abs(finish.people[0].x-original.people[0].x)<.6);
 assert.equal(await p.evaluate(()=>storyQuests().find(q=>q.id==='scout').done),false);
 f.check();
});

test('old Chapter II map remains gated by supplies and separate from ranks and Chronicle',{timeout:35000},async t=>{
 const f=await launch(t),{p,click,close,snapshot}=f;
 await p.evaluate(()=>{S.r.gold=4;renderUI()});
 await openAtlas(f);
 const before=await snapshot(),send=p.locator('#scoutSend');
 assert.equal(await send.isDisabled(),true);
 await chooseSector(f,'East');
 assert.equal(await send.isDisabled(),true);
 assert.match(await p.locator('#scoutDraft').innerText(),/1 more gold/);
 assert.equal(await p.locator('#scoutPins circle').count(),0);
 assert.deepEqual(await snapshot(),before);
 await close();
 await click(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
 await click(p.locator('#lifeButton'));
 await p.getByRole('heading',{name:'Kingdom chronicle'}).waitFor();
 await click(p.getByRole('button',{name:'History',exact:true}));
 await p.getByRole('heading',{name:'Recorded history',exact:true}).waitFor();
 await close();
 await click(p.locator('#mobileNav [data-mobile-tab=tools]'));
 await click(p.getByRole('button',{name:/Kingdom ranks/}));
 await p.getByRole('heading',{name:'Village of Blockshire',exact:true}).waitFor();
 assert.ok(await p.getByRole('button',{name:'Proclaim Town',exact:true}).isDisabled());
 f.check();
});

test('Scout is a selectable job, permits an idle backup, and reports a real ruin without changing profession', {timeout:90000},async t=>{
 const f=await launch(t,{width:1280,height:780}),{p,click,button,snapshot,step}=f;
 await p.evaluate(()=>{riverStoryState().grandfathered=true;window.inspectWorker(1)});
 const more=p.locator('#right details.profession-more summary');
 if(await more.isVisible())await click(more);
 await click(p.locator('#right [data-profession="Scout"]'));
 assert.equal((await snapshot()).people[0].role,'Scout');
 let backup=await p.evaluate(()=>{
  const w=S.workers[1];if(!assignPrimaryRole(w,'Builder'))throw Error('fixture Builder unavailable');
  window.setBackupRole(w.id,'Scout');
  const ready=scoutAvailable(w);
  w.carry={wood:2};const busy=scoutAvailable(w);w.carry=null;
  return [w.role,w.backupRole,ready,busy];
 });
 assert.deepEqual(backup,['Builder','Scout',true,false]);
 await click(button('Plan scout expedition'));
 assert.equal(await p.locator('#scoutCandidate').inputValue(),'1');
 assert.match(await p.locator('#scoutCandidate option[value="2"]').textContent(),/Backup Scout/);
 await chooseSector(f,'East');
 assert.match(await p.locator('#scoutDraft').textContent(),/on foot.*one game day/i);
 await click(button('Dispatch scout'));
 assert.deepEqual((await snapshot()).exp[0].units,[1]);
 await step({sector:0,phase:'survey'});
 await p.evaluate(()=>{
  const w=regionalWorld(),e=w.expeditions.find(q=>q.sector===0);
  w.factions=w.factions.filter(q=>scoutSector(q)!==0);
  discoveries().push({id:'scout-fixture-ruin',realm:'Overworld',...e.exit,name:'Hidden stone arch',landmark:2,dismantled:false});
  S.elapsed=e.arrive-.01;
 });
 await step({sector:0,phase:'done'});
 assert.deepEqual((await snapshot()).people.map(w=>[w.role,w.duty]),[['Scout',null],['Builder',null]]);
 await p.evaluate(()=>refreshRegionalScoutUI(true));
 assert.match(await p.locator('#scoutReports').innerText(),/found Hidden stone arch/);
 assert.equal(await p.locator('.scout-ruin-pin').count(),1);
 await click(button('Locate ruin'));
 assert.equal(await p.evaluate(()=>selected?.id),'scout-fixture-ruin');
 f.check();
});

for(const mobile of [false,true])test('World Map reports a scout return without closing on '+(mobile?'phone':'desktop'),{timeout:45000},async t=>{
 const f=await launch(t,{mobile,width:mobile?844:1280,height:mobile?390:760}),{p,click,close}=f;
 await openAtlas(f);
 const heading=p.getByRole('heading',{name:'World map',exact:true});
 const paused=await p.evaluate(()=>{
  const world=regionalWorld(),worker=S.workers[0],id=world.seq++,home={x:worker.x,z:worker.z};
  const sector=4;world.factions=world.factions.filter(f=>scoutSector(f)!==sector);
  worker.regionalDuty=-id;
  world.expeditions.push({id,kind:'scout',sector,units:[worker.id],phase:'survey',points:[home],index:0,home,exit:home,deadline:S.elapsed+DAY_SECONDS*2,arrive:S.elapsed+1});
  refreshRegionalScoutUI(true);
  return S.elapsed;
 });
 await p.waitForTimeout(600);
 assert.equal(await p.evaluate(()=>S.elapsed),paused,'explicit pause still holds with an ordinary menu open');
 assert.match(await p.locator('#scoutExpeditions').innerText(),/Surveying/);
 await close();
 await click(p.getByRole('button',{name:'Normal speed',exact:true}));
 await openAtlas(f);
 assert.equal(await p.evaluate(()=>speed),1);
 assert.match(await p.locator('#dialog').innerText(),/Scouts keep travelling while the map is open/);
 await p.waitForFunction(()=>regionalWorld().explored?.includes(4),undefined,{timeout:12000});
 await heading.waitFor();
 await p.waitForFunction(()=>document.querySelector('#scoutReports')?.textContent.match(/no settlement found|no discovery|empty/i));
 assert.equal(await p.locator('#scoutExpeditions .scout-card').count(),0);
 assert.ok(await p.evaluate(()=>S.elapsed)>paused);
 f.check();
});
