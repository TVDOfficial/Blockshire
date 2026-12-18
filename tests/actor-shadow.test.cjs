'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const three=process.env.BLOCKSHIRE_THREE_BUNDLE;
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;

before(async()=>{
 server=http.createServer(async(req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const content=mime[f.split('.').at(-1)];
  if(req.method!=='GET'||!content||!/^[\w.-]+$/.test(f))return res.writeHead(404).end();
  try{
   const b=await fs.readFile(f==='three-under-test.js'?three:path.join(app,f));
   res.writeHead(200,{'Content-Type':content,'Cache-Control':'no-store'}).end(b);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:[
  '--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking'
 ]});
});
after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))});

async function measure(t,touch,engine){
 const ctx=await browser.newContext({
  viewport:touch?{width:390,height:844}:{width:800,height:560},deviceScaleFactor:1,isMobile:touch,hasTouch:touch,
  reducedMotion:'reduce',serviceWorkers:'block'
 });
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(()=>{
  localStorage.setItem('blockshire-save-v2-background','off');
  localStorage.setItem('blockshire-save-v2-graphics','{"preset":"HD"}');
  localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
  let seed=1330701;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>raf(m=>{if(!window.holdShadowTest||fn.name!=='frame')fn(m)});
 });
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:40000});
 const start=page.getByRole('button',{name:'Start guided game',exact:true});
 if(await start.count())await (touch?start.tap():start.click());
 const report=await page.evaluate(async({engine,touch})=>{
  window.holdShadowTest=true;closeModal();S.autoSkipNight=false;S.weather='Clear';S.time=12;detailOrigin=[0,0];speed=1;
  graphics.shadows=false;graphics.water=false;graphics.bloom=false;
  let start;
  for(let z=-10;z<=10&&!start;z++)for(let x=-10;x<=10&&!start;x++){
   const y=supportHeight(x,z,.33),s=[-3,-2,-1,0,1,2,3];
   if(y>=-.25&&s.every(a=>s.every(b=>Math.abs(supportHeight(x+a,z+b,.33)-y)<.06)))start={x,z,y};
  }
  if(!start)throw Error('No level area in the deterministic new game');
  const surface=document.createElement('canvas');
  const T=engine==='three'?await import('/three-under-test.js'):null;
  const r=T?makeThree(T,surface):makeNative(surface);
  const gl=surface.getContext('webgl2');
  const version=gl.getParameter(gl.VERSION);
  // Count actual depth batches, not FPS. The world may not redraw town geometry
  // merely because an animated pose is uploaded.
  const counts={town:0,moving:0};
  let area=null;
  const viewport=gl.viewport;
  gl.viewport=function(x,y,w,h){area=[w,h];return viewport.call(this,x,y,w,h)};
  const draw=gl.drawArrays;
  gl.drawArrays=function(...a){
   if(area&&area[0]===area[1]){
    if(area[0]===2048)counts.town++;
    else if(area[0]===1024)counts.moving++;
   }
   return draw.apply(this,a)
  };
  const get=(x,y)=>{
   const bytes=new Uint8Array(4);
   gl.readPixels(Math.round(x),surface.height-Math.round(y)-1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
   return (bytes[0]+bytes[1]+bytes[2])/3;
  };
  const readPoints=coords=>{
   const camera=projectionOverlay(surface.width,surface.height);
   return coords.map(p=>{const hit=camera(p);return get(hit[0],hit[1])});
  };
  const groundGeometry=batches(()=>cube(start.x,start.y-.4,start.z,28,.4,28,'#78a367'));
  const empty=new Float32Array(0);
  r.update('terrain',groundGeometry);
  const staff=[
   {role:'Builder',gender:'female',skinTone:2,hairColor:1,hairStyle:1,heading:2.26,turn:true,distance:touch?6.5:5.4},
   {role:'Woodcutter',gender:'male',skinTone:2,hairColor:1,hairStyle:2,heading:1.82,distance:touch?13:5.4},
   {role:'Forager',gender:'female',skinTone:2,hairColor:1,hairStyle:2,heading:2.76,distance:touch?38:5.4,far:touch}
  ];
  const results=[];
  for(const profile of staff){
   const w=Object.assign(newWorker(10),profile),series=[];
   for(const shadows of [false,true]){
    graphics.shadows=shadows;r.update('objects',empty);const row=[];
    for(let i=0;i<14;i++){
     const t=2+i/24,phi=profile.heading+(profile.turn?(i-7)*.025:0),u=(i-7)*.073;
     w.x=start.x+Math.sin(phi)*u;w.z=start.z+Math.cos(phi)*u;w.angle=phi;w.walkDistance=.15+i*.073;
     S.elapsed=38+t;w.movedAt=S.elapsed;poseCache.clear();
     const base=supportHeight(w.x,w.z,.33),bob=Math.abs(Math.cos(w.walkDistance*6.8))*.035;
     target=[w.x,base+.86,w.z];az=phi+Math.PI;el=profile.far?.58:profile.distance>10?.42:.10;distance=profile.distance;
     prepareDynamicView();
     r.update('dynamic',batches(()=>profile.far?farWorker(w):actor(w,t)));
     r.render(t);
     const c=Math.cos(phi),s=Math.sin(phi),back=profile.far?-.140:-.160;
     const heights=profile.far?[.21,.29,.39,.49,.58]:[.68,.74,.80,.86,.92,.97,1.01];
     row.push(readPoints(heights.flatMap(y=>[-.15,-.10,-.05,0,.05,.10,.15].map(x=>
      [w.x+x*c+back*s,base+(profile.far?0:bob)+y,w.z-x*s+back*c]))));
    }
    series.push(row);
   }
   // Subtract the same no-shadow pose to separate material/occlusion from the
   // shadow term. Robust average is not dominated by one exact edge pixel.
   const signal=series[1].map((row,i)=>row.map((q,j)=>q-series[0][i][j]));
   const changes=signal.slice(1).flatMap((row,i)=>row.map((q,j)=>Math.abs(q-signal[i][j])));
   results.push({role:profile.role,mean:changes.reduce((a,b)=>a+b,0)/changes.length,peak:Math.max(...changes)});
  }
  const w=Object.assign(newWorker(10),staff[0],{x:start.x,z:start.z,angle:2.26,walkDistance:.5,movedAt:40});
  S.elapsed=40;az=.94;el=.74;distance=7.1;target=[w.x,start.y+.20,w.z];
  const testGround=[.15,.30,.45,.60,.75,.90,1.05,1.20,1.35,1.50].flatMap(x=>
   [-1.2,-1.05,-.9,-.75,-.6,-.45,-.3,-.15,0,.15].map(z=>[w.x+x,start.y+.005,w.z+z]));
  const groundShade=(a,b)=>({max:Math.max(...a.map((v,i)=>v-b[i])),points:a.filter((v,i)=>v-b[i]>10).length});
  graphics.shadows=true;r.update('objects',empty);r.update('dynamic',empty);r.render(5);
  const originalGround=readPoints(testGround);
  const pose=batches(()=>actor(w,5));
  const depths=[];
  for(let i=0;i<3;i++){
   counts.town=counts.moving=0;
   r.update('dynamic',pose);r.render(5.2+i*.05);
   depths.push({...counts});
  }
  const withWorker=readPoints(testGround);
  counts.town=counts.moving=0;r.render(6.2);const unchanged={...counts};
  r.update('dynamic',empty);r.render(6.25);
  const clear=readPoints(testGround);
  // Keep a real static occluder as well as the dynamic walker.
  r.update('objects',batches(()=>cube(w.x-.30,start.y,w.z+.25,.52,1.65,.50,'#575b5c')));
  r.render(6.30);const withWall=readPoints(testGround);
  graphics.shadows=false;counts.town=counts.moving=0;r.render(6.4);
  const low={...counts},texturesOff=r.stats?.().textures;
  graphics.shadows=true;r.update('dynamic',pose);r.render(6.45);
  const restored={...counts},texturesOn=r.stats?.().textures;
  const matrix={version,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],glError:gl.getError(),lost:gl.isContextLost(),
   results,depths,unchanged,low,restored,texturesOff,texturesOn,
   walker:groundShade(originalGround,withWorker),wall:groundShade(clear,withWall),
   staleGround:Math.max(...clear.map((q,i)=>Math.abs(q-originalGround[i])))};
  r.dispose?.();
  return matrix;
 },{engine,touch});
 assert.deepEqual(errors,[]);
 return report;
}

for(const [name,touch,engine] of [
 ['desktop Three.js WebGL2',false,'three'],['mobile Three.js WebGL2',true,'three'],
 ['mobile Native WebGL2',true,'native']
]){
 test(name+': steady walking shade, still casts, no stale depth or added static work',
  {skip:engine==='three'&&!three,timeout:120000},async t=>{
  const r=await measure(t,touch,engine);
  t.diagnostic(JSON.stringify(r));
  assert.match(r.version,/^WebGL 2\./);
  assert.deepEqual(r.buffer,touch?[390,844]:[800,560]);
  for(const {role,mean} of r.results)assert.ok(mean<6,role+' flashes between the moving depth and current pose: '+mean);
  assert.ok(r.walker.max>12&&r.walker.points>=3,'a visible useful worker silhouette remains on the ground');
  assert.ok(r.wall.max>12&&r.wall.points>=3,'the static scene still casts a ground shadow');
  assert.ok(r.staleGround<1,'removing the animated object must also remove its depth');
  assert.ok(r.depths.every(p=>p.town===0&&p.moving>0),'upload a moving pose without redrawing the world map');
  assert.deepEqual(r.unchanged,{town:0,moving:0});
  assert.deepEqual(r.low,{town:0,moving:0});
  assert.ok(r.restored.town>0&&r.restored.moving>0);
  if(engine!=='native')assert.ok(r.texturesOn>r.texturesOff,'shadow textures are released on Low and rebuilt on enable');
  assert.ok(!r.lost);assert.equal(r.glError,0);
 });
}
