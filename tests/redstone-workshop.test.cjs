'use strict';
const test=require('node:test'), A=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const app=path.join(__dirname,'..'), fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','town-hall-supplies.json')));
let browser,server,origin;
test.before(async()=>{
 server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!type||!/^[\w.\-]+$/.test(file))return res.writeHead(404).end();
  try{const content=fs.readFileSync(path.join(app,file));res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(content)}catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
});
test.after(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))});
async function boot(t,isMobile=false,overrides={}){
 const context=await browser.newContext({viewport:isMobile?{width:390,height:844}:{width:1280,height:800},isMobile,hasTouch:isMobile,serviceWorkers:'block'});
 t.after(()=>context.close());
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await context.addInitScript(({fixture,overrides})=>{
  const key='blockshire-save-v2';
  localStorage.setItem(key+'-background','off');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({...fixture,offlineAt:Date.now(),offlineEligible:false,diagnosticLog:[],events:[],incoming:null,arrivalDue:null,...overrides}));
 },{fixture,overrides});
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded',timeout:35000});
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{
   speed=0;closeModal();S.autoSkipNight=false;S.governance.preset='manual';
   for(let key of Object.keys(S.governance.policies))S.governance.policies[key]=false;
   S.progression.goals={profession:true,resources:true,cottage:true,settler:true,farm:true,territory:true,...S.progression.goals};
 });
 return {page,errors};
}


for (const mobile of [false,true]) test('redstone workshop on '+(mobile?'touch':'desktop')+' records real circuit operation, with old-save compatibility',async t=>{
 const {page,errors}=await boot(t,mobile);
 const panel=page.locator('#dialog');
 await page.evaluate(()=>window.openObjectives());
 A.equal(await panel.getByRole('button',{name:'Redstone workshop'}).count(),0);
 const ids=await page.evaluate(()=>{
  S.progression.chapter=2;
  let hall=globalCivic();if(hall)hall.level=2;
  for(let i=0;i<8;i++)S.workers.push({...newWorker(),id:100+i,realm:R(),ageStage:'adult',hp:100});
  let create=(type,x,z,more={})=>{let b={id:S.seq++,type,x,z,realm:R(),progress:1,hp:100,level:1,rotation:0,...more};S.buildings.push(b);return b.id};
  create('forge',-5,4);
  const lever=create('lever',3,4,{on:false}),wire=create('redwire',4,4,{progress:0}),lamp=create('redlamp',5,4),direct=create('redlamp',3,3),grind=create('grinder',.5,4);
  for(const k of Object.keys(S.r))S.r[k]=0;
  window.openObjectives();
  return {lever,wire,lamp,direct,grind};
 });
 await panel.getByRole('button',{name:'Redstone workshop'}).click();
 await panel.getByRole('heading',{name:'Redstone workshop'}).waitFor();
 A.match(await panel.innerText(),/○ Light a wired lamp/);
 await panel.getByRole('button',{name:'Open Redstone plans'}).click();
 A.equal(await page.evaluate(()=>tab),'Redstone');
 await page.evaluate(id=>{closeModal();selectBuilding(id)},ids.lever);
 const selection=page.locator('#selection');
 const on=selection.getByRole('button',{name:'Switch on',exact:true});
 const off=selection.getByRole('button',{name:'Switch off',exact:true});
 await on.click();
 A.deepEqual(await page.evaluate(id=>[isPowered(S.buildings.find(b=>b.id===id)),!!S.progression.journal?.wiredLamp],ids.direct),[true,false]);
 await off.click();
 await page.evaluate(id=>{const wire=S.buildings.find(b=>b.id===id);wire.progress=1;objectsDirty=true},ids.wire);
 await on.click();
 await page.evaluate(id=>selectBuilding(id),ids.lamp);
 await selection.getByText('Powered · signal 13/15',{exact:true}).waitFor();
 await page.evaluate(id=>selectBuilding(id),ids.wire);
 await selection.getByRole('button',{name:'Rotate 90°',exact:true}).click();
 await selection.getByText('Unpowered',{exact:true}).waitFor();
 A.equal(await page.evaluate(id=>isPowered(S.buildings.find(b=>b.id===id)),ids.lamp),false);
 await selection.getByRole('button',{name:'Rotate 90°',exact:true}).click();
 A.equal(await page.evaluate(id=>isPowered(S.buildings.find(b=>b.id===id)),ids.lamp),true);
 await page.evaluate(id=>selectBuilding(id),ids.lamp);
 await selection.getByRole('button',{name:'Find powering lever'}).click();
 await selection.getByRole('button',{name:'Switch off',exact:true}).waitFor();
 A.equal(await page.evaluate(()=>S.progression.journal.wiredLamp),true);
 A.deepEqual(await page.evaluate(()=>{tickGrinders(25);return [S.r.gold,S.r.arrows,S.r.ore]}),[3,2,1]);
 await page.evaluate(()=>window.openObjectives());
 await panel.getByRole('button',{name:'Redstone workshop'}).click();
 A.match(await panel.innerText(),/✓ Make the circuit work/);
 if(process.env.BLOCKSHIRE_WORKSHOP_EVIDENCE)await page.screenshot({path:path.join(process.env.BLOCKSHIRE_WORKSHOP_EVIDENCE,mobile?'workshop-phone.png':'workshop-desktop.png')});
 await panel.getByRole('button',{name:'Collect 4 redstone'}).click();
 A.equal(await page.evaluate(()=>S.r.redstone),4);
 await page.reload();
 await page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
 await page.evaluate(()=>{speed=0;closeModal();window.openRedstoneWorkshop()});
 A.match(await panel.innerText(),/Workshop supply reward collected/);
 A.equal(await panel.getByRole('button',{name:'Collect 4 redstone'}).count(),0);
 A.deepEqual(await page.evaluate(()=>[S.version,S.r.redstone,window.claimRedstoneWorkshop()]),[2,4,false]);
 A.deepEqual(errors,[]);
});
