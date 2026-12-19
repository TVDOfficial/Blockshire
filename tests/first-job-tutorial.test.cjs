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
async function openActualRolePicker(p,mobile){
  const act=l=>mobile?l.tap():l.click();
  await act(p.locator(go));
  assert.equal(await p.locator(chooser).isVisible(),false);
  const people=p.locator('#mobileNav [data-mobile-tab="people"]');
  await people.and(p.locator('.tutorial-target')).waitFor();
  await act(people);
  const roles=p.locator('#left.show .people-profession').first();
  await roles.and(p.locator('.tutorial-target')).waitFor();
  await act(roles);
}
function assignmentOnly(before,after,role){
  assert.equal(after.goal,true);assert.equal(after.savedGoal,true);
  assert.equal(after.job,role);assert.equal(after.savedJob,role);
  assert.equal(after.actualJob,role);
  assert.equal(after.level,before.level);assert.equal(after.buildings,before.buildings);
  assert.deepEqual(after.resources,before.resources);
  assert.equal(after.speed,0);assert.equal(after.elapsed,before.elapsed);
}

for(const [view,viewport,role] of [
  ['portrait',{width:320,height:568},'Woodcutter'],
  ['landscape',{width:844,height:390},'Miner'],
]){
  test('guided first job hands the next quest back immediately on phone '+view,async t=>{
    const {p,clean,status}=await fresh(t,viewport,true);
    const before=await status();
    await assertHittable(p.locator(go));
    await openActualRolePicker(p,true);
    await p.locator(chooser).waitFor();
    assert.equal(await p.locator(quest).isVisible(),false);
    await job(p,role).tap();
    const next=await status();
    assignmentOnly(before,next,role);
    assert.equal(next.panel,'none','a completed guided job must not keep hiding the next quest');
    assert.equal(next.focused,true,'keyboard focus returns to the next visible quest action');
    assert.match(await p.locator(quest).innerText(),/Receive your first delivery/);
    await assertHittable(p.locator(go));
    await p.locator(go).tap();
    assert.equal(await p.locator(chooser).isVisible(),false);
    assert.equal((await status()).speed,0,'showing the worker must not unpause the game');
    clean();
  });
}
test('leaving the guided picker still lets the ordinary People picker stay open after assignment',async t=>{
  const {p,clean,status}=await fresh(t,{width:390,height:844},true);
  const before=await status();
  await openActualRolePicker(p,true);
  await p.locator(chooser).getByRole('button',{name:'Done',exact:true}).tap();
  await p.locator('#mobileNav [data-mobile-tab="people"]').tap();
  await p.locator('#left.show .people-profession').first().tap();
  await p.locator(chooser).waitFor();
  await job(p,'Forager').tap();
  const assigned=await status();
  assignmentOnly(before,assigned,'Forager');
  assert.equal(assigned.panel,'inspector');
  assert.ok(await p.locator(chooser).isVisible());
  await p.locator(chooser).getByRole('button',{name:'Done',exact:true}).tap();
  assert.match(await p.locator(quest).innerText(),/Receive your first delivery/);
  clean();
});
test('a non-gathering job in the guided picker leaves the first tutorial objective active',async t=>{
  const {p,clean,status}=await fresh(t,{width:390,height:844},true);
  await openActualRolePicker(p,true);
  await job(p,'Builder').tap();
  const assigned=await status();
  assert.equal(assigned.panel,'inspector');
  assert.equal(assigned.job,'Builder');
  assert.equal(assigned.goal,false);
  await job(p,'Woodcutter').tap();
  const next=await status();
  assert.equal(next.panel,'none','the gathering choice is still an available way out');
  assert.equal(next.goal,true);
  clean();
});
test('legacy desktop guided job remains in its inspector and saves the existing quest progress',async t=>{
  const {p,clean,status}=await fresh(t,{width:1366,height:850},false);
  const before=await status();
  await openActualRolePicker(p,false);
  await p.locator('#right.show #inspectorJob').waitFor();
  const role=job(p,'Woodcutter');
  await role.focus();await p.keyboard.press('Enter');
  const assigned=await status();assignmentOnly(before,assigned,'Woodcutter');
  assert.equal(assigned.panel,'inspector');
  assert.ok(await p.locator('#right.show').isVisible());
  await p.keyboard.press('Escape');
  assert.match(await p.locator(quest).innerText(),/Receive your first delivery/);
  clean();
});
for(const [kind,viewport,mobile,firstRole,resource] of [
 ['desktop',{width:1280,height:800},false,'Woodcutter'],
 ['phone portrait',{width:390,height:844},true,'Miner'],
 ['desktop with depleted stone and guided tips off',{width:1280,height:800},false,'Woodcutter','generated'],
 ['phone landscape with depleted stone',{width:844,height:390},true,'Woodcutter','generated'],
])test('fresh '+kind+' orders a real obstacle removal before Cottage teaching',{timeout:120000},async t=>{
 const {p,clean}=await fresh(t,viewport,mobile),click=l=>mobile?l.tap():l.click();
 await openActualRolePicker(p,mobile);
 await click(job(p,firstRole));
 if(await p.locator('#right.show').isVisible()){
   const close=p.locator('#right button[aria-label="Close inspector"],#right button[aria-label="Close"]').first();
   if(await close.isVisible())await click(close);else await p.keyboard.press('Escape');
 }
 if(resource==='generated')await p.evaluate(()=>{
  // Deplete all ordinary owned stone before the real first delivery.
  for(const n of makeNodes(R()))if(n.type==='stone'&&own(n.x,n.z))S.cleared[n.id]=true;
  navRevision++;
 });
 await click(p.locator('button[data-speed="1"]:visible').first());
 await p.waitForFunction(()=>activeQuest()?.id==='clearObstacle',null,{timeout:45000});
 const before=await p.evaluate(()=>({progress:!!S.progression.goals.clearObstacle,wood:S.r.wood,food:S.r.food}));
 assert.equal(before.progress,false);
 if(resource==='generated'){
  const generated=await p.evaluate(()=>{
   const s=starterObstacle(),p=S.progression.tutorialStone,stored=JSON.parse(localStorage.getItem(KEY)).progression.tutorialStone;
   return {id:s?.id,site:p,stored,owned:p&&own(p.x,p.z),dry:p&&!wet(p.x,p.z),count:makeNodes('Overworld').filter(n=>n.id===STARTER_STONE_ID).length,terrain:S.terrainEdits}
  });
  assert.equal(generated.id,'Overworld:tutorial-stone');assert.equal(generated.owned&&generated.dry,true);
  assert.equal(generated.count,1);assert.deepEqual(generated.site,generated.stored);
  await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
  assert.deepEqual(await p.evaluate(()=>S.progression.tutorialStone),generated.site);
  assert.deepEqual(await p.evaluate(()=>S.terrainEdits),generated.terrain);
  assert.equal(await p.evaluate(()=>makeNodes('Overworld').filter(n=>n.id===STARTER_STONE_ID).length),1);
  if(!mobile)await p.evaluate(()=>{S.progression.tutorialDismissed=true;renderUI()});
  if(mobile)await p.evaluate(()=>{questCollapsed=false;renderUI()});
 }else assert.equal(await p.evaluate(()=>!!S.progression.tutorialStone),false);
 await click(p.locator(go));
 try{await p.locator('#tutorialWorldMarker.starter-obstacle').waitFor({state:'visible',timeout:6000})}
 catch(e){t.diagnostic(JSON.stringify(await p.evaluate(()=>{
  const m=$('tutorialWorldMarker'),r=canvas.getBoundingClientRect(),rect=e=>Array.from(e.getBoundingClientRect().toJSON?Object.values(e.getBoundingClientRect().toJSON()):[]);
  return {marker:rect(m),hidden:m.hidden,display:getComputedStyle(m).display,point:tutorialWorldPoint,proj:tutorialWorldPoint&&projectionOverlay(r.width,r.height)(tutorialWorldPoint),camera:target,panel:document.body.dataset.hudPanel,controls:Array.from(document.querySelectorAll('.top>.panel,#questGuide,#tutorialHint,#mobileNav,#right.show,#left.show,#buildDock.mobile-open,#buildDock.mobile-placement,#managementDock.mobile-open,.cam.mobile-open,#mapDock.phone-map-open,#worldToolBar,#councilNotice')).filter(tutorialVisible).map(e=>[e.id||e.className,rect(e)])};
 })));throw e}

 if(resource==='generated'&&mobile){
  const compact=await p.locator('#tutorialWorldMarker').evaluate(m=>({compact:m.classList.contains('starter-marker-compact'),width:m.getBoundingClientRect().width,clickable:getComputedStyle(m).pointerEvents}));
  // The marker shrinks only if its full label would overlap HUD controls.
  // Either layout must leave the actual resource clickable, as tested below.
  if(compact.compact)assert.ok(compact.width<30,JSON.stringify(compact));
  else assert.ok(compact.width>30&&compact.width<135,JSON.stringify(compact));
  assert.equal(compact.clickable,'none');
 }
 const point=await p.evaluate(()=>{
  const obs=starterObstacle(),r=canvas.getBoundingClientRect(),project=projectionOverlay(r.width,r.height);
  for(const h of [.35,.53,.69,1.1]){
   const q=project([obs.x,ground(obs.x,obs.z)+h,obs.z]);if(!q)continue;
   const x=Math.round(q[0]+r.left),y=Math.round(q[1]+r.top);
   if(document.elementFromPoint(x,y)===canvas&&pickWorld(x,y)?.id===obs.id)return {x,y,id:obs.id,type:obs.type,order:STARTER_OBSTACLES[obs.type][1]};
  }
  throw Error('Marked obstacle is occluded');
 });
 assert.equal(point.type,'stone');
 if(resource==='generated')assert.equal(point.id,'Overworld:tutorial-stone');
 if(mobile)await p.touchscreen.tap(point.x,point.y);else await p.mouse.click(point.x,point.y);
 const order=p.locator('#selection').getByRole('button',{name:point.order,exact:true});
 await order.waitFor({state:'visible'});
 // Normal early gatherer can briefly be busy delivering their latest cargo.
 for(let tryNo=0;tryNo<4;tryNo++){
   await click(order);
   if(await p.evaluate(id=>S.workers.some(w=>w.manualOrder?.id===id)||!!S.cleared[id],point.id))break;
   await p.waitForFunction(()=>S.workers.some(w=>!w.carry),null,{timeout:10000});
 }
 await p.waitForFunction(id=>S.workers.some(w=>w.manualOrder?.id===id)||!!S.cleared[id],point.id,{timeout:10000});
 await p.waitForFunction(id=>S.progression.goals.clearObstacle&&S.cleared[id]&&activeQuest()?.id==='cottage',point.id,{timeout:35000});
 assert.equal(await p.evaluate(()=>S.buildings.some(b=>b.type==='house')),false);
 assert.equal(await p.evaluate(()=>S.progression.goals.cottage??false),false);
 await p.waitForFunction(()=>S.workers.every(w=>!w.manualOrder)&&S.r.stone>0,null,{timeout:20000});
 assert.equal(await p.evaluate(()=>starterObstacle()),null);
 t.diagnostic('Actual cleared resource: '+point.type);
 clean();
});
test('pre-existing cottages and an exhausted site do not hold Chapter I saves back',{timeout:40000},async t=>{
 const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
 const day5=process.env.BLOCKSHIRE_CLEAR_DAY5_FIXTURE;
 let p;
 for(const [kind,seed] of [['day-one',fixture],...(day5?[['day-five',JSON.parse(await fs.readFile(day5,'utf8'))]]:[])]){
  p=await browser.newPage({viewport:{width:1280,height:800}});const localPage=p;
  t.after(()=>localPage.close());
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await p.addInitScript(({seed,key})=>localStorage.setItem(key,JSON.stringify({...seed,offlineEligible:false,offlineAt:Date.now()})),{seed,key});
  await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
  const loaded=await p.evaluate(()=>({chapter:chapterIndex(),goals:S.progression.goals,buildings:S.buildings.map(b=>[b.id,b.type,b.x,b.z])}));
  assert.equal(loaded.goals.clearObstacle,true,kind);
  assert.equal(loaded.goals.cottage,true,kind);
  assert.deepEqual(loaded.buildings,seed.buildings.map(b=>[b.id,b.type,b.x,b.z]),kind);
 }
 const noObstacle=await p.evaluate(()=>{
  speed=0;S.buildings=S.buildings.filter(b=>b.type!=='house');
  S.progression={chapter:0,goals:{profession:true,resources:true}};
  for(const n of makeNodes('Overworld'))if(own(n.x,n.z))S.cleared[n.id]=true;
  const home=townLocal(0,2.6);
  S.buildings.push({id:12345,type:'wall',x:home.x,z:home.z,realm:'Overworld',progress:1,hp:100,level:1});
  navRevision++;return {target:starterObstacle(),active:activeQuest()?.id,cleared:S.progression.goals.clearObstacle,spawn:S.progression.tutorialStone??null,lock:progressLock('house')};
 });
 assert.deepEqual(noObstacle,{target:null,active:'cottage',cleared:true,spawn:null,lock:''});
});

test('the last reachable ordinary deposit counts if cleared before Locate is used; no extra resource arrives',async t=>{
 const {p,clean}=await fresh(t,{width:1280,height:800},false);
 const r=await p.evaluate(()=>{
  S.harvest=1;S.progression.goals.profession=true;S.progression.goals.resources=true;
  const ordinary=starterObstacle();
  if(!ordinary)return null;
  for(const n of makeNodes('Overworld'))if(own(n.x,n.z)&&n.type==='stone'&&n.id!==ordinary.id)S.cleared[n.id]=true;
  navRevision++;
  const only=starterObstacle();depleteNode(only);
  return {kind:only.type,starter:only.id,expected:ordinary.id,done:S.progression.goals.clearObstacle,cleared:S.cleared[only.id],next:activeQuest()?.id,extra:S.progression.tutorialStone??null,revived:starterObstacle()};
 });
 assert.ok(r);assert.deepEqual(r,{kind:'stone',starter:r.expected,expected:r.expected,done:true,cleared:true,next:'cottage',extra:null,revived:null});clean();
});
