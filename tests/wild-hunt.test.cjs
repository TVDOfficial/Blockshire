'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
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

async function launch(t,mobile=false,world=null){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(world=>{localStorage.setItem('blockshire-save-v2-background','off');if(world&&!localStorage.getItem('blockshire-save-v2'))localStorage.setItem('blockshire-save-v2',JSON.stringify(world));if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')},world);
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 if(!world){
  await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
  await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 }else await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}
const evidence=process.env.BLOCKSHIRE_EVIDENCE;
async function shot(p,name){
 if(!evidence)return;
 await fs.mkdir(evidence,{recursive:true});
 await p.screenshot({path:path.join(evidence,name+'.png')})
}

async function setupHunt(p,picture=false){
 return await p.evaluate(picture=>{
  speed=0;S.time=11;S.autoSkipNight=false;const w=S.workers[0];setRole(w,'Idle');
  let fixture=null;
  for(const a of animalList().filter(wildHuntYield).sort((a,b)=>dist2(a,townPosition())-dist2(b,townPosition()))){
   for(let i=0;i<8;i++){
    const a0=i*Math.PI/4,from={x:a.x+Math.sin(a0)*5.6,z:a.z+Math.cos(a0)*5.6};
    if(walkable(from.x,from.z)&&segmentClear(from.x,from.z,a.x,a.z)){fixture={a,from};break}
   }
   if(fixture)break
  }
  if(!fixture)throw new Error('No accessible test animal');
  const {a,from}=fixture;Object.assign(w,from);w.walkDistance=0;
  a.goal=null;a.wait=S.elapsed+4;
  selected={kind:'animal',id:a.id};revealInspector();renderUI();
  target=[(a.x+w.x)/2,ground(a.x,a.z)+.5,(a.z+w.z)/2];distance=10;
  function swordMesh(w){
   const data=batches(()=>actor(w,performance.now()/1000)),rgb=color('#aa914f'),pts=[];
   for(let i=0;i<data.length;i+=9)if(rgb.every((c,k)=>Math.abs(data[i+6+k]-c)<1e-6))
    pts.push([data[i],data[i+1],data[i+2]].map(v=>+v.toFixed(4)));
   return pts.length?{vertices:pts.length,tip:pts[0]}:null;
  }
  window.huntTestMesh=swordMesh;window.huntTrace=[];
  function traceHunt(){
   const o=w.huntOrder;
   if(o?.stage==='swing'){
    const t=S.elapsed-o.swingAt,last=window.huntTrace.at(-1);
    if(!last||t-last.t>.10)window.huntTrace.push({t,mesh:swordMesh(w),food:S.r.food,visible:animalList().some(n=>n.id===a.id)});
    if(picture&&window.huntTrace.length===2){speed=0;
     target=[(w.x+a.x)/2,ground(a.x,a.z)+.7,(w.z+a.z)/2];distance=6.1;az=(w.angle||0)+1.08;el=.86;lastDynamic=0;}

   }
   if(window.huntTrace.length<2&&!S.cleared[a.id])requestAnimationFrame(traceHunt)
  }
  requestAnimationFrame(traceHunt);
  return {id:a.id,food:S.r.food,yield:wildHuntYield(a),worker:w.id,role:w.role,baseSword:swordMesh(w)};
 },picture)
}
for(const mobile of [false,true])test('A villager walks with a sword and earns food only after a real strike '+(mobile?'on touch':'on desktop'),{timeout:55000},async t=>{
 const {p,errors}=await launch(t,mobile),state=await setupHunt(p,!!evidence);
 const act=b=>mobile?b.tap():b.click(),btn=p.getByRole('button',{name:/^Hunt for food/});await btn.waitFor();
 assert.equal(state.baseSword,null);
 assert.equal(await p.evaluate(()=>S.r.food),state.food,'selection never hunts');
 await act(btn);
 const queued=await p.evaluate(({id,worker})=>{
  const w=workers().find(w=>w.id===worker);return {food:S.r.food,stage:w.huntOrder?.stage,visible:animalList().some(a=>a.id===id),role:w.role,
   sword:window.huntTestMesh(w),duplicate:window.huntSelectedAnimal(),
   saved:JSON.parse(localStorage.getItem('blockshire-save-v2')).workers.find(q=>q.id===w.id)?.huntOrder?.animal};
 },state);
 assert.deepEqual({...queued,sword:!!queued.sword},{food:state.food,stage:'travel',visible:true,role:state.role,sword:true,duplicate:false,saved:state.id});
 await shot(p,mobile?'phone-hunt-ordered':'desktop-hunt-ordered');
 await act(p.locator('button[data-speed="1"]:visible').first());
 if(evidence){
  await p.waitForFunction(()=>window.huntTrace.length===2&&speed===0,null,{timeout:26000});
  await shot(p,mobile?'phone-sword-swing':'desktop-sword-swing');
  await act(p.locator('button[data-speed="1"]:visible').first());
 }
 await p.waitForFunction(({id,worker})=>S.cleared?.[id]&&!workers().find(w=>w.id===worker)?.huntOrder,state,{timeout:26000});
 await act(p.locator('button[data-speed="0"]:visible').first());
 const out=await p.evaluate(({id,worker})=>{
  const w=workers().find(w=>w.id===worker),save=JSON.parse(localStorage.getItem('blockshire-save-v2'));
  return {food:S.r.food,visible:animalList().some(a=>a.id===id),role:w.role,sword:window.huntTestMesh(w),walk:w.walkDistance,
   savedFood:save.r.food,savedRemoval:save.cleared[id],persistedHunt:!!save.workers.find(v=>v.id===worker).huntOrder,
   trace:window.huntTrace,logged:S.log.filter(e=>String(e).includes(' hunted a wild ')).length}
 },state);
 assert.equal(out.food,state.food+state.yield);assert.equal(out.savedFood,out.food);assert.ok(out.walk>2);
 assert.equal(out.role,state.role);assert.equal(out.sword,null);assert.equal(out.visible,false);assert.equal(out.savedRemoval,true);
 assert.equal(out.persistedHunt,false);assert.equal(out.logged,1);assert.equal(out.trace.length,2,JSON.stringify(out.trace));
 assert.ok(out.trace.every(q=>q.food===state.food&&q.visible&&q.mesh?.vertices>=36));assert.notDeepEqual(out.trace[0].mesh.tip,out.trace[1].mesh.tip);
 await shot(p,mobile?'phone-hunt-complete':'desktop-hunt-complete');
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 assert.deepEqual(await p.evaluate(id=>[!!S.cleared[id],animalList().some(a=>a.id===id),S.r.food],state.id),[true,false,out.food]);
 assert.deepEqual(errors,[]);
});

test('Cancel or a changed job restores the villager without removing the animal or granting food',async t=>{
 const {p,errors}=await launch(t),state=await setupHunt(p);
 const button=p.getByRole('button',{name:/^Hunt for food/});
 await button.click();await p.getByRole('button',{name:'Cancel hunt'}).click();
 assert.deepEqual(await p.evaluate(state=>{const w=workers().find(v=>v.id===state.worker);return [!!w.huntOrder,w.role,S.r.food,!!S.cleared[state.id]]},state),
  [false,state.role,state.food,false]);
 await button.click();
 assert.equal(await p.evaluate(id=>setRole(workers().find(v=>v.id===id),'Woodcutter'),state.worker),true);
 assert.deepEqual(await p.evaluate(state=>{const w=workers().find(v=>v.id===state.worker);return [!!w.huntOrder,w.role,S.r.food,!!S.cleared[state.id]]},state),
  [false,'Woodcutter',state.food,false]);
 assert.deepEqual(errors,[]);
});
test('Hunting never mutates full storage, herd transfers or penned/cosmetic animals',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const a=animalList().find(v=>!v.pen&&wildHuntYield(v)),id=a.id;setRole(S.workers[0],'Idle');
  selected={kind:'animal',id};S.r.food+=storageFree('food');
  const before=S.r.food;
  const full=window.huntSelectedAnimal(),disabled=huntActionMarkup(a).includes('disabled');
  const roomUnchanged=before===S.r.food&&!S.cleared?.[id]&&animalList().some(v=>v.id===id);
  S.r.food-=5;
  const notTargets=[{...a,pen:77},{...a,juvenile:true},{...a,cosmetic:true},{...a,kind:'dolphin'}].map(wildHuntYield);
  S.workers[0].herd={animal:id}; const inHerd=window.huntSelectedAnimal();
  return {full,disabled,roomUnchanged,notTargets,inHerd,marked:!!S.cleared?.[id],food:S.r.food,before};
 });
 assert.deepEqual(result,{full:false,disabled:true,roomUnchanged:true,notTargets:[0,0,0,0],inHerd:false,marked:false,food:result.before-5,before:result.before});
 assert.deepEqual(errors,[]);
});

test('An old village can reload a queued hunt before impact without granting food early', {timeout:55000},async t=>{
 const raw=structuredClone(require('./fixtures/town-hall-supplies.json'));
 for(const w of raw.workers){w.carry=null;w.phase='seek';w.role='Guard';delete w.manualOrder;delete w.huntOrder}
 raw.offlineEligible=false;raw.nextEvent=999999;raw.trader=null;raw.nextMerchant=999999;
 if(raw.governance?.policies)for(const k of Object.keys(raw.governance.policies))raw.governance.policies[k]=false;
 raw.governance.mayorId=null;raw.r.food=26;
 const {p,errors}=await launch(t,false,raw),state=await setupHunt(p);
 await p.getByRole('button',{name:/^Hunt for food/}).click();
 const original=await p.evaluate(worker=>JSON.parse(localStorage.getItem('blockshire-save-v2')).workers.find(w=>w.id===worker).huntOrder,state.worker);
 assert.equal(original.animal,state.id);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.locator('button[data-speed="0"]:visible').first().click();
 assert.deepEqual(await p.evaluate(({id,worker})=>[S.r.food,!!S.cleared[id],workers().find(w=>w.id===worker)?.huntOrder?.animal],state),[state.food,false,state.id]);
 await p.locator('button[data-speed="1"]:visible').first().click();
 await p.waitForFunction(({id,worker})=>!!S.cleared[id]&&!workers().find(w=>w.id===worker)?.huntOrder,state,{timeout:24000});
 assert.equal(await p.evaluate(()=>S.r.food),state.food+state.yield);assert.deepEqual(errors,[]);
});

test('No eligible adult cannot dispatch a hunt, and storage becoming full safely cancels a queued order',async t=>{
 const {p,errors}=await launch(t,true),state=await setupHunt(p);
 await p.evaluate(wid=>{const w=workers().find(v=>v.id===wid);w.carry={wood:1};w.phase='return';renderSelection(true)},state.worker);
 const btn=p.getByRole('button',{name:/^Hunt for food/});
 assert.equal(await btn.isDisabled(),true);
 assert.equal(await p.evaluate(()=>window.huntSelectedAnimal()),false);
 await p.evaluate(wid=>{const w=workers().find(v=>v.id===wid);w.carry=null;w.phase='seek';renderSelection(true)},state.worker);
 await btn.tap();
 const result=await p.evaluate(({id,worker})=>{
  const w=workers().find(v=>v.id===worker);S.r.food+=storageFree('food');const stock=S.r.food;huntTick(w,.1);
  return {cancelled:!w.huntOrder,untouched:stock===S.r.food,removed:!!S.cleared[id]};
 },state);
 assert.deepEqual(result,{cancelled:true,untouched:true,removed:false});assert.deepEqual(errors,[]);
});
