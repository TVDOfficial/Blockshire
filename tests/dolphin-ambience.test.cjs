'use strict';
const assert=require('node:assert/strict'), {test}=require('node:test'), {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');

test('occasional dolphin takes off and lands within open water without changing game state',async()=>{
 const dir=path.join(__dirname,'..'),shots=process.env.DOLPHIN_SHOTS;
 const mime={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
 const server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html',file=path.join(dir,f);
  if(!/^[\w.-]+$/.test(f)||!mime[path.extname(f)]||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(f)]});fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
 const base='http://127.0.0.1:'+server.address().port;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu']});
  for(const touch of [false,true]){
   const c=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1280,height:780},isMobile:touch,hasTouch:touch});
   await c.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
   const page=await c.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'/?cpu=1&offline=1');await page.locator('#loading.hidden').waitFor({state:'attached'});
   await page.locator('#beginGuided').press('Enter');
   const result=await page.evaluate(()=>{
    speed=0;S.time=13;graphics={...GRAPHICS_PRESETS.HD};target=[48,-.49,river(48)];distance=10;az=.5;el=.58;prepareDynamicView();
    const now=dolphinStart(1),snapshot=()=>JSON.stringify({...S,elapsed:0}),before=snapshot();
    const meshAt=t=>{S.elapsed=now+t;return batches(drawJumpingDolphin)};
    const quiet=meshAt(-1),early=meshAt(.15),apex=meshAt(.96),landing=meshAt(2.08),ended=meshAt(2.8);
    const site=dolphinBeat.site,maxy=a=>Array.from(a).reduce((m,x,i)=>i%9===1?Math.max(m,x):m,-Infinity);
    const gap=dolphinStart(2)-now;
    const endpoints=site&&[-.5,.5].map(f=>wet(Math.round(site.x+f*site.run),Math.round(site.z+f*site.rise)));
    const same=snapshot()===before;
    graphics={...GRAPHICS_PRESETS.Low};const low=meshAt(.96).length;
    graphics={...GRAPHICS_PRESETS.HD};S.realm='Nether';const nether=meshAt(.96).length;S.realm='Overworld';
    S.terrainVersion=1;dolphinBeat=null;const narrow=meshAt(.96).length;S.terrainVersion=2;
    return {site,counts:[quiet.length,early.length,apex.length,landing.length,ended.length].map(n=>n/9),heights:[maxy(early),maxy(apex),maxy(landing)],endpoints,gap,same,low,nether,narrow};
   });
   assert.ok(result.site,JSON.stringify(result));
   assert.ok(result.counts[1]>180 && result.counts[2]>180);
   assert.equal(result.counts[3],180);assert.equal(result.counts[0],0);assert.equal(result.counts[4],0);
   assert.ok(result.heights[1]>result.heights[0]+.5&&result.heights[0]>result.heights[2],JSON.stringify(result));
   assert.deepEqual(result.endpoints,[true,true]);assert.ok(result.gap>45);assert.equal(result.same,true);
   assert.deepEqual([result.low,result.nether,result.narrow],[0,0,0]);
   if(shots)for(const [name,t] of [['rise',.38],['apex',.96],['splash',2.08]]){
    await page.evaluate(t=>{
     S.elapsed=dolphinStart(1)+t;
     if(!dolphinBeat?.site){dolphinBeat=null;prepareDynamicView();batches(drawJumpingDolphin)}
     const d=dolphinBeat.site;target=[d.x,.65,d.z];distance=14;
     renderer.update('objects',worldObjects());updateScenery(renderer,true);
     renderer.update('terrain',terrainGeometry());renderer.update('water',waterGeometry());
     renderer.update('dynamic',dynamicGeometry(.5));renderer.render(.5);
    },t);
    fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,(touch?'mobile':'desktop')+'-'+name+'.png')});
   }
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.ok(await page.evaluate(()=>{S.elapsed=dolphinStart(1)+.96;return batches(drawJumpingDolphin).length===0}));
   assert.deepEqual(errors,[]);await c.close();console.log(JSON.stringify({touch,...result}));
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
