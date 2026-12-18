'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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
 await select.locator('option[value="'+data.delivery+'"]:disabled').waitFor({state:'attached'});
 await select.locator('option[value="'+data.away+'"]:disabled').waitFor({state:'attached'});
 await choose(data.mainMarket);await submit('main');
 await p.locator('#selection').getByText('Mateo',{exact:true}).waitFor();
 await open();assert.equal(await current.getByRole('button',{name:'Assign main',exact:true}).isDisabled(),true);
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
