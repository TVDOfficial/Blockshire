'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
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
   let outside=0,block=0;
   for(let i=0;i<mesh.length;i+=9){
    const x=mesh[i]-b.x,z=mesh[i+2]-b.z,y=mesh[i+1]-gy;
    const lateral=x*Math.cos(yaw)-z*Math.sin(yaw),forward=x*Math.sin(yaw)+z*Math.cos(yaw);
    if(Math.abs(lateral)>2.0001||Math.abs(forward)>2.0001)outside++;
    if(Math.abs(lateral)<.78&&forward>.80&&y>.25&&y<1.65)block++;
   }
   samples.push({level,turn,verts:mesh.length/9,untouched:JSON.stringify(b)===before,anchor:[anchor.x-b.x,anchor.z-b.z],outside,block});
  }
  Object.assign(b,{rotation:0,level:1});S.buildings=[b,big];S.time=13;selected=null;
  target=[2,.55,2.4];az=.39;el=.46;distance=12.5;objectsDirty=true;lastDynamic=0;
  return {samples,warehouse:batches(()=>modelBuilding(big)).length/9};
 });
 for(const result of check.samples){
  assert.equal(result.outside,0,JSON.stringify(result));
  assert.equal(result.block,0,JSON.stringify(result));
  assert(result.untouched && result.verts < 2400,JSON.stringify(result));
  assert(Math.abs(Math.hypot(...result.anchor)-2.68)<1e-8);
 }
 assert(check.samples[8].verts>check.samples[4].verts && check.samples[4].verts>check.samples[0].verts);
 assert.notEqual(check.warehouse,check.samples[0].verts);
 await p.waitForTimeout(550);
 await shot(p,'storage-depot-level-1-next-to-warehouse');
 await p.evaluate(()=>{const b=S.buildings[0];b.level=3;objectsDirty=true;lastDynamic=0;});
 await p.waitForTimeout(450);
 await shot(p,'storage-depot-level-3');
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
