'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg',...['across-the-meadow','embers-in-the-hall','lanterns-by-the-river','morning-at-the-mill'].map(s=>'music/'+s+'.mp3')]);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',mp3:'audio/mpeg'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!allowed.has(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(40000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}

test('Wheat is reaped and sown inside the gate, then ripens for the next harvest', {timeout:180000},async t=>{
 const {p,errors}=await launch(t);
 const outcome=await p.evaluate(async()=>{
  speed=0;S.time=12;S.events=[];S.r.food=10;S.workers.splice(1);
  const w=S.workers[0],origin={x:w.x,z:w.z},site=[];
  for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++)if((Math.abs(x)>=5||Math.abs(z)>=5)&&footprintCells(x,z,7).every(p=>!wet(p.x,p.z)&&ground(p.x,p.z)===0))site.push({x,z});
  site.sort((a,b)=>dist2(a,origin)-dist2(b,origin));
  if(!site.length)throw Error('No new farm site for seed');
  const b={...site[0],id:S.seq++,type:'farm',realm:R(),progress:1,hp:100,level:1,rotation:0};
  S.buildings.push(b);for(const n of makeNodes(R()))if(dist2(n,b)<5)permanentlyClear(n);navRevision++;markDevelopment();setRole(w,'Farmer');syncJobs();
  if(assignedWorkplace(w)?.id!==b.id)throw Error('Farmer is not assigned to fixture');
  const facings=[];
  for(let rotation=0;rotation<4;rotation++){
   b.rotation=rotation;navRevision++;
   const aisle=buildingEntrance(b,1.05-specs.farm.size/2),entry=buildingEntrance(b,.65),a=rotation*Math.PI/2;
   const wall={x:b.x+Math.sin(a)*2.35+Math.cos(a)*1.25,z:b.z+Math.cos(a)*2.35-Math.sin(a)*1.25};
   facings.push(!walkable(wall.x,wall.z)&&walkable(aisle.x,aisle.z)&&segmentClear(entry.x,entry.z,aisle.x,aisle.z));
  }
  b.rotation=0;navRevision++;
  const rendered=[0,1,2,3].map(stage=>batches(()=>farm(b.x,b.z,4.7,4.7,'wheat',stage)));
  const art=rendered[0].length<rendered[1].length&&rendered[1].length<rendered[2].length&&rendered[2].some((value,i)=>value!==rendered[3][i]);
  let reaped=false,sown=false,steps=0;
  async function tick(){
   S.elapsed+=.1;workerTick(w,.1);steps++;
   if(steps%4===0)await new Promise(r=>setTimeout(r,6));
  }
  for(let i=0;i<280&&!w.carry;i++){
   await tick();
   if(w.waitReason==='Reaping wheat'){reaped=Math.abs(w.x-b.x)<1.5&&Math.abs(w.z-b.z)<1.6;}
   if(w.waitReason==='Sowing new wheat'){sown=Math.abs(w.x-b.x)<1.5&&Math.abs(w.z-b.z)<1.6;}
  }
  if(!w.carry)throw Error('No yield: '+JSON.stringify({w,site:b,facings,origin}));
  const harvest={...w.carry},stages=[wheatStage(b)],from=b.wheat.seededAt,to=b.wheat.readyAt;
  for(let i=0;i<280&&w.carry;i++)await tick();
  const delivered=S.r.food-10;
  for(let i=0;i<25;i++)await tick();
  const noSecond=!w.carry&&S.r.food===10+delivered;
  for(const fraction of [.35,.75,1]){S.elapsed=from+(to-from)*fraction;stages.push(wheatStage(b));}
  // Verify the persisted crop, not an in-memory art-only state.
  S.elapsed=from+(to-from)*.35;saveGame(true);
  return {id:b.id,facings,art,reaped,sown,harvest,delivered,noSecond,stages};
 });
 assert.deepEqual(outcome.facings,[true,true,true,true]);
 assert.equal(outcome.art,true);
 assert.equal(outcome.reaped,true);assert.equal(outcome.sown,true);assert.ok(outcome.harvest.food>0);
 assert.equal(outcome.delivered,outcome.harvest.food);assert.ok(outcome.noSecond);
 assert.deepEqual(outcome.stages,[0,1,2,3]);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 const persisted=await p.evaluate(id=>{
  speed=0;closeModal();
  const b=S.buildings.find(b=>b.id===id);selected={type:'building',id:b.id};
  const shell=document.createElement('div');renderSelectionContent(shell);
  return {stage:wheatStage(b),label:shell.querySelector('.wheat-stage')?.textContent};
 },outcome.id);
 assert.deepEqual(persisted,{stage:1,label:'Wheat: Sprouting'});
 assert.deepEqual(errors,[]);
});

test('An old melon plot is an irrigated mixed garden with richer food but no wheat credit', {timeout:180000},async t=>{
 const {p,errors}=await launch(t);
 const got=await p.evaluate(async()=>{
  speed=0;S.time=12;S.events=[];S.r.food=15;S.progression.chapter=1;
  const w=S.workers[0],origin={x:w.x,z:w.z},sites=[];
  for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++)if((Math.abs(x)>=5||Math.abs(z)>=5)&&footprintCells(x,z,7).every(p=>!wet(p.x,p.z)&&ground(p.x,p.z)===0))sites.push({x,z});
  const spot=sites.sort((a,b)=>dist2(a,origin)-dist2(b,origin))[0];
  const b={...spot,id:91,type:'melon',realm:'Overworld',progress:1,hp:100,level:1,rotation:0};
  S.buildings.push(b);
  for(const n of makeNodes(R()))if(dist2(n,b)<5)permanentlyClear(n);
  navRevision++;setRole(w,'Farmer');syncJobs();
  if(assignedWorkplace(w)?.id!==b.id)throw Error('Missing garden assignment');
  const cropArt=stage=>batches(()=>marketGardenModel({...b,gardenCrop:stage}));
  const matureArt=cropArt(null),seededArt=cropArt({seededAt:S.elapsed,readyAt:S.elapsed+100});
  const grainBefore=S.r.grain||0;
  let picking=false;
  for(let i=0;i<320&&(picking===false||S.r.food===15);i++){
   S.elapsed+=.1;workerTick(w,.1);
   if(w.waitReason==='Picking garden crops'&&Math.max(Math.abs(w.x-b.x),Math.abs(w.z-b.z))<2.35)picking=true;
   if(i%4===0)await new Promise(r=>setTimeout(r,5));
  }
  return {label:specs.melon.name,picking,food:S.r.food-15,grain:(S.r.grain||0)-grainBefore,regrowing:wheatStage(b)<3,tracked:farmOutputRates(b).totals,cropArt:matureArt.length>seededArt.length};
 });
 assert.deepEqual(got,{label:'Market garden',picking:true,food:9,grain:0,regrowing:true,tracked:[0,0,9],cropArt:true});
 assert.deepEqual(errors,[]);
});
