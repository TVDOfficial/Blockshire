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
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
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
 await p.evaluate(()=>{speed=0}); // Tests below drive the simulation and advance elapsed explicitly.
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

test('inside plots beat nearer outside resources for each routine job, and reserved or depleted locals fall back',{timeout:45000},async t=>{
 const {p,errors}=await start(t,false,false);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0];S.owned.Overworld=['0,0'];S.roads=[];const outcome=[];
  for(const [role,types] of [['Woodcutter',['wood']],['Miner',['stone','ore','redstone']],['Forager',['food']]]){
   S.depleted={};S.cleared={};
   setRole(w,role);Object.assign(w,{x:6.05,z:1.1,phase:'seek',target:null,timer:0});navRevision++;
   const ready=n=>gatheringApproaches(w,n).some(p=>{const route=exactRoute(w,p);return route!==null&&(dist2(route.at(-1)||w,p)<.22)});
   const list=makeNodes(R()).filter(n=>types.includes(n.type)&&validNode(n,false,wildHarvestRange(w)));
   const reachableLocal=list.filter(n=>own(n.x,n.z)).sort((a,b)=>dist2(w,b)-dist2(w,a)).find(ready);
   const reachableOutside=list.filter(n=>!own(n.x,n.z)).sort((a,b)=>dist2(w,a)-dist2(w,b)).find(ready);
   if(!reachableLocal||!reachableOutside||dist2(w,reachableOutside)>=dist2(w,reachableLocal))throw Error(role+' needs near outside and far inside '+JSON.stringify([reachableLocal,reachableOutside]));
   for(const n of makeNodes(R()))if(types.includes(n.type)&&n!==reachableLocal&&n!==reachableOutside)S.depleted[n.id]=S.elapsed+10000;
   navRevision++;
   async function choose(){
    for(let i=0;i<900;i++){
     S.elapsed+=.07;const v=nextGatheringJob(w,gatheringCandidates(w,role));
     if(v)return v.id;
     if(i%3===0)await new Promise(r=>setTimeout(r,0))
    }
    return w.waitReason
   }
   const first=await choose();
   const peer=newWorker(88);Object.assign(peer,{role,primaryRole:role,backupRole:'Builder',phase:'work',target:{...reachableLocal,approach:{x:7,z:2}}});S.workers.push(peer);
   const reserved=await choose();S.workers.pop();
   S.depleted[reachableLocal.id]=S.elapsed+1000;
   const depleted=await choose();
   // Acquiring the outside plot immediately moves the still-eligible source into the local tier.
   S.owned.Overworld.push(tile(reachableOutside.x,reachableOutside.z));navRevision++;
   const claimed=await choose();
   if(!own(reachableOutside.x,reachableOutside.z))throw Error('claim did not change resource tier');
   S.owned.Overworld=['0,0'];navRevision++;
   outcome.push({role,first,reserved,depleted,claimed,local:reachableLocal.id,outside:reachableOutside.id})
  }
  return outcome
 });
 for(const r of result){
  assert.equal(r.first,r.local,JSON.stringify(r));
  assert.equal(r.reserved,r.outside,JSON.stringify(r));
  assert.equal(r.depleted,r.outside,JSON.stringify(r));
  assert.equal(r.claimed,r.outside,JSON.stringify(r));
 }
 assert.deepEqual(errors,[]);
});

test('an inaccessible owned tree never keeps a worker from delivering reachable nearby outside timber on touch',{timeout:45000},async t=>{
 const {p,errors}=await start(t,true,false);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0],inside='Overworld:-3,15',outside='Overworld:-13,3';S.owned.Overworld=['0,0','0,1'];
  for(const n of makeNodes(R()))if(n.type==='wood'&&n.id!==inside&&n.id!==outside)S.depleted[n.id]=S.elapsed+10000;
  navRevision++;
  const eligibility=gatheringCandidates(w,'Woodcutter').map(n=>[n.id,own(n.x,n.z)]).sort();
  const start=S.r.wood,targets=new Set();
  for(let i=0;i<1450&&S.r.wood===start;i++){
   if(i===25||i===109)navRevision++;
   S.elapsed+=.07;workerTick(w,.07);if(w.target)targets.add(w.target.id);
   if(i%4===0)await new Promise(r=>setTimeout(r,0))
  }
  return {eligibility,targets:[...targets],gain:S.r.wood-start,wait:w.waitReason};
 });
 assert.deepEqual(result.eligibility,[['Overworld:-13,3',false],['Overworld:-3,15',true]]);
 assert.deepEqual(result.targets,['Overworld:-13,3'],JSON.stringify(result));
 assert.ok(result.gain>=7,JSON.stringify(result));
 assert.deepEqual(errors,[]);
});

test('automatic livestock collection ignores even nearer outside livestock, pens and active hunt targets; hunting stays explicit',async t=>{
 const {p,errors}=await start(t,true,false);
 const result=await p.evaluate(()=>{
  S.owned.Overworld=['0,0'];S.time=10;
  const pen={id:401,type:'pen',realm:R(),x:2,z:1,rotation:0,progress:1,hp:100,level:1,animals:1,livestock:['cow']};
  S.buildings.push(pen);navRevision++;
  const w=S.workers[0];if(!setRole(w,'Herder'))throw Error('Herder assignment blocked');
  Object.assign(w,{x:6,z:4,phase:'seek'});w.workplaceId=pen.id;
  const all=animalList().filter(a=>!a.pen);if(all.length<3)throw Error('Need natural fixture animals');
  for(const a of all)Object.assign(a,{x:9.5,z:5,wait:S.elapsed+100});
  const [outside,local,hunted]=all;
  Object.assign(outside,{x:8.6,z:4});Object.assign(local,{x:1,z:5.5});Object.assign(hunted,{x:4.2,z:4});
  const hunter=newWorker(99);hunter.huntOrder={animal:hunted.id,stage:'travel'};S.workers.push(hunter);
  herderTick(w,.05);const first=w.herd?.animal;cancelHerd(w);
  local.x=8.8;herderTick(w,.05);const noEligible=!w.herd;
  const prey=animalList().filter(a=>!a.pen).map(a=>a.id);
  const automaticHunt=!!w.huntOrder;
  return {outside:outside.id,local:local.id,hunted:hunted.id,first,noEligible,automaticHunt,live:prey.includes(outside.id)&&prey.includes(local.id)&&prey.includes(hunted.id),penned:pen.animals}
 });
 assert.equal(result.first,result.local,JSON.stringify(result));
 assert.ok(result.noEligible&&!result.automaticHunt&&result.live,JSON.stringify(result));
 assert.equal(result.penned,1);
 assert.deepEqual(errors,[]);
});

test('a deliberate surface-resource order still overrides ordinary targeting',{timeout:35000},async t=>{
 const {p,errors}=await start(t,false,false);
 const request=await p.evaluate(()=>{
  const w=S.workers[0];S.time=10;delete w.huntOrder;delete w.sleepState;
  const owned=makeNodes(R()).filter(n=>n.type==='stone'&&resourceOverlapsOwned(n)&&!harvestRestriction(n));
  const target=owned.find(n=>gatheringApproaches(w,n).some(p=>exactRoute(w,p)!==null));
  if(!target)throw Error('Need a real owned stone deposit');
  selected={kind:'resource',id:target.id};revealInspector();renderUI();
  return {id:target.id,worker:w.id};
 });
 await p.getByRole('button',{name:'Mine deposit',exact:true}).click();
 const result=await p.evaluate(async({id,worker})=>{
  const w=S.workers.find(v=>v.id===worker);
  const targets=gatheringCandidates(w,w.role).map(n=>n.id);
  const pre=S.r.stone,initial=w.manualOrder?.id;
  for(let i=0;i<1250&&w.manualOrder;i++){
   S.elapsed+=.07;workerTick(w,.07);
   if(i%4===0)await new Promise(r=>setTimeout(r,0))
  }
  return {target:id,initial,targets,cleared:!!S.cleared[id],previous:w.role,gained:S.r.stone-pre,manual:!!w.manualOrder}
 },request);
 assert.equal(result.initial,result.target);
 assert.deepEqual(result.targets,[result.target]);
 assert.ok(result.cleared&&result.gained>0&&!result.manual,JSON.stringify(result));
 assert.equal(result.previous,'Woodcutter');
 assert.deepEqual(errors,[]);
});

test('An empty Woodcutter at the reported storage-door coordinates walks a real wide detour instead of rejecting close timber',async t=>{
 const {p,errors}=await start(t,false,false);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0];S.day=22;S.time=18.84;S.r.wood=40;S.owned.Overworld=['0,0','-1,0','1,0','-2,0','0,-1','-1,-1'];
  S.buildings=[[-6.5,-5.5],[-10.5,-5.5]].map(([x,z],id)=>({id:id+4,type:'storage',x,z,realm:R(),level:2,progress:1,hp:100,rotation:0}));
  for(let x=-25;x<=17;x++)S.buildings.push({id:300+x,type:'wall',x,z:-9,realm:R(),level:1,progress:1,hp:100});
  Object.assign(w,{x:-5.444939290802783,z:-3.21,homeId:null,role:'Woodcutter',primaryRole:'Woodcutter',carry:null,target:null,phase:'seek'});clearWorkerRoute(w);
  S.roads=[];S.cleared={};S.depleted={};
  const target=baseNodes('Overworld').find(n=>n.type==='wood'&&n.x>=-11&&n.x<=1&&n.z<=-13&&n.z>=-19);
  if(!target)throw Error('Expected tree behind the old dense building row');
  for(const n of baseNodes('Overworld'))if(n!==target)S.cleared[n.id]=true;
  navRevision++;const old=()=>requestLandRoute(w,gatheringApproaches(w,target)[0]);
  while(!old()?.done)await new Promise(r=>setTimeout(r,5));
  const local=!!old()?.result?.final;let selected=false,maxStep=0,range=0,t=0,previous={x:w.x,z:w.z};
  for(;t<1300&&S.r.wood===40;t++){
   S.elapsed+=.10;workerTick(w,.10);
   if(w.target?.id===target.id){selected=true;range=Math.max(range,w.target?.approachRadius||0)}
   maxStep=Math.max(maxStep,dist2(w,previous));previous={x:w.x,z:w.z};
   if(t%3===0)await new Promise(r=>setTimeout(r,2));
  }
  return {local,selected,range,maxStep,gain:S.r.wood-40,status:workerStatus(w),xy:[w.x,w.z],ticks:t}
 });
 assert.equal(result.local,false);assert.equal(result.selected,true,JSON.stringify(result));assert.ok(result.range>=44);
 assert.ok(result.maxStep<=.35,JSON.stringify(result));assert.ok(result.gain>=7,JSON.stringify(result));assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test((mobile?'Phone':'Desktop')+' timber wait stages safely and shows the real Tree Farm and Backup controls',async t=>{
 const {p,errors}=await start(t,mobile,false),act=l=>mobile?l.tap():l.click();
 const parked=await p.evaluate(async()=>{
  const w=S.workers[0];const stock=S.r.wood;S.time=12;S.events=[];S.progression.chapter=1;
  S.buildings=S.buildings.filter(b=>b.type!=='storage');
  S.buildings.push({id:402,type:'storage',x:-6.5,z:-5.5,realm:R(),level:2,hp:100,progress:1,rotation:0});
  const farm={id:403,type:'treefarm',x:-12,z:-1.5,realm:R(),level:1,hp:100,progress:1,rotation:0,timberReady:S.elapsed+800};
  S.buildings.push(farm);for(const n of baseNodes('Overworld'))S.cleared[n.id]=true;navRevision++;
  Object.assign(w,{x:-5.444939290802783,z:-3.21,role:'Woodcutter',primaryRole:'Woodcutter',backupRole:null,carry:null,target:null,phase:'seek'});clearWorkerRoute(w);
  const from={x:w.x,z:w.z};let maxStep=0,walked=false;
  for(let i=0;i<400&&!timberWaiting.get(w)?.parked;i++){
   const prev={x:w.x,z:w.z};S.elapsed+=.10;workerTick(w,.10);
   maxStep=Math.max(maxStep,dist2(w,prev));walked||=!!timberWaiting.get(w)?.point;
   if(i%3===0)await new Promise(r=>setTimeout(r,3))
  }
  inspectWorker(w.id);
  return {stock,after:S.r.wood,carry:w.carry,parked:!!timberWaiting.get(w)?.parked,walked,step:maxStep,d:dist2(from,w),civic:dist2(w,townPosition()),depot:dist2(w,depotFrontApproaches(buildings().find(b=>b.id===402))[0]),id:w.id};
 });
 assert.ok(parked.walked&&parked.parked&&parked.step<=.35&&parked.d>2&&parked.civic<8&&parked.depot>=2.2,JSON.stringify(parked));
 assert.equal(parked.after,parked.stock);assert.equal(parked.carry,null);
 const panel=p.locator('#selection');
 await panel.getByText('No available timber source in gathering range.',{exact:true}).waitFor();
 await panel.getByText('Waiting beside the town square.',{exact:true}).waitFor();
 await panel.getByText(/Tree Farm regrowing/).waitFor();
 await act(panel.getByRole('button',{name:'Locate Tree Farm',exact:true}));assert.equal(await p.evaluate(()=>selected.id),403);
 await p.evaluate(id=>inspectWorker(id),parked.id);
 await act(panel.getByRole('button',{name:'No backup · Choose backup',exact:true}));
 assert.equal(await panel.locator('[data-job-control=backup]').getAttribute('aria-pressed'),'true');
 const after=await p.evaluate(async ({id,stock})=>{
  const w=S.workers.find(v=>v.id===id);buildings().find(b=>b.id===403).timberReady=S.elapsed-.01;
  let target=false;
  for(let i=0;i<550&&S.r.wood===stock;i++){S.elapsed+=.12;workerTick(w,.12);target||=w.target?.building==='treefarm';if(i%3===0)await new Promise(r=>setTimeout(r,3))}
  return {target,stock:S.r.wood,waiting:timberWaiting.has(w),cargo:w.carry};
 },{id:parked.id,stock:parked.stock});
 assert.ok(after.target&&after.stock>parked.stock&&!after.waiting&&!after.cargo,JSON.stringify(after));
 await p.evaluate(id=>{const w=S.workers.find(v=>v.id===id);w.backupRole='Forager';switchBackup(w,'Forager');inspectWorker(id)},parked.id);
 await panel.getByText(/Working backup: Forager/).first().waitFor();
 assert.deepEqual(errors,[]);
});

test('An actually available manual backup starts before civic staging and mature timber restores the primary role',async t=>{
 const {p,errors}=await start(t,false,false);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0],farm=buildings().find(b=>b.type==='farm');
  S.time=12;S.events=[];S.progression.chapter=1;S.r.food=10;
  for(const n of baseNodes('Overworld'))S.cleared[n.id]=true;
  seedWheat(farm,S.elapsed-3*DAY_SECONDS);farm.wheat.readyAt=S.elapsed-.01;
  Object.assign(w,{role:'Woodcutter',primaryRole:'Woodcutter',backupManual:true,backupRole:'Farmer',carry:null,target:null,phase:'seek'});navRevision++;
  let wantedPark=false;
  for(let i=0;i<320&&!w.backupActive;i++){
   S.elapsed+=.10;workerTick(w,.10);wantedPark||=!!(timberWaiting.get(w)?.parked||timberWaiting.get(w)?.point);
   if(i%5===0)await new Promise(r=>setTimeout(r,4))
  }
  const worked=[w.role,w.primaryRole,w.backupActive],start=timberWaiting.get(w)?.since;
  const tree={id:805,type:'treefarm',x:-12,z:-1.5,realm:R(),progress:1,hp:100,rotation:0,level:1,timberReady:S.elapsed-.01};
  S.buildings.push(tree);navRevision++;let gotTimber=false;
  for(let i=0;i<560&&!gotTimber;i++){
   S.elapsed+=.12;workerTick(w,.12);gotTimber=w.role==='Woodcutter'&&w.target?.building==='treefarm';
   if(i%4===0)await new Promise(r=>setTimeout(r,4))
  }
  return {wantedPark,worked,knowsBackup:start!=null,gotTimber,returned:w.role,primary:w.primaryRole}
 });
 assert.deepEqual(result,{wantedPark:false,worked:['Farmer','Woodcutter',true],knowsBackup:true,gotTimber:true,returned:'Woodcutter',primary:'Woodcutter'});
 assert.deepEqual(errors,[]);
});

test('Primary Mine worker clears two reachable claimed stones, delivers each, then enters the same mine before outside stone',async t=>{
 const {p,errors}=await start(t,false,false);
 const result=await p.evaluate(async()=>{
  speed=0;S.time=10;S.owned.Overworld=['0,0'];S.roads=[];S.events=[];
  const site={id:507,type:'mine',x:-4,z:-5,realm:R(),rotation:1,level:1,progress:1,hp:100,mineEntranceVersion:1};
  S.buildings=[site];S.depleted={};S.cleared={};const w=S.workers[0];
  Object.assign(w,{x:2,z:4,role:'Miner',primaryRole:'Miner',phase:'seek',workplaceId:site.id,carry:null,target:null});navRevision++;
  const ns=baseNodes('Overworld'),rock=[{id:'Overworld:fixture-inner-a',type:'stone',x:4,z:4},{id:'Overworld:fixture-inner-b',type:'stone',x:5,z:-3}],edge={id:'Overworld:fixture-edge',type:'stone',x:8,z:1};
  ns.push(...rock,edge);
  if(own(edge.x,edge.z)||!highlightOverlapsOwned(resourceHighlightBounds(edge)))throw Error('outside stone must touch, but not belong to, the claim');
  for(const n of ns)if(!rock.includes(n)&&n!==edge)S.cleared[n.id]=true;navRevision++;
  const visited=new Set(),delivered=S.r.stone;let startedWithCargo=false;
  S.r.stone=storageMaterialCap('stone');const fullBlocked=villageStonePriority(w)===false&&!w.target;S.r.stone=delivered;navRevision++;
  for(let i=0;i<940&&!w.insideMineId;i++){
   S.elapsed+=.10;workerTick(w,.10);
   if(w.target)visited.add(w.target.id);
   if(w.insideMineId&&w.carry)startedWithCargo=true;
   if(i%3===0)await new Promise(r=>setTimeout(r,3))
  }
  return {rock:rock.map(n=>n.id).sort(),visited:[...visited].sort(),edge:edge.id,edgeDepleted:!!S.depleted[edge.id],
   entered:w.insideMineId,expected:site.id,workplace:w.workplaceId,startedWithCargo,fullBlocked,gain:S.r.stone-delivered,
   exhausted:rock.every(n=>S.depleted[n.id]>S.elapsed||S.cleared[n.id]),status:workerStatus(w)};
 });
 assert.deepEqual(result.visited,result.rock,JSON.stringify(result));
 assert.ok(result.exhausted&&result.gain>0&&!result.edgeDepleted&&!result.startedWithCargo&&result.fullBlocked,JSON.stringify(result));
 assert.equal(result.entered,result.expected,JSON.stringify(result));assert.equal(result.workplace,result.expected);
 assert.deepEqual(errors,[]);
});
test('A reserved or inaccessible claimed stone does not stall the shaft or interrupt a harvest already underway',async t=>{
 const {p,errors}=await start(t,false,false);
 const result=await p.evaluate(async()=>{
  speed=0;S.time=10;S.owned.Overworld=['0,0','0,1'];S.roads=[];S.events=[];
  const site={id:507,type:'mine',x:-4,z:-5,realm:R(),rotation:1,level:1,progress:1,hp:100,mineEntranceVersion:1};
  S.buildings=[site];S.depleted={};S.cleared={};
  const w=S.workers[0];Object.assign(w,{x:2,z:4,role:'Miner',primaryRole:'Miner',phase:'seek',workplaceId:site.id,carry:null,target:null});navRevision++;
  const ns=baseNodes('Overworld'),far={id:'Overworld:fixture-far',type:'stone',x:2,z:18},local={id:'Overworld:fixture-reserved',type:'stone',x:5,z:-3};
  ns.push(far,local);
  for(const n of ns)if(n!==far&&n!==local)S.cleared[n.id]=true;
  S.manualOrders=[{id:local.id,realm:R()}];navRevision++;
  let outsidePicked=false;
  for(let i=0;i<500&&!w.insideMineId;i++){
   S.elapsed+=.10;workerTick(w,.10);outsidePicked||=!!w.target;if(i%3===0)await new Promise(r=>setTimeout(r,3))
  }
  const entered=w.insideMineId;
  S.manualOrders=[];let lostProgress=false,harvestedShaft=false,surfaceNext=false;
  for(let i=0;i<850&&!surfaceNext;i++){
   S.elapsed+=.09;workerTick(w,.09);
   if(!harvestedShaft&&!w.insideMineId&&!w.carry)lostProgress=true;
   if(w.carry&&!w.target&&w.phase==='return'&&!surfaceNext)harvestedShaft=true;
   surfaceNext=w.target?.id===local.id&&w.target?.villageStone===true;
   if(i%3===0)await new Promise(r=>setTimeout(r,3))
  }
  return {entered,expected:site.id,outsidePicked,lostProgress,harvestedShaft,surfaceNext,workplace:w.workplaceId,status:workerStatus(w)};
 });
 assert.equal(result.entered,result.expected,JSON.stringify(result));
 assert.ok(!result.outsidePicked&&!result.lostProgress&&result.harvestedShaft&&result.surfaceNext,JSON.stringify(result));
 assert.equal(result.workplace,result.expected);assert.deepEqual(errors,[]);
});
