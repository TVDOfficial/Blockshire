'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg',...['across-the-meadow','embers-in-the-hall','lanterns-by-the-river','morning-at-the-mill'].map(s=>'music/'+s+'.mp3')]);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',mp3:'audio/mpeg'};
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
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(40000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}

test('live farm rates use credited deliveries and active elapsed time, surviving a reload', {timeout:180000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  speed=0;S.time=12;S.events=[];S.r.food=20;S.progression.chapter=1;delete S.farmOutput;
  const w=S.workers[0],wheat={x:5,z:0,id:91,type:'farm',realm:'Overworld',progress:1,hp:100,level:1},trees={x:-5,z:0,id:92,type:'treefarm',realm:'Overworld',progress:1,hp:100,level:1};
  const totals=b=>farmOutputRates(b).totals;
  S.buildings.push(wheat,trees);
  const start=farmOutputRates(wheat),wheatHtml=()=>farmBuildingRateText(wheat);
  const before=wheatHtml();
  // Set measured active frames directly; 60 real seconds corresponds to 2 game hours of simulation.
  for(let i=0;i<60;i++)farmOutputRealStep(1);
  farmOutputMeter().world=2;
  w.role='Farmer';
  const originalFood=S.r.food,originalGrain=S.r.grain||0;
  w.carry={food:6};farmOutputMarkOrigin(w,wheat,w.carry);w.role='Woodcutter';let receipt={};depositCargo(w,null,receipt);w.carry=null;
  const grain=(S.r.grain||0)-originalGrain,food=S.r.food-originalFood;
  w.role='Woodcutter';w.carry={wood:14};farmOutputMarkOrigin(w,trees,w.carry);depositCargo(w,null);w.carry=null;
  w.carry={wood:7};depositCargo(w,null);w.carry=null; // wild wood is not farm output.
  S.r.wood+=20;S.r.food+=40; // trading/debug stocks likewise are not production receipts.
  const crop=totals(wheat),forestry=totals(trees),settlement=farmOutputRates(null,0),shown=wheatHtml();
  S.time=22;w.sleepState='camp';const skipped=skipNight();
  const unchanged=farmOutputRates(null,0);saveGame(true);
  return {crop,forestry,settlement,shown,before,start,grain,food,skipped,unchanged};
 });
 assert.match(result.before,/Measuring production/);
 assert.deepEqual(result.crop,[0,result.grain,6]);assert.equal(result.food,6);assert.equal(result.grain,3);
 assert.deepEqual(result.forestry,[14,0,0]);assert.deepEqual(result.settlement.totals,[14,result.grain,6]);
 assert.equal(result.settlement.real,60);assert.equal(result.settlement.world,2);
 assert.match(result.shown,/360 \/ real hr · 3 \/ game hr/);
 assert.equal(result.skipped,true);assert.deepEqual(result.unchanged,result.settlement);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 const after=await p.evaluate(()=>{speed=0;closeModal();openEconomy();return farmOutputRates(null,0)});
 assert.deepEqual(after.totals,result.settlement.totals);assert.ok(after.real>=60&&after.real<65);assert.ok(after.world>=2&&after.world<2.5);
 await p.getByRole('heading',{name:'Farm production by settlement',exact:true}).waitFor();
 assert.match(await p.locator('#farmEconomyRates').innerText(),/Wood\s+[0-9,.]+ \/ real hr · [0-9,.]+ \/ game hr/);
 const bounded=await p.evaluate(()=>{for(let i=0;i<1200;i++)farmOutputRealStep(1);return {n:farmOutputMeter().buckets.length,data:farmOutputRates(null,0).totals}});
 assert.deepEqual(bounded,{n:15,data:[0,0,0]});assert.deepEqual(errors,[]);
});
