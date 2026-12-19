/* Exact layout from a disposable, normally played Day 5 Village.
 * Local: CHROMIUM_PATH=... node --test tests/town-hall-storage.test.cjs
 * To repeat the recorded original: BLOCKSHIRE_STORAGE_REPLAY=<owned test export>.
 * To record the same failure on an unmodified checkout: BLOCKSHIRE_DIR=<base>
 * BLOCKSHIRE_STORAGE_BASELINE=1 node --test tests/town-hall-storage.test.cjs.
 */
'use strict';
const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const blocked=process.env.BLOCKSHIRE_STORAGE_BASELINE==='1';
const real=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_STORAGE_REPLAY||path.join(__dirname,'fixtures/town-hall-supplies.json'),'utf8'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.mp3':'audio/mpeg'};
const files=/^[a-z0-9-]+\.(?:html|js|css|svg|webp)$/i;
const soundtrack=/^music\/(?:across-the-meadow|embers-in-the-hall|lanterns-by-the-river|morning-at-the-mill)\.mp3$/;
const supplyIds=[2,3];
let server,browser,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||(f!=='pathfinding.worker.js'&&!files.test(f)&&!soundtrack.test(f)))return res.writeHead(404).end();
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
async function boot(t,raw,disableWorker=false){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',deviceScaleFactor:1});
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
 },{raw,disableWorker});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+new URL(r.url()).pathname)});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 return {page,out,missing,errors};
}
// Reproduced at normal 1× in a disposable Chapter II campaign: these exact
// cottages were legally placed before the player unlocked the proposed Hall.
function scene(queued){
 const s=structuredClone(real);
 const house=(id,x,z)=>({id,type:'house',realm:'Overworld',x,z,progress:1,hp:100,fire:0,level:1,rotation:0});
 s.buildings=[house(2,4.5,1.5),house(3,-.5,3.5),house(9,14.5,-3.5),house(10,10.5,-5.5),{...house(4,5,-6),type:'farm'},{...house(7,10,0),type:'barracks'}];
 if(queued)s.buildings.push({...house(11,0,-.35),type:'civic',progress:0});
 s.owned.Overworld=['0,0','1,0'];s.seq=12;s.terrainEdits={};delete s.townPosition;s.realmGovernment={rank:0};s.day=4;s.time=10;s.events=[];s.progression.chapter=1;
 s.workers=[1,2,3,4].map((id,i)=>({...structuredClone(real.workers[0]),id,name:'Test resident '+id,realm:'Overworld',x:8+i,z:4,role:i===1?'Builder':'Idle',primaryRole:i===1?'Builder':'Idle',ageStage:'adult',homeId:[2,3,9,10][i],carry:null,phase:'seek',sleepState:null,buildSite:null,route:null,routeKey:null}));
 Object.assign(s.r,queued?{wood:4,stone:2,gold:37}:{wood:34,stone:22,gold:47});return s
}
for(const queued of [false,true])test((queued?'Previously paid Hall explains unblocking without repricing':'Blocked first Hall locates the cottage and does not charge'),{timeout:70000},async t=>{
 const {page,errors}=await boot(t,scene(queued));
 const stock=()=>page.evaluate(()=>({wood:S.r.wood,stone:S.r.stone,gold:S.r.gold,buildings:S.buildings.length,progress:civicCore()?.progress}));
 await page.evaluate(()=>{speed=0;closeModal();selectTownCore()});
 const before=await stock(),button=page.locator('#selection button[onclick="upgradeTownCore()"]');
 const msg=page.locator('#civicFrontBlocked');await msg.waitFor();A.match(await msg.innerText(),/Cottage #3/);
 if(!queued){A.equal(await button.isDisabled(),true);const accepted=await page.evaluate(()=>upgradeTownCore());A.equal(accepted,false);A.deepEqual(await stock(),before);}
 else A.match(await page.locator('.civic-front-notice').innerText(),/Already queued.*no extra upgrade charge/s);
 await page.getByRole('button',{name:'Locate Cottage',exact:true}).tap();
 A.deepEqual(await page.evaluate(()=>({kind:selected.kind,id:selected.id})),{kind:'building',id:3});
 await page.evaluate(()=>{const b=S.buildings.find(b=>b.id===3);b.x=18.5;b.z=4.5;navRevision++;selectTownCore()}); // Geometry fixture, not the genuine playthrough move.
 A.equal(await msg.count(),0);
 if(!queued){A.equal(await button.isEnabled(),true);await button.tap();const booked=await stock();A.deepEqual(booked,{wood:4,stone:2,gold:37,buildings:before.buildings+1,progress:0});}
 await page.waitForFunction(()=>{const w=S.workers.find(v=>v.id===2),hall=civicCore();for(let i=0;i<5&&!complete(hall);i++){S.elapsed+=.15;builderTick(w,.15)}return complete(hall)},null,{polling:20,timeout:25000});
 A.deepEqual(await stock(),{wood:4,stone:2,gold:37,buildings:queued?before.buildings:before.buildings+1,progress:1});
 A.deepEqual(errors,[]);
});
