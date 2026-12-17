'use strict';
const A=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright'),fs=require('node:fs'),P=require('node:path'),http=require('node:http');
test('slim sheep at both detail levels preserve their other dimensions, cow meshes and pen behavior',async()=>{
 const base=P.join(__dirname,'..'), old=process.env.BLOCKSHIRE_BASELINE, out=process.env.PEN_SHOTS;
 const srv=http.createServer((req,res)=>{const m=/^\/(new|old)\/([\w.-]*)$/.exec(new URL(req.url,'http://localhost').pathname);const f=m?.[2]||'index.html';const root=m?.[1]==='new'?base:old;const t={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'}[P.extname(f)];if(!m||!root||!t||!fs.existsSync(P.join(root,f)))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':t});fs.createReadStream(P.join(root,f)).pipe(res)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+srv.address().port;
 const meshes={};let br;try{
 br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
 for(const touch of [false,true])for(const v of old?['old','new']:['new']){
  const c=await br.newContext({viewport:touch?{width:390,height:844}:{width:1200,height:780},isMobile:touch,hasTouch:touch});
  await c.route('**/*',r=>r.request().url().startsWith(root+'/')?r.continue():r.abort());const page=await c.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto(root+'/'+v+'/?cpu=1&offline=1');await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
  const stats=await page.evaluate(()=>{
   speed=0;S.time=13;S.events=[];selected=null;const dense={id:8191,type:'pen',realm:'Overworld',x:0,z:5,progress:1,rotation:0,hp:100,level:3,animals:12,livestock:[...Array(7).fill('cow'),...Array(2).fill('chicken'),...Array(3).fill('sheep')]};
   const small={...dense,id:8192,x:6,z:4,level:1,animals:3,livestock:['cow','cow','sheep']};
   S.buildings.push(dense,small);animalListMemo=null;const live=animalList();
   const before=JSON.stringify(S.buildings), timer=performance.now();
   const sample=()=>typeof visiblePenLivestock==='function'?visiblePenLivestock():live;
   const painted=sample(), ids=a=>a.map(q=>q.id).join(), stable=ids(painted)===ids(sample());
   const tally=arr=>arr.reduce((x,a)=>(x[a.kind]=(x[a.kind]||0)+1,x),{});
   const crowded=painted.filter(a=>a.pen===dense.id),quiet=painted.filter(a=>a.pen===small.id);
   const invisible=live.find(a=>a.pen===dense.id&&!painted.includes(a));
   let priority=true,hiddenPick=true;
   if(invisible){
    selected={kind:'animal',id:invisible.id};priority=sample().includes(invisible)&&sample().filter(a=>a.pen===dense.id).length===crowded.length;selected=null;
    // Replay the existing picker with a straight downward ray over an omitted animal.
    const screen=screenRay;
    screenRay=()=>({eye:[invisible.x,12,invisible.z],dir:[0,-1,0]});
    hiddenPick=pickWorld(0,0)?.id!==invisible.id;screenRay=screen;
   }
   let geom;const measure=arr=>{const t=performance.now();for(let i=0;i<24;i++)geom=batches(()=>{for(const a of arr)animalModel(a,0)});return {vertices:geom.length/9,ms:(performance.now()-t)/24}};
   const dims=(kind,lod)=>{
    let k={kind,homeX:0,homeZ:0};
    const mesh=batches(()=>{livestockMesh(k,0,0,lod);scaleLivestockMesh(0,kind);}), ext=[0,1,2].map(axis=>{
     let lo=Infinity,hi=-Infinity;for(let i=axis;i<mesh.length;i+=9){lo=Math.min(lo,mesh[i]);hi=Math.max(hi,mesh[i])}return hi-lo;
    });
    return {ext,count:mesh.length/9,bounds:renderedAnimalBounds({kind,x:0,z:0,angle:0}).slice(1)};
   };
   const sizes={sheep:[dims('sheep',false),dims('sheep',true)],cow:[dims('cow',false),dims('cow',true)]};
   const actual=measure(painted.filter(a=>a.pen===dense.id||a.pen===small.id));
   const same=JSON.stringify(S.buildings)===before;
   target=[2,townHeight(),4];distance=36;az=.58;el=.86;
   for(const a of painted)if(a.kind==='sheep'&&a.pen===dense.id)a.angle=0;
   renderer.update('objects',worldObjects());renderer.update('dynamic',batches(()=>{for(const a of painted)if(a.pen===dense.id||a.pen===small.id)animalModel(a,0)}));
   const upd=renderer.update.bind(renderer);renderer.update=(slot,vertices)=>{if(slot!=='dynamic')upd(slot,vertices)};renderer.render(.5);
   return {sizes,same,stable,hiddenPick,priority,crowded:tally(crowded),quiet:quiet.length,appear:painted.filter(a=>!a.pen).length,wild:live.filter(a=>!a.pen).length,denseActual:live.filter(a=>a.pen===dense.id).length,metrics:actual};
  });
  A.deepEqual(errors,[]);A.equal(stats.same,true);A.equal(stats.stable,true);A.equal(stats.hiddenPick,true);A.equal(stats.priority,true);A.equal(stats.wild,stats.appear);A.equal(stats.quiet,3);A.equal(stats.denseActual,12);
  A.deepEqual(stats.crowded,{cow:2,chicken:1,sheep:1});
  if(v==='old')meshes[touch]=stats.sizes;
  else if(old){
   A.deepEqual(stats.sizes.cow,meshes[touch].cow);
   for(let i=0;i<2;i++){const before=meshes[touch].sheep[i],after=stats.sizes.sheep[i];
    A.ok(Math.abs(after.ext[0]/before.ext[0]-.8)<1e-5);
    A.deepEqual(after.ext.slice(1),before.ext.slice(1));A.equal(after.count,before.count);
    A.ok(after.bounds[0]<before.bounds[0]);A.deepEqual(after.bounds.slice(1),before.bounds.slice(1));
   }
  }
  if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:P.join(out,(touch?'phone':'desktop')+'-'+v+'.png')})}
  console.log(JSON.stringify({v,touch,...stats}));await c.close();
 }
 }finally{await br?.close(); await new Promise(r=>srv.close(r))}
});
