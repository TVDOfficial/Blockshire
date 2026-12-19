'use strict';

const {after,before,test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');

const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const threeModule=process.env.BLOCKSHIRE_THREE_MODULE;
const threeUrl='https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
const assets=new Set(['index.html','game.js','audio.js','tree-lod.js','phone-ui.css','arrival-ui.css','hud-layout.js','walk-ui.css',
  'save-preview.js','save-transfer.css','save-transfer-ui.js','save-code.js','simulation-clock.js','pathfinding.worker.js','favicon.svg','logo.svg']);
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,origin;
before(async()=>{
  server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(req.method!=='GET'||!assets.has(name))return res.writeHead(404).end();
    let data;
    try{data=await fs.readFile(path.join(root,name))}catch{return res.writeHead(404).end()}
    res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(data)
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking']})
});
after(async()=>{
  await browser?.close();
  if(server)await new Promise(resolve=>server.close(resolve))
});

for(const engine of ['WebGL2 offline','Three.js']){
  test('rear villager colour stays fixed while walking and turning in '+engine,{skip:engine==='Three.js'&&!threeModule&&'Set BLOCKSHIRE_THREE_MODULE to a local copy of Three 0.160.1'},async t=>{
    const isMobile=engine==='WebGL2 offline';
    const ctx=await browser.newContext({viewport:isMobile?{width:844,height:390}:{width:1152,height:720},
      isMobile,hasTouch:isMobile,deviceScaleFactor:1,serviceWorkers:'block'});
    t.after(()=>ctx.close());
    await ctx.route('**/*',async r=>{
      const url=r.request().url();
      if(url===threeUrl&&threeModule)return r.fulfill({path:threeModule,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
      if(new URL(url).origin===origin)return r.continue();
      return r.abort()
    });
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
      localStorage.setItem('blockshire-save-v2-background','off')
    });
    await p.goto(origin+(isMobile?'/?native=1&offline=1':'/'),{waitUntil:'domcontentloaded'});
    await p.getByRole('button',{name:'Start guided game',exact:true}).click({timeout:30000});
    await p.waitForFunction(name=>renderer?.name===name,engine,{timeout:30000});
    const observation=await p.evaluate(()=>{
      // The actual app renderer and actor rig are used. Freeze shadows and pose so a sampled colour
      // cannot vary unless a texture is sliding over that same rear surface.
      const render=renderer,surface=render.surface,gl=surface.getContext('webgl2');
      S.time=12;S.elapsed=70;speed=1;qualityMode='HD';graphics.shadows=false;graphics.bloom=false;graphics.water=false;
      for(const slot of SCENE_SLOTS)render.update(slot,new Float32Array(0));
      const worker=Object.assign(newWorker(10),{gender:'male',skinTone:1,hairColor:1,hairStyle:0,role:'Guard',movedAt:S.elapsed,walkDistance:.12,equip:false});
      const results={dynamic:[],objects:[]};
      for(const slot of Object.keys(results)){
        for(let i=0;i<12;i++){
          worker.x=-5+i*.18;worker.z=-4.17+i*.14;
          worker.angle=-Math.asin(.65)+(i-5.5)*.006;
          const time=2+i/20;
          poseCache.clear();
          target=[worker.x,.88,worker.z];az=worker.angle+Math.PI;el=.04;distance=5.5;
          render.update(slot,batches(()=>actor(worker,time)));
          render.render(time);
          const project=projectionOverlay(surface.width,surface.height),co=Math.cos(worker.angle),si=Math.sin(worker.angle);
          const samples=[];
          for(const y of [.77,.83,.89,.95,1.015])for(const x of [-.135,-.067,0,.067,.135]){
            const pt=project([worker.x+x*co-.163*si,y,worker.z-x*si-.163*co]);
            const rgb=new Uint8Array(4);
            gl.readPixels(Math.round(pt[0]),surface.height-Math.round(pt[1])-1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgb);
            samples.push(...rgb.slice(0,3))
          }
          results[slot].push(samples)
        }
        render.update(slot,new Float32Array(0))
      }
      const drift=(set)=>Math.max(0,...set.slice(1).flatMap(row=>row.map((v,i)=>Math.abs(v-set[0][i]))));
      return {engine:render.name,version:gl.getParameter(gl.VERSION),dynamic:drift(results.dynamic),static:drift(results.objects),
        sample:results.dynamic[0].slice(0,3),glError:gl.getError()}
    });
    assert.match(observation.version,/WebGL 2.0/);
    assert.equal(observation.engine,engine);
    assert.equal(observation.glError,0);
    assert.ok(observation.sample.every(n=>n>15),JSON.stringify(observation));
    assert.ok(observation.dynamic<=1,'actor color should remain stable: '+JSON.stringify(observation));
    assert.ok(observation.static>=3,'world-space detail remains visible on static geometry: '+JSON.stringify(observation));
    assert.deepEqual(errors,[]);
  });
}

test('normal phone walking crosses the old detail boundary without flapping, but still obeys the actor budget',async t=>{
  const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
  t.after(()=>ctx.close());
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    localStorage.setItem('blockshire-save-v2-background','off');
    localStorage.setItem('blockshire-save-v2-graphics','{"preset":"Low"}');
  });
  await p.goto(origin+'/?native=1&offline=1');
  await p.getByRole('button',{name:'Start guided game',exact:true}).click({timeout:30000});
  await p.waitForFunction(()=>renderer?.name==='WebGL2 offline',null,{timeout:30000});
  const r=await p.evaluate(()=>{
    const w=Object.assign(newWorker(0),{gender:'female',hairStyle:2,role:'Forager',primaryRole:'Forager',x:-4.75,z:-3.5,angle:0});
    S.workers=[w];S.events=[];S.trader=null;S.incoming=null;S.time=11.5;S.elapsed=45;
    for(const n of makeNodes(R()))if(n.type==='animals')S.depleted[n.id]=S.day;
    animalListMemo=null;
    speed=1;adaptiveActorBudget=120;selected=null;
    target=[-4.75,.9,-3.5];az=Math.PI;el=.72;distance=canvas.clientHeight/18+Math.sin(el)*1.10;
    function draw(offset,i){
      w.z=-3.5+offset;w.angle=Math.cos(i*.50)*.34;w.walkDistance=i*.23;w.movedAt=S.elapsed;
      renderer.update('dynamic',dynamicGeometry(5+i*.075));renderer.render(5+i*.075);
      return dynamicCounts.full;
    }
    const offsets=[-.31,-.17,.012,.23,.024,-.023,.025,-.026,.024,-.023,.025,-.026];
    const first=offsets.map(draw);
    adaptiveActorBudget=0;
    const budget=draw(.02,13);
    adaptiveActorBudget=120;
    const actualFar=draw(4,14),backNear=draw(-3,15);
    const gl=renderer.surface.getContext('webgl2');
    return {first,budget,actualFar,backNear,glError:gl.getError()};
  });
  assert.deepEqual(r,{first:Array(12).fill(1),budget:0,actualFar:0,backNear:1,glError:0});
  assert.deepEqual(errors,[]);
});
