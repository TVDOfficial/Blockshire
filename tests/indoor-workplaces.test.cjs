'use strict';

const {before,after,test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(__dirname,'..');
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!/^[a-z0-9.-]+\.(html|js|css|svg|webp)$/i.test(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']})
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t,phone=false){
 const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1050,height:720},hasTouch:phone,isMobile:phone,serviceWorkers:'block'});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin+'/?cpu=1',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:40000});
 await page.getByRole('button',{name:'Start guided game',exact:true}).click();
 await page.evaluate(()=>{
  speed=0;closeModal();S.time=12;S.elapsed=15;S.buildings=[];S.events=[];S.roads=[];
  S.progression.tutorialStone=null;
  for(const node of makeNodes('Overworld'))permanentlyClear(node);
  S.discoveries=[];S.r.wood=350;S.r.food=20;S.r.flour=40;
  S.buildings=[
   {id:120,type:'sawmill',realm:'Overworld',x:5,z:-3,rotation:0,level:1,progress:1,hp:100},
   {id:121,type:'bakery',realm:'Overworld',x:-5,z:-3,rotation:0,level:1,progress:1,hp:100}
  ];
  S.workers=[
   {...newWorker(0),name:'Clover',x:4,z:5,role:'Sawyer',primaryRole:'Fisher',backupRole:'Sawyer',backupActive:true,backupSiteId:120,workplaceId:120,backupCheck:999},
   {...newWorker(1),name:'Rowan',x:-4,z:5,role:'Baker',primaryRole:'Baker',workplaceId:121}
  ];
  navRevision++;objectsDirty=true
 });
 return {page,errors}
}

async function reach(page,id){
 await page.waitForFunction(id=>{
  const w=S.workers.find(w=>w.id===id);S.elapsed+=.035;workerTick(w,.13);
  return currentIndoorWork(w)?.id
 },id,{timeout:18000,polling:16})
}
for(const phone of [false,true])test((phone?'Touch':'Desktop')+' Sawmill shows working backup Clover and her name opens resident management',{timeout:55000},async t=>{
 const {page,errors}=await launch(t,phone);
 const started=await page.evaluate(()=>{
  const w=S.workers[0];workerTick(w,.12);selectBuilding(120);
  return {phase:w.phase,indoor:!!currentIndoorWork(w),location:w.waitReason}
 });
 assert.equal(started.phase,'seek');assert.equal(started.indoor,false);assert.equal(started.location,'Walking to Sawmill');
 await page.locator('[aria-label="Current workers"]').getByText('No one is working here right now.').waitFor();
 await reach(page,1);
 const snapshot=await page.evaluate(()=>{
  const w=S.workers[0],b=currentIndoorWork(w);let seen=0,pose;const previous=actor,view=dynamicVisible;
  try{dynamicVisible=()=>true;actor=(who,...rest)=>{if(who===w){seen++;pose=rest[4]}return previous(who,...rest)};dynamicGeometry(performance.now()/1000)}
  finally{actor=previous;dynamicVisible=view}
  renderSelection(true);
  if(pose.kind!=='sawmill'||Math.abs(pose.x-b.x)>.001||Math.abs(pose.z-b.z-.39)>.001||Math.abs(pose.a-Math.PI)>.001)throw Error('Clover did not render at the saw table');
  return {work:b?.id,role:w.role,backup:w.backupActive,primary:w.primaryRole,canWalk:walkable(w.x,w.z),outside:dist2(w,b)>structureSize(b)/2,drawn:seen,status:workerStatus(w)}
 });
 assert.deepEqual(snapshot,{work:120,role:'Sawyer',backup:true,primary:'Fisher',canWalk:true,outside:true,drawn:1,status:'At Sawmill · Producing planks'});
 const occupants=page.locator('[aria-label="Current workers"]');
 await occupants.getByText('Working now · 1',{exact:true}).waitFor();
 const person=occupants.getByRole('button',{name:/Clover.*Sawyer.*Manage villager/});
 await (phone?person.tap():person.click());
 await page.locator('#right').getByText('Clover',{exact:true}).first().waitFor();
 await page.locator('[data-inspector-part="activity"]').getByText('At Sawmill · Producing planks',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>selected?.id),1);
 assert.deepEqual(errors,[])
});

test('Delivery workers, closed workplaces, and missing-input waits stay outside or become visible again',{timeout:55000},async t=>{
 const {page,errors}=await launch(t);
 await reach(page,1);await reach(page,2);
 const pickup=await page.evaluate(()=>{
  const w=S.workers[0],saw=S.buildings[0];saw.inventory={planks:8};w.timer=20;
  workerTick(w,.1);let seen=0;const previous=actor,view=dynamicVisible;
  try{dynamicVisible=()=>true;actor=(who,...rest)=>{if(who===w)seen++;return previous(who,...rest)};dynamicGeometry(performance.now()/1000)}
  finally{actor=previous;dynamicVisible=view}
  return {carry:w.carry,inside:!!currentIndoorWork(w),phase:w.phase,drawn:seen,walkable:walkable(w.x,w.z)}
 });
 assert.deepEqual(pickup,{carry:{planks:12},inside:false,phase:'return',drawn:1,walkable:true});
 const bakery=await page.evaluate(()=>{
  const w=S.workers[1],b=S.buildings[1],at=currentIndoorWork(w)?.id,hidden=workerHiddenAtWork(w),pose=openIndoorWorkPose(w);
  selectBuilding(b.id);const roster=[...document.querySelectorAll('[aria-label="Current indoor occupants"] [data-indoor-occupant]')].map(e=>e.textContent);
  b.fire=.3;const fireHidden=!!currentIndoorWork(w);workerTick(w,.15);
  b.fire=0;S.r.flour=0;navRevision++;
  return {at,hidden,pose,fireHidden,roster}
 });
 assert.deepEqual(bakery,{at:121,hidden:true,pose:null,fireHidden:false,roster:['RowanBaker · Manage villager ›']});
 await page.waitForFunction(()=>{
  const w=S.workers[1];S.elapsed+=.04;workerTick(w,.12);
  return /Waiting for/.test(w.waitReason)&&!currentIndoorWork(w)&&walkable(w.x,w.z)
 },{},{timeout:12000,polling:16});
 assert.deepEqual(errors,[])
});

test('A worker cannot become an indoor occupant through a blocked building entrance',{timeout:55000},async t=>{
 const {page,errors}=await launch(t);
 await page.evaluate(()=>{
  const b=S.buildings[0],p=buildingEntrance(b,.7);
  S.buildings.push({id:122,type:'house',realm:b.realm,x:p.x,z:p.z,rotation:0,hp:0,level:1,progress:1});
  navRevision++;selectBuilding(120);
 });
 await page.waitForFunction(()=>{
  const w=S.workers[0];S.elapsed+=.05;workerTick(w,.14);
  return /Workplace access blocked/.test(w.waitReason)
 },{},{timeout:18000,polling:16});
 const blocked=await page.evaluate(()=>{const w=S.workers[0],b=S.buildings[0];return {actual:!!currentIndoorWork(w),outside:dist2(w,b)>structureSize(b)/2,stable:walkable(w.x,w.z)}});
 assert.deepEqual(blocked,{actual:false,outside:true,stable:true});
 await page.locator('[aria-label="Current workers"]').getByText('Working now · 0',{exact:true}).waitFor();
 assert.deepEqual(errors,[])
});

test('Unrelated route-cache updates do not flash an indoor worker; changing role reveals them safely',{timeout:50000},async t=>{
 const {page,errors}=await launch(t);
 await reach(page,1);
 const outcome=await page.evaluate(()=>{
  const w=S.workers[0],b=S.buildings[0],p=buildingEntrance(b,.7);w.x=p.x;w.z=p.z;
  navRevision++;workerTick(w,.1);const stillInside=currentIndoorWork(w)?.id;
  setRole(w,'Idle',true);workerTick(w,.1);
  return {stillInside,visible:!currentIndoorWork(w),safe:walkable(w.x,w.z),role:w.role}
 });
 assert.deepEqual(outcome,{stillInside:120,visible:true,safe:true,role:'Idle'});
 assert.deepEqual(errors,[])
});


test('Market sale only displays the active seller at a real trading stall, aligned with the rotated model',{timeout:55000},async t=>{
 const {page,errors}=await launch(t);
 const sale=await page.evaluate(()=>{
  const b={id:123,type:'market',realm:'Overworld',x:0,z:5,rotation:1,level:1,progress:1,hp:100};
  S.buildings.push(b);navRevision++;
  const p=buildingEntrance(b,.72),w=Object.assign(newWorker(2),p,{name:'Sage',role:'Market Seller',primaryRole:'Market Seller',workplaceId:b.id});
  S.workers.push(w);S.r.wood=130;S.r.gold=0;
  const before=!!currentIndoorWork(w);storageTradeWorker(w,.1);
  const waiting=w.waitReason,safe=walkable(w.x,w.z);
  S.trader={id:612,phase:'trading',realm:'Overworld',x:p.x,z:p.z+.65};
  storageTradeWorker(w,.1);const pose=openIndoorWorkPose(w),gold=S.r.gold;selectBuilding(b.id);
  const roster=document.querySelector('[data-indoor-occupant="'+w.id+'"]')?.textContent;
  S.elapsed+=.4;workerTick(w,.1);const held=!!currentIndoorWork(w);
  S.elapsed+=.6;workerTick(w,.1);
  return {before,waiting,safe,near:!!pose&&Math.abs(pose.x-.12)<.001&&pose.z===5&&pose.a===Math.PI/2,gold,roster,held,done:!!currentIndoorWork(w),unchanged:w.x===p.x&&w.z===p.z}
 });
 assert.equal(sale.before,false);assert.equal(sale.waiting,'Waiting for a visiting trader');
 assert.ok(sale.safe&&sale.near&&sale.gold>0&&sale.held&&sale.unchanged,JSON.stringify(sale));assert.equal(sale.done,false);
 assert.match(sale.roster,/Sage.*Market Seller/);assert.deepEqual(errors,[])
});

test('Two active smiths occupy distinct rotated forge stations without walking inside the footprint',{timeout:55000},async t=>{
 const {page,errors}=await launch(t);
 const result=await page.evaluate(()=>{
  const b={id:124,type:'forge',realm:'Overworld',x:0,z:5,rotation:1,level:2,progress:1,hp:100};
  S.buildings.push(b);navRevision++;S.r.ore=80;S.r.arrow=0;
  const p=buildingEntrance(b,.7),crew=[2,3].map(i=>Object.assign(newWorker(i),p,{role:'Smith',primaryRole:'Smith',workplaceId:b.id}));
  S.workers.push(...crew);for(const w of crew)workerTick(w,.1);
  return crew.map(w=>({role:w.role,status:workerStatus(w),pose:openIndoorWorkPose(w),safe:walkable(w.x,w.z),stay:w.x===p.x&&w.z===p.z}));
 });
 for(const row of result){assert.ok(row.safe&&row.stay);assert.equal(row.role,'Smith');assert.match(row.status,/^At Blacksmith · Producing/);assert.equal(row.pose.a,Math.PI*1.5);assert.ok(Math.abs(row.pose.x-.48)<.001)}
 assert.equal(result[0].pose.z,5);assert.ok(Math.abs(result[1].pose.z-5.91)<.001);
 assert.deepEqual(errors,[])
});
