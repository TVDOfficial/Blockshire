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
const lessons=p=>p.evaluate(()=>Object.fromEntries(storyQuests().filter(q=>STORY_LESSONS.has(q.id)).map(q=>[q.id,!!q.done])));

test('A high rank alone no longer completes the Redstone and Nether lessons of an older save',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,{rank:4,story:{version:1,plans:true,grandfathered:true,legacyGrinderIds:[]}});
 assert.deepEqual(await lessons(p),{redstonePlans:false,mobGrinder:false,netherExpedition:false});
 const active=await p.evaluate(()=>activeQuest().id);
 assert.equal(active,'redstonePlans','the first skipped lesson becomes the current quest');
 await p.evaluate(()=>saveGame(true));await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 assert.deepEqual(await lessons(p),{redstonePlans:false,mobGrinder:false,netherExpedition:false},'the correction survives saving');
 assert.equal(await p.evaluate(()=>kingdomState().rank),4,'rank is kept');
 assert.deepEqual(errors,[]);
});

test('Lessons an older save really earned stay complete',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,{journal:{wiredLamp:true,villagePractice_grinder:true},story:{version:1,plans:true,grandfathered:true,legacyGrinderIds:[900]},buildings:[{type:'grinder',x:8,z:8}]});
 const done=await lessons(p);assert.equal(done.redstonePlans,true);assert.equal(done.mobGrinder,true);
 await p.evaluate(()=>{markRealmQuest('Nether','founded');markRealmQuest('Nether','delivered')});
 assert.equal((await lessons(p)).netherExpedition,true);
 assert.deepEqual(errors,[]);
});

test('Grinder guidance names the one missing step: plans, Workshop, Blacksmith, people, grinder, power',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,{adults:5});
 const steps=await p.evaluate(()=>{
  const out=[],next=()=>out.push(grinderNextStep().id),add=(id,type,x,z,progress=1)=>{const b={id,type,x,z,realm:'Overworld',level:1,progress,hp:100,rotation:0};S.buildings.push(b);navRevision++;return b};
  next();redstoneStory().plans=true;next();
  const w=add(901,'redstoneworkshop',-12,10,.4);next();w.progress=1;next();
  const f=add(902,'forge',-12,-10,.4);next();f.progress=1;next();
  while(S.workers.length<8)S.workers.push({...S.workers[0],id:50+S.workers.length});next();
  const g=add(903,'grinder',12,10,.4);next();g.progress=1;next();
  add(904,'lever',15,14).on=false;next();
  return out
 });
 assert.deepEqual(steps,['plans','workshop','workshop','forge','forge','adults','grinder','construction','lever','power']);
 assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test((mobile?'Phone':'Desktop')+' keeps a locked Redstone blueprint visible with its reason, and the Workshop is reachable',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,{mobile,rank:0,chapter:2});
 const press=e=>mobile?e.tap():e.click();
 await press(p.getByRole('button',{name:'Build',exact:true}).first());
 await press(p.locator('#tabs button').getByText('Redstone',{exact:true}));
 const lever=p.locator('#tiles .build-locked').filter({hasText:'Lever'});await lever.waitFor();
 assert.match(await lever.locator('.blueprint-lock').innerText(),/town hall|villagers/i);
 const workshop=p.locator('#tiles .tile').filter({hasText:'Redstone Workshop'});
 assert.equal(await workshop.count(),1);assert.equal(await workshop.evaluate(e=>e.classList.contains('build-locked')),false);
 const before=await p.evaluate(()=>S.buildings.length);
 await press(lever);await p.locator('#modal.show').waitFor();
 assert.match(await p.locator('#dialog').innerText(),/Lever/);
 assert.equal(await p.evaluate(()=>S.buildings.length),before);
 assert.deepEqual(errors,[]);
});

test('Build tiles use the real building models and every listed model has a drawing',{timeout:90000},async t=>{
 const {p,errors}=await launch(t,{});
 const sheet=await p.evaluate(async()=>{
  const image=new Image();image.src='build-icons.webp';await image.decode();
  const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const g=c.getContext('2d');g.drawImage(image,0,0);
  const size=image.width/8,empty=BUILD_ICON_ORDER.filter((_,i)=>{const d=g.getImageData(i%8*size,Math.floor(i/8)*size,size,size).data;let n=0;for(let k=3;k<d.length;k+=4)n+=d[k]>128;return n<size*size*.05});
  return {rows:image.height/size,need:Math.ceil(BUILD_ICON_ORDER.length/8),empty,missing:Object.entries(specs).filter(([k,t])=>!t.hidden&&!/class="blueprint-icon/.test(blueprintIcon(k))).map(([k])=>k)}
 });
 assert.deepEqual(sheet,{rows:7,need:7,empty:[],missing:[]});assert.deepEqual(errors,[]);
});
