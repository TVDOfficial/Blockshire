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



async function runCase(p,kind){return p.evaluate(async kind=>{
 const world=R();S.day=1;S.time=10;S.elapsed=100;S.events=[];S.owned.Overworld=['0,0','-1,0','-2,0'];
 const house=(id,x,z,rotation=0)=>({id,type:'house',x,z,rotation,realm:world,hp:100,fire:0,progress:1,level:1});
 const cottage=house(16,-14.5,-5.5);cottage.level=3;cottage.hp=50.58;
 const hall={...house(50,0,-.35),type:'civic'};
 S.buildings=[cottage,hall,house(111,-18.5,-10.5,2),house(112,-14.5,-10.5,2),house(113,-10.5,-10.5,2),{...house(117,-10.5,-5.5),type:'storage',level:2}];
 S.seq=200;S.progression.tutorialDismissed=true;Object.assign(S.r,{wood:70,stone:70});navRevision++;
 const w=newWorker(2);S.workers=[w];
 const origin=['near','exact edge'].includes(kind)?{x:-13.090576470397298,z:-2.9184811766424326}:{x:4,z:-18};
 if(!['near','exact edge'].includes(kind)){
  for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++)if(Math.max(Math.abs(x),Math.abs(z))===2){
    if(kind==='connected'&&x===0&&z===2)continue;
    S.buildings.push({...house(S.seq++,origin.x+x,origin.z+z),type:'wall'});
  }navRevision++;
 }
 Object.assign(w,{...origin,role:'Builder',primaryRole:'Builder',backupRole:'Smith',workplaceId:null,buildSite:cottage.id,movedAt:S.elapsed});
 if(kind==='exact edge')Object.assign(w,{buildApproach:{x:-13.2,z:-2.82},buildRouteRevision:navRevision,route:[{x:-13,z:-3},{x:-13.2,z:-2.82}],routeKey:routeKeyFor({x:-13.2,z:-2.82})});
 const frontChecks=[[-14.5,-5.5,0,-13.2,-2.82],[9.5,-10.5,2,10.8,-13.18],[21.5,-10.5,2,20.2,-13.18],[17.5,-10.5,2,16.2,-13.18],[13.5,-10.5,2,12.2,-13.18]].map(([x,z,rotation,px,pz])=>builderAtFront(house(16,x,z,rotation),{x:px,z:pz}));
 const exact=kind!=='exact edge'||frontChecks.every(Boolean);if(!exact)return {frontChecks};
 const started=S.elapsed;let rescue=0,elapsed=null,max=0;
 for(let i=0;i<520&&cottage.hp<100;i++){
  S.elapsed+=.25;builderTick(w,.25);max=Math.max(max,dist2(w,origin));
  if(w.civicRescueAt&&!rescue){elapsed=S.elapsed-started;rescue=1}
  if(i%3===0)await new Promise(r=>setTimeout(r,6));
 }
 return {rescue,elapsed,max,hp:cottage.hp,start:origin,at:{x:w.x,z:w.z},walk:w.walkDistance,role:w.primaryRole,backup:w.backupRole,reason:w.waitReason,hall:hallStorageApproaches(),log:S.log.slice(0,6)}
},kind)}
for(const kind of ['near','connected','isolated','exact edge'])test('Builder route recovery: '+kind,{timeout:65000},async t=>{
 const {p,errors}=await launch(t),r=await runCase(p,kind);
 assert.equal(r.hp,100,JSON.stringify(r));assert.equal(r.rescue,kind==='isolated'?1:0,JSON.stringify(r));
 if(r.rescue)assert(r.elapsed>=30&&r.walk>5,JSON.stringify(r));
 assert.equal(r.role,'Builder');assert.equal(r.backup,'Smith');assert.deepEqual(errors,[]);
});
