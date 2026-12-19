'use strict';
// Production renderer and navigation check with a local disposable test save.
const {test}=require('node:test'),A=require('node:assert/strict'),{chromium}=require('playwright'),
      http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),shots=process.env.BLOCKSHIRE_OPEN_SHOP_SHOTS,gpu=process.env.BLOCKSHIRE_OPEN_SHOP_GPU;
const pose={
 sawmill:{role:'Sawyer',positions:[[0,.39],[-.72,.39],[.72,.39]],angle:Math.PI},
 forge:{role:'Smith',positions:[[0,.48],[-.91,.48],[.91,.48]],angle:Math.PI},
 market:{role:'Market Seller',positions:[[0,.12],[-1.13,.12],[1.13,.12]],angle:0},
};
test('sawmill, blacksmith and market open visually without changing navigation or building selection',{timeout:120000},async()=>{
 const mime={html:'text/html',svg:'image/svg+xml',webp:'image/webp',js:'application/javascript',css:'text/css'};
 const server=http.createServer((req,res)=>{
  const m=/^\/([\w.-]*)$/.exec(new URL(req.url,'http://localhost').pathname),file=m?.[1]||'index.html';
  if(!m||!mime[file.split('.').at(-1)])return res.writeHead(404).end();
  const f=path.join(root,file);if(!fs.existsSync(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]});fs.createReadStream(f).pipe(res);
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--disable-dev-shm-usage',...(gpu?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-gpu'])]});
  for(const quality of ['HD','Low']){
   const c=await browser.newContext({viewport:{width:1000,height:650},serviceWorkers:'block'}),p=await c.newPage(),errors=[];
   p.on('pageerror',error=>errors.push(error.message));
   await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await p.goto(origin+(gpu?'/?native=1&offline=1':'/?cpu=1&offline=1'),{waitUntil:'domcontentloaded'});
   await p.locator('#loading.hidden').waitFor({state:'attached'});
   await p.locator('#beginGuided').press('Enter');
   const expectedSizes={sawmill:3,forge:4,market:4};
   for(const [idx,type] of ['sawmill','forge','market'].entries()){
    const outcome=await p.evaluate(({idx,type,quality,pose})=>{
     speed=0;S.time=13;S.autoSkipNight=false;closeModal();window.gameHUD?.hidePanels();if(!document.getElementById('questGuide').hidden)window.toggleQuestTracker();
     window.setGraphicsPreset(quality);S.workers=S.workers.slice(0,1);
     const rot=idx===1?1:idx===2?3:0;
     S.buildings=S.buildings.filter(b=>b.id<900);
     let b=null;
     for(let x=-8;!b&&x<=8;x++)for(let z=-8;!b&&z<=8;z++){
      const stub={id:950+idx,type,x,z,rotation:rot,level:3,progress:1,hp:100,realm:R()};
      const d=buildingEntrance(stub),q=structureSize(stub)/2;
      if(dist2({x,z},townPosition())<4||!walkable(d.x,d.z)||footprintCells(x,z,q*2).some(t=>wet(t.x,t.z)))continue;
      b=stub;
     }
     if(!b)throw new Error('No fixture frontage for '+type);
     const e=buildingEntrance(b),before={entry:walkable(e.x,e.z),center:walkable(b.x,b.z)};
     S.buildings.push(b);navRevision++;
     const foot=foundationHeight(b.x,b.z,structureSize(b)),{angle,positions,role}=pose,theta=rot*Math.PI/2;
     const check=(stage,l,variant=rot)=>batches(()=>modelBuilding({...b,rotation:variant,level:l,progress:stage}));
     const mid=batches(()=>openShopModel({...b,level:1},6)),full=check(1,3),lv1=check(1,1),lv2=check(1,2),orig=check(1,3,0);
     const snapshot=JSON.stringify(b);
     const stable=batches(()=>cachedBuilding(b)),cached=batches(()=>cachedBuilding(b));
     const extent=(g)=>{
      let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<g.length;i+=9)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],g[i+j]);hi[j]=Math.max(hi[j],g[i+j])}
      return {lo,hi};
     };
     const xspan=g=>extent(g).hi[0]-extent(g).lo[0];
     const q=structureSize(b)/2;
     // No solid wall or stray outside props at the doorway's eye-level along local +Z.
     let frontageClear=true;
     for(let i=0;i<orig.length;i+=9)if(orig[i+1]>foot+1.19&&orig[i+1]<foot+1.89&&orig[i+2]>b.z+.39&&Math.abs(orig[i]-b.x)<=q+.015)frontageClear=false;
     const rooms=positions.map(([dx,dz],n)=>({...fieldWorldPoint(b,dx,dz),y:foot+.18,
          angle:theta+angle,role,id:975+n,realm:R(),name:['Clover','Reed','Sage'][n],sex:n===1?'male':'female',phase:'indoors',hp:100,maxHp:100}));
     selected={kind:'building',id:b.id};const bounds=selectionBounds();selected=null;
     target=[b.x,foot+1.12,b.z];distance=7.8;az=.40+theta;el=.33;
     renderer.resize?.();renderer.update('terrain',terrainGeometry());
     for(const key of SCENERY_KEYS)renderer.update(key,new Float32Array());
     renderer.update('objects',stable);
     renderer.update('dynamic',batches(()=>{for(const w of rooms)actor(w,0,{x:w.x,y:w.y,z:w.z});}));
     const update=renderer.update.bind(renderer);
     renderer.update=(slot,v)=>slot==='objects'||slot==='dynamic'||SCENERY_KEYS.includes(slot)?undefined:update(slot,v);
     renderer.render(.3);window.__restoreOpenShopRenderer=()=>{renderer.update=update};
     return {quality:qualityMode,renderer:renderer.name,size:structureSize(b),before,after:{entry:walkable(e.x,e.z),center:walkable(b.x,b.z)},rooms:rooms.map(w=>[w.x,w.y,w.z]),frontageClear,
      finite:full.every(Number.isFinite),cacheSame:stable.length===cached.length&&stable.every((x,i)=>x===cached[i]),unchanged:snapshot===JSON.stringify(b),extent:extent(full),foot,bounds,
      triangles:[mid,lv1,lv2,full].map(v=>v.length/27),span:xspan(full)};
    },{idx,type,quality,pose:pose[type]});
    A.equal(outcome.quality,quality);if(gpu)A.equal(outcome.renderer,'WebGL2 offline');
    A.equal(outcome.size,expectedSizes[type]);A.ok(outcome.before.entry&&outcome.after.entry&&!outcome.after.center,'front path stays walkable but the existing footprint is still solid');
    A.ok(outcome.frontageClear&&outcome.finite&&outcome.cacheSame&&outcome.unchanged&&outcome.rooms.length===3,JSON.stringify(outcome));
    A.ok(outcome.span<=outcome.size+.12&&outcome.bounds.hi[1]>=outcome.extent.hi[1]&&outcome.bounds.lo[1]<=outcome.extent.lo[1]);
    A.ok(outcome.triangles[0]<outcome.triangles[1]&&outcome.triangles[1]<outcome.triangles[2]&&outcome.triangles[2]<outcome.triangles[3]&&outcome.triangles[3]<=1450,'bounded detail and distinct construction/levels '+outcome.triangles);
    if(shots){fs.mkdirSync(shots,{recursive:true});await p.locator('#view').screenshot({path:path.join(shots,quality+'-'+type+'.png')});}
    await p.evaluate(()=>window.__restoreOpenShopRenderer());
    console.log(quality,type,JSON.stringify(outcome));
   }
   A.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(ok=>{server.close(ok);server.closeAllConnections()})}
});
