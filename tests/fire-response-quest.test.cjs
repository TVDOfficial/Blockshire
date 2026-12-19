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
 const check=()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[])};
 return {p,check};
}

test('Chapter IV teaches a staffed Well on a protected drill and enables rare later incidents only on success', {timeout:60000},async t=>{
 const {p,check}=await launch(t,{width:1140,height:720});
 await p.evaluate(()=>{
  S.progression.chapter=3;S.progression.tutorialDismissed=true;S.day=20;S.time=11;S.events=[];
  S.growingTownThreat={version:1,firstRaidResolved:true,nextDay:999,cycle:0};
  S.progression.chapter=4;if(storyQuests().find(q=>q.id==='fireResponse')?.done||recordedFireResponse())throw Error('Later chapters must not grant unearned firefighting credit');S.progression.chapter=3;
  const w=S.workers[0];w.x=0;w.z=2;setRole(w,'Forager');w.playerProfession=true;
  const well={id:82,type:'well',x:3,z:4,realm:R(),progress:1,hp:100,level:1,rotation:0};
  const house={id:83,type:'house',x:6,z:0,realm:R(),progress:1,hp:100,level:1,rotation:2,fire:0};
  S.buildings.push(well,house);navRevision++;
  reviewLocalFire();if(activeBuildingFires().length)throw Error('Training started before a real Firefighter assignment');
  openStoryQuest('fireResponse');
 });
 await p.getByRole('heading',{name:'Answer the Fire Bell',exact:true}).waitFor();
 await p.locator('#dialog').getByText('Open People and assign a villager as Firefighter',{exact:true}).waitFor();
 await p.getByRole('button',{name:'Show me where',exact:true}).click();
 const people=p.locator('#mobileNav [data-mobile-tab="people"]');
 await people.and(p.locator('.tutorial-target')).waitFor({timeout:5000});
 await people.click();
 await p.locator('#left.show .people-profession').first().click();
 await p.locator('#selection [data-job-control="search"]').fill('Firefighter',{timeout:6000});
 await p.locator('#selection [data-profession="Firefighter"]').click({timeout:6000});
 const result=await p.evaluate(async()=>{
  const w=S.workers[0],b=S.buildings.find(b=>b.id===83);
  const duty={role:w.primaryRole,well:fireWell(w)?.id};
  S.elapsed+=15;reviewLocalFire();
  const drill=b.fireDrill?.well,at=b.hp;
  for(let i=0;i<380&&!recordedFireResponse();i++){
   S.elapsed+=.1;workerTick(w,.1);
   if(i%5===0)await new Promise(r=>setTimeout(r,5));
  }
  const recorded=!!JSON.parse(localStorage.getItem(KEY)).progression.journal.fireResponse;
  const next=S.progression.journal.nextLocalFireDay;
  S.day=next-1;reviewLocalFire();const early=b.fire;
  S.day=next;reviewLocalFire();const later=b.fire;
  return {duty,drill,did:recordedFireResponse(),recorded,undamaged:b.hp===at,early,later,gap:S.progression.journal.nextLocalFireDay-next,why:w.waitReason};
 });
 assert.deepEqual(result.duty,{role:'Firefighter',well:82});
 assert.equal(result.drill,82);assert.ok(result.did&&result.recorded&&result.undamaged,JSON.stringify(result));
 assert.equal(result.early,0);assert.ok(result.later>0&&result.gap>=8,JSON.stringify(result));check();
});
