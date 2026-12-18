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
 const ctx=await browser.newContext({viewport:mobile?{width:320,height:568}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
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

for(const mobile of [false,true])test((mobile?'phone':'desktop')+' Seller through People and wheat reserve through Trade',async t=>{
 const {p,errors}=await launch(t,mobile);const act=e=>mobile?e.tap():e.click();p.setDefaultTimeout(8000);
 await p.evaluate(()=>{
  S.buildings.push({id:901,type:'market',x:4,z:4,realm:'Overworld',level:1,progress:1,hp:100});
  S.progression.goals.cottage=true;S.progression.tutorialDismissed=true;S.trader=null;renderUI();
 });
 await act(p.locator('#mobileNav [data-mobile-tab=people]'));
 await act(p.locator('#people .people-profession').first());
 const more=p.locator('#selection summary').filter({hasText:'More professions'}).first();
 if(!mobile&&await more.isVisible())await act(more);
 await act(p.locator('#inspectorJob [data-profession="Market Seller"],.profession-more [data-profession="Market Seller"]').first());
 if(mobile)await act(p.getByRole('button',{name:'Details',exact:true}));
 assert.match(await p.locator('.resident-title').innerText(),/Market Seller/);
 const none=await p.evaluate(()=>{const w=S.workers[0],start=S.r.gold;storageTradeWorker(w,0);renderUI();return [workerStatus(w),S.r.gold-start]});
 assert.deepEqual(none,['Waiting for a visiting trader',0]);
 await act(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
 await act(p.locator('#managementDock [onclick="openTrader()"]'));
 assert.equal(await p.locator('.trade-tabs').count(),0);
 await act(p.getByRole('button',{name:'Close',exact:true}).last());
 const stock=await p.evaluate(()=>{S.trader={id:612,phase:'trading',realm:'Overworld',x:0,z:2};S.r.grain=wheatReserve();renderUI();return {grain:S.r.grain,gold:S.r.gold}});
 await act(p.locator('#mobileNav [data-mobile-tab=kingdom]'));
 await act(p.locator('#managementDock [onclick="openTrader()"]'));
 const wheat=p.locator('#dialog .row.line').filter({hasText:'Sell 6 wheat'});
 await wheat.waitFor();
 assert.equal(await wheat.getByRole('button',{name:'Sell',exact:true}).isDisabled(),true);
 const reserveVisible=/reserve|keeps|bakery|mill/i.test(await wheat.innerText());
 t.diagnostic('Disabled wheat row: '+JSON.stringify(await wheat.innerText()));
 t.diagnostic('Reserve explanation visible: '+reserveVisible);
 assert.equal(reserveVisible,true);
 assert.match(await wheat.innerText(),new RegExp('Keeps '+stock.grain+' wheat for the mill and bakery · 0 spare'));
 await act(p.locator('.trade-tabs').getByRole('button',{name:'Buy',exact:true}));
 assert.doesNotMatch(await p.locator('#dialog .window-body').count()?await p.locator('#dialog .window-body').innerText():await p.locator('#dialog').innerText(),/buy .*wheat/i);
 assert.deepEqual(await p.evaluate(()=>({grain:S.r.grain,gold:S.r.gold})),stock);
 assert.deepEqual(errors,[]);
});
