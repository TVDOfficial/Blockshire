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

async function boot(t,touch,configure=()=>{},phoneWidth=390){
 const ctx=await browser.newContext({viewport:touch?{width:phoneWidth,height:844}:{width:1280,height:800},isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
 t.after(()=>ctx.close());
 const save=structuredClone(save0),base=save.workers[0];
 const person=(id,name,role,extra={})=>({...structuredClone(base),id,name,role,primaryRole:role,homeId:90,ageStage:'adult',phase:'seek',waitReason:null,clearOrder:null,manualOrder:null,autoBuild:false,backupActive:false,sleepState:null,...extra});
 save.buildings.push({id:90,type:'house',x:4.5,z:-2.5,realm:'Overworld',hp:100,progress:1,level:3});
 save.workers=[person(81,'New settler','Forager',{backupRole:'Builder',mayorBackup:false}),person(82,'Resting miner','Miner',{sleepState:'indoors'}),person(83,'Child resident','Idle',{ageStage:'child',bornOn:save.day}),person(84,'Temporary builder','Builder',{autoBuild:true,previous:'Woodcutter'})];
 save.events=[];save.incoming=null;save.offlineEligible=false;save.progression.tutorialDismissed=true;save.seq=99;configure(save);
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(f=>{const k='blockshire-save-v2';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(f));localStorage.setItem(k+'-graphics','{"preset":"Low"}');},save);
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/?cpu=1&offline=1');
 await p.locator('#loading.hidden').waitFor({state:'attached'});await p.evaluate(()=>{speed=0;closeModal();S.time=23;S.workers.find(w=>w.id===82).sleepState='indoors';renderUI()});
 return {p,errors};
}

for(const touch of [false,true])test('Roster name search composes with filters on '+(touch?'touch':'desktop'),async t=>{
 const {p,errors}=await boot(t,touch),act=e=>touch?e.tap():e.click();
 await act(p.locator('#mobileNav [data-mobile-tab=people]'));
 const input=p.getByRole('searchbox',{name:'Search villagers by name'}),rows=p.locator('#people .worker'),clear=p.getByRole('button',{name:'Clear villager search'});
 A.equal(await rows.count(),4);await act(input);await input.fill('  rEsTiNg ');A.equal(await rows.count(),1);A.match(await rows.first().innerText(),/Resting miner/);
 A.equal(await p.locator('#right .job-picker').isVisible(),false);
 await p.evaluate(()=>renderUI());A.equal(await input.evaluate(e=>document.activeElement===e),true);
 const role=p.locator('#workforce').getByRole('button',{name:/^Forager/});await act(role);
 A.equal(await rows.count(),0);A.match(await p.locator('#people').innerText(),/No villagers match that name in this role/);
 await act(clear);A.equal(await input.inputValue(),'');A.equal(await rows.count(),1);A.match(await rows.first().innerText(),/New settler/);
 A.equal(await role.getAttribute('aria-pressed'),'true');A.equal(await input.evaluate(e=>document.activeElement===e),true);
 await act(p.locator('#workforce').getByRole('button',{name:/^Children/}));await input.fill('child');A.equal(await rows.count(),1);
 await input.press('Escape');A.equal(await input.inputValue(),'');A.equal(await rows.count(),1);A.equal(await p.locator('#right .job-picker').isVisible(),false);
 A.deepEqual(errors,[]);
});
