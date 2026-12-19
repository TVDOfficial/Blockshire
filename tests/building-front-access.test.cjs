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

const fixtureSite=(p)=>p.evaluate(()=>{
 speed=0;S.time=11;devOptions.unlocks=true;S.buildings=[];S.roads=[];
 S.owned.Overworld=['0,0','-1,0','0,-1','1,0','0,1','1,1','-1,-1','-1,1','1,-1'];worldBounds();
 for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
 S.r.wood=100;S.r.stone=60;S.r.food=10;navRevision++;
 const size=specs.house.size,pad=size/2+.5;
 for(let x=-12.5;x<13;x++)for(let z=-12.5;z<13;z++){
  if(z<0||Math.abs(x)>11)continue;
  const site={x,z,type:'house',hp:100,rotation:0,progress:1,realm:R(),id:998,level:1};
  const front={x,z:z+size},side={x:x+size,z};
  if(canBuild('house',x,z)||canBuild('house',front.x,front.z)||canBuild('house',side.x,side.z))continue;
  const landing=entranceRoadTiles(site)[0];
  if(canBuild('road',landing.x,landing.z))continue;
  S.buildings.push(site);navRevision++;uiDirty=true;
  const frontError=canBuild('house',front.x,front.z),sideError=canBuild('house',side.x,side.z),roadError=canBuild('road',landing.x,landing.z);
  if(frontError.includes('Keep one block')&&!sideError&&!roadError)return {site,front,side,landing,before:{wood:S.r.wood,stone:S.r.stone,count:S.buildings.length}};
  S.buildings.pop();navRevision++;
 }
 throw new Error('No clear starter site could be found');
});

test('front access follows four rotations, checks both directions, keeps paving and side-by-side builds',{timeout:45000},async t=>{
 const o=await boot(t,real),p=o.page,plan=await fixtureSite(p);
 const values=await p.evaluate(({site,side,landing,front})=>{
  const b=S.buildings[0],size=specs.house.size,snapshot=[S.r.wood,S.r.stone,S.buildings.length],cases=[];
  for(let r=0;r<4;r++){
   b.rotation=r;navRevision++;
   const a=r*Math.PI/2,dx=Math.round(Math.sin(a)),dz=Math.round(Math.cos(a));
   const f={x:b.x+dx*size,z:b.z+dz*size};
   const fError=doorPlacementError({type:'house',...f,rotation:r});
   const facingIn={type:'house',x:b.x-dx*size,z:b.z-dz*size,rotation:r};
   const bError=doorPlacementError(facingIn);
   cases.push([fError,bError]);
  }
  b.rotation=0;navRevision++;
  const adjacent=canBuild('house',side.x,side.z,null,null,0),paving=canBuild('road',landing.x,landing.z),guard=build('house',front.x,front.z);
  return {cases,adjacent,paving,guard,same:JSON.stringify(snapshot)===JSON.stringify([S.r.wood,S.r.stone,S.buildings.length])}
 },plan);
 for(const [first,second] of values.cases){A.match(first,/Keep one block clear/);A.match(second,/Leave one clear block/)}
 A.equal(values.adjacent,'');A.equal(values.paving,'');A.equal(values.guard,false);A.equal(values.same,true);A.deepEqual(o.errors,[]);
});

for(const phone of [false,true])test('trusted '+(phone?'touch':'desktop click')+' blueprint cannot commit across a front door',{timeout:45000},async t=>{
 const o=await boot(t,real,phone?undefined:{viewport:{width:1280,height:800}}),p=o.page,plan=await fixtureSite(p);
 const act=l=>phone?l.tap():l.click();
 await act(p.locator('#mobileNav [data-mobile-tab="build"]'));
 await act(p.locator('#tiles [onclick="choose(\'house\')"]'));
 const before=await p.evaluate(({front,phone})=>{
  hover={...front,rawX:front.x,rawZ:front.z};rotation=0;placementCache.key='';overlayKey='';
  if(!phone){target=[front.x,ground(front.x,front.z),front.z];distance=19;}
  updatePlacementControls();return phone?touchPlacementCheck().err:canBuild(mode,front.x,front.z,null,null,rotation)
 },{...plan,phone});
 A.match(before,/Keep one block clear/);
 if(phone){
  const button=p.locator('#touchBuildConfirm');A.equal(await button.isDisabled(),true);
  const box=await button.boundingBox();await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
 }else{
  await p.keyboard.press('r');await p.keyboard.press('r');await p.keyboard.press('r');await p.keyboard.press('r');
  A.equal(await p.evaluate(()=>rotation),0);
  const hit=await p.evaluate(()=>{
   const r=canvas.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   return {x,y,screen:document.elementFromPoint(x,y)?.id,at:placementPoint(mode,rayGround(x,y))}
  });
  A.equal(hit.screen,'view');A.deepEqual(hit.at,plan.front);await p.mouse.click(hit.x,hit.y);
  A.match(await p.locator('#toast').innerText(),/Keep one block clear/);
 }
 A.deepEqual(await p.evaluate(()=>({wood:S.r.wood,stone:S.r.stone,count:S.buildings.length})),plan.before);
 A.deepEqual(o.errors,[]);
});

test('older side-by-side and blocked frontage still load without relocating houses or spending stock',{timeout:45000},async t=>{
 const homes=[{id:991,type:'house',x:3.5,z:1.5,hp:100,progress:1,realm:'Overworld',rotation:0,level:1},{id:992,type:'house',x:3.5,z:5.5,hp:100,progress:1,realm:'Overworld',rotation:2,level:1}];
 const o=await boot(t,{...real,buildings:[...real.buildings,...homes]});
 const actual=await o.page.evaluate(()=>S.buildings.filter(b=>b.id>=991).map(b=>[b.id,b.x,b.z,b.rotation]));
 A.deepEqual(actual,homes.map(b=>[b.id,b.x,b.z,b.rotation]));A.deepEqual(o.errors,[]);
});

test('rotation cannot face a wall and moving ignores its own old footprint while preserving entrance access',{timeout:45000},async t=>{
 const o=await boot(t,real,{viewport:{width:1280,height:800}}),p=o.page,plan=await fixtureSite(p);
 const result=await p.evaluate(({side})=>{
  const b=S.buildings[0],wall={id:996,type:'wall',hp:100,progress:1,realm:R(),...entranceRoadTiles({...b,rotation:1})[0]};S.buildings.push(wall);navRevision++;
  const old=b.rotation,ret=window.rotateBuilding(b.id),blockedToast=$('toast').textContent;
  const rejected=[ret,b.rotation,blockedToast];
  S.buildings.pop();navRevision++;
  const rotated=window.rotateBuilding(b.id),move=canBuild(b.type,side.x,side.z,b,null,0);
  return {old,rejected,rotated,move}
 },plan);
 A.equal(result.old,0);A.equal(result.rejected[0],false);A.equal(result.rejected[1],0);
 A.match(result.rejected[2],/Leave one clear block/);A.equal(result.rotated,1);A.equal(result.move,'');A.deepEqual(o.errors,[]);
});
