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

const world=require('./fixtures/camp-road-pocket.json').snapshot;
async function open(t,scenario,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:568}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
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

for(const mobile of [false,true])test((mobile?'phone':'desktop')+' notices one real arrival, opens role picker, and preserves only the People marker across reload',{timeout:35000},async t=>{
 const {p,speed,snap,errors}=await open(t,'oldScheduled',mobile);
 const action=l=>mobile?l.tap():l.click();
 await speed(0);
 assert.equal(await p.locator('#newResidentBadge').isVisible(),false);
 assert.equal(await p.locator('#arrivalJobNotice').isVisible(),false);
 const outcome=await p.evaluate(async()=>{
  S.elapsed=5;S.arrivalDue=calendarNow();S.trader=null;S.nextMerchant=1e8;
  let incoming,walked;
  for(let i=0;i<1250&&adults().length===1;i++){S.elapsed+=.1;immigrationTick(.1);if(S.incoming)incoming=S.incoming;if(i%8===0)await new Promise(r=>setTimeout(r,0))}
  if(incoming)walked=incoming.walkDistance;renderUI();
  return {name:incoming?.name,id:incoming?.id,walked,home:incoming?.homeId,population:adults().length}
 });
 assert.equal(outcome.population,2,JSON.stringify(outcome));assert.ok(outcome.walked>=4);assert.equal(outcome.home,2);
 const n=p.locator('#arrivalJobNotice');await n.waitFor();
 assert.equal(await p.locator('#arrivalJobMessage').innerText(),outcome.name+' moved in and needs a role.');
 assert.equal(await p.evaluate(id=>jobRole(S.workers.find(w=>w.id===id)),outcome.id),'Idle');assert.equal(await p.locator('#modal').evaluate(el=>el.classList.contains('show')),false);
 const assign=p.locator('#assignArrivalJob');
 if(mobile)await assign.tap();else await assign.press('Enter');
 const forager=p.locator('#right .profession-choice[data-profession="Forager"]').first();
 await forager.waitFor();assert.equal(await p.evaluate(()=>selected.id),outcome.id);
 await action(p.locator('#mobileNav [data-mobile-tab=people]'));
 const badge=p.locator('#newResidentBadge');
 assert.equal(await badge.isVisible(),true);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});await speed(0);
 assert.equal(await n.isVisible(),false);assert.equal(await badge.isVisible(),true);
 await action(p.locator('#mobileNav [data-mobile-tab=people]'));
 await action(p.locator('#people [data-person="'+outcome.id+'"] .worker-name'));
 const role=p.locator('#right .worker-overview-jobs button').first();
 const bounds=await role.evaluate(el=>{const a=el.getBoundingClientRect(),left=el.querySelector('span').getBoundingClientRect(),right=el.querySelector('b').getBoundingClientRect(),style=getComputedStyle(el);return {h:a.height,edge:left.left-a.left,gap:right.left-left.right,wrap:right.top>left.bottom,css:style.columnGap}});
 assert.ok(bounds.h>=44&&bounds.edge>=7&&(bounds.gap>=6||bounds.wrap),JSON.stringify(bounds));
 assert.match(await role.innerText(),/No role/);assert.match(await role.innerText(),/Assign role/);
 await action(role);await action(forager);
 assert.equal((await snap()).homes[1][2],'Forager');assert.equal(await badge.isVisible(),false);
 assert.deepEqual(errors,[]);
});

test('an already assigned replacement and ordinary old unassigned residents do not trigger an arrival notice',async t=>{
 const {p,speed,errors}=await open(t,'later');
 await speed(0);
 assert.equal(await p.locator('#arrivalJobNotice').isVisible(),false);
 assert.equal(await p.locator('#newResidentBadge').isVisible(),false);
 const result=await p.evaluate(()=>{
  const b=vacantHouses('Overworld')[0],q={id:97,realm:'Overworld',role:'Forager',due:calendarNow()};
  S.replacementQueue=[q];const w=newWorker(97,'Overworld');finishImmigration(w,b,q);renderUI();
  return [jobRole(w),w.newResidentNeedsRole,!!$('arrivalJobNotice').hidden]
 });
 assert.deepEqual(result,['Forager',undefined,true]);assert.deepEqual(errors,[]);
});
