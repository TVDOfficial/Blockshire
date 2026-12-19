'use strict';
const {test,before,after}=require('node:test'), A=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..')), save0=require('./fixtures/town-hall-supplies.json');
const MIME={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html',m=MIME[f.split('.').at(-1)];
  if(!m||!/^[\w.-]+$/.test(f))return res.writeHead(404).end();
  try{const b=fs.readFileSync(path.join(app,f));res.writeHead(200,{'Content-Type':m,'Cache-Control':'no-store'}).end(b)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function boot(t,touch,configure=()=>{},phoneWidth=390){
 const ctx=await browser.newContext({viewport:touch?{width:phoneWidth,height:844}:{width:1280,height:800},isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
 t.after(()=>ctx.close());
 const save=structuredClone(save0),base=save.workers[0];
 const person=(id,name,role,extra={})=>({...structuredClone(base),id,name,role,primaryRole:role,homeId:90,ageStage:'adult',phase:'seek',waitReason:null,clearOrder:null,manualOrder:null,autoBuild:false,backupActive:false,sleepState:null,...extra});
 save.buildings.push({id:90,type:'house',x:4.5,z:-2.5,realm:'Overworld',hp:100,progress:1,level:3});
 save.workers=[person(81,'New settler','Forager',{backupRole:'Builder',mayorBackup:false}),person(82,'Resting miner','Miner',{sleepState:'indoors'}),person(83,'Child resident','Idle',{ageStage:'child',bornOn:save.day}),person(84,'Temporary builder','Builder',{autoBuild:true,previous:'Woodcutter'})];
 save.events=[];save.incoming=null;save.offlineEligible=false;save.progression.tutorialDismissed=true;save.seq=99;configure(save);
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(f=>{const k='blockshire-save-v2';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(f));localStorage.setItem(k+'-graphics','{"preset":"Low"}');},save);
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/?cpu=1&offline=1');
 await p.locator('#loading.hidden').waitFor({state:'attached'});await p.evaluate(()=>{speed=0;closeModal();S.time=23;S.workers.find(w=>w.id===82).sleepState='indoors';renderUI()});
 return {p,errors};
}

for(const touch of [false,true])test((touch?'Phone':'Desktop')+' exposes backup, keeps Mayor permission and atomically swaps roles',async t=>{
 const {p,errors}=await boot(t,touch),act=e=>touch?e.tap():e.click();
 await act(p.locator('#mobileNav [data-mobile-tab=people]'));
 await act(p.locator('[data-person="81"] .worker-name'));
 const control=()=>p.locator('#selection .backup-profession');
 const state=()=>p.evaluate(()=>{const w=S.workers.find(w=>w.id===81);return [w.role,w.primaryRole,w.backupRole,w.mayorBackup]});
 A.deepEqual(await state(),['Forager','Forager','Builder',false]);
 A.equal(await control().isVisible(),true);
 A.match(await p.locator('.worker-overview-jobs').innerText(),/Main Role\s+Forager/);
 const sel=p.locator('#selection'), roles=sel.locator('#inspectorJob');
 const name='Allow '+await p.evaluate(()=>deputyTitle().toLowerCase())+' to manage backup';
 A.match(await control().innerText(),/Backup Role\s+Builder/);
 A.equal(await control().getByRole('checkbox',{name}).isChecked(),false);
 await act(control().getByRole('checkbox',{name}));A.equal(await control().getByRole('checkbox',{name}).isChecked(),true);
 await act(control().getByRole('checkbox',{name}));A.equal(await control().getByRole('checkbox',{name}).isChecked(),false);
 await act(control().getByRole('button',{name:/Change backup/}));
 A.equal(await sel.locator('[data-job-control=backup]').getAttribute('aria-pressed'),'true');
 await act(sel.getByRole('button',{name:'Details',exact:true}));
 await act(p.locator('.worker-overview-jobs button'));
 A.equal(await sel.locator('[data-job-control=main]').getAttribute('aria-pressed'),'true');
 await act(p.locator('#inspectorJob [data-profession=Builder]'));
 A.deepEqual(await state(),['Builder','Builder','Forager',false]);
 A.match(await control().innerText(),/Selected: Forager/);
 await p.evaluate(()=>{assign(81,'Smith');setBackupRole(81,'Smith')});
 A.deepEqual(await state(),['Builder','Builder','Forager',false]);
 A.match(await control().innerText(),/Selected: Forager/);
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 A.deepEqual(await state(),['Builder','Builder','Forager',false]);A.deepEqual(errors,[]);
});
test('a temporary cargo delivery preserves the current plan until a valid swap can commit',async t=>{
 const {p}=await boot(t,false);
 const v=await p.evaluate(()=>{
  const w=S.workers.find(w=>w.id===81);w.role='Miner';w.clearOrder={previous:'Forager',cleared:1};w.carry={stone:1};
  assign(81,'Builder');
  const queued=[w.role,w.primaryRole,w.backupRole,w.clearOrder?.requestedProfession,w.carry?.stone];
  w.carry=null;finishVillageClear(w,true);
  return {queued,after:[w.role,w.primaryRole,w.backupRole,w.clearOrder]};
 });
 A.deepEqual(v.queued,['Miner','Forager','Builder','Builder',1]);
 A.deepEqual(v.after,['Builder','Builder','Forager',undefined]);
});
test('promoting a currently active backup swaps with the assigned primary, not the temporary activity',async t=>{
 const {p}=await boot(t,false);
 const result=await p.evaluate(()=>{
  const w=S.workers.find(w=>w.id===81);w.role='Builder';w.backupActive=true;
  assign(81,'Builder');
  return [w.role,w.primaryRole,w.backupRole,!!w.backupActive];
 });
 A.deepEqual(result,['Builder','Builder','Forager',false]);
});

function addGuardPosts(save){
 save.buildings.push({id:91,type:'barracks',x:6,z:4,realm:'Overworld',hp:100,progress:1,level:1,rotation:0});
 save.buildings.push({id:92,type:'tower',x:-5,z:4,realm:'Overworld',hp:100,progress:1,level:1,rotation:0});
}

for(const touch of [false,true])test((touch?'Phone':'Desktop')+' Guard stays a dedicated primary assignment; ordinary civilian and Archer backups remain',async t=>{
 const {p,errors}=await boot(t,touch,addGuardPosts),act=e=>touch?e.tap():e.click();
 const read=()=>p.evaluate(()=>{const w=S.workers.find(w=>w.id===81);return [w.role,w.primaryRole,w.backupRole||null]});
 await act(p.locator('#mobileNav [data-mobile-tab=people]'));
 await act(p.locator('[data-person="81"] .worker-name'));
 const sel=p.locator('#selection'),backup=sel.locator('[data-job-control=backup]');
 await act(p.locator('.worker-overview-jobs button'));
 await act(backup);
 const filter=sel.getByRole('textbox',{name:'Search professions'});
 await filter.fill('Guard');
 A.equal(await sel.locator('#inspectorJob [data-profession=Guard]').count(),0);
 await filter.fill('Archer');
 A.equal(await sel.locator('#inspectorJob [data-profession=Archer]').isEnabled(),true);
 await act(sel.locator('[data-job-control=main]'));
 await filter.fill('Guard');
 await act(p.locator('#inspectorJob [data-profession=Guard]'));
 A.deepEqual(await read(),['Guard','Guard',null]);
 A.equal(await backup.count(),0);
 A.equal(await sel.getByRole('button',{name:'Clear village',exact:true}).count(),0);
 A.deepEqual(await p.evaluate(()=>{
  const w=S.workers.find(w=>w.id===81);setBackupRole(w.id,'Forager');
  return [switchBackup(w,'Builder'),startVillageClear(w.id),w.backupRole||null];
 }),[false,false,null]);
 await filter.fill('Forager');
 let roles=p.locator('#inspectorJob [data-profession=Forager]');
 if(touch&&!await roles.isVisible())await act(p.locator('.worker-overview-jobs button'));
 await act(roles);
 A.deepEqual(await read(),['Forager','Forager',null]);
 await act(backup);await filter.fill('Guard');
 A.equal(await sel.locator('#inspectorJob [data-profession=Guard]').count(),0);
 A.deepEqual(errors,[]);
});

test('Legacy reciprocal Guard plans normalize at load without losing cargo, sleep, health or other backups',async t=>{
 const {p,errors}=await boot(t,false,save=>{
  addGuardPosts(save);
  const [a,b,,d]=save.workers;
  Object.assign(a,{role:'Builder',primaryRole:'Guard',backupRole:'Builder',backupActive:true,primaryWorkplaceId:91,buildSite:90,priorityBuildId:90,carry:{wood:3},hp:71,sleepState:null});
  Object.assign(b,{role:'Guard',primaryRole:'Forager',backupRole:'Guard',backupActive:true,workplaceId:91,carry:{food:2},hp:82,sleepState:'indoors'});
  Object.assign(d,{role:'Builder',primaryRole:'Builder',backupRole:'Woodcutter',autoBuild:false,previous:null});
 });
 const state=await p.evaluate(()=>S.workers.filter(w=>[81,82,84].includes(w.id)).map(w=>[w.id,w.role,w.primaryRole,w.backupRole??null,!!w.backupActive,w.carry,w.hp,w.sleepState??null,w.buildSite??null,w.priorityBuildId??null]));
 A.deepEqual(state[0],[81,'Guard','Guard',null,false,{wood:3},71,null,null,null]);
 A.deepEqual(state[1],[82,'Forager','Forager',null,false,{food:2},82,'indoors',null,null]);
 A.deepEqual(state[2].slice(0,5),[84,'Builder','Builder','Woodcutter',false]);
 A.deepEqual(errors,[]);
});

for(const touch of [false,true])test((touch?'Phone':'Desktop')+' shows a two-column ordered job grid and persists both assignments',async t=>{
 const {p,errors}=await boot(t,touch,save=>{
  for(const [i,type] of ['farm','fishdock','pen','forge','market','windmill','bakery','sawmill','smelter','library'].entries())
   save.buildings.push({id:100+i,type,x:9+i,z:5,realm:'Overworld',hp:100,level:1,progress:1});
 });
 const act=l=>touch?l.tap():l.click(), panel=p.locator('#selection .job-picker'), roles=panel.locator('[data-profession]');
 const open=async()=>{
  await act(p.locator('#mobileNav [data-mobile-tab=people]'));
  await act(p.locator('[data-person="81"] .worker-name'));
  A.equal(await panel.count(),0);
  A.match(await p.locator('#selection .compact-activity').innerText(),/CURRENT ACTIVITY/);
  const padding=await p.locator('#selection .worker-inspector').evaluate(n=>getComputedStyle(n).paddingInlineStart);
  A.ok(parseInt(padding,10)>=8);
  await act(p.locator('#selection').getByRole('button',{name:/Change role/}));
  A.equal(await panel.count(),1);
 };

 await p.evaluate(()=>localStorage.setItem('blockshire-job-favorites',JSON.stringify(['Smith','Guard'])));
 await open();
 const first=['Woodcutter','Miner','Forager','Builder','Farmer','Guard','Scout','Hauler'];
 const names=()=>roles.evaluateAll(nodes=>nodes.map(n=>n.dataset.profession));
 A.deepEqual(await names(),first);
 A.equal(await panel.locator('.job-favorite').count(),0);
 const layout=await roles.evaluateAll(nodes=>nodes.map(n=>{const q=n.getBoundingClientRect();return {x:Math.round(q.x),y:Math.round(q.y),w:q.width,h:q.height}}));
 A.equal(new Set(layout.map(r=>r.x)).size,2);A.equal(new Set(layout.map(r=>r.y)).size,4);
 A.ok(layout.every(r=>r.w>=44&&r.h>=44));
 const next=panel.getByRole('button',{name:'Next page'}),previous=panel.getByRole('button',{name:'Previous page'});
 await act(next);A.match(await panel.getByRole('status').innerText(),/Page 2 of 4/);
 while(await next.isEnabled())await act(next);
 A.equal((await names()).at(-1),'Idle');A.ok(await previous.isEnabled());
 const query=panel.getByRole('textbox',{name:'Search professions'});
 await query.fill('nonexistent-job-xyz');A.match(await panel.locator('#inspectorJob').innerText(),/No professions match/);
 await query.fill('Smith');A.deepEqual(await names(),['Smith']);await act(roles.first());
 await act(panel.getByRole('button',{name:'Backup',exact:true}));
 while(await next.isEnabled())await act(next);
 A.equal((await names()).at(-1),'');
 await query.fill('Seller');await act(roles.first());
 const read=()=>p.evaluate(()=>{const w=S.workers.find(w=>w.id===81);return [w.role,w.primaryRole,w.backupRole]});
 A.deepEqual(await read(),['Smith','Smith','Market Seller']);
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 A.deepEqual(await read(),['Smith','Smith','Market Seller']);
 await open();A.deepEqual(await names(),first);A.equal(await panel.locator('.job-favorite').count(),0);
 await act(p.locator('#selection').getByRole('button',{name:'Details',exact:true}));A.equal(await panel.count(),0);
 A.deepEqual(errors,[]);
});

for(const touch of [false,true])test((touch?'320px phone':'Desktop')+' shows live in-realm counts in main and backup profession pickers',{timeout:100000},async t=>{
 const {p,errors}=await boot(t,touch,save=>{
  save.buildings=save.buildings.filter(b=>b.type!=='farm');
  save.buildings.push({id:190,type:'farm',x:9,z:5,realm:'Overworld',hp:100,level:1,progress:1});
  const base=save.workers[0];
  save.workers[3]={...base,id:84,name:'Active backup',role:'Woodcutter',primaryRole:'Woodcutter',backupRole:'Farmer'};
  save.workers.push({...base,id:85,name:'No main job',role:'Idle',primaryRole:'Idle',backupRole:null});
  save.workers.push({...base,id:86,name:'Faraway Forager',realm:'Nether'});
 },320);
 const act=l=>touch?l.tap():l.click(),panel=p.locator('#selection .job-picker'),query=panel.getByRole('textbox',{name:'Search professions'});
 const count=r=>panel.locator('[data-role-count="'+r+'"]').innerText();
 await act(p.locator('#mobileNav [data-mobile-tab=people]'));
 await act(p.locator('[data-person="81"] .people-profession'));
 const visible=panel.locator('[data-profession]');A.equal(await panel.locator('[data-role-count]').count(),await visible.count());
 await query.fill('No role');A.equal(await count('Idle'),'1 unassigned');
 await query.fill('Forager');A.equal(await count('Forager'),'1 assigned');
 await query.fill('Farmer');A.equal(await count('Farmer'),'0/2 slots');
 const button=panel.locator('button[data-profession=Farmer]'),bounds=await button.boundingBox();
 A.ok(bounds&&bounds.width>=44&&bounds.height>=42);
 await act(button);A.equal(await count('Farmer'),'1/2 slots');
 await act(panel.getByRole('button',{name:'Backup',exact:true}));
 await query.fill('Woodcutter');A.equal(await count('Woodcutter'),'1 assigned');
 await act(panel.locator('button[data-profession=Woodcutter]'));
 A.equal(await p.evaluate(()=>S.workers.find(w=>w.id===81).backupRole),'Woodcutter');
 A.equal(await count('Woodcutter'),'1 assigned'); // Standby does not add another worker.
 await act(panel.getByRole('button',{name:'Main',exact:true}));
 await query.fill('Farmer');
 await p.evaluate(()=>{
  const w=S.workers.find(w=>w.id===84);
  if(!switchBackup(w,'Farmer'))throw Error('Backup should cover an open farm slot');
  renderSelection();
 });
 A.equal(await count('Farmer'),'2/2 slots · 1 backup covering');
 A.equal(await query.evaluate(n=>n===document.activeElement),true);
 await query.fill('Woodcutter');A.equal(await count('Woodcutter'),'1 assigned');
 await query.fill('Smith');A.equal(await count('Smith'),'0/0 slots');
 A.deepEqual(errors,[]);
});

test('Details keeps the exact backup site next to the saved role during temporary activity',async t=>{
 const {p,errors}=await boot(t,false,save=>{
  save.buildings.push({id:118,type:'well',x:4,z:5,realm:'Overworld',hp:100,progress:1,level:1});
  Object.assign(save.workers[0],{role:'Woodcutter',primaryRole:'Woodcutter',backupRole:'Firefighter',backupSiteId:118});
 });
 await p.evaluate(()=>{const w=S.workers.find(q=>q.id===81);w.role='Miner';w.clearOrder={previous:'Woodcutter',cleared:1};w.carry={stone:1};inspectWorker(w.id);});
 const pane=p.locator('#selection');
 A.match(await pane.locator('.worker-overview-jobs').innerText(),/Main Role\s+Woodcutter/);
 A.match(await pane.locator('.worker-backup-row button').innerText(),/Backup Role\s+Firefighter.*Well #118/);
 A.match(await pane.locator('.worker-temporary-duty').innerText(),/Working as Miner/);
 A.deepEqual(errors,[]);
});

for(const touch of [false,true])test((touch?'Phone':'Desktop')+' opt-in reserve Guard fills a vacancy, keeps main work and does not change dedicated watch',{timeout:55000},async t=>{
 const {p,errors}=await boot(t,touch,addGuardPosts),act=l=>touch?l.tap():l.click(),sel=p.locator('#selection');
 await p.evaluate(()=>{
  const barracks=S.buildings.find(b=>b.id===91),a=S.workers.find(w=>w.id===81),d=S.workers.find(w=>w.id===82),
    extra=S.workers.find(w=>w.id===84),spot=buildingEntrance(barracks,.8);
  S.time=13;S.elapsed+=100;S.storageMaterialLimits={food:8};S.r.food=8;
  Object.assign(a,spot,{carry:null,phase:'seek',backupRole:null,sleepState:null,playerProfession:true,mayorBackup:false});
  Object.assign(d,spot,{role:'Guard',primaryRole:'Guard',workplaceId:barracks.id,backupRole:null,sleepState:null,carry:null});
  Object.assign(extra,spot,{role:'Woodcutter',primaryRole:'Woodcutter',autoBuild:false,sleepState:null,carry:null});
  navRevision++;guardRosterCache.clear();inspectWorker(a.id)
 });
 const flag=sel.getByRole('checkbox',{name:'Allow reserve defence'});
 A.equal(await flag.isChecked(),false);await act(flag);A.equal(await flag.isChecked(),true);
 await act(sel.getByRole('button',{name:/Choose backup/}));
 await sel.getByRole('textbox',{name:'Search professions'}).fill('Guard');
 await act(sel.locator('#inspectorJob [data-profession=Guard]'));
 const proof=await p.evaluate(()=>{
  const a=S.workers.find(w=>w.id===81),d=S.workers.find(w=>w.id===82),extra=S.workers.find(w=>w.id===84);
  const before=guardShift(d);a.carry={food:2};a.phase='return';backupProfessionTick(a);
  const carrying=[a.role,a.carry.food];
  a.carry=null;a.phase='seek';setBackupRole(extra.id,'Guard');
  for(let i=0;i<8;i++){S.elapsed+=2.05;backupProfessionTick(a)}
  const service=[a.role,a.primaryRole,a.workplaceId,a.reserveDefenceDuty,a.playerProfession,a.mayorBackup];
  const after=guardShift(d),rated=jobStaff('Guard').length,none=extra.backupRole??null;
  const initialAction=defenderShiftLabel(a);
  // A newly feasible main job doesn't take a reserve away from an active raid.
  S.storageMaterialLimits.food=100;
  const ready=professionReady;professionReady=(w,role)=>role==='Forager'||ready(w,role);
  S.events.push({id:999,realm:R(),hp:20,x:a.x,z:a.z+.5,kind:'raider'});
  S.elapsed+=8;backupProfessionTick(a);const stayed=a.role==='Guard';
  S.events=[];for(let i=0;i<5;i++){S.elapsed+=2.2;backupProfessionTick(a)}
  professionReady=ready;
  return {before,after,carrying,service,rated,none,initialAction,stayed,returned:[a.role,a.primaryRole,a.workplaceId,a.backupRole,!!a.backupActive,!!a.reserveDefenceDuty]};
 });
 A.deepEqual(proof.before,proof.after);
 A.deepEqual(proof.carrying,['Forager',2]);A.deepEqual(proof.service,['Guard','Forager',91,true,true,false]);
 A.equal(proof.rated,2);A.equal(proof.none,'Builder');
 A.equal(proof.initialAction,'Reserve guard · daytime support');A.equal(proof.stayed,true);
 A.deepEqual(proof.returned,['Forager','Forager',null,'Guard',false,false]);
 A.deepEqual(errors,[]);
});
test('Opted-in Archer fills only a rated empty post with ammo and releases it after opt out',{timeout:55000},async t=>{
 const {p,errors}=await boot(t,false,addGuardPosts);
 const state=await p.evaluate(()=>{
  const t=S.buildings.find(b=>b.id===92),a=S.workers.find(w=>w.id===81),b=S.workers.find(w=>w.id===82);
  S.buildings=S.buildings.filter(q=>q===t||!['tower','ballista'].includes(q.type));
  let spot=null;
  for(let x=-7;x<=7&&!spot;x++)for(let z=-7;z<=7&&!spot;z++){
   if(dist2({x,z},townPosition())<4)continue;
   Object.assign(t,{x,z});navRevision++;
   const p=buildingEntrance(t,.8);if(walkable(p.x,p.z)&&!wet(x,z))spot=p;
  }
  if(!spot)throw Error('Fixture needs reachable tower ground');
  S.time=13;S.elapsed+=150;S.storageMaterialLimits={food:0};S.r.arrows=0;
  for(const w of [a,b])Object.assign(w,spot,{role:'Forager',primaryRole:'Forager',carry:null,phase:'seek',backupRole:'Archer',backupSiteId:t.id,reserveDefenceApproved:true,sleepState:null,backupCheck:0,backupNext:0,backupBlockedSince:undefined,target:null});
  for(let i=0;i<5;i++){S.elapsed+=2.2;backupProfessionTick(a)}
  const unarmed=a.role;
  S.r.arrows=6;for(let i=0;i<6;i++){S.elapsed+=2.2;backupProfessionTick(a);backupProfessionTick(b)}
  const posts=[a.role,b.role,jobStaff('Archer').length,archerShift(a),a.workplaceId];
  setReserveDefencePermission(a.id,false);S.elapsed+=2.2;backupProfessionTick(a);
  return {unarmed,posts,released:[a.role,a.primaryRole,a.backupRole,a.reserveDefenceDuty??false]};
 });
 A.deepEqual(state,{unarmed:'Forager',posts:['Archer','Forager',1,'Day',92],released:['Forager','Forager','Archer',false]});A.deepEqual(errors,[]);
});

test('Approved reserve Builder finishes bridge handoff and evacuation before leaving construction',{timeout:50000},async t=>{
 const {p,errors}=await boot(t,false,addGuardPosts);
 const states=await p.evaluate(()=>{
  const w=S.workers.find(w=>w.id===81),post=S.buildings.find(b=>b.id===91),origin=buildingEntrance(post,.8);
  S.time=13;S.elapsed+=50;
  Object.assign(w,origin,{role:'Builder',primaryRole:'Builder',backupRole:'Guard',reserveDefenceApproved:true,
   backupSiteId:post.id,backupCheck:0,backupNext:0,backupBlockedSince:S.elapsed-20,carry:null,phase:'seek',sleepState:null});
  S.buildings=S.buildings.filter(b=>complete(b));navRevision++;
  const route=[{x:w.x,z:w.z+.5}];
  w.route=route;
  bridgeHandoffs.set(w,{tile:{id:450,type:'cobblebridge',x:w.x,z:w.z,realm:R()},until:S.elapsed+2});
  backupProfessionTick(w);
  const handoff=[w.role,w.route===route];
  S.elapsed+=3;
  builderBridgeStandbys.set(w,{world:S,realm:R(),rev:navRevision,point:{x:w.x+.8,z:w.z}});
  backupProfessionTick(w);
  const evacuating=[w.role,w.route===route];
  builderBridgeStandbys.get(w).point=origin;
  S.elapsed+=2.5;backupProfessionTick(w);
  return {handoff,evacuating,clear:[w.role,w.primaryRole,w.reserveDefenceDuty,w.workplaceId]};
 });
 A.deepEqual(states,{handoff:['Builder',true],evacuating:['Builder',true],clear:['Guard','Builder',true,91]});A.deepEqual(errors,[]);
});
