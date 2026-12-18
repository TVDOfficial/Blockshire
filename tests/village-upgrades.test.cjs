'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:640}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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



async function stage(p,old=false){
 await p.evaluate(old=>{
  S.day=4;S.time=10;S.r.wood=100;S.r.stone=80;S.r.gold=80;
  const w=S.workers[0];Object.assign(w,{role:'Builder',primaryRole:'Builder',x:0,z:2,carry:null});
  S.workers.push(Object.assign(newWorker(1),{role:'Idle',primaryRole:'Idle',x:1,z:2}));
  S.buildings=[
   {id:801,type:'civic',realm:'Overworld',x:0,z:-6.5,rotation:0,hp:100,progress:1,level:old?2:1},
   {id:802,type:'house',realm:'Overworld',x:-4.5,z:1.5,rotation:0,hp:100,progress:1,level:1,style:2},
   {id:803,type:'farm',realm:'Overworld',x:4.5,z:1.5,rotation:0,hp:100,progress:1,level:old?3:1}
  ];
  S.owned.Overworld=['0,0','1,0','0,1'];
  S.riverStory={revision:2,grandfathered:true};
  // Start this focused upgrades fixture after the prior Village Mine lesson.
  S.mineStory={revision:1,grandfathered:old,completed:!old};
  S.realmGovernment={rank:old?2:1};
  S.progression={chapter:old?2:1,goals:Object.fromEntries(chapterGoals.map(q=>[q.id,true])),guideWelcome:true,tutorialDismissed:true,scoutGuideDone:true};
  navRevision++;renderUI();saveGame(true)
 },old);
}
const questId='villageUpgrades',title='Upgrade a cottage and wheat farm';
const questState=p=>p.evaluate(()=>({active:activeQuest()?.id,all:storyQuests().filter(q=>['scout','villageUpgrades','archerLesson','grand'].includes(q.id)),tasks:villageUpgradeTasks().map(v=>[v.type,v.done,v.target?.level,v.target?.upgrade?.progress]),rank:kingdomState().rank}));

for(const mobile of [false,true])test((mobile?'touch':'desktop')+' finishes both actual paid upgrades, not just queued orders',{timeout:65000},async t=>{
 const {p,errors}=await launch(t,mobile);p.setDefaultTimeout(8500);const act=l=>mobile?l.tap():l.click();
 await stage(p);
 const initial=await questState(p);assert.equal(initial.active,questId);
 assert.deepEqual(initial.all.map(q=>q.id),['scout',questId,'archerLesson','grand']);
 const open=async first=>{
  if(first)await act(p.locator('#questGuide [onclick="questQuickAction()"]'));
  else{
   await act(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
   await act(p.locator('#managementDock [onclick="openObjectives()"]'));
   await act(p.locator('#dialog .goal-link').filter({hasText:title}));
  }
  await p.getByRole('heading',{name:title,exact:true}).waitFor()
 };
 for(const [i,name,type,id] of [[0,'cottage','house',802],[1,'wheat farm','farm',803]]){
  await open(i===0);
  assert.match(await p.locator('#dialog .goal-progress').innerText(),new RegExp(i+' / 2'));
  await act(p.getByRole('button',{name:'Locate '+name,exact:true}));
  await act(p.locator('#selection [onclick="upgradeBuilding('+id+')"]'));
  const queued=await questState(p);assert.equal(queued.tasks[i][1],false);assert.equal(queued.tasks[i][2],1);assert.equal(queued.tasks[i][3],0);
  await p.waitForFunction(id=>{
   const b=S.buildings.find(b=>b.id===id);
   for(let i=0;i<5;i++){S.elapsed+=.12;builderTick(S.workers[0],.12)}
   return levelOf(b)>=2&&!b.upgrade;
  },id,{polling:20,timeout:22000});
  assert.equal((await questState(p)).tasks[i][1],true);
  assert.equal(await p.evaluate(type=>!!S.progression.journal['villageUpgrade_'+type],type),true);
  await p.evaluate(()=>{window.gameHUD.hidePanels();renderUI();saveGame(true)});
 }
 const final=await questState(p);assert.equal(final.active,'assistant');assert.equal(final.rank,1);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 assert.equal((await questState(p)).all.find(q=>q.id===questId).done,true);
 assert.deepEqual(errors,[]);
});

test('older advanced villages gain no new active gate; real high-level wheat and alternate cottages migrate to history',async t=>{
 const {p}=await launch(t);
 await stage(p,true);
 const old=await questState(p);
 assert.equal(old.all.some(q=>q.id===questId),false);assert.equal(old.tasks[1][1],true);
 await p.evaluate(()=>{S.buildings.find(b=>b.type==='house').level=2;saveGame(true)});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 const done=await questState(p);assert.equal(done.rank,2);assert.equal(done.all.find(q=>q.id===questId).done,true);assert.notEqual(done.active,questId);
});

test('The Village watch offers one discounted tower, teaches staffing, and unlocks the civic upgrade once ready',async t=>{
 const {p,errors}=await launch(t,false);await stage(p);
 const ready=await p.evaluate(()=>{
  const house=S.buildings.find(b=>b.type==='house'),farm=S.buildings.find(b=>b.type==='farm');
  house.level=farm.level=2;recordVillageUpgrade(house);recordVillageUpgrade(farm);
  renderUI();return {active:activeQuest()?.id,quote:localConstructionQuote('tower'),watch:civicRequirements().find(q=>q.text.includes('staff')),adviser:civicRequirements().find(q=>q.text==='Appoint an Adviser')?.ok};
 });
 assert.deepEqual(ready,{active:'assistant',quote:{wood:16,stone:8},watch:{ok:false,text:'Prepare the village watch: staff an Archer Tower'},adviser:false});
 await p.evaluate(()=>openStoryQuest('archerLesson'));
 await p.getByRole('heading',{name:'Prepare the village watch',exact:true}).waitFor();
 assert.match(await p.locator('#dialog').innerText(),/Defence.*Archer tower/is);
 await p.getByRole('button',{name:'Open Defence blueprints'}).click();
 assert.equal(await p.evaluate(()=>tab),'Defence');
 assert.ok(await p.locator('#buildDock [data-build-type="tower"]').count()||await p.getByRole('button',{name:/Archer tower/}).count()>0);
 const done=await p.evaluate(()=>{
  const b={id:S.seq++,type:'tower',realm:'Overworld',x:4,z:-5,rotation:0,hp:100,progress:1,level:1};
  S.buildings.push(b);
  const adult=S.workers[1],before=S.r.arrows;window.assign(adult.id,'Archer');
  const watch=civicRequirements().find(q=>q.text.includes('staff')),gift=S.r.arrows-before;
  storyQuests();civicRequirements();
  const still=S.r.arrows-before;
  return {watch,gift,still,job:adult.role,workplace:adult.workplaceId===b.id,active:activeQuest()?.id,adviser:civicRequirements().find(q=>q.text==='Appoint an Adviser').ok};
 });
 assert.deepEqual(done,{watch:{ok:true,text:'Prepare the village watch: staff an Archer Tower'},gift:16,still:16,job:'Archer',workplace:true,active:'assistant',adviser:false});
 const candidate=await p.evaluate(()=>{window.openMayorAppointment();return String(S.workers[0].id)});await p.locator('#mayorCandidate').selectOption(candidate);await p.locator('[onclick="electMayor()"]').click();
 assert.deepEqual(await p.evaluate(()=>[civicRequirements().find(q=>q.text==='Appoint an Adviser').ok,civicRequirements().find(q=>q.text.includes('staff')).ok,activeQuest()?.id]),[true,true,'grand']);
 const legacy=await p.evaluate(()=>{delete S.progression.archerLesson;S.progression.chapter=1;S.buildings.find(b=>b.type==='civic').upgrade={to:2,progress:.3};return {watch:archerLesson(),required:civicRequirements().some(q=>q.text.includes('staff'))};});
 assert.deepEqual(legacy,{watch:{grandfathered:true,completed:false},required:false});
 assert.deepEqual(errors,[]);
});
