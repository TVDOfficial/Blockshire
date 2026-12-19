'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg|webp)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((q,r)=>{const f=new URL(q.url,'http://x').pathname.slice(1)||'index.html';if(!files.has(f))return r.writeHead(404).end();r.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t,level,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1100,height:700},isMobile:mobile,hasTouch:mobile});t.after(()=>ctx.close());
 const errors=[];await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(([seed,level])=>{
  if(localStorage.getItem('blockshire-save-v2'))return;
  Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false,time:9,seq:1000,realm:'Overworld',realmGovernment:{rank:1},storageMaterialLimits:{},events:[],discoveries:[]});
  Object.assign(seed.progression,{chapter:1,tutorialDismissed:true});
  Object.assign(seed.r,{wood:20,stone:0,food:40,ore:0,redstone:0});
  seed.owned.Overworld=['0,0'];seed.roads=[];
  seed.buildings=[{id:900,type:'mine',realm:'Overworld',x:-4,z:3,progress:1,hp:100,level,rotation:0}];
  const base=seed.workers[0];
  seed.workers=[{...base,id:1,name:'Ada',role:'Miner',primaryRole:'Miner',workplaceId:900,x:0,z:4,homeId:null,phase:'seek',carry:null,autoBuild:false,previous:null,sleepState:null,ageStage:'adult'}];
  for(let x=-8;x<=8;x++)for(let z=-5;z<=8;z++){seed.cleared['Overworld:'+x+','+z]=true;(seed.terrainEdits??={})['Overworld:'+x+','+z]=0}
  localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
 },[fixture,level]);
 const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();
  window.run=async(seconds,until=()=>false)=>{for(let i=0;i<seconds/.1;i++){S.elapsed+=.1;S.time=10;tickMineCarts(.1);workerTick(S.workers[0],.1);if(until())return true;if(i%12===0)await new Promise(r=>setTimeout(r,1))}return false}
 });
 return {p,errors};
}

for(const level of [1,2,3])test('A full Redstone store never halts a level '+level+' mine, and resumes when it has room',{timeout:120000},async t=>{
 const {p,errors}=await launch(t,level);
 const full=await p.evaluate(async()=>{
  S.r.redstone=storageAutoCap('redstone');const before={...S.r};
  const delivered=await run(260,()=>S.r.stone>before.stone&&S.r.ore>before.ore&&S.workers[0].phase!=='return');
  const b=S.buildings[0];selectBuilding(b.id);
  return {delivered,redstone:S.r.redstone-before.redstone,overflow:S.storageOverflow?.redstone||0,cart:mineLoad(b).redstone||0,note:mineInspector(b),why:S.workers[0].waitReason}
 });
 assert.equal(full.delivered,true,JSON.stringify(full));
 assert.deepEqual([full.redstone,full.overflow,full.cart],[0,0,0]);
 assert.match(full.note,/Redstone storage full[\s\S]*keep bringing up stone and ore/);
 const resumed=await p.evaluate(async()=>{S.r.redstone=0;return await run(260,()=>S.r.redstone>0)});
 assert.equal(resumed,true);
 assert.deepEqual(errors,[]);
});

test('A cart already holding blocked redstone goes back down and the mine keeps producing',{timeout:120000},async t=>{
 const {p,errors}=await launch(t,2);
 const r=await p.evaluate(async()=>{
  const b=S.buildings[0];S.r.redstone=storageAutoCap('redstone');b.mineLoad={redstone:9};b.cart={state:'ready',progress:0};
  const ok=await run(260,()=>S.r.stone>0&&S.workers[0].phase!=='return');
  const kept=mineLoad(b).redstone;
  S.r.redstone=0;const collected=await run(200,()=>S.r.redstone>=9);
  return {ok,kept,collected}
 });
 assert.deepEqual(r,{ok:true,kept:9,collected:true});assert.deepEqual(errors,[]);
});

test('The mine only stops once nothing fits, naming every full material',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,1);
 const r=await p.evaluate(async()=>{
  for(const k of ['stone','ore','redstone'])S.r[k]=storageAutoCap(k);
  const before={...S.r};await run(40);
  return {same:['stone','ore','redstone'].every(k=>S.r[k]===before[k]),why:S.workers[0].waitReason,note:mineInspector(S.buildings[0])}
 });
 assert.equal(r.same,true);assert.match(r.why,/stone, ore and redstone storage full/i);assert.match(r.note,/mine is paused/);assert.deepEqual(errors,[]);
});

test('A redstone seam is still worth mining when the stone around it has nowhere to go',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,1);
 const r=await p.evaluate(()=>{
  S.r.stone=storageAutoCap('stone');
  const seam={type:'redstone',id:'x',x:1,z:1},stone={type:'stone',id:'y',x:1,z:1},empty={...roomyHarvest(stone)};
  S.r.stone=0;S.r.ore=storageAutoCap('ore');const noOre=roomyHarvest(stone);S.r.stone=storageAutoCap('stone');
  return {seam:roomyHarvest(seam),fits:storageFits(roomyHarvest(seam)),stone:storageFits(empty),noOre}
 });
 assert.deepEqual(r,{seam:{redstone:5},fits:true,stone:false,noOre:{stone:6}});assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('The inspector keeps naming the blocked main job while a backup job runs on '+(mobile?'phone':'desktop'),{timeout:90000},async t=>{
 const {p,errors}=await launch(t,1,mobile);
 await p.evaluate(()=>{
  const w=S.workers[0];S.storageMaterialLimits={stone:5,ore:0,redstone:0};S.r.stone=5;
  Object.assign(w,{backupRole:'Woodcutter',backupManual:true});
  if(!switchBackup(w,'Woodcutter'))throw Error('backup did not start');
  inspectWorker(w.id);
 });
 const note=p.locator('#selection .main-job-paused');await note.waitFor();
 assert.match(await note.innerText(),/Main job paused · Miner\s+Stone, ore and redstone storage full\. Raise the stone, ore and redstone limit/i);
 assert.match(await p.locator('#selection').innerText(),/Working as Woodcutter/);
 await p.evaluate(()=>{const w=S.workers[0];S.storageMaterialLimits={};switchBackup(w,'Miner',true);renderSelection(true)});
 assert.equal(await note.count(),0);assert.deepEqual(errors,[]);
});
