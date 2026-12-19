'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'), files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg|mp3)$/.test(n)));
const mime={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',webp:'image/webp',mp3:'audio/mpeg'};

test('Road corners use matched edge meshes at joins and no overlapping door apron on desktop or touch',{timeout:65000},async t=>{
 const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(file))return res.writeHead(404).end();
  res.setHeader('Content-Type',mime[file.split('.').at(-1)]);
  fs.createReadStream(path.join(root,file)).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking']});t.after(()=>browser.close());
 for(const mobile of [false,true]){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1200,height:780},isMobile:mobile,hasTouch:mobile});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  await page.goto(base+'/?cpu=1&offline=1');await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
  const result=await page.evaluate(()=>{
   speed=0;S.time=11;S.events=[];S.roads=[];S.terrainEdits??={};S.cleared??={};
   S.progression.tutorialDismissed=true;for(const n of baseNodes(R()))if(n.x>=14&&n.x<=26&&n.z>=-13&&n.z<=1)S.cleared[n.id]=true;
   const rr=(type,x,z)=>({realm:R(),type,x,z});
   const pieces=[rr('cobble',19,-6),rr('cobble',20,-6),rr('cobble',20,-5),rr('quartz',19,-4),rr('road',20,-4),rr('quartz',20,-3)];
   S.roads.push(...pieces);S.buildings=[];
   for(let x=15;x<=24;x++)for(let z=-10;z<=-2;z++)S.terrainEdits[R()+':'+x+','+z]=0;
   navRevision++;
   const flat=point=>roadPavingShape(point,ground(point.x,point.z)).bands;
   const hit=(bands,x,z)=>bands.some(([a,A,b,B])=>x>a&&x<A&&z>b&&z<B);
   // Match the cross-section immediately to either side of the elbow's join.
   const az=flat(pieces[0]),bz=flat(pieces[1]),cz=flat(pieces[2]);
   const coords=[-.481,-.422,-.35,-.12,.16,.35,.422,.481];
   const east=coords.map(z=>[hit(az,.499,z),hit(bz,-.499,z)]);
   const south=coords.map(x=>[hit(bz,x,.499),hit(cz,x,-.499)]);
   const openDiagonal=!hit(bz,-.47,.47);
   // A genuine square pave group fills the shared intersections with no pinhole.
   S.roads.push(rr('quartz',19,-5));navRevision++;
   const filled=[[0,.472,.472],[1,-.472,.472],[2,-.472,-.472]].every(([i,x,z])=>hit(flat(pieces[i]),x,z))&&hit(flat(S.roads.at(-1)),.472,-.472);
   const home={id:670,type:'house',x:23,z:-8,rotation:3,realm:R(),hp:100,progress:1};
   const parking=entranceRoadTiles(home)[0];const doorstep=rr('cobble',parking.x,parking.z);
   S.buildings.push(home);S.roads.push(doorstep);navRevision++;
   const roadMesh=batches(()=>roadLanding(doorstep,0)),apron=batches(()=>roadDoorstep(doorstep,0));
   const topBounds=(mesh,axis)=>{
    const out=[];for(let i=0;i<mesh.length;i+=9)if(mesh[i+4]===1)out.push(mesh[i+axis]);return [Math.min(...out),Math.max(...out)];
   };
   const roadBounds=topBounds(roadMesh,0),doorBounds=topBounds(apron,0);
   const apronTouches=Math.abs(roadBounds[1]-doorBounds[0])<.00001&&Math.abs(doorBounds[1]-(home.x-structureSize(home)/2))<.00001;
   const before=JSON.stringify([S.roads,S.buildings,S.terrainEdits]);
   const mesh=worldObjects();target=[20,0,-5];distance=12;el=.97;
   renderer.update('terrain',terrainGeometry());renderer.update('water',waterGeometry());renderer.update('objects',mesh);updateScenery(renderer,true);renderer.render(.5);
   return {east,south,openDiagonal,filled,apronTouches,geometry:mesh.length,painted:document.querySelector('#view').toDataURL().length,stable:before===JSON.stringify([S.roads,S.buildings,S.terrainEdits])};
  });
  assert.ok(result.east.every(([x,y])=>x===y));assert.ok(result.south.every(([x,y])=>x===y));
  assert.ok(result.east.some(([x])=>x)&&result.south.some(([x])=>x));assert.equal(result.openDiagonal,true);assert.equal(result.filled,true);
  assert.equal(result.apronTouches,true,JSON.stringify(result));assert.ok(result.geometry>2000&&result.painted>1000);
  assert.equal(result.stable,true);assert.deepEqual(errors,[]);
  if(process.env.PATH_CORNER_SHOTS)await page.screenshot({path:path.join(process.env.PATH_CORNER_SHOTS,mobile?'corner-phone.png':'corner-desktop.png')});
  await ctx.close();
 }
});
