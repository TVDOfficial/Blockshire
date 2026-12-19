'use strict';


const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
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
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile,cdp:await ctx.newCDPSession(p)}
}
async function villageFixture(p,existing=0){
 await p.evaluate(existing=>{
  S.progression={chapter:1,goals:Object.fromEntries(chapterGoals.map(q=>[q.id,true]))};
  S.buildings.push({id:28,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  if(existing)S.buildings.push({id:29,type:'mine',realm:'Overworld',hp:100,level:existing,progress:1,x:-5,z:-5,rotation:0});
  const w=S.workers[0]; Object.assign(w,{x:0,z:2.8});setRole(w,'Builder');
  for(let i=1;i<4;i++)S.workers.push(newWorker(i));
  Object.assign(S.r,{wood:14,stone:8,food:20,gold:25});S.time=12;
  navRevision++;renderUI();
 },existing)
}
for(const mobile of [false,true])test('Zero wood recovery and genuine Tree Farm order on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);p.setDefaultTimeout(15000);
 const act=l=>mobile?l.tap():l.click();
 assert.equal(await p.evaluate(()=>treeFarmPracticePending()),false,'fresh zero-wood tutorial cannot trigger it');
 await villageFixture(p);
 await p.evaluate(()=>{S.realmGovernment={rank:1};S.r.wood=6;renderUI()});
 assert.deepEqual(await p.evaluate(()=>[techLocked('treefarm'),treeFarmPracticePending()]),['',false]);
 const before=await p.evaluate(()=>activeQuest()?.id);
 assert.deepEqual(await p.evaluate(()=>upgradeCost({type:'treefarm',level:1})),{wood:14,stone:4,gold:12});
 await p.evaluate(()=>{
  S.r.wood=0;S.elapsed=100;currentOptionalOffer=null;S.progression.optionalOfferState={version:1,pending:[],seen:{assistant:true,fishing:true,paths:true},nextAt:0};
  window.gameHUD?.dismiss();closeModal();renderUI();
 });
 const notice=p.locator('.quest-optional-notice').getByRole('button',{name:/Plant a Tree Farm/});
 await act(notice);
 const dialog=p.locator('#dialog');
 await dialog.getByText('No wood required.',{exact:false}).waitFor();
 await dialog.getByText(/Still needed: 2 stone/).waitFor();
 assert.equal(await dialog.getByRole('button',{name:'Show Tree Farm in Build'}).count(),0);
 assert(await dialog.getByRole('button',{name:'Choose a Miner'}).isVisible());
 await p.evaluate(()=>{S.r.stone=12;S.r.gold=5;window.openVillagePractice('treefarm')});
 await dialog.getByText(/Still needed: 1 gold/).waitFor();
 assert(await dialog.getByRole('button',{name:'Check trade'}).isVisible());
 await p.evaluate(()=>{S.r.gold=8;renderUI();window.openVillagePractice('treefarm')});
 await act(dialog.getByRole('button',{name:'Show Tree Farm in Build',exact:true}));
 assert.equal(await p.evaluate(()=>mode),null);
 await act(p.locator('#mobileNav [data-mobile-tab="build"]'));
 await act(p.locator('#tabs').getByRole('button',{name:'Production',exact:true}));
 await act(p.locator("#tiles [onclick=\"choose('treefarm')\"]"));
 assert.equal(await p.evaluate(()=>mode),'treefarm');
 const site=await p.evaluate(()=>{
  const w=S.workers[0];const by=[];for(let z=-5;z<=5;z++)for(let x=-5;x<=5;x++)if(!canBuild('treefarm',x,z)&&offlinePath(w,{x,z:z-3}))by.push({x,z});
  const at=by[0];if(!at)throw Error('No placeable footprint');
  target=[at.x,ground(at.x,at.z),at.z];distance=16;hover=at;return at;
 });
 if(mobile)await p.locator('#touchBuildConfirm').tap();
 else {
  const at=await p.evaluate(async a=>{
   await new Promise(r=>setTimeout(r,90));
   const b=canvas.getBoundingClientRect(),xy=projectionOverlay(b.width,b.height)([a.x,ground(a.x,a.z),a.z]);
   for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++){const x=Math.round(b.left+xy[0])+i,y=Math.round(b.top+xy[1])+j,g=rayGround(x,y),q=g&&placementPoint('treefarm',g);if(q?.x===a.x&&q.z===a.z&&document.elementFromPoint(x,y)===canvas)return {x,y}}
   throw Error('No desktop input point');
  },site);
  await p.mouse.click(at.x,at.y);
 }
 assert.deepEqual(await p.evaluate(()=>[S.buildings.find(b=>b.type==='treefarm')?.progress,S.r.wood,S.r.stone,S.r.gold,S.buildings.find(b=>b.type==='treefarm')?.paidCost,treeFarmPracticePending()]),[0,0,2,2,{stone:10,gold:6},true]);
 const audit=await p.evaluate(async()=>{
  const w=S.workers[0],b=S.buildings.find(b=>b.type==='treefarm');let walked=false;
  for(let i=0;i<480&&!complete(b);i++){S.elapsed+=.26;builderTick(w,.26);if(dist2(w,{x:0,z:2.8})>.8)walked=true;if(i%6===0)await new Promise(r=>setTimeout(r,14))}
  renderUI();return {done:complete(b),walked,pending:treeFarmPracticePending(),active:activeQuest()?.id};
 });
 assert.deepEqual(audit,{done:true,walked:true,pending:false,active:before});
 assert.deepEqual(errors,[]);
});

test('Legacy lowwood save offers once, dismissal persists and an existing farm prevents offers',async t=>{
 const {p,errors}=await launch(t);p.setDefaultTimeout(15000);
 await villageFixture(p);
 await p.evaluate(()=>{S.realmGovernment={rank:1};S.r.wood=0;S.elapsed=200;S.harvest=5;S.offlineEligible=false;delete S.progression.optionalOfferState;delete S.progression.journal.villagePractice_treefarmOffered;
  loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(S));
 });
 const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});await p.evaluate(()=>{speed=0;closeModal();window.gameHUD?.dismiss();renderUI()})};
 await reload();
 const treeNotice=p.locator('.quest-optional-notice').filter({hasText:'Plant a Tree Farm'});
 await treeNotice.getByRole('button',{name:'Dismiss optional quest notice'}).click();
 assert.equal(await treeNotice.count(),0);
 await reload();
 assert.deepEqual(await p.evaluate(()=>[treeFarmPracticePending(),S.progression.optionalOfferState.seen.treefarm,currentOptionalOffer==='treefarm']),[true,true,false]);
 await p.evaluate(()=>{S.buildings.push({id:S.seq++,type:'treefarm',realm:'Overworld',hp:100,level:2,progress:1,x:5,z:4});renderUI()});
 assert.equal(await p.evaluate(()=>treeFarmPracticePending()),false);
 assert.equal(await treeNotice.count(),0);
 assert.deepEqual(errors,[]);
});
