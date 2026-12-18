'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:568}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}


async function openSettings(p,mobile){
 if(mobile){await p.locator('#mobileNav [data-mobile-tab=tools]').tap();await p.locator('#phoneMenuSettings').tap()}
 else await p.locator('#quickSettings').click();
}
async function click(p,mobile,loc){return mobile?loc.tap():loc.click()}
for(const mobile of [false,true])test((mobile?'phone':'desktop')+' dev opt-in, guarded tools, resource caps and restore point',async t=>{
 const {p,errors}=await launch(t,mobile);p.setDefaultTimeout(8000);
 await p.evaluate(()=>{S.day=3;S.r.gold=37;S.r.wood=2;S.nextMerchant=1e9;S.trader=null;saveGame(true);renderUI()});
 const state=()=>p.evaluate(()=>({gold:S.r.gold,wood:S.r.wood,trader:!!S.trader,checkpoint:localStorage.getItem(KEY+'-developer-checkpoint'),enabled:devEnabled,active:devReady()}));
 assert.equal(await p.locator('#devMenuButton').isVisible(),false);
 await p.keyboard.press('F8');
 assert.equal(await p.locator('#dialog[data-window="developer"]').isVisible(),false);
 await p.evaluate(()=>{devGrantResource('gold','111');devSummonTrader();devAction('resources');devToggle('storage')});
 assert.deepEqual(await state(),{gold:37,wood:2,trader:false,checkpoint:null,enabled:false,active:false});
 await openSettings(p,mobile);
 await click(p,mobile,p.getByRole('button',{name:/Developer tools Optional/}));
 await click(p,mobile,p.getByRole('button',{name:'Show Dev shortcut'}));
 await click(p,mobile,p.getByRole('button',{name:'Close window'}));
 const shortcut=p.locator('#devMenuButton');
 const box=await shortcut.boundingBox();assert.ok(box&&box.height>=44&&box.width>=43);
 if(mobile)await shortcut.tap();else await p.keyboard.press('F8');
 assert.equal((await state()).checkpoint,null);
 const start=p.getByRole('button',{name:'Start local test session'});
 p.once('dialog',d=>d.dismiss());await click(p,mobile,start);assert.equal((await state()).active,false);
 p.once('dialog',d=>d.accept());await click(p,mobile,start);
 const s=await state();assert.equal(s.gold,37);assert.equal(s.active,true);assert.equal(JSON.parse(s.checkpoint).r.gold,37);
 const add=p.getByRole('button',{name:'Add to local save'});
 const amount=p.getByLabel('Amount');
 await amount.fill('1.2');await click(p,mobile,add);assert.match(await p.locator('#devResult').innerText(),/whole amount/);
 await amount.fill('123');await click(p,mobile,add);assert.equal((await state()).gold,160);
 await p.getByLabel('Resource',{exact:true}).selectOption('wood');await amount.fill('99999');
 await click(p,mobile,add);assert.match(await p.locator('#devResult').innerText(),/capacity or test balance limit/);
 assert.equal(await p.evaluate(()=>storageFree()),0);
 const trader=p.getByRole('button',{name:'Summon trader'});
 await click(p,mobile,trader);assert.equal((await state()).trader,true);
 const id=await p.evaluate(()=>S.trader.id);
 await click(p,mobile,trader);assert.equal(await p.evaluate(()=>S.trader.id),id);assert.match(await p.locator('#devResult').innerText(),/already in progress/i);
 const arrival=await p.evaluate(async()=>{const t=S.trader,start=[t.x,t.z];for(let i=0;i<1000&&S.trader?.phase==='arriving';i++){S.elapsed+=.1;traderTick(.1);if(i%10===0)await new Promise(r=>setTimeout(r,0))}return {phase:S.trader?.phase,dist:Math.hypot(t.x-start[0],t.z-start[1])}});
 assert.equal(arrival.phase,'trading',JSON.stringify(arrival));assert.ok(arrival.dist>5);
 assert.equal(await p.evaluate(()=>traderHere()),true);
 await click(p,mobile,p.getByRole('button',{name:'Ignore build unlocks'}));
 assert.equal(await p.evaluate(()=>devOptions.unlocks),true);
 p.once('dialog',d=>d.accept());await click(p,mobile,p.getByRole('button',{name:'Restore pre-test save'}));
 await p.waitForFunction(()=>typeof devReady==='function'&&devEnabled&&!devReady());
 const restored=await state();
 assert.equal(restored.gold,37);assert.equal(restored.wood,2);assert.equal(restored.trader,false);assert.equal(restored.active,false);
 assert.ok(restored.checkpoint);assert.equal(await p.evaluate(()=>devOptions.unlocks),false);
 assert.deepEqual(errors,[]);

});


test('short touch landscape Dev launcher is reachable and backup failure keeps changes locked',async t=>{
 const {p,errors}=await launch(t,true);
 await p.setViewportSize({width:568,height:320});
 await openSettings(p,true);
 await p.getByRole('button',{name:/Developer tools Optional/}).tap();
 await p.getByRole('button',{name:'Show Dev shortcut'}).tap();
 await p.getByRole('button',{name:'Close window'}).tap();
 const button=p.locator('#devMenuButton');const box=await button.boundingBox();
 assert.ok(box&&box.height>=44&&box.x+box.width<=568);
 await button.tap();
 await p.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===DEV_CHECKPOINT)throw new DOMException('Storage full','QuotaExceededError');return set.call(this,k,v)}});
 p.once('dialog',d=>d.accept());
 await p.getByRole('button',{name:'Start local test session'}).tap();
 assert.match(await p.locator('#devResult').innerText(),/did not start/);
 assert.equal(await p.evaluate(()=>devReady()||localStorage.getItem(DEV_CHECKPOINT)!==null),false);
 assert.equal(await p.getByRole('button',{name:'Summon trader'}).count(),0);
 assert.deepEqual(errors,[]);
});
