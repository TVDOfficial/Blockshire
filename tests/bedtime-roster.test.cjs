'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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
for(const touch of [false,true])test((touch?'Touch':'Desktop')+' bedtime summary lists sleepers, tracks real blockers, locates residents, and excludes guards and expeditions', {timeout:90000},async t=>{
 const {p,errors}=await launch(t,touch);
 const ids=await p.evaluate(()=>{
  S.time=22;S.events=[];S.autoSkipNight=false;const base=townLocal(0,2.6),pool=[];
  S.buildings.push({id:412,type:'barracks',realm:R(),level:3,progress:1,hp:100,x:-5.5,z:-4.5});navRevision++;
  for(const [i,name] of ['Sleepy','Walking Home','Blocked Beth','Delivery Drew','Ferry Faye','No Bed Nell','Night Guard','Day Guard','Scout Sam'].entries()){
   const w=newWorker(i+20);Object.assign(w,base,{id:i+20,name,realm:R(),hp:100,role:'Idle',primaryRole:'Idle',homeId:null});pool.push(w)
  }
  const [a,b,c,d,e,f,g,h,j]=pool;
  a.sleepState='camp';b.sleepState='going';b.sleepRouteStatus='Heading to bed';c.sleepState='going';c.sleepRouteStatus='Bed and camp routes blocked · retrying';
  d.carry={wood:3};d.phase='return';e.ferryOrder={from:2,to:3};
  for(const w of [g,h])Object.assign(w,{role:'Guard',primaryRole:'Guard',workplaceId:412});
  j.regionalDuty='scout';S.workers=pool;
  renderUI();return {walking:b.id,blocked:c.id,delivery:d.id,ferry:e.id,noBed:f.id};
 });
 const open=p.locator('#sleepStatus'),click=l=>touch?l.tap():l.click();
 assert.equal(await open.textContent(),'1/6 asleep');
 const line=await p.evaluate(()=>{
  const buttons=['[data-speed="0"]','[data-speed="1"]','#autoNight'].map(sel=>document.querySelector('.time-row '+sel).getBoundingClientRect());
  const rows=buttons.map(r=>r.top+r.height/2),note=$('sleepStatus').getBoundingClientRect();
  return {variation:Math.max(...rows)-Math.min(...rows),noteBelow:note.top>=buttons[2].bottom-1,noteVisible:note.left>=0&&note.right<=innerWidth+1};
 });
 assert.ok(line.variation<=3,JSON.stringify(line));assert.equal(line.noteBelow,true);assert.equal(line.noteVisible,true);
 await click(open);
 const preview=p.locator('#bedtimeRoster');
 await p.getByRole('heading',{name:'Bedtime status',exact:true}).waitFor();
 for(const [name,why] of [
  ['Walking Home','Heading to bed'],['Blocked Beth','Bed and camp routes blocked'],['Delivery Drew','Carrying a load'],['Ferry Faye','Finishing ferry travel'],['No Bed Nell','No bed assigned']
 ])await preview.locator('.bedtime-person').filter({hasText:name}).getByText(why,{exact:false}).waitFor();
 await preview.getByRole('heading',{name:'Guards · not counted',exact:true}).waitFor();
 await preview.getByText('Scout Sam',{exact:true}).waitFor();
 const loc=preview.getByRole('button',{name:'Locate Blocked Beth',exact:true});
 await click(loc);
 assert.deepEqual(await p.evaluate(()=>({kind:selected.kind,id:selected.id})),{kind:'worker',id:ids.blocked});
 await p.evaluate(ids=>{
  window.gameHUD?.hidePanels();for(const w of S.workers)if([ids.walking,ids.blocked,ids.delivery,ids.ferry,ids.noBed].includes(w.id))w.sleepState='camp';
  renderUI()
 },ids);
 assert.equal(await open.textContent(),'6/6 asleep');
 assert.equal(await p.evaluate(()=>sleepReadiness().ready),true,'the awake off-duty guard does not block skipping');
 await click(open);
 await p.evaluate(()=>{S.events.push({id:600,realm:R(),kind:'raid',hp:20,x:1,z:4});renderClock()});
 await preview.getByText(/Cannot skip: hostiles are active/).waitFor();
 assert.equal(await p.evaluate(()=>skipNight()),false);
 await p.evaluate(()=>{S.events=[];S.buildings[0].fire=.8;renderClock()});
 await preview.getByText(/Cannot skip: a fire is burning/).waitFor();
 assert.equal(await p.evaluate(()=>skipNight()),false);
 assert.deepEqual(errors,[]);
});

test('Blocked bed attempts retry and may rest on safe owned ground without teleporting', {timeout:60000},async t=>{
 const {p,errors}=await launch(t);
 const r=await p.evaluate(()=>{
  S.time=22;S.events=[];const w=S.workers[0],p=townLocal(0,2.6);
  Object.assign(w,p);if(!own(p.x,p.z)||!walkable(p.x,p.z))throw Error('Fixture is not safe owned ground');
  const before={x:w.x,z:w.z};let attempts=0;
  const old=checkedSettlementArrival;
  checkedSettlementArrival=()=>{attempts++;return {state:'blocked'}};
  try{
   sleepTick(w,.05);const retry=w.sleepRetryAt,waiting=w.sleepRouteStatus,first=attempts;
   sleepTick(w,.05);const throttled=attempts===first;
   S.elapsed=Math.max(S.elapsed+6,retry+.04);sleepTick(w,.05);
   return {waiting,throttled,rest:w.sleepState,field:w.sleepField,stayed:w.x===before.x&&w.z===before.z,hint:workerStatus(w),ready:sleepReadiness().ready};
  }finally{checkedSettlementArrival=old}
 });
 assert.match(r.waiting,/camp route blocked · retrying/);
 assert.ok(r.throttled&&r.field&&r.stayed&&r.ready);
 assert.equal(r.rest,'camp');assert.match(r.hint,/Resting safely outdoors/);
 assert.deepEqual(errors,[]);
});
