'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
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
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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



for(const mobile of [false,true])test((mobile?'touch':'desktop')+' Got it persists across Trade tabs, reopening and reload without disabling the live quest',{timeout:45000},async t=>{
 const {p,errors}=await launch(t,mobile);p.setDefaultTimeout(8500);
 const act=l=>mobile?l.tap():l.click();
 await p.evaluate(mobile=>{
  S.day=2;S.time=10;S.r.gold=500;S.r.food=18;S.r.wood=100;
  S.progression={chapter:0,goals:{},guideWelcome:true,...(mobile?{guideSeen:{trade:true}}:{})};
  for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}
  S.trader={id:987,kind:'trader',role:'Trader',realm:'Overworld',phase:'trading',x:0,z:2.6,stop:{x:0,z:2.6},entry:{x:0,z:-40},leaveAt:S.elapsed+400,roamNext:S.elapsed+400,stock:{wood:24}};
  renderUI();saveGame(true);
 },mobile);
 const open=async()=>{await act(p.locator('#mobileNav [data-mobile-tab=kingdom]'));await act(p.locator('#managementDock [onclick="openTrader()"]'));await p.getByRole('heading',{name:'Trading post',exact:true}).waitFor()};
 const close=()=>act(p.getByRole('button',{name:'Close window',exact:true}));
 const tip=p.locator('#dialog .guide-modal-tip');
 const ack=()=>act(tip.getByRole('button',{name:'Got it',exact:true}));
 assert.deepEqual(await p.evaluate(()=>[activeQuest()?.id,!!onboardingPlan(activeQuest())?.quote]),['territory',false]);
 await open();
 if(!mobile){assert.match(await tip.innerText(),/Choose a sale or purchase/);await ack()}
 await act(p.locator('#dialog .trade-tabs button').filter({hasText:/Buy/}));
 if(process.env.BLOCKSHIRE_EXPECT_OLD_TRADE_HINT){
  assert.match(await tip.innerText(),/Choose a sale or purchase/);return;
 }
 await tip.waitFor({state:'detached'});
 await act(p.locator('#dialog .trade-tabs button').filter({hasText:/Sell/}));await tip.waitFor({state:'detached'});
 await close();await open();await tip.waitFor({state:'detached'});
 await close();await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal()});
 assert.equal(await p.evaluate(()=>S.progression.guideSeen.trade),true);
 await open();await tip.waitFor({state:'detached'});
 await close();await p.evaluate(()=>{S.r.gold=0;renderUI()});
 assert.equal(await p.evaluate(()=>!!onboardingPlan(activeQuest())?.quote),true);
 await open();assert.match(await tip.innerText(),/Sell \d+ .* gold/);
 const sale=p.locator('#dialog button.tutorial-target[onclick^="doTrade("]');
 await sale.waitFor();
 if(mobile){
  assert.equal(await tip.isVisible(),false,'phone shell intentionally hides modal tips');
  await p.evaluate(()=>{S.progression.guideSeen['trade-territory-sale']=true;saveGame(true)});
 }else await ack();
 await tip.waitFor({state:'detached'});await sale.waitFor();
 await close();await open();await tip.waitFor({state:'detached'});await sale.waitFor();
 assert.deepEqual(await p.evaluate(()=>[S.progression.guideSeen.trade,S.progression.guideSeen['trade-territory-sale'],activeQuest()?.id]),[true,true,'territory']);
 const quote=await p.evaluate(()=>onboardingPlan(activeQuest()).quote);
 await act(sale);
 assert.equal(await p.evaluate(()=>S.r.gold),quote[4]);
 assert.equal(await p.evaluate(()=>S.owned.Overworld.length),1);
 assert.deepEqual(errors,[]);
});

test('legacy generic acknowledgement does not suppress separate waiting guidance or unrelated Settings tips',{timeout:40000},async t=>{
 const {p}=await launch(t,false);p.setDefaultTimeout(8000);
 await p.evaluate(()=>{
  S.day=2;S.time=10;S.r.gold=0;S.r.food=18;S.r.wood=100;
  S.progression={chapter:0,goals:{},guideWelcome:true,guideSeen:{trade:true}};
  for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}
  S.trader=null;S.tutorialTraderUsed=false;renderUI();saveGame(true);
 });
 const open=async()=>{await p.locator('#mobileNav [data-mobile-tab=kingdom]').click();await p.locator('#managementDock [onclick="openTrader()"]').click();await p.getByRole('heading',{name:'Trading post',exact:true}).waitFor()};
 const close=()=>p.getByRole('button',{name:'Close window',exact:true}).click();
 const tip=p.locator('#dialog .guide-modal-tip');
 await open();
 assert.match(await tip.innerText(),/Invite the first trader|let the trader arrive/);
 await tip.getByRole('button',{name:'Got it',exact:true}).click();
 await tip.waitFor({state:'detached'});await close();await open();await tip.waitFor({state:'detached'});
 assert.deepEqual(await p.evaluate(()=>[S.progression.guideSeen.trade,S.progression.guideSeen['trade-territory-wait'],activeQuest()?.id]),[true,true,'territory']);
 await close();await p.locator('#quickSettings').click();
 assert.match(await tip.innerText(),/Change preferences here/);
});
