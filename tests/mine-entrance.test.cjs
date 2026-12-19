const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const real=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_STORAGE_REPLAY||path.join(__dirname,'fixtures/town-hall-supplies.json'),'utf8'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const files=/^[a-z0-9-]+\.(?:html|js|css|svg|webp)$/i;
let server,browser,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||(f!=='pathfinding.worker.js'&&!files.test(f)))return res.writeHead(404).end();
  try{
   const file=withFixtureUnlocks(f,fs.readFileSync(path.join(app,f)));
   res.writeHead(200,{'Content-Type':types[path.extname(f)],'Cache-Control':'no-store'}).end(file);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
   args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
test.after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function boot(t,raw,device={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}){
 const context=await browser.newContext({...device,serviceWorkers:'block'});
 t.after(()=>context.close());
 const out=[],missing=[],errors=[];
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
  out.push(u.origin);return route.abort();
 });
 await context.addInitScript(({raw,disableWorker})=>{
  if(disableWorker)window.Worker=function(){throw new DOMException('Test disables the route Worker','NotSupportedError')};
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...raw,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[]}));
 },{raw,disableWorker:false});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+new URL(r.url()).pathname)});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 return {page,out,missing,errors};
}

const prepare=async (p)=>p.evaluate(()=>{
 speed=0;closeModal();S.time=11;S.roads=[];S.events=[];S.buildings=[];devOptions.unlocks=true;
 S.owned.Overworld=['0,0','1,0','-1,0','0,1','0,-1','1,1','-1,1','1,-1','-1,-1'];worldBounds();
 for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
 const live={id:990,type:'mine',x:-6.5,z:2.5,realm:R(),rotation:0,hp:100,level:2,progress:1,mineStock:{stone:2}};
 S.buildings=[live];S.seq=1000;S.r.wood=200;S.r.stone=200;navRevision++;
 const dest={x:6.5,z:3.5};
 return {id:live.id,dest};
});

test('all Mine rotations use either door shoulder, not a rear slope or a blocked middle tile',{timeout:55000},async t=>{
 const o=await boot(t,real,{viewport:{width:1280,height:800}}),p=o.page,data=await prepare(p);
 const result=await p.evaluate(({dest})=>{
  const move=S.buildings[0],results=[];
  for(let r=0;r<4;r++){
   const dx=Math.round(Math.sin(r*Math.PI/2)),dz=Math.round(Math.cos(r*Math.PI/2)),site={...dest,type:'mine',rotation:r};
   const rear={x:Math.round(dest.x-2.59*dx),z:Math.round(dest.z-2.59*dz)};
   const key=R()+':'+rear.x+','+rear.z,base=S.terrainEdits[key];S.terrainEdits[key]=2.5;
   const stand=buildingEntrance(site,.68),x=Math.round(stand.x),z=Math.round(stand.z);
   const walls=[0,-1,1].map((k,i)=>({id:500+i,type:'wall',realm:R(),x:x+dz*k,z:z-dx*k,hp:100,progress:1,rotation:0}));
   S.buildings=[move,walls[0]];navRevision++;
   const middle=entranceStandingClear(stand,move),clear=canBuild('mine',dest.x,dest.z,move,null,r),lanes=mineEntranceLanes(site,move).candidates;
   S.buildings=[move,...walls];navRevision++;
   const denied=canBuild('mine',dest.x,dest.z,move,null,r),issue=minePlacementIssue(dest,denied,move,r);
   results.push({middle,clear,lanes,denied,issue,rear:ground(rear.x,rear.z)});
   if(base===undefined)delete S.terrainEdits[key];else S.terrainEdits[key]=base
  }
  S.buildings=[move];S.owned.Overworld=['0,0'];navRevision++;
  const edge={x:7.5,z:2.5},why=canBuild('mine',edge.x,edge.z,move,null,0),issue=minePlacementIssue(edge,why,move,0);
  return {results,why,issue}
 },data);
 for(const pos of result.results){
  A.equal(pos.middle,false);A.equal(pos.clear,'');A.ok(pos.lanes.length);
  A.match(pos.denied,/Mine entrance/);A.match(pos.issue?.text,/X -?\d+ · Z -?\d+/);A.equal(pos.rear,2.5)
 }
 A.equal(result.why,'Footprint crosses unclaimed land');A.match(result.issue.text,/X 8/);A.deepEqual(o.errors,[]);
});

for(const phone of [false,true])test('Move Mine validates the actual north approach and uses a genuine '+(phone?'touch confirm':'desktop click'),{timeout:55000},async t=>{
 const o=await boot(t,real,phone?undefined:{viewport:{width:1280,height:800}}),p=o.page,{id,dest}=await prepare(p);
 await p.evaluate(id=>selectBuilding(id),id);
 const move=p.locator('#selection').getByRole('button',{name:'Move',exact:true});
 if(phone)await move.tap();else await move.click();
 await p.evaluate(({dest,phone})=>{
  const r=2,site={...dest,type:'mine',rotation:r},stand=buildingEntrance(site,.68),x=Math.round(stand.x),z=Math.round(stand.z);
  S.terrainEdits[R()+':'+Math.round(dest.x)+','+Math.round(dest.z+2.59)]=2.5;
  for(const d of [-1,0,1])S.buildings.push({id:520+d,type:'wall',realm:R(),x:x+d,z,hp:100,progress:1,rotation:0});
  rotation=r;hover={...dest,rawX:dest.x,rawZ:dest.z};target=[dest.x,ground(Math.round(dest.x),Math.round(dest.z)),dest.z];distance=15;az=Math.PI;el=.9;
  navRevision++;overlayKey='';touchBuildStatusKey='';updatePlacementControls();drawPlacementOverlay();renderTouchPlacement();
 },{dest,phone});
 const blocked=await p.evaluate(phone=>phone?touchPlacementCheck().err:$('placementStatus').textContent,phone);
 A.match(blocked,/Mine entrance.*X -?\d+ · Z -?\d+/);
 if(phone)A.equal(await p.locator('#touchBuildConfirm').isDisabled(),true);
 await p.evaluate(({dest})=>{
  S.buildings=S.buildings.filter(b=>b.id!==519&&b.id!==521);
  const rear=buildingEntrance({...dest,type:'mine',rotation:0},.68);
  for(const d of [-1,0,1])S.buildings.push({id:540+d,type:'wall',realm:R(),x:Math.round(rear.x)+d,z:Math.round(rear.z),hp:100,progress:1,rotation:0});
  navRevision++;overlayKey='';touchBuildStatusKey='';drawPlacementOverlay();renderTouchPlacement();
 },{dest});
 if(phone)A.equal(await p.locator('#touchBuildConfirm').isDisabled(),false);
 else A.match(await p.locator('#placementStatus').innerText(),/Ready to move/);
 if(phone)await p.locator('#touchBuildConfirm').tap();
 else{
  const hit=await p.evaluate(()=>{
   const box=canvas.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
   return {x,y,site:placementPoint(mode,rayGround(x,y)),target:document.elementFromPoint(x,y)?.id}
  });
  A.equal(hit.target,'view');A.deepEqual(hit.site,dest);await p.mouse.click(hit.x,hit.y)
 }
 const after=await p.evaluate(({id,dest})=>{
  const b=S.buildings.find(q=>q.id===id),terrain=ground(Math.round(dest.x),Math.round(dest.z+2.59)),stock=S.r.stone;
  if(b.relocating)finishBuilding(b);
  const worker={x:dest.x-2,z:dest.z-4,id:8,role:'Miner'},seat=mineAccess(worker,b);
  selectBuilding(id);
  return {moved:{x:b.x,z:b.z,rotation:b.rotation,level:b.level},stock,terrain,seat,selected:selected?.id}
 },{id,dest});
 A.deepEqual(after.moved,{...dest,rotation:2,level:2});A.equal(after.stock,200);A.equal(after.terrain,2.5);
 A.ok(after.seat&&after.seat.z<dest.z-2);A.equal(after.selected,id);A.deepEqual(o.errors,[])
});

test('early Mining keeps two jobs, then Chapter III lets a second Mine or upgrade add positions and teaches renewable wood',{timeout:110000},async t=>{
 const {page:p,errors}=await boot(t,real,{viewport:{width:1200,height:800}});
 const result=await p.evaluate(()=>{
  speed=0;closeModal();S.time=11;S.events=[];S.roads=[];S.progression.chapter=1;
  S.buildings=[{id:901,type:'mine',x:-6.5,z:2.5,realm:'Overworld',rotation:0,hp:100,level:1,progress:1},{id:902,type:'civic',x:0,z:0,realm:'Overworld',rotation:0,hp:100,level:1,progress:1}];
  S.workers=Array.from({length:5},(_,i)=>({...newWorker(i),x:1+i*.15,z:4}));
  S.r.wood=150;S.r.stone=140;S.r.gold=200;
  kingdomState().rank=1;navRevision++;syncJobs();uiDirty=true;
  const early=[setRole(S.workers[0],'Miner'),setRole(S.workers[1],'Miner'),setRole(S.workers[2],'Miner'),jobCapacity('Miner'),jobError(S.workers[2],'Miner'),villagePracticeVisible(MINER_EXPANSION),treeFarmPracticePending()];
  const count=storyQuests().filter(q=>q.chapter===2).length;
  S.progression.chapter=2;delete S.progression.journal?.villagePractice_mineExpansion;
  renderUI();window.openAvailableOptionalQuests();
  return {early,count,limit:buildLimit('mine'),tree:treeFarmPracticePending()}
 });
 A.deepEqual(result.early.slice(0,4),[true,true,false,2]);
 A.match(result.early[4],/filled \(2\/2\).*another Mine or upgrade/); A.equal(result.early[5],false);A.equal(result.early[6],false);
 A.ok(result.count>=4);A.equal(result.limit,'');A.equal(result.tree,true);
 const dialog=p.locator('#dialog');
 A.equal(await dialog.getByRole('button',{name:/Plant a Tree Farm/}).count(),1);
 await dialog.getByRole('button',{name:/Expand your mines/}).click();
 A.match(await dialog.innerText(),/Build → Production → Mine/);
 A.match(await dialog.innerText(),/Level 2 Mine has four positions/);
 await dialog.getByRole('button',{name:'Show Mine in Build'}).click();
 A.equal(await p.evaluate(()=>mode),null);
 await p.locator('#mobileNav [data-mobile-tab="build"]').click();
 await p.locator('#tabs').getByRole('button',{name:'Production',exact:true}).click();
 A.ok(await p.locator('#tiles').getByRole('button',{name:/^Mine,/}).isVisible());
 const grown=await p.evaluate(()=>{
  const second={id:903,type:'mine',x:6.5,z:3.5,realm:'Overworld',rotation:0,hp:100,level:1,progress:.7};
  S.buildings.push(second);const pending=jobCapacity('Miner');finishBuilding(second);
  const completed=[jobCapacity('Miner'),setRole(S.workers[2],'Miner'),!!S.progression.journal.villagePractice_mineExpansion];
  second.hp=0;S.buildings[0].level=2;navRevision++;syncJobs();
  return {pending,completed,upgraded:jobCapacity('Miner'),available:jobError(S.workers.find(w=>w.id!==governance().mayorId&&w.role==='Idle'),'Miner'),end:jobCapacity('Miner','End')};
 });
 A.deepEqual(grown,{pending:2,completed:[4,true,true],upgraded:4,available:'',end:0});
 A.deepEqual(errors,[]);
});

test('miners prefer a reachable completed shaft, keep cargo and accept explicit surface orders',{timeout:70000},async t=>{
 const {page:p,errors}=await boot(t,real,{viewport:{width:1150,height:780}});
 const facts=await p.evaluate(()=>{
  speed=0;closeModal();S.time=11;S.events=[];S.roads=[];S.terrainEdits={};S.progression.chapter=2;
  S.owned.Overworld=['0,0','-1,0','1,0','0,1','0,-1'];worldBounds();
  const person=(i,x,z,role)=>({...newWorker(i),x,z,role,primaryRole:role});
  const mine=(id,x,z)=>({id,type:'mine',x,z,realm:'Overworld',rotation:0,hp:100,level:1,progress:1,mineEntranceVersion:1});
  const first=mine(901,-6.5,2.5),second=mine(902,6.5,2.5);
  const wall=(id,x,z)=>({id,type:'wall',x,z,realm:'Overworld',rotation:0,hp:100,level:1,progress:1});
  const barriers=b=>[-1,0,1].map((d,i)=>wall(b.id*10+i,Math.round(b.x)+d,Math.round(b.z+2.68)));
  const w=person(0,3,3,'Miner'),f=person(1,4,3.5,'Miner'),g=person(2,4.5,3,'Miner');
  S.workers=[w,f,g];S.buildings=[first,second,...barriers(first)];for(const k of ['wood','stone','ore','redstone'])S.r[k]=0;
  w.workplaceId=first.id;navRevision++;
  const preferred=preferredMinerSite(w)?.id;
  f.workplaceId=second.id;g.workplaceId=first.id;navRevision++;
  const full=preferredMinerSite(g)?.id??null,keeps=g.workplaceId;
  f.workplaceId=null;S.buildings=S.buildings.filter(b=>b.type!=='wall');S.buildings.push(...barriers(first),...barriers(second));navRevision++;
  const fallback=preferredMinerSite(g)?.id??null,surface=gatheringCandidates(g,'Miner').some(n=>!n.building);
  const rock=gatheringCandidates(g,'Miner').find(n=>!n.building);
  if(!rock)throw Error('Need a real surface deposit');
  g.manualOrder={id:rock.id,previous:'Miner'};const manual=gatheringCandidates(g,'Miner').map(n=>n.id);
  g.carry={stone:3};g.phase='return';S.elapsed+=.2;
  const holdBefore=[g.carry.stone,g.workplaceId,g.phase];
  workerTick(g,.01);
  const holdAfter=[g.carry?.stone,g.workplaceId,g.phase];
  S.buildings=S.buildings.filter(b=>b.type!=='wall');navRevision++;
  g.manualOrder=null;g.carry=null;g.phase='seek';
  // This final assertion covers shaft preference over outside stone only.
  for(const n of makeNodes(R()))if(n.type==='stone'&&own(n.x,n.z))S.depleted[n.id]=S.elapsed+1e6;
  g.workplaceId=first.id;g.x=-4;g.z=5.6;clearWorkerRoute(g);
  const stand=mineEntranceLanes(first).candidates[0];Object.assign(g,{x:stand.x,z:stand.z});
  return {preferred,full,keeps,fallback,surface,manual,rock:rock.id,holdBefore,holdAfter};
 });
 A.equal(facts.preferred,902,JSON.stringify(facts)); A.equal(facts.full,null);A.equal(facts.keeps,901);
 A.equal(facts.fallback,null);A.equal(facts.surface,true);A.deepEqual(facts.manual,[facts.rock]);A.deepEqual(facts.holdAfter,facts.holdBefore);
 await p.waitForFunction(()=>{const g=S.workers[2];for(let i=0;i<5&&!g.insideMineId;i++){S.elapsed+=.05;workerTick(g,.05)}return g.insideMineId===901},{},{timeout:20000});
 A.deepEqual(errors,[]);
});

test('attached mines share rendered stonework but stay separate sites, levels and physical entrances',{timeout:75000},async t=>{
 const {page:p,errors,missing}=await boot(t,real,{viewport:{width:1280,height:800}});
 const state=await p.evaluate(()=>{
  speed=0;closeModal();S.time=11;S.events=[];S.roads=[];S.terrainEdits={};S.progression.chapter=2;
  S.owned.Overworld=['0,0','-1,0','1,0','0,1','0,-1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  const make=(id,x,z,level=1)=>({id,type:'mine',x,z,realm:R(),rotation:0,hp:100,level,progress:1,mineEntranceVersion:1});
  const a=make(991,-2.5,.5,1),b=make(992,1.5,.5,3);
  S.buildings=[a,b];
  const worker=(i,site)=>({...newWorker(i),x:site.x,z:site.z+4.4,role:'Miner',primaryRole:'Miner',workplaceId:site.id});
  S.workers=[worker(0,a),worker(1,b)];
  navRevision++;
  const both=[a,b].map(q=>mineJunctions(q).map(e=>e.peer));
  const pairMesh=batches(()=>{modelBuilding(a);modelBuilding(b)});
  const y=foundationHeight(a.x,a.z,specs.mine.size),seam=-.5;
  const hasSeam=mesh=>mesh.some((val,i)=>i%9===0&&Math.abs(val-seam)<.001&&Math.abs(mesh[i+1]-y-2.52)<.01&&Math.abs(mesh[i+2]-.5)<1.8);
  const joined=hasSeam(pairMesh);
  const probes=['gap','corner','different-level-grade','other-building','other-realm','incomplete','front','relocating','overlap','rotated-safe','partial'];
  const invalid={};
  for(const name of probes){
   const peer={...b};
   if(name==='gap')peer.x+=1;
   if(name==='corner')peer.z+=4;
   if(name==='different-level-grade')S.terrainEdits['Overworld:2,0']=.5;
   if(name==='other-building')peer.type='storage';
   if(name==='other-realm')peer.realm='End';
   if(name==='incomplete')peer.progress=.9;
   if(name==='front')peer.rotation=3;
   if(name==='relocating')peer.relocating=true;
   if(name==='overlap')peer.x-=1;
   if(name==='rotated-safe')peer.rotation=1;
   if(name==='partial')peer.z+=1;
   S.buildings=[a,peer];navRevision++;
   invalid[name]=mineJunctions(a).length;
   delete S.terrainEdits['Overworld:2,0'];
  }
  S.buildings=[a,b];navRevision++;
  const lanes=[a,b].map(q=>mineEntranceLanes(q).candidates);
  const badges=[a,b].map(q=>batches(()=>drawMineLevelBadge(q)).length);
  const perSite=[a,b].map(q=>mineStaff(q,'Miner').map(w=>w.workplaceId));
  target=[-.5,1,.5];distance=13;az=0;el=.78;worldObjects();objectsDirty=true;
  const rect=canvas.getBoundingClientRect(),proj=projectionOverlay(rect.width,rect.height);
  const points=[a,b].map(q=>{
   const [x,y]=proj([q.x,2.66,q.z+.4]);return {x:x+rect.left,y:y+rect.top}
  });
  const picks=points.map(({x,y})=>pickWorld(x,y)?.id??null);
  return {joined,both,invalid,lanes,badges,perSite,picks,points};
 });
 A.equal(state.joined,true);A.deepEqual(state.both,[[992],[991]]);
 A.deepEqual(state.invalid,{gap:0,corner:0,'different-level-grade':0,'other-building':0,'other-realm':0,incomplete:0,front:0,relocating:0,overlap:0,'rotated-safe':1,partial:1});
 A.ok(state.lanes.every(j=>j.length===3));
 A.ok(state.badges[1]>state.badges[0]);A.deepEqual(state.perSite,[[991],[992]]);
 A.deepEqual(state.picks,[991,992]);
 if(process.env.BLOCKSHIRE_MINE_PREVIEW)await p.screenshot({path:process.env.BLOCKSHIRE_MINE_PREVIEW});
 for(const [idx,point] of state.points.entries()){
  await p.mouse.click(point.x,point.y);
  A.equal(await p.evaluate(()=>selected?.id),991+idx);
 }
 await p.waitForFunction(()=>{
  for(let i=0;i<4;i++){S.elapsed+=.06;for(const w of S.workers)if(!w.insideMineId)workerTick(w,.06)}
  return S.workers.every((w,i)=>w.insideMineId===991+i)
 },{}, {timeout:20000});
 A.deepEqual(errors,[]);A.deepEqual(missing,[]);
});

test('mine fronts preview one short flight in any rotation and show exact ground repair for large drops',{timeout:65000},async t=>{
 const {page:p,errors}=await boot(t,real,{viewport:{width:1280,height:800}});
 const result=await p.evaluate(()=>{
  speed=0;closeModal();S.time=11;S.events=[];S.roads=[];S.terrainEdits={};S.progression.chapter=2;
  S.owned.Overworld=['0,0','-1,0','1,0','0,1','0,-1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  S.buildings=[];S.r.wood=300;S.r.stone=300;
  const base={id:995,type:'mine',x:-5.5,z:1.5,realm:R(),rotation:0,hp:100,level:1,progress:1,mineEntranceVersion:1};
  const samples=[];
  for(let rotation=0;rotation<4;rotation++){
   const b={...base,rotation},x=b.x,z=b.z;
   const testEdits=(height,scope=b)=>{S.terrainEdits={};if(height){const rear=fieldWorldPoint(scope,0,-1.45);S.terrainEdits[R()+':'+Math.round(rear.x)+','+Math.round(rear.z)]=height}navRevision++};
   testEdits(0);
   const flat=mineEntranceLanes(b),flatMesh=batches(()=>modelBuilding(b));
   testEdits(.5);
   const stairs=mineEntranceLanes(b),slopedMesh=batches(()=>modelBuilding(b));
   const virtualSurface=batches(()=>drawMineStairs(b));
   const ok=canBuild('mine',x,z,null,null,rotation);
   S.buildings=[b];navRevision++;
   const low=fieldWorldPoint(b,0,2.98),high=fieldWorldPoint(b,0,2.05);
   const heights=[playerHeight(low.x,low.z),playerHeight(high.x,high.z)];
   S.buildings=[];testEdits(2.5);
   const denied=canBuild('mine',x,z,null,null,rotation),issue=minePlacementIssue(b,denied,null,rotation);
   const center=fieldWorldPoint(b,0,2.68),last=mineEntranceLanes(b);
   samples.push({flatLanes:flat.candidates.length,flatStairs:flat.stairs.length,realLanes:stairs.candidates.length,visibleStairs:virtualSurface.length,
    extraMesh:slopedMesh.length-flatMesh.length,ok,heights,denied,issue,exact:[Math.round(center.x),Math.round(center.z)],blockedLanes:last.candidates.length})
  }
  S.terrainEdits={};const left={...base,x:-5.5},right={...base,id:996,x:-1.5};
  for(const b of [left,right]){const q=fieldWorldPoint(b,0,-1.45);S.terrainEdits[R()+':'+Math.round(q.x)+','+Math.round(q.z)]=.5;}
  S.buildings=[left,right];navRevision++;
  const people=[left,right].map((site,i)=>({...newWorker(i),x:site.x,z:site.z+4.28,role:'Miner',primaryRole:'Miner',workplaceId:site.id}));
  S.workers=people;for(const k of ['wood','stone','ore','redstone'])S.r[k]=0;
  // Start the first worker off-center. Its live path still has to reach
  // the real lower front before its stair ascent/entry animation begins.
  people[0].x-=.63;
  return samples
 });
 for(const s of result){
  A.equal(s.flatLanes,3);A.equal(s.flatStairs,0);A.equal(s.realLanes,3);
  A.ok(s.visibleStairs>0&&s.extraMesh>0);A.equal(s.ok,'');
  A.ok(s.heights[0]>0&&s.heights[1]>s.heights[0]&&s.heights[1]<=.56,JSON.stringify(s));
  A.match(s.denied,/Level or build up the ground in front/);A.equal(s.blockedLanes,0);
  A.deepEqual([s.issue.tile.x,s.issue.tile.z],s.exact);A.match(s.issue.text,/X .*Z /)
 }
 await p.waitForFunction(()=>{
  for(let i=0;i<4;i++){S.elapsed+=.055;for(const w of S.workers)if(!w.insideMineId)workerTick(w,.055)}
  return S.workers.every((w,i)=>w.insideMineId===995+i)
 },{}, {timeout:24000});
 A.deepEqual(errors,[]);
});
