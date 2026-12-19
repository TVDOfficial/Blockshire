'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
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
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}

test('miner lenses retain their original mesh; local light honors darkness, visibility and quality',async t=>{
 const {p,errors}=await launch(t,true);
 const r=await p.evaluate(()=>{
  const add=i=>Object.assign(newWorker(i),{name:'Miner '+i,gender:'male',hairStyle:0,hairColor:1,skinTone:2,role:'Miner',phase:'work',x:(i-4)*.25,z:1.3,angle:0});
  S.workers=Array.from({length:9},(_,i)=>add(i));const miner=S.workers[0];
  S.time=21.4;target=[0,1,1.3];az=0;el=.55;distance=6;selected=null;adaptiveActorBudget=36;
  const inspect=()=>{const g=dynamicGeometry(1);return {vertices:g.length/9,lenses:dynamicCounts.minerLenses||0,lamps:minerHeadlights().length}};
  qualityMode='HD';graphics.bloom=true;
  const on=inspect();
  const noLens=testWorker=>{prepareDynamicView();return minerLensColor(testWorker,0,testWorker.x,1,testWorker.z)};
  const conditions=[{phase:'seek',target:null},{sleepState:'going'},{insideMineId:2},{insideMayorHall:true},{x:99}].map(p=>noLens({...miner,...p}));
  graphics.bloom=false;const withoutBloom=inspect();
  graphics.bloom=true;qualityMode='Low';const low=inspect();S.time=12;const dayLow=inspect();
  qualityMode='HD';S.time=12;const day=inspect();
  return {on,withoutBloom,low,day,dayLow,conditions};
 });
 assert.equal(r.on.lenses,6);
 assert.equal(r.on.lamps,3);assert.deepEqual(r.withoutBloom,r.on);
 assert.equal(r.low.lamps,1);assert.equal(r.low.lenses,r.on.lenses);assert.ok(r.low.vertices<=r.on.vertices);assert.equal(r.dayLow.lamps+r.dayLow.lenses,0);assert.equal(r.day.lenses+r.day.lamps,0);
 assert.deepEqual(r.conditions,Array(5).fill('#fff3be'));
 assert.deepEqual(errors,[]);
});

test('the renderer casts a warm pool in front of the miner, follows a turn, and emits nothing in daylight',async t=>{
 const {p,errors}=await launch(t);
 const proof=await p.evaluate(()=>{
  // Render the actual Canvas engine, but with an isolated and deterministic ground swatch.
  const x=18,z=-5;S.workers=[];S.buildings=[];target=[x,.2,z];distance=9;el=.85;az=0;qualityMode='HD';graphics.bloom=false;
  const miner=Object.assign(newWorker(101),{role:'Miner',phase:'work',x,z,angle:0});
  const groundMesh=batches(()=>{for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++)cube(x+dx,-.1,z+dz,1,.1,1,'#6c716f')});
  const ctx=renderer.surface.getContext('2d'),render=(time,dir,minerOn)=>{
   S.time=time;prepareDynamicView();if(minerOn)minerLensColor(miner,0,x,0,z,dir);
   for(const k of SCENE_SLOTS)renderer.update(k,k==='terrain'?groundMesh:new Float32Array());
   render.now+=.060;renderer.render(render.now);
   const {width,height}=renderer.surface,project=projectionOverlay(width,height);
   const at=(dx,dz)=>{
    const pos=project([x+dx,0,z+dz]),data=ctx.getImageData(Math.round(pos[0])-2,Math.round(pos[1])-2,5,5).data;
    return [0,1,2].map(k=>Array.from(data).reduce((a,c,i)=>a+(i%4===k?c:0),0)/25)
   };
   return {front:at(0,1.34),back:at(0,-1.34),head:minerHeadlights().map(q=>[q.x,q.y,q.z]),shader: Array.from(lightArray()).filter(c=>Math.abs(c-.62)<.0001).length};
  };
  render.now=performance.now()/1000+1;
  const hd={dark:render(22,0,false),forward:render(22,0,true),backward:render(22,Math.PI,true),day:render(12,0,true),dayWithout:render(12,0,false)};
  qualityMode='Low';render(22,0,false);return {...hd, low:{dark:render(22,0,false),forward:render(22,0,true),day:render(12,0,true),dayWithout:render(12,0,false)}};
 });
 const change=(a,b)=>a.map((n,i)=>n-b[i]);
 const front=change(proof.forward.front,proof.dark.front),back=change(proof.forward.back,proof.dark.back);
 assert.ok(front[0]>8&&front[0]>back[0]+5&&front[0]>front[2],JSON.stringify(proof));
 assert.ok(change(proof.backward.back,proof.dark.back)[0]>back[0]+5,JSON.stringify(proof));
 assert.deepEqual(proof.day,proof.dayWithout);
 assert.ok(proof.forward.head[0][2]>proof.backward.head[0][2]);
 assert.equal(proof.forward.shader,1);assert.equal(proof.day.shader,0);
 assert.equal(proof.low.forward.shader,1);assert.equal(proof.low.day.shader,0);
 assert.ok(change(proof.low.forward.front,proof.low.dark.front)[0]>8,JSON.stringify(proof.low));
 assert.deepEqual(proof.low.day,proof.low.dayWithout);
 assert.deepEqual(errors,[]);
});
