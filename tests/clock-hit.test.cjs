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
for(const [viewport,mobile,role] of [
 [{width:1280,height:800},false,'Woodcutter'],
 [{width:390,height:844},true,'Forager'],
 [{width:568,height:320},true,'Miner'],
])test(viewport.width+'×'+viewport.height+' guided assignment leaves time buttons usable',{timeout:85000},async t=>{
 const {p,clean}=await fresh(t,viewport,mobile),click=l=>mobile?l.tap():l.click();
 await click(p.locator(go));await click(job(p,role));
 if(!mobile)await p.keyboard.press('Escape');
 const play=p.getByRole('button',{name:'Normal speed',exact:true}),pause=p.getByRole('button',{name:'Pause',exact:true}),auto=p.getByRole('button',{name:'Auto-skip night',exact:true});
 if(mobile&&await p.locator('#right.show').isVisible())await p.locator('#right button[aria-label="Close inspector"],#right button[aria-label="Close"]').first().tap();
 await click(play);assert.equal(await p.evaluate(()=>speed),1);
 await click(pause);assert.equal(await p.evaluate(()=>speed),0);
 await click(auto);assert.equal(await auto.getAttribute('aria-pressed'),'true');
 await click(auto);assert.equal(await auto.getAttribute('aria-pressed'),'false');
 await p.evaluate(()=>{S.events=[];S.time=22;S.workers.forEach(w=>w.sleepState='camp');renderUI()});
 const skip=p.getByRole('button',{name:'Skip night',exact:true});
 if(mobile){
  for(const ctl of [play,pause,auto,skip])await assertHittable(ctl);
  const overlap=await p.evaluate(()=>{
   const quest=document.querySelector('#questGuide');
   if(!quest||!quest.getClientRects().length)return false;
   const r=quest.getBoundingClientRect();
   return [...document.querySelectorAll('.time-row button')].filter(b=>b.getClientRects().length)
    .some(b=>{const q=b.getBoundingClientRect();return Math.min(r.right,q.right)-Math.max(r.left,q.left)>.5&&Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>.5})
  });
  assert.equal(overlap,false,'quest card must not cover any clock control');
 }
 await click(skip);
 assert.equal(await p.evaluate(()=>speed===0&&S.time===6),true);
 clean();
});
