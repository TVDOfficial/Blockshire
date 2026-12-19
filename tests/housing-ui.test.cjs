'use strict';
const {test,before,after}=require('node:test'), A=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), {chromium}=require('playwright');
const app=path.resolve(__dirname,'..'), save0=require('./fixtures/town-hall-supplies.json');
const MIME={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html',m=MIME[f.split('.').at(-1)];
  if(!m||!/^[\w.-]+$/.test(f))return res.writeHead(404).end();
  try{const b=fs.readFileSync(path.join(app,f));res.writeHead(200,{'Content-Type':m,'Cache-Control':'no-store'}).end(b)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function boot(t,touch){
 const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1280,height:800},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,serviceWorkers:'block'});
 t.after(()=>context.close());
 const fixture=structuredClone(save0),home=(id,x,z,level,progress=1,hp=100,realm='Overworld')=>({id,type:'house',x,z,realm,rotation:0,style:0,level,hp,progress});
 fixture.buildings=[home(90,-6.5,-6.5,1),home(91,0.5,-6.5,3),home(92,6.5,-6.5,1),home(93,6.5,6.5,1,.5),home(94,-6.5,6.5,1,1,0),home(95,.5,6.5,1,1,100,'Nether')];
 const person=(id,homeId,name)=>({...structuredClone(fixture.workers[0]),id,homeId,name,realm:'Overworld',x:0,z:2,ageStage:'adult',partnerId:null,children:[],waitingHome:false,gender:'female',role:'Idle'});
 fixture.workers=[person(81,91,'Rey <housing-test>'),person(82,92,'Mina')];
 fixture.seq=96;fixture.events=[];fixture.incoming=null;fixture.offlineEligible=false;
 await context.addInitScript(data=>{
  const k='blockshire-save-v2';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(data));
  localStorage.setItem(k+'-graphics','{"preset":"Low"}');localStorage.setItem(k+'-background','off');
 },fixture);
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1');await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{speed=0;closeModal();window.gameHUD.hidePanels()});
 return {p,errors};
}
for(const touch of [false,true])test((touch?'Phone':'Desktop')+' world clicks show real residents and occupancy; roster counts completed homes in this realm',async t=>{
 const {p,errors}=await boot(t,touch), act=e=>touch?e.tap():e.click();
 for(const [id,status,beds,name] of [[90,'Vacant','0 / 1',''],[91,'Partly occupied','1 / 4','Rey <housing-test>'],[92,'Full','1 / 1','Mina']]){
  const pos=await p.evaluate(id=>{
   window.gameHUD.hidePanels();
   const b=S.buildings.find(e=>e.id===id),y=foundationHeight(b.x,b.z,specs.house.size);
   target=[b.x,y+1,b.z];distance=18;az=.55;el=.58;
   const c=$('view').getBoundingClientRect(),v=projectionOverlay(c.width,c.height)(target);
   return {x:c.left+v[0],y:c.top+v[1],picked:pickWorld(v[0],v[1])?.id};
  },id);
  A.equal(pos.picked,id);
  if(touch)await p.touchscreen.tap(pos.x,pos.y);else await p.mouse.click(pos.x,pos.y);
  const inspector=p.locator('#selection .housing-occupancy');await inspector.waitFor({state:'visible'});
  const body=await inspector.innerText();A.ok(body.includes(status)&&body.includes(beds)&&body.includes(name),body);
  A.equal(await inspector.locator('housing-test').count(),0);
 }
 await act(p.locator('#mobileNav [data-mobile-tab="people"]'));
 await act(p.locator('#recruit'));await p.getByRole('heading',{name:'Village households'}).waitFor();
 A.deepEqual(await p.locator('#dialog .housing-summary b').allTextContents(),['1','1','1']);
 A.equal(await p.locator('#dialog .family-row').count(),3);
 A.match(await p.locator('#dialog .eyebrow').innerText(),/Overworld/i);
 A.match(await p.locator('#dialog .family-row').nth(1).innerText(),/Rey <housing-test>/);
 await act(p.locator("#dialog button").getByText("Close",{exact:true}));
 await act(p.locator('#mobileNav [data-mobile-tab="kingdom"]'));
 await act(p.locator('#managementDock button[onclick="openVillageOverview()"]'));
 A.deepEqual(await p.locator("#dialog .housing-summary b").allTextContents(),["1","1","1"]);
 A.deepEqual(errors,[]);
});
test('settler guidance remains without an in-world vacant-cottage tag',async t=>{
 const {p}=await boot(t,false);
 const step=await p.evaluate(()=>{
  S.workers.splice(1);S.progression.chapter=0;S.progression.tutorialDismissed=false;S.progression.onboardingGraduated=false;S.progression.goals={resources:true,clearObstacle:true,cottage:true};
  renderUI();tutorialGuide();
  const q=activeQuest(),plan=onboardingPlan(q);
  return {quest:q?.id,kind:plan?.kind,tag:$('tutorialWorldMarker').hidden,tip:$('tutorialHint').innerText,actions:[...$('questGuide').querySelectorAll('button')].map(b=>b.textContent)};
 });
 A.equal(step.quest,'settler');A.equal(step.kind,'arrival');A.equal(step.tag,true);
 A.match(step.tip,/vacant cottage attracts a settler automatically/i);
 A.ok(step.actions.some(s=>/view households/i.test(s)),JSON.stringify(step));
});
