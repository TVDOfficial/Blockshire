'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{before,after,test}=require('node:test');
const fixture=require('./fixtures/camp-road-pocket.json').snapshot;
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:js|html|css|svg|webp)$/.test(n)));
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((q,r)=>{const f=new URL(q.url,'http://x').pathname.slice(1)||'index.html';if(!files.has(f))return r.writeHead(404).end();r.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]}).end(fs.readFileSync(path.join(root,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t,{mobile=false,rank=4,chapter=4,journal={},realmQuests,story,buildings=[],adults=2}={}){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1100,height:760},isMobile:mobile,hasTouch:mobile});t.after(()=>ctx.close());
 const errors=[];await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(([seed,o])=>{
  if(localStorage.getItem('blockshire-save-v2'))return;
  Object.assign(seed,{offlineAt:Date.now(),offlineEligible:false,time:9,seq:1000,realm:'Overworld',realmGovernment:{rank:o.rank},events:[],discoveries:[]});
  Object.assign(seed.progression,{chapter:o.chapter,tutorialDismissed:true,journal:o.journal});
  delete seed.progression.redstoneStory;if(o.story)seed.progression.redstoneStory=o.story;
  delete seed.realmQuests;if(o.realmQuests)seed.realmQuests=o.realmQuests;
  seed.owned.Overworld=['0,0'];seed.roads=[];seed.nodes={};
  seed.buildings=o.buildings.map((b,i)=>({id:900+i,realm:'Overworld',progress:1,hp:100,level:1,rotation:0,...b}));
  const base=seed.workers[0];
  seed.workers=Array.from({length:o.adults},(_,i)=>({...base,id:i+1,name:'Villager '+(i+1),role:'Idle',primaryRole:'Idle',workplaceId:null,x:i%4,z:4+Math.floor(i/4),homeId:null,phase:'seek',carry:null,autoBuild:false,previous:null,sleepState:null,ageStage:'adult'}));
  localStorage.setItem('blockshire-save-v2',JSON.stringify(seed));
 },[fixture,{rank,chapter,journal,realmQuests,story,buildings,adults}]);
 const p=await ctx.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal()});
 return {p,errors}
}
for(const mobile of [false,true])test((mobile?'Phone':'Desktop')+' renames the home town, a settlement and the kingdom, and older saves keep Blockshire',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,{mobile,rank:3,buildings:[{type:'outpost',x:40,z:40}]});
 const press=e=>mobile?e.tap():e.click();
 const names=()=>p.evaluate(()=>({home:homeName(),realm:kingdomName(),centers:settlementCenters().map(c=>c.name),saved:JSON.parse(localStorage.getItem('blockshire-save-v2')).realmGovernment}));
 const old=await names();assert.equal(old.home,'Blockshire');assert.equal(old.realm,'Blockshire');assert.deepEqual(old.centers,['Blockshire','Settlement 900']);assert.equal(old.saved.homeName,undefined);
 await p.evaluate(()=>window.openKingdom());await press(p.getByRole('button',{name:'Rename towns and realm'}));
 const box=p.locator('#dialog[data-window=place-names]');await box.waitFor();
 const layout=await box.evaluate(d=>{const r=d.getBoundingClientRect();return {over:d.scrollWidth-d.clientWidth,small:[...d.querySelectorAll('input,button')].filter(e=>e.offsetWidth&&e.offsetHeight<(matchMedia('(pointer:coarse)').matches?40:30)&&e.type!=='hidden'&&!e.closest('.window-close')).length,pad:[...d.querySelectorAll('.panel-card')].every(c=>parseFloat(getComputedStyle(c).paddingLeft)>=8),out:[...d.querySelectorAll('input')].some(e=>{const q=e.getBoundingClientRect();return q.left<r.left||q.right>r.right})}});
 assert.deepEqual(layout,{over:0,small:0,pad:true,out:false});
 await p.getByLabel('Home town').fill('  Oak \u202e <b>Hollow</b>  ');
 await p.getByLabel('City name').fill('Realm of the Very Long River Valley');
 await p.getByLabel('Settlement 900').fill('Northwatch');
 await press(box.getByRole('button',{name:'Save names'}));
 const now=await names();assert.equal(now.home,'Oak <b>Hollow</b>');assert.equal(now.realm.length<=28,true);assert.deepEqual(now.centers,['Oak <b>Hollow</b>','Northwatch']);
 assert.match(await p.locator('#tier').textContent(),/^Oak <b>Hollow<\/b> · /,'names are shown as text, never as markup');
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 assert.deepEqual((await names()).centers,now.centers);
 await p.evaluate(()=>{speed=0;closeModal();window.openKingdom()});assert.match(await p.locator('#dialog h1').innerText(),/^City of Realm of the/);
 assert.equal(await p.locator('#dialog h1 b, #dialog .rank-settlement b b').count(),0);
 await p.evaluate(()=>openPlaceNames());await p.getByLabel('Home town').fill('');await p.getByLabel('City name').fill('');await press(box.getByRole('button',{name:'Save names'}));
 const reset=await names();assert.equal(reset.home,'Blockshire');assert.equal(reset.realm,'Blockshire');
 for(const bad of [7,{},['x'],null])assert.equal(await p.evaluate(v=>{S.realmGovernment.homeName=v;return homeName()},bad),'Blockshire');
 assert.deepEqual(errors,[]);
});
