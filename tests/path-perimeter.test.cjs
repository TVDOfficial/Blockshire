'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
test('path work uses union tape and leaves access open when detours are unsafe',async()=>{
 const root=path.join(__dirname,'..'),shots=process.env.WEATHER_SHOTS;
 const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',f=path.join(root,name);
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
   page.on("dialog",d=>d.accept());
   const result=await page.evaluate(async()=>{
    speed=0;S.time=14;
    const browse=(type,x,z,id)=>({type,x,z,id,realm:'Overworld',progress:.25,hp:100,rotation:0});
    for(const n of makeNodes(R()))if(Math.abs(n.x)<=12&&n.z<0&&n.z>=-12)S.depleted[n.id]=S.elapsed+1;
    const units=[browse('road',-4,-6,9901),browse('road',-3,-6,9902)];
    S.buildings.push(...units);navRevision++;
    const keys=[...navData().work],mesh=batches(drawPathWorkTape).length/9;
    const wait=async(w,p)=>{
     const task=requestLandRoute(w,p);
     for(let j=0;j<300&&!task?.done;j++)await new Promise(r=>setTimeout(r,10));
     return task?.result?.route||null;
    };
    const origin={x:-6,z:-6},goal={x:-1,z:-6};
    const crossing=r=>{let a=origin;return r?.some(b=>{const hit=Array.from({length:20},(_,i)=>(i+1)/20).some(t=>keys.includes(Math.round(a.x+(b.x-a.x)*t)+','+Math.round(a.z+(b.z-a.z)*t)));a=b;return hit})};
    const ordinary=await wait(origin,goal),assigned=await wait({...origin,role:'Builder',buildSite:9901},goal);
    failRouteWorker();navRevision++;
    const fallback=await wait(origin,goal),fbAssigned=await wait({...origin,role:'Builder',buildSite:9901},goal);
    S.buildings.push(browse('house',-4,-8,9903));navRevision++;
    const constrained=[...navData().work];
    S.buildings=S.buildings.filter(b=>b.id!==9903);navRevision++;
    const w=workers()[0];Object.assign(w,{...origin,role:'Builder',buildSite:9901});
    for(let i=0;i<160&&!S.roads.some(r=>r.x===-4&&r.z===-6);i++){S.elapsed+=.12;builderTick(w,.12);await new Promise(r=>setTimeout(r,4))}
    const completed=S.roads.some(r=>r.x===-4&&r.z===-6),remaining=[...navData().work];
    window.cancelBuildOrder(9902);
    navRevision++;

    target=[-4,0,-6];distance=12;renderer.update('objects',worldObjects());renderer.render(.5);
    const cleared=batches(drawPathWorkTape).length,open=await wait(origin,goal);
    return {keys,mesh,ordinary,assigned,fallback,fbAssigned,constrained,completed,remaining,cleared,open,detour:!crossing(ordinary),builderCrosses:crossing(assigned),fallbackDetour:!crossing(fallback),fallbackBuilder:crossing(fbAssigned)};
   });
   console.log(phone?'phone':'desktop',JSON.stringify(result));
   assert.equal(result.keys.length,2);
   assert.equal(result.mesh,6*9*36); // 2x1 union: six outer edges, no interior seam.
   assert.ok(result.ordinary&&result.detour&&result.fallback&&result.fallbackDetour);
   assert.ok(result.builderCrosses&&result.fallbackBuilder);
   assert.deepEqual(result.constrained,[]);assert.equal(result.completed,true);assert.deepEqual(result.remaining,["-3,-6"]);assert.equal(result.cleared,0);assert.ok(result.open);
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
