'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {withFixtureUnlocks}=require('./fixture-unlocks.cjs');
const base=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
test('grade-aware stairs and redstone layering preserve routes and saved circuits',{timeout:90000},async t=>{
 const server=http.createServer((q,r)=>{
  const f=new URL(q.url,'http://localhost').pathname.slice(1)||'index.html',type=types[path.extname(f)];
  if(!/^[a-z0-9.-]+$/i.test(f)||!type)return r.writeHead(404).end();
  try{r.setHeader('Content-Type',type);r.end(withFixtureUnlocks(f,fs.readFileSync(path.join(base,f))))}
  catch(_){r.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 await page.goto(origin+'/?cpu=1&offline=1');
 try{await page.locator('#loading.hidden').waitFor({state:'attached',timeout:17000})}catch(e){throw Error(JSON.stringify({errors,fatal:await page.locator('#fatal').innerText(),loading:await page.locator('#loading').innerText()}),{cause:e})}
 await page.locator('#beginGuided').press('Enter');
 const stats=await page.evaluate(()=>{
  speed=0;closeModal();devOptions.unlocks=true;S.autoSkipNight=false;S.time=12;
  S.roads=[];S.buildings=[];S.events=[];S.terrainEdits={};S.owned.Overworld=['0,0','-1,0','1,0','0,-1','0,1'];worldBounds();
  for(const n of makeNodes(R()))if(n.type!=='animals')permanentlyClear(n);
  for(const k of ['wood','stone','redstone','quartz'])S.r[k]=400;
  const edit=(x,z,y)=>S.terrainEdits['Overworld:'+x+','+z]=y;
  const plank=(x,z,type='cobble')=>({x,z,type,realm:R()});
  const fmt=n=>Math.round(n*1000)/1000;
  const extent=(mesh,axis)=>{const a=Array.from(mesh).filter((q,i)=>i%9===axis);return [fmt(Math.min(...a)),fmt(Math.max(...a))]};
  const road=(x,z)=>S.roads.find(r=>r.x===x&&r.z===z);
  for(const x of [-5,5,6])for(let z=-5;z<=-2;z++){
   S.roads.push(plank(x,z));edit(x,z,z>=-3?.5:0);
  }
  navRevision++;
  const stair=road(-5,-4),pair=[road(5,-4),road(6,-4)],upper=road(5,-3);
  const mainExtent=extent(batches(()=>roadSurface(stair)),0);
  const pairExtent=extent(batches(()=>pair.forEach(roadSurface)),0);
  const hasStairs=pair.every(p=>stairDirection(p)?.dz===1);
  const joined=pair.map(p=>roadStairBounds(p,stairDirection(p)));
  const landingFilled=roadPavingShape(upper,.5).bands.some(p=>p[1]===.5&&p[2]===-.5);
  const outside=roadStepHeight(-4.53,-3.90),center=roadStepHeight(-5,-3.90);
  const groundUnchanged=ground(-5,-4)===0;
  // A real painted apron on a low mine grade used to generate a second
  // perpendicular set of ordinary road stairs underneath the authored flight.
  const mine={id:955,type:'mine',x:-4.5,z:2.5,realm:R(),rotation:0,hp:100,level:2,progress:1};
  S.buildings.push(mine);edit(-4,1,.50);edit(-6,5,.5);
  S.roads.push(plank(-6,5),plank(-5,5),plank(-4,5),plank(-5,6),plank(-4,6));navRevision++;
  const apron=mineEntranceLanes(mine);
  const approach={lanes:apron.candidates.length,stairs:apron.stairs.length,width:fmt(apron.stairs[0]?.hi-apron.stairs[0]?.lo),
   cleared:stairDirection(road(-5,5))===null,walkable:segmentClear(-4.5,6.2,apron.candidates[0]?.x,apron.candidates[0]?.z),
   surface:playerHeight(-4.5,4.58),low:playerHeight(-4.5,5.49)};
  // An obstacle pinches a shoulder briefly, but the rest should widen.
  const centers=[];for(let z=-6;z<=0;z++)centers.push(plank(7,z));
  const roadMap=new Map(centers.map(q=>[adviserRoadKey(q),q])),out=[];
  adviserWidenPath(centers,out,new Set(),roadMap,q=>q.x===8&&q.z!==-3);
  const widthPositions=out.map(q=>q.z).sort((a,b)=>a-b);
  // A completed lever keeps its identity, orientation, switch state and
  // powered outputs when a Builder finishes a road below the full circuit.
  const add=(id,type,x,z,extras={})=>{const b={id,type,x,z,realm:R(),rotation:0,hp:100,level:1,progress:1,...extras};S.buildings.push(b);return b};
  const lever=add(970,'lever',0,-6,{on:true}),wire=add(971,'redwire',1,-6,{wirePorts:5}),lamp=add(972,'redlamp',2,-6);
  navRevision++;const before=isPowered(lamp),beforeCan=canBuild('cobble',0,-6),wireCan=canBuild('cobble',1,-6);
  for(const [i,hardware] of [lever,wire].entries())finishBuilding(add(980+i,'cobble',hardware.x,hardware.z,{progress:.9}));
  const after=isPowered(lamp),mount=[lever,wire].map(b=>roadMountHeight(b)),walk=segmentClear(-1,-6,1.15,-6);
  const deviceBase=extent(batches(()=>modelBuilding(lever)),1)[0];
  selectBuilding(lever.id);
  const entries=S.buildings.map(q=>q.id);
  // Placement in the opposite order is also accepted, including a queued road.
  S.roads.push(plank(4,-6),plank(5,-6));add(987,'cobble',6,-6,{progress:0});navRevision++;
  const reverse=[canBuild('lever',4,-6),canBuild('redwire',5,-6),canBuild('repeater',6,-6)];
  const blocked=canBuild('redwire',0,-6);
  // Finish the outside rail on decking, before an open side connection.
  // Its cap creates vertices at the proper terminal, not on the walking path.
  const BX=3,cells=Array.from({length:22},(_,j)=>j+1).filter(z=>wet(BX,z));
  const lo=Math.min(...cells)-1,hi=Math.max(...cells)+1;
  for(let z=lo;z<=hi;z++)S.roads.push({...plank(BX,z,'bridge'),material:'bridge'});
  const side=[-1,1].find(d=>!wet(BX+d,hi));
  if(!side)throw Error('No dry flank for the terminal fixture');
  S.roads.push(plank(BX+side,hi));edit(BX,lo,0);edit(BX,hi,0);edit(BX+side,hi,0);navRevision++;
  const profile=bridgeProfile(BX,hi),back=batches(()=>bridgeDecorations(road(BX,hi-1),profile));
  const lastDeckTop=bridgeDeckHeight(BX,hi-1+.44);
  const terminalPost=Array.from(back).some((x,i)=>i%9===0&&Math.abs(x-(BX+side*.43-.07))<.002&&
    Math.abs(back[i+1]-lastDeckTop-.555)<.002&&Math.abs(back[i+2]-(hi-1+.44-.07))<.002);
  const bankOpen=!Array.from(batches(()=>bridgeDecorations(road(BX,hi),profile))).some((x,i)=>i%9===0&&(x-BX)*side>.27);
  saveGame(true);
  return {terminalPost,bankOpen,bridgeFixture:{BX,hi,lo,profile,side,bankDry:!wet(BX+side,hi),lastDeckTop,count:back.length},mainExtent,pairExtent,hasStairs,joined,landingFilled,outside,center,groundUnchanged,approach,widthPositions,before,beforeCan,wireCan,after,mount,deviceBase,walk,reverse,blocked,entries};
 });
 assert.equal(stats.terminalPost,true,JSON.stringify(stats.bridgeFixture));assert.equal(stats.bankOpen,true,JSON.stringify(stats.bridgeFixture));
 assert.deepEqual(stats.mainExtent,[-5.393,-4.607]);
 assert.deepEqual(stats.pairExtent,[4.607,6.393]);assert.equal(stats.hasStairs,true);
 assert.deepEqual(stats.joined,[{lo:-.393,hi:.5},{lo:-.5,hi:.393}]);
 assert.equal(stats.landingFilled,true);assert.equal(stats.outside,null);assert.ok(stats.center>.25);assert.equal(stats.groundUnchanged,true);
 assert.equal(stats.approach.lanes,3,JSON.stringify(stats.approach));assert.equal(stats.approach.stairs,1);
 assert.ok(stats.approach.width>=2&&stats.approach.surface>stats.approach.low,JSON.stringify(stats.approach));assert.equal(stats.approach.cleared,true);assert.equal(stats.approach.walkable,true);
 assert.deepEqual(stats.widthPositions,[-6,-5,-4,-2,-1,0]);
 assert.equal(stats.before,true);assert.equal(stats.beforeCan,'');assert.equal(stats.wireCan,'');assert.equal(stats.after,true);
 assert.ok(stats.mount.every(y=>Math.abs(y-.043)<.001));assert.ok(stats.deviceBase>.043);assert.equal(stats.walk,true,JSON.stringify(stats));
 assert.deepEqual(stats.reverse,['','','']);assert.equal(stats.blocked,'Space occupied');assert.ok(stats.entries.includes(970)&&stats.entries.includes(971));
 const button=page.locator('#selection').getByRole('button',{name:/Switch off/i});
 await button.click();
 assert.equal(await page.evaluate(()=>isPowered(buildings().find(b=>b.id===972))),false);
 assert.equal(await page.evaluate(()=>S.roads.filter(r=>r.z===-6&&r.x>=0&&r.x<=1).length),2);
 await page.reload();
 await page.locator('#loading.hidden').waitFor({state:'attached'});
 assert.deepEqual(await page.evaluate(()=>[S.buildings.find(b=>b.id===970).on,
    S.buildings.find(b=>b.id===971).wirePorts,S.roads.filter(r=>r.z===-6&&r.x>=0&&r.x<=1).length]),[false,5,2]);
 assert.deepEqual(errors,[]);
});
