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
      const body=fs.readFileSync(path.join(dir,f));
      res.writeHead(200,{'Content-Type':mime[path.extname(f)],'Cache-Control':'no-store'}).end(body);
    } catch {res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],headless:true});
});
after(async()=>{await browser?.close();server?.close()});

async function open(t,width,height,hasTouch=true) {
  const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch,deviceScaleFactor:1});
  t.after(()=>context.close());
  const page=await context.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  page.setDefaultTimeout(3500);
  await page.goto(url+'?cpu=1&offline=1');
  await page.locator('#loading.hidden').waitFor({state:'attached'});
  const welcome=page.getByRole('button',{name:'Start guided game',exact:true});
  if(await welcome.isVisible())await welcome.click();
  await page.evaluate(()=>{speed=0});
  return {page, errors, cdp: await context.newCDPSession(page)};
}

const state=p=>p.evaluate(()=>({
  mode,rotation,hover,line:lineDraw?[...lineDraw.cells.values()]:null,moving:!!drag,
  touchCount:touchPoints.size,touchMulti,dist:distance,az,resources:{...S.r},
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

 test('second finger cancels incomplete line without moving/depositing the preview in '+name,async t=>{
  const { page:p, cdp, errors }=await open(t,w,h);
  await fixture(p,'road');await placeReady(p);
  await p.locator('#touchBuildDock details summary').tap();
  await p.locator('#touchBuildDraw').tap();
  // Don't let an expanded dock overlap the selected world test points.
  if(await p.locator('#touchBuildDock details[open]').count())await p.locator('#touchBuildDock details summary').tap();
  const [a,b]=await points(p,'road',true);
  assert.ok(a&&b,'test needs adjacent valid tiles');
  const before=await state(p);
  await touch(cdp,'touchStart',[a]);await touch(cdp,'touchMove',[b]);
  let drawing=await state(p);
  assert.ok(drawing.line?.length>=2);
  assert.equal(drawing.builds,before.builds);
  assert.equal(drawing.disabled,true,'confirmation must not commit a stroke still being drawn');
  const second=plus(b,52,30);
  await touch(cdp,'touchStart',[b,second]);
  let takeover=await state(p);
  assert.equal(takeover.line,null,'incomplete path cannot survive pinch takeover');
  assert.deepEqual(takeover.hover,before.hover,'restore previous placement target');
  assert.equal(takeover.disabled,true,'confirmation must not accept a pinch');
  // Move and twist. TouchEnd is sent for all contacts by CDP.
  await touch(cdp,'touchMove',[plus(b,-9,-15),plus(second,12,15)]);
  await touch(cdp,'touchEnd');
  let released=await state(p);
  assert.equal(released.touchCount,0);
  assert.equal(released.touchMulti,false);
  assert.equal(released.mode,'road');
  assert.equal(released.builds,before.builds);
  assert.deepEqual(released.resources,before.resources);
  assert.notEqual(released.dist,before.dist);
  assert.equal(released.line,null);
  const [c,d]=await points(p,'road',true);
  assert.ok(c&&d);
  await touch(cdp,'touchStart',[c]);await touch(cdp,'touchMove',[d]);await touch(cdp,'touchEnd');
  let staged=await state(p);
  assert.ok(staged.line?.length>=2,'lift draws a preview, not an immediate build');
  assert.equal(staged.disabled,false,staged.toast);
  assert.equal(staged.builds,before.builds);
  // If a second, in-progress drawing is cancelled by the OS, the previous deliberate preview survives.
  await touch(cdp,'touchStart',[d]);await touch(cdp,'touchMove',[c]);await touch(cdp,'touchCancel');
  const cancelled=await state(p);
  assert.deepEqual(cancelled.line,staged.line);
  assert.equal(cancelled.touchCount,0);
  assert.equal(cancelled.disabled,false);
  await p.locator('#touchBuildConfirm').tap();
  const committed=await state(p);
  assert.equal(committed.builds,before.builds+staged.line.length);
  assert.equal(committed.line,null);
  assert.deepEqual(errors,[]);
 });
}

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
 return p.evaluate(()=>({
  target:target.slice(),az,el,distance,gesture:touchCameraGesture?.kind??null,
  count:touchPoints.size,defaultPitch:DEFAULT_CAMERA_PITCH,reset:!$('resetTilt').hidden
 }));
}
for(const [name,w,h] of [['portrait',390,844],['landscape',844,390]]){
 test('parallel two-finger slide changes pitch only; pinch/twist and pitch-only reset in '+name,async t=>{
  const {page:p,cdp,errors}=await open(t,w,h);
  const pair=[{x:w*.34,y:h*.46},{x:w*.52,y:h*.46}];
  const midp={x:(pair[0].x+pair[1].x)/2,y:pair[0].y};
  const reset=p.getByRole('button',{name:'Reset camera tilt',exact:true});
  const start=await cameraGestureState(p);
  assert.equal(await reset.isVisible(),false);
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',pair.map(q=>plus(q,0,3)));
  await p.waitForTimeout(65);
  const jitter=await cameraGestureState(p);
  assert.equal(jitter.gesture,null,'sub-threshold motion stays undecided');
  assert.equal(jitter.el,start.el);
  // Simulate a pointer event arriving for the first finger slightly ahead of the second.
  await touch(cdp,'touchMove',[plus(pair[0],1,-19),pair[1]]);
  await touch(cdp,'touchMove',[plus(pair[0],1,-19),plus(pair[1],0,-18)]);
  await p.waitForFunction(()=>touchCameraGesture?.kind==='tilt');
  const tilting=await cameraGestureState(p);
  assert.ok(tilting.el<start.el,'sliding up should lower the camera pitch');
  assert.equal(tilting.az,start.az,'no yaw during parallel tilt');
  assert.equal(tilting.distance,start.distance,'no zoom during parallel tilt');
  assert.deepEqual(tilting.target,start.target,'no pan during parallel tilt');
  await touch(cdp,'touchMove',[plus(pair[0],-10,-31),plus(pair[1],12,-31)]);
  await touch(cdp,'touchEnd');
  const tilted=await cameraGestureState(p);
  assert.ok(tilted.el<tilting.el);
  assert.equal(tilted.count,0);
  assert.equal(tilted.az,start.az,'tilt mode must stay locked despite some twist/pinch drift');
  assert.equal(tilted.distance,start.distance);
  assert.deepEqual(tilted.target,start.target);
  await reset.waitFor({state:'visible'});

  // Start a new, clearly expanding pinch. It should zoom without modifying pitch.
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',[plus(pair[0],-20,0),plus(pair[1],20,0)]);
  await touch(cdp,'touchEnd');
  const zoomed=await cameraGestureState(p);
  assert.ok(zoomed.distance<tilted.distance,'pinch still zooms');
  assert.equal(zoomed.el,tilted.el,'pinch is not tilt');

  // Rotate with a fixed midpoint. It should yaw without modifying pitch.
  const a=.36,twisted=pair.map(q=>({x:midp.x+(q.x-midp.x)*Math.cos(a),y:midp.y+(q.x-midp.x)*Math.sin(a)}));
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',twisted);
  await touch(cdp,'touchEnd');
  const turned=await cameraGestureState(p);
  assert.ok(Math.abs(turned.az-zoomed.az)>.2,'twist still rotates camera yaw');
  assert.equal(turned.el,zoomed.el,'twist is not tilt');
  await reset.tap();
  await reset.waitFor({state:'hidden'});
  const normal=await cameraGestureState(p);
  assert.equal(normal.el,start.defaultPitch);
  assert.equal(normal.az,turned.az);
  assert.equal(normal.distance,turned.distance);
  assert.deepEqual(normal.target,turned.target);

  // A horizontal two-finger slide still pans, rather than choosing tilt.
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',pair.map(q=>plus(q,25,0)));
  await touch(cdp,'touchEnd');
  const panned=await cameraGestureState(p);
  assert.notDeepEqual(panned.target,normal.target);
  assert.equal(panned.el,normal.el);
  assert.equal(panned.az,normal.az);
  assert.equal(panned.distance,normal.distance);
  assert.equal(await reset.isVisible(),false);

  // Repeat with the opposite direction, and without ever touching a control.
  await touch(cdp,'touchStart',pair);
  await touch(cdp,'touchMove',pair.map(q=>plus(q,0,24)));
  await touch(cdp,'touchEnd');
  const down=await cameraGestureState(p);
  assert.ok(down.el>normal.el,'parallel downward slide tilts the camera back');
  assert.equal(down.az,normal.az);
  assert.equal(down.distance,normal.distance);
  assert.deepEqual(down.target,panned.target);
  await reset.waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
 });
}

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
   canvas.addEventListener('click',()=>{window.__previewAtTap={cell:placementPoint('house',hover),count:S.buildings.length,wood:S.r.wood,stone:S.r.stone}},{once:true});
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
