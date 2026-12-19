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

for(const [label,width,height,touch] of [['desktop',1280,800,false],['phone portrait',320,568,true],['phone landscape',568,320,true]])test(label+' Quests stays reachable and toggles only display',async t=>{
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));const act=e=>touch?e.tap():e.click();
 await p.goto(origin+'/?cpu=1&offline=1');await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.locator('#beginGuided').press('Enter');await p.locator('#modal.show').waitFor({state:'hidden'});
 await p.evaluate(()=>{speed=0});
 const track=p.locator('#questGuide'),button=p.getByRole('button',{name:'Quests',exact:true}).filter({visible:true}),people=p.locator('#mobileNav [data-mobile-tab=people]');
 const digest=()=>p.evaluate(()=>JSON.stringify({g:S.progression.goals,c:S.progression.chapter,b:S.buildings.length,active:activeQuest()?.id}));
 const before=await digest();
 await track.waitFor({state:'visible'});await p.waitForFunction(()=>$('questTrackerToggle').getAttribute('aria-pressed')==='true');
 await act(people);
 if(touch)await track.waitFor({state:'hidden'});else{
  await track.waitFor({state:'visible'});
  const clear=await p.evaluate(()=>{const a=$('questGuide').getBoundingClientRect(),b=$('left').getBoundingClientRect();return {clear:a.x>=b.right||a.right<=b.left||a.bottom<=b.top||a.top>=b.bottom,a:a.toJSON(),b:b.toJSON()}});
  assert.equal(clear.clear,true,JSON.stringify(clear));
 }
 const target=await p.locator('#questTrackerToggle').evaluate(e=>{const r=e.getBoundingClientRect();return {hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),w:r.width,h:r.height}});
 assert.ok(target.hit&&target.w>=44&&target.h>=44,JSON.stringify(target));
 await act(button);
 if(!touch){await track.waitFor({state:'hidden'});await act(button);}
 await track.waitFor({state:'visible'});
 await p.waitForFunction(()=>$('questTrackerToggle').getAttribute('aria-pressed')==='true');
 await act(button);await track.waitFor({state:'hidden'});
 assert.equal(await digest(),before);
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});await track.waitFor({state:'hidden'});
 await act(button);await track.waitFor({state:'visible'});assert.equal(await digest(),before);
 assert.deepEqual(errors,[]);
});
