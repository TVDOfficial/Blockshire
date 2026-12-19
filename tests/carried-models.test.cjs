'use strict';
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');

const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
  'save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg','hud-layout.js','walk-ui.css']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let browser,server,origin;
before(async()=>{
  server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(req.method!=='GET'||!allowed.has(name)){res.writeHead(404).end();return}
    try{
      const bytes=await fs.readFile(path.join(root,name));
      res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(bytes);
    }catch{res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));});

const key='blockshire-save-v2';
const quest='#questGuide';
const go=quest+' .quest-go';
const chooser='#right.role-sheet';
const listing='#right .profession-choice';
const setQuiet=()=>{
  localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
  localStorage.setItem('blockshire-save-v2-background','off');
};
async function fresh(t,viewport,mobile){
  const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',
    reducedMotion:'reduce',deviceScaleFactor:1});
  t.after(()=>ctx.close());
  const unexpected=[],errors=[];
  await ctx.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===origin)return r.continue();
    unexpected.push(url.origin);return r.abort();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(setQuiet);
  await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
  const start=p.getByRole('button',{name:'Start guided game',exact:true});
  if(mobile)await start.tap();else await start.click();
  await p.waitForFunction(()=>document.body.dataset.hudPanel==='none');
  const pause=p.locator('button[data-speed="0"]:visible').first();
  if(mobile)await pause.tap();else await pause.click();
  await p.locator(go).waitFor();
  assert.match(await p.locator(quest).innerText(),/Assign your first profession/);
  const clean=()=>{assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[])};
  const status=()=>p.evaluate(KEY=>{
    const saved=JSON.parse(localStorage.getItem(KEY));
    return {panel:document.body.dataset.hudPanel,level:S.progression.chapter,elapsed:S.elapsed,
      speed,goal:!!S.progression.goals.profession,resources:{...S.r},buildings:S.buildings.length,
      job:S.workers[0].primaryRole,actualJob:S.workers[0].role,savedGoal:!!saved?.progression?.goals?.profession,
      savedJob:saved?.workers?.[0]?.primaryRole,focused:document.activeElement?.matches('#questGuide .quest-go')};
  },key);
  return {p,clean,status};
}
const job=(p,role)=>p.locator(listing+'[data-profession="'+role+'"]').first();
async function assertHittable(locator){
  const result=await locator.evaluate(e=>{
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return {fits:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
      height:r.height,width:r.width,hit:e.contains(document.elementFromPoint(x,y))};
  });
  assert.equal(result.fits&&result.hit,true,JSON.stringify(result));
  assert.ok(result.height>=44&&result.width>=44,JSON.stringify(result));
}
for(const [viewport,mobile,role,resource,appearance] of [
 [{width:1280,height:800},false,'Woodcutter','wood','logs'],
 [{width:390,height:844},true,'Forager','food','berries'],
 [{width:844,height:390},true,'Miner','stone','mineral'],
])test(role+' gathers, visibly carries and deposits their actual load',{timeout:85000},async t=>{
 const {p,clean}=await fresh(t,viewport,mobile),click=l=>mobile?l.tap():l.click();
 await click(p.locator(go));await click(job(p,role));
 if(!mobile)await p.keyboard.press('Escape');
 const shipment=await p.evaluate(()=>({harvest:S.harvest||0,r:{...S.r}}));
 const play=p.locator('button[data-speed="1"]:visible').first();
 if(mobile)await click(play);else await play.press('Enter');
 await p.waitForFunction(resource=>S.workers[0].carry?.[resource]>0,resource,{timeout:40000});
 const measured=await p.evaluate((resource)=>{
  const w=S.workers[0],cargo=carriedKind(w);
  const full=batches(()=>actor(w,0));
  const naked=batches(()=>actor({...w,carry:null},0));
  const lod=batches(()=>farWorker(w)),lodNaked=batches(()=>farWorker({...w,carry:null}));
  const highlight=color(cargoColors[cargo][1]);
  const includesProp=Array.from({length:full.length/9},(_,i)=>i*9).some(i=>highlight.every((c,j)=>Math.abs(c-full[i+6+j])<.0001));
  return {cargo,n:w.carry[resource],load:{...w.carry},different:full.length!==naked.length||full.some((v,i)=>v!==naked[i]),
   includesProp,prop:batches(()=>carriedMesh(cargo,cube)).length,lod:lod.length-lodNaked.length,serialized:JSON.stringify(w)};
 },resource);
 assert.equal(measured.cargo,appearance==='mineral'?(measured.load.redstone?'redstone':'stone'):appearance);
 assert.equal(measured.different,true);assert.equal(measured.includesProp,true);assert.ok(measured.prop>0&&measured.prop<=9*36*9);assert.equal(measured.lod,2*36*9);
 assert.doesNotMatch(measured.serialized,/carriedSource|carriedKind/);
 await p.waitForFunction(({shipment,resource})=>S.harvest>shipment.harvest&&S.r[resource]>shipment.r[resource]&&!S.workers[0].carry,{shipment,resource},{timeout:32000});
 assert.equal(await p.evaluate(()=>carriedKind(S.workers[0])),null);
 clean();
});
test('one-off brush order is distinct, while old or mixed loads render truthfully',{timeout:80000},async t=>{
 const {p,clean}=await fresh(t,{width:390,height:844},true);
 const point=await p.evaluate(()=>{
  const w=workers()[0],r=canvas.getBoundingClientRect();
  const ns=makeNodes(R()).filter(n=>n.type==='food'&&validNode(n)).sort((a,b)=>dist2(w,a)-dist2(w,b));
  for(const n of ns)for(const azimuth of [.58,2.4,-.6]){
   az=azimuth;el=.9;distance=9;target=[n.x,ground(n.x,n.z)+.27,n.z];
   const x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
   if(document.elementFromPoint(x,y)===canvas&&pickWorld(x,y)?.id===n.id)return {x,y,id:n.id}
  }
  throw Error('No accessible early berry bush');
 });
 await p.touchscreen.tap(point.x,point.y);
 await p.locator('#selection').getByRole('button',{name:'Harvest berries',exact:true}).tap();
 await p.locator('button[data-speed="1"]:visible').first().tap();
 await p.waitForFunction(id=>!!S.cleared[id]&&S.workers[0].carry?.food,point.id,{timeout:35000});
 const got=await p.evaluate(()=>{
   const w=S.workers[0],sig=k=>Array.from(batches(()=>carriedMesh(k,cube))).filter((_,i)=>i%9!==3&&i%9!==4&&i%9!==5).join(',');
   const kinds=['logs','brush','berries','stone','ore','quartz','crate','food'];
   return {actual:carriedKind(w),old:carriedKind(JSON.parse(JSON.stringify(w))),mixed:carriedKind({...w,carry:{wood:2,food:3}}),
    stone:carriedKind({...w,carry:{stone:5,ore:1}}),empty:carriedKind({...w,carry:{wood:0}}),distinct:new Set(kinds.map(sig)).size,bodies:kinds.length};
 });
 assert.deepEqual(got,{actual:'brush',old:'food',mixed:'crate',stone:'stone',empty:null,distinct:8,bodies:8});
 await p.waitForFunction(()=>S.harvest>0&&!S.workers[0].carry,null,{timeout:26000});
 clean();
});
test('an actual old v2 save loads unchanged and renders existing mixed cargo as a crate',{timeout:40000},async t=>{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 t.after(()=>ctx.close());await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const seed=require('./fixtures/camp-road-pocket.json').snapshot;
 await ctx.addInitScript(seed=>{
   const w=seed.workers[0];Object.assign(w,{x:-6,z:-3,role:'Woodcutter',primaryRole:'Woodcutter',carry:{wood:6,food:3},phase:'return',autoBuild:false});
   Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false});
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
 },seed);
 const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const loaded=await p.evaluate(()=>({kind:carriedKind(S.workers[0]),role:S.workers[0].role,load:S.workers[0].carry,version:S.version}));
 assert.deepEqual(loaded,{kind:'crate',role:'Woodcutter',load:{wood:6,food:3},version:2});
 assert.deepEqual(errors,[]);
});
