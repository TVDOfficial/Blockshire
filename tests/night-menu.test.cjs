'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9-]+\.(?:js|html|css|svg)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,f)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

for(const [width,height,touch] of [[1280,780,false],[390,844,true],[568,320,true]])test(width+'×'+height+' clock controls follow night eligibility without steering time speed',{timeout:90000},async t=>{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,serviceWorkers:'block',deviceScaleFactor:1});
 t.after(()=>ctx.close());
 const errors=[],external=[];await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineEligible:false,offlineAt:Date.now(),time:12,events:[],autoSkipNight:false});
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(15000);
 page.setDefaultNavigationTimeout(30000);
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await page.evaluate(()=>closeModal());
 const click=x=>touch?x.tap():x.click();
 await click(page.getByRole('button',{name:'Pause',exact:true}));
 const auto=page.getByRole('button',{name:'Auto-skip night',exact:true}),skip=page.locator('#skipNight'),status=page.locator('#menuNightStatus');
 assert.equal(await auto.getAttribute('aria-pressed'),'false');
 assert.equal(await skip.isVisible(),false);
 await click(auto);assert.equal(await auto.getAttribute('aria-pressed'),'true');
 assert.equal(await page.evaluate(()=>speed),0);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await page.evaluate(()=>closeModal());
 await click(page.getByRole('button',{name:'Pause',exact:true}));
 assert.equal(await auto.getAttribute('aria-pressed'),'true');
 assert.equal(await page.evaluate(()=>S.workers[0].name),fixture.workers[0].name);
 await click(auto);assert.equal(await auto.getAttribute('aria-pressed'),'false');
 await page.evaluate(()=>{S.time=21.05;S.workers.forEach(w=>delete w.sleepState);renderUI()});
 assert.equal(await skip.isVisible(),false,'awake villagers');
 await page.locator('#sleepStatus').waitFor({state:'visible'});
 assert.match(await page.locator('#sleepStatus').innerText(),/^0\/\d+ asleep$/);

 await page.evaluate(()=>{S.workers.forEach(w=>w.sleepState='camp');S.events.push({realm:'Overworld',hp:5,maxhp:5,id:99999,x:1,z:1,kind:'mob',mobType:'zombie'});renderUI()});
 assert.equal(await skip.isVisible(),false,'hostile threat');
 assert.equal(await page.locator('#sleepStatus').textContent(),'Night skip blocked · hostiles active');
 if(touch){
   await click(page.locator('#mobileNav [data-mobile-tab=tools]'));
   await status.waitFor({state:'visible'});
   assert.equal(await status.innerText(),'Night skip blocked · hostiles active');
   assert.equal(await page.locator('#mobileClockTools [data-proxy=autoNight],#mobileClockTools [data-proxy=skipNight]').count(),0);
   await click(page.locator('.cam .drawer-header button'));
 }
 await page.evaluate(()=>{S.events=[];S.buildings[0].fire=1;renderUI()});
 assert.equal(await skip.isVisible(),false,'active fire');
 await page.evaluate(()=>{S.buildings[0].fire=0;renderUI()});
 await skip.waitFor({state:'visible'});
 assert.equal(await skip.getAttribute('aria-describedby'),'sleepStatus');
 const boxes=await page.evaluate(()=>{
   const bounds=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}},intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
   const a=bounds('#autoNight'),b=bounds('#skipNight'),v=bounds('#questGuide'),r=bounds('.top>.res');
   return {a,b,inView:[a,b].every(x=>x.x>=0&&x.y>=0&&x.x+x.w<=innerWidth&&x.y+x.h<=innerHeight),clean:![v,r].some(x=>x.w&&x.h&&(intersects(a,x)||intersects(b,x)))}
 });
 assert.equal(boxes.inView,true,JSON.stringify(boxes));assert.equal(boxes.clean,true,JSON.stringify(boxes));
 if(touch)assert.ok([boxes.a,boxes.b].every(x=>x.w>=44&&x.h>=44),JSON.stringify(boxes));
 const day=await page.evaluate(()=>S.day);
 await click(skip);
 await page.waitForFunction(day=>S.time===6&&S.day===day+1,day);
 assert.equal(await skip.isVisible(),false);
 assert.equal(await page.evaluate(()=>speed),0);
 if(!touch)assert.equal(await auto.evaluate(b=>document.activeElement===b),true);
 assert.equal(await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('blockshire-save-v2'));return s.time===6&&s.autoSkipNight===false}),true);
 // The sole patrol does not hold the town awake or lose its route when night is skipped.
 const sleepy=await page.evaluate(()=>{
   S.time=3;S.events=[];
   S.buildings.push({id:923,type:'barracks',x:7,z:4,realm:'Overworld',hp:100,progress:1,level:1,rotation:0});
   const guard=S.workers[0];
   Object.assign(guard,{role:'Guard',primaryRole:'Guard',workplaceId:923,route:[{x:guard.x+1,z:guard.z}],patrol:3});
   S.workers.slice(1).forEach(w=>w.sleepState='camp');
   const before=JSON.stringify(guard.route);
   if(sleepTick(guard,.05)||guard.sleepState)throw Error('Guard retired instead of taking watch');
   const readiness=sleepReadiness();
   renderUI();
   return {id:guard.id,before,readiness};
 });
 assert.equal(sleepy.readiness.onWatch,1);
 assert.equal(sleepy.readiness.asleep,sleepy.readiness.total);
 assert.equal(sleepy.readiness.ready,true);
 const display=await page.locator('#sleepStatus').innerText();
 assert.equal(display,sleepy.readiness.total?(sleepy.readiness.asleep+'/'+sleepy.readiness.total+' asleep'):'Guards on watch');
 const positions=await page.evaluate(()=>{
   const s=document.getElementById('sleepStatus').getBoundingClientRect(),a=document.getElementById('autoNight').getBoundingClientRect();
   return s.top>=a.bottom-.1&&s.right<=innerWidth&&s.left>=0&&s.height>0;
 });
 assert.equal(positions,true);
 await click(skip);
 assert.deepEqual(await page.evaluate(id=>{
   const w=S.workers.find(w=>w.id===id);
   return {patrol:w.patrol,sleeping:!!w.sleepState,route:JSON.stringify(w.route)};
 },sleepy.id),{patrol:3,sleeping:false,route:sleepy.before});
 const empty=await page.evaluate(()=>{
   const roster=S.workers;S.workers=[];S.time=22;
   const ready=sleepReadiness().ready;
   S.workers=roster;return ready;
 });
 assert.equal(empty,false,'an empty settlement cannot skip');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
