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
test('Nether drops have independent scaled storage, a real Eye recipe, an End construction cost, and portable saves',{timeout:120000},async t=>{
 const {p,errors}=await launch(t);
 const setup=await p.evaluate(()=>{
  speed=0;S.time=12;S.unlocks.push('Nether');S.progression.chapter=5;
  Object.assign(S.r,{stone:130,ore:60,quartz:28,gold:500,blazeRod:9,enderPearl:8,eyeOfEnder:0});
  S.owned.Overworld.push('1,0','-1,0');S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',x:0,z:0,hp:100,level:3,progress:1});
  const keys=['blazeRod','enderPearl','eyeOfEnder'];
  const base=keys.map(k=>storageAutoCap(k));
  const depot={id:S.seq++,type:'storage',realm:R(),x:18.5,z:3.5,progress:1,hp:100,level:1};
  S.buildings.push(depot);navRevision++;
  const l1=keys.map((k,i)=>storageAutoCap(k)-base[i]);
  depot.level=2;const l2=keys.map((k,i)=>storageAutoCap(k)-base[i]);
  depot.level=3;const l3=keys.map((k,i)=>storageAutoCap(k)-base[i]);
  S.storageMaterialLimits={eyeOfEnder:1};
  const before=Object.fromEntries(keys.map(k=>[k,storageMaterialCap(k)]));
  const eyeCost=localConstructionQuote('end').eyeOfEnder;
  openRealms();return {l1,l2,l3,before,eyeCost};
 });
 assert.deepEqual(setup.l3,[50,50,50]);
 assert.ok(setup.l1.every((v,i)=>v>0&&v<setup.l2[i]&&setup.l2[i]<50));
 assert.equal(setup.before.eyeOfEnder,1);assert.ok(setup.before.blazeRod>50&&setup.before.enderPearl>50);
 assert.equal(setup.eyeCost,4);
 await p.getByRole('button',{name:'Craft Eyes of Ender',exact:true}).click();
 await p.getByRole('heading',{name:'Eyes of Ender',exact:true}).waitFor();
 await p.getByRole('button',{name:'Craft 1 Eye',exact:true}).click();
 await p.getByText('Make room in Eye of Ender storage first.',{exact:true}).waitFor();
 assert.deepEqual(await p.evaluate(()=>[S.r.blazeRod,S.r.enderPearl,S.r.eyeOfEnder]),[8,7,1]);
 assert.equal(await p.getByRole('button',{name:'Craft 1 Eye',exact:true}).isDisabled(),true);
 await p.evaluate(()=>{delete S.storageMaterialLimits.eyeOfEnder;openEyeCraft()});
 for(let i=0;i<3;i++)await p.getByRole('button',{name:'Craft 1 Eye',exact:true}).click();
 await p.evaluate(()=>{closeModal();window.openResourceLedger()});
 const ledger=p.locator('.inventory-grid');
 for(const material of ['Blaze rods','Ender pearls','Eyes of Ender'])
  await ledger.getByText(material,{exact:false}).waitFor();
 const outcome=await p.evaluate(async()=>{
  closeModal();
  const cost=localConstructionQuote('end');
  const candidates=[];for(const k of S.owned.Overworld){
   const [x,z]=tilecenter(k);
   for(let i=-4.5;i<=4.5;i++)for(let j=-4.5;j<=4.5;j++)candidates.push({x:x+i,z:z+j});
  }
  makeNodes(R()).splice(0);navRevision++;const chosen=candidates.find(({x,z})=>!canBuild('end',x,z,null,null,0));
  if(!chosen)throw Error('Missing dry End portal test site: '+[...new Set(candidates.slice(0,60).map(({x,z})=>canBuild('end',x,z,null,null,0)))].join(', '));
  const prior=S.r.eyeOfEnder;
  rotation=0;build('end',chosen.x,chosen.z);
  const order=S.buildings.find(b=>b.type==='end');
  if(!order)throw Error('End portal did not queue: '+document.querySelector('#toast').textContent);
  const paid={before:prior,after:S.r.eyeOfEnder,quote:order.paidCost.eyeOfEnder};
  const input={buildings:new Set(Object.keys(specs)),roles:new Set(roles)};
  const transfer=await BlockshireSaveCode.decode(await BlockshireSaveCode.encode(S,input),input);
  const saved=JSON.parse(transfer.raw);
  S.trader={...townPosition(),id:S.seq++,hp:100,phase:'trading',realm:'Overworld',saleGoldSpent:0};
  const offers=traderQuotes().filter(q=>NETHER_RELICS.has(q[1])||NETHER_RELICS.has(q[3]));
  const quote=offers.find(q=>q[1]==='blazeRod');
  const treasury=S.r.gold;
  doTrade(quote[1],quote[2],quote[3],quote[4]);
  return {paid,typed:[saved.r.blazeRod,saved.r.enderPearl,saved.r.eyeOfEnder],offerCount:offers.length,buys:offers.filter(q=>q[1]==='gold').length,
   sold:S.r.blazeRod,saleGold:S.r.gold-treasury,unlimited:storageMaterialCap('gold')===Infinity};
 });
 assert.deepEqual(outcome.paid,{before:4,after:0,quote:4});
 assert.deepEqual(outcome.typed,[5,4,0]);assert.equal(outcome.offerCount,3);assert.equal(outcome.buys,0);assert.equal(outcome.sold,3);
 assert.ok(outcome.saleGold>0&&outcome.saleGold<10);assert.equal(outcome.unlimited,true);
 assert.deepEqual(errors,[]);
});

test('a Nether guard defeat yields field loot; only a villager delivery unlocks real crafting',{timeout:100000},async t=>{
 const {p,errors}=await launch(t);
 const setup=await p.evaluate(()=>{
  speed=0;S.time=12;S.progression.chapter=5;S.autoSkipNight=false;
  S.owned.Overworld=['0,0','1,0','-1,0'];S.owned.Nether=['0,0','1,0','-1,0'];worldBounds();
  Object.assign(S.r,{food:100,wood:150,stone:200,ore:50,quartz:20,gold:500,blazeRod:0,enderPearl:0,eyeOfEnder:0});
  const id=S.seq++;
  const portal={id,type:'nether',realm:'Overworld',x:16.5,z:1.5,hp:100,level:1,rotation:0,progress:.99};
  S.buildings.push(portal);finishBuilding(portal);window.travel('Nether',id);
  const local=[];for(let x=8.5;x<23;x++)for(let z=-5.5;z<6;z++)local.push({x,z});
  makeNodes(R()).splice(0);navRevision++;
  const q=local.find(({x,z})=>!canBuild('storage',x,z));
  if(!q)throw Error('No feasible Nether depot site in fixture');
  const depot={...q,id:S.seq++,type:'storage',realm:'Nether',hp:100,level:1,rotation:0,progress:.99};
  S.buildings.push(depot);finishBuilding(depot);
  const post=depotFrontApproaches(depot)[0];
  const hit=post&&[[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>({x:post.x+x,z:post.z+z})).find(q=>walkable(q.x,q.z)&&own(q.x,q.z)&&segmentClear(post.x,post.z,q.x,q.z));
  if(!post||!hit)throw Error('No reachable Nether defence spot in fixture');
  const person=(role,spot)=>({...newWorker(),...spot,id:S.seq++,role,primaryRole:role,realm:'Nether',hp:100,ageStage:'adult',phase:'seek',timer:0});
  const guard=person('Guard',post),porter=person('Idle',hit);
  S.workers.push(guard,porter);porter.carry={quartz:1};depositCargo(porter,depot);S.events=[];S.netherNextThreat=S.elapsed+1000;
  for(const type of ['blaze','enderman']){
   const foe={...hit,origin:{...hit},id:S.seq++,realm:'Nether',kind:'raid',mobType:type,netherNative:type,hp:1,maxhp:30,age:0,timer:2};
   S.events.push(foe);guard.timer=0;workerTick(guard,.05);
   if(foe.hp>0)throw Error(type+' did not take a real Guard hit: '+guard.waitReason);
  }
  S.events=S.events.filter(e=>e.hp>0);saveGame(true);
  return {realm:R(),phases:S.netherLoot.map(l=>l.material),stock:[S.r.blazeRod,S.r.enderPearl],ids:S.netherLoot.map(l=>l.id),noRecipe:eyeCraftBlock(),burn:S.events.length};
 });
 assert.equal(setup.realm,'Nether');
 assert.deepEqual(setup.phases,['blazeRod','enderPearl']);
 assert.deepEqual(setup.stock,[0,0]);assert.equal(await p.evaluate(()=>netherSupplyStarted()&&!netherSupplyDone()),true);assert.equal(setup.burn,0);assert.match(setup.noRecipe,/need one Blaze rod/i);
 for(const id of setup.ids){
  await p.evaluate(id=>{speed=0;closeModal();selected={kind:'netherLoot',id};revealInspector();renderSelection(true)},id);
  const collect=p.getByRole('button',{name:'Collect loot',exact:true});
  await collect.click();
  assert.equal(await p.evaluate(id=>S.workers.some(w=>w.netherLootOrder?.id===id),id),true);
  await p.evaluate(()=>{speed=3});
  await p.waitForFunction(id=>!S.workers.some(w=>w.netherLootOrder?.id===id),id,{timeout:22000});
 }
 const delivered=await p.evaluate(()=>{speed=0;closeModal();openRealms();return [S.r.blazeRod,S.r.enderPearl,S.r.eyeOfEnder]});
 await p.getByRole('button',{name:'Nether Supply Line',exact:true}).click();
 await p.getByRole('heading',{name:'Nether Supply Line',exact:true}).waitFor();
 await p.getByRole('button',{name:'Show crafting controls in Realms',exact:true}).click();
 assert.equal(await p.getByRole('heading',{name:'Eyes of Ender',exact:true}).isVisible(),false);
 const tools=p.locator('#mobileNav [data-mobile-tab="tools"]');
 await tools.click();
 await p.locator('#realmTravelTool').click();
 await p.getByRole('button',{name:'Craft Eyes of Ender',exact:true}).click();
 assert.ok(delivered[0]>=1&&delivered[1]>=1);assert.equal(delivered[2],0);
 await p.getByRole('button',{name:'Craft 1 Eye',exact:true}).click();
 const crafted=await p.evaluate(()=>{
  closeModal();window.travel('Overworld');
  return {completed:netherSupplyDone(),stock:[S.r.blazeRod,S.r.enderPearl,S.r.eyeOfEnder],cost:localConstructionQuote('end').eyeOfEnder,paidStock:can(localConstructionQuote('end'))};
 });
 assert.deepEqual(crafted.stock,[delivered[0]-1,delivered[1]-1,1]);
 assert.equal(crafted.cost,4);assert.equal(crafted.paidStock,false);assert.equal(crafted.completed,true);assert.deepEqual(errors,[]);
});
