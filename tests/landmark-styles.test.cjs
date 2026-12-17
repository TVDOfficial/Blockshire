'use strict';
const A=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright'),fs=require('node:fs'),P=require('node:path'),http=require('node:http');
test('cottage maps keep style identity and unclaimed landmark silhouettes do not advance the quest',async()=>{
 const base=P.join(__dirname,'..'),server=http.createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const file=path==='/'?'index.html':path.slice(1),type={'.css':'text/css','.svg':'image/svg+xml','.html':'text/html','.js':'application/javascript'}[P.extname(file)];
  if(!type||!/^[\w.-]+$/.test(file)||!fs.existsSync(P.join(base,file)))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type});fs.createReadStream(P.join(base,file)).pipe(res);
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
 let br;try{
  br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
  const page=await br.newPage({viewport:{width:1400,height:950}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});await page.locator('#loading.hidden').waitFor({state:'attached'});
  await page.locator('#beginGuided').press('Enter');await page.locator('#modal.show').waitFor({state:'hidden'});
  const data=await page.evaluate(()=>{
   speed=0;S.time=13;
   function dimensions(mesh){let maxY=0,maxW=0,maxD=0,colors=new Set();for(let i=0;i<mesh.length;i+=9){maxY=Math.max(maxY,mesh[i+1]);maxW=Math.max(maxW,Math.abs(mesh[i]));maxD=Math.max(maxD,Math.abs(mesh[i+2]));colors.add([mesh[i+6],mesh[i+7],mesh[i+8]].join(','));}return {maxY,maxW,maxD,count:mesh.length/9,colors:colors.size}}
   const styles=LIFE_STYLES.map((style,i)=>({name:style[0],...dimensions(batches(()=>house(0,0,3.75,3.65,2.45,'house',i)))}));
   const coords=makeNodes('Overworld').filter(n=>!wet(n.x,n.z)&&!blocked(n.x,n.z)&&own(n.x,n.z)).slice(0,3);
   const d=coords.map((n,i)=>({id:'visual-ruin-'+i,realm:'Overworld',landmark:i+1,x:n.x,z:n.z,reward:{wood:15},claimed:false,restored:false}));
   S.discoveries=d;
   const key=JSON.stringify(d),before=JSON.stringify(S.r),unclaimed=batches(drawDiscoveries);
   const unchanged=key===JSON.stringify(S.discoveries)&&before===JSON.stringify(S.r);
   S.discoveries=d.map((p)=>({...p,claimed:true,restored:true}));
   const restored=batches(drawDiscoveries);
   // Render a row of fixtures at actual play camera angles; no save writes.
   target=[0,0,0];distance=20;az=.10;el=.35;
   for(const slot of SCENE_SLOTS)renderer.update(slot,new Float32Array(0));
   renderer.update('objects',batches(()=>{
    cube(0,-.18,0,28,.15,12,'#547338');
    for(let i=0;i<6;i++)house((i-2.5)*4.35,0,3.15,3.1,2.45,'house',i);
    for(let i=1;i<=3;i++)drawRuinedLandmark({x:(i-2)*4.4,z:4.1,landmark:i});
   }));
   renderer.update=()=>{};
   renderer.render(0);
   return {styles,unchanged,unclaimed:unclaimed.length,restored:restored.length};
  });
  A.equal(data.styles.length,6);
  A.equal(new Set(data.styles.map(s=>s.count+':'+s.colors+':'+s.maxY)).size,6);
  A.ok(data.styles[3].maxY+1.2<data.styles[1].maxY);
  A.equal(data.unchanged,true);A.ok(data.unclaimed>0);A.notEqual(data.unclaimed,data.restored);A.deepEqual(errors,[]);
  if(process.env.BLOCKSHIRE_LANDMARK_SHOT)await page.screenshot({path:process.env.BLOCKSHIRE_LANDMARK_SHOT});
  console.log(JSON.stringify(data));
 }finally{await br?.close();await new Promise(ok=>server.close(ok));}
});
