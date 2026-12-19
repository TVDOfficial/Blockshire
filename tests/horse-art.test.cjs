'use strict';
// Exercises production Canvas/WebGL-compatible mesh generation; no requests or writes off loopback.
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright'),
      http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),baseline=process.env.BLOCKSHIRE_HORSE_BASELINE,shots=process.env.BLOCKSHIRE_HORSE_EVIDENCE;
test('horse silhouette, cart harness, and mounted tack render in default and low graphics without changing game state',{timeout:120000},async()=>{
 const routes={candidate:root,...(baseline&&{baseline})},mime={html:'text/html',svg:'image/svg+xml',webp:'image/webp',js:'application/javascript',css:'text/css'};
 const server=http.createServer((req,res)=>{
  const m=/^\/(candidate|baseline)\/([\w.-]*)$/.exec(new URL(req.url,'http://127.0.0.1').pathname),file=m?.[2]||'index.html';
  if(!m||!mime[file.split('.').at(-1)])return res.writeHead(404).end();
  const f=path.join(routes[m[1]],file);if(!fs.existsSync(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]});fs.createReadStream(f).pipe(res);
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port,result={};
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
  for(const [label,which,quality] of [['wild', 'candidate','HD'],['low','candidate','Low'],...(baseline?[['before','baseline','HD']]:[])]){
   const c=await browser.newContext({viewport:{width:1000,height:660},serviceWorkers:'block'}),p=await c.newPage(),errors=[];
   p.on('pageerror',error=>errors.push(error.message));
   await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await p.goto(origin+'/'+which+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading.hidden').waitFor({state:'attached'});
   await p.locator('#beginGuided').press('Enter');
   result[label]=await p.evaluate(({which,quality})=>{
    speed=0;S.time=13;S.autoSkipNight=false;closeModal();window.gameHUD?.hidePanels();if(!document.getElementById('questGuide').hidden)window.toggleQuestTracker();selected=null;
    window.setGraphicsPreset(quality);target=[.1,.85,.25];distance=7.6;az=1.12;el=.54;
    const wild={id:'wild-art',kind:'horse',x:-.8,z:1.9,homeX:0,homeZ:5,angle:.34,distance:0,gait:0};
    const w=S.workers[0],shop={id:93,type:'cartwright',realm:R(),x:14,z:-10,progress:1,hp:100,level:1,vehicles:{cart:1}},
       pen={id:94,type:'pen',realm:R(),x:-11,z:-6,progress:1,hp:100,level:1,horses:[{id:96},{id:97}]};
    S.buildings.push(shop,pen);Object.assign(w,{x:1.0,z:.06,angle:.34,role:'Woodcutter',phase:'return',carry:{wood:7},
       transport:{stage:'ready',kind:'cart',role:'Woodcutter',shop:93,horse:{pen:94,id:96},since:S.elapsed,deadline:S.elapsed+60}});
    const scout={...w,id:37,x:-1.4,z:-1.0,angle:.73,role:'Scout',carry:null,transport:null,regionalDuty:-101};
    regionalWorld().expeditions.push({id:101,kind:'scout',units:[scout.id],horse:{pen:94,id:97}});
    const proof={renderer:renderer.name,quality:qualityMode};
    if(which==='candidate'){
     const bare=()=>batches(()=>horseMesh({id:96},0)),ib=bare(),il=batches(()=>horseMesh({id:96},0,{lod:true})),
     walk=batches(()=>horseMesh({id:96},.28,{head:.03,tail:.16})),
     saddle=batches(()=>horseMesh({id:96},0,{tack:'rider'})),hit=renderedAnimalBounds(wild),
     old=cartRod,links=[],lease=w.transport,initial={cargo:w.carry,phase:w.phase,lease};
     cartRod=(a,b,width,c)=>{links.push({a,b,width,c});return old(a,b,width,c)};
     const rig=horseCartRig(w,1),cart=batches(()=>transportHorseCart(w,rig));
     cartRod=old;
     const palette=(mesh)=>new Set(Array.from({length:mesh.length/9},(_,i)=>Array.from(mesh.subarray(i*9+6,i*9+9)).map(n=>Math.round(n*255)).join(',')));
     const strapColor=HORSE_TACK.rein.slice(1).match(/../g).map(x=>parseInt(x,16)).join(',');
     const locate=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<1e-5;
     proof.mesh={body:ib.length/9,lod:il.length/9,saddle:saddle.length/9,cart:cart.length/9,
        valid:[ib,il,walk,saddle,cart].every(g=>g.length%54===0&&g.every(Number.isFinite)),
        animated:walk.some((n,i)=>Math.abs(n-ib[i])>1e-4),
        repeat:bare().every((n,i)=>n===ib[i]),sameStable:horseCoatIndex({id:96})===horseCoatIndex({id:'horse:94:96',homeX:-99,homeZ:-99}),
        clean:!palette(ib).has(strapColor)&&!palette(il).has(strapColor),
        rect:hit,lease:w.transport===initial.lease&&w.carry===initial.cargo&&w.phase===initial.phase,
        traceCount:[-1,1].filter(side=>links.some(l=>l.width===.027&&locate(l.b,rig.onHorse(side*HORSE_TRACE_POINT.x,HORSE_TRACE_POINT.y,HORSE_TRACE_POINT.z)))).length,
        reinCount:[-1,1].filter(side=>links.some(l=>l.width===.022&&locate(l.b,rig.onHorse(side*.153,1.398,.872)))).length,
        mounted:mountedScout(scout)?.id===97};
    }
    renderer.resize?.();renderer.update('terrain',terrainGeometry());renderer.update('objects',new Float32Array());
    for(const key of SCENERY_KEYS)renderer.update(key,new Float32Array());
    const mesh=batches(()=>{animalModel(wild,0);const rig=transportActorModel(w,0);actor(w,0,null,0,rig);actor(scout,0)});
    renderer.update('dynamic',mesh);
    const update=renderer.update.bind(renderer);renderer.update=(slot,vertices)=>{if(!SCENERY_KEYS.includes(slot)&&slot!=='dynamic'&&slot!=='objects')return update(slot,vertices)};
    renderer.render(.3);return proof;
   },{which,quality});
   assert.deepEqual(errors,[]);
   if(shots){fs.mkdirSync(shots,{recursive:true});await p.locator('canvas').first().screenshot({path:path.join(shots, label+'.png')})}
   await c.close();
  }
  assert.equal(result.wild.quality,'HD');assert.equal(result.low.quality,'Low');
  for(const {mesh:m} of [result.wild,result.low]){
   assert.ok(m.body<=1750&&m.cart<=4250,'cap near-detail geometry on repeated scenes');
   assert.ok(m.lod<m.body*.47&&m.saddle>m.body);assert.ok(m.valid&&m.animated&&m.repeat&&m.clean&&m.sameStable&&m.lease&&m.mounted);
   assert.equal(m.traceCount,2);assert.equal(m.reinCount,2);assert.ok(m.rect[3]>=1.8);
  }
  assert.ok(result.low.mesh.body<result.wild.mesh.body);
  console.log(JSON.stringify(result));
 }finally{await browser?.close();await new Promise(ok=>{server.close(ok);server.closeAllConnections()})}
});
