/* First-person hand and tools: size, clear aim point, blows, visibility and torch light.
   CHROMIUM_PATH=... node --test tests/first-person-equipment.test.cjs */
'use strict';
const assert=require('node:assert/strict'),{before,after,test}=require('node:test');
const {createServer}=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..')),mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,origin,browser;
before(async()=>{
 server=createServer((req,res)=>{
  const name=new URL(req.url,'http://loopback').pathname.slice(1)||'index.html';
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)]||'application/octet-stream','Cache-Control':'no-store'}).end(fs.readFileSync(path.join(root,name)))}
  catch(_){res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
});
after(async()=>{await browser?.close();await new Promise(r=>server.close(r))});

async function start(t,{width,height,touch=false,motion='no-preference',scale=1,time=12}){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:scale,hasTouch:touch,isMobile:touch,reducedMotion:motion});
 t.after(()=>context.close());const errors=[];
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await context.addInitScript(()=>{
  localStorage.setItem('blockshire-audio-v1','{"music":false,"effects":false}');
  // Without a lock the mouse stays free to press on the world, as on browsers that deny it.
  HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.reject(new DOMException('denied','NotAllowedError'));
  window.heldDraws=0;const clear=CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect=function(...a){if(this.canvas.id==='walkHeldTool')window.heldDraws++;return clear.apply(this,a)}
 });
 const p=await context.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'&&/Frame failed/.test(m.text()))errors.push(m.text())});
 await p.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await p.locator('#loading.hidden').waitFor({state:'attached',timeout:40000});
 await p.evaluate(time=>{speed=0;S.time=time;closeModal();playerStart()},time);
 await p.waitForFunction(()=>player?.firstPerson&&!$('walkHeldTool').hidden);
 return {p,errors,context}
}
// Draw exact moments of a blow, then read the real pixels back.
const studio=p=>p.evaluate(()=>{
 window.realDraw=drawWalkViewModel;window.drawWalkViewModel=()=>{};
 window.pose=(tool,t,worst=false)=>{
  const k=player.kit,now=performance.now();k.tool=tool;k.equipAt=k.equipFrom=null;k.strikeMs=1000;k.strikeAt=t===null?null:now-t*1000;
  Object.assign(walkView,{at:now,bob:worst?1.75:0,air:0,fall:0,landAt:-1e9,lagAz:az+(worst?.22:0),lagEl:el});
  player.walkDistance=worst?-Math.PI/2/2.35:0;walkView.walked=player.walkDistance;realDraw(now,true);
  const c=$('walkHeldTool'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,r=c.getBoundingClientRect(),q=c.width/r.width,w=innerWidth,h=innerHeight;
  const half=[Math.max(22,w*.06),Math.max(22,h*.06)],out={l:1e9,t:1e9,r:0,b:0,n:0,centre:0,cut:0,hash:0,sum:[0,0,0]};
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;if(d[i+3]<12)continue;
   const X=r.left+x/q,Y=r.top+y/q;out.n++;out.l=Math.min(out.l,X);out.r=Math.max(out.r,X);out.t=Math.min(out.t,Y);out.b=Math.max(out.b,Y);
   if(Math.abs(X-w/2)<half[0]&&Math.abs(Y-h/2)<half[1])out.centre++;if(x<2||y<2&&r.top>0)out.cut++;
   for(let j=0;j<3;j++)out.sum[j]+=d[i+j];out.hash=(out.hash*31+d[i]+x*7+y*13)>>>0}
  out.share=out.n/q/q/w/h;out.sum=out.sum.map(v=>v/out.n);out.sharp=q;return out
 }
});
const TOOLS=['pick','axe','sword','torch'];

for(const [name,width,height,touch] of [['desktop',1280,800,false],['portrait phone',390,844,true],['landscape phone',844,390,true],['small phone',360,640,true],['tablet',820,1180,true]])
test('held equipment is large, gripped at the lower right and never crosses the aim point · '+name,{timeout:90000},async t=>{
 const {p,errors}=await start(t,{width,height,touch});await studio(p);
 const hashes=new Set(),report={};
 for(const tool of TOOLS){
  const rest=await p.evaluate(tool=>pose(tool,null),tool);hashes.add(rest.hash);
  assert.ok(rest.share>.034&&rest.share<.13,tool+' fills '+rest.share.toFixed(3)+' of the screen');
  const tall=(rest.b-rest.t)/height,wide=(rest.r-rest.l)/width;
  assert.ok(tall>.25&&tall<.75&&wide>.22&&wide<.5,tool+' spans '+wide.toFixed(2)+' x '+tall.toFixed(2));
  assert.ok(rest.r>=width-2,'the sleeve enters from the screen edge');
  assert.ok(rest.l>width*.55&&rest.t>height*.25,'the resting item stays to the lower right');
  for(const worst of [false,true]){
   const swing=await p.evaluate(([tool,worst])=>{let centre=0,cut=0,l=1e9;const seen=new Set();for(let i=0;i<=24;i++){const q=pose(tool,i/24,worst);centre+=q.centre;cut+=q.cut;l=Math.min(l,q.l);seen.add(q.hash)}return {centre,cut,l,poses:seen.size}},[tool,worst]);
   assert.equal(swing.centre,0,tool+' covers the aim point during its blow'+(worst?' while sprinting and turning':''));
   assert.equal(swing.cut,0,tool+' is cut off by the edge of its own canvas');
   assert.ok(swing.poses>=20,'the blow is continuous');report[tool]=Math.round(swing.l/width*100)+'%'
  }
 }
 assert.equal(hashes.size,TOOLS.length,'each tool looks different');
 const layer=await p.evaluate(()=>{
  const css=getComputedStyle($('walkHeldTool')),c=$('walkHeldTool').getBoundingClientRect(),hit=document.elementFromPoint(innerWidth-30,innerHeight*.55);
  return {pointer:css.pointerEvents,z:+css.zIndex,hit:hit.id,part:c.width*c.height/innerWidth/innerHeight,jump:$('playerJump').offsetWidth?document.elementFromPoint($('playerJump').getBoundingClientRect().x+20,$('playerJump').getBoundingClientRect().y+20)?.closest('button')?.id:'playerJump'}
 });
 assert.equal(layer.pointer,'none');assert.ok(layer.z<0,'the hand is drawn beneath every control');assert.equal(layer.hit,'view');assert.equal(layer.jump,'playerJump');
 assert.ok(layer.part<.60,'canvas covers only the corner it needs: '+layer.part.toFixed(2));
 console.log(name,JSON.stringify({leftmost:report,canvas:+layer.part.toFixed(2)}));assert.deepEqual(errors,[])
});

test('item follows day, night and torch light, stays sharp at high density, and draws quickly',{timeout:90000},async t=>{
 const {p,errors}=await start(t,{width:1280,height:800,scale:2});await studio(p);
 const look=(tool,time)=>p.evaluate(([tool,time])=>{S.time=time;walkView.lightAt=-1e9;walkView.light=null;return pose(tool,null)},[tool,time]);
 const bright=q=>q.sum[0]+q.sum[1]+q.sum[2],day=await look('pick',12),night=await look('pick',1),torch=await look('torch',1);
 assert.equal(day.sharp,2);
 assert.ok(bright(night)<bright(day)*.62,'darker at night');assert.ok(bright(torch)>bright(night)*1.5,'a torch lights its own hand');
 assert.ok(torch.sum[0]>torch.sum[2]*1.6,'with a warm colour');
 const ms=await p.evaluate(()=>{const a=[];for(let i=0;i<150;i++){const n=performance.now();Object.assign(player.kit,{tool:'pick',strikeMs:1000,strikeAt:n-i*6});realDraw(n,true);a.push(performance.now()-n)}return a.sort((x,y)=>x-y)[75]});
 console.log('median held item draw',ms.toFixed(2)+' ms');assert.ok(ms<6,'median draw '+ms);
 const icons=await p.evaluate(()=>[...document.querySelectorAll('#walkKitPanel [data-walk-tool] .walk-tool-art')].map(s=>s.querySelectorAll('path').length));
 assert.equal(icons.length,4);assert.ok(icons.every(n=>n>40),'hotbar pictures are drawn from the voxel models');
 assert.deepEqual(errors,[])
});

// Stand the visitor in front of a deposit the pickaxe can mine.
const faceStone=p=>p.evaluate(()=>{
 for(const n of makeNodes(R()).filter(n=>n.type==='stone'&&validNode(n,true)).sort((a,b)=>dist2(a,player)-dist2(b,player)).slice(0,40))for(let i=0;i<8;i++){
  const a=i*Math.PI/4,x=n.x+Math.cos(a)*1.9,z=n.z+Math.sin(a)*1.9;if(!walkable(x,z))continue;
  Object.assign(player,{x,z,y:playerHeight(x,z)});az=Math.atan2(x-n.x,z-n.z);el=Math.atan2(player.y+1.48-ground(n.x,n.z)-.45,1.9);playerViewTarget();syncWalkKit(true);
  if(player.kit.aim.work?.id===n.id&&!player.kit.aim.reason)return n.id
 }
 throw Error('no reachable stone')
});
const openWorld=p=>p.evaluate(()=>{for(const [a,b] of [[.62,.48],[.51,.56],[.71,.54],[.83,.46],[.86,.63],[.14,.65],[.5,.36]])if(document.elementFromPoint(innerWidth*a,innerHeight*b)===canvas)return {x:Math.round(innerWidth*a),y:Math.round(innerHeight*b)};throw Error('covered')});
for(const touch of [false,true])test('holding on a deposit swings the pickaxe until it breaks · '+(touch?'touch':'mouse'),{timeout:90000},async t=>{
 const {p,errors,context}=await start(t,touch?{width:390,height:844,touch}:{width:1100,height:760});
 await p.evaluate(()=>equipWalkTool('axe'));await p.evaluate(()=>equipWalkTool('pick'));await p.waitForTimeout(400);
 const id=await faceStone(p),q=await openWorld(p),cdp=await context.newCDPSession(p);
 assert.equal(await p.evaluate(()=>walkStrikeProgress(performance.now())),1,'the pickaxe starts at rest');
 await p.evaluate(()=>{window.blows=new Set();window.depth=[];const step=()=>{const k=player?.kit;if(k?.strikeAt)blows.add(k.strikeAt);if(k)depth.push([walkStrikeProgress(performance.now()),heldDraws]);window.watch=requestAnimationFrame(step)};step()});
 if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[q]});else{await p.mouse.move(q.x,q.y);await p.mouse.down()}
 await p.waitForFunction(()=>walkStrikeProgress(performance.now())<1);
 await p.waitForFunction(id=>S.cleared[id]&&S.walkBag?.stone>0,id);
 if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.mouse.up();
 const seen=await p.evaluate(()=>{cancelAnimationFrame(watch);return {blows:blows.size,frames:new Set(depth.filter(d=>d[0]<1).map(d=>d[1])).size}});
 assert.ok(seen.blows>=2,'blows repeat while held: '+JSON.stringify(seen));assert.ok(seen.frames>=3,'the swing is animated: '+JSON.stringify(seen));
 await p.waitForFunction(()=>walkStrikeProgress(performance.now())===1);
 const restart=await p.evaluate(()=>{const k=player.kit;walkStrike();const first=k.strikeAt;walkStrike();return k.strikeAt===first});
 assert.equal(restart,true,'a blow in progress is never snapped back');assert.deepEqual(errors,[])
});

test('hand hides outside first person, the body carries the same tool, and the torch only shines while held',{timeout:90000},async t=>{
 const {p,errors}=await start(t,{width:1100,height:760,time:23});
 const hidden=()=>p.evaluate(()=>$('walkHeldTool').hidden),lit=()=>p.evaluate(()=>activeLights().filter(l=>l.held).map(l=>Math.hypot(l.x-player.x,l.z-player.z)));
 assert.deepEqual(await lit(),[]);
 await p.keyboard.press('3');await p.waitForFunction(()=>player.kit.tool==='torch');
 const near=await lit();assert.equal(near.length,1);assert.ok(near[0]<.8,'light comes from the hand');
 const moved=await p.evaluate(()=>{const a=walkHeldLight();player.x+=2;const b=walkHeldLight();player.x-=2;const power=[];for(let i=0;i<200;i++){const real=performance.now;performance.now=()=>i*16.7;power.push(walkHeldLight().power);performance.now=real}
  return {dx:b.x-a.x,step:Math.max(...power.slice(1).map((v,i)=>Math.abs(v-power[i]))),range:Math.max(...power)-Math.min(...power),low:Math.min(...power)}});
 assert.ok(Math.abs(moved.dx-2)<.05,'light follows the player');assert.ok(moved.step<.03&&moved.range>.05&&moved.low>.7,'smooth flicker '+JSON.stringify(moved));
 await p.keyboard.press('t');await p.waitForFunction(()=>$('walkHeldTool').hidden);assert.deepEqual(await lit(),[]);
 await p.keyboard.press('t');await p.keyboard.press('i');await p.getByRole('heading',{name:'Supply pack'}).waitFor();assert.equal(await hidden(),true,'hidden behind dialogs');
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!$('walkHeldTool').hidden);
 await p.keyboard.press('2');await p.waitForFunction(()=>player.kit.tool==='pick');assert.deepEqual(await lit(),[],'no light once the torch is put away');
 await p.keyboard.press('v');await p.waitForFunction(()=>!player.firstPerson);assert.equal(await hidden(),true);
 const body=await p.evaluate(()=>{
  const keep=v,out={};
  for(const tool of ['inspect','pick','axe','sword','torch']){player.kit.tool=tool;player.kit.strikeAt=null;v=[];actor(player,1);const rest=v;
   player.kit.strikeMs=1000;player.kit.strikeAt=performance.now()-280;v=[];actor(player,1);let moved=0;for(let i=0;i<v.length;i+=9)moved=Math.max(moved,Math.hypot(v[i]-rest[i],v[i+1]-rest[i+1],v[i+2]-rest[i+2]));out[tool]={n:rest.length,moved}}
  player.kit.strikeAt=null;v=keep;return out});
 for(const tool of TOOLS)assert.ok(body[tool].n>body.inspect.n,tool+' is in the third-person hand');
 for(const tool of TOOLS)assert.ok(body[tool].moved>.2,'the body swings '+tool+' with the blow '+JSON.stringify(body));
 assert.ok(body.pick.moved>1&&body.sword.moved>.8,'tools sweep a full arc '+JSON.stringify(body));
 await p.keyboard.press('v');await p.waitForFunction(()=>!$('walkHeldTool').hidden);
 await p.keyboard.press('1');await p.waitForTimeout(500);
 assert.ok(await p.evaluate(()=>{const c=$('walkHeldTool'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>0;return n>2000}),'Inspect shows the empty hand');
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!player);assert.equal(await hidden(),true);assert.deepEqual(errors,[])
});

test('reduced motion holds still and redraws nothing until something changes',{timeout:60000},async t=>{
 const {p,errors}=await start(t,{width:1100,height:760,motion:'reduce'});
 await p.waitForTimeout(1500);const before=await p.evaluate(()=>heldDraws);await p.waitForTimeout(900);
 assert.equal(await p.evaluate(()=>heldDraws),before,'an idle hand costs nothing');
 await p.keyboard.press('5');await p.waitForFunction(n=>heldDraws>n,before);assert.deepEqual(errors,[])
});
