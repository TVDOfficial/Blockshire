'use strict';
/* CHROMIUM_PATH=... node --test tests/landscape-placement-visibility.test.cjs
 * Optional BLOCKSHIRE_LANDSCAPE_EXPORT: disposable played pre-cottage export.
 * No browser requests leave our loopback origin or access any existing games.
 */
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
  'save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','logo.svg','favicon.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
const key='blockshire-save-v2';
let browser,server,origin,fixture;

before(async()=>{
  // Compact equivalent of our played Day 1 checkpoint. It has the first two
  // achievements and no building; only the interactions below position/pay.
  fixture=process.env.BLOCKSHIRE_LANDSCAPE_EXPORT?JSON.parse(await fs.readFile(process.env.BLOCKSHIRE_LANDSCAPE_EXPORT,'utf8')):{
    version:2,terrainVersion:2,growthVersion:1,day:1,time:11.27,elapsed:104.69,realm:'Overworld',harvest:15,
    r:{wood:63,stone:28,food:8,ore:4,redstone:10,gold:25},buildings:[],owned:{Overworld:['0,0'],Nether:[],End:[]},
    workers:[{id:1,name:'Theo',x:-.58,z:2.42,role:'Miner',primaryRole:'Miner',hp:100,realm:'Overworld',phase:'seek'}],
    progression:{chapter:0,goals:{profession:true,resources:true},guideWelcome:true},tutorialIntroduced:true,seq:1,
    clearingMigrated:{Overworld:true},cleared:Object.fromEntries(['-1,3','1,3','3,3','1,-3','3,-1'].map(k=>['Overworld:'+k,true])),
    // Remaining deposits at the played checkpoint were already mined. Their
    // exact future return times are irrelevant while this test is paused.
    depleted:Object.fromEntries(['-5,1','-5,-1','-5,-3','-3,-5','5,-3','7,-1','3,-9','-5,-9','-3,7','-3,-7','5,-1','-3,5','-5,5'].map(k=>['Overworld:'+k,3000]))
  };
  fixture.offlineEligible=false;
  server=http.createServer(async(req,res)=>{
    const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(req.method!=='GET'||!files.has(f)){res.writeHead(404).end();return}
    try{res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,f)))}
    catch{if(!res.headersSent)res.writeHead(404);res.end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
    args:['--disable-background-networking','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));});

async function landscape(t){
  const ctx=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1,isMobile:true,
    hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  t.after(()=>ctx.close());
  const remote=[],errors=[];
  await ctx.route('**/*',r=>{
    if(new URL(r.request().url()).origin===origin)return r.continue();
    remote.push(r.request().url());return r.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(7000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(({key,world})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(world));
    localStorage.setItem(key+'-graphics','{"preset":"Low"}');
    localStorage.setItem(key+'-background','off');
  },{key,world:fixture});
  await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
  await p.locator('button[data-speed="0"]:visible').first().tap();
  const cdp=await ctx.newCDPSession(p);
  const touch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{...point,id:0}]:[]});
  const tap=async point=>{await touch('touchStart',point);await touch('touchEnd')};
  async function drag(from,to){
    await touch('touchStart',from);await touch('touchMove',to);await touch('touchEnd');
  }
  async function checkOrigin(point){
    const id=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,point);
    assert.equal(id,'view',JSON.stringify({point,id}));
  }
  await p.locator('#mobileNav [data-mobile-tab="build"]').tap();
  await p.locator("#tiles [onclick=\"choose('house')\"]").tap();
  await p.locator('#touchBuildDock:not([hidden])').waitFor();
  const first={x:394,y:162};await checkOrigin(first);await tap(first);
  const before=await measure(p);
  assert.deepEqual(before.cell,{x:-3.5,z:-1.5});assert.equal(before.legal,'');
  assert.equal(before.disabled,false);assert.equal(before.built,0);
  await checkOrigin({x:100,y:145});await drag({x:100,y:145},{x:390,y:145});
  const above=await measure(p);
  assert.deepEqual(above.cell,before.cell,'panning must keep the staged world tile');
  assert.equal(above.legal,'');assert.equal(above.built,0);
  assert.deepEqual(above.resources,before.resources,'no touch on the world can spend resources');
  assert.ok(above.anchor[0]>above.dock[0]&&above.anchor[0]<above.dock[2]&&above.anchor[1]<above.dock[1]-20,
    'anchor is above the dock in its x-range: '+JSON.stringify(above));
  assert.equal(above.hit,'world');
  const clean=()=>{assert.deepEqual(errors,[]);assert.deepEqual(remote,[])};
  return {p,above,drag,checkOrigin,tap,clean};
}

const measure=p=>p.evaluate(()=>{
  const check=touchPlacementCheck(),at=check.p,anchor=placementScreenPoint(at),dock=$('touchBuildDock'),b=dock.getBoundingClientRect();
  const hit=anchor&&document.elementFromPoint(anchor[0],anchor[1]);
  return {cell:at&&{x:at.x,z:at.z},anchor,dock:[b.left,b.top,b.right,b.bottom],hit:hit===canvas?'world':hit?.closest('#touchBuildDock')?'dock':'other',
    disabled:$('touchBuildConfirm').disabled,status:$('touchBuildStatus').textContent,
    visible:placementVisible(at,lineDraw),legal:check.err,built:S.buildings.length,resources:{...S.r}};
});
async function confirm(p,above){
  const button=p.locator('#touchBuildConfirm');
  // A separate tap after the camera settles, not the release of the pan.
  await p.waitForFunction(()=>!cameraMoving&&!drag&&touchPoints.size===0);
  await button.evaluate(el=>{
    window.placementConfirmTrace=[];
    for(const type of ['pointerdown','pointerup','touchstart','touchend','click']){
      document.addEventListener(type,e=>placementConfirmTrace.push([type,e.target.id,e.cancelable,e.defaultPrevented,
        touchPoints.size,!!drag,$('touchBuildConfirm').disabled]),{passive:true,capture:true});
    }
  });
  await button.tap();
  try{await p.waitForFunction(n=>S.buildings.length===n+1,above.built,{timeout:3000})}
  catch{
    assert.fail(JSON.stringify({preview:await measure(p),trace:await p.evaluate(()=>placementConfirmTrace),
      detail:await p.evaluate(()=>({toast:$('toast').textContent,pointers:touchPoints.size,drag:!!drag}))}));
  }
  const result=await p.evaluate(key=>{
    const building=S.buildings.at(-1),saved=JSON.parse(localStorage.getItem(key));
    return {count:S.buildings.length,x:building?.x,z:building?.z,wood:S.r.wood,stone:S.r.stone,
      saved:[saved.buildings.at(-1)?.x,saved.buildings.at(-1)?.z]};
  },key);
  assert.deepEqual(result,{count:above.built+1,...above.cell,wood:above.resources.wood-15,stone:above.resources.stone-4,
    saved:[above.cell.x,above.cell.z]});
}

test('a green cottage above the landscape side dock may be confirmed exactly once',async t=>{
  const {p,above,clean}=await landscape(t);
  t.diagnostic(JSON.stringify(above));
  assert.equal(above.visible,true,'the side dock does not occupy every row on the right');
  assert.equal(above.disabled,false,above.status);
  await confirm(p,above);clean();
});
test('the same cottage actually under the side dock remains blocked until Find',async t=>{
  const {p,above,drag,tap,checkOrigin,clean}=await landscape(t);
  const from={x:270,y:140};await checkOrigin(from);await drag(from,{x:270,y:230});
  const under=await measure(p);t.diagnostic(JSON.stringify(under));
  assert.deepEqual(under.cell,above.cell);assert.equal(under.legal,'');
  assert.equal(under.hit,'dock','block a real overlap, not merely the dock’s horizontal range');
  assert.equal(under.visible,false);assert.equal(under.disabled,true);
  const b=await p.locator('#touchBuildConfirm').boundingBox();
  await tap({x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)});
  assert.deepEqual((await measure(p)).resources,above.resources);assert.equal((await measure(p)).built,0);
  await p.locator('#touchBuildFind').tap();
  const shown=await measure(p);
  assert.deepEqual(shown.cell,above.cell);assert.equal(shown.hit,'world');
  assert.equal(shown.visible,true);assert.equal(shown.disabled,false);
  assert.deepEqual(shown.resources,above.resources);assert.equal(shown.built,0);
  await confirm(p,shown);clean();
});

test('opening placement options only blocks the footprint while the popup covers it',async t=>{
  const {p,above,clean}=await landscape(t);
  const details=p.locator('#touchBuildDock details'),summary=details.locator('summary');
  await p.waitForFunction(()=>!cameraMoving&&!drag&&touchPoints.size===0);
  await summary.tap();
  await p.waitForFunction(()=>$('touchBuildDock').querySelector('details').open&&$('touchBuildConfirm').disabled);
  const covered=await measure(p);t.diagnostic(JSON.stringify(covered));
  assert.deepEqual(covered.cell,above.cell);assert.equal(covered.hit,'dock');
  assert.equal(covered.visible,false);assert.deepEqual(covered.resources,above.resources);
  await summary.tap();
  await p.waitForFunction(()=>!$('touchBuildDock').querySelector('details').open&&!$('touchBuildConfirm').disabled);
  const clear=await measure(p);
  assert.deepEqual(clear.cell,above.cell);assert.equal(clear.hit,'world');assert.equal(clear.visible,true);
  assert.deepEqual(clear.resources,above.resources);assert.equal(clear.built,0);
  clean();
});
