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

const world=require('./fixtures/camp-road-pocket.json').snapshot;
async function open(t,scenario,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(({seed,scenario})=>{
  if(localStorage.getItem('blockshire-save-v2'))return;
  Object.assign(seed,{time:9,day:2,offlineEligible:false,offlineAt:Date.now(),seq:100,incoming:null,arrivalDue:null});
  Object.assign(seed.r,{wood:12,stone:8,food:scenario==='food'?1:12});
  seed.progression.tutorialDismissed=true;seed.buildings=seed.buildings.filter(b=>b.type!=='road');
  if(scenario==='build')seed.buildings.find(b=>b.id===2).progress=.64;
  if(scenario==='oldScheduled')seed.arrivalDue=1+9/24+.65;
  if(scenario==='later'){
    const other={...seed.workers[0],id:2,name:'Ada',homeId:2,role:'Idle',primaryRole:'Idle',autoBuild:false,x:5.5,z:2.6};
    seed.workers.push(other);
    seed.buildings.push({id:101,type:'house',x:-3.5,z:-5.5,homeId:null,hp:100,progress:1,fire:0,realm:'Overworld',level:1});
    seed.progression.goals.settler=true;
  }
  const w=seed.workers[0];Object.assign(w,{x:3.5,z:2.8,role:'Builder',primaryRole:'Builder',previous:null,autoBuild:false,carry:null,phase:'seek'});
  localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
  localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
  localStorage.setItem('blockshire-save-v2-background','off');
 },{seed:world,scenario});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8500);
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 const speed=async n=>p.locator('button[data-speed="'+n+'"]:visible').first().press('Enter');
 const snap=()=>p.evaluate(()=>({incoming:S.incoming&&{id:S.incoming.id,x:S.incoming.x,z:S.incoming.z,destination:S.incoming.destination},due:S.arrivalDue,now:calendarNow(),from:S.elapsed,cottage:S.buildings.find(b=>b.id===2).progress,adults:adults().length,food:S.r.food,homes:S.workers.map(w=>[w.id,w.homeId,w.primaryRole,w.walkDistance||0])}));
 return {p,speed,snap,errors};
}
test('the first newcomer is scheduled when a real cottage finishes, waits while paused, walks in and takes a job',{timeout:85000},async t=>{
 const {p,speed,snap,errors}=await open(t,'build',true);
 const initial=await snap();assert.ok(initial.cottage<1);assert.equal(initial.incoming,null);assert.equal(initial.due,null);
 await p.waitForFunction(()=>S.buildings.find(b=>b.id===2).progress===1&&S.arrivalDue!=null,null,{timeout:35000});
 await speed(0);
 const before=await snap();assert.ok(before.due-before.now<=.016&&before.due>=before.now);assert.equal(before.adults,1);assert.equal(before.incoming,null);
 await p.waitForTimeout(1100);assert.deepEqual(await snap(),before);
 await speed(1);
 await p.waitForFunction(()=>!!S.incoming,null,{timeout:28000});
 const walking=await snap();assert.equal(walking.incoming?.destination,2);assert.equal(walking.adults,1);
 await p.waitForFunction(()=>adults().length===2&&!!S.progression.goals.settler,null,{timeout:35000});
 const moved=await snap();assert.equal(moved.incoming,null);assert.equal(moved.due,null);assert.equal(moved.homes[1][1],2);assert.ok(moved.homes[1][3]>=4,'newcomer actually walked several blocks');
 await p.locator('#mobileNav [data-mobile-tab=people]').tap();
 await p.locator('#people .worker').filter({has:p.locator('button.worker-name')}).last().locator('.people-profession').tap();
 await p.locator('#right .profession-choice[data-profession="Forager"]').first().tap();
 assert.equal((await snap()).homes[1][2],'Forager');assert.deepEqual(errors,[]);
});
test('first welcome respects food and a threat, while later immigration retains its full wait',{timeout:40000},async t=>{
 const low=await open(t,'food');
 await low.speed(0);
 assert.equal((await low.snap()).due,null);
 assert.match(await low.p.evaluate(()=>immigrationStatus()),/at least 4 food/);
 await low.p.evaluate(()=>{S.r.food=4;S.events=[{id:999,realm:'Overworld',kind:'mob',hp:30}];});
 assert.equal(await low.p.evaluate(()=>firstSettlerReady()),false);
 assert.match(await low.p.evaluate(()=>immigrationStatus()),/village is safe/);
 await low.p.evaluate(()=>{S.events=[];S.replacementQueue=[{id:6,due:calendarNow()+1,realm:'Overworld'}]});
 assert.equal(await low.p.evaluate(()=>firstTutorialSettler()),false,'pending replacements retain their original timing');
 await low.p.evaluate(()=>{S.replacementQueue=[]});
 await low.speed(1);
 await low.p.waitForFunction(()=>S.arrivalDue!=null,null,{timeout:5000});
 const gated=await low.snap();assert.ok(gated.due-gated.now<=.016);assert.equal(gated.incoming,null);
 await low.speed(0);
 const other=await open(t,'later');await other.speed(0);
 const later=await other.snap();
 assert.equal(later.adults,2);assert.equal(later.incoming,null);
 assert.ok(later.due-later.now>=.32&&later.due-later.now<=1.01,JSON.stringify(later));
 assert.deepEqual([...low.errors,...other.errors],[]);
});
test('an old pending first arrival is brought forward once, without adding an adult or duplicating a trip',{timeout:45000},async t=>{
 const {p,speed,snap,errors}=await open(t,'oldScheduled');
 await p.waitForFunction(()=>S.arrivalDue!=null&&S.arrivalDue-calendarNow()<.017,null,{timeout:8000});
 await speed(0);const waiting=await snap();assert.equal(waiting.adults,1);assert.equal(waiting.incoming,null);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('blockshire-save-v2')).arrivalDue),waiting.due);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.waitForFunction(()=>!!S.incoming,null,{timeout:28000});
 const walking=await snap();assert.equal(walking.adults,1);
 await p.waitForFunction(()=>adults().length===2&&!S.incoming,null,{timeout:28000});
 const done=await snap();assert.equal(done.homes[1][0],walking.incoming.id);assert.equal(done.homes[1][1],2);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('blockshire-save-v2')).workers.length),2);
 assert.deepEqual(errors,[]);
});
