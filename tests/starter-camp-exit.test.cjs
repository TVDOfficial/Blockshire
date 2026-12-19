/* Replay the completed starter buildings and already-paid road queue from a
 * disposable normal-speed playthrough. Only the test clock is accelerated.
 * Install Playwright and Chromium; optionally set CHROMIUM_PATH.
 */
'use strict';
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {createServer}=require('node:http');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const {snapshot}=require('./fixtures/camp-road-pocket.json');

test('the starter camp aisle lets Rowan finish the three already-paid path tiles',{timeout:90000},async()=>{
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
   const context=await browser.newContext({viewport:{width:1100,height:760}});
   await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await context.addInitScript(raw=>{
    if(localStorage.getItem('blockshire-save-v2'))return;
    raw.offlineAt=Date.now();raw.offlineEligible=false;
    localStorage.setItem('blockshire-save-v2',JSON.stringify(raw));
   },snapshot);
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/?cpu',{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hidden'),null,{timeout:30000});
   const result=await page.evaluate(async()=>{
    speed=0;closeModal();
    const worker=S.workers[0], inventory={...S.r};
    const layout=()=>S.buildings.filter(b=>b.type!=='road').map(b=>[b.type,b.x,b.z,b.progress]);
    const original=layout();
    for(let n=0;n<420&&S.roads.length<3;n++){
     S.elapsed+=.12;
     builderTick(worker,.12);
     await new Promise(resolve=>setTimeout(resolve,5));
    }
    return {inventory,afterInventory:S.r,original,afterLayout:layout(),
     roadTiles:S.roads.map(r=>[r.type,r.x,r.z]),pending:S.buildings.filter(b=>b.type==='road').length,
     role:worker.role,usingWorker:!routeWorkerBroken};
   });
   assert.deepEqual(result.original,[['house',-3.5,-.5,1],['house',3.5,-.5,1],['farm',0,4,1]]);
   assert.deepEqual(result.afterLayout,result.original);
   assert.deepEqual(result.roadTiles.sort((a,b)=>a[1]-b[1]||a[2]-b[2]),[['road',3,2],['road',3,3],['road',3,4]]);
   assert.equal(result.pending,0);
   assert.equal(result.usingWorker,true);
   assert.equal(result.role,'Miner');
   assert.equal(result.inventory.wood,4);
   assert.deepEqual(result.afterInventory,result.inventory,'already-paid work must not spend twice or gift resources');
   assert.deepEqual(errors,[]);
 }finally{
   await browser?.close();
   await new Promise(resolve=>server.close(resolve));
 }
});
