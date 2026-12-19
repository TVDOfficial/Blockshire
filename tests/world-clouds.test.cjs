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
    weatherAt=-Infinity;const a=draw(4000);target=[2,0,1];weatherAt=-Infinity;const b=draw(4000);
    let changed=0;for(let i=3;i<a.length;i+=4)if(a[i]!==b[i])changed++;
    // Freeze wind; compare the same procedural cloud ID, then measure the
    // centroid of its projected faces, not the immutable world-space anchor.
    const panProof=(()=>{
     const center=({polygons})=>{
      const points=polygons.flatMap(f=>f.points);
      return [0,1].map(i=>points.reduce((n,p)=>n+p[i],0)/points.length)
     };
     target=[0,0,0];const f=worldClouds(w,h,4,4);
     const expected=f.map(p=>projectionOverlay(w,h)([p.x,p.y,p.z]));
     target=[2,0,1];const g=worldClouds(w,h,4,4);
     return f.map((p,i)=>{
      const q=g.find(q=>q.i===p.i&&q.j===p.j);
      if(!q)return null;
      const before=center(p),after=center(q),next=projectionOverlay(w,h)([q.x,q.y,q.z]);
      const actual=[after[0]-before[0],after[1]-before[1]];
      const reference=[next[0]-expected[i][0],next[1]-expected[i][1]];
      return {id:[p.i,p.j],fixed:p.x===q.x&&p.y===q.y&&p.z===q.z,
       movement:Math.hypot(...actual),alignment:actual[0]*reference[0]+actual[1]*reference[1]};
     }).filter(Boolean);
    })();
    distance=12;const close=alpha(draw(4500));
    distance=55;target=[0,0,0];const visible=alpha(draw(4750));
    graphicsEffects.clouds='off';const disabled=alpha(draw(5000));delete graphicsEffects.clouds;
    const clickThrough=!document.elementsFromPoint(w/2,h/2).includes(weatherCanvas);
    return {visible,changed,panProof,close,disabled,clickThrough};
   });
   console.log(phone?"phone":"desktop",result);
   assert.ok(result.visible>10,JSON.stringify(result));
   assert.equal(result.close,0,'no cloud pixels in the close camera');
   assert.ok(result.changed>10&&result.panProof.some(p=>p.fixed&&p.movement>5&&p.alignment>0),'same world cloud reprojects on pan: '+JSON.stringify(result.panProof));
   assert.equal(result.clickThrough,true);assert.equal(result.disabled,0);
   if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,(phone?'cloud-phone':'cloud-desktop')+'.png')})}
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
