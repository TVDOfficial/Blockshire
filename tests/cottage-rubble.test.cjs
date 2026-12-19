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
 await p.addInitScript(()=>{localStorage.setItem('blockshire-audio-v1',JSON.stringify({music:false,effects:false}));localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+(gpu==='three'?'/?graphics=1':gpu==='native'?'/?native=1&offline=1':'/?cpu=1&offline=1'),{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 if(gpu)assert.equal(await p.evaluate(()=>renderer.name),gpu==='native'?'WebGL2 offline':'Three.js'); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}


for(const mobile of [false,true])test('Cottage rubble blocks real routes and stored occupants physically walk out on '+(mobile?'touch':'desktop'),{timeout:95000},async t=>{
 const {p,errors}=await launch(t,mobile);
 await p.evaluate(()=>{
  S.progression.chapter=1;S.time=11;S.events=[];S.roads=[];S.r.wood=120;S.r.stone=120;
  S.owned.Overworld=['0,0','1,0','-1,0','0,-1','1,-1','-1,-1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  for(let x=-17;x<=17;x++)for(let z=-15;z<=10;z++)S.terrainEdits[R()+':'+x+','+z]=0;
  const site=(id,x,z,hp)=>({id,type:'house',realm:R(),x,z,progress:1,hp,level:1,rotation:0});
  const prior=site(800,6.5,-7.5,0),live=site(801,-6.5,-7.5,100);
  S.buildings=[prior,live];S.seq=850;
  S.workers=[{...newWorker(0),x:6.5,z:-7.5,name:'Luna',role:'Builder',primaryRole:'Builder',phase:'seek',sleepState:'indoors',sleepHome:800}];
  navRevision++;saveGame(true)
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 const result=await p.evaluate(async()=>{
  speed=0;closeModal();
  const [prior,live]=S.buildings,w=S.workers[0],bounds=b=>cottageRubbleHalf(b)+ACTOR_RADIUS-.002;
  const centerBlocked=(b)=>!walkable(b.x,b.z);
  const old=centerBlocked(prior),wasLive=centerBlocked(live),routeBefore=navData().revision;
  live.hp=0;buildingIncident(live,'Fire','Fixture cottage destroyed');navRevision++;
  const now=centerBlocked(live),changed=navData().revision!==routeBefore;
  // The renderer can advance a few frames after boot; begin the measured
  // movement exactly at the saved ruined home's centre.
  Object.assign(w,{x:prior.x,z:prior.z,sleepState:'indoors',sleepHome:prior.id});
  const initial={x:w.x,z:w.z},recovery=recoverWalker(w),unchanged=dist2(w,initial)<.001;
  let travel=0,largest=0,visible=false,escaped=false;
  for(let i=0;i<44&&!escaped;i++){
   const from={x:w.x,z:w.z};S.elapsed+=.05;workerTick(w,.05);
   const n=dist2(w,from);largest=Math.max(largest,n);travel+=n;visible||=n>0&&!w.sleepState;
   escaped=walkable(w.x,w.z);
  }
  const origins=b=>[{x:b.x-3.5,z:b.z},{x:b.x+3.5,z:b.z}];
  const route=async(b)=>{
   const [a,z]=origins(b),task=requestLandRoute(a,z);
   for(let j=0;j<400&&!task?.done;j++)await new Promise(r=>setTimeout(r,5));
   return task?.result?.route||null
  };
  const avoids=(b,steps)=>{
   if(!steps?.length)return false;const [start,goal]=origins(b);let a=start;
   for(const p of steps){
    for(let i=0;i<=25;i++){const t=i/25,x=a.x+(p.x-a.x)*t,z=a.z+(p.z-a.z)*t;if(Math.abs(x-b.x)<bounds(b)&&Math.abs(z-b.z)<bounds(b))return false}
    a=p
   }
   return dist2(a,goal)<.15
  };
  const worker=[avoids(prior,await route(prior)),avoids(live,await route(live))];
  failRouteWorker();navRevision++;
  const fallback=[avoids(prior,await route(prior)),avoids(live,await route(live))];
  const passers=[prior,live].map(b=>!segmentClear(b.x-3.5,b.z,b.x+3.5,b.z));
  const blocked=canBuild('house',prior.x,prior.z),rebuild=canBuild('house',live.x,live.z,live);
  const crew=builderApproaches(w,live),front=crew.length>0&&crew.every(q=>builderAtFront(live,q)&&walkable(q.x,q.z));
  const started=queueRebuild(live,w);
  let atFront=false;
  for(let i=0;i<220&&!atFront;i++){
   S.elapsed+=.1;builderTick(w,.1);
   atFront=live.progress>0&&builderAtFront(live,w,.14);
   if(i%5===0)await new Promise(r=>setTimeout(r,5))
  }
  return {old,wasLive,now,changed,recovery,unchanged,travel,largest,visible,escaped,passers,worker,fallback,blocked,rebuild,front,started,atFront};
 });
 assert.equal(result.old,true);assert.ok(result.wasLive&&result.now&&result.changed);
 assert.equal(result.recovery,false);assert.ok(result.unchanged&&result.visible&&result.escaped,JSON.stringify(result));
 assert.ok(result.travel>1.9&&result.largest<=.121,JSON.stringify(result));
 assert.deepEqual(result.passers,[true,true]);assert.deepEqual(result.worker,[true,true]);assert.deepEqual(result.fallback,[true,true]);
 assert.equal(result.blocked,'Space occupied');assert.equal(result.rebuild,'');assert.ok(result.front&&result.started&&result.atFront,JSON.stringify(result));
 assert.deepEqual(errors,[]);
});
