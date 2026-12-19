
const {test}=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {validSave}=require('../server/cloud-core.cjs');
const root=path.join(__dirname,'..'),seed=require('./fixtures/camp-road-pocket.json').snapshot;
const user={id:'test-villager',name:'Account Tester',email:'harness@example.test'};
const saved=(day,wood)=>({...structuredClone(seed),day,elapsed:600,offlineAt:Date.now(),offlineEligible:false,r:{...seed.r,wood},progression:{...seed.progression,guideWelcome:true,tutorialDismissed:true}});
const type={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',webp:'image/webp',mp3:'audio/mpeg'};
async function fixture(t,initial){
 const store={save:initial,revision:initial?1:0,gen:0,holder:null,writes:[],reads:0,claims:0,switches:0,renewals:0};
 const json=(res,code,data,headers={})=>res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store',...headers}).end(JSON.stringify(data));
 const server=http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname,method=req.method,account=req.headers.cookie?.includes('mockAccount=1');
  if(p==='/oauth/fixture'){res.writeHead(302,{'Set-Cookie':'mockAccount=1; Path=/; HttpOnly; SameSite=Lax',Location:'/?cpu=1'}).end();return}
  if(p.startsWith('/api/')){
   let b={};try{let raw='';for await(const chunk of req)raw+=chunk;if(raw)b=JSON.parse(raw)}catch(_){return json(res,400,{error:'invalid'})}
   const status=()=>({generation:store.gen,expiresAt:new Date(Date.now()+180000).toISOString(),revision:store.revision,updatedAt:new Date().toISOString()});
   if(p==='/api/cloud-session'){
    if(method==='GET')return store.sessionOutage?json(res,503,{error:'auth_unavailable'}):json(res,200,{user:account?user:null});
    if(b.action==='sign-in')return json(res,200,store.loginTarget||{url:'/oauth/fixture'});
    if(b.action==='sign-out')return json(res,200,{user:null},{'Set-Cookie':'mockAccount=; Path=/; Max-Age=0; HttpOnly'});
   }
   if(!account)return json(res,401,{error:'unauthorized'});
   if(p==='/api/cloud-lease'){
    if(method==='GET'){store.reads++;return req.headers['x-blockshire-client']===store.holder&&Number(req.headers['x-blockshire-generation'])===store.gen?json(res,200,status()):json(res,409,{error:'lease_lost',...status()})}
    if(b.action==='claim'){store.claims++;if(store.holder&&store.holder!==b.clientId)return json(res,409,{error:'already_playing',...status()});if(!store.holder){store.holder=b.clientId;store.gen++}return json(res,200,status())}
    if(b.action==='switch'){store.switches++;store.holder=b.clientId;store.gen++;return json(res,200,status())}
    if(!b.clientId||b.clientId!==store.holder||b.generation!==store.gen)return json(res,409,{error:'lease_lost',...status()});
    if(b.action==='renew'){store.renewals++;return json(res,200,status())}
    if(b.action==='release'){store.holder=null;return res.writeHead(204).end()}
   }
   if(p==='/api/cloud-save'){
    if(method==='GET')return store.save?json(res,200,{...status(),save:store.save}):json(res,404,{error:'no_save'});
    if(!b.clientId||b.clientId!==store.holder||b.generation!==store.gen)return json(res,409,{error:'lease_lost',...status()});
    if(b.baseRevision!==store.revision)return json(res,409,{error:'revision_conflict',...status()});
    if(!validSave(b.save))return json(res,422,{error:'invalid_save'});
    if(store.initialSaveOutage&&b.baseRevision===0)return json(res,503,{error:'cloud_unavailable'});
    if(store.rateLimitOnce){store.rateLimitOnce=false;return json(res,429,{error:'rate_limited'},{'Retry-After':'40'})}
    store.writes.push({base:b.baseRevision,who:b.clientId,wood:b.save.r.wood,body:b.save});store.save=b.save;store.revision++;
    return json(res,200,status())
   }
   return json(res,404,{error:'unknown'})
  }
  const file=p==='/'?'index.html':p.slice(1);if(!/^(?:music\/)?[a-z0-9.-]+\.(?:html|js|css|svg|mp3)$/i.test(file))return res.writeHead(404).end();
  const local=path.join(root,file);if(!fs.existsSync(local))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type[file.split('.').at(-1)]});fs.createReadStream(local).pipe(res)
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 t.after(async()=>{if(browser)await browser.close();await new Promise(ok=>{server.close(ok);server.closeAllConnections()})});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--disable-gpu','--disable-background-networking']});
 async function start({login=true,mobile=false,guest,hosted=false,width=390}={}){
  const ctx=await browser.newContext({viewport:mobile?{width,height:width===320?568:820}:{width:1120,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
  const gameOrigin=hosted?'https://blockshire.invalid':origin;
  await ctx.route('**/*',async r=>{
   const dest=new URL(r.request().url());
   if(dest.origin!==gameOrigin)return r.abort();
   if(!hosted)return r.continue();
   return r.fulfill({response:await r.fetch({url:origin+dest.pathname+dest.search,maxRedirects:0})});
  });
  if(login)await ctx.addCookies([{name:'mockAccount',value:'1',url:origin,httpOnly:true,sameSite:'Lax'}]);
  await ctx.addInitScript(guest=>{
   // These tests advance the simulation explicitly. A saved fixture can have
   // a merchant/encounter already due, which is genuine progress, not idle churn.
   const raf=requestAnimationFrame;
   let pausedAtFirstFrame=false;
   window.requestAnimationFrame=fn=>raf.call(window,t=>{
    if(!pausedAtFirstFrame&&fn.name==='frame'){pausedAtFirstFrame=true;speed=0}
    fn(t)
   });
   localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
   if(guest&&!localStorage.getItem('blockshire-save-v2'))localStorage.setItem('blockshire-save-v2',JSON.stringify(guest))
  },guest);
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(gameOrigin+(hosted?'/?cpu=1&offline=1':'/?cpu=1'),{waitUntil:'domcontentloaded'});
  const ready=()=>page.locator('#loading.hidden').waitFor({state:'attached',timeout:35000});
  await page.waitForFunction(()=>typeof cloud!=='undefined'&&!['checking','connecting','signing-in'].includes(cloud.mode)&&!cloud.starting);
  return {page,ctx,errors,ready}
 }
 return {store,start}
}
test('Existing account save wins, autosave coalesces meaningful changes, and explicit phone takeover stops PC', {timeout:120000},async t=>{
 const {store,start}=await fixture(t,saved(5,78));
 const pc=await start({login:false,guest:saved(27,777)}),p=pc.page;
 await p.getByRole('button',{name:'Continue with Google',exact:true}).click();
 await p.waitForFunction(()=>typeof cloud!=='undefined'&&cloud.ready&&cloud.revision===1,{},{timeout:40000});
 await pc.ready();
 await p.reload();
 await pc.ready(); // Existing HttpOnly session skips the sign-in UI on refresh.
 A.equal(await p.getByRole('button',{name:'Continue with Google',exact:true}).isVisible(),false);
 A.equal(await p.locator('#accountGate').isVisible(),false);
 await p.evaluate(()=>{speed=0;closeModal();openCloudSaves()});
 A.equal(await p.evaluate(()=>S.r.wood),78);A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).r.wood),777);
 await p.locator('#cloudSaveStatus').waitFor();
 A.equal(await p.locator('#cloudSaveStatus').textContent(),'Synced to your account.');
 await p.evaluate(async()=>{
  S.elapsed+=5;S.workers[0].x+=.1;saveGame(true);await cloudWrite();
 });
 A.equal(store.writes.length,0);
 await p.evaluate(async()=>{S.r.wood+=3;saveGame(true);S.r.wood+=2;saveGame(true);await cloudWrite()});
 A.equal(store.writes.length,1);A.equal(store.writes[0].wood,83);
 A.equal(Object.hasOwn(store.writes[0].body,'diagnosticLog'),false);
 await p.evaluate(async()=>{S.r.wood+=7;saveGame(true);await cloudWrite()});
 A.equal(store.writes.length,1); // The latest seven are local only.
 const phone=await start({mobile:true}),q=phone.page;
 await q.getByRole('heading',{name:'Already playing on another device',exact:true}).waitFor();
 await q.getByRole('button',{name:'Cancel',exact:true}).tap();
 A.equal(store.switches,0);
 A.equal(await q.evaluate(()=>{const before=S.elapsed;sim(.5);return S.elapsed-before}),0);
 await q.getByRole('button',{name:'Switch to this device',exact:true}).tap();
 await q.waitForFunction(()=>typeof cloud!=='undefined'&&cloud.ready&&S.r.wood===83);
 await phone.ready();A.equal(store.switches,1);
 // The second device says plainly whose village it opened, then gets out of the way.
 const hello=q.locator('#signedInNotice');await hello.waitFor();
 A.equal(await hello.locator('b').textContent(),'Welcome back, Account');
 A.match(await hello.locator('small').textContent(),/^Signed in\. Day 5 village loaded from your account\.$/);
 const box=await hello.boundingBox();A.ok(box.x>=0&&box.x+box.width<=390&&box.height<90,JSON.stringify(box));
 await hello.tap();A.equal(await hello.isVisible(),false);
 await p.evaluate(async()=>{cloud.pollAt=0;await cloudPoll({focus:true})});
 await p.getByRole('heading',{name:'Play paused on this device',exact:true}).waitFor();
 A.deepEqual(await p.evaluate(()=>{
  const before=S.elapsed;sim(.5);
  return [S.elapsed-before,JSON.parse(localStorage.getItem(cloudKey()+'-unsynced')).r.wood]
 }),[0,90]);
 A.equal(await p.getByText(/export|import/i).count(),0,'cloud saving replaces village files');
 await p.evaluate(async()=>{cloud.lastWrite=-Infinity;await cloudWrite()});
 A.equal(store.writes.length,1);A.equal(store.save.r.wood,83);A.ok(store.reads>0);A.equal(store.renewals,0);
 A.deepEqual(pc.errors,[]);A.deepEqual(phone.errors,[]);
});
test('First Google sign-in opens a fresh cloud world, leaves the old browser save unchanged, and respects rate limits', {timeout:120000},async t=>{
 const {store,start}=await fixture(t,null);const {page:p,ready,errors}=await start({login:false,mobile:true,guest:saved(9,155)});
 await p.getByRole('heading',{name:'Blockshire',exact:true}).waitFor();
 const signIn=p.getByRole('button',{name:'Continue with Google',exact:true});
 await signIn.waitFor();
 A.equal(await p.evaluate(()=>{const before=S.elapsed;sim(.5);return S.elapsed-before}),0);
 A.equal(await p.locator('#view').isVisible(),false);
 await p.waitForFunction(()=>document.activeElement.id==='accountGateGoogle');
 const bounds=await signIn.boundingBox();A.ok(bounds.width>180&&bounds.height>=44&&bounds.x+bounds.width<=390);
 const old=await p.evaluate(()=>localStorage.getItem(KEY));
 const defaultWood=await p.evaluate(()=>initial().r.wood);
 A.equal(store.writes.length,0);
 await signIn.tap();
 await p.waitForFunction(()=>typeof cloud!=='undefined'&&cloud.ready&&cloud.revision===1,{},{timeout:40000});
 await ready();
 A.equal(store.writes.length,1);A.equal(store.writes[0].base,0);A.equal(store.save.r.wood,defaultWood);A.equal(store.save.day,1);
 A.equal(await p.evaluate(()=>localStorage.getItem(KEY)),old);
 store.rateLimitOnce=true;
 await p.evaluate(async()=>{speed=0;S.r.wood+=15;saveGame(true);cloud.lastWrite=-Infinity;await cloudWrite()});
 A.equal(store.writes.length,1);
 const retry=await p.evaluate(async()=>{const remaining=cloud.retryAt-Date.now();cloud.lastWrite=-Infinity;await cloudWrite();return remaining});
 A.ok(retry>30000&&retry<=40000);A.equal(store.writes.length,1);
 await p.evaluate(async()=>{cloud.retryAt=0;cloud.lastWrite=-Infinity;await cloudWrite()});
 A.equal(store.writes.length,2);A.equal(store.save.r.wood,defaultWood+15);
 A.equal(await p.evaluate(()=>localStorage.getItem(KEY)),old);
 A.deepEqual(errors,[]);
});


test('Small page-hide saves once; oversized keepalive defers; a conflicting account save is never overwritten',{timeout:110000},async t=>{
 const {store,start}=await fixture(t,saved(6,71));
 const {page:p,ready,errors}=await start();
 await ready();
 A.equal(await p.getByRole('button',{name:'Continue with Google',exact:true}).isVisible(),false);
 await p.evaluate(()=>{speed=0;S.r.wood=72;saveGame(true);window.dispatchEvent(new PageTransitionEvent('pagehide'))});
 await p.waitForFunction(()=>cloud.revision===2);
 A.equal(store.writes.length,1);A.equal(store.save.r.wood,72);
 await p.evaluate(async()=>{
  cloud.lastWrite=-Infinity;S.testPadding='x'.repeat(68*1024);S.r.wood=75;saveGame(true);await cloudWrite({leaving:true})
 });
 A.equal(store.writes.length,1);
 // Simulate a canonical revision written since this device last read.
 store.save=saved(8,97);store.revision++;
 await p.evaluate(()=>{cloud.lastWrite=-Infinity;void cloudWrite()}).catch(()=>{});
 await p.waitForFunction(()=>typeof cloud!=='undefined'&&cloud.ready&&S.r.wood===97,{},{timeout:40000});
 await ready();
 A.equal(store.writes.length,1);A.equal(store.save.r.wood,97);
 const preserved=await p.evaluate(()=>JSON.parse(localStorage.getItem(cloudKey()+'-unsynced')).r.wood);
 A.equal(preserved,75);A.deepEqual(errors,[]);
});

test('Startup preserves a valid session through an outage and retries the first save before play',{timeout:100000},async t=>{
 const {store,start}=await fixture(t,null);
 store.sessionOutage=true;
 const {page:p,ctx,ready,errors}=await start({guest:saved(20,339)});
 const retry=p.getByRole('button',{name:'Try again',exact:true});
 await retry.waitFor();
 A.equal(await p.getByRole('button',{name:'Continue with Google',exact:true}).isVisible(),false);
 A.equal(await p.locator('#view').isVisible(),false);
 A.equal((await ctx.cookies()).find(c=>c.name==='mockAccount')?.value,'1');
 const original=await p.evaluate(()=>localStorage.getItem(KEY));
 store.sessionOutage=false;store.initialSaveOutage=true;
 await retry.click();
 await p.getByText('Your new village could not be saved yet. Try connecting again.').waitFor();
 A.equal(await p.locator('#view').isVisible(),false);
 A.equal(store.writes.length,0);
 A.equal((await ctx.cookies()).find(c=>c.name==='mockAccount')?.value,'1');
 store.initialSaveOutage=false;
 await retry.click();
 await ready();
 A.equal(store.writes.length,1);A.equal(store.save.day,1);
 A.equal(await p.evaluate(()=>localStorage.getItem(KEY)),original);
 A.equal(await p.getByRole('button',{name:'Continue with Google',exact:true}).isVisible(),false);
 A.deepEqual(errors,[]);
});

test('A hosted URL cannot use the local offline switch to bypass sign-in',{timeout:40000},async t=>{
 const {store,start}=await fixture(t,null);
 const {page:p,errors}=await start({login:false,hosted:true});
 await p.getByRole('button',{name:'Continue with Google',exact:true}).waitFor();
 A.equal(await p.locator('#view').isVisible(),false);
 A.equal(await p.evaluate(()=>cloudCanPlay()),false);
 A.equal(store.writes.length,0);
 A.deepEqual(errors,[]);
});

for(const mobile of [false,true])test('Settings opens a real Account screen and sign-out preserves the synced village · '+(mobile?'320px phone':'desktop'),{timeout:65000},async t=>{
 const {store,start}=await fixture(t,saved(9,129)),v=await start({mobile,width:320,guest:saved(40,800)}),p=v.page;
 await v.ready();
 await p.evaluate(()=>{speed=0;closeModal()});
 const act=locator=>mobile?locator.tap():locator.click();
 if(mobile){await act(p.locator('#mobileNav [data-mobile-tab=tools]'));await act(p.locator('#phoneMenuSettings'))}
 else await act(p.locator('#quickSettings'));
 const menu=p.getByRole('dialog',{name:'Settings',exact:true});
 await menu.getByRole('heading',{name:'Account',exact:true}).waitFor();
 await act(menu.getByRole('button',{name:/Manage account/}));
 const screen=p.getByRole('dialog',{name:'Account',exact:true});
 await screen.getByRole('heading',{name:'Google account',exact:true}).waitFor();
 A.equal(await screen.getByText(user.name,{exact:true}).count(),1);
 A.equal(await screen.getByText(user.email,{exact:true}).count(),1);
 A.equal(await screen.locator('#accountDeviceStatus').textContent(),'Playing on this device');
 A.equal(await screen.locator('#cloudSaveStatus').getAttribute('data-sync-state'),'ready');
 A.ok(Number.isFinite(Date.parse(await screen.locator('#accountLastSync').getAttribute('datetime'))));
 A.equal(await screen.getByRole('button',{name:/import|reset|switch to this device/i}).count(),0);
 const geometry=await screen.evaluate(el=>{
  const card=el.querySelector('.account-card'),r=card.getBoundingClientRect(),sign=el.querySelector('button[onclick="cloudSignOut()"]');
  return [r.left>=0&&r.right<=innerWidth,card.scrollWidth<=card.clientWidth+1,sign.getBoundingClientRect().height]
 });
 A.ok(geometry[0]&&geometry[1]&&geometry[2]>=(mobile?44:42),JSON.stringify(geometry));
 await p.evaluate(()=>{S.r.wood+=5;saveGame(true)});
 await screen.getByText('Changes saved in this browser. Cloud sync is pending.',{exact:true}).waitFor();
 await p.evaluate(async()=>{cloud.lastWrite=-Infinity;await cloudWrite()});
 await screen.getByText('Synced to your account.',{exact:true}).waitFor();
 await act(screen.getByRole('button',{name:'Back to settings',exact:true}));
 await act(menu.getByRole('button',{name:/Manage account/}));
 await act(screen.getByRole('button',{name:'Sign out',exact:true}));
 await p.getByRole('button',{name:'Continue with Google',exact:true}).waitFor();
 A.equal(store.holder,null);
 A.equal(store.save.r.wood,134);
 A.equal((await v.ctx.cookies()).some(c=>c.name==='mockAccount'),false);
 A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).r.wood),800);
 A.deepEqual(v.errors,[]);
});

test('Walk pack, workshop limits, actual realm journal and Golem changes cross devices without navigation churn',{timeout:90000},async t=>{
 const {store,start}=await fixture(t,saved(6,85));
 const pc=await start(),p=pc.page;await pc.ready();
 const stable=await p.evaluate(async()=>{
  speed=0;closeModal();
  const baseline=cloudDigest(S),w=S.workers[0];
  S.elapsed+=1.2;S.time+=.01;w.x+=.11;w.route=[{x:w.x,z:w.z+.1}];w.routeKey='only-navigation';w.waitReason='Finding a safe route';
  const motion=cloudDigest(S)===baseline;
  const changed=[];
  const record=fn=>{const before=cloudDigest(S);fn();changed.push(cloudDigest(S)!==before)};
  record(()=>S.walkBag={wood:3});
  record(()=>{const site=S.buildings[0];site.refining={target:{planks:{mode:'amount',value:15}},orders:{},reserve:{wood:4}}});
  record(()=>{S.progression.journal.testDurableProgress=true});
  record(()=>{S.realmGovernment.regional||=regionalWorld();S.realmGovernment.regional.factions[0].relation=31});
  record(()=>S.golems=[{id:906,x:5,z:6,settlementId:0,realm:'Overworld',hp:72,careAllowed:false}]);
  record(()=>{w.reserveDefenceApproved=true});
  saveGame(true);await cloudWrite();
  return {motion,changed};
 });
 A.deepEqual(stable,{motion:true,changed:[true,true,true,true,true,true]});
 A.equal(store.writes.length,1);A.equal(store.writes[0].body.walkBag.wood,3);
 const phone=await start({mobile:true}),q=phone.page;
 await q.getByRole('button',{name:'Switch to this device',exact:true}).tap();
 await phone.ready();
 const restored=await q.evaluate(()=>[S.walkBag.wood,S.buildings[0].refining.target.planks.value,S.progression.journal.testDurableProgress,
  S.realmGovernment.regional.factions[0].relation,S.golems.find(g=>g.id===906)?.hp,S.workers[0].reserveDefenceApproved]);
 A.deepEqual(restored,[3,15,true,31,72,true]);
 A.deepEqual(pc.errors,[]);A.deepEqual(phone.errors,[]);
});

test('Hosted splash follows the configured Neon continuation into Google without leaking the init token to a new destination',{timeout:50000},async t=>{
 const {store,start}=await fixture(t,null);
 const providerOrigin='https://account-check.neonauth.ap-southeast-2.aws.neon.tech';
 const providerPath='/game/auth/sign-in/social/init';
 const google='https://accounts.google.com/o/oauth2/v2/auth?client_id=synthetic-app';
 store.loginTarget={url:providerOrigin+providerPath+'?token=local-test-init',providerOrigin,providerPath};
 const {page:p,ctx,errors}=await start({login:false,hosted:true});
 const hops=[];
 await ctx.route('https://accounts.google.com/**',r=>{hops.push(r.request().url());return r.fulfill({status:200,body:'Google authorization fixture',contentType:'text/plain'})});
 await ctx.route(providerOrigin+'/**',r=>{hops.push(r.request().url());return r.fulfill({status:200,contentType:'text/html',body:'<meta http-equiv="refresh" content="0;url='+google+'">'})});
 await p.getByRole('button',{name:'Continue with Google',exact:true}).click();
 await p.waitForURL(google);
 A.deepEqual(hops,[store.loginTarget.url,google]);
 A.equal(store.writes.length,0);A.deepEqual(errors,[]);
});
