'use strict';
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'),
 path=require('node:path'), assert=require('node:assert/strict'), {before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9-]+\.(?:js|html|css|svg|webp)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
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
for(const [width,height,touch] of [[1280,780,false],[390,844,true],[844,390,true]])test(width+'×'+height+' Villagers inspector shows the selected resident\'s sex',{timeout:40000},async t=>{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,serviceWorkers:'block',deviceScaleFactor:1});
 t.after(()=>ctx.close());
 const errors=[],external=[];await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});
 await ctx.addInitScript(seed=>{
   if(localStorage.getItem('blockshire-save-v2'))return;
   Object.assign(seed,{offlineEligible:false,offlineAt:Date.now()});
   const adult=seed.workers[0];
   const known={...adult,id:91,name:'Oliver',gender:'female',x:1,z:2};
   const unsupported={...adult,id:92,name:'Mira',gender:'legacy-unknown',x:2,z:2};
   const missing={...adult,id:93,name:'Hazel',x:3,z:2};
   delete missing.gender;
   seed.workers.push(known,unsupported,missing);
   localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
 },fixture);
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(7500);
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:30000});
 await page.evaluate(()=>{speed=0;closeModal();renderUI()}); // freeze transient gameplay, not selection
 const click=x=>touch?x.tap():x.click();
 const people=page.locator('#mobileNav [data-mobile-tab=people]');
 const sex=page.locator('#selection .resident-sex');
 for(const [id,name,value] of [[1,'Rowan','Male'],[91,'Oliver','Female'],[92,'Mira','Unknown'],[93,'Hazel','Female'],[1,'Rowan','Male']]){
   await click(people);
   await click(page.locator('#people [data-person="'+id+'"] .worker-name'));
   await sex.waitFor({state:'visible',timeout:2500});
   assert.equal(await page.locator('#selection .resident-title b').innerText(),name);
   assert.equal(await sex.innerText(),'Sex: '+value);
   assert.equal(await sex.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}),true);
 }
 assert.deepEqual(await page.evaluate(()=>blockshireDiagnostics().workers.map(({id,gender})=>[id,gender])),[[1,'male'],[91,'female'],[92,'legacy-unknown'],[93,'female']]);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
