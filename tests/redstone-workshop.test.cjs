'use strict';
const test=require('node:test'), A=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const app=path.join(__dirname,'..'), fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','town-hall-supplies.json')));
let browser,server,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!type||!/^[\w.\-]+$/.test(file))return res.writeHead(404).end();
  try{const content=fs.readFileSync(path.join(app,file));res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(content)}catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
});
test.after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))});
async function boot(t,isMobile=false,overrides={}){
 const context=await browser.newContext({viewport:isMobile?{width:390,height:844}:{width:1280,height:800},isMobile,hasTouch:isMobile,serviceWorkers:'block'});
 t.after(()=>context.close());
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await context.addInitScript(({fixture,overrides})=>{
  const key='blockshire-save-v2';
  const logError=console.error; console.error=(...args)=>{const e=args.find(a=>a?.stack);if(e)window.__testFatalStack=e.stack;logError.apply(console,args)};
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...fixture,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[],events:[],incoming:null,arrivalDue:null,...overrides}));
 },{fixture,overrides});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.waitForFunction(()=>document.getElementById('loading')?.classList.contains('hidden')||document.getElementById('fatal')?.style.display==='block',undefined,{timeout:35000});
 const failure=await page.evaluate(()=>document.getElementById('fatal')?.style.display==='block'?window.__testFatalStack||document.getElementById('fatalText')?.textContent:'');if(failure)throw Error(failure);
 await page.evaluate(()=>{
   speed=0;closeModal();S.autoSkipNight=false;S.governance.preset='manual';
   for(let key of Object.keys(S.governance.policies))S.governance.policies[key]=false;
   S.progression.goals={profession:true,resources:true,cottage:true,settler:true,farm:true,territory:true,...S.progression.goals};
 });
 return {page,errors};
}


for (const mobile of [false,true]) test('redstone workshop on '+(mobile?'touch':'desktop')+' records real circuit operation, with old-save compatibility',async t=>{
 const {page,errors}=await boot(t,mobile);
 const panel=page.locator('#dialog');
 await page.evaluate(()=>window.openObjectives());
 A.equal(await panel.getByRole('button',{name:'Redstone workshop'}).count(),0);
 const ids=await page.evaluate(()=>{
  S.progression.chapter=2;
  let hall=globalCivic();if(hall)hall.level=2;
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:100+i,realm:R(),ageStage:'adult',hp:100});
  let create=(type,x,z,more={})=>{let b={id:S.seq++,type,x,z,realm:R(),progress:1,hp:100,level:1,rotation:0,...more};S.buildings.push(b);return b.id};
  create('forge',-5,4);
  const lever=create('lever',3,4,{on:false}),wire=create('redwire',4,4,{progress:0}),lamp=create('redlamp',5,4),direct=create('redlamp',3,3),grind=create('grinder',.5,4);
  for(const k of Object.keys(S.r))S.r[k]=0;
  window.openObjectives();
  return {lever,wire,lamp,direct,grind};
 });
 await panel.getByRole('button',{name:'Redstone workshop'}).click();
 await panel.getByRole('heading',{name:'Redstone workshop'}).waitFor();
 A.match(await panel.innerText(),/○ Light a wired lamp/);
 await panel.getByRole('button',{name:'Open Redstone plans'}).click();
 A.equal(await page.evaluate(()=>tab),'Redstone');
 await page.evaluate(id=>{closeModal();selectBuilding(id)},ids.lever);
 const selection=page.locator('#selection');
 const on=selection.getByRole('button',{name:'Switch on',exact:true});
 const off=selection.getByRole('button',{name:'Switch off',exact:true});
 await on.click();
 A.deepEqual(await page.evaluate(id=>[isPowered(S.buildings.find(b=>b.id===id)),!!S.progression.journal?.wiredLamp],ids.direct),[true,false]);
 await off.click();
 await page.evaluate(id=>{const wire=S.buildings.find(b=>b.id===id);wire.progress=1;objectsDirty=true},ids.wire);
 await on.click();
 await page.evaluate(id=>selectBuilding(id),ids.lamp);
 await selection.getByText('Powered · signal 13/15',{exact:true}).waitFor();
 await page.evaluate(id=>selectBuilding(id),ids.wire);
 await selection.getByRole('button',{name:'Rotate 90°',exact:true}).click();
 await selection.getByText('Unpowered',{exact:true}).waitFor();
 A.equal(await page.evaluate(id=>isPowered(S.buildings.find(b=>b.id===id)),ids.lamp),false);
 await selection.getByRole('button',{name:'Rotate 90°',exact:true}).click();
 A.equal(await page.evaluate(id=>isPowered(S.buildings.find(b=>b.id===id)),ids.lamp),true);
 await page.evaluate(id=>selectBuilding(id),ids.lamp);
 await selection.getByRole('button',{name:'Find powering lever'}).click();
 await selection.getByRole('button',{name:'Switch off',exact:true}).waitFor();
 A.equal(await page.evaluate(()=>S.progression.journal.wiredLamp),true);
 A.deepEqual(await page.evaluate(()=>{tickGrinders(25);return [S.r.gold,S.r.arrows,S.r.ore]}),[3,2,1]);
 await page.evaluate(()=>window.openObjectives());
 await panel.getByRole('button',{name:'Redstone workshop'}).click();
 A.match(await panel.innerText(),/✓ Make the circuit work/);
 if(process.env.BLOCKSHIRE_WORKSHOP_EVIDENCE)await page.screenshot({path:path.join(process.env.BLOCKSHIRE_WORKSHOP_EVIDENCE,mobile?'workshop-phone.png':'workshop-desktop.png')});
 await panel.getByRole('button',{name:'Collect 4 redstone'}).click();
 A.equal(await page.evaluate(()=>S.r.redstone),4);
 await page.reload();
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{speed=0;closeModal();window.openRedstoneWorkshop()});
 A.match(await panel.innerText(),/Workshop supply reward collected/);
 A.equal(await panel.getByRole('button',{name:'Collect 4 redstone'}).count(),0);
 A.deepEqual(await page.evaluate(()=>[S.version,S.r.redstone,window.claimRedstoneWorkshop()]),[2,4,false]);
 A.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Daylight sensor mounts, switches day/night, and survives save/reload on '+(mobile?'touch':'desktop'),{timeout:100000},async t=>{
 const {page,errors}=await boot(t,mobile);
 const anchor=await page.evaluate(()=>{
  S.progression.chapter=2;S.time=12;const hall=globalCivic();if(hall)hall.level=2;
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:300+i,realm:R(),ageStage:'adult',hp:100});
  Object.assign(S.r,{wood:100,stone:100,redstone:30});renderUI();
  for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++){
   if(canBuild('redlamp',x,z)||canBuild('daylightsensor',x,z))continue;
   const lamp={id:S.seq++,type:'redlamp',x,z,realm:R(),progress:1,hp:100,level:1,rotation:0};
   S.buildings.push(lamp);navRevision++;objectsDirty=true;return lamp
  }
  throw Error('Need owned dry site for lamp');
 });
 const click=l=>mobile?l.tap():l.click();
 await click(page.locator('#mobileNav [data-mobile-tab=build]'));
 await click(page.getByRole('button',{name:'Redstone',exact:true}));
 await click(page.getByRole('button',{name:/Daylight sensor/}));
 const point=await page.evaluate(({x,z})=>{
  target=[x,ground(x,z),z];distance=9;hover=null;renderTouchPlacement();
  const {width,height}=canvas.getBoundingClientRect();
  const q=projectionOverlay(width,height)([x,ground(x,z)+.02,z]);
  const cx=Math.round(q[0]),cy=Math.round(q[1]);
  return {cx,cy,hit:document.elementFromPoint(cx,cy)===canvas,terrain:rayGround(cx,cy),allowed:canBuild('daylightsensor',x,z)}
 },anchor);
 A.ok(point.hit&&point.terrain.x===anchor.x&&point.terrain.z===anchor.z,JSON.stringify(point));A.equal(point.allowed,'');
 if(mobile){
  await page.touchscreen.tap(point.cx,point.cy);
  await page.locator('#touchBuildConfirm').tap();
 }else await page.mouse.click(point.cx,point.cy);
 const sensor=await page.evaluate(({x,z})=>{
  const b=S.buildings.find(b=>b.type==='daylightsensor'&&b.x===x&&b.z===z);
  if(!b)throw Error('Mount order not queued');
  const before=isPowered(S.buildings.find(l=>l.type==='redlamp'&&l.x===x&&l.z===z));
  finishBuilding(b);selectBuilding(b.id);
  const support=canBuild('daylightsensor',x,z);
  return {id:b.id,roof:daylightRoof(b),before,support}
 },anchor);
 A.equal(sensor.before,false);A.equal(sensor.roof,2.39);A.match(sensor.support,/Space occupied/);
 const lit=()=>page.evaluate(id=>isPowered(S.buildings.find(b=>b.id===id)),anchor.id);
 // A sensor on a lamp makes a street lamp: dark by day, lit by night, until you change it.
 A.equal(await lit(),false);
 const inspector=page.locator('#selection');
 await click(inspector.getByRole('button',{name:'Daylight mode',exact:true}));
 A.equal(await lit(),true);
 await click(inspector.getByRole('button',{name:'Night mode',exact:true}));
 A.equal(await lit(),false);
 await page.evaluate(()=>{S.time=SUNSET+.1;checkDaylightLesson();renderUI()});
 A.equal(await lit(),true);
 A.equal(await page.evaluate(()=>!!S.progression.journal.sensorLamp),true);
 await page.evaluate(()=>saveGame(true));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(id=>{speed=0;closeModal();selectBuilding(id)},anchor.id);
 A.equal(await lit(),true);
 await click(inspector.getByRole('button',{name:'Inspect mounted sensor',exact:true}));
 A.equal(await inspector.getByRole('button',{name:'Night mode',exact:true}).getAttribute('aria-pressed'),'true');
 A.deepEqual(errors,[]);
});

test('Pressure plate queues on a path, then powers only while a ground actor is on it',{timeout:85000},async t=>{
 const {page,errors}=await boot(t,false);
 const site=await page.evaluate(()=>{
  S.progression.chapter=2;const hall=globalCivic();if(hall)hall.level=2;
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:500+i,realm:R(),ageStage:'adult',hp:100});
  Object.assign(S.r,{wood:100,stone:100,redstone:30});renderUI();
  for(let z=-8;z<=12;z++)for(let x=-12;x<=11;x++){
   if(canBuild('pressureplate',x,z)||canBuild('redlamp',x+1,z))continue;
   const l={id:S.seq++,type:'redlamp',x:x+1,z,realm:R(),progress:1,hp:100,level:1,rotation:0};
   S.buildings.push(l);S.roads.push({type:'road',x,z,realm:R()});navRevision++;
   return {lamp:l.id,x,z};
  }
  throw Error('Need two adjoining dry owned tiles');
 });
 await page.locator('#mobileNav [data-mobile-tab=build]').click();
 await page.getByRole('button',{name:'Redstone',exact:true}).click();
 await page.getByRole('button',{name:/Pressure plate/}).click();
 const point=await page.evaluate(({x,z})=>{
  target=[x,ground(x,z),z];distance=9;
  const {width,height}=canvas.getBoundingClientRect(),q=projectionOverlay(width,height)([x,ground(x,z)+.02,z]);
  return {x:Math.round(q[0]),y:Math.round(q[1]),allowed:canBuild('pressureplate',x,z)};
 },site);
 A.equal(point.allowed,'');
 await page.mouse.click(point.x,point.y);
 const report=await page.evaluate(({x,z,lamp})=>{
  const p=S.buildings.find(b=>b.type==='pressureplate'&&b.x===x&&b.z===z);
  if(!p)throw Error('Plate was not queued on path');
  finishBuilding(p);const l=S.buildings.find(b=>b.id===lamp);
  const before=isPowered(l),w=S.workers.find(w=>w.id===500);
  Object.assign(w,{x,z});samplePressurePlates(true);
  const pressed=isPowered(l);
  Object.assign(w,{x:x-2,z});samplePressurePlates(true);
  const released=isPowered(l);
  S.events.push({id:99999,x,z,realm:R(),hp:1,maxhp:1,kind:'mob',mobType:'zombie'});
  samplePressurePlates(true);
  const enemy=isPowered(l);
  S.events[0].kind='dragon';samplePressurePlates(true);
  return {before,pressed,released,enemy,dragon:isPowered(l),walkable:walkable(x,z),road:S.roads.some(r=>r.x===x&&r.z===z&&r.type==='road')};
 },site);
 A.deepEqual(report,{before:false,pressed:true,released:false,enemy:true,dragon:false,walkable:true,road:true});
 A.deepEqual(errors,[]);
});

test('Directional repeater restores signal after its chosen delay and does not feed sideways or backwards',{timeout:95000},async t=>{
 const {page,errors}=await boot(t,false);
 const ids=await page.evaluate(()=>{
  S.progression.chapter=2;const hall=globalCivic();if(hall)hall.level=2;
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:700+i,realm:R(),ageStage:'adult',hp:100});
  const make=(type,x,z,more={})=>{const b={id:S.seq++,type,x,z,realm:R(),progress:1,hp:100,level:1,rotation:0,...more};S.buildings.push(b);return b.id};
  const sw=make('lever',-1,6,{on:false}),rep=make('repeater',0,6),wire=make('redwire',1,6,{wirePorts:5}),lamp=make('redlamp',2,6),side=make('redlamp',0,7);
  navRevision++; selectBuilding(rep);return {sw,rep,wire,lamp,side};
 });
 const look=id=>page.evaluate(id=>selectBuilding(id),id),inspector=page.locator('#selection');
 await inspector.getByRole('button',{name:'0.5 s delay',exact:true}).click();
 A.equal(await inspector.getByRole('button',{name:'0.5 s delay',exact:true}).getAttribute('aria-pressed'),'true');
 const tick=dt=>page.evaluate(({ids,dt})=>{
  S.elapsed+=dt;tickRepeaters();circuitPower();
  return [ids.rep,ids.wire,ids.lamp,ids.side].map(id=>circuitCache.best.has(id)?circuitCache.best.get(id):null)
 },{ids,dt});
 await look(ids.sw);await inspector.getByRole('button',{name:'Switch on',exact:true}).click();
 A.deepEqual(await tick(0),[null,null,null,null]);
 A.deepEqual(await tick(.49),[null,null,null,null]);
 A.deepEqual(await tick(.01),[15,15,14,null]);
 await look(ids.sw);await inspector.getByRole('button',{name:'Switch off',exact:true}).click();
 A.deepEqual(await tick(0),[15,15,14,null]);
 A.deepEqual(await tick(.49),[15,15,14,null]);
 A.deepEqual(await tick(.01),[null,null,null,null]);
 await look(ids.sw);await inspector.getByRole('button',{name:'Switch on',exact:true}).click();
 await tick(0);await tick(.5);
 await look(ids.rep);
 const rotate=inspector.getByRole('button',{name:/Rotate 90/});
 await rotate.click();await rotate.click(); // Now the old switch contacts only the forward face.
 A.deepEqual(await tick(0),[null,null,null,null]);
 A.deepEqual(await tick(2),[null,null,null,null]);
 await rotate.click();await rotate.click();
 await tick(0);
 A.deepEqual(await tick(.5),[15,15,14,null]);
 await page.evaluate(()=>saveGame(true));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(id=>{speed=0;closeModal();selectBuilding(id)},ids.rep);
 A.equal(await inspector.getByRole('button',{name:'0.5 s delay',exact:true}).getAttribute('aria-pressed'),'true');
 await tick(0);
 A.deepEqual(await tick(.5),[15,15,14,null]);
 A.deepEqual(errors,[]);
});

test('Pistons push one movable tile without crushing occupants; sticky pull and load remain safe',{timeout:85000},async t=>{
 const {page,errors}=await boot(t,false);
 const ids=await page.evaluate(()=>{
  S.progression.chapter=2;const hall=globalCivic();if(hall)hall.level=2;
  S.workers=S.workers.slice(0,1);const w=S.workers[0];
  Object.assign(w,{x:-8,z:-8,sleepState:null,hp:100});
  S.buildings=S.buildings.filter(b=>b.type==='civic');S.events=[];S.roads=[];
  const z=4;
  for(let x=2;x<=9;x++){S.terrainEdits['Overworld:'+x+','+z]=0;S.cleared['Overworld:'+x+','+z]=true}
  const make=(type,x,more={})=>{const b={id:S.seq++,type,x,z,realm:R(),progress:1,hp:100,rotation:0,level:1,...more};S.buildings.push(b);return b.id};
  const lever=make('lever',3,{on:false}),piston=make('stickypiston',4),gate=make('pistonpanel',5);
  navRevision++;selectBuilding(lever);
  return {piston,lever,gate,z};
 });
 const inspect=page.locator('#selection');
 await inspect.getByRole('button',{name:'Switch on',exact:true}).click();
 const step=move=>page.evaluate(({ids,move})=>{
  const w=S.workers[0];if(move)Object.assign(w,move);
  const piston=S.buildings.find(b=>b.id===ids.piston),gate=S.buildings.find(b=>b.id===ids.gate);
  tickRedstoneHardware();
  return [gate.x,pistonHead(piston),w.hp];
 },{ids,move});
 A.deepEqual(await step({x:6,z:ids.z}),[5,false,100],'a villager at the destination prevents motion');
 A.deepEqual(await step({x:-8,z:-8}),[6,true,100],'the same signal retries after the tile clears');
 A.equal(await page.evaluate(({z})=>walkable(5,z),ids),false,'extended head reserves its tile');
 await page.evaluate(()=>saveGame(true));await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(id=>{speed=0;closeModal();selectBuilding(id)},ids.lever);
 A.deepEqual(await step(),[6,true,100],'reloading an extended actuator must not push a second time');
 await inspect.getByRole('button',{name:'Switch off',exact:true}).click();
 A.deepEqual(await step(),[5,false,100]);
 await page.evaluate(id=>{const b=S.buildings.find(b=>b.id===id);b.type='piston';navRevision++},ids.piston);
 await inspect.getByRole('button',{name:'Switch on',exact:true}).click();
 A.deepEqual(await step(),[6,true,100]);
 await inspect.getByRole('button',{name:'Switch off',exact:true}).click();
 A.deepEqual(await step(),[6,false,100],'standard piston never pulls');
 A.deepEqual(errors,[]);
});
test('Pressure-powered spikes retract and only damage one grounded hostile per cooldown',{timeout:85000},async t=>{
 const {page,errors}=await boot(t,false);
 const result=await page.evaluate(()=>{
  S.events=[];S.workers=S.workers.slice(0,1);const w=S.workers[0];Object.assign(w,{x:6,z:4,sleepState:null,hp:100});
  const make=(type,x)=>{const b={id:S.seq++,type,x,z:4,realm:R(),progress:1,hp:100,rotation:0,level:1};S.buildings.push(b);return b};
  const plate=make('pressureplate',5),trap=make('spiketrap',6);
  const enemy=(id,kind)=>({id,x:6,z:4,kind,realm:R(),hp:10,maxhp:10});
  const first=enemy(9001,'mob'),second=enemy(9002,'mob'),air=enemy(9003,'dragon');S.events=[first,second,air];navRevision++;
  function run(delta=0){S.elapsed+=delta;samplePressurePlates(true);tickRedstoneHardware();return [isPowered(trap),first.hp,second.hp,air.hp,w.hp]}
  const off=run();Object.assign(w,{x:5});const on=run(.1),rapid=run(.2),again=run(1.35);
  Object.assign(w,{x:6});const released=run(1.5);
  return {off,on,rapid,again,released};
 });
 A.deepEqual(result,{off:[false,10,10,10,100],on:[true,7,10,10,100],rapid:[true,7,10,10,100],again:[true,4,10,10,100],released:[false,4,10,10,100]});
 A.deepEqual(errors,[]);
});

test('Chapter IV teaches real Redstone plan discovery and requires a powered grinder haul',async t=>{
 const {page,errors}=await boot(t),panel=page.locator('#dialog');
 await page.evaluate(()=>{
  S.progression.chapter=2;
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:100+i,realm:'Overworld',ageStage:'adult',hp:100});
  S.buildings.push({id:S.seq++,type:'forge',realm:'Overworld',x:-6,z:4,hp:100,progress:1,level:1});
  renderUI();
 });
 A.match(await page.evaluate(()=>techLocked('grinder')),/Chapter IV/);
 A.equal(await page.evaluate(()=>grinderStoryComplete()),false);
 await page.evaluate(()=>{S.progression.chapter=3;renderUI();openObjectives()});
 await panel.getByRole('button',{name:/Study the Redstone plans/}).click();
 A.match(await panel.innerText(),/Build.*Redstone.*Learn the plans/s);
 A.equal(await page.evaluate(()=>redstoneStory().plans),false,'the quest never claims the plans for the player');
 await panel.getByRole('button',{name:'Close window'}).click();
 await page.getByRole('button',{name:'Build',exact:true}).click();
 await page.getByRole('button',{name:'Redstone',exact:true}).click();
 await page.locator('#tiles').getByRole('button',{name:/^Redstone plans/}).click();
 await panel.getByRole('button',{name:'Learn the plans',exact:true}).click();
 A.equal(await page.locator('#tiles').getByRole('button',{name:/^Mob grinder/}).count(),0);
 await page.getByRole('button',{name:'Production',exact:true}).click();
 await page.locator('#tiles').getByRole('button',{name:/^Mob grinder/}).waitFor();
 A.equal(await page.evaluate(()=>techLocked('grinder')),'');
 A.deepEqual(await page.evaluate(()=>rankRequirements(4).filter(q=>/Redstone plans|Mob grinder haul/.test(q.text)).map(q=>q.ok)),[true,false]);
 const lever=await page.evaluate(()=>{
  const b=(type,x,z)=>({id:S.seq++,type,x,z,realm:'Overworld',hp:100,progress:1,level:1,rotation:0});
  const grinder=b('grinder',8,6),lever=b('lever',10.5,6);
  S.buildings.push(grinder,lever);renderUI();selectBuilding(lever.id);
  return lever.id;
 });
 A.equal(await page.evaluate(()=>{tickGrinders(25);return grinderStoryComplete()}),false);
 await page.locator('#selection').getByRole('button',{name:'Switch on',exact:true}).click();
 A.equal(await page.evaluate(id=>{if(!isPowered(S.buildings.find(b=>b.id===id)))return false;tickGrinders(25);return grinderStoryComplete()},lever),true);
 A.deepEqual(await page.evaluate(()=>rankRequirements(4).filter(q=>/Redstone plans|Mob grinder haul/.test(q.text)).map(q=>q.ok)),[true,true]);
 A.equal(await page.evaluate(()=>availableOptionalQuests().some(q=>q.id==='grinder')),false);
 await page.reload();
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 A.deepEqual(await page.evaluate(()=>[redstoneStory().plans,grinderStoryComplete()]),[true,true]);
 A.deepEqual(errors,[]);
});

test('A queued old grinder can finish without replaying its prior unlock',async t=>{
 const legacy={...fixture.progression,redstoneStory:undefined,journal:{},chapter:2};
 const old={id:884,type:'grinder',realm:'Overworld',x:7,z:4,hp:100,progress:.75,level:1,rotation:0};
 const {page,errors}=await boot(t,false,{progression:legacy,buildings:[...fixture.buildings,old]});
 A.deepEqual(await page.evaluate(()=>[redstoneStory().plans,grinderStoryComplete(),redstoneStory().legacyGrinderIds.includes(884)]),[true,false,true]);
 A.match(await page.evaluate(()=>techLocked('grinder')),/Chapter IV/);
 A.equal(await page.evaluate(()=>{finishBuilding(S.buildings.find(b=>b.id===884));return grinderStoryComplete()}),true);
 A.deepEqual(errors,[]);
});

test('Lockdown waits for a resolved raid and requires connected walls, an exercised gate, a guard, and outside light',{timeout:95000},async t=>{
 const {page,errors}=await boot(t,false);
 const setup=await page.evaluate(()=>{
  S.progression.chapter=2;S.time=12;const hall=globalCivic();hall.level=2;kingdomState().rank=1;
  // This is not the raid-resolution marker: warning/attempt counters alone are insufficient.
  S.growingTownThreat={version:1,cycle:3};S.events=[];S.roads=[];
  S.buildings=[hall];
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:800+i,realm:R(),ageStage:'adult',hp:100,x:-8,z:-8});
  S.workers.forEach(w=>Object.assign(w,{x:-8,z:-8,sleepState:null}));
  const guard=S.workers.find(w=>w.id===800);Object.assign(guard,{role:'Guard',primaryRole:'Guard'});
  S.terrainEdits??={};S.cleared??={};
  for(let x=1;x<=11;x++)for(let z=3;z<=11;z++){S.terrainEdits['Overworld:'+x+','+z]=0;S.cleared['Overworld:'+x+','+z]=true}
  const add=(type,x,z,more={})=>{const b={id:S.seq++,type,x,z,realm:R(),progress:1,hp:100,level:1,rotation:0,...more};S.buildings.push(b);return b.id};
  guard.workplaceId=add('barracks',-5,7);for(let i=0;i<5;i++)add('wall',1+2*i,9);
  const lever=add('lever',4,6,{on:true}),piston=add('stickypiston',5,6),gate=add('pistonpanel',6,6),lamp=add('redlamp',8,8),sensor=add('daylightsensor',8,8);
  navRevision++;
  const unavailable=!lockdownAvailable(),mainListed=storyQuests().some(q=>q.id==='lockdownStory'&&q.chapter===2&&!q.done),notOptional=!optionalQuestOffers(false).some(q=>q.id==='lockdown'),upgradeBlocked=civicRequirements(hall).some(r=>r.text==='Complete Lockdown'&&!r.ok);
  S.time=BEDTIME+.8;
  if(!startTownThreat('mobs',{x:10,z:4}))throw Error('Expected fixture to start a real intro wave');
  if(lockdownAvailable())throw Error('Lockdown unlocked during the first wave');
  S.time=SUNRISE;eventTick(.05,null);S.time=12;
  if(!S.growingTownThreat.firstRaidResolved)throw Error('Finished intro wave must publish the Lockdown marker');
  const available=lockdownAvailable(),before=lockdownWalls();
  tickRedstoneHardware();S.buildings.find(b=>b.id===lever).on=false;tickRedstoneHardware();
  const doors=lockdownDoors(),door=doors.length&&walkable(doors[0].door.x,doors[0].door.z)?doors.length:0;
  let i=0;for(const b of buildings().filter(b=>b.type==='wall'))b.x=1+i++;
  navRevision++;
  window.openStoryQuest('lockdownStory');
  return {unavailable,available,before,mainListed,notOptional,upgradeBlocked,after:lockdownWalls(),door,guard:guard.id,piston,lamp,sensor};
 });
 A.deepEqual([setup.unavailable,setup.available,setup.before,setup.after,setup.door,setup.mainListed,setup.notOptional,setup.upgradeBlocked],[true,true,1,5,1,true,true,true]);
 await page.getByRole('heading',{name:'Lockdown',exact:true}).waitFor();
 A.match(await page.locator('#dialog').innerText(),/Chapter III · Main quest/i);
 await page.getByRole('button',{name:'Show me the wall menu',exact:true}).click();
 await page.getByRole('button',{name:'Build',exact:true}).click();
 await page.getByRole('button',{name:'Defence',exact:true}).click();
 await page.locator('#tiles button[onclick="choose(\'wall\')"].tutorial-target').waitFor();
 await page.evaluate(()=>{stopQuestMenuCoach();openStoryQuest('lockdownStory')});
 await page.locator('#lockdownGuard').selectOption(String(setup.guard));
 await page.getByRole('button',{name:'Assign Gatekeeper',exact:true}).click();
 const state=await page.evaluate(()=>{
  S.elapsed+=1;tickLockdown();
  const q=lockdownGuide(),first=S.progression.journal.lockdown,flags=[q.walls,q.lights,q.guard?.role,q.done];
  if(!q.guard)throw Error(JSON.stringify({flags,first,post:q.post,gate:!!q.gate,selected:q.state,roster:lockdownGuards().map(w=>[w.id,w.role]),roles:S.workers.map(w=>[w.id,w.role])}));
  Object.assign(q.guard,q.post);
  S.events.push({id:99099,kind:'mob',mobType:'zombie',realm:R(),hp:8,x:q.post.x+2,z:q.post.z});
  S.elapsed+=1;tickLockdown();const warnings=S.log.filter(x=>x.includes('raised the alarm at the village gate')).length;
  S.elapsed+=1;tickLockdown();
  return {first,flags,warnings,upgrade:civicRequirements(globalCivic()).some(r=>r.text==='Complete Lockdown'&&r.ok),story:storyQuests().find(q=>q.id==='lockdownStory')?.done,again:S.log.filter(x=>x.includes('raised the alarm at the village gate')).length};
 });
 A.deepEqual(state,{first:true,flags:[5,1,'Guard',true],warnings:1,upgrade:true,story:true,again:1});
 A.match(await page.locator('#dialog').innerText(),/Lockdown completed/);
});

test('Lockdown keeps genuinely advanced old saves and earned practice complete without reopening the City gate',async t=>{
 const {page,errors}=await boot(t,false);
 await page.evaluate(()=>{
  S.progression.chapter=4;kingdomState().rank=4;
  delete S.progression.lockdownMain;delete (S.progression.journal??={}).lockdown;
  saveGame(true)
 });
 await page.reload();await page.locator('#loading.hidden').waitFor({state:'attached'});
 const older=await page.evaluate(()=>{
  speed=0;closeModal();const q=storyQuests();
  return {chapter:chapterIndex(),lock:q.find(a=>a.id==='lockdownStory'),nether:q.find(a=>a.id==='netherExpedition')?.chapter,end:q.find(a=>a.id==='endExpedition')?.chapter,proof:!!S.progression.journal.lockdown,city:rankRequirements(3).find(r=>r.text==='Complete Lockdown')?.ok}
 });
 A.equal(older.chapter,4);A.equal(older.lock.done,true);A.match(older.lock.detail,/older save/);A.equal(older.proof,false);A.equal(older.city,true);A.deepEqual([older.nether,older.end],[3,5]);
 const restored=await page.evaluate(()=>{
  S.progression.chapter=2;kingdomState().rank=2;delete S.progression.lockdownMain;S.progression.journal.lockdown=true;
  return {done:lockdownStorySatisfied(),detail:storyQuests().find(q=>q.id==='lockdownStory')?.detail}
 });
 A.deepEqual(restored,{done:true,detail:'Village entrance secured'});
 const noSpawn=await page.evaluate(()=>{
  delete S.progression.journal.lockdown;S.progression.lockdownMain={version:1,grandfathered:false};
  S.growingTownThreat={version:1,nextDay:S.day,cycle:0};S.time=BEDTIME+.7;S.events=[];
  const real=hostileSpawn;try{hostileSpawn=()=>null;growingTownThreatTick()}finally{hostileSpawn=real}
  return {announced:S.growingTownThreat.warnedDay===S.day,allClear:lockdownRaidReady(),noEnemy:S.events.length===0,stillRequired:!lockdownStorySatisfied()}
 });
 A.deepEqual(noSpawn,{announced:true,allClear:true,noEnemy:true,stillRequired:true});A.deepEqual(errors,[]);
});

async function assemblySetup(page){
 return page.evaluate(()=>{
  speed=0;closeModal();S.events=[];S.progression.chapter=3;S.time=10;
  S.buildings=[{id:901,type:'civic',realm:'Overworld',x:0,z:0,hp:100,progress:1,level:1,rotation:0},{id:902,type:'smelter',realm:'Overworld',x:-5,z:-4,hp:100,progress:1,level:1,rotation:0}];
  S.owned.Overworld=['0,0','0,-1','0,1','1,0','-1,0'];worldBounds();
  Object.assign(S.r,{wood:170,stone:160,redstone:45,iron:25,ore:40,gold:500});
  researchState().done.engineering=true;
  for(const node of makeNodes('Overworld'))if(Math.abs(node.x)<=13&&Math.abs(node.z)<=10&&node.type!=='animals')permanentlyClear(node);
  S.workers=Array.from({length:8},(_,i)=>Object.assign(newWorker(i),{id:i+1,x:2,z:2+i*.1,phase:'seek',realm:'Overworld',hp:100,role:'Idle',primaryRole:'Idle',ageStage:'adult'}));
  for(const w of S.workers.slice(0,2))if(!setRole(w,'Builder'))throw Error('fixture builder missing');
  S.seq=920;navRevision++;renderUI();
  return {blocked:canBuild('ironfarm',6.5,3.5),basic:assemblyWorkshopRequirement('lever'),grinder:assemblyWorkshopRequirement('grinder')};
 });
}
const readyModule=async (page,id,predicate)=>page.waitForFunction(({id,predicate})=>{
 for(let i=0;i<(predicate==='finished'?15:5);i++){
  S.elapsed+=.08;
  for(const w of S.workers)if(w.role==='Builder')builderTick(w,.08);
  const b=S.buildings.find(b=>b.id===id),a=b?.assemblyKits;
  const w=a&&S.workers.find(w=>w.id===a.worker);
  if(predicate==='picked1'&&a?.carrying&&a.worker===1||predicate==='picked2'&&a?.carrying&&a.worker===2||
     predicate==='delivered'&&a?.delivered===1&&a.carrying===false||predicate==='pickedLast'&&a?.carrying&&a.delivered===1||
     predicate==='finished'&&b?.progress===1)return true;
 }
 return false;
},{id,predicate},{polling:18,timeout:predicate==='finished'?35000:23000}).catch(async e=>{
 throw Error(e.message+' '+JSON.stringify(await page.evaluate(id=>({b:S.buildings.find(b=>b.id===id),workers:S.workers.slice(0,2).map(w=>({id:w.id,x:w.x,z:w.z,reason:w.waitReason,buildSite:w.buildSite,role:w.role})),log:S.log.slice(0,6)}),id)));
});
test('Advanced redstone kits genuinely travel, hand off, survive reload, and charge exactly once', {timeout:90000}, async t=>{
 const {page,errors}=await boot(t);
 const setup=await assemblySetup(page);
 A.deepEqual(setup,{blocked:'Build a Redstone Workshop first',basic:'',grinder:'Build a Redstone Workshop first'});
 await page.getByRole('button',{name:'Build',exact:true}).click();
 await page.getByRole('button',{name:'Redstone',exact:true}).click();
 const tiles=page.locator('#tiles'),workshop=tiles.getByRole('button',{name:/^Redstone Workshop/});
 const sticky=tiles.getByRole('button',{name:/^Sticky piston/});
 const lever=tiles.getByRole('button',{name:/^Lever/});
 A.equal(await sticky.getAttribute('data-unavailable'),'true');
 A.equal(await lever.getAttribute('data-unavailable'),null);
 await sticky.click();
 A.match(await page.locator('#dialog').innerText(),/Build a Redstone Workshop first/);
 await page.getByRole('button',{name:'Back to build',exact:true}).click();
 await page.getByRole('button',{name:'Redstone',exact:true}).click();
 await workshop.click();
 const ws=await page.evaluate(()=>{
  const x=-5,z=3;if(mode!=='redstoneworkshop'||!build(mode,x,z))throw Error(canBuild('redstoneworkshop',x,z));
  const work=S.buildings.at(-1);finishBuilding(work);renderUI();return work.id
 });
 await page.evaluate(()=>window.gameHUD.open('build'));
 await page.getByRole('button',{name:'Redstone',exact:true}).click();
 A.equal(await sticky.getAttribute('data-unavailable'),null);
 await tiles.getByRole('button',{name:/^Iron farm/}).click();
 const farm=await page.evaluate(()=>{
  const x=7.5,z=3.5,wood=S.r.wood,redstone=S.r.redstone;
  if(mode!=='ironfarm'||!build(mode,x,z))throw Error(canBuild('ironfarm',x,z));
  const b=S.buildings.at(-1),beforeProgress=b.progress;
  const w=S.workers[0];advanceOfflineBuild(w,b,100,{construction:0,orders:[],buildings:[]});
  return {id:b.id,stock:S.r.redstone,paid:b.paidCost.redstone,woodCost:wood-S.r.wood,stockBefore:redstone,beforeProgress,afterOffline:b.progress,required:b.assemblyKits?.required};
 });
 A.equal(farm.required,2);A.equal(farm.stockBefore-farm.stock,farm.paid);A.ok(farm.woodCost>0);
 A.equal(farm.beforeProgress,0);A.equal(farm.afterOffline,0);
 await page.getByText('Component kits · 0/2',{exact:true}).waitFor();
 await readyModule(page,farm.id,'picked1');
 const pickup=await page.evaluate(({id,ws})=>{
  const b=S.buildings.find(b=>b.id===id),w=S.workers.find(w=>w.id===b.assemblyKits.worker),source=S.buildings.find(b=>b.id===ws),p=depotFrontApproaches(source)[0];
  return {owner:w.id,routeDist:dist2(w,p),source:b.assemblyKits.source,realCargo:!!w.carry,visual:carriedKind(w),progress:b.progress};
 },{id:farm.id,ws});
 A.equal(pickup.owner,1);A.equal(pickup.source,ws);A.ok(pickup.routeDist<=.36);A.equal(pickup.realCargo,false);A.equal(pickup.visual,'crate');A.equal(pickup.progress,0);
 await page.evaluate(()=>setRole(S.workers[0],'Woodcutter'));
 await readyModule(page,farm.id,'picked2');
 await page.evaluate(()=>saveGame(true));await page.reload();
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 A.equal(await page.evaluate(id=>{speed=0;closeModal();return S.buildings.find(b=>b.id===id)?.assemblyKits?.carrying},farm.id),true);
 await readyModule(page,farm.id,'delivered');
 await readyModule(page,farm.id,'pickedLast');
 A.equal(await page.evaluate(id=>S.buildings.find(b=>b.id===id).progress,farm.id),0);
 // Having collected the final physical kit, finish without re-fetching if the workshop burns down.
 await page.evaluate(id=>{const w=S.buildings.find(b=>b.id===id);w.hp=0;navRevision++},ws);
 await readyModule(page,farm.id,'finished');
 A.deepEqual(await page.evaluate(id=>{const a=S.buildings.find(b=>b.id===id).assemblyKits;return [a.delivered,a.carrying,S.r.redstone]},farm.id),[2,false,farm.stock]);
 A.deepEqual(errors,[]);
});

test('Unpacked legacy machinery still finishes, and cancelling reserved kits refunds unused materials once', {timeout:90000}, async t=>{
 const {page,errors}=await boot(t);
 await assemblySetup(page);
 const result=await page.evaluate(()=>{
  const workshop={id:955,type:'redstoneworkshop',realm:'Overworld',x:-5,z:3,hp:100,progress:1,level:1},old={id:956,type:'ironfarm',realm:'Overworld',x:8,z:-4,hp:100,progress:.75,level:1};
  S.buildings.push(workshop,old);navRevision++;
  const w=S.workers[0];
  advanceOfflineBuild(w,old,100,{construction:0,orders:[],buildings:[]});
  S.buildings=S.buildings.filter(b=>b!==old);navRevision++;
  const stock=S.r.redstone;if(!build('ironfarm',7.5,3.5))throw Error(canBuild('ironfarm',7.5,3.5));
  const b=S.buildings.at(-1);
  return {stock,legacy:old.progress,req:b.assemblyKits.required,id:b.id,paid:b.paidCost.redstone};
 });
 A.equal(result.legacy,1);A.equal(result.req,2);
 page.once('dialog',d=>d.accept());
 await page.locator('#selection').getByRole('button',{name:/Cancel construction/}).click();
 A.deepEqual(await page.evaluate(id=>{window.cancelBuildOrder(id);return [S.r.redstone,S.buildings.some(b=>b.id===id)]},result.id),[result.stock,false]);
 A.deepEqual(errors,[]);
});

test('The automatic crop farm needs three Workshop deliveries and produces only through a working circuit', {timeout:120000},async t=>{
 const {page,errors}=await boot(t);
 await assemblySetup(page);
 const ws=await page.evaluate(()=>{
  if(!build('redstoneworkshop',-5,3))throw Error(canBuild('redstoneworkshop',-5,3));
  const site=S.buildings.at(-1);finishBuilding(site);renderUI();return site.id
 });
 await page.getByRole('button',{name:'Build',exact:true}).click();
 await page.getByRole('button',{name:'Redstone',exact:true}).click();
 await page.locator('#tiles').getByRole('button',{name:/^Automatic crop farm/}).click();
 const data=await page.evaluate(()=>{
  const x=7,z=3,redstone=S.r.redstone;
  if(mode!=='autofarm'||!build(mode,x,z))throw Error(canBuild('autofarm',x,z));
  const b=S.buildings.at(-1);
  return {id:b.id,tripCount:b.assemblyKits.required,reserved:redstone-S.r.redstone,stock:S.r.redstone};
 });
 A.equal(data.tripCount,3);A.equal(data.reserved,15);
 await page.getByText('Component kits · 0/3',{exact:true}).waitFor();
 await readyModule(page,data.id,'finished');
 A.deepEqual(await page.evaluate(({id,ws})=>{
  const b=S.buildings.find(b=>b.id===id);
  return [b.assemblyKits.delivered,b.assemblyKits.carrying,S.r.redstone,!!S.buildings.find(b=>b.id===ws&&complete(b))];
 },{id:data.id,ws}),[3,false,data.stock,true]);
 const wireId=await page.evaluate(id=>{
  const b=S.buildings.find(b=>b.id===id),part=(type,x,z,extra)=>({id:S.seq++,type,x,z,realm:'Overworld',progress:1,hp:100,level:1,...extra});
  const wire=part('redwire',b.x+3,b.z,{rotation:1,wirePorts:5}),lever=part('lever',b.x+4,b.z,{rotation:0,on:false});
  S.buildings.push(wire,lever);S.r.food=12;navRevision++;
  selectBuilding(lever.id);return wire.id;
 },data.id);
 await page.locator('#selection').getByRole('button',{name:'Switch on',exact:true}).click();
 A.deepEqual(await page.evaluate(id=>{
  const b=S.buildings.find(b=>b.id===id);tickGrinders(AUTO_FARM_CYCLE*2);
  return [isPowered(b),S.r.food,b.autoFarmTime||0];
 },data.id),[false,12,0]);
 await page.evaluate(id=>selectBuilding(id),wireId);
 await page.locator('#selection').getByRole('button',{name:/Rotate 90/}).click();
 A.equal(await page.evaluate(id=>isPowered(S.buildings.find(b=>b.id===id)),data.id),true);
 await page.evaluate(id=>selectBuilding(id),data.id);
 await page.getByText('Automatic harvest',{exact:true}).waitFor();
 A.deepEqual(await page.evaluate(id=>{
  const b=S.buildings.find(b=>b.id===id);
  tickGrinders(AUTO_FARM_CYCLE-1);const before=S.r.food;
  tickGrinders(1);const after=S.r.food;
  b.autoFarmTime=12;saveGame(true);
  return [before,after,!!S.progression.journal.poweredWorkshop];
 },data.id),[12,20,true]);
 await page.reload({waitUntil:'domcontentloaded'});
 try{await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000})}catch(e){throw Error(e.message+' · '+JSON.stringify(await page.evaluate(()=>({loading:document.getElementById('loadingStatus')?.textContent,notice:document.getElementById('renderNotice')?.textContent,fatal:document.getElementById('fatalText')?.textContent,app:typeof S==='undefined'?'not started':S.buildings.map(b=>b.type)})))+' · '+errors.join('; '))}
 A.deepEqual(await page.evaluate(id=>{
  speed=0;closeModal();
  const b=S.buildings.find(b=>b.id===id),time=b.autoFarmTime;
  S.r.food=storageMaterialCap('food')-4;
  const nearlyFull=S.r.food;tickGrinders(AUTO_FARM_CYCLE);const blocked=S.r.food===nearlyFull&&b.autoFarmTime===time;
  S.r.food=20;tickGrinders(AUTO_FARM_CYCLE);
  b.fire=.2;tickGrinders(AUTO_FARM_CYCLE);
  return [time>=12&&time<15,blocked,S.r.food,S.r.redstone];
 },data.id),[true,true,28,data.stock]);
 A.deepEqual(errors,[]);
});

test('A mature auto farm and partial growth reopen from the save',async t=>{
 const part=(id,type,x,z,extra={})=>({id,type,x,z,realm:'Overworld',progress:1,hp:100,level:1,rotation:0,...extra});
 const {page,errors}=await boot(t,false,{
  realm:'Overworld',progression:{...fixture.progression,chapter:3},unlocks:['Overworld'],seq:970,
  buildings:[...fixture.buildings,part(950,'redstoneworkshop',-5,3),part(951,'autofarm',7,3,{autoFarmTime:12,assemblyKits:{required:3,delivered:3,worker:null,carrying:false}}),part(952,'redwire',10,3,{wirePorts:5}),part(953,'lever',11,3,{on:true})]
 });
 A.deepEqual(await page.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===951);
  return [complete(b),b.assemblyKits.delivered,b.autoFarmTime>=12&&b.autoFarmTime<15,isPowered(b)];
 }),[true,3,true,true]);
 A.deepEqual(errors,[]);
});

test('A newly ordered grinder needs two reachable Workshop trips but ordinary circuit parts do not',{timeout:100000},async t=>{
 const {page,errors}=await boot(t);
 await assemblySetup(page);
 const setup=await page.evaluate(()=>{
  redstoneStory().plans=true;
  const forge={id:912,type:'forge',realm:R(),x:-6.5,z:-4.5,hp:100,progress:1,level:1};
  S.buildings[1]=forge;navRevision++;
  const stock=S.r.redstone,site={x:8.5,z:3.5},message=canBuild('grinder',site.x,site.z);
  const hadBuild=build('grinder',site.x,site.z),workshopTier=techLocked('redstoneworkshop'),requires=['redwire','lever','redlamp'].map(assemblyWorkshopRequirement);
  openRedstoneStoryHelp(true);
  return {stock,site,message,hadBuild,workshopTier,requires,after:S.r.redstone}
 });
 A.equal(setup.message,'Build a Redstone Workshop first');A.equal(setup.hadBuild,false);A.equal(setup.workshopTier,'');A.deepEqual(setup.requires,['','','']);A.equal(setup.stock,setup.after);
 A.match(await page.locator('#dialog').innerText(),/Redstone Workshop.*two kits/s);
 const order=await page.evaluate(site=>{
  closeModal();
  if(!build('redstoneworkshop',-5,3))throw Error(canBuild('redstoneworkshop',-5,3));
  const workshop=S.buildings.at(-1);finishBuilding(workshop);
  const before=S.r.redstone;if(!build('grinder',site.x,site.z))throw Error(canBuild('grinder',site.x,site.z));
  const b=S.buildings.at(-1);
  // Only one worker in this exercise, so we prove the same person walks
  // the repeated path rather than the job occupying multiple hands.
  setRole(S.workers[1],'Idle');
  const hud=$('resources').querySelector('.resource-redstone b')?.textContent;
  return {ws:workshop.id,id:b.id,stock:S.r.redstone,paid:before-S.r.redstone,required:b.assemblyKits?.required,hud,cap:storageMaterialCap('redstone')};
 },setup.site);
 A.equal(order.paid,12);A.equal(order.required,2);A.equal(order.hud,order.stock+'/'+order.cap);
 await page.getByText(/Component kits.*0\/2/).waitFor();
 for(const [index,phase] of ['picked1','pickedLast'].entries()){
  await readyModule(page,order.id,phase);
  const reached=await page.evaluate(({id,ws})=>{
   const a=S.buildings.find(b=>b.id===id).assemblyKits,source=S.buildings.find(b=>b.id===ws),w=S.workers.find(w=>w.id===a.worker);
   return {source:a.source,seat:depotFrontApproaches(source).some(q=>dist2(w,q)<=.36),delivered:a.delivered,stock:S.r.redstone};
  },order);
  A.deepEqual(reached,{source:order.ws,seat:true,delivered:index,stock:order.stock});
  if(index===0)await readyModule(page,order.id,'delivered');
 }
 await readyModule(page,order.id,'finished');
 const settled=await page.evaluate(({id})=>{
  const grinder=S.buildings.find(b=>b.id===id),lever={id:S.seq++,type:'lever',realm:R(),x:grinder.x+3.5,z:grinder.z,hp:100,progress:1,level:1,on:true};
  S.buildings.push(lever);navRevision++;const before=S.r.gold;tickGrinders(25);
  return {required:grinder.assemblyKits.required,delivered:grinder.assemblyKits.delivered,stock:S.r.redstone,produces:S.r.gold>before,story:grinderStoryComplete()};
 },order);
 A.deepEqual(settled,{required:2,delivered:2,stock:order.stock,produces:true,story:true});
 A.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Every visible Redstone plan has distinct vector art without changing catalogue actions on '+(mobile?'320px touch':'desktop'),{timeout:60000},async t=>{
 const {page,errors}=await boot(t,mobile);
 page.setDefaultTimeout(8000);
 if(mobile)await page.setViewportSize({width:320,height:640});
 await page.evaluate(()=>{
  S.progression.chapter=4;kingdomState().rank=3;
  researchState().done.engineering=true;
  for(let i=0;i<6;i++)S.workers.push({...newWorker(),id:150+i,realm:R(),ageStage:'adult',hp:100});
  const mk=(type,x,z)=>({id:S.seq++,type,x,z,realm:R(),hp:100,progress:1,level:2,rotation:0});
  if(!has('hall'))S.buildings.push(mk('civic',0,0));
  S.buildings.push(mk('smelter',-6,5),mk('redstoneworkshop',5,-6));navRevision++;

  for(const k of Object.keys(S.r))S.r[k]=300;
  for(const k of ['iron','redstone','quartz'])S.r[k]=300;
  closeModal();gameHUD.open('build');renderTabs();
 });
 await page.locator('#tabs').getByRole('button',{name:'Redstone',exact:true}).click();
 const read=await page.locator('#tiles .tile').evaluateAll(rows=>rows.map(row=>{
  const svg=row.querySelector('.build-plan-art svg'),name=row.querySelector('b'),r=svg?.getBoundingClientRect(),card=row.getBoundingClientRect();
  return {title:name.textContent,art:svg?.innerHTML,hidden:svg?.getAttribute('aria-hidden'),text:row.querySelector('.build-plan-art')?.textContent,width:r?.width,height:r?.height,inside:r&&r.x>=card.x&&r.right<=card.right&&r.y>=card.y&&r.bottom<=card.bottom,accessible:row.getAttribute('aria-label')||row.textContent}
 }));
 A.equal(read.length,16,JSON.stringify(read.map(q=>q.title)));A.equal(new Set(read.map(q=>q.art)).size,16);
 for(const q of read){
  A.ok(q.art?.includes('<path'),q.title);A.equal(q.hidden,'true');A.equal(q.text,'');
  A.ok(q.width>=24&&q.height>=24&&q.inside,JSON.stringify({...q,art:undefined}));A.ok(q.accessible.includes(q.title));
 }
 const search=page.locator('#blueprintSearch');
 await search.fill('sticky');
 A.deepEqual(await page.locator('#tiles .tile:visible b').allTextContents(),['Sticky piston']);
 await search.clear();
 if(process.env.BLOCKSHIRE_WORKSHOP_EVIDENCE)await page.locator('#buildDock').screenshot({path:path.join(process.env.BLOCKSHIRE_WORKSHOP_EVIDENCE,mobile?'redstone-blueprints-320.png':'redstone-blueprints-desktop.png')});
 await page.locator('#tiles').getByRole('button',{name:/^Redstone plans/}).click();
 const archive=page.locator('#dialog');
 await archive.getByRole('heading',{name:'Redstone plans',exact:true}).waitFor();
 A.equal(await archive.locator('h1 svg.blueprint-icon').count(),1);
 await page.evaluate(()=>{closeModal();gameHUD.open('build');changeTab('Redstone')});
 await page.locator('#tiles').getByRole('button',{name:/^Redstone wire,/}).click();
 A.equal(await page.evaluate(()=>mode),'redwire');
 if(mobile)await page.locator('#touchBuildIcon svg.blueprint-icon').waitFor({state:'attached'});
 await page.evaluate(()=>{
  closeModal();const b={type:'redbutton',id:S.seq++,x:5,z:5,realm:R(),hp:100,progress:1,rotation:0,level:1};S.buildings.push(b);selectBuilding(b.id);
 });
 const inspector=page.locator('#selection');
 A.equal(await inspector.locator('b svg.blueprint-icon').count(),1);
 const pulse=await page.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===selected.id);
  return redstoneSignalInfo(b).includes('Press button')&&pressRedButton(b.id)&&circuitSource(b);
 });
 A.equal(pulse,true);
 A.deepEqual(errors,[]);
});
