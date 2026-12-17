'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
test('weather stays bounded and does not affect simulation on desktop or touch',async()=>{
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
   const result=await page.evaluate(()=>{
    speed=0;qualityMode='HD';target=[0,0,0];prepareDynamicView();
    const pickDay=kind=>Array.from({length:84},(_,i)=>i+1).find(d=>atmosphereWindows(d)[kind]!==null);
    S.day=pickDay('rain');S.weather='Rain';S.time=atmosphereWindows(S.day).rain+.5;
    const before=JSON.stringify(S),rain=ambientWeather().rain,crops=cropRate();
    const started=performance.now();for(let i=0;i<15;i++)drawAtmosphere(100000+i*65);
    const cost=(performance.now()-started)/15;
    const same=before===JSON.stringify(S);
    S.day=pickDay('fog');S.time=atmosphereWindows(S.day).fog+.4;const fog=ambientWeather().fog;
    const noHit=getComputedStyle(weatherCanvas).pointerEvents==='none'&&!document.elementsFromPoint(innerWidth/2,innerHeight/2).includes(weatherCanvas);
    S.day=pickDay('snow');S.weather='Clear';const start=atmosphereWindows(S.day).snow;
    S.time=start+.36;const snow=ambientWeather().snow;
    S.time=start+.75;const frost=batches(drawSnowTraces).length/9,peak=ambientWeather().frost;
    S.time=start+1.40;const melt=ambientWeather().frost;
    S.time=start+2.1;const gone=ambientWeather().frost;
    S.time=start+.75;qualityMode='Low';const low=batches(drawSnowTraces).length;
    S.realm='Nether';drawAtmosphere(103000);const nether=[ambientWeather().snow,weatherCanvas.hidden];
    S.realm='End';drawAtmosphere(103100);const end=weatherCanvas.hidden;
    S.realm='Overworld';qualityMode='HD';S.time=start+.36;drawAtmosphere(104000);
    return {rain,crops,cost,same,noHit,fog,end,snow,frost,peak,melt,gone,low,nether};
   });
   assert.equal(result.rain,1);assert.equal(result.crops,1.25);
   assert.equal(result.same,true);assert.equal(result.noHit,true);assert.ok(result.fog>.9);assert.equal(result.end,true);
   assert.equal(result.snow,1);assert.ok(result.frost>0&&result.frost<=972);assert.equal(result.peak,1);
   assert.ok(result.melt>0&&result.melt<1);assert.equal(result.gone,0);assert.equal(result.low,0);
   assert.deepEqual(result.nether,[0,true]);assert.ok(result.cost<30,JSON.stringify(result));
   console.log(phone?'mobile':'desktop',result);
   if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,(phone?'weather-phone':'weather-desktop')+'.png')})}
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await page.evaluate(()=>{S.time=atmosphereWindows(S.day).snow+.75;return batches(drawSnowTraces).length}),0);
   await page.emulateMedia({reducedMotion:'no-preference'});
   const old=structuredClone(require('./fixtures/camp-road-pocket.json').snapshot);
  old.offlineEligible=false;old.events=[];old.progression.tutorialDismissed=true;
   await c.addInitScript(save=>{
    if(sessionStorage.getItem('weather-legacy'))return;
    sessionStorage.setItem('weather-legacy','1');localStorage.setItem('blockshire-save-v2',JSON.stringify(save));
   },old);
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#loading.hidden').waitFor({state:'attached'});
   const click=l=>phone?l.tap():l.click();
   for(const condition of ['Rain','Fog']){
    const p=await page.evaluate(condition=>{
      closeModal();window.gameHUD.hidePanels();speed=0;qualityMode='HD';S.weather=condition==='Rain'?'Rain':'Clear';
      const kind=condition.toLowerCase();S.day=Array.from({length:84},(_,i)=>i+1).find(d=>atmosphereWindows(d)[kind]!==null);
      S.time=atmosphereWindows(S.day)[kind]+.4;
      const b=S.buildings.find(q=>q.id===1&&q.type==='house'),y=foundationHeight(b.x,b.z,specs.house.size);
      target=[b.x,y+1,b.z];distance=18;az=.55;el=.58;
      const c=$('view').getBoundingClientRect(),q=projectionOverlay(c.width,c.height)(target);
      weatherAt=-Infinity;drawAtmosphere(performance.now());
      const {width,height}=weatherCanvas,alpha=weatherCtx.getImageData(Math.floor(width/2),Math.floor(height*.5),1,1).data[3];
      return {x:c.left+q[0],y:c.top+q[1],picked:pickWorld(q[0],q[1]),weather:ambientWeather()[condition.toLowerCase()],
       blocks:document.elementFromPoint(c.left+q[0],c.top+q[1])===weatherCanvas,alpha,
       version:S.version,worker:S.workers[0].name,home:b.id};
    },condition);
    assert.equal(p.version,2);assert.equal(p.worker,old.workers[0].name);
    assert.equal(p.home,1);assert.equal(p.picked?.kind,'building');assert.equal(p.picked?.id,1);assert.ok(p.weather>.9);
    assert.equal(p.blocks,false);
    assert.ok(p.alpha<115,'weather must not obscure the middle of the playable scene');
    if(phone)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);
    await page.locator('#selection .housing-occupancy').waitFor({state:'visible'});
    await click(page.locator('#mobileNav [data-mobile-tab="build"]'));
    await page.locator('#buildDock.mobile-open').waitFor({state:'visible'});
   }
   if(!phone){
    const report=await page.evaluate(()=>{
     const original=S,originalRandom=Math.random;
     const out={},days=224,counts={rain:0,fog:0,snow:0,wetDay:0},max={rain:0,fog:0,snow:0,frost:0};
     let total=0,affected=0,night=0,nonwinterSnow=0;
     try{
      S=JSON.parse(JSON.stringify(original));S.realm='Overworld';
      for(const seed of [17,117,917,1917]){
       let r=seed;
       Math.random=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296};
       for(let d=1;d<=days;d++){
        S.day=d;seasonDay();if(weatherType()==='Rain')counts.wetDay++;
        const exposure={rain:0,fog:0,snow:0,frost:0};
        for(let i=0;i<288;i++){
         S.time=(i+.5)/12;
         const w=ambientWeather();
         let any=false;
         for(const key of Object.keys(exposure))if(w[key]>0){exposure[key]++;any=true}
         if(any){affected++;if(S.time<6||S.time>=19)night++}
         if(w.snow>0&&seasonName()!=='Winter')nonwinterSnow++;
         total++;
        }
        for(const k of Object.keys(counts))if(k!=='wetDay'&&exposure[k])counts[k]++;
        for(const k of Object.keys(max))max[k]=Math.max(max[k],exposure[k]/12);
       }
      }
      S.weather='Rain';
      S.day=Array.from({length:224},(_,i)=>i+1).find(d=>atmosphereWindows(d).rain!==null);
      const rain=atmosphereWindows(S.day).rain;
      for(const speed of [1,2,4]){
       S.time=rain;let seconds=0;
       while(S.time<rain+1.5&&seconds<60){advanceClock(.25*speed);seconds+=.25}
       out[speed]=seconds;
      }
      return {days:days*4,counts,max,clear:1-affected/total,night,nonwinterSnow,speed:out};
     }finally{S=original;Math.random=originalRandom}
    });
    console.log('Weather scheduler',JSON.stringify(report));
    assert.ok(report.clear>.97&&report.night===0&&report.nonwinterSnow===0);
    assert.ok(report.counts.rain/report.days>.08&&report.counts.rain/report.days<.20);
    assert.ok(report.counts.fog/report.days>.08&&report.counts.fog/report.days<.20);
    assert.ok(report.counts.snow/report.days>.01&&report.counts.snow/report.days<.06);
    for(const [k,cap] of Object.entries({rain:1.5,fog:.85,snow:.75,frost:1.8}))assert.ok(report.max[k]<=cap+.084,k);
    for(const [k,seconds] of Object.entries({1:48,2:24,4:12}))assert.ok(Math.abs(report.speed[k]-seconds)<=.25);
   }
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
