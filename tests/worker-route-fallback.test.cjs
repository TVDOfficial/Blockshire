/* Local synthetic route regression, never a live or progressed save.
 * Install Playwright and a Chromium build; optional CHROMIUM_PATH.
 */
'use strict';
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');

test('a civilian walks the bridge and gate detour with or without a path worker',{timeout:90000},async()=>{
 const root=path.resolve(__dirname,'..');
 const server=createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const type={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!type||file!=='pathfinding.worker.js'&&!/^[-a-z0-9]+\.(html|js|css|svg|webp)$/i.test(file)){res.writeHead(404).end();return}
  try{const data=readFileSync(path.join(root,file));res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(data)}
  catch(e){res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
  for(const worker of [true,false]){
   const context=await browser.newContext({viewport:{width:900,height:720}});
   try{
    await context.route('**/*',r=>{
     const u=new URL(r.request().url());
     return u.origin===origin&&(worker||u.pathname!=='/pathfinding.worker.js')?r.continue():r.abort();
    });
    const page=await context.newPage();
    await page.goto(origin+'/?cpu',{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hidden'),null,{timeout:30000});
    const clear=await page.evaluate(()=>{
     speed=0;closeModal();
     const crossing=[];
     for(let z=5;z<=22;z++)if(wet(1,z))crossing.push(z);
     S.roads=[];
     for(let z=crossing[0]-1;z<=crossing.at(-1)+1;z++)S.roads.push({id:100+z,x:1,z,type:'bridge',material:'bridge',rotation:0,realm:'Overworld'});
     const gateZ=crossing.at(-1)+2;
     S.buildings=[{id:500,x:1,z:gateZ,type:'gate',realm:'Overworld',rotation:0,progress:1,hp:100,level:1}];
     S.owned.Overworld=['0,0','0,1'];
     navRevision++;
     const walker={id:601,x:-3,z:8,role:'Forager',realm:'Overworld',route:[]},target={x:3,z:gateZ+3};
     window.routeFixture={walker,target,gateZ,task:requestLandRoute(walker,target)};
     return segmentClear(walker.x,walker.z,target.x,target.z);
    });
    assert.equal(clear,false);
    if(!worker)await page.waitForFunction(()=>routeWorkerBroken,null,{timeout:10000});
    await page.waitForFunction(()=>window.routeFixture.task?.done,null,{timeout:15000});
    const result=await page.evaluate(()=>{
     const {task,target,gateZ}=window.routeFixture,route=task.result?.route||[];
     return {
      worker:!routeWorkerBroken,result:!!task.result?.final,
      bridge:route.some(q=>wet(Math.round(q.x),Math.round(q.z))&&bridgeAt(q.x,q.z)),
      gate:route.some(q=>q.x===1&&q.z===gateZ),end:Math.hypot((route.at(-1)?.x??0)-target.x,(route.at(-1)?.z??0)-target.z)
     };
    });
    assert.deepEqual(result,{worker,result:true,bridge:true,gate:true,end:0});
    await page.waitForFunction(()=>{
     const {walker,target}=window.routeFixture;
     walk(walker,target,.10);
     return Math.hypot(walker.x-target.x,walker.z-target.z)<.24
    },null,{polling:25,timeout:20000});
   }finally{await context.close()}
  }
 }finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve))
 }
});
