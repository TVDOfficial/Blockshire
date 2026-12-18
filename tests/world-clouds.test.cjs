'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
test('cloud pixels track world panning and disappear in close views',async()=>{
 const root=path.join(__dirname,'..'),shots=process.env.CLOUD_SHOTS;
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
    speed=0;S.time=12;S.weather='Clear';qualityMode='HD';distance=55;target=[0,0,0];az=.58;el=.8;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const draw=time=>{
     drawAtmosphere(time);
     if(!weatherCanvas)return new Uint8ClampedArray();
     return weatherCtx.getImageData(0,0,weatherCanvas.width,weatherCanvas.height).data;
    };
    const alpha=px=>px.filter((v,i)=>i%4===3&&v>0).length;
    const a=draw(4000);target=[2,0,1];const b=draw(4000+210);
    let changed=0;for(let i=3;i<a.length;i+=4)if(a[i]!==b[i])changed++;
    const stable=typeof worldClouds==='function'&&(()=>{
     target=[0,0,0];const f=worldClouds(w,h,4,4);
     target=[2,0,1];const g=worldClouds(w,h,4,4);
     return f.some(p=>g.some(q=>q.i===p.i&&q.j===p.j&&Math.hypot(p.x-q.x,p.y-q.y)>5));
    })();
    distance=12;const close=alpha(draw(4500));
    distance=55;target=[0,0,0];const visible=alpha(draw(4750));
    graphicsEffects.clouds='off';const disabled=alpha(draw(5000));delete graphicsEffects.clouds;
    const clickThrough=!document.elementsFromPoint(w/2,h/2).includes(weatherCanvas);
    return {visible,changed,stable,close,disabled,clickThrough};
   });
   console.log(phone?"phone":"desktop",result);
   assert.ok(result.visible>10,JSON.stringify(result));
   assert.equal(result.close,0,'no cloud pixels in the close camera');
   assert.ok(result.changed>10&&result.stable,'same world cloud reprojects on pan');
   assert.equal(result.clickThrough,true);assert.equal(result.disabled,0);
   if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,(phone?'cloud-phone':'cloud-desktop')+'.png')})}
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
