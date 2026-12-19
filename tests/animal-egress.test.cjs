const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const real=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_STORAGE_REPLAY||path.join(__dirname,'fixtures/town-hall-supplies.json'),'utf8'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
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
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...raw,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[]}));
 },{raw,disableWorker:false});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+new URL(r.url()).pathname)});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 return {page,out,missing,errors};
}


const desktop={viewport:{width:1280,height:800}};
const fixture=page=>page.evaluate(()=>{
 speed=0;S.time=11;devOptions.unlocks=true;S.buildings=[];S.roads=[];S.workers=[newWorker()];
 S.owned.Overworld=['0,0','-1,0','0,-1','1,0','0,1','1,1','-1,-1','-1,1','1,-1'];worldBounds();
 for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
 S.r.wood=100;S.r.stone=100;navRevision++;
 const type='barracks';
 for(const n of makeNodes(R()).filter(n=>n.type==='animals'&&Math.abs(n.x)<13&&Math.abs(n.z)<13&&animalKind(n)==='cow')){
  const x=n.x,z=n.z;
  if(canBuild(type,x,z,null,null,0)||canBuild(type,x,z,null,null,1))continue;
  const site={x,z,type};const a=animalList().find(a=>a.id===n.id);
  if(a)return {site,id:a.id};
 }
 throw new Error('No current wild cow in a valid test Barracks footprint');
});
for(const phone of [false,true])test('a real '+(phone?'touch':'desktop')+' Barracks placement lets the cow walk out and prevents re-entry',{timeout:45000},async t=>{
 const o=await boot(t,real,phone?undefined:desktop),p=o.page,plan=await fixture(p);
 const act=l=>phone?l.tap():l.click();
 await act(p.locator('#mobileNav [data-mobile-tab="build"]'));
 const switcher=p.locator('#buildCats [data-build-category="Defence"],#catTabs [data-build-category="Defence"]').or(p.getByRole('button',{name:'Defence',exact:true})).first();
 if(!await p.locator('#tiles [onclick="choose(\'barracks\')"]').isVisible())await act(switcher);
 await act(p.locator('#tiles [onclick="choose(\'barracks\')"]'));
 const before=await p.evaluate(({site,id,phone})=>{
  hover={...site,rawX:site.x,rawZ:site.z};rotation=phone?1:0;placementCache.key='';overlayKey='';
  target=[site.x,ground(site.x,site.z),site.z];distance=18;
  updatePlacementControls();const a=animalList().find(a=>a.id===id);
  return {x:a.x,z:a.z,kind:a.kind,mode,err:canBuild(mode,site.x,site.z,null,null,rotation),touch:$('touchBuildStatus').textContent};
 },{...plan,phone});
 A.equal(before.err,'');A.equal(before.kind,'cow');
 if(phone){if(await p.locator('#touchBuildConfirm').isDisabled())await p.locator('#touchBuildFind').tap();A.equal(await p.locator('#touchBuildConfirm').isDisabled(),false,await p.locator('#touchBuildStatus').innerText());await p.locator('#touchBuildConfirm').tap();}
 else{
  const hit=await p.evaluate(()=>{const b=canvas.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;return {x,y,at:placementPoint(mode,rayGround(x,y))}});
  A.deepEqual(hit.at,{x:plan.site.x,z:plan.site.z});
  await p.mouse.click(hit.x,hit.y);
 }
 const result=await p.evaluate(({site,id})=>{
  const b=buildings().find(b=>b.type===site.type&&b.x===site.x&&b.z===site.z),a=animalList().find(a=>a.id===id);
  if(!b||!a)return {built:!!b,cow:!!a};
  const from={x:a.x,z:a.z},blocked=!!wildSite(a,a.x,a.z);let maxStep=0,moved=false,reentered=false,exited=false;
  for(let i=0;i<220;i++){
   const q={x:a.x,z:a.z};S.elapsed+=.05;tickAnimals(.05);
   maxStep=Math.max(maxStep,dist2(a,q));moved||=a.moving;
   if(!wildSite(a,a.x,a.z))exited=true;else if(exited)reentered=true;
   if(i===100)finishBuilding(b)
  }
  // Try a straight, pre-existing wander goal aimed through the finished footprint.
  a.goal={x:b.x,z:b.z};a.angle=Math.atan2(b.x-a.x,b.z-a.z);
  for(let i=0;i<90;i++){S.elapsed+=.05;tickAnimals(.05);reentered||=!!wildSite(a,a.x,a.z)}
  return {built:true,blocked,from,exited,reentered,moved,maxStep,complete:complete(b),inside:!!wildSite(a,a.x,a.z),sameId:animalList().filter(v=>v.id===id).length,stored:S.r.animals};
 },plan);
 A.equal(result.built,true);A.equal(result.blocked,true);A.equal(result.exited,true);A.equal(result.reentered,false);A.equal(result.moved,true);A.ok(result.maxStep<.10,result.maxStep);A.equal(result.complete,true);A.equal(result.inside,false);A.equal(result.sameId,1);A.equal(result.stored,real.r.animals||0);A.deepEqual(o.errors,[]);
 console.log(JSON.stringify({mode:phone?'phone':'desktop',result}));
});

test('old completed Barracks save walks a naturally spawned cow out of every rotation; blocked legacy exits fall back to dry exterior; penned herd is preserved',{timeout:65000},async t=>{
 const probe=await boot(t,real,desktop),plan=await fixture(probe.page);
 const raw=await probe.page.evaluate(({site})=>({...S,buildings:[
  {id:991,...site,hp:100,realm:R(),rotation:0,level:1,progress:1}
 ]}),plan);
 const old=await boot(t,raw,desktop);
 const startButton=old.page.locator('[onclick="enterKingdom()"]');if(await startButton.isVisible())await startButton.click();
 const r=await old.page.evaluate(({id})=>{
  speed=0;const b=S.buildings.find(b=>b.id===991),a=animalList().find(a=>a.id===id),cases=[];
  if(!a)return {cow:false};
  for(let rot=0;rot<4;rot++){
   b.rotation=rot;navRevision++;Object.assign(a,{x:b.x,z:b.z,goal:null,escape:null,wait:0});
   let stepMax=0,ran=0;
   for(let i=0;i<120;i++){const from={x:a.x,z:a.z};S.elapsed+=.05;tickAnimals(.05);stepMax=Math.max(stepMax,dist2(from,a));if(a.moving)ran++;if(!wildSite(a,a.x,a.z))break}
   const x=a.x-b.x,z=a.z-b.z;
   cases.push({ran,stepMax,front:Math.round(Math.sin(rot*Math.PI/2))*x+Math.round(Math.cos(rot*Math.PI/2))*z,outside:!wildSite(a,a.x,a.z)});
  }
  b.rotation=0;const front=buildingEntrance(b,1.07);
  S.buildings.push({id:992,type:'wall',...front,hp:100,realm:R(),rotation:0,level:1,progress:1});
  const pen={id:993,type:'pen',x:14,z:8,hp:100,realm:R(),rotation:0,level:1,progress:1,animals:3,livestock:['cow','pig','sheep']};
  S.buildings.push(pen);navRevision++;Object.assign(a,{x:b.x,z:b.z,goal:null,escape:null});
  const start={x:a.x,z:a.z};S.elapsed+=.05;tickAnimals(.05);
  const dry=!wet(a.x,a.z),fallback=!wildSite(a,a.x,a.z)&&dist2(a,start)>.1;
  for(let i=0;i<90;i++){S.elapsed+=.05;tickAnimals(.05)}
  return {cow:true,cases,dry,fallback,keepers:animalList().filter(a=>a.pen===993).map(a=>[a.kind,dist2(a,pen)<3]),livestock:pen.livestock,stock:pen.animals};
 },plan);
 A.equal(r.cow,true);for(const c of r.cases){A.equal(c.outside,true);A.ok(c.front>3,c.front);A.ok(c.ran>8);A.ok(c.stepMax<.10)}
 A.equal(r.dry,true);A.equal(r.fallback,true);A.deepEqual(r.keepers,[['cow',true],['pig',true],['sheep',true]]);A.deepEqual(r.livestock,['cow','pig','sheep']);A.equal(r.stock,3);A.deepEqual(old.errors,[]);
 console.log(JSON.stringify(r));
});

for(const phone of [false,true])test('Herder chooses the animal closest to the pen and escorts it through the assigned gate on '+(phone?'phone':'desktop'),{timeout:75000},async t=>{
 const {page,errors}=await boot(t,real,phone?undefined:desktop);
 const r=await page.evaluate(async()=>{
  speed=0;
  S.time=11;S.roads=[];S.workers=[newWorker()];S.owned.Overworld=['0,0','1,0','-1,0','0,-1','0,1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  const pen={id:901,x:3,z:0,type:'pen',hp:100,realm:R(),rotation:0,level:1,progress:1};
  const animals=[{id:'worker-near',kind:'sheep',x:-5,z:5},{id:'pen-near',kind:'horse',x:4,z:4},{id:'later',kind:'pig',x:9,z:2}];
  S.buildings=[pen];navRevision++;
  const w=S.workers[0];Object.assign(w,{x:-4,z:5,role:'Herder',primaryRole:'Herder',workplaceId:pen.id});
  const original=animalList;animalList=()=>animals;
  try{
   herderTick(w,.05);
   const chosen=w.herd?.animal,starts={x:w.x,z:w.z};let maxStep=0,sawGate=false;
   for(let i=0;i<950&&!penHorses(pen).length;i++){
    const previous={x:w.x,z:w.z};S.elapsed+=.05;herderTick(w,.05);
    maxStep=Math.max(maxStep,dist2(previous,w));
    sawGate ||= w.herd?.stage==='enter';
    if(i%4===0)await new Promise(r=>setTimeout(r,3));
   }
   const reserved=newWorker(4);reserved.huntOrder={animal:'pen-near'};S.workers.push(reserved);
   const alternate=herdCandidate(w,pen,true,true)?.id;
   return {chosen,alternate,maxStep,sawGate,moved:dist2(w,starts)>1,stored:penHorses(pen).map(h=>h.id),reason:w.waitReason};
  }finally{animalList=original}
 });
 A.equal(r.chosen,'pen-near',JSON.stringify(r));A.equal(r.alternate,'later');
 A.ok(r.sawGate&&r.moved,JSON.stringify(r));A.equal(r.stored.length,1,JSON.stringify(r));
 A.ok(r.maxStep<.30,JSON.stringify(r));A.deepEqual(errors,[]);
});

test('Herder rejects a genuinely inaccessible closer animal, full horse space, and another worker’s target',{timeout:74000},async t=>{
 const {page,errors}=await boot(t,real,desktop);
 const r=await page.evaluate(async()=>{
  speed=0;S.time=11;S.roads=[];S.workers=[newWorker(),newWorker(6)];S.owned.Overworld=['0,0','1,0','-1,0','0,-1','0,1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  const pen={id:901,x:1,z:0,type:'pen',hp:100,realm:R(),rotation:0,level:1,progress:1};
  // A legacy obstructed animal cannot be reached or safely leashed.
  const house={id:902,x:5,z:1,type:'house',hp:100,realm:R(),rotation:0,level:1,progress:1};
  const animals=[{id:'blocked',kind:'pig',x:5,z:1},{id:'reserved',kind:'sheep',x:1,z:4.5},{id:'free',kind:'sheep',x:-6,z:4},{id:'horse-cap',kind:'horse',x:3,z:4}];
  S.buildings=[pen,house];navRevision++;const w=S.workers[0],p=S.workers[1];
  Object.assign(w,{x:-4,z:5,role:'Herder',primaryRole:'Herder',workplaceId:pen.id});
  p.huntOrder={animal:'reserved'};
  const original=animalList;animalList=()=>animals;
  try{
   pen.horses=[{id:10},{id:11}];
   herderTick(w,.05);const first=w.herd?.animal;
   for(let i=0;i<650&&w.herd?.animal!=='free';i++){S.elapsed+=.08;herderTick(w,.08);if(i%4===0)await new Promise(r=>setTimeout(r,3))}
   return {first,next:w.herd?.animal,blockedUntil:w.herdFailures?.blocked,clock:S.elapsed,capacity:penHorses(pen).length};
  }finally{animalList=original}
 });
 A.equal(r.first,'blocked',JSON.stringify(r));A.equal(r.next,'free',JSON.stringify(r));A.ok(r.blockedUntil>r.clock);A.equal(r.capacity,2);A.deepEqual(errors,[]);
});
