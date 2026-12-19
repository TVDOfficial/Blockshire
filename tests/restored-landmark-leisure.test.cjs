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
  S.discoveries=[{id:'test-landmark',realm:'Overworld',landmark:3,restored:true,claimed:true,x:5,z:5,rotation:1}];
  // A real frame between leaving the guide and pausing can already have
  // given the founding villager an idle cooldown. Start with a fresh fixture.
  S.workers=[{...newWorker(),x:3,z:3,waitReason:null}];
  navRevision++;objectsDirty=true
 });
 return {page,errors}
}

test('An idle villager walks to a safe tile, faces the restored tower, and can immediately return to work',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 assert.equal(await page.evaluate(()=>startLandmarkVisit(S.workers[0],null)),true);
 await page.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.04;idleWander(w,.11);
  return w.waitReason==='Admiring the restored watchtower'
 },{}, {timeout:10000,polling:16});
 const location=await page.evaluate(()=>{
  const w=S.workers[0],d=discoveries()[0];return {distance:dist2(w,d),tile:walkable(w.x,w.z),angle:w.angle,expected:Math.atan2(d.x-w.x,d.z-w.z),started:!!ruinLeisure.get(w)}
 });
 assert.ok(location.started&&location.tile&&location.distance>=1.20&&location.distance<=1.80,JSON.stringify(location));
 assert.equal(location.angle,location.expected);
 assert.equal(await page.evaluate(()=>{
  const w=S.workers[0];w.carry={stone:1};const blocked=stepLandmarkVisit(w,.1);
  return blocked===false&&!ruinLeisure.has(w)&&w.carry.stone===1
 }),true);
 assert.deepEqual(errors,[])
});

test('Unsafe or inaccessible monuments do not become trip goals or spin in repeated searches',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 const states=await page.evaluate(()=>{
  const d=discoveries()[0],w=S.workers[0],check=()=>{ruinVisitRetry.delete(w);return startLandmarkVisit(w,null)};
  d.restored=false;const rubble=check();d.restored=true;d.work={};const inProgress=check();delete d.work;
  d.dismantled=true;const gone=check();d.dismantled=false;
  S.time=23;const night=check();S.time=12;
  for(let i=0;i<4;i++) {
   const [dx,dz]=[[0,1.55],[1.55,0],[0,-1.55],[-1.55,0]][i];
   S.buildings.push({type:'house',id:801+i,x:d.x+dx,z:d.z+dz,realm:'Overworld',level:1,progress:1,hp:0})
  }
  navRevision++;const blocked=check(),sameCooldown=ruinVisitRetry.get(w),again=startLandmarkVisit(w,null);
  return {rubble,inProgress,gone,night,blocked,again,retryDeferred:sameCooldown>S.elapsed,visiting:ruinLeisure.has(w)}
 });
 assert.deepEqual(states,{rubble:false,inProgress:false,gone:false,night:false,blocked:false,again:false,retryDeferred:true,visiting:false});
 assert.deepEqual(errors,[])
});

test('Restored arch, well and tower mesh primitives retain subtle moss and intact masonry',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 const arts=await page.evaluate(()=>{
  const shapes=[],orig=cube;
  try {
   cube=(...args)=>shapes.push(args);
   return [1,2,3].map(landmark=>{
    const d={x:5,z:5,landmark,rotation:1};
    (landmark===3?drawRestoredWatchtower:drawRestoredStoneLandmark)(d);
    const restored=shapes.splice(0),moss=restored.filter(a=>['#4f6248','#4c6147','#667653','#697a52','#51694a','#556b4d','#637650'].includes(a[6])).length;
    drawRuinedLandmark(d);
    const ruined=shapes.splice(0);
    return {moss,restored:restored.length,ruined:ruined.length,height:Math.max(...restored.map(a=>a[1]+a[4]))}
   })
  }finally{cube=orig}
 });
 assert.ok(arts.every(a=>a.moss>=2&&a.restored>a.ruined),JSON.stringify(arts));
 assert.ok(arts[0].height>2&&arts[2].height>3);
 assert.deepEqual(errors,[])
});
