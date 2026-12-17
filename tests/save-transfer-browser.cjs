'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.BLOCKSHIRE_PLAYWRIGHT?path.resolve(process.env.BLOCKSHIRE_PLAYWRIGHT):'playwright');
const {gzipSync}=require('node:zlib');
const codec=require('../save-code.js');
const origin='http://127.0.0.1:8873';
const KEY='blockshire-save-v2',UNDO=KEY+'-transfer-backup';
const files=new Set(['index.html','game.js','audio.js','tree-lod.js','walk-ui.css','phone-ui.css','arrival-ui.css','save-transfer.css','save-code.js','save-transfer-ui.js','save-preview.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const artifacts=process.env.BLOCKSHIRE_TRANSFER_ARTIFACTS;
function fixture(){
  return {version:2,day:2,time:8,elapsed:60,realm:'Overworld',
    r:{food:9,wood:11,gold:25},owned:{Overworld:['0,0']},tutorialIntroduced:true,
    workers:[{id:1,realm:'Overworld',name:'Older Rowan',x:0,z:1,role:'Idle',hp:100,phase:'seek'}],buildings:[],log:['Older village opened.']};
}
const file=process.env.BLOCKSHIRE_DAY5_EXPORT;
if(!file)throw Error('Set BLOCKSHIRE_DAY5_EXPORT to the separate disposable played export, not a personal save.');
const donor=JSON.parse(fs.readFileSync(file,'utf8'));
const recipient=fixture();
const packed=raw=>'BS1.'+gzipSync(raw).toString('base64url');
async function screen(page,name){
  if(!artifacts)return;
  fs.mkdirSync(artifacts,{recursive:true});
  await page.screenshot({path:path.join(artifacts,name+'.png'),timeout:30000});
}
const world=async page=>page.evaluate(()=>{
  const f=S.realmGovernment?.regional?.factions;
  return {day:S.day,rank:S.realmGovernment?.rank??0,chapter:S.progression.chapter,pop:S.workers.length,kills:S.kills,
    r:S.r,owned:S.owned,types:S.buildings.map(b=>[b.id,b.type,b.x,b.z,b.level,b.progress]),roads:S.roads.map(r=>[r.x,r.z,r.type]),
    people:S.workers.map(w=>[w.id,w.name,w.role,w.homeId]), discovered:f?f.filter(x=>x.discovered).map(x=>x.name):[]};
});
const refs=page=>page.evaluate(key=>({
  active:localStorage.getItem(key),backup:localStorage.getItem(key+'-transfer-backup'),reset:localStorage.getItem(key+'-backup'),location:location.href
}),KEY);
const simple=s=>({day:s.day,rank:s.realmGovernment?.rank??0,chapter:s.progression.chapter,pop:s.workers.length,kills:s.kills,
  r:s.r,owned:s.owned,types:s.buildings.map(b=>[b.id,b.type,b.x,b.z,b.level,b.progress]),roads:s.roads.map(r=>[r.x,r.z,r.type]),
  people:s.workers.map(w=>[w.id,w.name,w.role,w.homeId]),discovered:s.realmGovernment.regional.factions.filter(x=>x.discovered).map(x=>x.name)});
async function pause(page){
  if(await page.locator('#modal.show').isVisible()){
    const fresh=page.locator('#dialog').getByRole('button',{name:'Play without tips',exact:true});
    if(await fresh.isVisible())await fresh.click();
    else await page.keyboard.press('Escape');
  }
  const pause=page.locator('button[data-speed="0"]:visible').first();
  await pause.click();
}
async function saveMenu(page){
  const open=page.locator('#quickSettings:visible');
  if(await open.count())await open.click();
  else{
    await page.locator('button[data-mobile-tab="tools"]:visible').click();
    await page.locator('#phoneMenuSettings:visible').click();
  }
  await page.locator('#dialog').getByRole('button',{name:/Save & world management/i}).click();
}
async function moveMenu(page){
  await saveMenu(page);await page.locator('#dialog').getByRole('button',{name:/Move to another device/i}).click();
}
async function receive(page){
  await moveMenu(page);await page.getByRole('button',{name:'Receive: paste a code',exact:true}).click();
}
async function awaitBoot(page){
  await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hidden'),null,{timeout:45000});
  await pause(page);
}
async function layout(page){
  const state=await page.evaluate(()=>{
    const dialog=document.querySelector('#dialog');
    const w=innerWidth,h=visualViewport.height;
    const rect=dialog.getBoundingClientRect();
    const buttons=[...dialog.querySelectorAll('button')].filter(b=>b.getClientRects().length);
    const accept=buttons.filter(b=>!b.disabled).map(e=>({h:e.getBoundingClientRect().height,w:e.getBoundingClientRect().width,text:e.innerText}));
    return {w,h,rect:[rect.left,rect.right,rect.top,rect.bottom],chrome:document.documentElement.scrollWidth,content:dialog.scrollWidth,client:dialog.clientWidth,accept};
  });
  assert.ok(state.rect[0]>=-1&&state.rect[1]<=state.w+1,JSON.stringify(state));
  assert.ok(state.rect[2]>=-1&&state.rect[3]<=state.h+2,JSON.stringify(state));
  assert.ok(state.chrome<=state.w+1&&state.content<=state.client+1,JSON.stringify(state));
  assert.ok(state.accept.every(v=>v.h>=44&&v.w>=44),JSON.stringify(state.accept));
}
async function connectedBoot(page,click){
  const reload=page.waitForNavigation({waitUntil:'domcontentloaded',timeout:45000});
  await click();
  await reload;
  await awaitBoot(page);
}
async function prepareBrowser(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
  const unexpected=[],errors=[];
  async function open(viewport,raw,{blockClipboard=false,unsupported=false,desktop=false}={}){
    const ctx=await browser.newContext({viewport,isMobile:!desktop,hasTouch:!desktop,deviceScaleFactor:1,reducedMotion:'reduce'});
    await ctx.route('**/*',route=>{
      const u=new URL(route.request().url()),f=u.pathname.slice(1)||'index.html';
      if(u.origin===origin&&files.has(f))return route.fulfill({path:path.resolve(f),headers:{'Cache-Control':'no-store'}});
      if(u.origin!==origin)unexpected.push(u.origin);
      return route.abort();
    });
    await ctx.addInitScript(({input,key,blockClipboard,unsupported})=>{
      if(!localStorage.getItem(key)){
        localStorage.setItem(key,JSON.stringify(input));
        localStorage.setItem(key+'-backup',JSON.stringify({sentinel:'reset backup must not be overwritten'}));
        localStorage.setItem(key+'-background','off');
      }
      if(blockClipboard)Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('Clipboard denied in fixture');}}});
      if(unsupported)window.CompressionStream=undefined;
    },{input:raw,key:KEY,blockClipboard,unsupported});
    const page=await ctx.newPage();page.setDefaultTimeout(23000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/?cpu=1',{waitUntil:'domcontentloaded',timeout:42000});
    await awaitBoot(page);
    return {page,ctx};
  }
  return {browser,open,errors,unexpected};
}
async function assertMap(page,houses,buildings){
  const canvas=page.getByRole('img',{name:/Isometric preview of the incoming Overworld layout/});
  await canvas.waitFor();
  assert.match(await canvas.getAttribute('aria-label'),new RegExp(houses+' house.*'+buildings+' structure'));
  const result=await canvas.evaluate(el=>{
    const p=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    let gold=0,grass=0,water=0,house=0;
    for(let i=0;i<p.length;i+=4){
      const [r,g,b]=[p[i],p[i+1],p[i+2]];
      if(r===246&&g===212&&b===122)gold++;
      if(g>100&&g>r+15&&g>b+10)grass++;
      if(r===75&&g===130&&b===154)water++;
      if(r===185&&g===95&&b===67)house++;
    }
    return {gold,grass,water,house,ratio:el.clientWidth/el.clientHeight};
  });
  assert.ok(result.gold>12&&result.grass>1000&&result.ratio>2.1,JSON.stringify(result));
  if(houses)assert.ok(result.house>48&&result.water>48,JSON.stringify(result));
}
async function testModalInput(open){
  const {page,ctx}=await open({width:1280,height:850},recipient,{desktop:true});
  try{
    const quick=page.locator('#quickSettings');
    await quick.scrollIntoViewIfNeeded();
    const [gearWidth,gearHeight]=await quick.locator('svg').evaluate(e=>[e.getBoundingClientRect().width,e.getBoundingClientRect().height]);
    assert.ok(gearWidth===gearHeight&&gearWidth>=18&&gearWidth<=26,'Settings icon stays square and legible');
    await screen(page,'desktop-new-gear');
    const canvasPoint=await page.evaluate(()=>{
      for(const p of [[570,540],[550,470],[640,595],[570,415]])if(document.elementFromPoint(...p)?.id==='view')return p;
      throw Error('Desktop canvas not exposed');
    });
    await page.mouse.move(...canvasPoint);await page.mouse.down();
    assert.ok(await page.evaluate(()=>drag!==null));
    await page.evaluate(()=>window.gameMenu());
    const before=await page.evaluate(()=>[az,el,distance,...target,selected,S.buildings.length,S.roads.length]);
    assert.equal(await page.evaluate(()=>drag),null);
    await page.mouse.move(canvasPoint[0]+130,canvasPoint[1]+25,{steps:3});await page.mouse.up();
    await page.locator('.game-window-header').click({button:'right'});
    await page.getByRole('heading',{name:'Settings',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>[az,el,distance,...target,selected,S.buildings.length,S.roads.length]),before);
    const defaults=await page.evaluate(()=>{
      const event=(target)=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2});document.querySelector(target).dispatchEvent(e);return e.defaultPrevented;};
      return [event('#dialog'),event('#modal'),event('#view')];
    });
    assert.deepEqual(defaults,[true,true,true]);
    await page.keyboard.press('Escape');
    await page.mouse.move(...canvasPoint);await page.mouse.down({button:'right'});await page.mouse.move(canvasPoint[0]+90,canvasPoint[1]+35,{steps:3});await page.mouse.up({button:'right'});
    assert.notDeepEqual(await page.evaluate(()=>[az,el,distance,...target]),before.slice(0,6));
    await receive(page);
    assert.equal(await page.locator('#savePasteCode').evaluate(e=>e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2}))),true);
    console.log('Desktop gear and modal input: existing drag cancelled, no covered-world action, normal right drag restored, editable native context menu preserved.');
  }finally{await ctx.close();}
}
async function testRealInstall(open){
  const sender=await open({width:390,height:844},donor,{blockClipboard:true});
  let code;
  try{
    await moveMenu(sender.page);
    await sender.page.getByRole('button',{name:'Send: create a code',exact:true}).click();
    await sender.page.getByText('Code ready. Paste it on the other device.',{exact:true}).waitFor();
    code=await sender.page.getByLabel('Your village code',{exact:true}).inputValue();
    assert.match(code,/^BS1\.[A-Za-z0-9_-]+$/);
    await sender.page.getByRole('button',{name:'Copy code',exact:true}).click();
    await sender.page.getByText(/Code selected. Use your device/).waitFor();
    await layout(sender.page);
    await screen(sender.page,'day5-sender-390');
  }finally{await sender.ctx.close();}

  const {page,ctx}=await open({width:320,height:568},recipient);
  try{
    await receive(page);
    const field=page.getByLabel('Code to receive',{exact:true});
    assert.equal(await field.evaluate(e=>e===document.activeElement),true);
    for(let i=0;i<6;i++){await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.getElementById('dialog').contains(document.activeElement)),true);}
    await field.focus();
    // Smaller, keyboard-height viewport checks native modal resize geometry, not a physical phone keyboard.
    await page.setViewportSize({width:320,height:360});await page.waitForTimeout(160);
    await layout(page);await screen(page,'receiver-320-keyboard-height');
    const first=await refs(page);
    assert.equal(first.backup,null);
    await field.evaluate((el,limit)=>{
      const data=new DataTransfer();data.setData('text/plain','B'.repeat(limit+30));
      const e=new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true});
      if(el.dispatchEvent(e))throw Error('Oversized paste was not intercepted');
    },codec.limits.input);
    await page.getByRole('status').filter({hasText:/too large/}).waitFor();
    assert.equal(await field.inputValue(),'');
    const check=page.getByRole('button',{name:'Check code',exact:true});
    const incomplete=JSON.parse(JSON.stringify(donor)),wrongIds=JSON.parse(JSON.stringify(donor));
    for(const k of ['cost','gain','effects'])delete incomplete.council.pending.choices[0][k];
    wrongIds.council.pending.choices[0].ids=1;
    for(const input of ['BS1.invalid',code.slice(0,-9),packed(JSON.stringify(incomplete)),packed(JSON.stringify(wrongIds))]){
      await field.fill(input);await check.click();
      await page.getByRole('status').filter({hasText:/not a valid/}).waitFor();
      assert.equal(await field.getAttribute('aria-invalid'),'true');
      assert.ok(await page.locator('#reviewSaveCode').isHidden());
    }
    const bomb=packed(JSON.stringify({...fixture(),notes:' '.repeat(codec.limits.json+2000)}));
    await field.fill(bomb);await check.click();
    await page.getByRole('status').filter({hasText:/too large/}).waitFor();
    assert.deepEqual(await refs(page),first);
    const review=page.getByRole('button',{name:'Review replacement',exact:true});
    async function checkValid(){
      await field.fill(code);await check.click();await review.waitFor();
      await page.getByText('Day 5 · Chapter 2 · 4 villagers · 2 plots',{exact:true}).waitFor();
    }
    await checkValid();
    await assertMap(page,4,7);
    await page.locator('#transferMap').scrollIntoViewIfNeeded();
    await screen(page,'incoming-village-320');
    await field.fill('BS1.edited');assert.ok(await review.isHidden());
    assert.ok(await page.locator('#transferMap').isHidden());
    await checkValid();await review.click();
    await layout(page);
    await page.getByRole('heading',{name:'Replace your village?',exact:true}).waitFor();
    assert.equal(await page.locator('#cancelSaveTransfer').evaluate(e=>e===document.activeElement),true);
    assert.deepEqual(await refs(page),first);
    await screen(page,'receiver-320-confirm');
    await page.keyboard.press('Enter'); // Focus is on Cancel, never the destructive action.
    assert.deepEqual(await refs(page),first);assert.ok(await review.isHidden());
    await check.click();await review.click();
    const apply=page.getByRole('button',{name:'Replace village',exact:true});
    await page.evaluate(key=>{
      const real=Storage.prototype.setItem;
      window.fixtureRestoreSetItem=()=>{Storage.prototype.setItem=real;};
      Storage.prototype.setItem=function(k,v){
        if(k===key)throw new DOMException('Local test quota reached','QuotaExceededError');
        return real.call(this,k,v);
      };
    },UNDO);
    await apply.click();
    await page.getByRole('status').filter({hasText:/not enough local storage/}).waitFor();
    assert.deepEqual(await refs(page),first);
    await page.evaluate(key=>{
      window.fixtureRestoreSetItem();
      const real=Storage.prototype.setItem;
      window.fixtureRestoreSetItem=()=>{Storage.prototype.setItem=real;};
      Storage.prototype.setItem=function(k,v){
        if(k===key)throw new DOMException('Active save quota reached in fixture','QuotaExceededError');
        return real.call(this,k,v);
      };
    },KEY);
    await apply.click();
    await page.getByRole('status').filter({hasText:/Browser storage is unavailable/}).waitFor();
    assert.deepEqual(await refs(page),first);
    await page.evaluate(()=>window.fixtureRestoreSetItem());
    await page.setViewportSize({width:320,height:568});
    await connectedBoot(page,()=>apply.click());
    assert.deepEqual(await world(page),simple(donor));
    const installed=await refs(page);
    assert.equal(installed.reset,first.reset);
    assert.equal(JSON.parse(installed.backup).workers[0].name,'Older Rowan');
    assert.ok(!installed.location.includes('BS1.'));
    // The *played* export already has both a recorded decision and a real
    // pending vote. Read and resolve it through the normal game UI after import.
    await page.locator('#councilNotice').click();
    await page.getByRole('heading',{name:'A day of rest',exact:true}).waitFor();
    assert.equal(await page.locator('#dialog .council-choice').count(),3);
    const paid=page.getByRole('button',{name:/Share a modest meal/});
    await paid.click();
    const afterDecision=await refs(page),decided=JSON.parse(afterDecision.active);
    assert.equal(decided.r.food,donor.r.food-4);
    assert.equal(decided.r.gold,donor.r.gold);
    assert.equal(decided.council.pending,null);
    assert.equal(decided.council.history[0].choice,'Share a modest meal');
    assert.deepEqual(decided.council.history.slice(1),donor.council.history);
    assert.equal(afterDecision.backup,installed.backup);
    await saveMenu(page);
    await page.getByRole('button',{name:/Restore transfer backup/i}).click();
    await page.getByRole('heading',{name:'Restore the backup?',exact:true}).waitFor();
    assert.ok(await page.getByText('Day 2 · Chapter 1 · 1 villager · 1 plot',{exact:true}).isVisible());
    assert.deepEqual(await refs(page),afterDecision);
    await connectedBoot(page,()=>page.getByRole('button',{name:'Restore backup',exact:true}).click());
    const restored=await world(page),back=await refs(page);
    assert.equal(restored.day,2);assert.equal(restored.r.wood,11);assert.equal(restored.people[0][1],'Older Rowan');
    assert.equal(JSON.parse(back.backup).day,5);assert.equal(JSON.parse(back.backup).realmGovernment.rank,1);
    assert.equal(back.reset,first.reset);
    console.log('Actual Day 5 village imported and reversibly restored:',JSON.stringify({codeLength:code.length,imported:simple(donor),localRestore:restored,council:{title:decided.council.history[0].choice,foodSpent:donor.r.food-decided.r.food},layouts:['390×844 donor','320×568 recipient','320×360 keyboard-height'],outbound:0}));
  }finally{await ctx.close();}
}
async function testLegacy(open){
  const {page,ctx}=await open({width:740,height:350},recipient);
  try{
    await receive(page);
    const legacy={...fixture(),day:3,r:{food:8,wood:35,gold:25}};
    const f=page.getByLabel('Code to receive',{exact:true});
    await f.fill(await codec.encode(legacy));await page.getByRole('button',{name:'Check code',exact:true}).click();
    await assertMap(page,0,0);
    await page.locator('#transferMap').scrollIntoViewIfNeeded();
    await screen(page,'incoming-village-740-landscape');
    await page.getByRole('button',{name:'Review replacement',exact:true}).click();
    await layout(page);
    await screen(page,'legacy-landscape-confirm');
    await connectedBoot(page,()=>page.getByRole('button',{name:'Replace village',exact:true}).click());
    const after=await world(page);
    assert.equal(after.day,3);assert.equal(after.r.wood,35);assert.ok(Array.isArray(after.owned.Nether));assert.equal(after.chapter,0);
    console.log('Legacy v2 imported in a 740×350 touch profile and its dormant realms were normalized.');
  }finally{await ctx.close();}
}
// Optional additional proof: stage a clean git archive of an actual build
// predating Council (aa04556) and export from its normal Game menu, not a fixture.
async function testHistorical(browser,open,errors,unexpected){
  const legacyDir=process.env.BLOCKSHIRE_LEGACY_DIR;
  if(!legacyDir)return;
  const legacyOrigin='http://127.0.0.1:8874';
  const legacyFiles=new Set(['index.html','game.js','audio.js','hud-layout.js','simulation-clock.js',
    'pathfinding.worker.js','favicon.svg','logo.svg']);
  const legacyCtx=await browser.newContext({viewport:{width:1100,height:860},acceptDownloads:true});
  let raw,name;
  try{
    await legacyCtx.route('**/*',route=>{
      const req=new URL(route.request().url()),f=req.pathname.slice(1)||'index.html';
      if(req.origin===legacyOrigin&&legacyFiles.has(f))return route.fulfill({path:path.resolve(legacyDir,f)});
      if(req.origin!==legacyOrigin)unexpected.push(req.origin);
      return route.abort();
    });
    const page=await legacyCtx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(legacyOrigin+'/?cpu=1',{waitUntil:'domcontentloaded',timeout:42000});
    await awaitBoot(page);
    await page.locator('button[data-mobile-tab=tools]:visible').click();
    await page.locator('#mobileClockTools button[data-proxy=audioSettings]').click();
    await page.getByRole('button',{name:/Save management/i}).click();
    const download=page.waitForEvent('download');
    await page.getByRole('button',{name:/Export save/i}).click();
    const result=await download;name=result.suggestedFilename();
    raw=fs.readFileSync(await result.path(),'utf8');
    if(artifacts)fs.writeFileSync(path.join(artifacts,'historical-v2-aa04556.json'),raw);
  }finally{await legacyCtx.close();}
  const historical=JSON.parse(raw);
  assert.equal(historical.version,2);
  assert.ok(!Object.hasOwn(historical,'council'));
  assert.match(name,/^blockshire-day-\d+\.json$/);
  assert.ok(historical.workers.length>0);
  const code=await codec.encode(historical);
  const checked=JSON.parse((await codec.decode(code)).raw);
  assert.equal(checked.workers[0].name,historical.workers[0].name);
  assert.ok(!Object.hasOwn(checked,'council'));

  // Exercise both public entry points, in separate disposable recipient profiles.
  for(const transport of ['file','code']){
    const {page,ctx}=await open({width:390,height:844},recipient);
    try{
      if(transport==='file'){
        await saveMenu(page);
        const choose=page.waitForEvent('filechooser');
        await page.getByRole('button',{name:/Import save/i}).click();
        const chooser=await choose;
        let confirmText='';
        page.once('dialog',async d=>{confirmText=d.message();await d.accept()});
        await connectedBoot(page,()=>chooser.setFiles({name,mimeType:'application/json',buffer:Buffer.from(raw)}));
        assert.match(confirmText,/Replace current village/);
        assert.equal(JSON.parse((await refs(page)).reset).workers[0].name,'Older Rowan');
      }else{
        await receive(page);await page.getByLabel('Code to receive').fill(code);
        await page.getByRole('button',{name:'Check code',exact:true}).click();
        await page.getByRole('button',{name:'Review replacement',exact:true}).click();
        await connectedBoot(page,()=>page.getByRole('button',{name:'Replace village',exact:true}).click());
        assert.equal(JSON.parse((await refs(page)).backup).workers[0].name,'Older Rowan');
      }
      const after=await world(page);
      assert.equal(after.day,historical.day);
      assert.equal(after.people[0][1],historical.workers[0].name);
      for(const k of ['wood','stone','food','gold'])assert.equal(after.r[k],historical.r[k]);
      assert.deepEqual(after.owned,historical.owned);
      assert.deepEqual(await page.evaluate(()=>S.council.history),[]);
    }finally{await ctx.close();}
  }
  const digest=require('node:crypto').createHash('sha256').update(raw).digest('hex');
  console.log('Historical pre-Council v2 exported through archived Game menu and imported as JSON and as a code:',JSON.stringify({name,bytes:Buffer.byteLength(raw),sha256:digest}));
}

async function testUnsupported(open){
  const {page,ctx}=await open({width:360,height:740},recipient,{unsupported:true});
  try{
    await moveMenu(page);
    assert.ok(await page.getByRole('button',{name:'Send: create a code',exact:true}).isDisabled());
    assert.ok(await page.getByRole('button',{name:'Receive: paste a code',exact:true}).isDisabled());
    await page.getByRole('button',{name:'‹ Saved worlds',exact:true}).click();
    assert.ok(await page.getByRole('button',{name:/Export save/}).isVisible());
    assert.ok(await page.getByRole('button',{name:/Import save/}).isVisible());
    console.log('Existing JSON import/export remains available without compression support.');
  }finally{await ctx.close();}
}
(async()=>{
  const {browser,open,errors,unexpected}=await prepareBrowser();
  try{
    if(process.env.BLOCKSHIRE_TRANSFER_TEST==='input')await testModalInput(open);
    else{
      await testRealInstall(open);
      await testLegacy(open);
      await testModalInput(open);
      await testHistorical(browser,open,errors,unexpected);
      await testUnsupported(open);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
