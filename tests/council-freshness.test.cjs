'use strict';
// Disposable loopback worlds only. Run with CHROMIUM_PATH=/path/to/chromium.
const A=require('node:assert/strict'),{test,before,after}=require('node:test');
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,origin,browser;
before(async()=>{
  server=http.createServer(async (req,res)=>{
    const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(req.method!=='GET'||file.includes('..')||!/^[a-z][a-z0-9.-]*[.](html|js|css|svg|webp)$/i.test(file))
      return res.statusCode=404,res.end();
    try {
      const code=await fs.readFile(path.join(root,file));
      return res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)],'Cache-Control':'no-store'}).end(code);
    }catch{return res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function boot(t,mobile=false){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1300,height:760},
    hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
  t.after(()=>ctx.close());
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(6500);
  p.on('pageerror',err=>errors.push(err.message));
  await p.addInitScript(()=>{
    localStorage.setItem('blockshire-save-v2-background','off');
    window.councilDingVoices=0;
    const setValue=AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime=function(value,...args){if(value===1567.98)window.councilDingVoices++;return setValue.call(this,value,...args)};
    localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
  });
  await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await p.locator('#loading.hidden').waitFor({state:'attached'});
  await p.locator('#beginGuided').press('Enter');
  await p.locator('#modal.show').waitFor({state:'hidden'});
  await p.evaluate(()=>{speed=0;S.autoSkipNight=false});
  return {p,errors};
}
async function seed(p,food=6) {
  return p.evaluate(food=>{
    speed=0;S.day=2;S.time=9.3;S.elapsed=528.82;S.realm='Overworld';S.r.food=food;
    S.events=[];S.trader=null;S.nextMerchant=S.elapsed+999;S.nextEvent=S.elapsed+999;
    S.council={nextDay:2,serial:0,history:[],pending:null};
    // Day-two fixture: the fresh game begins with one settler, then a second can arrive.
    if(S.workers.length===1)S.workers.push(newWorker(nextPersonId()-1,'Overworld'));
    const adults=localAdults().filter(w=>w.hp>0);
    const [guard,farmer]=adults;
    if(adults.length!==2||!guard||!farmer)throw Error('Expected two living Overworld adults.');
    Object.assign(guard,{name:'Rowan',role:'Guard',primaryRole:'Guard'});
    Object.assign(farmer,{name:'Luna',role:'Farmer',primaryRole:'Farmer'});
    for(const w of [guard,farmer]){w.waitReason='';w.clearOrder=null;w.carry=null;}
    for(const [type,x,z] of [['house',4,5],['farm',-5,5],['barracks',5,-4]]){
      S.buildings.push({id:S.seq++,type,x,z,realm:'Overworld',hp:100,level:1,progress:1,rotation:0,fire:0});
    }
    renderUI();
    return {id:guard.id,name:guard.name,adults:adults.length,food:S.r.food};
  },food);
}
async function guardInspector(p,id) {
  await p.locator('#mobileNav [data-mobile-tab=people]').press('Enter');
  await p.waitForFunction(()=>document.body.dataset.hudPanel==='people');
  await p.locator('.worker[data-person="'+id+'"] .people-profession').press('Enter');
  await p.waitForFunction(()=>document.body.dataset.hudPanel==='inspector');
}
async function waitForCouncil(p){
  return p.evaluate(()=>{
    councilTick();renderUI();
    return {pending:councilState().pending,day:S.day,food:S.r.food,
      panel:document.body.dataset.hudPanel,open:$('modal').classList.contains('show')};
  });
}
const snapshot=p=>p.evaluate(()=>{
  const c=councilState(),d=$('modal');
  return {food:S.r.food,open:d.classList.contains('show'),title:d.classList.contains('show')?$('gameWindowTitle')?.textContent:null,
    choices:[...$('dialog').querySelectorAll('.council-choice b')].map(b=>b.textContent),
    pending:c.pending&&{type:c.pending.type,shown:c.pending.shown,id:c.pending.id},history:c.history,
    nextDay:c.nextDay,allowsSimulation:simulationAllowed(),speed,
    panel:document.body.dataset.hudPanel,noticeHidden:$('councilNotice').hidden,focus:document.activeElement.id};
});

test('rejects an unseen Day 2 rations decision after the Guard inspector closes and food has recovered',async t=>{
  const {p,errors}=await boot(t,true);
  const initial=await seed(p);
  A.deepEqual([initial.adults,initial.food],[2,6]);
  await guardInspector(p,initial.id);
  const queued=await waitForCouncil(p);
  A.equal(queued.panel,'inspector');A.equal(queued.open,false);
  A.deepEqual([queued.pending.type,queued.pending.shown,queued.pending.day],['rations',false,2]);
  await p.evaluate(()=>{S.time=17.42;S.elapsed=788.95;S.r.food=30;});
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.body.dataset.hudPanel==='none');
  await p.evaluate(()=>{speed=1;renderUI();});
  const actual=await snapshot(p);
  console.log('Guard inspector repro:',JSON.stringify(actual));
  A.equal(actual.food,30);A.equal(actual.open,false,'first presentation must not claim shortage at 30 food for two adults');
  A.equal(actual.pending,null);A.equal(actual.noticeHidden,true);A.deepEqual(actual.history,[]);
  A.equal(actual.nextDay,4);A.equal(actual.speed,1);A.equal(actual.allowsSimulation,true);
  A.deepEqual(errors,[]);
});

test('also validates on the manual launch before the first presentation, with the simulation paused',async t=>{
  const {p,errors}=await boot(t);
  await seed(p);const q=await waitForCouncil(p);A.equal(q.pending.shown,false);
  // Change stock on the button event *before* its regular handler to model
  // the case where the listener runs before the next scheduled HUD repaint.
  await p.locator('#councilNotice').evaluate(el=>el.addEventListener('click',()=>{S.r.food=30},{capture:true,once:true}));
  await p.locator('#councilNotice').press('Enter');
  const actual=await snapshot(p);
  console.log('Manual first presentation:',JSON.stringify(actual));
  A.equal(actual.title,'Council');
  await p.locator('#dialog').getByText('No outstanding decisions.',{exact:true}).waitFor();
  A.equal(actual.pending,null);A.equal(actual.speed,0);A.equal(actual.food,30);
  await p.keyboard.press('Escape');A.equal((await snapshot(p)).open,false);
  A.equal((await snapshot(p)).allowsSimulation,false);
  A.deepEqual(errors,[]);
});

test('a live shortage still pauses the game, restores keyboard focus, and a seen decision stays deferred',async t=>{
  const {p,errors}=await boot(t);
  await seed(p);const q=await waitForCouncil(p);A.equal(q.pending.type,'rations');
  await p.locator('#councilNotice').evaluate(el=>el.addEventListener('click',()=>{speed=1},{capture:true,once:true}));
  await p.locator('#councilNotice').press('Enter');
  const visible=await snapshot(p);
  A.equal(visible.title,'A shortage of provisions');
  A.deepEqual(visible.choices,['Buy emergency supplies','Share the reserve','Ask everyone to conserve']);
  A.equal(visible.speed,1);A.equal(visible.allowsSimulation,false);
  A.equal(await p.evaluate(()=>{const before=S.elapsed;runSimulation(.1);return S.elapsed-before}),0);
  A.equal(await p.evaluate(()=>document.activeElement.classList.contains('window-close')),true);
  await p.keyboard.press('Escape');
  let deferred=await snapshot(p);
  A.equal(deferred.open,false);A.equal(deferred.pending.shown,true);A.equal(deferred.focus,'quickSettings','retain the existing desktop keyboard fallback');
  A.equal(deferred.allowsSimulation,true);
  await p.evaluate(()=>{S.r.food=30;renderUI();});
  deferred=await snapshot(p);
  A.equal(deferred.open,false);A.deepEqual(deferred.pending,visible.pending);
  // A previously shown request can be opened through the Council handler again.
  await p.evaluate(()=>window.openCouncil());
  A.equal((await snapshot(p)).title,visible.title);
  await p.getByRole('button',{name:/Share the reserve/}).click();
  const resolved=await snapshot(p);
  A.equal(resolved.food,26);A.equal(resolved.pending,null);A.equal(resolved.history.length,1);
  A.equal(resolved.history[0].choice,'Share the reserve');A.equal(resolved.open,false);
  A.equal(resolved.speed,1);A.equal(resolved.allowsSimulation,true);
  A.deepEqual(errors,[]);
});

test('another council type is untouched, and checking a rations decision uses Overworld adults even away',async t=>{
  const {p,errors}=await boot(t);
  await seed(p,10);const q=await waitForCouncil(p);
  A.notEqual(q.pending.type,'rations','exactly five food per adult does not enqueue rations');
  const nonRations=await p.evaluate(()=>{S.r.food=30;renderUI();return councilState().pending});
  A.deepEqual(nonRations,q.pending);
  await p.locator('#councilNotice').press('Enter');
  A.equal((await snapshot(p)).title,q.pending.title);
  await p.keyboard.press('Escape');
  const away=await p.evaluate(()=>{
    S.r.food=6;S.realm='Overworld';S.council={nextDay:2,serial:0,history:[],pending:null};
    councilTick();
    S.realm='Nether';renderCouncilNotice();
    return {adultsHere:localAdults().length,pending:S.council.pending};
  });
  A.equal(away.adultsHere,0);A.equal(away.pending.type,'rations');A.equal(away.pending.shown,false);
  A.deepEqual(errors,[]);
});

test('retiring a saved unseen rations prompt leaves the existing world, resources and decisions untouched',async t=>{
  const {p,errors}=await boot(t);
  await seed(p);await waitForCouncil(p);
  const prior=await p.evaluate(()=>{
    speed=0;S.r.food=30;
    S.council.history=[{type:'trade',title:'A prior choice',choice:'Decline',effect:'No cost',day:1}];
    saveGame(true);
    const stored=JSON.parse(localStorage.getItem(KEY));
    return {workers:stored.workers.map(w=>w.id),food:stored.r.food,realm:stored.realm,day:stored.day,
      history:stored.council.history,shown:stored.council.pending.shown};
  });
  A.equal(prior.shown,false);
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#loading.hidden').waitFor({state:'attached'});
  const actual=await p.evaluate(()=>{
    speed=0;renderUI();
    const stored=JSON.parse(localStorage.getItem(KEY));
    return {workers:S.workers.map(w=>w.id),food:S.r.food,realm:S.realm,day:S.day,
      history:councilState().history,pending:councilState().pending,savedPending:stored.council.pending};
  });
  A.equal(actual.pending,null);A.equal(actual.savedPending,null);
  A.deepEqual({workers:actual.workers,food:actual.food,realm:actual.realm,day:actual.day,history:actual.history},
    {workers:prior.workers,food:prior.food,realm:prior.realm,day:prior.day,history:prior.history});
  A.deepEqual(errors,[]);
});

const disputeTitles=['Mediate the disagreement','Settle with compensation','Set a firm boundary'];
async function authoredPrompt(p,type,food,gold){
  await p.evaluate(({type,food,gold})=>{
    S.r.food=food;S.r.gold=gold;
    const people=councilAdults();
    for(const w of people){const n=needs(w);n.happiness=35;n.social=35;}
    S.council.pending={id:++S.council.serial,type,day:S.day,...councilOptions(type,people),shown:false};
    renderUI();
  },{type,food,gold});
}
const consequence=p=>p.evaluate(()=>({
  food:S.r.food,gold:S.r.gold,history:councilState().history.map(h=>h.choice),
  pending:councilState().pending?.id,
  adults:councilAdults().map(w=>[needs(w).happiness,needs(w).social])
}));
for(const mobile of [false,true])test('visible recommendation is advisory on '+(mobile?'phone':'desktop')+' and records only an actual choice',async t=>{
  const {p,errors}=await boot(t,mobile);await seed(p,30);await authoredPrompt(p,'dispute',30,12);
  const click=l=>mobile?l.tap():l.click(),notice=p.locator('#councilNotice'),buttons=p.locator('#dialog .council-choice');
  const before=await consequence(p);
  await click(notice);
  A.deepEqual(await buttons.locator('b').allTextContents(),disputeTitles);
  const first=buttons.first();
  A.equal(await p.locator('#dialog .council-recommended').count(),1);
  A.equal(await first.locator('.council-recommended').innerText(),'Recommended');
  A.match(await first.locator('.council-reason').innerText(),/rebuild their relationship/);
  A.ok(await p.getByRole('button',{name:/Mediate the disagreement Recommended/}).isVisible());
  A.match(await first.locator('small').innerText(),/Morale \+6.*Social \+10/);
  A.deepEqual(await consequence(p),before);
  await click(p.getByRole('button',{name:'Close window',exact:true}));
  A.deepEqual(await consequence(p),before,'closing must not choose or spend resources');
  await click(notice);
  await click(first);
  A.deepEqual(await consequence(p),{food:26,gold:12,history:[disputeTitles[0]],pending:undefined,adults:[[41,45],[41,45]]});
  A.deepEqual(errors,[]);
});

test('dispute recommendation protects food reserves and never suggests a disabled choice',async t=>{
  const {p,errors}=await boot(t);await seed(p);
  const buttons=p.locator('#dialog .council-choice');
  for(const [food,gold,expected] of [[11,8,1],[3,8,1],[3,0,2],[14,0,0]]){
    await authoredPrompt(p,'dispute',food,gold);
    await p.locator('#councilNotice').click();
    A.deepEqual(await buttons.locator('b').allTextContents(),disputeTitles);
    A.equal(await buttons.locator('.council-recommended').count(),1);
    A.equal(await buttons.nth(expected).locator('.council-recommended').innerText(),'Recommended');
    A.equal(await buttons.nth(expected).isEnabled(),true);
    A.equal(await buttons.first().isEnabled(),food>=4);
    A.equal(await buttons.nth(1).isEnabled(),gold>=8);
    await p.keyboard.press('Escape');
  }
  await authoredPrompt(p,'trade',20,20);
  await p.locator('#councilNotice').click();
  A.equal(await buttons.count(),3);
  A.equal(await buttons.locator('.council-recommended').count(),0,'a speculative trade needs no suggestion');
  A.deepEqual(errors,[]);
});

test('recommendations are calculated when an older pending council decision reopens',async t=>{
  const {p,errors}=await boot(t);await seed(p);await authoredPrompt(p,'dispute',30,12);
  const previous=await p.evaluate(()=>{
    S.council.pending.shown=true; // A decision seen and deferred by an older build.
    saveGame(true);const old=JSON.parse(localStorage.getItem(KEY));
    return {id:old.council.pending.id,food:old.r.food,choices:old.council.pending.choices.map(o=>o.title)};
  });
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#loading.hidden').waitFor({state:'attached'});
  await p.evaluate(()=>{speed=0;renderUI()});
  await p.locator('#councilNotice').click();
  A.deepEqual(await p.locator('#dialog .council-choice b').allTextContents(),previous.choices);
  A.equal(await p.locator('#dialog .council-recommended').innerText(),'Recommended');
  A.equal((await consequence(p)).pending,previous.id);
  A.equal((await consequence(p)).food,previous.food);
  A.deepEqual(errors,[]);
});

test('A fresh actionable council decision dings once using SFX, not on reopen/reload or routine rest',async t=>{
 const {p,errors}=await boot(t);
 await p.waitForFunction(()=>BlockshireAudio.state==='running');
 await seed(p,40);
 const soundCount=()=>p.evaluate(()=>window.councilDingVoices);
 const add=(kind)=>p.evaluate(kind=>{
  const c=councilState(),people=councilAdults();
  for(const w of people)w.waitReason='';
  S.r.food=kind==='rations'?0:40;
  if(kind==='rest')c.history=[{type:'dispute'}];
  if(kind==='housing')throw Error('Use a real condition for additional decisions');
  c.pending=null;c.nextCheck=0;c.nextDay=S.day;
  councilTick();renderCouncilNotice();return c.pending?.type;
 },kind);
 // At least one resident uses the two-room cottage, so housing does not preempt the dispute.
 await p.evaluate(()=>{const home=buildings().find(b=>b.type==='house');councilAdults()[0].homeId=home.id});
 A.equal(await add('dispute'),'dispute');A.equal(await soundCount(),1);
 await p.evaluate(()=>{renderCouncilNotice();openCouncil();closeModal();openCouncil();closeModal()});
 A.equal(await soundCount(),1);
 await p.waitForTimeout(230);
 A.equal(await add('rations'),'rations');A.equal(await soundCount(),2);
 await p.evaluate(()=>{openCouncil();closeModal();saveGame(true)});
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});await p.keyboard.press('Tab');
 await p.waitForFunction(()=>BlockshireAudio.state==='running');
 await p.evaluate(()=>{speed=0;openCouncil();closeModal();renderCouncilNotice()});
 A.equal(await soundCount(),0);
 A.equal(await add('rest'),'rest');A.equal(await soundCount(),0);
 A.deepEqual(errors,[]);
});
test('A muted council event stays silent and hidden tabs do not play until the pending decision is visible',async t=>{
 const {p,errors}=await boot(t,true);await seed(p,0);await p.waitForFunction(()=>BlockshireAudio.state==='running');
 const check=await p.evaluate(()=>{
  const c=councilState();
  const newRations=()=>{c.pending=null;c.nextCheck=0;c.nextDay=S.day;S.r.food=0;councilTick();renderCouncilNotice();};
  BlockshireAudio.set('effects',false);newRations();
  const muted=window.councilDingVoices;BlockshireAudio.set('effects',true);renderCouncilNotice();
  const unmuted=window.councilDingVoices;BlockshireAudio.set('effectsVolume',0);newRations();
  const volumeZero=window.councilDingVoices;BlockshireAudio.set('effectsVolume',50);renderCouncilNotice();
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  document.dispatchEvent(new Event('visibilitychange'));newRations();
  const hidden=window.councilDingVoices;
  delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
  renderCouncilNotice();renderCouncilNotice();
  return {muted,unmuted,volumeZero,hidden,visible:window.councilDingVoices};
 });
 A.deepEqual(check,{muted:0,unmuted:0,volumeZero:0,hidden:0,visible:1});
 A.deepEqual(errors,[]);
});
