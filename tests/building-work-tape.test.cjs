'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','cottage-models.webp','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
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
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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
 return {p,errors,mobile}
}


const shot=process.env.BLOCKSHIRE_TAPE_EVIDENCE;
for(const mobile of [false,true])test('cottage queue draws bright tape independent of selection on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 await p.evaluate(()=>{
  S.time=12;S.progression.goals.resources=true;S.r.wood=45;S.r.stone=35;
  Object.assign(S.workers[0],{x:0,z:3});window.gameHUD?.hidePanels();home();distance=14;changeTab('Village');window.gameHUD?.open('build');renderUI();
 });
 await p.locator('#buildDock [onclick="choose(\'house\')"]:visible').first().click();
 if(await p.locator('.cottage-choice:visible').count())await p.locator('.cottage-choice:visible').first().click();
 if(mobile)await p.evaluate(()=>{distance=Math.max(distance,24);overlayKey='';renderTouchPlacement()});
 const point=await p.evaluate(mobile=>{
  const r=canvas.getBoundingClientRect(),a=[];
  for(let Y=140;Y<r.height-100;Y+=12)for(let X=16;X<r.width-16;X+=12){
   if(document.elementFromPoint(X,Y)?.id!=='view')continue;
   const e=rayGround(X,Y),at=e&&placementPoint('house',e);
   if(at&&!canBuild('house',at.x,at.z)&&(!mobile||placementVisible(at)&&!pickTouchGhost({clientX:X,clientY:Y})))a.push({X,Y,x:at.x,z:at.z,d:Math.hypot(at.x,at.z)});
  }return a.sort((a,b)=>a.d-b.d)[0];
 },mobile);
 assert.ok(point,'a legal visible footprint is available');
 if(mobile){const cdp=await p.context().newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.X,y:point.Y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.locator('#touchBuildConfirm').tap({timeout:9000})}
 else await p.mouse.click(point.X,point.Y);
 const state=await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.type==='house');if(!b)throw Error('UI did not queue cottage: '+$('toast').innerText);
  b.progress=.20;target=[b.x,.3,b.z];az=.6;el=.76;distance=10;objectsDirty=true;window.gameHUD?.hidePanels();selected=null;renderSelection(true);
  const stripe=g=>{let yellow=0,dark=0;for(let i=6;i<g.length;i+=9){
   if(Math.abs(g[i]-242/255)<1e-6&&Math.abs(g[i+1]-198/255)<1e-6)yellow++;
   if(Math.abs(g[i]-40/255)<1e-6&&Math.abs(g[i+2]-36/255)<1e-6)dark++;
  }return [yellow,dark]};
  const capture=()=>stripe(batches(()=>modelBuilding(b)));
  const stacked=[capture()];b.progress=.82;stacked.push(capture());b.progress=1;stacked.push(capture());b.progress=.20;
  const gate=batches(()=>constructionTape({type:'house',x:0,z:0}));
  let crossing=0;for(let i=0;i<gate.length;i+=9)if(Math.abs(gate[i])<.6&&gate[i+2]>1.97&&gate[i+1]>.45&&gate[i+1]<.64)crossing++;
  saveGame(true);return {id:b.id,stacked,crossing};
 });
 assert.ok(state.stacked[0].every(n=>n>50));assert.deepEqual(state.stacked[0],state.stacked[1]);assert.deepEqual(state.stacked[2],[0,0]);assert.equal(state.crossing,0);
 if(shot){await fs.mkdir(shot,{recursive:true});await p.waitForTimeout(300);await p.screenshot({path:path.join(shot,mobile?'phone-off.png':'desktop-off.png')});}
 await p.evaluate(id=>{selected={kind:'building',id};revealInspector();renderSelection(true)},state.id);
 if(shot){await p.waitForTimeout(250);await p.screenshot({path:path.join(shot,mobile?'phone-on.png':'desktop-on.png')});}
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!!renderer);
 assert.ok(await p.evaluate(id=>{const b=S.buildings.find(b=>b.id===id);return b&&b.progress<1&&batches(()=>constructionTape(b)).length>0},state.id));
 assert.deepEqual(errors,[]);
});
