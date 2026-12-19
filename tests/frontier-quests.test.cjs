'use strict';
const {before,after,test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.join(__dirname,'..');
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!/^[a-z][\w.-]*\.(html|js|css|svg|webp)$/i.test(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function launch(t,phone=false){
 const ctx=await browser.newContext({viewport:phone?{width:844,height:390}:{width:1120,height:720},hasTouch:phone,isMobile:phone,serviceWorkers:'block'});
 t.after(()=>ctx.close());await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('blockshire-save-v2-background','off');localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}')});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('heading',{name:'Welcome to Blockshire',exact:true}).waitFor({timeout:35000});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click();
 await p.waitForFunction(()=>renderer?.name);
 await p.evaluate(()=>{speed=0;closeModal()});
 return {p,errors};
}
test('Going Beyond is required; the existing first claim expands real terrain and persists without resetting the starter',async t=>{
 const {p,errors}=await launch(t);
 assert.deepEqual(await p.evaluate(()=>({goal:chapterGoals.find(q=>q.id==='territory').title,done:goingBeyondDone(),edge:MAX,optional:availableOptionalQuests().some(q=>q.id==='territory'),locked:!!progressLock('barracks')})),{goal:'Going Beyond',done:false,edge:72,optional:false,locked:true});
 const initial=await p.evaluate(()=>{S.progression.goals.farm=true;S.r.gold=100;return {ground:ground(4,6),workers:S.workers.map(w=>w.id),cost:territoryCost('1,0'),far:inside(80,0)}});
 assert.equal(initial.cost,100);assert.equal(initial.far,false);
 await p.evaluate(()=>openStoryQuest('territory'));
 await p.getByRole('heading',{name:'Going Beyond',exact:true}).waitFor();
 await p.getByRole('button',{name:'Show me where',exact:true}).first().click();
 assert.equal(await p.evaluate(()=>expandMode),false);
 await p.locator('#mobileNav [data-mobile-tab="tools"]').click();await p.locator('#expandTool').click({timeout:5000});
 // Set the same inspected map plot selected by Map interaction, then use the real Claim button.
 await p.evaluate(()=>{selected={kind:'territory',key:'1,0'};revealInspector();renderSelection(true)});
 await p.getByRole('button',{name:'Claim territory · 100 gold',exact:true}).click();
 assert.deepEqual(await p.evaluate(()=>({gold:S.r.gold,claimed:goingBeyondDone(),insideNewBand:inside(80,0),ownedTile:own(17,0),edge:MAX,ground:ground(4,6),workers:S.workers.map(w=>w.id),journal:JSON.parse(localStorage.getItem(KEY)).progression.goals.territory})),{gold:0,claimed:true,insideNewBand:true,ownedTile:true,edge:88,ground:initial.ground,workers:initial.workers,journal:true});
 await p.evaluate(()=>openStoryQuest('territory'));
 await p.getByText('✓ Completed · Recorded in journal',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
});
test('a previously expanded save is credited on load without another purchase',async t=>{
 const {p,errors}=await launch(t,true);
 await p.evaluate(()=>{const s=initial();s.owned.Overworld.push('0,1');s.r.gold=73;s.day=4;s.elapsed=30;s.progression={chapter:0,goals:{},guideWelcome:true,tutorialDismissed:true};loadingReplacementSave=true;localStorage.setItem(KEY,JSON.stringify(s));location.reload()});
 await p.waitForFunction(()=>typeof renderer!=='undefined'&&renderer?.name&&S.day>=4&&!!S.progression.goals.territory,{},{timeout:35000});
 await p.evaluate(()=>{speed=0;openStoryQuest('territory')});
 await p.getByText('✓ Completed · Recorded in journal',{exact:true}).waitFor();
 assert.deepEqual(await p.evaluate(()=>({gold:S.r.gold,owned:S.owned.Overworld,edge:MAX})),{gold:73,owned:['0,0','0,1'],edge:88});
 assert.deepEqual(errors,[]);
});
test('optional boat quest requires completed sailing, not huts or queued travel',async t=>{
 const {p,errors}=await launch(t);
 const fixture=await p.evaluate(()=>{
  S.progression.chapter=1;S.owned.Overworld.push('0,1','1,0','1,1');worldBounds();
  const locations=[];
  for(let x=-6;x<22;x++)for(let z=5;z<22;z++)if(own(x,z)&&shoreDirection(x,z))locations.push({x,z});
  let from,to;
  for(const A of locations)for(const B of locations){
   if(from||dist2(A,B)<5)continue;
   const a={...A,id:800,type:'harbor',realm:'Overworld',hp:100,progress:1,level:1},b={...B,id:801,type:'harbor',realm:'Overworld',hp:100,progress:1,level:1};
   S.buildings.push(a,b);navRevision++;
   const access=harborAccess(a),route=harborWaterRoute(a,b);
   if(access&&route?.some(q=>wet(q.x,q.z))){from=a;to=b;Object.assign(S.workers[0],access.land);break}
   S.buildings.splice(-2);navRevision++;
  }
  return {from:from?.id,to:to?.id,listed:availableOptionalQuests().some(q=>q.id==='boat'),main:storyQuests().some(q=>q.id==='boat'),complete:practiceDone(VILLAGE_PRACTICE.find(q=>q.id==='boat'))}
 });
 assert.deepEqual(fixture,{from:800,to:801,listed:true,main:false,complete:false});
 await p.evaluate(()=>openAvailableOptionalQuests());
 await p.getByRole('button',{name:/Launch your first boat/}).click();
 await p.getByRole('button',{name:'Locate departure harbour',exact:true}).click();
 assert.equal(await p.getByRole('heading',{name:'Harbour transport',exact:true}).isVisible(),false);
 const spot=await p.evaluate(()=>{
  const b=S.buildings.find(b=>b.id===800),rect=canvas.getBoundingClientRect(),x=Math.round(rect.left+rect.width/2),y=Math.round(rect.top+rect.height/2);
  distance=10;el=.9;
  for(const angle of [.4,1.3,2.8,-.5])for(const h of [.2,.45,.75,1.1]){
   az=angle;target=[b.x,ground(b.x,b.z)+h,b.z];
   const hit=pickWorld(x,y);if(hit?.kind==='building'&&hit.id===b.id&&document.elementFromPoint(x,y)===canvas)return {x,y};
  }
  return null;
 });
 assert.ok(spot,'origin harbour is selectable in the world');
 await p.mouse.click(spot.x,spot.y);
 await p.getByRole('button',{name:'Boat travel',exact:true}).click();
 await p.getByRole('button',{name:'Send villager',exact:true}).click();
 assert.deepEqual(await p.evaluate(()=>({queued:!!S.workers[0].ferryOrder,complete:practiceDone(VILLAGE_PRACTICE.find(q=>q.id==='boat'))})),{queued:true,complete:false});
 await p.evaluate(()=>{S.time=10;speed=1});
 await p.waitForFunction(()=>{const w=S.workers[0];return !!w.boatTrip&&wet(Math.round(w.x),Math.round(w.z))},{},{timeout:30000});
 await p.waitForFunction(()=>{const w=S.workers[0];return !w.ferryOrder&&!w.boatTrip&&S.progression.journal.villagePractice_boat===true},{},{timeout:30000});
 assert.deepEqual(await p.evaluate(()=>{speed=0;return {complete:practiceDone(VILLAGE_PRACTICE.find(x=>x.id==='boat')),offer:availableOptionalQuests().some(x=>x.id==='boat')} }),{complete:true,offer:false});
 await p.evaluate(()=>openVillagePractice('boat'));
 await p.getByText('✓ Launch your first boat',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
});
test('Optional Storage and a second settlement teach actual Build catalogue entries without equipping placement',async t=>{
 const {p,errors}=await launch(t);
 await p.evaluate(()=>{S.progression.chapter=3;kingdomState().rank=3;S.r.wood=150;S.r.stone=100;S.r.gold=200;openVillagePractice('storage')});
 await p.getByRole('button',{name:'Show Storage in Build',exact:true}).click();
 assert.equal(await p.evaluate(()=>mode),null);
 const build=p.locator('#mobileNav [data-mobile-tab="build"]');
 await build.click();
 await p.locator('#tabs').getByRole('button',{name:'Village',exact:true}).click();
 const storage=p.locator("#tiles button").filter({hasText:"Storage"}).first();
 await storage.waitFor();
 await p.evaluate(()=>{window.gameHUD.hidePanels();openStoryQuest('outpost')});
 await p.getByRole('button',{name:'Show Settlement hall in Build',exact:true}).click();
 assert.equal(await p.evaluate(()=>mode),null);
 await build.click();
 await p.locator('#tabs').getByRole('button',{name:'Kingdom',exact:true}).click();
 const outpost=p.locator('#tiles').getByRole('button',{name:/Settlement hall/});
 await outpost.click();
 assert.equal(await p.evaluate(()=>mode),'outpost');
 assert.deepEqual(errors,[]);
});
