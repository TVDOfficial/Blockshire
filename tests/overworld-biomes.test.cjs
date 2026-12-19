'use strict';
const {test,before,after}=require('node:test'), A=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..')), save0=require('./fixtures/town-hall-supplies.json');
const MIME={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html',m=MIME[f.split('.').at(-1)];
  if(!m||!/^[\w.-]+$/.test(f))return res.writeHead(404).end();
  try{const b=fs.readFileSync(path.join(app,f));res.writeHead(200,{'Content-Type':m,'Cache-Control':'no-store'}).end(b)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function boot(t,legacy){
 const ctx=await browser.newContext({viewport:{width:1280,height:800}});t.after(()=>ctx.close());
 const save=structuredClone(save0);
 if(legacy){
  delete save.overworldBiomesVersion;save.terrainVersion=2;save.progression.tutorialDismissed=true;
  save.owned.Overworld.push('2,-1');save.terrainEdits={'Overworld:31,-18':2.25};
  save.buildings.push({id:117,type:'house',realm:'Overworld',x:31,z:-18,hp:100,level:1,progress:1});
 }
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(data=>{
  const k='blockshire-save-v2';if(data&&!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(data));localStorage.setItem(k+'-graphics','{"preset":"Low"}')
 },legacy?save:null);
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/?cpu=1&offline=1');
 await p.locator('#loading.hidden').waitFor({state:'attached'});await p.evaluate(()=>{speed=0;closeModal()});return {p,errors};
}
test('Fresh village keeps story corridor and has a nearby sandy beach, rocky highland, and snow summit',async t=>{
 const {p,errors}=await boot(t,false);
 const actual=await p.evaluate(async()=>{
  const old={...S,overworldBiomesVersion:0}, oldNodes=new Set(), newNodes=new Set();
  let corridor=0;
  for(let x=-15;x<=18;x++)for(let z=-12;z<=28;z++){
   if(ground(x,z,'Overworld',old)!==ground(x,z)||wet(x,z,'Overworld',old)!==wet(x,z))corridor++;
  }
  for(const n of baseNodes('Overworld'))if(Math.abs(n.x)<=15&&n.z>=-12&&n.z<=25)newNodes.add(n.id);
  const version=S.overworldBiomesVersion;S.overworldBiomesVersion=0;for(const n of baseNodes('Overworld'))if(Math.abs(n.x)<=15&&n.z>=-12&&n.z<=25)oldNodes.add(n.id);S.overworldBiomesVersion=version;
  const sand=[...overworldBiomeRows].flatMap(([x,row])=>[...row].filter(([z,[kind]])=>kind===2&&walkable(x,z)).map(([z])=>({x,z,d:Math.hypot(x,z)}))).sort((a,b)=>a.d-b.d)[0];
  const crest={x:48,z:48}, rocky={x:-47,z:-49},start={x:45,z:32},bay={x:44,z:-22};
  const path=(from,to)=>{const steps=searchLandPath(from,to,navData());for(let next=steps.next();;next=steps.next()){if(next.done)return next.value}};const fallback=path(start,crest),beachRoute=path({x:11,z:-6},sand);
  const nav=navData(),worker=new Worker('pathfinding.worker.js'), asyncPath=await new Promise((res,rej)=>{
   worker.onerror=e=>rej(new Error(e.message));worker.onmessage=e=>res(e.data);
   worker.postMessage({type:'snapshot',nav:{realm:'Overworld',roads:nav.roads,buckets:nav.buckets,work:nav.work},edits:S.terrainEdits,terrainVersion:2,overworldBiomes:overworldBiomeRows,min:MIN,max:MAX});worker.postMessage({type:'route',w:start,p:crest,full:true,id:1});
  });worker.terminate();
  selected={kind:'block',x:sand.x,z:sand.z};revealInspector();renderUI();
  return {version,corridor,resources:JSON.stringify([...newNodes])===JSON.stringify([...oldNodes]),sand,ground:ground(sand.x,sand.z),water:wet(bay.x,bay.z),rock:overworldBiomeTile(rocky.x,rocky.z)[0],snow:overworldBiomeTile(crest.x,crest.z)[0],peak:ground(crest.x,crest.z),walk:!!fallback?.length,beachWalk:!!beachRoute?.length,worker:!!asyncPath.result?.final,nether:ground(44,-22,'Nether',old)===ground(44,-22,'Nether')};
 });
 A.equal(actual.version,1);A.equal(actual.corridor,0);A.equal(actual.resources,true);A.equal(actual.water,true);A.equal(actual.rock,3);A.equal(actual.snow,4);
 A.ok(actual.sand.x>18&&actual.sand.d<36);A.ok(actual.ground<=1);A.ok(actual.peak>=13);A.equal(actual.walk,true);A.equal(actual.beachWalk,true);A.equal(actual.worker,true);A.equal(actual.nether,true);
 await p.locator('#selection').getByText('Sand',{exact:true}).waitFor();
 if(process.env.BLOCKSHIRE_EVIDENCE){
  await p.evaluate(()=>{target=[35,0,-20];distance=47;el=.95;az=-.7});await p.waitForTimeout(500);await p.screenshot({path:process.env.BLOCKSHIRE_EVIDENCE});
 }
 A.deepEqual(errors,[]);
});
test('Legacy farm terrain, structures, and dry shoreline cells stay untouched after reload',async t=>{
 const {p,errors}=await boot(t,true),state=()=>p.evaluate(()=>{
  const points=[[31,-18],[44,-22],[-47,-49],[48,48],[0,13],[7,7]];
  return {v:S.overworldBiomesVersion,p:points.map(([x,z])=>[wet(x,z),ground(x,z)]),house:S.buildings.some(b=>b.id===117&&b.realm==='Overworld'),count:makeNodes('Overworld').length}
 });
 const before=await state();A.equal(before.v,0);A.deepEqual(before.p[0],[false,2.25]);A.equal(before.p[1][0],false);A.ok(before.p[3][1]<=5);A.equal(before.house,true);
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 A.deepEqual(await state(),before);A.deepEqual(errors,[]);
});
