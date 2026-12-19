'use strict';
const {before,after,test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.join(__dirname,'..'),files=new Set(fs.readdirSync(root).filter(n=>/^[a-z0-9.-]+\.(?:html|js|css|svg|webp)$/.test(n)));
let server,browser,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(name)&&!/^music\/(morning-at-the-mill|lanterns-by-the-river|across-the-meadow|embers-in-the-hall)\.mp3$/.test(name))return res.writeHead(404).end();
  let data=fs.readFileSync(path.join(root,name));
  const kind={mp3:'audio/mpeg',html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'}[name.split('.').at(-1)],head={'Content-Type':kind,'Accept-Ranges':'bytes','Cache-Control':'no-store'};
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(range){const start=Number(range[1]),end=Math.min(data.length-1,range[2]?Number(range[2]):data.length-1);head['Content-Range']='bytes '+start+'-'+end+'/'+data.length;data=data.subarray(start,end+1)}
  res.writeHead(range?206:200,{...head,'Content-Length':data.length}).end(data);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--mute-audio','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
for(const mobile of [false,true])test('Original soundtrack starts lazily, shuffles without repeats, and plays through browser media '+(mobile?'on phone':'on desktop'),{timeout:90000},async t=>{
 const c=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1300,height:760},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
 t.after(()=>c.close());
 await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await c.addInitScript(()=>{
   let voices=0;const oscStart=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(...args){voices++;return oscStart.apply(this,args)};
   window.__voiceCount=()=>voices;
   const Play=window.Audio;
   window.Audio=new Proxy(Play,{construct(target,args){const media=Reflect.construct(target,args);(window.__audioTest??=[]).push(media);return media}});
   let hidden=false;Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});
   window.__setHidden=next=>{hidden=next;document.dispatchEvent(new Event('visibilitychange'))};
   localStorage.setItem('blockshire-save-v2-background','off');
 });
 const p=await c.newPage(),errors=[],hits=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/music/'))hits.push(r.url())});
 const act=el=>mobile?el.tap():el.click();
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 assert.equal(hits.length,0);assert.equal(await p.evaluate(()=>window.__audioTest?.length||0),0);
 await act(p.locator('#beginGuided'));await p.locator('#modal.show').waitFor({state:'hidden'});
 await p.waitForFunction(()=>window.__audioTest?.[0]?.readyState>=2&&window.__audioTest[0].currentTime>.15);
 assert.equal(new Set(hits).size,1);assert.equal(await p.evaluate(()=>__audioTest.length),1);
 if(mobile){await act(p.locator('#mobileNav [data-mobile-tab=tools]'));await act(p.locator('#phoneMenuSettings'))}
 else await act(p.locator('#quickSettings'));
 let track=p.locator('#currentMusicTrack');
 if(!await track.isVisible())await act(p.getByRole('button',{name:'Audio',exact:true}));
 await track.waitFor();
 const next=p.getByRole('button',{name:'Next track',exact:true});
 const titles=[await track.innerText()];
 for(let i=0;i<4;i++){
  await act(next);const title=await track.innerText();assert.notEqual(title,titles.at(-1));titles.push(title);
 }
 assert.equal(new Set(titles.slice(0,4)).size,4);
 assert((await next.boundingBox()).height>=44);
 await p.waitForFunction(()=>__audioTest[0].readyState>=2&&__audioTest[0].currentTime>.15);
 const last=await track.innerText();
 await p.evaluate(()=>{const m=__audioTest[0];m.currentTime=m.duration-.08});
 await p.waitForFunction(old=>BlockshireAudio.track!==old,last,{timeout:9000});
 await p.waitForFunction(()=>__audioTest[0].readyState>=2&&!__audioTest[0].paused);
 await p.evaluate(()=>__setHidden(true));assert.equal(await p.evaluate(()=>__audioTest[0].paused),true);
 await p.evaluate(()=>__setHidden(false));await p.waitForFunction(()=>!__audioTest[0].paused);
 const toggle=p.locator('#musicToggle');await act(toggle);
 assert.equal(await p.evaluate(()=>__audioTest[0].paused),true);assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 const prior=hits.length;await act(next);await p.waitForTimeout(380);assert.equal(hits.length,prior);
 const fx=await p.evaluate(()=>{
   const a=BlockshireAudio;a.updateScene({paused:false});
   const count=__voiceCount(),alert=a.sound('alert',.8),work=a.sound('chop',.5),after=__voiceCount();
   return {alert,work,createdVoices:after-count,prefs:a.settings};
 });
 assert.equal(fx.alert,true);assert.equal(fx.work,true);assert(fx.createdVoices>1);assert.equal(fx.prefs.effects,true);assert.equal(fx.prefs.music,false);
 const effects=p.locator('#effectsToggle');await act(effects);
 assert.equal(await p.evaluate(()=>BlockshireAudio.sound('alert',.8)),false);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 assert.deepEqual(await p.evaluate(()=>[BlockshireAudio.settings.music,BlockshireAudio.settings.effects]),[false,false]);assert.equal(hits.length,prior);assert.deepEqual(errors,[]);
});

test('Raid warning and combat stings use the music slider, do not overlap album playback, and recover',async t=>{
 const c=await browser.newContext({viewport:{width:1280,height:760},serviceWorkers:'block'});
 t.after(()=>c.close());
 await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await c.addInitScript(()=>{
  const ctor=window.Audio;window.Audio=new Proxy(ctor,{construct(target,args){const m=Reflect.construct(target,args);window.__album=m;return m}});
  let voices=0;const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){voices++;return start.apply(this,args)};
  window.__raidVoiceCount=()=>voices;
  localStorage.setItem('blockshire-audio-v1','{"music":true,"effects":false,"musicVolume":35}');
  let hidden=false;Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});
  window.__raidHide=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'))};
 });
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 assert.equal(await p.evaluate(()=>__raidVoiceCount()),0);
 await p.locator('#beginGuided').click();
 await p.waitForFunction(()=>window.__album?.currentTime>.12&&!__album.paused);
 const warning=await p.evaluate(()=>{
  audioUpdateAt=Infinity;
  const count=__raidVoiceCount(),pos=__album.currentTime;
  for(let i=0;i<4;i++)BlockshireAudio.updateScene({warning:true,danger:false,paused:false});
  return {paused:__album.paused,count:__raidVoiceCount()-count,pos};
 });
 assert.equal(warning.paused,true);assert.equal(warning.count,3,'one warning, even under repeated scene updates');
 await p.waitForFunction(pos=>!__album.paused&&__album.currentTime>pos,warning.pos);
 const combat=await p.evaluate(()=>{
  const before=__raidVoiceCount(),pos=__album.currentTime;
  BlockshireAudio.updateScene({warning:false,danger:true});
  return {paused:__album.paused,before,pos};
 });
 assert.equal(combat.paused,true);
 await p.waitForFunction(count=>__raidVoiceCount()>=count+4,combat.before);
 assert.equal(await p.evaluate(()=>__album.paused),true);
 const muted=await p.evaluate(()=>{BlockshireAudio.set('musicVolume',0);return __raidVoiceCount()});
 await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>__raidVoiceCount()),muted);
 await p.evaluate(()=>{BlockshireAudio.set('musicVolume',35);__raidHide(true)});
 const hidden=await p.evaluate(()=>__raidVoiceCount());await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>__raidVoiceCount()),hidden);
 await p.evaluate(()=>{__raidHide(false);BlockshireAudio.updateScene({danger:false,warning:false})});
 await p.waitForFunction(pos=>!__album.paused&&__album.currentTime>pos,combat.pos);
 assert.deepEqual(errors,[]);
});

test('A scheduled raid alarm waits for usable browser audio and never repeats between warning and attack',async t=>{
 const c=await browser.newContext({viewport:{width:1120,height:720},serviceWorkers:'block'});
 t.after(()=>c.close());
 await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await c.addInitScript(()=>{
  const write=AudioParam.prototype.setValueAtTime;let alarms=0;
  AudioParam.prototype.setValueAtTime=function(n,...args){if(Math.abs(n-349.23)<.001)alarms++;return write.call(this,n,...args)};
  window.__alarms=()=>alarms;
  localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":true,"effectsVolume":60}');
 });
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached'});
 await p.evaluate(()=>{audioUpdateAt=Infinity;BlockshireAudio.updateScene({raidAlert:'scheduled-raid:test1',warning:true,paused:false})});
 assert.deepEqual(await p.evaluate(()=>[__alarms(),BlockshireAudio.threatStatus.pending]),[0,true]);
 await p.locator('#beginGuided').click();
 await p.waitForFunction(()=>__alarms()===1&&BlockshireAudio.threatStatus.alarmPlayed);
 await p.evaluate(()=>{for(let i=0;i<8;i++)BlockshireAudio.updateScene({warning:false,danger:true,raidAlert:'scheduled-raid:test1'})});
 await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>__alarms()),1);
 await p.evaluate(()=>{BlockshireAudio.set('effectsVolume',0);BlockshireAudio.updateScene({warning:true,danger:false,raidAlert:'scheduled-raid:test2'})});
 await p.waitForTimeout(1150);
 assert.deepEqual(await p.evaluate(()=>[__alarms(),BlockshireAudio.threatStatus.pending]),[1,true]);
 await p.evaluate(()=>BlockshireAudio.set('effectsVolume',60));
 await p.waitForFunction(()=>__alarms()===2&&BlockshireAudio.threatStatus.alarmPlayed);
 assert.deepEqual(errors,[]);
});
