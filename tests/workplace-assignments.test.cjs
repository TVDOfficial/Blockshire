'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
const gpu=process.env.BRIDGE_GPU||'';
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking',...(gpu?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-gpu'])]});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:640}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>{
  const url=r.request().url();
  if(gpu==='three'&&url==='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js')return r.fulfill({path:process.env.THREE_BUNDLE,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
  return new URL(url).origin===origin?r.continue():r.abort()
 });
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+(gpu==='three'?'/?graphics=1':gpu==='native'?'/?native=1&offline=1':'/?cpu=1&offline=1'),{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 if(gpu)assert.equal(await p.evaluate(()=>renderer.name),gpu==='native'?'WebGL2 offline':'Three.js'); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}
for(const touch of [false,true])test((touch?'Touch':'Desktop')+' exact workplace main and backup assignments persist and respect live vacancies', {timeout:120000},async t=>{
 const {p,errors}=await launch(t,touch),act=l=>touch?l.tap():l.click();
 const data=await p.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.progression.tutorialDismissed=true;S.r.wood=115;S.r.ore=40;S.r.gear=0;S.r.arrows=0;
  S.storageMaterialLimits={wood:0};baseNodes(R()).splice(0);delete S.progression.tutorialStone;
  const site=(id,type,x,z)=>({id,type,x,z,realm:R(),level:1,progress:1,hp:100,rotation:0});
  S.buildings=[...S.buildings,site(901,'market',5,-3),site(902,'market',-5,-3),site(903,'forge',5,3),site(904,'forge',-5,3)];navRevision++;
  const roles=['Idle','Woodcutter','Idle','Woodcutter','Forager','Idle'];
  const people=roles.map((role,i)=>Object.assign(newWorker(600+i),{...townLocal(0,2.6),id:600+i,name:['Mateo','Bea','Cal','Dusty','Ellis','Fay'][i],realm:R(),hp:100,role,primaryRole:role}));
  people[4].carry={food:3};people[4].phase='return';
  people[5].regionalDuty='scout';
  Object.assign(people[0],{x:5,z:1});Object.assign(people[2],{x:5,z:0});
  S.workers=people;selectBuilding(902);
  return {mainMarket:people[0].id,backupMarket:people[1].id,mainSmith:people[2].id,backupSmith:people[3].id,delivery:people[4].id,away:people[5].id};
 });
 const open=()=>act(p.locator('#selection').getByRole('button',{name:'Assign worker',exact:true}));
 const select=p.getByLabel('Choose villager',{exact:true});
 const choose=async id=>{
  await select.selectOption(String(id));
 };
 const current=p.locator('#dialog');
 const submit=mode=>act(current.getByRole('button',{name:'Assign '+mode,exact:true}));
 await open();
 await current.getByRole('heading',{name:'Assign worker to Market',exact:true}).waitFor();
 assert.match(await select.locator('option[value="'+data.delivery+'"]:enabled').textContent(),/Can queue: finishing a delivery/);
 assert.match(await select.locator('option[value="'+data.away+'"]:enabled').textContent(),/Can queue: away on a trip/);
 await choose(data.mainMarket);await submit('main');
 await p.locator('#selection').getByText('Mateo',{exact:true}).waitFor();
 await open();assert.equal(await current.getByRole('button',{name:'Assign main',exact:true}).isEnabled(),true);assert.match(await current.innerText(),/slots are occupied here/);
 await act(current.getByRole('button',{name:'Backup profession',exact:true}));
 await choose(data.backupMarket);await submit('backup');
 await p.locator('#selection').getByText(/Backup: Bea \(standby\)/).waitFor();
 await p.evaluate(()=>selectBuilding(904));
 await open();await current.getByRole('heading',{name:'Assign worker to Blacksmith',exact:true}).waitFor();
 await choose(data.mainSmith);await submit('main');
 await open();await act(current.getByRole('button',{name:'Backup profession',exact:true}));
 await choose(data.backupSmith);await submit('backup');
 const pre=await p.evaluate(()=>{
  const map=id=>S.workers.find(w=>w.id===id),a=map(600),b=map(601),c=map(602),d=map(603);
  const fullCannot=backupSite(b,'Market Seller')===null&&backupSite(d,'Smith')===null;
  const state=[a,b,c,d].map(w=>[w.role,w.workplaceId,w.backupRole,w.backupSiteId].map(q=>q??null));
  const market=S.buildings.find(q=>q.id===902),forge=S.buildings.find(q=>q.id===904);
  const slots=[workplaceStaff(market,'Market Seller').length,workplaceStaff(forge,'Smith').length];
  const primaryReadyBefore=[b.role,d.role];
  setRole(a,'Idle');setRole(c,'Idle');
  const marketSpot=townLocal(0,2.6);
  Object.assign(b,marketSpot);S.trader={...marketSpot,realm:R(),id:761,phase:'trading',saleGoldSpent:0};
  const initialGold=S.r.gold;
  const forgeDoor=buildingEntrance(forge,.8);Object.assign(d,forgeDoor);
  S.r.grain=wheatReserve()+12;
  for(const worker of [b,d]){worker.backupBlockedSince=S.elapsed-22;worker.backupCheck=0;worker.backupNext=0;workerTick(worker,.05)}
  const executed=[b.role,b.primaryRole,b.workplaceId,d.role,d.primaryRole,d.workplaceId];
  const didMarketWork=S.r.gold>initialGold;
  if(d.role==='Smith'){
   clearWorkerRoute(d);d.routeKey=routeKeyFor(buildingEntrance(forge,.7));d.route=[];Object.assign(d,buildingEntrance(forge,.7));d.timer=8;workerTick(d,.05);
  }
  const didSmithWork=S.r.gear>0;
  saveGame(true);
  return {fullCannot,state,slots,primaryReadyBefore,executed,didMarketWork,didSmithWork,smithStatus:{reason:d.waitReason,x:d.x,z:d.z,safe:walkable(d.x,d.z),timer:d.timer,gearRoom:storageIntakeFree('gear')}};
 });
 assert.deepEqual(pre.state,[['Market Seller',902,null,null],['Woodcutter',null,'Market Seller',902],['Smith',904,null,null],['Woodcutter',null,'Smith',904]]);
 assert.ok(pre.fullCannot);assert.deepEqual(pre.slots,[1,1]);assert.deepEqual(pre.primaryReadyBefore,['Woodcutter','Woodcutter']);
 assert.deepEqual(pre.executed,['Market Seller','Woodcutter',902,'Smith','Woodcutter',904]);assert.ok(pre.didMarketWork&&pre.didSmithWork,JSON.stringify(pre));
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 const after=await p.evaluate(()=>{speed=0;closeModal();return S.workers.filter(w=>[601,603].includes(w.id)).map(w=>[w.primaryRole,w.backupRole,w.backupSiteId,w.workplaceId])});
 assert.deepEqual(after,[['Woodcutter','Market Seller',902,902],['Woodcutter','Smith',904,904]]);
 await p.evaluate(()=>openWorkerProfession(601));
 const picker=p.locator('#selection');
 await act(picker.getByRole('button',{name:'Backup',exact:true}));
 await picker.getByRole('textbox',{name:'Search professions'}).fill('forager');
 await act(picker.locator('button[data-profession="Forager"]'));
 assert.deepEqual(await p.evaluate(()=>{const w=S.workers.find(w=>w.id===601);return [w.primaryRole,w.backupRole,w.backupSiteId??null]}),['Woodcutter','Forager',null]);
 assert.deepEqual(errors,[]);
});

for(const touch of [false,true])test((touch?'Touch':'Desktop')+' assigns Archer, Farm and unlocked Mine roles while keeping Guard main-only',{timeout:120000},async t=>{
 const {p,errors}=await launch(t,touch),act=l=>touch?l.tap():l.click();
 await p.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.progression.tutorialDismissed=true;
  const site=(id,type,x,z,level=1)=>({id,type,x,z,realm:R(),level,progress:1,hp:100,rotation:type==='mine'?1:0});
  const towers=[site(920,'tower',5,-5),site(921,'tower',-5,-5)],farm=site(922,'farm',5,5),barracks=site(923,'barracks',-5,5);
  const mines=[site(924,'mine',-8,-8),site(925,'mine',8,8,2)];
  S.buildings.push(...towers,farm,barracks,...mines);navRevision++;
  const worker=(id,role='Idle',extra={})=>Object.assign(newWorker(id),townLocal(0,2.6),{id,name:'Tester '+id,realm:R(),hp:100,role,primaryRole:role},extra);
  S.workers=[worker(620),worker(621,'Woodcutter'),worker(622),worker(623),worker(624),worker(625),
   worker(626,'Guard',{workplaceId:923}),worker(627,'Woodcutter',{carry:{wood:4},phase:'return'}),
   worker(628,'Idle',{regionalDuty:'scout'}),worker(629,'Idle',{realm:'Nether'})];
  selectBuilding(921);
 });
 const dialog=p.locator('#dialog'),selection=p.locator('#selection'),assign=()=>act(selection.getByRole('button',{name:'Assign worker',exact:true}));
 const byId=(id)=>p.evaluate(id=>selectBuilding(id),id);
 const choose=async(id,kind='main')=>{
  await dialog.getByLabel('Choose villager').selectOption(String(id));await act(dialog.getByRole('button',{name:'Assign '+kind,exact:true}));
 };
 const backup=()=>act(dialog.getByRole('button',{name:'Backup profession',exact:true}));
 await assign();await dialog.getByRole('heading',{name:'Assign worker to Archer Tower',exact:false}).waitFor();
 await choose(620);
 await assign();assert.equal(await dialog.getByRole('button',{name:'Assign main',exact:true}).isEnabled(),true);assert.match(await dialog.innerText(),/slots are occupied here/);
 await backup();await choose(621,'backup');
 await selection.getByText(/Backup: Tester 621 \(standby\)/).waitFor();
 await byId(922);await assign();await choose(622);
 await byId(923);await assign();
 assert.equal(await dialog.getByRole('button',{name:'Backup profession',exact:true}).count(),0);
 await dialog.getByText('Guard is a main profession only.').waitFor();
 await choose(623);
 await byId(924);await assign();
 assert.equal(await dialog.getByLabel('Workplace profession').count(),0);
 await dialog.getByText(/Changes their main profession to Miner/).waitFor();await choose(624);
 await byId(925);await assign();
 const roles=dialog.getByLabel('Workplace profession');
 assert.deepEqual(await roles.locator('option').evaluateAll(ns=>ns.map(n=>n.value)),['Miner','Hauler']);
 await roles.selectOption('Hauler');
 assert.equal(await roles.inputValue(),'Hauler');await choose(625);
 const state=await p.evaluate(()=>{
  const m=S.buildings.find(b=>b.id===925),farm=S.buildings.find(b=>b.id===922),tower=S.buildings.find(b=>b.id===921);
  const workers=S.workers.filter(w=>w.id<=626).map(w=>[w.role,w.workplaceId??null,w.backupRole??null,w.backupSiteId??null]);
  return {workers,farmer:assignedWorkplace(S.workers[2])===farm,hauler:assignedWorkplace(S.workers[5])===m,tower:assignedWorkplace(S.workers[0])===tower,rotation:m.rotation,cart:mineCart(m).state,cargo:S.workers[7].carry}
 });
 assert.deepEqual(state.workers,[['Archer',921,null,null],['Woodcutter',null,'Archer',921],['Farmer',922,null,null],['Guard',923,null,null],['Miner',924,null,null],['Hauler',925,null,null],['Guard',923,null,null]]);
 assert.equal(state.farmer&&state.hauler&&state.tower,true);assert.equal(state.rotation,1);assert.equal(state.cart,'underground');assert.deepEqual(state.cargo,{wood:4});
 assert.deepEqual(errors,[]);
});

for(const touch of [false,true])test((touch?'Touch':'Desktop')+' lists idle adults first and assigns at the exact Sawmill and Fishing Dock',{timeout:120000},async t=>{
 const {p,errors}=await launch(t,touch),act=l=>touch?l.tap():l.click();
 const audit=await p.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.progression.tutorialDismissed=true;
  const site=(id,type,x,z,level=1)=>({id,type,x,z,realm:R(),level,progress:1,hp:100,rotation:0});
  const saw=site(971,'sawmill',-5,-3),fish=site(972,'fishdock',-4,3);
  S.buildings.push(saw,fish,site(973,'sawmill',4,-3),site(974,'fishdock',4,3));navRevision++;
  const worker=(id,name,role,extra={})=>Object.assign(newWorker(id),{id,name,...townLocal(0,2.6),x:4,z:0,realm:R(),hp:100,role,primaryRole:role,phase:'seek'},extra);
  S.workers=[worker(601,'Experienced saw backup','Woodcutter'),worker(602,'Currently on expedition','Idle',{regionalDuty:'scout'}),worker(603,'Young villager','Idle',{ageStage:'child'}),worker(604,'Idle first adult','Idle'),worker(605,'Idle second adult','Idle'),worker(606,'Experienced fishing backup','Forager')];
  const types=[...new Set(Object.values(JOB_RULES).flatMap(rule=>rule.types))];
  const buildingTypesMissing=types.filter((type,i)=>!workplaceInfo(site(1000+i,type,0,0,3)).includes('Assign worker'));
  const mineRoles=workplaceRoles(site(1100,'mine',0,0,2));
  selectBuilding(saw.id);
  return {buildingTypesMissing,mineRoles,types:types.length};
 });
 assert.ok(audit.types>=21);assert.deepEqual(audit.buildingTypesMissing,[]);assert.deepEqual(audit.mineRoles,['Miner','Hauler']);
 const dialog=p.locator('#dialog'),worker=dialog.getByLabel('Choose villager',{exact:true});
 const open=()=>act(p.locator('#selection').getByRole('button',{name:'Assign worker',exact:true}));
 const ids=()=>worker.locator('option:enabled').evaluateAll(items=>items.filter(o=>o.value).map(o=>Number(o.value)));
 const submit=async(id,kind)=>{await worker.selectOption(String(id));await act(dialog.getByRole('button',{name:'Assign '+kind,exact:true}));};
 await open();
 await dialog.getByRole('heading',{name:'Assign worker to Sawmill',exact:true}).waitFor();
 assert.deepEqual(await ids(),[602,604,605,601,606]);
 assert.equal(await worker.locator('option[value="602"]').isEnabled(),true);
 assert.match(await worker.locator('option[value="602"]').textContent(),/away on a trip/);
 assert.equal(await worker.locator('option[value="603"]').isDisabled(),true);
 assert.match(await worker.locator('option[value="603"]').textContent(),/Child.*not old enough/);
 await submit(604,'main');
 await open();await act(dialog.getByRole('button',{name:'Backup profession',exact:true}));
 assert.equal((await ids())[0],601);
 await submit(601,'backup');
 await p.evaluate(()=>selectBuilding(972));await open();
 await dialog.getByRole('heading',{name:/^Assign worker to Fishing dock$/i}).waitFor();
 assert.equal((await ids())[0],602);
 await submit(605,'main');
 await open();await act(dialog.getByRole('button',{name:'Backup profession',exact:true}));
 await submit(606,'backup');
 const result=await p.evaluate(()=>S.workers.map(w=>[w.id,w.primaryRole||w.role,w.workplaceId??null,w.backupRole??null,w.backupSiteId??null]));
 assert.deepEqual(result,[[601,'Woodcutter',null,'Sawyer',971],[602,'Idle',null,null,null],[603,'Idle',null,null,null],[604,'Sawyer',971,null,null],[605,'Fisher',972,null,null],[606,'Forager',null,'Fisher',972]]);
 assert.deepEqual(errors,[]);
});


for(const touch of [false,true])test((touch?'Touch':'Desktop')+' queues an exact workplace choice without interrupting cargo, sleep or travel',{timeout:100000},async t=>{
 const {p,errors}=await launch(t,touch),act=l=>touch?l.tap():l.click();
 await p.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.events=[];S.progression.tutorialDismissed=true;
  const site=(id,x)=>({id,type:'market',x,z:-4,realm:R(),level:1,progress:1,hp:100,rotation:0});
  S.buildings.push(site(980,6),site(981,-6));navRevision++;
  const worker=(id,name,role,extra={})=>Object.assign(newWorker(id),{id,name,...townLocal(0,2.6),realm:R(),hp:100,role,primaryRole:role,phase:'seek'},extra);
  S.workers=[
   worker(720,'Delivery worker','Forager',{primaryRole:'Woodcutter',phase:'return',carry:{wood:7},backupRole:'Forager',backupActive:true}),
   worker(721,'Resting worker','Forager',{sleepState:'indoors'}),
   worker(722,'No main role','Idle',{backupRole:'Woodcutter'}),
   worker(723,'Regional traveller','Woodcutter',{regionalDuty:'scout'}),
   worker(724,'Young helper','Idle',{ageStage:'child'}),
  ];
  selectBuilding(981);
 });
 const dialog=p.locator('#dialog'),workers=dialog.getByLabel('Choose villager'),inspector=p.locator('#selection');
 const open=()=>act(inspector.getByRole('button',{name:'Assign worker',exact:true}));
 const options=()=>workers.locator('option:enabled').evaluateAll(list=>list.filter(o=>o.value).map(o=>[Number(o.value),o.text]));
 const choose=async(id,kind)=>{await workers.selectOption(String(id));await act(dialog.getByRole('button',{name:'Assign '+kind,exact:true}));};
 await open();
 assert.equal((await options())[0][0],722);
 assert.match(await workers.locator('option[value="720"]').textContent(),/Delivery worker · Woodcutter · Can queue: finishing a delivery/);
 await choose(720,'main');
 await inspector.getByText(/Delivery worker · Queued main/).waitFor();
 await open();
 assert.match(await workers.locator('option[value="720"]').textContent(),/Queued: Market Seller at #981/);
 await act(dialog.getByRole('button',{name:'Backup profession',exact:true}));
 assert.deepEqual((await options()).map(x=>x[0]),[721,723,720,722]);
 assert.match((await options())[0][1],/Resting worker · No backup · Can queue: resting/);
 assert.match(await workers.locator('option[value="722"]').textContent(),/No main role · Woodcutter/);
 assert.equal(await workers.locator('option[value="724"]').isDisabled(),true);
 await choose(721,'backup');
 await open();await act(dialog.getByRole('button',{name:'Backup profession',exact:true}));
 await choose(723,'backup');
 const queue=await p.evaluate(()=>{
  const [a,b,,d]=S.workers;S.elapsed+=.1;
  const pending=[a,b,d].map(w=>w.workplaceOrders);
  for(const w of [a,b,d])if(workplaceOrdersTick(w))throw Error('Unsafe early assignment');
  const saved=JSON.parse(localStorage.getItem('blockshire-save-v2')).workers.filter(w=>[720,721,723].includes(w.id)).map(w=>w.workplaceOrders);
  return {pending,saved,cargo:a.carry,sleep:b.sleepState,travel:d.regionalDuty}
 });
 assert.deepEqual(queue.saved,queue.pending);assert.deepEqual(queue.cargo,{wood:7});assert.equal(queue.sleep,'indoors');assert.equal(queue.travel,'scout');
 await p.evaluate(()=>inspectWorker(723));
 await act(inspector.getByRole('button',{name:'Cancel queued backup'}));
 const applied=await p.evaluate(()=>{
  const [a,b,,d]=S.workers;
  const wood=S.r.wood;depositCargo(a,null);a.phase='seek';sleepTick(b,.05);
  const hold=Object.assign(newWorker(729),{id:729,realm:R(),role:'Market Seller',primaryRole:'Market Seller',workplaceId:981});
  S.workers.push(hold);S.elapsed+=.1;workerTick(a,.05);workerTick(b,.05);
  const waited=a.workplaceOrders?.main?.site===981&&a.primaryRole==='Woodcutter';
  S.workers.pop();S.elapsed+=.1;workerTick(a,.05);
  return {waited,delivered:S.r.wood-wood,roles:[a.primaryRole,a.workplaceId,b.primaryRole,b.backupRole,b.backupSiteId],pending:[a,b,d].map(w=>w.workplaceOrders??null),travel:d.regionalDuty}
 });
 assert.deepEqual(applied,{waited:true,delivered:7,roles:['Market Seller',981,'Forager','Market Seller',981],pending:[null,null,null],travel:'scout'});
 assert.deepEqual(errors,[]);
});
