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


test('Town adviser builds a real dusk-to-dawn path lantern only after the player enables it', {timeout:85000},async t=>{
 const {p,errors}=await launch(t);
 const setup=await p.evaluate(()=>{
  S.progression.chapter=2;kingdomState().rank=2;S.day=4;S.time=10;S.events=[];
  Object.assign(S.r,{wood:100,stone:100,food:160,gold:150,redstone:12+specs.daylightsensor.cost.redstone-1});
  const town=townPosition(),old=S.workers[0],builder=newWorker(472);
  Object.assign(builder,townLocal(0,2.6),{id:472,name:'Lantern builder',realm:'Overworld',hp:100,role:'Builder',primaryRole:'Builder',phase:'seek'});
  S.workers=[old,builder,...[480,481,482].map(id=>Object.assign(newWorker(id),townLocal(2.6,0),{id,realm:'Overworld',hp:100,ageStage:'adult'}))];S.seq=600;
  S.buildings=[{...town,id:470,type:'civic',realm:'Overworld',progress:1,hp:100,fire:0,level:2,rotation:0}];
  S.roads=[];navRevision++;
  let marked;
  for(let z=3;z<10&&!marked;z++)for(let x=-5;x<5&&!marked;x++){
   if(canBuild('road',x,z))continue;
   for(const dx of [1,-1]){
    const q={x:x+dx,z};if(canBuild('lamp',q.x,q.z)||canBuild('daylightsensor',q.x,q.z)||!adviserLightReachable(builder,q)||Math.abs(ground(q.x,q.z)-ground(x,z))>.75)continue;
    marked={x,z};break
   }
  }
  if(!marked)throw Error('No usable roadside fixture');
  S.roads.push({...marked,type:'road',realm:'Overworld'});navRevision++;
  openGovernance();
  return {locked:techLocked('daylightsensor'),advanced:mayorDelegationUnlocked(),id:old.id}
 });
 assert.deepEqual([setup.locked,setup.advanced],['',false]);
 await p.locator('#mayorCandidate').selectOption(String(setup.id));
 await p.getByRole('button',{name:'Appoint',exact:true}).click();
 await p.getByRole('button',{name:'Planning',exact:true}).click();
 const lighting=p.getByRole('switch',{name:'Build street lighting'});await lighting.waitFor();
 assert.equal(await lighting.getAttribute('aria-checked'),'false');
 assert.equal(await p.evaluate(()=>{mayorTick();return buildings().filter(b=>b.mayorTag==='streetlight').length}),0);
 await lighting.click();assert.equal(await lighting.getAttribute('aria-checked'),'true');
 const low=await p.evaluate(()=>{mayorTick();openGovernance();return {lights:buildings().filter(b=>b.mayorTag==='streetlight').length,status:governance().lampStatus}});
 assert.deepEqual(low,{lights:0,status:'Street lighting paused · saving wood, stone and Redstone for both parts'});
 await p.getByText(/saving wood, stone and Redstone/).waitFor();
 const placed=await p.evaluate(()=>{
  S.r.redstone=45;S.elapsed+=20;const old={...S.r};mayorTick();
  const jobs=buildings().filter(b=>b.mayorTag==='streetlight'),lamp=jobs.find(b=>b.type==='lamp'),sensor=jobs.find(b=>b.type==='daylightsensor');
  if(!lamp||!sensor)throw Error(governance().lampStatus);
  return {lamp:lamp.id,sensor:sensor.id,paired:lamp.x===sensor.x&&lamp.z===sensor.z&&sensor.adviserLampId===lamp.id,blocked:!buildJob(sensor),mode:sensor.sensorMode,ordered:jobs.length,paid:[old.wood-S.r.wood,old.stone-S.r.stone,old.redstone-S.r.redstone],cost:['wood','stone','redstone'].map(k=>(specs.lamp.cost[k]||0)+(specs.daylightsensor.cost[k]||0))}
 });
 assert.ok(placed.paired&&placed.blocked);assert.equal(placed.mode,'night');assert.equal(placed.ordered,2);assert.deepEqual(placed.paid,placed.cost);
 const built=await p.evaluate(async({lamp,sensor})=>{
  const l=buildings().find(b=>b.id===lamp),d=buildings().find(b=>b.id===sensor),w=S.workers.find(w=>w.id===472);
  closeModal();
  for(let i=0;i<420&&(!complete(l)||!complete(d));i++){S.elapsed+=.09;builderTick(w,.09);if(i%12===0)await new Promise(r=>setTimeout(r,18))}
  if(!complete(l)||!complete(d))throw Error(JSON.stringify({lamp:l.progress,sensor:d.progress,task:w.waitReason}));
  S.time=SUNSET-.1;const day=isPowered(l);
  S.time=SUNSET+.1;const night=isPowered(l),canLight=activeLights().some(q=>q.x===l.x&&q.z===l.z);
  S.time=SUNRISE+.1;const dawn=isPowered(l);
  S.elapsed+=30;mayorTick();
  return {day,night,dawn,canLight,mounted:daylightRoof(d)>2,actualPair:buildings().filter(b=>b.mayorTag==='streetlight').length};
 },placed);
 assert.deepEqual(built,{day:false,night:true,dawn:false,canLight:true,mounted:true,actualPair:2});
 const blocked=await p.evaluate(()=>{
  const old={...S.r};S.roads=[{x:MAX-6,z:MIN+6,type:'road',realm:'Overworld'}];navRevision++;S.elapsed+=20;mayorTick();
  const g=governance(),phase=g.lampStatus,count=buildings().filter(b=>b.mayorTag==='streetlight').length,unspent=old.redstone===S.r.redstone;
  S.workers=S.workers.slice(0,2);S.elapsed+=20;mayorTick();
  return {phase,count,unspent,locked:g.lampStatus}
 });
 assert.ok(/connected path|clear, dry roadside/.test(blocked.phase));assert.equal(blocked.count,2);assert.equal(blocked.unspent,true);assert.match(blocked.locked,/waiting for daylight sensors/i);
 assert.deepEqual(errors,[]);
});
