'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
test('wild harvesting respects owned settlement edges and completes previously legitimate deliveries',async()=>{
 const root=path.join(__dirname,'..'),shots=process.env.WEATHER_SHOTS;
 const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',f=path.join(root,name);
  if(!/^[\w.-]+$/.test(name)||!types[path.extname(f)]||!fs.existsSync(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':types[path.extname(f)]});fs.createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
  for(const phone of [false,true]){
   const c=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:780},isMobile:phone,hasTouch:phone});
   await c.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());const page=await c.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto(url+'/?cpu=1&offline=1');
   await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
   const result=await page.evaluate(async()=>{
    speed=0;S.time=14;S.autoSkipNight=false;
    const state=workers()[0],p=(x,z,type='wood')=>({x,z,type,id:R()+':'+x+','+z});
    const starter=wildHarvestRange(state),edge=[starter(p(18,0)),starter(p(18.01,0)),starter(p(14,16)),starter(p(14.02,16)),starter(p(7.9,-7.9))];
    const kinds=['wood','stone','food'];
    const bootKinds=kinds.map(k=>makeNodes(R()).filter(n=>n.type===k&&validNode(n,false,starter)).length);
    const canStart=kinds.map(k=>makeNodes(R()).filter(n=>n.type===k&&validNode(n,false,starter)).sort((a,b)=>dist2(state,a)-dist2(state,b)).slice(0,15).some(n=>gatheringApproaches(state,n).some(q=>offlinePath(state,q))));
    const manual=p(8,-4,'food'),overlapManual=resourceOverlapsOwned(manual)&&validNode(manual,true);
    const extra=S.owned.Overworld.slice();S.owned.Overworld=['0,0','1,0','2,0'];
    const b={type:'outpost',id:996,x:25,z:0,realm:'Overworld',hp:100,progress:1};S.buildings.push(b);navRevision++;
    const home={type:'house',id:997,x:25,z:-4,realm:'Overworld',hp:100,progress:1};S.buildings.push(home);state.homeId=997;
    const local=wildHarvestRange(state),outpost=[local(p(27,0)),local(p(1,0)),local(p(34,11)),local(p(48,11)),local(p(51,11))];
    S.buildings=S.buildings.filter(x=>x.id!==996&&x.id!==997);delete state.homeId;S.owned.Overworld=extra;navRevision++;
    const outside=makeNodes(R()).find(n=>n.type==='wood'&&!starter(n)&&validNode(n));
    if(!outside)throw Error('No far timber fixture');
    state.role='Woodcutter';state.target={...outside,approach:{x:outside.x-1,z:outside.z}};state.phase='seek';state.timer=1.9;
    workerTick(state,.03);
    const retargeted=state.target?.id!==outside.id&&!S.depleted[outside.id]&&state.timer===0;
    const storage=campChest();Object.assign(state,{x:storage.x,z:storage.z+.83,phase:'return',carry:{wood:7},target:null});
    const oldWood=S.r.wood;
    for(let i=0;i<80&&state.carry;i++){S.elapsed+=.08;workerTick(state,.08);await new Promise(r=>setTimeout(r,4))}
    const wood=makeNodes('Overworld').filter(n=>n.type==='wood'&&!own(n.x,n.z)&&!S.cleared[n.id]),[wild,legacy,intact]=wood;
    const berry=makeNodes('Overworld').find(n=>n.type==='food'&&!own(n.x,n.z)&&!S.cleared[n.id]);
    depleteNode(wild);depleteNode(berry);
    S.depleted[legacy.id]=S.elapsed+50;S.growthVersion=1;migrateGrowth();
    const forestry={cut:resourceHidden(wild)&&!S.depleted[wild.id],legacy:resourceHidden(legacy)&&!S.depleted[legacy.id],uncut:!resourceHidden(intact),berriesRegrow:S.depleted[berry.id]>S.elapsed&&!S.cleared[berry.id],noWoodCost:!specs.treefarm.cost.wood};
    return {edge,bootKinds,canStart,overlapManual,outpost,retargeted,delivered:S.r.wood-oldWood,forestry};
   });
   console.log(phone?'phone':'desktop',JSON.stringify(result));
   assert.deepEqual(result.edge,[true,false,true,false,true]);
   assert.ok(result.bootKinds.every(n=>n>0));assert.ok(result.canStart.every(Boolean));assert.equal(result.overlapManual,true);
   assert.deepEqual(result.outpost,[true,false,true,true,false]);
   assert.equal(result.retargeted,true);assert.equal(result.delivered,7);assert.deepEqual(result.forestry,{cut:true,legacy:true,uncut:true,berriesRegrow:true,noWoodCost:true});
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
