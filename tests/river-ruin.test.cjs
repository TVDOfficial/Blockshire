'use strict';
const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(withFixtureUnlocks(name,await fs.readFile(path.join(root,name))))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}
const evidence=process.env.BLOCKSHIRE_EVIDENCE;
async function shot(p,name){
 if(!evidence)return;
 await fs.mkdir(evidence,{recursive:true});
 await p.screenshot({path:path.join(evidence,name+'.png')})
}

async function survey(p){
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:12000});
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='riverRuin')),false);
 await p.evaluate(()=>{
  const keys=chapterGoals.map(q=>q.id);
  S.progression={chapter:1,goals:Object.fromEntries(keys.map(k=>[k,true]))};
  S.buildings.push({id:901,type:'house',realm:'Overworld',hp:100,level:1,progress:1,x:-4,z:3,rotation:0});
  S.r.wood=70;S.r.stone=70;S.r.gold=300;S.time=13;
  const builder=S.workers[0];if(!setRole(builder,'Builder'))throw Error('test builder');
  S.buildings.push({id:902,type:'civic',realm:'Overworld',hp:100,level:1,progress:.9,x:0,z:0,rotation:0});
  renderUI();
 });
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='riverRuin')),false);
 await p.evaluate(()=>{finishBuilding(S.buildings.find(b=>b.id===902));renderUI();window.openObjectives()});
 assert.equal(await p.evaluate(()=>activeQuest()?.id),'riverRuin');
 assert.equal(await p.evaluate(()=>rankRequirements(1).find(r=>r.text==='Complete Across the River')?.ok),false);
 await p.getByRole('button',{name:/Across the River/}).click();
 await p.getByRole('button',{name:'Locate ruin',exact:true}).click();
 return p.evaluate(()=>{const d=riverRuin();return {water:d.bridgeWater,near:d.bridgeHint,far:d,bank:d.bridgeBank}})
}

for(const mobile of [false,true])test('Actual bank route, crew and '+(mobile?'salvage on touch':'restoration on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 p.setDefaultTimeout(8000);
 await p.waitForFunction(()=>!!riverRuin());
 assert.equal(await p.locator('.river-narrative-marker',{hasText:'Ruined watchtower'}).count(),0);
 await shot(p,'ruin-start-'+(mobile?'phone':'desktop'));
 const plan=await survey(p);
 assert(plan.water.length>=1);
 const blocked=await p.evaluate(()=>{const d=riverRuin();return ruinAccess(d)});
 assert.notEqual(blocked,'ready');
 const unrelated=await p.evaluate(({water})=>{
  const d=riverRuin(),near=townLocal(0,2.6);
  // An unrelated completed bridge tile is deliberately disconnected from the crossing.
  S.roads.push({x:Math.round(near.x),z:Math.round(near.z),realm:'Overworld',type:'bridge',material:'bridge'});
  navRevision++;
  return water.length>=1&&ruinAccess(d)!=='ready';
 },plan);
 assert(unrelated);
 await p.evaluate(({water})=>{
  for(const q of water){
   const plot=tile(q.x,q.z);if(!S.owned.Overworld.includes(plot)){window.claimTerritory(plot);if(!S.owned.Overworld.includes(plot))throw Error('Plot unavailable: '+plot)}
  }
  window.openRiverRuinQuest();
 },plan);
 await p.getByRole('button',{name:'Locate crossing',exact:true}).click();
 await p.locator('.river-narrative-marker',{hasText:'Suggested crossing'}).waitFor({state:'visible'});
 await p.evaluate(({water})=>{
  window.openRiverRuinQuest();
 },plan);
 await p.getByRole('button',{name:'Choose wood bridge'}).click();
 await p.evaluate(({water})=>{
  lineDraw={type:'bridge',realm:'Overworld',cells:new Map(water.map(q=>[q.x+','+q.z,q]))};
  confirmLine();
 },plan);
 await p.getByRole('button',{name:'Build selection'}).click();
 const initialBridge=await p.evaluate(({water})=>({orders:S.buildings.filter(b=>b.type==='bridge'&&b.progress<1).length,cost:water.length*3,wood:S.r.wood}),plan);
 assert.equal(initialBridge.orders,plan.water.length);
 assert(initialBridge.wood<70);
 assert.notEqual(await p.evaluate(()=>ruinAccess(riverRuin())),'ready');
 const bankCrossed=await p.evaluate(async ({water})=>{
  const w=S.workers[0];
  for(let i=0;i<450&&water.some(q=>!bridgeAt(q.x,q.z));i++){
   S.elapsed+=.25;builderTick(w,.25);
   if(i%5===0)await new Promise(r=>setTimeout(r,16));
  }
  return {done:water.every(q=>bridgeAt(q.x,q.z)),reason:w.waitReason};
 },plan);
 assert.equal(bankCrossed.done,true,bankCrossed.reason);
 await p.waitForFunction(()=>ruinAccess(riverRuin())==='ready',null,{timeout:12000,polling:140});
 await p.evaluate(()=>window.focusDiscovery(riverRuin().id));
 await shot(p,mobile?'ruin-phone-choice':'ruin-desktop-choice');
 const decision=p.getByRole('button',{name:mobile?'Dismantle ruin…':'Restore ruin…'});
 if(mobile)await decision.tap();else await decision.click();
 await p.locator('input[name=ruinCrew]').first().check();
 await p.getByRole('button',{name:'Assign builders'}).click();
 const initial=await p.evaluate(()=>{const d=riverRuin(),w=S.workers[0];ruinBuilderTick(w,.08);return {kind:d.work?.kind,progress:d.work?.progress,walking:w.waitReason,food:S.r.food,wood:S.r.wood,stone:S.r.stone,gold:S.r.gold,worksite:d.work?.crew[0]===w.id}});
 assert.equal(initial.kind,mobile?'dismantle':'restore');assert.equal(initial.progress,0);assert.equal(initial.walking,'Walking to the ruin');assert(initial.worksite);
 const result=await p.evaluate(async salvage=>{
  const d=riverRuin(),w=S.workers[0];
  if(salvage)S.r.stone+=storageFree();
  let crossed=false;
  {
   // Advance simulation time, but use the real worker route and movement all the way.
   for(let i=0;i<280&&dist2(w,d)>.58;i++){
    S.elapsed+=.12;ruinBuilderTick(w,.12);
    const x=Math.round(w.x),z=Math.round(w.z);
    if(wet(x,z)&&bridgeAt(x,z))crossed=true;
    if(i%6===0)await new Promise(r=>setTimeout(r,20));
   }
  }
  const old=JSON.parse(JSON.stringify(S)); old.offlineEligible=false; S=old;navRevision++;
  while(ruinAccess(riverRuin())==='checking')await new Promise(r=>setTimeout(r,60));
  const d2=riverRuin(),w2=S.workers[0],before={wood:S.r.wood,stone:S.r.stone,gold:S.r.gold},stage=[];
  for(let i=0;i<63;i++)ruinBuilderTick(w2,.2);
  const blocked=salvage&&d2.work?.progress===1&&!d2.dismantled&&S.r.wood===before.wood;
  if(salvage){S.r.stone-=25;ruinBuilderTick(w2,.2)}
  const after={wood:S.r.wood,stone:S.r.stone,gold:S.r.gold};
  for(let i=0;i<10;i++)ruinBuilderTick(w2,.2);
  const saved=JSON.parse(localStorage.getItem('blockshire-save-v2')).discoveries.find(x=>x.id===d2.id);
  return {crossed,blocked,before,after,restored:!!d2.restored,dismantled:!!d2.dismantled,saved,twice:S.r.gold!==after.gold||S.r.wood!==after.wood};
 },mobile);
 if(mobile){assert(result.crossed,'Touch Builder really crosses');assert(result.blocked&&result.dismantled&&!result.restored);assert.equal(result.after.wood,result.before.wood+6);assert(result.saved.dismantled)}
 else {assert(result.crossed,'Builders really cross a completed bridge before working');assert(result.restored&&!result.dismantled);assert.equal(result.after.gold,result.before.gold+40);assert(result.saved.restored)}
 assert.equal(result.twice,false);
 assert.equal(await p.evaluate(()=>storyQuests().find(q=>q.id==='riverRuin')?.done),true);
 assert.equal(await p.evaluate(()=>rankRequirements(1).find(r=>r.text==='Complete Across the River')?.ok),true);
 assert.deepEqual(errors,[]);
});

test('Old generic ruin cannot bypass access, and cancelling releases crew and returns funds once',async t=>{
 const {p,errors}=await launch(t);
 p.setDefaultTimeout(8000);
 await p.evaluate(()=>{
  const w=S.workers[0];setRole(w,'Builder');S.r.wood=100;S.r.stone=100;
  const h=townLocal(0,2.6);
  S.discoveries=[{id:'old-ruin',realm:'Overworld',plot:tile(h.x,h.z),x:h.x,z:h.z,landmark:1,name:'Ancient relic cache',reward:{gold:5},claimed:true}];
  window.lifeRestore(0); // Existing button now opens the new workflow instead of immediate reward.
 });
 await p.waitForFunction(()=>ruinAccess(discoveries()[0])==='ready',null,{timeout:12000,polling:200});
 await p.evaluate(()=>window.focusDiscovery('old-ruin'));
 const before=await p.evaluate(()=>({wood:S.r.wood,stone:S.r.stone,gold:S.r.gold}));
 await p.getByRole('button',{name:'Restore ruin…'}).click();
 await p.locator('input[name=ruinCrew]').first().check();await p.getByRole('button',{name:'Assign builders'}).click();
 const paid=await p.evaluate(()=>{const d=discoveries()[0],w=S.workers[0];Object.assign(w,{x:d.x,z:d.z});ruinBuilderTick(w,.3);return {progress:d.work?.progress,wood:S.r.wood,stone:S.r.stone}});
 assert(paid.progress>0);assert.equal(paid.wood,before.wood-15);assert.equal(paid.stone,before.stone-35);
 await p.getByRole('button',{name:'Cancel work'}).click();
 const after=await p.evaluate(()=>{window.cancelRuinWork('old-ruin');const d=discoveries()[0];return {wood:S.r.wood+(S.storageOverflow?.wood||0),stone:S.r.stone+(S.storageOverflow?.stone||0),gold:S.r.gold,work:!!d.work,restored:!!d.restored}});
 assert.deepEqual(after,{...before,work:false,restored:false});assert.deepEqual(errors,[]);
});

test('Old game on Chapter III is not pushed back, but gains a single ruin',async t=>{
 const {p,errors}=await launch(t),original=await p.evaluate(()=>riverRuin());
 const save=structuredClone(require('./fixtures/camp-road-pocket.json').snapshot);
 Object.assign(save,{offlineAt:Date.now(),offlineEligible:false,progression:{chapter:2,goals:{},journal:{}},
  realmGovernment:{rank:1},discoveries:[]});
 await p.evaluate(raw=>{loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw))},save);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:15000});
 assert.deepEqual(await p.evaluate(()=>({chapter:chapterIndex(),done:riverStoryComplete(),count:discoveries().filter(d=>d.riverRuin).length})),{chapter:2,done:true,count:1});
 assert.equal(await p.evaluate(()=>!!S.riverStory.grandfathered),true);
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='riverRuin')),false);
 assert.deepEqual(errors,[]);
});
test('Existing resolved river ruin survives migration without duplicate',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:15000});
 const save=await p.evaluate(()=>{const raw=JSON.parse(JSON.stringify(S));delete raw.riverStory;raw.offlineEligible=false;raw.discoveries.find(d=>d.riverRuin).dismantled=true;return raw});
 await p.evaluate(raw=>{loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw))},save);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 assert.deepEqual(await p.evaluate(()=>({id:riverRuin()?.id,done:riverStoryComplete(),count:discoveries().filter(d=>d.riverRuin).length})),{id:save.discoveries.find(d=>d.riverRuin).id,done:true,count:1});
 assert.deepEqual(errors,[]);
});

for(const occupied of [false,true])test(occupied?'Legacy occupied ruin footprint is left alone':'Existing usable bridge is accepted on legacy reload',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin());
 const save=await p.evaluate(occupied=>{
  const d=riverRuin(),raw=JSON.parse(JSON.stringify(S)); delete raw.riverStory;
  raw.offlineEligible=false; raw.discoveries=[];
  raw.progression={chapter:1,goals:Object.fromEntries(chapterGoals.map(q=>[q.id,true])),journal:{}};
  raw.buildings.push({id:910,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  if(occupied)raw.buildings.push({id:911,type:'farm',realm:'Overworld',hp:100,level:1,progress:1,x:d.x,z:d.z,rotation:0});
  for(const q of d.bridgeWater){const k=tile(q.x,q.z);if(!raw.owned.Overworld.includes(k))raw.owned.Overworld.push(k);raw.roads.push({...q,type:'bridge',material:'bridge',realm:'Overworld'})}
  return raw;
 },occupied);
 await p.evaluate(raw=>{loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw))},save);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:15000});
 if(!occupied)await p.waitForFunction(()=>ruinAccess(riverRuin())==='ready',null,{timeout:15000});
 const state=await p.evaluate(()=>{const crop=buildings().find(b=>b.id===911),d=riverRuin();return {crop,dist:crop&&dist2(crop,d),status:activeQuest()?.detail,roadCount:S.roads.filter(r=>r.type==='bridge').length,options:ruinInspect(d)}});
 assert.equal(state.roadCount,save.roads.length);
 if(occupied){assert.equal(state.crop.hp,100);assert.ok(state.dist>2.5)}
 else {assert.equal(state.status,'Restore or salvage the ruin');assert.match(state.options,/Assign|Dismantle/)}
 assert.deepEqual(errors,[]);
});
