'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'), {chromium}=require('playwright'),
 path=require('node:path'), http=require('node:http'), fs=require('node:fs');
const root=path.join(__dirname,'..'), baseline=process.env.BLOCKSHIRE_SPACING_BASELINE, evidence=process.env.BLOCKSHIRE_SPACING_SHOTS,
 fixture=require('./fixtures/town-hall-supplies.json'), types={html:'text/html',js:'application/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
test('panel spacing and production defaults on desktop and both phone widths',{timeout:150000},async()=>{
 const routes={candidate:root,...(baseline&&{baseline})};
 const server=http.createServer((req,res)=>{
  const m=/^\/(candidate|baseline)\/([\w.-]*)$/.exec(new URL(req.url,'http://localhost').pathname),file=m?.[2]||'index.html';
  if(!m||!types[file.split('.').at(-1)])return res.writeHead(404).end();
  const f=path.join(routes[m[1]],file);
  if(!fs.existsSync(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)],'Cache-Control':'no-store'});fs.createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,report={};
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']});
  for(const [which,width,height] of [['candidate',1200,800],['candidate',390,844],['candidate',320,640],...(baseline?[['baseline',1200,800],['baseline',320,640]]:[])]){
   const touch=width<500,c=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block'}),
      p=await c.newPage(),errors=[];
   p.setDefaultTimeout(8000);
   p.on('pageerror',e=>errors.push(e.message));
   const act=sel=>touch?p.locator(sel).tap():p.locator(sel).click();
   await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await p.addInitScript(save=>{
    const k='blockshire-save-v2';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(save));
    localStorage.setItem(k+'-background','off');localStorage.setItem(k+'-graphics','{"preset":"Low"}');
   },fixture);
   await p.goto(origin+'/'+which+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
   await p.locator('#loading.hidden').waitFor({state:'attached'});
   await p.evaluate(()=>{
    speed=0;closeModal();S.time=13;S.progression.tutorialDismissed=true;navRevision++;
    S.r.wood=80;S.r.stone=50;S.r.ore=30;S.storageMaterialLimits={...S.storageMaterialLimits,planks:25};
    const put=(id,type,x,z,extra={})=>S.buildings.push({id,type,x,z,realm:R(),hp:100,progress:1,level:1,rotation:0,...extra});
    put(201,'lever',6,3,{on:true});put(202,'redwire',7,3);put(203,'redlamp',8,3);put(204,'sawmill',-6,3);put(205,'cartwright',6,-4);
    S.seq=Math.max(S.seq,210);renderUI();
   });
   const key=which+'-'+width, data=report[key]={};
   const shot=async name=>{
    if(!evidence)return;
    await fs.promises.mkdir(evidence,{recursive:true});
    if(width===390&&!['wire','sawmill'].includes(name))return;
    await p.screenshot({path:path.join(evidence,key+'-'+name+'.png')});
   };
   const rect=async selector=>p.locator(selector).first().evaluate(el=>{
    const s=getComputedStyle(el),r=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();
    return {left:r.x,right:r.right,top:r.y,bottom:r.bottom,height:r.height,width:r.width,parentLeft:parent.x,parentRight:parent.right,
      padding:parseFloat(s.paddingLeft),gap:parseFloat(s.gap)||0,overflow:el.scrollWidth-el.clientWidth,client:el.clientHeight,scroll:el.scrollHeight};
   });
   const inScreen=(r,label)=>assert.ok(r.width>0&&r.left>=-1&&r.right<=width+1,label+': '+JSON.stringify(r));
   const shell=await rect('.top'),nav=await rect('#mobileNav');
   inScreen(shell,'top HUD');inScreen(nav,'main HUD');
   data.hud=[shell.overflow,nav.overflow];
   const rs=await rect('#questGuide');
   inScreen(rs,'quest tracker');data.quest=[rs.width,rs.overflow];
   await p.evaluate(()=>selectBuilding(202));
   await p.getByRole('button',{name:'Find powering lever',exact:true}).waitFor();
   const wire='#selection '+(which==='candidate'?'.redstone-signal':'.upgrade-box:has(button[onclick^="focusRedstoneSource"])');
   const sig=await rect(wire),locate=await rect(wire+' button[onclick^="focusRedstoneSource"]'),
       workshop=await rect(wire+' button[onclick="openRedstoneWorkshop()"]');
   data.wire={inset:sig.padding,height:locate.height,gap:Math.max(workshop.left-locate.right,workshop.top-locate.bottom)};
   if(which==='candidate'){
    const device=await rect(wire+' .redstone-device');
    assert.ok(sig.padding>=11&&data.wire.gap>=7&&device.top>=Math.max(locate.bottom,workshop.bottom)+7);
    assert.ok(locate.height>=(touch?44:38)-1);
    inScreen(sig,'redstone card');
   }
   await shot('wire');
   await p.evaluate(()=>selectBuilding(204));
   await p.getByRole('button',{name:'Set production limits',exact:true}).waitFor();
   await act('#selection button[onclick="openRefinerLimits(204)"]');
   await p.getByRole('heading',{name:'Sawmill limits',exact:true}).waitFor();
   const dlg='#dialog[data-window="refiner-limits"]', mode='#refiner-mode-planks', target='#refiner-target-planks', reserve='#refiner-reserve-wood';
   const frame=await rect(dlg), form=await rect(dlg+' .window-scroll'),label=await rect('label[for="refiner-reserve-wood"]'),inp=await rect(reserve),
     input=await rect(target),select=await rect(mode),footer=await rect(dlg+'>.window-actions');
   data.sawmill={width:frame.width,overflow:form.overflow,labelAbove:inp.top>=label.bottom+4,inputHeight:input.height,stacked:input.top>select.bottom,bodyBottom:form.bottom,footerTop:footer.top};
   await shot('sawmill');
   if(which==='baseline'){
    await c.close();
    continue;
   }
   inScreen(frame,'sawmill dialog');
   assert.ok(form.overflow<=1&&data.sawmill.labelAbove&&input.height>=43&&inp.height>=43&&footer.top>=form.bottom-1);
   assert.equal(data.sawmill.stacked,touch);
   assert.equal(await p.locator(target).inputValue(),'15','60% of the configured 25 storage');
   assert.equal(await p.locator(target).isDisabled(),true);
   assert.equal(await p.locator(mode+' option[value=default]').textContent(),'Default (15)');
   assert.equal(await p.locator(reserve).getAttribute('placeholder'),'30');
   assert.match(await p.locator(reserve+'-help').textContent(),/default of 30/);
   await p.locator(dlg+' .window-scroll').evaluate(el=>{el.scrollTop=el.scrollHeight});
   assert.equal((await rect(dlg+'>.window-actions')).top,footer.top,'footer stays in place while content scrolls');
   await p.locator(mode).selectOption('amount');
   await p.locator(target).fill('12');
   await p.locator('#refiner-order-planks').fill('2');
   await p.locator(reserve).fill('33');
   await act(dlg+' button[onclick="saveRefinerLimits()"]');
   assert.deepEqual(await p.evaluate(()=>S.buildings.find(b=>b.id===204).refining),{target:{planks:{mode:'amount',value:12}},reserve:{wood:33},minimum:{},orders:{planks:2}});
   await p.evaluate(()=>selectBuilding(205));
   const cart=await rect('#selection .transport-workshop');
   assert.ok(cart.padding>=11&&cart.overflow<=1);inScreen(cart,'Cartwright');
   await shot('cartwright');
   await act('#selection .transport-workshop button[onclick="openTransportStock(205)"]');
   const vals=await Promise.all(['wheelbarrow-min','wheelbarrow-max','cart-min','cart-max'].map(n=>p.locator('#transport-'+n).inputValue()));
   assert.deepEqual(vals,['1','1','1','1']);
   assert.equal(await p.locator('#transport-wheelbarrow-max option').count(),3);
   await p.evaluate(()=>{closeModal();window.inspectWorker(workers().find(w=>w.role!=='Mayor'&&w.role!=='Guard').id)});
   const scroll='#selection .worker-inspector',worker=await rect(scroll),head=await rect('#right>.sideHead'),foot=await rect('#right .worker-footer');
   inScreen(worker,'worker inspector');assert.ok(worker.padding>=11&&worker.overflow<=1&&worker.top>=head.bottom-1&&foot.top>=worker.bottom-1);
   await shot('worker');
   await act('#selection .worker-overview-jobs button');
   const picker=await rect('#selection .job-picker'),search=await rect('#selection .job-picker input'),close=await rect('#right #hideInfo');
   assert.ok(picker.overflow<=1&&picker.gap>=7&&search.height>=43&&close.height>=(touch?43:39),JSON.stringify({picker,search,close}));
   const roleFooter=await rect('#right .worker-footer');
   await p.locator(scroll).evaluate(el=>{el.scrollTop=el.scrollHeight});
   assert.equal((await rect('#right .worker-footer')).top,roleFooter.top,'profession footer stays pinned');
   await p.locator(scroll).evaluate(el=>{el.scrollTop=0});
   await shot('profession');
   await p.evaluate(()=>{window.gameHUD.dismiss();window.openGovernance()});
   await p.getByRole('button',{name:'Policies',exact:true}).waitFor();
   await act('#dialog button[onclick="setMayorTab(\'policies\')"]');
   const row=await rect('#dialog .gov-group .mayor-policy'),sw=await rect('#dialog .gov-group .mayor-switch'),gov=await rect('#dialog .window-scroll');
   assert.ok(row.overflow<=1&&gov.overflow<=1&&sw.height>=(touch?44:27)-1);
   data.worker=[worker.padding,picker.gap,search.height];data.governance=[gov.overflow,sw.height];
   await shot('governance');
   await p.evaluate(()=>{closeModal();window.openObjectives()});
   const journal=await rect('#dialog .window-scroll');
   assert.ok(journal.overflow<=1&&journal.padding>=13);inScreen(journal,'quest journal');
   await shot('journal');
   assert.deepEqual(errors,[]);
   await c.close();
  }
  console.log(JSON.stringify(report));
 }finally{await browser?.close();await new Promise(r=>{server.close(r);server.closeAllConnections()})}
});
