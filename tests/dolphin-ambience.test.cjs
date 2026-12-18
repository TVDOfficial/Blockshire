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
   const startup=await page.evaluate(()=>{prepareDynamicView();return {site:dolphinSite(0),target:[...target]}});
   assert.equal(!!startup.site,!touch,JSON.stringify(startup));
   if(touch){
    // The portrait Home camera does not include the river. Pan from Home to
    // the starter river via genuine touch input, keeping its camera zoom.
    const cdp=await c.newCDPSession(page),touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await touch('touchStart',[{x:170,y:580}]);
    await touch('touchMove',[{x:187,y:420}]);
    await touch('touchMove',[{x:195,y:300}]);
    await touch('touchEnd');
    await cdp.detach();
   }
   const defaultTarget=await page.evaluate(()=>[...target]);
   const result=await page.evaluate(()=>{
    speed=0;
    const preset=qualityMode;
    graphics={...GRAPHICS_PRESETS.HD};qualityMode='HD';
    prepareDynamicView();
    const defaultCamera={target:[...target],distance,viewport:[canvas.clientWidth,canvas.clientHeight]};
    const snapshot=()=>JSON.stringify(S),before=snapshot();
    dolphinBeat=null;
    const meshAt=t=>batches(()=>drawJumpingDolphin(t));
    meshAt(100);
    const quiet=meshAt(108.9);meshAt(109);const early=meshAt(109.15),site=dolphinBeat.site;
    const apex=meshAt(109.96),landing=meshAt(111.08),ended=meshAt(111.8);
    const gap=dolphinBeat.next-dolphinBeat.started;
    const maxy=a=>Array.from(a).reduce((m,x,i)=>i%9===1?Math.max(m,x):m,-Infinity);
    const projected=site?dolphinFlightInView(site):false;
    const bridgeTile=site&&new Map([[Math.round(site.x)+','+Math.round(site.z),{}]]);
    const clear=site&&dolphinFlightClear(site,roadLookup().roads),blocked=site&&!dolphinFlightClear(site,bridgeTile);
    const same=snapshot()===before;
    S.terrainVersion=1;const legacy=dolphinSite(0);S.terrainVersion=2;
    target=[0,0,-28];distance=10;prepareDynamicView();const dryView=dolphinSite(0);
    target=[48,-.49,river(48)];distance=15;prepareDynamicView();const broad=dolphinSite(0);
    const low=(qualityMode='Low',meshAt(200).length);
    qualityMode='HD';S.realm='Nether';const nether=meshAt(200).length;S.realm='Overworld';
    qualityMode=preset;home();dolphinBeat=null;
    return {defaultCamera,site,counts:[quiet.length,early.length,apex.length,landing.length,ended.length].map(n=>n/9),heights:[maxy(early),maxy(apex),maxy(landing)],gap,same,low,nether,projected,clear,blocked,legacy,dryView,broad};
   });
   assert.ok(result.site,JSON.stringify(result));
   assert.ok(result.counts[1]>288&&result.counts[2]>288,JSON.stringify(result));
   assert.equal(result.counts[3],288);assert.equal(result.counts[0],0);assert.equal(result.counts[4],0);
   assert.ok(result.heights[1]>result.heights[0]+.5&&result.heights[0]>result.heights[2],JSON.stringify(result));
   assert.ok(result.gap>=30&&result.gap<=60);assert.equal(result.same,true);
   assert.deepEqual([result.low,result.nether],[0,0]);
   assert.ok(result.projected&&result.clear&&result.blocked&&result.legacy&&result.broad&&!result.dryView,JSON.stringify(result));
   if(shots)for(const [name,t] of [['rise',.38],['apex',.96],['splash',2.08]]){
    await page.evaluate(fixture=>{
     const t=fixture.t;
     speed=0;target=fixture.camera;qualityMode='HD';graphics={...GRAPHICS_PRESETS.HD};prepareDynamicView();
     const now=performance.now()/1000;
     dolphinBeat={world:S,site:dolphinSite(0),started:now-t,next:now+45,cycle:1,roads:roadLookup().roads};
     renderer.update('dynamic',dynamicGeometry(now));renderer.render(now);
    },{t,camera:defaultTarget});
    fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,(touch?'mobile':'desktop')+'-'+name+'.png')});
   }
   await page.evaluate(camera=>{
    target=camera;qualityMode='HD';graphics={...GRAPHICS_PRESETS.HD};
    dolphinBeat={world:S,site:null,next:performance.now()/1000,cycle:0};
   },defaultTarget);
   await page.waitForFunction(()=>dolphinBeat?.site&&dolphinBeat.cycle===1&&dolphinFlightInView(dolphinBeat.site),{},{timeout:10000});
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.ok(await page.evaluate(()=>{dolphinBeat={world:S,next:0,cycle:0,site:null};return batches(()=>drawJumpingDolphin(110)).length===0&&dolphinBeat.cycle===0}));
   assert.deepEqual(errors,[]);await c.close();console.log(JSON.stringify({touch,...result}));
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
