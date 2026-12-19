'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {versionFrom}=require('../scripts/version.cjs');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let app,origin,browser,version;
before(async()=>{
 version=versionFrom(await fs.readFile(path.join(root,'index.html'),'utf8'));
 app=http.createServer(async (q,r)=>{
   const name=new URL(q.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
   if(q.method!=='GET'||!/^[a-z][a-z0-9-]*[.](html|css|js|svg|webp)$/i.test(name)){r.writeHead(404).end();return}
   try{const data=await fs.readFile(path.join(root,name));r.writeHead(200,{'Content-Type':types[name.split('.').pop()]});r.end(data)}
   catch(_){r.writeHead(404).end()}
 });
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+app.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
});
after(async()=>{await browser?.close();if(app)await new Promise(resolve=>app.close(resolve));});

for(const [width,height,touch] of [[520,350,false],[390,350,true],[844,390,true]])test(width+'×'+height+' compact quest preserves action, journal, optional offer and resize preferences',{timeout:25000},async t=>{
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const act=el=>touch?el.tap({timeout:3000}):el.click({timeout:3000});
 await p.goto(origin+'/?cpu=1&offline=1');await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.locator('#beginGuided').press('Enter');await p.locator('#modal.show').waitFor({state:'hidden'});
 await p.evaluate(()=>{speed=0;localStorage.setItem(KEY+'-quest-compact','0');saveGame(true)});
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 const track=p.locator('#questGuide'),summary=track.locator('.quest-short-summary');
 await summary.waitFor({state:'visible',timeout:3000});
 await p.waitForFunction(()=>[...document.querySelectorAll('.quest-short-summary button')].every(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),null,{timeout:4000});
 const sizes=await summary.locator('button').evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {w:r.width,h:r.height,in:r.left>=0&&r.right<=innerWidth,over:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML?.slice(0,180),hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}));
 assert.ok(sizes.length===3&&sizes.every(q=>q.h>=44&&q.in&&q.hit),JSON.stringify(sizes));
 const compact=await track.boundingBox();assert.ok(compact.height<=64,JSON.stringify(compact));
 assert.equal(await p.locator('#tutorialHint').isVisible(),false);
 await act(summary.getByRole('button',{name:'Expand current quest'}));
 await p.waitForFunction(()=>!$('questGuide').classList.contains('quest-collapsed'));
 await p.setViewportSize({width:touch?390:1280,height:touch?844:800});
 await p.waitForFunction(()=>!$('questGuide').classList.contains('quest-short')&&!$('questGuide').classList.contains('quest-collapsed'));
 await p.setViewportSize({width,height});await summary.waitFor({state:'visible',timeout:3000});
 await act(summary.getByRole('button',{name:'Open quest journal'}));await p.locator('#modal.show').waitFor();
 await p.keyboard.press('Escape');await summary.waitFor({state:'visible',timeout:3000});
 await p.evaluate(()=>{markVillagePractice('storageOffered');renderGoals()});
 const optional=track.locator('[data-storage-quest]');await act(optional);
 assert.match(await p.locator('#modal.show h1').innerText(),/Build Storage|Storage/);
 await p.keyboard.press('Escape');await optional.waitFor({state:'hidden',timeout:3000});
 await act(summary.locator('.quest-go'));
 await p.waitForFunction(()=>selected?.kind==='worker'&&selected.guideFirstJob,null,{timeout:3500});
 assert.equal(await p.evaluate(()=>localStorage.getItem(KEY+'-quest-compact')),'0');
 assert.deepEqual(errors,[]);
});
