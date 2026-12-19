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

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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
const evidence=process.env.BLOCKSHIRE_EVIDENCE;
async function shot(p,name){
 if(!evidence)return;
 await fs.mkdir(evidence,{recursive:true});
 await p.screenshot({path:path.join(evidence,name+'.png')})
}

test('the village reaches the real camp sleep state, renders low, and wakes without losing work or world data',async t=>{
 const {p,errors}=await launch(t);
 const start=await p.evaluate(()=>{
  const w=S.workers[0];
  Object.assign(w,{x:-.2,z:2.3,gender:'male',hairStyle:1,hairColor:0,skinTone:0,role:'Woodcutter',primaryRole:'Woodcutter'});
  S.time=21.15;target=[-.1,.25,2.45];az=.65;el=.88;distance=7;
  closeModal();selected=null;lastDynamic=0;
  return {id:w.id,home:w.homeId,saveVersion:S.version}
 });
 assert.equal(start.home,null,'must not be a housed fixture');
 // Allow the real pathfinding worker to asynchronously deliver its route.
 await p.waitForFunction(()=>{const w=S.workers[0];sleepTick(w,.1);return w.sleepState==='camp'},null,{timeout:10000,polling:80});
 const bed=await p.evaluate(()=>{
  const w=S.workers[0],time=performance.now()/1000;
  campRestPose(w,time);const rest=campRestPose(w,time+1),b=campSleepBounds(w);
  const mesh=batches(()=>campSleeper(w,time+1,rest));
  let lo=Infinity,hi=-Infinity;
  for(let i=1;i<mesh.length;i+=9){lo=Math.min(lo,mesh[i]);hi=Math.max(hi,mesh[i])}
  const rect=canvas.getBoundingClientRect(),pixel=projectionOverlay(rect.width,rect.height)([b.x,b.y+.22,b.z]);
  const hit=pickWorld(rect.left+pixel[0],rect.top+pixel[1]);
  target=[b.x,.24,b.z];lastDynamic=0;
  return {rest:rest.p,b,lo,hi,picked:hit?.id,kind:hit?.kind,compact:rest.bed.compact}
 });
 assert.equal(bed.rest,1);
 assert.equal(bed.compact,false);
 assert.ok(bed.hi-bed.lo<.80,JSON.stringify(bed));
 assert.ok(bed.lo>=bed.b.y && bed.lo-bed.b.y<.02,'bedroll sits on surface');
 assert.equal(bed.picked,start.id);assert.equal(bed.kind,'worker');
 await p.waitForTimeout(550);
 await shot(p,'camp-sleep-desktop');
 const wake=await p.evaluate(()=>{
  const w=S.workers[0],time=performance.now()/1000;campRestPose(w,time+1);
  S.time=6.25;
  const stillSleeping=sleepTick(w,.05),initial=campRestPose(w,time+1.01)?.p;
  const midway=campRestPose(w,time+1.185)?.p,end=campRestPose(w,time+1.42);
  saveGame(true);const old=JSON.parse(localStorage.getItem('blockshire-save-v2'));
  return {stillSleeping,initial,midway,end,endState:w.sleepState??null,oldRole:old.workers[0].primaryRole,oldSave:old.version,savedVisualFields:Object.keys(old.workers[0]).filter(k=>k.startsWith('campRest')||k==='bed')};
 });
 assert.equal(wake.stillSleeping,false);assert.equal(wake.initial,1);
 assert.ok(wake.midway>.40&&wake.midway<.60,JSON.stringify(wake));
 assert.equal(wake.end,null);assert.equal(wake.endState,null);
 assert.equal(wake.oldRole,'Woodcutter');assert.equal(wake.oldSave,start.saveVersion);
 assert.deepEqual(wake.savedVisualFields,[]);assert.deepEqual(errors,[]);
});

test('nearby sleepers get separate bedrolls on phone; no adult outfit detail is applied to a child',async t=>{
 const {p,errors}=await launch(t,true);
 const result=await p.evaluate(()=>{
  const spawn=(id,x,z,gender,hairStyle,ageStage='adult')=>Object.assign(newWorker(id-1),{name:'Test '+id,id,x,z,angle:.25,gender,hairStyle,hairColor:1,skinTone:1,ageStage});
  const a=spawn(1,-.2,1.7,'female',0),b=spawn(2,.6,2.35,'female',1),c=spawn(3,-1,1.7,'male',2);
  S.workers=[a,b,c];S.time=22;
  const n=performance.now()/1000;
  let origins=S.workers.map(w=>{campRestPose(w,n);return {...w}});
  const poses=S.workers.map((w,i)=>{w.sleepState='camp';campRestPose(w,n+.01);const mid=campRestPose(w,n+.29).p;campRestPose(w,n+.65);return {bounds:campSleepBounds(w),mid,full:campRestCache.get(w).p,compact:campRestCache.get(w).bed.compact,pos:[w.x,w.z,origins[i].x,origins[i].z]}});
  const count=(w,rest=0)=>batches(()=>actor(w,n,null,rest)).length;
  // A long-haired adult gains outfit pieces. Children with the same hairstyle keep the legacy geometry budget.
  const g=spawn(8,3,3,'female',2),u=spawn(9,3,3,'female',2,'child');
  const grown=count(g),child=count(u);
  target=[-.2,.2,2.25];az=.30;el=.90;distance=6;lastDynamic=0;
  return {poses,grown,child,hasTouch:matchMedia('(pointer:coarse)').matches}
 });
 assert.equal(result.hasTouch,true);
 for(const v of result.poses){assert.ok(v.mid>.45&&v.mid<.55);assert.equal(v.full,1);assert.equal(v.compact,false,JSON.stringify(result));assert.deepEqual(v.pos.slice(0,2),v.pos.slice(2))}
 const boxes=result.poses.map(v=>v.bounds);
 for(let i=0;i<boxes.length;i++)for(const b of boxes.slice(i+1)){
  const a=boxes[i],overlap=Math.abs(a.x-b.x)<a.rx+b.rx-.09&&Math.abs(a.z-b.z)<a.rz+b.rz-.09;
  assert.equal(overlap,false,JSON.stringify({a,b}));
 }
 assert.ok(result.grown>result.child);
 assert.deepEqual(errors,[]);
 await p.waitForTimeout(800);
 await shot(p,'camp-sleep-landscape-phone');
});

test('walking boot and belt meshes do not share rear planes; adult variations retain profession colors',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const make=(id,gender,hairStyle,role='Idle')=>Object.assign(newWorker(id-1),{x:id*.9,z:2.6,gender,hairStyle,hairColor:1,skinTone:1,role,walkDistance:2.0,movedAt:S.elapsed,angle:Math.PI});
  const g=make(1,'female',0,'Woodcutter'),f=make(2,'female',1,'Farmer'),m=make(3,'male',0,'Idle'),l=make(4,'female',2,'Idle');
  g.x=-1.5;f.x=-.5;m.x=.5;l.x=1.5;S.workers=[g,f,m,l];
  const read=(w,idx)=>{
   const mesh=batches(()=>actor(w,performance.now()/1000)),o=idx*36*9;
   let zlo=Infinity,zhi=-Infinity;
   for(let i=o;i<o+36*9;i+=9){zlo=Math.min(zlo,mesh[i+2]);zhi=Math.max(zhi,mesh[i+2])}
   return {zlo,zhi,vertices:mesh.length/9}
  };
  const a=read(m,0),b=read(m,1);
  // True unrotated back depth of each boot/trouser pair prevents the rear texture from fighting.
  // Any terrain floor correction only affects Y.
  const colors=[g,f].map((w,i)=>{
   const mesh=batches(()=>actor(w,performance.now()/1000)),c=color(i===0?'#98704b':'#bea065');
   let hits=0;for(let j=6;j<mesh.length;j+=9)if(c.every((n,k)=>Math.abs(n-mesh[j+k])<1e-5))hits++;
   return hits
  });
  for(const w of S.workers)w.angle=.45;
  poseCache.clear();target=[0,.75,2.6];az=.45;el=.47;distance=6.5;lastDynamic=0;
  return {a,b,colors,variants:[g,f,m,l].map(w=>batches(()=>actor(w,performance.now()/1000)).length)}
 });
 assert.ok(Math.abs(result.a.zhi-result.b.zhi)>.02,JSON.stringify(result));
 assert.ok(result.colors.every(n=>n>36),JSON.stringify(result));
 assert.ok(new Set(result.variants).size>=3);
 assert.deepEqual(errors,[]);
 await p.waitForTimeout(550);
 await shot(p,'adult-villager-variants-desktop');
});

for(const mobile of [false,true])test('seeded female silhouettes stay distinct and bounded in the walking rig '+(mobile?'on phone':'on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const result=await p.evaluate(()=>{
  const lineup=[0,1,2].map((hairStyle,i)=>Object.assign(newWorker(i),{
   id:[30,31,33][i],x:(i-1)*.89,z:2.6,gender:'female',hairStyle,hairColor:i,skinTone:i*2,
   angle:.91,role:'Idle',primaryRole:'Idle',walkDistance:.15,movedAt:S.elapsed
  }));
  S.workers=lineup; S.time=11; closeModal(); selected=null;
  target=[0,.83,2.6];az=.30;el=.27;distance=4.5;
  const now=performance.now()/1000;
  const results=lineup.map(w=>{
   const measure=(dist,moving)=>{
    speed=moving?1:0; w.walkDistance=dist;
    const mesh=batches(()=>actor(w,now));
    let max=0;for(let i=1;i<mesh.length;i+=9)max=Math.max(max,mesh[i]);
    return {mesh, max, verts:mesh.length/9};
   };
   const motion=measure(.15,true),opposite=measure(.39,true);
   const settled=measure(.15,false);
   const motionDelta=Array.from(motion.mesh.slice(0,36*9)).some((v,i)=>Math.abs(v-opposite.mesh[i])>.001);
   return {verts:motion.verts,motionDelta,height:settled.max-supportHeight(w.x,w.z,.33),style:w.hairStyle,skin:w.skinTone};
  });
  speed=0;lastDynamic=0;
  return results
 });
 assert.deepEqual(result.map(r=>r.style),[0,1,2]);
 assert.deepEqual(result.map(r=>r.skin),[0,2,4]);
 for(const a of result){
  assert(a.motionDelta,JSON.stringify(a));
  assert(a.height<1.86 && a.height>1.58,JSON.stringify(a));
  assert(a.verts<=2200,JSON.stringify(a));
 }
 assert.deepEqual(errors,[]);
 await p.waitForTimeout(500);
 await shot(p,mobile?'female-silhouettes-phone':'female-silhouettes-desktop');
 if(!mobile){
  await p.evaluate(()=>{for(const w of S.workers)w.angle=2.71; poseCache.clear();lastDynamic=0;});
  await p.waitForTimeout(450);
  await shot(p,'female-silhouettes-rear-three-quarter');
  await p.evaluate(()=>{for(const w of S.workers)w.angle=1.87; poseCache.clear();lastDynamic=0;});
  await p.waitForTimeout(450);
  await shot(p,'female-silhouettes-side');
  await p.evaluate(()=>{speed=1;for(const w of S.workers){w.angle=.30; w.walkDistance=.15; w.movedAt=S.elapsed;} poseCache.clear();lastDynamic=0;});
  await p.waitForTimeout(180);
  await shot(p,'female-silhouettes-walking');
 }
});

for(const mobile of [false,true])test('builder workwear and hair fit the walking rig '+(mobile?'on phone':'on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const result=await p.evaluate(()=>{
  const lineup=[0,1,2].map((hairStyle,i)=>Object.assign(newWorker(i),{
   id:[30,31,33][i],x:(i-1)*.89,z:2.6,gender:'female',hairStyle,hairColor:i,skinTone:i*2,
   angle:.91,role:'Builder',primaryRole:'Builder',name:'Elara',walkDistance:.15,movedAt:S.elapsed
  }));
  S.workers=lineup; S.time=11; closeModal(); selected=null;
  target=[0,.83,2.6];az=.30;el=.27;distance=4.5;
  const now=performance.now()/1000;
  const results=lineup.map(w=>{
   const measure=(dist,moving)=>{
    speed=moving?1:0; w.walkDistance=dist;
    const mesh=batches(()=>actor(w,now));
    let max=0;for(let i=1;i<mesh.length;i+=9)max=Math.max(max,mesh[i]);
    return {mesh, max, verts:mesh.length/9};
   };
   const motion=measure(.15,true),opposite=measure(.39,true);
   const settled=measure(.15,false);
   const motionDelta=Array.from(motion.mesh.slice(0,36*9)).some((v,i)=>Math.abs(v-opposite.mesh[i])>.001);
   return {verts:motion.verts,motionDelta,height:settled.max-supportHeight(w.x,w.z,.33),style:w.hairStyle,skin:w.skinTone};
  });
  speed=0;lastDynamic=0;
  return results
 });
 assert.deepEqual(result.map(r=>r.style),[0,1,2]);
 assert.deepEqual(result.map(r=>r.skin),[0,2,4]);
 for(const a of result){
  assert(a.motionDelta,JSON.stringify(a));
  assert(a.height<1.86 && a.height>1.58,JSON.stringify(a));
  assert(a.verts<=2500,JSON.stringify(a));
 }
 assert.deepEqual(errors,[]);
 await p.waitForTimeout(500);
 await shot(p,mobile?'builder-workwear-phone':'builder-workwear-desktop');
 if(!mobile){
  await p.evaluate(()=>{for(const w of S.workers)w.angle=2.71; poseCache.clear();lastDynamic=0;});
  await p.waitForTimeout(450);
  await shot(p,'builder-workwear-rear-three-quarter');
  await p.evaluate(()=>{for(const w of S.workers)w.angle=1.87; poseCache.clear();lastDynamic=0;});
  await p.waitForTimeout(450);
  await shot(p,'builder-workwear-side');
  await p.evaluate(()=>{speed=1;for(const w of S.workers){w.angle=.30; w.walkDistance=.15; w.movedAt=S.elapsed;} poseCache.clear();lastDynamic=0;});
  await p.waitForTimeout(180);
  await shot(p,'builder-workwear-walking');
 }
});
