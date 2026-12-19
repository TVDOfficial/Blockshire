'use strict';
const {test}=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..'),mime={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',webp:'image/webp'};
async function launch(t,viewport={width:390,height:844},mobile=true){
 const server=http.createServer((q,r)=>{const f=path.join(root,new URL(q.url,'http://x').pathname.slice(1)||'index.html');if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.writeHead(404).end();
  r.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]||'application/octet-stream'}).end(fs.readFileSync(f))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu']});
 t.after(async()=>{await browser.close();server.close();server.closeAllConnections()});
 const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{speed=0;startGuidedGame();closeModal();$('toast').hidden=true;uiDirty=true;renderUI()});
 return {page,errors}
}
const box=(page,s)=>page.locator(s).boundingBox();
const shows=page=>page.evaluate(()=>({tracker:!document.querySelector('#questGuide').hidden&&getComputedStyle(document.querySelector('#questGuide')).display!=='none',marked:document.querySelectorAll('.tutorial-target').length,goal:activeQuest()?.id,goals:JSON.stringify(S.progression.goals)}));

for(const [name,viewport] of [['portrait',{width:390,height:844}],['small',{width:320,height:568}],['landscape',{width:844,height:390}]]){
 test(name+' phone: header and quest stay slim and every control is a full touch target',{timeout:70000},async t=>{
  const {page,errors}=await launch(t,viewport);
  const cover=await page.evaluate(()=>[document.querySelector('.top'),document.querySelector('#questGuide')].map(e=>Math.round(e.getBoundingClientRect().bottom)));
  A.ok(cover[0]<=96,'header '+cover);A.ok(cover[1]<=180,'quest '+cover);
  const small=await page.evaluate(()=>[...document.querySelectorAll('.top button,#mobileNav button')].filter(b=>b.offsetParent&&b.id!=='moreResources').map(b=>[b.id||b.textContent,b.getBoundingClientRect()]).filter(([,r])=>r.width<44||r.height<43.5).map(([n,r])=>[n,r.width,r.height]));
  A.deepEqual(small,[]);
  A.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);A.deepEqual(errors,[])
 });

 test(name+' phone: tapping a tree opens a small card beside it and the tree stays in view',{timeout:70000},async t=>{
  const {page,errors}=await launch(t,viewport);
  for(const nudge of [[0,0],[-9,-9],[8,7]]){
   const r=await page.evaluate(async nudge=>{
    const here={x:target[0],z:target[2]},n=makeNodes('Overworld').filter(n=>n.type==='wood'&&!resourceHidden(n)).sort((a,b)=>dist2(a,here)-dist2(b,here))[1];
    target[0]=n.x+nudge[0];target[2]=n.z+nudge[1];window.gameHUD.hidePanels();selected={kind:'resource',id:n.id};revealInspector();uiDirty=true;renderUI();
    await new Promise(r=>setTimeout(r,600));
    const v=canvas.getBoundingClientRect(),at=projectionOverlay(v.width,v.height)([n.x,ground(n.x,n.z)+.8,n.z]),p=$('right').getBoundingClientRect(),h=document.querySelector('.top').getBoundingClientRect().bottom;
    return {at,panel:[p.left,p.top,p.right,p.bottom],h,w:v.width,tall:v.height,text:$('right').innerText}
   },nudge);
   const [x,y]=r.at,[l,top,rt,b]=r.panel;
   A.ok(b-top<=180,'card height '+(b-top));A.ok(x>0&&x<r.w&&y>r.h&&y<r.tall,'on screen '+JSON.stringify(r));
   A.ok(!(x>=l&&x<=rt&&y>=top&&y<=b),'hidden behind the card '+JSON.stringify(r));A.match(r.text,/Tree/)
  }
  A.deepEqual(errors,[])
 });

 test(name+' walk mode: hotbar and thumb controls leave the centre clear',{timeout:70000},async t=>{
  const {page,errors}=await launch(t,viewport);await page.locator('#playerQuick').tap();await page.locator('#walkKitPanel').waitFor();
  A.equal(await page.locator('.top').isVisible(),false);
  const ids=['#playerPack','#playerViewToggle','#playerExit','#playerJoystick','#playerJump','#playerSprint','.walk-kit-slots','#questGuide'];
  const r=await page.evaluate(ids=>ids.map(s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return [s,null];const b=e.getBoundingClientRect();return [s,[b.left,b.top,b.right,b.bottom].map(Math.round)]}),ids);
  const on=r.filter(([,b])=>b),W=viewport.width,H=viewport.height;
  A.ok(on.length>=6,JSON.stringify(r));
  for(const [s,b] of on){
   A.ok(b[0]>=0&&b[1]>=0&&b[2]<=W&&b[3]<=H,s+' on screen '+b);
   A.ok(!(b[0]<W/2+30&&b[2]>W/2-30&&b[1]<H/2+30&&b[3]>H/2-30),s+' over the crosshair '+b);
   if(s!=='.walk-kit-slots'&&s!=='#questGuide')A.ok(b[2]-b[0]>=44&&b[3]-b[1]>=44,s+' touch size '+b)
  }
  for(let i=0;i<on.length;i++)for(let j=i+1;j<on.length;j++){const a=on[i][1],b=on[j][1];A.ok(a[2]<=b[0]||b[2]<=a[0]||a[3]<=b[1]||b[3]<=a[1],on[i][0]+' meets '+on[j][0]+' '+a+' / '+b)}
  const slots=await page.evaluate(()=>[...document.querySelectorAll('[data-walk-tool]')].map(b=>[b.getBoundingClientRect().width,b.getBoundingClientRect().height,b.getAttribute('aria-label')||b.textContent]));
  for(const [w,h,label] of slots){A.ok(w>=44&&h>=44&&Math.abs(w-h)<2,'square slot '+w+'x'+h);A.ok(label.trim())}
  A.deepEqual(errors,[])
 });
}

test('Guided quests can be stopped and resumed from Settings without losing progress',{timeout:80000},async t=>{
 const {page,errors}=await launch(t);
 const start=await shows(page);A.equal(start.tracker,true);
 await page.evaluate(()=>gameMenu());await page.getByRole('button',{name:/Stop guided quests/}).tap();
 await page.getByText('Guided quests · Off').waitFor();
 await page.getByRole('button',{name:/(Start|Resume) guided quests/}).waitFor();
 await page.getByRole('button',{name:'Back to game',exact:true}).tap();
 await page.evaluate(()=>{uiDirty=true;renderUI()});const off=await shows(page);
 A.equal(off.tracker,false);A.equal(off.marked,0);A.equal(off.goals,start.goals);
 await page.evaluate(()=>saveGame(true));await page.reload({waitUntil:'domcontentloaded'});await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{speed=0;uiDirty=true;renderUI()});A.equal((await shows(page)).tracker,false,'stays off after a reload');
 await page.evaluate(()=>gameMenu());await page.getByRole('button',{name:/(Start|Resume) guided quests/}).tap();
 await page.evaluate(()=>{closeModal();uiDirty=true;renderUI()});const on=await shows(page);
 A.equal(on.tracker,true);A.equal(on.goal,start.goal);A.equal(on.goals,start.goals);A.deepEqual(errors,[])
});

test('Villages have no file import or export; earlier saves still open',{timeout:60000},async t=>{
 const {page,errors}=await launch(t,{width:1120,height:720},false);
 const r=await page.evaluate(()=>{gameMenu();const settings=$('modal').innerText;openSaveManagement();return {settings,recover:$('modal').innerText,files:document.querySelectorAll('input[type=file]').length,old:[typeof window.exportKingdom,typeof window.importKingdom,typeof window.openSaveTransfer]}});
 A.doesNotMatch(r.settings+r.recover,/\b(import|export|save code)/i);A.equal(r.files,0);A.deepEqual(r.old,['undefined','undefined','undefined']);A.deepEqual(errors,[])
});
