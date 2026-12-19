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
test('Nether surface quartz is visible and mineable without a Mine, both manually and by a resident Miner', {timeout:120000},async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{S.unlocks.push('Nether');S.buildings.push({id:11,type:'nether',realm:'Overworld',x:-4,z:3.5,progress:1,hp:100,level:1,rotation:0});navRevision++;realmUI()});
 await p.locator('button[onclick="travel(\'Nether\')"]').click();
 const fixture=await p.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.r.quartz=0;S.r.ore=12;S.storageMaterialLimits={ore:12};
  const w=S.workers[0];w.realm='Nether';Object.assign(w,{role:'Idle',primaryRole:'Idle'});
  const nodes=makeNodes(R()),stock=nodes.filter(n=>n.type==='quartz'&&manualHarvestTerritory(n)&&!resourceOverlapsOwned(n)&&!harvestRestriction(n));
  let chosen=null;
  for(const n of stock.sort((a,b)=>dist2(a,townPosition())-dist2(b,townPosition()))){
   for(const point of gatheringApproaches(n,n)){
    if(!walkable(point.x,point.z))continue;
    const route=landPath(point,{...campChest(),z:campChest().z+.83});
    if(route&&route.length){chosen={n,point};break}
   }
   if(chosen)break
  }
  if(!chosen)throw Error('No natural border quartz connected to the camp');
  const {n,point}=chosen;
  Object.assign(w,point);clearWorkerRoute(w);
  const far=nodes.find(q=>q.type==='quartz'&&!manualHarvestTerritory(q)&&dist2(q,townPosition())<45);
  const wetCandidate={id:'Nether:qa-wet-quartz',x:13,z:-6,type:'quartz'};
  navRevision++;
  const covers=lod=>batches(()=>sceneryNode(n,0,lod,3)).length;
  const wildTypes=[...new Set(nodes.map(n=>n.type))];
  return {id:n.id,point,wildTypes,far:harvestRestriction(far),wet:wet(wetCandidate.x,wetCandidate.z)&&gatheringApproaches(wetCandidate,wetCandidate).length===0,
   art:[covers(0),covers(2)],noMine:jobBuildings('Miner',R()).length};
 });
 assert.equal(fixture.noMine,0);assert.ok(!fixture.wildTypes.some(k=>['ore','food','wood'].includes(k)));assert.match(fixture.far,/Outside gathering range/);assert.equal(fixture.wet,true);
 assert.ok(fixture.art[0]>0&&fixture.art[1]>fixture.art[0]);
 const inspector=p.locator('#selection');
 await p.evaluate(id=>{selected={kind:'resource',id};revealInspector();renderUI()},fixture.id);
 await inspector.getByText('Quartz deposit',{exact:true}).waitFor();
 await inspector.getByText(/quartz roads, bridges and the End portal/).waitFor();
 await inspector.getByRole('button',{name:'Mine deposit',exact:true}).click();
 const result=await p.evaluate(async fx=>{
  const w=workers()[0];
  const step=async stop=>{for(let i=0;i<850&&!stop();i++){S.elapsed+=.1;workerTick(w,.10);if(i%3===0)await new Promise(r=>setTimeout(r,0))}};
  await step(()=>S.r.quartz>=4);
  const first={quartz:S.r.quartz,ore:S.r.ore,role:w.role,permanent:!!S.cleared[fx.id],depleted:!!S.depleted[fx.id]};
  const nodes=makeNodes(R()),source=nodes.find(n=>n.id===fx.id);
  // A second natural quartz deposit tests the automatic role without another manual order.
  const other=nodes.filter(n=>n.type==='quartz'&&n!==source&&validNode(n,false,wildHarvestRange(w)))
   .sort((a,b)=>dist2(a,w)-dist2(b,w))
   .find(n=>gatheringApproaches(w,n).some(pos=>landPath(w,pos)!==null));
  if(!other)throw Error('No second reachable natural quartz deposit');
  nodes.splice(0,nodes.length,other);navRevision++;
  const canAssign=setRole(w,'Miner');syncJobs();
  const assigned={role:w.role,site:assignedWorkplace(w)?.id??null,candidates:gatheringCandidates(w,'Miner').length};
  await step(()=>S.r.quartz>=8);
  const stock={quartz:S.r.quartz,ore:S.r.ore};
  const legacy={realm:'Nether',level:2,cart:{state:'ready',progress:0},mineLoad:{ore:3}};
  const legacyEligible=mineCartCanUnload(legacy);
  const pickedUp=takeMineCart(w,legacy);
  depositCargo(w,null);
  return {first,canAssign,assigned,stock,manual:w.manualOrder??null,quest:realmQuestState('Nether').delivered,why:w.waitReason,
   output:mineYield(legacy,false),legacy:{legacyEligible,pickedUp,stock:S.r.ore,remaining:loadCount(mineLoad(legacy))}};
 },fixture);
 assert.equal(result.first.quartz,4,JSON.stringify(result));assert.equal(result.first.ore,12);
 assert.equal(result.first.role,'Idle');assert.equal(result.first.depleted,true);assert.equal(result.first.permanent,false);
 assert.equal(result.canAssign,true);assert.deepEqual(result.assigned,{role:'Miner',site:null,candidates:1});
 assert.deepEqual(result.stock,{quartz:8,ore:12},JSON.stringify(result));assert.equal(result.manual,null);assert.equal(result.quest,true);
 assert.deepEqual(result.output,{quartz:6});assert.deepEqual(result.legacy,{legacyEligible:true,pickedUp:true,stock:15,remaining:0});
 assert.deepEqual(errors,[]);
});
