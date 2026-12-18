'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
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
