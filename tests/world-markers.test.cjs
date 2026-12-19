'use strict';


const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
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
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile,cdp:await ctx.newCDPSession(p)}
}
async function probe(p,kind){
 await p.evaluate(kind=>{
  window.markSamples=[];
  const draw=tutorialFrame;
  tutorialFrame=function(t){
   draw(t);
   const e=kind==='actor'?$('tutorialWorldMarker'):document.querySelector('.river-narrative-marker');
   if(!e||e.hidden||!tutorialVisible(e))return;
   const anchor=kind==='actor'?(()=>{
    const a=actorOverlayBounds(S.workers[0]);
    return a?[(a.hi[0]+a.lo[0])/2,a.hi[1]+.23,(a.hi[2]+a.lo[2])/2]:null;
   })():(()=>{
    const b=riverRuin().bridgeHint;return [b.x,ground(b.x,b.z)+1,b.z];
   })();
   if(!anchor)return;
   const c=canvas.getBoundingClientRect(),xy=projectionOverlay(c.width,c.height)(anchor),m=e.getBoundingClientRect();
   if(!xy)return;
   window.markSamples.push({
    error:Math.hypot(c.left+xy[0]-(m.left+m.right)/2,c.top+xy[1]-m.bottom),
    camera:[az,el,distance,...target],
    actual:anchor,
    actor:kind==='actor'?[S.workers[0].x,S.workers[0].z]:[],
    bounds:kind==='actor'&&!!selectionBounds()
   });
  }
 },kind)
}
const samples=p=>p.evaluate(()=>window.markSamples);
const drag=async(p,button,x,y,dx,dy)=>{
 await p.mouse.move(x,y);await p.mouse.down({button});
 await p.mouse.move(x+dx,y+dy,{steps:10});await p.mouse.up({button});
};
const touch=(cdp,type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
function aligned(v){
 assert(v.length>=2,'enough visible frames');
 const max=Math.max(...v.map(s=>s.error));
 assert(max<1.1,'position error stays below 1.1 CSS pixels; actual '+max)
}
test('Desktop stationary, Follow and moving villager overlays use drawn position during pan, orbit and zoom',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  const w=S.workers[0];setRole(w,'Woodcutter');S.harvest=0;
  window.followWorker(w.id);window.gameHUD?.hidePanels();renderUI();
 });
 await p.locator('#tutorialWorldMarker').waitFor({state:'visible'});
 await probe(p,'actor');
 await p.waitForFunction(()=>window.markSamples.length>=3);
 const stationary=await samples(p);aligned(stationary);
 assert(stationary.every(s=>s.bounds));
 const start=stationary.at(-1).actual[0];
 await p.evaluate(async()=>{
  const w=S.workers[0];
  // Move the simulation point between normal (budgeted) rendered mesh samples.
  for(let i=0;i<16;i++){w.x+=.13;await new Promise(r=>requestAnimationFrame(r))}
 });
 const follow=await samples(p);aligned(follow);
 assert(follow.at(-1).actual[0]>start+.8);
 assert(follow.some(s=>Math.abs(s.actual[0]-s.actor[0])>.1),'rendered pose can trail the next simulation step');
 assert(follow.at(-1).camera[3]>stationary.at(-1).camera[3]+.5,'camera followed actual villager');
 const prev=follow.length;
 await drag(p,'right',720,410,48,20);
 await drag(p,'left',720,410,28,16);
 await p.mouse.wheel(0,120);
 await p.waitForFunction(prev=>window.markSamples.length>prev+4,prev);
 const changed=(await samples(p)).slice(prev);
 aligned(changed);
 assert(changed.some(s=>Math.abs(s.camera[0]-follow.at(-1).camera[0])>.15),'normal right drag orbited');
 assert(changed.some(s=>s.camera[2]!==follow.at(-1).camera[2]),'normal wheel zoomed');
 assert.equal(await p.evaluate(()=>followedWorkerId),null,'left pan stops Follow');
 await p.evaluate(()=>{S.workers[0].insideMineId=999;lastDynamic=0});
 await p.locator('#tutorialWorldMarker').waitFor({state:'hidden'});
 assert.deepEqual(errors,[])
});
test('Touch crossing label aligns through pan and pinch; there is no passive watchtower bubble',async t=>{
 const {p,errors,cdp}=await launch(t,true);
 await p.waitForFunction(()=>!!riverRuin());
 assert.equal(await p.locator('.river-narrative-marker').count(),0);
 await p.evaluate(()=>{kingdomState().rank=1;villageMineStory().grandfathered=true;S.buildings.push({id:811,type:'civic',realm:'Overworld',hp:100,level:1,progress:1,x:0,z:0});navRevision++;window.focusRiverRuinBank()});
 await p.getByText('Suggested crossing',{exact:true}).waitFor({state:'visible'});
 await probe(p,'crossing');await p.waitForFunction(()=>window.markSamples.length>=3);
 const initial=(await samples(p)).at(-1);
 await touch(cdp,'touchStart',[[555,205]]);
 for(let i=1;i<=5;i++)await touch(cdp,'touchMove',[[555+5*i,205+2*i]]);
 await touch(cdp,'touchEnd');
 await touch(cdp,'touchStart',[[441,205],[605,205]]);
 for(let i=1;i<=6;i++)await touch(cdp,'touchMove',[[441-i*4,205+i*2],[605+i*4,205-i*2]]);
 await touch(cdp,'touchEnd');
 await p.waitForFunction(d=>window.markSamples.some(s=>Math.abs(s.camera[2]-d)>.5),initial.camera[2]);
 const v=await samples(p);aligned(v);
 assert(v.some(s=>Math.abs(s.camera[3]-initial.camera[3])>.25),'touch pan changed live camera');
 assert.deepEqual(errors,[])
});
