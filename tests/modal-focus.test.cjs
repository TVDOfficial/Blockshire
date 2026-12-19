'use strict';
// Independent local browser regression. All localStorage belongs to fresh
// Chromium contexts on a loopback origin, never a hosted/user game.
const assert=require('node:assert/strict'),{test,before,after}=require('node:test');
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let app,origin,browser;
before(async()=>{
 app=http.createServer(async (q,r)=>{
  const name=new URL(q.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(q.method!=='GET'||!/^[a-z][a-z0-9-]*[.](html|css|js|svg|webp)$/i.test(name)){r.writeHead(404).end();return}
  try{const data=await fs.readFile(path.join(root,name));r.writeHead(200,{'Content-Type':types[name.split('.').pop()]});r.end(data)}
  catch(_){r.writeHead(404).end()}
 });
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+app.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();app?.close()});
async function boot(t,touch=false){
 const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1300,height:760},
  hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
 t.after(()=>context.close());await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.locator('#beginGuided').press('Enter');
 await p.locator('#modal.show').waitFor({state:'hidden'});
 return {p,errors}
}
const active=p=>p.evaluate(()=>{const a=document.activeElement;return a.id||a.textContent.trim()});
const panel=p=>p.evaluate(()=>document.body.dataset.hudPanel);
const modal=p=>p.evaluate(()=>document.getElementById('modal').classList.contains('show'));
const within=p=>p.evaluate(()=>document.getElementById('dialog').contains(document.activeElement));
const row=(p,title)=>p.locator('#dialog .menu-row').filter({has:p.getByText(title,{exact:true})});
async function press(p,key,expected){
 await p.keyboard.press(key);
 if(expected)assert.equal(await active(p),expected,key+' landed on wrong control')
}
test('closed Reset details do not escape Settings; open details and disabled reset remain safe',async t=>{
 const {p,errors}=await boot(t);
 await p.locator('#quickSettings').press('Enter');assert.equal(await active(p),'resumeSettings');
 const reset=p.locator('.advanced-world summary'),confirming=p.getByText('Reset world',{exact:true});
 assert.equal(await confirming.isVisible(),false);
 await reset.focus();await p.keyboard.press('Tab');
 assert.ok(await within(p));assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('window-close')),true);
 await press(p,'Shift+Tab','Reset options');
 await press(p,'Enter');assert.equal(await confirming.isVisible(),true);
 await p.keyboard.press('Tab');assert.match(await active(p),/Reset world/);
 await p.keyboard.press('Tab');assert.ok(await within(p));assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('window-close')),true);
 // Start from the opt-in volume UI. Native sliders still accept arrows.
 const sounds=p.locator('#dialog summary').filter({hasText:'Volume'});
 await sounds.press('Enter');const volume=p.locator('#musicVolume'),was=+await volume.inputValue();
 const opposite=was>=100?'ArrowLeft':'ArrowRight';await volume.press(opposite);
 assert.notEqual(+await volume.inputValue(),was);
 // The Reset confirmation input itself stops bubble-phase key events.
 // Capture-phase wrapping must still skip the disabled destructive action.
 await p.locator('.reset-world-row').press('Enter');
 assert.equal(await p.locator('#gameWindowTitle').innerText(),'Reset your kingdom?');
 const input=p.locator('#resetWorldConfirm'),disabled=p.locator('#confirmWorldReset');
 assert.equal(await disabled.isDisabled(),true);await input.fill('RE');
 await press(p,'Tab','Cancel');await p.keyboard.press('Tab');assert.ok(await within(p));
 assert.equal(await disabled.isDisabled(),true);assert.equal(await input.inputValue(),'RE');
 await press(p,'Escape','quickSettings');assert.equal(await modal(p),false);
 assert.deepEqual(errors,[])
});
test('nested Diagnostics and Game logs take focus and return to the exact Settings launcher',async t=>{
 const {p,errors}=await boot(t);
 await p.locator('#quickSettings').press('Enter');
 await row(p,'Diagnostics').press('Enter');assert.equal(await p.locator('#gameWindowTitle').innerText(),'Diagnostics');
 assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('window-close')),true);
 for(let i=0;i<22;i++){await p.keyboard.press(i===10?'Shift+Tab':'Tab');assert.ok(await within(p),'tab '+i+' escaped Diagnostics')}
 await row(p,'Game logs').press('Enter');assert.equal(await p.locator('#gameWindowTitle').innerText(),'Game logs');
 for(let i=0;i<22;i++){await p.keyboard.press(i===10?'Shift+Tab':'Tab');assert.ok(await within(p),'tab '+i+' escaped Game logs')}
 await press(p,'Escape','quickSettings');assert.equal(await modal(p),false);assert.deepEqual(errors,[])
});
test('keyboard from the touch Tools drawer restores that Settings control without forcing the drawer on touch',async t=>{
 const {p,errors}=await boot(t,true);
 const tools=p.locator('#mobileNav [data-mobile-tab=tools]'), settings=p.locator('#phoneMenuSettings');
 await tools.press('Enter');assert.equal(await panel(p),'tools');await settings.press('Enter');assert.equal(await active(p),'resumeSettings');
 await press(p,'Escape','phoneMenuSettings');assert.equal(await panel(p),'tools');
 await settings.evaluate(el=>el.blur());await settings.tap();assert.equal(await active(p),'resumeSettings');
 await p.locator('#resumeSettings').tap();await p.waitForFunction(()=>document.body.dataset.hudPanel==='none');
 assert.equal(await modal(p),false);assert.deepEqual(errors,[])
});
