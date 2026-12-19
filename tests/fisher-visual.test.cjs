'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
test('fisher visibly casts, waits, reels a fish, then uses the unchanged catch and cargo rules',async()=>{
 const root=path.join(__dirname,'..'),shots=process.env.FISHER_SHOTS;
 const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html',f=path.join(root,name);
  if(!/^[\w.-]+$/.test(name)||!types[path.extname(f)]||!fs.existsSync(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':types[path.extname(f)]});fs.createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
  for(const phone of [false,true]){
   const c=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:780},isMobile:phone,hasTouch:phone});
   await c.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());const page=await c.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto(url+'/?cpu=1&offline=1');
   await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
   const result=await page.evaluate(()=>{
    speed=0;S.time=13;S.events.length=0;const w=S.workers[0];let b;
    for(let x=-7;x<=7&&!b;x++)for(let z=3;z<18&&!b;z++){
     const d=shoreDirection(x,z);
     if(d&&walkable(x-d[0],z-d[1])&&!blocked(x,z))b={x,z,id:1906,realm:'Overworld',type:'fishdock',level:1,hp:100,progress:1,rotation:0,fishStored:0};
    }
    if(!b)throw Error('No usable natural bank');
    S.buildings.push(b);S.owned.Overworld.push(tile(b.x,b.z));navRevision++;
    const deck=dockLayout(b),where={x:deck.slots[0].x,z:deck.slots[0].z};// Fixture starts after the walk out, at the reserved standing place on the deck.
    Object.assign(w,where,{role:'Fisher',workplaceId:b.id,phase:'seek',timer:0,routeKey:routeKeyFor(where),route:[],movedAt:-100});
    fishWorker(w,.1);w.fishBiteAt=5;
    const snapshot=()=>JSON.stringify(S),initial=snapshot();
    const frame=()=>{speed=1;const a=batches(()=>actor(w,.5));speed=0;return a};
    const cast=frame(),renderDoesNotMutate=initial===snapshot();
    fishWorker(w,.93);const waiting=frame(),afterWaiting={count:fishStored(b),stage:w.fishStage};
    fishWorker(w,4.0);const bite=w.fishStage;
    fishWorker(w,.49);const reeling=frame(),duringReel=fishStored(b);
    if(!renderDoesNotMutate)throw Error('Drawing changed serialized game state');
    target=[b.x,.31,b.z];distance=8;az=.9;el=.68;
    renderer.update('terrain',terrainGeometry());renderer.update('water',waterGeometry());
    renderer.update('objects',worldObjects());updateScenery(renderer,true);
    const update=renderer.update.bind(renderer),draw=n=>{update('dynamic',n);renderer.render(.5)};
    renderer.update=(slot,v)=>{if(slot!=='dynamic')update(slot,v)};
    window.renderFisherEvidence=key=>draw(({cast,waiting,reeling})[key]);draw(reeling);
    fishWorker(w,.57);
    return {b,w:where,castVertices:cast.length/9,waitingVertices:waiting.length/9,reelVertices:reeling.length/9,
     afterWaiting,bite,duringReel,afterReel:{stored:fishStored(b),stage:w.fishStage,phase:w.phase,cargo:w.carry,fishCargo:w.fishCargo},
     castDiffers:Array.from(cast).some((val,i)=>val!==waiting[i])};
   });
   assert.equal(result.castDiffers,true);assert.deepEqual(result.afterWaiting,{count:0,stage:'waiting'});
   assert.equal(result.bite,'reeling');assert.equal(result.duringReel,0);
   assert.ok(result.reelVertices>result.waitingVertices);
   assert.deepEqual(result.afterReel,{stored:0,stage:'waiting',phase:'return',cargo:{food:6},fishCargo:1});
   if(shots)for(const frame of ['cast','waiting','reeling']){
    await page.evaluate(f=>window.renderFisherEvidence(f),frame);fs.mkdirSync(shots,{recursive:true});
    await page.screenshot({path:path.join(shots,(phone?'phone':'desktop')+'-'+frame+'.png')});
   }
   console.log(JSON.stringify({phone,...result}));assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
