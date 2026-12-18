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



function jobSnapshot(p){return p.evaluate(()=>({role:S.workers[0].role,primary:S.workers[0].primaryRole,automatic:!!S.workers[0].autoBuild,goods:{wood:S.r.wood,stone:S.r.stone},b:S.buildings.find(b=>b.type==='house')||null}))}
async function reachedCottage(p){
 await p.evaluate(()=>{
  for(const q of chapterGoals){if(q.id==='cottage')break;S.progression.goals[q.id]=true}
  Object.assign(S.workers[0],{name:'Arthur',role:'Woodcutter',primaryRole:'Woodcutter',carry:null});
  S.r.wood=24;S.r.stone=10;S.time=11;questCollapsed=false;renderUI();
 });
}
for(const mobile of [false,true])test('solo tutorial requires explicit Builder and then actual paid cottage completes '+(mobile?'on phone':'on desktop'),{timeout:55000},async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click(),tracker=p.locator('#questGuide');
 await reachedCottage(p);
 assert.match(await tracker.innerText(),/Assign a Builder before placing a cottage/);
 const old=await jobSnapshot(p);
 const site=await p.evaluate(()=>{for(let x=-6;x<=6;x++)for(let z=-5;z<=6;z++)if(!canBuild('house',x+.5,z+.5))return {x:x+.5,z:z+.5};return null});
 assert.ok(site);
 // The game can accept a valid paid order without creating or switching workers.
 assert.ok(await p.evaluate(({x,z})=>build('house',x,z),site));
 const queued=await jobSnapshot(p);assert.equal(queued.role,'Woodcutter');assert.equal(queued.automatic,false);assert.equal(queued.b.progress,0);assert.equal(queued.goods.wood,old.goods.wood-15);
 await p.evaluate(()=>{for(let i=0;i<30;i++){S.elapsed+=.2;builderTick(S.workers[0],.2)}});
 assert.equal((await jobSnapshot(p)).b.progress,0);
 await p.evaluate(()=>{window.gameHUD.hidePanels();renderGoals()});
 await act(tracker.getByRole('button',{name:'Change Arthur to Builder'}));
 await act(p.locator('[data-recommended-role="Builder"]:visible,[data-profession="Builder"]:visible').first());
 const assigned=await jobSnapshot(p);assert.equal(assigned.primary,'Builder');assert.equal(assigned.automatic,false);
 await p.waitForFunction(()=>{
  const w=S.workers[0],b=buildings().find(b=>b.type==='house');for(let i=0;i<5;i++){S.elapsed+=.09;builderTick(w,.09)}
  return complete(b)
 },null,{polling:20,timeout:23000});
 const built=await jobSnapshot(p);assert.equal(built.b.progress,1);assert.deepEqual(built.goods,queued.goods);assert.equal(built.role,'Builder');
 assert.deepEqual(errors,[]);
});

test('legacy automatic Builder relinquishes the job without resetting progress, costs, cargo, or backup',async t=>{
 const {p}=await launch(t);
 await reachedCottage(p);
 await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{role:'Builder',previous:'Woodcutter',autoBuild:true,backupRole:'Forager',carry:{wood:5},phase:'return'});
  S.buildings=[{id:724,type:'house',x:4.5,z:-3.5,realm:'Overworld',rotation:0,hp:100,level:1,progress:.4,paidCost:{wood:15,stone:4}}];saveGame(true)
 });
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal()});
 const restored=await p.evaluate(()=>{const w=S.workers[0],b=S.buildings[0];return {role:w.role,primary:w.primaryRole,backup:w.backupRole,auto:!!w.autoBuild,carry:w.carry,progress:b.progress,cost:b.paidCost}});
 assert.deepEqual(restored,{role:'Woodcutter',primary:'Woodcutter',backup:'Forager',auto:false,carry:{wood:5},progress:.4,cost:{wood:15,stone:4}});
});

test('explicit backup Builder only takes paid work when the primary job is unavailable',async t=>{
 const {p,errors}=await launch(t);
 await reachedCottage(p);
 const base=await p.evaluate(()=>{
  const w=S.workers[0];Object.assign(w,{role:'Woodcutter',primaryRole:'Woodcutter',backupRole:'Builder',backupManual:true});
  const b={id:724,type:'house',x:3.5,z:3.5,realm:'Overworld',rotation:0,hp:100,level:1,progress:.25,paidCost:{wood:15,stone:4}};
  S.buildings=[b];navRevision++;return {wood:S.r.wood,stone:S.r.stone};
 });
 await p.waitForFunction(()=>['ready','checking'].includes(wildJobStatus(S.workers[0],'Woodcutter')));
 assert.deepEqual(await p.evaluate(()=>{
  const w=S.workers[0];S.elapsed+=20;backupProfessionTick(w);S.elapsed+=20;backupProfessionTick(w);return [w.role,!!w.backupActive,S.buildings[0].progress];
 }),['Woodcutter',false,.25]);
 await p.evaluate(()=>{for(const n of makeNodes(R()))if(n.type==='wood')S.cleared[n.id]=true;navRevision++});
 await p.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=2.4;backupProfessionTick(w);return w.backupActive&&workingBuilder(w);
 },null,{polling:60,timeout:12000});
 assert.deepEqual(await p.evaluate(()=>[S.workers[0].role,S.workers[0].primaryRole]),['Builder','Woodcutter']);
 await p.waitForFunction(()=>{
  const w=S.workers[0];for(let i=0;i<6;i++){S.elapsed+=.09;builderTick(w,.09)}
  return complete(S.buildings[0])
 },null,{polling:20,timeout:23000});
 assert.deepEqual(await p.evaluate(()=>({wood:S.r.wood,stone:S.r.stone})),base);
 assert.deepEqual(errors,[]);
});
