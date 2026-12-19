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

test('A restrained gold glow is painted just for the visible in-town trader', {timeout:60000},async t=>{
 const {p,errors}=await launch(t);
 const summary=await p.evaluate(()=>{
  const stop=traderStops()[0];if(!stop)throw Error('No valid trader stop');
  const actorW={...stop,id:550,realm:'Overworld',phase:'trading',kind:'trader',role:'Idle',name:'Trade Visitor',hp:100,angle:0};
  S.trader=actorW;S.time=14;speed=0;target=[stop.x,supportHeight(stop.x,stop.z)+.9,stop.z];distance=11;
  const w=canvas.clientWidth,h=canvas.clientHeight,p=projectionOverlay(w,h),probe=document.createElement('canvas');probe.width=w;probe.height=h;
  const ctx=probe.getContext('2d');
  const sample=()=>{
   dynamicGeometry(performance.now()/1000);ctx.clearRect(0,0,w,h);
   const visiting=traderGlowGuest();if(visiting)drawTraderGlow(ctx,p,w,h,visiting);
   const rgba=ctx.getImageData(0,0,w,h).data;let max=0,n=0;
   for(let i=3;i<rgba.length;i+=4)if(rgba[i]){max=Math.max(max,rgba[i]);n++}
   return {n,max}
  };
  const day=sample(),bounds=!!actorOverlayBounds(actorW),old=buildingPickGeometry;
  const [ex,ey,ez]=eyePosition(),actorY=supportHeight(stop.x,stop.z)+.85;
  const occluder=batches(()=>cube((ex+stop.x)/2,(ey+actorY)/2-1,(ez+stop.z)/2,2,2,2,'#666655'));
  buildingPickGeometry={world:S,realm:R(),mesh:occluder,ranges:[{start:0,end:occluder.length,kind:'building',id:600}]};
  const hidden=sample();buildingPickGeometry=old;
  actorW.phase='arriving';const arriving=sample();
  actorW.phase='leaving';const leaving=sample();
  actorW.phase='camping';const camping=sample();
  actorW.phase='trading';S.time=22;const night=sample();
  S.time=14;actorW.x=MAX-3;const outside=!!traderGlowGuest();
  Object.assign(actorW,stop,{sleepState:'indoors'});const indoor=sample();delete actorW.sleepState;
  const wetTile=Array.from({length:26},(_,i)=>i-13).flatMap(x=>Array.from({length:29},(_,i)=>({x,z:i-12}))).find(q=>own(q.x,q.z)&&wet(q.x,q.z));
  let water=false;if(wetTile){Object.assign(actorW,wetTile);water=!!traderGlowGuest()}
  Object.assign(actorW,stop,{phase:'trading'});dynamicGeometry(performance.now()/1000);drawPlacementOverlay();
  return {day,bounds,hidden,arriving,leaving,camping,night,outside,indoor,water}
 });
 assert.ok(summary.bounds&&summary.day.n>40&&summary.day.max<=52,JSON.stringify(summary));
 for(const phase of ['hidden','arriving','leaving','camping','night','indoor'])assert.equal(summary[phase].n,0,phase);
 assert.equal(summary.outside,false);assert.equal(summary.water,false);
 if(process.env.TRADER_SCREENSHOT)await p.screenshot({path:process.env.TRADER_SCREENSHOT});
 assert.deepEqual(errors,[]);
});
