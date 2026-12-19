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
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:640}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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


for(const mobile of [false,true])test('Arthur Miner guidance is single and reachable on '+(mobile?'320px touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 await p.evaluate(()=>{
  for(const q of chapterGoals){if(q.id==='farm')break;S.progression.goals[q.id]=true}
  const w=S.workers[0];Object.assign(w,{name:'Arthur',role:'Idle',primaryRole:'Idle',carry:null});
  S.r.wood=specs.farm.cost.wood;S.r.stone=specs.farm.cost.stone-2;
  questCollapsed=false;questTrackerHidden=false;window.gameHUD?.hidePanels();renderGoals();
 });
 const tracker=p.locator('#questGuide'),inline=tracker.locator('#questInlineHint'),float=p.locator('#tutorialHint');
 const one=async()=>{assert.equal(await inline.isVisible(),true);assert.match(await inline.innerText(),/Need 2 more stone/);assert.equal(await float.isVisible(),false);};
 await one();
 const countVisible=()=>p.getByRole('button',{name:'Turn off guided tips'}).all().then(a=>Promise.all(a.map(x=>x.isVisible()))).then(a=>a.filter(Boolean).length);
 assert.equal(await countVisible(),1);
 await tracker.getByRole('button',{name:'Minimize current quest'}).click();await one();
 const qToggle=p.locator('#questTrackerToggle');
 await p.evaluate(()=>toggleQuestTracker());assert.equal(await tracker.isVisible(),false);
 assert.equal(await float.isVisible(),true);assert.equal(await countVisible(),1);
 await p.evaluate(()=>toggleQuestTracker());await one();
 await tracker.getByRole('button',{name:'Expand current quest'}).click();
 const go=tracker.getByRole('button',{name:'Change Arthur to Miner'});
 await go.click();
 const job=await p.evaluate(()=>({selected:selected?.id,worker:S.workers[0].id,dialog:$('dialog').textContent.slice(0,1200)}));
 assert.ok(job.selected===job.worker||job.dialog.includes('Arthur'));
 const assign=p.locator('[data-recommended-role="Miner"]:visible,[data-profession="Miner"]:visible').first();
 await assign.click();
 assert.equal(await p.evaluate(()=>S.workers[0].role),'Miner');
 await p.evaluate(()=>{closeModal();window.gameHUD?.hidePanels();saveGame(true)});
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;window.gameHUD?.hidePanels();renderGoals()});
 assert.equal(await p.evaluate(()=>S.workers[0].role),'Miner');
 assert.equal(await float.isVisible(),false);
 await tracker.getByRole('button',{name:'Turn off guided tips'}).click();
 assert.equal(await p.evaluate(()=>S.progression.tutorialDismissed),true);
 assert.equal(await inline.count(),0);
 assert.deepEqual(errors,[]);
});
