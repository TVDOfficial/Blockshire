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
const evidence=process.env.BLOCKSHIRE_EVIDENCE;
async function shot(p,name){
 if(!evidence)return;
 await fs.mkdir(evidence,{recursive:true});
 await p.screenshot({path:path.join(evidence,name+'.png')})
}

for(const mobile of [false,true])test('Market Seller is assignable, with a waiting status on '+(mobile?'phone':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 p.setDefaultTimeout(5000);
 await p.evaluate(()=>{
  S.buildings.push({id:901,type:'market',x:4,z:4,realm:'Overworld',level:1,progress:1,hp:100});
  syncJobs();window.openWorkerProfession(S.workers[0].id);
 });
 if(!mobile){
  const more=p.locator('summary').filter({hasText:'More professions'}).first();
  if(await more.isVisible())await more.click();
 }
 const pick=p.locator('button[data-profession="Market Seller"]');
 await pick.waitFor({timeout:8000});
 if(mobile)await pick.tap();else await pick.click();
 const status=await p.evaluate(()=>{
  const w=S.workers[0];storageTradeWorker(w,0);window.inspectWorker(w.id);return {role:w.role,status:workerStatus(w)};
 });
 assert.deepEqual(status,{role:'Market Seller',status:'Waiting for a visiting trader'});
 await p.locator('[data-inspector-part=activity]').getByText('Waiting for a visiting trader',{exact:true}).waitFor();
 await shot(p,mobile?'market-seller-phone':'market-seller-desktop');
 assert.deepEqual(errors,[]);
});

test('Old trader visit, competing sellers and mayor envoy share a persistent cap; wheat is sale-only',async t=>{
 const {p,errors}=await launch(t);
 const check=await p.evaluate(()=>{
  const init=(id,role)=>Object.assign(newWorker(id),{id,role,primaryRole:role,x:0,z:2,realm:'Overworld',age:25,hp:100});
  const seller=init(501,'Market Seller'),seller2=init(502,'Market Seller'),seller3=init(503,'Market Seller'),envoy=init(504,'Idle'),mayor=init(505,'Mayor');
  S.workers=[seller,seller2,seller3,envoy,mayor];
  const building=(id,type,x)=>({id,type,x,z:4,realm:'Overworld',level:3,hp:100,progress:1});
  S.buildings=[building(901,'market',3),building(902,'windmill',9),building(903,'bakery',15),{...building(904,'warehouse',21),level:1}];
  kingdomState().rank=4;let g=governance();g.mayorId=mayor.id;g.policies.storage=true;
  // Historical saves had no auto-sale ledger on their existing trader.
  S.trader={id:612,phase:'trading',realm:'Overworld',x:0,z:2};
  S.r={wood:100,stone:12,food:10,grain:wheatReserve()+6,gold:40};
  // Fill the independent Cloth store without adding sale-eligible goods.
  S.r.cloth=storageAutoCap('cloth');
  const clothRoom=storageIntakeFree('cloth'),woodRoom=storageIntakeFree('wood'),initialCloth=S.r.cloth;
  const otherPressure=Math.max(...Object.keys(S.r).filter(k=>k!=='cloth'&&storedResource(k)).map(k=>(S.r[k]||0)/storageAutoCap(k)));
  const initialGold=S.r.gold,initialUsed=storageUsed(),food=S.r.food;
  const rawWheat=wheatReserve();envoy.storageSale={};
  const trace=[]; const note=w=>trace.push({id:w.id,status:workerStatus(w),r:{...S.r},cap:autoSaleCount(),wheat:wheatReserve(),mayor:electedMayor()?.id,policy:governance().policies.storage});
  storageTradeWorker(envoy,0);note(envoy);
  storageTradeWorker(seller,0);note(seller);
  storageTradeWorker(seller,0);
  const sellerStatus=workerStatus(seller);
  S.r.wood=40;
  storageTradeWorker(seller2,0);note(seller2);
  const saved=JSON.parse(localStorage.getItem('blockshire-save-v2'));
  const savedCount=saved.trader.autoSaleCount;
  S=saved;
  const reloadedThird=S.workers.find(w=>w.id===seller3.id);
  storageTradeWorker(reloadedThird,0);
  const capped=workerStatus(reloadedThird);
  const quote=traderQuotes().find(q=>q[1]==='grain');
  const saleOnly=!!quote&&!traderQuotes().some(q=>q[3]==='grain');
  const gold=S.r.gold,notDuplicated=saved.r.gold===gold;
  const stopped=S.r.grain===rawWheat&&!hasWheatSurplus(quote[2]);
  window.doTrade('grain',quote[2],'gold',quote[4]);
  const manualFloorHeld=gold===S.r.gold&&S.r.grain===rawWheat;
  S.trader={id:613,phase:'trading',realm:'Overworld',x:0,z:2};S.r.wood=90;
  storageTradeWorker(reloadedThird,0);
  return {trace,clothRoom,woodRoom,initialCloth,otherPressure,cloth:S.r.cloth,food:S.r.food,foodBefore:food,initialGold,gold,initialUsed,savedCount,sellerStatus,capped,saleOnly,stopped,notDuplicated,manualFloorHeld,next:autoSaleCount(),nextGold:S.r.gold};
 });
 assert.equal(check.food,check.foodBefore);
 assert.equal(check.clothRoom,0);assert.ok(check.woodRoom>0);assert.ok(check.otherPressure<.72);assert.equal(check.cloth,check.initialCloth);
 assert.equal(check.savedCount,3,JSON.stringify(check));
 assert.match(check.sellerStatus,/Sold.*gold/);
 assert.match(check.capped,/limit reached/);
 assert(check.saleOnly&&check.stopped&&check.notDuplicated&&check.manualFloorHeld);
 assert(check.gold>check.initialGold&&check.nextGold>check.gold);
 assert.equal(check.next,1);
 assert.deepEqual(errors,[]);
});
