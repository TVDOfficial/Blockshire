'use strict';
const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');

const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
  'save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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
function assignmentOnly(before,after,role){
  assert.equal(after.goal,true);assert.equal(after.savedGoal,true);
  assert.equal(after.job,role);assert.equal(after.savedJob,role);
  assert.equal(after.actualJob,role);
  assert.equal(after.level,before.level);assert.equal(after.buildings,before.buildings);
  assert.deepEqual(after.resources,before.resources);
  assert.equal(after.speed,0);assert.equal(after.elapsed,before.elapsed);
}

for(const [view,viewport,role] of [
  ['portrait',{width:320,height:568},'Woodcutter'],
  ['landscape',{width:844,height:390},'Miner'],
]){
  test('guided first job hands the next quest back immediately on phone '+view,async t=>{
    const {p,clean,status}=await fresh(t,viewport,true);
    const before=await status();
    await assertHittable(p.locator(go));
    await p.locator(go).tap();
    await p.locator(chooser).waitFor();
    assert.equal(await p.locator(quest).isVisible(),false);
    await job(p,role).tap();
    const next=await status();
    assignmentOnly(before,next,role);
    assert.equal(next.panel,'none','a completed guided job must not keep hiding the next quest');
    assert.equal(next.focused,true,'keyboard focus returns to the next visible quest action');
    assert.match(await p.locator(quest).innerText(),/Receive your first delivery/);
    await assertHittable(p.locator(go));
    await p.locator(go).tap();
    assert.equal(await p.locator(chooser).isVisible(),false);
    assert.equal((await status()).speed,0,'showing the worker must not unpause the game');
    clean();
  });
}
test('leaving the guided picker still lets the ordinary People picker stay open after assignment',async t=>{
  const {p,clean,status}=await fresh(t,{width:390,height:844},true);
  const before=await status();
  await p.locator(go).tap();
  await p.locator(chooser).getByRole('button',{name:'Done',exact:true}).tap();
  await p.locator('#mobileNav [data-mobile-tab="people"]').tap();
  await p.locator('#left.show .people-profession').first().tap();
  await p.locator(chooser).waitFor();
  await job(p,'Forager').tap();
  const assigned=await status();
  assignmentOnly(before,assigned,'Forager');
  assert.equal(assigned.panel,'inspector');
  assert.ok(await p.locator(chooser).isVisible());
  await p.locator(chooser).getByRole('button',{name:'Done',exact:true}).tap();
  assert.match(await p.locator(quest).innerText(),/Receive your first delivery/);
  clean();
});
test('a non-gathering job in the guided picker leaves the first tutorial objective active',async t=>{
  const {p,clean,status}=await fresh(t,{width:390,height:844},true);
  await p.locator(go).tap();
  await job(p,'Builder').tap();
  const assigned=await status();
  assert.equal(assigned.panel,'inspector');
  assert.equal(assigned.job,'Builder');
  assert.equal(assigned.goal,false);
  await job(p,'Woodcutter').tap();
  const next=await status();
  assert.equal(next.panel,'none','the gathering choice is still an available way out');
  assert.equal(next.goal,true);
  clean();
});
test('legacy desktop guided job remains in its inspector and saves the existing quest progress',async t=>{
  const {p,clean,status}=await fresh(t,{width:1366,height:850},false);
  const before=await status();
  await p.locator(go).click();
  await p.locator('#right.show #inspectorJob').waitFor();
  assert.equal(await p.locator(chooser).count(),0,'desktop still uses its usual inspector');
  const role=job(p,'Woodcutter');
  await role.focus();await p.keyboard.press('Enter');
  const assigned=await status();assignmentOnly(before,assigned,'Woodcutter');
  assert.equal(assigned.panel,'inspector');
  assert.ok(await p.locator('#right.show').isVisible());
  await p.keyboard.press('Escape');
  assert.match(await p.locator(quest).innerText(),/Receive your first delivery/);
  clean();
});
