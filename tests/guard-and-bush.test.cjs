'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');

test('defenders use local feet support; bushes reroute walkers without blocking jobs',{timeout:60000},async()=>{
 const root=path.resolve(__dirname,'..');
 const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
 const server=createServer((req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(f!=='pathfinding.worker.js'&&!/^[\w-]+\.(html|js|css|svg|webp)$/.test(f))return res.writeHead(404).end();
  try{const body=readFileSync(path.join(root,f));res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)],'Cache-Control':'no-store'}).end(body)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
  for(const threaded of [true,false]){
   const context=await browser.newContext(threaded?{viewport:{width:1000,height:700}}:{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   try{
    await context.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===origin&&(threaded||u.pathname!=='/pathfinding.worker.js')?r.continue():r.abort()});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#loading.hidden'));
    const setup=await page.evaluate(()=>{
     speed=0;closeModal();
     S=initial();
     const berry={id:'test-berry',x:4,z:-5,type:'food'};
     nodes.Overworld=[berry];navRevision++;
     const start={x:1,z:-5},goal={x:6,z:-5};
     const walker=Object.assign(newWorker(3),start);
     Object.assign(S.workers[0],start);
     const stand=gatheringApproaches(walker,berry).find(p=>segmentClear(start.x,start.z,p.x,p.z));
     window.bushFixture={berry,start,goal,walker,stand};
     return {canEnter:walkable(berry.x,berry.z),direct:segmentClear(start.x,start.z,goal.x,goal.z),stand};
    });
    assert.equal(setup.canEnter,false);
    assert.equal(setup.direct,false);
    assert.ok(setup.stand);
    await page.waitForFunction(()=>{
     const {walker,goal}=window.bushFixture;
     const moved=walk(walker,goal,.08);
     if(!walkable(walker.x,walker.z))throw Error('walk entered the bush');
     return moved&&dist2(walker,goal)<.22
    },null,{polling:16,timeout:10000});
    assert.equal(await page.evaluate(()=>routeWorkerBroken),!threaded);
    // The real explicit harvest action and job loop must still gather the bush.
    assert.equal(await page.evaluate(()=>harvestOrder(window.bushFixture.berry.id)),true);
    await page.waitForFunction(()=>{
     const w=S.workers[0]; S.elapsed+=.05;
     workerTick(w,.09);
     if(!walkable(w.x,w.z))throw Error('harvester entered the live bush');
     return !!w.carry?.food
    },null,{polling:16,timeout:10000});
    // Restore the berry to verify bulk clearing uses a side approach as well.
    assert.equal(await page.evaluate(()=>{
     const {berry,start}=window.bushFixture;
     S=initial();Object.assign(S.workers[0],start);
     nodes.Overworld=[berry];navRevision++;
     return startVillageClear(S.workers[0].id)
    }),true);
    await page.waitForFunction(()=>{
     const w=S.workers[0]; S.elapsed+=.12;
     villageClearTick(w,.12);
     if(!walkable(w.x,w.z))throw Error('clear worker entered the live bush');
     return !!w.clearOrder?.cleared&&!!w.carry?.food
    },null,{polling:16,timeout:10000});
    const supports=await page.evaluate(()=>{
     S.terrainEdits={'Overworld:6,-6':2.5,'Overworld:5,-2':.5};
     S.owned.Overworld=['0,0','0,1'];
     S.roads=[{x:4,z:-2,type:'road',realm:'Overworld',rotation:0},{x:5,z:-2,type:'road',realm:'Overworld',rotation:0}];
     for(let z=7;z<=21;z++)S.roads.push({x:1,z,type:'bridge',rotation:0,realm:'Overworld'});
     navRevision++;
     const probe=(role,x,z,expected)=>{
      const w=Object.assign(newWorker(17),{x,z,role,equip:true,angle:Math.PI/2});
      poseCache.clear();const geo=batches(()=>actor(w,0));
      let boot=Infinity; for(let i=1;i<geo.length;i+=9)boot=Math.min(boot,geo[i]);
      return {expected,anchor:poseCache.get('worker'+w.id).y,boot};
     };
     const bz=S.roads.find(p=>p.type==='bridge'&&wet(p.x,p.z)).z;
     return [
      probe('Guard',5.23,-6,.025),probe('Archer',5.23,-6,.025),
      probe('Guard',4.23,-2,roadStepHeight(4.23,-2)),
      probe('Guard',1,bz,bridgeDeckHeight(1,bz)),
      probe('Guard',5,-2,.525)
     ];
    });
    assert.ok(supports[2].expected>.1,'fixture must build an actual stair');
    assert.ok(supports[3].expected>-.5,'fixture must have a bridge deck above water');
    for(const row of supports){
     assert.ok(Math.abs(row.expected-row.anchor)<.001,JSON.stringify(row));
     assert.ok(Math.abs(row.expected+.015-row.boot)<.002,JSON.stringify(row));
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
