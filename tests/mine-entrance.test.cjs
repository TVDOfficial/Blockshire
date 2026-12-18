const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
const test=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const real=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_STORAGE_REPLAY||path.join(__dirname,'fixtures/town-hall-supplies.json'),'utf8'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const files=/^[a-z0-9-]+\.(?:html|js|css|svg)$/i;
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

const prepare=async (p)=>p.evaluate(()=>{
 speed=0;closeModal();S.time=11;S.roads=[];S.events=[];S.buildings=[];devOptions.unlocks=true;
 S.owned.Overworld=['0,0','1,0','-1,0','0,1','0,-1','1,1','-1,1','1,-1','-1,-1'];worldBounds();
 for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
 const live={id:990,type:'mine',x:-6.5,z:2.5,realm:R(),rotation:0,hp:100,level:2,progress:1,mineStock:{stone:2}};
 S.buildings=[live];S.seq=1000;S.r.wood=200;S.r.stone=200;navRevision++;
 const dest={x:6.5,z:3.5};
 return {id:live.id,dest};
});

test('all Mine rotations use either door shoulder, not a rear slope or a blocked middle tile',{timeout:55000},async t=>{
 const o=await boot(t,real,{viewport:{width:1280,height:800}}),p=o.page,data=await prepare(p);
 const result=await p.evaluate(({dest})=>{
  const move=S.buildings[0],results=[];
  for(let r=0;r<4;r++){
   const dx=Math.round(Math.sin(r*Math.PI/2)),dz=Math.round(Math.cos(r*Math.PI/2)),site={...dest,type:'mine',rotation:r};
   const rear={x:Math.round(dest.x-1.45*dx),z:Math.round(dest.z-1.45*dz)};
   const key=R()+':'+rear.x+','+rear.z,base=S.terrainEdits[key];S.terrainEdits[key]=2.5;
   const stand=buildingEntrance(site,.68),x=Math.round(stand.x),z=Math.round(stand.z);
   const walls=[0,-1,1].map((k,i)=>({id:500+i,type:'wall',realm:R(),x:x+dz*k,z:z-dx*k,hp:100,progress:1,rotation:0}));
   S.buildings=[move,walls[0]];navRevision++;
   const middle=entranceStandingClear(stand,move),clear=canBuild('mine',dest.x,dest.z,move,null,r),lanes=mineEntranceLanes(site,move).candidates;
   S.buildings=[move,...walls];navRevision++;
   const denied=canBuild('mine',dest.x,dest.z,move,null,r),issue=minePlacementIssue(dest,denied,move,r);
   results.push({middle,clear,lanes,denied,issue,rear:ground(rear.x,rear.z)});
   if(base===undefined)delete S.terrainEdits[key];else S.terrainEdits[key]=base
  }
  S.buildings=[move];S.owned.Overworld=['0,0'];navRevision++;
  const edge={x:7.5,z:2.5},why=canBuild('mine',edge.x,edge.z,move,null,0),issue=minePlacementIssue(edge,why,move,0);
  return {results,why,issue}
 },data);
 for(const pos of result.results){
  A.equal(pos.middle,false);A.equal(pos.clear,'');A.ok(pos.lanes.length);
  A.match(pos.denied,/Mine entrance/);A.match(pos.issue?.text,/X -?\d+ · Z -?\d+/);A.equal(pos.rear,2.5)
 }
 A.equal(result.why,'Footprint crosses unclaimed land');A.match(result.issue.text,/X 8/);A.deepEqual(o.errors,[]);
});

for(const phone of [false,true])test('Move Mine validates the actual north approach and uses a genuine '+(phone?'touch confirm':'desktop click'),{timeout:55000},async t=>{
 const o=await boot(t,real,phone?undefined:{viewport:{width:1280,height:800}}),p=o.page,{id,dest}=await prepare(p);
 await p.evaluate(id=>selectBuilding(id),id);
 const move=p.locator('#selection').getByRole('button',{name:'Move',exact:true});
 if(phone)await move.tap();else await move.click();
 await p.evaluate(({dest,phone})=>{
  const r=2,site={...dest,type:'mine',rotation:r},stand=buildingEntrance(site,.68),x=Math.round(stand.x),z=Math.round(stand.z);
  S.terrainEdits[R()+':'+Math.round(dest.x)+','+Math.round(dest.z+1.45)]=2.5;
  for(const d of [-1,0,1])S.buildings.push({id:520+d,type:'wall',realm:R(),x:x+d,z,hp:100,progress:1,rotation:0});
  rotation=r;hover={...dest,rawX:dest.x,rawZ:dest.z};target=[dest.x,ground(Math.round(dest.x),Math.round(dest.z)),dest.z];distance=15;az=Math.PI;el=.9;
  navRevision++;overlayKey='';touchBuildStatusKey='';updatePlacementControls();drawPlacementOverlay();renderTouchPlacement();
 },{dest,phone});
 const blocked=await p.evaluate(phone=>phone?touchPlacementCheck().err:$('placementStatus').textContent,phone);
 A.match(blocked,/Mine entrance.*X -?\d+ · Z -?\d+/);
 if(phone)A.equal(await p.locator('#touchBuildConfirm').isDisabled(),true);
 await p.evaluate(({dest})=>{
  S.buildings=S.buildings.filter(b=>b.id!==519&&b.id!==521);
  const rear=buildingEntrance({...dest,type:'mine',rotation:0},.68);
  for(const d of [-1,0,1])S.buildings.push({id:540+d,type:'wall',realm:R(),x:Math.round(rear.x)+d,z:Math.round(rear.z),hp:100,progress:1,rotation:0});
  navRevision++;overlayKey='';touchBuildStatusKey='';drawPlacementOverlay();renderTouchPlacement();
 },{dest});
 if(phone)A.equal(await p.locator('#touchBuildConfirm').isDisabled(),false);
 else A.match(await p.locator('#placementStatus').innerText(),/Ready to move/);
 if(phone)await p.locator('#touchBuildConfirm').tap();
 else{
  const hit=await p.evaluate(()=>{
   const box=canvas.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
   return {x,y,site:placementPoint(mode,rayGround(x,y)),target:document.elementFromPoint(x,y)?.id}
  });
  A.equal(hit.target,'view');A.deepEqual(hit.site,dest);await p.mouse.click(hit.x,hit.y)
 }
 const after=await p.evaluate(({id,dest})=>{
  const b=S.buildings.find(q=>q.id===id),terrain=ground(Math.round(dest.x),Math.round(dest.z+1.45)),stock=S.r.stone;
  if(b.relocating)finishBuilding(b);
  const worker={x:dest.x-2,z:dest.z-4,id:8,role:'Miner'},seat=mineAccess(worker,b);
  selectBuilding(id);
  return {moved:{x:b.x,z:b.z,rotation:b.rotation,level:b.level},stock,terrain,seat,selected:selected?.id}
 },{id,dest});
 A.deepEqual(after.moved,{...dest,rotation:2,level:2});A.equal(after.stock,200);A.equal(after.terrain,2.5);
 A.ok(after.seat&&after.seat.z<dest.z-2);A.equal(after.selected,id);A.deepEqual(o.errors,[])
});
