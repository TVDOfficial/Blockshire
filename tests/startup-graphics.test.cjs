'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..');
const modulePath=process.env.BLOCKSHIRE_THREE_MODULE;
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const cdn='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
let server,browser,origin,three;
before(async()=>{
 if(!modulePath)return;
 three=fs.readFileSync(modulePath);
 const allowed=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9-]+\.(js|css|html|svg|webp)$/.test(n)));
 const mime={js:'application/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
 server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!allowed.has(name)){res.writeHead(404).end();return}
  res.writeHead(200,{'content-type':mime[name.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,name)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function pageFor(t,{touch=false,low=false,disableGPU=false,offline=false,response='module'}={}){
 const ctx=await browser.newContext({isMobile:touch,hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1024,height:740},deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 let calls=0,blockedResolve,release;
 const blocked=new Promise(r=>blockedResolve=r),delay=new Promise(r=>release=r);
 t.after(release);
 await ctx.route('**/*',async r=>{
  const url=r.request().url();
  if(url===cdn){calls++;blockedResolve();if((response==='slow'&&calls===1)||response==='stall')await delay;
   if(response==='fail')return r.abort('failed');
   await r.fulfill({body:three,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});return
  }
  if(url.startsWith(origin+'/'))return r.continue();
  return r.abort()
 });
 await ctx.addInitScript(({seed,low,disableGPU})=>{
  seed.offlineEligible=false;seed.offlineAt=Date.now();
  const key='blockshire-save-v2';if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
  if(low)localStorage.setItem(key+'-graphics',JSON.stringify({preset:'Low'}));
  localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
  const ctx=HTMLCanvasElement.prototype.getContext;
  if(disableGPU)HTMLCanvasElement.prototype.getContext=function(type,...args){return /^webgl/.test(type)?null:ctx.call(this,type,...args)};
  for(const [p,methods] of [[window.WebGL2RenderingContext?.prototype,['drawElements','drawArrays']],[CanvasRenderingContext2D.prototype,['putImageData']]]){
   if(!p)continue;
   for(const method of methods){const old=p[method];p[method]=function(...a){if(this.canvas.classList.contains('worldCanvas'))this.canvas.dataset.rendered='1';return old.apply(this,a)}}
  }
  window.startupExposures=[];
  const sample=()=>{
   const l=document.getElementById('loading');if(l?.classList.contains('hidden')){
    const canvases=[...document.querySelectorAll('canvas.worldCanvas')].filter(c=>getComputedStyle(c).visibility==='visible');
    const state={engine:document.getElementById('engine')?.textContent??'',visible:canvases.length,composed:canvases.length===1&&canvases[0].dataset.rendered==='1'};
    if(JSON.stringify(window.startupExposures.at(-1))!==JSON.stringify(state))window.startupExposures.push(state);
   }requestAnimationFrame(sample)
  };requestAnimationFrame(sample)
 },{seed:fixture,low,disableGPU});
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url=origin+'/'+(offline?'?offline=1':'');
 return {page,url,blocked,release,errors,count:()=>calls};
}
async function waitForRenderer(page,name){
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:50000});
 await page.waitForFunction(name=>window.startupExposures.some(e=>e.engine===name),name,{timeout:15000});
 const check=await page.evaluate(()=>({visible:window.startupExposures,world:{name:S.workers[0].name,day:S.day},quality:qualityMode}));
 assert.deepEqual(check.visible,[{engine:name,visible:1,composed:true}]);
 assert.equal(check.world.name,fixture.workers[0].name);
 assert.equal(check.world.day,fixture.day);
 return check
}
for(const touch of [false,true])test((touch?'touch':'desktop')+' cold/delayed Three and warm reload never reveal an interim renderer',{skip:!modulePath,timeout:90000},async t=>{
 const f=await pageFor(t,{touch,response:'slow'}),p=f.page;
 await p.goto(f.url,{waitUntil:'domcontentloaded'});
 await f.blocked;
 const pending=await p.evaluate(()=>{const l=document.querySelector('#loading');const center=document.elementFromPoint(innerWidth/2,innerHeight/2);
  return {shown:!l.classList.contains('hidden'),onTop:l.contains(center),exposed:startupExposures.length}});
 assert.deepEqual(pending,{shown:true,onTop:true,exposed:0},'CDN stalled: brand must still cover world');
 f.release();
 await waitForRenderer(p,'Three.js');
 await p.reload({waitUntil:'domcontentloaded'});
 await waitForRenderer(p,'Three.js');
 assert.deepEqual(f.errors,[]);
});
test('saved Low keeps its preference and offline uses built-in GPU once',{skip:!modulePath,timeout:60000},async t=>{
 const f=await pageFor(t,{touch:true,low:true,offline:true});
 await f.page.goto(f.url,{waitUntil:'domcontentloaded'});
 assert.equal((await waitForRenderer(f.page,'WebGL2 offline')).quality,'Low');
 assert.equal(f.count(),0);assert.deepEqual(f.errors,[]);
});
test('failed Three request and denied WebGL produce composed fallback without hanging',{skip:!modulePath,timeout:60000},async t=>{
 const f=await pageFor(t,{response:'fail',disableGPU:true});
 await f.page.goto(f.url,{waitUntil:'domcontentloaded'});
 await waitForRenderer(f.page,'Canvas 3D fallback');
 assert.equal(f.count(),1);assert.deepEqual(f.errors,[]);
 assert.equal(await f.page.locator('#fatal').isVisible(),false);
});

test('stalled Three module reaches the built-in renderer after its finite deadline',{skip:!modulePath,timeout:60000},async t=>{
 const f=await pageFor(t,{response:'stall'}),p=f.page;
 await p.goto(f.url,{waitUntil:'domcontentloaded'});
 await f.blocked;
 await waitForRenderer(p,'WebGL2 offline');
 f.release();
 await p.waitForTimeout(300);
 assert.deepEqual(await p.evaluate(()=>startupExposures),[{engine:'WebGL2 offline',visible:1,composed:true}]);
 assert.equal(f.count(),1);assert.deepEqual(f.errors,[]);
});
