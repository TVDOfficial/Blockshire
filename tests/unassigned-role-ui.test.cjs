'use strict';
const {test,before,after}=require('node:test'), A=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), {chromium}=require('playwright');
const app=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..')), save0=require('./fixtures/town-hall-supplies.json');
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
 const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1280,height:800},isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
 t.after(()=>ctx.close());
 const save=structuredClone(save0),base=save.workers[0];
 const person=(id,name,role,extra={})=>({...structuredClone(base),id,name,role,primaryRole:role,homeId:90,ageStage:'adult',phase:'seek',waitReason:null,clearOrder:null,manualOrder:null,autoBuild:false,backupActive:false,sleepState:null,...extra});
 save.buildings.push({id:90,type:'house',x:4.5,z:-2.5,realm:'Overworld',hp:100,progress:1,level:3});
 save.workers=[person(81,'New settler','Idle'),person(82,'Resting miner','Miner',{sleepState:'indoors'}),person(83,'Child resident','Idle',{ageStage:'child',bornOn:save.day}),person(84,'Temporary builder','Builder',{autoBuild:true,previous:'Woodcutter'})];
 save.events=[];save.incoming=null;save.offlineEligible=false;save.progression.tutorialDismissed=true;save.seq=99;
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(f=>{const k='blockshire-save-v2';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(f));localStorage.setItem(k+'-graphics','{"preset":"Low"}');},save);
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/?cpu=1&offline=1');
 await p.locator('#loading.hidden').waitFor({state:'attached'});await p.evaluate(()=>{speed=0;closeModal();S.time=23;S.workers.find(w=>w.id===82).sleepState='indoors';Object.assign(S.workers.find(w=>w.id===84),{role:'Builder',autoBuild:true,previous:'Woodcutter',primaryRole:'Woodcutter'});renderUI()});
 return {p,errors};
}
for(const touch of [false,true])test((touch?'Phone':'Desktop')+' People count, no-role inspector and real assignment',async t=>{
 const {p,errors}=await boot(t,touch),act=e=>touch?e.tap():e.click(),people=p.locator('#mobileNav [data-mobile-tab=people]'),newSettler=p.locator('[data-person="81"]');
 await act(people);
 if(process.env.BLOCKSHIRE_ROLE_BASELINE){
  A.match(await newSettler.locator('.people-profession').innerText(),/Idle.*Change job/s);
  A.match(await p.locator('#workforce').innerText(),/Idle/);
  await act(newSettler.locator('.worker-name'));A.match(await p.locator('.resident-title').innerText(),/Idle/);
  return;
 }
 const unassigned=p.getByRole('button',{name:/Unassigned/});
 A.match(await unassigned.innerText(),/Unassigned\s+1/);
 A.match(await newSettler.locator('.people-profession').innerText(),/No role.*Assign role/s);
 A.match(await p.locator('[data-person="82"]').innerText(),/Sleeping at home.*Miner/s);
 A.match(await p.locator('[data-person="83"]').innerText(),/Child · no profession/);
 A.match(await p.locator('[data-person="84"]').innerText(),/Woodcutter/);
 await act(unassigned);A.equal(await unassigned.getAttribute('aria-pressed'),'true');
 A.deepEqual(await p.locator('#people .worker-name').allTextContents(),['New settler']);
 await act(newSettler.locator('.worker-name'));
 A.match(await p.locator('.resident-title').innerText(),/No role · Adult/);
 await act(p.locator('.worker-overview-jobs').getByRole('button',{name:/Assign role/}));
 const job=p.locator('#inspectorJob [data-profession=Forager]');
 await job.waitFor({state:'visible'});
 if(!touch)A.equal(await p.locator('#selection .profession-panel').evaluate(e=>e.contains(document.activeElement)),true);
 await act(job);
 await p.waitForFunction(()=>S.workers.find(w=>w.id===81).role==='Forager');
 await act(people);
 A.match(await unassigned.innerText(),/Unassigned\s+0/);
 A.match(await p.locator('#people').innerText(),/All adults here have a role/);
 await act(p.getByRole('button',{name:'All 4',exact:true}));
 A.match(await newSettler.innerText(),/Forager.*Change job/s);
 A.doesNotMatch(await newSettler.innerText(),/No role/);
 A.deepEqual(errors,[]);
});
