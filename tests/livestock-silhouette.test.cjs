'use strict';
// Disposable game, on loopback only; no personal saves or production writes.
const A=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright'),fs=require('node:fs'),P=require('node:path'),http=require('node:http');
const root=P.join(__dirname,'..'),baseline=process.env.BLOCKSHIRE_BASELINE,shots=process.env.BLOCKSHIRE_WORLD_ART_SHOTS;
test('isometric renderer paints deterministic rocks, berry bushes, livestock and an animated starter fire',async()=>{
 const roots={candidate:root,...(baseline&&{baseline})};
 const server=http.createServer((req,res)=>{
  const m=/^\/(candidate|baseline)\/([\w.-]*)$/.exec(new URL(req.url,'http://127.0.0.1').pathname);
  const file=m?.[2]||'index.html',dir=roots[m?.[1]],type={'.html':'text/html','.svg':'image/svg+xml','.css':'text/css','.js':'application/javascript'}[P.extname(file)];
  if(!dir||!type||!fs.existsSync(P.join(dir,file)))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type});fs.createReadStream(P.join(dir,file)).pipe(res);
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
  const result={};
  for(const which of Object.keys(roots)){
   const c=await browser.newContext({viewport:process.env.LIVESTOCK_PHONE?{width:390,height:844}:{width:1200,height:780},isMobile:!!process.env.LIVESTOCK_PHONE,hasTouch:!!process.env.LIVESTOCK_PHONE});
   const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await p.goto(origin+'/'+which+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading.hidden').waitFor({state:'attached'});
   await p.locator('#beginGuided').press('Enter');
   await p.locator('#modal.show').waitFor({state:'hidden'});
   result[which]=await p.evaluate(({which})=>{
    speed=0;S.time=14;S.autoSkipNight=false;
    function timed(fn,k=120){
     for(let i=0;i<16;i++)fn(i);
     const a=[];for(let rep=0;rep<5;rep++){const t=performance.now();for(let i=0;i<k;i++)fn(i);a.push((performance.now()-t)/k)}
     return a.sort((a,b)=>a-b)[2];
    }
    const reds=makeNodes('Overworld').filter(n=>n.type==='redstone').slice(0,10),stones=makeNodes('Overworld').filter(n=>n.type==='stone').slice(0,10);
    const rock=(n,lod=2)=>batches(()=>sceneryNode(n,ground(n.x,n.z),lod,0));
    const species=['cow','sheep'].map((kind,i)=>({id:'art-'+kind,kind,x:i?-2.5:2.5,z:4.5,homeX:i?-2.5:2.5,angle:.45,distance:0,gait:0}));
    const shrub={x:-2,z:3.2,type:'food'}, vertices=a=>a.length/9;
    // One representative normal camera framing, then quantify material ratios on the actual mesh data.
    const a=rock(reds[1]),b=rock(reds[1]),diff=rock(reds[2]);
    let red=0,up=0;
    for(let i=0;i<a.length;i+=9){if(a[i+6]>a[i+7]*1.65&&a[i+6]>a[i+8]*1.55){red++;if(a[i+4]>.8)up++}}
    const area=([x,y,z],[X,Y,Z])=>Math.hypot(x-X,y-Y,z-Z);
    const profile={
     redFraction:red/(a.length/9),upRed:up,deterministic:a.every((v,i)=>v===b[i]),distinct:!diff.every((v,i)=>v===a[i]),
     quadStreams:[a,rock(reds[1],0),rock(shrub),rock(shrub,0)].every(mesh=>mesh.length%54===0),nearRed:vertices(a),farRed:vertices(rock(reds[1],0)),nearBerries:vertices(rock(shrub)),farBerries:vertices(rock(shrub,0)),
     rocksMs:timed(i=>rock((i%2?reds:stones)[i%10],i%3===0?2:0)),
     animalVerts:species.map(k=>vertices(batches(()=>animalModel(k,0)))),lodVerts:typeof livestockMesh==='function'?species.map(k=>vertices(batches(()=>livestockMesh(k,0,0,true)))):[72,72],
     animalsMs:timed(()=>batches(()=>{for(const k of species)animalModel(k,0)})),
     townVerts:vertices(batches(()=>camp())), renderer:renderer.name,
    };
    if(which==='candidate'){
     target=[0,townHeight(),0];distance=12;prepareDynamicView();
     const fa=batches(()=>campFlame(.1)),fb=batches(()=>campFlame(.5));
     const loc=townLocal(0,STARTER_CAMP_FIRE_Z);
     const flameY=[];for(let i=0;i<fa.length;i+=9)flameY.push(fa[i+1]);
     profile.flame={
      vertices:vertices(fa),quadStream:fa.length%54===0,changed:fa.some((v,i)=>v!==fb[i]),minY:Math.min(...flameY)-townHeight(),maxY:Math.max(...flameY)-townHeight(),
      stableAfterMotion:Math.min(...flameY)>=townHeight()+.27, center:loc,
      finite:fa.every(Number.isFinite)&&fb.every(Number.isFinite), cost:timed(i=>batches(()=>campFlame(i/22))),
     };
     S.townPosition={x:5,z:5,rotation:1};const loc2=townLocal(0,STARTER_CAMP_FIRE_Z);
     const moved=batches(()=>campFlame(.1));let furthest=0;
     for(let i=0;i<moved.length;i+=9)furthest=Math.max(furthest,area([moved[i],0,moved[i+2]],[loc2.x,0,loc2.z]));
     profile.flame.moves=!!moved.length&&furthest<.35;
     moveId='town';profile.flame.hiddenDuringMove=!batches(()=>campFlame(.1)).length;moveId=null;
     S.townPosition=null;
    }
    // Disposable arrangement to take same-camera visual proof on both versions.
    const patches=[{x:2.1,z:2.2,type:'redstone'},{x:2.53,z:.81,type:'stone'},shrub];
    target=[0,townHeight(),1.3];distance=36;az=.58;el=.86;
    renderer.resize?.();
    // Concatenate the regular meshes with a small fixture then paint every required slot through renderer.
    const original=renderer.render.bind(renderer);
    renderer.update('terrain',terrainGeometry());
    renderer.update('objects',worldObjects());
    for(const key of SCENERY_KEYS)renderer.update(key,new Float32Array(0));
    renderer.update(SCENERY_KEYS[0],batches(()=>{for(const n of patches)sceneryNode(n,townHeight(),2,0)}));
    renderer.update('dynamic',batches(()=>{if(typeof campFlame==='function'){prepareDynamicView();campFlame(.44)}for(const k of species)animalModel(k,0)}));
    const render=renderer.update.bind(renderer);renderer.update=(slot,vertices)=>{if(!SCENERY_KEYS.includes(slot)&&slot!=='dynamic')return render(slot,vertices)};
    original(.44);
    return profile;
   },{which});
   A.deepEqual(errors,[]);
   if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:P.join(shots,which+'.png')});}
   await c.close();
  }
  const q=result.candidate;
  A.equal(q.quadStreams,true);A.equal(q.deterministic,true);A.equal(q.distinct,true);A.ok(q.redFraction>.04&&q.redFraction<.35);A.ok(q.upRed>0);A.ok(q.nearRed>q.farRed);A.ok(q.nearBerries>q.farBerries);
  A.equal(q.flame.quadStream,true);A.equal(q.flame.changed,true);A.equal(q.flame.finite,true);A.equal(q.flame.stableAfterMotion,true);A.equal(q.flame.moves,true);A.equal(q.flame.hiddenDuringMove,true);
  A.ok(q.flame.maxY<1.25);
  if(result.baseline){A.notDeepEqual(q.animalVerts,result.baseline.animalVerts);}
  console.log(JSON.stringify(result));
 }finally{await browser?.close();await new Promise(ok=>server.close(ok));}
});
