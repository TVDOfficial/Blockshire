const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
/* Local browser regression. npm i --no-save playwright; npx playwright install chromium.
 * Run: node --test tests/mobile-build-gestures.test.cjs
 * Optional: BLOCKSHIRE_DIR=... CHROMIUM_PATH=...
 * The browser never connects to the hosted game, and every save is disposable.
 */
'use strict'
const { chromium } = require('playwright');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.resolve(process.env.BLOCKSHIRE_DIR || path.join(__dirname,'..'));
const files=new Set(['index.html','game.js','audio.js','logo.svg','favicon.svg','pathfinding.worker.js',
  'simulation-clock.js','hud-layout.js','mobile.css','mobile-ui.js','mobile.js']);
const mime={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
let server,browser,url;
before(async()=>{
  server=http.createServer((req,res)=>{
    const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
    if(f.includes('..')||f.includes('/')||!(/^[a-z0-9-]+[.](css|js|svg|html)$/i.test(f) || files.has(f))) {
      res.writeHead(404).end();return;
    }
    try {
      const body=withFixtureUnlocks(f,fs.readFileSync(path.join(dir,f)));
      res.writeHead(200,{'Content-Type':mime[path.extname(f)],'Cache-Control':'no-store'}).end(body);
    } catch {res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],headless:true});
});
after(async()=>{await browser?.close();server?.close()});

async function open(t,width,height,hasTouch=true,options={}) {
  const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch,deviceScaleFactor:1,...options});
  t.after(()=>context.close());
  const page=await context.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  page.setDefaultTimeout(8500);
  await page.goto(url+'?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
  const welcome=page.getByRole('button',{name:'Start guided game',exact:true});
  if(await welcome.isVisible())await welcome.click();
  await page.evaluate(()=>{speed=0});
  return {page, errors, cdp: await context.newCDPSession(page)};
}

const state=p=>p.evaluate(()=>({
  mode,rotation,hover,line:lineDraw?[...lineDraw.cells.values()]:null,moving:!!drag,
  touchCount:touchPoints.size,touchMulti,dist:distance,az,target:[...target],resources:{...S.r},
  builds:S.buildings.length,toast:$('toast').textContent,
  disabled:$('touchBuildConfirm').disabled,button:$('touchBuildConfirm').textContent,
  dock:$('touchBuildDock').hidden,modal:$('modal').classList.contains('show')
}));
const placeReady=p=>p.locator('#touchBuildDock:not([hidden])').waitFor({state:'visible'});
const touch=(cdp,type,pts=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(
  (p,i)=>({x:Math.round(p.x),y:Math.round(p.y),id:p.id??i}))});
const mid=(a,b,f)=>({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f});
const plus=(a,x,y)=>({x:a.x+x,y:a.y+y});
async function fixture(p,type) {
  await p.evaluate(type=>{
    // A local fixture to exercise placement, not personal save data.
    speed=0;devOptions.unlocks=true;
    S.r.wood=120;S.r.stone=120;S.r.gold=100;
    if(type==='road')tab='Roads';
    renderUI();
  },type);
  const nav=p.locator('[data-mobile-tab="build"]');
  if(await nav.isVisible())await nav.click();
  const item=p.locator('#tiles button[onclick="choose(\''+type+'\')"]');
  if(!await item.isVisible()) {
    const cat=p.locator('#tabs button').getByText(type==='road'?'Roads':'Village',{exact:true});
    if(await cat.isVisible())await cat.click();
  }
  await item.click();
}

// Find tappable valid cells, using game's same projection and tile validation.
// The interaction itself is a real browser touch, not a call to the handlers.
async function points(p,type,consecutive=false) {
  return p.evaluate(({type,consecutive})=>{
    const {width:w,height:h}=canvas.getBoundingClientRect(),project=projectionOverlay(w,h);
    const cells=new Map();
    for(let x=-8;x<8;x++)for(let z=-8;z<8;z++){
      if(canBuild(type,x,z))continue;
      for(const up of [.05,.2,.5]){
        const q=project([x,ground(x,z)+up,z]);if(!q)continue;
        const at={x:Math.round(q[0]),y:Math.round(q[1])};
        if(at.x<35||at.x>w-35||at.y<90||at.y>h-95||document.elementFromPoint(at.x,at.y)!==canvas)continue;
        const check=rayGround(at.x,at.y);if(check?.x!==x||check?.z!==z)continue;
        cells.set(x+','+z,{...at,gx:x,gz:z});break;
      }
    }
    const byCenter=[...cells.values()].sort((a,b)=>Math.hypot(a.x-w/2,a.y-h*.46)-Math.hypot(b.x-w/2,b.y-h*.46));
    if(!consecutive)return byCenter[0]?[byCenter[0]]:[];
    for(const a of byCenter)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const b=cells.get((a.gx+dx)+','+(a.gz+dz));
      if(b&&Math.hypot(a.x-b.x,a.y-b.y)>=7)return [a,b];
    }
    return [];
  },{type,consecutive});
}

for(const [name,w,h] of [['portrait',390,844],['landscape',844,390]]){
 test('touch-only build requires explicit commit in '+name,async t=>{
  const { page:p, cdp, errors }=await open(t,w,h);
  await fixture(p,'house');await placeReady(p);
  const [a]=await points(p,'house');
  assert.ok(a,'test needs a clear owned tile on visible terrain');
  const before=await state(p);
  await touch(cdp,'touchStart',[a]);await touch(cdp,'touchEnd');
  const tapping=await state(p);
  assert.equal(tapping.builds,before.builds);
  assert.deepEqual(tapping.resources,before.resources);
  assert.equal(tapping.disabled,false,tapping.toast);
  assert.ok(tapping.hover.x===a.gx && tapping.hover.z===a.gz,'tap selects target tile');
  assert.equal(await p.locator('#mobileNav').isVisible(),false);
  assert.equal(await p.locator('#questGuide').isVisible(),false);
  assert.equal(await p.locator('#buildDock').isVisible(),false);
  const f1={x:w*.30,y:h*.46},f2={x:w*.55,y:h*.53};
  await touch(cdp,'touchStart',[f1,f2]);await touch(cdp,'touchMove',[plus(f1,-12,-17),plus(f2,12,15)]);await touch(cdp,'touchEnd');
  const after=await state(p);
  assert.deepEqual(after.hover,tapping.hover,'camera gesture must not change a deliberate preview');
  assert.equal(after.builds,before.builds);
  assert.equal(after.touchCount,0);
  await p.locator('#touchBuildConfirm').tap();
  const built=await state(p);
  assert.equal(built.builds,before.builds+1);
  assert.equal(built.resources.wood,before.resources.wood-15);
  assert.equal(built.resources.stone,before.resources.stone-4);
  assert.equal(built.mode,null);
  await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
  assert.equal((await state(p)).builds,built.builds,'local save survives reload');
  assert.deepEqual(errors,[]);
 });

 test('touch road taps toggle and pan or pinch retain the batch in '+name,async t=>{
  const {page:p,cdp,errors}=await open(t,w,h);
  await fixture(p,'road');await placeReady(p);
  assert.equal(await p.locator('#touchBuildDraw').isVisible(),false);
  assert.equal(await p.locator('#touchBuildConfirm').isDisabled(),true,'no tile preselected');
  const [a,b]=await points(p,'road',true);assert.ok(a&&b);
  const before=await state(p);
  const tap=async q=>{await touch(cdp,'touchStart',[q]);await touch(cdp,'touchEnd')};
  await tap(a);await tap(b);
  const two=await state(p);
  assert.equal(two.line.length,2);
  assert.equal(two.builds,before.builds);
  assert.deepEqual(two.resources,before.resources);
  assert.match(await p.locator('#touchBuildStatus').innerText(),/2 tiles.*2 wood/);
  assert.equal(two.button,'Build 2');
  await tap(a); // Quickly returning to a selected tile toggles it, not the camera.
  const toggled=await state(p);
  assert.deepEqual(toggled.line,[{x:b.gx,z:b.gz}]);
  assert.equal(toggled.dist,before.dist);
  await touch(cdp,'touchStart',[a]);await touch(cdp,'touchMove',[plus(a,45,28)]);await touch(cdp,'touchEnd');
  const panned=await state(p);
  assert.notDeepEqual(panned.target,toggled.target);
  assert.deepEqual(panned.line,toggled.line);
  const f1={x:w*.30,y:h*.43},f2={x:w*.52,y:h*.48};
  await touch(cdp,'touchStart',[f1,f2]);
  await touch(cdp,'touchMove',[plus(f1,-13,-15),plus(f2,13,15)]);await touch(cdp,'touchEnd');
  const pinched=await state(p);
  assert.notEqual(pinched.dist,panned.dist);
  assert.deepEqual(pinched.line,toggled.line);
  assert.equal(pinched.touchCount,0);
  await p.locator('#touchBuildConfirm').tap();
  const committed=await state(p);
  assert.equal(committed.builds,before.builds+1);
  assert.equal(committed.resources.wood,before.resources.wood-1);
  assert.equal(committed.line,null);
  assert.equal(committed.disabled,true);
  assert.deepEqual(errors,[]);
 });

}


for(const [name,w,h,compact] of [['desktop',1366,768,false],['compact mouse',690,760,true]])test(name+' road selection merges taps and desktop strokes and only builds on confirmation',async t=>{
 const {page:p,errors}=await open(t,w,h,false);await fixture(p,'road');
 const build=p.locator(compact?'#touchBuildConfirm':'#roadBatchBuild');
 const clear=p.locator(compact?'#touchBuildClear':'#roadBatchClear');
 const status=p.locator(compact?'#touchBuildStatus':'#placementStatus');
 const [a,b]=await points(p,'road',true);assert.ok(a&&b);
 assert.equal(await build.isDisabled(),true);
 const before=await state(p);
 await p.mouse.click(a.x,a.y);
 const one=await state(p);assert.deepEqual(one.line,[{x:a.gx,z:a.gz}]);
 if(compact){
  await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(a.x+32,a.y+26,{steps:6});await p.mouse.up();
  const panned=await state(p);
  assert.notDeepEqual(panned.target,one.target);assert.deepEqual(panned.line,one.line);
  await clear.click();assert.equal((await state(p)).line,null);
  const [c]=await points(p,'road');assert.ok(c);
  await p.mouse.click(c.x,c.y);
 }else{
  await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(b.x,b.y,{steps:6});await p.mouse.up();
  assert.equal((await state(p)).line.length,2,'drag merges even when it starts on a selected tile');
  assert.match(await status.innerText(),/2 tiles.*2 wood/);
  await p.mouse.click(a.x,a.y);
  assert.deepEqual((await state(p)).line,[{x:b.gx,z:b.gz}]);
 }
 assert.match(await status.innerText(),/1 tile.*1 wood/);
 assert.deepEqual((await state(p)).resources,before.resources);
 assert.equal((await state(p)).builds,before.builds);
 await p.evaluate(()=>{S.r.wood=0;renderUI()});
 await p.waitForFunction(id=>document.getElementById(id).disabled,compact?'touchBuildConfirm':'roadBatchBuild');
 assert.match(await status.innerText(),/Not enough resources/);
 await p.evaluate(()=>{S.r.wood=120;renderUI()});
 await build.click();
 const queued=await state(p);
 assert.equal(queued.builds,before.builds+1);
 assert.equal(queued.resources.wood,before.resources.wood-1);
 assert.equal(queued.line,null);
 assert.deepEqual(errors,[]);
});
test('desktop click still places a cottage immediately',async t=>{
  const {page:p,errors}=await open(t,1366,768,false);
  await fixture(p,'house');
  assert.equal((await state(p)).dock,true);
  const [a]=await points(p,'house');
  assert.ok(a);
  const before=await state(p);
  await p.mouse.move(a.x,a.y);await p.mouse.click(a.x,a.y);
  assert.equal((await state(p)).builds,before.builds+1);
  assert.deepEqual(errors,[]);
});

test('Find returns to the same world-space preview after it goes offscreen',async t=>{
 const {page:p,errors}=await open(t,844,390,true);
 await fixture(p,'house');await placeReady(p);
 if(!await p.locator('#touchBuildFind').isVisible()){t.skip('Find requires the mobile overhaul');return;}
 const [a]=await points(p,'house');
 assert.ok(a);
 await p.touchscreen.tap(a.x,a.y);
 const before=await state(p);
 assert.equal(before.disabled,false);
 // Isolate the exact offscreen camera state, without relying on inertial input.
 await p.evaluate(()=>{target=[-45,0,-46];renderTouchPlacement()});
 assert.equal(await p.locator('#touchBuildConfirm').isDisabled(),true);
 assert.match(await p.locator('#touchBuildStatus').textContent(),/offscreen/i);
 assert.deepEqual((await state(p)).hover,before.hover);
 assert.equal((await state(p)).builds,before.builds);
 await p.locator('#touchBuildFind').tap();
 const found=await state(p);
 assert.deepEqual(found.hover,before.hover);
 assert.deepEqual(found.resources,before.resources);
 assert.equal(found.disabled,false);
 assert.equal(await p.evaluate(()=>placementVisible(placementPoint(mode,hover))),true);
 await p.locator('#touchBuildConfirm').tap();
 assert.equal((await state(p)).builds,before.builds+1);
 assert.deepEqual(errors,[]);
});


// The fixture places a valid cottage preview, but pickup, movement, camera pan,
// interruption and confirmation below all use real browser pointer events.
async function ghostState(p){
 return p.evaluate(()=>({
  camera:[...target,az,el,distance],point:placementPoint(mode,hover),
  grabbed:!!drag?.ghost,interacting:!!drag||touchPoints.size>0,disabled:$('touchBuildConfirm').disabled,
  status:$('touchBuildStatus').textContent,buildings:S.buildings.length,resources:{...S.r},
  invalid:touchPlacementCheck().err
 }));
}
async function aimGhost(p){
 return p.evaluate(()=>{
  const at=placementPoint(mode,hover),r=canvas.getBoundingClientRect(),proj=projectionOverlay(r.width,r.height);
  const c=proj([at.x,foundationHeight(at.x,at.z,specs[mode].size)+2.1,at.z]);
  return {x:Math.round(c[0]+r.left),y:Math.round(c[1]+r.top)}
 });
}
async function placeGhostFixture(p){
  await fixture(p,'house');await placeReady(p);
  await p.evaluate(()=>{
   // Deterministic camera above open in-bounds terrain.
   target=[0,0,0];az=.8;el=.9;distance=26;
   const rect=canvas.getBoundingClientRect(),project=projectionOverlay(rect.width,rect.height),area=placementPlayArea();
   const options=[];
   for(let x=-6.5;x<=6.5;x++)for(let z=-6.5;z<=6.5;z++){
    if(canBuild(mode,x,z))continue;
    const spot=project([x,foundationHeight(x,z,specs[mode].size)+2.1,z]);
    if(!spot)continue;
    const sx=spot[0]+rect.left,sy=spot[1]+rect.top;
    if(sx<=area.left+40||sx>=area.right-35||sy<=area.top+17||sy>=area.bottom-28||document.elementFromPoint(sx,sy)!==canvas)continue;
    options.push({x,z,sx,sy});
   }
   options.sort((a,b)=>Math.hypot(a.sx-rect.width*.47,a.sy-rect.height*.52)-Math.hypot(b.sx-rect.width*.47,b.sy-rect.height*.52));
   const a=options[0];if(!a)throw Error('No visible valid cottage footprint for test');
   touchPreviewAt({x:Math.round(a.x),z:Math.round(a.z),rawX:a.x,rawZ:a.z});
  });
}
async function dragDestinations(p,start){
 return p.evaluate(start=>{
  const at=placementPoint(mode,hover),anchor=placementScreenPoint(at),area=placementPlayArea();
  const from=rayGround(...anchor),dx=start.x-anchor[0],dy=start.y-anchor[1];
  const bx=at.x-(from?.rawX??at.x),bz=at.z-(from?.rawZ??at.z),found={};
  for(let y=Math.ceil(area.top+6);y<area.bottom-8;y+=6)for(let x=Math.ceil(area.left+8);x<area.right-8;x+=6){
   const dist=Math.hypot(x-start.x,y-start.y);if(dist<28||dist>112||document.elementFromPoint(x,y)!==canvas)continue;
   const g=rayGround(x-dx,y-dy);if(!g)continue;
   const q=placementPoint(mode,{rawX:g.rawX+bx,rawZ:g.rawZ+bz});
   if(q.x===at.x&&q.z===at.z||!placementVisible(q))continue;
   const kind=canBuild(mode,q.x,q.z)?'invalid':'valid';
   const score=Math.abs(dist-52);
   if(!found[kind]||score<found[kind].score)found[kind]={x,y,point:q,score}
  }
  return found
 },start)
}
async function clearPanStart(p){
 return p.evaluate(()=>{
  const a=placementPlayArea(),centre=placementScreenPoint(placementPoint(mode,hover));
  for(let x=Math.round(a.left+8);x<a.right-40;x+=16)for(let y=Math.round(a.top+10);y<a.bottom-28;y+=15){
   if(Math.hypot(x-centre[0],y-centre[1])>110&&document.elementFromPoint(x,y)===canvas&&rayGround(x,y))return {x,y}
  }
  return null
 })
}
for(const [name,w,h] of [['portrait',390,844],['landscape',844,390]]){
 test('hold and drag cottage ghost; the next drag pans; pinch and cancel never build in '+name,async t=>{
  const {page:p,cdp,errors}=await open(t,w,h);
  await placeGhostFixture(p);
  const before=await ghostState(p),grab=await aimGhost(p),ends=await dragDestinations(p,grab);
  assert.ok(ends.invalid&&ends.valid,'fixture needs a valid and an invalid visible destination');
  assert.equal(before.invalid,'');
  await touch(cdp,'touchStart',[grab]);await p.waitForTimeout(330);
  let held=await ghostState(p);
  assert.equal(held.grabbed,true,'a held finger beginning on the cottage body should grab the ghost');
  assert.deepEqual(held.point,before.point);
  assert.equal(held.disabled,true);
  await touch(cdp,'touchMove',[ends.invalid]);
  let invalid=await ghostState(p);
  assert.deepEqual(invalid.camera,before.camera);
  assert.deepEqual(invalid.point,ends.invalid.point);
  assert.ok(invalid.invalid,'an invalid tile may be previewed without building');
  assert.equal(invalid.disabled,true);
  await touch(cdp,'touchMove',[ends.valid]);await touch(cdp,'touchEnd');
  let moved=await ghostState(p);
  assert.deepEqual(moved.point,ends.valid.point,'release leaves the valid snapped preview');
  assert.notDeepEqual(moved.point,before.point);
  assert.deepEqual(moved.camera,before.camera,'dragging the ghost cannot pan');
  assert.equal(moved.interacting,false);
  assert.equal(moved.disabled,false);
  assert.equal(moved.buildings,before.buildings);
  assert.deepEqual(moved.resources,before.resources);

  const empty=await clearPanStart(p);assert.ok(empty,'fixture needs clear terrain for a new camera gesture');
  await touch(cdp,'touchStart',[empty]);await touch(cdp,'touchMove',[plus(empty,30,12)]);await touch(cdp,'touchEnd');
  const panned=await ghostState(p);
  assert.notDeepEqual(panned.camera,moved.camera,'a new gesture starting on clear terrain pans again');
  assert.deepEqual(panned.point,moved.point);
  if(panned.disabled)await p.locator('#touchBuildFind').tap();

  let anchor=await ghostState(p),again=await aimGhost(p),next=(await dragDestinations(p,again)).invalid;
  assert.ok(next);
  await touch(cdp,'touchStart',[again]);await touch(cdp,'touchMove',[next]);
  assert.notDeepEqual((await ghostState(p)).point,anchor.point);
  await touch(cdp,'touchCancel');
  assert.deepEqual((await ghostState(p)).point,anchor.point,'pointer cancel restores the settled preview');
  assert.equal((await ghostState(p)).interacting,false);

  again=await aimGhost(p);next=(await dragDestinations(p,again)).invalid;assert.ok(next);
  await touch(cdp,'touchStart',[again]);await touch(cdp,'touchMove',[next]);
  let second=plus(next,50,28);
  if(second.x>=w-32||second.y>=h-140)second=plus(next,-45,-28);
  await touch(cdp,'touchStart',[next,second]);
  let takeover=await ghostState(p);
  assert.equal(takeover.grabbed,false);
  assert.equal(takeover.disabled,true,'Build here is disabled during pinch takeover');
  assert.deepEqual(takeover.point,anchor.point,'second finger abandons uncompleted drag');
  await touch(cdp,'touchMove',[plus(next,6,-8),plus(second,-6,8)]);await touch(cdp,'touchEnd');
  let result=await ghostState(p);
  assert.notDeepEqual(result.camera,anchor.camera,'pinching still moves the camera');
  assert.deepEqual(result.point,anchor.point);
  assert.equal(result.buildings,before.buildings);
  assert.deepEqual(result.resources,before.resources);
  assert.equal(result.interacting,false);
  if(result.disabled)await p.locator('#touchBuildFind').tap();

  const cost={wood:before.resources.wood-15,stone:before.resources.stone-4};
  await p.locator('#touchBuildConfirm').tap();
  const placed=await p.evaluate(()=>{const b=S.buildings.at(-1);return {point:{x:b.x,z:b.z},wood:S.r.wood,stone:S.r.stone,count:S.buildings.length}});
  assert.deepEqual(placed,{...cost,point:anchor.point,count:before.buildings+1});
  assert.deepEqual(errors,[]);
 });
}

async function cameraGestureState(p){
 return p.evaluate(()=>({target:target.slice(),az,el,distance,reset:!$('resetTilt').hidden}));
}
// Start below the inline quest card on short landscape so both contacts hit the world.
const cameraPair=(w,h)=>[.34,.52].map(x=>({x:Math.round(w*x),y:Math.round(h*(w>h?.58:.46))}));
async function sameParallelPath(p,cdp,pair,lead,dx,dy,jitter=0){
 // Two native contacts often land and send their first movements separately.
 // Hold the mismatched position across multiple frames, as on a busy device.
 await touch(cdp,'touchStart',[pair[0]]);
 await p.waitForTimeout(75);
 await touch(cdp,'touchStart',pair);
 for(const fraction of [.55,1]){
  await touch(cdp,'touchMove',pair.map((q,i)=>i===lead?plus(q,dx*fraction,dy*fraction):plus(q,-Math.sign(dx)*jitter,-Math.sign(dy)*jitter)));
  await p.waitForTimeout(140);
 }
 const waiting=await cameraGestureState(p);
 await touch(cdp,'touchMove',pair.map(q=>plus(q,dx,dy)));
 await touch(cdp,'touchEnd');
 return {waiting,end:await cameraGestureState(p)}
}
for(const [name,w,h] of [['portrait',390,844],['landscape',844,390]]){
 test('slow staggered pitch remains a two-finger orbit in '+name,async t=>{
  const {page:p,cdp,errors}=await open(t,w,h,true,name==='landscape'?{reducedMotion:'reduce'}:{});
  // With inline quest guidance expanded in short landscape, the old
  // first contact hits the quest panel rather than the world.
  const pair=cameraPair(w,h),start=await cameraGestureState(p);
  assert.equal(await p.evaluate(points=>points.every(q=>document.elementFromPoint(q.x,q.y)===canvas),pair),true,'both contacts must start on the world canvas');
  const reset=p.getByRole('button',{name:'Reset camera tilt',exact:true});
  assert.ok(!await reset.isVisible());
  if(name==='landscape')assert.ok(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
  // A two-finger wobble of a few pixels must not move the view at all.
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',pair.map(q=>plus(q,0,3)));
  await touch(cdp,'touchEnd');
  assert.deepEqual(await cameraGestureState(p),start);
  const {waiting,end}=await sameParallelPath(p,cdp,pair,0,0,-26,4);
  t.diagnostic(JSON.stringify({start,waiting,end}));
  assert.ok(end.el<start.el-.1,'a staggered parallel upward swipe should lower pitch');
  assert.deepEqual(waiting,start,'one unmatched finger should not zoom, turn or move the world');
  assert.equal(end.az,start.az);
  assert.equal(end.distance,start.distance);
  assert.deepEqual(end.target,start.target);
  await reset.waitFor({state:'visible'});
  await reset.tap();
  await reset.waitFor({state:'hidden'});
  assert.deepEqual(await cameraGestureState(p),start);
  assert.deepEqual(errors,[]);
 });
 test('slow staggered yaw and diagonal orbit do not pan or zoom in '+name,async t=>{
  const {page:p,cdp,errors}=await open(t,w,h);
  const pair=cameraPair(w,h),start=await cameraGestureState(p);
  const horizontal=await sameParallelPath(p,cdp,pair,0,28,0,4);
  t.diagnostic(JSON.stringify({start,horizontal}));
  assert.ok(horizontal.end.az>start.az+.1,'a staggered horizontal swipe should turn the view');
  assert.deepEqual(horizontal.waiting,start);
  assert.deepEqual({...horizontal.end,az:start.az},start);
  // Switch leading finger and move on both axes. This should not be treated as twist.
  const diagonal=await sameParallelPath(p,cdp,pair,1,-26,23);
  assert.ok(diagonal.end.az<horizontal.end.az-.1);
  assert.ok(diagonal.end.el>horizontal.end.el+.09);
  assert.deepEqual(diagonal.waiting,horizontal.end);
  assert.equal(diagonal.end.distance,start.distance);
  assert.deepEqual(diagonal.end.target,start.target);
  assert.deepEqual(errors,[]);
 });
 test('pinch and twist stay anchored; reset only changes pitch; one finger pans in '+name,async t=>{
  const {page:p,cdp,errors}=await open(t,w,h);
  const pair=cameraPair(w,h),midp={x:(pair[0].x+pair[1].x)/2,y:pair[0].y};
  const underFingers=()=>p.evaluate(pt=>panPlane(pt.x,pt.y,target[1]),midp);
  const start=await cameraGestureState(p),reset=p.getByRole('button',{name:'Reset camera tilt',exact:true});
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',pair.map(q=>plus(q,0,-24)));
  await reset.waitFor({state:'visible'});
  // Keep orbit latched even if a continuation has asymmetric finger drift.
  await touch(cdp,'touchMove',[plus(pair[0],-12,-38),plus(pair[1],11,-38)]);
  await touch(cdp,'touchEnd');
  const tilted=await cameraGestureState(p);
  assert.ok(tilted.el<start.el-.16);
  assert.equal(tilted.az,start.az);
  assert.equal(tilted.distance,start.distance);
  assert.deepEqual(tilted.target,start.target);
  const anchor=await underFingers();
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',[plus(pair[0],-20,0),plus(pair[1],20,0)]);
  await p.waitForFunction(d=>distance<d-1,tilted.distance,{timeout:2000});
  const zoomed=await cameraGestureState(p);
  await touch(cdp,'touchEnd');
  assert.equal(zoomed.el,tilted.el);
  assert.equal(zoomed.az,tilted.az);
  const anchored=await underFingers();
  assert.ok(Math.hypot(anchored[0]-anchor[0],anchored[2]-anchor[2])<.0001);

  const angle=.38;
  const twisted=pair.map(q=>({x:midp.x+(q.x-midp.x)*Math.cos(angle),y:midp.y+(q.x-midp.x)*Math.sin(angle)}));
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',twisted);
  await p.waitForFunction(a=>Math.abs(az-a)>.12,zoomed.az,{timeout:2000});
  await touch(cdp,'touchEnd');
  const turned=await cameraGestureState(p);
  assert.ok(Math.abs(turned.az-zoomed.az)>.2);
  assert.ok(Math.abs(turned.distance-zoomed.distance)<.5);
  assert.equal(turned.el,zoomed.el);
  await reset.tap();
  await reset.waitFor({state:'hidden'});
  const normal=await cameraGestureState(p);
  assert.deepEqual(normal,{...turned,el:start.el,reset:false});

  await touch(cdp,'touchStart',[midp]);
  await touch(cdp,'touchMove',[plus(midp,24,14)]);
  await touch(cdp,'touchEnd');
  const panned=await cameraGestureState(p);
  assert.notDeepEqual(panned.target,normal.target);
  assert.deepEqual({...panned,target:normal.target},normal);
  assert.deepEqual(errors,[]);
 });
 test('deliberate one-stationary-contact pinch, cancel, and anchored twist are responsive in '+name,async t=>{
  const {page:p,cdp,errors}=await open(t,w,h);
  const pair=cameraPair(w,h),start=await cameraGestureState(p);
  await touch(cdp,'touchStart',pair);
  for(const shift of [15,27,39]){
   await touch(cdp,'touchMove',[plus(pair[0],-shift,0),pair[1]]);
   await p.waitForTimeout(110);
  }
  const held=await cameraGestureState(p);
  assert.ok(held.distance<start.distance-2,'anchored pinch must work before lifting');
  assert.equal(held.el,start.el);
  assert.equal(held.az,start.az);
  await touch(cdp,'touchEnd');
  const zoomed=await cameraGestureState(p);
  // Cancellation removes an unsettled partial motion, and any pending tap.
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',[plus(pair[0],0,-19),pair[1]]);
  await touch(cdp,'touchCancel');
  assert.deepEqual(await cameraGestureState(p),zoomed);
  const width=pair[1].x-pair[0].x;
  await touch(cdp,'touchStart',pair);
  for(const angle of [.16,.31,.48]){
   const b=plus(pair[0],width*Math.cos(angle),width*Math.sin(angle));
   await touch(cdp,'touchMove',[pair[0],b]);
   await p.waitForTimeout(110);
  }
  const turned=await cameraGestureState(p);
  assert.ok(Math.abs(turned.az-zoomed.az)>.2,'anchored twist must work before lifting');
  assert.equal(turned.el,zoomed.el);
  assert.ok(Math.abs(turned.distance-zoomed.distance)<.6);
  await touch(cdp,'touchEnd');
  assert.deepEqual(errors,[]);
 });
}

test('two fingers still pan the territory map and can leave without claiming land',async t=>{
 const w=844,h=390,{page:p,cdp,errors}=await open(t,w,h);
 // Model a village that has reached the farm milestone; actual controls open and close the map.
 await p.evaluate(()=>{S.progression.goals.farm=true;renderQuestGuide();window.gameHUD.sync()});
 const normal=await cameraGestureState(p),resources=(await state(p)).resources;
 const owned=()=>p.evaluate(()=>structuredClone(S.owned));
 const previouslyOwned=await owned();
 await p.getByRole('button',{name:'Territory map',exact:true}).tap();
 await p.getByRole('button',{name:'Claim land',exact:true}).tap();
 const map=await cameraGestureState(p),pair=cameraPair(w,h);
 assert.ok(map.distance>normal.distance);
 await touch(cdp,'touchStart',pair);
 await touch(cdp,'touchMove',pair.map(q=>plus(q,15,18)));
 await touch(cdp,'touchEnd');
 const panned=await cameraGestureState(p);
 assert.notDeepEqual(panned.target,map.target);
 assert.deepEqual({...panned,target:map.target},map);
 await p.getByRole('button',{name:'Exit active tool',exact:true}).tap();
 assert.deepEqual(await cameraGestureState(p),normal);
 assert.deepEqual((await state(p)).resources,resources);
 assert.deepEqual(await owned(),previouslyOwned);
 assert.deepEqual(errors,[]);
});

test('staggered tilt while placing restores a temporarily moved blueprint without cost',async t=>{
 const w=390,h=844,{page:p,cdp,errors}=await open(t,w,h);
 await fixture(p,'house');
 await placeReady(p);
 await p.locator('#touchBuildFind').tap();
 const ready=await ghostState(p),camera=await cameraGestureState(p),grab=await aimGhost(p);
 const moved=(await dragDestinations(p,grab)).invalid;
 assert.ok(moved);
 const second=await p.evaluate(({moved,w})=>[65,-65,75,-75].map(dx=>({x:moved.x+dx,y:moved.y-8})).find(q=>q.x>20&&q.x<w-20&&document.elementFromPoint(q.x,q.y)===canvas),{moved,w});
 assert.ok(second);
 await touch(cdp,'touchStart',[grab]);
 await touch(cdp,'touchMove',[moved]);
 assert.notDeepEqual((await ghostState(p)).point,ready.point);
 await touch(cdp,'touchStart',[moved,second]);
 assert.deepEqual((await ghostState(p)).point,ready.point);
 await touch(cdp,'touchMove',[plus(moved,0,-26),second]);
 await p.waitForTimeout(150);
 assert.deepEqual(await cameraGestureState(p),camera);
 await touch(cdp,'touchMove',[plus(moved,0,-26),plus(second,0,-26)]);
 await touch(cdp,'touchEnd');
 const end=await cameraGestureState(p),preview=await ghostState(p);
 assert.ok(end.el<camera.el-.1);
 assert.equal(end.az,camera.az);
 assert.equal(end.distance,camera.distance);
 assert.deepEqual(end.target,camera.target);
 assert.deepEqual(preview.point,ready.point);
 assert.deepEqual(preview.resources,ready.resources);
 assert.equal(preview.buildings,ready.buildings);
 assert.deepEqual(errors,[]);
});

// Known visible, valid sites other than the current ghost. The actual
// selection and commitment below are still genuine browser touch events.
async function distinctBuildSites(p){
 return p.evaluate(()=>{
  const r=canvas.getBoundingClientRect(),project=projectionOverlay(r.width,r.height),sites=[],off=specs.house.size%2===0?.5:0;
  for(let x=-10+off;x<11;x++)for(let z=-10+off;z<11;z++){
   if(canBuild('house',x,z))continue;
   for(const y of [.1,.22,.45]){
    const v=project([x,foundationHeight(x,z,specs.house.size)+y,z]);if(!v)continue;
    const px=Math.round(v[0]+r.left),py=Math.round(v[1]+r.top);
    const q=rayGround(px,py),at=q&&placementPoint('house',q);
    if(!at||at.x!==x||at.z!==z||!placementVisible(at)||document.elementFromPoint(px,py)!==canvas)continue;
    if(pickTouchGhost({clientX:px,clientY:py}))continue;
    sites.push({x:px,y:py,gx:x,gz:z});break
   }
  }
  return sites.sort((a,b)=>Math.hypot(a.x-r.width*.5,a.y-r.height*.47)-Math.hypot(b.x-r.width*.5,b.y-r.height*.47))
 });
}
async function switchableBlueprint(p,cdp){
 await fixture(p,'house');await placeReady(p);
 await p.evaluate(()=>{distance=Math.max(distance,24);overlayKey='';renderTouchPlacement()});
 const [old]=await distinctBuildSites(p);assert.ok(old,'need a visible valid first target');
 await touch(cdp,'touchStart',[old]);await touch(cdp,'touchEnd');
 await p.waitForFunction(at=>hover&&placementPoint('house',hover).x===at.gx&&placementPoint('house',hover).z===at.gz&&!$('touchBuildConfirm').disabled,old);
 const [next]=await distinctBuildSites(p);
 assert.ok(next&&(next.gx!==old.gx||next.gz!==old.gz),'need a different visible valid target');
 return {old,next}
}
for(const [name,width,height] of [['portrait',390,844],['landscape',844,390]]){
 test('rapid explicit Build here always uses the newest tap in '+name,{timeout:45000},async t=>{
  const {page:p,cdp,errors}=await open(t,width,height);
  const {next}=await switchableBlueprint(p,cdp);
  const b=await p.locator('#touchBuildConfirm').boundingBox(),confirm={x:b.x+b.width/2,y:b.y+b.height/2};
  const before=await state(p);
  await p.evaluate(()=>{
   window.__previewAtTap=null;
   // The app previews on pointer-up; a cancelled native touch need not synthesize click.
   canvas.addEventListener('pointerup',()=>{window.__previewAtTap={cell:placementPoint('house',hover),count:S.buildings.length,wood:S.r.wood,stone:S.r.stone}},{once:true});
  });
  await touch(cdp,'touchStart',[next]);await touch(cdp,'touchEnd');
  await touch(cdp,'touchStart',[confirm]);await touch(cdp,'touchEnd');
  const result=await p.evaluate(()=>({tap:window.__previewAtTap,count:S.buildings.length,wood:S.r.wood,stone:S.r.stone,last:S.buildings.at(-1)}));
  const intended={x:next.gx,z:next.gz};
  assert.deepEqual(result.tap,{cell:intended,count:before.builds,wood:before.resources.wood,stone:before.resources.stone},'tap updates the preview without paying');
  assert.equal(result.count,before.builds+1);
  assert.deepEqual({x:result.last.x,z:result.last.z},intended);
  assert.equal(result.wood,before.resources.wood-15);assert.equal(result.stone,before.resources.stone-4);
  const persisted=await p.evaluate(()=>{
   const save=JSON.parse(localStorage.getItem('blockshire-save-v2')),last=save.buildings.at(-1);
   return {x:last.x,z:last.z,count:save.buildings.length,wood:save.r.wood,stone:save.r.stone}
  });
  assert.deepEqual(persisted,{...intended,count:result.count,wood:result.wood,stone:result.stone});
  if(name==='portrait'){
   await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
   assert.deepEqual(await p.evaluate(()=>{const last=S.buildings.at(-1);return {x:last.x,z:last.z}}),intended);
  }
  assert.deepEqual(errors,[]);
 });
}
test('double-tap then hold to zoom restores the previous staged footprint without paying',{timeout:45000},async t=>{
 const {page:p,cdp,errors}=await open(t,390,844);
 const {old,next}=await switchableBlueprint(p,cdp);
 const before=await state(p);
 await touch(cdp,'touchStart',[next]);await touch(cdp,'touchEnd');
 await touch(cdp,'touchStart',[next]);
 await touch(cdp,'touchMove',[plus(next,0,-24)]);await touch(cdp,'touchEnd');
 const result=await p.evaluate(()=>({cell:placementPoint('house',hover),distance,count:S.buildings.length,resources:{...S.r}}));
 assert.deepEqual(result.cell,{x:old.gx,z:old.gz});
 assert.ok(result.distance<before.dist,'the double-tap hold still zooms');
 assert.equal(result.count,before.builds);assert.deepEqual(result.resources,before.resources);
 assert.deepEqual(errors,[]);
});

for(const phone of [false,true])test('Keep placing repeats the chosen rotated cottage independently on '+(phone?'phone':'desktop'),async t=>{
 const {page:p,errors,cdp}=await open(t,phone?390:1280,phone?844:800,phone);
 const act=l=>phone?l.tap():l.click();
 await p.evaluate(()=>{
  S.progression.tutorialDismissed=true;S.progression.goals.resources=true;S.r.wood=100;S.r.stone=70;
  life().styles=[0,1];life().style=0;
  for(const n of baseNodes('Overworld'))if(own(n.x,n.z))S.cleared[n.id]=true;
  navRevision++;renderUI();
 });
 const pickStyle=async()=>{
  await act(p.locator('#mobileNav [data-mobile-tab=build]'));
  await act(p.locator('#tiles button[onclick="choose(\'house\')"]'));
  await act(p.getByRole('button',{name:'Thatched hut',exact:true}));
  await p.waitForFunction(()=>mode==='house');
 };
 const repeat=p.locator(phone?'#touchBuildRepeat':'#placementRepeat');
 const options=p.locator('#touchBuildDock .touch-build-options');
 const revealRepeat=async()=>{if(phone&&!await options.evaluate(e=>e.open))await act(options.locator('summary'))};
 const stocks=()=>p.evaluate(()=>({wood:S.r.wood,stone:S.r.stone,homes:buildings().filter(b=>b.type==='house').map(b=>({style:b.style,rotation:b.rotation,paid:b.paidCost})),mode,keep:keepPlacing}));
 const initial=await stocks();
 const screen=()=>p.evaluate(()=>{
  const r=canvas.getBoundingClientRect(),project=projectionOverlay(r.width,r.height);
  for(let z=-7;z<=7;z++)for(let x=-7;x<=7;x++){
   const a=placementPoint('house',{x,z,rawX:x,rawZ:z});
   if(canBuild('house',a.x,a.z,null,null,rotation))continue;
   for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
    const q=project([a.x,ground(a.x,a.z)+.02,a.z]);
    const X=Math.round(q[0]+r.left)+dx,Y=Math.round(q[1]+r.top)+dz,hit=rayGround(X,Y),b=hit&&placementPoint('house',hit);
    if(b&&b.x===a.x&&b.z===a.z&&document.elementFromPoint(X,Y)===canvas)return {x:X,y:Y,gx:a.x,gz:a.z,want:localConstructionQuote('house',a)};
   }
  }
  throw Error('No valid visible placement');
 });
 await pickStyle();
 const rotate=p.locator(phone?'#touchBuildRotate':'#placementRotate');
 await act(rotate);await act(rotate);
 await revealRepeat();assert.equal(await repeat.getAttribute('aria-pressed'),'false');await act(repeat);
 assert.equal(await repeat.getAttribute('aria-pressed'),'true');
 if(phone)await act(options.locator('summary'));
 const expected=structuredClone(initial);
 const place=async(stay)=>{
  const site=await screen();
  if(phone){
   await p.touchscreen.tap(site.x,site.y);
   assert.equal((await stocks()).homes.length,expected.homes.length,'positioning spends nothing');
   await act(p.locator('#touchBuildConfirm'));
  }else await p.mouse.click(site.x,site.y);
  expected.wood-=site.want.wood;expected.stone-=site.want.stone;
  expected.homes.push({style:1,rotation:2,paid:site.want});expected.mode=stay?'house':null;expected.keep=stay;
  assert.deepEqual(await stocks(),expected);
  if(phone&&stay){
   assert.equal(await p.locator('#touchBuildConfirm').isDisabled(),true,'requires a new tap after purchase');
   await p.locator('#touchBuildStatus').getByText('Tap new ground to position the next one',{exact:true}).waitFor();
  }
 };
 await place(true);await place(true);
 if(phone){
  const before=await stocks(),at=await screen();
  await touch(cdp,'touchStart',[at]);await touch(cdp,'touchMove',[{x:at.x+48,y:at.y+18}]);await touch(cdp,'touchEnd');
  assert.deepEqual(await stocks(),before,'a camera drag never purchases a house');
 }
 await revealRepeat();await act(repeat);assert.equal(await repeat.getAttribute('aria-pressed'),'false');
 if(phone)await act(options.locator('summary'));
 await place(false);
 await pickStyle();await revealRepeat();await act(repeat);
 if(phone)await act(p.getByRole('button',{name:'Cancel building',exact:true}));else await p.keyboard.press('Escape');
 assert.deepEqual(await stocks(),expected,'closing the tool never pays for a preview');
 assert.deepEqual(await p.evaluate(()=>['road','bridge','nether','end','town','ruinmove'].map(t=>canKeepPlacing(t))),Array(6).fill(false));
 assert.deepEqual(errors,[]);
});

test('Repeated mechanical orders reserve separate Workshop kits and stop spending when materials run out',async t=>{
 const {page:p,errors}=await open(t,1280,800,false);
 const bill=await p.evaluate(()=>{
  speed=0;S.progression.tutorialDismissed=true;devOptions.unlocks=true;
  for(const n of baseNodes('Overworld'))if(own(n.x,n.z))S.cleared[n.id]=true;
  S.buildings.push({id:S.seq++,type:'redstoneworkshop',x:5,z:4,realm:R(),level:1,hp:100,progress:1});
  const price=localConstructionQuote('piston',{x:0,z:0});
  S.r.wood=100;S.r.stone=100;S.r.ore=100;S.r.redstone=price.redstone*2;navRevision++;renderUI();
  window.choose('piston');return price;
 });
 await p.locator('#placementRepeat').click();
 const getSite=allowShort=>p.evaluate(allowShort=>{
  const r=canvas.getBoundingClientRect(),project=projectionOverlay(r.width,r.height);
  for(let x=-6;x<7;x++)for(let z=-6;z<7;z++){
   const err=canBuild('piston',x,z,null,null,rotation);
   if(allowShort?err!=='Not enough resources':!!err)continue;
   const q=project([x,ground(x,z)+.02,z]);
   const X=Math.round(q[0]+r.left),Y=Math.round(q[1]+r.top),hit=rayGround(X,Y);
   if(hit?.x===x&&hit?.z===z&&document.elementFromPoint(X,Y)===canvas)return {x:X,y:Y};
  }
  throw Error('No clear mechanical blueprint site');
 },allowShort);
 const snap=()=>p.evaluate(()=>({wood:S.r.wood,stone:S.r.stone,ore:S.r.ore,redstone:S.r.redstone,orders:buildings().filter(b=>b.type==='piston').map(b=>({bill:b.paidCost,kit:b.assemblyKits})),mode,keepPlacing}));
 const before=await snap();
 for(let n=0;n<2;n++){const pos=await getSite(false);await p.mouse.click(pos.x,pos.y)}
 const began=await snap();
 assert.equal(began.orders.length,2);
 for(const order of began.orders){
  assert.deepEqual(order.bill,bill);
  assert.deepEqual(order.kit,{required:1,delivered:0,worker:null,source:null,carrying:false});
 }
 for(const k of ['wood','stone','ore','redstone'])assert.equal(began[k],before[k]-bill[k]*2);
 assert.equal(await p.evaluate(()=>{const orders=buildings().filter(b=>b.type==='piston');return orders[0].assemblyKits===orders[1].assemblyKits}),false);
 const pos=await getSite(true);await p.mouse.click(pos.x,pos.y);
 assert.deepEqual(await snap(),began);
 await p.getByText('Not enough resources',{exact:true}).filter({visible:true}).first().waitFor();
 assert.deepEqual(errors,[]);
});
