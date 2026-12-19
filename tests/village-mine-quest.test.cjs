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
 await p.waitForFunction(()=>renderer?.name);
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
async function proclaim(p,mobile){
 const act=l=>mobile?l.tap():l.click();
 await p.evaluate(()=>window.openStoryQuest('village'));
 await act(p.locator('#dialog').getByRole('button',{name:'Show me where',exact:true}));
 assert.equal(await p.evaluate(()=>kingdomState().rank),0);
 await act(p.getByRole('button',{name:'Build',exact:true}));
 await act(p.locator('button.build-shortcut').filter({hasText:'Town Hall'}));
 const proclaim=p.locator('#selection [onclick="proclaimRank()"]:visible').first();
 await proclaim.and(p.locator('.tutorial-target')).waitFor();
 await act(proclaim)
}
const action=(p)=>p.locator('#questGuide .quest-go');
for(const mobile of [false,true])test('Normal Mine order, Builder and River handoff on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile),act=l=>mobile?l.tap():l.click();
 await villageFixture(p);
 assert.equal(await p.evaluate(()=>techLocked('mine')),'','mine already unlocks independently of the new story');
 assert.equal(await p.evaluate(()=>storyQuests().some(q=>q.id==='villageMine')),false);
 await proclaim(p,mobile);
 assert.deepEqual(await p.evaluate(()=>[kingdomState().rank,activeQuest()?.id,assistantQuestReady(),storyQuests().some(q=>q.id==='riverRuin')]),[1,'villageMine',true,false]);
 await p.evaluate(()=>window.openRiverRuinQuest());
 await p.getByText('Finish your village mine to begin this quest.',{exact:true}).waitFor();
 await act(p.getByRole('button',{name:'Close window'}));
 await p.evaluate(()=>window.openStoryQuest('villageMine'));
 await p.getByText('wood · 14 / 20').waitFor();
 await p.getByText('stone · 8 / 12').waitFor();
 assert.equal(await p.locator('#dialog').getByRole('button',{name:'Find mine build area'}).count(),0);
 await act(p.getByRole('button',{name:'Close window'}));
 await p.evaluate(()=>{S.r.wood=35;S.r.stone=18;renderUI();window.openStoryQuest('villageMine')});
 const before=await p.evaluate(()=>({count:S.buildings.length,w:S.r.wood,s:S.r.stone,g:S.r.gold,plots:[...S.owned.Overworld]}));
 await act(p.locator('#dialog').getByRole('button',{name:'Find mine build area',exact:true}));
 assert.deepEqual(await p.evaluate(()=>({count:S.buildings.length,w:S.r.wood,s:S.r.stone,g:S.r.gold,plots:[...S.owned.Overworld]})),before);
 assert.equal(await p.evaluate(()=>mode),null);
 await act(p.getByRole('button',{name:'Build',exact:true}));
 await act(p.locator('#tabs').getByRole('button',{name:'Production',exact:true}));
 const mine=p.locator('#tiles button[onclick="choose(\'mine\')"]');
 await mine.and(p.locator('.tutorial-target')).waitFor();
 await act(mine);
 assert.equal(await p.evaluate(()=>mode),'mine');
 const recommended=await p.evaluate(()=>findVillageMineSite());
 for(let n=0;n<recommended.rotation;n++)if(mobile)await p.locator('#placementControls [onclick="rotateBlueprint()"]:visible').first().tap();else await p.keyboard.press('r');
 {
  const at=await p.evaluate(a=>{
   const r=canvas.getBoundingClientRect(),xy=projectionOverlay(r.width,r.height)([a.x,ground(a.x,a.z),a.z]);
   for(let j=-10;j<=10;j++)for(let i=-10;i<=10;i++){
    const x=Math.round(xy[0]+r.left)+i,y=Math.round(xy[1]+r.top)+j,g=rayGround(x,y),q=g&&placementPoint('mine',g);
    if(q?.x===a.x&&q.z===a.z&&document.elementFromPoint(x,y)===canvas)return {x,y}
   }
   throw Error('No screen point for the suggested mine')
  },recommended);
  if(mobile){await p.touchscreen.tap(at.x,at.y);await p.locator('#touchBuildConfirm').tap()}else await p.mouse.click(at.x,at.y)
 }
 const placed=await p.evaluate(()=>[S.buildings.find(b=>b.type==='mine')?.progress,S.r.wood,S.r.stone,activeQuest()?.id,storyQuests().some(q=>q.id==='riverRuin')]);
 assert.deepEqual(placed,[0,before.w-20,before.s-12,'villageMine',false]);
 await p.evaluate(()=>window.openStoryQuest('villageMine'));
 await p.locator('#dialog').getByText(/Mine under construction/).waitFor();
 await act(p.getByRole('button',{name:'Locate mine construction',exact:true}));
 const done=await p.evaluate(async()=>{
  const w=S.workers[0],m=S.buildings.find(b=>b.type==='mine');let walked=false,worked=false;
  for(let i=0;i<420&&!complete(m);i++){
   S.elapsed+=.26;builderTick(w,.26);
   if(w.buildSite===m.id&&dist2(w,{x:0,z:2.8})>.6)walked=true;
   if(m.progress>0)worked=true;
   if(i%6===0)await new Promise(r=>setTimeout(r,14));
  }
  renderUI();return {done:complete(m),walked,worked,quest:activeQuest()?.id,river:newRiverWorkUnlocked(),optional:assistantQuestReady(),reason:w.waitReason}
 });
 assert(done.done&&done.walked&&done.worked&&done.river&&done.optional,JSON.stringify(done));
 assert.equal(done.quest,'riverRuin');
 assert.deepEqual(errors,[])
});
test('An existing upgraded mine counts, even if the mine is lost later',async t=>{
 const {p,errors}=await launch(t);
 await villageFixture(p,2);
 await proclaim(p,false);
 const d=await p.evaluate(()=>[storyQuests().find(q=>q.id==='villageMine').done,activeQuest()?.id,S.mineStory.completed]);
 assert.deepEqual(d,[true,'riverRuin',true]);
 await p.evaluate(()=>{S.buildings=S.buildings.filter(b=>b.type!=='mine');renderUI()});
 assert.equal(await p.evaluate(()=>activeQuest()?.id),'riverRuin');
 assert.deepEqual(errors,[]);
});
for(const flavor of ['active village','resolved village','advanced town','unstarted Hall'])test('Legacy '+flavor+' save preserves appropriate progression',async t=>{
 const {p,errors}=await launch(t);
 await p.waitForFunction(()=>!!riverRuin());
 await villageFixture(p);
 const save=await p.evaluate(flavor=>{
  const raw=JSON.parse(JSON.stringify(S)),d=raw.discoveries.find(d=>d.riverRuin);
  delete raw.mineStory;raw.offlineEligible=false;
  raw.realmGovernment={rank:flavor==='advanced town'?2:flavor==='unstarted Hall'?0:1};
  if(flavor==='advanced town')raw.progression.chapter=2;
  if(flavor==='active village')d.work={kind:'restore',progress:.34,crew:[],paid:{wood:6,stone:12}};
  if(flavor==='resolved village')d.restored=true;
  return raw
 },flavor);
 await p.evaluate(raw=>{loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(raw))},save);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 if(flavor==='unstarted Hall')await proclaim(p,false);
 const state=await p.evaluate(()=>({id:riverRuin().id,rank:kingdomState().rank,grandfathered:villageMineStory().grandfathered,
  req:storyQuests().some(q=>q.id==='villageMine'&&!q.done),active:activeQuest()?.id,work:riverRuin().work?.progress||0,completed:!!riverRuin().restored}));
 assert.equal(state.id,save.discoveries.find(d=>d.riverRuin).id);
 if(flavor==='unstarted Hall')assert.deepEqual([state.rank,state.grandfathered,state.req,state.active],[1,false,true,'villageMine']);
 else{assert.equal(state.rank,save.realmGovernment.rank);assert(state.grandfathered&&!state.req)}
 if(flavor==='active village')assert.deepEqual([state.active,state.work],['riverRuin',.34]);
 if(flavor==='resolved village')assert(state.completed);
 assert.deepEqual(errors,[])
});
test('No valid mine footprint gives actionable land guidance and does not spend resources',async t=>{
 const {p,errors}=await launch(t);
 await villageFixture(p);
 await proclaim(p,false);
 const before=await p.evaluate(()=>{
  S.owned.Overworld=['0,0']; S.r.wood=40;S.r.stone=40;
  for(let x=-8;x<8;x++)for(let z=-8;z<8;z++)S.roads.push({realm:'Overworld',type:'road',x,z});
  navRevision++;renderUI();window.openVillageMineQuest();return [S.r.wood,S.r.stone,S.r.gold,S.buildings.length]
 });
 await p.locator('#dialog').getByRole('button',{name:'Find mine build area'}).click();
 await p.getByText(/No clear build area was found nearby/).waitFor();
 assert.deepEqual(await p.evaluate(()=>[S.r.wood,S.r.stone,S.r.gold,S.buildings.length]),before);
 await p.getByRole('button',{name:'Open expansion map',exact:true}).click();
 assert(await p.evaluate(()=>expandMode));
 assert.deepEqual(errors,[])
});
