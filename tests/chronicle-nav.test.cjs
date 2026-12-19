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

for(const [width,height,touch] of [[1280,800,false],[520,350,false],[390,844,true]])test(width+'×'+height+' actual Chronicle navigation, full saved history and links',{timeout:70000},async t=>{
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const p=page; p.setDefaultTimeout(3500);const act=el=>touch?el.tap({timeout:3000}):el.click({timeout:3000});
 await p.goto(origin+'/?cpu=1&offline=1');await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.locator('#beginGuided').press('Enter');await p.locator('#modal.show').waitFor({state:'hidden'});
 await p.evaluate(()=>{
  speed=0;
  life().journal=Array.from({length:80},(_,i)=>({day:21-Math.floor(i/4),message:i===79?'Previous <marker>':'Recorded deed '+i}));
  life().daily={day:21,pop:3,season:'Summer',building:1,food:10,wood:11,stone:12,gold:13};
  saveGame(true);
 });
 await p.reload();await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();S.lastOfflineReport={seconds:60,resources:{wood:3}}});
 const open=async()=>{
  const dock=p.locator('#mobileNav [data-mobile-tab=kingdom]');
  await act(dock);await act(p.locator('#lifeButton'));
 };
 const dialog=p.getByRole('dialog',{name:'Kingdom chronicle'}),nav=dialog.getByRole('navigation',{name:'Chronicle sections'});
 await open();
 const overview=nav.getByRole('button',{name:'Overview'}),history=nav.getByRole('button',{name:'History'});
 assert.equal(await overview.getAttribute('aria-pressed'),'true');
 assert.equal(await dialog.locator('.chronicle-day li').count(),3);
 assert.equal(await dialog.getByText('COUNCIL REPORT',{exact:true}).count(),1);
 assert.ok(await history.evaluate(e=>e.getBoundingClientRect().height>=44));
 if(touch)await act(history);else await history.press('Enter');
 assert.equal(await history.getAttribute('aria-pressed'),'true');
 assert.equal(await dialog.locator('.chronicle-day h3').count(),20);
 assert.equal(await dialog.locator('.chronicle-day li').count(),80);
 assert.equal(await dialog.getByText('Previous <marker>',{exact:true}).count(),1);
 assert.equal(await dialog.locator('marker').count(),0);
 const fixed=await nav.boundingBox();
 await dialog.locator('.window-scroll').evaluate(e=>e.scrollTop=e.scrollHeight);
 assert.ok(await dialog.locator('.window-scroll').evaluate(e=>e.scrollTop>100));
 assert.deepEqual(await nav.boundingBox(),fixed);
 const focused=await p.evaluate(()=>document.activeElement?.dataset.chronicleView);
 if(!touch)assert.equal(focused,'history');
 await act(overview);
 for(const [label,title] of [
  ['Settlement reputations','Settlement reputation'],['World landmarks','World landmarks'],
  ['Travelling specialists','Travelling specialists'],['Living economy','Living economy'],
  ['Blueprint collection','Blueprint collection'],['Great projects','Great projects'],
  ['Welcome-back report','Welcome home']
 ]){
  await act(dialog.getByRole('button',{name:new RegExp(label,'i')}));
  const modal=p.locator('#modal.show #dialog');
  assert.match(await modal.locator('h1').innerText(),new RegExp(title,'i'));
  await act(modal.getByRole('button',{name:/Chronicle/}));await dialog.waitFor();
 }
 await act(dialog.getByRole('button',{name:'Close window'}));assert.equal(await dialog.isVisible(),false);
 assert.equal(await p.evaluate(()=>life().journal.length),80);
 assert.deepEqual(errors,[]);
});
