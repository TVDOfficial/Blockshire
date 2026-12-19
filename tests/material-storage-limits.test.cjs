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

test('Independent material storage caps save, scale, and leave other materials usable on desktop and touch',async t=>{
 for(const mobile of [false,true]){
  const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
  await p.evaluate(()=>{
   delete S.storageMaterialLimits;S.storageOverflow={};S.r.food=457;S.r.wood=40;S.r.stone=4;
   S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});saveGame(true);
  });
  // Reload an actual save with no per-material fields and food above its Auto allowance.
  await p.reload();await p.waitForFunction(()=>renderer?.name);
  await p.evaluate(()=>{speed=0;closeModal();openTownStorage()});
  assert.deepEqual(await p.evaluate(()=>[S.r.food,S.r.wood,storageIntakeFree('food'),storageIntakeFree('wood')]),[457,40,0,176]);
  await p.getByText('40 / 216',{exact:true}).waitFor();
  await act(p.getByRole('button',{name:'Set material limits',exact:true}));
  await p.getByRole('heading',{name:'Material limits',exact:true}).waitFor();
  await p.getByLabel('Food',{exact:true}).fill('60');
  await act(p.getByRole('button',{name:'Save limits',exact:true}));
  await p.getByText('457 / 60',{exact:true}).waitFor();
  const checks=await p.evaluate(()=>{
   const base=storageAutoCap('wood'),w=S.workers[0];w.role='Woodcutter';w.carry={wood:7};
   const delivered=depositCargo(w,null,{});
   const pending=add('food',4);const coin=add('gold',3);
   const fits=[storageFits({food:1}),storageFits({stone:8}),storageCanExchange('gold',5,'food',1)];
   const b={id:S.seq++,type:'storage',realm:'Overworld',hp:100,level:1,progress:0,x:8,z:8,rotation:0};S.buildings.push(b);
   const blueprint=storageAutoCap('wood');b.progress=1;const complete=storageAutoCap('wood');b.level=2;const upgrade=storageAutoCap('wood');
   const plan=storageRemovalPlan(b,false);
   return {base,delivered,pending,coin,fits,blueprint,complete,upgrade,food:S.r.food,wood:S.r.wood,waiting:S.storageOverflow.food,clamp:storageMaterialCap('food'),loss:plan.loss};
  });
  assert.deepEqual(checks,{base:216,delivered:true,pending:0,coin:3,fits:[false,true,false],blueprint:216,complete:366,upgrade:466,food:457,wood:47,waiting:4,clamp:60,loss:{}});
  await act(p.getByRole('button',{name:'Set material limits',exact:true}));
  await p.getByLabel('Food',{exact:true}).fill('');
  await act(p.getByRole('button',{name:'Save limits',exact:true}));
  assert.deepEqual(await p.evaluate(()=>[storageCustomCap('food'),S.r.food,S.storageOverflow.food]),[undefined,457,4]);
  await p.reload();await p.waitForFunction(()=>renderer?.name);
  await p.evaluate(()=>{speed=0;closeModal()});
  assert.deepEqual(await p.evaluate(()=>[storageCustomCap('food'),S.r.food]),[undefined,457]);
  const expanded=await p.evaluate(()=>{globalCivic().level=2;flushStorageOverflow();const b=buildings().find(b=>b.type==='storage');selectBuilding(b.id);return [storageAutoCap('wood'),storageAutoCap('stone'),storageAutoCap('food'),S.r.food,S.storageOverflow.food]});
  assert.deepEqual(expanded,[500,500,500,461,undefined]);
  await p.getByText(/Wood \+250.*Stone \+250.*Food \+250/).waitFor();
  assert.deepEqual(errors,[]);
 }
});


test('A full stone cap rejects compound deposits but a Miner still gathers pure ore',async t=>{
 for(const mobile of [false,true]){
  const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
  await p.evaluate(()=>{S.time=12;S.r.stone=20;S.r.ore=0;openTownStorage()});
  await act(p.getByRole('button',{name:'Set material limits',exact:true}));
  await p.getByLabel('Stone',{exact:true}).fill('20');
  await act(p.getByRole('button',{name:'Save limits',exact:true}));
  const initial=await p.evaluate(()=>{
   const w=S.workers[0];setRole(w,'Miner');S.time=12;
   // Current Overworld generation includes compound stone/redstone but no pure ore,
   // so add one authored fixture node on real traversable terrain.
   const fixture=[];
   for(let x=-6;x<=6;x++)for(let z=-5;z<=6;z++)if(own(x,z)&&walkable(x,z)&&dist2({x,z},townPosition())>=3&&!baseNodes(R()).some(n=>dist2(n,{x,z})<.8)){
    const n={x,z,id:'Overworld:qa-ore',type:'ore'};
    if(gatheringApproaches(w,n).length)fixture.push(n)
   }
   const pure=fixture.sort((a,b)=>dist2(a,townPosition())-dist2(b,townPosition()))[0];if(!pure)throw Error('No safe spot for Ore fixture');
   baseNodes(R()).push(pure);tutorialNodeMemo=null;
   const raw=makeNodes(R()).filter(n=>['ore','stone','redstone'].includes(n.type)&&validNode(n,false,wildHarvestRange(w)));
   const s=raw.find(n=>n.type==='stone'&&own(n.x,n.z)&&gatheringApproaches(n,n).length);
   const ore=raw.filter(n=>n.type==='ore').flatMap(n=>gatheringApproaches(w,n).map(approach=>({n,approach}))).sort((a,b)=>dist2(a.approach,townPosition())-dist2(b.approach,townPosition()))[0];
   if(!s||!ore)throw Error('World fixture missing reachable stone or ore');
   selected={kind:'resource',id:s.id};revealInspector();renderUI();
   return {stone:s.id,ore:ore.n.id,approach:ore.approach,allowed:[...new Set(gatheringCandidates(w,'Miner').map(n=>n.type))],caps:[storageIntakeFree('stone'),storageIntakeFree('ore')],manual:harvestOrder(s.id)??null};
  });
  // Redstone seams also yield stone; only that full by-product is left behind.
  assert.equal(initial.allowed.includes('stone'),false);assert.equal(initial.allowed.includes('ore'),true);
  assert.equal(initial.caps[0],0);
  assert.ok(initial.caps[1]>=5);
  await p.locator('#selection').getByText(/Not enough room for stone in storage/).waitFor();
  assert.equal(await p.getByRole('button',{name:'Mine deposit',exact:true}).count(),0);
  const gathered=await p.evaluate(async ({approach,ore})=>{
   const w=S.workers[0];Object.assign(w,{x:approach.x,z:approach.z,phase:'seek',target:null,timer:0});clearWorkerRoute(w);
   for(let i=0;i<260&&!w.carry;i++){S.elapsed+=.20;workerTick(w,.20);await new Promise(r=>setTimeout(r,1))}
   return {cargo:{...w.carry},good:!!S.depleted[ore]||Object.keys(w.carry||{}).join(',')==='ore',stone:S.r.stone};
  },initial);
  assert.deepEqual(gathered,{cargo:{ore:5},good:true,stone:20});
  const next=await p.evaluate(({stone})=>{
   const w=S.workers[0],n=makeNodes(R()).find(n=>n.id===stone);
   const protectedCarry={stone:2,ore:3};w.carry=protectedCarry;
   const receipt={};const done=depositCargo(w,null,receipt);
   const held=w.carry;const deposited=S.r.ore;
   w.carry=null;const cart={realm:'Overworld',mineLoad:{stone:8,ore:5},cart:{state:'ready',progress:0}};
   const pickup=takeMineCart(w,cart),cartStock={...cart.mineLoad},picked={...w.carry},cartState=cart.cart.state;
   pay({stone:8});const afterSpend=gatheringCandidates(w,'Miner').some(n=>n.id===stone);
   const restriction=harvestRestriction(n);
   return {done,held,deposited,afterSpend,restriction,pickup,cartStock,picked,cartState,room:storageIntakeFree('stone')};
  },initial);
  assert.deepEqual(next,{done:true,held:null,deposited:3,afterSpend:true,restriction:'',pickup:true,cartStock:{stone:8},picked:{ore:5},cartState:'ready',room:6});
  assert.deepEqual(errors,[]);
 }
});
