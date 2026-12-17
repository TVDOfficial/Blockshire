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
   await page.evaluate(()=>{speed=0;S.unlocks.push('Nether');realmUI()});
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
