'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg|webp)$/.test(n)));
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
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t,{mobile=false,width=mobile?844:520,height=mobile?390:350}={}){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 const errors=[],external=[];
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false,time:9,seq:100,realm:'Overworld',realmGovernment:{rank:1}});
   Object.assign(seed.r,{wood:42,stone:20,food:30,gold:20});
   Object.assign(seed.progression,{chapter:1,tutorialDismissed:true});
   seed.owned.Overworld=['0,0'];
   seed.buildings=[{id:11,type:'civic',realm:'Overworld',x:0,z:-5,progress:1,hp:100,level:1,rotation:0}];
   const make=(id,name,role,x,z)=>({...seed.workers[0],id,name,role,primaryRole:role,x,z,homeId:null,phase:'seek',carry:null,autoBuild:false,previous:null,walkDistance:0,ageStage:'adult',parents:[],children:[],partnerId:null,sleepState:null});
   seed.workers=[make(1,'Ada','Woodcutter',2,0),make(2,'Arthur','Forager',-2,0)];
   for(let x=-22;x<=22;x++)for(let z=-4;z<=5;z++){
    seed.cleared['Overworld:'+x+','+z]=true;
    seed.terrainEdits??={};seed.terrainEdits['Overworld:'+x+','+z]=0;
   }
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
 const ready=()=>p.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await ready();
 await p.evaluate(()=>{speed=0;closeModal()});
 const click=l=>mobile?l.tap():l.click(),button=name=>p.getByRole('button',{name,exact:true});
 const close=()=>click(button('Close window'));
 const check=()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[])};
 const snapshot=()=>p.evaluate(()=>({food:S.r.food,gold:S.r.gold,exp:regionalWorld().expeditions,
  explored:regionalWorld().explored||[],revealed:regionalWorld().factions.filter(f=>f.discovered).map(f=>f.id),
  people:S.workers.map(w=>({id:w.id,name:w.name,x:w.x,z:w.z,role:w.role,duty:w.regionalDuty??null})),quest:activeQuest()?.id}));
 const step=({sector,phase})=>p.waitForFunction(({sector,phase})=>{
  const world=regionalWorld();
  for(let i=0;i<4;i++){
   S.elapsed+=.05;regionalTick();
   for(const e of world.expeditions.filter(e=>e.kind==='scout')){
    const w=S.workers.find(q=>q.id===e.units[0]);if(w)workerTick(w,.05);
   }
   const e=world.expeditions.find(e=>e.kind==='scout'&&e.sector===sector);
   if(!e&&phase!=='done')throw Error('Scout ended before '+phase+' · '+JSON.stringify(world.log.slice(0,4)));
   if((e?.phase||'done')===phase)return true;
  }
  return false;
 },{sector,phase},{polling:16,timeout:45000}).catch(async error=>{throw Error(error+' '+JSON.stringify(await snapshot()));});
 return {p,click,button,close,check,ready,snapshot,step};
}
async function openAtlas(f){
 const {p,click}=f;
 await click(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
 await click(p.locator('#managementDock [onclick="openRegionalWorld()"]'));
 await p.getByRole('heading',{name:'World map',exact:true}).waitFor();
}
async function chooseSector(f,sector){
 const {p,click}=f,radio=p.getByRole('radio',{name:sector,exact:true});
 // The touch target is the authored compass tick, not the visually hidden radio.
 const id=await radio.getAttribute('id');
 const target=id?p.locator('label[for="'+id+'"]'):radio.locator('xpath=..');
 await click(target);
 assert.equal(await radio.isChecked(),true);
}

test('A wild horse is herded into a dedicated stall and actually loaned to one scout', {timeout:180000},async t=>{
 const f=await launch(t,{width:1140,height:720}),{p,click,snapshot}=f;
 const sent=await p.evaluate(async()=>{
  speed=0;S.time=11;S.events=[];S.r.food=40;S.r.gold=50;
  riverStoryState().grandfathered=true;
  const b={id:93,type:'pen',x:5,z:0,realm:R(),progress:1,hp:100,level:1,rotation:0,animals:10,livestock:Array(10).fill('sheep')};
  S.buildings.push(b);navRevision++;const w=S.workers[0];
  const gate=penPoint(b,3.28),fixtureAnimal={x:gate.x-.26,z:gate.z+1.08};
  const n=makeNodes(R()).filter(n=>n.type==='animals'&&wildAnimalKind(n)==='horse').sort((a,b)=>dist2(a,fixtureAnimal)-dist2(b,fixtureAnimal))[0];
  if(!n)throw Error('No natural horse in generated world');
  const sourcePlot=tile(n.x,n.z);if(!own(n.x,n.z))S.owned.Overworld.push(sourcePlot);delete S.cleared[n.id];delete S.depleted[n.id];navRevision++;
  const a=getAnimal(n.id,n.x,n.z,wildAnimalKind(n));
  a.x=fixtureAnimal.x;a.z=fixtureAnimal.z;a.wait=S.elapsed+90;
  for(const q of makeNodes(R()))if(q.type==='animals'&&q.id!==n.id)S.depleted[q.id]=S.elapsed+90;
  w.x=gate.x-.78;w.z=gate.z+1.70;setRole(w,'Herder');syncJobs();
  if(assignedWorkplace(w)!==b)throw Error('Herding did not assign to pen');
  let guided=false;
  for(let i=0;i<420&&(penHorses(b).length<1||w.herd);i++){
   S.elapsed+=.1;workerTick(w,.1);
   guided||=w.herd?.stage==='lead';
   if(i%5===0)await new Promise(r=>setTimeout(r,5));
  }
  if(penHorses(b).length!==1)throw Error('Horse failed to enter: '+JSON.stringify({x:w.x,z:w.z,herd:w.herd,wait:w.waitReason,animal:a,gate}));
  const first=penHorses(b)[0].id,stable=stablePenText(b),notHuntable=wildHuntYield(a)===0;
  setRole(w,'Scout');const mount=availableStableHorse(w);
  window.openRegionalWorld();
  return {first,guided,stable,notHuntable,mount,stock:b.animals,caps:[1,2,3].map(level=>penHorseCapacity({...b,level}))};
 });
 assert.equal(sent.guided,true);assert.equal(sent.stock,10);assert.deepEqual(sent.caps,[2,3,4]);assert.equal(sent.mount.id,sent.first);
 assert.match(sent.stable,/Horses: 1 \/ 2/);assert.ok(sent.notHuntable);
 await p.locator('#scoutCandidate').selectOption('1');
 await chooseSector(f,'East');
 await p.getByRole('checkbox',{name:'Use an available horse',exact:true}).isChecked().then(v=>assert.equal(v,true));
 assert.match(await p.locator('#scoutDraft').innerText(),/horseback/);
 await click(p.locator('#scoutSend'));
 const first=await snapshot();
 assert.deepEqual(first.exp[0].horse,sent.mount);
 assert.match(await p.locator('#scoutExpeditions').innerText(),/Horseback/);
 await p.locator('#scoutCandidate').selectOption('2');await chooseSector(f,'West');
 await p.getByRole('checkbox',{name:'Use an available horse',exact:true}).isDisabled().then(v=>assert.equal(v,true));
 assert.match(await p.locator('#scoutDraft').innerText(),/on foot/);
 await click(p.locator('#scoutSend'));
 let second=await snapshot();assert.equal(second.exp[1].horse,undefined);
 await p.evaluate(()=>saveGame(true));await p.reload({waitUntil:'domcontentloaded'});await f.ready();
 const result=await p.evaluate(()=>{
  speed=0;closeModal();const [a,b]=regionalWorld().expeditions,pen=S.buildings.find(b=>b.id===93),w=S.workers[0];
  const durations=[scoutSurveyDuration(a),scoutSurveyDuration(b)],stable=stablePenText(pen);
  const shownInPen=animalList().some(x=>x.id==='horse:'+a.horse.pen+':'+a.horse.id);
  scoutFinish(a,false);const released=availableStableHorse(w);
  return {durations,stable,shownInPen,released,stillScouting:S.workers[1].regionalDuty===-b.id};
 });
 assert.ok(result.durations[0]<result.durations[1]);assert.match(result.stable,/0 available.*1 in use/);
 assert.equal(result.shownInPen,false);assert.deepEqual(result.released,sent.mount);assert.ok(result.stillScouting);
 f.check();
});

test('Overlapping herders collect nearby cow and pig through the same gate without losing either', {timeout:90000},async t=>{
 const {p,check}=await launch(t,{width:1140,height:720});
 const result=await p.evaluate(async()=>{
  const b={id:93,type:'pen',x:5,z:0,realm:R(),progress:1,hp:100,level:2,rotation:0};
  S.buildings.push(b);navRevision++;S.time=11;
  const gate=penPoint(b,3.28), candidates=makeNodes(R()).filter(n=>n.type==='animals');
  const animals=['pig','cow'].map((kind,i)=>{
   const n=candidates.find(n=>wildAnimalKind(n)===kind);
   if(!n)throw Error('No wild '+kind+' in fixture');
   if(!own(n.x,n.z))S.owned.Overworld.push(tile(n.x,n.z));
   delete S.cleared[n.id];delete S.depleted[n.id];
   const a=getAnimal(n.id,n.x,n.z,kind);
   a.x=gate.x;a.z=gate.z+1.1+i*.23;a.wait=S.elapsed+90;return a;
  });
  for(const n of candidates)if(!animals.some(a=>a.id===n.id))S.depleted[n.id]=S.elapsed+90;
  navRevision++;
  S.workers.forEach((w,i)=>{w.x=gate.x;w.z=gate.z+2.19+i*.08;setRole(w,'Herder');w.workplaceId=b.id;clearWorkerRoute(w)});
  const approaches={},gates=new Set(),peaks=[];
  for(let i=0;i<600&&(b.animals!==2||S.workers.some(w=>w.herd));i++){
   S.elapsed+=.08;
   for(const w of S.workers){
    const x=w.x,z=w.z;workerTick(w,.08);
    peaks.push(Math.hypot(x-w.x,z-w.z));
    const o=w.herd;
    if(o?.approach)approaches[o.kind]=o.approach;
    if(o?.stage==='enter')gates.add(o.kind);
   }
   if(S.workers.filter(w=>['enter','exit'].includes(w.herd?.stage)).length>1)throw Error('Pen gate admitted two groups together');
   if(i%4===0)await new Promise(r=>setTimeout(r,5));
  }
  return {count:b.animals,approaches,gates:[...gates],peak:Math.max(...peaks),remaining:S.workers.map(w=>w.herd||w.waitReason)};
 });
 assert.equal(result.count,2,JSON.stringify(result));
 assert.deepEqual(result.gates.sort(),['cow','pig']);
 const {cow,pig}=result.approaches;
 assert.ok(Math.hypot(cow.x-pig.x,cow.z-pig.z)>=.65,JSON.stringify(result));
 assert.ok(result.peak<.4,JSON.stringify(result));
 check();
});
