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
test('Cottages retain clear doors when backs or sides touch in all four rotations',{timeout:55000},async t=>{
 const {page:p,errors}=await boot(t,real,{viewport:{width:1280,height:800}});
 await fixture(p);
 const cases=await p.evaluate(()=>{
  const result=[],local={x:6.5,z:-6.5},structure=(p,id,rotation,level=1,type='house')=>({...p,id,rotation,level,type,realm:R(),hp:100,progress:1});
  for(let r=0;r<4;r++){
   const a=r*Math.PI/2,dx=Math.round(Math.sin(a)),dz=Math.round(Math.cos(a));
   const pt=(forward,lateral)=>({x:local.x+dx*forward+dz*lateral,z:local.z+dz*forward-dx*lateral});
   const site=structure(local,999,r);
   const back=structure(pt(-4,0),901,(r+2)%4,3);
   const side=structure(pt(0,4),902,r,2);
   S.buildings=[back,side];navRevision++;
   const legal=canBuild('house',local.x,local.z,null,null,r);
   const collision=canBuild('house',local.x-dx*.5,local.z-dz*.5,null,null,r);
   const block=structure(pt(4,0),903,(r+2)%4);
   S.buildings=[back,side,block];navRevision++;
   const denied=canBuild('house',local.x,local.z,null,null,r);
   const ownDoor=cottagePlacementIssue(local,denied,null,r);
   S.buildings=[back,side];navRevision++;
   const turned=canBuild('house',local.x,local.z,null,null,(r+2)%4);
   const standing=cottageLanding(site);
   const stand=buildingEntrance(site,.68),oldBlockedTile={x:Math.round(stand.x),z:Math.round(stand.z)};
   S.buildings=[back,side,structure(oldBlockedTile,907,0,1,'wall')];navRevision++;
   const oldCenterBlocked=!entranceStandingClear(stand);
   const shoulder=canBuild('house',local.x,local.z,null,null,r);
   S.buildings=[back,side];navRevision++;
   for(const q of footprintCells(local.x,local.z,4))S.terrainEdits[R()+':'+q.x+','+q.z]=2.5;
   navRevision++;
   const steep=canBuild('house',local.x,local.z,null,null,r);
   for(const q of footprintCells(local.x,local.z,4))S.terrainEdits[R()+':'+q.x+','+q.z]=0;
   navRevision++;
   result.push({r,legal,collision,denied,ownDoor,turned,standing,steep,oldCenterBlocked,shoulder});
  }
  return result;
 });
 for(const q of cases){
  A.equal(q.legal,'',JSON.stringify(q));A.equal(q.collision,'Space occupied');A.match(q.denied,/Cottage entrance/);
  A.match(q.ownDoor?.text,/X -?[0-9]+ · Z -?[0-9]+/);A.match(q.turned,/Cottage entrance/);A.equal(q.standing.reason,'');
  A.equal(q.oldCenterBlocked,true);A.equal(q.shoulder,"",JSON.stringify(q));
  A.match(q.steep,/steep/,JSON.stringify(q))
 }
 A.deepEqual(errors,[]);
});

for(const phone of [false,true])test('A real '+(phone?'phone':'desktop')+' rotation opens a flush Cottage placement',{timeout:55000},async t=>{
 const {page:p,errors}=await boot(t,real,phone?undefined:{viewport:{width:1280,height:800}});
 await fixture(p);
 const dest={x:6.5,z:-5.5};
 await p.evaluate(dest=>{
  S.buildings=[{id:901,type:'house',x:dest.x,z:dest.z+4,rotation:0,level:3,realm:R(),hp:100,progress:1}];
  navRevision++;terrainDirty=objectsDirty=true;
  closeModal();mode='house';rotation=0;placementSnap=true;hover={...dest,rawX:dest.x,rawZ:dest.z};
  target=[dest.x,0,dest.z];distance=16;az=Math.PI;el=.9;
  overlayKey='';touchBuildStatusKey='';updatePlacementControls();drawPlacementOverlay();renderTouchPlacement();
 },dest);
 A.match(await p.evaluate(phone=>phone?touchPlacementCheck().err:$('placementStatus').textContent,phone),/Cottage entrance/);
 if(phone){
  const rotate=p.locator('#touchBuildDock').getByRole('button',{name:/rotate/i});
  await rotate.tap();await rotate.tap();
 }else{await p.keyboard.press('r');await p.keyboard.press('r')}
 A.equal(await p.evaluate(()=>rotation),2);
 A.match(await p.evaluate(()=>$('placementAngle').textContent),/North/);
 if(phone){A.equal(await p.locator('#touchBuildConfirm').isEnabled(),true);await p.locator('#touchBuildConfirm').tap()}
 else{
  A.match(await p.locator('#placementStatus').innerText(),/Ready to build/);
  const hit=await p.evaluate(()=>{
   const box=canvas.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
   return {x,y,site:placementPoint(mode,rayGround(x,y)),target:document.elementFromPoint(x,y)?.id}
  });
  A.equal(hit.target,'view');A.deepEqual(hit.site,dest);await p.mouse.click(hit.x,hit.y)
 }
 const result=await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.id!==901&&b.type==='house');
  return {b:b&&{x:b.x,z:b.z,rotation:b.rotation},doors:S.buildings.map(b=>cottageLanding(b).reason)};
 });
 A.deepEqual(result.b,{...dest,rotation:2});A.deepEqual(result.doors,['','']);A.deepEqual(errors,[]);
});
