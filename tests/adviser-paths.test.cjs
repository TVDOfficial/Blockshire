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

test('A Village adviser builds two-wide local roads and repairs within approved surpluses', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const fixture=await p.evaluate(()=>{
  S.progression.chapter=1;kingdomState().rank=1;S.day=2;S.time=10;S.events=[];S.r={...S.r,wood:200,stone:190,food:200,gold:150,quartz:150};
  S.buildings=[];S.roads=[];const town=townPosition(),a=S.workers[0];
  const hall={...town,id:400,type:'civic',realm:'Overworld',progress:1,hp:100,fire:0,level:1,rotation:0};S.buildings.push(hall);
  const builder=newWorker(401);Object.assign(builder,townLocal(0,2.6),{id:401,name:'Nora Builder',realm:'Overworld',hp:100,role:'Builder',primaryRole:'Builder',phase:'seek'});S.workers=[a,builder];S.seq=450;navRevision++;
  let chosen;
  for(let d=5;d<=10&&!chosen;d++)for(let off=-4;off<=4&&!chosen;off++)for(const rot of [2,1,3,0]){
   const x=Math.round(town.x+off),z=Math.round(town.z+d);if(canBuild('house',x,z,null,null,rot))continue;
   const b={x,z,id:402,type:'house',realm:'Overworld',progress:1,hp:100,fire:0,level:1,rotation:rot};S.buildings.push(b);navRevision++;
   const plan=mayorAccessPlan('house',b,false,true);
   if(plan&&plan.length>=4&&plan.some(q=>plan.some(r=>r.x===q.x+1&&r.z===q.z)&&plan.some(r=>r.x===q.x&&r.z===q.z+1)&&plan.some(r=>r.x===q.x+1&&r.z===q.z+1))){chosen=b;break}
   S.buildings.pop();navRevision++;
  }
  if(!chosen)throw Error('No legal two-wide road fixture');
  openGovernance();return {house:chosen.id,adviser:a.id,builder:builder.id};
 });
 await p.locator('#mayorCandidate').selectOption(String(fixture.adviser));
 await p.getByRole('button',{name:'Appoint',exact:true}).click();
 await p.getByRole('button',{name:'Planning',exact:true}).click();
 await p.getByRole('switch',{name:'Build roads and bridges'}).waitFor();
 assert.equal(await p.getByRole('switch',{name:'Build roads and bridges'}).getAttribute('aria-checked'),'true');
 await p.getByLabel('Approved path material').selectOption('quartz');
 const locked=await p.evaluate(()=>{mayorTick();const g=governance();return [g.roadStatus,S.buildings.filter(b=>ROAD_TYPES.has(b.type)).length,mayorDelegationUnlocked()]});
 assert.match(locked[0],/not unlocked/i);assert.equal(locked[1],0);assert.equal(locked[2],false);
 await p.getByLabel('Approved path material').selectOption('road');
 const reserved=await p.evaluate(()=>{
  const reserve=adviserReserves().wood;S.r.wood=reserve;mayorTick();
  return {left:S.r.wood,reserve,status:governance().roadStatus,count:S.buildings.filter(b=>b.type==='road').length};
 });
 assert.equal(reserved.left,reserved.reserve);assert.equal(reserved.count,0);assert.match(reserved.status,/saving/i);
 await p.getByLabel('Approved path material').selectOption('auto');
 const built=await p.evaluate(()=>{
  S.r.wood=200;S.r.stone=200;S.r.quartz=60;mayorTick();
  const jobs=S.buildings.filter(b=>ROAD_TYPES.has(b.type)),left={...S.r};
  const twice=jobs.some(q=>jobs.some(r=>r.x===q.x+1&&r.z===q.z)&&jobs.some(r=>r.x===q.x&&r.z===q.z+1)&&jobs.some(r=>r.x===q.x+1&&r.z===q.z+1));
  const connected=jobs.every(q=>jobs.some(r=>Math.abs(r.x-q.x)+Math.abs(r.z-q.z)===1));
  return {tiers:[...new Set(jobs.map(b=>b.type))],n:jobs.length,twice,connected,left,action:governance().actions[0],bridges:S.buildings.filter(b=>isBridge(b.type)).length}
 });
 assert.ok(built.twice&&built.connected);assert.deepEqual(built.tiers,['cobble']);assert.equal(built.left.stone,200-2*built.n);assert.equal(built.left.wood,200);assert.equal(built.bridges,0);assert.match(built.action,/queued/i);
 const repaired=await p.evaluate(async({house,builder})=>{
  for(const road of S.buildings.filter(b=>ROAD_TYPES.has(b.type)))finishBuilding(road);
  const h=S.buildings.find(b=>b.id===house),w=S.workers.find(w=>w.id===builder),g=governance();h.hp=74;
  const before={...S.r};S.elapsed+=10;g.next=0;mayorTick();
  const sent=w.buildSite===h.id&&g.recoveryStatus.includes('repair'),spot=builderApproaches(w,h).find(q=>exactRoute(w,q)!==null);
  if(spot)Object.assign(w,spot);
  for(let i=0;i<100&&h.hp<100;i++){S.elapsed+=.1;builderTick(w,.1);if(i%8===0)await new Promise(r=>setTimeout(r,25))}
  const done=h.hp===100,spent=[before.wood-S.r.wood,before.stone-S.r.stone];
  h.hp=70;clearBuildJob(w);S.r.stone=adviserReserves().stone;S.elapsed+=10;mayorTick();
  const kept=w.buildSite==null&&S.r.stone===adviserReserves().stone&&/saving/i.test(g.recoveryStatus);
  openGovernance();return {sent,done,spent,kept}
 },fixture);
 assert.deepEqual(repaired,{sent:true,done:true,spent:[3,3],kept:true});
 await p.getByRole('button',{name:'Activity',exact:true}).click();
 await p.getByText(/Saving wood and stone for repairs/).waitFor();
 assert.deepEqual(errors,[]);
});
