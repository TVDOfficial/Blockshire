'use strict';
// Redraws build-icons.webp from the game's own building models, so a blueprint
// tile always shows what the player will get. Run after changing a model:
//   node scripts/render-build-icons.cjs        (needs Playwright and Chrome)
const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..'),TILE=112,COLUMNS=8;
const MIME={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
(async()=>{
 const server=http.createServer((q,r)=>{
  const file=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname.slice(1))||'index.html');
  if(!file.startsWith(ROOT)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return r.writeHead(404).end();
  r.writeHead(200,{'Content-Type':MIME[path.extname(file).slice(1)]||'application/octet-stream'}).end(fs.readFileSync(file))
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:process.env.CHROMIUM_PATH?undefined:'chrome',executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:900,height:700}});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?cpu=1&offline=1',{waitUntil:'domcontentloaded'});
  await page.locator('#loading.hidden').waitFor({state:'attached',timeout:60000});
  const order=await page.evaluate(()=>BUILD_ICON_ORDER);
  const image=await page.evaluate(({order,TILE,COLUMNS})=>{
   speed=0;closeModal();
   // A dry, level clearing keeps foundations and paths free of terrain steps.
   let spot=null;
   for(let r=8;r<60&&!spot;r++)for(let a=0;a<48&&!spot;a++){
    const x=Math.round(Math.cos(a/48*Math.PI*2)*r),z=Math.round(Math.sin(a/48*Math.PI*2)*r),h=ground(x,z);
    let flat=true;for(let i=-5;i<=5&&flat;i++)for(let j=-5;j<=5&&flat;j++)flat=!wet(x+i,z+j)&&Math.abs(ground(x+i,z+j)-h)<.01;
    if(flat)spot={x,z}
   }
   if(!spot)throw Error('No level clearing for the icon models');
   S.buildings.splice(0);
   const scale=4,sheet=document.createElement('canvas');
   sheet.width=TILE*COLUMNS;sheet.height=TILE*Math.ceil(order.length/COLUMNS);
   const out=sheet.getContext('2d');out.imageSmoothingQuality='high';
   const R2=Math.SQRT1_2,tilt=Math.asin(.52),ct=Math.cos(tilt),st=Math.sin(tilt);
   order.forEach((type,index)=>{
    const b={id:90001,type,x:spot.x,z:spot.z,realm:'Overworld',level:1,progress:1,hp:100,rotation:0,animals:type==='pen'?6:0,style:0};
    const extra=/^(road|cobble|quartz|bridge|cobblebridge|quartzbridge|wall)$/.test(type)?[{...b,id:90002,x:b.x+1},{...b,id:90003,x:b.x-1}]:[];
    S.buildings=[b,...extra];navRevision++;buildingMeshCache.clear();
    const keep=v;v=[];
    for(const part of S.buildings){
     if(isBridge(type))bridgeSurface(part);else if(!ROAD_TYPES.has(type))modelBuilding(part)
    }
    yOffset=0;const floor=foundationHeight(b.x,b.z,specs[type].size);
    // A path tile is a thin surface in the world; the icon shows a laid block of it.
    if(ROAD_TYPES.has(type)){
     const [edge,...tones]={road:['#7a5c38','#a88754','#b39565','#ae8e58'],cobble:['#5f655f','#82877d','#9da096','#737b73'],quartz:['#aaa79c','#dfdbcd','#f0ede2','#c9c7bf']}[type];
     cube(b.x,floor,b.z,2.1,.34,2.1,edge);
     for(let i=0;i<5;i++)for(let j=0;j<5;j++)cube(b.x+(i-2)*.41,floor+.34,b.z+(j-2)*.41,.385,.05+(i*3+j*5)%3*.02,.385,tones[(i*2+j*3+i*j)%3])
    }
    if(isBridge(type)){
     const [post,rail]={bridge:['#7d5432','#a97a48'],cobblebridge:['#6b716b','#8b918a'],quartzbridge:['#c9c5b8','#efece1']}[type];
     for(const side of [-1,1]){for(const i of [-1.35,0,1.35])cube(b.x+i,floor-.35,b.z+side*.46,.14,1.0,.14,post);cube(b.x,floor+.50,b.z+side*.46,2.9,.10,.10,rail)}
     cube(b.x,floor-.42,b.z,3.2,.10,1.5,'#4f95ad')
    }
    // Livestock and lamplight are drawn outside the building mesh in the world.
    if(type==='pen')[['cow',-1,-.5],['sheep',.9,.5],['pig',-.5,1]].forEach(([kind,x,z],i)=>animalModel({id:'icon'+i,kind,x:b.x+x,z:b.z+z,homeX:0,homeZ:0,distance:0,angle:.7+i,pen:b.id},0));
    if(type==='lamp')cube(b.x,floor+1.93,b.z,.37,.30,.37,'#ffd98a');
    const data=v;v=keep;S.buildings=[];navRevision++;
    // Painter-free software raster: exact depth per pixel, no GPU differences.
    const n=data.length/9,P=new Float32Array(n*3);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    for(let i=0;i<n;i++){
     const x=data[i*9]-spot.x,y=data[i*9+1],z=data[i*9+2]-spot.z,d=(x+z)*R2;
     const px=(x-z)*R2,py=-(y*ct)+d*st,pz=y*st+d*ct;P.set([px,py,pz],i*3);
     x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)
    }
    const size=TILE*scale,pad=size*.045,k=Math.min((size-2*pad)/(x1-x0),(size-2*pad)/(y1-y0)),ox=(size-(x1-x0)*k)/2-x0*k,oy=(size-(y1-y0)*k)/2-y0*k;
    const depth=new Float32Array(size*size).fill(-1e9),pixels=new ImageData(size,size);
    for(let t=0;t<n;t+=3){
     const a=t*3,ax=P[a]*k+ox,ay=P[a+1]*k+oy,az=P[a+2],bx=P[a+3]*k+ox,by=P[a+4]*k+oy,bz=P[a+5],cx=P[a+6]*k+ox,cy=P[a+7]*k+oy,cz=P[a+8];
     const area=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);if(Math.abs(area)<1e-6)continue;
     const q=t*9,nx=data[q+3],ny=data[q+4],nz=data[q+5],light=Math.min(1.12,.50+.56*Math.max(0,ny)+.40*Math.max(0,nz)+.20*Math.max(0,nx));
     const red=data[q+6]*light*255,green=data[q+7]*light*255,blue=data[q+8]*light*255;
     for(let y=Math.max(0,Math.floor(Math.min(ay,by,cy)));y<=Math.min(size-1,Math.ceil(Math.max(ay,by,cy)));y++)
      for(let x=Math.max(0,Math.floor(Math.min(ax,bx,cx)));x<=Math.min(size-1,Math.ceil(Math.max(ax,bx,cx)));x++){
       const w1=((bx-x)*(cy-y)-(cx-x)*(by-y))/area,w2=((cx-x)*(ay-y)-(ax-x)*(cy-y))/area,w3=1-w1-w2;
       if(w1<-.001||w2<-.001||w3<-.001)continue;
       const z=w1*az+w2*bz+w3*cz,i=y*size+x;if(z<=depth[i])continue;
       depth[i]=z;pixels.data.set([red,green,blue,255],i*4)
      }
    }
    const big=document.createElement('canvas');big.width=big.height=size;big.getContext('2d').putImageData(pixels,0,0);
    out.drawImage(big,index%COLUMNS*TILE,Math.floor(index/COLUMNS)*TILE,TILE,TILE)
   });
   return sheet.toDataURL('image/webp',.86)
  },{order,TILE,COLUMNS});
  const bytes=Buffer.from(image.split(',')[1],'base64');
  fs.writeFileSync(path.join(ROOT,'build-icons.webp'),bytes);
  console.log('build-icons.webp: '+order.length+' models, '+Math.round(bytes.length/1024)+' KB')
 }finally{await browser.close();server.close();server.closeAllConnections?.()}
})().catch(error=>{console.error(error);process.exitCode=1});
