'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
const gpu=process.env.BRIDGE_GPU||'';
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking',...(gpu?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-gpu'])]});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:640}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>{
  const url=r.request().url();
  if(gpu==='three'&&url==='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js')return r.fulfill({path:process.env.THREE_BUNDLE,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
  return new URL(url).origin===origin?r.continue():r.abort()
 });
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+(gpu==='three'?'/?graphics=1':gpu==='native'?'/?native=1&offline=1':'/?cpu=1&offline=1'),{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 if(gpu)assert.equal(await p.evaluate(()=>renderer.name),gpu==='native'?'WebGL2 offline':'Three.js'); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}

test('Street proposals require opt-in and explicit approval, honor stale reserves and persist a connected order once', {timeout:90000},async t=>{
 const {p,errors}=await launch(t);p.setDefaultTimeout(8000);
 await p.evaluate(()=>{
  S.progression.chapter=1;kingdomState().rank=1;S.day=2;S.time=10;S.events=[];S.r={...S.r,wood:200,stone:190,food:200,gold:150,quartz:150};
  const town=townPosition(),a=S.workers[0];
  S.buildings=[{...town,id:400,type:'civic',realm:'Overworld',progress:1,hp:100,fire:0,level:1,rotation:0}];
  const b=newWorker(401);Object.assign(b,townLocal(0,2.6),{id:401,realm:'Overworld',hp:100,role:'Builder',primaryRole:'Builder',phase:'seek'});S.workers=[a,b];S.seq=450;navRevision++;
  openGovernance();
 });
 await p.getByRole('button',{name:'Appoint',exact:true}).click();
 await p.getByRole('button',{name:'Planning',exact:true}).click();
 const toggle=p.getByRole('switch',{name:'Suggest new streets'});
 assert.equal(await toggle.getAttribute('aria-checked'),'false');
 assert.equal(await p.evaluate(()=>governance().streetProposal),undefined);
 await toggle.click();assert.equal(await toggle.getAttribute('aria-checked'),'true');
 const fixture=await p.evaluate(()=>{
  const town=townPosition(),g=governance();
  for(const [k] of MAYOR_POLICIES)if(k!=='streetProposals')g.policies[k]=false;
  g.roadMaterial='road';
  for(let z=Math.round(town.z)-11;z<town.z+12;z++)for(let x=Math.round(town.x)-11;x<town.x+12;x++)for(const [dx,dz] of [[0,1],[1,0]]){
   if([0,1].some(d=>!own(x+d*dx,z+d*dz)||wet(x+d*dx,z+d*dz)))continue;
   S.roads=[0,1].map(d=>({x:x+d*dx,z:z+d*dz,type:'road',realm:'Overworld'}));navRevision++;
   if(findStreetProposal(g)){S.elapsed=15;reviewStreetProposal(g);openGovernance();return {roads:JSON.stringify(S.roads),resources:{...S.r},buildings:JSON.stringify(S.buildings),plan:g.streetProposal}}
  }
  throw Error('Street fixture '+JSON.stringify({need:streetNeed(),mix:mayorRunsTownReview(),grade:adviserPathGrades(g),builder:!!mayorBuilder(),site:specs.house.size,lock:techLocked('house'),limit:buildLimit('house'),terrain:ground(town.x,town.z)}));
 });
 assert.ok(fixture.plan);
 await p.getByRole('button',{name:'Decline',exact:true}).click();
 assert.deepEqual(await p.evaluate(()=>({r:S.r,bs:JSON.stringify(S.buildings),proposal:governance().streetProposal})),{r:fixture.resources,bs:fixture.buildings,proposal:undefined});
 assert.equal(await p.evaluate(()=>{reviewStreetProposal(governance());return governance().streetProposal}),undefined);
 const next=()=>p.evaluate(()=>{const g=governance();S.elapsed=g.nextStreetProposal+1;reviewStreetProposal(g);openGovernance();return g.streetProposal});
 const stale=await next();assert.ok(stale);
 await p.evaluate(()=>{S.r.wood=0});
 await p.getByRole('button',{name:'Approve construction',exact:true}).click();
 assert.equal(await p.evaluate(()=>S.r.wood),0);
 assert.equal(await p.evaluate(()=>JSON.stringify(S.buildings)),fixture.buildings);
 await p.evaluate(r=>{S.r=r},fixture.resources);
 const fresh=await next();assert.ok(fresh);
 await p.getByRole('button',{name:'Approve construction',exact:true}).click();
 const proof=await p.evaluate(plan=>{
  const roads=S.buildings.filter(b=>ROAD_TYPES.has(b.type)),b=S.buildings.find(b=>b.type===plan.site.type),g=governance(),saved=JSON.parse(localStorage.getItem(KEY));
  const orders=JSON.stringify(S.buildings),resources=JSON.stringify(S.r);
  decideStreetProposal(true);
  return {roads:roads.map(streetKey),door:entranceRoadTiles(b).some(q=>roads.some(r=>streetKey(q)===streetKey(r))),resources:S.r,original:JSON.stringify(S.roads),
   connected:roads.some(r=>Math.abs(r.x-plan.a.x)+Math.abs(r.z-plan.a.z)===1),sign:S.buildings.find(b=>b.type==='sign')?.label??null,
   unchanged:orders===JSON.stringify(S.buildings)&&resources===JSON.stringify(S.r),saved:saved.buildings.length===S.buildings.length&&!saved.governance.streetProposal,pending:!!g.streetProposal};
 },fresh);
 assert.deepEqual(proof.roads,fresh.roads.map(q=>q.x+','+q.z));assert.equal(proof.door,true);assert.equal(proof.connected,true);
 assert.equal(proof.original,fixture.roads);assert.equal(proof.sign,fresh.sign?fresh.name:null);
 assert.equal(proof.unchanged,true);assert.equal(proof.saved,true);assert.equal(proof.pending,false);
 for(const [k,v] of Object.entries(fresh.cost))assert.equal(proof.resources[k],fixture.resources[k]-v);
 assert.deepEqual(errors,[]);
});
