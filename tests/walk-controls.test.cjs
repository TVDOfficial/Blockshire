/* Loopback-only browser regression, with disposable v2 fixtures.
   CHROMIUM_PATH=... node --test tests/walk-controls.test.cjs */
'use strict';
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
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(fs.readFileSync(path.join(root,name)))}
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

const playerOn=p=>p.waitForFunction(()=>!!player);
const view=p=>p.evaluate(()=>({az,el,distance,target:target.slice(),fp:!!player?.firstPerson,cameraLocked:document.pointerLockElement===canvas,look:!!playerLook,stick:[playerStick.x,playerStick.y],capture:walkProbe.capture,lockRequests:walkProbe.locks,media:walkProbe.media}));
const saveDigest=p=>p.evaluate(()=>JSON.stringify({
 day:S.day,realm:S.realm,resources:S.r,town:S.townPosition,progression:S.progression.goals,
 workers:S.workers.map(w=>[w.id,w.role,w.realm,w.x,w.z]),buildings:S.buildings.map(b=>[b.id,b.type,b.x,b.z,b.level,b.progress])
}));
const press=(p,selector,asTouch)=>asTouch?p.locator(selector).tap():p.locator(selector).click();
async function enter(p,touch){
 assert.equal(await p.locator('#playerQuick').innerText(),'Walk around');
 const layout=await p.evaluate(()=>{
  const walk=$('playerQuick'),night=$('autoNight'),clock=night.closest('.time'),dock=walk.parentElement;
  const b=walk.getBoundingClientRect(),c=clock.getBoundingClientRect(),n=night.getBoundingClientRect();
  return {standalone:dock===clock.parentElement&&!clock.contains(walk),compact:document.documentElement.classList.contains('phone-shell'),gap:b.top-c.bottom,beside:b.left-c.right,below:b.top>=n.bottom,
   height:b.height,onScreen:b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,
   exposed:walk.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
 });
 assert.equal(layout.standalone,true,'walk shortcut is outside the clock panel');
 // Phones keep it beside the clock so the header stays short.
 assert.ok((layout.compact?layout.beside>=5:layout.gap>=5&&layout.below)&&layout.height>=(touch?44:36)&&layout.onScreen&&layout.exposed,JSON.stringify(layout));
 await press(p,'#playerQuick',touch);
 await playerOn(p);
 await p.waitForFunction(()=>document.body.dataset.hudPanel==='none');
}
function noErrors(v){
 assert.deepEqual(v.errors,[]);
 assert.deepEqual(v.external,[]);
}
async function assertTouchLayout(p,expanded=false){
 const layout=await p.evaluate(()=>{
  function get(id){const el=$(id),r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}
  return {w:innerWidth,h:innerHeight,scrollW:document.documentElement.scrollWidth,
   quest:get('questGuide'),exit:get('playerExit'),view:get('playerView'),stick:get('playerJoystick'),jump:get('playerJump'),
   expanded:!$('questGuide').classList.contains('quest-collapsed')}
 });
 const {w,h,quest,exit,view,stick,jump}=layout;
 assert.equal(layout.expanded,expanded);
 assert.ok(layout.scrollW<=w+1,JSON.stringify(layout));
 assert.ok(quest.w>60 && quest.h>35,'current quest strip must stay visible');
 function overlaps(a,b){return a.x<b.right-.5 && b.x<a.right-.5 && a.y<b.bottom-.5 && b.y<a.bottom-.5}
 for(const [name,r] of Object.entries({exit,view,stick,jump})){
  assert.ok(r.x>=0 && r.y>=0 && r.right<=w+1 && r.bottom<=h+1 && r.w>=44 && r.h>=44 && r.hit,name+' is clipped or obscured: '+JSON.stringify(layout));
  assert.equal(overlaps(r,quest),false,name+' overlaps quest: '+JSON.stringify(layout))
 }
 for(const [a,b] of [[exit,view],[exit,stick],[exit,jump],[view,stick],[view,jump],[stick,jump]])assert.equal(overlaps(a,b),false,JSON.stringify(layout));
 return {questBottom:Math.round(quest.bottom),topControl:Math.round(Math.min(exit.y,view.y,stick.y,jump.y))};
}
const tap=(cdp,type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(q=>({...q,x:Math.round(q.x),y:Math.round(q.y)}))});
async function worldPoint(p){
 return p.evaluate(()=>{
  for(const [a,b] of [[.62,.48],[.51,.56],[.71,.54],[.6,.6],[.83,.46],[.15,.53],[.86,.63],[.14,.65],[.50,.36]])if(document.elementFromPoint(innerWidth*a,innerHeight*b)===canvas)return {x:innerWidth*a,y:innerHeight*b};
  throw Error('No exposed world under intended input area');
 });
}

for(const [name,width,height,touch] of [['desktop',1250,760,false],['phone',390,844,true],['compact-phone',320,568,true],['landscape-phone',568,320,true]]){
 test('standalone walk button under the clock · '+name,{timeout:40000},async t=>{
  const v=await start(t,{width,height,touch,deny:true}),p=v.page;
  const skip=p.locator('#autoNight'),before=await skip.getAttribute('aria-pressed');
  await press(p,'#autoNight',touch);
  assert.notEqual(await skip.getAttribute('aria-pressed'),before,'Auto-skip still toggles independently');
  if(process.env.BLOCKSHIRE_WALK_SHOTS){
   const metrics=await p.evaluate(()=>{
    const dock=document.querySelector('.clock-dock').getBoundingClientRect(),resources=document.querySelector('.res').getBoundingClientRect();
    const pill=$('playerQuick').getBoundingClientRect();
    const x=Math.max(0,Math.floor(Math.min(dock.left,resources.left)-8));
    return {x,y:0,width:Math.min(innerWidth-x,Math.ceil(dock.right-x+6)),height:Math.min(innerHeight,Math.ceil(Math.max(pill.bottom,resources.bottom)+8))}
   });
   await p.screenshot({path:path.join(process.env.BLOCKSHIRE_WALK_SHOTS,name+'.png'),clip:metrics});
  }
  await enter(p,touch);
  await p.locator('#playerQuick').waitFor({state:'hidden'});
  await p.locator('#playerExit').waitFor({state:'visible'});
  await press(p,'#playerExit',touch);
  await p.locator('#playerQuick').waitFor({state:'visible'});
  noErrors(v)
 });
}

for(const [name,width,height] of [['small portrait',320,568],['phone portrait',390,844],['short landscape',568,320],['phone landscape',844,390],['touch tablet',820,1180]]){
 test(name+': open, read, expand and tap the quest; joystick + look; view and exit',{timeout:65000},async t=>{
  const v=await start(t,{width,height,touch:true,seed:name==='small portrait'?null:fixture}),p=v.page;
  const starting=await saveDigest(p), camera=await view(p);
  await enter(p,true);
  const q=p.locator('#questGuide'), showQuest=q.getByRole('button',{name:'Expand current quest'});
  if(!await showQuest.isVisible())await q.getByRole('button',{name:'Minimize current quest'}).tap();
  const compact=await assertTouchLayout(p);
  await p.waitForFunction(()=>player.firstPerson&&!$('playerCrosshair').hidden);
  await showQuest.tap();
  const expanded=await assertTouchLayout(p,true);
  assert.ok(await q.getByRole('button',{name:'Open quest journal'}).isVisible());
  await q.getByRole('button',{name:'Open quest journal'}).tap();
  await p.locator('#modal.show').waitFor({state:'visible'});
  await p.keyboard.press('Escape');
  await p.locator('#modal.show').waitFor({state:'hidden'});
  await p.waitForFunction(()=>!!player&&player.firstPerson&&document.body.dataset.hudPanel==='none');
  await q.getByRole('button',{name:'Minimize current quest'}).tap();

  const c=await v.context.newCDPSession(p),r=await p.locator('#playerJoystick').boundingBox(),point=await worldPoint(p);
  const stick={x:r.x+r.width*.78,y:r.y+r.height*.32,id:1},look={...point,id:2};
  const az=await p.evaluate(()=>az);
  await tap(c,'touchStart',[stick]);
  await p.waitForFunction(()=>Math.hypot(playerStick.x,playerStick.y)>.5);
  await tap(c,'touchStart',[stick,look]);
  await tap(c,'touchMove',[stick,{...look,x:look.x+28,y:look.y+12}]);
  await p.waitForFunction(a=>Math.abs(az-a)>.06,az);
  assert.ok(await p.evaluate(()=>Math.hypot(playerStick.x,playerStick.y)>.5),'looking with another finger must not cancel the stick');
  await tap(c,'touchEnd');
  await p.waitForFunction(()=>playerStick.x===0&&playerStick.y===0&&!playerLook);
  await tap(c,'touchStart',[stick]);await tap(c,'touchCancel');await p.waitForFunction(()=>playerStick.x===0&&playerStick.y===0);
  await p.locator('#playerJump').tap();
  await p.waitForFunction(()=>player.jump>0.02||player.vy>0.02);
  assert.equal((await view(p)).lockRequests,0);
  if(name==='phone portrait'){
   await p.setViewportSize({width:height,height:width});
   await p.waitForFunction(()=>innerWidth>innerHeight);
   await assertTouchLayout(p);
   await p.setViewportSize({width,height});
  }
  await press(p,'#playerView',true);
  await p.waitForFunction(()=>!player.firstPerson&&$('playerCrosshair').hidden);
  await press(p,'#playerExit',true);
  await p.waitForFunction(()=>!player&&$('playerControls').hidden);
  const stop=await view(p);
  for(const k of ['az','el','distance','target'])assert.deepEqual(stop[k],camera[k]);
  assert.equal(stop.media,0);
  assert.equal(await saveDigest(p),starting,'Walking and quest reading cannot alter the village');
  if(name==='touch tablet'){
   await p.evaluate(()=>saveGame(true));await p.reload({waitUntil:'domcontentloaded'});
   await p.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
   await p.evaluate(()=>{speed=0;closeModal()});
   assert.equal(await saveDigest(p),starting,'disposable v2 save should survive a walk and reload');
  }
  noErrors(v);t.diagnostic('CSS pixel bounds '+JSON.stringify({width,height,compact,expanded}));
 });
}

test('desktop: real pointer lock has no capture race; V, WASD, Space and Escape work',{timeout:65000},async t=>{
 const v=await start(t,{width:1440,height:960,touch:false,seed:null}),p=v.page;
 const village=await saveDigest(p),camera=await view(p);
 await enter(p,false);
 assert.equal(await p.locator('#playerJoystick').isVisible(),false);
 await p.waitForFunction(()=>player.firstPerson);
 const at=await worldPoint(p), before=await view(p);
 await p.mouse.move(at.x,at.y);await p.mouse.down();
 await p.waitForFunction(()=>document.pointerLockElement===canvas);
 // Give Chromium multiple trusted physical motion packets after capture.
 // Headless lock may discard the first synthetic move during recentering.
 for(const dx of [56,-53,71]){
  await p.mouse.move(at.x+dx,at.y+22,{steps:5});
  if(await p.evaluate(a=>Math.abs(az-a)>.04,before.az))break
 }
 if(!await p.evaluate(a=>Math.abs(az-a)>.04,before.az)){
  // The Chromium CI/headless transport sometimes delivers zero relative
  // deltas for absolute CDP motion while locked. Keep real pointer-lock
  // proof, then inject just the delta into the browser event handler.
  t.diagnostic('Headless transport did not forward relative deltas; checking the active lock and relative event handler separately.');
  await p.evaluate(()=>canvas.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',movementX:56,movementY:22})));
 }
 await p.waitForFunction(a=>Math.abs(az-a)>.04,before.az);
 await p.mouse.up();
 const locked=await view(p);
 assert.equal(locked.capture,before.capture,'mouse lock must not also capture that pointer');
 assert.ok(locked.lockRequests>0&&locked.cameraLocked);
 // Try all four movement directions: one can be blocked at the start.
 for(const key of ['w','a','s','d']){
  await p.keyboard.down(key);
  await p.waitForFunction(k=>playerKeys.has(k),key);
  await p.waitForTimeout(130);
  await p.keyboard.up(key)
 }
 assert.ok(await p.evaluate(()=>player.walkDistance>0.05),'WASD did not move the visitor');
 await p.waitForFunction(()=>Math.abs(player.y-playerHeight(player.x,player.z))<.06&&player.vy===0);
 await p.keyboard.press('Space');await p.waitForFunction(()=>player.jump>0.02||player.vy>0.02);
 await p.keyboard.press('v');await p.waitForFunction(()=>!player.firstPerson&&document.pointerLockElement!==canvas);
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!player);
 const stop=await view(p);
 assert.equal(stop.media,0);assert.equal(stop.cameraLocked,false);
 for(const k of ['az','el','distance','target'])assert.deepEqual(stop[k],camera[k]);
 assert.equal(await saveDigest(p),village);
 noErrors(v);
});

test('desktop: denied pointer lock still drags and pointer-up on the HUD releases it',{timeout:65000},async t=>{
 const v=await start(t,{width:1100,height:760,touch:false,deny:true}),p=v.page;
 await enter(p,false);
 const at=await worldPoint(p),before=await view(p);
 await p.mouse.move(at.x,at.y);await p.mouse.down();await p.mouse.move(at.x+42,at.y+17,{steps:4});
 await p.waitForFunction(a=>Math.abs(az-a)>.05,before.az);
 const b=await p.locator('#playerView').boundingBox();
 await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.up();
 await p.waitForFunction(()=>!playerLook);
 assert.equal((await view(p)).capture,before.capture);
 assert.equal((await view(p)).cameraLocked,false);
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!player);
 noErrors(v);
});

for(const [name,width,height] of [['portrait quest',320,568],['landscape quest',568,320]]){
 test(name+': the Woodcutter handoff opens a usable inspector without assigning anyone',{timeout:65000},async t=>{
  const v=await start(t,{width,height,touch:true,seed:null}),p=v.page;
  const fresh=await saveDigest(p);
  await enter(p,true);
  await p.waitForFunction(()=>player?.firstPerson);
  const q=p.locator('#questGuide');
  if(await q.getByRole('button',{name:'Expand current quest'}).isVisible())await q.getByRole('button',{name:'Expand current quest'}).tap();
  await q.getByRole('button',{name:'Open quest journal'}).tap();
  await p.locator('#modal.show').waitFor({state:'visible'});
  await p.keyboard.press('Escape');
  await p.locator('#modal.show').waitFor({state:'hidden'});
  assert.ok((await view(p)).fp,'journal reading leaves first person on');
  await q.locator('.quest-go').tap();
  // The guide leaves walk mode and lights up each real control in turn.
  await p.waitForFunction(()=>!player);
  await p.locator('#mobileNav [data-mobile-tab=people].tutorial-target').tap();
  await p.waitForFunction(()=>document.body.dataset.hudPanel==='people'&&document.querySelector('#people .tutorial-target'));
  await p.locator('#people .tutorial-target').first().tap();
  await p.locator('#right.role-sheet').waitFor({state:'visible'});
  await p.locator('#right [data-profession="Woodcutter"]').first().waitFor({state:'visible'});
  assert.equal(await saveDigest(p),fresh,'opening the profession choices must not assign or spend anything');
  noErrors(v)
 });
}

test('Walk quest blueprint highlights Build, hands over to the touch placer and still requires confirmation',{timeout:65000},async t=>{
 const v=await start(t,{width:390,height:844,touch:true,seed:null}),p=v.page;
 await p.evaluate(()=>{
  // This fixture starts at the Cottage objective, after the obstacle lesson.
  S.progression.goals.profession=S.progression.goals.resources=S.progression.goals.clearObstacle=true;
  S.harvest=true;S.r.wood=Math.max(S.r.wood,40);S.r.stone=Math.max(S.r.stone,20);const b=workers()[0];b.role=b.primaryRole='Builder';renderUI()
 });
 await p.waitForFunction(()=>activeQuest()?.id==='cottage');
 const before=await saveDigest(p);
 await enter(p,true);
 await p.getByRole('button',{name:'Expand current quest'}).tap();
 await p.locator('#questGuide .quest-go').tap();
 await p.waitForFunction(()=>!player);
 await p.locator('#mobileNav [data-mobile-tab=build].tutorial-target').tap();
 await p.locator('#tiles .tutorial-target').tap();
 await p.waitForFunction(()=>touchPlacement()&&mode==='house');
 await p.locator('#touchBuildDock').waitFor({state:'visible'});
 assert.equal(await saveDigest(p),before,'opening a blueprint does not place or pay for it');
 noErrors(v)
});

test('mouse-clicking First person gives Space to the world, not the camera button',{timeout:45000},async t=>{
 const v=await start(t,{width:1160,height:780,touch:false,seed:null}),p=v.page;
 await enter(p,false);
 await p.locator('#playerView').click();
 await p.waitForFunction(()=>!player?.firstPerson);
 await p.locator('#playerView').click();
 await p.waitForFunction(()=>player?.firstPerson);
 const trace=[];
 await p.exposeFunction('walkKeyReceipt',data=>trace.push(data));
 await p.evaluate(()=>{
  for(const type of ['keydown','keyup','click'])document.addEventListener(type,e=>{
   if(type==='click'&&e.target.closest('button')?.id!=='playerView'||type!=='click'&&e.code!=='Space')return;
   window.walkKeyReceipt({type,key:e.key,target:e.target.id,trusted:e.isTrusted,prevented:e.defaultPrevented,firstPerson:!!player?.firstPerson})
  });
 });
 const initial=await p.evaluate(()=>({focus:document.activeElement.id,speed}));
 await p.keyboard.press('Space');
 assert.equal(await p.evaluate(()=>!!player?.firstPerson),true,'Space toggled the clicked camera: '+JSON.stringify({initial,trace}));
 await p.waitForFunction(()=>player?.jump>.02||player?.vy>.02);
 assert.equal(await p.evaluate(()=>speed),initial.speed,'Space must not change simulation speed while walking');
 await p.waitForFunction(()=>player?.jump===0&&player?.vy===0);
 await p.keyboard.down('Space');
 await p.waitForFunction(()=>player?.jump>.02||player?.vy>.02);
 await p.waitForFunction(()=>player?.jump===0&&player?.vy===0);
 await p.keyboard.down('Space'); // the second down is a trusted repeat, not a fresh jump.
 assert.equal(await p.evaluate(()=>player?.vy),0);
 await p.keyboard.up('Space');
 assert.equal(await p.evaluate(()=>!!player?.firstPerson),true);
 await p.keyboard.press('Escape');
 await p.waitForFunction(()=>!player);
 assert.ok(trace.some(e=>e.type==='keydown'&&e.trusted&&e.prevented),JSON.stringify(trace));
 noErrors(v);
});

test('Space still activates an intentionally keyboard-focused walk control and then returns to jumping',{timeout:45000},async t=>{
 const v=await start(t,{width:1160,height:780,touch:false,seed:null}),p=v.page;
 await enter(p,false);
 await p.keyboard.press('v');
 // Tabbing remains available; test the native Space action when control focus is intentional.
 await p.keyboard.press('Tab');
 await p.locator('#playerView').focus();
 await p.keyboard.press('Space');
 await p.waitForFunction(()=>player?.firstPerson);
 assert.equal(await p.evaluate(()=>document.activeElement.id),'view');
 await p.keyboard.press('Space');
 await p.waitForFunction(()=>player?.jump>.02||player?.vy>.02);
 assert.ok(await p.evaluate(()=>!!player.firstPerson));
 await p.keyboard.press('Escape');
 await p.waitForFunction(()=>!player);
 noErrors(v);
});

async function openFirstPersonKit(p,touch){
 await enter(p,touch);
 await p.waitForFunction(()=>player?.firstPerson);
 // Phones always show the hotbar, so they need no button to open it.
 assert.equal(await p.locator('#walkKitToggle').isVisible(),!await p.evaluate(()=>document.documentElement.classList.contains('phone-shell')));
 await p.locator('#walkKitPanel').waitFor({state:'visible'});
 assert.equal(await p.evaluate(()=>$('toast').hidden||!$('toast').textContent.startsWith('Walk mode · ')),true,'old walk instructions must not cover the hotbar');
}
async function aimKit(p,which){
 // Put the view on a reproducible nearby site. Mutations/activation still use trusted buttons and keys.
 return p.evaluate(kind=>{
  const look=(x,y,z)=>{
   const dx=x-player.x,dz=z-player.z,dy=player.y+1.48-y;
   az=Math.atan2(-dx,-dz);el=Math.min(1.35,Math.max(-1.35,Math.atan2(dy,Math.hypot(dx,dz))));
   playerViewTarget();syncWalkKit(true);return player.kit.aim
  };
  if(kind==='chest'){
   const chest=campChest(),eye=look(chest.x,townHeight()+.58,chest.z);
   return {...chest,kind:eye.object?.kind,occluder:eye.text}
  }
  if(kind==='sky'){
   el=-.50;playerViewTarget();syncWalkKit(true);return player.kit.aim
  }
  const tx=Math.round(player.x),tz=Math.round(player.z),cells=[],probes=[];
  for(let x=tx-4;x<=tx+4;x++)for(let z=tz-4;z<=tz+4;z++){
   const d=dist2({x,z},player);
   if(d>1.4&&d<3.6)cells.push({x,z,d});
  }
  for(const c of cells.sort((a,b)=>a.d-b.d)){
   const a=look(c.x,ground(c.x,c.z),c.z);
   probes.push({x:c.x,z:c.z,land:a.land,object:a.object,reason:a.reason});
   if(a.target?.x===c.x&&a.target?.z===c.z&&!a.reason&&!a.object){
    if(kind==='existing-torch'&&!a.torch||kind==='new-torch'&&a.torch)continue;
    return {x:c.x,z:c.z,key:fieldTileKey(c.x,c.z)};
   }
  }
  throw Error('No legal '+kind+' from the current fixture: '+JSON.stringify({x:player.x,z:player.z,y:player.y,tool:player.kit.tool,probes}));
 },which);
}
test('first-person kit: inspect real chest, preview/dig/undo owned soil, preserve guardrails and save format',{timeout:60000},async t=>{
 const v=await start(t,{width:1240,height:820,touch:false,seed:null}),p=v.page;
 const old=await saveDigest(p);
 await openFirstPersonKit(p,false);
 await p.keyboard.press('1');
 assert.equal(await p.locator('[data-walk-tool="inspect"]').getAttribute('aria-pressed'),'true');
 let chest=await aimKit(p,'chest');
 // A worker can legitimately stand between the visitor and the supply chest.
 for(const key of ['a','a','d','d','d']){
  if(chest.kind==='chest')break;
  await p.keyboard.down(key);await p.waitForTimeout(340);await p.keyboard.up(key);
  chest=await aimKit(p,'chest');
 }
 assert.equal(chest.kind,'chest',JSON.stringify(chest));
 await p.keyboard.press('e');
 await p.getByRole('heading',{name:'Resources',exact:true}).waitFor({state:'visible'});
 await p.keyboard.press('Escape');
 await p.locator('#walkKitPanel').waitFor({state:'visible'});
 assert.equal(await p.evaluate(()=>!!player?.firstPerson),true);
 await p.keyboard.press('2');
 assert.equal(await p.locator('[data-walk-tool="pick"]').getAttribute('aria-pressed'),'true');
 await p.waitForFunction(()=>{
  const c=$('walkHeldTool');if(!(c instanceof HTMLCanvasElement)||c.hidden||!c.width)return false;
  const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let painted=0;
  for(let i=3;i<rgba.length;i+=4)if(rgba[i]>0)painted++;
  return painted>800&&painted<c.width*c.height*.65;
 });
 await aimKit(p,'sky');
 assert.equal(await p.locator('#walkKitUse').isDisabled(),true);
 await p.keyboard.press('e');
 assert.equal(await p.evaluate(()=>player.kit.pending),null);
 const patch=await aimKit(p,'dig'),before=await p.evaluate(({x,z})=>ground(x,z),patch);
 await p.keyboard.press('e');
 assert.equal(await p.locator('#walkKitUseLabel').innerText(),'Dig');
 if(process.env.BLOCKSHIRE_FIELD_KIT_EVIDENCE){
  fs.mkdirSync(process.env.BLOCKSHIRE_FIELD_KIT_EVIDENCE,{recursive:true});
  await p.evaluate(()=>{$('toast').hidden=true});
  await p.screenshot({path:path.join(process.env.BLOCKSHIRE_FIELD_KIT_EVIDENCE,'field-kit-desktop-pick.png')})
 }
 assert.equal(await p.evaluate(k=>S.terrainEdits[k],patch.key),undefined,'preview must not write terrain');
 await p.waitForTimeout(215);
 const walker=await p.evaluate(({x,z})=>{const w=workers()[0],old={x:w.x,z:w.z};Object.assign(w,{x,z});syncWalkKit(true);return old},patch);
 assert.match(await p.locator('#walkKitAim').innerText(),/villager|tile to clear/i,'disabled cut should explain what changed');
 await p.keyboard.press('e');
 assert.equal(await p.evaluate(k=>S.terrainEdits[k],patch.key),undefined,'a worker stepping in front of a marked cut must block confirmation');
 await p.evaluate(pos=>{Object.assign(workers()[0],pos);syncWalkKit(true)},walker);
 await p.keyboard.press('e');
 await p.waitForFunction(({key,to})=>S.terrainEdits[key]===to,{key:patch.key,to:before-.5});
 assert.equal(await p.evaluate(k=>JSON.parse(localStorage.getItem('blockshire-save-v2')).terrainEdits[k],patch.key),before-.5);
 assert.equal(await saveDigest(p),old,'toolkit must not grant resources or change progression');
 // Lowering the surface can put the old ray past the cell or on the nearer raised lip.
 // Re-aim from an adjacent valid stance before checking that this exact tile stays protected.
 const recut=await p.evaluate(({x,z})=>{
  const old={x:player.x,z:player.z,y:player.y,az,el},look=player.kit.aim.target;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){
   if(!walkable(x+dx,z+dz))continue;
   Object.assign(player,{x:x+dx,z:z+dz,y:playerHeight(x+dx,z+dz)});
   az=Math.atan2(dx,dz);el=Math.atan2(player.y+1.48-ground(x,z),Math.hypot(dx,dz));playerViewTarget();syncWalkKit(true);
   const a=player.kit.aim;
   if(a.target?.x===x&&a.target?.z===z)return {reason:a.reason,look};
  }
  Object.assign(player,{x:old.x,z:old.z,y:old.y});({az,el}=old);playerViewTarget();syncWalkKit(true);
  return {reason:null,look}
 },patch);
 assert.match(recut.reason||'',/already worked/,'the original lowered tile is still protected: '+JSON.stringify(recut));
 assert.equal(await p.locator('#walkKitUse').isDisabled(),true,'same tile cannot be lowered again');
 await p.keyboard.press('u');
 assert.equal(await p.evaluate(k=>S.terrainEdits[k],patch.key),undefined,'undo must restore original terrain');
 await p.keyboard.press('Escape');
 await p.waitForFunction(()=>!player);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await p.evaluate(()=>{speed=0;closeModal()});
 assert.equal(await saveDigest(p),old,'older-format village still round-trips');
 assert.equal(await p.evaluate(k=>S.terrainEdits[k],patch.key),undefined);
 noErrors(v);
});

test('temporary torch adds actual night light and does not survive exit or write resources',{timeout:45000},async t=>{
 const v=await start(t,{width:1100,height:760,touch:false,seed:null}),p=v.page;
 await openFirstPersonKit(p,false);
 const old=await p.evaluate(()=>{S.time=22;return {resources:JSON.stringify(S.r),edits:JSON.stringify(S.terrainEdits),lights:activeLights().length}});
 await p.keyboard.press('3');
 const tile=await aimKit(p,'new-torch');
 await p.keyboard.press('e');
 assert.equal(await p.locator('#walkKitSupply').innerText(),'1 / 3 torches');
 const installed=await p.evaluate(({x,z,key})=>({has:player.kit.torch.has(key),light:activeLights().find(l=>l.x===x&&l.z===z),visual:walkTorchVisuals().length,resources:JSON.stringify(S.r),edits:JSON.stringify(S.terrainEdits)}),tile);
 assert.ok(installed.has&&installed.visual===1&&installed.light?.power>=.7,JSON.stringify(installed));
 assert.equal(installed.resources,old.resources);assert.equal(installed.edits,old.edits);
 await p.keyboard.press('e');
 assert.equal(await p.locator('#walkKitSupply').innerText(),'0 / 3 torches');
 await aimKit(p,'new-torch');await p.keyboard.press('e');
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!player);
 assert.equal(await p.evaluate(()=>walkTorchVisuals().length),0);
 assert.equal(await p.evaluate(()=>activeLights().length),old.lights);
 noErrors(v);
});

for(const [name,width,height] of [['small portrait',320,568],['short landscape',568,320]]){
 test('first-person kit '+name+': toolbar actions are tappable with clear thumbs and crosshair',{timeout:55000},async t=>{
  const v=await start(t,{width,height,touch:true,seed:name==='small portrait'?null:fixture}),p=v.page;
  await openFirstPersonKit(p,true);
  await p.locator('[data-walk-tool="torch"]').tap();
  if(name==='short landscape'){
   // The older fixture intentionally starts in a tight camp aisle with pending roads.
   // Move the disposable visitor to clear terrain near town; do not remove the obstructions.
   await p.evaluate(()=>{
    const clear=[[-5,4],[-5,5],[5,4],[-5,-4],[5,-4]].find(([x,z])=>walkable(x,z)&&!wet(x,z));
    if(!clear)throw Error('No clear test stance');
    [player.x,player.z]=clear;player.y=playerHeight(...clear);playerViewTarget()
   });
  }
  await aimKit(p,'new-torch');
  const layout=await p.evaluate(()=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {id:e.id||e.dataset.walkTool,l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}};
   const b=[...$('walkKitPanel').querySelectorAll('button')].filter(q=>!q.hidden).map(rect),reticle=rect($('playerCrosshair'));
   return {buttons:b,movement:[rect($('playerJoystick')),rect($('playerJump')),rect($('playerView')),rect($('playerExit'))],reticle}
  });
  for(const b of layout.buttons){
   assert.ok(b.hit&&b.w>=44&&b.h>=44&&b.l>=0&&b.t>=0&&b.r<=width+1&&b.b<=height+1,JSON.stringify(layout));
   for(const q of [...layout.movement,layout.reticle])assert.equal(b.l<q.r-.5&&q.l<b.r-.5&&b.t<q.b-.5&&q.t<b.b-.5,false,JSON.stringify({b,q,layout}));
  }
  await p.getByRole('button',{name:'Place',exact:true}).tap();
  await p.waitForFunction(()=>player.kit.torch.size===1);
  const noticeClear=await p.evaluate(()=>{
   const n=$('walkKitNotice').getBoundingClientRect(),a=$('playerCrosshair').getBoundingClientRect();
   return !(n.left<a.right&&a.left<n.right&&n.top<a.bottom&&a.top<n.bottom)
  });
  assert.equal(noticeClear,true,'tool feedback must not cover the aim point');
  if(process.env.BLOCKSHIRE_FIELD_KIT_EVIDENCE){
   fs.mkdirSync(process.env.BLOCKSHIRE_FIELD_KIT_EVIDENCE,{recursive:true});
   await p.evaluate(()=>{$('toast').hidden=true});
   await p.screenshot({path:path.join(process.env.BLOCKSHIRE_FIELD_KIT_EVIDENCE,'field-kit-'+name.replaceAll(' ','-')+'.png')})
  }
  await p.locator('#playerJump').tap();await p.waitForFunction(()=>player?.jump>.01);
  assert.equal(await p.evaluate(()=>player?.firstPerson),true);
  await p.locator('#playerExit').tap();
  await p.waitForFunction(()=>!player&&$('walkKitPanel').hidden);
  assert.equal(await p.evaluate(()=>walkTorchVisuals().length),0);
  noErrors(v);
 });
}

for(const touch of [false,true]){
 test((touch?'mobile':'desktop')+' hold mines once and short/cancelled gestures preserve terrain',{timeout:55000},async t=>{
  const v=await start(t,{width:touch?390:1120,height:touch?844:760,touch,deny:true,seed:null}),p=v.page;
  await openFirstPersonKit(p,touch);
  const patch=await aimKit(p,'dig'),old=await p.evaluate(k=>S.terrainEdits[k],patch.key),point=await worldPoint(p);
  const c=touch?await v.context.newCDPSession(p):null;
  const down=async()=>{if(touch)await tap(c,'touchStart',[{...point,id:1}]);else{await p.mouse.move(point.x,point.y);await p.mouse.down()}};
  const up=async cancel=>{if(touch)await tap(c,cancel?'touchCancel':'touchEnd');else await p.mouse.up()};
  await down();await up(true);await p.waitForTimeout(650);
  assert.equal(await p.evaluate(k=>S.terrainEdits[k],patch.key),old);
  await down();await p.waitForFunction(k=>S.terrainEdits[k]!==undefined,patch.key);
  await p.waitForTimeout(260);await up(false);
  assert.equal(await p.evaluate(()=>player.kit.cuts),1,'one hold cannot cut more than one tile');
  assert.equal(await p.locator('[data-walk-tool=pick]').getAttribute('aria-pressed'),'true');
  noErrors(v)
 })
}
test('handheld light works before placing, and the pack deposits only into available capacity',{timeout:45000},async t=>{
 const v=await start(t,{width:1100,height:760,touch:false,seed:null}),p=v.page;
 await openFirstPersonKit(p,false);await p.keyboard.press('3');
 const lighting=await p.evaluate(()=>({field:walkTorchVisuals().length,light:activeLights().some(l=>l.power>.80&&Math.hypot(l.x-player.x,l.z-player.z)<.6)}));
 assert.deepEqual(lighting,{field:0,light:true});
 await p.evaluate(()=>{S.walkBag={wood:3};S.storageMaterialLimits={wood:S.r.wood+1};syncWalkKit(true)});
 let chest=await aimKit(p,'chest');
 for(const key of ['a','a','d','d','d']){
  if(chest.kind==='chest')break;
  await p.keyboard.down(key);await p.waitForTimeout(275);await p.keyboard.up(key);chest=await aimKit(p,'chest');
 }
 assert.equal(chest.kind,'chest');
 const wood=await p.evaluate(()=>S.r.wood);
 await p.keyboard.press('e');
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.walkBag.wood,JSON.parse(localStorage.getItem('blockshire-save-v2')).walkBag.wood]),[wood+1,2,2]);
 await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>walkBagSize()),2);
 noErrors(v)
});

test('Nether portal apron and rotation are physically walkable without passing through the frame uprights',{timeout:50000},async t=>{
 const v=await start(t,{width:1100,height:760,touch:false,seed:null}),p=v.page;
 await openFirstPersonKit(p,false);
 const proof=await p.evaluate(()=>{
  const b={id:S.seq++,type:'nether',x:5,z:5,realm:R(),hp:100,progress:1,rotation:0,level:1};
  S.buildings.push(b);
  for(const n of makeNodes(R()))if(Math.hypot(n.x-b.x,n.z-b.z)<4)permanentlyClear(n);
  navRevision++;terrainDirty=objectsDirty=true;
  const approach=portalEntrance(b,{x:5,z:7.2});
  const before=[walkable(5,6.05),walkable(3.7,5),segmentClear(5,7.15,5,6),approach?.z,portalPadHeight(5,6)];
  b.rotation=1;navRevision++;
  return {before,rotated:[walkable(6.05,5),walkable(5,3.7),segmentClear(7.15,5,6,5)]};
 });
 assert.deepEqual(proof.before.slice(0,3),[true,false,true]);
 assert.ok(proof.before[3]>6&&proof.before[4]>=0,JSON.stringify(proof));
 assert.deepEqual(proof.rotated,[true,false,true]);
 noErrors(v)
});
test('the visitor can pulse redstone by aiming in first and third person, on finished paving, with automatic release',{timeout:50000},async t=>{
 const v=await start(t,{width:1100,height:760,touch:false,deny:true,seed:null}),p=v.page;
 await openFirstPersonKit(p,false);
 const loc=await p.evaluate(()=>{
  const x=5,z=4,put=(type,x,z)=>({id:S.seq++,type,x,z,realm:R(),hp:100,progress:1,rotation:0,level:1});
  for(const n of makeNodes(R()))if(Math.hypot(n.x-x,n.z-z)<4)permanentlyClear(n);
  S.progression.chapter=2;S.r.stone=50;S.terrainEdits['Overworld:'+x+','+z]=0;
  const b=put('redbutton',x,z),lamp=put('redlamp',x+1,z);S.buildings.push(b,lamp);navRevision++;
  const before=canBuild('cobble',x,z);finishBuilding({...put('cobble',x,z),progress:.9});navRevision++;terrainDirty=objectsDirty=true;
  const mount=roadMountHeight(b);Object.assign(player,{x,z:z+2,y:playerHeight(x,z+2)});az=0;el=Math.atan2(player.y+1.48-(mount+.16),2);playerViewTarget();syncWalkKit(true);
  return {id:b.id,lamp:lamp.id,x,z,mount,before,walk:walkable(x,z)}
 });
 assert.equal(loc.before,'');assert.equal(loc.walk,true);assert.ok(Math.abs(loc.mount-.043)<.001, JSON.stringify(loc));
 await p.waitForFunction(id=>walkKitRay().object?.id===id,loc.id);
 await p.keyboard.press('e');await p.waitForFunction(id=>circuitPower().has(id),loc.lamp);
 await p.waitForFunction(id=>!circuitPower().has(id),loc.lamp);
 await p.keyboard.press('v');
 const pixel=await p.evaluate(({x,z,mount})=>{const bounds=canvas.getBoundingClientRect();return projectionOverlay(bounds.width,bounds.height)([x,mount+.145,z]);},loc);
 assert.ok(pixel,'button remains in the third-person camera view');
 await p.mouse.click(pixel[0],pixel[1]);
 await p.waitForFunction(id=>circuitPower().has(id),loc.lamp);
 await p.waitForFunction(id=>!circuitPower().has(id),loc.lamp);
 await p.evaluate(id=>{playerStop();selectBuilding(id)},loc.id);
 await p.locator('#selection').getByRole('button',{name:'Press button'}).click();
 await p.waitForFunction(id=>circuitPower().has(id),loc.lamp);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('blockshire-save-v2')).buildings.find(b=>b.type==='redbutton')?.on),undefined);
 noErrors(v)
});
test('a real deposit goes into the pack rather than village stock and survives exiting',{timeout:60000},async t=>{
 const v=await start(t,{width:1100,height:760,touch:false,deny:true,seed:null}),p=v.page;
 await openFirstPersonKit(p,false);
 const setup=await p.evaluate(()=>{
  const nodes=makeNodes(R()).filter(n=>n.type==='stone'&&validNode(n,true)).sort((a,b)=>dist2(a,player)-dist2(b,player)).slice(0,22);
  for(const n of nodes)for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2],[2,1],[-2,-1],[1,-2],[1,2]]){
   const x=n.x+dx,z=n.z+dz;
   if(!walkable(x,z))continue;
   Object.assign(player,{x,z,y:playerHeight(x,z)});az=Math.atan2(dx,dz);el=Math.atan2(player.y+1.48-ground(n.x,n.z)-.4,Math.hypot(dx,dz));
   playerViewTarget();syncWalkKit(true);
   if(player.kit.aim.work?.id===n.id&&!player.kit.aim.reason)return {id:n.id,stock:S.r.stone};
  }
  throw Error('No safe stone deposit found for the walking fixture');
 });
 const q=await worldPoint(p);await p.mouse.move(q.x,q.y);await p.mouse.down();
 await p.waitForFunction(()=>S.walkBag?.stone===2);await p.mouse.up();
 assert.equal(await p.evaluate(id=>!!(S.cleared?.[id]||S.depleted[id]),setup.id),true);
 assert.equal(await p.evaluate(()=>S.r.stone),setup.stock);
 await p.keyboard.press('i');await p.getByRole('heading',{name:'Supply pack',exact:true}).waitFor({state:'visible'});
 await p.getByText('Stone × 2',{exact:true}).waitFor({state:'visible'});
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('blockshire-save-v2')).walkBag.stone),2);
 noErrors(v)
});
test('axe and sword target natural wood and wildlife without granting treasury resources',{timeout:65000},async t=>{
 const v=await start(t,{width:1100,height:760,touch:false,deny:true,seed:null}),p=v.page;
 await openFirstPersonKit(p,false);
 const stock=await p.evaluate(()=>[S.r.wood,S.r.food]);
 const aim=async kind=>p.evaluate(kind=>{
  const isTree=kind==='tree';
  const source=isTree?makeNodes(R()).filter(n=>n.type==='wood'&&validNode(n,true)):animalList().filter(a=>wildHuntYield(a)>0);
  for(const t of source.sort((a,b)=>dist2(a,player)-dist2(b,player)).slice(0,25)){
   const y=isTree?ground(t.x,t.z)+1.1:renderedAnimalHeight(t)+renderedAnimalBounds(t)[3]*.4;
   for(let i=0;i<8;i++){
    const angle=i*Math.PI/4,d=isTree?2.1:1.85,x=t.x+Math.cos(angle)*d,z=t.z+Math.sin(angle)*d;
    if(!walkable(x,z))continue;
    Object.assign(player,{x,z,y:playerHeight(x,z)});az=Math.atan2(x-t.x,z-t.z);el=Math.atan2(player.y+1.48-y,d);playerViewTarget();syncWalkKit(true);
    const a=player.kit.aim;
    if(a.work?.id===t.id&&!a.reason)return {id:t.id,units:a.work.units};
   }
  }
  throw Error('No visible eligible '+kind);
 },kind);
 await p.keyboard.press('4');const tree=await aim('tree'),q=await worldPoint(p);
 await p.mouse.move(q.x,q.y);await p.mouse.down();
 await p.waitForFunction(n=>S.walkBag?.wood===n,tree.units);await p.mouse.up();
 assert.equal(await p.evaluate(id=>!!S.cleared[id],tree.id),true);
 await p.keyboard.press('5');const animal=await aim('animal');
 await p.mouse.down();await p.waitForFunction(n=>S.walkBag?.food===n,animal.units);await p.mouse.up();
 assert.equal(await p.evaluate(id=>!!S.cleared[id],animal.id),true);
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.r.food]),stock);
 noErrors(v)
});
