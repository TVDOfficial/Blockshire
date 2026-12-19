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


test('Wandering merchant avoids the disconnected western creek; a completed sale is never replayed after reload',{timeout:80000},async t=>{
 const {p,errors}=await launch(t);
 const pre=await p.evaluate(async()=>{
  const b=(id,type,x,z)=>({id,type,x,z,realm:R(),hp:100,fire:0,progress:1,level:1,rotation:0});
  S.buildings=[b(2,'house',4.5,1.5),b(3,'house',-.5,3.5),b(4,'farm',5,-6)];
  S.seq=30;S.elapsed=158.63;S.time=13;S.nextMerchant=900;S.tutorialTraderUsed=false;S.events=[];S.r.wood=14;S.r.gold=25;
  for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}navRevision++;
  const start={x:MIN+2,z:0},stop={x:-2.6,z:0},ticket=requestLandRoute(start,stop,SETTLEMENT_MAX_ROUTE_RADIUS);
  for(let i=0;i<500&&!ticket.done;i++)await new Promise(r=>setTimeout(r,6));
  const baseline=ticket.result?.final&&dist2(ticket.result.route.at(-1),stop)<.22;
  openTrader();return {baseline:!!baseline,stock:S.r.wood,gold:S.r.gold,x:start.x};
 });
 assert.equal(pre.baseline,false);
 await p.getByRole('button',{name:'Invite first trader (once)'}).click();
 await p.evaluate(()=>{speed=0}); // This fixture steps the normal trader scheduler below; the earned campaign uses real time.
 await p.waitForFunction(()=>{for(let i=0;i<12&&!traderHere();i++){S.elapsed+=.12;traderTick(.12)}return traderHere()},null,{polling:22,timeout:30000});
 const arrived=await p.evaluate(()=>{openTrader();return {entry:S.trader.entry,stop:S.trader.stop,walk:S.trader.walkDistance,id:S.trader.id,gold:S.r.gold,wood:S.r.wood}});
 assert.notDeepEqual(arrived.entry,{x:pre.x,z:0});assert(arrived.walk>15,JSON.stringify(arrived));
 const sale=p.locator('#tradeOffers [data-trade-offer]').filter({hasText:'Sell 10 wood'}).getByRole('button',{name:'Sell',exact:true});
 await sale.click();
 const sold=await p.evaluate(()=>({id:S.trader.id,phase:S.trader.phase,spent:S.trader.saleGoldSpent,gold:S.r.gold,wood:S.r.wood}));
 assert.equal(sold.wood,arrived.wood-10);assert(sold.gold>arrived.gold&&sold.spent>0);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 const restored=await p.evaluate(()=>({id:S.trader.id,phase:S.trader.phase,spent:S.trader.saleGoldSpent,gold:S.r.gold,wood:S.r.wood}));
 assert.deepEqual(restored,sold);assert.deepEqual(errors,[]);
});
