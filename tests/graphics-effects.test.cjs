'use strict';
const {test,before,after}=require('node:test'),A=require('node:assert/strict');
const {chromium}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const old=require('./fixtures/town-hall-supplies.json'),three=process.env.BLOCKSHIRE_THREE_BUNDLE;
const evidence=process.env.GRAPHICS_EVIDENCE;
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,webglBrowser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html',t=mime[f.split('.').at(-1)];
  if(req.method!=='GET'||!t||!/^[\w.-]+$/.test(f))return res.writeHead(404).end();
  try{const data=await fs.readFile(path.join(app,f));res.writeHead(200,{'Content-Type':t,'Cache-Control':'no-store'}).end(data)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
 if(evidence)await fs.mkdir(evidence,{recursive:true});
});
after(async()=>{await browser?.close();await webglBrowser?.close();if(server)await new Promise(r=>server.close(r))});

async function boot(t,{touch=false,landscape=false,engine='cpu',prefs={preset:'HD'}}={}){
 const w=landscape?568:touch?390:1200,h=landscape?320:touch?844:790;
 if(engine!=='cpu')webglBrowser??=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:[
  '--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await (engine==='cpu'?browser:webglBrowser).newContext({viewport:{width:w,height:h},deviceScaleFactor:1,isMobile:touch,hasTouch:touch,reducedMotion:'no-preference',serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>{
  const url=r.request().url();
  if(engine==='three'&&url==='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js')return r.fulfill({path:three,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
  return new URL(url).origin===origin?r.continue():r.abort();
 });
 const snapshot=structuredClone(old);
 snapshot.offlineEligible=false;snapshot.events=[];snapshot.incoming=null;snapshot.governance.preset='manual';
 snapshot.governance.policies=Object.fromEntries(Object.keys(snapshot.governance.policies).map(k=>[k,false]));
 await ctx.addInitScript(({snapshot,prefs,engine})=>{
  const key='blockshire-save-v2';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(snapshot));
  if(!localStorage.getItem(key+'-graphics'))localStorage.setItem(key+'-graphics',typeof prefs==='string'?prefs:JSON.stringify(prefs));
  localStorage.setItem(key+'-background','off');
  if(engine!=='cpu'){
   window.depthAllocations=[];
   const p=WebGL2RenderingContext.prototype,tex=p.texImage2D;
   p.texImage2D=function(target,level,format,w,h,...args){
    if(format===this.DEPTH_COMPONENT24&&Number.isInteger(w)&&Number.isInteger(h))window.depthAllocations.push([w,h]);
    return tex.apply(this,[target,level,format,w,h,...args]);
   };
   const raf=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=fn=>raf(t=>{if(!window.freezeGraphicsTest||fn.name!=='frame')fn(t)});
  }
 },{snapshot,prefs,engine});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const base=origin+(engine==='cpu'?'/?cpu=1&offline=1':engine==='native'?'/?native=1&offline=1':'/');
 await p.goto(base,{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:45000});
 if(engine!=='cpu')await p.waitForFunction(name=>renderer?.name===name,engine==='three'?'Three.js':'WebGL2 offline');
 await p.evaluate(()=>{speed=0;closeModal();S.autoSkipNight=false;if(window.depthAllocations)window.freezeGraphicsTest=true;});
 const activate=l=>touch?l.tap():l.click();
 const open=async()=>{
  if(touch){await activate(p.locator('#mobileNav [data-mobile-tab="tools"]'));await activate(p.locator('#phoneMenuSettings'))}
  else await activate(p.locator('#quickSettings'));
  await activate(p.getByRole('button',{name:/^Graphics Visual quality/}));
  await p.getByRole('heading',{name:'Graphics',exact:true}).waitFor();
  const advanced=p.locator('.graphics-advanced');
  if(!(await advanced.evaluate(d=>d.open)))await activate(p.getByText('Adjust individual effects',{exact:true}));
  return advanced;
 };
 const preset=name=>activate(p.getByRole('button',{name,exact:true}));
 const choose=(k,v)=>p.locator('#graphics-'+k).selectOption(v);
 const choice=k=>p.locator('#graphics-'+k).inputValue();
 const snapshotSettings=()=>p.evaluate(()=>({preset:qualityMode,label:graphicsLabel(),device:JSON.parse(localStorage.getItem(KEY+'-graphics')),
  world:{version:S.version,time:S.time,r:{...S.r},workers:S.workers.map(w=>w.id),terrain:S.terrainVersion}}));
 return {p,errors,ctx,open,preset,choose,choice,touch,activate,snapshotSettings};
}
const sceneEffects=(p,kind='rain')=>p.evaluate(kind=>{
 target=[0,0,0];distance=55;az=.58;el=.8;
 const day=Array.from({length:168},(_,i)=>i+1).find(d=>atmosphereWindows(d)[kind]!==null);
 S.day=day;S.time=atmosphereWindows(day)[kind]+(kind==='snow'?.36:.42);S.weather=kind==='rain'?'Rain':'Clear';
 const orig=CanvasRenderingContext2D.prototype;
 const tallies={cloudSegments:0,raindrops:0,snowflakes:0,mist:0};
 const calls={rect:orig.rect,lineTo:orig.lineTo,fillRect:orig.fillRect,createRadialGradient:orig.createRadialGradient};
 const before=JSON.stringify([S.weather,S.day,S.time,S.r,ambientWeather(),cropRate()]);
 function measure(f,k){return function(...args){if(this.canvas===weatherCanvas)k(args);return calls[f].apply(this,args)}}
 orig.rect=measure('rect',()=>tallies.cloudSegments++);
 orig.lineTo=measure('lineTo',()=>tallies.raindrops++);
 orig.fillRect=measure('fillRect',args=>{if(args[2]<8&&args[3]<8)tallies.snowflakes++});
 orig.createRadialGradient=measure('createRadialGradient',()=>tallies.mist++);
 try{weatherAt=-Infinity;drawAtmosphere(4000)}
 finally{Object.assign(orig,calls)}
 const stateStill=before===JSON.stringify([S.weather,S.day,S.time,S.r,ambientWeather(),cropRate()]);
 const w=weatherCanvas?.width||0,h=weatherCanvas?.height||0;
 return {...tallies,hidden:weatherCanvas?.hidden??true,w,h,stateStill,weather:ambientWeather()[kind]};
},kind);

test('desktop: presets, legacy overrides and keyboard-selected visual controls survive reload without mutating the world',async t=>{
 const {p,errors,open,preset,choose,choice,snapshotSettings}=await boot(t,{prefs:{preset:'HD',options:{water:false,bloom:true},effects:{particles:'not-a-setting'}}});
 await open();
 A.equal(await p.locator('#graphicsPreferenceStatus').textContent(),'Custom · based on High');
 A.equal(await choice('water'),'off');A.equal(await choice('particles'),'high');
 const world0=await snapshotSettings();
 await preset('Low');
 A.equal(await choice('resolution'),'Low');A.equal(await choice('particles'),'off');
 A.equal(await choice('snowCover'),'off');A.equal(await p.getByRole('button',{name:'Low',exact:true}).getAttribute('aria-pressed'),'true');
 await p.locator('#graphics-clouds').focus();await p.keyboard.press('Home');
 A.equal(await choice('clouds'),'off');A.equal(await p.locator('#graphics-clouds').evaluate(e=>e===document.activeElement),true);
 await choose('particles','high');await choose('fog','off');await choose('snowCover','high');await choose('resolution','Medium');
 A.equal(await p.locator('#graphicsPreferenceStatus').textContent(),'Custom · based on Low');
 const settings=await snapshotSettings();
 A.deepEqual(settings.world,world0.world);
 A.equal(settings.device.preset,'Low');A.deepEqual(settings.device.effects,{clouds:'off',particles:'high',fog:'off',snowCover:'high',resolution:'Medium'});
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});await p.evaluate(()=>{speed=0;closeModal()});
 await open();
 A.equal(await choice('snowCover'),'high');A.equal(await choice('fog'),'off');A.equal(await choice('resolution'),'Medium');A.equal(await choice('water'),'off');
 await preset('Medium');A.equal(await choice('resolution'),'Medium');A.equal(await choice('particles'),'low');A.equal(await choice('clouds'),'low');
 A.deepEqual((await snapshotSettings()).device.effects,{});
 await preset('Auto');A.equal(await choice('resolution'),'Auto');
 await p.getByRole('button',{name:'Reset to High'}).click();
 A.equal(await choice('particles'),'high');A.equal(await choice('water'),'on');
 A.equal(await p.getByRole('button',{name:'High',exact:true}).getAttribute('aria-pressed'),'true');
 A.deepEqual(errors,[]);
});

test('phone: real independent draw controls keep the land and weather, cap costs and honour reduced motion',async t=>{
 const {p,errors,open,preset,choose,snapshotSettings,ctx}=await boot(t,{touch:true,prefs:'{legacy-malformed'});
 await open();
 const measures=await p.locator('[data-graphics-option]').evaluateAll(rows=>rows.map(row=>({w:row.offsetWidth,h:row.offsetHeight,label:row.labels?.length,over:row.getBoundingClientRect().right>innerWidth})));
 A.ok(measures.length>=10&&measures.every(x=>x.w>=44&&x.h>=44&&x.label===1&&!x.over),JSON.stringify(measures));
 await preset('High');const high=await sceneEffects(p);A.ok(high.stateStill&&high.weather>.97&&high.raindrops===28&&high.cloudSegments>0&&high.cloudSegments<=12&&high.mist===1,JSON.stringify(high));
 await choose('particles','low');const lite=await sceneEffects(p);
 A.equal(lite.raindrops,10);A.equal(lite.mist,high.mist);A.equal(lite.cloudSegments,high.cloudSegments);
 await choose('fog','off');const drops=await sceneEffects(p);
 A.equal(drops.mist,0);A.equal(drops.raindrops,lite.raindrops);A.equal(drops.cloudSegments,lite.cloudSegments);
 await choose('clouds','off');const small=await sceneEffects(p);
 A.equal(small.cloudSegments,0);A.equal(small.raindrops,lite.raindrops);A.ok(small.w<high.w&&small.h<high.h);
 await choose('particles','off');
 const disabled=await sceneEffects(p);A.ok(disabled.hidden&&disabled.w===1&&disabled.h===1&&disabled.weather===high.weather&&disabled.stateStill);
 await choose('particles','high');await choose('clouds','low');
 const falling=await sceneEffects(p,'snow');A.ok(falling.snowflakes>0&&falling.cloudSegments>0&&falling.cloudSegments<=6&&falling.stateStill);
 const snow=async()=>p.evaluate(()=>{
  S.day=Array.from({length:84},(_,i)=>i+1).find(d=>atmosphereWindows(d).snow!==null);
  S.weather='Clear';S.time=atmosphereWindows(S.day).snow+.75;
  target=[0,0,0];prepareDynamicView();
  return {verts:batches(drawSnowTraces).length/9,frost:ambientWeather().frost};
 });
 const snowHigh=await snow();A.ok(snowHigh.verts>0&&snowHigh.frost>.97);
 await choose('snowCover','low');const snowLow=await snow();A.ok(snowLow.verts>0&&snowLow.verts<snowHigh.verts&&snowLow.verts<=144);
 await choose('snowCover','off');A.equal((await snow()).verts,0);
 await choose('snowCover','high');
 const saved=(await snapshotSettings()).device;
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.locator('#graphicsMotionNote:not([hidden])').waitFor();
 const reduced=await sceneEffects(p,'snow');
 A.equal(reduced.snowflakes,0);A.ok(reduced.cloudSegments>0&&reduced.cloudSegments<=6);A.equal((await snow()).verts,0);
 A.deepEqual((await snapshotSettings()).device,saved);
 if(evidence){await p.locator('.graphics-advanced summary').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(evidence,'graphics-phone.png')});}
 A.deepEqual(errors,[]);
});

test('short landscape can reach fine controls, recap and Done without sideways scrolling',async t=>{
 const {p,errors,open,choice,snapshotSettings,activate}=await boot(t,{touch:true,landscape:true,prefs:{preset:'Low'}});
 await open();const field=p.locator('#graphics-snowCover');await field.scrollIntoViewIfNeeded();
 A.ok(await field.evaluate(e=>{const b=e.getBoundingClientRect(),p=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return e===p&&b.left>=0&&b.right<=innerWidth&&b.height>=44}));
 await field.selectOption('high');A.equal(await choice('snowCover'),'high');
 A.equal(await p.getByRole('status').filter({hasText:'Custom · based on Low'}).count(),1);
 A.ok(await p.locator('#dialog .window-scroll').evaluate(e=>e.scrollTop>0&&e.scrollHeight>e.clientHeight&&e.scrollWidth<=e.clientWidth+1));
 if(evidence)await p.screenshot({path:path.join(evidence,'graphics-landscape.png')});
 await activate(p.getByRole('button',{name:'Done',exact:true}));
 await p.locator('#modal.show').waitFor({state:'hidden'});
 A.equal((await snapshotSettings()).device.effects.snowCover,'high');
 A.deepEqual(errors,[]);
});

for(const engine of ['native','three'])test('real '+engine+' backbuffer, shadow and water work follow choices and recover after re-enable',{skip:engine==='three'&&!three},async t=>{
 const {p,errors,open,choose,preset}=await boot(t,{engine});
 await open();
 const render=()=>p.evaluate(()=>{
  renderer.render(performance.now()/1000);
  const gl=renderer.surface.getContext('webgl2'),st=renderer.stats?.()||{};
  return {engine:renderer.name,size:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError(),lost:gl.isContextLost(),
   pixelRatio:gpuPixelRatio(),shadow:graphics.shadows,water:graphics.water,alloc:depthAllocations.slice(),textures:st.textures??null};
 });
 const high=await render();
 A.equal(high.error,0);A.equal(high.lost,false);A.equal(high.pixelRatio,1);
 await preset('Low');
 const lite=await render();
 A.equal(lite.shadow,false);A.equal(lite.water,false);A.ok(lite.size[0]<high.size[0]&&lite.size[1]<high.size[1]);A.equal(lite.error,0);
 if(engine==='native')A.ok(lite.alloc.slice(high.alloc.length).filter(([x,y])=>x===1&&y===1).length>=2,JSON.stringify(lite.alloc));
 if(engine==='three')A.ok(lite.textures<high.textures,'Low releases shadow or reflection textures '+JSON.stringify({high,lite}));
 await choose('water','on');await choose('shadows','on');await choose('resolution','HD');
 const final=await render();
 A.equal(final.shadow,true);A.equal(final.water,true);A.deepEqual(final.size,high.size);A.equal(final.engine,high.engine);A.equal(final.error,0);A.equal(final.lost,false);
 if(engine==='native'){const again=final.alloc.slice(lite.alloc.length);A.ok(again.some(([w])=>w===2048)&&again.some(([w])=>w===1024));}
 if(evidence&&engine==='three'){await p.locator('#graphicsPreferences').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(evidence,'graphics-desktop.png')});}
 A.deepEqual(errors,[]);
});
