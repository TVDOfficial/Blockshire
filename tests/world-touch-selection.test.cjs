'use strict';
// CHROMIUM_PATH=... node --test tests/world-touch-selection.test.cjs
// BLOCKSHIRE_BROWSER=webkit WEBKIT_PATH=... (optional) tests the WebKit touch
// path, not the native iOS loupe. No browser opens the real production origin.
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require('playwright');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');

const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const useWebKit=process.env.BLOCKSHIRE_BROWSER==='webkit';
const files=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
  'save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','logo.svg','favicon.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let browser,server,origin;
before(async()=>{
  server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(req.method!=='GET'||!files.has(name)){res.writeHead(404).end();return}
    try{
      const bytes=await fs.readFile(path.join(root,name));
      res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(bytes);
    }catch{res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=useWebKit?await webkit.launch({headless:true,executablePath:process.env.WEBKIT_PATH}):
    await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
      args:['--disable-background-networking','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))});

async function phone(t,options={}){
  const ctx=await browser.newContext({...devices['iPhone 13'],screen:{width:390,height:844},
    viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  t.after(()=>ctx.close());
  const errors=[],remote=[];
  await ctx.route('**/*',r=>{
    if(new URL(r.request().url()).origin===origin)return r.continue();
    remote.push(new URL(r.request().url()).origin);return r.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(clipboardDenied=>{
    localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
    if(clipboardDenied)Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async()=>{throw Error('Test clipboard unavailable')}
    }});
    window.worldTouchQA=[];
    for(const type of ['touchstart','touchmove','touchend','pointerdown','pointerup','click','paste']){
      document.addEventListener(type,e=>worldTouchQA.push({type,target:e.target.closest?.('a[href],button,textarea,input,select,canvas')?.id||e.target.id,trusted:e.isTrusted,
        cancelable:e.cancelable,cancelled:e.defaultPrevented}),{passive:true});
    }
  },!!options.clipboardDenied);
  await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Play without tips',exact:true}).tap({timeout:30000});
  await page.waitForFunction(()=>document.body.dataset.hudPanel==='none');
  await page.locator('button[data-speed="0"]:visible').first().tap();
  const clear=()=>page.evaluate(()=>{worldTouchQA.length=0});
  const events=()=>page.evaluate(()=>worldTouchQA);
  const clean=()=>{assert.deepEqual(errors,[]);assert.deepEqual(remote,[])};
  return {page,ctx,clear,events,clean};
}
const worldPoint=page=>page.evaluate(()=>{
  const x=Math.round(innerWidth*.48),y=Math.round(innerHeight*.52);
  if(document.elementFromPoint(x,y)!==document.getElementById('view'))throw Error('Point not on world canvas');
  return {x,y};
});

test('trusted world taps suppress native defaults without cancelling touch events outside the world',async t=>{
  const o=await phone(t),p=o.page,{x,y}=await worldPoint(p);
  await o.clear();
  await p.touchscreen.tap(x,y);await p.touchscreen.tap(x,y);
  const history=(await o.events()).filter(e=>e.target==='view');
  t.diagnostic('Trusted world click events after two taps: '+history.filter(e=>e.type==='click'&&e.trusted).length);
  const starts=history.filter(e=>e.type==='touchstart');
  assert.equal(starts.length,2,JSON.stringify(history));
  assert.ok(starts.every(e=>e.trusted&&e.cancelable&&e.cancelled),'the actual world touches must suppress native selection handling: '+JSON.stringify(starts));
  assert.equal(history.filter(e=>e.type==='pointerdown'&&e.trusted).length,2);
  assert.equal(history.filter(e=>e.type==='pointerup'&&e.trusted).length,2);
  assert.equal(await p.evaluate(()=>getSelection().toString()),'');
  assert.equal(await p.evaluate(()=>visualViewport.scale),1);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.body).userSelect==='none'),false);
  await p.locator('#mobileNav [data-mobile-tab="tools"]').tap();
  await p.locator('#phoneMenuSettings:visible').tap();
  await p.getByRole('heading',{name:'Settings',exact:true}).waitFor();
  assert.equal((await o.events()).find(e=>e.type==='touchstart'&&e.target==='phoneMenuSettings')?.cancelled,false);
  // Local fragment link tests native activation, without contacting any site.
  await p.locator('#dialog .window-scroll').evaluate(el=>{
    const a=document.createElement('a');
    a.id='local-review-link';a.href='#local-review-link';a.textContent='Test link';
    el.prepend(a);
  });
  const link=p.getByRole('link',{name:'Test link',exact:true});
  await link.tap();
  await p.waitForFunction(()=>location.hash==='#local-review-link');
  assert.equal((await o.events()).find(e=>e.type==='touchstart'&&e.target==='local-review-link')?.cancelled,false);
  await p.evaluate(()=>history.replaceState(null,'',location.pathname+location.search));
  await link.focus();await p.keyboard.press('Enter');
  await p.waitForFunction(()=>location.hash==='#local-review-link');
  o.clean();
});

test('CDP tap-and-hold zooms both ways and stops native defaults without altering the world',{skip:useWebKit},async t=>{
  const o=await phone(t),p=o.page,cdp=await o.ctx.newCDPSession(p),at=await worldPoint(p);
  const event=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{...pt,id:0}]:[]});
  const camera=()=>p.evaluate(()=>({distance,az,el,scale:visualViewport.scale,point:[...target],resources:{...S.r},builds:S.buildings.length}));
  async function zoom(dy){
    await event('touchStart',at);await event('touchEnd');
    await event('touchStart',at);
    assert.equal(await p.evaluate(()=>!!drag?.zoom),true);
    await event('touchMove',{...at,y:at.y+Math.round(dy*.5)});
    await event('touchMove',{...at,y:at.y+dy});
    await event('touchEnd');
  }
  await o.clear();
  const before=await camera();await zoom(-56);const close=await camera();await zoom(56);const far=await camera();
  assert.ok(close.distance<before.distance*.8&&far.distance>close.distance*1.2,{before,close,far});
  assert.ok(Math.abs(far.distance-before.distance)<.1);
  assert.equal(far.az,before.az);assert.equal(far.el,before.el);assert.equal(far.scale,1);
  assert.equal(far.builds,before.builds);assert.deepEqual(far.resources,before.resources);
  const history=(await o.events()).filter(e=>e.target==='view'&&['touchstart','touchmove'].includes(e.type));
  assert.ok(history.some(e=>e.type==='touchmove')&&history.length>=6,JSON.stringify(history));
  assert.ok(history.some(e=>e.type==='touchmove'&&e.cancelable&&e.cancelled),JSON.stringify(history));
  assert.ok(history.every(e=>e.trusted&&(!e.cancelable||e.cancelled)),JSON.stringify(history));
  assert.equal(await p.evaluate(()=>getSelection().toString()),'');
  o.clean();
});

test('Save Code still allows touch, intentional selection, keyboard entry and a valid review',async t=>{
  const o=await phone(t,{clipboardDenied:true}),p=o.page;
  await p.locator('#mobileNav [data-mobile-tab="tools"]').tap();
  await p.locator('#phoneMenuSettings:visible').tap();
  await p.getByRole('button',{name:/Recover a village/}).tap();
  await p.getByRole('button',{name:/Move to another device/}).tap();
  await p.getByRole('button',{name:'Send: create a code',exact:true}).tap();
  await p.getByText('Code ready. Paste it on the other device.',{exact:true}).waitFor();
  const sender=p.locator('#saveSendCode'),code=await sender.inputValue();
  assert.match(code,/^BS1\.[A-Za-z0-9_-]+$/);
  await p.getByRole('button',{name:'Copy code',exact:true}).tap();
  await p.getByText(/Code selected. Use your device/).waitFor();
  assert.deepEqual(await sender.evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,code.length]);
  assert.notEqual(await sender.evaluate(el=>getComputedStyle(el).userSelect),'none');
  await p.locator('#transferBack').tap();
  await p.getByRole('button',{name:'Receive: paste a code',exact:true}).tap();
  await o.clear();
  const receiver=p.locator('#savePasteCode');await receiver.tap();
  assert.equal(await receiver.evaluate(el=>document.activeElement===el),true);
  assert.equal((await o.events()).find(e=>e.type==='touchstart'&&e.target==='savePasteCode')?.cancelled,false);
  await p.keyboard.insertText(code);
  assert.equal(await receiver.inputValue(),code);
  assert.equal(await receiver.evaluate(el=>{
    const clip=new DataTransfer();clip.setData('text/plain','plain short text');
    return el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true}));
  }),true,'a normal paste in this field is not blocked');
  await p.getByRole('button',{name:'Check code',exact:true}).tap();
  await p.locator('#transferPreview').waitFor();
  assert.ok(await p.getByRole('button',{name:'Review replacement',exact:true}).isEnabled());
  o.clean();
});

test('a world contact can cancel across rotation and a subsequent drag still pans',{skip:useWebKit},async t=>{
  const o=await phone(t),p=o.page,cdp=await o.ctx.newCDPSession(p);
  const touch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{...point,id:0}]:[]});
  const start=await worldPoint(p);
  await touch('touchStart',start);
  assert.equal(await p.evaluate(()=>touchPoints.size),1);
  await p.setViewportSize({width:844,height:390});
  await touch('touchCancel');
  assert.deepEqual(await p.evaluate(()=>[touchPoints.size,!!drag,S.buildings.length]),[0,false,0]);
  const at=await worldPoint(p),targetBefore=await p.evaluate(()=>[...target]);
  await touch('touchStart',at);
  await touch('touchMove',{x:at.x+42,y:at.y+5});
  await touch('touchEnd');
  assert.notDeepEqual(await p.evaluate(()=>[...target]),targetBefore);
  assert.deepEqual(await p.evaluate(()=>[touchPoints.size,!!drag,S.buildings.length]),[0,false,0]);
  o.clean();
});
