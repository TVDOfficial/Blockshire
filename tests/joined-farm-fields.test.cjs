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
test('Adjacent same-type fields join at a real dry walkable seam and stay independently inspectable',{timeout:100000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  speed=0;closeModal();S.progression.tutorialDismissed=true;
  for(let x=-8;x<=7;x++)for(let z=-7;z<=7;z++)S.terrainEdits[R()+':'+x+','+z]=0;
  baseNodes(R()).splice(0);delete S.progression.tutorialStone;
  const a={x:-4,z:-3,id:502,realm:R(),type:'farm',hp:100,level:1,progress:1,rotation:0,wheat:{seededAt:0,readyAt:100}};
  const b={...a,x:1,id:503,level:3,wheat:{seededAt:-3,readyAt:-1}};
  S.buildings.push(a);navRevision++;
  const alone=batches(()=>modelBuilding(a));
  S.buildings.push(b);navRevision++;
  const direct=()=>segmentClear(-2.15,-3,-.85,-3);
  const overlap=()=>adjoiningFieldIntervals(a).flat().map(o=>({lo:o.lo,hi:o.hi,peer:o.peer}));
  const joined=batches(()=>modelBuilding(a)),enhanced=batches(()=>modelBuilding(b));
  const height=verts=>{let top=-Infinity;for(let i=1;i<verts.length;i+=9)top=Math.max(top,verts[i]);return top};
  const pairs=overlap();const corridor=direct();const baseline=height(alone),upgrade=height(enhanced);
  const stage=[wheatStage(a),wheatStage(b)];const meshDifference=joined.length<alone.length;
  const rotated=[];
  for(let i=0;i<4;i++){
   a.rotation=i;b.rotation=(i+2)%4;navRevision++;
   rotated.push({connected:overlap().length,mirrored:adjoiningFieldIntervals(b).flat().length,corridor:direct()});
  }
  a.rotation=b.rotation=0;navRevision++;
  b.type='melon';navRevision++;const mixed={joins:overlap().length,corridor:direct()};
  a.type='melon';navRevision++;const garden={joins:overlap().length,corridor:direct()};
  b.progress=.75;navRevision++;const unfinished={joins:overlap().length,corridor:direct()};
  b.progress=1;for(let z=-6;z<=0;z++)S.terrainEdits[R()+':0,'+z]=.5;
  navRevision++;const splitGrade={joins:overlap().length,corridor:direct()};
  for(let z=-6;z<=0;z++)S.terrainEdits[R()+':0,'+z]=0;
  b.z=-2;navRevision++;const partial=overlap().map(r=>r.hi-r.lo);
  a.type=b.type='farm';b.z=-3;navRevision++;home();worldObjects();
  function pick(field){
   target=[field.x,0,field.z];az=.50;el=1.18;distance=8;
   const rect=document.querySelector('#view').getBoundingClientRect();
   return pickWorld(rect.left+rect.width/2,rect.top+rect.height/2);
  }
  const hits=[pick(a),pick(b)];
  selectBuilding(b.id);
  return {pairs,corridor,baseline,upgrade,meshDifference,stage,rotated,mixed,garden,unfinished,splitGrade,partial,hits,
   ids:S.buildings.filter(x=>x.id===a.id||x.id===b.id).map(x=>({id:x.id,level:x.level,progress:x.progress}))};
 });
 assert.equal(result.pairs.length,1,JSON.stringify(result));
 assert.equal(result.pairs[0].peer,503);assert.ok(result.corridor&&result.meshDifference);
 assert.ok(result.upgrade>=1.9&&result.upgrade>result.baseline+.5);
 assert.notEqual(result.stage[0],result.stage[1]);
 assert.ok(result.rotated.every(r=>r.connected===1&&r.mirrored===1&&r.corridor));
 assert.deepEqual(result.mixed,{joins:0,corridor:false});assert.deepEqual(result.garden,{joins:1,corridor:true});
 assert.deepEqual(result.unfinished,{joins:0,corridor:false});assert.equal(result.splitGrade.joins,0);
 assert.ok(result.partial.length===1&&result.partial[0]>1.9&&result.partial[0]<4.65);
 assert.deepEqual(result.hits.map(h=>({kind:h?.kind,id:h?.id})),[{kind:'building',id:502},{kind:'building',id:503}]);
 assert.deepEqual(result.ids,[{id:502,level:1,progress:1},{id:503,level:3,progress:1}]);
 await p.locator('#selection').getByText('Measured production',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
});
test('A route through the actual wheat gate opens it without opening for idle bystanders or a merged front',{timeout:80000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const a={x:-4,z:-3,id:502,realm:R(),type:'farm',hp:100,level:1,progress:1,rotation:1};
  S.buildings.push(a);navRevision++;
  const w=S.workers[0],q=(specs.farm.size-.3)/2;
  const from=fieldWorldPoint(a,0,q+.42),to=fieldWorldPoint(a,0,q-.42);
  Object.assign(w,from,{hp:100,role:'Farmer',workplaceId:a.id,route:[to],phase:'seek',target:{building:'farm',approach:to}});
  const enters=fieldGateOpenness(a,[w]);
  const meshSwing=batches(()=>gateLeaves(a,enters)),closed=batches(()=>gateLeaves(a,0));
  w.route=[];const noRoute=fieldGateOpenness(a,[w]);w.route=[fieldWorldPoint(a,.7,q+.42)];w.role='Idle';const bystander=fieldGateOpenness(a,[w]);
  const front=fieldWorldPoint(a,0,specs.farm.size);S.buildings.push({...a,...front,id:503});navRevision++;
  const hidden=!cropGateVisible(a),joinedTriangles=batches(()=>gateLeaves(a,0)).length;
  return {enters,geometryChanges:meshSwing.some((x,i)=>x!==closed[i]),noRoute,bystander,hidden,joinedTriangles};
 });
 assert.ok(result.enters>.8&&result.geometryChanges,JSON.stringify(result));
 assert.equal(result.noRoute,0);assert.equal(result.bystander,0);assert.equal(result.hidden,true);assert.equal(result.joinedTriangles,0);
 assert.deepEqual(errors,[]);
});

test('Non-farm villagers open real crop gates and cannot take a shortcut through farm or pen fences',{timeout:68000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(async()=>{
  speed=0;S.buildings=[];S.roads=[];baseNodes(R()).splice(0);
  for(let x=1;x<=12;x++)for(let z=-12;z<=5;z++)S.terrainEdits[R()+':'+x+','+z]=0;
  const b={x:7,z:-4,id:881,realm:R(),type:'farm',hp:100,level:1,progress:1,rotation:0};
  S.buildings.push(b);const w=S.workers[0],cases=[];
  for(let i=0;i<4;i++){
   b.rotation=i;navRevision++;
   const q=(structureSize(b)-.30)/2,P=(x,z)=>fieldWorldPoint(b,x,z),a=P(0,q+.45),z=P(0,q-.75),sideA=P(q+.6,0),sideB=P(q-.7,0);
   Object.assign(w,a,{role:'Builder',primaryRole:'Builder',hp:100,route:[z],sleepState:null});
   const before=fieldGateOpenness(b,[w]),front=segmentClear(a.x,a.z,z.x,z.z),side=segmentClear(sideA.x,sideA.z,sideB.x,sideB.z);
   Object.assign(w,sideA,{route:[sideB]});const idle=fieldGateOpenness(b,[w]);
   const routeCheck=await (async()=>{for(let i=0;i<600;i++){const q=requestLandRoute(w,sideB);if(q?.done)return q.result;await new Promise(r=>setTimeout(r,3));}return null})();
   const legs=[];if(routeCheck?.route?.length){let last=sideA;for(const n of routeCheck.route){legs.push(segmentClear(last.x,last.z,n.x,n.z));last=n}}
   cases.push({before,front,side,idle,routeOK:!!routeCheck?.final&&legs.length>1&&legs.every(Boolean)});
  }
  b.type='pen';navRevision++;const side=P=>walkable(P.x,P.z),penBlocks= !side({x:b.x+(structureSize(b)-.4)/2,z:b.z});
  return {cases,penBlocks}
 });
 assert.equal(result.cases.length,4);
 for(const c of result.cases){assert.ok(c.before>.4,JSON.stringify(c));assert.equal(c.front,true);assert.equal(c.side,false);assert.equal(c.idle,0);assert.equal(c.routeOK,true,JSON.stringify(c))}
 assert.equal(result.penBlocks,true);assert.deepEqual(errors,[]);
});

test('Paired Tree Farms remove the inner fence but keep a separate real gate, level, growth and output',{timeout:95000},async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  speed=0;closeModal();S.time=11;S.progression.tutorialDismissed=true;
  S.r.wood=12;
  S.owned.Overworld=['0,0','1,0','-1,0','0,-1','1,-1','-1,-1'];worldBounds();
  for(let x=-14;x<=15;x++)for(let z=-14;z<=8;z++)S.terrainEdits[R()+':'+x+','+z]=0;
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  const make=(id,x,z,level=1)=>({x,z,id,realm:R(),type:'treefarm',hp:100,level,progress:1,rotation:0,timberReady:S.elapsed-1});
  const a=make(589,-5,-5),b=make(590,0,-5);
  S.buildings=[a];navRevision++;
  const original=batches(()=>modelBuilding(a)),pairs=()=>adjoiningFieldIntervals(a).flat();
  const answers=[];
  for(const lv of [1,3]){
   b.level=lv;S.buildings=[a,b];navRevision++;
   const mesh=batches(()=>modelBuilding(a)),neighbor=batches(()=>modelBuilding(b)),seam=batches(()=>fieldFenceModel(a));
   const aperture=(farm,side,t)=>{const [x,z]=fieldSidePoint(side,t,2.35);return fieldWorldPoint(farm,x,z)};
   const f=aperture(a,0,0),rail=aperture(a,3,0),passOK=segmentClear(-3,-5,-2,-5),
    gateOK=segmentClear(f.x,f.z+.55,f.x,f.z-.55),sideSafe=!walkable(rail.x,rail.z);
   answers.push({lv,connections:pairs().map(q=>q.peer),meshChanged:original.length!==mesh.length,seam:seam.length,neighbor:neighbor.length,passOK,gateOK,sideSafe})
  }
  b.timberReady=S.elapsed+DAY_SECONDS;navRevision++;
  const stages=[farmTreeStage(a),farmTreeStage(b)],production=[a,b].map(q=>gatheringOutput({type:'wood',building:'treefarm',id:'b'+q.id},q).wood);
  b.rotation=3;navRevision++;const gateFacing=pairs().length;
  b.rotation=1;navRevision++;const backFacing=pairs().length;
  b.rotation=0;b.x=1;navRevision++;const gap=pairs().length;
  b.x=0;
  for(let z=-7;z<=-3;z++)S.terrainEdits[R()+':-2,'+z]=.5;
  navRevision++;const steep=pairs().length;
  for(let z=-7;z<=-3;z++)S.terrainEdits[R()+':-2,'+z]=0;
  b.type='farm';navRevision++;const mixed=pairs().length;
  b.type='treefarm';b.progress=.6;navRevision++;const pending=pairs().length;
  b.progress=1;navRevision++;worldObjects();objectsDirty=true;
  target=[-2.5,1,-5];distance=17;az=-.10;el=.86;
  const rect=canvas.getBoundingClientRect(),proj=projectionOverlay(rect.width,rect.height);
  const points=[a,b].map(farm=>{
   const [x,y]=proj([farm.x+1.25,1.58,farm.z+1.25]);return {x:x+rect.left,y:y+rect.top}
  });
  const hits=points.map(q=>pickWorld(q.x,q.y)?.id??null);
  const state=S.workers[0];
  b.rotation=1;b.timberReady=S.elapsed-1;navRevision++;
  const load=gatheringCandidates(state,'Woodcutter').find(q=>q.id==='b'+b.id),entrance=buildingEntrance(b,.60);
  b.rotation=0;b.timberReady=S.elapsed+DAY_SECONDS;navRevision++;objectsDirty=true;
  return {answers,stages,production,gateFacing,backFacing,gap,steep,mixed,pending,hits,points,
   ext:load&&{x:load.x,z:load.z},entrance};
 });
 for(const v of result.answers){
  assert.deepEqual(v.connections,[590]);assert.ok(v.meshChanged&&v.passOK&&v.gateOK&&v.sideSafe,JSON.stringify(v));
 }
 assert.ok(result.answers[1].neighbor>result.answers[0].neighbor);
 assert.ok(result.stages[0]>result.stages[1]&&result.production[1]>result.production[0]);
 assert.deepEqual([result.gateFacing,result.backFacing,result.gap,result.steep,result.mixed,result.pending],[0,1,0,0,0,0]);
 assert.deepEqual(result.hits,[589,590]);
 assert.deepEqual(result.ext,result.entrance);
 if(process.env.BLOCKSHIRE_ORCHARD_PREVIEW)await p.screenshot({path:process.env.BLOCKSHIRE_ORCHARD_PREVIEW});
 for(const [i,q] of result.points.entries()){
  await p.evaluate(()=>{window.gameHUD.hidePanels();$('right').classList.remove('show')});
  await p.mouse.click(q.x,q.y);assert.equal(await p.evaluate(()=>selected?.id),589+i);
 }
 assert.deepEqual(errors,[]);
});
