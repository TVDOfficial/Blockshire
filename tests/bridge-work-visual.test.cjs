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



async function fitCrossing(p,touch){
 return p.evaluate(touch=>{
  const w=S.workers[0];S.time=12;S.autoSkipNight=false;
  for(const q of chapterGoals)S.progression.goals[q.id]=true;
  S.progression.tutorialDismissed=true;S.progression.onboardingGraduated=true;
  S.r.wood=110;S.r.stone=24;S.r.food=16;
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  const width=touch?3:1,lanes=Array.from({length:width},(_,i)=>i-4);
  const wetTiles=[];for(let z=-25;z<=25;z++)for(const x of lanes)if(wet(x,z))wetTiles.push({x,z});
  const lo=Math.min(...wetTiles.map(q=>q.z))-1,hi=Math.max(...wetTiles.map(q=>q.z))+1,dir=touch?-1:1;
  const ordered=touch?lanes.slice().reverse():lanes,cells=[];
  for(let i=0;i<ordered.length;i++)for(let k=0;k<=hi-lo;k++)cells.push({x:ordered[i],z:dir*(-1)**i>0?lo+k:hi-k});
  for(const c of cells){const k=tile(c.x,c.z);if(!S.owned.Overworld.includes(k))S.owned.Overworld.push(k)}
  S.buildings=[];S.roads=[];setRole(w,'Builder');
  const start=cells[0];Object.assign(w,{x:start.x,z:start.z-dir});
  navRevision++;
  if(cells.some(c=>canBuild('bridge',c.x,c.z)))throw Error('Fixture: '+cells.map(c=>canBuild('bridge',c.x,c.z)).filter(Boolean));
  renderUI();return {cells,lo,hi,dir,width,cx:(lanes[0]+lanes.at(-1))/2}
 },touch)
}
async function queueBackupBridge(p){
 const {cells}=await fitCrossing(p,false);
 return p.evaluate(cells=>{
  const w=S.workers[0];
  setRole(w,'Woodcutter');window.setBackupRole(w.id,'Builder');
  mode='bridge';
  lineDraw={type:mode,realm:R(),start:cells[0],last:cells.at(-1),cells:new Map(cells.map(c=>[c.x+','+c.z,c]))};
  const check=lineCheck(),wood=S.r.wood;
  if(check.err)throw Error(check.err);
  window.buildDrawnLine();resetTools();
  return {count:cells.length,paid:wood-S.r.wood,remaining:S.r.wood};
 },cells)
}

for(const touch of [false,true])test('Backup Builder keeps the bridge uniform through the paid line on '+(touch?'phone':'desktop'),async t=>{
 const {p,errors}=await launch(t,touch),order=await queueBackupBridge(p);
 assert.ok(order.count>3);
 assert.equal(order.paid,order.count*3);
 const result=await p.evaluate(async count=>{
  const w=S.workers[0],changes=[],sites=buildings().filter(b=>isBridge(b.type));
  let finished,away=false;
  for(let i=0;i<1400;i++){
   const before=sites.map(b=>b.progress),approach=w.buildApproach;
   S.elapsed+=.08;workerTick(w,.08);
   const built=S.roads.length;
   // actor() chooses the work cap and bib directly from w.role.
   if(changes.at(-1)?.role!==w.role)changes.push({role:w.role,built,at:i});
   const spot=w.buildApproach||approach;
   if(sites.some((b,j)=>b.progress>before[j]&&(!spot||dist2(w,spot)>.36)))away=true;
   if(built===count){
    finished??=i;
    if(w.role==='Woodcutter')break;
   }
   if(i%4===0)await new Promise(resolve=>setTimeout(resolve,10));
  }
  return {changes,away,finished,built:S.roads.length,wood:S.r.wood,
   roles:[w.primaryRole,w.backupRole,!!w.backupActive,w.priorityBuildId??null]};
 },order.count);
 assert.deepEqual(result.changes.map(c=>c.role),['Woodcutter','Builder','Woodcutter'],JSON.stringify(result));
 assert.equal(result.built,order.count);
 assert.equal(result.changes.at(-1).built,order.count);
 assert.ok(result.changes.at(-1).at-result.finished<=1);
 assert.equal(result.away,false);
 assert.equal(result.wood,order.remaining);
 assert.deepEqual(result.roles,['Woodcutter','Builder',false,null]);
 assert.deepEqual(errors,[]);
});

for(const reason of ['cancelled','assigned','blocked'])test('Backup Builder releases a pending bridge handoff when '+reason,async t=>{
 const {p,errors}=await launch(t),order=await queueBackupBridge(p);
 await p.waitForFunction(()=>{
  for(let i=0;i<4;i++){
   S.elapsed+=.08;workerTick(S.workers[0],.08);
   if(S.roads.length)return true;
  }
 },null,{polling:20,timeout:15000});
 const result=await p.evaluate(async reason=>{
  // Keep just the far bank of the same order, separated by an unbridged river.
  const w=S.workers[0],far=S.buildings.at(-1);
  S.buildings=[far];navRevision++;
  const tick=()=>{S.elapsed+=.08;workerTick(w,.08)};
  tick();
  const pending=workingBuilder(w)&&w.buildSite==null;
  if(reason==='cancelled'){S.buildings=[];navRevision++}
  if(reason==='assigned'){
   const other=newWorker(22);S.workers.push(other);setRole(other,'Builder');other.buildSite=far.id;
  }
  let ticks=0;
  while(w.backupActive&&ticks<40){
   tick();ticks++;
   if(ticks%3===0)await new Promise(resolve=>setTimeout(resolve,10));
  }
  return {pending,ticks,role:w.role,progress:far.progress,wood:S.r.wood,built:S.roads.length};
 },reason);
 assert.ok(result.pending);
 assert.ok(result.ticks<=(reason==='blocked'?26:1),JSON.stringify(result));
 assert.equal(result.role,'Woodcutter');
 assert.equal(result.progress,0);
 assert.equal(result.wood,order.remaining);
 assert.equal(result.built,1);
 assert.deepEqual(errors,[]);
});

async function proofShot(p,plan,name){
 if(!process.env.BRIDGE_WORK_EVIDENCE)return;
 await p.evaluate(({lo,hi,cx,dir})=>{
  resetTools();window.gameHUD.hidePanels();$('toast').hidden=true;
  graphicsEffects.resolution='HD';target=[cx,.20,(lo+hi)/2];distance=15;az=dir>0?2.56:.64;el=.72;
  renderer.update('objects',worldObjects());syncBridgeGhost(renderer);renderer.render(performance.now()/1000);
 },plan);
 await fs.mkdir(process.env.BRIDGE_WORK_EVIDENCE,{recursive:true});
 await p.screenshot({path:path.join(process.env.BRIDGE_WORK_EVIDENCE,name+'.png')});
}
function measurements(p){
 return p.evaluate(()=>{
  const plan=bridgeWorkPlan(),data=bridgeGhostGeometry(),positions=[];
  for(let i=0;i<data.length;i+=54){
   const x=(data[i]+data[i+18])/2,z=(data[i+2]+data[i+20])/2;
   positions.push({id:Math.round(x)+','+Math.round(z),above:data[i+1]>-.44,deck:Math.abs(data[i+1]-bridgeDeckHeight(x,z))<.056})
  }
  return {ghost:[...new Set(positions.map(x=>x.id))],positions,tape:plan.tape,
   colors:[...new Set(Array.from(batches(drawBridgeWorkTape)).filter((_,i)=>i%9===6).map(x=>x.toFixed(3)))],
   built:S.roads.filter(r=>isBridge(r.type)).map(r=>r.x+','+r.z),blocked:plan.queued.filter(q=>wet(q.x,q.z)).every(q=>!bridgeAt(q.x,q.z)&&!walkable(q.x,q.z)),
   queued:plan.queued.length,work:[...navData().work]}
 })
}
function assertExactTape(plan){
 const pending=new Set(plan.ghost);
 const edges=[];
 for(const key of pending){
  const [x,z]=key.split(',').map(Number);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   if(!pending.has((x+dx)+','+(z+dz)))edges.push([dx,dz,dx?x+dx*.5:z+dz*.5,dx?z-.5:x-.5]);
  }
 }
 assert.deepEqual(plan.tape.map(t=>[t.dx,t.dz,t.edge,t.lo]).map(String).sort(),edges.map(String).sort());
}
for(const touch of [false,true])test((touch?'touch three-lane reverse':'desktop forward')+' paid bridge tapes only the unfinished perimeter, retaining old saves',{timeout:70000},async t=>{
 const {p,errors}=await launch(t,touch);p.setDefaultTimeout(10000);
 const plan=await fitCrossing(p,touch),act=loc=>touch?loc.tap():loc.click();
 await p.evaluate(()=>window.changeTab('Roads'));
 await act(p.locator('#mobileNav [data-mobile-tab=build]'));
 const blueprint=p.locator('#tiles [onclick="choose(\'bridge\')"]').first();
 if(!await blueprint.isVisible())await act(p.getByRole('button',{name:'Roads',exact:true}).first());
 await act(blueprint);
 const price=await p.evaluate(({cells,lo,hi,cx,dir,touch})=>{
  const begin=cells[0];lineDraw={type:mode,realm:R(),start:begin,last:cells.at(-1),cells:new Map(cells.map(c=>[c.x+','+c.z,c]))};
  target=[cx,.2,(lo+hi)/2];az=dir>0?2.8:.38;el=.72;distance=17;
  hover={...begin,rawX:begin.x,rawZ:begin.z};lineVersion++;renderTouchPlacement();
  if(!touch)confirmLine();
  return {wood:S.r.wood,cost:lineCheck().cost.wood,err:lineCheck().err,mode,day:S.day};
 },{...plan,touch});
 assert.equal(price.err,'',JSON.stringify(price));
 if(touch){
  const confirm=p.locator('#touchBuildConfirm');
  if(!await confirm.isEnabled()&&await p.locator('#touchBuildFind').isVisible())await p.locator('#touchBuildFind').tap();
  await confirm.tap()
 }else await p.getByRole('button',{name:'Build selection',exact:true}).click();
 const queued=await measurements(p);
 assert.equal(await p.evaluate(()=>S.r.wood),price.wood-price.cost);
 assert.equal(queued.ghost.length,plan.cells.length);
 assertExactTape(queued);
 assert.ok(queued.colors.includes('0.949')&&queued.colors.includes('0.157'),JSON.stringify(queued.colors));
 assert.ok(queued.positions.every(x=>x.above&&x.deck)&&queued.blocked);
 await proofShot(p,plan,touch?'phone-queued-three-wide':'desktop-queued');
 await p.waitForFunction(()=>{
  const w=S.workers[0];
  for(let i=0;i<7;i++){S.elapsed+=.07;workerTick(w,.07)}
  return S.roads.some(r=>isBridge(r.type)&&wet(r.x,r.z));
 },null,{polling:20,timeout:26000});
 const part=await measurements(p);
 assert.ok(part.ghost.length>0&&part.ghost.length<queued.ghost.length,JSON.stringify(part));
 assert.ok(part.built.every(k=>!part.ghost.includes(k))&&part.blocked);
 assertExactTape(part);
 await proofShot(p,plan,touch?'phone-partly-built':'desktop-partly-built');
 await p.evaluate(()=>saveGame(true));
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();renderUI()});
 const restored=await measurements(p);
 assert.deepEqual(restored.ghost.sort(),part.ghost.sort());assertExactTape(restored);
 await p.evaluate(()=>{for(const b of buildings())delete b.bridgeOrder;navRevision++;saveGame(true)});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();renderUI()});
 assert.ok((await measurements(p)).tape.length>0);
 const count=await p.evaluate(()=>{
  const remaining=bridgeWorkPlan().queued.slice();
  if(!remaining.length)throw Error('No orders to remove');
  return remaining.length;
 });
 p.on('dialog',d=>d.accept());
 if(touch)await p.evaluate(()=>{
  for(const b of bridgeWorkPlan().queued.slice())window.cancelBuildOrder(b.id);
 });
 else await p.evaluate(()=>{for(const b of bridgeWorkPlan().queued.slice())finishBuilding(b)});
 const final=await measurements(p);
 assert.ok(count>0);assert.equal(final.ghost.length,0);assert.equal(final.tape.length,0);
 assert.ok(final.built.length>0);
 await proofShot(p,plan,touch?'phone-after-cancel':'desktop-finished');
 assert.deepEqual(errors,[]);
});

test('separate jobs have separate exact perimeter tape regardless of order direction',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const work=(id,x,z,order)=>({id,x,z,type:'bridge',realm:R(),hp:100,progress:.2,rotation:0,bridgeOrder:order});
  const horizontal=[work(51,6,-14,[51,6,-14,-1,0]),work(52,5,-14,[51,6,-14,-1,0]),work(53,4,-14,[51,6,-14,-1,0])];
  const vertical=[work(61,-7,-18,[61,-7,-18,0,1]),work(62,-7,-17,[61,-7,-18,0,1])];
  S.buildings.push(...horizontal,...vertical);navRevision++;
  const jobs=bridgeWorkPlan(),p=jobs.tape.find(q=>q.dx===1&&q.edge===6.5&&q.lo===-14.5),q=jobs.tape.find(q=>q.dz===-1&&q.edge===-18.5&&q.lo===-7.5);
  const records=JSON.stringify(S.buildings),v=bridgeGhostGeometry();
  const same=JSON.stringify(S.buildings)===records&&bridgeGhostGeometry()===v;
  return {p,q,count:jobs.tape.length,same,queued:jobs.queued.length}
 });
 assert.equal(result.count,14,JSON.stringify(result));
 assert.equal(result.p.dx,1);assert.ok(result.p.edge>5);
 assert.equal(result.q.dz,-1);assert.ok(result.q.edge<-17);
 assert.ok(result.same);assert.equal(result.queued,5);
 assert.deepEqual(errors,[]);
});

test('selected graphics renderer actually composites unfinished deck pixels',async t=>{
 const {p,errors}=await launch(t,true),plan=await fitCrossing(p,true);
 const stats=await p.evaluate(({cells,lo,hi,cx})=>{
  for(const [i,c] of cells.entries())if(wet(c.x,c.z))S.buildings.push({...c,id:500+i,type:'bridge',realm:R(),hp:100,progress:.25});
  navRevision++;
  resetTools();window.gameHUD.hidePanels();
  graphics.water=false;graphics.shadows=false;graphicsEffects.resolution='Low';
  target=[cx,0,(lo+hi)/2];distance=14;az=.72;el=.77;
  const mesh=bridgeGhostGeometry();const now=performance.now()/1000;
  renderer.update('objects',worldObjects());
  renderer.update('bridgeGhost',new Float32Array());renderer.render(now);const empty=renderer.surface.toDataURL('image/png');
  renderer.update('bridgeGhost',mesh);renderer.render(now+.04);const ghost=renderer.surface.toDataURL('image/png');
  return {length:mesh.length,changed:empty!==ghost,engine:renderer.name};
 },plan);
 assert.ok(stats.length>0&&stats.changed,JSON.stringify(stats));
 assert.deepEqual(errors,[]);
});


test('taped bridge upgrades block incoming civilians and allow evacuation on the existing deck',{timeout:70000},async t=>{
 const {p,errors}=await launch(t,false);
 const check=await p.evaluate(async()=>{
  speed=0;S.buildings=[];S.roads=[];S.owned.Overworld=['0,0','0,1','0,2'];worldBounds();
  const x=0,mid=Math.round(river(x)),wetTiles=[];
  for(let z=mid-7;z<=mid+7;z++){
   S.terrainEdits[R()+':'+x+','+z]=0;
   if(wet(x,z))wetTiles.push(z);
  }
  const low=wetTiles[0],high=wetTiles.at(-1);
  const bridge=(z)=>({x,z,type:'bridge',material:'bridge',realm:R()});
  for(let z=low-1;z<=high+1;z++)S.roads.push(bridge(z));
  for(const n of makeNodes(R()))if(Math.abs(n.x)<3&&n.z>=low-5&&n.z<=high+5&&n.type!=='animals')permanentlyClear(n);
  const order=(z,id)=>({x,z,id,type:'cobblebridge',realm:R(),hp:100,progress:0,rotation:0});
  S.buildings=[order(low,701),order(high,702)];navRevision++;
  const from={x,z:low-1},outside={x,z:high+1},onDeck={x,z:mid,role:'Forager'},inside={x,z:low},nav=navData();
  const denied=workConnector(nav,constructionAccess(nav,from),from,inside);
  const allowed=workConnector(nav,constructionAccess(nav,{...from,role:'Builder',buildSite:701}),from,inside);
  const wrong=workConnector(nav,constructionAccess(nav,{...from,role:'Builder',buildSite:702}),from,inside);
  const workerRoute=async(w,p)=>{
   const task=requestLandRoute(w,p,true);for(let i=0;i<160&&!task?.done;i++)await new Promise(r=>setTimeout(r,10));
   return {done:task?.done,route:task?.result?.route||null}
  };
  const worker=await workerRoute(from,outside);
  const search=fallbackLandSearch({from:{...from,...constructionAccess(nav,from)},to:outside,nav,full:true});
  let result=search.next();
  while(!result.done)result=search.next();
  const fallback={done:result.done,route:result.value?.route||null};
  const w={...from,role:'Forager',route:[inside],routeKey:routeKeyFor(inside)};
  walk(w,inside,1,false);
  const cachedUnchanged=w.z===from.z;
  let escaped=false,moves=0;
  for(let i=0;i<100;i++){
   S.elapsed+=.1;if(constructionEgressTick(onDeck,.1))moves++;
   if(!wet(Math.round(onDeck.x),Math.round(onDeck.z))){escaped=true;break}
  }
  return {denied,allowed,wrong,worker,fallback,cachedUnchanged,escaped,moves,mid,final:onDeck.z,cells:[...bridgeWorkPlan().cells]}
 });
 assert.deepEqual(check.cells.map(k=>k.split(',')[0]),['0','0']);
 assert.deepEqual([check.denied,check.allowed,check.wrong],[false,true,false]);
 assert.ok(check.worker.done&&check.fallback.done,JSON.stringify(check));
 assert.equal(check.worker.route,null);assert.equal(check.fallback.route,null);
 assert.ok(check.cachedUnchanged&&check.escaped&&check.moves>1,JSON.stringify(check));
 assert.deepEqual(errors,[]);
});

test('confirmed sole bridge closure keeps cargo waiting and automatically resumes on reopening',{timeout:80000},async t=>{
 const {p,errors}=await launch(t,false);
 const start=await p.evaluate(()=>{
  speed=0;S.time=12;S.events=[];S.buildings=[];S.roads=[];S.owned.Overworld=['0,0','0,1'];worldBounds();S.r.wood=20;
  const x=0,mid=Math.round(river(x)),wetTiles=[];
  for(let z=mid-7;z<=mid+7;z++){
   S.terrainEdits[R()+':'+x+','+z]=0;if(wet(x,z))wetTiles.push(z);
  }
  const near=wetTiles[0]-1,far=wetTiles.at(-1)+1;
  for(let z=near;z<=far;z++)S.roads.push({x,z,type:'bridge',material:'bridge',realm:R()});
  for(const n of makeNodes(R()))if(Math.abs(n.x)<3&&n.z>=near-8&&n.z<=far+6&&n.type!=='animals')permanentlyClear(n);
  S.buildings.push({x,z:mid,id:701,type:'cobblebridge',realm:R(),hp:100,progress:0,rotation:0});
  navRevision++;
  const w=S.workers[0];
  Object.assign(w,{x,z:far+.33,role:'Woodcutter',primaryRole:'Woodcutter',phase:'return',carry:{wood:7},target:null});
  clearWorkerRoute(w);
  return {near,far,mid}
 });
 const closed=await p.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.1;workerTick(w,.1);
  return /Waiting for bridge construction/.test(w.waitReason||'')?{pos:w.z,cargo:w.carry,status:workerStatus(w),wood:S.r.wood}:false
 },null,{timeout:19000,polling:18});
 const hold=await closed.jsonValue();
 assert.ok(hold.pos>start.mid+2);assert.deepEqual(hold.cargo,{wood:7});assert.equal(hold.wood,20);
 assert.equal(hold.status,'Waiting for bridge construction · will resume when it opens');
 // Cross the normal civic-rescue horizon without physically relocating the worker.
 const still=await p.evaluate(()=>{
  const w=S.workers[0];for(let i=0;i<45;i++){S.elapsed+=1;workerTick(w,.01)}
  return {pos:w.z,wood:S.r.wood,status:workerStatus(w),rescued:!!w.civicRescueAt};
 });
 assert.deepEqual(still,{pos:hold.pos,wood:20,status:hold.status,rescued:false});
 await p.evaluate(()=>finishBuilding(S.buildings.find(b=>b.id===701)));
 const opened=await p.waitForFunction(()=>{
  const w=S.workers[0];
  for(let i=0;i<3;i++){S.elapsed+=.10;workerTick(w,.10)}
  return !w.carry&&S.r.wood>=27?{pos:w.z,wood:S.r.wood,status:workerStatus(w)}:false
 },null,{timeout:22000,polling:18});
 const arrived=await opened.jsonValue();
 assert.ok(arrived.pos<start.near);assert.equal(arrived.wood,27);
 // Nearby bridge work is not the sole reason if the finished deck also
 // has a permanent gap. Don't tell a villager to wait for that crossing.
 await p.evaluate(({mid,far})=>{
  S.roads=S.roads.filter(r=>r.x!==0||r.z!==mid-1);
  S.buildings.push({x:0,z:mid,id:702,type:'quartzbridge',realm:R(),hp:100,progress:0,rotation:0});
  const w=S.workers[0];Object.assign(w,{x:0,z:far+.33,phase:'return',carry:{wood:3},target:null});
  navRevision++;clearWorkerRoute(w);
 },start);
 const incomplete=await p.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.1;workerTick(w,.1);
  return bridgeDeliveryChecks.get(w)?.status===''&&/Storage route blocked/.test(w.waitReason||'')?workerStatus(w):false
 },null,{timeout:22000,polling:18});
 assert.equal(await incomplete.jsonValue(),'Storage route blocked · clear a path or bridge');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({hold,arrived}));
});

test('Three Cobblestone Bridge Builders retain real adjacent work anchors and disperse after completion',{timeout:100000},async t=>{
 const {p,errors}=await launch(t),fixture=await fitCrossing(p,true);
 const outcome=await p.evaluate(async({cells,lo,hi})=>{
  S.r.stone=700;
  const original=S.workers[0];
  S.workers=[original,...[800,801].map((id,i)=>({...newWorker(id-1),role:'Builder',primaryRole:'Builder',x:-3+i,z:lo-1}))];
  Object.assign(original,{x:-4,z:lo-1,id:799,name:'Willow',role:'Builder',primaryRole:'Builder',backupRole:'Woodcutter'});
  navRevision++;
  mode='cobblebridge';lineDraw={type:mode,realm:R(),start:cells[0],last:cells.at(-1),cells:new Map(cells.map(c=>[c.x+','+c.z,c]))};
  const check=lineCheck();if(check.err)throw Error(check.err);
  const startStone=S.r.stone;window.buildDrawnLine();resetTools();const paid=S.r.stone;
  const tiles=buildings().filter(b=>b.type==='cobblebridge');
  const center=tiles.find(b=>b.x===-3&&b.z===Math.round((lo+hi)/2));
  const unsupported=!!center&&wet(center.x,center.z)&&!buildJob(center);
  const loose=center&&PATH_WORK_STEPS.map(([dx,dz])=>({x:center.x+dx,z:center.z+dz})).find(p=>wet(p.x,p.z)&&PATH_WORK_STEPS.every(([dx,dz])=>wet(p.x+dx,p.z+dz)));
  const oldDeck=S.roads;
  if(loose){S.roads=[{...loose,type:'bridge',material:'cobblebridge',realm:R()}];navRevision++}
  const isolatedRejected=!!loose&&!buildJob(center);
  S.roads=oldDeck;navRevision++;
  const observations={unsupported,isolatedRejected,built:0,egressWhileBuilding:0,movedWhileHammering:0,unsupportedProgress:0,maxStep:0,threeCrews:false};
  let rounds=0;
  for(;rounds<2500&&S.roads.filter(r=>r.type==='bridge').length<tiles.length;rounds++){
   S.elapsed+=.10;
   // Real neighboring completions constantly revise navigation on their own.
   for(const w of S.workers){
    const before={x:w.x,z:w.z,site:w.buildSite,anchor:w.buildApproach},old=tiles.map(b=>b.progress);
    const support=new Set(tiles.filter(buildJob).map(b=>b.id));workerTick(w,.10);
    if(w.waitReason==='Leaving construction area'&&[...support].includes(before.site))observations.egressWhileBuilding++;
    for(let j=0;j<tiles.length;j++)if(tiles[j].progress>old[j]){
     if(!support.has(tiles[j].id))observations.unsupportedProgress++;
     if(before.anchor&&before.site===tiles[j].id&&dist2(w,before.anchor)>.26)observations.movedWhileHammering++;
    }
    observations.maxStep=Math.max(observations.maxStep,dist2(before,w))
   }
   if(S.workers.filter(w=>w.buildSite!=null&&w.buildApproach).length===3)observations.threeCrews=true;
   if(rounds%6===0)await new Promise(r=>setTimeout(r,10))
  }
  observations.built=S.roads.filter(r=>r.type==='bridge').length;
  observations.paid=[startStone-paid,S.r.stone===paid];
  const lane=[-4,-3,-2],row=Array.from({length:hi-lo+1},(_,i)=>lo+i).find(z=>lane.every(x=>wet(x,z)&&bridgeAt(x,z)));
  if(row==null)return {...observations,reason:S.workers.map(w=>w.waitReason)};
  // Fix the real after-crossing parking case, not unrelated wandering.
  for(let i=0;i<S.workers.length;i++){const w=S.workers[i];Object.assign(w,{x:lane[i],z:row,role:'Builder'});delete w.buildSite;clearWorkerRoute(w)}
  let stationed=false;
  for(let i=0;i<1050&&!stationed;i++){
   S.elapsed+=.10;
   for(const w of S.workers){const position={x:w.x,z:w.z};workerTick(w,.10);observations.maxStep=Math.max(observations.maxStep,dist2(w,position))}
   stationed=S.workers.every(w=>/waiting near town/.test(w.waitReason||''));
   if(i%5===0)await new Promise(r=>setTimeout(r,10))
  }
  const distances=S.workers.flatMap((a,i)=>S.workers.slice(i+1).map(b=>dist2(a,b)));
  const parked=S.workers.map(w=>!wet(Math.round(w.x),Math.round(w.z))&&!bridgeAt(w.x,w.z)&&walkable(w.x,w.z)&&own(Math.round(w.x),Math.round(w.z)));
  const w=S.workers[0],next=PATH_WORK_STEPS.map(([dx,dz])=>({x:Math.round(w.x)+dx*2,z:Math.round(w.z)+dz*2})).find(p=>!canBuild('road',p.x,p.z));
  const b={type:'road',...next,id:S.seq++,realm:R(),hp:100,progress:0,fire:0,priority:2};
  if(!next)throw Error('No dry tile to verify that new jobs interrupt standby.');
  S.buildings.push(b);navRevision++;S.elapsed+=.11;workerTick(w,.11);
  return {...observations,stationed,distances,parked,available:w.buildSite===b.id,tileCount:tiles.length,rounds,nextReason:w.waitReason};
 },fixture);
 assert.ok(outcome.unsupported&&outcome.isolatedRejected&&outcome.threeCrews,JSON.stringify(outcome));
 assert.equal(outcome.built,outcome.tileCount,JSON.stringify(outcome));
 assert.equal(outcome.egressWhileBuilding,0,JSON.stringify(outcome));assert.equal(outcome.unsupportedProgress,0);
 assert.equal(outcome.movedWhileHammering,0);assert.ok(outcome.maxStep<.6,JSON.stringify(outcome));
 assert.ok(outcome.paid[0]>0&&outcome.paid[1]);assert.ok(outcome.stationed&&outcome.available&&outcome.parked.every(Boolean)&&outcome.distances.every(d=>d>=.85),JSON.stringify(outcome));
 assert.deepEqual(errors,[]);
});
