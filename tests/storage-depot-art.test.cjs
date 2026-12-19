'use strict';
const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg','cottage-models.webp']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(withFixtureUnlocks(name,await fs.readFile(path.join(root,name))))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking',...(process.env.BLOCKSHIRE_THREE_MODULE?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-gpu'])]});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():process.env.BLOCKSHIRE_THREE_MODULE&&r.request().url().includes('three.module.js')?r.fulfill({path:process.env.BLOCKSHIRE_THREE_MODULE,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}}):r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"HD"}')});
 await p.goto(origin+(process.env.BLOCKSHIRE_THREE_MODULE?'/?offline=1':'/?cpu=1&offline=1'),{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}
const evidence=process.env.BLOCKSHIRE_EVIDENCE;
async function shot(p,name){
 if(!evidence)return;
 await fs.mkdir(evidence,{recursive:true});
 await p.screenshot({path:path.join(evidence,name+'.png')})
}

test('Storage has a clear loading bay at every rotation and reads differently from Warehouse',async t=>{
 const {p,errors}=await launch(t);
 const check=await p.evaluate(()=>{
  const make=(type,id,x,level)=>({type,id,x,z:2,level,hp:100,progress:1,realm:'Overworld',rotation:0});
  const b=make('storage',93,0,1),big=make('warehouse',94,4.9,1);
  const samples=[];
  for(const level of [1,2,3])for(let turn=0;turn<4;turn++){
   Object.assign(b,{level,rotation:turn});
   const before=JSON.stringify(b),gy=foundationHeight(b.x,b.z,specs.storage.size);
   const mesh=batches(()=>modelBuilding(b));
   const anchor=buildingEntrance(b,.68),yaw=turn*Math.PI/2;
   let outside=0,block=0,catches=0,inward=[0,0],wrongFacing=0,height=0;
   for(let i=0;i<mesh.length;i+=9){
    const x=mesh[i]-b.x,z=mesh[i+2]-b.z,y=mesh[i+1]-gy;
    height=Math.max(height,y);
    const lateral=x*Math.cos(yaw)-z*Math.sin(yaw),forward=x*Math.sin(yaw)+z*Math.cos(yaw);
    if(Math.abs(lateral)>2.0001||Math.abs(forward)>2.0001)outside++;
    if((Math.abs(lateral)<.78&&forward>.80||Math.abs(lateral)<.80&&forward> -1.4)&&y>.25&&y<1.55)block++;
    if(color('#e6bc6d').every((n,j)=>Math.abs(n-mesh[i+6+j])<1e-5)){
     catches++;
     const nx=mesh[i+3],nz=mesh[i+5],nLateral=nx*Math.cos(yaw)-nz*Math.sin(yaw);
     if(Math.abs(lateral)<.882){
      if(Math.sign(lateral)*nLateral<-.999)inward[lateral<0?0:1]++;
      else if(Math.abs(nLateral)>.999)wrongFacing++;
     }
    }
   }
   samples.push({level,turn,catches,inward,wrongFacing,verts:mesh.length/9,untouched:JSON.stringify(b)===before,anchor:[anchor.x-b.x,anchor.z-b.z],outside,block,height});
  }
  Object.assign(b,{rotation:0,level:1});S.buildings=[b,big];S.time=13;selected=null;
  S.townPosition={x:-5,z:-5,rotation:0};for(const w of S.workers){w.x=-6;w.z=-6}
  target=[2,.55,2.4];az=.22;el=.35;distance=12.5;objectsDirty=true;lastDynamic=0;
  return {samples,warehouse:batches(()=>modelBuilding(big)).length/9};
 });
 for(const result of check.samples){
  assert.equal(result.outside,0,JSON.stringify(result));
  assert.equal(result.block,0,JSON.stringify(result));
  const chestCount=[2,4,8][result.level-1];
  assert.equal(result.catches/36,chestCount,'each chest has one brass catch');
  assert.equal(result.wrongFacing,0);
  assert.deepEqual(result.inward,[3*chestCount,3*chestCount],'outermost latch face on both sides points into the aisle');
  assert(result.untouched && result.verts < 2920,JSON.stringify(result));
  assert(Math.abs(Math.hypot(...result.anchor)-2.68)<1e-8);
 }
 assert(check.samples[8].verts>check.samples[4].verts && check.samples[4].verts>check.samples[0].verts);
 assert.notEqual(check.warehouse,check.samples[0].verts);
 assert.ok(check.samples[8].height-check.samples[4].height>.54);
 await p.waitForTimeout(550);
 await shot(p,'storage-depot-level-1-next-to-warehouse');
 if(evidence){
  for(const lv of [1,2,3]) {
   await p.evaluate(lv=>{const b=S.buildings[0];b.level=lv;target=[b.x,.90,b.z+.35];az=.08;el=.28;distance=7.1;objectsDirty=true;lastDynamic=0;},lv);
   await p.waitForTimeout(380);
   await shot(p,'storage-depot-level-'+lv);
  }
 }
 assert.deepEqual(errors,[]);
});

test('Storage placement preview uses the depot and remains readable on a phone',async t=>{
 const {p,errors}=await launch(t,true);
 const geom=await p.evaluate(()=>{
  devOptions.unlocks=true;S.r.wood=100;S.r.stone=100;
  const spots=[];
  for(let x=-8.5;x<=8.5;x++)for(let z=-8.5;z<=8.5;z++)if(!canBuild('storage',x,z))spots.push({x,z});
  const q=spots.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
  if(!q)return {valid:false,verts:0};
  target=[q.x,.55,q.z];az=.26;el=.46;distance=9;
  mode='storage';rotation=0;hover={rawX:q.x,rawZ:q.z,...q};objectsDirty=true;lastDynamic=0;
  return {valid:true,verts:placementGeometry(q.x,q.z).length/9}
 });
 assert(geom.valid && geom.verts>800&&geom.verts<2400, JSON.stringify(geom));
 await p.waitForTimeout(500);
 await shot(p,'storage-depot-placement-phone');
 assert.deepEqual(errors,[]);
});

test('An older depot save gains chests only as upgrades complete',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  const b={id:944,type:'storage',x:2,z:3,level:1,hp:100,progress:1,realm:R(),rotation:1};
  S.buildings.push(b);window.skipGuidedGame();navRevision++;saveGame(true);
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const result=await p.evaluate(()=>{
  speed=0;
  const b=S.buildings.find(b=>b.id===944);
  if(!b)throw Error('Older format depot did not load');
  const scan=()=>{
   const mesh=batches(()=>modelBuilding(b)),brass=color('#e6bc6d');let catchVerts=0;
   for(let i=0;i<mesh.length;i+=9)if(brass.every((n,j)=>Math.abs(n-mesh[i+6+j])<1e-5))catchVerts++;
   return [levelOf(b),catchVerts/36,storageBuildingCapacity(b),b.rotation,...STORAGE_BASICS.map(k=>basicStorageContribution(b,k))];
  };
  const stages=[scan()];Object.assign(S.r,{wood:200,stone:200,gold:200});devOptions.unlocks=true;
  for(const lv of [2,3]){
   if(!requestUpgrade(b.id)||b.upgrade.to!==lv)throw Error('Upgrade did not queue');
   b.upgrade.progress=.65;
   stages.push(scan());
   finishUpgrade(b);
   stages.push(scan());
  }
  return stages;
 });
 assert.deepEqual(result,[[1,2,750,1,150,150,150],[1,2,750,1,150,150,150],[2,4,1800,1,250,250,250],[2,4,1800,1,250,250,250],[3,8,3600,1,1000,1000,1000]]);
 assert.deepEqual(errors,[]);
});

test('Existing level-three depot saves receive more independent basic room without losing caps or stock',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  const b={id:947,type:'storage',x:2,z:3,level:3,hp:100,progress:1,realm:R(),rotation:1};
  S.buildings.push(b);S.storageMaterialLimits={wood:350,planks:24};Object.assign(S.r,{wood:388,stone:220,food:81,ore:12,gold:17});
  window.skipGuidedGame();navRevision++;saveGame(true);
 });
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const detail=await p.evaluate(()=>{
  speed=0;closeModal();
  const b=S.buildings.find(b=>b.id===947);
  const contribution=STORAGE_BASICS.map(k=>storageAutoCap(k)-storageAutoCap(k,undefined,b));
  selectBuilding(b.id);
  return {contribution,basicText:storageBasicBuildingDescription(b),stock:[S.r.wood,S.r.stone,S.r.food,S.r.ore,S.r.gold],custom:[storageMaterialCap('wood'),storageMaterialCap('planks')],underlying:storageBuildingCapacity(b),rotation:b.rotation};
 });
 assert.deepEqual(detail.contribution,[1000,1000,1000]);
 assert.deepEqual(detail.stock,[388,220,81,12,17]);
 assert.deepEqual(detail.custom,[350,24]);
 assert.equal(detail.underlying,3600);assert.equal(detail.rotation,1);
 assert.match(detail.basicText,/Wood \+1,000 · Stone \+1,000 · Food \+1,000/);
 assert.match(await p.locator('#selection').innerText(),/1,000/);
 assert.deepEqual(errors,[]);
});
