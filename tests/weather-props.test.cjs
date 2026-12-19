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

test('weather prop geometry is bounded, respects clear and Low, and adds no environmental lights',async t=>{
 const {p,errors}=await launch(t,true);
 const r=await p.evaluate(()=>{
  syncJobs=()=>{};S.time=14;target=[0,1,.8];az=0;el=.55;distance=8;adaptiveActorBudget=36;qualityMode='HD';graphics.bloom=true;
  S.workers=Array.from({length:12},(_,i)=>Object.assign(newWorker(i),{role:'Builder',phase:'work',x:(i-6)*.25,z:.95,hairStyle:0,hairColor:1,skinTone:2}));
  S.buildings=Array.from({length:6},(_,i)=>({type:'lamp',id:100+i,x:(i-3)*.5,z:2,realm:R(),hp:100,progress:1}));
  let weather={rain:0,fog:0};window.ambientWeather=()=>weather;
  const inspect=()=>{const g=dynamicGeometry(90);return {v:g.length/9,c:dynamicCounts.rainCapes||0,f:dynamicCounts.fogLenses||0,l:JSON.stringify(activeLights())}};
  const clear=inspect();weather={rain:1,fog:1};const wet=inspect();qualityMode='Low';const low=inspect();qualityMode='Auto';adaptiveActorBudget=18;const adaptive=inspect();adaptiveActorBudget=36;qualityMode='HD';graphics.bloom=false;const noGlow=inspect();
  return {clear,wet,low,adaptive,noGlow};
 });
 assert.deepEqual([r.clear.c,r.clear.f,r.low.c,r.low.f,r.adaptive.c,r.adaptive.f,r.noGlow.f],[0,0,0,0,0,0,0]);
 assert.deepEqual([r.wet.c,r.wet.f],[8,4]);
 assert.equal(r.wet.v-r.clear.v,720);assert.equal(r.clear.l,r.wet.l);
 assert.deepEqual(errors,[]);
});
