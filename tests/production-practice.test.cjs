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

async function launch(t,mobile=false,options={}){
 const ctx=await browser.newContext({viewport:options.viewport||(mobile?{width:844,height:390}:{width:1120,height:720}),hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(({seed,hidden})=>{
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key+'-graphics'))localStorage.setItem(key+'-graphics','{"preset":"Low"}');
  if(seed&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...seed,offlineAt:Date.now(),offlineEligible:false}));
  if(hidden)localStorage.setItem(key+'-quest-hidden','1');
 },{seed:options.seed??null,hidden:!!options.hidden});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 if(!options.seed){
  await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
  const start=p.getByRole('button',{name:'Start guided game',exact:true});
  await (mobile?start.tap():start.click());
 }
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:36000});
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}



for(const mobile of [false,true])test('Chapter II livestock and Chapter III transport teach the real menus ('+(mobile?'touch':'desktop')+')',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,mobile),click=l=>mobile?l.tap():l.click();
 const button=text=>p.getByRole('button',{name:text,exact:true});
 const open=async()=>{await p.evaluate(()=>{closeModal();openObjectives()});await click(button('Optional village quests'))};
 const has=(text)=>p.locator('#dialog').getByText(text,{exact:true});
 await p.evaluate(()=>{S.progression.goals.cottage=true;S.progression.chapter=1;S.r.wood=100;S.r.stone=80;S.r.ore=20});
 await open();
 await has('○ Raise farm animals').waitFor();
 assert.equal(await button('Show Cartwright in Build').count(),0);
 assert.match(await p.locator('#dialog').innerText(),/No pond is required/);
 await click(button('Show Animal pen in Build'));
 assert.equal(await p.locator('#toast').innerText(),'Build → Production → Animal pen');
 await click(p.locator('#mobileNav [data-mobile-tab="build"]'));
 await click(p.locator('#tabs').getByRole('button',{name:'Production',exact:true}));
 await click(p.locator('#tiles button[onclick="choose(\'pen\')"]'));
 assert.equal(await p.evaluate(()=>mode), 'pen');
 await p.evaluate(()=>{
  cancelPlacement();
  S.buildings.push({id:700,type:'pen',realm:'Overworld',hp:100,progress:1,level:1,x:2,z:3,animals:0,horses:[{id:800}]});
 });
 await open();
 assert.match(await p.locator('#dialog').innerText(),/0\/2 livestock for this project · 1 in horse stalls/);
 await click(button('Assign Herder'));
 await p.getByRole('heading',{name:'Assign worker to Animal pen'}).waitFor();
 assert.equal(await p.evaluate(()=>workplaceAssignment.role),'Herder');
 await p.evaluate(()=>{closeModal();S.progression.chapter=2;S.buildings.find(b=>b.id===700).animals=2});
 await open();
 await has('✓ Raise farm animals').waitFor();
 await click(button('Show Fishing dock in Build'));
 assert.equal(await p.locator('#toast').innerText(),'Build → Production → Fishing dock');
 await open();
 await click(button('Show Cartwright in Build'));
 assert.equal(await p.locator('#toast').innerText(),'Build → Production → Cartwright');
 if((await p.locator('#tiles button[onclick="choose(\'cartwright\')"]').isVisible())===false){
  await click(p.locator('#mobileNav [data-mobile-tab="build"]'));
  await click(p.locator('#tabs').getByRole('button',{name:'Production',exact:true}));
 }
 await click(p.locator('#tiles button[onclick="choose(\'cartwright\')"]'));
 assert.equal(await p.evaluate(()=>mode),'cartwright');
 await p.evaluate(()=>{
  cancelPlacement();
  S.buildings.push({id:701,type:'cartwright',realm:'Overworld',hp:100,progress:1,level:1,x:3,z:-6});
 });
 await open();
 assert.match(await p.locator('#dialog').innerText(),/Wheelbarrows need no horse/);
 await click(button('Locate Cartwright'));
 await click(p.getByRole('button',{name:/Make wheelbarrow/}));
 await open();
 await has('✓ Equip your workers').waitFor();
 assert.deepEqual(errors,[]);
});
for(const mobile of [false,true])test('Story practice breadcrumbs highlight real controls without opening placement ('+(mobile?'touch':'desktop')+')',{timeout:120000},async t=>{
 const {p,errors}=await launch(t,mobile),click=l=>mobile?l.tap():l.click();
 const button=text=>p.getByRole('button',{name:text,exact:true});
 async function breadcrumb(category, item, selector){
  assert.equal(await p.locator('#toast').innerText(),'Build → '+category+' → '+item);
  assert.equal(await p.evaluate(()=>mode),null);
  if(!(await p.locator('#tabs').getByRole('button',{name:category,exact:true}).isVisible()))await click(p.locator('#mobileNav [data-mobile-tab="build"]'));
  await click(p.locator('#tabs').getByRole('button',{name:category,exact:true}));
  const tile=p.locator('#tiles '+selector);
  await tile.waitFor();await p.waitForFunction(sel=>document.querySelector('#tiles '+sel)?.classList.contains('tutorial-target'),selector);
  return tile;
 }
 await p.evaluate(()=>{
  closeModal();S.progression.chapter=1;kingdomState().rank=1;
  Object.assign(S.r,{wood:400,stone:400,ore:70,gold:120,redstone:20});
  openArcherLesson();
 });
 await click(button('Show Archer tower in Build'));
 await breadcrumb('Defence','Archer tower','button[onclick="choose(\'tower\')"]');
 await p.evaluate(()=>openVillageMineQuest());
 await click(button('Show Mine in Build'));
 await breadcrumb('Production','Mine','button[onclick="choose(\'mine\')"]');
 await p.evaluate(()=>{S.progression.chapter=2;openVillagePractice('treefarm')});
 await click(button('Show Tree Farm in Build'));
 await breadcrumb('Production','Tree farm','button[onclick="choose(\'treefarm\')"]');
 await p.evaluate(()=>{S.progression.chapter=3;openRedstoneStoryHelp(false)});
 await click(button('Show Redstone plans in Build'));
 const plans=await breadcrumb('Redstone','Redstone plans','button[onclick="openRedstoneStoryPlans()"]');
 await click(plans);
 await p.getByRole('heading',{name:'Redstone plans',exact:true}).waitFor();
 await click(button('Learn the plans'));
 assert.equal(await p.evaluate(()=>redstoneStory().plans),true);
 // The grinder needs Workshop parts, so the guide leads there first.
 await p.evaluate(()=>openRedstoneStoryHelp(true));
 await click(button('Show Redstone Workshop in Build'));
 assert.match(await p.locator('#toast').innerText(),/^Build → Redstone → Redstone Workshop/i);
 await p.evaluate(()=>{
  S.buildings.push({id:S.seq++,type:'redstoneworkshop',realm:'Overworld',x:9,z:9,rotation:0,level:1,hp:100,progress:1},{id:S.seq++,type:'forge',realm:'Overworld',x:-9,z:9,rotation:0,level:1,hp:100,progress:1});
  while(adults().length<8)S.workers.push({...newWorker(),id:S.seq++,realm:'Overworld',ageStage:'adult',hp:100});
  navRevision++;openRedstoneStoryHelp(true)
 });
 await click(button('Show Mob grinder in Build'));
 assert.equal(await p.locator('#toast').innerText(),'Build → Production → Mob grinder');
 await p.evaluate(()=>openRealmQuest('Nether'));
 await click(button('Show Nether portal in Build'));
 assert.equal(await p.locator('#toast').innerText(),'Build → Realms → Nether portal');
 assert.deepEqual(errors,[]);
});
