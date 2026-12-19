'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg|webp)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,f)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t,{mobile=false,width=mobile?844:520,height=mobile?390:350,existingShop=false}={}){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 const errors=[],external=[];
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(({seed,existingShop})=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false,time:9,seq:100,realm:'Overworld',realmGovernment:{rank:1}});
   Object.assign(seed.r,{wood:42,stone:20,food:30,gold:20});
   Object.assign(seed.progression,{chapter:1,tutorialDismissed:true});
   seed.owned.Overworld=['0,0'];
   seed.buildings=[{id:11,type:'civic',realm:'Overworld',x:0,z:-5,progress:1,hp:100,level:1,rotation:0}];
   if(existingShop)seed.buildings.push({id:93,type:'cartwright',x:5,z:0,realm:'Overworld',progress:1,hp:100,level:1,rotation:0,fire:0});
   const make=(id,name,role,x,z)=>({...seed.workers[0],id,name,role,primaryRole:role,x,z,homeId:null,phase:'seek',carry:null,autoBuild:false,previous:null,walkDistance:0,ageStage:'adult',parents:[],children:[],partnerId:null,sleepState:null});
   seed.workers=[make(1,'Ada','Woodcutter',2,0),make(2,'Arthur','Forager',-2,0)];
   for(let x=-22;x<=22;x++)for(let z=-4;z<=5;z++){
    seed.cleared['Overworld:'+x+','+z]=true;
    seed.terrainEdits??={};seed.terrainEdits['Overworld:'+x+','+z]=0;
   }
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },{seed:fixture,existingShop});
 const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
 const ready=()=>p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await ready();
 await p.evaluate(()=>{speed=0;closeModal()});
 const click=l=>mobile?l.tap():l.click(),button=name=>p.getByRole('button',{name,exact:true});
 const close=()=>click(button('Close window'));
 const check=()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[])};
 const snapshot=()=>p.evaluate(()=>({food:S.r.food,gold:S.r.gold,exp:regionalWorld().expeditions,
  explored:regionalWorld().explored||[],revealed:regionalWorld().factions.filter(f=>f.discovered).map(f=>f.id),
  people:S.workers.map(w=>({id:w.id,name:w.name,x:w.x,z:w.z,role:w.role,duty:w.regionalDuty??null})),quest:activeQuest()?.id}));
 const step=({sector,phase})=>p.waitForFunction(({sector,phase})=>{
  const world=regionalWorld();
  for(let i=0;i<4;i++){
   S.elapsed+=.05;regionalTick();
   for(const e of world.expeditions.filter(e=>e.kind==='scout')){
    const w=S.workers.find(q=>q.id===e.units[0]);if(w)workerTick(w,.05);
   }
   const e=world.expeditions.find(e=>e.kind==='scout'&&e.sector===sector);
   if(!e&&phase!=='done')throw Error('Scout ended before '+phase+' · '+JSON.stringify(world.log.slice(0,4)));
   if((e?.phase||'done')===phase)return true;
  }
  return false;
 },{sector,phase},{polling:16,timeout:45000}).catch(async error=>{throw Error(error+' '+JSON.stringify(await snapshot()));});
 return {p,click,button,close,check,ready,snapshot,step};
}
async function openAtlas(f){
 const {p,click}=f;
 await click(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
 await click(p.locator('#managementDock [onclick="openRegionalWorld()"]'));
 await p.getByRole('heading',{name:'World map',exact:true}).waitFor();
}
async function chooseSector(f,sector){
 const {p,click}=f,radio=p.getByRole('radio',{name:sector,exact:true});
 // The touch target is the authored compass tick, not the visually hidden radio.
 const id=await radio.getAttribute('id');
 const target=id?p.locator('label[for="'+id+'"]'):radio.locator('xpath=..');
 await click(target);
 assert.equal(await radio.isChecked(),true);
}


test('Cartwright crafts real equipment and workers collect, share and release it safely', {timeout:180000},async t=>{
 const f=await launch(t,{width:1100,height:720}),{p,click}=f;
 await p.evaluate(()=>{
  speed=0;closeModal();S.time=11;S.events=[];S.r.wood=80;S.r.ore=10;S.r.stone=30;S.progression.chapter=2;
  const shop={id:93,type:'cartwright',x:5,z:0,realm:R(),progress:1,hp:100,level:1,rotation:0,fire:0};
  const pen={id:94,type:'pen',x:-5,z:0,realm:R(),progress:1,hp:100,level:1,rotation:0,animals:0,fire:0};
  S.buildings.push(shop,pen);navRevision++;
  selectBuilding(shop.id);
 });
 const wheel=p.getByRole('button',{name:/Make wheelbarrow/}),cart=p.getByRole('button',{name:/Make horse cart/});
 await wheel.waitFor();await click(wheel);await click(cart);
 const result=await p.evaluate(async()=>{
  speed=0;const [a,b]=S.workers,shop=S.buildings.find(b=>b.type==='cartwright'),pen=S.buildings.find(b=>b.type==='pen');
  const made={...shop.vehicles},cost=[S.r.wood,S.r.stone,S.r.ore];
  a.x=5;a.z=4.4;b.x=-5;b.z=4.4;for(const w of [a,b]){w.carry={wood:7};w.phase='return'}
  let noHorse=assignTransport(a)&&a.transport.kind==='wheelbarrow';releaseTransport(a);a.transportRetry=0;
  keepHerderAnimal(pen,{kind:'horse'});
  if(!assignTransport(a))throw Error('First worker did not reserve a cart');
  const cartLease={...a.transport.horse},notFake=validStableHorse(cartLease)&&a.transport.kind==='cart',aStage=a.transport.stage;
  if(!assignTransport(b))throw Error('Second worker did not take wheelbarrow');
  const shared=b.transport.kind==='wheelbarrow'&&!b.transport.horse;
  const stages=new Set([aStage]);
  for(let i=0;i<360&&(a.transport?.stage!=='ready'||b.transport?.stage!=='ready');i++){
   S.elapsed+=.1;transportWorkTick(a,.1);transportWorkTick(b,.1);stages.add(a.transport?.stage);
   if(i%5===0)await new Promise(r=>setTimeout(r,5));
  }
  if(a.transport?.stage!=='ready'||b.transport?.stage!=='ready')throw Error('Pickup incomplete: '+JSON.stringify({a:a.transport,b:b.transport,stages:[...stages],ax:a.x,az:a.z,bx:b.x,bz:b.z}));
  const pace=[transportPace(a),transportPace(b)],cargo=[transportCargo(a,{wood:7}),transportCargo(b,{wood:7})];
  const reserved=horseLeases().has(horseLeaseKey(cartLease)),visibleArt=batches(()=>transportActorModel(a)).length;
  // Losing the workshop exits transport immediately without touching the existing carried load.
  const before=a.carry;shop.hp=0;transportWorkTick(a,.1);transportWorkTick(b,.1);
  return {made,cost,noHorse,notFake,shared,pace,cargo,reserved,visibleArt,stages:[...stages],released:!a.transport&&!b.transport&&!horseLeases().has(horseLeaseKey(cartLease)),unchanged:a.carry===before&&a.carry.wood===7};
 });
 assert.deepEqual(result.made,{wheelbarrow:1,cart:1});assert.deepEqual(result.cost,[60,28,8]);
 assert.ok(result.noHorse&&result.notFake&&result.shared&&result.reserved&&result.released&&result.unchanged);
 assert.ok(result.visibleArt>0);assert.deepEqual(result.stages,['horse','pickup','ready']);
 assert.deepEqual(result.pace,[1.24,1.1]);assert.ok(result.cargo[0].wood>result.cargo[1].wood);assert.ok(result.cargo[1].wood>7);f.check();
});

test('Horse carts use a full two-wide crossing or finish delivery on foot', {timeout:120000},async t=>{
 const f=await launch(t,{width:1100,height:720}),{p}=f;
 const result=await p.evaluate(async()=>{
  speed=0;S.time=11;S.events=[];S.r.wood=27;S.terrainVersion=1;delete S.overworldBiomesVersion;
  S.townPosition={x:0,z:0,rotation:0};S.owned.Overworld=['0,0','0,1','1,0','1,1'];
  const [w]=S.workers;S.workers=[w];
  const shop={id:93,type:'cartwright',x:5,z:2,realm:R(),progress:1,hp:100,level:1,rotation:0,fire:0,vehicles:{cart:1}};
  const pen={id:94,type:'pen',x:-5,z:2,realm:R(),progress:1,hp:100,level:1,rotation:0,animals:0,fire:0};
  S.buildings.push(shop,pen);keepHerderAnimal(pen,{kind:'horse'});
  const horse=availableStableHorse(w),key=horseLeaseKey(horse);
  if(!horse)throw Error('Fixture must have one real stable horse');
  const line=x=>Array.from({length:14},(_,i)=>({x,z:7+i,realm:R(),type:'bridge'}));
  const one=line(2),near=[...one,...line(3)],alternate=[...line(10),...line(11)];
  for(let x=-10;x<=17;x++)for(let z=3;z<=23;z++){
   S.cleared['Overworld:'+x+','+z]=true;
   S.terrainEdits['Overworld:'+x+','+z]=0;
  }
  const from={x:2,z:20},to={x:2,z:7};
  function roads(next){S.roads=next;navRevision++;clearWorkerRoute(w)}
  async function route(cart){
   const task=requestLandRoute(from,to,44,cart);
   for(let i=0;i<500&&!task.done;i++)await new Promise(r=>setTimeout(r,5));
   if(!task.done)throw Error('Path worker did not answer');
   return task.result?.route??null;
  }
  const wetX=route=>route?.filter(q=>wet(q.x,q.z)).map(q=>q.x);
  roads(one);
  const foot=wetX(await route(false)),narrow=await route(true);
  // A gap in the second lane, including the last submerged tile, is not wide.
  roads(near.filter(q=>!(q.x===3&&q.z===15)));
  const bottleneck=await route(true);
  const submergedLanding=near.find(q=>wet(2,q.z)&&wet(3,q.z)).z;
  roads(near.filter(q=>!(q.x===3&&q.z===submergedLanding)));
  const landing=await route(true);
  roads(near);
  const wide=wetX(await route(true));
  const tape=[2,3].map((x,i)=>({id:490+i,x,z:15,realm:R(),type:'cobblebridge',progress:0,hp:100}));
  S.buildings.push(...tape);roads(near);
  const tapedCart=await route(true),tapedFoot=await route(false);
  S.buildings=S.buildings.filter(b=>!tape.includes(b));
  roads([...near,...alternate]);S.buildings.push(...tape);navRevision++;
  const tapedDetour=wetX(await route(true));
  S.buildings=S.buildings.filter(b=>!tape.includes(b));
  roads([...one,...alternate]);
  const detour=wetX(await route(true));
  // A diagonal cannot cut across the missing inside corner. The turn is
  // legal with the complete 2x2 deck; adjacent staggered single lanes fail.
  const mocked={roads:new Map(['0,0','0,1','1,1'].map(k=>[k,'bridge']))},wetPatch=()=>true,open=()=>true;
  const clippedCorner=cartBridgeSegmentClear(mocked,wetPatch,open,0,0,1,1);
  mocked.roads.set('1,0','bridge');
  const supportedCorner=cartBridgeSegmentClear(mocked,wetPatch,open,0,0,1,1);
  mocked.roads=new Map(['0,0','0,1','1,0','-1,1'].map(k=>[k,'bridge']));
  const staggered=cartBridgeSegmentClear(mocked,wetPatch,open,0,0,0,1);
  roads(one);
  Object.assign(w,from,{carry:{wood:7},phase:'return',transport:{shop:shop.id,kind:'cart',role:w.role,horse,stage:'ready',since:S.elapsed,deadline:S.elapsed+120}});
  const loadedAndLeased=horseLeases().has(key)&&w.carry.wood===7;
  let released=false,unchanged=false,reason='',crossedWithCart=false;
  for(let i=0;i<1000&&w.carry;i++){
   S.elapsed+=.1;workerTick(w,.1);
   if(w.transport&&wet(Math.round(w.x),Math.round(w.z)))crossedWithCart=true;
   if(!released&&!w.transport){
    released=!horseLeases().has(key);unchanged=w.carry?.wood===7;reason=workerStatus(w);
   }
   if(i%4===0)await new Promise(r=>setTimeout(r,5));
  }
  return {foot,narrow,bottleneck,landing,wide,tapedCart,tapedFoot,tapedDetour,detour,loadedAndLeased,released,unchanged,reason,crossedWithCart,clippedCorner,supportedCorner,staggered,delivered:S.r.wood,cargo:w.carry};
 });
 assert.ok(result.foot.length>0&&result.foot.every(x=>x===2));
 assert.equal(result.narrow,null);assert.equal(result.bottleneck,null);assert.equal(result.landing,null);
 assert.ok(result.wide.length>0&&result.wide.every(x=>[2,3].includes(x)));
 assert.equal(result.tapedCart,null);assert.equal(result.tapedFoot,null);
 assert.ok(result.tapedDetour.length>0&&result.tapedDetour.every(x=>[10,11].includes(x)));
 assert.ok(result.detour.length>0&&result.detour.every(x=>[10,11].includes(x)));
 assert.ok(result.loadedAndLeased&&result.released&&result.unchanged);
 assert.match(result.reason,/On foot: no cart-safe route/);
 assert.equal(result.crossedWithCart,false);
 assert.ok(!result.clippedCorner&&result.supportedCorner&&!result.staggered);
 assert.equal(result.delivered,34);assert.equal(result.cargo,null);
 f.check();
});

test('main and asynchronous cart crossing checks use the same geometry',()=>{
 const extract=name=>{
  const source=fs.readFileSync(path.join(root,name),'utf8').replace(/\r\n/g,'\n');
  const match=source.match(/function cartBridgeSegmentClear\([\s\S]*?\n}\n/);
  assert.ok(match,name+' must define the cart bridge check');
  return match[0]
 };
 assert.equal(extract('game.js'),extract('pathfinding.worker.js'));
});

for(const mobile of [false,true])test('Workshop stock limits protect supplies and leases ('+(mobile?'touch':'desktop')+')',{timeout:120000},async t=>{
 const f=await launch(t,mobile?{mobile,width:390,height:844,existingShop:true}:{width:1100,height:720,existingShop:true}),{p,click}=f;
 await p.evaluate(()=>{
  speed=0;S.time=11;S.progression.chapter=2;S.workers=S.workers.slice(0,1);S.workers[0].role='Idle';S.workers[0].primaryRole='Idle';
  const shop=S.buildings.find(b=>b.id===93);
  if(shop.transportStock)throw Error('Legacy workshop should have no settings');
  Object.assign(S.r,{wood:40,stone:22,ore:8});
  selectBuilding(shop.id);
 });
 await click(p.getByRole('button',{name:'Set stock limits'}));
 const wheelMin=p.locator('#transport-wheelbarrow-min'),wheelMax=p.locator('#transport-wheelbarrow-max');
 const cartMin=p.locator('#transport-cart-min'),cartMax=p.locator('#transport-cart-max');
 assert.deepEqual(await wheelMax.locator('option').allTextContents(),['0','1','2']);
 assert.deepEqual(await cartMax.locator('option').allTextContents(),['0','1']);
 assert.deepEqual(await Promise.all([wheelMin,wheelMax,cartMin,cartMax].map(l=>l.inputValue())),['1','1','1','1']);
 const save=p.getByRole('button',{name:'Save stock limits',exact:true});
 await click(p.getByRole('button',{name:'Close window'}));
 async function state(){
  return p.evaluate(()=>{const b=S.buildings.find(b=>b.id===93);return {stock:b.vehicles||{},r:[S.r.wood,S.r.stone,S.r.ore],policy:b.transportStock,lease:S.workers[0].transport?.kind||null}});
 }
 await p.evaluate(()=>{S.elapsed=4.99;sim(.08);renderUI()});
 assert.deepEqual((await state()).stock,{wheelbarrow:1});
 assert.deepEqual((await state()).r,[33,20,8]);
 await p.evaluate(()=>selectBuilding(93));
 await click(p.getByRole('button',{name:'Set stock limits'}));
 await wheelMax.selectOption('2');await wheelMin.selectOption('2');await click(save);
 await p.evaluate(()=>{
  S.workers[0].transport={shop:93,kind:'wheelbarrow',stage:'ready'};
  Object.assign(S.r,{wood:50,stone:24,ore:10});tickTransportStock();tickTransportStock();renderUI();
 });
 assert.deepEqual((await state()).stock,{wheelbarrow:2,cart:1});
 assert.deepEqual((await state()).r,[30,22,8]);
 assert.equal((await state()).lease,'wheelbarrow');
 await p.getByText('2/2 made · 1 available · 1 in use',{exact:true}).waitFor();
 assert.equal(await p.locator('.transport-workshop').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await click(p.getByRole('button',{name:'Set stock limits'}));
 await wheelMin.selectOption('0');await wheelMax.selectOption('0');await click(save);
 assert.equal((await state()).policy.wheelbarrow.max,0);
 assert.deepEqual((await state()).stock,{wheelbarrow:2,cart:1});
 assert.equal((await state()).lease,'wheelbarrow');
 await p.evaluate(()=>{const b=S.buildings.find(b=>b.id===93);b.level=2;Object.assign(S.r,{wood:37,stone:22});renderUI()});
 await click(p.getByRole('button',{name:/Make wheelbarrow/}));
 assert.deepEqual((await state()).stock,{wheelbarrow:3,cart:1});
 await p.reload({waitUntil:'domcontentloaded'});await f.ready();
 assert.equal((await state()).policy.wheelbarrow.max,0);
 assert.deepEqual((await state()).stock,{wheelbarrow:3,cart:1});
 const fresh=await p.evaluate(()=>{
  speed=0;const b={id:96,type:'cartwright',x:0,z:5,realm:R(),progress:.5,hp:100,level:2};S.buildings.push(b);
  Object.assign(S.r,{wood:80,stone:30,ore:20});tickTransportStock();const before=b.vehicles||{};
  b.progress=1;tickTransportStock();tickTransportStock();
  return {before,after:b.vehicles,policy:[transportAutoPolicy(b,'wheelbarrow'),transportAutoPolicy(b,'cart')],old:S.buildings.find(b=>b.id===93).transportStock};
 });
 assert.deepEqual(fresh.before,{});
 assert.deepEqual(fresh.after,{wheelbarrow:1,cart:1});
 assert.deepEqual(fresh.policy,[{min:1,max:1,refill:false},{min:1,max:1,refill:false}]);
 assert.deepEqual(fresh.old,{wheelbarrow:{min:0,max:0},cart:{min:1,max:1}});
 f.check();
});
test('Horse cart renders a seated driver and separate wheel and horse support over a turn and steps',{timeout:120000},async t=>{
 const {p,check}=await launch(t,{width:1150,height:750});
 await p.evaluate(()=>{
  speed=0;S.time=12;S.workers=S.workers.slice(0,1);S.events=[];S.buildings=[{id:93,type:'cartwright',realm:R(),x:14,z:-10,progress:1,hp:100,level:1,vehicles:{cart:1}},{id:94,type:'pen',realm:R(),x:-11,z:-6,progress:1,hp:100,level:1,horses:[{id:96}]}];S.roads=[];
  const w=S.workers[0];Object.assign(w,{id:71,x:3,z:1,angle:0,role:'Woodcutter',primaryRole:'Woodcutter',phase:'return',carry:{wood:7},transport:{stage:'ready',kind:'cart',role:'Woodcutter',shop:93,horse:{pen:94,id:96},since:S.elapsed,deadline:S.elapsed+60}});
  window.gameHUD?.hidePanels();closeModal();selected=null;target=[3,.7,1];distance=6.4;az=.94;el=.47;
  terrainDirty=objectsDirty=sceneryDirty=true;navRevision++;
 });
 await p.waitForFunction(()=>cartDriverSeat(S.workers[0])!==null);
 const capture=async name=>{
  if(process.env.BLOCKSHIRE_EVIDENCE){
   fs.mkdirSync(process.env.BLOCKSHIRE_EVIDENCE,{recursive:true});
   await p.locator('canvas').first().screenshot({path:path.join(process.env.BLOCKSHIRE_EVIDENCE,name+'.png')});
  }
 };
 const flat=await p.evaluate(()=>{
  const w=S.workers[0],r=horseCartRig(w,10),parts=batches(()=>{const q=transportActorModel(w,10);actor(w,10,null,0,q)});
  return {seat:r.seat,horse:r.horse,body:r.body,wheels:r.wheels,phase:w.phase,cargo:w.carry,valid:parts.every(Number.isFinite),length:parts.length};
 });
 assert.equal(flat.valid,true);assert.ok(flat.length>4000);
 assert.ok(flat.horse.z-flat.seat.z>1);
 assert.ok(flat.seat.z-flat.body.z>.50);
 assert.equal(flat.wheels[0].y,flat.wheels[1].y);
 assert.deepEqual(flat.cargo,{wood:7});assert.equal(flat.phase,'return');
 await capture('cart-rig-flat');
 const step=await p.evaluate(()=>{
  const w=S.workers[0];S.roads=[];
  for(let z=-3;z<=5;z++)for(let x=2;x<=4;x++){
   S.terrainEdits['Overworld:'+x+','+z]=z>=1?.8:0;
   S.roads.push({realm:'Overworld',type:'cobble',x,z});
  }
  terrainDirty=objectsDirty=sceneryDirty=true;navRevision++;
  w.z=.34;w.angle=.27;const a=horseCartRig(w,11);
  w.angle=.59;const q=horseCartRig(w,11.03);
  target=[3,.64,.6];distance=6.9;az=1.05;el=.45;
  const parts=batches(()=>{const rig=transportActorModel(w,11.03);actor(w,11.03,null,0,rig)});
  return {a:a.a,yaw:q.a,target:w.angle,horse:q.horse,body:q.body,wheels:q.wheels,seat:q.seat,valid:parts.every(Number.isFinite),cargo:w.carry};
 });
 assert.equal(step.valid,true);
 assert.ok(step.yaw>step.a&&step.yaw<step.target);
 assert.ok(step.horse.y-step.body.y>.3,'horse should stand on the upper tread while the axle is still lower');
 assert.ok(step.seat.y>step.body.y+.5);
 assert.deepEqual(step.cargo,{wood:7});
 await capture('cart-rig-stair-turn');
 const head=await p.evaluate(()=>{const seat=cartDriverSeat(S.workers[0]),rect=canvas.getBoundingClientRect(),project=projectionOverlay(rect.width,rect.height);const p=project([seat.x,seat.y+1.02,seat.z]);return {x:p[0]+rect.left,y:p[1]+rect.top}});
 await p.mouse.click(head.x,head.y);
 assert.equal(await p.evaluate(()=>selected?.id),71);
 assert.equal(await p.evaluate(()=>{releaseTransport(S.workers[0]);return cartDriverSeat(S.workers[0])}),null);
 check();
});
