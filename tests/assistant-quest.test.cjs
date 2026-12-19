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

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(8000);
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

const title='Appoint an Assistant Mayor';
const questButton=p=>p.locator('#dialog .goal-link').filter({hasText:title});
const journal=async p=>{
 const direct=p.getByRole('button',{name:'Open quest journal',exact:true});
 const expand=p.getByRole('button',{name:'Expand current quest',exact:true});
 if(!await direct.isVisible()&&await expand.isVisible())await expand.click();
 if(await direct.isVisible())await direct.click();
 else await p.evaluate(()=>openObjectives()); // Fixture setup when the quest tracker is hidden by responsive HUD overlays.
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
for(const mobile of [false,true])test('Town Hall to real Adviser appointment and persistent completion '+(mobile?'on phone':'on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const act=h=>mobile?h.tap():h.click();
 await journal(p);assert.equal(await questButton(p).count(),0);
 await p.evaluate(()=>{closeModal()});
 await chapterOneComplete(p);await journal(p);
 assert.equal(await questButton(p).count(),0);
 await p.evaluate(()=>window.openAssistantQuest());
 await p.getByRole('heading',{name:title,exact:true}).waitFor();
 assert.match(await p.locator('#modal').innerText(),/Complete Town Hall Level 1.*Proclaim Village rank/s);
 assert.equal(await p.getByRole('button',{name:/& policies/}).count(),0);
 await act(p.getByRole('button',{name:'View Town Square'}));
 assert.equal(await p.evaluate(()=>selected?.kind==='town'),false);
 await act(p.getByRole('button',{name:'Build',exact:true}));
 const village=p.locator('#tabs').getByRole('button',{name:'Village',exact:true});if(await village.isVisible())await act(village);
 await act(p.locator('#tiles button.build-shortcut[onclick="selectTownCore()"]'));
 await act(p.locator('[onclick="upgradeTownCore()"]').first());
 assert(await p.evaluate(()=>!!civicCore()&&!complete(civicCore())));
 assert.equal(await p.locator('[data-assistant-quest]').count(),0);
 await p.evaluate(()=>{finishBuilding(civicCore());if(selected)selected=null;renderUI()});
 await p.getByRole('button',{name:'Build',exact:true}).click();
 await act(p.locator('button.build-shortcut').filter({hasText:'Town Hall'}));
 await p.getByText('Next: Village',{exact:true}).waitFor();
 await act(p.locator('#selection [onclick="proclaimRank()"]:visible').first());
 assert(await p.evaluate(()=>kingdomState().rank===1&&!electedMayor()&&activeQuest()?.id==='villageMine'));
 assert.deepEqual(await p.evaluate(()=>[assistantQuestReady(),assistantQuestDone(),availableOptionalQuests().some(q=>q.id==='assistant'),civicRequirements(civicCore()).find(r=>r.text==='Appoint an Adviser')?.ok]),[true,false,false,false]);
 await p.evaluate(()=>window.gameHUD.dismiss());
 await journal(p);await act(questButton(p));
 await p.getByRole('heading',{name:title,exact:true}).waitFor();
 assert.match(await p.locator('#modal').innerText(),/Main quest.*Grand Town Hall/is);
 assert.equal(await p.evaluate(()=>assistantQuestDone()),false);
 await act(p.getByRole('button',{name:'Show me where',exact:true}));
 assert.equal(await p.locator('.governance-window').count(),0);
 await act(p.getByRole('button',{name:'Build',exact:true}));
 await act(p.locator('button.build-shortcut').filter({hasText:'Town Hall'}));
 await act(p.locator('#selection [onclick="openMayorAppointment()"]:visible').first());
 await p.getByRole('heading',{name:'Adviser & policies',exact:true}).waitFor();
 await p.locator('#mayorCandidate').selectOption('3');
 await act(p.getByRole('button',{name:'Appoint',exact:true}));
 assert.deepEqual(await p.evaluate(()=>[electedMayor()?.id,assistantQuestDone(),storyQuests().find(q=>q.id==='assistant')?.done,civicRequirements(civicCore()).find(r=>r.text==='Appoint an Adviser')?.ok]),[3,true,true,true]);
 assert.deepEqual(await p.evaluate(()=>({defaults:MAYOR_POLICIES.filter(([k])=>mayorPolicyAllowed(k)&&!['backups','streetProposals'].includes(k)).every(([k])=>governance().policies[k]),street:governance().policies.streetProposals,backups:governance().policies.backups,lighting:governance().policies.lighting,met:assistantBackupSatisfied(),optional:availableOptionalQuests().some(q=>q.id==='assistantBackups')})),{defaults:true,street:false,backups:false,lighting:false,met:false,optional:false});
 await p.getByRole('button',{name:'Close window'}).click();
 await journal(p);
 await act(p.locator('#dialog .goal-link').filter({hasText:'Manage backup professions'}));
 await p.getByRole('heading',{name:'Manage backup professions',exact:true}).waitFor();
 await act(p.getByRole('button',{name:'Show me where',exact:true}));
 assert.equal(await p.locator('.governance-window').count(),0);
 await p.evaluate(()=>window.gameHUD.dismiss());
 await act(p.getByRole('button',{name:'Build',exact:true}));
 await act(p.locator('button.build-shortcut').filter({hasText:'Town Hall'}));
 await act(p.locator('#selection [onclick="openGovernance()"]:visible').first());
 const tab=p.locator('.gov-tabs').getByRole('button',{name:'Policies',exact:true});
 await tab.and(p.locator('.tutorial-target')).waitFor();
 await act(tab);
 const backups=p.getByRole('switch',{name:'Manage backup professions',exact:true});
 await backups.and(p.locator('.tutorial-target')).waitFor();
 assert.equal(await backups.getAttribute('aria-checked'),'false');
 await act(backups);
 assert.equal(await backups.getAttribute('aria-checked'),'true');
 assert.deepEqual(await p.evaluate(()=>[assistantBackupDone(),storyQuests().find(q=>q.id==='assistantBackups')?.done]),[true,true]);
 await act(backups);
 assert.equal(await backups.getAttribute('aria-checked'),'false');
 assert.equal(await p.evaluate(()=>assistantBackupDone()),true);
 await p.getByRole('button',{name:'Close window'}).click();
 for(const [rank,role] of [[1,'Adviser'],[2,'Deputy Mayor'],[4,'Capital Mayor']]){
  await p.evaluate(r=>{kingdomState().rank=r;renderUI()},rank);
  await act(p.locator('[data-mobile-tab="people"]'));
  const appointed=p.locator('#people [data-person="3"]');
  assert.match(await appointed.locator('.people-profession span').innerText(),new RegExp(role+'$'));
  await act(appointed.locator('.worker-name'));
  await p.locator('#selection .resident-title').getByText(role+' · Adult',{exact:true}).waitFor();
  if(await p.locator('.worker-overview-jobs button').isVisible())await act(p.locator('.worker-overview-jobs button'));
  assert.equal(await p.locator('#selection [data-profession="Mayor"] b').innerText(),role);
  await p.evaluate(()=>window.gameHUD.dismiss());
 }
 await p.evaluate(()=>{kingdomState().rank=1;window.openGovernance()});
 await p.locator('.gov-election summary').click();
 await act(p.getByRole('button',{name:'Dismiss',exact:true}));
 await p.evaluate(()=>{closeModal()});
 assert.equal(await p.locator('[data-assistant-quest]').count(),0);
 await p.reload();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 assert.deepEqual(await p.evaluate(()=>[!!electedMayor(),assistantQuestDone(),assistantBackupDone(),governance().policies.backups]),[false,true,true,false]);
 assert.equal(await p.locator('[data-assistant-quest]').count(),0);
 await journal(p);
 await act(p.locator('#dialog .quest-history summary'));
 await act(questButton(p));
 assert.match(await p.locator('#modal').innerText(),/✓ Completed/);
 assert.deepEqual(errors,[]);
});
test('Legacy history is respected and Chapter II teaches the animal pen without another mandatory gate',async t=>{
 const {p,errors}=await launch(t,true);
 await chapterOneComplete(p);
 await p.evaluate(()=>{
  S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  kingdomState().rank=1;renderUI();
 });
 assert.deepEqual(await p.evaluate(()=>[assistantQuestDone(),assistantQuestSatisfied(),availableOptionalQuests().some(q=>q.id==='assistant'),availableOptionalQuests().some(q=>q.id==='pen')]),[false,false,false,true]);
 await p.evaluate(()=>window.openVillagePractice('pen'));
 assert.match(await p.locator('#modal').innerText(),/Raise farm animals.*Animal pen.*Herder/s);
 await p.evaluate(()=>{S.progression.journal.mayor=true;renderUI()});
 assert.deepEqual(await p.evaluate(()=>[assistantQuestDone(),!!electedMayor()]),[true,false]);
 await p.evaluate(()=>{delete S.progression.journal.villagePractice_assistantMayor;delete S.progression.journal.mayor;governance().mayorId=4;renderUI()});
 assert.deepEqual(await p.evaluate(()=>[assistantQuestDone(),electedMayor()?.id]),[true,4]);
 assert.deepEqual(errors,[]);
});

test('Town Hall rank card reviews real missing requirements and promotes to Town from a grandfathered hall without an appointee',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  S.progression.tutorialDismissed=true;
  S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  for(let i=1;i<4;i++)S.workers.push(newWorker(i));
  renderUI();
 });
 const hall=async()=>{
  if(await p.locator('#modal.show').count())await p.keyboard.press('Escape');
  await p.getByRole('button',{name:'Build',exact:true}).click();
  await p.locator('button.build-shortcut').filter({hasText:/Town Hall/}).click();
 };
 await hall();
 await p.getByText(/Still needed: Complete Chapter I objectives/).waitFor();
 await p.getByRole('button',{name:'Review Village requirements'}).click();
 assert(await p.locator('#dialog [onclick="proclaimRank()"]').isDisabled());
 assert.equal(await p.evaluate(()=>kingdomState().rank),0);
 await p.keyboard.press('Escape');
 await chapterOneComplete(p);
 await riverQuestComplete(p);
 await hall();await p.locator('#selection [onclick="proclaimRank()"]:visible').first().click();
 await hall();
 await p.getByRole('button',{name:'Review Town requirements'}).waitFor();
 assert.equal(await p.evaluate(()=>kingdomState().rank),1);
 await p.evaluate(()=>{
  civicCore().level=2;
  S.owned.Overworld.push('1,0','0,1','0,-1','-1,0');
  for(let i=4;i<RANKS[2].pop;i++)S.workers.push(newWorker(i));
  for(const [type,x,z] of [['market',5,5],['forge',-5,-5]])S.buildings.push({id:S.seq++,type,realm:'Overworld',hp:100,level:1,progress:1,x,z,rotation:0});
  assertTownFixture();
  renderUI();
  function assertTownFixture(){if(rankRequirements(2).some(r=>!r.ok))throw Error(JSON.stringify(rankRequirements(2)))}
 });
 await p.getByRole('button',{name:'Proclaim Town',exact:true}).click();
 await p.getByRole('heading',{name:'Town of Blockshire',exact:true}).waitFor();
 assert.deepEqual(await p.evaluate(()=>[kingdomState().rank,!!electedMayor(),storyQuests().some(q=>q.id==='mayor'),activeQuest()?.id]),[2,false,false,'lockdownStory']);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Town Square shows exact resource shortfalls and updates without leaving its inspector '+(mobile?'on phone':'on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const act=h=>mobile?h.tap():h.click();
 await chapterOneComplete(p);
 await p.evaluate(()=>{Object.assign(S.r,{wood:30,stone:14,gold:8.75});renderUI()});
 await journal(p);
 await act(p.locator('#dialog').getByRole('button',{name:/Establish your Town Hall/}));
 await act(p.locator('#dialog').getByRole('button',{name:'Town Square',exact:true}));
 assert.equal(await p.evaluate(()=>selected?.kind==='town'),false,'Teaching link locates the Square but does not open it');
 await act(p.getByRole('button',{name:'Build',exact:true}));
 const village=p.locator('#tabs').getByRole('button',{name:'Village',exact:true});if(await village.isVisible())await act(village);
 await act(p.locator('#tiles button.build-shortcut[onclick="selectTownCore()"]'));
 const upgrade=p.locator('[onclick="upgradeTownCore()"]').filter({visible:true}).first(),shortfall=p.locator('#civicUpgradeShortage').filter({visible:true});
 await shortfall.waitFor({state:'visible'});
 assert.equal(await shortfall.innerText(),'Need 6 more stone · Need 2 more gold');
 assert.equal(await upgrade.getAttribute('aria-describedby'),'civicUpgradeShortage');
 assert.equal(await upgrade.isDisabled(),true);
 await p.evaluate(()=>{S.r.stone=20;renderUI()});
 assert.equal(await shortfall.innerText(),'Need 2 more gold');
 await p.evaluate(()=>{S.r.gold=10;renderUI()});
 await shortfall.waitFor({state:'hidden'});
 assert.equal(await upgrade.isEnabled(),true);
 assert.equal(await upgrade.getAttribute('aria-describedby'),null);
 await act(upgrade);
 assert(await p.evaluate(()=>!!civicCore()&&!complete(civicCore())));
 assert.deepEqual(errors,[]);
});
for(const mobile of [false,true])test('Optional family recognizes a naturally arriving resident and normal pairing without changing story '+(mobile?'on phone':'on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const act=h=>mobile?h.tap():h.click();
 await chapterOneComplete(p);
 await p.evaluate(()=>{
  S.workers.splice(1);
  const adult=S.workers[0],a=S.buildings.find(b=>b.type==='house');
  a.level=2;adult.homeId=a.id;adult.joinedOn=0;
  S.buildings.push({id:S.seq++,type:'house',realm:'Overworld',hp:100,level:1,progress:1,x:4,z:3,rotation:0});
  S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  S.day=3;S.time=9;kingdomState().rank=1;S.progression.chapter=2;S.r.food=100;S.arrivalDue=calendarNow()-.01;renderUI();
 });
 const play=()=>p.locator('button[data-speed="1"]:visible').first().press('Enter');
 const pause=()=>p.locator('button[data-speed="0"]:visible').first().press('Enter');
 await play();
 await p.waitForFunction(()=>!!S.incoming,null,{timeout:22000});
 await p.waitForFunction(()=>adults().length===2&&!S.incoming,null,{timeout:35000});
 await pause();
 const read=()=>p.evaluate(()=>{
  const a=S.workers[0],b=S.workers[1];
  return {adults:adults().length,children:S.workers.filter(isChild).length,rank:kingdomState().rank,quest:activeQuest()?.id,known:!!S.progression.journal?.villagePractice_startFamily,a:{id:a.id,home:a.homeId,partner:a.partnerId},b:{id:b.id,home:b.homeId,partner:b.partnerId,distance:b.walkDistance||0}};
 });
 const before=await read();assert.ok(before.b.distance>=4);assert.notEqual(before.a.home,before.b.home);assert.equal(before.known,false);
 const openOptional=async()=>{await journal(p);await act(p.getByRole('button',{name:'Optional village quests',exact:true}));await act(p.getByRole('button',{name:/^Start a Family ·/}));};
 await openOptional();
 assert.match(await p.locator('#modal').innerText(),/Children are not needed to finish this quest/);
 await act(p.getByRole('button',{name:'Locate cottage',exact:true}));
 // Advance a disposable save's calendar, not the pairing routine or relationship fields.
 await p.evaluate(()=>{
  if(S.workers[0].gender===S.workers[1].gender)S.workers[0].gender=S.workers[1].gender==='female'?'male':'female';
  S.day+=1;S.time=Math.min(18,S.time+1);closeModal();renderUI();
 });
 await play();
 await p.waitForFunction(()=>S.workers[0].partnerId===S.workers[1].id&&S.workers[1].partnerId===S.workers[0].id,null,{timeout:15000});
 await pause();
 const after=await read();assert.equal(after.a.home,after.b.home);assert.equal(after.children,0);assert.equal(after.known,true);assert.equal(after.rank,before.rank);assert.equal(after.quest,before.quest);
 if(mobile)await p.evaluate(()=>window.gameHUD.dismiss());
 await openOptional();assert.match(await p.locator('#modal').innerText(),/Completed/);
 await p.evaluate(()=>saveGame(true));await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>renderer?.name&&S.workers[0]?.partnerId);
 assert.equal((await read()).known,true);assert.deepEqual(errors,[]);
});

test('Legacy real parent and child sharing a cottage count, unrelated housemates do not',async t=>{
 const {p,errors}=await launch(t);
 await chapterOneComplete(p);
 await p.evaluate(()=>{
   S.workers.splice(2);
   const h=S.buildings.find(v=>v.type==='house');h.level=3;
   S.workers.forEach(w=>{w.homeId=h.id;w.partnerId=null;w.parents=[];w.children=[]});
   const [a,b]=S.workers;
   b.ageStage='child';b.bornOn=calendarNow();b.parents=[];
   S.day=3;S.time=9;S.progression.chapter=1;saveGame(true);renderUI();
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>renderer?.name&&S.workers.length===2);
 assert.equal(await p.evaluate(()=>startFamilyDone()),false);
 // Install a compatible pre-feature household record, without a completion flag.
 await p.evaluate(()=>{
   const [a,b]=S.workers; a.children=[b.id];b.parents=[a.id];b.bornOn=calendarNow();
   delete S.progression.journal.villagePractice_startFamily;saveGame(true);
 });
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>renderer?.name&&S.workers.length===2);
 await journal(p);
 await p.getByRole('button',{name:'Optional village quests',exact:true}).click();
 await p.getByRole('button',{name:'Start a Family · Complete',exact:true}).click();
 assert.match(await p.locator('#modal').innerText(),/Completed/);
 assert.deepEqual(errors,[]);
});
test('Delegation copy follows the appointed role on desktop and touch',async t=>{
 for(const mobile of [false,true]){
  const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
  const hall=async()=>{
   await act(p.getByRole('button',{name:'Build',exact:true}));
   await act(p.locator('button.build-shortcut').filter({hasText:/Town Hall/}));
  };
  await p.evaluate(()=>{
   S.progression.tutorialDismissed=true;
   S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
   S.workers.push(newWorker(1));kingdomState().rank=1;renderUI();
  });
  await hall();
  await act(p.getByRole('button',{name:'Appoint an Adviser',exact:true}));
  await p.getByText('Appoint a villager to help with everyday work.',{exact:false}).waitFor();
  assert.match(await p.locator('.gov-metrics').innerText(),/Available policies enabled\s+0 of 8/);
  await act(p.getByRole('button',{name:'Appoint',exact:true}));
  const id=await p.evaluate(()=>electedMayor()?.id);
  assert(Number.isFinite(id));
  await act(p.getByRole('button',{name:'Close window',exact:true}));
  for(const [rank,role,available,second] of [[1,'Adviser',8,false],[2,'Deputy Mayor',8,false],[3,'Deputy Mayor',8,false],[3,'Deputy Mayor',17,true],[4,'Capital Mayor',17,false]]){
   await p.evaluate(([rank,second])=>{
    kingdomState().rank=rank;
    const remote=regionalWorld().factions[0];remote.status=second?'annexed':'neutral';remote.loyalty=100;
    S.elapsed+=11; // Reset only the existing eligibility cache.
    S.governance.policies.relocation=true; // Stray legacy bit must not inflate any count.
    renderUI();
   },[rank,second]);
   await hall();
   await act(p.getByRole('button',{name:role+' & policies',exact:true}));
   assert.match(await p.locator('.gov-profile').innerText(),new RegExp(role+' · '));
   await p.getByText('Delegation',{exact:true}).waitFor();
   await p.getByRole('button',{name:'Daily management',exact:true}).waitFor();
   const text=await p.locator('.gov-content').innerText();
   assert(text.includes('You lead the settlement.'));
   assert(text.includes('your '+role.toLowerCase()+' handles'));
   assert.doesNotMatch(text,/Mayor authority|Village mayor|Your mayor manages|of 23/i);
   // Both backup management and unsolicited street proposals start off.
   assert.match(text,new RegExp('Available policies enabled\\s+'+(available-2)+' of '+available));
   assert.equal(await p.getByRole('button',{name:'Local steward',exact:true}).count(),available===17?1:0);
   await act(p.getByRole('button',{name:'Policies',exact:true}));
   await p.getByText('Choose which tasks your '+role.toLowerCase()+' may handle.',{exact:false}).waitFor();
   assert.equal(await p.getByRole('switch').count(),available);
   assert.equal(await p.getByRole('switch',{name:'Manage backup professions'}).getAttribute('aria-checked'),'false');
   assert.equal(await p.getByRole('switch',{name:'Suggest new streets'}).getAttribute('aria-checked'),'false');
   assert.equal(await p.locator('.gov-group h3 span').evaluateAll(nodes=>nodes.reduce((n,e)=>n+Number(e.textContent.split('/')[1]),0)),available);
   assert.equal(await p.getByRole('switch',{name:'Reorganise existing buildings'}).count(),0);
   await act(p.getByRole('button',{name:'Planning',exact:true}));
   await p.getByText('Choose the spacing for new buildings planned by the town.',{exact:false}).waitFor();
   await act(p.getByRole('button',{name:'Requests',exact:true}));
   await p.getByText(/Resident requests · \d+ groups/).waitFor();
   await act(p.getByRole('button',{name:'Activity',exact:true}));
   await act(p.getByRole('button',{name:'Delegation logs',exact:true}));
   assert.match(await p.locator('#dialog select option:checked').innerText(),/^Delegation$/);
   assert.equal(await p.locator('#dialog select').inputValue(),'mayor');
   await act(p.getByRole('button',{name:'Close window',exact:true}));
   // Reset selected tab through the existing handler; use Town Hall again next rank.
   await p.evaluate(()=>{window.setMayorTab('overview');closeModal()});
   assert.deepEqual(await p.evaluate(()=>[electedMayor()?.id,electedMayor()?.role,governance().preset]),[id,'Mayor','normal']);
  }
  assert.deepEqual(errors,[]);
 }
});

test('configured advisers keep their existing switches while an already-enabled lesson is credited',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.progression.chapter=1;kingdomState().rank=1;
  S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  S.workers.push(newWorker(1));
  S.governance={mayorId:1,preset:'custom',policies:{roles:false,backups:true,paths:false,paving:false},actions:[]};
  renderUI();window.openGovernance();$('mayorCandidate').value='2';window.electMayor();
  const policy={...governance().policies},learned=assistantBackupDone(),adviser=electedMayor()?.id;
  kingdomState().rank=4;S.elapsed+=11;renderUI();
  return {adviser,policy,learned,expanded:{...governance().policies},preset:governance().preset,streetEligible:mayorPolicyKeys().includes('streetProposals'),streetEnabled:!!governance().policies.streetProposals};
 });
 const custom={roles:false,backups:true,paths:false,paving:false};
 assert.deepEqual(result,{adviser:2,policy:custom,learned:true,expanded:custom,preset:'custom',streetEligible:true,streetEnabled:false});
 assert.deepEqual(errors,[]);
});
