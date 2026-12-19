'use strict';
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');

const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
  'save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg','hud-layout.js','walk-ui.css']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let browser,server,origin;
before(async()=>{
  server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(req.method!=='GET'||!allowed.has(name)){res.writeHead(404).end();return}
    try{
      const bytes=await fs.readFile(path.join(root,name));
      res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(bytes);
    }catch{res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));});

const key='blockshire-save-v2';
const quest='#questGuide';
const go=quest+' .quest-go';
const chooser='#right.role-sheet';
const listing='#right .profession-choice';
const setQuiet=()=>{
  localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
  localStorage.setItem('blockshire-save-v2-background','off');
};
async function fresh(t,viewport,mobile){
  const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',
    reducedMotion:'reduce',deviceScaleFactor:1});
  t.after(()=>ctx.close());
  const unexpected=[],errors=[];
  await ctx.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===origin)return r.continue();
    unexpected.push(url.origin);return r.abort();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(setQuiet);
  await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
  const start=p.getByRole('button',{name:'Start guided game',exact:true});
  if(mobile)await start.tap();else await start.click();
  await p.waitForFunction(()=>document.body.dataset.hudPanel==='none');
  const pause=p.locator('button[data-speed="0"]:visible').first();
  if(mobile)await pause.tap();else await pause.click();
  await p.locator(go).waitFor();
  assert.match(await p.locator(quest).innerText(),/Assign your first profession/);
  const clean=()=>{assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[])};
  const status=()=>p.evaluate(KEY=>{
    const saved=JSON.parse(localStorage.getItem(KEY));
    return {panel:document.body.dataset.hudPanel,level:S.progression.chapter,elapsed:S.elapsed,
      speed,goal:!!S.progression.goals.profession,resources:{...S.r},buildings:S.buildings.length,
      job:S.workers[0].primaryRole,actualJob:S.workers[0].role,savedGoal:!!saved?.progression?.goals?.profession,
      savedJob:saved?.workers?.[0]?.primaryRole,focused:document.activeElement?.matches('#questGuide .quest-go')};
  },key);
  return {p,clean,status};
}
for(const mobile of [false,true])test('Busy civilian queues independent clearing requests on '+(mobile?'phone':'desktop'),async t=>{
 const {p,clean}=await fresh(t,mobile?{width:390,height:844}:{width:1120,height:720},mobile);
 const act=l=>mobile?l.tap():l.click();
 const targets=await p.evaluate(()=>{
  S.time=12;S.owned.Overworld=['0,0','0,1','1,0','-1,0'];navRevision++;
  S.progression.tutorialDismissed=true;
  const w=S.workers[0];w.carry={stone:1};w.phase='return';
  const nodes=makeNodes(R()).filter(n=>own(n.x,n.z)&&!harvestRestriction(n)).sort((a,b)=>dist2(a,w)-dist2(b,w));
  const near=nodes.filter(n=>n.z<river(n.x));
  return [nodes.find(n=>n.z>river(n.x)&&n.type==='wood'),...['wood','stone','food'].map(type=>near.find(n=>n.type===type)),near.filter(n=>n.type==='wood')[1]].map(n=>n.id);
 });
 const [far,tree,stone,bush,stale]=targets;
 const inspect=id=>p.evaluate(id=>{selected={kind:'resource',id};revealInspector();renderUI()},id);
 const card=p.locator('#selection');
 for(const id of targets){
  await inspect(id);await act(card.getByRole('button',{name:'Queue clearing'}));
  await card.getByText(/Clearing queued/).waitFor();
 }
 assert.equal(await p.evaluate(id=>{harvestOrder(id);return S.manualOrders.length},tree),5);
 await act(card.getByRole('button',{name:'Cancel clearing'}));
 assert.equal(await p.evaluate(id=>!!pendingHarvest(id),stale),false);
 await p.evaluate(id=>{
  harvestOrder(id);permanentlyClear(makeNodes(R()).find(n=>n.id===id));
  saveGame(true);loadingReplacementSave=true
 },stale);
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();const w=S.workers[0];w.carry=null;setRole(w,'Idle');S.time=12});
 await p.waitForFunction(()=>{
  for(let i=0;i<4;i++){
   S.elapsed+=.1;dispatchWaitingOrders();workerTick(S.workers[0],.1);
  }
  return S.manualOrders.length===1&&!S.workers[0].manualOrder;
 },null,{timeout:30000,polling:25});
 assert.deepEqual(await p.evaluate(ids=>[S.manualOrders[0].id,...ids.map(id=>!!S.cleared[id]),S.workers[0].role],targets),
  [far,false,true,true,true,true,'Idle']);
 await inspect(far);await card.getByText(/Build a bridge/).waitFor();
 await act(card.getByRole('button',{name:'Cancel clearing'}));
 assert.equal(await p.evaluate(()=>S.manualOrders.length),0);
 clean()
});

const job=(p,role)=>p.locator(listing+'[data-profession="'+role+'"]').first();
async function assertHittable(locator){
  const result=await locator.evaluate(e=>{
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return {fits:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
      height:r.height,width:r.width,hit:e.contains(document.elementFromPoint(x,y))};
  });
  assert.equal(result.fits&&result.hit,true,JSON.stringify(result));
  assert.ok(result.height>=44&&result.width>=44,JSON.stringify(result));
}
const original=require('./fixtures/camp-road-pocket.json').snapshot;
async function borderFixture(t,mobile,kind='north'){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',deviceScaleFactor:1});
 t.after(()=>ctx.close());
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(({seed,kind})=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineEligible:false,offlineAt:Date.now(),time:9,day:2,seq:100});
   Object.assign(seed.r,{gold:135,wood:6,stone:2,food:12});
   Object.assign(seed.progression,{chapter:0,goals:{profession:true,resources:true,cottage:true,farm:true},tutorialDismissed:true});
   seed.buildings=[{id:40,type:'house',x:.5,z:-5.5,realm:'Overworld',progress:1,hp:100,fire:0,level:1}];
   seed.roads=[];
   const w=seed.workers[0];Object.assign(w,{x:.5,z:-2.6,homeId:null,autoBuild:false,previous:null,role:'Idle',primaryRole:'Idle',carry:null,phase:'seek'});
   if(kind==='blocked'){
     seed.owned.Overworld.push('0,-1');
     seed.terrainEdits=Object.fromEntries([[-2,-9],[0,-9],[-1,-8],[-1,-10],[-2,-8],[0,-8],[-2,-10],[0,-10]].map(p=>['Overworld:'+p.join(','),2]));
   }
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
   localStorage.setItem('blockshire-save-v2-background','off');
 },{seed:original,kind});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const click=l=>mobile?l.tap():l.click();
 const speed=async v=>p.locator('button[data-speed="'+v+'"]:visible').first().press('Enter');
 const pick=async (x,z)=>{
  const point=await p.evaluate(({x,z})=>{
   if(document.body.dataset.hudPanel==='inspector')gameHUD.hidePanels();
   const n=makeNodes(R()).find(n=>n.x===x&&n.z===z),r=canvas.getBoundingClientRect(),px=Math.round(r.left+r.width/2),py=Math.round(r.top+r.height/2);
   if(!n)throw Error('Resource missing at '+x+','+z);
   for(const d of [.2,1.1,2.8,-.8])for(const h of [n.type==='wood'?1.3:.43,.25,.65]){
    target=[x,ground(x,z)+h,z];distance=9;az=d;el=.86;
    if(pickWorld(px,py)?.id===n.id)return{x:px,y:py,id:n.id,type:n.type}
   }
   throw Error('Resource is not selectable beside cottage');
  },{x,z});
  await p.waitForFunction(()=>document.elementFromPoint(innerWidth/2,innerHeight/2)===canvas);
  if(mobile)await p.touchscreen.tap(point.x,point.y);else await p.mouse.click(point.x,point.y);
  await p.locator('#selection').getByText('X '+x+' · Z '+z,{exact:true}).waitFor();
  return point
 };
 return {p,click,pick,speed,errors,card:p.locator('#selection')};
}
for(const mobile of [false,true])test((mobile?'Touch':'Desktop')+' exact northern border rock can be cleared without claiming new land',{timeout:95000},async t=>{
 const {p,click,pick,speed,errors,card}=await borderFixture(t,mobile);
 await speed(0);
 const rock=await pick(-1,-9);assert.equal(rock.type,'stone');
 if(process.env.BLOCKSHIRE_EXPECT_OLD_HARVEST==='1'){
  await card.getByText('Available to harvest',{exact:true}).waitFor();
  assert.equal(await card.getByRole('button',{name:'Mine deposit'}).count(),0);
  const wood=await pick(-7,-9);assert.equal(wood.type,'wood');
  assert.equal(await card.getByRole('button',{name:'Cut down tree'}).isEnabled(),true);
  return
 }
 await p.waitForFunction(()=>document.querySelector('#selection [onclick^=harvestOrder]')?.disabled===false);
 assert.match(await card.innerText(),/highlighted footprint overlaps claimed land/);
 const edge=await p.evaluate(id=>{
   const n=makeNodes(R()).find(n=>n.id===id),bounds=selectionBounds();
   return {drawn:JSON.stringify(bounds)===JSON.stringify(resourceHighlightBounds(n)),edge:plotMinEdge(0),extent:bounds.hi[2],
      requested:validNode(n,true),ambient:validNode(n),village:clearableNode(n,true),delegated:clearableNode(n)};
 },rock.id);
 assert.deepEqual(edge,{drawn:true,edge:-8.5,extent:-8.24,requested:true,ambient:false,village:true,delegated:false});
 const tileData=await p.evaluate(()=>({rock:tile(-1,-9),tree:tile(-7,-9),starter:tile(-1,-8),outside:own(-1,-9),boundary:own(-1,-8),gold:S.r.gold}));
 assert.deepEqual(tileData,{rock:'0,-1',tree:'0,-1',starter:'0,0',outside:false,boundary:true,gold:135});
 const tree=await pick(-7,-9);assert.equal(tree.type,'wood');
 await p.waitForFunction(()=>document.querySelector('#selection [onclick^=harvestOrder]')?.disabled===false);
 assert.match(await card.innerText(),/highlighted footprint overlaps claimed land/);
 if(mobile){
  await click(card.getByRole('button',{name:'Cut down tree'}));await speed(1);
  await p.waitForFunction(id=>S.workers[0].manualOrder?.id===id&&S.workers[0].carry?.wood>0,tree.id,{timeout:35000});
  await p.waitForFunction(()=>!S.workers[0].manualOrder&&S.r.wood>6,null,{timeout:25000});
  assert.equal(await p.evaluate(id=>S.owned.Overworld.length===1&&S.cleared[id]===true,tree.id),true);await speed(0)
 }
 const candidates=await p.evaluate(()=>makeNodes(R()).filter(n=>n.z<=-19&&tile(n.x,n.z)==='0,-1'&&n.type==='stone').map(n=>[n.x,n.z]));
 let outside;
 for(const candidate of candidates){
  try{outside=await pick(...candidate);break}catch(e){if(!String(e).includes('Resource is not selectable'))throw e}
 }
 assert.ok(outside,'pick a wholly outside stone that is not occluded');
 assert.equal(await card.getByText('Outside gathering range · up to 10 blocks from claimed land').isVisible(),true);
 assert.equal(await card.getByRole('button',{name:'Mine deposit'}).count(),0);
 await click(card.getByRole('button',{name:'View territory'}));
 assert.equal(await p.evaluate(()=>S.owned.Overworld.length),1);
 assert.equal(await p.evaluate(()=>S.r.gold),135);
 await p.keyboard.press('Escape'); // leave the claim view without buying
 await pick(-1,-9);
 if(!mobile)assert.deepEqual(await p.evaluate(id=>{
   const n=makeNodes(R()).find(n=>n.id===id),w=S.workers[0];
   return {direct:gatheringLine(w,n),stand:gatheringApproaches(w,n).some(v=>gatheringLine(v,n))};
 },rock.id),{direct:false,stand:true},'the cottage blocks the direct working line, not every usable side');
 await click(card.getByRole('button',{name:'Mine deposit'}));
 assert.equal(await p.evaluate(id=>S.workers[0].manualOrder?.id===id,rock.id),true);
 await speed(1);
 await p.waitForFunction(id=>S.cleared[id]&&S.workers[0].carry?.stone>=6,rock.id,{timeout:35000});
 await p.waitForFunction(()=>!S.workers[0].manualOrder&&S.r.stone>=8,null,{timeout:25000});
 assert.equal(await p.evaluate(()=>S.workers[0].role),'Idle');
 assert.deepEqual(await p.evaluate(()=>[S.owned.Overworld,S.r.gold]),[['0,0'],135]);
 assert.deepEqual(errors,[]);
});
test('exact drawn plot edges use positive area, including negative and diagonal coordinates',{timeout:40000},async t=>{
 const {p,speed}=await borderFixture(t,false);await speed(0);
 const checks=await p.evaluate(()=>{
  const q=(x,z)=>resourceHighlightBounds({x,z,type:'stone'}),b=(a,c,x,z)=>({lo:[a,0,c],hi:[x,1,z]});
  return [
   highlightOverlapsOwned(q(-1,-9)),highlightOverlapsOwned(q(-9,-9)),highlightOverlapsOwned(q(-9,-11)),
   highlightOverlapsOwned(b(-10,-10,-8.5,-8.24)),highlightOverlapsOwned(b(-10,-10,-8.24,-8.5)),
   highlightOverlapsOwned(q(8,8)),highlightOverlapsOwned(q(9,8))
  ];
 });
 assert.deepEqual(checks,[true,true,false,false,false,true,false]);
});
test('owned stone with no standing room and merchant-bound workers report separate blockers',{timeout:40000},async t=>{
 const {p,pick,card,speed}=await borderFixture(t,false,'blocked');
 await speed(0);const rock=await pick(-1,-9);
 assert.equal(await card.getByText('No clear space beside this resource').isVisible(),true);
 assert.equal(await card.getByRole('button',{name:'Mine deposit'}).count(),0);
 await p.evaluate(()=>{S.terrainEdits={};navRevision++;S.workers[0].storageSale={started:S.elapsed};renderUI()});
 assert.match(await card.innerText(),/No civilian free/);
 assert.equal(await card.getByRole('button',{name:'Queue clearing'}).isEnabled(),true);
 assert.equal(await p.evaluate(id=>!!S.cleared[id],rock.id),false);
});
test('explicit Clear village queues the border stone, without letting passive jobs clear it',{timeout:80000},async t=>{
 const {p,click,speed}=await borderFixture(t,false);
 await speed(0);
 await p.evaluate(()=>{
  const id='Overworld:-1,-9';
  // A fixture with only one outstanding clean-up keeps actual worker travel and deposit observable.
  for(const n of villageClearNodes(true))if(n.id!==id)S.cleared[n.id]=true;
  navRevision++;renderUI();
 });
 await click(p.locator('#mobileNav [data-mobile-tab=people]'));
 await click(p.locator('#people .worker-name').first());
 await click(p.locator('#selection details[data-inspector-section=orders] summary'));
 await click(p.locator('#selection').getByRole('button',{name:'Clear village'}));
 assert.equal(await p.evaluate(()=>S.workers[0].clearOrder.byMayor),false);
 await speed(1);
 await p.waitForFunction(()=>S.cleared['Overworld:-1,-9']&&S.r.stone>=8&&!S.workers[0].clearOrder,null,{timeout:50000});
 assert.deepEqual(await p.evaluate(()=>S.owned.Overworld),['0,0']);
});

async function realManualRun(p,id,kind){
 return p.evaluate(async ({id,kind})=>{
  const w=S.workers.find(w=>w.manualOrder?.id===id),before=S.r[kind],plots=[...S.owned.Overworld];
  if(!w)throw Error('No order assigned');
  let crossed=false,worked=false;
  for(let i=0;i<540&&(w.manualOrder||!worked);i++){
   S.elapsed+=.20;workerTick(w,.20);
   if(wet(Math.round(w.x),Math.round(w.z))&&bridgeAt(w.x,w.z))crossed=true;
   if(w.carry?.[kind])worked=true;
   if(i%5===0)await new Promise(r=>setTimeout(r,18))
  }
  return {worked,crossed,gain:S.r[kind]-before,done:!w.manualOrder,cleared:!!S.cleared[id],regrows:!!S.depleted[id],plotsGiven:JSON.stringify(plots)!==JSON.stringify(S.owned.Overworld),reason:w.waitReason};
 },{id,kind})
}
for(const mobile of [false,true])test((mobile?'Phone':'Desktop')+': reachable X9/Z9 tree and eligible unclaimed rock produce real deliveries without claiming',async t=>{
 const {p,click,pick,speed,errors,card}=await borderFixture(t,mobile);
 await speed(0);
 const check=await p.evaluate(()=>[17.99,18,18.01,19].map(x=>manualHarvestTerritory({x,z:0,type:'stone'})));
 assert.deepEqual(check,[true,true,false,false]);
 assert.equal(await p.evaluate(()=>manualHarvestTerritory({x:9,z:9,type:'redstone'})),false);
 const cut=await pick(9,9);assert.equal(cut.type,'wood');
 const action=card.getByRole('button',{name:'Cut down tree'});
 await p.waitForFunction(()=>document.querySelector('#selection [onclick^=harvestOrder]')?.disabled===false,null,{timeout:12000});
 await click(action);
 await card.getByText(/Villager assigned:/).waitFor();
 assert.match(await p.locator('#toast').innerText(),/assigned to cut this tree/);
 const first=await realManualRun(p,cut.id,'wood');
 assert.deepEqual({worked:first.worked,done:first.done,cleared:first.cleared,regrows:first.regrows,plotsGiven:first.plotsGiven,gain:first.gain},
  {worked:true,done:true,cleared:true,regrows:false,plotsGiven:false,gain:7},JSON.stringify(first));
 const rocks=await p.evaluate(()=>makeNodes(R()).filter(n=>n.type==='stone'&&n.z>=-17&&n.z<=-11&&n.x>=-7&&n.x<=7&&!resourceOverlapsOwned(n)&&!harvestRestriction(n)).map(n=>[n.x,n.z]));
 let rock;
 for(const spot of rocks){try{rock=await pick(...spot);break}catch(e){if(!String(e).includes('Resource is not selectable'))throw e}}
 assert(rock);
 await p.waitForFunction(()=>document.querySelector('#selection [onclick^=harvestOrder]')?.disabled===false,null,{timeout:12000});
 await click(card.getByRole('button',{name:'Mine deposit'}));
 const second=await realManualRun(p,rock.id,'stone');
 assert(second.worked&&second.done&&second.regrows&&!second.cleared&&!second.plotsGiven&&second.gain===6,JSON.stringify(second));
 assert.deepEqual(errors,[]);
});
test('X17/Z19 is disabled across water; a completed paid Bridge reopens the order and a real villager crosses',async t=>{
 const {p,click,pick,speed,errors,card}=await borderFixture(t,false);
 await speed(0);
 await p.evaluate(()=>{S.owned.Overworld=['0,0','0,1']; S.r.wood=60;S.time=10;navRevision++;renderUI()});
 const tree=await pick(17,19);
 const action=card.getByRole('button',{name:'Cut down tree'});
 assert(await action.isDisabled());
 await card.getByText('Build a bridge to reach this tree.').waitFor();
 assert.equal(await p.evaluate(()=>S.workers.some(w=>!!w.manualOrder)),false);
 await p.evaluate(()=>{S.workers[0].carry={food:2};renderUI()});
 await card.getByText(/No civilian free/).waitFor();
 await p.evaluate(()=>{S.workers[0].carry=null;renderUI()});
 await card.getByText('Build a bridge to reach this tree.').waitFor();
 const build=await p.evaluate(()=>{
  const b=newWorker(2);Object.assign(b,{x:0,z:2.7});S.workers.push(b);setRole(b,'Builder');
  window.gameHUD.hidePanels();window.choose('bridge');
  const water=[];for(let z=9;z<18;z++)if(wet(0,z))water.push({x:0,z});
  lineDraw={type:'bridge',realm:'Overworld',start:water[0],cells:new Map(water.map(q=>[q.x+','+q.z,q]))};
  confirmLine();return {water,wood:S.r.wood}
 });
 await click(p.getByRole('button',{name:'Build selection'}));
 assert.equal(await p.evaluate(()=>S.r.wood),build.wood-build.water.length*3);
 await p.keyboard.press('Escape');
 await pick(17,19);
 await card.getByText('Build a bridge to reach this tree.').waitFor();
 assert(await action.isDisabled(),'under construction is not a route');
 const bridge=await p.evaluate(async ({water})=>{
  const w=S.workers.find(w=>w.role==='Builder');
  for(let i=0;i<450&&water.some(q=>!bridgeAt(q.x,q.z));i++){
   S.elapsed+=.25;builderTick(w,.25);
   if(i%5===0)await new Promise(r=>setTimeout(r,16))
  }
  return {done:water.every(q=>bridgeAt(q.x,q.z)),reason:w.waitReason}
 },build);
 assert(bridge.done,bridge.reason);
 await p.waitForFunction(()=>document.querySelector('#selection [onclick^=harvestOrder]')?.disabled===false,null,{timeout:17000});
 await click(action);
 const result=await realManualRun(p,tree.id,'wood');
 assert(result.worked&&result.crossed&&result.done&&!result.plotsGiven&&result.gain===7,JSON.stringify(result));
 assert.deepEqual(errors,[]);
});

test('An opposite-bank woodcutter does not block dispatch to a reachable alternate adult',async t=>{
 const {p,click,pick,speed,errors,card}=await borderFixture(t,true);
 await speed(0);
 const alternate=await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{x:17,z:19});setRole(w,'Woodcutter');
  const n=newWorker(3);Object.assign(n,{x:6,z:6});S.workers.push(n);return n.id
 });
 const tree=await pick(9,9),action=card.getByRole('button',{name:'Cut down tree'});
 await p.waitForFunction(()=>document.querySelector('#selection [onclick^=harvestOrder]')?.disabled===false,null,{timeout:12000});
 await click(action);
 assert.equal(await p.evaluate(()=>S.workers.find(w=>w.manualOrder)?.id),alternate);
 const result=await realManualRun(p,tree.id,'wood');
 assert(result.worked&&result.done&&result.gain===7,JSON.stringify(result));
 assert.deepEqual(errors,[])
});

test('natural resource road checks preserve the strict one-unit boundary with different realms and legacy coordinates',async t=>{
 const {p,clean}=await fresh(t,{width:1120,height:720});
 const check=await p.evaluate(()=>{
  const original=S.roads,sample=[{realm:R(),x:0,z:0,type:'road'},{realm:R(),x:-4.45,z:-3.25,type:'road'},
   {realm:'Nether',x:7,z:4,type:'bridge'},{realm:R(),x:5,z:4,type:'cobble'}];
  S.roads=sample;navRevision++;
  const expected=n=>S.roads.some(r=>r.realm===R()&&dist2(n,r)<1);
  const probes=[];for(let x=-7;x<=8;x+=.25)for(let z=-6;z<=7;z+=.25)probes.push({x,z});
  const mistakes=probes.filter(n=>wildNodeHasRoad(n)!==expected(n));
  const before=wildNodeHasRoad({x:9,z:9});
  S.roads.push({realm:R(),x:9,z:9,type:'road'});const afterAdd=wildNodeHasRoad({x:9,z:9});
  S.roads.pop();const afterRemove=wildNodeHasRoad({x:9,z:9});
  const at=[wildNodeHasRoad({x:1,z:0}),wildNodeHasRoad({x:.99,z:0}),wildNodeHasRoad({x:7,z:4})];
  S.roads=original;navRevision++;
  return {mistakes,before,afterAdd,afterRemove,at}
 });
 assert.deepEqual(check,{mistakes:[],before:false,afterAdd:true,afterRemove:false,at:[false,true,false]});clean();
});
