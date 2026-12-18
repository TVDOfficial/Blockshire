'use strict';
// The fixtures seed a terrain shelf, but selection goes through real clicks/taps.
const {before,after,test}=require('node:test');
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,devices}=require('playwright');
const root=path.resolve(process.env.BLOCKSHIRE_DIR||path.join(__dirname,'..'));
const save=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','town-hall-supplies.json')));
let browser,server,origin;
before(async()=>{
 server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
  if(!mime||!/^[\w.-]+$/.test(file))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'}).end(fs.readFileSync(path.join(root,file)))}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--disable-background-networking']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});

async function start(t,mobile){
 const context=await browser.newContext(mobile?{...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block'}:{viewport:{width:1100,height:780},serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await context.addInitScript(save=>{
  const key='blockshire-save-v2';
  localStorage.setItem(key,JSON.stringify({...save,offlineAt:Date.now(),offlineEligible:false,events:[],incoming:null}));
  localStorage.setItem(key+'-graphics','{"preset":"Low"}');
  localStorage.setItem(key+'-background','off');
 },save);
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hidden'));
 return {page,errors};
}

for(const mobile of [false,true])test((mobile?'Touch':'Desktop')+' roof clicks hit the real building; the tall grass shelf behind it stays selectable',{timeout:140000},async t=>{
 const {page,errors}=await start(t,mobile);
 await page.evaluate(()=>{
  speed=0;closeModal();resetTools();stopFollowing();window.gameHUD.hidePanels();inspectTool=true;
  S.events=[];S.workers=[];S.discoveries=[];
  S.buildings=[{id:901,type:'storage',x:-4,z:0,hp:100,progress:1,level:1,realm:'Overworld',rotation:0},{id:902,type:'house',x:-7.5,z:0,hp:100,progress:1,level:1,realm:'Overworld',rotation:1}];
  S.terrainEdits={};
  for(let x=-12;x<=2;x++)for(let z=-9;z<=3;z++){
   if(z<=-3)S.terrainEdits['Overworld:'+x+','+z]=z<=-5?4.4:3.75;
  }
  for(const node of makeNodes('Overworld'))if(node.x>=-13&&node.x<=3&&node.z>=-10&&node.z<=4)permanentlyClear(node);
  target=[-4,2,-1];distance=13;az=0;el=.44;
  terrainDirty=objectsDirty=true;navRevision++;
 });
 const hit=(x,y)=>mobile?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const expectSelection=(kind,id)=>page.waitForFunction(({kind,id})=>selected?.kind===kind&&(id===null||selected.id===id),{kind,id},{timeout:3500});
 for(const rotation of [0,1,2,3]){
  await page.evaluate(rotation=>{window.gameHUD.hidePanels();selected=null;S.buildings[0].rotation=rotation;objectsDirty=true},rotation);
  await page.waitForFunction(()=>!objectsDirty);
  const points=await page.evaluate(()=>{
   const b=S.buildings[0],range=buildingPickGeometry.ranges.find(r=>r.id===b.id),mesh=buildingPickGeometry.mesh;
   const eye=eyePosition(),f=norm(sub(target,eye)),r=norm(cross(f,[0,1,0])),u=cross(r,f),scale=Math.tan(.73/2);
   const rect=canvas.getBoundingClientRect(),project=p=>{
    const d=sub(p,eye),z=dot(d,f);
    return {x:Math.round(rect.left+rect.width/2+dot(d,r)*rect.height/(2*scale*z)),y:Math.round(rect.top+rect.height/2-dot(d,u)*rect.height/(2*scale*z))};
   };
   const clear=p=>document.elementFromPoint(p.x,p.y)===canvas;
   const q=specs[b.type].size/2,y=foundationHeight(b.x,b.z,specs[b.type].size);
   const lo=[b.x-q,y,b.z-q],hi=[b.x+q,y+4.8,b.z+q];
   const grass=[];
   for(let z=-9;z<=-3;z++)for(let x=-7;x<=-1;x++)if(!wet(x,z)){
    for(const dx of [-.24,0,.24])for(const dz of [-.24,0,.24]){
     const p=project([x+dx,ground(x,z),z+dz]),ray=screenRay(p.x,p.y),g=rayGround(p.x,p.y);
     if(clear(p)&&g?.x===x&&g?.z===z&&Number.isFinite(rayBox(ray,lo,hi))&&!Number.isFinite(rayMeshDepth(ray,mesh,range.start,range.end)))grass.push(p)
    }
   }
   const roof=[];
   for(let i=range.start;i<range.end;i+=27){
    const p3=[0,1,2].map(k=>(mesh[i+k]+mesh[i+9+k]+mesh[i+18+k])/3);
    if(p3[1]<y+1.5)continue;
    const p=project(p3),ray=screenRay(p.x,p.y),d=rayMeshDepth(ray,mesh,range.start,range.end);
    if(clear(p)&&Math.abs(d-Math.hypot(...sub(p3,eye)))<.045&&d<pickTerrainDepth(ray,340))roof.push(p)
   }
   return {grass:grass.sort((a,b)=>a.y-b.y)[0],roof:roof.sort((a,b)=>a.y-b.y).at(Math.floor(roof.length*.3))};
  });
  A.ok(points.grass,JSON.stringify({rotation,points}));A.ok(points.roof,JSON.stringify({rotation,points}));
  A.ok(points.roof.y-points.grass.y>=9,JSON.stringify({rotation,points}));
  if(!rotation){
   const frame=(await page.screenshot({animations:'disabled'})).toString('base64');
   const turf=await page.evaluate(async({frame,point})=>{
    const image=new Image();image.src='data:image/png;base64,'+frame;await image.decode();
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return [...ctx.getImageData(point.x,point.y,1,1).data]
   },{frame,point:points.grass});
   A.ok(turf[1]>turf[0]&&turf[1]>turf[2],JSON.stringify(turf));
  }
  await hit(points.grass.x,points.grass.y);await expectSelection('block',null).catch(async e=>{throw Error(e.message+' '+JSON.stringify(await page.evaluate(({x,y})=>({x,y,selected,inspectTool,hit:pickWorld(x,y),land:rayGround(x,y),top:document.elementFromPoint(x,y)?.id}),points.grass))) });
  await page.evaluate(()=>{window.gameHUD.hidePanels();selected=null});
  await hit(points.roof.x,points.roof.y);await expectSelection('building',901);
  if(rotation===3){
   await page.evaluate(()=>{window.gameHUD.hidePanels();inspectTool=false});
   await hit(points.grass.x,points.grass.y);
   if(mobile)await page.waitForFunction(()=>selected===null);
   else await expectSelection('territory',null);
  }
 }
 A.deepEqual(errors,[]);
});
