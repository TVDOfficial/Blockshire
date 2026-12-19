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
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function launch(t,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');if(!localStorage.getItem('blockshire-save-v2-graphics'))localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:30000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()}); // simulation is advanced explicitly inside the tests.
 return {p,errors,mobile}
}
function buildTile(p){return p.getByRole('button',{name:/^Cottage, \d+ wood, \d+ stone/})}
async function pickSite(p,realmX){
 return p.evaluate(realmX=>{
  let at;
  for(let z=-6.5;z<=6.5&&!at;z++)for(let x=realmX-5.5;x<=realmX+5.5&&!at;x++)if(!canBuild('house',x,z))at={x,z};
  if(!at)throw Error('No placeable cottage');
  target=[at.x,ground(at.x,at.z),at.z];distance=16;hover=at;renderUI();
  return at;
 },realmX)
}
async function placeCottage(p,mobile,a){
 if(mobile){await p.locator('#touchBuildConfirm').tap();return}
 const at=await p.evaluate(async a=>{
  await new Promise(r=>setTimeout(r,90));const b=canvas.getBoundingClientRect(),xy=projectionOverlay(b.width,b.height)([a.x,ground(a.x,a.z),a.z]);
  for(let j=-20;j<=20;j++)for(let i=-20;i<=20;i++){
   const x=Math.round(b.left+xy[0])+i,y=Math.round(b.top+xy[1])+j,g=rayGround(x,y),q=g&&placementPoint('house',g);
   if(q?.x===a.x&&q.z===a.z&&document.elementFromPoint(x,y)===canvas)return {x,y}
  }throw Error('No real ground point');
 },a);
 await p.mouse.move(at.x,at.y);await p.mouse.click(at.x,at.y)
}
for(const mobile of [false,true])test('Cottage placement quotes and actually charges the settlement price '+(mobile?'on touch':'on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile),act=x=>mobile?x.tap():x.click();
 const quote=await p.evaluate(()=>{
  for(const q of chapterGoals)S.progression.goals[q.id]=true;
  S.progression.tutorialDismissed=true;S.progression.chapter=1;
  S.owned.Overworld=['0,0','3,0','3,-1'];S.time=10;S.r.wood=90;S.r.stone=65;
  const build=(type,x,z,progress=1)=>({id:S.seq++,type,x,z,realm:'Overworld',progress,level:1,hp:100,fire:0,rotation:0,paidCost:{wood:15,stone:4}});
  S.buildings.push(build('civic',0,0),build('outpost',48,0));
  for(let n=0;n<19;n++)S.buildings.push(build('house',-15-n%7,-10+Math.floor(n/7)*5));
  delete S.constructionPricing;constructionBook();navRevision++;target=[0,ground(0,0),0];renderUI();
  const camp20=localConstructionQuote('house',{x:0,z:0});
  kingdomState().rank=4;navRevision++;renderUI();
  return {camp20,capital:localConstructionQuote('house',{x:0,z:0}),remote:localConstructionQuote('house',{x:48,z:0})};
 });
 assert.deepEqual(quote,{camp20:{wood:15,stone:4},capital:{wood:31,stone:8},remote:{wood:15,stone:4}});
 await act(p.getByRole('button',{name:'Build',exact:true}));await buildTile(p).waitFor();
 assert.match(await buildTile(p).getAttribute('aria-label'),/31 wood, 8 stone/);
 await act(buildTile(p));
 const styles=p.getByRole('button',{name:/^Founder cottage/});if(await styles.count())await act(styles.first());
 const capitalSite=await pickSite(p,0);
 const short=await p.evaluate(a=>{pay({wood:70});renderUI();return {why:canBuild('house',a.x,a.z),wood:S.r.wood}},capitalSite);
 assert.deepEqual(short,{why:'Not enough resources',wood:20});
 if(mobile)await p.waitForFunction(()=>document.getElementById('touchBuildConfirm').disabled&&touchPlacementCheck().err==='Not enough resources');
 else await placeCottage(p,false,capitalSite);
 assert.deepEqual(await p.evaluate(a=>[S.buildings.some(b=>b.type==='house'&&b.x===a.x&&b.z===a.z),S.r.wood],capitalSite),[false,20]);
 const a=await pickSite(p,48);
 if(mobile)assert.equal(await p.evaluate(()=>touchPlacementCheck().cost.wood),15);
 await placeCottage(p,mobile,a);
 const saved=await p.evaluate(a=>{const b=S.buildings.find(b=>b.type==='house'&&b.x===a.x&&b.z===a.z);return {paid:b?.paidCost,wood:S.r.wood,stone:S.r.stone,capital:localConstructionQuote('house',{x:0,z:0}),next:localConstructionQuote('house',{x:48,z:0})}},a);
 assert.deepEqual(saved,{paid:{wood:15,stone:4},wood:5,stone:61,capital:{wood:31,stone:8},next:{wood:18,stone:5}});assert.deepEqual(errors,[]);
});

test('An older paid cottage order preserves its recorded refund after loading new local prices',async t=>{
 const {p,errors}=await launch(t,false);
 const old=await p.evaluate(()=>{
  S.progression.tutorialDismissed=true;S.progression.chapter=1;kingdomState().rank=4;
  S.r.wood=30;S.r.stone=30;
  for(let i=0;i<19;i++)S.buildings.push({id:S.seq++,type:'house',x:-15-i%7,z:-10+Math.floor(i/7)*5,realm:'Overworld',hp:100,progress:1,level:1});
  const b={id:S.seq++,type:'house',x:3.5,z:4.5,realm:'Overworld',hp:100,progress:.4,level:1,paidCost:{wood:15,stone:4}};
  S.buildings.push(b);delete S.constructionPricing;navRevision++;saveGame(true);return b.id;
 });
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 const preview=await p.evaluate(old=>{
  speed=0;closeModal();selectBuilding(old);return {recorded:S.buildings.find(b=>b.id===old).paidCost,now:localConstructionQuote('house',{x:3.5,z:4.5})};
 },old);
 assert.deepEqual(preview,{recorded:{wood:15,stone:4},now:{wood:32,stone:9}});
 const confirmation=Promise.withResolvers();
 p.once('dialog',async dialog=>{try{assert.equal(dialog.type(),'confirm');assert.match(dialog.message(),/recover unused materials/i);await dialog.accept();confirmation.resolve()}catch(e){await dialog.dismiss().catch(()=>{});confirmation.reject(e)}});
 await p.getByRole('button',{name:'Cancel construction',exact:true}).click();
 await confirmation.promise;
 assert.deepEqual(await p.evaluate(old=>[S.buildings.some(b=>b.id===old),S.r.wood,S.r.stone],old),[false,39,32]);
 assert.deepEqual(errors,[]);
});

test('Camp remains flat through a real paid repeat cottage',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{
  for(const q of chapterGoals)S.progression.goals[q.id]=true;
  S.progression.tutorialDismissed=true;kingdomState().rank=0;S.r.wood=20;S.r.stone=8;
  S.buildings.push({id:S.seq++,type:'house',realm:'Overworld',hp:100,progress:1,level:1,x:-4.5,z:-4.5});
  delete S.constructionPricing;constructionBook();navRevision++;renderUI();
 });
 await p.getByRole('button',{name:'Build',exact:true}).click();
 const tile=buildTile(p);await tile.waitFor();assert.match(await tile.getAttribute('aria-label'),/15 wood, 4 stone/);await tile.click();
 const styles=p.getByRole('button',{name:/^Founder cottage/});if(await styles.count())await styles.first().click();
 const a=await pickSite(p,0);await placeCottage(p,false,a);
 assert.deepEqual(await p.evaluate(a=>{const b=S.buildings.find(b=>b.type==='house'&&b.x===a.x&&b.z===a.z);return [b?.paidCost,S.r.wood,S.r.stone]},a),[{wood:15,stone:4},5,4]);
 assert.deepEqual(errors,[]);
});
