'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg|webp)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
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
const status=(page,realm)=>page.evaluate(realm=>({
 realm:R(),trip:realmJournal().trips[realm]||null,report:realmJournal().reports[realm]||null,
 house:outpostCottage(realm),people:S.workers.map(w=>({id:w.id,realm:w.realm,job:w.role,home:w.homeId,portal:portalDuty(w)})),
 wood:S.r.wood,stone:S.r.stone,
}),realm);
async function launch(t,mobile,mode='full'){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 const errors=[],external=[];
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(({seed,mode})=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false,netherPoolsVersion:mode==='legacy-away'?0:1,time:9,seq:100,realm:mode==='legacy-away'?'End':'Overworld',
    realmGovernment:{rank:3},unlocks:['Overworld','Nether','End']});
   Object.assign(seed.r,{wood:42,stone:20,food:20,gold:20});
   Object.assign(seed.progression,{chapter:3,tutorialDismissed:true});
   seed.owned.Overworld=['0,0','1,0','-1,0','0,-1','0,1'];
   seed.buildings=[
    {id:11,type:'nether',realm:'Overworld',x:-4,z:3.5,progress:1,hp:100,level:1,rotation:0},
    {id:12,type:'end',realm:'Overworld',x:4,z:3.5,progress:mode==='locked'?.5:1,hp:mode==='legacy-away'?0:100,level:1,rotation:0},
    {id:13,type:'house',realm:'Overworld',x:-4,z:-4,progress:1,hp:100,level:1,rotation:0},
   ];
   const make=(id,name,role,x,z,extra={})=>({...seed.workers[0],id,name,role,primaryRole:role,x,z,homeId:null,phase:'seek',carry:null,autoBuild:false,previous:null,walkDistance:0,ageStage:'adult',parents:[],children:[],partnerId:null,sleepState:null,...extra});
   seed.workers=[make(1,'Rowan','Idle',-2,2.7,{homeId:13}),make(2,'Ada','Idle',2,2.8),make(3,'Theo','Woodcutter',0,1.8)];
   if(mode==='corrupt'){
    seed.workers[0].realm='Nether';seed.workers[0].regionalDuty='portal';
    seed.realmJournal={trips:{Nether:{kind:'scout',phase:'unknown',worker:1,landing:{x:9000,z:999}},Other:{worker:2}},reports:{Nether:{day:1,supplies:{quartz:-2,unknown:1000}},Other:{day:1}}};
   }
   for(let x=-5;x<=5;x+=2)for(let z=1;z<=7;z+=2)seed.cleared['Overworld:'+x+','+z]=true;
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },{seed:fixture,mode});
 const p=await ctx.newPage();p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));
 const ready=()=>p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await ready();
 const click=l=>mobile?l.tap():l.click(),button=name=>p.getByRole('button',{name,exact:true});
 const card=realm=>p.locator('#dialog .life-card').filter({has:p.getByRole('heading',{name:realm,exact:true})});
 const menu=async()=>{await click(p.locator('#mobileNav [data-mobile-tab=tools]'));await click(p.getByRole('button',{name:/Travel realms/}).last())};
 const close=()=>click(button('Close window'));
 const portal=async realm=>{
   const loc=await p.evaluate(realm=>{
    const gate=realmPortal(realm);distance=9;el=.95;
    const box=canvas.getBoundingClientRect(),x=Math.round(box.left+box.width/2),y=Math.round(box.top+box.height/2);
    for(const direction of [1.31,.4,2.8,-.5])for(const height of [1.9,1.2,2.5,.72]){
     az=direction;target=[gate.x,foundationHeight(gate.x,gate.z,specs[gate.type].size)+height,gate.z];
     const hit=pickWorld(x,y);if(hit?.kind==='building'&&hit.id===gate.id&&document.elementFromPoint(x,y)===canvas)return {x,y,correct:true};
    }
    return{x,y,correct:false};
   },realm);
   assert.equal(loc.correct,true);
   if(mobile)await p.touchscreen.tap(loc.x,loc.y);else await p.mouse.click(loc.x,loc.y);
   await click(button('Realm travel'));
 };
 const check=()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[])};
 return {p,click,button,card,menu,close,portal,check,ready};
}
for(const [realm,mobile] of [['Nether',false],['End',true]])test(realm+' dispatches, scouts, founds and visits by trusted '+(mobile?'touch':'desktop')+' controls',{timeout:100000},async t=>{
 const {p,click,button,card,menu,close,portal,check,ready}=await launch(t,mobile);
 if(realm==='End')await p.evaluate(()=>{kingdomState().rank=5;S.progression.chapter=5;renderUI()});
 await portal(realm);
 const initial=await status(p,realm);
 await click(card(realm).getByRole('button',{name:'View realm quest',exact:true}));
 const questTitle=realm==='Nether'?'Into the Nether':'Beyond the End portal';
 await p.getByRole('heading',{name:questTitle}).waitFor();
 await click(button('Show me how to visit '+realm));
 assert.equal(await p.evaluate(()=>R()),'Overworld');
 assert.equal(await p.getByRole('heading',{name:'Realms',exact:true}).isVisible(),false);
 await menu();await click(card(realm).getByRole('button',{name:'Visit '+realm,exact:true}));
 assert.equal(await p.evaluate(r=>realmQuestState(r).visited,realm),true);
 let v=await status(p,realm); assert.equal(v.realm,realm);assert.deepEqual(v.people,initial.people);
 await menu();await click(button('Return to Overworld'));
 await portal(realm);
 await click(card(realm).getByRole('button',{name:'View realm quest',exact:true}));
 await click(button('Show scouting controls'));
 assert.equal(await p.getByRole('heading',{name:'Realms',exact:true}).isVisible(),false);
 assert.equal((await status(p,realm)).trip,null);
 await menu();
 await click(card(realm).getByRole('button',{name:'Send scout',exact:true}));
 await p.locator('#realmTraveller').selectOption('1');
 await click(button('Dispatch scout'));
 assert.ok((await status(p,realm)).trip,await p.locator('#toast').textContent());
 if(!mobile){
  await p.waitForFunction(realm=>S.workers[0].realm===realm&&!!realmJournal().trips[realm],realm,{timeout:22000});
  const routed=await p.evaluate(()=>({moves:S.workers[2].walkDistance||0,viaWorker:!!routeWorker&&!routeWorkerBroken,staff:workerStatus(S.workers[2]),routeMetrics:{...routeMetrics},t:S.time,speed}));
  assert.ok(routed.moves>0&&routed.viaWorker,'capital worker should continue normal Worker-driven economy while scouting: '+JSON.stringify(routed));
  await p.reload({waitUntil:'domcontentloaded'});await ready();
  const resumed=await status(p,realm);
  if(resumed.trip){assert.equal(resumed.people[0].realm,realm,'mid-trip save should survive reload')}
  else {assert.equal(resumed.people[0].realm,'Overworld');assert.ok(resumed.report,'a short trip can finish during reload, but its survey must be persisted')}
 }
 await p.waitForFunction(realm=>!!realmJournal().reports[realm]&&!realmJournal().trips[realm],realm,{timeout:35000});
 const surveyed=await status(p,realm);
 assert.deepEqual(surveyed.people,initial.people,'scouting must preserve both the scout’s home and other housing');
 assert.ok(Object.keys(surveyed.report.supplies).length);
 await portal(realm);
 assert.match(await card(realm).innerText(),/Survey · day/);
 await click(card(realm).getByRole('button',{name:'View realm quest',exact:true}));
 await click(button('Show outpost controls'));
 assert.equal((await status(p,realm)).trip,null);
 assert.equal(await p.getByRole('heading',{name:'Realms',exact:true}).isVisible(),false);
 await menu();
 const found=card(realm).getByRole('button',{name:/Found outpost/});
 assert.ok(await found.isDisabled(),'idle resident must not be permitted to found an outpost');
 await p.evaluate(()=>{const w=S.workers.find(w=>w.id===2);if(!assignPrimaryRole(w,'Builder'))throw Error('assign Builder failed');realmUI()});
 assert.equal(await found.isDisabled(),false);
 await click(found);
 await p.locator('#realmTraveller').selectOption('2');
 if(!mobile)await p.evaluate(()=>{
  // Isolated recorded idle position that formerly reproduced a corner stall.
  speed=0;Object.assign(S.workers[1],{x:2.89071695641657,z:-.8907169564165702});
 });
 await click(button('Dispatch settler'));
 if(!(await status(p,realm)).trip)t.diagnostic(JSON.stringify(await p.evaluate(realm=>{
  const landing=portalLand(realm),w=S.workers[1],portal=realmPortal(realm),entrance=portalEntrance(portal,w);
  return {landing,entrance,site:withRealm(realm,()=>portalCottageSite(landing)),candidate:portalCandidates(realm,true).map(w=>w.id),r:S.r};
 },realm)));
 const departure=(await status(p,realm)).trip;
 assert.ok(departure,await p.locator('#toast').textContent());
 if(!mobile){
  assert.deepEqual([departure.home.x,departure.home.z],[2.89071695641657,-.8907169564165702]);
  assert.equal(await p.evaluate(realm=>{
   const t=realmJournal().trips[realm],w=S.workers[1],path=portalRoute(w,t.approach);
   return !!path&&path.every((q,i)=>portalSegmentClear(i?path[i-1]:w,q));
  },realm),true);
 }
 await p.evaluate(()=>{speed=3}); // accelerate the same movement/build simulation while waiting
 try{await p.waitForFunction(realm=>!!outpostCottage(realm)&&!realmJournal().trips[realm],realm,{timeout:21000})}
 catch(e){t.diagnostic(JSON.stringify(await p.evaluate(realm=>({trip:realmJournal().trips[realm],staff:S.workers.map(w=>[w.id,w.realm,w.x,w.z,w.waitReason]),site:S.buildings.filter(b=>b.realm===realm),time:S.time,speed,r:S.r,log:S.log}),realm)));throw e}
 const founded=await status(p,realm);assert.equal(founded.house.portalOutpost,true);assert.equal(founded.people[1].home,founded.house.id);assert.equal(founded.people[1].job,'Builder');
 assert.equal(await p.evaluate(realm=>withRealm(realm,()=>{const h=outpostCottage(realm);return !footprintCells(h.x,h.z,4).some(p=>wet(p.x,p.z))}),realm),true);
 assert.equal(founded.people[1].realm,realm);assert.equal(founded.people[2].job,'Woodcutter');assert.equal(founded.people[2].realm,'Overworld');
 await portal(realm);
 await click(card(realm).getByRole('button',{name:'Visit '+realm+' outpost',exact:true}));
 assert.equal(await p.evaluate(()=>R()),realm);
 assert.equal(await p.evaluate(realm=>target[0]===outpostCottage(realm).x&&target[2]===outpostCottage(realm).z,realm),true);
 await p.reload({waitUntil:'domcontentloaded'});await ready();
 assert.equal((await status(p,realm)).people[1].home,founded.house.id);
 const resource=realm==='Nether'?'quartz':'gems';
 await menu();await click(card(realm).getByRole('button',{name:'View realm quest',exact:true}));
 await p.getByText('Deliver '+resource+' in '+realm,{exact:false}).waitFor();
 await p.evaluate(r=>{speed=0;const resource=REALM_QUESTS[r].resource;S.r[resource]=1;},realm);
 assert.equal(await p.evaluate(r=>realmQuestState(r).delivered,realm),false,'inventory is not a delivery');
 await click(button('Review Mine blueprint'));
 const findMine=()=>p.evaluate(()=>{
  const w=workers().find(w=>w.id===2),spots=[];
  for(const key of S.owned[R()]){
   const [cx,cz]=tilecenter(key);
   for(let x=cx-5.5;x<=cx+5.5;x++)for(let z=cz-5.5;z<=cz+5.5;z++)spots.push({x,z});
  }
  for(const {x,z} of spots.sort((a,b)=>dist2(w,a)-dist2(w,b)))for(let turn=0;turn<4;turn++){
   if(canBuild('mine',x,z,null,null,turn))continue;
   const stand=buildingEntrance({type:'mine',rotation:turn,x,z},.8);
   if(portalLandPath(w,stand))return {x,z,turn};
  }
  return null
 });
 let localMine=await findMine();
 if(!localMine){
  // Ordinary adjacent expansion, paid from this isolated save's gold.
  await p.evaluate(r=>{
   S.r.gold=160;window.openRealmQuest(r);
  },realm);
  await click(button('Open expansion map'));
  await p.evaluate(()=>{unlock(R()==='Nether'?'0,-1':'1,0');window.openRealmQuest(R())});
  await click(button('Review Mine blueprint'));
  localMine=await findMine();
 }
 assert.ok(localMine,'No legal reachable Mine footprint, even after expansion');
 await p.evaluate(at=>{target=[at.x,ground(at.x,at.z),at.z];distance=16;hover=at;rotation=at.turn;},localMine);
 if(mobile)await p.locator('#touchBuildConfirm').tap();
 else{
  const clickAt=await p.evaluate(async at=>{
   await new Promise(r=>setTimeout(r,100));const b=canvas.getBoundingClientRect(),xy=projectionOverlay(b.width,b.height)([at.x,ground(at.x,at.z),at.z]);
   for(let i=-14;i<=14;i++)for(let j=-14;j<=14;j++){
    const x=Math.round(xy[0]+b.left)+i,y=Math.round(xy[1]+b.top)+j,g=rayGround(x,y),q=g&&placementPoint('mine',g);
    if(q?.x===at.x&&q.z===at.z&&document.elementFromPoint(x,y)===canvas)return {x,y}
   }return null
  },localMine);
  assert.ok(clickAt);await p.mouse.click(clickAt.x,clickAt.y);
 }
 assert.equal(await p.evaluate(()=>buildings().some(b=>b.type==='mine'&&!complete(b))),true);
 const localWork=await p.evaluate(async()=>{
  const w=workers().find(w=>w.id===2),mine=buildings().find(b=>b.type==='mine');
  for(let i=0;i<500&&!complete(mine);i++){S.elapsed+=.22;builderTick(w,.22);if(i%6===0)await new Promise(r=>setTimeout(r,14))}
  return [complete(mine),realmQuestState(R()).delivered,workerStatus(w)];
 });
 assert.deepEqual(localWork.slice(0,2),[true,false],JSON.stringify(localWork));
 await p.evaluate(r=>window.openRealmQuest(r),realm);
 await click(button('Choose a local Miner'));
 await click(p.locator('[data-profession="Miner"]:visible').first());
 if(realm==='End')await p.evaluate(()=>{S.r.gold=0});
 const delivered=await p.evaluate(async()=>{
  const w=workers().find(w=>w.id===2);
  for(let i=0;i<480&&!realmQuestState(R()).delivered;i++){S.elapsed+=.22;workerTick(w,.22);if(i%6===0)await new Promise(r=>setTimeout(r,14))}
  return [realmQuestState(R()).delivered,S.r[REALM_QUESTS[R()].resource],workerStatus(w),S.r];
 });
 assert(delivered[0]&&delivered[1]>1,JSON.stringify(delivered));
 if(realm==='End'){
  const stamp=await p.evaluate(()=>({complete:completedBlockshireCampaign(),local:R(),worker:S.workers.find(w=>w.id===2)?.role,gold:S.r.gold,save:JSON.parse(localStorage.getItem(KEY)).workers.find(w=>w.id===2)?.carry}));
  assert.equal(stamp.complete.realm,'End');assert.ok(stamp.complete.day>=1);assert.equal(stamp.worker,'Miner');assert.equal(stamp.gold,0);assert.equal(stamp.save,null,'campaign save must not duplicate cargo');
  await p.evaluate(()=>openObjectives());
  await p.getByText('Campaign complete',{exact:true}).last().waitFor();
  await p.getByText(/Keep building, exploring and trading in free play/).waitFor();await close();
 }
 await menu();await click(card(realm).getByRole('button',{name:'View realm quest',exact:true}));
 await p.getByText('Expedition complete',{exact:false}).waitFor();
 await click(button('Return to Overworld'));
 assert.equal((await status(p,realm)).realm,'Overworld');
 if(mobile){
  await p.evaluate(()=>{speed=3});
  await portal(realm);
  await click(card(realm).getByRole('button',{name:'Send visitor',exact:true}));
  await p.locator('#realmTraveller').selectOption('1');
  await click(button('Dispatch visitor'));
  assert.equal((await status(p,realm)).trip?.kind,'visit',await p.locator('#toast').textContent());
  try{await p.waitForFunction(realm=>S.workers[0].realm===realm&&realmJournal().trips[realm]?.kind==='visit'||S.log.some(line=>line.includes('visited the '+realm+' outpost and returned home')),realm,{timeout:22000})}
  catch(e){t.diagnostic(JSON.stringify(await status(p,realm)));t.diagnostic(await p.locator('#toast').textContent());throw e}
  await p.waitForFunction(realm=>!realmJournal().trips[realm]&&S.log.some(line=>line.includes('visited the '+realm+' outpost and returned home')),realm,{timeout:30000});
  assert.deepEqual((await status(p,realm)).people[0],initial.people[0]);
 }
 check()
});
test('locked and legacy return paths are safe',{timeout:45000},async t=>{
 const locked=await launch(t,false,'locked');await locked.menu();
 assert.equal(await locked.card('End').getByRole('button',{name:'Visit End',exact:true}).isDisabled(),true);
 assert.equal(await locked.card('End').getByRole('button',{name:'Send scout'}).count(),0);
 locked.check();
 const old=await launch(t,true,'legacy-away');await old.menu();
 assert.equal(await old.card('End').getByRole('button',{name:'Current realm',exact:true}).isDisabled(),true);
 await old.click(old.button('Return to Overworld'));
 assert.equal((await status(old.p,'End')).realm,'Overworld');old.check();
 const malformed=await launch(t,false,'corrupt');
 const corrected=await status(malformed.p,'Nether');
 assert.equal(corrected.people[0].portal,false);assert.equal(corrected.people[0].realm,'Overworld');
 assert.equal(corrected.trip,null);assert.equal(corrected.report.supplies.quartz,0);
 assert.equal(Object.hasOwn(corrected.report.supplies,'unknown'),false);malformed.check()
});
test('blocked and recalled trips do not spend materials, strand people or count as a settlement',{timeout:65000},async t=>{
 const {p,click,button,card,portal,check}=await launch(t,false);
 await p.evaluate(()=>{realmJournal().reports.Nether={day:1,supplies:{quartz:2}};renderUI()}); // previously surveyed fixture
 await portal('Nether');
 await p.evaluate(()=>{const w=S.workers.find(w=>w.id===2);if(!assignPrimaryRole(w,'Builder'))throw Error('assign Builder failed');realmUI()});
 await click(card('Nether').getByRole('button',{name:/Found outpost/}));
 await p.locator('#realmTraveller').selectOption('2');await click(button('Dispatch settler'));
 assert.ok((await status(p,'Nether')).trip,await p.locator('#toast').textContent());
 await p.evaluate(()=>{S.r.wood=0;S.r.stone=0}); // another purchase has consumed the stock after dispatch
 await p.waitForFunction(()=>!realmJournal().trips.Nether,null,{timeout:28000});
 const rejected=await status(p,'Nether');
 assert.equal(rejected.house,null);assert.equal(rejected.people[1].realm,'Overworld');assert.equal(rejected.people[1].portal,false);
 assert.ok(rejected.wood>=0);assert.equal(rejected.stone,0);
 await click(p.locator('#mobileNav [data-mobile-tab=tools]'));await click(p.getByRole('button',{name:/Travel realms/}).last());await click(card('Nether').getByRole('button',{name:'Send scout'}));
 await p.locator('#realmTraveller').selectOption('1');await click(button('Dispatch scout'));
 await p.waitForFunction(()=>S.workers[0].realm==='Nether',null,{timeout:22000});
 await p.evaluate(()=>{speed=0;realmPortal('Nether').hp=0;navRevision++});
 await click(p.locator('#mobileNav [data-mobile-tab=tools]'));await click(p.getByRole('button',{name:/Travel realms/}).last());
 await click(card('Nether').getByRole('button',{name:'Recall villager'}));
 const recalled=await status(p,'Nether');
 assert.equal(recalled.trip,null);assert.equal(recalled.people[0].realm,'Overworld');assert.equal(recalled.people[0].home,13);
 assert.equal(recalled.people[0].portal,false);
 assert.equal(await card('Nether').getByRole('button',{name:'Visit Nether'}).isDisabled(),true);
 check()
});

test('old unpaid idle founding safely recalls, and paid foundations retain progress without another settler order',async t=>{
 const {p,click,card,portal}=await launch(t,false);
 const result=await p.evaluate(()=>{
  const w=S.workers[1],j=realmJournal(),realm='Nether',gate=realmPortal(realm),home={x:w.x,z:w.z,house:w.homeId},approach={x:w.x,z:w.z},landing=portalLand(realm);
  const order={kind:'found',worker:w.id,portal:gate.id,phase:'depart',approach,landing,plan:{x:landing.x+3,z:landing.z,approach:landing},home,deadline:S.elapsed+100};
  w.regionalDuty='portal';j.trips[realm]={...order};
  const stock={wood:S.r.wood,stone:S.r.stone};realmTripsTick(.01);
  const unpaid={realm:w.realm,duty:w.regionalDuty??null,trip:!!j.trips[realm]};
  const b={id:803,type:'house',realm,x:landing.x+3,z:landing.z,progress:.36,hp:100,level:1,rotation:0,portalOutpost:true,paidCost:{wood:15,stone:4}};S.buildings.push(b);
  Object.assign(w,{realm,x:landing.x,z:landing.z,regionalDuty:'portal'});
  j.reports[realm]={day:1,supplies:{quartz:1}};j.trips[realm]={...order,phase:'building',cottage:b.id};
  realmTripsTick(.01);
  return {unpaid,paid:{realm:w.realm,duty:w.regionalDuty??null,trip:!!j.trips[realm],progress:b.progress,cost:b.paidCost,canAssign:!jobError(w,'Builder'),available:portalCandidates(realm,true).length},stock,same:S.r.wood===stock.wood&&S.r.stone===stock.stone};
 });
 assert.deepEqual(result.unpaid,{realm:'Overworld',duty:null,trip:false});
 assert.deepEqual(result.paid,{realm:'Nether',duty:null,trip:false,progress:.36,cost:{wood:15,stone:4},canAssign:true,available:0});
 assert.ok(result.same);
 await portal('Nether');
 assert.match(await card('Nether').innerText(),/Outpost cottage is queued/);
 assert.equal(await card('Nether').getByRole('button',{name:/Found outpost/}).count(),0);
});

test('Nether is a Chapter IV main objective; the End opens independently in Chapter VI',async t=>{
 const {p,click,button,check}=await launch(t,false,'locked');
 const set=chapter=>p.evaluate(chapter=>{
  speed=0;S.progression.chapter=chapter;S.realmGovernment.rank=0;
  S.unlocks=['Overworld'];S.buildings=S.buildings.filter(b=>!['nether','end'].includes(b.type));
  S.r.quartz=0;navRevision++;renderUI();
  return {chapter:chapterIndex(),open:['Nether','End'].filter(r=>realmQuestState(r).opened),optional:availableOptionalQuests().map(q=>q.id),
   story:storyQuests().filter(q=>q.chapter<=chapterIndex()&&/Expedition$/.test(q.id)).map(q=>q.id),
   netherGate:rankRequirements(4).find(q=>q.text==='Complete Into the Nether')?.ok,
   endGate:rankRequirements(5).some(q=>/End portal/.test(q.text))};
 },chapter);
 const early=await set(2),nether=await set(3);
 assert.deepEqual(early.open,[]);assert.deepEqual(early.story,[]);
 assert.deepEqual(nether.open,['Nether']);assert.deepEqual(nether.story,['netherExpedition']);
 assert.equal(nether.netherGate,false);assert.equal(nether.endGate,false);
 assert.ok(!nether.optional.some(id=>/nether|end/i.test(id)));
 await p.evaluate(()=>window.openObjectives());await click(p.locator('#dialog .goal-link').filter({hasText:'Into the Nether'}));
 assert.match(await p.locator('#dialog').innerText(),/MAIN REALM QUEST.*Build → Realms/s);
 assert.equal(await p.getByRole('button',{name:'Visit Nether',exact:true}).count(),0);
 const end=await set(5);assert.deepEqual(end.open,['Nether','End']);assert.deepEqual(end.story,['netherExpedition','endExpedition']);
 assert.equal(end.endGate,false,'the Empire cannot require a portal whose blueprint is in Chapter VI');
 await p.evaluate(()=>window.openObjectives());await click(p.locator('#dialog .goal-link').filter({hasText:'Beyond the End portal'}));
 await p.getByRole('heading',{name:'Beyond the End portal'}).waitFor();
 assert.equal(await p.getByRole('button',{name:'Visit End',exact:true}).count(),0);
 await click(button('Review End portal blueprint'));
 assert.equal(await p.evaluate(()=>S.r.quartz),0);
 assert.equal(await p.evaluate(()=>buildings().some(b=>b.type==='end')),false);
 check();
});

for(const mobile of [false,true])test('An employed realm scout returns to the same job and home on '+(mobile?'phone':'desktop'),async t=>{
 const {p,menu,click,card,button,check,ready}=await launch(t,mobile);
 const before=await p.evaluate(()=>{speed=0;const w=S.workers[0];if(!assignPrimaryRole(w,'Woodcutter'))throw Error('assign Woodcutter failed');return [w.role,w.primaryRole,w.homeId]});
 await menu();
 await click(card('Nether').getByRole('button',{name:'Send scout',exact:true}));
 assert.match(await p.locator('#realmTraveller option[value="1"]').textContent(),/Rowan.*Woodcutter/);
 await p.locator('#realmTraveller').selectOption('1');await click(button('Dispatch scout'));
 const departed=await p.evaluate(()=>{
  const w=S.workers[0];for(let i=0;i<500&&w.realm==='Overworld';i++){S.elapsed+=.05;realmTripsTick(.05)}
  saveGame(true);return [w.realm,portalDuty(w),jobStaff('Woodcutter','Overworld').includes(w),jobStaff('Woodcutter','Nether').includes(w)];
 });
 assert.deepEqual(departed,['Nether',true,true,false]);
 if(!mobile){await p.reload({waitUntil:'domcontentloaded'});await ready()}
 const returned=await p.evaluate(()=>{
  speed=0;const w=S.workers[0];for(let i=0;i<950&&portalDuty(w);i++){S.elapsed+=.05;realmTripsTick(.05)}
  return {job:[w.role,w.primaryRole,w.homeId],realm:w.realm,report:!!realmJournal().reports.Nether,done:!portalDuty(w)};
 });
 assert.deepEqual(returned,{job:before,realm:'Overworld',report:true,done:true});check();
});

test('Realm scout choices explain blocks and recheck that cargo stays with its villager',async t=>{
 const {p,click,button,card,menu,check}=await launch(t,false);
 await p.evaluate(()=>{speed=0;S.workers.slice(1).forEach(w=>w.regionalDuty=1)});
 await menu();
 const send=card('Nether').getByRole('button',{name:'Send scout',exact:true});
 assert.equal(await send.isDisabled(),true);
 assert.match(await card('Nether').innerText(),/one other adult must stay/i);
 await p.evaluate(()=>{S.workers.slice(1).forEach(w=>delete w.regionalDuty);S.workers.forEach(w=>w.sleepState='camp');realmUI()});
 assert.equal(await send.isDisabled(),true);
 assert.match(await card('Nether').innerText(),/finish deliveries.*be awake/i);
 await p.evaluate(()=>{S.workers.forEach(w=>delete w.sleepState);realmUI()});
 await click(send);
 await p.locator('#realmTraveller').selectOption('1');
 await p.evaluate(()=>{S.workers[0].carry={wood:7}});
 await click(button('Dispatch scout'));
 assert.match(await p.locator('#toast').textContent(),/no longer available/i);
 assert.deepEqual(await p.evaluate(()=>({carry:S.workers[0].carry,trip:realmJournal().trips.Nether||null})),{carry:{wood:7},trip:null});
 check();
});

test('Previously completed realm steps count, with a permanent story result and no duplicate optional quest',async t=>{
 const {p,check}=await launch(t,false);
 const stages=await p.evaluate(()=>{
  speed=0;S.progression.chapter=3;S.realmGovernment.rank=3;
  const j=S.progression.journal;
  const worker=S.workers[1],nether=realmQuestState('Nether');
  Object.assign(worker,{realm:'Nether',x:2,z:2});
  S.buildings.push({id:933,type:'house',hp:100,progress:1,level:1,realm:'Nether',x:2,z:2,portalOutpost:true});
  realmJournal().reports.Nether={day:1,supplies:{quartz:3}};
  Object.assign(j[nether.id]??={}, {visited:true,founded:true});
  const before=realmStorySatisfied('Nether');
  recordRealmQuestDelivery(worker,'quartz',1);renderUI();
  const done=realmStorySatisfied('Nether'),rank=rankRequirements(4).find(q=>q.text==='Complete Into the Nether')?.ok;
  S.buildings=S.buildings.filter(b=>b.id!==933);
  delete realmJournal().reports.Nether;
  const retained=realmStorySatisfied('Nether');
  const oldEndAccessible=!techLocked('end')&&!!realmPortal('End');
  return {before,done,rank,retained,oldEndAccessible,optional:availableOptionalQuests().some(q=>['nether','end','netherExpedition','endExpedition'].includes(q.id)),sameLedger:j.netherQuest.founded===true&&j.netherQuest.delivered===true};
 });
 assert.deepEqual(stages,{before:false,done:true,rank:true,retained:true,oldEndAccessible:true,optional:false,sameLedger:true});
 check();
});

test('Nether placement accepts its landing with a walkable side or rear in all four rotations', {timeout:60000},async t=>{
 const {p,check}=await launch(t,false);
 const result=await p.evaluate(()=>{
  speed=0;S.r.wood=S.r.stone=S.r.ore=S.r.gold=500;
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  S.owned.Overworld=['0,0','-1,0','0,-1','1,0','0,1','1,1','-1,-1','-1,1','1,-1'];worldBounds();
  S.buildings=[{x:0,z:0,type:'hall',hp:100,rotation:0,progress:1,realm:R(),id:590,level:1}];navRevision++;
  const sites=[];
  for(let r=0;r<4;r++){
   let result=null;
   for(let x=-10.5;x<11&&!result;x++)for(let z=-10.5;z<11&&!result;z++){
    const gate={x,z,type:'nether',hp:100,rotation:r,progress:1,realm:R(),id:600,level:1};
    if(canBuild('nether',x,z))continue;
    const walls=entranceRoadTiles(gate).map((pt,i)=>({...pt,type:'wall',realm:R(),progress:1,hp:100,id:610+i}));
    S.buildings.push(...walls);navRevision++;
    const oldCheck=usableDoorLanding(gate,null),newCheck=canBuild('nether',x,z,null,null,r);
    if(!oldCheck&&!newCheck){
     S.buildings.push(gate);navRevision++;
     const from=portalLand('Overworld');
     const travel=from&&portalEntrance(gate,from);
     const geom=()=>{
      target=[x,ground(x,z),z];distance=10;prepareDynamicView();
      const a=batches(()=>netherPortalEffects(1)),b=batches(()=>netherPortalEffects(2));
      const oldMode=qualityMode;qualityMode='Low';const low=batches(()=>netherPortalEffects(2));qualityMode=oldMode;
      return [a.length,a.some((v,i)=>v!==b[i]),low.length];
     };
     if(travel)result={r,travel,geom:r===0?geom():null};
     S.buildings.pop();navRevision++;
    }
    S.buildings.splice(-walls.length,walls.length);navRevision++;
   }
   sites.push(result);
  }
  return sites;
 });
 for(const [r,site] of result.entries()){assert.equal(site?.r,r);assert.ok(site.travel)}
 assert.ok(result[0].geom[0]>0);
 assert.deepEqual(result[0].geom.slice(1),[true,0]);
 check();
});

for(const mobile of [false,true])test('Back home is directly reachable from a Nether view without a working portal '+(mobile?'on touch':'on desktop'),{timeout:70000},async t=>{
 const {p,click,check}=await launch(t,mobile);
 const back=p.getByRole('button',{name:'Back home',exact:true});
 await back.waitFor({state:'hidden'});
 const residents=await p.evaluate(()=>{
  S.realm='Nether';S.buildings=S.buildings.filter(b=>b.type!=='nether');renderClock();saveGame(true);
  return S.workers.map(w=>[w.id,w.realm]);
 });
 await back.waitFor({state:'visible'});
 assert.ok(await back.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.right<=innerWidth+1&&r.height>=44&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
 await click(back);
 assert.deepEqual(await p.evaluate(()=>({view:R(),saved:JSON.parse(localStorage.getItem('blockshire-save-v2')).realm,residents:S.workers.map(w=>[w.id,w.realm])})),{view:'Overworld',saved:'Overworld',residents});
 await back.waitFor({state:'hidden'});check();
});


test('A vacant End outpost cannot finish the campaign; a real replacement walks through free and legacy gem credit migrates', {timeout:90000},async t=>{
 const {p,click,button,card,portal,ready,check}=await launch(t,false);
 const init=await p.evaluate(()=>{
  speed=0;kingdomState().rank=5;S.progression.chapter=5;S.events=[];
  const site=withRealm('End',()=>portalCottageSite(portalLand('End')));
  if(!site||site.clear)throw Error('No reachable dry vacant End cottage fixture');
  const b={x:site.x,z:site.z,id:993,type:'house',realm:'End',hp:100,progress:1,level:1,rotation:0,portalOutpost:true};
  S.buildings.push(b);navRevision++;
  realmJournal().reports.End={day:1,supplies:{gems:1}};
  S.progression.journal.endQuest={visited:true,founded:true};
  S.progression.journal.endExpedition=true; // pre-receipt once-completed marker from an old no-resident save
  const builder=S.workers.find(w=>w.id===2);
  S.r.gold=0;for(const w of S.workers)if(w!==builder)setRole(w,'Idle');
  if(!assignPrimaryRole(builder,'Builder'))throw Error('Builder unavailable');
  return {rank:kingdomState().rank,done:realmStorySatisfied('End'),campaign:completedBlockshireCampaign(),home:b.id,cost:[S.r.wood,S.r.stone,S.r.gold]}
 });
 assert.deepEqual([init.rank,init.done,init.campaign],[5,false,null]);
 await portal('End');await click(card('End').getByRole('button',{name:'Send replacement settler',exact:true}));
 await p.locator('#realmTraveller').selectOption('2');
 await click(button('Send replacement settler'));
 assert.equal(await p.evaluate(()=>realmJournal().trips.End?.kind),'resettle');
 await p.evaluate(()=>{speed=2;saveGame(true)});
 await p.reload();await ready();
 await p.waitForFunction(()=>S.workers.some(w=>w.id===2&&w.realm==='End'&&w.homeId===993&&!w.regionalDuty)&&!realmJournal().trips.End,{},{timeout:30000});
 const legacy=await p.evaluate(()=>{
  speed=0;
  const noCost=[S.r.wood,S.r.stone,S.r.gold],stillPending=!completedBlockshireCampaign()&&!realmStorySatisfied('End');
  S.progression.journal.endQuest.delivered=true;delete S.progression.journal.endQuest.deliveryDay;delete S.progression.campaignComplete;
  saveGame(true);return {noCost,stillPending}
 });
 assert.deepEqual(legacy,{noCost:init.cost,stillPending:true});
 await p.reload();await ready();
 const migrated=await p.evaluate(()=>({rank:kingdomState().rank,record:completedBlockshireCampaign(),done:realmStorySatisfied('End'),messages:S.log.filter(s=>s.startsWith('Campaign complete:')).length}));
 assert.deepEqual(migrated,{rank:5,record:{version:1,day:null,realm:'End'},done:true,messages:0});
 check()
});

test('Quest routes pause before real Nether visit, scout dispatch and outpost confirmation', {timeout:45000},async t=>{
 const {p,button,card,menu,check}=await launch(t,false);
 await p.evaluate(()=>{speed=0;openRealmQuest('Nether')});
 await button('Show me how to visit Nether').click();
 assert.equal((await status(p,'Nether')).realm,'Overworld');
 assert.equal(await p.getByRole('heading',{name:'Realms',exact:true}).isVisible(),false);
 await menu();
 await card('Nether').getByRole('button',{name:'Visit Nether',exact:true}).click();
 assert.equal((await status(p,'Nether')).realm,'Nether');
 await p.evaluate(()=>openRealmQuest('Nether'));
 await button('Show me how to return').click();
 assert.equal((await status(p,'Nether')).realm,'Nether');
 await button('Back home').click();
 await p.evaluate(()=>openRealmQuest('Nether'));
 await button('Show scouting controls').click();
 assert.equal((await status(p,'Nether')).trip,null);
 await menu();await card('Nether').getByRole('button',{name:'Send scout',exact:true}).click();
 await p.locator('#realmTraveller').selectOption('1');
 assert.equal((await status(p,'Nether')).trip,null);
 await button('Dispatch scout').click();
 assert.equal((await status(p,'Nether')).trip.kind,'scout');
 // Restore an already surveyed village fixture, e.g. a save between these two independent lessons.
 await p.evaluate(()=>{
  const j=realmJournal();delete j.trips.Nether;j.reports.Nether={day:S.day,supplies:{quartz:2}};
  delete S.workers[0].regionalDuty;setRole(S.workers[1],'Builder');
  openRealmQuest('Nether');
 });
 await button('Show outpost controls').click();
 const before=await status(p,'Nether');
 assert.equal(before.trip,null);assert.equal(await p.getByRole('heading',{name:'Realms',exact:true}).isVisible(),false);
 await menu();await card('Nether').getByRole('button',{name:/Found outpost/}).click();
 await p.locator('#realmTraveller').selectOption('2');assert.deepEqual(await status(p,'Nether'),before);
 await button('Dispatch settler').click();assert.equal((await status(p,'Nether')).trip.kind,'found');
 check();
});
