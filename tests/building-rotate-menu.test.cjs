const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const real=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_STORAGE_REPLAY||path.join(__dirname,'fixtures/town-hall-supplies.json'),'utf8'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const files=/^[a-z0-9-]+\.(?:html|js|css|svg|webp)$/i;
let server,browser,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||(f!=='pathfinding.worker.js'&&!files.test(f)))return res.writeHead(404).end();
  try{
   const file=withFixtureUnlocks(f,fs.readFileSync(path.join(app,f)));
   res.writeHead(200,{'Content-Type':types[path.extname(f)],'Cache-Control':'no-store'}).end(file);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
   args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
test.after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function boot(t,raw,device={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}){
 const context=await browser.newContext({...device,serviceWorkers:'block'});
 t.after(()=>context.close());
 const out=[],missing=[],errors=[];
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
  out.push(u.origin);return route.abort();
 });
 await context.addInitScript(({raw,disableWorker})=>{
  if(disableWorker)window.Worker=function(){throw new DOMException('Test disables the route Worker','NotSupportedError')};
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...raw,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[]}));
 },{raw,disableWorker:false});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+new URL(r.url()).pathname)});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 return {page,out,missing,errors};
}

const fixture=p=>p.evaluate(()=>{
 speed=0;closeModal();S.time=11;S.roads=[];S.events=[];S.buildings=[];devOptions.unlocks=true;
 S.owned.Overworld=['0,0','1,0','-1,0','0,1','0,-1','1,1','-1,1','1,-1','-1,-1'];worldBounds();
 for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
 for(let x=-15;x<=15;x++)for(let z=-15;z<=6;z++)if(!wet(x,z))S.terrainEdits[R()+':'+x+','+z]=0;
 S.seq=1000;S.r.wood=200;S.r.stone=200;navRevision++;
});

for(const phone of [false,true])test('Inspector previews safe rotation alternatives on '+(phone?'touch':'desktop')+' without moving or charging',{timeout:55000},async t=>{
 const {page:p,errors}=await boot(t,real,phone?undefined:{viewport:{width:1280,height:800}});
 await fixture(p);
 const start=await p.evaluate(()=>{
  const cottage={id:991,type:'house',x:6.5,z:-6.5,rotation:0,level:2,realm:R(),hp:100,progress:1};
  const oldOther={...cottage,id:992,x:cottage.x+4,rotation:0,level:3};
  S.buildings=[cottage,oldOther];navRevision++;objectsDirty=true;saveGame(true);
  selectBuilding(cottage.id);
  return {x:cottage.x,z:cottage.z,level:cottage.level,wood:S.r.wood,stone:S.r.stone};
 });
 const act=locator=>phone?locator.tap():locator.click();
 const dialog=p.getByRole('dialog',{name:'Rotate Cottage'});
 const panel=p.locator('#selection');
 await act(panel.getByRole('button',{name:'Rotate',exact:true}));
 await dialog.waitFor();
 const buttons=dialog.getByRole('group',{name:'Rotation amount'});
 A.match(await buttons.locator('[data-building-turn="1"]').innerText(),/90°.*East.*Blocked/s);
 A.match(await buttons.locator('[data-building-turn="2"]').innerText(),/180°.*North.*Ready/s);
 A.match(await buttons.locator('[data-building-turn="3"]').innerText(),/270°.*West.*Ready/s);
 A.equal(await dialog.getByRole('button',{name:'Apply 90° rotation'}).isDisabled(),true);
 A.match(await dialog.innerText(),/Cottage entrance · X [0-9]+ · Z -[0-9]+/);
 A.equal(await p.evaluate(()=>simulationAllowed()||$('dialog').dataset.pauseWorld==='false'),true);
 await act(buttons.locator('[data-building-turn="2"]'));
 A.match(await dialog.getByRole('img').getAttribute('aria-label'),/North/);
 A.equal(await p.evaluate(()=>S.buildings.find(b=>b.id===991).rotation),0);
 await act(dialog.getByRole('button',{name:'Cancel',exact:true}));
 A.equal(await p.evaluate(()=>S.buildings.find(b=>b.id===991).rotation),0);
 await p.evaluate(()=>selectBuilding(991));
 await act(panel.getByRole('button',{name:'Rotate',exact:true}));
 await act(buttons.locator('[data-building-turn="3"]'));
 // A new construction order fills the west entrance after preview. Apply must
 // re-check the real world and keep the old facing when availability changes.
 await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===991);
  S.buildings.push({...b,id:993,x:b.x-4,rotation:2});navRevision++;
 });
 await act(dialog.getByRole('button',{name:'Apply 270° rotation'}));
 A.match(await dialog.innerText(),/Access changed while the preview was open/);
 A.equal(await p.evaluate(()=>S.buildings.find(b=>b.id===991).rotation),0);
 await act(buttons.locator('[data-building-turn="2"]'));
 await act(dialog.getByRole('button',{name:'Apply 180° rotation'}));
 await p.getByText('Cottage now faces North.',{exact:true}).waitFor();
 const result=await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===991),persisted=JSON.parse(localStorage.getItem('blockshire-save-v2')).buildings.find(b=>b.id===991);
  return {x:b.x,z:b.z,level:b.level,rotation:b.rotation,saved:persisted.rotation,wood:S.r.wood,stone:S.r.stone,door:cottageLanding(b).reason};
 });
 A.deepEqual(result,{...start,rotation:2,saved:2,door:''});A.deepEqual(errors,[]);
});

test('front access blocks rear construction and resumes when a doorway clears',{timeout:50000},async t=>{
 const {page:p,errors}=await boot(t,real,{viewport:{width:1280,height:800}});
 await fixture(p);
 const state=await p.evaluate(()=>{
  const house={id:991,type:'house',x:5.5,z:-3.5,rotation:2,level:1,realm:R(),hp:100,progress:0};
  const back={...house,id:992,z:house.z+4,rotation:0,progress:1};
  const w=Object.assign(newWorker(0),{x:2.5,z:-3.5,role:'Builder',primaryRole:'Builder',phase:'seek'});
  S.workers=[w];S.buildings=[house,back];navRevision++;
  const front=builderApproaches(w,house),sides=accessibleApproaches(w,house).filter(p=>!builderAtFront(house,p));
  for(let x=3;x<=8;x++)S.buildings.push({id:S.seq++,type:'wall',x,z:-6,realm:R(),hp:100,progress:1});
  navRevision++;
  Object.assign(w,{...sides[0],buildSite:house.id,buildApproach:sides[0],buildRouteRevision:navRevision,route:[],routeKey:routeKeyFor(sides[0])});
  const eligible=builderApproaches(w,house).length;
  S.elapsed+=.1;builderTick(w,.1);
  const blocked={reason:w.waitReason,progress:house.progress,approach:w.buildApproach};
  S.buildings=[house,back];navRevision++;
  // Keep the actual worker adjacent to a real clear interaction spot so
  // this test doesn't depend on the background routing Worker timing.
  Object.assign(w,front[0]);
  return {front:front.length,sides:sides.length,eligible,blocked}
 });
 A.ok(state.front>=4&&state.sides>=2,JSON.stringify(state));
 A.equal(state.eligible,0);A.equal(state.blocked.progress,0);A.match(state.blocked.reason,/clear the front/);A.equal(state.blocked.approach,undefined);
 await p.waitForFunction(()=>{
  const b=S.buildings[0],w=S.workers[0];
  S.elapsed+=.05;builderTick(w,.05);
  return b.progress>0&&builderAtFront(b,w,.14);
 },null,{timeout:7500,polling:20});
 A.deepEqual(errors,[]);
});
