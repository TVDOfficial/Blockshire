'use strict';
const {test,before,after}=require('node:test'), A=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), {chromium}=require('playwright');
const app=path.resolve(__dirname,'..'), save0=require('./fixtures/town-hall-supplies.json');
const MIME={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html',m=MIME[f.split('.').at(-1)];
  if(!m||!/^[\w.-]+$/.test(f))return res.writeHead(404).end();
  try{const b=fs.readFileSync(path.join(app,f));res.writeHead(200,{'Content-Type':m,'Cache-Control':'no-store'}).end(b)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function open(t,isMobile,rotation){
 const context=await browser.newContext({viewport:isMobile?{width:844,height:390}:{width:1280,height:800},isMobile,hasTouch:isMobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>context.close());
 const b={id:90,type:'grinder',realm:'Overworld',x:6.5,z:-9.5,rotation,progress:1,hp:100,level:1,grindTime:3};
 const save=structuredClone(save0);
 save.seq=92;save.incoming=null;save.events=[];save.governance.preset='manual';save.offlineEligible=false;save.owned.Overworld=['0,0','0,-1','1,0','1,-1'];
 save.buildings=save.buildings.filter(v=>Math.hypot(v.x-b.x,v.z-b.z)>5);
 save.buildings.push(b,{id:91,type:'lever',realm:'Overworld',x:b.x+2.5,z:b.z,rotation:0,progress:1,hp:100,level:1,on:false});
 await context.addInitScript(data=>{
  const k='blockshire-save-v2';
  if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(data));
  localStorage.setItem(k+'-graphics','{"preset":"Low"}');
  localStorage.setItem(k+'-background','off');
 },save);
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1');
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:45000});
 await p.evaluate(()=>{speed=0;closeModal();S.autoSkipNight=false;S.time=13});
 return {p,errors};
}
test('grounded, uninterrupted decorative stairs conform to flat, stepped and cross-sloped yards at all rotations',async t=>{
 const {p,errors}=await open(t,false,0);
 const cases=await p.evaluate(()=>{
  const b=buildings().find(q=>q.id===90),r0=b.rotation;
  const out=[];
  function topTriangle(data,test,topLimit,bottom){
   let best=-Infinity;
   for(let j=0;j<data.length;j+=27){
    if(data[j+4]<.98||data[j+1]>topLimit||data[j+1]<bottom)continue;
    const a=[data[j],data[j+2]],c=[data[j+9],data[j+11]],d=[data[j+18],data[j+20]];
    const cross=(P,Q)=>((Q[0]-P[0])*(test.z-P[1])-(Q[1]-P[1])*(test.x-P[0]));
    const e=[cross(a,c),cross(c,d),cross(d,a)];
    if(e.every(n=>n>=-1e-6)||e.every(n=>n<=1e-6))best=Math.max(best,data[j+1]);
   }
   return best;
  }
  for(let r=0;r<4;r++)for(const slope of ['flat','terrace','higher','cross']){
   b.rotation=r;
   S.terrainEdits={};navRevision++;
   const local=(u,z)=>grinderEntryPoint(b,u,z);
   for(let u of [-1.51,-.51,.51,1.51])for(let d of [-2.51,-1.51,-.51,.51,1.51,2.51]){
    const q=local(u,d);
    const Y=slope==='flat'?.5:slope==='terrace'?(d>1?0:.5):slope==='higher'?(d>1?-.5:.5):d>1?(u<0?0:.5):.5;
    S.terrainEdits['Overworld:'+Math.round(q.x)+','+Math.round(q.z)]=Y;
   }
   const near=local(0,1.79),outside=local(-.28,2.76);
   const old=JSON.stringify(b),before=[walkable(near.x,near.z),walkable(outside.x,outside.z)];
   const gy=foundationHeight(b.x,b.z,4),rows=grinderEntrySteps(b,gy),mesh=batches(()=>modelBuilding(b));
   const after=[walkable(near.x,near.z),walkable(outside.x,outside.z)],repeated=batches(()=>modelBuilding(b));
   let maxX=0,maxZ=0,top=0;
   for(let i=0;i<mesh.length;i+=9){maxX=Math.max(maxX,Math.abs(mesh[i]-b.x));maxZ=Math.max(maxZ,Math.abs(mesh[i+2]-b.z));top=Math.max(top,mesh[i+1]-gy)}
   const visibles=rows.slice(0,-1).map(q=>{
    const d=(q.lo+q.hi)*.5,point=local(-.29,d);
    const stone=topTriangle(mesh,point,gy+.514,gy-2);
    const native=grinderEntryGround(b,-.29,d);
    return native>=q.top-.006||Math.abs(stone-q.top)<.017;
   });
   // Catch even a 1 mm layer of leftover foundation across the front of the stair cavity.
   const fore=local(0,1),sx=fore.x-b.x,cz=fore.z-b.z;
   let blockedLip=false;
   for(let i=0;i<mesh.length;i+=27){
    if(mesh[i+3]*sx+mesh[i+5]*cz<.98)continue;
    const n=[0,9,18].map(j=>{const x=mesh[i+j]-b.x,z=mesh[i+j+2]-b.z;return {u:x*cz-z*sx,d:x*sx+z*cz,y:mesh[i+j+1]}});
    if(n.every(v=>v.d>1.984&&v.d<2.00002)&&Math.abs(n.reduce((q,v)=>q+v.u,0)/3)<.49&&Math.max(...n.map(v=>v.y))>rows[0].top+.026&&Math.min(...n.map(v=>v.y))<gy+.13)blockedLip=true;
   }
   out.push({r,slope,rows:rows.map(q=>({lo:q.lo,hi:q.hi,y:q.top,bed:q.bed})),ground:grinderEntryGround(b,-.29,1.967),gy,visibles,maxX,maxZ,top,blockedLip,
       unchanged:old===JSON.stringify(b)&&JSON.stringify(before)===JSON.stringify(after),inside:after[0],verts:mesh.length/9,det:repeated.length===mesh.length&&mesh.every((v,i)=>v===repeated[i])});
  }
  b.rotation=r0;return out;
 });
 for(const v of cases){
  const name=v.slope+' rotation '+v.r;
  A.ok(v.unchanged&&v.det&&!v.inside,name);
  A.ok(v.maxX<=2.00001&&v.maxZ<=2.00001&&v.top<4.8,name);
  A.ok(v.verts<=10500,'bounded render mesh '+name);
  A.ok(v.rows.length>=3&&v.rows.length<=8,name);
  A.ok(v.rows.every((row,i)=>!i||row.y>v.rows[i-1].y&&Math.abs(v.rows[i-1].lo-row.hi)<1e-5),name);
  A.ok(Math.abs(v.rows[0].y-v.ground)<=.075,name+' first nosing reaches nearby dry grass');
  A.ok(!v.blockedLip,name+' the foundation lip cannot cover the lower steps');
  A.ok(v.visibles.every(Boolean),name+' no foundation crosses the visible step tops '+JSON.stringify(v.visibles));
 }
 A.deepEqual(errors,[]);
});
test('existing completed grinder is still selectable by touch and caches both its real redstone states',async t=>{
 const {p,errors}=await open(t,true,2);
 await p.evaluate(()=>{
  const b=buildings().find(q=>q.id===90);
  target=[b.x,foundationHeight(b.x,b.z,4)+1.6,b.z];distance=13;az=2.77;el=.59;renderUI();window.gameHUD?.hidePanels();
 });
 const point=await p.evaluate(()=>{
  const b=buildings().find(q=>q.id===90),rect=canvas.getBoundingClientRect();
  for(const angle of [2.77,2.10,1.39,.62,-.55,-1.57,-2.31])for(const height of [3.6,2.5,1.4]){
   az=angle;
   const v=projectionOverlay(rect.width,rect.height)([b.x,foundationHeight(b.x,b.z,4)+height,b.z]);
   const P={x:v[0]+rect.left,y:v[1]+rect.top},hit=pickWorld(P.x,P.y),onWorld=document.elementFromPoint(P.x,P.y)===canvas;
   if(hit?.id===b.id&&onWorld)return {...P,hit,onWorld};
  }
  return null;
 });
 A.ok(point,'No visible grinder face in the old save');A.equal(point.hit?.id,90);A.ok(point.onWorld);
 await p.touchscreen.tap(point.x,point.y);
 await p.waitForFunction(()=>selected?.kind==='building'&&selected.id===90);
 const caches=await p.evaluate(()=>{
  const b=buildings().find(q=>q.id===90),targetColor=color('#ffb74b');
  const render=()=>{
   const mesh=batches(()=>cachedBuilding(b));
   const lit=mesh.some((n,i)=>i%9===6&&[0,1,2].every(k=>Math.abs(mesh[i+k]-targetColor[k])<1e-5));
   return {lit,powered:isPowered(b),signature:buildingMeshCache.get(b.id)?.key,keys:Object.keys(b).sort()};
  };
  const off=render();toggleLever(91);const on=render();
  saveGame(true);
  return {off,on};
 });
 A.equal(caches.off.powered,false);A.equal(caches.off.lit,false);
 A.equal(caches.on.powered,true);A.equal(caches.on.lit,true);
 A.notEqual(caches.off.signature,caches.on.signature);A.deepEqual(caches.off.keys,caches.on.keys);
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached',timeout:45000});await p.evaluate(()=>{speed=0;closeModal()});
 const loaded=await p.evaluate(()=>{const b=buildings().find(q=>q.id===90);return {objectKeys:Object.keys(b).sort(),version:S.version,complete:complete(b),powered:isPowered(b),rotation:b.rotation}});
 A.deepEqual(loaded,{objectKeys:caches.on.keys,version:2,complete:true,powered:true,rotation:2});
 A.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Production builds a cottage-door Mob grinder without expanding legacy grinders on '+(mobile?'touch':'desktop'),{timeout:85000},async t=>{
 const {p,errors}=await open(t,mobile,0);
 const setup=await p.evaluate(()=>{
  speed=0;S.progression.chapter=3;redstoneStory().plans=true;
  S.owned.Overworld=['0,0','-1,0','1,0','0,-1','-1,-1','1,-1','0,1','-1,1','1,1'];worldBounds();
  Object.assign(S.r,{wood:200,stone:200,ore:100,redstone:100,gold:500});
  const old=S.buildings.find(b=>b.id===90),oldLever=S.buildings.find(b=>b.id===91);oldLever.on=true;
  const forge={id:S.seq++,type:'forge',realm:R(),x:-10.5,z:5.5,hp:100,progress:1,level:1};
  const workshop={id:S.seq++,type:'redstoneworkshop',realm:R(),x:-8,z:-5,hp:100,progress:1,level:1};
  S.buildings.push(forge,workshop);
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:200+i,realm:R(),ageStage:'adult',hp:100});
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  for(let x=-18;x<=20;x++)for(let z=-10;z<=20;z++)S.terrainEdits[R()+':'+x+','+z]=0;
  navRevision++;renderUI();
  const candidates=[];for(let x=-13.5;x<=15;x++)for(let z=-5.5;z<=7;z++)candidates.push({x,z});
  const dest=candidates.find(({x,z})=>!canBuild('grinder',x,z,null,null,0)&&!canBuild('lever',x+3.5,z,null,null,0));
  if(!dest)throw Error('Fixture cannot place new grinder: '+techLocked('grinder'));
  return {dest,oldSize:structureSize(old),legacyPower:isPowered(old)}
 });
 A.equal(setup.oldSize,4);A.equal(setup.legacyPower,true);
 const click=element=>mobile?element.tap():element.click();
 await click(p.locator('#mobileNav [data-mobile-tab="build"]'));
 await click(p.getByRole('button',{name:'Redstone',exact:true}));
 A.equal(await p.locator('#tiles').getByRole('button',{name:/^Mob grinder/}).count(),0);
 await click(p.getByRole('button',{name:'Production',exact:true}));
 await click(p.locator('#tiles').getByRole('button',{name:/^Mob grinder/}));
 await p.evaluate(({dest})=>{
  const {x,z}=dest;hover={x,z,rawX:x,rawZ:z};target=[x,ground(Math.round(x),Math.round(z)),z];distance=20;az=.33;el=.98;
  overlayKey='';touchBuildStatusKey='';drawPlacementOverlay();renderTouchPlacement();
 },setup);
 if(mobile)await p.locator('#touchBuildConfirm').tap();
 else{
  const hit=await p.evaluate(()=>{
   const b=canvas.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
   return {x,y,target:document.elementFromPoint(x,y)?.id,at:placementPoint(mode,rayGround(x,y))}
  });
  A.equal(hit.target,'view');A.deepEqual(hit.at,setup.dest);await p.mouse.click(hit.x,hit.y)
 }
 const built=await p.evaluate(({dest})=>{
  const old=S.buildings.find(b=>b.id===90),b=S.buildings.find(q=>q.type==='grinder'&&q.id!==90&&q.x===dest.x&&q.z===dest.z);
  if(!b)throw Error('Grinder was not placed: '+$('toast').textContent);
  const stage=b.progress,variant=b.grinderDesign,realSize=structureSize(b);
  finishBuilding(b);
  const bounds=(mesh,shade=null)=>{
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],colorValue=shade&&color(shade);
   for(let i=0;i<mesh.length;i+=9){
    if(colorValue&&colorValue.some((v,j)=>Math.abs(mesh[i+6+j]-v)>.0002))continue;
    for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],mesh[i+j]);hi[j]=Math.max(hi[j],mesh[i+j])}
   }
   return hi.map((v,i)=>v-lo[i]);
  };
  const mesh=batches(()=>modelBuilding(b)),oldMesh=batches(()=>modelBuilding(old));
  const dimensions=bounds(mesh),legacy=bounds(oldMesh),door=bounds(mesh,'#30342c');
  const cottage=bounds(batches(()=>house(0,0,3.7,3.7,2.7)),'#5a3927');
  const newSideBlocked=canBuild('wall',b.x+2.5,b.z,null,null,0);
  const lever={id:S.seq++,type:'lever',realm:R(),x:b.x+3.5,z:b.z,hp:100,progress:1,level:1,on:true};
  S.buildings.push(lever);navRevision++;
  const powered=isPowered(b),both=isPowered(b)&&isPowered(old);
  lever.x=b.x+2.5;
  const insideNotEdge=!isPowered(b)&&isPowered(old);
  return {stage,variant,realSize,dimensions,legacy,door,cottage,newSideBlocked,powered,both,insideNotEdge};
 },setup);
 A.equal(built.stage,0);A.equal(built.variant,2);A.equal(built.realSize,6);
 A.ok(built.dimensions[0]>5.85&&built.dimensions[0]<6.10,JSON.stringify(built));
 A.ok(built.dimensions[1]>8.2&&built.legacy[1]<5.2,JSON.stringify(built));
 A.ok(Math.abs(built.door[0]-built.cottage[0])<.015&&Math.abs(built.door[1]-built.cottage[1])<.018,JSON.stringify(built));
 A.equal(built.newSideBlocked,'Space occupied');A.ok(built.powered&&built.both&&built.insideNotEdge,JSON.stringify(built));A.deepEqual(errors,[]);
});
