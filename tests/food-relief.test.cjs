'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg',...['across-the-meadow','embers-in-the-hall','lanterns-by-the-river','morning-at-the-mill'].map(s=>'music/'+s+'.mp3')]);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',mp3:'audio/mpeg'};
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
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}
async function seed(p){
 return p.evaluate(()=>{
  S.progression.tutorialDismissed=true;
  S.buildings.push({id:S.seq++,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0,rotation:0});
  S.workers=Array.from({length:9},(_,i)=>newWorker(i));
  S.workers[8].ageStage='child';
  S.workers.slice(2,8).forEach(w=>Object.assign(w,{primaryRole:'Woodcutter',role:'Woodcutter',playerProfession:true}));
  kingdomState().rank=1;S.day=1;S.time=10;S.events=[];S.r.food=48;
  const g=governance();g.mayorId=1;Object.keys(g.policies).forEach(k=>{g.policies[k]=false});syncJobs();renderUI();saveGame(true);
  return mayorFoodThresholds();
 })
}
async function toggle(p,act,enabled){
 await act(p.getByRole('button',{name:'Build',exact:true}));
 await act(p.locator('button.build-shortcut').filter({hasText:/Town Hall/}));
 await act(p.getByRole('button',{name:'Adviser & policies',exact:true}));
 await act(p.getByRole('button',{name:'Policies',exact:true}));
 const policy=p.getByRole('switch',{name:'Balance food production',exact:true});
 assert.equal(await policy.getAttribute('aria-checked'),String(!enabled));
 await act(policy);
 assert.equal(await policy.getAttribute('aria-checked'),String(enabled));
 await act(p.getByRole('button',{name:'Close window',exact:true}));
}
async function review(p,stock,cap=null){
 return p.evaluate(({stock,cap})=>{
  S.r.food=stock;
  if(cap===null)delete (S.storageMaterialLimits??={}).food;else (S.storageMaterialLimits??={}).food=cap;
  let g=governance();g.next=0;
  const w=S.workers.find(w=>w.id===2);w.mayorRoleNext=0;mayorTick();foodReliefTick(w);
  return {role:w.role,primary:w.primaryRole,relief:w.foodRelief||null,carry:w.carry||null};
 },{stock,cap})
}
for(const mobile of [false,true])test('Food relief has hysteresis and preserves an in-flight load on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile),act=x=>mobile?x.tap():x.click();
 assert.deepEqual(await seed(p),{minimum:48,recovered:91});
 await toggle(p,act,true);
 assert.equal((await review(p,48)).relief,null);
 assert.equal((await review(p,47,64)).relief,null);
 const start=await review(p,47);
 assert.equal(start.primary,'Idle');assert.equal(start.role,'Forager');assert(start.relief);
 assert.equal((await review(p,90)).role,'Forager');
 const staged=await p.evaluate(()=>{
  const w=S.workers.find(w=>w.id===2),a=hallStorageApproaches()[0];if(!a)throw Error('no storage bay');
  Object.assign(w,{x:a.x+.06,z:a.z,phase:'return',carry:{food:6}});clearWorkerRoute(w);saveGame(true);return {x:w.x,z:w.z};
 });
 assert((await review(p,91)).relief.returning);
 await p.evaluate(()=>saveGame(true));await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 const result=await p.evaluate(async staged=>{
  speed=0;closeModal();const w=S.workers.find(w=>w.id===2),before=S.r.food;
  if(!w.foodRelief?.returning||!w.carry)throw Error('old saved role/delivery missing');
  for(let i=0;i<160&&w.foodRelief;i++){S.elapsed+=.1;workerTick(w,.1);await new Promise(r=>setTimeout(r,8))}
  return {role:w.role,relief:w.foodRelief||null,carry:w.carry||null,gain:S.r.food-before,offset:Math.hypot(w.x-staged.x,w.z-staged.z)};
 },staged);
 assert.equal(result.role,'Idle');assert.equal(result.relief,null);assert.equal(result.carry,null);assert.equal(result.gain,6);assert.ok(result.offset<3);
 assert.deepEqual(errors,[]);
});

test('Food relief unwinds when toggled off or when cap makes recovery impossible; manual job wins',async t=>{
 const {p,errors}=await launch(t,false),act=x=>x.click();await seed(p);await toggle(p,act,true);
 assert((await review(p,47)).relief);
 await toggle(p,act,false);
 assert.equal((await review(p,47)).role,'Idle');
 await toggle(p,act,true);
 assert((await review(p,47)).relief);
 assert.equal((await review(p,43,44)).role,'Idle');
 assert((await review(p,47)).relief);
 await p.evaluate(()=>window.openWorkerProfession(2));
 const button=p.locator('[data-profession="Woodcutter"],[data-recommended-role="Woodcutter"]').first();
 await act(button);
 assert.deepEqual(await p.evaluate(()=>{const w=S.workers.find(w=>w.id===2);return [w.role,w.primaryRole,!!w.foodRelief,w.playerProfession]}),['Woodcutter','Woodcutter',false,true]);
 assert.equal((await review(p,47)).role,'Woodcutter');
 assert.deepEqual(errors,[]);
});

test('New villagers consume the actual daily ration once; winter and saved nights preserve the same price',async t=>{
 const {p,errors}=await launch(t);
 const initial=await p.evaluate(()=>({people:adults().length,food:S.r.food,daily:dailyFoodNeeded(),reserve:traderFoodReserve()}));
 assert.equal(initial.people,1);
 assert.equal(initial.daily,5);
 assert.ok(initial.food>=initial.daily,'guided start can pay for the first day before gathering');
 const days=await p.evaluate(()=>{
  S.workers=Array.from({length:3},(_,i)=>newWorker(i));S.workers[2].ageStage='child';S.events=[];
  S.r.food=100;S.day=1;S.time=23.99;
  advanceClock(.02/NIGHT_RATE);
  const spring=[S.day,S.r.food,traderFoodReserve()];
  S.day=21;S.time=23.99;S.workers.forEach(w=>w.sleepState='camp');S.events=[];
  const skipped=skipNight(),winter=[S.day,S.r.food,traderFoodReserve()];
  saveGame(true);return {spring,winter,skipped};
 });
 assert.deepEqual(days,{spring:[2,87,13],winter:[22,70,17],skipped:true});
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 const low=await p.evaluate(()=>{
  speed=0;closeModal();
  const afterReload=[S.day,S.r.food];S.r.food=2;S.time=23.99;advanceClock(.02/NIGHT_RATE);
  return {afterReload,afterShortage:[S.day,S.r.food]};
 });
 assert.deepEqual(low,{afterReload:[22,70],afterShortage:[23,0]});
 assert.deepEqual(errors,[]);
});

test('A short daily ration lowers nutrition; pen food can fund the exact winter meal across a night skip',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  S.workers=Array.from({length:3},(_,i)=>newWorker(i));
  S.workers[2].ageStage='child';
  S.events=[];S.r.bread=0;
  const snapshot=()=>({day:S.day,stock:S.r.food,nutrition:S.workers.map(w=>needs(w).nutrition)});
  S.day=1;S.time=23.99;S.r.food=10;
  S.workers.forEach(w=>needs(w).nutrition=60);
  advanceClock(.5);
  const short=snapshot(),shortNotice=S.log.find(line=>line.startsWith('Food shortage:'));
  S.log=[];S.day=21;S.time=23;S.r.food=15;
  S.workers.forEach(w=>{needs(w).nutrition=60;w.sleepState='camp'});
  S.buildings.push({id:S.seq++,type:'pen',realm:'Overworld',hp:100,level:1,progress:1,x:6,z:6,animals:4});
  const skipped=skipNight(),exact=snapshot(),afterRepeat=skipNight();
  return {short,shortNotice,skipped,exact,exactNotice:S.log.find(line=>line.startsWith('Everyone ate today.')),falseShortage:S.log.some(line=>line.startsWith('Food shortage:')),afterRepeat,final:snapshot()}
 });
 assert.deepEqual(result.short,{day:2,stock:0,nutrition:[38,38,38]});
 assert.equal(result.skipped,true);
 assert.deepEqual(result.exact,{day:22,stock:0,nutrition:[72,72,72]});
 assert.match(result.shortNotice,/10 of 13/);
 assert.match(result.exactNotice,/stores are empty/);
 assert.equal(result.falseShortage,false);
 assert.equal(result.afterRepeat,false);
 assert.deepEqual(result.final,result.exact);
 assert.deepEqual(errors,[]);
});
