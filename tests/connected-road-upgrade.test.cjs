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

for(const phone of [false,true])test('connected same-material paths review and queue on '+(phone?'touch':'desktop'),{timeout:55000},async t=>{
 const {page:p,errors}=await boot(t,real,phone?undefined:{viewport:{width:1280,height:800}});
 const seed=await p.evaluate(()=>{
  speed=0;closeModal();devOptions.unlocks=true;S.progression.tutorialDismissed=true;S.seq=2400;
  S.buildings=[];S.events=[];S.owned.Overworld=['0,0'];worldBounds();
  for(const n of makeNodes(R()))if(Math.abs(n.x)<8&&Math.abs(n.z)<8&&n.type!=='animals')permanentlyClear(n);
  const make=(x,z,type='road',realm='Overworld')=>({x,z,type,realm});
  S.roads=[make(-4,-4),make(-5,-4),make(-5,-5),make(-6,-4),make(-4,-3,'cobble'),make(-3,-5),make(-2,-4),make(-4,-4,'road','Nether')];
  S.r.stone=1;S.r.quartz=80;S.r.gold=500;navRevision++;objectsDirty=terrainDirty=true;
  target=[-4,ground(-4,-4),-4];az=.5;el=.95;distance=15;
  const box=canvas.getBoundingClientRect(),project=projectionOverlay(box.width,box.height);
  const at=project([-4,ground(-4,-4),-4]),x=at[0]+box.left,z=at[1]+box.top;
  return {x,z,hit:rayGround(x,z),view:document.elementFromPoint(x,z)?.id};
 });
 A.equal(seed.view,'view');A.equal(seed.hit.x,-4);A.equal(seed.hit.z,-4);
 if(phone)await p.touchscreen.tap(seed.x,seed.z);else await p.mouse.click(seed.x,seed.z);
 const act=l=>phone?l.tap():l.click(),panel=p.locator('#selection');
 await act(panel.getByRole('button',{name:'Upgrade connected paths',exact:true}));
 A.match(await panel.innerText(),/Upgrade 4 tiles to Cobblestone/);
 A.match(await panel.innerText(),/Total cost: [0-9]+ stone/);
 A.match(await panel.innerText(),/Need [0-9]+ stone more/);
 const button=panel.getByRole('button',{name:'Queue upgrade',exact:true});
 A.equal(await button.isDisabled(),true);
 const first=await p.evaluate(()=>{
  const d=connectedRoadPlan(-4,-4),b=$('placementOverlay'),pixels=b.getContext('2d').getImageData(0,0,b.width,b.height).data;
  let bright=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]===227&&pixels[i+1]===244&&pixels[i+2]===174&&pixels[i+3])bright++;
  return {targets:d.cells.map(roadCellKey).sort(),cost:d.cost.stone,roads:S.roads.length,bright};
 });
 A.deepEqual(first.targets,['-4,-4','-5,-4','-5,-5','-6,-4']);A.ok(first.bright>0,JSON.stringify(first));
 await act(panel.getByRole('button',{name:'Cancel',exact:true}));
 A.equal(await p.evaluate(()=>connectedRoadDraft),null);
 await p.evaluate(()=>{S.r.stone=100;uiDirty=true;renderSelection(true)});
 await act(panel.getByRole('button',{name:'Upgrade connected paths',exact:true}));
 const before=await p.evaluate(()=>S.r.stone);
 await p.evaluate(()=>{
  S.buildings.push({id:4100,type:'cobble',x:-5,z:-5,realm:R(),progress:0,hp:100});
  navRevision++;renderSelection(true)
 });
 A.equal(await button.isDisabled(),true);A.match(await panel.innerText(),/Construction is already queued/);
 A.equal(await p.evaluate(()=>confirmConnectedRoad()),false);
 A.equal(await p.evaluate(()=>S.r.stone),before);
 await p.evaluate(()=>{
  S.buildings=[];S.roads=S.roads.filter(r=>r.x!==-6||r.z!==-4);
  navRevision++;renderSelection(true)
 });
 A.match(await panel.innerText(),/selection or price changed/);
 A.equal(await p.evaluate(()=>confirmConnectedRoad()),false);
 await p.evaluate(()=>{S.roads.push({x:-6,z:-4,type:'road',realm:R()});navRevision++;renderSelection(true)});
 await act(button);
 const queued=await p.evaluate(()=>{
  const jobs=S.buildings.map(b=>({type:b.type,progress:b.progress,key:roadCellKey(b)}));
  return {stone:S.r.stone,roads:S.roads.length,jobs,quoted:JSON.parse(localStorage.getItem('blockshire-save-v2')).buildings.map(b=>b.paidCost.stone)};
 });
 A.equal(queued.stone,before-first.cost);A.equal(queued.roads,first.roads);A.deepEqual(queued.jobs.map(b=>b.key).sort(),first.targets);
 A.ok(queued.jobs.every(b=>b.type==='cobble'&&b.progress===0));A.equal(queued.quoted.reduce((a,b)=>a+b,0),first.cost);
 const next=await p.evaluate(()=>{
  for(const b of [...S.buildings])finishBuilding(b);
  const plan=connectedRoadPlan(-4,-4,true);return {kind:plan.next,owned:plan.cells.length,cost:plan.cost.quartz,other:roadLookup().roads.get('-3,-5').type}
 });
 A.equal(next.kind,'quartz');A.equal(next.owned,5);A.ok(next.cost>0);A.equal(next.other,'road');A.deepEqual(errors,[]);
});
