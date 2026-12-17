'use strict';
const A=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright'),fs=require('node:fs'),P=require('node:path'),http=require('node:http');
test('town chest opens after a real deposit and exposes a recessed floor and four sides',async()=>{
 const base=P.join(__dirname,'..'), old=process.env.BLOCKSHIRE_BASELINE, out=process.env.PEN_SHOTS;
 const srv=http.createServer((req,res)=>{const m=/^\/(new|old)\/([\w.-]*)$/.exec(new URL(req.url,'http://localhost').pathname);const f=m?.[2]||'index.html';const root=m?.[1]==='new'?base:old;const t={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'}[P.extname(f)];if(!m||!root||!t||!fs.existsSync(P.join(root,f)))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':t});fs.createReadStream(P.join(root,f)).pipe(res)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+srv.address().port;
 let br;try{
 br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
 for(const touch of [false,true])for(const v of old?['old','new']:['new']){
  const c=await br.newContext({viewport:touch?{width:390,height:844}:{width:1200,height:780},isMobile:touch,hasTouch:touch});
  await c.route('**/*',r=>r.request().url().startsWith(root+'/')?r.continue():r.abort());const page=await c.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto(root+'/'+v+'/?cpu=1&offline=1');await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
  const stats=await page.evaluate(()=>{
   speed=0;S.time=13;S.events=[];S.autoSkipNight=false;
   const c=campChest(),base=townHeight(),st=S.r.wood,worker=S.workers[0];
   Object.assign(worker,{role:'Woodcutter',primaryRole:'Woodcutter',phase:'return',carry:{wood:3},x:c.x,z:c.z+.84,sleepState:null});
   const depot=dropPoint(worker);
   if(!depot?.chest)throw Error('Legacy chest destination not found');
   worker.x=depot.x;worker.z=depot.z;worker.routeKey=routeKeyFor(depot);worker.route=[];worker.routePartial=false;walkRequests.delete(worker);
   workerTick(worker,.035);
   const delivered=S.r.wood-st,opened=S.elapsed-S.chestOpenedAt<.8;
   function depth(open){
    const mesh=batches(()=>chestModel(0,0,open));let y=-1;
    for(let i=0;i<mesh.length;i+=27){
     if(mesh[i+4]<.9)continue;
     const pt=[i,i+9,i+18].map(j=>[mesh[j],mesh[j+2]]);
     const side=(a,b)=>a[0]*b[1]-a[1]*b[0];
     const d=[side(pt[0],pt[1]),side(pt[1],pt[2]),side(pt[2],pt[0])];if(d.every(x=>x>=-1e-6)||d.every(x=>x<=1e-6))y=Math.max(y,mesh[i+1]);
    }
    return y;
   }
   const close=depth(false),open=depth(true);
   sim(.9);const shut=S.elapsed-S.chestOpenedAt>=.8;
   // Hold the already verified open pose for these controlled camera screenshots.
   S.chestOpenedAt=S.elapsed;
   return {delivered,opened,shut,close,open};
  });
  A.deepEqual(errors,[]);A.equal(stats.delivered,3,JSON.stringify(stats));A.equal(stats.opened,true);A.equal(stats.shut,true);
  A.ok(stats.close>.60);if(v==='new')A.ok(stats.open>.06&&stats.open<.14);else A.ok(stats.open>.47);
  for(const camera of touch?['normal']:['normal','eye']){
   await page.evaluate(camera=>{
    const c=campChest(),gy=townHeight();const w=S.workers[0];w.x=c.x+4;w.z=c.z+4;
    if(camera==='eye'){
     playerStart();
     if(!player.firstPerson)playerToggleView();
     player={...player,x:c.x+.35,y:gy,z:c.z+1.8,firstPerson:true};
     az=Math.atan2(.35,1.8);el=Math.atan2(1.48-.28,Math.hypot(.35,1.8));playerViewTarget();
    }else{target=[c.x,gy+.28,c.z];distance=5.6;az=.30;el=.71;}
    renderer.update('objects',worldObjects());renderer.render(performance.now()/1000);
   },camera);
   if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:P.join(out,(touch?'phone':'desktop')+'-'+v+'-'+camera+'.png')})}
  }
  console.log(JSON.stringify({v,touch,...stats}));await c.close();
 }
 }finally{await br?.close(); await new Promise(r=>srv.close(r))}
});
