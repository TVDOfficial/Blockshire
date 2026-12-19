'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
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
async function assertNoDev(p){
 assert.equal(await p.locator('#devMenuButton,.eventtools,#raid,#dragon').count(),0);
 const status=await p.evaluate(()=>{
  const event=new KeyboardEvent('keydown',{key:'F8',bubbles:true,cancelable:true});
  document.dispatchEvent(event);
  const exports=['openDevMenu','openDevSettings','setDevMode','startDevSession','endDevSession','restoreDevCheckpoint',
   'devAction','devToggle','devSpeed','devGrantResource','devSummonTrader','devRedevelop','devFinishConstruction','loadDemo'];
  return {exports:exports.filter(n=>typeof window[n]!=='undefined'),options:typeof devOptions,
   f8:event.defaultPrevented,testMayor:mayorTestMode(),questGate:techLocked('barracks'),
   testRaid:startEvent('raid',true),testDragon:startEvent('dragon',true),events:S.events.length};
 });
 assert.deepEqual(status,{exports:[],options:'undefined',f8:false,testMayor:false,questGate:status.questGate,
  testRaid:false,testDragon:false,events:0});
 assert.ok(status.questGate,'barracks must stay locked');
 await p.keyboard.press('F8');
 assert.equal(await p.locator('#dialog[data-window="developer"]').count(),0);
}
for(const mobile of [false,true])test((mobile?'phone':'desktop')+' old Dev preference and URL cannot enable tools; normal UI still works',async t=>{
 const {p,errors}=await launch(t,mobile);p.setDefaultTimeout(10000);
 await p.evaluate(()=>{localStorage.setItem(KEY+'-developer-mode','1');S.day=3;S.r.gold=37;S.r.wood=21;S.nextMerchant=1e9;S.trader=null;saveGame(true)});
 await p.goto(origin+'/?cpu=1&offline=1&dev=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 await assertNoDev(p);
 await click(p,mobile,p.locator('#mobileNav [data-mobile-tab=people]'));
 await click(p,mobile,p.locator('#people .worker-name').first());
 await p.locator('#selection .resident-title').waitFor();
 await p.evaluate(()=>window.gameHUD.dismiss());
 await p.locator('[data-speed="1"]:visible').first().click();
 await p.waitForFunction(()=>speed===1);
 await p.locator('[data-speed="0"]:visible').first().click();
 await p.waitForFunction(()=>speed===0);
 await openSettings(p,mobile);
 assert.equal(await p.getByRole('button',{name:/Developer tools/}).count(),0);
 await click(p,mobile,p.getByRole('button',{name:/Diagnostics Game logs/}));
 await p.getByRole('heading',{name:'Diagnostics',exact:true}).waitFor();
 await p.getByRole('button',{name:'Close window'}).click();
 await openSettings(p,mobile);
 await click(p,mobile,p.getByRole('button',{name:/Recover a village/}));
 assert.equal(await p.getByRole('button',{name:/Demo kingdom|Developer settings|Restore pre-test save/}).count(),0);
 await p.getByRole('button',{name:/Recover autosave/}).waitFor();
 assert.deepEqual(await p.evaluate(()=>[S.r.gold,S.r.wood,localStorage.getItem(KEY+'-developer-mode')]),[37,21,'1']);
 assert.deepEqual(errors,[]);
});

test('a previous test session keeps its active world and only restores pre-test data on confirmation',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  S.nextMerchant=1e9;S.r.gold=37;S.day=3;S.workers[0].name='Pre-test';
  const checkpoint=JSON.stringify(S);
  localStorage.setItem(KEY+'-developer-checkpoint',checkpoint);
  localStorage.setItem(KEY+'-developer-mode','1');
  S.r.gold=8800;S.r.wood=storageCapacity()+59;S.day=8;S.workers[0].name='Test-session village';saveGame(true);
 });
 await p.reload();await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 const handles=()=>p.evaluate(()=>[S.r.gold,S.day,S.workers[0].name,JSON.parse(localStorage.getItem(KEY+'-developer-checkpoint')).r.gold]);
 assert.deepEqual(await handles(),[8800,8,'Test-session village',37]);
 assert.equal(await p.evaluate(()=>S.r.wood-storageCapacity()),59);
 await openSettings(p,false);await p.getByRole('button',{name:/Recover a village/}).click();
 const button=p.getByRole('button',{name:/Restore pre-test save/});
 p.once('dialog',d=>d.dismiss());await button.click();
 assert.deepEqual(await handles(),[8800,8,'Test-session village',37]);
 p.once('dialog',d=>d.accept());
 await Promise.all([p.waitForNavigation(),button.click()]);
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 assert.deepEqual(await handles(),[37,3,'Pre-test',37]);
 assert.deepEqual(errors,[]);
});
