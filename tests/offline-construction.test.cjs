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
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','on');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}


for(const mobile of [false,true])test('older save completes reachable construction once after eligible downtime on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const seed=await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{role:'Builder',primaryRole:'Builder',x:0,z:3,hp:100,carry:null});delete w.sleepState;
  S.time=10;S.incoming=null;S.events=[];
  const b={id:905,type:'storage',realm:'Overworld',hp:100,x:4,z:3,level:1,progress:.20};S.buildings=[b];
  let chosen=null;
  for(let x=-6;x<=6&&!chosen;x++)for(let z=2;z<=7&&!chosen;z++){
   b.x=x;b.z=z;clearWorkerRoute(w);
   const ap=accessibleApproaches(w,b).find(a=>offlinePath(a,a)&&Math.hypot(a.x-x,a.z-z)<4);
   if(ap)chosen=ap;
  }
  if(!chosen)throw Error('fixture has no reachable approach');
  w.x=chosen.x;w.z=chosen.z;clearWorkerRoute(w);
  if(!accessibleApproaches(w,b).some(a=>offlinePath(w,a)))throw Error('recheck failed');
  S.progression.guideWelcome=true;S.r.wood=25;S.r.food=8;
  saveGame(true);
  const old=JSON.parse(localStorage.getItem(KEY));delete old.lastOfflineReport;
  old.offlineAt=Date.now()-9*3600000;old.offlineEligible=true;
  localStorage.setItem(KEY,JSON.stringify(old));loadingReplacementSave=true;
  return {capacity:storageCapacity(),elapsed:S.elapsed,food:S.r.food,time:S.time};
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome home',exact:true}).waitFor({timeout:25000});
 await p.getByText('Completed:',{exact:false}).waitFor();
 await p.getByText('1 order finished · 0 orders still in progress',{exact:true}).waitFor();
 const result=await p.evaluate(()=>{
  speed=0;const b=S.buildings.find(q=>q.id===905),r=S.lastOfflineReport;
  return {progress:b.progress,cap:storageCapacity(),work:r.workSeconds,orders:r.orders,food:S.r.food,elapsed:S.elapsed,time:S.time,count:life().reports.length}
 });
 assert.equal(result.progress,1);assert.equal(result.cap,seed.capacity+750);assert.equal(result.work,60);
 assert.deepEqual(result.orders,[{name:'Storage',completed:true,percent:100}]);assert.equal(result.food,seed.food);
 assert.equal(result.elapsed,seed.elapsed);assert.equal(result.time,seed.time);
 await p.getByRole('button',{name:'Continue playing',exact:true}).click();
 await p.reload({waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>renderer?.name);
 const twice=await p.evaluate(()=>({cap:storageCapacity(),n:life().reports.length,entries:S.log.filter(line=>line==='Storage completed.').length}));
 assert.deepEqual(twice,{cap:result.cap,n:result.count,entries:1});assert.deepEqual(errors,[]);
});
test('hidden return reports a partial upgrade, then finishes once; disabled or paused visits do not build',async t=>{
 const {p,errors}=await launch(t,false);
 const result=await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{role:'Builder',primaryRole:'Builder',x:0,z:3,hp:100,carry:null});delete w.sleepState;
  S.events=[];S.time=10;S.incoming=null;
  const b={id:908,type:'storage',realm:'Overworld',hp:100,x:4,z:3,level:1,progress:1,upgrade:{to:2,progress:.05}};S.buildings=[b];
  let site=null;
  for(let x=-6;x<=6&&!site;x++)for(let z=2;z<=7&&!site;z++){
   b.x=x;b.z=z;site=accessibleApproaches(w,b).find(a=>offlinePath(a,a)&&Math.hypot(a.x-x,a.z-z)<4);
  }
  if(!site)throw Error('fixture has no reachable approach');
  Object.assign(w,site);
  function visit(seconds,playing=true,enabled=true){
   speed=playing?1:0;backgroundEnabled=enabled;
   suspendBackground();awaySince=Date.now()-seconds*1000;
   saveGame(true);
   const eligible=JSON.parse(localStorage.getItem(KEY)).offlineEligible;
   resumeBackground();
   speed=0;closeModal();return {report:S.lastOfflineReport,eligible};
  }
  const paused=visit(600,false),disabled=visit(600,true,false),part=visit(480);
  const snapshot={level:b.level,progress:b.upgrade.progress,cap:storageCapacity(),partial:part.report.orders[0]};
  const finished=visit(7200),cap=storageCapacity(),count=life().reports.length;resumeBackground();
  return {paused,disabled,snapshot,finished,level:b.level,cap,count,countAgain:life().reports.length};
 });
 assert.equal(result.paused.eligible,false);assert.match(result.paused.report.reason,/paused/);
 assert.equal(result.disabled.eligible,false);assert.match(result.disabled.report.reason,/disabled/);
 assert.equal(result.snapshot.level,1);assert.ok(result.snapshot.progress>.05&&result.snapshot.progress<1);
 assert.equal(result.snapshot.partial.name,'Storage upgrade');assert.equal(result.snapshot.partial.completed,false);
 assert.equal(result.finished.report.orders[0].completed,true);assert.equal(result.level,2);
 assert.equal(result.cap,result.snapshot.cap+1050);assert.equal(result.countAgain,result.count);assert.deepEqual(errors,[]);
});
