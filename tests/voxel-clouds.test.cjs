'use strict';
// Real weather overlay in local Chromium; no requests off loopback.
const {test}=require('node:test'),A=require('node:assert/strict'),{chromium}=require('playwright'),
 http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'..'),shots=process.env.BLOCKSHIRE_CLOUD_SHOTS;
test('voxel cloud faces appear in the high sky at ordinary and tactical views, with fixed budgets and dark night colours',{timeout:85000},async()=>{
 const m={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webp:'image/webp'};
 const server=http.createServer((req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  const f=/^\/([\w.-]*)$/.exec(route)?.[1]||'index.html',type=m[f.split('.').at(-1)];
  if(!type||!fs.existsSync(path.join(dir,f)))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type});fs.createReadStream(path.join(dir,f)).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--disable-dev-shm-usage','--disable-gpu']});
  const page=await browser.newPage({viewport:{width:1040,height:690}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await page.locator('#beginGuided').press('Enter');
  await page.locator('#loading.hidden').waitFor({state:'attached'});
  for(const [label,quality,time,zoom,pitch,presetCap] of [['town','HD',13,36,.30,4],['tactical','HD',13,65,.91,4],['low','Low',13,65,.91,2],['night','HD',0,65,.91,4]]){
   const stats=await page.evaluate(({quality,time,zoom,pitch,presetCap})=>{
    speed=0;S.time=time;S.progression.tutorialDismissed=true;closeModal();window.gameHUD.hidePanels();
    window.setGraphicsPreset(quality);target=[0,0,0];distance=zoom;el=pitch;
    const w=canvas.clientWidth,h=canvas.clientHeight,at=4440,picks=[];
    for(let i=0;i<16;i++){
     az=i*Math.PI/8;
     const clouds=worldClouds(w,h,at/1000,presetCap);
     if(clouds.length)picks.push({az,clouds,best:Math.max(...clouds.map(q=>q.fade))});
    }
    if(!picks.length)return {quality:qualityMode,visible:0,player:!!player,w,h,distance,eye:eyePosition(),test:projectionOverlay(w,h)([20,17,-50])};
    const pick=picks.sort((a,b)=>b.best-a.best)[0];az=pick.az;
    const old=ambientWeather;
    ambientWeather=()=>({rain:0,snow:0,fog:0,frost:0,cloud:.55});
    weatherAt=-Infinity;drawAtmosphere(at);ambientWeather=old;
    const proof=weatherCtx.getImageData(0,0,weatherCanvas.width,weatherCanvas.height),colors=new Set();
    let solid=0,inSky=0,below=0,maxAlpha=0,weight=0,red=0;
    for(let y=0;y<proof.height;y++)for(let x=0;x<proof.width;x++){
     const n=(y*proof.width+x)*4,a=proof.data[n+3];
     if(!a)continue;
     if(y>=proof.height*.5)below++;else inSky++;
     maxAlpha=Math.max(maxAlpha,a);
     if(a>=145){solid++;weight++;red+=proof.data[n];colors.add(Math.floor(proof.data[n]/10))}
    }
    const t0=performance.now();
    for(let i=0;i<100;i++){
     const q=worldClouds(w,h,at/1000+i*.02,presetCap);
     paintWorldClouds(weatherCtx,q,.55,.86,w,h);
    }
    const cost=(performance.now()-t0)/100;
    const stable=JSON.stringify(worldClouds(w,h,4.44,presetCap))===JSON.stringify(worldClouds(w,h,4.44,presetCap));
    weatherCtx.clearRect(0,0,w,h);weatherAt=-Infinity;
    ambientWeather=()=>({rain:0,snow:0,fog:0,frost:0,cloud:.55});drawAtmosphere(at);ambientWeather=old;
    return {quality:qualityMode,visible:pick.clouds.length,faces:Math.max(...pick.clouds.map(q=>q.polygons.length)),solid,inSky,below,maxAlpha,tones:colors.size,meanR:red/(weight||1),cost,stable,az:pick.az};
   },{quality,time,zoom,pitch,presetCap});
   A.equal(stats.quality,quality);A.ok(stats.visible>0&&stats.visible<=presetCap,JSON.stringify(stats));
   A.ok(stats.faces>=9&&stats.faces<=(presetCap>2?24:15),JSON.stringify(stats));
   A.ok(stats.inSky>75&&stats.below===0&&stats.stable,JSON.stringify(stats));
   A.ok(stats.maxAlpha>=165&&stats.solid>=50&&stats.tones>=2,JSON.stringify(stats));
   A.ok(stats.meanR>(label==='night'?65:150)&&stats.meanR<(label==='night'?170:250),JSON.stringify(stats));
   A.ok(stats.cost<6,'per refresh budget: '+stats.cost);
   console.log(label,JSON.stringify(stats));
   if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,label+'.png')});}
  }
  const disabled=await page.evaluate(()=>{
   const normal=worldClouds(canvas.clientWidth,canvas.clientHeight,4.44,4).length;
   const save=player;player={firstPerson:true};
   const walk=worldClouds(canvas.clientWidth,canvas.clientHeight,4.44,4).length;player=save;
   const off=worldClouds(canvas.clientWidth,canvas.clientHeight,4.44,0).length;
   distance=17;const close=worldClouds(canvas.clientWidth,canvas.clientHeight,4.44,4).length;
   return {normal,walk,off,close}
  });
  A.ok(disabled.normal>0);A.equal(disabled.walk,0);A.equal(disabled.off,0);A.equal(disabled.close,0);
  A.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(ok=>{server.close(ok);server.closeAllConnections()})}
});
