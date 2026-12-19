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

test('Iron Farm is gated, can be built through the normal game build path, and stops safely',async t=>{
 const {page,errors}=await boot(t,true);
 const checks=await page.evaluate(()=>{
   const old=techLocked('ironfarm');
   S.progression.chapter=3;
   const research=techLocked('ironfarm');
   researchState().done.engineering=true;
   const needsSmelter=techLocked('ironfarm');
   S.buildings.push({id:S.seq++,type:'smelter',x:-6,z:1,realm:R(),progress:1,hp:100,level:1,rotation:0});
   const unlocked=techLocked('ironfarm');
   // Its parts come from a Workshop, so one must stand before it can be placed.
   S.buildings.push({id:S.seq++,type:'redstoneworkshop',x:-6,z:9,realm:R(),progress:1,hp:100,level:1,rotation:0});navRevision++;
   const farmCard=specs.ironfarm;
   Object.assign(S.r,{wood:55,stone:60,iron:7,redstone:26,gold:132,ore:12});
   let site;
   for(let x=-23;x<23&&!site;x+=.5)for(let z=-21;z<20&&!site;z+=.5)if(!canBuild('ironfarm',x,z))site={x,z};
   const built=site&&build('ironfarm',site.x,site.z);
   if(!built)return {old,research,needsSmelter,unlocked,built};
   const farm=buildings().find(b=>b.type==='ironfarm');
   const limit=buildLimit("ironfarm");
   farm.progress=1;
   const lever={id:S.seq++,type:'lever',x:farm.x+specs.ironfarm.size/2+specs.lever.size/2,z:farm.z,realm:R(),progress:1,hp:100,level:1,on:false};
   S.buildings.push(lever);
   const quantities=()=>({ore:S.r.ore,wood:S.r.wood,iron:S.r.iron,t:farm.ironFarmTime});
   const before=quantities();tickGrinders(40);const off=quantities();
   window.toggleLever(lever.id);
   tickGrinders(34);const prime=quantities();
   tickGrinders(2);const produced=quantities();
   S.r.ore=8;tickGrinders(40);const reserve=quantities();
   S.r.ore=20;S.r.iron=24;tickGrinders(40);const target=quantities();
   const panel=document.createElement('div');renderSelectionContent(panel);
   const imported=hydrateSave(JSON.parse(JSON.stringify(S)));
   return {old,research,needsSmelter,unlocked,built,limit,before,off,prime,produced,reserve,target,
     electrical:isPowered(farm),imported:imported.buildings.some(b=>b.type==='ironfarm'),inspector:panel.textContent};
 });
 A.match(checks.old,/Chapter IV/);A.match(checks.research,/Engineering/);A.match(checks.needsSmelter,/Smelter/);
 A.equal(checks.unlocked,'');A.equal(checks.built,true);A.equal(checks.electrical,true);
 A.deepEqual(checks.off,checks.before);A.deepEqual(checks.prime,{...checks.before,t:34});
 A.deepEqual(checks.produced,{ore:checks.before.ore-3,wood:checks.before.wood-2,iron:checks.before.iron+2,t:0});
 A.deepEqual(checks.reserve,{...checks.produced,ore:8});A.deepEqual(checks.target,{...checks.produced,ore:20,iron:24});
 A.match(checks.limit,/limit: 1/);A.equal(checks.imported,true);A.match(checks.inspector,/Iron target met/);A.deepEqual(errors,[]);
});

test('existing Mob grinder continues producing a small amount of gold, arrows and ore',async t=>{
 const {page,errors}=await boot(t);
 const actual=await page.evaluate(()=>{
  for(const k of Object.keys(S.r))S.r[k]=0;
  const grind={id:S.seq++,type:'grinder',x:4,z:4,realm:R(),progress:1,hp:100};
  const lever={id:S.seq++,type:'lever',x:6.5,z:4,realm:R(),progress:1,hp:100,on:true};
  S.buildings.push(grind,lever);tickGrinders(25);
  return {power:isPowered(grind),gold:S.r.gold,arrows:S.r.arrows,ore:S.r.ore,iron:S.r.iron||0};
 });
 A.deepEqual(actual,{power:true,gold:3,arrows:2,ore:1,iron:0});A.deepEqual(errors,[]);
});
