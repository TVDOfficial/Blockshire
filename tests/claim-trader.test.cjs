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


for(const mobile of [false,true])test('Chapter I territory keeps one real wandering trader on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const baseline=await p.evaluate(()=>{
  S.day=2;S.time=10;S.nextMerchant=S.elapsed+DAY_SECONDS*8;
  S.progression={chapter:0,goals:{},guideWelcome:true};
  syncClaimTrader();const notYet=!!S.progression.claimTrader;
  for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}
  claimTraderCheckAt=-Infinity;
  const prior=S.nextMerchant;const active=activeQuest()?.id;syncClaimTrader();saveGame(true);
  return {notYet,active,delay:S.nextMerchant-S.elapsed,prior};
 });
 assert.equal(baseline.notYet,false);assert.equal(baseline.active,'territory');assert.ok(baseline.delay<=8);
 const begun=await p.evaluate(()=>{S.elapsed=S.nextMerchant;traderTick(.2);return {phase:S.trader?.phase,note:$('toast').innerText,id:S.trader?.id,entry:S.trader?.entry}});
 assert.equal(begun.phase,'arriving');assert.ok(!begun.note.includes('Trader in town'));
 await p.waitForFunction(()=>{
  speed=0;for(let i=0;i<12&&!traderHere();i++){S.elapsed+=.2;traderTick(.2)}
  return traderHere();
 },null,{polling:35,timeout:16000});
 const held=await p.evaluate(()=>{
  const t=S.trader,notice=$('toast').innerText,moved=dist2(t,t.entry);
  S.elapsed=t.leaveAt+30;traderTick(.10);saveGame(true);
  return {id:t.id,phase:t.phase,notice,moved};
 });
 assert.equal(held.id,begun.id);assert.equal(held.phase,'trading');assert.ok(held.moved>2);
 assert.match(held.notice,/Trader in town/);
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!!renderer);
 const resume=await p.evaluate(()=>{
  speed=0;S.r.gold=500;const id=S.trader.id,held=traderHere();
  const k=['0,1','1,0','0,-1','-1,0'].find(x=>validPlot(x)&&adjacent(x)&&!S.owned.Overworld.includes(x));
  window.claimTerritory(k);traderTick(.1);
  return {id,held,phase:S.trader.phase,pending:!!S.progression.claimTrader,plots:S.owned.Overworld.length};
 });
 assert.equal(resume.id,begun.id);assert.equal(resume.held,true);assert.equal(resume.phase,'leaving');
 assert.equal(resume.pending,false);assert.equal(resume.plots,2);
 await p.waitForFunction(()=>{
  for(let i=0;i<16&&S.trader;i++){S.elapsed+=.2;traderTick(.2)}
  return !S.trader;
 },null,{polling:35,timeout:16000});
 const next=await p.evaluate(()=>(S.nextMerchant-S.elapsed)/DAY_SECONDS);
 assert.ok(next>=2&&next<=3,next);assert.deepEqual(errors,[]);
});
test('claim before arrival removes the special hold without creating a replacement trader',async t=>{
 const {p}=await launch(t,false);
 const result=await p.evaluate(()=>{
  S.nextMerchant=S.elapsed+DAY_SECONDS*6;
  for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}
  const prior=S.nextMerchant;syncClaimTrader();S.r.gold=500;
  window.claimTerritory('0,1');traderTick(.01);
  return {prior,now:S.nextMerchant,trader:S.trader,hold:!!S.progression.claimTrader};
 });
 assert.equal(result.trader,null);assert.equal(result.hold,false);assert.equal(result.prior,result.now);
});
test('an already-open visit is reused without resetting its stock or identifier',async t=>{
 const {p}=await launch(t,false);
 const result=await p.evaluate(()=>{
  for(const q of chapterGoals){if(q.id==='territory')break;S.progression.goals[q.id]=true}
  const stock={wood:2};
  S.trader={id:987,kind:'trader',role:'Trader',realm:'Overworld',phase:'trading',x:0,z:2.6,stop:{x:0,z:2.6},entry:{x:0,z:-40},leaveAt:S.elapsed-1,roamNext:S.elapsed+100,stock};
  const seq=S.seq;claimTraderCheckAt=-Infinity;traderTick(.01);
  return {seq,Sseq:S.seq,hold:!!S.progression.claimTrader,id:S.trader.id,phase:S.trader.phase,sameStock:S.trader.stock===stock};
 });
 assert.equal(result.id,987);assert.equal(result.phase,'trading');assert.equal(result.hold,true);
 assert.equal(result.seq,result.Sseq);assert.equal(result.sameStock,true);
});
