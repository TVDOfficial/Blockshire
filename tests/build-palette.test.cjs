'use strict';
const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
// Loopback-only checks with a disposable first-delivery checkpoint.
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const shot=process.env.BLOCKSHIRE_PALETTE_EVIDENCE,baseline=process.env.BLOCKSHIRE_PALETTE_BASELINE==='1';
const save={version:2,terrainVersion:2,growthVersion:1,day:1,time:11.27,elapsed:104.69,realm:'Overworld',harvest:15,
 r:{wood:63,stone:28,food:8,ore:4,redstone:10,gold:25},buildings:[],owned:{Overworld:['0,0'],Nether:[],End:[]},
 workers:[{id:1,name:'Theo',x:-.58,z:2.42,role:'Miner',primaryRole:'Miner',hp:100,realm:'Overworld',phase:'seek'}],
 progression:{chapter:0,goals:{profession:true,resources:true},guideWelcome:true},tutorialIntroduced:true,seq:1,
 clearingMigrated:{Overworld:true},offlineEligible:false,
 cleared:Object.fromEntries(['-1,3','1,3','3,3','1,-3','3,-1'].map(k=>['Overworld:'+k,true])),
 depleted:Object.fromEntries(['-5,1','-5,-1','-5,-3','-3,-5','5,-3','7,-1','3,-9','-5,-9','-3,7','-3,-7','5,-1','-3,5','-5,5'].map(k=>['Overworld:'+k,3000]))};
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let browser,server,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!/^[a-z0-9-]+\.(html|js|css|svg|webp)$/i.test(f))return res.writeHead(404).end();
  try{const data=withFixtureUnlocks(f,await fs.readFile(path.join(root,f)));res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)],'Cache-Control':'no-store'}).end(data)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--disable-background-networking','--disable-dev-shm-usage','--disable-gpu']});
 if(shot)await fs.mkdir(shot,{recursive:true});
});
after(async()=>{await browser?.close();if(server)await new Promise(ok=>server.close(ok))});
async function launch(t,w,h,touch,opts={}){
 const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,isMobile:touch,hasTouch:touch,serviceWorkers:'block',reducedMotion:'reduce'});
 t.after(()=>ctx.close());
 const remote=[],errors=[];
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(remote.push(r.request().url()),r.abort()));
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7000);
 const seed=structuredClone(save);if(opts.poor)seed.r.wood=0;if(opts.start){seed.progression.goals={};seed.harvest=0;seed.elapsed=1;seed.workers[0].role='Idle';seed.workers[0].primaryRole='Idle';}
 await p.addInitScript(seed=>{
  if(!localStorage.getItem('blockshire-save-v2'))localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
  localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
  localStorage.setItem('blockshire-save-v2-background','off');
 },seed);
 await p.goto(origin+'/?cpu=1&offline=1');
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const act=l=>touch?l.tap():l.click();
 await act(p.locator('button[data-speed="0"]:visible').first());
 const nav=p.locator('#mobileNav [data-mobile-tab="build"]');
 const open=()=>act(nav);
 await open();await p.locator('#buildDock.mobile-open').waitFor();
 return {p,act,open,errors,remote};
}
const menuBox=p=>p.evaluate(()=>{
 const d=$('buildDock'),r=d.getBoundingClientRect(),body=d.querySelector('.drawer-scroll');
 return {width:r.width,height:r.height,top:r.top,bottom:r.bottom,contentOverflow:body.scrollHeight-body.clientHeight,density:d.dataset.buildDensity,items:[...$('tiles').querySelectorAll('button')].map(b=>{const o=b.getBoundingClientRect(),el=document.elementFromPoint(o.x+o.width/2,o.y+o.height/2);return {w:o.width,h:o.height,hit:b.contains(el),bottom:o.bottom,label:b.getAttribute('aria-label')||b.innerText}})};
});
const stock=p=>p.evaluate(()=>({wood:S.r.wood,buildings:S.buildings.length,version:S.version,mode}));
for(const [label,w,h,touch] of [['desktop',1280,800,false],['portrait',320,568,true],['landscape',568,320,true]]){
 test(label+' starter palette fits and preview never pays before placement',{timeout:60000},async t=>{
  const {p,act,errors,remote}=await launch(t,w,h,touch);const box=await menuBox(p);t.diagnostic(JSON.stringify(box));
  if(shot)await p.screenshot({path:path.join(shot,label+'.png')});
  if(baseline)return;
  await p.locator('#tabs').waitFor({state:'hidden'});
  await p.locator('#blueprintSearch').waitFor({state:'hidden'});
  assert.equal(box.density,'compact');assert.ok(box.width<=Math.min(418,w-12));assert.ok(box.height<=(label==='landscape'?168:184),JSON.stringify(box));
  assert.ok(box.contentOverflow<=2,JSON.stringify(box));
  assert.ok(box.items.every(a=>a.hit&&a.w>=44&&a.h>=44&&a.bottom<=box.bottom),JSON.stringify(box));
  const cottage=p.locator("#tiles [onclick=\"choose('house')\"]");
  assert.match(await cottage.getAttribute('aria-label'),/cottage.*wood/i);
  assert.equal(await p.locator("#tiles [onclick=\"openLifeBlueprints(true)\"]").count(),0);
  const initial=await stock(p);
  if(!touch){
   await p.getByRole('button',{name:'Close construction menu'}).focus();await p.keyboard.press('Tab');
   assert.equal(await cottage.evaluate(e=>e===document.activeElement),true);
   await p.keyboard.press('Enter');
  }else await act(cottage);
  await p.waitForFunction(()=>mode==='house');
  assert.deepEqual(await stock(p),{...initial,mode:'house'});
  if(touch){
   await p.locator('#touchBuildDock:not([hidden])').waitFor();
   assert.equal(await p.locator('#buildDock.mobile-open').count(),0);
   await act(p.locator('#touchBuildDock .touch-build-back'));
  }else await p.keyboard.press('Escape');
  await p.waitForFunction(()=>!mode);
  assert.deepEqual(await stock(p),initial);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 })
}
test('unaffordable cottage opens real requirements without spending; early guide stays usable',{timeout:60000,skip:baseline},async t=>{
 const {p,act}=await launch(t,390,844,true,{poor:true});const i=await stock(p);
 assert.equal(await p.locator('#tiles .plan-cost-short').getAttribute('title'),'Not enough wood');
 await act(p.locator("#tiles [onclick=\"inspectBlueprintRequirements('house')\"]"));
 await p.getByRole('heading',{name:'Materials',exact:true}).waitFor({state:'visible'});
 assert.match(await p.locator('#dialog').innerText(),/missing materials/i);assert.deepEqual(await stock(p),i);
 const v=await launch(t,568,320,true,{start:true});
 assert.equal(await v.p.locator('#phoneBuildGuidance').isVisible(),true);
 assert.equal(await v.p.locator('#phoneBuildGuidance').getByRole('button',{name:'Choose a profession'}).isVisible(),true);
});
test('later catalogue reveals category and search; later small category clears obsolete query',{timeout:60000,skip:baseline},async t=>{
 const {p,act,errors}=await launch(t,390,844,true);
 await p.evaluate(()=>{devOptions.unlocks=true;renderUI();renderTiles(true)});
 await act(p.locator('#tabs button').getByText('Production',{exact:true}));
 const field=p.locator('#blueprintSearch');
 await field.waitFor({state:'visible'});assert.equal(await p.locator('#buildDock').getAttribute('data-build-density'),'catalogue');
 const num=await p.locator('#tiles .tile:visible').count();assert.ok(num>=7);
 await field.fill('smelter');await p.waitForFunction(()=>$('tiles').querySelectorAll('.tile:not([hidden])').length===1);
 assert.match(await p.locator('#tiles .tile:visible').innerText(),/smelter/i);
 await field.fill('definitely-not-a-blockshire-plan');await p.locator('#buildEmpty').waitFor({state:'visible'});
 await act(p.locator('#tabs button').getByText('Defence',{exact:true}));
 await field.waitFor({state:'hidden'});assert.equal(await field.inputValue(),'');
 assert.ok(await p.locator('#tiles .tile:visible').count()>0);assert.deepEqual(errors,[]);
});
test('Village leads with housing and civic basics, then utilities, with decoration last even when searching',{timeout:60000,skip:baseline},async t=>{
 const {p,errors}=await launch(t,320,568,true);
 await p.evaluate(()=>{devOptions.unlocks=true;renderUI();renderTiles(true)});
 const titles=await p.locator('#tiles .tile b').allTextContents();
 assert.deepEqual(titles.slice(0,4),['Cottage','Town Square','Storage','Well']);
 assert.ok(titles.indexOf('Street lantern')>titles.indexOf('Library'));
 assert.ok(titles.indexOf('Wooden bench')>titles.indexOf('Storage'));
 if(shot)await p.screenshot({path:path.join(shot,'village-order-phone.png')});
 const field=p.locator('#blueprintSearch');
 await field.fill('bench');
 await p.waitForFunction(()=>$('tiles').querySelectorAll('.tile:not([hidden])').length===1);
 assert.deepEqual(await p.locator('#tiles .tile:visible b').allTextContents(),['Wooden bench']);
 await field.fill('');
 await p.waitForFunction(expected=>Array.from($('tiles').querySelectorAll('.tile:not([hidden]) b'),e=>e.textContent).join('|')===expected,titles.join('|'));
 assert.deepEqual(errors,[]);
});

test('Blueprints show purpose on mouse hover, keyboard focus and touch without placing',{timeout:75000},async t=>{
 for(const touch of [false,true]){
  const {p,act,errors}=await launch(t,touch?390:1280,touch?844:800,touch);
  await p.evaluate(()=>{devOptions.unlocks=true;renderTiles(true);renderUI()});
  await act(p.getByRole('button',{name:'Realms',exact:true}));
  const portal=p.locator('#tiles .tile').filter({hasText:'Nether portal'});
  assert.equal(await portal.locator('.model-icon').count(),1);
  assert.match(await portal.getAttribute('title'),/Nether.*quartz/i);
  const end=p.locator('#tiles .tile').filter({hasText:'End portal'});
  assert.equal(await end.locator('.model-icon').count(),1);
  const art=l=>l.locator('.model-icon').evaluate(e=>e.outerHTML+getComputedStyle(e).backgroundPosition);
  assert.notEqual(await art(portal),await art(end));
  const before=await stock(p);
  if(touch){
    await act(p.getByRole('button',{name:'Blueprint info',exact:true}));
    await act(portal);
    await p.getByRole('heading',{name:'Nether portal',exact:true}).waitFor();
    assert.match(await p.locator('#dialog').innerText(),/quartz/i);
  }else{
    await portal.hover();assert.match(await p.locator('#buildHint').textContent(),/quartz/i);
    await end.focus();assert.match(await p.locator('#buildHint').textContent(),/rare gems/i);
  }
  assert.deepEqual(await stock(p),before);
  const stage=await p.evaluate(()=>{let h=[];for(const t of [4,12]){const v=batches(()=>endGatewayModel(0,0,t));h.push({vertices:v.length,highest:Math.max(...v.filter((_,i)=>i%16===1))})}return h});
  assert.ok(stage[1].vertices>stage[0].vertices,'completed gateway has a distinct finished mesh');
  assert.deepEqual(errors,[]);
 }
});
