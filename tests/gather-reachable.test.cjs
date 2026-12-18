'use strict';
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');

const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
  'save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg','hud-layout.js','walk-ui.css']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let browser,server,origin;
before(async()=>{
  server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(req.method!=='GET'||!allowed.has(name)){res.writeHead(404).end();return}
    try{
      const bytes=await fs.readFile(path.join(root,name));
      res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(bytes);
    }catch{res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));});


const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
async function start(t,mobile,farOnly){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(({seed,farOnly})=>{
  if(localStorage.getItem('blockshire-save-v2'))return;
  const house={id:70,type:'house',x:1.5,z:-6.5,level:1},warehouse={id:71,type:'storage',x:2.5,z:3.5,level:1},barracks={id:72,type:'barracks',x:7,z:4,level:1},farm={id:73,type:'farm',x:-8,z:-6,level:1};
  Object.assign(seed,{time:10,day:3,elapsed:500,offlineEligible:false,offlineAt:Date.now(),seq:150,incoming:null,arrivalDue:null,nextEvent:1e7});
  seed.buildings=[house,warehouse,barracks,farm].map(b=>({...b,hp:100,progress:1,fire:0,realm:'Overworld',rotation:0}));
  seed.roads=[];seed.owned.Overworld=['0,0','-1,0','1,0'];seed.depleted={};
  Object.assign(seed.r,{wood:10,stone:10,food:17});seed.progression.tutorialDismissed=true;
  const w=seed.workers[0];Object.assign(w,{x:3.15,z:6.18,role:'Woodcutter',primaryRole:'Woodcutter',backupRole:farOnly?'Farmer':null,backupManual:true,homeId:70,autoBuild:false,carry:null,target:null,phase:'seek'});
  localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
  localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
  localStorage.setItem('blockshire-save-v2-background','off');
 },{seed:fixture,farOnly});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.locator('button[data-speed="0"]:visible').first().press('Enter');
 return {p,errors};
}
for(const mobile of [false,true])test((mobile?'phone':'desktop')+' lands on a reachable in-range tree despite a closer disconnected tree and changing road revision',{timeout:40000},async t=>{
 const {p,errors}=await start(t,mobile,false);
 const result=await p.evaluate(async()=>{
  let w=S.workers[0],near='Overworld:-3,15',far='Overworld:-13,3';
  for(const n of makeNodes(R()))if(n.type==='wood'&&n.id!==near&&n.id!==far)S.depleted[n.id]=S.elapsed+10000;
  navRevision++;
  const found=gatheringCandidates(w,w.role).map(n=>n.id);
  if(found.length!==2||!found.includes(near)||!found.includes(far))throw Error('fixture trees missing '+found);
  const choice=[];const pre=S.r.wood;
  for(let i=0;i<1100&&S.r.wood===pre;i++){
   // Intermittent route cache revisions from unrelated dirt-road work.
   if(i===35||i===67||i===103)navRevision++;
   S.elapsed+=.06;workerTick(w,.06);
   if(w.target&&!choice.includes(w.target.id))choice.push(w.target.id);
   if(i%4===0)await new Promise(r=>setTimeout(r,0))
  }
  const reports=workerStatus(w);
  return {gained:S.r.wood-pre,choice,reports,position:[w.x,w.z]};
 });
 assert(result.gained>=7,JSON.stringify(result));
 assert.deepEqual(result.choice,['Overworld:-13,3']);
 assert.deepEqual(errors,[]);
});

test('disconnected primary trees allow Farmer backup; opening access makes Woodcutter ready again',{timeout:45000},async t=>{
 const {p,errors}=await start(t,true,true);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0],blocked='Overworld:-3,15',accessible='Overworld:-13,3';
  for(const n of makeNodes(R()))if(n.type==='wood'&&n.id!==blocked)S.depleted[n.id]=S.elapsed+10000;
  navRevision++;
  const reports=new Set();
  for(let i=0;i<1600&&!w.backupActive;i++){
   S.elapsed+=.07;workerTick(w,.07);
   reports.add(workerStatus(w));
   if(i%3===0)await new Promise(r=>setTimeout(r,0))
  }
  const backup=[w.backupActive,w.role,w.primaryRole];
  // New, genuinely accessible in-range timber after an access/depletion revision.
  delete S.depleted[accessible];navRevision++;
  for(let i=0;i<1500&&w.role!=='Woodcutter';i++){
   S.elapsed+=.07;workerTick(w,.07);
   if(i%3===0)await new Promise(r=>setTimeout(r,0))
  }
  return {backup,after:w.role,report:[...reports],range:validNode({x:-60,z:60,id:'not-local',type:'wood'},false,wildHarvestRange(w))};
 });
 assert.deepEqual(result.backup,[true,'Farmer','Woodcutter']);
 assert.equal(result.after,'Woodcutter',JSON.stringify(result));
 assert.equal(result.range,false);
 assert(result.report.some(s=>s.includes('No safe route to an in-range resource')),JSON.stringify(result));
 assert.deepEqual(errors,[]);
});

test('a newly completed river crossing makes the existing in-range timber route valid',{timeout:35000},async t=>{
 const {p,errors}=await start(t,false,false);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0],id='Overworld:-3,15';
  for(const n of makeNodes(R()))if(n.type==='wood'&&n.id!==id)S.depleted[n.id]=S.elapsed+10000;
  navRevision++;
  for(let i=0;i<500&&!w.waitReason?.startsWith('No safe route');i++){S.elapsed+=.07;workerTick(w,.07);if(i%3===0)await new Promise(r=>setTimeout(r,0))}
  const before=w.waitReason;
  const bridge=[];for(let z=10;z<=16;z++){const tile={type:'bridge',x:0,z,realm:'Overworld',progress:1,hp:100,level:1,rotation:0};bridge.push(tile);S.roads.push(tile)}
  navRevision++;
  let targeted=false,crossed=false;const wood=S.r.wood;
  for(let i=0;i<1700&&S.r.wood===wood;i++){
   S.elapsed+=.06;workerTick(w,.06);
   if(w.target?.id===id)targeted=true;
   if(Math.round(w.x)===0&&wet(0,Math.round(w.z))&&bridgeAt(0,Math.round(w.z)))crossed=true;
   if(i%3===0)await new Promise(r=>setTimeout(r,0));
  }
  return {before,targeted,crossed,gained:S.r.wood-wood,wait:workerStatus(w)};
 });
 assert.match(result.before,/No safe route/);
 assert(result.targeted&&result.crossed&&result.gained>=7,JSON.stringify(result));
 assert.deepEqual(errors,[]);
});
