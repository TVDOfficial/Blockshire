'use strict';
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');

test('Diagnostics distinguishes idle woodcutters, real access, and exported route details on desktop and touch',{timeout:90000},async()=>{
 const root=path.join(__dirname,'..');
 const server=createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!mime||!/^[-a-z0-9.]+\.(html|js|css|svg|webp)$/i.test(file))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'}).end(readFileSync(path.join(root,file)))}catch{res.end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking']});
  for(const touch of [false,true]){
   const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1100,height:760},hasTouch:touch,isMobile:touch});
   try{
    await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
    const page=await context.newPage();
    await page.goto(origin+'/?cpu',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hidden'));
    await page.evaluate(()=>{
     closeModal();speed=0;backgroundFrozen=true;S.realm='Overworld';
     const rows=[
      ['Clover','Woodcutter','No available resources within gathering range'],
      ['Oak','Woodcutter','No available resources within gathering range'],
      ['Freya','Woodcutter','No available resources within gathering range'],
      ['Finn','Farmer','Checking routes to nearby resources'],
      ['Sage','Farmer','Waiting for storage: Food 500/500'],
      ['Jasper','Builder','Construction blocked · clear the front of Cottage'],
      ['Mira','Woodcutter','Clearing paused · bridge requested from mayor'],
      ['Luna','Builder','Workshop route blocked · trying another entrance'],
      ['Away','Builder','Construction blocked · clear access to Cottage','Nether']
     ];
     S.workers=rows.map(([name,role,waitReason,realm='Overworld'],i)=>({...S.workers[0],name,role,waitReason,realm,id:100+i,hp:100,age:23,x:2+i,z:1,sleepState:null}));
     S.buildings.push({id:905,type:'farm',realm:'Overworld',x:4,z:3,rotation:0,level:3,hp:100,progress:1});
     syncJobs();for(const w of S.workers)w.waitReason=rows[w.id-100][2];
     routeMetricsStartSerial=routeSerial;recentRouteProbes.length=0;routeMetrics.searches=2591;routeMetrics.failed=13;
     const w=S.workers[5],t={id:++routeSerial,started:performance.now(),realm:w.realm,context:{actor:w.id,role:w.role,from:{x:w.x,z:w.z},to:{x:12,z:-13}}};
     routePending.set(t.id,t);finishLandRoute(t,null);
     gameMenu()
    });
    const before=await page.evaluate(()=>JSON.stringify(S.workers.map(w=>[w.id,w.role,w.waitReason,w.carry])));
    const action=loc=>touch?loc.tap():loc.click();
    await action(page.getByRole('button',{name:/Diagnostics.*worker status/i}));
    const headings=Object.fromEntries(await page.locator('[data-diagnostic-group]').evaluateAll(es=>es.map(e=>[e.dataset.diagnosticGroup,e.firstElementChild.textContent])));
    assert.doesNotMatch(await page.locator('.game-metrics').innerText(),/Unsuccessful route probes|2591/);
    assert.deepEqual(headings,{access:'Confirmed access blocked · 1',bridge:'Waiting for a bridge · 1',capacity:'Waiting for storage space · 1',work:'No work or resources · 3'});
    const access=await page.locator('[data-diagnostic-group="access"]').innerText();
    assert.match(access,/Jasper.*Builder/);
    assert.doesNotMatch(access,/X 12, Z -13|unsuccessful probe/i);
    assert.equal(await page.getByRole('button',{name:'Locate Finn'}).count(),0);
    assert.equal(await page.getByRole('button',{name:'Locate Luna'}).count(),0);
    assert.match(await page.locator('[data-diagnostic-group="capacity"]').innerText(),/Food 500\/500/);
    assert.equal(await page.getByRole('button',{name:'Locate Away'}).count(),0);
    const report=await page.evaluate(()=>diagnosticReport().state);
    assert.equal(report.pathfinding.scope,'since-load-or-clear');
    assert.ok(report.pathfinding.failed>=14&&report.pathfinding.searches>=2591);
    assert.deepEqual(report.workerActivity.checking.map(w=>w.name),['Finn','Luna']);
    assert.deepEqual(report.pathfinding.recentUnsuccessfulProbes.find(p=>p.actor===105)?.to,{x:12,z:-13});
    assert.deepEqual(report.workerActivity.work.map(w=>w.name),['Clover','Oak','Freya']);
    assert.equal(await page.evaluate(()=>JSON.stringify(S.workers.map(w=>[w.id,w.role,w.waitReason,w.carry]))),before);
    await action(page.getByRole('button',{name:'Locate Jasper'}));
    assert.deepEqual(await page.evaluate(()=>selected),{kind:'worker',id:105});
   }finally{await context.close()}
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
