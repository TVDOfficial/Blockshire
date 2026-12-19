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
for(const touch of [false,true])test((touch?'phone':'desktop')+' Settings ends with the current application version',async t=>{
 const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1300,height:760},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
 t.after(()=>context.close());await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await context.newPage(),errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.locator('#beginGuided').press('Enter');await p.locator('#modal.show').waitFor({state:'hidden'});
 if(!requests.includes(origin+'/pathfinding.worker.js?v='+version)){
  const workerRequest=p.waitForRequest(r=>r.url()===origin+'/pathfinding.worker.js?v='+version);
  await p.evaluate(()=>{const w=S.workers[0];requestLandRoute(w,{x:w.x+1,z:w.z});});
  await workerRequest;
 }
 if(touch){
  await p.locator('#mobileNav [data-mobile-tab=tools]').tap();
  await p.locator('#phoneMenuSettings').tap();
 } else await p.locator('#quickSettings').click();
 const label=p.locator('#gameApplicationVersion');
 await label.scrollIntoViewIfNeeded();
 assert.equal(await label.innerText(),version);
 assert.equal(await label.evaluate(el=>el.parentElement.nextElementSibling),null,'Version must be at the bottom');
 assert.equal(await label.evaluate(el=>{
   const box=el.getBoundingClientRect();return box.bottom<=window.innerHeight && box.top>=0;
 }),true,'Version must be visible after scrolling');
 assert.ok(requests.includes(origin+'/game.js?v='+version));
 assert.ok(requests.includes(origin+'/phone-ui.css?v='+version));
 assert.deepEqual(errors,[]);
 const evidence=process.env.BLOCKSHIRE_EVIDENCE;
 if(evidence){await fs.mkdir(evidence,{recursive:true});await p.screenshot({path:path.join(evidence,touch?'settings-version-phone.png':'settings-version-desktop.png')});}
});
