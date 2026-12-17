'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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

test('night miner lenses reuse the normal mesh and lamp list, and honor the visible cap and quality',async t=>{
 const {p,errors}=await launch(t,true);
 const r=await p.evaluate(()=>{
  const add=i=>Object.assign(newWorker(i),{name:'Miner '+i,gender:'male',hairStyle:0,hairColor:1,skinTone:2,role:'Miner',phase:'work',x:(i-4)*.25,z:1.3,angle:0});
  S.workers=Array.from({length:9},(_,i)=>add(i));const miner=S.workers[0];
  S.time=21.4;target=[0,1,1.3];az=0;el=.55;distance=6;selected=null;adaptiveActorBudget=36;
  const inspect=()=>{const g=dynamicGeometry(1);return {vertices:g.length/9,lenses:dynamicCounts.minerLenses||0,lamps:JSON.stringify(activeLights())}};
  qualityMode='HD';graphics.bloom=true;
  const on=inspect();
  const noLens=testWorker=>{prepareDynamicView();return minerLensColor(testWorker,0,testWorker.x,1,testWorker.z)};
  const conditions=[{phase:'seek',target:null},{sleepState:'going'},{insideMineId:2},{insideMayorHall:true},{x:99}].map(p=>noLens({...miner,...p}));
  graphics.bloom=false;const disabled=inspect();
  graphics.bloom=true;qualityMode='Low';const low=inspect();
  qualityMode='HD';S.time=12;const day=inspect();
  return {on,disabled,low,day,conditions};
 });
 assert.equal(r.on.lenses,6);
 assert.deepEqual(r.disabled,{...r.on,lenses:0});
 assert.equal(r.low.lenses,0);assert.equal(r.day.lenses,0);
 assert.deepEqual(r.conditions,Array(5).fill('#fff3be'));
 assert.deepEqual(errors,[]);
});
