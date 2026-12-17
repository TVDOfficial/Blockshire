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
for(const [width,height,touch] of [[1280,780,false],[390,844,true],[844,390,true]])test(width+'×'+height+' Menu explains disabled night skip and updates after controls',{timeout:40000},async t=>{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,serviceWorkers:'block',deviceScaleFactor:1});
 t.after(()=>ctx.close());
 const errors=[],external=[];await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineEligible:false,offlineAt:Date.now(),time:21.05,events:[],autoSkipNight:false});
   seed.workers.forEach(w=>Object.assign(w,{sleepState:'camp',sleepFallback:true}));
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(7500);
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await page.evaluate(()=>{speed=0;closeModal();S.events.push({realm:'Overworld',hp:5,maxhp:5,id:99999,x:1,z:1,kind:'mob',mobType:'zombie'});renderUI()});
 const click=x=>touch?x.tap():x.click();await click(page.locator('#mobileNav [data-mobile-tab=tools]'));
 const status=page.locator('#menuNightStatus'),skip=page.locator('#mobileClockTools [data-proxy=skipNight]'),auto=page.locator('#mobileClockTools [data-proxy=autoNight]');
 await status.waitFor({state:'visible',timeout:1500});
 assert.equal(await skip.getAttribute('aria-describedby'),'menuNightStatus');
 assert.equal(await skip.isDisabled(),true);
 assert.equal(await status.innerText(),'Night skip blocked · hostiles active');
 await status.scrollIntoViewIfNeeded();
 assert.equal(await status.evaluate(x=>{let r=x.getBoundingClientRect(),w=innerWidth,h=innerHeight;return r.left>=0&&r.right<=w+1&&r.top>=0&&r.bottom<=h+1}),true);
 await page.evaluate(()=>{S.events=[];renderUI()});await page.waitForFunction(()=>!document.querySelector('#mobileClockTools [data-proxy=skipNight]').disabled);
 assert.equal(await status.innerText(),'1/1 asleep');
 assert.equal(await auto.getAttribute('aria-pressed'),'false');
 await click(auto);
 await page.waitForFunction(()=>document.querySelector('#menuAutoNight').getAttribute('aria-pressed')==='true');
 assert.equal(await skip.isVisible(),false);
 await click(auto);
 await skip.waitFor({state:'visible'});
 await click(skip);
 await page.waitForFunction(()=>S.time===6&&document.getElementById('menuNightStatus').textContent==='Bedtime 21:00');
 assert.equal(await skip.isDisabled(),true);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
