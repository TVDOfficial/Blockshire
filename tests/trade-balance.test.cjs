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


for(const mobile of [false,true])test('A real visit shares one persistent finite budget across trades and refuses to sell food reserves '+(mobile?'phone':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const act=x=>mobile?x.tap():x.click();
 await p.evaluate(()=>{
  S.time=10;S.day=2;const begin=beginVisit();if(!begin)throw Error('No real approach');
 });
 await p.waitForFunction(()=>{
   for(let i=0;i<12&&!traderHere();i++){S.elapsed+=.2;traderTick(.2)}
   return traderHere();
 },null,{polling:35,timeout:16000});
 await p.evaluate(()=>{
   // Stock-heavy isolated economy fixture, not the fresh progression proof.
   Object.assign(S.r,{gold:55,wood:240,food:8,stone:10,grain:10});openTrader();
 });
 const box=p.locator('#dialog'),purse=box.locator('.trade-purse'),wood=box.locator('.row.line').filter({hasText:/Sell 10 wood/}).getByRole('button',{name:'Sell',exact:true}),food=box.locator('.row.line').filter({hasText:/Sell 8 food/}).getByRole('button',{name:'Sell',exact:true});
 assert.match(await purse.innerText(),/75 \/ 75 gold/);assert.equal(await food.isDisabled(),true);
 const initial=await p.evaluate(()=>S.r.gold);
 await act(wood);const first=await p.evaluate(()=>({id:S.trader.id,left:traderPurchaseGold(),gold:S.r.gold}));assert.equal(first.gold-initial,75-first.left);
 await act(box.getByRole('button',{name:'Buy',exact:true}).first());await act(box.locator('.row.line').filter({hasText:/Buy 10 stone/}).getByRole('button',{name:'Buy',exact:true}));
 assert.equal(await p.evaluate(()=>traderPurchaseGold()),first.left);
 await act(box.getByRole('button',{name:'Sell',exact:true}).first());
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>renderer?.name&&traderHere());
 assert.deepEqual(await p.evaluate(()=>({id:S.trader.id,left:traderPurchaseGold()})),{id:first.id,left:first.left});
 await p.evaluate(()=>{speed=0;openTrader()});
 for(let i=0;i<24&&await wood.isEnabled();i++)await act(wood);
 const final=await p.evaluate(()=>({left:traderPurchaseGold(),price:traderQuotes().find(q=>q[1]==='wood')[4],spent:S.trader.saleGoldSpent,reserve:traderFoodReserve(),food:S.r.food}));
 assert.equal(final.spent+final.left,75);assert.ok(final.left<final.price);assert.equal(await wood.isDisabled(),true);assert.equal(final.food,final.reserve);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Wandering trader puts executable sales first across pages on '+(mobile?'touch':'desktop'),{timeout:60000},async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();p.setDefaultTimeout(8000);
 await p.evaluate(()=>{
  S.time=10;S.day=2;S.progression={chapter:0,goals:{},guideWelcome:true,guideSeen:{trade:true}};for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}S.unlocks=['Overworld','Nether'];Object.assign(S.r,{wood:10,stone:5,food:8,grain:0,ore:3,amber:0,emerald:0,redstone:0,arrows:0,gear:5,quartz:5,blazeRod:0,enderPearl:0,eyeOfEnder:0,gold:60});
  S.trader={id:990,kind:'trader',role:'Trader',realm:'Overworld',phase:'trading',x:0,z:2.6,stop:{x:0,z:2.6},entry:{x:0,z:-40},leaveAt:S.elapsed+400,roamNext:S.elapsed+400};
  renderUI();
 });
 await act(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
 await act(p.locator('#managementDock [onclick="openTrader()"]'));
 const box=p.locator('#dialog'),offers=box.locator('#tradeOffers'),row=k=>offers.locator('[data-trade-offer="'+k+':gold"]'),buy=k=>offers.locator('[data-trade-offer="gold:'+k+'"] button'),keys=()=>offers.locator('[data-trade-offer]').evaluateAll(es=>es.map(e=>[e.dataset.tradeOffer.split(':')[0],e.querySelector('button').disabled]));
 const next=box.getByRole('button',{name:'Next',exact:true}),prev=box.getByRole('button',{name:'Previous',exact:true});
 await box.getByRole('heading',{name:'Trading post',exact:true}).waitFor();
 assert.deepEqual(await keys(),[['wood',false],['ore',false],['gear',false],['quartz',false],['blazeRod',true],['enderPearl',true]]);
 assert.match(await box.getByRole('navigation',{name:'Trade pages'}).innerText(),/Page 1 of 3 · 1–6 of 13 offers/);
 const ore=row('ore').locator('button');const old=await ore.elementHandle();
 await act(row('wood').locator('button'));
 assert.deepEqual(await keys(),[['ore',false],['gear',false],['quartz',false],['blazeRod',true],['enderPearl',true],['eyeOfEnder',true]]);
 assert.equal(await old.evaluate(n=>n.isConnected),true);
 if(!mobile)assert.equal(await p.evaluate(()=>document.activeElement.closest('[data-trade-offer]')?.dataset.tradeOffer),'ore:gold');
 assert.equal(await p.evaluate(()=>S.r.wood),0);
 await act(next);
 assert.deepEqual(await keys(),[['wood',true],['stone',true],['food',true],['emerald',true],['redstone',true],['arrows',true]]);
 await act(next);assert.deepEqual(await keys(),[['grain',true]]);assert.equal(await next.isDisabled(),true);
 const retained=await p.evaluate(()=>{S.r.food=100;S.trader.saleGoldSpent=69;renderUI();return tradePage;});
 assert.equal(retained,2);
 await act(prev);await act(prev);
 // A chronologically first quote can be unavailable even in stock because its price exceeds the purse.
 assert.equal((await keys())[0][0],'food');
 assert.equal((await keys()).some(([k,disabled])=>k==='ore'&&!disabled),false);
 const tab=box.getByRole('button',{name:'Buy',exact:true}).first();
 await act(tab);await buy('wood').waitFor();
 assert.match(await box.locator('#tradePageCount').innerText(),/Page 1 of 1/);
 const gold=await p.evaluate(()=>S.r.gold);await act(buy('wood'));
 assert.ok(await p.evaluate(before=>S.r.wood===10&&S.r.gold<before,gold));
 await act(box.locator('[data-trade-tab=sell]'));
 assert.match(await box.locator('#tradePageCount').innerText(),/Page 1 of 3/);
 assert.equal(await p.evaluate(()=>traderPurchaseGold()),6);
 assert.deepEqual(errors,[]);
});
