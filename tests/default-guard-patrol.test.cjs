'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');

test('default patrol covers off-road sectors while authored waypoints and rally retain priority',{timeout:105000},async()=>{
 const root=process.env.BLOCKSHIRE_DIR||path.resolve(__dirname,'..');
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
    const fixture=await page.evaluate(()=>{
     speed=0;closeModal();
     S=initial();S.elapsed=10;S.time=12;S.events=[];nodes.Overworld=[];
     S.owned.Overworld=['0,0','-1,0','1,0'];
     S.buildings=[{id:923,type:'barracks',x:7,z:4,realm:'Overworld',hp:100,progress:1,level:1,rotation:0}];
     for(let x=-15;x<=20;x++)for(let z=-8;z<=8;z++)S.terrainEdits['Overworld:'+x+','+z]=0;
     S.roads=Array.from({length:16},(_,i)=>({x:i-4,z:-4,type:'road',realm:'Overworld',rotation:0}));
     const guard=Object.assign(newWorker(3),{id:3,x:7.77,z:-3.99,role:'Guard',phase:'seek',workplaceId:923,equip:true});
     S.workers=[guard];S.patrol=[];navRevision++;
     const points=defaultDefencePatrol(guard);
     window.patrolFixture={guard,points,visited:new Set,worst:0};
     return {points,owned:points.every(p=>own(p.x,p.z)&&guardPatrolSafe(p)),post:guardPost(guard)?.id};
    });
    assert.equal(fixture.post,923);
    assert.ok(fixture.owned);
    assert.ok(fixture.points.length>=4,JSON.stringify(fixture));
    assert.ok(fixture.points.some(p=>p.z===-4),JSON.stringify(fixture));
    if(process.env.BLOCKSHIRE_EXPECT_OLD_GUARD){
     assert.ok(fixture.points.every(p=>p.z===-4),JSON.stringify(fixture));continue;
    }
    assert.ok(fixture.points.filter(p=>Math.abs(p.z+4)>1.2).length>=2,JSON.stringify(fixture));
    await page.waitForFunction(()=>{
     const f=window.patrolFixture,w=f.guard;
     for(let i=0;i<6;i++){
      const prev={x:w.x,z:w.z};S.elapsed+=1/30;workerTick(w,1/30);
      f.worst=Math.max(f.worst,dist2(prev,w));
      f.points.forEach((p,i)=>{if(Math.abs(p.z+4)>1.2&&dist2(w,p)<.3)f.visited.add(i)});
     }
     return f.visited.size>=2;
    },null,{polling:12,timeout:32000}).catch(async e=>{throw Error(e+' '+JSON.stringify(await page.evaluate(()=>{const {guard,points,visited,worst}=window.patrolFixture;return {guard,points,visited:[...visited],worst,routeWorkerBroken}})))});
    assert.ok(await page.evaluate(()=>window.patrolFixture.worst<.5),'Guard must walk rather than teleport.');
    assert.equal(await page.evaluate(()=>routeWorkerBroken),!threaded);
    const custom=[{x:5,z:-6,realm:'Overworld'},{x:9,z:-6,realm:'Overworld'}];
    await page.evaluate(custom=>{ const w=window.patrolFixture.guard;
     S.patrol=custom;w.patrol=0;delete w.guardProgress;clearWorkerRoute(w);
    },custom);
    await page.waitForFunction(()=>{
     const w=window.patrolFixture.guard;for(let i=0;i<6;i++){S.elapsed+=1/30;workerTick(w,1/30)}
     const at=S.patrol.findIndex(p=>dist2(w,p)<.3);
     if(at>=0)(window.customVisited??=new Set).add(at);
     return window.customVisited?.size===2;
    },null,{polling:12,timeout:19000});
    await page.evaluate(()=>{
     militaryState().rally={x:2,z:-6,realm:'Overworld'};clearWorkerRoute(window.patrolFixture.guard);
    });
    await page.waitForFunction(()=>{
     const w=window.patrolFixture.guard;for(let i=0;i<6;i++){S.elapsed+=1/30;workerTick(w,1/30)}
     return w.waitReason==='Holding rally point'&&dist2(w,militaryState().rally)<.3;
    },null,{polling:12,timeout:19000});
    assert.deepEqual(await page.evaluate(()=>S.patrol),custom);
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
