/* Loopback-only browser regression, with disposable v2 fixtures.
   CHROMIUM_PATH=... node --test tests/walk-controls.test.cjs */
'use strict';
const assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const {createServer}=require('node:http'), fs=require('node:fs'), path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,origin,browser;

before(async()=>{
 server=createServer((req,res)=>{
  const name=new URL(req.url,'http://loopback').pathname.slice(1)||'index.html';
  if(!/^[a-z0-9-]+\.(html|js|css|svg)$/i.test(name))return res.writeHead(404).end();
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
 if(!await p.locator('#playerEnter').isVisible())await press(p,'#mobileNav [data-mobile-tab=tools]',touch);
 await press(p,'#playerEnter',touch);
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
  for(const [a,b] of [[.62,.48],[.51,.56],[.71,.54],[.6,.6]])if(document.elementFromPoint(innerWidth*a,innerHeight*b)===canvas)return {x:innerWidth*a,y:innerHeight*b};
  throw Error('No exposed world under intended input area');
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
  await press(p,'#playerView',true);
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
 await p.keyboard.press('v');await p.waitForFunction(()=>player.firstPerson);
 const at=await worldPoint(p), before=await view(p);
 await p.mouse.move(at.x,at.y);await p.mouse.down();
 await p.waitForFunction(()=>document.pointerLockElement===canvas);
 await p.mouse.move(at.x+56,at.y+22,{steps:5});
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
 await enter(p,false);await press(p,'#playerView',false);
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
  await enter(p,true);await press(p,'#playerView',true);
  await p.waitForFunction(()=>player?.firstPerson);
  const q=p.locator('#questGuide');
  if(await q.getByRole('button',{name:'Expand current quest'}).isVisible())await q.getByRole('button',{name:'Expand current quest'}).tap();
  await q.getByRole('button',{name:'Open quest journal'}).tap();
  await p.locator('#modal.show').waitFor({state:'visible'});
  await p.keyboard.press('Escape');
  await p.locator('#modal.show').waitFor({state:'hidden'});
  assert.ok((await view(p)).fp,'journal reading leaves first person on');
  await q.locator('.quest-go').tap();
  await p.waitForFunction(()=>!player&&document.body.dataset.hudPanel==='inspector');
  await p.locator('#right.role-sheet').waitFor({state:'visible'});
  await p.locator('#right [data-profession="Woodcutter"]').first().waitFor({state:'visible'});
  assert.equal(await saveDigest(p),fresh,'opening the profession choices must not assign or spend anything');
  noErrors(v)
 });
}

test('Walk quest blueprint hands back to the touch placer and still requires confirmation',{timeout:65000},async t=>{
 const v=await start(t,{width:390,height:844,touch:true,seed:null}),p=v.page;
 await p.evaluate(()=>{
  S.progression.goals.profession=S.progression.goals.resources=true;
  S.harvest=true;S.r.wood=Math.max(S.r.wood,40);S.r.stone=Math.max(S.r.stone,20);renderUI()
 });
 await p.waitForFunction(()=>activeQuest()?.id==='cottage');
 const before=await saveDigest(p);
 await enter(p,true);await press(p,'#playerView',true);
 await p.locator('#questGuide .quest-go').tap();
 await p.waitForFunction(()=>!player&&touchPlacement()&&mode==='house');
 await p.locator('#touchBuildDock').waitFor({state:'visible'});
 assert.equal(await saveDigest(p),before,'opening a blueprint does not place or pay for it');
 noErrors(v)
});

test('mouse-clicking First person gives Space to the world, not the camera button',{timeout:45000},async t=>{
 const v=await start(t,{width:1160,height:780,touch:false,seed:null}),p=v.page;
 await enter(p,false);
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
