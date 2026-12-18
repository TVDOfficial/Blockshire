'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const seed=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(__dirname,'..');
test('camera can visit and claim the matching Nether portal before a villager can go', {timeout:75000},async t=>{
 const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!type||!/^[-\w.]+$/.test(file))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':type}).end(fs.readFileSync(path.join(root,file)))}catch{res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-dev-shm-usage']});
 t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))});
 const origin='http://127.0.0.1:'+server.address().port,ctx=await browser.newContext({viewport:{width:1280,height:800}});
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(seed=>{
  localStorage.setItem('blockshire-save-v2-background','off');
  if(localStorage.getItem('blockshire-save-v2'))return;
  seed.seq=100;seed.realm='Overworld';seed.time=9;seed.offlineEligible=false;
  seed.progression.chapter=3;seed.progression.tutorialDismissed=true;
  seed.owned={Overworld:['0,0','1,0','-1,0','0,1','0,-1'],Nether:['0,0'],End:['0,0']};
  seed.unlocks=['Overworld','Nether'];seed.r.gold=1000;
  seed.buildings=[{id:17,type:'nether',realm:'Overworld',x:16.5,z:1.5,hp:100,progress:1,rotation:0,level:1}];
  seed.workers=[{...seed.workers[0],id:1,realm:'Overworld',role:'Idle',primaryRole:'Idle',hp:100},{...seed.workers[0],id:2,realm:'Overworld',role:'Idle',primaryRole:'Idle',hp:100}];
  localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
 },seed);
 const page=await ctx.newPage();const errors=[];page.on('pageerror',x=>errors.push(x.message));
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 const pre=await page.evaluate(()=>{
  speed=0;closeModal();
  S.time=9;S.events=[];S.autoSkipNight=false;
  const origin=realmPortal('Nether'),partner=linkedNetherGate(origin);
  const spot=withRealm('Overworld',()=>accessibleApproaches(origin,origin)[0]);
  if(!spot)throw Error('No source-side approach in fixture');
  Object.assign(S.workers[0],spot);delete S.workers[0].sleepState;
  const status=netherLanding(origin),blocked=dispatchRealmTrip('Nether','scout',S.workers[0]);realmUI();
  return {x:origin.x,z:origin.z,partner:{x:partner.x,z:partner.z},blocked,problem:status.problem}
 });
 assert.deepEqual(pre.partner,{x:pre.x,z:pre.z});assert.equal(pre.blocked,false);assert.match(pre.problem,/Claim/);
 const card=page.locator('#dialog .life-card').filter({has:page.getByRole('heading',{name:'Nether',exact:true})});
 await card.getByRole('button',{name:'Locate plot to claim'}).click();
 await page.getByRole('button',{name:/Claim territory/}).first().click();
 const after=await page.evaluate(()=>({realm:R(),owned:S.owned.Nether,spot:portalLand('Nether'),count:S.buildings.filter(b=>b.linkedNetherOrigin===17).length}));
 assert.equal(after.realm,'Nether');assert.ok(after.owned.includes('1,0'));assert.ok(after.spot);assert.equal(after.count,1);
 await page.evaluate(()=>realmUI());
 await card.getByRole('button',{name:'Return to linked Overworld portal'}).click();
 const journey=await page.evaluate(()=>{
  const w=S.workers[0],ready=dispatchRealmTrip('Nether','scout',w),seen=[w.realm];
  if(ready)for(let i=0;i<250&&realmJournal().trips.Nether;i++){S.elapsed+=.10;realmTripsTick(.10);if(seen.at(-1)!==w.realm)seen.push(w.realm)}
  return {ready,seen,where:w.realm,x:w.x,survey:!!realmJournal().reports.Nether,total:S.buildings.filter(b=>b.linkedNetherOrigin===17).length}
 });
 assert.equal(journey.ready,true);assert.deepEqual(journey.seen,['Overworld','Nether','Overworld']);assert.equal(journey.where,'Overworld');assert.ok(Math.abs(journey.x-pre.x)<4);assert.equal(journey.survey,true);
 await page.reload();await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 assert.equal(await page.evaluate(()=>S.buildings.filter(b=>b.linkedNetherOrigin===17).length),1);
 assert.deepEqual(errors,[])
});
