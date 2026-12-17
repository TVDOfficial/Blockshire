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
    S.weather='Rain';S.time=14;
    const before=JSON.stringify(S),rain=ambientWeather().rain,crops=cropRate();
    const started=performance.now();for(let i=0;i<15;i++)drawAtmosphere(100000+i*65);
    const cost=(performance.now()-started)/15;
    const same=before===JSON.stringify(S);
    const fogDay=Array.from({length:28},(_,i)=>i+1).find(d=>hash(d,41,841)<.40);
    S.day=fogDay;S.time=6;const fog=ambientWeather().fog;
    const noHit=getComputedStyle(weatherCanvas).pointerEvents==='none'&&!document.elementsFromPoint(innerWidth/2,innerHeight/2).includes(weatherCanvas);
    const day=Array.from({length:7},(_,i)=>22+i).find(d=>hash(d,29,841)<.23);
    S.day=day;S.weather='Clear';S.time=8;const snow=ambientWeather().snow;
    S.time=11;const frost=batches(drawSnowTraces).length/9,peak=ambientWeather().frost;
    S.time=13;const melt=ambientWeather().frost;S.time=17;const gone=ambientWeather().frost;
    S.time=11;qualityMode='Low';const low=batches(drawSnowTraces).length;
    S.realm='Nether';drawAtmosphere(103000);const nether=[ambientWeather().snow,weatherCanvas.hidden];
    S.realm='End';drawAtmosphere(103100);const end=weatherCanvas.hidden;
    S.realm='Overworld';qualityMode='HD';S.time=8;drawAtmosphere(104000);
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
   assert.equal(await page.evaluate(()=>{S.time=11;return batches(drawSnowTraces).length}),0);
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
      if(condition==='Fog')S.day=Array.from({length:7},(_,i)=>i+1).find(d=>hash(d,41,841)<.4);
      S.time=condition==='Rain'?14:6;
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
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
