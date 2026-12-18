'use strict';

const {before,after,test}=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const allowed=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css',
 'hud-layout.js','world-touch-selection.js','walk-ui.css','save-transfer.css','save-transfer-ui.js','save-preview.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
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


for(const mobile of [false,true])test('optional village projects follow the story on '+(mobile?'touch':'desktop'),async t=>{
 const {p,errors}=await launch(t,mobile);
 await p.evaluate(()=>{openObjectives()});
 await p.getByRole('button',{name:'Optional village quests',exact:true}).waitFor({state:'hidden'});
 await p.evaluate(()=>{S.r.wood=storageCapacity();window.selectTownCore();openObjectives()});
 await p.getByRole('button',{name:'Optional village quests',exact:true}).click();
 const d=p.getByRole('heading',{name:'Village projects'});
 await d.waitFor();
 assert.equal(await p.getByText('Room to spare',{exact:false}).count(),1);
 assert.equal(await p.getByText('Storage is full.',{exact:false}).count(),1);
 assert.equal(await p.getByRole('button',{name:'Open Storage blueprint'}).count(),0);
 assert.equal(await p.getByText('From river to table',{exact:false}).count(),0);
 await p.evaluate(()=>{
  S.progression.goals.cottage=true;S.r.wood=20;S.r.stone=10;openObjectives();
 });
 await p.getByRole('button',{name:'Optional village quests',exact:true}).click();
 await p.getByRole('button',{name:'Open Storage blueprint',exact:true}).click();
 assert.ok(await p.evaluate(()=>mode==='storage'));
 const stages=await p.evaluate(()=>{
  const b=(id,type,x,z,extra={})=>({id,type,x,z,realm:'Overworld',hp:100,progress:1,level:1,...extra});
  const ids=['storage','paths','fishing','grinder'];
  const read=()=>Object.fromEntries(VILLAGE_PRACTICE.map(q=>[q.id,practiceDone(q)]));
  S.buildings=[b(901,'storage',0,0),b(902,'fishdock',2,0)];
  S.roads=[0,2,4].map(x=>({x,z:3,realm:'Overworld',type:'road'}));const scattered=read();
  S.roads=[0,1,2].map(x=>({x,z:3,realm:'Overworld',type:'road'}));
  depositCargo({carry:{food:6},role:'Farmer'},S.buildings[0]);const farm=read();
  depositCargo({carry:{food:6},role:'Fisher',fishCargo:1},S.buildings[0]);
  S.buildings.push(b(903,'grinder',4,3),b(904,'lever',5,3,{on:false}));tickGrinders(25);
  const off=read();S.buildings.at(-1).on=true;tickGrinders(25);const on=read();
  openVillagePractice();saveGame(true);
  return {scattered,farm,off,on,story:S.progression.goals,stored:JSON.parse(localStorage.getItem(KEY)).progression.journal};
 });
 assert.equal(stages.scattered.paths,false);assert.equal(stages.farm.paths,true);
 assert.equal(stages.farm.fishing,false);assert.equal(stages.off.fishing,true);
 assert.equal(stages.off.grinder,false);assert.equal(stages.on.grinder,true);
 assert.deepEqual(Object.values(stages.on),[true,true,true,true]);
 assert.equal(stages.stored.villagePractice_paths,true);assert.equal(stages.stored.villagePractice_grinder,true);
 assert.equal(stages.story.defence,undefined);assert.deepEqual(errors,[]);
});
