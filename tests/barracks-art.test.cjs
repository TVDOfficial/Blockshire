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
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():process.env.BLOCKSHIRE_THREE_MODULE&&r.request().url().includes('three.module.js')?r.fulfill({path:process.env.BLOCKSHIRE_THREE_MODULE,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}}):r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript((mobile)=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics',JSON.stringify({preset:mobile?'Low':'HD'}))},mobile);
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

test('Barracks designs respect their actual footprint and centre aisle in all rotations',async t=>{
 const {p,errors}=await launch(t);
 const data=await p.evaluate(()=>{
  const b={id:923,type:'barracks',x:1,z:3,realm:'Overworld',hp:100,progress:1,level:1,rotation:0};
  const envelopes=[];
  for(const level of [1,2,3])for(const rotation of [0,1,2,3]){
   Object.assign(b,{level,rotation});
   const a=rotation*Math.PI/2,gy=foundationHeight(b.x,b.z,specs[b.type].size),before=JSON.stringify(b);
   const mesh=batches(()=>modelBuilding(b)),door=buildingEntrance(b,.8);
   let blocked=0,out=0;
   for(let i=0;i<mesh.length;i+=9){
    const x=mesh[i]-b.x,z=mesh[i+2]-b.z,y=mesh[i+1]-gy;
    const side=x*Math.cos(a)-z*Math.sin(a),front=x*Math.sin(a)+z*Math.cos(a);
    if(Math.abs(side)>2.5001||Math.abs(front)>2.5001)out++;
    if(Math.abs(side)<.70&&front>.65&&y>.25&&y<1.65)blocked++;
   }
   envelopes.push({level,rotation,out,blocked,stable:before===JSON.stringify(b),dist:dist2(b,door),verts:mesh.length/9});
  }
  const progress=[.14,.39,.63,.85,1].map(value=>batches(()=>modelBuilding({...b,level:1,rotation:0,progress:value})).length/9);
  S.buildings=[{...b,level:1,rotation:0},{...b,id:924,x:7,level:3,rotation:0}];
  window.skipGuidedGame();S.time=13;selected=null;S.cleared??={};for(const n of makeNodes(R()))if(n.x>-4&&n.x<12&&n.z>-1&&n.z<12)S.cleared[n.id]=true;sceneryDirty=true;
  target=[4,1,3];az=.33;el=.50;distance=15;objectsDirty=true;lastDynamic=0;
  return {envelopes,progress,slots:[1,2,3].map(l=>jobSlots(b,l,'Guard'))};
 });
 for(const q of data.envelopes){
  assert.equal(q.out,0,JSON.stringify(q));assert.equal(q.blocked,0,JSON.stringify(q));
  assert(q.stable&&q.verts<=3000);assert(Math.abs(q.dist-3.3)<1e-8);
 }
 assert(data.envelopes[8].verts>data.envelopes[4].verts && data.envelopes[4].verts>data.envelopes[0].verts);
 assert(new Set(data.progress).size>=4,JSON.stringify(data.progress));
 assert.deepEqual(data.slots,[2,3,4]);
 await p.waitForTimeout(600);await shot(p,'barracks-desktop-levels-1-and-3');
 await p.evaluate(()=>{S.buildings[0].progress=.64;objectsDirty=true;lastDynamic=0;});
 await p.waitForTimeout(550);await shot(p,'barracks-desktop-under-construction');
 assert.deepEqual(errors,[]);
});

test('The real mobile placement ghost uses the finished Barracks silhouette',async t=>{
 const {p,errors}=await launch(t,true);
 const verts=await p.evaluate(()=>{
  devOptions.unlocks=true;S.r.wood=100;S.r.stone=100;
  const spots=[];
  for(let x=-8;x<=8;x++)for(let z=-8;z<=8;z++)if(!canBuild('barracks',x,z))spots.push({x,z});
  const q=spots.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
  if(!q)return 0;
  target=[q.x,1,q.z];az=.23;el=.54;distance=10;mode='barracks';rotation=0;hover={rawX:q.x,rawZ:q.z,...q};objectsDirty=true;lastDynamic=0;
  return placementGeometry(q.x,q.z).length/9;
 });
 assert(verts>1200&&verts<3000,'preview must use the detailed barracks');
 await p.waitForTimeout(500);await shot(p,'barracks-phone-placement');
 assert.deepEqual(errors,[]);
});
