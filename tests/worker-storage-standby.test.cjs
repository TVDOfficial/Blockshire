'use strict';

const {before,after,test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(__dirname,'..');
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!/^[a-z0-9.-]+\.(html|js|css|svg|webp)$/i.test(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']})
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t){
 const ctx=await browser.newContext({viewport:{width:1050,height:720},serviceWorkers:'block'});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin+'/?cpu=1',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:40000});
 await page.getByRole('button',{name:'Start guided game',exact:true}).click();
 await page.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.elapsed=15;S.buildings=[];S.events=[];S.roads=[];
  S.progression.tutorialStone=null;
  for(const node of makeNodes('Overworld'))permanentlyClear(node);
  S.discoveries=[];
  // A mine only stops when none of its materials has room.
  S.storageMaterialLimits={stone:8,ore:5,redstone:5};S.r.stone=8;S.r.ore=5;S.r.redstone=5;
  S.workers=[{...newWorker(),name:'Freya',x:7,z:6,role:'Fisher',primaryRole:'Fisher',backupRole:'Miner',backupSiteId:900,backupManual:true,workplaceId:null}];
  S.buildings=[{type:'mine',id:900,x:-4,z:3,realm:'Overworld',level:1,progress:1,hp:100,rotation:0}];
  navRevision++;objectsDirty=true
 });
 return {page,errors}
}

test('Blocked Fisher with a full Miner backup safely walks to town and resumes when space returns',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 const before=await page.evaluate(()=>{const w=S.workers[0];workerTick(w,.08);inspectWorker(w.id);return {role:w.role,why:w.waitReason,ready:professionReady(w,'Miner'),advice:workStorageAdvice.get(w)?.text,dist:dist2(w,townPosition())}});
 assert.deepEqual(before,{role:'Fisher',why:'Stone, ore and redstone storage full',ready:false,advice:'Raise the stone, ore and redstone limit in Set material limits.',dist:Math.hypot(7,6)});
 await page.locator('#selection').getByText('Stone, ore and redstone storage full',{exact:true}).waitFor();
 await page.locator('#selection').getByText('Raise the stone, ore and redstone limit in Set material limits.',{exact:true}).waitFor();
 await page.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.04;workerTick(w,.11);return dist2(w,townPosition())<5.8
 },{},{timeout:12000,polling:16});
 const parked=await page.evaluate(()=>{const w=S.workers[0];return {role:w.role,why:w.waitReason,valid:walkable(w.x,w.z),moved:w.walkDistance>1,cargo:w.carry}});
 assert.deepEqual(parked,{role:'Fisher',why:'Stone, ore and redstone storage full',valid:true,moved:true,cargo:null});
 await page.evaluate(()=>{S.storageMaterialLimits.stone=40;S.elapsed+=20});
 await page.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.05;workerTick(w,.11);
  return w.role==='Miner'&&w.backupActive===true&&!/storage full/.test(w.waitReason)
 },{},{timeout:10000,polling:16});
 assert.deepEqual(errors,[])
});

test('Physical capacity recommends new storage, and an obstructed centre never teleports the worker',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 const start=await page.evaluate(()=>{
  S.storageMaterialLimits={};for(const k of ['stone','ore','redstone'])S.r[k]=storageAutoCap(k);
  const w=S.workers[0];
  for(const [i,[x,z]] of WORK_STANDBY_OFFSETS.entries()){
   S.buildings.push({type:'house',id:920+i,x,z,realm:'Overworld',level:1,progress:1,hp:0})
  }
  navRevision++;workerTick(w,.1);inspectWorker(w.id);return [w.x,w.z,w.waitReason]
 });
 await page.locator('#selection').getByText('Build or upgrade storage to make room for stone, ore and redstone.',{exact:true}).waitFor();
 await page.evaluate(async()=>{
  for(let i=0;i<70;i++){const w=S.workers[0];S.elapsed+=.16;workerTick(w,.17);await new Promise(r=>setTimeout(r,2))}
 });
 assert.deepEqual(await page.evaluate(()=>{const w=S.workers[0];return [w.x,w.z,w.waitReason]}),start);
 assert.deepEqual(errors,[])
});

test('An existing carried load still goes to a reachable depot ahead of worker standby',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 const before=await page.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{x:3,z:4,carry:{stone:3},phase:'return'});
  clearWorkerRoute(w);return S.r.stone
 });
 await page.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.04;workerTick(w,.11);return w.carry===null
 },{},{timeout:12000,polling:16});
 const after=await page.evaluate(()=>({stock:S.r.stone,hasJobStandby:workStandby.has(S.workers[0])}));
 assert.deepEqual(after,{stock:before+3,hasJobStandby:false});
 assert.deepEqual(errors,[])
});

test('An assigned Fisher with no food room does not repeatedly walk back to the dock',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 const site=await page.evaluate(()=>{
  const w=S.workers[0];delete w.backupRole;delete w.backupSiteId;S.owned.Overworld.push('0,1');
  for(let x=-8;x<=8;x++)for(let z=4;z<=25;z++){
   if(!own(x,z))continue;
   const dock={type:'fishdock',id:901,x,z,realm:'Overworld',level:1,progress:1,hp:100,rotation:0},p=fishingSpot(dock);
   if(!p||!walkable(p.x,p.z))continue;
   S.buildings.push(dock);navRevision++;
   if(!walkable(p.x,p.z)){S.buildings.pop();navRevision++;continue}
   w.workplaceId=dock.id;S.storageMaterialLimits.food=0;S.r.food=0;
   return {path:p,initial:dist2(w,townPosition())}
  }
  return null
 });
 assert.ok(site);
 await page.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.04;workerTick(w,.11);
  return w.waitReason==='Food storage full'&&dist2(w,townPosition())<5.8
 },{},{timeout:12000,polling:16});
 const status=await page.evaluate(()=>{
  const w=S.workers[0],dock=assignedWorkplace(w);return [w.role,w.workplaceId,w.waitReason,w.fishStage,dock.fishStored??0,workStorageAdvice.get(w)?.text]
 });
 assert.deepEqual(status,['Fisher',901,'Food storage full','waiting',0,'Raise the food limit in Set material limits.']);
 assert.deepEqual(errors,[])
});
