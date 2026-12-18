'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
test('Nether pools render on fresh terrain, stay out of spawn, and are respected by both route solvers',async()=>{
 const root=path.join(__dirname,'..'),shots=process.env.LAVA_SHOTS;
 const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',f=path.join(root,name);
  if(!/^[\w.-]+$/.test(name)||!types[path.extname(f)]||!fs.existsSync(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':types[path.extname(f)]});fs.createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
  for(const phone of [false,true]){
   const c=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:780},isMobile:phone,hasTouch:phone});
   await c.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());const page=await c.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto(url+'/?cpu=1&offline=1');
   await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
   await page.evaluate(()=>{speed=0;S.unlocks.push('Nether');const gate={id:S.seq++,type:'nether',realm:'Overworld',x:-4,z:3.5,rotation:0,hp:100,progress:.99,level:1};S.buildings.push(gate);finishBuilding(gate);realmUI()});
   const enter=page.locator('button[onclick="travel(\'Nether\')"]');if(phone)await enter.tap();else await enter.click();
   assert.equal(await page.evaluate(()=>R()),'Nether');
   const result=await page.evaluate(async()=>{
    const rule={buildings:new Set(Object.keys(specs)),roles:new Set(roles)};
    const fresh=S.netherPoolsVersion;playerStart();const startClear=!!player&&walkable(player.x,player.z)&&!wet(Math.round(player.x),Math.round(player.z));playerStop();
    const center=[13,-6],known=[[-24,-9],[30,3],[-36,27],[19,32]];
    const centers=[center,...known].map(([x,z])=>wet(x,z,'Nether')&&!wet(x,z,'End')&&netherPoolTile(x,z)===1);
    const spawnCells=[];for(let x=-8;x<=8;x++)for(let z=-7;z<=7;z++)if(netherPoolTile(x,z)===1)spawnCells.push([x,z]);
    const water=waterGeometry(),newVertices=water.length/9;
    S.netherPoolsVersion=0;const oldVertices=waterGeometry().length/9,legacyCenter=wet(...center);S.netherPoolsVersion=1;
    const blockedPool=!walkable(...center),land={x:8,z:-6},destination={x:18,z:-6};
    const direct=!segmentClear(land.x,land.z,destination.x,destination.z);
    const gen=fallbackLandSearch({from:land,to:destination,nav:navData()});let step=gen.next();while(!step.done)step=gen.next();const inline=step.value;
    const task=requestLandRoute(land,destination);
    for(let i=0;i<80&&!task.done;i++)await new Promise(r=>setTimeout(r,20));
    const thread=task.result,workerActive=!!routeWorker&&!routeWorkerBroken;
    const edges=path=>{let last=land;return path?.route?.every(p=>{let ok=segmentClear(last.x,last.z,p.x,p.z);last=p;return ok})};
    S.roads.push({x:center[0],z:center[1],realm:'Nether',type:'bridge'});navRevision++;
    const bridge=walkable(...center);S.roads.pop();navRevision++;
    const encoded=await BlockshireSaveCode.encode(S,rule),decoded=await BlockshireSaveCode.decode(encoded,rule);
    const transfer=JSON.parse(decoded.raw).netherPoolsVersion;
    const old=initial();delete old.netherPoolsVersion;old.realm='Nether';old.unlocks.push('Nether');old.workers[0].realm='Nether';Object.assign(old.workers[0],{x:center[0],z:center[1],name:'Dahlia'});old.buildings.push({x:center[0],z:center[1],id:902,type:'house',realm:'Nether',progress:1,hp:100,level:1});old.terrainEdits['Nether:13,-6']=.5;
    const cells=[...netherPoolRows.values()].reduce((n,m)=>n+[...m.values()].filter(v=>v===1).length,0);
    target=[center[0],-.15,center[1]];distance=13;az=.74;el=.73;terrainDirty=objectsDirty=true;renderer.update('terrain',terrainGeometry());renderer.update('water',waterGeometry());renderer.update('objects',worldObjects());renderer.render(.5);
    return {fresh,startClear,centers,spawnCells,blockedPool,legacyCenter,added:newVertices-oldVertices,cells,direct,inline:edges(inline)&&inline?.final,thread:edges(thread)&&thread?.final,workerActive,bridge,transfer,old};
   });
   console.log(JSON.stringify({...result,old:undefined}));
   assert.equal(result.fresh,1);assert.equal(result.startClear,true);assert.deepEqual(result.centers,[true,true,true,true,true]);assert.deepEqual(result.spawnCells,[]);
   assert.equal(result.blockedPool,true);assert.equal(result.legacyCenter,false);assert.equal(result.direct,true);
   assert.equal(result.inline,true);assert.equal(result.thread,true);assert.equal(result.workerActive,true);
   assert.equal(result.added,result.cells*6);assert.ok(result.cells>=60&&result.cells<150,result.cells);
   assert.equal(result.bridge,true);assert.equal(result.transfer,1);
   if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,(phone?'phone':'desktop')+'.png')})}
   // Begin the real Walk mode, then position the disposable walker at the natural dry rim.
   await page.evaluate(()=>{
    playerStart(); const x=10,z=-6;
    if(!player||!walkable(x,z))throw Error('Fixture rim is blocked');
    Object.assign(player,{x,z,y:playerHeight(x,z),vy:0});az=-Math.PI/2;playerViewTarget();
   });
   if(phone){
    // Feed the live joystick state to actual movement; mobile hit targets are not part of this regression.
    await page.evaluate(()=>{playerStick={x:0,y:-1};for(let i=0;i<120;i++)playerTick(1/60);playerStick={x:0,y:0}});
   }else{
    await page.keyboard.down('w');await page.waitForTimeout(800);await page.keyboard.up('w');
   }
   const walker=await page.evaluate(()=>({x:player.x,dry:!wet(Math.round(player.x),Math.round(player.z)),clear:walkable(player.x,player.z)}));
   assert.ok(walker.x>=10&&walker.x<11,JSON.stringify(walker));assert.equal(walker.dry&&walker.clear,true);
   await page.evaluate(()=>playerStop());
   await page.addInitScript(old=>localStorage.setItem('blockshire-save-v2',JSON.stringify(old)),result.old);
   await page.reload();await page.locator('#loading.hidden').waitFor({state:'attached'});
   const legacy=await page.evaluate(()=>({flag:S.netherPoolsVersion,wet:wet(13,-6),building:S.buildings.find(x=>x.id===902)?.type,height:ground(13,-6),worker:S.workers.find(w=>w.name==='Dahlia')?.name}));
   assert.deepEqual(legacy,{flag:0,wet:false,building:'house',height:.5,worker:'Dahlia'});
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});

test('Nether timber spans burn only after ten active seconds and never collapse under or strand a resident',async()=>{
 const root=path.join(__dirname,'..'),files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:html|js|css|svg)$/.test(n))),types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
 const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!files.has(name))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':types[name.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,name)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
  const page=await browser.newPage({viewport:{width:1200,height:800}}),errors=[];
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});await page.locator('#beginGuided').click();
  const start=await page.evaluate(()=>{
   speed=0;closeModal();S.realm='Nether';S.unlocks=['Overworld','Nether'];S.progression.chapter=2;S.owned.Nether=['0,0','0,1'];
   const build=(x,z,material='bridge',realm='Nether')=>({type:'bridge',x,z,material,realm});
   S.roads=[build(15,13,'cobblebridge'),build(-15,12,'quartzbridge'),build(0,13,'bridge','Overworld')];
   for(const x of [0,3])for(let z=8;z<=20;z++)if(wet(x,z))S.roads.push(build(x,z));
   for(let x=-7;x<=7;x++)for(let z=-2;z<=22;z++){S.cleared['Nether:'+x+','+z]=true;S.terrainEdits['Nether:'+x+','+z]=0;}
   S.workers=[Object.assign(newWorker(1),{realm:'Nether',x:0,z:18,carry:{stone:4},phase:'return',role:'Woodcutter',primaryRole:'Woodcutter'}),Object.assign(newWorker(2),{realm:'Nether',x:3,z:14,carry:{wood:3},phase:'return',role:'Builder',primaryRole:'Builder'})];
   navRevision++;terrainDirty=objectsDirty=true;
   const old=S.roads.every(r=>r.heatAge===undefined);
   netherBridgeTick(9.9);
   const passBefore=walkable(3,14),notBurnt=S.roads.every(r=>!r.burning);
   netherBridgeTick(.11);
   const count=S.roads.filter(r=>r.burning).length,blocked=!walkable(3,14),deck=withTimberDeck(()=>walkable(3,14)),other=S.roads.filter(r=>!netherTimberBridge(r)).every(r=>!r.burning);
   saveGame(true);return {old,passBefore,notBurnt,count,blocked,deck,other,warn:netherBuildWarning('bridge'),stone:netherBuildWarning('cobblebridge')};
  });
  assert.equal(start.old&&start.passBefore&&start.notBurnt&&start.blocked&&start.deck&&start.other,true);
  assert.ok(start.count>=8);assert.match(start.warn,/wood bridges catch fire/i);assert.equal(start.stone,'');
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
  const end=await page.evaluate(()=>{
   speed=0;closeModal();if(R()!=='Nether')throw Error('save lost active Nether');
   const w=S.workers[0],v=S.workers[1];const sameCargo=w.carry?.stone===4&&v.carry?.wood===3;
   const stranded=Object.assign(newWorker(9),{realm:'Nether',x:13,z:-6,hp:100,role:'Idle'});
   S.workers.push(stranded);
   const start=[w.z,v.z],position=[stranded.x,stranded.z],kept=S.roads.filter(r=>netherTimberBridge(r)&&r.burning).length;let maxStep=0,first=false;
   for(let i=0;i<360;i++){netherBridgeTick(.05);for(const a of [w,v,stranded]){const x=a.x,z=a.z;if(netherEvacuate(a,.05))first=true;maxStep=Math.max(maxStep,Math.hypot(a.x-x,a.z-z))}}
   const safe=[w,v].map(a=>netherWorkerSafe(a,netherBridgeProof)&&!wet(Math.round(a.x),Math.round(a.z)));
   const deferred=S.roads.filter(r=>netherTimberBridge(r)&&r.burning).length===kept&&stranded.x===position[0]&&stranded.z===position[1]&&stranded.hp===100&&$('netherFireNotice').textContent.includes('safe return');
   S.workers=S.workers.filter(q=>q!==stranded);
   netherBridgeTick(.05);
   return {sameCargo,start,maxStep,first,safe,deferred,left:S.roads.map(r=>[r.realm,r.material]),w:{cargo:w.carry,role:w.role,hp:w.hp},v:{cargo:v.carry,role:v.role,hp:v.hp},log:S.log};
  });
  assert.equal(end.sameCargo&&end.first&&end.deferred,true,JSON.stringify(end));
  assert.deepEqual(end.safe,[true,true],JSON.stringify(end));
  assert.ok(end.maxStep>0&&end.maxStep<=.13+1e-8,JSON.stringify(end));
  assert.deepEqual(end.left,[['Nether','cobblebridge'],['Nether','quartzbridge'],['Overworld','bridge']]);
  assert.deepEqual(end.w,{cargo:{stone:4},role:'Woodcutter',hp:100});
  assert.deepEqual(end.v,{cargo:{wood:3},role:'Builder',hp:100});
  assert.ok(end.log.some(msg=>msg.includes('everyone reached safe land')));
  const alternate=await page.evaluate(()=>{
   S.roads=S.roads.filter(r=>r.realm!=='Nether');
   for(const x of [0,6])for(let z=8;z<=21;z++)if(wet(x,z))S.roads.push({realm:'Nether',x,z,type:'bridge',material:x?'cobblebridge':'bridge'});
   S.workers=[Object.assign(newWorker(12),{realm:'Nether',x:0,z:20,role:'Woodcutter',primaryRole:'Woodcutter',carry:{wood:5}})];
   const w=S.workers[0];navRevision++;netherBridgeTick(10.01);
   const stayed=Array.from({length:65},()=>{netherBridgeTick(.05);return !netherEvacuate(w,.05)}).every(Boolean);
   return {stayed,position:[w.x,w.z],cargo:w.carry,woodRemoved:!S.roads.some(netherTimberBridge),stone:S.roads.some(r=>r.realm==='Nether'&&r.material==='cobblebridge')};
  });
  assert.deepEqual(alternate,{stayed:true,position:[0,20],cargo:{wood:5},woodRemoved:true,stone:true},'a proven alternate claimed crossing does not divert a worker');
  const split=await page.evaluate(()=>{
   const origin={id:S.seq++,type:'nether',realm:'Overworld',x:-4.5,z:2.5,rotation:0,hp:100,level:1,progress:1};
   S.buildings.push(origin);syncNetherPortalLinks();
   const landing=portalLand('Nether',origin);
   const depot={id:S.seq++,type:'storage',realm:'Nether',x:3.5,z:20.5,rotation:1,hp:100,level:1,progress:1};
   S.buildings.push(depot);navRevision++;
   const berth=depotFrontApproaches(depot).find(p=>!wet(Math.round(p.x),Math.round(p.z)));
   if(!landing||!berth)throw Error('Fixture needs real partner and depot approaches');
   S.roads=S.roads.filter(r=>r.realm!=='Nether');
   for(let z=8;z<=21;z++)if(wet(0,z))S.roads.push({realm:'Nether',x:0,z,type:'bridge',material:'bridge'});
   S.workers=[
    Object.assign(newWorker(1),{realm:'Nether',...landing,role:'Idle'}),
    Object.assign(newWorker(2),{realm:'Nether',...berth,role:'Idle',carry:{quartz:3}})
   ];
   navRevision++;
   netherBridgeTick(10.01);
   const homes=netherBridgeProof.homes;
   const points=S.workers.map(w=>[w.x,w.z]);
   const depots=homes.some(p=>dist2(p,berth)<1),portals=homes.some(p=>dist2(p,landing)<.1);
   const safe=netherBridgeProof.safe.has(Math.round(berth.x)+','+Math.round(berth.z));
   const moved=Array.from({length:66},()=>{netherBridgeTick(.05);return S.workers.some(w=>netherEvacuate(w,.05))}).some(Boolean);
   return {depots,portals,safe,moved,still:S.workers.map(w=>[w.x,w.z]),points,cargo:S.workers[1].carry,woodRemoved:!S.roads.some(netherTimberBridge),noPhantomCamp:campObstacles().length===0,rails:!!document.querySelector('#backHomeRealm')};
  });
  assert.ok(split.depots&&split.portals&&split.safe&&split.woodRemoved&&split.noPhantomCamp&&split.rails,JSON.stringify(split));
  assert.equal(split.moved,false,'each claimed bank has an independently safe real anchor');
  assert.deepEqual(split.still,split.points);assert.deepEqual(split.cargo,{quartz:3});

  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
