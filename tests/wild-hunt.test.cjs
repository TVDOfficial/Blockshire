'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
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
 return {p,errors,mobile}
}
const evidence=process.env.BLOCKSHIRE_EVIDENCE;
async function shot(p,name){
 if(!evidence)return;
 await fs.mkdir(evidence,{recursive:true});
 await p.screenshot({path:path.join(evidence,name+'.png')})
}

for(const mobile of [false,true])test('Explicit wild hunt awards food once and removal survives returning to the world '+(mobile?'on touch':'on desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 const state=await p.evaluate(()=>{
  const a=animalList().find(v=>!v.pen&&wildHuntYield(v));
  if(!a)return null;
  selected={kind:'animal',id:a.id};revealInspector();renderUI();
  return {id:a.id,food:S.r.food,yield:wildHuntYield(a)};
 });
 assert(state,'seed has an eligible wild animal');
 const btn=p.getByRole('button',{name:/^Hunt for food/});
 await btn.waitFor();
 assert.equal(await p.evaluate(()=>S.r.food),state.food,'selection never hunts');
 if(mobile)await btn.tap();else await btn.click();
 const out=await p.evaluate(id=>{
  const result={food:S.r.food,visible:animalList().some(a=>a.id===id)};
  selected={kind:'animal',id};result.repeat=window.huntSelectedAnimal();
  const save=JSON.parse(localStorage.getItem('blockshire-save-v2'));
  result.savedFood=save.r.food;result.savedRemoval=save.cleared[id];
  S=save;animalListMemo=null;result.reloaded=animalList().some(a=>a.id===id);
  return result;
 },state.id);
 assert.deepEqual(out,{food:state.food+state.yield,visible:false,repeat:false,savedFood:state.food+state.yield,savedRemoval:true,reloaded:false});
 assert.deepEqual(errors,[]);
});

test('Hunting never mutates full storage, herd transfers or penned/cosmetic animals',async t=>{
 const {p,errors}=await launch(t);
 const result=await p.evaluate(()=>{
  const a=animalList().find(v=>!v.pen&&wildHuntYield(v)),id=a.id;
  selected={kind:'animal',id};S.r.food+=storageFree();
  const before=S.r.food;
  const full=window.huntSelectedAnimal(),disabled=huntActionMarkup(a).includes('disabled');
  const roomUnchanged=before===S.r.food&&!S.cleared?.[id]&&animalList().some(v=>v.id===id);
  S.r.food-=5;
  const notTargets=[{...a,pen:77},{...a,juvenile:true},{...a,cosmetic:true},{...a,kind:'dolphin'}].map(wildHuntYield);
  S.workers[0].herd={animal:id}; const inHerd=window.huntSelectedAnimal();
  return {full,disabled,roomUnchanged,notTargets,inHerd,marked:!!S.cleared?.[id],food:S.r.food,before};
 });
 assert.deepEqual(result,{full:false,disabled:true,roomUnchanged:true,notTargets:[0,0,0,0],inHerd:false,marked:false,food:result.before-5,before:result.before});
 assert.deepEqual(errors,[]);
});
