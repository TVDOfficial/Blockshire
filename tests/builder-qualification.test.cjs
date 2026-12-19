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
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:640}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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



function jobSnapshot(p){return p.evaluate(()=>({role:S.workers[0].role,primary:S.workers[0].primaryRole,automatic:!!S.workers[0].autoBuild,goods:{wood:S.r.wood,stone:S.r.stone},b:S.buildings.find(b=>b.type==='house')||null}))}
async function reachedCottage(p){
 await p.evaluate(()=>{
  for(const q of chapterGoals){if(q.id==='cottage')break;S.progression.goals[q.id]=true}
  Object.assign(S.workers[0],{name:'Arthur',role:'Woodcutter',primaryRole:'Woodcutter',carry:null});
  S.r.wood=24;S.r.stone=10;S.time=11;questCollapsed=false;renderUI();
 });
}
for(const mobile of [false,true])test('solo tutorial requires explicit Builder and then actual paid cottage completes '+(mobile?'on phone':'on desktop'),{timeout:55000},async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click(),tracker=p.locator('#questGuide');
 await reachedCottage(p);
 assert.match(await tracker.innerText(),/Assign a Builder before placing a cottage/);
 const old=await jobSnapshot(p);
 const site=await p.evaluate(()=>{for(let x=-6;x<=6;x++)for(let z=-5;z<=6;z++)if(!canBuild('house',x+.5,z+.5))return {x:x+.5,z:z+.5};return null});
 assert.ok(site);
 // The game can accept a valid paid order without creating or switching workers.
 assert.ok(await p.evaluate(({x,z})=>build('house',x,z),site));
 const queued=await jobSnapshot(p);assert.equal(queued.role,'Woodcutter');assert.equal(queued.automatic,false);assert.equal(queued.b.progress,0);assert.equal(queued.goods.wood,old.goods.wood-15);
 await p.evaluate(()=>{for(let i=0;i<30;i++){S.elapsed+=.2;builderTick(S.workers[0],.2)}});
 assert.equal((await jobSnapshot(p)).b.progress,0);
 await p.evaluate(()=>{window.gameHUD.hidePanels();renderGoals()});
 await act(tracker.getByRole('button',{name:'Change Arthur to Builder'}));
 await act(p.locator('[data-recommended-role="Builder"]:visible,[data-profession="Builder"]:visible').first());
 const assigned=await jobSnapshot(p);assert.equal(assigned.primary,'Builder');assert.equal(assigned.automatic,false);
 await p.waitForFunction(()=>{
  const w=S.workers[0],b=buildings().find(b=>b.type==='house');for(let i=0;i<5;i++){S.elapsed+=.09;builderTick(w,.09)}
  return complete(b)
 },null,{polling:20,timeout:23000});
 const built=await jobSnapshot(p);assert.equal(built.b.progress,1);assert.deepEqual(built.goods,queued.goods);assert.equal(built.role,'Builder');
 assert.deepEqual(errors,[]);
});

test('legacy automatic Builder relinquishes the job without resetting progress, costs, cargo, or backup',async t=>{
 const {p}=await launch(t);
 await reachedCottage(p);
 await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{role:'Builder',previous:'Woodcutter',autoBuild:true,backupRole:'Forager',carry:{wood:5},phase:'return'});
  S.buildings=[{id:724,type:'house',x:4.5,z:-3.5,realm:'Overworld',rotation:0,hp:100,level:1,progress:.4,paidCost:{wood:15,stone:4}}];saveGame(true)
 });
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal()});
 const restored=await p.evaluate(()=>{const w=S.workers[0],b=S.buildings[0];return {role:w.role,primary:w.primaryRole,backup:w.backupRole,auto:!!w.autoBuild,carry:w.carry,progress:b.progress,cost:b.paidCost}});
 assert.deepEqual(restored,{role:'Woodcutter',primary:'Woodcutter',backup:'Forager',auto:false,carry:{wood:5},progress:.4,cost:{wood:15,stone:4}});
});

async function placeCottage(p,mobile){
 const site=await p.evaluate(()=>{for(let x=-6;x<=6;x++)for(let z=-5;z<=6;z++)if(!canBuild('house',x+.5,z+.5))return {x:x+.5,z:z+.5};return null});
 assert.ok(site);
 const act=l=>mobile?l.tap():l.click();
 await act(p.locator('#mobileNav [data-mobile-tab="build"]'));
 await act(p.locator('#tiles [data-build-type="house"],#tiles [onclick="choose(\'house\')"]').first());
 await p.evaluate(site=>{
  hover={...site,rawX:site.x,rawZ:site.z};rotation=0;placementCache.key='';overlayKey='';
  target=[site.x,ground(site.x,site.z),site.z];distance=18;updatePlacementControls();
 },site);
 if(mobile)await act(p.locator('#touchBuildConfirm'));
 else{
  const pt=await p.evaluate(()=>{const b=canvas.getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+b.height/2}});
  await p.mouse.click(pt.x,pt.y);
 }
 assert.equal((await jobSnapshot(p)).b?.progress,0)
}

for(const mobile of [false,true])test('explicit backup Builder finishes paid cottage before taking more primary work '+(mobile?'on phone':'on desktop'),{timeout:55000},async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
 await reachedCottage(p);
 await p.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.08;workerTick(w,.08);return w.phase==='work'&&w.target?.type==='wood';
 },null,{polling:25,timeout:12000});
 await placeCottage(p,mobile);
 await act(p.locator('#selection button:visible').filter({hasText:'Assign Builder'}).or(p.locator('#builderRosterNotice button:visible')).first());
 await act(p.locator('[data-job-control=backup]'));
 await act(p.locator('#inspectorJob [data-profession=Builder]'));
 await act(p.locator('[data-job-control=main]'));
 assert.equal(await p.locator('#builderRosterNotice').isVisible(),false);
 assert.equal(await p.locator('#selection [data-profession="Builder"][aria-pressed="true"]').count(),0);
 await p.waitForFunction(()=>['ready','checking'].includes(wildJobStatus(S.workers[0],'Woodcutter')));
 const continued=await p.evaluate(()=>{
  const w=S.workers[0];w.carry={wood:3};w.phase='return';const cargo=w.carry;backupProfessionTick(w);return [w.carry===cargo,w.role,!!w.backupActive];
 });
 assert.deepEqual(continued,[true,'Woodcutter',false]);
 await p.waitForFunction(()=>{
  const w=S.workers[0];for(let i=0;i<6;i++){S.elapsed+=.09;workerTick(w,.09)}
  return w.backupActive&&workingBuilder(w)
 },null,{polling:25,timeout:17000});
 assert.deepEqual(await p.evaluate(()=>[S.workers[0].role,S.workers[0].primaryRole,S.workers[0].priorityBuildId,S.buildings.find(b=>b.type==='house').id]).then(v=>[v[0],v[1],v[2]===v[3]]),['Builder','Woodcutter',true]);
 await p.waitForFunction(()=>{
  const w=S.workers[0];for(let i=0;i<6;i++){S.elapsed+=.09;workerTick(w,.09)}
  return complete(S.buildings.find(b=>b.type==='house'))&&w.role==='Woodcutter'
 },null,{polling:20,timeout:26000});
 assert.deepEqual(await p.evaluate(()=>[S.workers[0].backupRole,!!S.workers[0].backupActive]),['Builder',false]);
 assert.deepEqual(errors,[]);
});

test('available primary Builder keeps their order; backup handles a second site while primary is busy',async t=>{
 const {p,errors}=await launch(t);
 await reachedCottage(p);
 await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{backupRole:'Builder',backupManual:true});
  const primary=newWorker(22);S.workers.push(primary);setRole(primary,'Builder');
  S.buildings=[{id:724,type:'house',x:3.5,z:3.5,realm:R(),rotation:0,hp:100,level:1,progress:.25}];navRevision++;
 });
 const waited=await p.evaluate(()=>{
  const b=S.buildings[0],w=S.workers[0],primary=S.workers[1];
  for(let i=0;i<60;i++){S.elapsed+=.1;backupProfessionTick(w)}builderTick(primary,.05);
  for(let i=0;i<20;i++){S.elapsed+=.1;backupProfessionTick(w)}
  return [w.role,!!w.backupActive,primary.buildSite,b.id]
 });
 assert.deepEqual(waited,['Woodcutter',false,724,724]);
 await p.evaluate(()=>{S.buildings.push({id:725,type:'house',x:-3.5,z:3.5,realm:R(),rotation:0,hp:100,level:1,progress:0});navRevision++});
 await p.waitForFunction(()=>{
  const [w,primary]=S.workers;S.elapsed+=.07;backupProfessionTick(w);
  return w.role==='Builder'&&w.buildSite===725&&primary.buildSite===724;
 },null,{polling:25,timeout:10000});
 assert.deepEqual(errors,[]);
});

test('old unstaffed orders show one notification; no order or qualified but busy suppresses it',async t=>{
 const {p,errors}=await launch(t,true);
 await reachedCottage(p);
 const banner=p.locator('#builderRosterNotice');
 assert.equal(await banner.isVisible(),false);
 await p.evaluate(()=>{
  const make=(id,x)=>({id,type:'house',x,z:3.5,realm:R(),rotation:0,hp:100,level:1,progress:.25});
  S.buildings=[make(724,3.5),make(725,-3.5)];saveGame(true)
 });
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();window.gameHUD.hidePanels();renderUI()});
 await banner.waitFor();
 assert.equal(await banner.getByRole('button',{name:'Assign Builder'}).count(),1);
 await banner.getByRole('button',{name:'Assign Builder'}).tap();
 await p.locator('[data-profession="Builder"]:visible').tap();
 await p.evaluate(()=>{const w=S.workers[0];w.carry={wood:2};w.phase='return';window.gameHUD.hidePanels();renderUI()});
 assert.equal(await banner.isVisible(),false);
 assert.equal(await p.evaluate(()=>S.buildings.filter(queuedConstruction).length),2);
 assert.deepEqual(errors,[]);
});

test('manual duties, portal/scout travel and an inaccessible site cannot trigger priority Builder',async t=>{
 const {p,errors}=await launch(t);
 await reachedCottage(p);
 const result=await p.evaluate(async()=>{
  const w=S.workers[0];Object.assign(w,{backupRole:'Builder',backupManual:true});
  const local={id:724,type:'house',x:3.5,z:3.5,realm:R(),rotation:0,hp:100,level:1,progress:.25};
  S.buildings=[local];navRevision++;
  const tests=[];
  for(const [key,value] of [['manualOrder',{id:'ordered-tree'}],['regionalDuty','portal'],['regionalDuty','scout'],['ferryOrder',{from:1,to:2}],['huntOrder',{animal:'ordered-deer'}],['insideMineId',1]]){
   w[key]=value;
   for(let i=0;i<14;i++){S.elapsed+=.2;backupProfessionTick(w);if(i%3===0)await new Promise(r=>setTimeout(r,0))}
   tests.push([key,w.role,!!w.priorityBuildId,!!w[key]]);
   delete w[key];
  }
  local.realm='Nether';navRevision++;
  for(let i=0;i<15;i++){S.elapsed+=.2;backupProfessionTick(w);if(i%3===0)await new Promise(r=>setTimeout(r,0))}
  const otherRealm=w.role;
  // Enclose an actual dry side of a claimed plot; the inside still has walkable
  // approach points, so a non-final route is not enough to dispatch anyone.
  local.realm=R();
  let dry=null;
  for(const x of [16,-16,24,-24])for(const z of [-16,-24,-30,24,30]){
   if(dry)break;
   let wetRing=false;
   for(let dx=-5;dx<=5;dx++)for(let dz=-5;dz<=5;dz++)if(wet(x+dx,z+dz))wetRing=true;
   if(!wetRing)dry={x,z};
  }
  if(!dry)throw Error('Need a dry pocket');
  Object.assign(local,dry);const plot=tile(local.x,local.z);
  if(!S.owned.Overworld.includes(plot))S.owned.Overworld.push(plot);
  S.terrainEdits??={};
  for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++)S.terrainEdits['Overworld:'+(local.x+dx)+','+(local.z+dz)]=(Math.max(Math.abs(dx),Math.abs(dz))===4)?8:0;
  navRevision++;
  const approaches=accessibleApproaches(w,local),paths=approaches.filter(p=>{
   const route=searchLandPath({...w,workExempt:true},p,navData());
   let step;do{step=route.next()}while(!step.done);
   return step.value!==null
  });
  if(!approaches.length||paths.length)throw Error('Bad pocket fixture: '+JSON.stringify({dry,approaches:approaches.length,paths:paths.length}));
  for(let i=0;i<75;i++){S.elapsed+=.17;backupProfessionTick(w);if(i%3===0)await new Promise(r=>setTimeout(r,0))}
  const blocked=w.role;
  Object.assign(w,{role:'Woodcutter',primaryRole:'Builder',backupRole:'Woodcutter',backupActive:true});
  for(let i=0;i<75;i++){S.elapsed+=.17;backupProfessionTick(w);if(i%3===0)await new Promise(r=>setTimeout(r,0))}
  return {tests,otherRealm,blocked,primaryStayedOnBackup:w.role==='Woodcutter'&&w.backupActive,progress:local.progress,cargo:w.carry};
 });
 assert.equal(result.otherRealm,'Woodcutter');
 assert.deepEqual(result.tests.map(a=>a.slice(1)),Array.from({length:6},()=>['Woodcutter',false,true]));
 assert.equal(result.blocked,'Woodcutter',JSON.stringify(result));
 assert.equal(result.primaryStayedOnBackup,true,JSON.stringify(result));
 assert.equal(result.progress,.25);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('idle primary Builder works their backup and returns safely once a reachable paid cottage is queued '+(mobile?'on phone':'on desktop'),{timeout:55000},async t=>{
 const {p,errors}=await launch(t,mobile);
 await reachedCottage(p);
 await p.evaluate(()=>{
  const w=S.workers[0];setRole(w,'Builder');Object.assign(w,{backupRole:'Woodcutter',backupManual:true});
 });
 await p.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.15;workerTick(w,.15);
  return w.backupActive&&w.role==='Woodcutter'&&w.phase==='work'&&w.target?.type==='wood';
 },null,{polling:16,timeout:17500});
 // Simulate a previous-version save containing only normal profession state.
 await p.evaluate(()=>saveGame(true));
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();renderUI()});
 assert.deepEqual(await p.evaluate(()=>[S.workers[0].role,S.workers[0].primaryRole,S.workers[0].backupActive]),['Woodcutter','Builder',true]);
 await placeCottage(p,mobile);
 assert.deepEqual(await p.evaluate(()=>{
  const w=S.workers[0];w.carry={wood:3};w.phase='return';const hold=w.carry;
  for(let i=0;i<8;i++){S.elapsed+=.1;backupProfessionTick(w)}
  return [w.role,w.carry===hold,w.buildSite??null];
 }),['Woodcutter',true,null]);
 await p.waitForFunction(()=>{
  const w=S.workers[0];for(let i=0;i<6;i++){S.elapsed+=.09;workerTick(w,.09)}
  return w.role==='Builder'&&!w.backupActive&&!!w.buildSite;
 },null,{polling:20,timeout:16000});
 await p.waitForFunction(()=>{
  const w=S.workers[0];for(let i=0;i<6;i++){S.elapsed+=.09;workerTick(w,.09)}
  return complete(S.buildings.find(b=>b.type==='house'))
 },null,{polling:20,timeout:25000});
 assert.deepEqual(await p.evaluate(()=>[S.workers[0].role,S.workers[0].backupRole,!!S.workers[0].autoBuild]),['Builder','Woodcutter',false]);
 assert.deepEqual(errors,[]);
});
