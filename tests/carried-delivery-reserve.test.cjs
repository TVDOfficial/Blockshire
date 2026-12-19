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




for(const mobile of [false,true])test('existing loads fully unload at the depot above automatic and custom limits '+(mobile?'on touch':'on desktop'),{timeout:120000},async t=>{
 const {p,errors}=await launch(t,mobile);
 const initial=await p.evaluate(()=>{
  S.time=11;S.progression.tutorialDismissed=true;
  S.buildings.push({id:41,type:'storage',x:-5.5,z:-3.5,hp:100,progress:1,realm:R(),rotation:0,level:1});
  navRevision++;
  const depot=buildings().find(b=>b.id===41),front=depotFrontApproaches(depot)[0],woodCap=storageAutoCap('wood');
  const overage=43;
  S.storageMaterialLimits={food:25};
  S.r.food=24;S.r.wood=woodCap+overage;
  const w=S.workers[0];Object.assign(w,{x:front.x,z:front.z,role:'Woodcutter',primaryRole:'Woodcutter',phase:'return',carry:{wood:7,food:6}});
  saveGame(true);
  return {woodCap,overage,countBefore:S.harvest}
 });
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal()});
 const out=await p.evaluate(async countBefore=>{
  const w=S.workers[0];
  async function step(stop,ticks=600){for(let i=0;i<ticks&&!stop();i++){S.elapsed+=.06;workerTick(w,.06);if(i%4===0)await new Promise(r=>setTimeout(r,0))}}
  await step(()=>!w.carry);
  const end={cargo:w.carry,wood:S.r.wood,food:S.r.food};
  const bonusFromReward=storeResource('wood',2);const noNewWood=storageIntakeFree('wood')===0;
  const forager=newWorker(4);forager.role='Forager';const noFoodJob=storagePause(forager,.1);
  const stoneRoom=storageIntakeFree('stone');const coin=storeResource('gold',3);
  await step(()=>false,30);renderUI();
  return {bonusFromReward,noNewWood,noFoodJob,end,after:S.harvest-countBefore,queuedReward:S.storageOverflow?.wood,stoneRoom,coin};
 },initial.countBefore);
 const wood=initial.woodCap+initial.overage+7;
 assert.deepEqual(out.end,{cargo:null,wood,food:30});
 assert.equal(out.bonusFromReward,0);assert.ok(out.noNewWood&&out.noFoodJob);assert.equal(out.queuedReward,2);
 assert.equal(out.after,1);assert.ok(out.stoneRoom>0);assert.equal(out.coin,3);
 assert.equal(await p.locator('#resources .resource-wood .resource-cap').innerText(),'/'+initial.woodCap.toLocaleString());
 assert.equal(await p.locator('#resources .resource-food .resource-cap').innerText(),'/25');
 assert.equal(await p.locator('#resources .resource-gold .resource-cap').count(),0);
 assert.equal(await p.locator('#resources .resource-food').getAttribute('title'),'Food 30 / 25');
 assert.deepEqual(errors,[]);
});
