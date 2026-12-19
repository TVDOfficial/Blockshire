'use strict';
const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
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

async function launch(t,mobile=false,viewport=null){
 const ctx=await browser.newContext({viewport:viewport||(mobile?{width:844,height:390}:{width:1120,height:720}),hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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
 return {p,errors,mobile,cdp:await ctx.newCDPSession(p)}
}
const evidence=process.env.BLOCKSHIRE_EVIDENCE;
async function shot(p,name){
 if(!evidence)return;
 await fs.mkdir(evidence,{recursive:true});
 await p.screenshot({path:path.join(evidence,name+'.png')})
}

async function survey(p,mobile=false){
 const act=l=>mobile?l.tap():l.click();
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:12000});
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='riverRuin')),false);
 await p.evaluate(()=>{
  const keys=chapterGoals.map(q=>q.id);
  S.progression={chapter:1,goals:Object.fromEntries(keys.map(k=>[k,true]))};
  S.buildings.push({id:901,type:'house',realm:'Overworld',hp:100,level:1,progress:1,x:-4,z:3,rotation:0});
  S.r.wood=70;S.r.stone=70;S.r.gold=300;S.time=13;
  for(let i=1;i<4;i++)S.workers.push(newWorker(i));
  const builder=S.workers[0];if(!setRole(builder,'Builder'))throw Error('test builder');
  S.buildings.push({id:902,type:'civic',realm:'Overworld',hp:100,level:1,progress:.9,x:0,z:0,rotation:0},
   {id:903,type:'mine',realm:'Overworld',hp:100,level:1,progress:1,x:-5,z:-5,rotation:0});
  renderUI();
 });
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='riverRuin')),false);
 await p.evaluate(()=>{finishBuilding(S.buildings.find(b=>b.id===902));renderUI()});
 assert.equal(await p.evaluate(()=>activeQuest()?.id),'village');
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='riverRuin')),false);
 assert.equal(await p.evaluate(()=>rankRequirements(1).some(r=>r.text.includes('Across the River'))),false);
 await p.evaluate(()=>window.openObjectives());
 assert.equal(await p.locator('[data-assistant-quest="journal"]').count(),0);
 await p.getByRole('button',{name:'Proclaim your Village'}).waitFor();
 await act(p.getByRole('button',{name:'Proclaim your Village'}));
 const proclaim=p.getByRole('button',{name:'Proclaim Village',exact:true});
 await proclaim.waitFor();
 assert.match(await proclaim.getAttribute('class'),/rank-ready-action/);
 await act(proclaim);
 assert.equal(await p.evaluate(()=>kingdomState().rank),1);
 assert.equal(await p.evaluate(()=>activeQuest()?.id),'riverRuin');
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='assistant'&&!q.done)),true);
 assert.equal(await p.evaluate(()=>rankRequirements(2).find(r=>r.text==='Complete Across the River')?.ok),false);
 await p.evaluate(()=>window.openObjectives());
 await act(p.locator('#dialog').getByRole('button',{name:/Across the River/}));
 await p.getByText('Claim crossing land if needed.').waitFor();
 return p.evaluate(()=>{const d=riverRuin();return {water:d.bridgeWater,near:d.bridgeHint,far:d,bank:d.bridgeBank}})
}

for(const mobile of [false,true])test('River quest stays actionable during route refresh on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 await p.waitForFunction(()=>!!riverRuin());
 await p.evaluate(()=>{
  // A pre-mine Village with a scout report and the optional Tree Farm offer.
  S.progression={chapter:1,onboardingGraduated:true,scoutGuideDone:true,goals:Object.fromEntries(chapterGoals.map(q=>[q.id,true]))};
  S.buildings.push({id:901,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  kingdomState().rank=1;villageMineStory().grandfathered=true;
  S.r.wood=0;currentOptionalOffer=null;
  for(const q of riverRuin().bridgeWater){
   const k=tile(q.x,q.z);if(!S.owned.Overworld.includes(k))S.owned.Overworld.push(k)
  }
  navRevision++;renderQuestGuide();
 });
 await p.locator('#questGuide .quest-optional-notice',{hasText:'Plant a Tree Farm'}).waitFor({state:'visible'});
 for(const complete of [false,true,false,true,false]){
  await p.evaluate(complete=>{
   const water=riverRuin().bridgeWater;
   S.roads=(complete?water:water.slice(0,-3)).map(q=>({...q,type:'bridge',realm:'Overworld',material:'bridge'}));
   navRevision++;
  },complete);
  const access=complete?'ready':'blocked';
  for(let i=0;i<3;i++){
   await p.waitForFunction(a=>ruinAccess(riverRuin())===a,access,{timeout:12000});
   const sample=await p.evaluate(()=>{
    const d=riverRuin(),guide=$('questGuide');
    renderQuestGuide();
    const html=guide.innerHTML;
    // Render again in the same turn, before the new worker reply can arrive.
    navRevision++;renderQuestGuide();
    return {stable:guide.innerHTML===html,access:ruinAccess(d),done:riverStoryComplete(),
     detail:activeQuest().detail,button:guide.querySelector('.quest-go').textContent,
     short:!!guide.querySelector('.quest-short-summary'),offer:guide.querySelector('.quest-optional-notice')?.textContent,
     open:ruinInspect(d).includes('ACCESS OPEN')};
   });
   assert.equal(sample.stable,true,JSON.stringify(sample));
   assert.equal(sample.access,'checking');
   assert.equal(sample.done||sample.open,false);
   assert.equal(sample.short,mobile);
   assert.equal(sample.detail,complete?'Restore or salvage the ruin':'Build a bridge · 9 wood');
   assert.ok(sample.button.includes(complete?'Locate ruin':'Choose wood bridge'));
   assert.match(sample.offer,/Plant a Tree Farm/);
  }
 }
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Actual bank route, crew and '+(mobile?'salvage on touch':'restoration on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 p.setDefaultTimeout(8000);
 await p.waitForFunction(()=>!!riverRuin());
 assert.equal(await p.locator('.river-narrative-marker',{hasText:'Ruined watchtower'}).count(),0);
 await shot(p,'ruin-start-'+(mobile?'phone':'desktop'));
 const plan=await survey(p,mobile);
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
 const act=l=>mobile?l.tap():l.click();
 const beforeClaim=await p.evaluate(()=>({gold:S.r.gold,plots:S.owned.Overworld.length,claim:riverQuestPlan(riverRuin()).claim}));
 assert(beforeClaim.claim,'starter crossing needs one adjacent plot');
 const claimCost=await p.evaluate(k=>territoryCost(k),beforeClaim.claim);
 await act(p.getByRole('button',{name:'Review crossing plot',exact:true}));
 assert.deepEqual(await p.evaluate(()=>[S.r.gold,S.owned.Overworld.length,selected?.key]),[beforeClaim.gold,beforeClaim.plots,beforeClaim.claim]);
 await act(p.getByRole('button',{name:'Claim territory · '+claimCost+' gold',exact:true}));
 assert.deepEqual(await p.evaluate(()=>[S.r.gold,S.owned.Overworld.length]),[beforeClaim.gold-claimCost,beforeClaim.plots+1]);
 assert(await p.evaluate(()=>footprintCells(riverRuin().x,riverRuin().z,2.25).every(q=>tile(q.x,q.z)===riverRuin().plot)),'entire ruin is in one claimable plot');
 await p.evaluate(()=>{toggleExpansion(false);window.openRiverRuinQuest()});
 await p.getByRole('button',{name:'Locate crossing',exact:true}).click();
 await p.locator('.river-narrative-marker',{hasText:'Suggested crossing'}).waitFor({state:'visible'});
 await p.locator('.river-narrative-marker',{hasText:'Far bank'}).waitFor({state:'visible'});
 await shot(p,'crossing-banks-'+(mobile?'phone':'desktop'));
 await p.evaluate(({water})=>{
  window.openRiverRuinQuest();
 },plan);
 await p.getByRole('button',{name:'Choose wood bridge'}).click();
 const endpoints=await p.evaluate(({water})=>{
  const a=water[0],b=water.at(-1);target=[(a.x+b.x)/2,.2,(a.z+b.z)/2];distance=19;az=.27;el=1.37;hover=null;
  const r=canvas.getBoundingClientRect(),project=projectionOverlay(r.width,r.height);
  return [a,b].map(q=>{
   const p=project([q.x,-.49,q.z]);
   for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){
    const x=Math.round(p[0]+r.left)+i,y=Math.round(p[1]+r.top)+j,g=rayGround(x,y);
    if(g?.x===q.x&&g.z===q.z&&document.elementFromPoint(x,y)===canvas)return {x,y};
   }
   throw Error('No visible water tile at '+JSON.stringify(q))
  })
 },plan);
 if(mobile){
  const opts=p.locator('#touchBuildDock summary');if(await opts.isVisible())await opts.tap();
  await p.locator('#touchBuildDraw').tap();
  const pt=(i)=>({x:Math.round(endpoints[0].x+(endpoints[1].x-endpoints[0].x)*i/8),y:Math.round(endpoints[0].y+(endpoints[1].y-endpoints[0].y)*i/8),id:1});
  const {cdp}=await (async()=>({cdp:await p.context().newCDPSession(p)}))();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(0)]});
  for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt(i)]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.locator('#touchBuildConfirm').tap()
 }else{
  await p.mouse.move(endpoints[0].x,endpoints[0].y);await p.mouse.down();
  await p.mouse.move(endpoints[1].x,endpoints[1].y,{steps:12});await p.mouse.up();
  await p.getByRole('button',{name:'Build selection'}).click()
 }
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
 const decision=p.getByRole('button',{name:mobile?'Dismantle ruin':'Restore ruin',exact:true});
 if(mobile)await decision.tap();else await decision.click();
 await p.locator('input[name=ruinCrew]').first().check();
 await p.getByRole('button',{name:'Assign builders'}).click();
 const initial=await p.evaluate(()=>{const d=riverRuin(),w=S.workers[0];ruinBuilderTick(w,.08);return {kind:d.work?.kind,progress:d.work?.progress,walking:w.waitReason,food:S.r.food,wood:S.r.wood,stone:S.r.stone,gold:S.r.gold,worksite:d.work?.crew[0]===w.id}});
 assert.equal(initial.kind,mobile?'dismantle':'restore');assert.equal(initial.progress,0);assert.equal(initial.walking,'Walking to the ruin');assert(initial.worksite);
 const result=await p.evaluate(async salvage=>{
  const d=riverRuin(),w=S.workers[0];
  if(salvage)S.r.stone+=storageFree('stone');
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
 assert.equal(await p.evaluate(()=>rankRequirements(2).find(r=>r.text==='Complete Across the River')?.ok),true);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Ruin choices survive rechecks and queued work uses a free Builder on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
 p.setDefaultTimeout(8000);
 await p.waitForFunction(()=>!!riverRuin());
 await p.evaluate(mobile=>{
  const d=riverRuin(),w=S.workers[0];
  S.time=12;S.progression={chapter:1,onboardingGraduated:true,goals:Object.fromEntries(chapterGoals.map(q=>[q.id,true]))};
  S.buildings.push({id:901,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  kingdomState().rank=1;villageMineStory().grandfathered=true;
  Object.assign(S.r,{wood:35,stone:35,gold:20});
  for(const q of d.bridgeWater){
   const k=tile(q.x,q.z);if(!S.owned.Overworld.includes(k))S.owned.Overworld.push(k);
   S.roads.push({...q,type:'bridge',realm:R(),material:'bridge'});
  }
  setRole(w,mobile?'Woodcutter':'Builder');
  if(!mobile){w.carry={wood:1};w.phase='return'}
  navRevision++;renderUI()
 },mobile);
 const ready=()=>p.waitForFunction(()=>ruinAccess(riverRuin())==='ready',null,{timeout:15000});
 await ready();await p.evaluate(()=>window.focusDiscovery(riverRuin().id));
 const panel=p.locator('#selection'),restore=panel.getByRole('button',{name:'Restore ruin',exact:true});
 await restore.waitFor();
 for(let i=0;i<3;i++){
  const result=await p.evaluate(()=>{
   const right=$('right'),button=$('selection').querySelector('.ruin-restore');
   button.focus();right.scrollTop=30;const scroll=right.scrollTop;
   navRevision++;renderSelection();
   return [ruinAccess(riverRuin()),document.activeElement===button,button.isConnected,scroll===right.scrollTop]
  });
  assert.deepEqual(result,['checking',true,true,true]);await ready();
 }
 await act(panel.getByRole('button',{name:'Dismantle ruin',exact:true}));
 await p.getByRole('button',{name:'Queue dismantling'}).waitFor();
 await act(p.locator('#dialog').getByRole('button',{name:'Back',exact:true}));
 assert.equal(await p.evaluate(()=>!!riverRuin().work),false);
 await p.evaluate(()=>{S.roads=[];navRevision++;renderSelection()});
 await p.waitForFunction(()=>ruinAccess(riverRuin())==='blocked');
 await p.evaluate(()=>renderSelection());assert.equal(await restore.count(),0);
 await p.evaluate(()=>{
  const d=riverRuin();window.confirmRuinCrew(d.id,'restore',true);
  if(d.work||S.r.wood!==35)throw Error('Unreachable order was charged');
  S.roads=d.bridgeWater.map(q=>({...q,type:'bridge',realm:R(),material:'bridge'}));navRevision++;
 });
 await ready();await p.evaluate(()=>renderSelection());
 const queue=async()=>{await act(restore);await act(p.getByRole('button',{name:'Queue restoration'}))};
 await queue();
 assert.deepEqual(await p.evaluate(()=>{
  const d=riverRuin();window.confirmRuinCrew(d.id,'restore',true);dispatchWaitingOrders();
  return [S.r.wood,S.r.stone,d.work.crew.length,d.work.progress]
 }),[29,23,0,0]);
 await act(panel.getByRole('button',{name:'Cancel work'}));
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.r.stone]),[35,35]);
 await queue();
 await p.evaluate(()=>{S.offlineEligible=false;saveGame(true);loadingReplacementSave=true});
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal()});await ready();
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.r.stone,riverRuin().work?.auto]),[29,23,true]);
 await p.evaluate(mobile=>{
  const w=S.workers[0];w.carry=null;w.phase='seek';
  if(mobile)window.setBackupRole(w.id,'Builder');
 },mobile);
 await p.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.1;dispatchWaitingOrders();
  return riverRuin().work.crew.includes(w.id)&&workingBuilder(w)
 },null,{timeout:12000});
 await p.waitForFunction(()=>{
  for(let i=0;i<6&&!riverRuin().restored;i++){S.elapsed+=.1;workerTick(S.workers[0],.1)}
  return riverRuin().restored
 },null,{polling:20,timeout:20000});
 assert.deepEqual(await p.evaluate(()=>[S.r.gold,S.workers[0].role,riverStoryComplete()]),[60,mobile?'Woodcutter':'Builder',true]);
 assert.deepEqual(errors,[]);
});

test('An ordinary arch beyond the river uses a reachable work spot on the Builder’s bank',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin());
 const proof=await p.evaluate(()=>{
  S.owned.Overworld=['0,0','0,1'];S.r.wood=30;S.r.stone=40;S.time=12;
  const nodes=makeNodes(R()),n=nodes.find(q=>q.type==='wood'&&Math.abs(q.x)<6&&q.z>river(q.x)+3&&q.z<20&&!wet(q.x,q.z));
  for(const q of nodes)if(q!==n&&q.type!=='animals')permanentlyClear(q);
  const d={id:'arch',landmark:1,claimed:true,realm:R(),plot:tile(n.x,n.z),x:n.x,z:n.z,name:'Arch',reward:{}};
  S.discoveries.push(d);
  const w=S.workers[0];setRole(w,'Builder');Object.assign(w,{x:d.x,z:d.z+4});navRevision++;
  return [walkable(d.x,d.z),walkable(w.x,w.z),own(d.x,d.z),S.roads.length]
 });
 assert.deepEqual(proof,[false,true,true,0]);
 const settled=async()=>{
  await p.waitForFunction(()=>ruinAccess(actionableRuin('arch'))!=='checking',null,{timeout:16000});
  return p.evaluate(()=>ruinAccess(actionableRuin('arch')))
 };
 assert.equal(await settled(),'ready');
 await p.evaluate(()=>{
  const d=actionableRuin('arch');
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(Math.max(Math.abs(i),Math.abs(j))===2)
   S.buildings.push({id:S.seq++,realm:R(),type:'wall',x:d.x+i,z:d.z+j,progress:1,hp:100});
  navRevision++
 });
 assert.equal(await settled(),'blocked');
 await p.evaluate(()=>{S.buildings=S.buildings.filter(b=>b.type!=='wall');navRevision++});
 assert.equal(await settled(),'ready');
 await p.evaluate(()=>window.focusDiscovery('arch'));
 await p.getByRole('button',{name:'Restore ruin',exact:true}).click();
 await p.locator('input[name=ruinCrew]').check();await p.getByRole('button',{name:'Assign builders'}).click();
 const result=await p.evaluate(async()=>{
  const d=actionableRuin('arch'),w=S.workers[0];let worked=false;
  for(let i=0;i<400&&!d.restored;i++){
   S.elapsed+=.1;workerTick(w,.1);
   if(d.work?.progress>0){
    if(!walkable(w.x,w.z)||dist2(w,d)>1.4||wet(w.x,w.z))throw Error('Unsafe work spot');
    worked=true
   }
   if(i%5===0)await new Promise(r=>setTimeout(r,15));
  }
  return [worked,!!d.restored,S.roads.length]
 });
 assert.deepEqual(result,[true,true,0]);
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
 await p.getByRole('button',{name:'Restore ruin',exact:true}).click();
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
 const save=await p.evaluate(()=>{const raw=JSON.parse(JSON.stringify(S));delete raw.riverStory;delete raw.mineStory;raw.offlineEligible=false;raw.discoveries.find(d=>d.riverRuin).dismantled=true;return raw});
 await p.evaluate(raw=>{loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw))},save);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 assert.deepEqual(await p.evaluate(()=>({id:riverRuin()?.id,done:riverStoryComplete(),count:discoveries().filter(d=>d.riverRuin).length})),{id:save.discoveries.find(d=>d.riverRuin).id,done:true,count:1});
 assert.deepEqual(errors,[]);
});

for(const occupied of [false,true])test(occupied?'Legacy occupied ruin footprint is left alone':'Existing usable bridge is accepted on legacy reload',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin());
 const save=await p.evaluate(occupied=>{
  const d=riverRuin(),raw=JSON.parse(JSON.stringify(S)); delete raw.riverStory;delete raw.mineStory;
  raw.offlineEligible=false; raw.discoveries=[];raw.realmGovernment={rank:1};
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

test('An alternate bridge counts, but an actual long outside detour is distinguished from a missing bridge',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin());
 const bridge=async choose=>p.evaluate(choose=>{
  const d=riverRuin(),x=choose==='close'?d.bridgeHint.x+9:d.x<0?40:-40;
  if(!globalCivic())S.buildings.push({id:920,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  kingdomState().rank=1;villageMineStory().grandfathered=true;
  S.roads=S.roads.filter(r=>r.type!=='bridge');
  for(let z=2;z<32;z++)if(wet(x,z))S.roads.push({x,z,type:'bridge',material:'bridge',realm:'Overworld'});
  navRevision++;renderUI();
  return {x,suggested:d.bridgeHint.x}
 },choose);
 const route=()=>p.evaluate(()=>{
  const d=riverRuin(),origin=riverTownApproach(),r=requestLandRoute(origin,d,62);
  return {access:ruinAccess(d),crossed:r?.done&&waterCrossed(origin,r.result?.route),outside:r?.done&&r.result?.route?riverOutsideLength(origin,r.result.route):null,detail:riverQuestPlan(d).detail,guide:riverQuestPlan(d).label}
 });
 const close=await bridge('close');assert.notEqual(close.x,close.suggested);
 await p.waitForFunction(()=>ruinAccess(riverRuin())!=='checking',null,{timeout:15000});
 const near=await route();assert(near.crossed&&near.access==='ready'&&near.outside<50,JSON.stringify(near));
 assert.equal(near.guide,'Locate ruin','an alternative does not require purchasing the suggested plot');
 await p.evaluate(()=>{setRole(S.workers[0],'Builder');window.focusDiscovery(riverRuin().id)});
 await p.getByRole('button',{name:'Dismantle ruin',exact:true}).click();
 await p.locator('input[name=ruinCrew]').first().check();
 await p.getByRole('button',{name:'Assign builders'}).click();
 const traversed=await p.evaluate(async x=>{
  const w=S.workers[0],d=riverRuin();
  for(let i=0;i<420;i++){
   S.elapsed+=.18;ruinBuilderTick(w,.18);
   if(Math.round(w.x)===x&&wet(Math.round(w.x),Math.round(w.z))&&bridgeAt(w.x,w.z))return true;
   if(i%6===0)await new Promise(r=>setTimeout(r,18));
  }
  return false
 },close.x);
 assert(traversed,'assigned Builder really crossed the alternate bridge');
 await p.getByRole('button',{name:'Cancel work'}).click();

 const far=await bridge('far');assert.notEqual(far.x,far.suggested);
 await p.waitForFunction(()=>ruinAccess(riverRuin())!=='checking',null,{timeout:15000});
 const long=await route();assert(long.crossed&&long.access==='far'&&long.outside>50,JSON.stringify(long));
 assert.match(long.detail,/too far/);
 await p.evaluate(()=>{
  const o=riverTownApproach(),d=riverRuin(),steps=requestLandRoute(o,d,62).result.route;
  for(const q of steps){const k=tile(q.x,q.z);if(!S.owned.Overworld.includes(k))S.owned.Overworld.push(k)}
  navRevision++;
 });
 await p.waitForFunction(()=>ruinAccess(riverRuin())==='ready',null,{timeout:15000});
 const within=await route();assert(within.crossed&&within.outside<1.2,JSON.stringify(within));
 assert.deepEqual(errors,[]);
});

for(const flavor of ['village-unworked','village-active','town-active'])test('Legacy '+flavor+' keeps its rank, geometry and chosen work',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin());
 const save=await p.evaluate(flavor=>{
  const raw=JSON.parse(JSON.stringify(S)),d=raw.discoveries.find(d=>d.riverRuin),town=flavor==='town-active';
  raw.realmGovernment={rank:town?2:1};raw.riverStory={revision:1,grandfathered:true};delete raw.mineStory;raw.offlineEligible=false;
  raw.progression={chapter:town?2:1,goals:Object.fromEntries(chapterGoals.map(q=>[q.id,true])),journal:{}};
  raw.buildings.push({id:910,type:'civic',realm:'Overworld',x:0,z:0,hp:100,progress:1,level:town?2:1});
  if(flavor!=='village-unworked')d.work={kind:'restore',progress:.23,crew:[],paid:{wood:6,stone:12}};
  return raw
 },flavor);
 await p.evaluate(raw=>{loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw))},save);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const r=await p.evaluate(()=>({rank:kingdomState().rank,chapter:chapterIndex(),data:riverRuin(),count:discoveries().filter(d=>d.riverRuin).length,active:activeQuest()?.id,exempt:riverStoryComplete()}));
 assert.equal(r.rank,save.realmGovernment.rank);assert(r.chapter>=save.progression.chapter);
 assert.equal(r.count,1);assert.deepEqual(r.data,save.discoveries.find(d=>d.riverRuin));
 if(r.rank===1){assert.equal(r.active,'riverRuin');assert.equal(r.exempt,false)}
 else assert.equal(r.exempt,true);
 assert.deepEqual(errors,[])
});

test('Fresh crossing is short, straight and connects two dry landings in a single claim',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:18000});
 const plan=await p.evaluate(()=>{
  const d=riverRuin(),a=d.bridgeHint,b=d.bridgeBank,dx=Math.sign(b.x-a.x),dz=Math.sign(b.z-a.z),water=d.bridgeWater;
  return {axis:[dx,dz],span:water.length,sameAxis:water.every((q,i)=>q.x===a.x+dx*(i+1)&&q.z===a.z+dz*(i+1)&&wet(q.x,q.z)),
   endpoints:[a,b].every(q=>!wet(q.x,q.z)&&walkable(q.x,q.z)),
   claims:new Set(water.filter(q=>!own(q.x,q.z)).map(q=>tile(q.x,q.z))).size,distance:dist2(b,d),a,b};
 });
 assert.deepEqual([plan.axis[0],Math.abs(plan.axis[1])],[0,1],JSON.stringify(plan));
 assert(plan.span<=6&&plan.sameAxis&&plan.endpoints&&plan.claims===1&&plan.distance<=6,JSON.stringify(plan));
 assert.deepEqual(errors,[]);
});

test('Legacy partial bridge beside the ruin takes precedence; no saved construction or ruin moves',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:18000});
 const baseline=await p.evaluate(()=>{
  const d=riverRuin();
  riverRuinPlan(d);
  const a=riverRuinSurveySites.starts.find(q=>q.near.x!==d.bridgeHint.x&&q.near.x===q.bank.x&&
   dist2(q.bank,d)<6&&offlinePath(q.bank,d)&&!q.existing&&q.water.length>=3);
  if(!a)throw Error('No second legitimate near-ruin lane for fixture');
  const raw=JSON.parse(JSON.stringify(S));raw.terrainVersion=1;raw.offlineEligible=false;
  raw.roads.push({...a.water[0],type:'bridge',material:'bridge',realm:'Overworld'});
  raw.buildings.push({...a.water[1],id:999,type:'bridge',realm:'Overworld',hp:100,level:1,progress:.37,paidCost:{wood:3}});
  for(const q of a.water){const k=tile(q.x,q.z);if(!raw.owned.Overworld.includes(k))raw.owned.Overworld.push(k)}
  loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw));
  return {x:d.x,z:d.z,plot:d.plot,id:d.id,near:a.near,bank:a.bank,road:raw.roads.at(-1),paid:raw.buildings.at(-1),before:d.bridgeHint};
 });
 assert.notDeepEqual(baseline.near,baseline.before);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.waitForFunction(a=>riverRuin()?.bridgeHint?.x===a.x&&riverRuin()?.bridgeHint?.z===a.z,baseline.near,{timeout:20000});
 const refreshed=await p.evaluate(()=>{
  const d=riverRuin();return {x:d.x,z:d.z,plot:d.plot,id:d.id,near:d.bridgeHint,bank:d.bridgeBank,road:S.roads.at(-1),paid:S.buildings.find(b=>b.id===999),count:S.discoveries.filter(r=>r.riverRuin).length};
 });
 const {before,...rest}=baseline;
 assert.deepEqual(refreshed,{...rest,count:1});
 assert.deepEqual(errors,[]);
});

test('An existing ruin rescans a blocked bank while preserving its footprint and safe walking approach',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:18000});
 const state=await p.evaluate(()=>{
  const d=riverRuin(),a=d.bridgeHint,b=d.bridgeBank,w=riverTownApproach();
  S.terrainEdits['Overworld:'+a.x+','+a.z]=4;
  navRevision++;renderUI();
  return {id:d.id,x:d.x,z:d.z,a,b,w};
 });
 await p.waitForFunction(old=>riverRuin().bridgeHint.x!==old.x||riverRuin().bridgeHint.z!==old.z,state.a,{timeout:18000});
 const fixed=await p.evaluate(()=>{
  const d=riverRuin(),a=d.bridgeHint,b=d.bridgeBank;
  const proof=requestLandRoute(riverTownApproach(),a);
  return {id:d.id,x:d.x,z:d.z,a,b,near:!wet(a.x,a.z)&&!!proof?.result?.final,far:!wet(b.x,b.z),short:dist2(b,d)<13,water:d.bridgeWater.length};
 });
 assert.deepEqual([fixed.id,fixed.x,fixed.z],[state.id,state.x,state.z]);
 assert(fixed.near&&fixed.far&&fixed.short&&fixed.water>0,JSON.stringify(fixed));
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('The restored watchtower moves and demolishes without losing its reward or quest on '+(mobile?'touch':'desktop'),{timeout:100000},async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:18000});
 const base=await p.evaluate(()=>{
  const d=riverRuin();
  Object.assign(d,{restored:true,claimed:true});
  S.progression={chapter:1,onboardingGraduated:true,tutorialDismissed:true,goals:Object.fromEntries(chapterGoals.map(q=>[q.id,true]))};
  S.buildings.push({id:902,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  kingdomState().rank=1;villageMineStory().grandfathered=true;
  S.r.gold=340;S.r.stone=70;S.r.wood=70;
  window.focusDiscovery(d.id);renderUI();
  return {id:d.id,x:d.x,z:d.z,plot:d.plot,gold:S.r.gold,done:rankRequirements(2).find(q=>q.text==='Complete Across the River')?.ok};
 });
 assert.equal(base.done,true);
 const move=p.getByRole('button',{name:'Move watchtower',exact:true}), demolish=p.getByRole('button',{name:'Demolish watchtower',exact:true});
 await act(move);
 await p.waitForFunction(()=>mode==='ruinmove');
 if(mobile)await act(p.locator('#touchBuildDock').getByRole('button',{name:'Cancel building',exact:true}));
 else await p.keyboard.press('Escape');
 assert.deepEqual(await p.evaluate(()=>{const d=riverRuin();return [mode,d.x,d.z,S.r.gold]}),[null,base.x,base.z,base.gold]);
 await p.evaluate(()=>window.focusDiscovery(riverRuin().id));
 await act(move);
 if(mobile)await act(p.getByRole('button',{name:'Rotate blueprint',exact:true}));else await p.keyboard.press('r');
 assert.equal(await p.evaluate(()=>rotation),1);
 const site=await p.evaluate(()=>{
  const original=riverRuin();
  if(!canBuild('ruinmove',townPosition().x,townPosition().z))throw Error('central camp may not be overwritten');
  for(let x=-19.5;x<=19.5;x++)for(let z=-19.5;z<=19.5;z++){
   if(Math.hypot(x-original.x,z-original.z)<4||canBuild('ruinmove',x,z))continue;
   const y=ground(x,z);
   target=[x,y,z];distance=15;el=1.05;
   const centre=placementScreenPoint({x,z});
   const ray=rayGround(...centre),snap=placementPoint('ruinmove',ray);
   if(!snap||snap.x!==x||snap.z!==z)continue;
   return {x,z,centre};
  }
  throw Error('No reachable dry and level placement in the claimed plot');
 });
 if(mobile){
  await p.touchscreen.tap(...site.centre);
  await p.waitForFunction(q=>{const at=placementPoint('ruinmove',hover);return at?.x===q.x&&at?.z===q.z},site);
  const confirm=p.locator('#touchBuildDock').getByRole('button',{name:'Move here',exact:true});
  await confirm.waitFor();await act(confirm);
 }else{
  await p.mouse.click(...site.centre);
 }
 await p.waitForFunction(q=>riverRuin().x===q.x&&riverRuin().z===q.z,site);
 assert.deepEqual(await p.evaluate(()=>{
  const d=riverRuin(),saved=JSON.parse(localStorage.getItem(KEY)).discoveries.find(q=>q.id===d.id);
  return [d.id,S.r.gold,saved.x,saved.z,saved.rotation,discoveries().filter(q=>q.riverRuin).length];
 }),[base.id,base.gold,site.x,site.z,1,1]);
 await act(demolish);
 const confirmation=p.getByRole('dialog',{name:'Demolish the watchtower?',exact:true});
 await confirmation.waitFor();
 await act(confirmation.getByRole('button',{name:'Cancel',exact:true}));
 assert.equal(await p.evaluate(()=>!!riverRuin().dismantled),false);
 await act(demolish);
 await act(confirmation.getByRole('button',{name:'Demolish watchtower',exact:true}));
 assert.deepEqual(await p.evaluate(()=>{
  const d=riverRuin();
  window.confirmWatchtowerDemolition(); // stale/double activation must not pay or alter anything.
  const saved=JSON.parse(localStorage.getItem(KEY)).discoveries.find(q=>q.id===d.id);
  return [d.restored,d.dismantled,!!actionableRuin(d.id),S.r.gold,saved.dismantled,rankRequirements(2).find(q=>q.text==='Complete Across the River')?.ok];
 }),[true,true,false,base.gold,true,true]);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 assert.deepEqual(await p.evaluate(()=>{
  speed=0;const d=riverRuin();
  return [d.id,d.restored,d.dismantled,!!actionableRuin(d.id),S.r.gold,discoveries().filter(q=>q.riverRuin).length];
 }),[base.id,true,true,false,base.gold,1]);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Restored watchtower Inspector keeps padded, reachable controls on '+(mobile?'320px touch':'desktop'),{timeout:90000},async t=>{
 const {p,errors}=await launch(t,mobile,mobile?{width:320,height:640}:null),act=l=>mobile?l.tap():l.click();
 await p.waitForFunction(()=>!!riverRuin(),null,{timeout:18000});
 const open=()=>p.evaluate(()=>{
  const d=riverRuin();Object.assign(d,{restored:true,claimed:true});
  S.progression.tutorialDismissed=true;window.focusDiscovery(d.id)
 });
 await open();
 const panel=p.locator('#right'),actions=panel.getByRole('group',{name:'Watchtower actions'});
 await panel.getByRole('heading',{name:'Restored watchtower'}).waitFor();
 const metrics=await actions.evaluate(actions=>{
  const panel=actions.closest('#right'),head=panel.querySelector('.sideHead'),close=panel.querySelector('#hideInfo'),body=panel.querySelector('#selection');
  const rect=node=>node.getBoundingClientRect().toJSON();
  return {page:{w:innerWidth,h:innerHeight},panel:rect(panel),head:rect(head),close:rect(close),body:rect(body),scroll:body.scrollWidth,
   buttons:[...actions.querySelectorAll('button')].map(rect),
   hit:document.elementFromPoint(close.getBoundingClientRect().left+22,close.getBoundingClientRect().top+22)===close}
 });
 const [primary,move,demolish]=metrics.buttons;
 assert.ok(metrics.close.width>=44&&metrics.close.height>=44&&metrics.close.right<=metrics.panel.right-8&&metrics.close.top>=metrics.head.top+4,JSON.stringify(metrics));
 assert.ok(metrics.hit&&metrics.close.right<=metrics.page.w&&metrics.close.bottom<=metrics.page.h);
 assert.ok(primary.bottom+7<=move.top&&move.right+7<=demolish.left&&Math.abs(move.top-demolish.top)<1);
 assert.ok(metrics.buttons.every(b=>b.height>=44&&b.left>=metrics.panel.left+10&&b.right<=metrics.panel.right-10));
 assert.ok(metrics.scroll<=metrics.body.width);
 await shot(p,'restored-watchtower-layout-'+(mobile?'320px':'desktop'));
 await act(panel.locator('#hideInfo'));await panel.waitFor({state:'hidden'});
 await open();
 await act(actions.getByRole('button',{name:'View from the lookout',exact:true}));
 await p.waitForFunction(()=>distance===13&&el===.38);
 assert.deepEqual(errors,[]);
});
