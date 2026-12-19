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
 await p.evaluate(towerLab);
 return {p,errors,mobile}
}
// Shared page-side fixture: quiet weather, no scheduled hostiles, flat owned ground, and a movement recorder.
function towerLab(){
 const quiet=()=>{S.events=[];S.hostileSchedule={version:2,ready:false,nextMob:1e9,nextRaid:1e9}};
 // Routes normally arrive from a worker thread; these tests tick faster than real time, so search at once with the same code.
 routeWorker?.terminate();routeWorker=null;routeWorkerBroken=true;
 scheduleLandFallback=()=>{for(const t of [...routePending.values()]){const search=fallbackLandSearch(t);let step;do step=search.next();while(!step.done);finishLandRoute(t,step.value)}};
 window.lab={
  DT:.05,seq:900,log:null,quiet,
  ready(){
   quiet();closeModal();speed=0;
   for(const n of baseNodes('Overworld'))S.cleared[n.id]=true;
   for(const k of ['0,-1','-1,-1','1,-1','1,0','-1,0','0,1','1,1','-1,1'])if(!S.owned.Overworld.includes(k))S.owned.Overworld.push(k);
   S.time=11;S.r.arrows=60;S.r.gear=0;S.workers=S.workers.slice(0,1);S.buildings=S.buildings.filter(b=>b.type!=='tower');terrainDirty=objectsDirty=true;navRevision++
  },
  tower(level,rotation=0,x=0,z=-8){
   const b={id:lab.seq++,type:'tower',realm:'Overworld',x,z,rotation,progress:1,hp:100,level,fire:0};S.buildings.push(b);navRevision++;return b
  },
  archer(b,at,extra={}){
   const id=lab.seq++,w=newWorker(id);Object.assign(w,{x:at.x,z:at.z},{id,name:'Archer '+id,realm:'Overworld',role:'Archer',primaryRole:'Archer',workplaceId:b.id,hp:100,timer:0,phase:'seek',...extra});S.workers.push(w);return w
  },
  foe(x,z,extra={}){const e={id:lab.seq++,kind:'raid',mobType:'zombie',realm:'Overworld',x,z,hp:1e6,maxhp:1e6,timer:1e9,age:0,angle:0,...extra};S.events.push(e);return e},
  // Hostiles stand still in these fixtures; the archers' own duty loop is untouched.
  freeze(){window.realEventTick??=eventTick;eventTick=()=>{}},
  thaw(){if(window.realEventTick)eventTick=window.realEventTick},
  height:w=>perchHeight(w)??guardGround(w.x,w.z),
  // Advances the real simulation and records the largest single-tick move and the busiest ladder.
  run(ticks,done){
   const log=lab.log??={flat:0,rise:0,climbers:0,reasons:new Set(),phases:new Set(),ladders:new Set()};
   for(let i=0;i<ticks;i++){
    const before=S.workers.map(w=>[w,w.x,w.z,lab.height(w),!!w.perch]);sim(lab.DT);
    for(const [w,x,z,h,up] of before){
     if(w.role!=='Archer')continue;
     log.flat=Math.max(log.flat,Math.hypot(w.x-x,w.z-z));
     if(up||w.perch)log.rise=Math.max(log.rise,Math.abs(lab.height(w)-h));
     if(w.waitReason)log.reasons.add(w.waitReason);
     if(w.perch)log.phases.add(w.perch.i);
     if(w.perch?.i===1)log.ladders.add(w.id)
    }
    for(const b of S.buildings)if(b.type==='tower')log.climbers=Math.max(log.climbers,S.workers.filter(w=>w.perch?.b===b.id&&!w.perch.loose&&(w.perch.i===1||w.perch.i===2)).length);
    if(done?.())return i+1
   }
   return done?-1:ticks
  },
  // Every axis-aligned block of the finished tower, in tower-local space.
  blocks(b){
   const out=[],real=cube,spin=towerSpin,keep=v.length;
   cube=(x,y,z,w,h,d)=>{out.push([x-b.x-w/2,x-b.x+w/2,y,y+h,z-b.z-d/2,z-b.z+d/2])};towerSpin=()=>{};
   try{towerModel(b)}finally{cube=real;towerSpin=spin;v.length=keep}
   return out
  }
 }
}

const STEP=.05,MAX_FLAT=3.4*1.35*STEP+1e-6,MAX_RISE=1.5*1.35*STEP+1e-6;

test('Every level and rotation: a full crew walks, climbs and stands clear of the tower, flag and each other', {timeout:240000},async t=>{
 const {p,errors}=await launch(t);
 for(const level of [1,2,3])for(const rotation of [0,1,2,3]){
  const r=await p.evaluate(([level,rotation])=>{
   lab.ready();lab.freeze();lab.log=null;
   const b=lab.tower(level,rotation),foot=towerFoot(b),slots=towerPlan(b).slots.length,posts=jobSlots(b,level,'Archer'),crew=[];
   for(let i=0;i<posts;i++){const q=towerPoint(b,-1+i,structureSize(b)/2+3+i*.4);crew.push(lab.archer(b,q))}
   // A distant, credible threat keeps both watches on duty.
   const out=towerPoint(b,0,-9);lab.foe(out.x,out.z);
   const ticks=lab.run(1600,()=>crew.every(w=>w.station===b.id)),log=lab.log;
   const base=towerBase(b),plan=towerPlan(b),spots=crew.map(w=>({x:w.x,z:w.z,h:perchHeight(w)-base}));
   const stood=spots.map((q,i)=>({...q}));lab.run(40);
   const slid=Math.max(...crew.map((w,i)=>Math.hypot(w.x-stood[i].x,w.z-stood[i].z)));
   let gap=9;spots.forEach((a,i)=>spots.forEach((c,j)=>{if(i<j)gap=Math.min(gap,Math.hypot(a.x-c.x,a.z-c.z))}));
   // Flag cloth at many moments of its wave, plus the pole.
   let cloth=9,low=99;
   for(let n=0;n<24;n++){
    const at=v.length;towerFlag(b,n*.37);
    for(let i=at;i<v.length;i+=9){low=Math.min(low,v[i+1]-base-plan.top);for(const q of spots)cloth=Math.min(cloth,Math.hypot(v[i]-q.x,v[i+2]-q.z))}
    v.length=at
   }
   const mast=towerPoint(b,-(plan.half-.05),plan.half-.05),pole=Math.min(...spots.map(q=>Math.hypot(q.x-mast.x,q.z-mast.z)));
   // Body box swept along the climb and on to each post, against every block of the model.
   const blocks=lab.blocks(b),hits=[];
   for(let s=0;s<slots;s++){const n=towerNodes(b,s);for(let k=1;k<4;k++)for(let j=0;j<=20;j++){
    const f=j/20,x=n[k].x+(n[k+1].x-n[k].x)*f,y=n[k].y+(n[k+1].y-n[k].y)*f,z=n[k].z+(n[k+1].z-n[k].z)*f,rx=k===3?.2:.27,rz=k===3?.2:.16;
    for(const q of blocks)if(q[0]<x+rx&&q[1]>x-rx&&q[2]<y+1.75&&q[3]>y+.06&&q[4]<z+rz&&q[5]>z-rz)hits.push([s,k,j,...q.map(n=>+n.toFixed(2))])
   }}
   const result={slots,posts,ticks,spots,slid,gap,cloth,low,pole,hits:hits.slice(0,3),top:plan.top,flat:log.flat,rise:log.rise,climbers:log.climbers,ladders:log.ladders.size,phases:[...log.phases].sort(),waited:log.reasons.has('Waiting for the ladder'),foot:Math.hypot(foot.x-b.x,foot.z-b.z)};
   // The threat is gone and it is night: the day watch leaves, the night watch stays.
   lab.log=null;lab.quiet();S.time=22;
   const leaving=crew.filter(w=>archerDuty(w)==='rest');
   result.left=leaving.length;result.down=lab.run(1600,()=>leaving.every(w=>!w.perch&&w.station==null));
   result.ground=leaving.every(w=>walkable(w.x,w.z));result.downFlat=lab.log.flat;result.downRise=lab.log.rise;result.downClimbers=lab.log.climbers;
   result.stayed=crew.filter(w=>w.station===b.id).length;lab.thaw();
   return result
  },[level,rotation]);
  const at='level '+level+' rotation '+rotation+' '+JSON.stringify(r);
  assert.equal(r.slots,r.posts,at);assert.ok(r.ticks>60,at);
  assert.ok(r.flat<=MAX_FLAT&&r.rise<=MAX_RISE,at);assert.ok(r.climbers===1&&r.ladders===r.posts,at);
  assert.deepEqual(r.phases,[0,1,2,3,4],at);
  for(const q of r.spots)assert.ok(Math.abs(q.h-r.top)<1e-6,at);
  assert.ok(r.slid<1e-9,at);if(r.posts>1)assert.ok(r.gap>1.15&&r.waited,at);
  assert.ok(r.low>2.05,'flag above heads '+at);assert.ok(r.cloth>.9&&r.pole>.9,at);
  assert.deepEqual(r.hits,[],at);
  assert.ok(r.left>=1&&r.down>30&&r.ground,at);assert.ok(r.downFlat<=MAX_FLAT&&r.downRise<=MAX_RISE&&r.downClimbers<=1,at);
  assert.equal(r.stayed,r.posts-r.left,at);
 }
 assert.deepEqual(errors,[]);
});

test('Archers fight from the platform with a drawn bow, real arrows and the damage shown', {timeout:120000},async t=>{
 const {p,errors}=await launch(t);
 for(const level of [1,2,3]){
  const r=await p.evaluate(level=>{
   lab.ready();lab.freeze();lab.log=null;S.buildings=S.buildings.filter(b=>b.type!=='barracks');
   const b=lab.tower(level,1),w=lab.archer(b,towerFoot(b));
   if(lab.run(800,()=>w.station===b.id)<0)throw Error('never reached the post');
   const spot=towerPoint(b,6,-4),stats=towerStats(b),e=lab.foe(spot.x,spot.z,{hp:stats.damage*3,maxhp:100});
   const arrows=S.r.arrows,shots=[];let hp=e.hp,engaged=S.elapsed;fx=[];
   const ticks=lab.run(400,()=>{
    if(e.hp<hp){const f=fx.filter(f=>f.kind==='arrow').at(-1);shots.push({damage:hp-e.hp,at:S.elapsed-engaged,from:f&&{up:f.y-perchHeight(w),out:Math.hypot(f.x-w.x,f.z-w.z)},to:f&&Math.hypot(f.tx-e.x,f.tz-e.z),facing:Math.abs(Math.atan2(Math.sin(w.angle-Math.atan2(e.x-w.x,e.z-w.z)),Math.cos(w.angle-Math.atan2(e.x-w.x,e.z-w.z))))});hp=e.hp;engaged=S.elapsed}
    return e.hp<=0||!S.events.includes(e)});
   const held=w.station===b.id;lab.thaw();
   return {ticks,shots,used:arrows-S.r.arrows,stats,held}
  },level);
  const at=JSON.stringify(r);
  assert.ok(r.ticks>0&&r.held,at);assert.equal(r.shots.length,3,at);assert.equal(r.used,3,at);
  for(const s of r.shots){
   assert.ok(Math.abs(s.damage-r.stats.damage)<1e-9,at);assert.ok(s.at>=.85,'a full draw comes before each release '+at);
   assert.ok(s.from.up>.7&&s.from.up<1.9&&s.from.out>.4&&s.from.out<1.8,at);assert.ok(s.to<.01&&s.facing<.01,at)
  }
 }
 assert.deepEqual(errors,[]);
});

test('Tower strength panel states the values the simulation uses, and old towers lose nothing', {timeout:120000},async t=>{
 const {p,errors}=await launch(t);
 const losses={},hits={};
 for(const level of [1,2,3]){
  const r=await p.evaluate(level=>{
   lab.ready();lab.log=null;S.day=9;
   const b=lab.tower(level,0);S.buildings=[b];const stats=towerStats(b),next=level<3?towerStats(b,level+1):null;
   selected={kind:'building',id:b.id};revealInspector();renderUI();
   const shown=Object.fromEntries([...document.querySelectorAll('.tower-strength [data-stat]')].map(q=>[q.dataset.stat,q.querySelector('td').textContent.match(/[\d.]+/g).map(Number)]));
   const kept=b.hp;
   const raider=lab.foe(b.x+2.2,b.z,{kind:'raid',mobType:undefined,timer:0,hp:50});
   for(let i=0;i<200&&b.hp===100;i++){eventTick(.05);}
   const loss=100-b.hp;S.events=[];b.hp=100;
   const w=lab.archer(b,towerFoot(b),{station:b.id});S.time=11;workerTick(w,.05);
   const perched=w.perch?.i;w.hp=100;
   const at=towerPoint(b,w.perch.x+3,w.perch.z),bow=lab.foe(at.x,at.z,{mobType:'skeleton',timer:0});
   for(let i=0;i<60&&w.hp===100;i++){S.elapsed+=.05;bow.timer-=.05;mobCombat(bow,.05)}
   const hurt=100-w.hp;w.hp=100;const z=lab.foe(w.x,w.z,{mobType:'zombie',timer:0});for(let i=0;i<60;i++)mobCombat(z,.05);
   return {stats,next,shown,kept,loss,hurt,perched,melee:100-w.hp,range:defenceRange(b),posts:jobSlots(b,level,'Archer'),damage:difficultySettings().damage}
  },level);
  const at=JSON.stringify(r),pair=k=>[r.stats[k],...(r.next?[r.next[k]]:[])];
  for(const k of ['range','damage','posts','durability'])assert.deepEqual(r.shown[k],pair(k),k+' '+at);
  assert.deepEqual(r.shown.cover,pair('cover').map(n=>Math.round(n*100)),at);
  assert.equal(r.range,r.stats.range,at);assert.equal(r.posts,r.stats.posts,at);assert.equal(r.kept,100);assert.equal(r.perched,4,at);
  assert.ok(Math.abs(r.hurt-5*r.damage*(1-r.stats.cover))<1e-9,at);assert.equal(r.melee,0,'melee cannot reach the platform '+at);
  assert.ok(r.loss>0,at);losses[level]=r.loss*r.stats.durability;hits[level]=r.loss
 }
 assert.ok(Math.abs(losses[1]-losses[2])<1e-6&&Math.abs(losses[1]-losses[3])<1e-6,JSON.stringify([losses,hits]));
 assert.deepEqual(errors,[]);
});

test('Interrupted climbs resolve on solid ground: stand-down, destruction, move, upgrade and demolition', {timeout:150000},async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(()=>{
  const out={},begin=(level=2)=>{
   lab.ready();lab.freeze();const b=lab.tower(level,0),w=lab.archer(b,towerFoot(b));
   if(lab.run(600,()=>w.perch?.i===1&&w.perch.y>1.6)<0)throw Error('no climb');lab.log=null;return [b,w]
  },landed=w=>!w.perch&&w.station==null&&walkable(w.x,w.z),note=(k,ok)=>out[k]={ok,flat:lab.log.flat,rise:lab.log.rise};
  let [b,w]=begin();S.time=22;note('standDown',lab.run(600,()=>landed(w))>20);
  [b,w]=begin();w.workplaceId=null;w.role='Builder';w.primaryRole='Builder';lab.run(1);note('roleChange',lab.run(600,()=>landed(w))>20);
  [b,w]=begin();b.hp=0;note('destroyed',lab.run(200,()=>landed(w))>0);
  [b,w]=begin();b.x+=6;navRevision++;note('moved',lab.run(200,()=>landed(w))>0);
  [b,w]=begin(1);b.level=2;navRevision++;note('upgraded',lab.run(600,()=>w.station===b.id)>0&&Math.abs(w.perch.h-towerBase(b)-towerPlan(b).top)<1e-6);
  [b,w]=begin();lab.run(600,()=>w.station===b.id);lab.log=null;removeBuildingImmediately(b);
  const waits=S.buildings.includes(b);note('demolished',waits&&lab.run(600,()=>!S.buildings.includes(b))>20&&landed(w));
  [b,w]=begin();b.fire=1;note('fire',lab.run(600,()=>landed(w))>0);
  [b,w]=begin();w.hp=0;lab.run(3);out.dead={ok:!w.perch,flat:0,rise:0};
  lab.thaw();return out
 });
 for(const [k,q] of Object.entries(r)){assert.ok(q.ok,k+' '+JSON.stringify(q));assert.ok(q.flat<=MAX_FLAT&&q.rise<=4.6*STEP+1e-6,k+' '+JSON.stringify(q))}
 for(const k of ['standDown','roleChange','upgraded','demolished','fire'])assert.ok(r[k].rise<=MAX_RISE,k+' uses the ladder '+JSON.stringify(r[k]));
 assert.deepEqual(errors,[]);
});

test('A reload mid-climb continues from the same rung, and older saves keep their posted archer', {timeout:120000},async t=>{
 const {p,errors}=await launch(t);
 const reload=async()=>{await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});await p.waitForFunction(()=>renderer?.name);await p.evaluate(()=>{speed=0;closeModal()});await p.evaluate(towerLab);await p.evaluate(()=>lab.quiet())};
 const before=await p.evaluate(()=>{
  lab.ready();const b=lab.tower(2,1),w=lab.archer(b,towerFoot(b));
  if(lab.run(600,()=>w.perch?.i===1&&w.perch.y>1.6)<0)throw Error('no climb');
  saveGame(true);return {b:b.id,w:w.id,x:w.x,z:w.z,h:w.perch.h}
 });
 await reload();
 const r=await p.evaluate(q=>{
  const w=S.workers.find(w=>w.id===q.w),b=S.buildings.find(b=>b.id===q.b),kept={x:w.x,z:w.z,h:perchHeight(w),i:w.perch?.i,hp:b.hp};
  return {kept,ticks:lab.run(600,()=>w.station===b.id),flat:lab.log.flat,rise:lab.log.rise}
 },before);
 const at=JSON.stringify([before,r]);
 // The page may run for a moment before the test pauses it, so the climb may be slightly further on, never elsewhere.
 assert.ok(Math.hypot(r.kept.x-before.x,r.kept.z-before.z)<.15&&r.kept.h>=before.h-1e-6&&r.kept.i===1&&r.kept.hp===100,at);
 assert.ok(r.ticks>0&&r.flat<=MAX_FLAT&&r.rise<=MAX_RISE,at);
 // An older save: on station with no climb record, standing at the entrance. Garbage climb data is dropped.
 const old=await p.evaluate(()=>{
  lab.ready();const c=lab.tower(1,2,9,-8),w=lab.archer(c,buildingEntrance(c,.8),{station:c.id}),junk=lab.archer(c,{x:3,z:-3},{role:'Idle',primaryRole:'Idle',workplaceId:null,perch:{b:'x',i:9}});
  saveGame(true);return {c:c.id,w:w.id,junk:junk.id}
 });
 await reload();
 const q=await p.evaluate(q=>{
  const w=S.workers.find(w=>w.id===q.w),c=S.buildings.find(b=>b.id===q.c),junk=S.workers.find(w=>w.id===q.junk);
  lab.run(2);return {station:w.station,slot:w.perch?.i,off:Math.abs(perchHeight(w)-towerBase(c)-towerPlan(c).top),status:archerPostStatus(c).includes('On station'),hp:c.hp,junk:!junk.perch}
 },old);
 assert.ok(q.off<1e-6);delete q.off;assert.deepEqual(q,{station:old.c,slot:4,status:true,hp:100,junk:true});
 assert.deepEqual(errors,[]);
});

test('A blocked ladder moves to an open side, and a fully enclosed tower says why its archers stay down', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(()=>{
  lab.ready();lab.freeze();const b=lab.tower(1,0),front=towerFoot(b),wall=(x,z)=>S.buildings.push({id:lab.seq++,type:'wall',realm:'Overworld',x,z,rotation:0,progress:1,hp:100,level:1,fire:0});
  const first=towerAccess(b).side;
  for(let x=-2;x<=2;x++)wall(b.x+x,b.z+2);navRevision++;
  const moved={...towerAccess(b)},foot=towerFoot(b),open=walkable(foot.x,foot.z)&&!walkable(front.x,front.z);
  const w=lab.archer(b,{x:foot.x,z:foot.z+1});const climbed=lab.run(900,()=>w.station===b.id);
  const note=(selected={kind:'building',id:b.id},revealInspector(),renderUI(),document.querySelector('.tower-strength').textContent);
  // Close every side while nobody is aboard.
  S.workers=S.workers.filter(q=>q!==w);for(let i=-2;i<=2;i++){wall(b.x+i,b.z-2);wall(b.x+2,b.z+i);wall(b.x-2,b.z+i)}navRevision++;
  const q=lab.archer(b,{x:b.x,z:b.z+5});lab.run(60);renderUI();
  const shut={open:towerAccess(b).open,reason:q.waitReason,up:!!q.perch,note:document.querySelector('.tower-strength').textContent.includes('blocked')};lab.thaw();
  return {first,side:moved.side,open,climbed,note:/moved to the (right|rear|left) side/.test(note),shut}
 });
 assert.equal(r.first,0);assert.ok(r.side>0&&r.open&&r.climbed>0&&r.note,JSON.stringify(r));
 assert.deepEqual(r.shut,{open:false,reason:'Tower ladder blocked · clear a side of the tower',up:false,note:true});
 assert.deepEqual(errors,[]);
});
