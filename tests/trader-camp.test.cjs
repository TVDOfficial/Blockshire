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


for(const mobile of [false,true])test('same trader walks to a safe night camp and reopens after reload/skip on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const planned=await p.evaluate(()=>{
  S.time=14;S.day=2;S.elapsed=40;S.events=[];S.progression.guideWelcome=true;
  for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}
  syncClaimTrader();
  const stop=traderStops()[0];if(!stop)throw Error('fixture has no regular trade stop');
  const t=S.trader={id:973,realm:R(),phase:'trading',kind:'trader',role:'Trader',name:'Test Trader',entry:{x:0,z:MIN+2},stop,x:stop.x,z:stop.z,leaveAt:60,roamNext:999,stock:{wood:2}};
  S.time=BEDTIME;traderTick(.05);saveGame(true);
  return {here:traderHere(),phase:t.phase,camp:t.campPoint,valid:merchantCampSafe(t.campPoint)};
 });
 assert.deepEqual([planned.here,planned.phase,planned.valid],[false,'campWalk',true]);
 await p.waitForFunction(()=>{
  for(let i=0;i<12&&S.trader.phase==='campWalk';i++){S.elapsed+=.14;traderTick(.14)}
  return S.trader.phase==='camping';
 },null,{polling:30,timeout:18000});
 const camp=await p.evaluate(()=>{const t=S.trader;saveGame(true);return {id:t.id,phase:t.phase,dist:dist2(t,t.stop),safe:merchantCampSafe(t.campPoint),label:traderLabel()}});
 assert.equal(camp.id,973);assert.ok(camp.dist>2&&camp.safe);assert.match(camp.label,/Camping outside town/);
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!!renderer);
 const resume=await p.evaluate(()=>{
  speed=0;for(const w of workers())w.sleepState='camp';
  const still=S.trader.phase;skipVillageNight();return {still,time:S.time,here:traderHere()};
 });
 assert.equal(resume.still,'camping');assert.equal(resume.time,6);assert.equal(resume.here,false);
 await p.waitForFunction(()=>{
  for(let i=0;i<12&&!traderHere();i++){S.elapsed+=.14;traderTick(.14)}
  return traderHere();
 },null,{polling:30,timeout:18000});
 const end=await p.evaluate(()=>{openTrader();return {id:S.trader.id,stock:S.trader.stock,phase:S.trader.phase,camp:S.trader.campPoint}});
 assert.deepEqual(end,{id:973,stock:{wood:2},phase:'trading',camp:undefined});
 await p.getByRole('heading',{name:'Trading post',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
});
test('unsafe night shelters a quest-held trader for dawn, but an ordinary trader can depart',async t=>{
 const {p}=await launch(t,false);
 const result=await p.evaluate(()=>{
  const stop=traderStops()[0];
  const fake=()=>({id:973,realm:R(),phase:'trading',kind:'trader',role:'Trader',name:'Test Trader',entry:{x:0,z:MIN+2},stop,x:stop.x,z:stop.z,leaveAt:60,roamNext:999});
  S.time=BEDTIME;merchantCampSite=()=>null;
  S.trader=fake();merchantNightTick(S.trader,false,.01);const ordinary=S.trader.phase;
  S.trader=fake();merchantNightTick(S.trader,true,.01);const held=S.trader.phase;
  S.time=SUNRISE;merchantNightTick(S.trader,true,.01);return [ordinary,held,S.trader.id,S.trader.phase];
 });
 assert.equal(result[0],'leaving');assert.equal(result[1],'waitingDawn');assert.equal(result[2],973);assert.ok(['campReturn','trading'].includes(result[3]));
});
