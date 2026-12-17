'use strict';
const test=require('node:test'), A=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const app=path.join(__dirname,'..'), fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','town-hall-supplies.json')));
let browser,server,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!type||!/^[\w.\-]+$/.test(file))return res.writeHead(404).end();
  try{const content=fs.readFileSync(path.join(app,file));res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(content)}catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
});
test.after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))});
async function boot(t,isMobile=false,overrides={}){
 const context=await browser.newContext({viewport:isMobile?{width:390,height:844}:{width:1280,height:800},isMobile,hasTouch:isMobile,serviceWorkers:'block'});
 t.after(()=>context.close());
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await context.addInitScript(({fixture,overrides})=>{
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...fixture,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[],events:[],incoming:null,arrivalDue:null,...overrides}));
 },{fixture,overrides});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{
   speed=0;closeModal();S.autoSkipNight=false;S.governance.preset='manual';
   for(let key of Object.keys(S.governance.policies))S.governance.policies[key]=false;
   S.progression.goals={profession:true,resources:true,cottage:true,settler:true,farm:true,territory:true,...S.progression.goals};
 });
 return {page,errors};
}

async function miningSetup(page, level=2){
 return page.evaluate(level=>{
   const w=S.workers[0];S.realm='Overworld';S.events=[];S.r.iron=0;S.r.wood=30;
   const mine={id:900,type:'mine',realm:'Overworld',x:5,z:3,progress:1,hp:100,fire:0,level,rotation:0};
   S.buildings.push(mine);S.seq=1000;
   w.role='Miner';w.primaryRole='Miner';w.workplaceId=mine.id;w.primaryWorkplaceId=mine.id;
   w.insideMineId=mine.id;w.phase='underground';w.mineWork=0;w.carry=null;
   selectBuilding(mine.id);return {id:mine.id};
 },level)
}

test('actual miner work fills a level 2 cart with iron and confirms only after a delivered cargo',async t=>{
 const {page,errors}=await boot(t);await miningSetup(page);
 const run=await page.evaluate(()=>{
   const w=S.workers[0],b=S.buildings.find(b=>b.id===900);
   const gate=upgradeBenefit({...b,level:1});
   for(let i=0;i<4&&mineCart(b).state==='underground';i++)mineWorker(w,4);
   const before={load:mineLoad(b),cart:mineCart(b).state,noJournal:!deepMiningRecord().deepMineIronDelivered};
   tickMineCarts(3);const taken=takeMineCart(w,b);
   const delivered=depositCargo(w,null);
   return {gate,before,taken,delivered,iron:S.r.iron,journal:deepMiningRecord().deepMineIronDelivered,diamonds:S.r.diamonds||0};
 });
 A.match(run.gate,/iron seams/);A.ok(run.before.load.iron>=2 && run.before.load.ore>0);
 A.equal(run.before.cart,'rising');A.equal(run.before.noJournal,true);
 A.equal(run.taken,true);A.equal(run.delivered,true);A.equal(run.iron,run.before.load.iron);
 A.equal(run.journal,true);A.equal(run.diamonds,0);A.deepEqual(errors,[]);
});

test('level 3 diamonds require manually equipped iron picks and use real cart to depot; saves persist',async t=>{
 const {page,errors}=await boot(t);await miningSetup(page,3);
 const frozen=await page.evaluate(()=>{
   const w=S.workers[0],b=S.buildings.find(b=>b.id===900);
   b.diamondPass=Math.floor(hash(b.id,97,123)*14);mineWorker(w,3.3);
   const out={stock:mineLoad(b),pass:b.diamondPass};
   S.r.iron=4;renderSelection(true);return out;
 });
 A.equal(frozen.stock.diamonds,undefined);
 const button=page.getByRole('button',{name:/Fit iron pickaxes/});
 await button.click();
 A.equal(await button.count(),0);
 A.equal(await page.getByText('Iron pickaxes equipped',{exact:true}).count(),1);
 const result=await page.evaluate(()=>{
   const w=S.workers[0],b=S.buildings.find(b=>b.id===900),j=deepMiningRecord();
   const once={iron:S.r.iron,wood:S.r.wood};fitMinePickaxes(b.id);
   const twice={iron:S.r.iron,wood:S.r.wood};mineWorker(w,3.3);
   const carved=b.mineLoad.diamonds;const window=j.deepMineNextDiamond;
   for(let i=0;i<4&&mineCart(b).state==='underground';i++)mineWorker(w,3.3);
   tickMineCarts(2);
   const accepted=takeMineCart(w,b)&&depositCargo(w,null);
   w.carry=null;saveGame(true);
   return {once,twice,carved,window,accepted,stored:S.r.diamonds,flag:!!j.deepMineDiamondDelivered,state:JSON.parse(localStorage.getItem('blockshire-save-v2')).version};
 });
 A.deepEqual(result.once,{iron:1,wood:28});A.deepEqual(result.twice,result.once);
 A.equal(result.carved,1);A.ok(result.window>0);A.equal(result.accepted,true);A.equal(result.stored,1);
 A.equal(result.flag,true);A.equal(result.state,2);
 await page.reload();await page.locator('#loading.hidden').waitFor({state:'attached'});
 A.deepEqual(await page.evaluate(()=>({diamonds:S.r.diamonds,picks:S.buildings.find(b=>b.id===900).ironPickaxes,flag:deepMiningRecord().deepMineDiamondDelivered})),{diamonds:1,picks:true,flag:true});
 A.deepEqual(errors,[]);
});

test('mobile quest can finish without diamond; rarity sequence and caps are independent of globals',async t=>{
 const {page,errors}=await boot(t,true);await miningSetup(page,3);
 await page.evaluate(()=>{S.r.iron=5;renderSelection(true)});
 await page.getByRole('button',{name:/Fit iron pickaxes/}).tap();
 await page.getByRole('button',{name:'Prospecting quest'}).tap();
 A.ok(await page.getByRole('heading',{name:'Deep Mining',exact:true}).isVisible());
 A.ok(await page.getByText('Finding one is not needed',{exact:false}).isVisible());
 const initial=await page.evaluate(()=>{deepMiningRecord().deepMineIronDelivered=true;openDeepMining(900);return S.r.gold});
 await page.getByRole('button',{name:/Claim lesson reward/}).tap();
 await page.getByText('Lesson reward collected · 12 gold',{exact:true}).waitFor();
 A.deepEqual(await page.evaluate(()=>{claimDeepMining(900);return {gold:S.r.gold,diamonds:S.r.diamonds||0}}),{gold:initial+12,diamonds:0});
 const check=await page.evaluate(()=>{
   const j=deepMiningRecord();const bag=S.r.diamonds||0, now=S.elapsed;
   const mine={id:990,realm:'Overworld',level:3,ironPickaxes:true};
   const seq=()=>{delete mine.diamondPass;delete j.deepMineNextDiamond;return Array.from({length:28},(_,i)=>{S.elapsed=now+100+i*100;return mineProspect(mine,40)})};
   const a=seq(),b=seq();const equal=JSON.stringify(a)===JSON.stringify(b);
   S.elapsed=j.deepMineNextDiamond-1;const cooldown=mineProspect({...mine,diamondPass:Math.floor(hash(mine.id,97,123)*14)},40);
   S.elapsed=now+9999;S.r.diamonds=8;
   const cap=mineProspect({...mine,diamondPass:Math.floor(hash(mine.id,97,123)*14)},40);
   S.r.diamonds=bag;
   const untooled=mineProspect({...mine,ironPickaxes:false,diamondPass:Math.floor(hash(mine.id,97,123)*14)},40);
   const dry=mineProspect({...mine,diamondPass:Math.floor(hash(mine.id,97,123)*14)},0);
   const shallow=mineProspect({...mine,level:2,diamondPass:Math.floor(hash(mine.id,97,123)*14)},40);
   return {a:a.filter(Boolean).length,equal,cooldown,cap,untooled,dry,shallow};
 });
 A.deepEqual(check,{a:2,equal:true,cooldown:false,cap:false,untooled:false,dry:false,shallow:false});
 A.deepEqual(errors,[]);
});
