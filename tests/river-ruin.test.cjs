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
 await p.evaluate(()=>{
  devOptions.unlocks=true;
  S.buildings.push({id:901,type:'house',realm:'Overworld',hp:100,level:1,progress:1,x:-4,z:3,rotation:0});
  S.r.wood=70;S.r.stone=70;S.time=13;
  const builder=S.workers[0];if(!setRole(builder,'Builder'))throw Error('test builder');
  window.openObjectives();
 });
 await p.getByRole('button',{name:/Across the River/}).click();
 await p.waitForFunction(()=>riverRuinPlan()!==null,null,{timeout:12000,polling:400});
 await p.evaluate(()=>window.openRiverRuinQuest());
 await p.getByRole('button',{name:'Locate the far-bank ruin'}).click();
 const plan=await p.evaluate(()=>riverRuinPlan());
 return plan;
}

for(const mobile of [false,true])test('Actual bank route, crew and '+(mobile?'salvage on touch':'restoration on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 p.setDefaultTimeout(8000);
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
   const plot=tile(q.x,q.z);if(!S.owned.Overworld.includes(plot))S.owned.Overworld.push(plot);
   if(!build('bridge',q.x,q.z))throw Error('Bridge build rejected: '+canBuild('bridge',q.x,q.z));
   const placed=S.buildings.find(b=>b.type==='bridge'&&b.x===q.x&&b.z===q.z&&b.progress<1);
   if(!placed)throw Error('Bridge job not queued');
   finishBuilding(placed);
  }
 },plan);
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
  if(!salvage){
   // Advance simulation time, but use the real worker route and movement all the way.
   for(let i=0;i<280&&dist2(w,d)>.58;i++){
    S.elapsed+=.12;ruinBuilderTick(w,.12);
    const x=Math.round(w.x),z=Math.round(w.z);
    if(wet(x,z)&&bridgeAt(x,z))crossed=true;
    if(i%6===0)await new Promise(r=>setTimeout(r,20));
   }
  }else Object.assign(w,{x:d.x,z:d.z}); // The phone case focuses on storage handling.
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
 if(mobile){assert(result.blocked&&result.dismantled&&!result.restored);assert.equal(result.after.wood,result.before.wood+6);assert(result.saved.dismantled)}
 else {assert(result.crossed,'Builders really cross a completed bridge before working');assert(result.restored&&!result.dismantled);assert.equal(result.after.gold,result.before.gold+40);assert(result.saved.restored)}
 assert.equal(result.twice,false);assert.deepEqual(errors,[]);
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

for(const mobile of [false,true])test('a legacy full world keeps both optional quest entries without replacing its story · '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
 const save=structuredClone(require('./fixtures/camp-road-pocket.json').snapshot);
 Object.assign(save,{time:12,offlineAt:Date.now(),offlineEligible:false,r:{wood:100,stone:20,food:30,gold:25},events:[],trader:null,storageOverflow:{}});
 await p.evaluate(raw=>{loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw))},save);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const snapshot=()=>p.evaluate(()=>({story:activeQuest()?.id,free:storageFree(),offered:storageQuestOffered(),count:discoveries().filter(d=>d.riverRuin).length}));
 await p.evaluate(()=>{speed=0;closeModal();renderUI()});
 const before=await snapshot();assert.equal(before.free,0);assert.equal(before.offered,true);
 assert.ok(before.story&&!['storage','riverRuin'].includes(before.story));assert.equal(before.count,0);
 const journal=async()=>{
  await act(p.locator('#mobileNav [data-mobile-tab=tools]'));
  await act(p.getByRole('button',{name:/Quest journal/i}));
 };
 await journal();
 await act(p.locator('[data-storage-quest="journal"]'));
 await p.getByRole('heading',{name:'Build Storage',exact:true}).waitFor();
 await act(p.getByRole('button',{name:'Close window'}));
 await p.evaluate(()=>{S.r.wood-=20;renderUI();saveGame(true)});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.evaluate(()=>{speed=0;closeModal();renderUI()});
 await journal();
 assert.equal(await p.locator('[data-storage-quest="journal"]').count(),1);
 await act(p.getByRole('button',{name:/Across the River.*side quest/}));
 await p.getByRole('heading',{name:'Across the River',exact:true}).waitFor();
 const after=await snapshot();assert.equal(after.story,before.story);assert.ok(after.free>0);assert.equal(after.offered,true);
 assert.deepEqual(errors,[]);
});

async function prepareSurvey(p,noSite=false){
 await p.evaluate(blocked=>{
  S.buildings.push({id:901,type:'house',realm:'Overworld',hp:100,level:1,progress:1,x:-4,z:3,rotation:0});
  S.time=13;if(blocked){S.owned.Overworld=['4,4'];navRevision++}
  window.openObjectives();
 },noSite)
}
for(const mobile of [false,true])test('first river survey updates in place when the route resolves · '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
 await prepareSurvey(p);
 await act(p.getByRole('button',{name:/Across the River/}));
 const status=p.locator('#riverRuinSurveyStatus');
 await status.filter({hasText:'Surveying the banks for a walking route…'}).waitFor();
 const dialog=p.locator('#dialog');
 const initialFocus=await dialog.evaluate(el=>el.contains(document.activeElement));
 await p.getByRole('button',{name:'Locate the far-bank ruin'}).waitFor({state:'visible'});
 assert.equal(await p.getByRole('button',{name:'Check again'}).count(),0);
 assert.equal(await p.evaluate(()=>discoveries().filter(d=>d.riverRuin).length),1);
 assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),initialFocus);
 assert.deepEqual(errors,[]);
});
test('dismissing a pending survey does not reopen it or create a landmark',async t=>{
 const {p,errors}=await launch(t);
 await prepareSurvey(p);
 await p.getByRole('button',{name:/Across the River/}).click();
 await p.getByText('Surveying the banks for a walking route…',{exact:true}).waitFor();
 await p.keyboard.press('Escape');
 await p.waitForFunction(()=>!!riverRuinPlan(),null,{timeout:8000,polling:250});
 await p.waitForTimeout(500);
 assert.equal(await p.locator('#modal.show').count(),0);
 assert.equal(await p.evaluate(()=>!!riverRuin()),false);
 assert.deepEqual(errors,[]);
});
test('survey truthfully offers a retry when owned land has no candidate bank',async t=>{
 const {p,errors}=await launch(t);
 await prepareSurvey(p,true);
 await p.getByRole('button',{name:/Across the River/}).click();
 await p.getByText(/No suitable far-bank ruin has been confirmed/).waitFor();
 assert.equal(await p.getByRole('button',{name:'Check again'}).isVisible(),true);
 assert.equal(await p.getByRole('button',{name:'Locate the far-bank ruin'}).count(),0);
 assert.equal(await p.evaluate(()=>!!riverRuin()),false);
 assert.deepEqual(errors,[]);
});
