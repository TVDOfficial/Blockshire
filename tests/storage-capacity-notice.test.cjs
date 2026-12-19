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
async function launch(t,phone){
 const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1000,height:750},isMobile:phone,hasTouch:phone,serviceWorkers:'block'});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click({timeout:30000});
 await p.evaluate(()=>{
  speed=0;closeModal();S.r.stone=2;S.r.wood=2;S.r.food=2;S.storageMaterialLimits={};
  renderStorageCapacityNotice(true);
 });
 return {p,errors}
}
test('Full storage is grouped, dismisses, and rearms only after meaningful space returns',{timeout:50000},async t=>{
 const {p,errors}=await launch(t,false),notice=p.getByRole('complementary',{name:'Storage warning'});
 await p.evaluate(()=>{S.r.wood=storageAutoCap('wood');S.r.stone=storageAutoCap('stone');renderStorageCapacityNotice()});
 await notice.getByText('Storage full: Wood, Stone',{exact:true}).waitFor();
 await notice.getByRole('button',{name:'Dismiss storage warning'}).click();
 assert.equal(await notice.isVisible(),false);
 assert.equal(await p.evaluate(()=>{
  S.r.wood--;renderStorageCapacityNotice();S.r.wood++;renderStorageCapacityNotice();
  return !$('storageCapacityNotice').hidden;
 }),false);
 await p.evaluate(()=>{S.r.stone-=12;renderStorageCapacityNotice();S.r.stone+=12;renderStorageCapacityNotice()});
 await notice.getByText('Storage full: Stone',{exact:true}).waitFor();
 await notice.getByRole('button',{name:'Manage storage'}).click();
 assert.equal(await p.evaluate(()=>selected?.kind), 'chest');
 assert.deepEqual(errors,[])
});
test('Mobile custom limit leads to Material limits, not physical capacity, and baseline is quiet',{timeout:50000},async t=>{
 const {p,errors}=await launch(t,true),notice=p.getByRole('complementary',{name:'Storage warning'});
 assert.equal(await p.evaluate(()=>{
  S.r.ore=storageAutoCap('ore');renderStorageCapacityNotice(true);renderStorageCapacityNotice();
  return !$('storageCapacityNotice').hidden;
 }),false);
 await p.evaluate(()=>{S.storageMaterialLimits.stone=3;S.r.stone=3;renderStorageCapacityNotice()});
 await notice.getByText('Custom limit reached: Stone',{exact:true}).waitFor();
 await p.evaluate(()=>{
  for(const w of workers())delete w.newResidentNeedsRole;
  S.buildings.push({id:909,type:'house',x:5,z:5,realm:R(),progress:.1,hp:100,level:1});
  renderArrivalNotice();renderBuildRosterNotice()
 });
 await p.locator('#builderRosterNotice').waitFor({state:'visible'});
 const build=await p.locator('#builderRosterNotice').boundingBox(),above=await notice.boundingBox();
 assert.ok(build&&above&&above.y+above.height<build.y+1);
 const rect=await notice.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=391&&rect.y>=0&&rect.y+rect.height<844);
 await notice.getByRole('button',{name:'Manage storage'}).tap();
 await p.getByRole('heading',{name:'Material limits',exact:true}).waitFor();assert.deepEqual(errors,[])
});

test('Worker count covers real partial-batch blocks once, never sleepers, carriers or ready backups',{timeout:55000},async t=>{
 const {p,errors}=await launch(t,false),notice=p.getByRole('complementary',{name:'Storage warning'});
 await p.evaluate(()=>{
  speed=0;S.time=12;S.elapsed=50;S.owned.Overworld.push('0,1');
  S.storageMaterialLimits={food:8,wood:7};S.r.food=5;S.r.wood=7;
  let d=null,point=null;
  for(let x=-8;x<=8&&!d;x++)for(let z=4;z<=25&&!d;z++){
   if(!own(x,z))continue;
   const q={type:'fishdock',id:901,x,z,realm:R(),level:3,progress:1,hp:100,rotation:0},p=fishingSpot(q);
   if(!p||!walkable(p.x,p.z))continue;
   S.buildings.push(q);navRevision++;
   if(!walkable(p.x,p.z)){S.buildings.pop();navRevision++;continue}
   d=q;point=p
  }
  if(!d)throw Error('No walkable Fishing Dock');
  S.workers=[...Array(6)].map((_,i)=>({...newWorker(i),id:i+1,...point,role:'Fisher',primaryRole:'Fisher',workplaceId:d.id}));
  Object.assign(S.workers[2],{carry:{food:1},phase:'return'});
  Object.assign(S.workers[3],{sleepState:'camp'});
  Object.assign(S.workers[4],{role:'Idle',primaryRole:'Idle'});
  S.buildings.push({id:921,type:'house',x:5,z:5,realm:R(),level:1,progress:.1,hp:100});
  Object.assign(S.workers[5],{backupRole:'Builder',backupManual:true});
  // Let the normal wait path sample actual reachable fish, rather than fabricate the report.
  for(const w of S.workers)if(w.role==='Fisher'&&!w.sleepState&&!w.carry)fishWorker(w,.1);
  renderStorageCapacityNotice()
 });
 await notice.getByText(/Not enough storage room: Food.*2 villagers have no work/).waitFor();
 const initial=await p.evaluate(()=>storageStandbySummary(storageCapacity()).people.size);
 assert.equal(initial,2);
 await p.evaluate(()=>{
  const w=S.workers[0];w.carry={food:1};w.phase='return';renderStorageCapacityNotice()
 });
 await notice.getByText(/1 villager has no work/).waitFor();
 await notice.getByRole('button',{name:'Dismiss storage warning'}).click();
 assert.equal(await p.evaluate(()=>{S.r.food=6;renderStorageCapacityNotice();return !$('storageCapacityNotice').hidden}),false);
 assert.deepEqual(errors,[]);
});
