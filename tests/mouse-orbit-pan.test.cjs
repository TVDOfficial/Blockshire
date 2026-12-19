/* Loopback-only browser regression, with disposable v2 fixtures.
   CHROMIUM_PATH=... node --test tests/walk-controls.test.cjs */
'use strict';
const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
const assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const {createServer}=require('node:http'), fs=require('node:fs'), path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,origin,browser;

before(async()=>{
 server=createServer((req,res)=>{
  const name=new URL(req.url,'http://loopback').pathname.slice(1)||'index.html';
  if(!/^[a-z0-9-]+\.(html|js|css|svg|webp)$/i.test(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(withFixtureUnlocks(name,fs.readFileSync(path.join(root,name))))}
  catch(_){res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();await new Promise(resolve=>server.close(resolve))});

async function start(t,{width,height,touch,deny=false,seed=fixture}){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',hasTouch:touch,isMobile:touch});
 t.after(()=>context.close());
 const external=[],errors=[];
 await context.route('**/*',r=>{
  if(new URL(r.request().url()).origin===origin)return r.continue();
  external.push(r.request().url());return r.abort()
 });
 await context.addInitScript(({seed,deny})=>{
  if(seed&&!localStorage.getItem('blockshire-save-v2')){
   seed.offlineEligible=false;seed.offlineAt=Date.now();
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed))
  }
  localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
  window.walkProbe={capture:0,locks:0,media:0};
  const lock=HTMLCanvasElement.prototype.requestPointerLock;
  HTMLCanvasElement.prototype.requestPointerLock=function(...args){
   window.walkProbe.locks++;
   return deny?Promise.reject(new DOMException('Fixture denies lock','NotAllowedError')):lock.apply(this,args)
  };
  const capture=Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture=function(...args){
   if(this.id==='view')window.walkProbe.capture++;
   return capture.apply(this,args)
  };
  if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=()=>{
   window.walkProbe.media++;return Promise.reject(new Error('No physical camera for test'));
  };
 },{seed,deny});
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(10000);
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{speed=0;closeModal()});
 return {page,context,external,errors}
}


const cam=p=>p.evaluate(()=>({target:[...target],az,el,distance,mode,rotation,line:lineDraw?.cells.size||0,buildings:S.buildings.length,r:{...S.r}}));
async function dragMouse(p,button,a,b){
 await p.mouse.move(a.x,a.y);await p.mouse.down({button});
 await p.mouse.move(b.x,b.y,{steps:8});await p.mouse.up({button});
}
test('desktop right drag orbits, left drag pans, click still inspects; no native menu on world',async t=>{
 const {page:p,errors}=await start(t,{width:1280,height:800,touch:false});
 const initial=await cam(p),a={x:700,y:390},b={x:760,y:420};
 await p.evaluate(()=>{window.contextMarks=[];window.addEventListener('contextmenu',e=>window.contextMarks.push({cancelled:e.defaultPrevented,trusted:e.isTrusted}))});
 await dragMouse(p,'right',a,b);
 const rotated=await cam(p);assert.ok(Math.abs(rotated.az-initial.az)>.1&&Math.abs(rotated.el-initial.el)>.05);
 assert.deepEqual(rotated.target,initial.target);assert.deepEqual(rotated.r,initial.r);
 await dragMouse(p,'left',a,b);
 const panned=await cam(p);assert.notDeepEqual(panned.target,rotated.target);assert.deepEqual([panned.az,panned.el],[rotated.az,rotated.el]);
 await p.mouse.click(700,390,{button:'right'});
 assert.ok((await p.evaluate(()=>window.contextMarks)).some(e=>e.cancelled&&e.trusted));
 assert.deepEqual(await cam(p),panned);
 const site=await p.evaluate(()=>{
  const w=workers()[0],head=workerCameraPoint(w);target=head;distance=10;az=.3;el=.5;
  const r=canvas.getBoundingClientRect(),cx=r.width/2,cy=r.height/2;
  return {x:cx,y:cy,id:pickWorld(cx,cy)?.id,w:w.id};
 });
 assert.equal(site.id,site.w);await p.mouse.click(site.x,site.y);
 assert.equal(await p.evaluate(()=>selected?.id),site.w);assert.deepEqual(errors,[]);
});
const nav=p=>p.locator('#mobileNav [data-mobile-tab=build]');
async function openPlan(p,type){
 await nav(p).click();
 if(type==='road')await p.locator('#tabs').getByRole('button',{name:'Roads',exact:true}).click();
 await p.locator("#tiles [onclick=\"choose('"+type+"')\"]").click();
 await p.waitForFunction(type=>mode===type,type);
}
async function visibleSite(p,type,span=0){
 return p.evaluate(({type,span})=>{
  const off=specs[type].size%2===0?.5:0;
  const rect=canvas.getBoundingClientRect();
  for(let x=-7+off;x<=7;x++)for(let z=-7+off;z<=7;z++){
   if(canBuild(type,x,z)||span&&Array.from({length:span},(_,i)=>i+1).some(i=>canBuild(type,x+i,z)))continue;
   target=[x+span/2,ground(x,z),z];az=.4;el=.87;distance=18;
   const project=projectionOverlay(rect.width,rect.height);
   const get=ix=>{const q=project([ix,ground(ix,z),z]);if(!q)return null;const [px,py]=q;const hit=placementPoint(type,rayGround(px,py));return document.elementFromPoint(px,py)===canvas&&hit?.x===ix&&hit.z===z?{x:px,y:py}:null};
   const a=get(x),b=get(x+span);if(a&&b)return {a,b,x,z};
  }
  return null;
 },{type,span});
}
test('desktop placement keeps left clicks, R, right orbit, and capture cancellation distinct',async t=>{
 const {page:p,errors}=await start(t,{width:1280,height:800,touch:false});
 await p.evaluate(()=>{devOptions.unlocks=true;S.r.wood=120;S.r.stone=80;renderUI()});
 await openPlan(p,'house');const initial=await cam(p);
 await dragMouse(p,'right',{x:700,y:360},{x:760,y:395});
 const orbit=await cam(p);assert.ok(Math.abs(orbit.az-initial.az)>.1);assert.equal(orbit.mode,'house');assert.equal(orbit.rotation,initial.rotation);
 await dragMouse(p,'left',{x:700,y:360},{x:760,y:395});
 const pan=await cam(p);assert.notDeepEqual(pan.target,orbit.target);assert.equal(pan.az,orbit.az);assert.deepEqual(pan.r,initial.r);
 await p.keyboard.press('r');assert.equal((await cam(p)).rotation,1);
 const site=await visibleSite(p,'house');assert.ok(site);await p.mouse.move(site.a.x,site.a.y);await p.mouse.down();
 await p.evaluate(()=>canvas.releasePointerCapture(drag.id));await p.mouse.move(site.a.x+1,site.a.y,{steps:2});
 await p.waitForFunction(()=>!drag);await p.mouse.up();
 assert.equal((await cam(p)).buildings,initial.buildings);assert.deepEqual((await cam(p)).r,initial.r);
 await p.mouse.click(site.a.x,site.a.y);
 const b=await p.evaluate(({x,z})=>S.buildings.find(q=>q.type==='house'&&q.x===x&&q.z===z),site);
 assert.equal(b.rotation,1);assert.equal((await cam(p)).buildings,initial.buildings+1);assert.equal((await cam(p)).r.wood,initial.r.wood-b.paidCost.wood);
 assert.deepEqual(errors,[]);
});
test('desktop road left draw still opens explicit confirmation; Shift left pans and Esc cancels without cost',async t=>{
 const {page:p,errors}=await start(t,{width:1280,height:800,touch:false});
 await p.evaluate(()=>{devOptions.unlocks=true;renderUI()});await openPlan(p,'road');
 const line=await visibleSite(p,'road',2);assert.ok(line);const initial=await cam(p);
 await p.keyboard.down('Shift');await dragMouse(p,'left',line.a,line.b);await p.keyboard.up('Shift');
 const panned=await cam(p);assert.notDeepEqual(panned.target,initial.target);assert.equal(panned.line,0);
 const draw=await visibleSite(p,'road',2);assert.ok(draw);await dragMouse(p,'left',draw.a,draw.b);
 await p.getByRole('heading',{name:/path.*tiles?/i}).waitFor();
 assert.deepEqual((await cam(p)).r,initial.r);
 await p.getByRole('button',{name:'Clear selection',exact:true}).click();
 assert.equal((await cam(p)).line,0);assert.equal((await cam(p)).buildings,initial.buildings);
 await p.keyboard.press('Escape');assert.equal((await cam(p)).mode,null);assert.deepEqual(errors,[]);
});
async function showControls(p,touch=false){
 const tap=l=>touch?l.tap():l.click();
 if(touch){
  await tap(p.locator('#mobileNav [data-mobile-tab=tools]'));
  await tap(p.locator('#phoneMenuSettings'));
 }else await tap(p.locator('#quickSettings'));
 await tap(p.getByRole('button',{name:/Controls & tutorials/}));
 await p.getByRole('heading',{name:'Controls',exact:true}).waitFor();
}
test('Settings changes both desktop directions immediately and remembers the choice after reload',async t=>{
 const {page:p,errors}=await start(t,{width:1280,height:800,touch:false});
 await showControls(p);const option=p.getByLabel('Mouse drag layout',{exact:true});
 assert.equal(await option.inputValue(),'pan-left');
 assert.match(await p.locator('#mouseDragHelp').innerText(),/Left-drag to pan/);
 await option.focus();await p.keyboard.press('End');await p.keyboard.press('Enter');
 assert.equal(await option.inputValue(),'orbit-left');
 assert.match(await p.locator('#mouseDragHelp').innerText(),/Left-drag to orbit/);
 await p.getByRole('button',{name:'Back to game',exact:true}).click();
 const initial=await cam(p),a={x:700,y:390},b={x:760,y:430};
 await dragMouse(p,'left',a,b);const orbit=await cam(p);
 assert.ok(Math.abs(orbit.az-initial.az)>.1);assert.deepEqual(orbit.target,initial.target);
 await dragMouse(p,'right',a,b);const pan=await cam(p);
 assert.equal(pan.az,orbit.az);assert.notDeepEqual(pan.target,orbit.target);
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});await showControls(p);
 assert.equal(await option.inputValue(),'orbit-left');
 assert.match(await p.locator('#mouseDragHelp').innerText(),/Left-drag to orbit/);
 assert.deepEqual(errors,[]);
});
test('The mouse layout control fits small phones without overriding touch drag',async t=>{
 const {page:p,errors}=await start(t,{width:320,height:568,touch:true});
 await showControls(p,true);const option=p.getByLabel('Mouse drag layout',{exact:true});
 await option.scrollIntoViewIfNeeded();
 assert.ok(await option.evaluate(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.height>=44}));
 await option.selectOption('orbit-left');
 assert.match(await p.locator('#mouseDragHelp').innerText(),/Left-drag to orbit/);
 await p.getByRole('button',{name:'Back to game',exact:true}).tap();
 const initial=await cam(p);
 const cdp=await p.context().newCDPSession(p),touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 await touch('touchStart',[{x:160,y:310}]);
 await touch('touchMove',[{x:200,y:345}]);
 await touch('touchEnd',[]);
 const after=await cam(p);
 assert.equal(after.az,initial.az);assert.notDeepEqual(after.target,initial.target);
 assert.deepEqual(errors,[]);
});
