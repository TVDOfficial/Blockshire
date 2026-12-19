'use strict';
const {test,before,after}=require('node:test'), A=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const app=path.join(__dirname,'..'), old=require('./fixtures/town-hall-supplies.json');
let browser,server,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  const type={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'}[file.split('.').at(-1)];
  if(!type||!/^[\w.-]+$/.test(file))return res.writeHead(404).end();
  try{const contents=fs.readFileSync(path.join(app,file));res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(contents)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function boot(t,{mobile=false,partial=false}={}){
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const fixture=structuredClone(old);
 fixture.events=[];fixture.incoming=null;fixture.offlineEligible=false;fixture.governance.preset='manual';
 fixture.governance.policies=Object.fromEntries(Object.keys(fixture.governance.policies).map(k=>[k,false]));
 if(partial)fixture.buildings.push({id:88,type:'grinder',realm:'Overworld',x:6.5,z:-9.5,style:0,rotation:2,level:1,hp:100,progress:7/12});
 await context.addInitScript(data=>{
  const k='blockshire-save-v2';
  if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(data));
  localStorage.setItem(k+'-background','off');
  localStorage.setItem(k+'-graphics','{"preset":"Low"}');
 },fixture);
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
 await page.goto(origin+'/?cpu=1&offline=1');
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:45000});
 await page.evaluate(()=>{speed=0;closeModal();S.autoSkipNight=false;S.time=12;window.gameHUD?.hidePanels();});
 return {page,errors};
}
test('named projects gain deterministic, grounded material and silhouette without mutating their saves',async t=>{
 const {page,errors}=await boot(t);
 const metrics=await page.evaluate(()=>{
  const summary=(m,y)=>{
   let low=Infinity, high=-Infinity,hash=2166136261,raw=new Uint32Array(m.buffer),rgb=new Set();
   for(let i=0;i<m.length;i+=9){low=Math.min(low,m[i+1]);high=Math.max(high,m[i+1]);rgb.add([m[i+6],m[i+7],m[i+8]].map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join(''))}
   for(const v of raw){hash=Math.imul(hash^v,16777619)}
   return {low:low-y, high:high-y,n:m.length/9,hash:hash>>>0,colors:[...rgb].sort()};
  };
  const plans=['house','farm','melon','pen','treefarm','road','cobble','quartz','grinder','ironfarm','mine','tower','nether','windmill','bridge'];
  const samples=[0,.251,.501,.751,.92,1];
  const rs={};
  for(const type of plans){
   const q={id:5012,type,realm:R(),x:5,z:-6,level:1,hp:100,rotation:1,style:type==='house'?2:0};
   rs[type]=samples.map(progress=>{
    const b={...q,progress};
    const before=JSON.stringify(b);
    const draw=()=>batches(()=>progress===1&&ROAD_TYPES.has(type)?roadSurface(b):progress===1&&isBridge(type)?bridgeSurface(b):modelBuilding(b));
    const m=draw(),same=draw().every((v,i)=>v===m[i]);
    return {...summary(m,foundationHeight(b.x,b.z,specs[b.type].size)),progress,same,state:JSON.stringify(b)===before}
   });
  }
  return rs;
 });
 for(const [type,a] of Object.entries(metrics)){
  A.ok(a.every(k=>k.same&&k.state&&Number.isFinite(k.high)&&k.n>0),type);
  A.ok(new Set(a.map(k=>k.hash)).size>=4,'phases must not look identical: '+type);
  A.ok(Math.max(...a.map(k=>k.n))<=Math.max(a.at(-1).n*2,1250),'geometry budget: '+type);
 }
 const {house,farm,grinder,ironfarm,cobble,quartz,road,nether}=metrics;
 A.ok(house[0].high<.30&&house[2].high>2.1&&house[3].high>house[2].high&&house.at(-1).high>house[3].high,JSON.stringify(house.map(k=>k.high)));
 A.ok(house[3].colors.includes('654b37'),'Timber lodge roof must use its actual colour');
 A.ok(farm[0].n<farm[2].n&&farm[2].n<farm[4].n&&farm[4].n<farm.at(-1).n);
 A.ok(!farm[4].colors.includes('c5a74a')&&farm.at(-1).colors.includes('c5a74a'),'wheat is not shown before the farm is active');
 A.ok(grinder[0].high<.3&&grinder[2].high>2.5&&grinder[3].colors.includes('2d372f')&&grinder[4].high>grinder[3].high);
 A.ok(grinder.at(-1).high<=4.80&&grinder.at(-1).colors.includes('ffa744'),'roof keeps the existing height; finished corner lanterns are visible');
 A.ok(!grinder[4].colors.includes('ffb74b'),'power indicator must not turn on while building');
 A.ok(ironfarm[0].high<.3&&ironfarm[2].high>2.5&&ironfarm.at(-1).n>ironfarm[2].n);
 A.ok(!nether[4].colors.includes('b45deb')&&nether.at(-1).colors.includes('b45deb'),'realm opening stays dormant until built');
 for(const p of [cobble,quartz,road])A.ok(p[2].n>p[0].n&&p[4].high<.10,'paths stay in the roadbed, not on posts');
 A.notEqual(cobble[3].hash,quartz[3].hash);A.notEqual(cobble[3].hash,road[3].hash);
 A.deepEqual(errors,[]);
});
test('trusted Build button and world click place a cottage; only normal builder work changes the mesh stage',async t=>{
 const {page,errors}=await boot(t);
 await page.evaluate(()=>{S.r.wood=120;S.r.stone=100;S.progression.tutorialDismissed=true;renderUI();renderTiles(true)});
 await page.locator('#mobileNav [data-mobile-tab="build"]').click();
 let house=page.locator('#tiles [onclick="choose(\'house\')"]');
 if(!await house.isVisible())await page.locator('#tabs button').getByText('Village',{exact:true}).click();
 await house.click();
 await page.waitForFunction(()=>mode==='house');
 const site=await page.evaluate(()=>{
  const rect=canvas.getBoundingClientRect();
  for(let x=-7.5;x<=7.5;x++)for(let z=-20.5;z<=6.5;z++){
   if(canBuild('house',x,z))continue;
   target=[x,0,z];az=.5;el=.95;distance=18;
   const p=projectionOverlay(rect.width,rect.height)([x,ground(x,z),z]);
   if(!p)continue;
   const [X,Y]=p,q=placementPoint('house',rayGround(rect.left+X,rect.top+Y));
   if(!q||q.x!==x||q.z!==z)continue;
   const el0=document.elementFromPoint(rect.left+X,rect.top+Y);
   if(el0!==canvas)continue;
   return {x,z,X:rect.left+X,Y:rect.top+Y,oldWood:S.r.wood,oldStone:S.r.stone};
  }
 });
 A.ok(site,'No legal, visible site found in the old town save');
 await page.mouse.click(site.X,site.Y);
 const work=await page.evaluate(({x,z})=>{
  const b=buildings().find(b=>b.type==='house'&&b.x===x&&b.z===z&&b.progress<1);
  if(!b)throw Error('Trusted canvas click did not queue the cottage');
  const w=workers().find(w=>w.role==='Builder'),a=accessibleApproaches(w,b).find(a=>walkable(a.x,a.z));
  if(!w||!a)throw Error('New project lacks an available builder or approach');
  const sample=()=>({p:b.progress,n:batches(()=>modelBuilding(b)).length,stage:constructionStage(b),blocked:!walkable(x,z),cost:{wood:S.r.wood,stone:S.r.stone}});
  const at=[sample()];
  clearBuildJob(w);Object.assign(w,{x:a.x,z:a.z,buildSite:b.id,buildApproach:a,buildRouteRevision:navRevision,buildRetryAt:0,route:[],routeKey:routeKeyFor(a)});
  for(let i=0;i<4;i++){objectsDirty=false;builderTick(w,constructionTime(b.type)/4);at.push({...sample(),dirty:objectsDirty});}
  return {at,originalCost:b.paidCost,isComplete:complete(b),job:w.buildSite||null};
 },site);
 A.deepEqual(work.at.map(a=>a.p),[0,.25,.5,.75,1]);
 A.deepEqual(work.at.map(a=>a.stage),[0,3,6,9,12]);
 A.ok(work.at.slice(1).every(a=>a.dirty));
 A.ok(new Set(work.at.map(a=>a.n)).size>=4);
 A.ok(work.at.every(a=>a.blocked),'render must not change site obstruction');
 A.deepEqual(work.at.map(a=>a.cost),work.at.map(()=>({wood:site.oldWood-work.originalCost.wood,stone:site.oldStone-work.originalCost.stone})));
 A.equal(work.isComplete,true);A.equal(work.job,null);A.deepEqual(errors,[]);
});
test('older world restores existing half-built grinder on a phone without extra saved fields or accidental production',async t=>{
 const {page,errors}=await boot(t,{mobile:true,partial:true});
 const verify=()=>page.evaluate(()=>{
  const b=buildings().find(b=>b.id===88), before=S.r.gold;
  tickGrinders(25);
  return {progress:b.progress,style:b.style,rotation:b.rotation,stage:constructionStage(b),complete:complete(b),power:isPowered(b),schema:S.version,
   gold:S.r.gold,unchanged:before===S.r.gold,length:batches(()=>modelBuilding(b)).length,extra:Object.keys(b).filter(k=>/buildvisual|mesh|stage|assembly/i.test(k))};
 });
 const before=await verify();
 A.equal(before.progress,7/12);A.equal(before.stage,7);A.equal(before.style,0);A.equal(before.rotation,2);A.equal(before.schema,2);A.equal(before.complete,false);A.equal(before.power,false);A.equal(before.unchanged,true);A.ok(before.length>0);A.deepEqual(before.extra,[]);
 await page.evaluate(()=>saveGame(true));
 await page.reload();await page.locator('#loading.hidden').waitFor({state:'attached',timeout:45000});await page.evaluate(()=>{speed=0;closeModal()});
 A.deepEqual(await verify(),before);
 A.deepEqual(errors,[]);
});

test('Nether landings substitute full grass cells at grade and leave cliffs alone',async t=>{
 const {page,errors}=await boot(t);
 const samples=await page.evaluate(()=>{
  const x=5.5,z=-5.5,realm=R(),b={id:5070,type:'nether',x,z,realm,rotation:0,progress:1,level:1,hp:100};
  for(const p of footprintCells(x,z,4))S.terrainEdits[realm+':'+p.x+','+p.z]=0;
  S.terrainEdits[realm+':5,-5']=.5;
  S.terrainEdits[realm+':5,-8']=2.5;
  const edited=JSON.stringify(S.terrainEdits);
  const top=(mesh,x,z)=>{
   for(let i=0;i<mesh.length;i+=27){
    const ix=[i,i+9,i+18];if(mesh[i+4]!==1)continue;
    const ax=ix.map(n=>mesh[n]),az=ix.map(n=>mesh[n+2]);
    if(x>Math.min(...ax)&&x<Math.max(...ax)&&z>Math.min(...az)&&z<Math.max(...az))return Array.from(mesh.slice(i+1,i+9));
   }return null;
  };
  const near=[5,-4],step=[5,-5],cliff=[5,-8];
  const old=terrainGeometry(),grass=top(old,...near),oldCliff=top(old,...cliff);
  S.buildings.push(b);
  const mesh=terrainGeometry();
  const flat=top(mesh,...near),high=top(mesh,...step),newCliff=top(mesh,...cliff);
  const support=batches(()=>drawBuildingFooting(b,4,foundationHeight(b.x,b.z,4)));
  const rotations=[0,1,2,3].map(rotation=>{
   b.rotation=rotation;const a=rotation*Math.PI/2,d=portalGradeCells();
   const cell=(m)=>Math.round(x+Math.sin(a)*1.45*m)+','+Math.round(z+Math.cos(a)*1.45*m);
   return [d.has(cell(1)),d.has(cell(-1))];
  });
  S.buildings=S.buildings.filter(p=>p!==b);
  return {grass,flat,high,oldCliff,newCliff,rotations,support:top(support,...near),restored:top(terrainGeometry(),...near),heightMap:JSON.stringify(S.terrainEdits)===edited};
 });
 A.notDeepEqual(samples.flat.slice(-3),samples.grass.slice(-3),'stone RGB replaces grass');
 A.equal(samples.flat[0],0,'flat stone lies at ground height');
 A.equal(samples.high[0],.5,'elevated tile keeps its original grade');
 A.deepEqual(samples.oldCliff,samples.newCliff,'backing cliff geometry unchanged');
 A.deepEqual(samples.rotations,Array(4).fill([true,false]),'only the oriented approach is paved');
 A.equal(samples.support,null,'no paving slab or raised platform is modeled over the landing');
 A.deepEqual(samples.grass,samples.restored,'grass returns when the portal is removed');
 A.equal(samples.heightMap,true);A.deepEqual(errors,[]);
});
