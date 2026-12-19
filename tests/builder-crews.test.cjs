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


for(const mobile of [false,true])test('real '+(mobile?'touch':'desktop')+' browser reserves four distinct builders and measures only onsite labor',async t=>{
 const {p,errors}=await launch(t,mobile);
 const fixture=await p.evaluate(()=>{
  syncJobs=()=>{};S.events=[];S.time=10;S.incoming=null;S.owned.Overworld=['0,0'];S.r.wood=41;S.r.stone=21;
  makeNodes(R()).forEach(n=>{if(own(n.x,n.z))S.depleted[n.id]=1e9});
  S.terrainEdits={};for(let x=-7;x<=7;x++)for(let z=1;z<=7;z++)if(!wet(x,z))S.terrainEdits[R()+':'+x+','+z]=0;
  const b={id:900,type:'storage',x:3,z:4,realm:R(),hp:100,level:1,progress:0,priority:10};
  S.buildings=[b];navRevision++;
  S.workers=Array.from({length:5},(_,i)=>Object.assign(newWorker(i),{role:'Builder',primaryRole:'Builder',x:-1+i*.2,z:4}));
  let a=accessibleApproaches(S.workers[0],b);
  return a.length;
 });
 assert.ok(fixture>=4);
 await p.waitForFunction(()=>{
  S.elapsed+=.05;for(const w of workers())builderTick(w,.05);
  const b=S.buildings[0];
  if(b.progress>=.42)b.progress=.42;
  return workers().filter(w=>w.buildSite===b.id&&w.workingAt===S.elapsed).length===4;
 },null,{timeout:18000,polling:15});
 const result=await p.evaluate(()=>{
  const b=S.buildings[0],crew=workers().filter(w=>w.buildSite===b.id);
  const addresses=crew.map(w=>[w.buildApproach.x,w.buildApproach.z].join(','));
  const measured=[];
  for(let n of [1,2,4,5]){
   b.progress=.1;S.elapsed+=.05;let i=0;
   for(const w of workers()){if(i++<n)builderTick(w,.1)}
   measured.push((b.progress-.1)*constructionTime('storage')/.1);
  }
  const unassigned=workers().find(w=>w.buildSite!==b.id);
  const alternate={id:901,type:'storage',x:-4,z:4,realm:R(),hp:100,level:1,progress:0};S.buildings.push(alternate);;
  unassigned.buildFailures={};builderTick(unassigned,.01);
  const job=unassigned.buildSite;
  // Crossing the completion threshold with four arrivals still runs the normal hook once.
  const capBefore=storageCapacity();b.progress=.999;
  for(const w of crew)builderTick(w,.10);
  const completion={progress:b.progress,capDelta:storageCapacity()-capBefore,entries:S.log.filter(x=>x==='Storage completed.').length};
  S.buildings=S.buildings.filter(q=>q!==b);builderTick(crew[0],.01);
  const cancelled=crew[0].buildSite!==b.id;
  const oldShape=JSON.parse(JSON.stringify(S));return {addresses,measured,job,cancelled,completion,oldShape,resources:[S.r.wood,S.r.stone]};
 });
 assert.equal(new Set(result.addresses).size,4);assert.deepEqual(result.measured.map(n=>Math.round(n)),[1,2,4,4]);
 assert.deepEqual(result.completion,{progress:1,capDelta:750,entries:1});
 assert.equal(result.oldShape.workers.some(w=>Object.keys(w).some(k=>k.startsWith('crew'))),false);
 assert.equal(result.job,901);assert.equal(result.cancelled,true);assert.deepEqual(result.resources,[41,21]);assert.deepEqual(errors,[]);
});
