'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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


test('Cartwright crafts real equipment and workers collect, share and release it safely', {timeout:180000},async t=>{
 const f=await launch(t,{width:1100,height:720}),{p,click}=f;
 await p.evaluate(()=>{
  speed=0;closeModal();S.time=11;S.events=[];S.r.wood=80;S.r.ore=10;S.r.stone=30;S.progression.chapter=2;
  const shop={id:93,type:'cartwright',x:5,z:0,realm:R(),progress:1,hp:100,level:1,rotation:0,fire:0};
  const pen={id:94,type:'pen',x:-5,z:0,realm:R(),progress:1,hp:100,level:1,rotation:0,animals:0,fire:0};
  S.buildings.push(shop,pen);navRevision++;
  selectBuilding(shop.id);
 });
 const wheel=p.getByRole('button',{name:/Make wheelbarrow/}),cart=p.getByRole('button',{name:/Make horse cart/});
 await wheel.waitFor();await click(wheel);await click(cart);
 const result=await p.evaluate(async()=>{
  speed=0;const [a,b]=S.workers,shop=S.buildings.find(b=>b.type==='cartwright'),pen=S.buildings.find(b=>b.type==='pen');
  const made={...shop.vehicles},cost=[S.r.wood,S.r.stone,S.r.ore];
  a.x=5;a.z=4.4;b.x=-5;b.z=4.4;for(const w of [a,b]){w.carry={wood:7};w.phase='return'}
  let noHorse=assignTransport(a)&&a.transport.kind==='wheelbarrow';releaseTransport(a);a.transportRetry=0;
  keepHerderAnimal(pen,{kind:'horse'});
  if(!assignTransport(a))throw Error('First worker did not reserve a cart');
  const cartLease={...a.transport.horse},notFake=validStableHorse(cartLease)&&a.transport.kind==='cart',aStage=a.transport.stage;
  if(!assignTransport(b))throw Error('Second worker did not take wheelbarrow');
  const shared=b.transport.kind==='wheelbarrow'&&!b.transport.horse;
  const stages=new Set([aStage]);
  for(let i=0;i<360&&(a.transport?.stage!=='ready'||b.transport?.stage!=='ready');i++){
   S.elapsed+=.1;transportWorkTick(a,.1);transportWorkTick(b,.1);stages.add(a.transport?.stage);
   if(i%5===0)await new Promise(r=>setTimeout(r,5));
  }
  if(a.transport?.stage!=='ready'||b.transport?.stage!=='ready')throw Error('Pickup incomplete: '+JSON.stringify({a:a.transport,b:b.transport,stages:[...stages],ax:a.x,az:a.z,bx:b.x,bz:b.z}));
  const pace=[transportPace(a),transportPace(b)],cargo=[transportCargo(a,{wood:7}),transportCargo(b,{wood:7})];
  const reserved=horseLeases().has(horseLeaseKey(cartLease)),visibleArt=batches(()=>transportActorModel(a)).length;
  // Losing the workshop exits transport immediately without touching the existing carried load.
  const before=a.carry;shop.hp=0;transportWorkTick(a,.1);transportWorkTick(b,.1);
  return {made,cost,noHorse,notFake,shared,pace,cargo,reserved,visibleArt,stages:[...stages],released:!a.transport&&!b.transport&&!horseLeases().has(horseLeaseKey(cartLease)),unchanged:a.carry===before&&a.carry.wood===7};
 });
 assert.deepEqual(result.made,{wheelbarrow:1,cart:1});assert.deepEqual(result.cost,[60,28,8]);
 assert.ok(result.noHorse&&result.notFake&&result.shared&&result.reserved&&result.released&&result.unchanged);
 assert.ok(result.visibleArt>0);assert.deepEqual(result.stages,['horse','pickup','ready']);
 assert.deepEqual(result.pace,[1.24,1.1]);assert.ok(result.cargo[0].wood>result.cargo[1].wood);assert.ok(result.cargo[1].wood>7);f.check();
});
