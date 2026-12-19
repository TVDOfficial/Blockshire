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
   const file=fs.readFileSync(path.join(app,f));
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

// Constructed starter-camp fixture: a worker's next diagonal just grazes a
// fire corner between coarse route samples. No personal save is used.
const start={x:-.54,z:1.46};
function world(){
 const raw=structuredClone(real);
 Object.assign(raw,{elapsed:390,time:20.21,day:1,terrainVersion:2,tutorialIntroduced:true,townPosition:null,roads:[],events:[],trader:null,nextEvent:99999,nextMerchant:99999,
  r:{wood:60,stone:25,food:52,ore:4,gold:25},storageOverflow:{},owned:{Overworld:['0,0','-1,0'],Nether:[],End:[]}});
 raw.buildings=[];
 raw.workers=[{id:2,role:'Miner',primaryRole:'Miner',playerProfession:true,name:'Depot test worker',ageStage:'adult',hp:100,realm:'Overworld',
  ...start,phase:'return',carry:{stone:6,ore:1},target:null,timer:0,route:[],routeKey:null,movedAt:369}];
 raw.depleted={};
 raw.cleared={};
 raw.progression={chapter:0,goals:{profession:true,resources:true,cottage:true,settler:true,farm:true,clearObstacle:true},guideWelcome:true};
 raw.governance.mayorId=null;
 return raw;
}

for(const phone of [false,true])test('a campfire corner cannot pin a returning miner · '+(phone?'phone fallback':'desktop Worker'),{timeout:50000},async t=>{
 const baseline=process.env.BLOCKSHIRE_CORNER_BASELINE==='1',o=await boot(t,world(),phone?undefined:{viewport:{width:1280,height:800}}),p=o.page;
 const act=button=>phone?button.tap():button.click();
 const dismiss=p.locator('#modal.show .window-close');if(await dismiss.isVisible())await act(dismiss);
 await act(p.locator('button[data-speed="0"]').filter({visible:true}).first());
 const check=await p.evaluate(({start,fallback})=>{
  const w=S.workers[0];
  Object.assign(w,{...start,phase:'return',carry:{stone:6,ore:1}});clearWorkerRoute(w);
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);navRevision++;
  delete w.dropChoice;delete w.dropFailures;delete w.dropRetry;delete w.deliveryWatch;S.diagnosticLog=[];
  if(fallback){failRouteWorker();routeResults.clear();}
  const coarse=segmentClear(w.x,w.z,-1,1),precise=typeof routeConnectorClear==='function'?routeConnectorClear(w.x,w.z,-1,1):null;
  return {coarse,precise,elapsed:S.elapsed,walk:w.walkDistance||0,stone:S.r.stone,ore:S.r.ore,harvest:S.harvest,free:storageFree()}
 },{start,fallback:phone});
 A.equal(check.coarse,true);A.equal(check.precise,baseline?null:false);A.ok(check.free>=7);
 await act(p.locator('button[data-speed="1"]').filter({visible:true}).first());
 await p.waitForFunction(start=>S.elapsed>start+5,check.elapsed,{timeout:23000});
 await act(p.locator('button[data-speed="0"]').filter({visible:true}).first());
 const result=await p.evaluate(()=>{
  const w=S.workers[0],delivery=S.diagnosticLog.filter(e=>e.message==='Delivery completed');
  return {events:delivery.map(x=>x.data),pos:{x:w.x,z:w.z},carry:w.carry,stone:S.r.stone,ore:S.r.ore,harvest:S.harvest,walk:w.walkDistance||0,
   recovered:S.diagnosticLog.some(e=>e.message==='Recovered blocked walker'),fallback:routeWorkerBroken}
 });
 if(baseline){A.deepEqual(result.events,[]);A.deepEqual(result.pos,start);A.deepEqual(result.carry,{stone:6,ore:1});A.equal(result.harvest,check.harvest)}
 else {A.deepEqual(result.events.map(d=>[d.cargo,d.storage]),[[{stone:6,ore:1},'Town supplies']]);A.equal(result.stone,check.stone+6);A.equal(result.ore,check.ore+1);A.equal(result.harvest,check.harvest+1);A.ok(result.walk-check.walk>1.2);A.equal(result.recovered,false);}
 A.equal(result.fallback,phone);A.deepEqual(o.errors,[]);t.diagnostic(JSON.stringify({baseline,check,result}));
});
