'use strict';
const A=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright'),fs=require('node:fs'),P=require('node:path'),http=require('node:http');
test('three-wide bridge and mixed paths retain crossing and grade in both directions',async()=>{
 const base=P.join(__dirname,'..'), old=process.env.BLOCKSHIRE_BASELINE, out=process.env.PEN_SHOTS;
 const srv=http.createServer((req,res)=>{const m=/^\/(new|old)\/([\w.-]*)$/.exec(new URL(req.url,'http://localhost').pathname);const f=m?.[2]||'index.html';const root=m?.[1]==='new'?base:old;const t={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'}[P.extname(f)];if(!m||!root||!t||!fs.existsSync(P.join(root,f)))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':t});fs.createReadStream(P.join(root,f)).pipe(res)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+srv.address().port;
 let br;try{
 br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
 for(const touch of [false,true])for(const v of old?['old','new']:['new']){
  const c=await br.newContext({viewport:touch?{width:390,height:844}:{width:1200,height:780},isMobile:touch,hasTouch:touch});
  await c.route('**/*',r=>r.request().url().startsWith(root+'/')?r.continue():r.abort());const page=await c.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto(root+'/'+v+'/?cpu=1&offline=1');await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
  const stats=await page.evaluate(()=>{
   speed=0;S.time=14;S.autoSkipNight=false;S.events=[];
   const cx=-4,ids=[cx-1,cx,cx+1],wetCells=[];
   for(let z=-35;z<=35;z++)for(const x of ids)if(wet(x,z))wetCells.push({x,z});
   const lo=Math.min(...wetCells.map(q=>q.z))-1,hi=Math.max(...wetCells.map(q=>q.z))+1;
   S.roads=[];S.terrainEdits??={};
   const r=(type,x,z,material)=>({type,x,z,realm:'Overworld',...(material&&{material})});
   for(const x of ids)for(let z=lo;z<=hi;z++)S.roads.push(r('bridge',x,z,'bridge'));
   for(let i=1;i<=4;i++)for(const x of ids)S.roads.push(r(i<2?'cobble':'road',x,hi+i),r(i<2?'quartz':'cobble',x,lo-i));
   for(let i=1;i<=6;i++)S.roads.push(r(i<3?'cobble':'road',cx+1+i,hi+1));
   for(let i=1;i<=3;i++)S.roads.push(r('quartz',cx+7,hi+1+i));
   for(let z=hi-2;z<=hi+4;z++)for(const x of ids)if(!wet(x,z))S.terrainEdits['Overworld:'+x+','+z]=.5;
   navRevision++;buildingMeshCache.clear();
   const p=bridgeProfile(cx,Math.round((lo+hi)/2)),z=Math.round((lo+hi)/2);
   if(typeof roadDoorstep==='function'){
    for(let rot=0;rot<4;rot++){
     const dx=Math.round(Math.sin(rot*Math.PI/2)),dz=Math.round(Math.cos(rot*Math.PI/2));
     const b={id:9900+rot,type:'house',x:16,z:-16,realm:'Overworld',rotation:rot,hp:100,progress:1};
     const cell=entranceRoadTiles(b)[0],road=r('road',cell.x,cell.z);
     if(wet(cell.x,cell.z))throw Error('Wet doorstep test fixture');
     S.buildings.push(b);S.roads.push(road);navRevision++;
     const beforeDoor=JSON.stringify([b,road]),terrain=ground(cell.x,cell.z);
     const g=batches(()=>roadDoorstep(road,terrain)),edge=dx?b.x+dx*specs.house.size/2:b.z+dz*specs.house.size/2;
     if(!Array.from(g).some((q,i)=>i%9===(dx?0:2)&&Math.abs(q-edge)<1e-5))throw Error('Door apron leaves a gap at rotation '+rot);
     const out={x:cell.x+dx,z:cell.z+dz},entry=buildingEntrance(b);
     if(!segmentClear(out.x,out.z,entry.x,entry.z))throw Error('Doorway route failed at rotation '+rot);
     if(beforeDoor!==JSON.stringify([b,road]))throw Error('Render changed save records');
     S.buildings.pop();S.roads.pop();navRevision++;
    }
   }
   const before=JSON.stringify(S.roads),originTerrain=JSON.stringify(S.terrainEdits),L=lo-1,H=hi+1;
   const cross=ids.map(x=>[segmentClear(x,L,x,H),segmentClear(x,H,x,L)]);
   const grades=ids.map(x=>Array.from({length:(hi-lo)*4+1},(_,i)=>bridgeDeckHeight(x,lo+i*.25)));
   const flat=S.roads.filter(r0=>ROAD_TYPES.has(r0.type)),bridges=S.roads.filter(r0=>isBridge(r0.type));
   const flatGeometry=()=>batches(()=>flat.forEach(roadSurface));const bridgeGeometry=()=>batches(()=>bridges.forEach(bridgeSurface));
   const a=flatGeometry(),b=bridgeGeometry();const det=flatGeometry().every((v,i)=>v===a[i])&&bridgeGeometry().every((v,i)=>v===b[i]);
   const changed=(typeof roadLanding==='function');
   if(changed){
    // Match the exact tile edge on both sides of a connected cobble / dirt / quartz group.
    const R=flat.find(t=>t.x===cx&&t.z===hi+1),m=batches(()=>roadLanding(R,ground(R.x,R.z)));
    const any=(axis,target)=>{for(let i=axis;i<m.length;i+=9)if(Math.abs(m[i]-target)<1e-6)return true;return false};
    if(!any(0,cx-.5)||!any(0,cx+.5)||!any(2,hi+.5))throw Error('Joined lane no longer reaches its neighbour');
   }
   const interior=batches(()=>bridgeDecorations(r('bridge',cx,z,'bridge'),p)).length;
   const exterior=batches(()=>bridgeDecorations(r('bridge',cx+1,z,'bridge'),p)).length;
   const wetStill=wet(cx,z),alias=bridgeAt(cx,z);
   // Remove a completed tile via the same road collection that the removal UI updates; no phantom interior crossings.
   const record=S.roads.find(a=>a.x===cx&&a.z===z);S.roads=S.roads.filter(a=>a!==record);navRevision++;
   const denied=!walkable(cx,z)&&!bridgeAt(cx,z);S.roads.push(record);navRevision++;
   for(const w of S.workers){w.x=10;w.z=10;}
   target=[cx,.5,(L+H)*.5];distance=18;az=.38;el=.63;
   renderer.update('terrain',terrainGeometry());renderer.update('water',waterGeometry());renderer.update('objects',worldObjects());updateScenery(renderer,true);renderer.render(.5);
   return {changed,cross,grades,lo,hi,denied,wetStill,alias:!!alias,interior,exterior,det,roadVerts:a.length/9,bridgeVerts:b.length/9,same:JSON.stringify(JSON.parse(before).sort((a,b)=>a.x-b.x||a.z-b.z))===JSON.stringify(S.roads.slice().sort((a,b)=>a.x-b.x||a.z-b.z))&&originTerrain===JSON.stringify(S.terrainEdits)};
  });
  A.deepEqual(errors,[]);A.equal(stats.same,true);A.equal(stats.det,true);A.equal(stats.alias,true);A.equal(stats.wetStill,true);A.equal(stats.denied,true);A.equal(stats.interior,0);A.ok(stats.exterior>0);A.ok(stats.cross.flat().every(Boolean),JSON.stringify(stats.cross));A.ok(Math.max(...stats.grades[0])-Math.min(...stats.grades[0])>=.45);A.ok(stats.grades[0].every((h,i)=>h===stats.grades[1][i]&&h===stats.grades[2][i]));
  const cameras=touch?['normal']:['normal','bank-north','bank-south'];
  for(const camera of cameras){
   if(camera!=='normal')await page.evaluate(({camera,lo,hi})=>{
    if(!player)playerStart();if(!player.firstPerson)playerToggleView();
    const pos=camera==='bank-north'?lo-1:hi+1,x=-4;
    Object.assign(player,{x,z:pos,y:guardGround(x,pos),firstPerson:true});
    az=camera==='bank-north'?Math.PI:0;el=.16;playerViewTarget();renderer.render(performance.now()/1000);
   },{camera,lo:stats.lo,hi:stats.hi});
   if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:P.join(out,(touch?'phone':'desktop')+'-'+v+'-'+camera+'.png')})}
  }
  const walked=await page.evaluate(({lo,hi})=>{
   if(!player)playerStart();if(!player.firstPerson)playerToggleView();
   const cases=[[lo-1,hi+.88,1,Math.PI],[hi+1,lo-.88,-1,0]];
   return cases.map(([origin,goal,dir,yaw])=>{
    Object.assign(player,{x:-4,z:origin,y:guardGround(-4,origin),vy:0,firstPerson:true});az=yaw;el=.16;playerViewTarget();playerKeys.add('w');
    let min=Infinity,max=-Infinity;
    for(let i=0;i<145&&dir*(goal-player.z)>0;i++){playerTick(.035);min=Math.min(min,player.y);max=Math.max(max,player.y);}
    playerKeys.delete('w');return {crossed:dir*(goal-player.z)<=0,min,max,z:player.z};
   });
  },{lo:stats.lo,hi:stats.hi});
  A.ok(walked.every(x=>x.crossed),JSON.stringify(walked));
  console.log(JSON.stringify({v,touch,...stats,walked}));await c.close();
 }
 }finally{await br?.close(); await new Promise(r=>srv.close(r))}
});
