'use strict';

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
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false,viewport){
 const ctx=await browser.newContext({viewport:viewport||(mobile?{width:844,height:390}:{width:1120,height:720}),hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.stack||e.message));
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

const title='Appoint an Assistant Mayor';
const questButton=(p,where)=>p.locator('[data-assistant-quest="'+where+'"]');
const journal=async p=>{
 const direct=p.getByRole('button',{name:'Open quest journal',exact:true});
 if(!await direct.isVisible())await p.getByRole('button',{name:'Expand current quest',exact:true}).click();
 await direct.click();
};
async function chapterOneComplete(p){
 await p.evaluate(()=>{
  for(const q of chapterGoals)S.progression.goals[q.id]=true;
  S.progression.onboardingGraduated=true;S.progression.tutorialDismissed=true;
  S.r.wood=40;S.r.stone=25;S.r.gold=15;S.r.food=20;
  S.buildings.push({id:S.seq++,type:'house',realm:'Overworld',hp:100,level:1,progress:1,x:-4,z:3,rotation:0});
  for(let i=1;i<4;i++)S.workers.push(newWorker(i));
  renderUI();
 });
}
async function riverQuestComplete(p){
 await p.waitForFunction(()=>!!riverRuin());
 // The real bridge and either ruin outcome are covered in river-ruin.test.
 await p.evaluate(()=>{riverRuin().restored=true;renderUI()});
}
for(const profile of [{name:'desktop',w:1280,h:800},{name:'short mouse',w:520,h:350},{name:'portrait touch',w:390,h:844,touch:true}])test('Optional quest announcements are single, dismissible, relevant, and preserve story on '+profile.name,async t=>{
 const {p,errors}=await launch(t,!!profile.touch,{width:profile.w,height:profile.h});
 const act=x=>profile.touch?x.tap():x.click();
 const notice=p.locator('.quest-optional-notice'),main=p.locator('#questGuide .quest-go').first();
 await p.evaluate(()=>{optionalQuestOffer();renderUI()});
 assert.equal(await notice.count(),0);assert(await main.isVisible());
 const active=await p.evaluate(()=>activeQuest()?.id);
 await p.evaluate(()=>{window.gameHUD.open('people');S.progression.goals.cottage=true;renderUI()});
 assert.equal(await notice.filter({visible:true}).count(),0);
 await p.evaluate(()=>{window.gameHUD.dismiss();toast('Special visitor has arrived');renderUI()});
 assert.equal(await notice.filter({visible:true}).count(),0);
 assert.equal(await p.evaluate(()=>S.progression.optionalOfferState.seen.paths===true),false);
 await p.locator('#toast').waitFor({state:'hidden',timeout:8000});
 await notice.waitFor({state:'visible'});
 assert.match(await notice.innerText(),/Link the village/);assert.equal(await notice.count(),1);assert(await main.isVisible());
 for(const b of await notice.locator('button').all()){
   const box=await b.boundingBox();assert(box.height>=44&&box.width>=44,JSON.stringify(box));
 }
 await p.evaluate(()=>{
   S.r.wood=storageCapacity()+10;syncStorageQuest();
   S.progression.goals.farm=true; renderUI();
 });
 assert.equal(await notice.count(),1);assert.match(await notice.innerText(),/Link the village/);
 await act(notice.getByRole('button',{name:'Dismiss optional quest notice',exact:true}));
 assert.equal(await notice.count(),0);assert.equal(await p.evaluate(()=>activeQuest()?.id),active);
 await p.evaluate(()=>{S.elapsed+=OPTIONAL_OFFER_GAP+1;renderUI()});
 await notice.waitFor({state:'visible'});
 assert.match(await notice.innerText(),/Build Storage/);
 await act(notice.getByRole('button',{name:/Build Storage/}));
 await p.getByRole('heading',{name:'Build Storage',exact:true}).waitFor({state:'visible'});
 await p.evaluate(()=>{closeModal();S.elapsed+=OPTIONAL_OFFER_GAP+1;renderUI()});
 await notice.waitFor({state:'visible'});
 assert.match(await notice.innerText(),/From river to table/);
 await act(notice.getByRole('button',{name:/From river to table/}));
 const modal=p.locator('#modal');
 assert.match(await modal.innerText(),/From river to table/);assert.doesNotMatch(await modal.innerText(),/Link the village/);
 await p.evaluate(()=>{closeModal();saveGame(true)});await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>renderer?.name);
 assert.doesNotMatch(await p.locator('#questGuide').innerText(),/Build Storage|From river to table|Link the village/);
 assert.deepEqual(errors,[]);
});

test('Older developed save does not replay eligible notices; open Storage remains discoverable',async t=>{
 const {p,errors}=await launch(t);
 await chapterOneComplete(p);
 await p.evaluate(()=>{
   S.elapsed=150;S.harvest=5;S.day=3;S.time=9;
   Object.assign(S.progression.goals,{cottage:true,farm:true});S.progression.chapter=1;
   delete S.progression.optionalOfferState;
   markVillagePractice('storageOffered');delete S.progression.journal.villagePractice_storageSeen;
   saveGame(true);
 });
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{closeModal();window.gameHUD.dismiss();renderUI()});
 const notice=p.locator('.quest-optional-notice');
 // Older quests are recorded, not shown as a catch-up burst; unread Storage remains in the journal.
 assert.deepEqual(await p.evaluate(()=>[S.progression.optionalOfferState.seen.paths,S.progression.optionalOfferState.seen.fishing]),[true,true]);
 await p.evaluate(()=>{S.elapsed+=OPTIONAL_OFFER_GAP+1;renderUI()});
 for(const text of await notice.allTextContents())assert.match(text,/Build Storage/);
 await p.evaluate(()=>openObjectives());
 assert.equal(await p.locator('[data-storage-quest="journal"]').count(),1);
 assert.deepEqual(errors,[]);
});

for(const profile of [{name:'desktop',w:1280,h:800},{name:'small phone',w:320,h:568,touch:true}])test('Expanded tracker Optional quests shortcut works on '+profile.name,async t=>{
 const {p,errors}=await launch(t,!!profile.touch,{width:profile.w,height:profile.h});
 const act=x=>profile.touch?x.tap():x.click();
 const shortcut=p.locator('#questGuide').getByRole('button',{name:'Optional quests',exact:true});
 const expand=p.getByRole('button',{name:'Expand current quest',exact:true});
 if(await expand.isVisible())await act(expand);
 assert.equal(await shortcut.count(),0);
 await p.evaluate(()=>{
  S.progression.goals.cottage=true;
  S.progression.journal.villagePractice_storageSeen=true;
  markVillagePractice('storageOffered');S.elapsed=150;renderUI();
 });
 await shortcut.waitFor();
 const row=p.locator('#questGuide .quest-topline');
 const journal=row.getByRole('button',{name:'Open quest journal'});
 const rect=await shortcut.boundingBox(), journalRect=await journal.boundingBox(), rowRect=await row.boundingBox();
 assert(rect.x>=rowRect.x&&rect.x+rect.width<=rowRect.x+rowRect.width,JSON.stringify({rect,rowRect}));
 if(profile.touch)assert(rect.height>=44);
 assert(Math.abs(rect.y-journalRect.y)<6);assert(rect.x>=journalRect.x+journalRect.width-1||rect.x+rect.width<=journalRect.x+1,JSON.stringify({rect,journalRect}));
 const before=await p.evaluate(()=>activeQuest().id);
 await act(shortcut);
 await p.getByRole('heading',{name:'Optional quests',exact:true}).waitFor();
 const modal=p.locator('#modal');
 const storage=modal.getByRole('button',{name:'Build Storage',exact:true});
 assert(await storage.isVisible());
 await act(storage);
 await modal.getByRole('heading',{name:'Build Storage',exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>activeQuest().id),before);
 await p.evaluate(()=>{closeModal();renderUI()});
 await act(row.getByRole('button',{name:'Minimize current quest'}));
 assert.equal(await shortcut.count(),0);
 await act(expand);
 await shortcut.waitFor();
 await p.evaluate(()=>{markVillagePractice('paths');markVillagePractice('storage');renderUI()});
 assert.equal(await shortcut.count(),0);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Chapter III offers the real cottage household lesson without repeating it '+(mobile?'on touch':'on desktop'),{timeout:80000},async t=>{
 const {p,errors}=await launch(t,mobile),act=x=>mobile?x.tap():x.click();
 await chapterOneComplete(p);
 const chapter=await p.evaluate(()=>{
  S.progression.chapter=1; Object.assign(S.workers[0],{homeId:S.buildings.find(b=>b.type==='house').id,ageStage:'adult'});S.workers[1].ageStage='adult';
  const two=startFamilyReady();
  S.progression.chapter=2; const three=startFamilyReady();openVillagePractice();return {two,three};
 });
 assert.deepEqual(chapter,{two:false,three:true});
 const dialog=p.locator('#dialog');
 await act(dialog.getByRole('button',{name:/Start a Family/}).first());
 await dialog.getByRole('heading',{name:'Start a Family',exact:true}).waitFor();
 assert.match(await dialog.innerText(),/Chapter III/);
 assert.match(await dialog.innerText(),/Level 1 houses one adult.*Level 2 makes room for a couple.*Level 3 adds room for up to two children/s);
 await act(dialog.getByRole('button',{name:'Locate cottage',exact:true}));
 assert.equal(await p.evaluate(()=>selected?.kind),'building');
 const completed=await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.type==='house'),[a,c]=S.workers;
  b.level=2;Object.assign(a,{homeId:b.id,partnerId:c.id});Object.assign(c,{homeId:b.id,partnerId:a.id});
  const done=startFamilyDone();saveGame(true);openStartFamilyQuest();return done;
 });
 assert.equal(completed,true);
 assert.match(await dialog.innerText(),/Completed/);
 assert.deepEqual(errors,[]);
});
