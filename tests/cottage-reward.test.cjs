'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9-]+\.(?:js|html|css|svg|webp)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,f)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
test('Village quest, chest and Build catalogue share one persistent collection',{timeout:60000},async t=>{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 const errors=[];await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineEligible:false,offlineAt:Date.now(),seq:100});
   Object.assign(seed.r,{wood:60,stone:30,gold:40});
   Object.assign(seed.progression,{chapter:1,tutorialDismissed:true});
   seed.buildings.push({id:90,type:'civic',realm:'Overworld',x:0,z:0,progress:1,hp:100,level:1});
   for(let id=91;id<94;id++)seed.workers.push({...seed.workers[0],id,role:'Idle',homeId:null,x:id-89,z:-5});
   seed.discoveries=[{id:'qa-chest',plot:'0,0',realm:'Overworld',x:-4,z:-5,name:'Abandoned supply chest',reward:{wood:12,stone:8,gold:20},claimed:false}];
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 const load=async reload=>{
  if(reload)await page.reload({waitUntil:'domcontentloaded'});else await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
  await page.evaluate(()=>{speed=0;closeModal();renderUI()});
 };
 await load();
 await page.waitForFunction(()=>!!riverRuin());
 await page.evaluate(()=>{riverRuin().restored=true;saveGame(true);renderUI()});
 const questButton=()=>page.getByRole('button',{name:/Become a Village/});
 const openQuest=async done=>{
  const journal=page.getByRole('button',{name:'Open quest journal'});
  if(!await journal.isVisible())await page.getByRole('button',{name:'Expand current quest'}).click();
  await journal.click();
  if(done)await page.locator('#dialog .quest-history summary').click();
  await questButton().click();
 };
 const claim=page.getByRole('button',{name:'Claim Timber lodge blueprint'});
 await openQuest(false);
 assert.equal(await claim.isDisabled(),true);
 await page.getByRole('button',{name:'View requirements'}).click();
 await page.getByRole('button',{name:/Proclaim Village/}).click();
 assert.equal(await page.evaluate(()=>kingdomState().rank),1);
 await page.getByRole('button',{name:'Close window'}).click();
 await openQuest(true);
 await claim.click();
 assert.equal(await page.getByText('Timber lodge · Already in your blueprint collection').isVisible(),true);
 assert.equal(await claim.count(),0);
 assert.deepEqual(await page.evaluate(()=>life().styles),[0,2]);
 await load(true);
 await openQuest(true);
 assert.equal(await claim.count(),0);
 assert.equal(await page.getByText('Timber lodge · Already in your blueprint collection').isVisible(),true);
 assert.equal(await page.evaluate(()=>life().journal.filter(e=>e.message==='Blueprint discovered: Timber lodge').length),1);
 await page.getByRole('button',{name:'Close window'}).click();
 // Use the chest inspector’s normal collect action. Camera is positioned directly
 // above the fixture and its world-select target is verified before clicking.
 const chest=await page.evaluate(()=>{
   const d=discoveries()[0]; target=[d.x,ground(d.x,d.z)+.35,d.z];distance=6;az=.3;el=1.46;
   const c=document.getElementById('view'),r=c.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   return {x,y,hit:pickWorld(x,y)?.kind};
 });
 assert.equal(chest.hit,'discovery');
 await page.mouse.click(chest.x,chest.y);
 await page.getByRole('button',{name:'Collect reward'}).click();
 assert.deepEqual(await page.evaluate(()=>[life().styles,discoveries()[0].claimed]),[[0,2,1],true]);
 const openBuild=()=>page.locator('#mobileNav [data-mobile-tab=build]').click();
 async function place(name){
  const tile=page.locator("#tiles [onclick=\"choose('house')\"]");
  await tile.click();await page.getByRole('button',{name,exact:true}).click();
  const at=await page.evaluate(()=>{
   for(let z=-6;z<=6;z++)for(let x=-6;x<=6;x++){
    if(canBuild('house',x,z))continue;
    target=[x,ground(x,z),z];distance=12;az=.12;el=.86;
    const r=document.getElementById('view').getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height*.46;
    const p=rayGround(cx,cy);
    if(p){const a=placementPoint('house',p); if(!canBuild('house',a.x,a.z))return {cx,cy};}
   }
   throw Error('No legal cottage placement in fixture');
  });
  await page.mouse.click(at.cx,at.cy);
 }
 await openBuild();
 await place('Founder cottage');
 await openBuild();
 await place('Timber lodge');
 assert.equal(await page.evaluate(()=>life().style),0,'picking one build does not change collection default');
 const models=await page.evaluate(()=>{
  const homes=S.buildings.filter(b=>b.type==='house'&&b.id>=100);
  return homes.map(b=>({style:b.style,vertices:batches(()=>modelBuilding({...b,progress:1})).length}));
 });
 assert.deepEqual(models.map(m=>m.style),[0,2]);
 assert.notEqual(models[0].vertices,models[1].vertices);
 assert.deepEqual(errors,[]);
});
test('mobile Build shortcut and prior specialist ownership remain discoverable',{timeout:45000},async t=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineEligible:false,offlineAt:Date.now(),realmGovernment:{rank:1},living:{styles:[0],visitors:[{id:95,type:0,day:1,done:false}]}});
   Object.assign(seed.r,{wood:60,stone:60});
   Object.assign(seed.progression,{chapter:1,tutorialDismissed:true});
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const page=await ctx.newPage();page.setDefaultTimeout(7000);
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await page.evaluate(()=>{speed=0;closeModal();renderUI()});
 await page.locator('#mobileNav [data-mobile-tab=tools]').tap();
 await page.getByRole('button',{name:/Kingdom chronicle/}).tap();
 await page.getByRole('button',{name:/Travelling specialists/}).tap();
 await page.getByRole('button',{name:'Fulfil commission'}).tap();
 assert.equal(await page.getByRole('button',{name:'Completed',exact:true}).isDisabled(),true);
 await page.getByRole('button',{name:'Close window'}).tap();
 await page.locator('#mobileNav [data-mobile-tab=tools]').tap();
 await page.getByRole('button',{name:/Quest journal/}).tap();
 await page.locator('#dialog .quest-history summary').tap();
 await page.getByRole('button',{name:/Become a Village/}).tap();
 assert.equal(await page.getByText('Timber lodge · Already in your blueprint collection').isVisible(),true);
 assert.equal(await page.getByRole('button',{name:'Claim Timber lodge blueprint'}).count(),0);
 await page.getByRole('button',{name:'Close window'}).tap();
 await page.locator('#mobileNav [data-mobile-tab=build]').tap();
 await page.locator("#tiles [onclick=\"choose('house')\"]").tap();
 await page.getByRole('heading',{name:'Choose a cottage'}).waitFor();
 const designs=page.locator('#dialog .cottage-choice');
 assert.deepEqual(await designs.allTextContents(),['Founder cottage','Timber lodge']);
 await page.getByRole('button',{name:'‹ Back to Build'}).tap();
 await page.locator("#tiles [onclick=\"choose('house')\"]").tap();
 await designs.getByText('Timber lodge',{exact:true}).tap();
 await page.locator('#touchBuildDock').waitFor({state:'visible'});
 assert.match(await page.locator('#touchBuildName').innerText(),/Timber lodge/);
 assert.equal(await page.evaluate(()=>life().style),0);
 assert.deepEqual(await page.evaluate(()=>life().styles),[0,2]);
});
test('delegated cottage orders save a rank-eligible style without replacing the player choice',{timeout:45000},async t=>{
 const ctx=await browser.newContext({serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const page=await ctx.newPage();
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const queued=await page.evaluate(()=>{
   speed=0;closeModal();
   const g=governance(),w=workers()[0];g.policies={};
   S.progression.chapter=4;kingdomState().rank=4;S.seq=900;
   S.r.wood=200;S.r.stone=200;
   S.buildings=[];S.roads=[];S.owned.Overworld=['0,0','0,-1','1,0','-1,0'];worldBounds();
   for(const n of makeNodes('Overworld'))S.cleared['Overworld:'+n.x+','+n.z]=true;
   const pick=(ignore=null)=>{
    for(let z=-20;z<=5;z++)for(let x=-20;x<=20;x++)if(!canBuild('house',x+.5,z+.5,ignore))return{x:x+.5,z:z+.5};
    throw Error('No free site');
   };
   const queue=tag=>{
    if(!mayorQueue('house',pick(),w,null,tag))throw Error('Could not queue '+tag);
    return S.buildings.at(-1);
   };
   const prior=JSON.stringify([S.r,S.buildings.length]);
   if(mayorQueue('house',pick(),w,null,'unqualified')||JSON.stringify([S.r,S.buildings.length])!==prior)throw Error('Unqualified cottage order charged or queued');
   if(!assignPrimaryRole(w,'Builder'))throw Error('Cannot assign qualified delegate');
   const l=life();l.styles=[0];
   const first=queue('housing');
   l.styles=[0,1,2];l.style=1;
   const second=queue('development'),third=queue('mission');
   kingdomState().rank=1;l.styles.push(5);
   if(delegatedCottageStyle('Overworld')===5)throw Error('Rank-locked blueprint selected');
   if(delegatedCottageStyle('Nether')!==0)throw Error('Overworld orders counted in Nether');
   second.progress=1;window.moveBuilding(second.id);const dest=pick(second);
   if(!build('house',dest.x,dest.z))throw Error('Relocation rejected');
   if(second.style!==1||!second.relocating)throw Error('Relocation lost assigned style');
   saveGame(true);
   return {orders:[first,second,third].map(({id,style,mayorTag})=>({id,style,mayorTag})),manual:l.style};
 });
 assert.deepEqual(queued,{orders:[{id:900,style:0,mayorTag:'housing'},{id:901,style:1,mayorTag:'development'},{id:902,style:2,mayorTag:'mission'}],manual:1});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 assert.deepEqual(await page.evaluate(()=>[S.buildings.filter(b=>b.id>=900).map(({style})=>style),life().style]),[[0,1,2],1]);
});
test('320px phone shows only eligible actual models, restores the Build drawer, and hands the quest to placement',{timeout:45000},async t=>{
 const ctx=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(seed=>{
  if(localStorage.getItem('blockshire-save-v2'))return;
  Object.assign(seed,{offlineEligible:false,offlineAt:Date.now(),living:{styles:[2,3,1,0],style:1}});
  Object.assign(seed.r,{wood:60,stone:60});
  Object.assign(seed.progression,{chapter:0,tutorialDismissed:false,onboardingGraduated:false,goals:{profession:true,resources:true,clearObstacle:true}});
  seed.buildings=seed.buildings.filter(b=>b.type!=='house');
  localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
 },fixture);
 const page=await ctx.newPage();page.setDefaultTimeout(8000);
 await page.goto(origin+'/?cpu=1&offline=1');await page.locator('#loading.hidden').waitFor({state:'attached'});
 await page.evaluate(()=>{speed=0;closeModal();renderUI()});
 const tab=page.locator('#mobileNav [data-mobile-tab=build]'),tile=page.locator("#tiles [onclick=\"choose('house')\"]");
 await tab.tap();
 const image=page.waitForResponse(r=>r.url().endsWith('/cottage-models.webp')&&r.ok());
 await tile.tap();await image;
 const choices=page.locator('#dialog .cottage-choice');
 assert.deepEqual(await choices.allTextContents(),['Founder cottage','Thatched hut']);
 const pane=page.locator('#dialog');
 assert.equal(await pane.evaluate(d=>d.scrollWidth<=d.clientWidth+1),true);
 const save=await page.evaluate(()=>({style:life().style,homes:S.buildings.length,wood:S.r.wood}));
 if(process.env.BLOCKSHIRE_COTTAGE_EVIDENCE)await page.screenshot({path:path.join(process.env.BLOCKSHIRE_COTTAGE_EVIDENCE,'phone-picker.png')});
 await page.getByRole('button',{name:'Close window'}).tap();
 await tile.waitFor({state:'visible'});
 await tab.tap();
 assert.equal(await page.evaluate(()=>activeQuest()?.id),'cottage');
 await page.locator('#questGuide .quest-go').tap();
 await page.locator('[data-recommended-role="Builder"]:visible,[data-profession="Builder"]:visible').first().tap();
 assert.equal(await page.evaluate(()=>S.workers[0].primaryRole),'Builder');
 await page.locator('#questGuide .quest-go').tap();
 await choices.getByText('Founder cottage',{exact:true}).tap();
 await page.locator('#touchBuildDock').waitFor({state:'visible'});
 assert.match(await page.locator('#touchBuildName').innerText(),/Founder cottage/);
 assert.deepEqual(await page.evaluate(()=>({style:life().style,homes:S.buildings.length,wood:S.r.wood})),save);
 await page.locator('#touchBuildDock button[aria-label="Cancel placement"]').count().then(async n=>{if(n)await page.locator('#touchBuildDock button[aria-label="Cancel placement"]').tap();else await page.keyboard.press('Escape')});
 await page.locator('#mobileNav [data-mobile-tab=tools]').tap();await page.getByRole('button',{name:/Kingdom chronicle/}).tap();
 await page.getByRole('button',{name:/Blueprint collection/}).tap();
 assert.equal(await pane.locator('.cottage-collection-card').count(),6);
 assert.equal(await pane.locator('.cottage-model').count(),4);
 assert.equal(await pane.getByText('Undiscovered design',{exact:true}).count(),2);
 assert.equal(await pane.getByText('Selected default',{exact:true}).count(),1);
 if(process.env.BLOCKSHIRE_COTTAGE_EVIDENCE)await page.screenshot({path:path.join(process.env.BLOCKSHIRE_COTTAGE_EVIDENCE,'phone-collection.png')});
});
