'use strict';
const {before,after,test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(__dirname,'..'),mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(!/^[\w.-]+\.(html|js|css|svg|webp)$/i.test(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu']})
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});

// Page-side fixture. The world clock stays paused; simulate() advances the same
// per-worker tick and crowd separation the game loop runs, and watches every step.
function fixture(){
 window.requestAnimationFrame=()=>0; // the test drives time itself; don't compete with the software renderer
 speed=0;closeModal();S.time=11;S.events.length=0;S.roads.length=0;S.buildings=[];S.discoveries=[];if(S.progression)S.progression.tutorialStone=null;
 for(const n of makeNodes('Overworld'))permanentlyClear(n);
 window.bank=(k,skip=0,max=60)=>{
  const [dx,dz]=DOCK_TURN[k],out=[];
  for(let x=-max;x<max;x++)for(let z=-max;z<max;z++)
   if(!wet(x,z)&&wet(x+dx,z+dz)&&[0,1,2,3].every(r=>dockDirection(x,z,r)===k)&&walkable(x-dx,z-dz)&&walkable(x-4*dx,z-4*dz)&&segmentClear(x-dx,z-dz,x-5*dx,z-5*dz)&&Math.hypot(x,z)>6)out.push({x,z});
  return out.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[skip]
 };
 window.claim=(x,z)=>{for(const i of [-1,0,1])for(const j of [-1,0,1]){const t=tile(x+i*16,z+j*16);if(!S.owned.Overworld.includes(t))S.owned.Overworld.push(t)}worldBounds();for(const n of makeNodes('Overworld'))if(!S.cleared[n.id])permanentlyClear(n)};
 window.put=(id,type,x,z,level=1,rotation=0)=>{const b={id,type,x,z,realm:'Overworld',level,progress:1,hp:100,fire:0,animals:0,rotation};S.buildings.push(b);claim(x,z);navRevision++;objectsDirty=true;return b};
 // A depot a few steps inland of the gateway, so delivery trips are real but short.
 window.depotFor=(id,b)=>{const [dx,dz]=DOCK_TURN[dockLayout(b).k];return put(id,'storage',b.x-6*dx,b.z-6*dz,1,dockLayout(b).k)};
 window.fishers=(b,n,id=700,at=fishingSpot(b))=>Array.from({length:n},(_,i)=>({...newWorker(i),id:id+i,name:'Fisher '+(id+i),x:at.x,z:at.z,role:'Fisher',primaryRole:'Fisher',workplaceId:b.id}));
 window.onDeck=w=>S.buildings.some(b=>b.type==='fishdock'&&b.hp>0&&(q=>{const {l,a}=dockLocal(b,q.k,w);return dockCovers(q,l,a)||a>-.86&&a<=-.5&&Math.abs(l)<.45})(dockLayout(b))); // planks or landing step
 window.simulate=async(seconds,{dt=.1,until=null,each=null}={})=>{
  const seen={jump:0,stranded:[],closest:9,drift:0,turn:0,wrong:[],stops:{},most:0};
  for(let i=0,n=Math.round(seconds/dt);i<n;i++){
   const was=new Map(workers().map(w=>[w,{x:w.x,z:w.z,a:w.angle,p:w.phase,s:w.sleepState}]));
   S.elapsed+=dt;for(const w of workers())workerTick(w,dt);separateWorkers(dt);
   const casting=[];
   for(const w of workers()){
    const o=was.get(w),d=Math.hypot(w.x-o.x,w.z-o.z);seen.jump=Math.max(seen.jump,d);
    if(!walkable(w.x,w.z)&&!onDeck(w)&&w.sleepState!=='indoors')seen.stranded.push([w.id,w.x,w.z,w.waitReason]);
    if(w.role==='Fisher'&&w.phase==='work'){
     casting.push(w);const b=assignedWorkplace(w),q=dockLayout(b),[dx,dz]=DOCK_TURN[q.k],{l,a}=dockLocal(b,q.k,w),y=dockDeckHeight(w.x,w.z);
     if(o.p==='work'){seen.drift=Math.max(seen.drift,d);seen.turn=Math.max(seen.turn,Math.abs(w.angle-o.a))}
     (seen.stops[w.id]??=new Set()).add(w.x.toFixed(3)+','+w.z.toFixed(3));
     const spot=q.slots.find(s=>s.x===w.x&&s.z===w.z),fault=
      !wet(Math.round(w.x),Math.round(w.z))?'on land':!dockCovers(q,l,a)?'off the planks':y===null||Math.abs(y-(ground(b.x,b.z)+DOCK_TOP))>.02?'height '+y:
      Math.abs(Math.sin(w.angle)-dx)+Math.abs(Math.cos(w.angle)-dz)>1e-6?'facing '+w.angle:!spot?'not a standing place':!wet(Math.round(spot.cast.x),Math.round(spot.cast.z))?'line on land':null;
     if(fault)seen.wrong.push([w.id,fault]);
    }
   }
   for(const p of casting)for(const o of casting)if(p.id<o.id)seen.closest=Math.min(seen.closest,dist2(p,o));
   seen.most=Math.max(seen.most,casting.length);
   each?.();
   if(until?.())break;
   // Routes are found on another thread in real time. Wait for them so a busy
   // machine cannot spend simulated minutes on villagers with no route yet.
   const waiting=()=>workers().some(w=>walkRequests.has(w)&&walkRequests.get(w)?.task?.done===false);
   if(i%3===0)await new Promise(r=>setTimeout(r,0));
   for(let k=0;k<200&&waiting();k++)await new Promise(r=>setTimeout(r,5));
  }
  seen.stops=Object.fromEntries(Object.entries(seen.stops).map(([id,s])=>[id,[...s]]));return seen
 };
 window.settled=n=>()=>workers().filter(w=>w.role==='Fisher'&&w.phase==='work').length>=n;
}
async function launch(t){
 const ctx=await browser.newContext({viewport:{width:1000,height:700}});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.stack||e.message));
 await page.goto(origin+'/?cpu=1&offline=1');await page.locator('#loading.hidden').waitFor({state:'attached',timeout:40000});
 await page.locator('#beginGuided').press('Enter');await page.evaluate(fixture);return {page,errors}
}
const smooth=r=>{assert.deepEqual(r.stranded,[],'nobody stands in water or inside the dock');assert.ok(r.jump<=.5,'no teleport, largest step '+r.jump)};
const steady=r=>{assert.deepEqual(r.wrong.slice(0,4),[]);assert.equal(r.drift,0);assert.equal(r.turn,0)};

for(const k of [0,1,2,3])test('Shore '+k+': every level seats its full crew side by side over the water through many deliveries',{timeout:240000},async t=>{
 const {page,errors}=await launch(t);
 for(const level of [1,2,3]){
  const r=await page.evaluate(async([k,level])=>{
   S.buildings=[];S.workers=[];const p=bank(k),b=put(900+level,'fishdock',p.x,p.z,level,(k+level)%4);depotFor(950+level,b);
   const n=jobSlots(b);S.workers=fishers(b,n);S.r.food=0;S.time=11;
   // Record the solid boxes above the planks to prove the lanes and standing places are clear.
   const solids=[],draw=cube;cube=(x,y,z,w,h,d,...c)=>{solids.push({x,y:y+yOffset,z,w,h,d});return draw(x,y,z,w,h,d,...c)};
   batches(()=>modelBuilding(b));cube=draw;
   // The mesh is authored before the building's own rotation is applied.
   const [sn,cs]=DOCK_TURN[b.rotation];for(const q of solids){const x=q.x-b.x,z=q.z-b.z;q.x=b.x+x*cs+z*sn;q.z=b.z-x*sn+z*cs;if(sn)[q.w,q.d]=[q.d,q.w]}
   const top=ground(b.x,b.z)+DOCK_TOP+.03,tall=solids.filter(s=>s.y+s.h>top&&s.y<top+1.2),hits=[];
   let food=0,trips=new Map(S.workers.map(w=>[w.id,0])),held=new Map();
   const seen=await simulate(190,{each(){
    // Empty the store as it fills, so a full depot never trims a load.
    food+=S.r.food;S.r.food=0;
    for(const w of S.workers){
     if(onDeck(w)&&!walkable(w.x,w.z))for(const s of tall)if(Math.abs(s.x-w.x)<s.w/2+.26&&Math.abs(s.z-w.z)<s.d/2+.26&&!hits.length)hits.push([w.x-b.x,w.z-b.z,s]);
     if(held.get(w.id)&&!w.carry)trips.set(w.id,trips.get(w.id)+1);held.set(w.id,!!w.carry)
    }
   }});
   const carried=S.workers.reduce((a,w)=>a+(w.carry?.food||0),0);
   return {n,seen,hits,dir:dockLayout(b).k,food:food+S.r.food,cap:fishCapacity(level),trips:[...trips.values()],stored:fishStored(b),carried}
  },[k,level]);
  const label='level '+level+': ';
  assert.equal(r.dir,k,label+'deck faces the water');assert.equal(r.seen.most,r.n,label+'whole crew fishes at once');
  smooth(r.seen);steady(r.seen);assert.deepEqual(r.hits,[],label+'props and rails stay out of the way');
  const places=Object.values(r.seen.stops);assert.equal(places.length,r.n);
  for(const p of places)assert.equal(p.length,1,label+'a Fisher keeps one standing place across deliveries: '+p);
  assert.equal(new Set(places.flat()).size,r.n,label+'places are distinct');
  if(r.n>1)assert.ok(r.seen.closest>1,label+'elbow room '+r.seen.closest);
  const trips=r.trips.reduce((a,b)=>a+b,0);t.diagnostic(label+trips+' deliveries in 190 s');
  assert.ok(trips>=2,label+'several deliveries, got '+trips);
  assert.equal(r.food,trips*r.cap*6,label+'each delivery banks a full, unchanged batch')
 }
 assert.deepEqual(errors,[])
});

test('Crew leave along the deck for the night, return to separate places, and free a place on a role change',{timeout:120000},async t=>{
 const {page,errors}=await launch(t);
 const r=await page.evaluate(async()=>{
  const p=bank(0),b=put(901,'fishdock',p.x,p.z,3,0);depotFor(902,b);put(903,'house',p.x-5,p.z-7,3);S.workers=fishers(b,3);S.r.food=0;
  const out={};out.day=await simulate(30,{until:settled(3)});
  S.time=22;out.night=await simulate(60,{until:()=>S.workers.every(w=>w.sleepState&&w.sleepState!=='going')});out.left=S.workers.map(w=>[onDeck(w),wet(Math.round(w.x),Math.round(w.z)),!!w.sleepState]);
  S.time=8;out.morning=await simulate(60,{until:settled(3)});out.back=S.workers.map(w=>w.phase);
  const w=S.workers[1],spot=w.x+','+w.z;setRole(w,'Woodcutter');
  S.workers.push({...fishers(b,1,720)[0]});
  out.change=await simulate(50,{until:()=>settled(3)()&&!onDeck(w)});out.released=[onDeck(w),walkable(w.x,w.z)];
  const n=S.workers.find(w=>w.id===720);out.reused=n.phase==='work'&&n.x+','+n.z===spot;return out
 });
 for(const s of [r.day,r.night,r.morning,r.change]){smooth(s);steady(s)}
 assert.deepEqual(r.left,[[false,false,true],[false,false,true],[false,false,true]]);
 assert.deepEqual(r.back,['work','work','work']);assert.ok(r.morning.closest>1);
 assert.deepEqual(r.released,[false,true]);assert.equal(r.reused,true);assert.deepEqual(errors,[])
});

test('Upgrades, fire, demolition and moving the dock never leave anyone over open water',{timeout:150000},async t=>{
 const {page,errors}=await launch(t);
 const r=await page.evaluate(async()=>{
  const p=bank(0),b=put(901,'fishdock',p.x,p.z,1,0);depotFor(902,b);S.workers=fishers(b,1);S.r.food=0;const out={};
  out.one=await simulate(25,{until:settled(1)});
  b.upgrade={progress:1,to:2};finishUpgrade(b);S.workers.push(...fishers(b,1,710));out.two=await simulate(40,{until:settled(2)});
  b.upgrade={progress:1,to:3};finishUpgrade(b);S.workers.push(...fishers(b,1,720));out.three=await simulate(40,{until:settled(3)});
  b.fire=.4;out.fire=await simulate(8);out.fled=S.workers.map(w=>[onDeck(w),w.phase]);b.fire=0;
  out.again=await simulate(40,{until:settled(3)});
  // Use the real move tool: the old deck disappears at once.
  const q=bank(1,3);claim(q.x,q.z);const gate=fishingSpot(b);for(const k in S.r)S.r[k]=Math.max(S.r[k],200);S.r.food=0;
  moveBuilding(b.id);mode='fishdock';rotation=1;out.placed=build('fishdock',q.x,q.z);resetTools();
  S.elapsed+=.1;for(const w of workers())workerTick(w,.1);
  out.safe=S.workers.map(w=>[walkable(w.x,w.z),wet(Math.round(w.x),Math.round(w.z)),dist2(w,gate)<1.6]);
  b.progress=1;delete b.relocating;syncJobs();navRevision++;depotFor(903,b);
  for(const w of S.workers){w.x=fishingSpot(b).x;w.z=fishingSpot(b).z}
  out.moved=await simulate(40,{until:settled(3)});out.dir=dockLayout(b).k;
  const bankSpot=fishingSpot(b);removeBuildingImmediately(b);
  S.elapsed+=.1;for(const w of workers())workerTick(w,.1);
  out.gone=S.workers.map(w=>[walkable(w.x,w.z),wet(Math.round(w.x),Math.round(w.z)),dist2(w,bankSpot)<1.6]);out.after=await simulate(5);return out
 });
 for(const [name,s] of Object.entries(r))if(s?.stops){smooth(s);steady(s);if(s.closest<1)assert.fail(name+' crowding '+s.closest)}
 assert.deepEqual([r.one.most,r.two.most,r.three.most,r.again.most,r.moved.most],[1,2,3,3,3]);
 for(const [deck,phase] of r.fled){assert.equal(deck,false);assert.notEqual(phase,'work')}
 assert.equal(r.placed,true);assert.equal(r.dir,1);
 assert.deepEqual(r.safe,[[true,false,true],[true,false,true],[true,false,true]]);assert.deepEqual(r.gone,r.safe);assert.deepEqual(errors,[])
});

test('A full dock sends the next Fisher to another dock, then to their backup job, with a clear status',{timeout:90000},async t=>{
 const {page,errors}=await launch(t);
 const r=await page.evaluate(async()=>{
  const p=bank(0),a=put(901,'fishdock',p.x,p.z,1,0),q=bank(0,12),b=put(902,'fishdock',q.x,q.z,1,0);depotFor(903,a);
  const pit=put(904,'mine',a.x-7,a.z-7,1);S.r.food=0;
  S.workers=fishers(a,3,700,fishingSpot(a));S.workers.forEach(w=>w.workplaceId=null);S.workers[2].backupRole='Miner';S.workers[2].backupSiteId=pit.id;S.workers[2].backupManual=true;
  syncJobs();const text=[];fishWorker(S.workers[2],.1);text.push(S.workers[2].waitReason);
  const sites=S.workers.map(w=>w.workplaceId);
  const run=await simulate(60,{until:()=>settled(2)()&&S.workers[2].role==='Miner'});
  return {ids:[a.id,b.id],sites,text,run,third:[S.workers[2].role,!!S.workers[2].backupActive]}
 });
 assert.deepEqual(r.sites.slice(0,2).sort(),r.ids);assert.equal(r.sites[2],null);
 assert.match(r.text[0],/every fishing spot is taken/);assert.equal(r.run.most,2);smooth(r.run);steady(r.run);
 assert.deepEqual(r.third,['Miner',true]);assert.deepEqual(errors,[])
});

test('Close neighbours, a crossing and a harbour still leave every Fisher a place of their own',{timeout:60000},async t=>{
 const {page,errors}=await launch(t);
 const r=await page.evaluate(()=>{
  const out=[],pair=gap=>{for(let i=0;i<200;i++){const p=bank(0,i);if(!p)return null;if([-1,0,1].some(d=>{const q={x:p.x+gap,z:p.z+d};return !wet(q.x,q.z)&&wet(q.x,q.z+1)&&walkable(q.x,q.z-1)&&(p.q=q)}))return p}};
  for(const gap of [1,2,3,4]){
   S.buildings=[];const p=pair(gap),a=put(901,'fishdock',p.x,p.z,3),b=put(902,'fishdock',p.q.x,p.q.z,3),all=[...dockLayout(a).slots,...dockLayout(b).slots];
   out.push([gap,Math.min(...all.flatMap((s,i)=>all.slice(i+1).map(o=>dist2(s,o)))),all.filter(s=>!wet(Math.round(s.x),Math.round(s.z))).length])
  }
  S.buildings=[];const p=bank(0),c=put(901,'fishdock',p.x,p.z,3);
  for(let z=p.z-1;z<p.z+9;z++)S.roads.push({x:p.x+1,z,type:wet(p.x+1,z)?'bridge':'road',realm:'Overworld'});navRevision++;
  const crossing=dockLayout(c).slots.filter(s=>bridgeAt(s.x,s.z)).length;S.roads.length=0;navRevision++;return {out,crossing}
 });
 for(const [gap,near,dry] of r.out){assert.ok(near>.9,'gap '+gap+' keeps '+near);assert.equal(dry,0,'gap '+gap)}
 assert.equal(r.crossing,0);assert.deepEqual(errors,[])
});

test('Saves resume mid-fishing in place, and old bank-side saves walk out and carry on',{timeout:120000},async t=>{
 const {page,errors}=await launch(t);
 const first=await page.evaluate(async()=>{
  const p=bank(0),b=put(901,'fishdock',p.x,p.z,3,0);depotFor(902,b);S.workers=fishers(b,3);S.r.food=0;
  const seen=await simulate(40,{until:settled(3)});await simulate(3);const w=S.workers[0];w.fishStage='reeling';w.timer=.4;
  saveGame(true);const raw=localStorage.getItem('blockshire-save-v2');
  return {seen,at:S.workers.map(w=>[w.x,w.z]),extra:/dockFoot|dockBerth|berth/i.test(raw)}
 });
 smooth(first.seen);assert.equal(first.extra,false,'no new fields in the save');
 const reopen=async()=>{await page.reload();await page.locator('#loading.hidden').waitFor({state:'attached',timeout:40000});
  await page.evaluate(()=>{speed=0;closeModal();S.time=11;S.events.length=0});
  await page.evaluate('('+fixture.toString().replace(/S\.roads\.length=0;S\.buildings=\[\];/,'')+')()')};
 await reopen();
 const second=await page.evaluate(async()=>{const heights=S.workers.map(w=>standHeight(w)-ground(S.buildings.find(b=>b.id===901).x,S.buildings.find(b=>b.id===901).z));const seen=await simulate(4);return {heights,seen,at:S.workers.map(w=>[w.x,w.z])}});
 smooth(second.seen);steady(second.seen);assert.deepEqual(second.at,first.at,'nobody moved or swapped places');for(const h of second.heights)assert.ok(Math.abs(h-.195)<.01);
 // A save from before standing places existed: everyone on the same bank tile, one mid-reel.
 await page.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===901),g={x:b.x,z:b.z-1};
  S.workers.forEach((w,i)=>Object.assign(w,g,{phase:'work',fishDock:b.id,fishStage:i?'waiting':'reeling',timer:.6,fishBiteAt:7,route:[],routeKey:'old',lastSafeLand:{...g,realm:'Overworld'}}));
  S.r.food=0;saveGame(true)
 });
 await reopen();
 const third=await page.evaluate(async()=>{const seen=await simulate(40,{until:settled(3)});const more=await simulate(60);return {seen,more,food:S.r.food}});
 for(const s of [third.seen,third.more]){smooth(s);steady(s)}
 assert.equal(third.seen.most,3);assert.ok(third.more.closest>1);assert.ok(third.food>=60);assert.deepEqual(errors,[])
});
