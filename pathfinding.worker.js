'use strict';
let MIN=-72,MAX=72,WORLD_SIZE=144;const ACTOR_RADIUS=.29,RADIUS=20;
let snapshot=null;
const R=()=>snapshot.realm,S={terrainEdits:{}},inside=(x,z)=>x>=MIN&&x<MAX&&z>=MIN&&z<MAX,dist2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),navData=()=>snapshot;
const river=x=>13+Math.sin(x*.115)*4+Math.sin(x*.28)*1.4;
// Broad canyon reaches alternate with narrow, approachable crossings.
function riverHalfWidth(x){if(S.terrainVersion!==2)return 2.5;let a=Math.abs(x),reach=a<28?0:Math.min(1,(a-28)/12),wave=Math.pow(Math.max(0,Math.cos((a-48)*Math.PI/32)),2);return 2.5+reach*wave*(x<0?7.5:6.5)}
function wet(x,z,r=R()){if(r==='Overworld')return Math.abs(z-river(x))<riverHalfWidth(x)||(x<-23&&Math.abs(x+27+Math.sin(z*.17)*2)<2&&z<12)||S.overworldBiomes?.get(Math.round(x))?.get(Math.round(z))?.[0]===1;if(r==='Nether')return Math.abs(z-13-Math.sin(x*.19)*3)<2.8||S.netherPools?.get(Math.round(x))?.get(Math.round(z))===1;return false}
function ground(x,z,r=R()){if(wet(x,z,r))return -.85;let edited=S.terrainEdits?.[r+':'+Math.round(x)+','+Math.round(z)];if(Number.isFinite(edited))return edited;const biome=r==='Overworld'&&S.overworldBiomes?.get(Math.round(x))?.get(Math.round(z));if(biome)return biome[1];if(Math.abs(x)<10&&Math.abs(z)<10)return 0;let edge=Math.max(Math.abs(x)-12,Math.abs(z)-12,0),n=(Math.sin(x*.18)+Math.cos(z*.16)+Math.sin((x+z)*.12))*0.45;return Math.max(0,Math.min(5,Math.floor((edge*.11+n)*2)*.5))}
function walkable(x,z,goalBuilding=null,raider=false,r=ACTOR_RADIUS){if(x<MIN-.5+r||x>MAX-.5-r||z<MIN-.5+r||z>MAX-.5-r)return false;let n=navData();for(let a of [-r,r])for(let b of [-r,r]){let X=Math.round(x+a),Z=Math.round(z+b);if(wet(X,Z)&&n.roads.get(X+','+Z)!=='bridge')return false}for(let o of n.buckets.get(Math.floor(x)+','+Math.floor(z))||[]){if(o.gate&&!raider){let dx=x-o.x,dz=z-o.z;if(o.rotation%2)[dx,dz]=[dz,dx];if(Math.abs(dx-.85)<.275+r&&Math.abs(dz)<.35+r||Math.abs(dx+.85)<.275+r&&Math.abs(dz)<.35+r)return false;continue}if(Math.abs(x-o.x)<o.rx+r&&Math.abs(z-o.z)<o.rz+r)return false}return true}
function segmentClear(x,z,X,Z,raider=false){let d=Math.hypot(X-x,Z-z),n=Math.max(1,Math.ceil(d/.15));for(let i=1;i<=n;i++)if(!walkable(x+(X-x)*i/n,z+(Z-z)*i/n,null,raider))return false;return true}
// A sampled segment can miss a thin box corner, then per-frame walking
// repeatedly rejects that same supposedly clear route. Sweep actor clearance
// exactly on fractional grid connectors; leave cached grid edges unchanged.
// A cart must have a supported, continuous second lane alongside each
// bridge step. A diagonal needs all four cells of its swept corner. Dry
// ground is valid at the landing, but never substitutes for deck over water.
function cartBridgeSegmentClear(nav,wet,walkable,x,z,X,Z){
 const deck=(a,b)=>nav.roads.get(a+','+b)==='bridge'&&!nav.burning?.has(a+','+b);
 const support=(a,b)=>walkable(a,b)&&(!wet(a,b)||deck(a,b));
 const heightStep=(a,b,c,d)=>deck(a,b)||deck(c,d)||Math.abs(ground(a,b)-ground(c,d))<=1.05;
 const gridSteps=Math.max(Math.abs(Math.round(X)-Math.round(x)),Math.abs(Math.round(Z)-Math.round(z)));
 const count=gridSteps<=1?1:Math.ceil(Math.hypot(X-x,Z-z)*5);
 let a=Math.round(x),b=Math.round(z);
 for(let i=1;i<=count;i++){
  const c=Math.round(x+(X-x)*i/count),d=Math.round(z+(Z-z)*i/count),dx=c-a,dz=d-b;
  if(!dx&&!dz)continue;
  if(wet(a,b)||wet(c,d)||dx&&dz&&(wet(a,d)||wet(c,b))){
   if(!support(a,b)||!support(c,d))return false;
   if(dx&&dz){
    if(!support(a,d)||!support(c,b)||!heightStep(a,b,a,d)||!heightStep(a,b,c,b)||!heightStep(a,d,c,d)||!heightStep(c,b,c,d))return false;
   }else {
    let wide=false;
    for(const sign of [-1,1]){
     const sx=dz*sign,sz=dx*sign;
     if(support(a+sx,b+sz)&&support(c+sx,d+sz)&&heightStep(a+sx,b+sz,c+sx,d+sz)&&heightStep(a,b,a+sx,b+sz)&&heightStep(c,d,c+sx,d+sz)){wide=true;break}
    }
    if(!wide)return false;
   }
  }
  a=c;b=d;
 }
 return true;
}
function routeConnectorClear(x,z,X,Z,raid=false,cart=false){
 if(!segmentClear(x,z,X,Z,raid)||cart&&!cartBridgeSegmentClear(navData(),wet,walkable,x,z,X,Z))return false;
 const dx=X-x,dz=Z-z,r=ACTOR_RADIUS,seen=new Set(),{buckets}=navData();
 function crosses(cx,cz,rx,rz){
  const sx=x-cx,sz=z-cz;
  let lo=0,hi=1;
  if(dx){const a=(-rx-sx)/dx,b=(rx-sx)/dx;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))}
  else if(Math.abs(sx)>=rx)return false;
  if(dz){const a=(-rz-sz)/dz,b=(rz-sz)/dz;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))}
  else if(Math.abs(sz)>=rz)return false;
  return hi-lo>1e-9
 }
 for(let i=Math.floor(Math.min(x,X));i<=Math.floor(Math.max(x,X));i++)
  for(let j=Math.floor(Math.min(z,Z));j<=Math.floor(Math.max(z,Z));j++)
   for(const o of buckets.get(i+','+j)||[]){
    if(seen.has(o))continue;seen.add(o);
    if(o.gate&&!raid){
     const rotated=o.rotation%2,px=rotated?0:.85,pz=rotated?.85:0,rx=(rotated?.35:.275)+r,rz=(rotated?.275:.35)+r;
     if(crosses(o.x-px,o.z-pz,rx,rz)||crosses(o.x+px,o.z+pz,rx,rz))return false
    }else if(crosses(o.x,o.z,o.rx+r,o.rz+r))return false
   }
 return true
}
class RouteHeap{constructor(){this.a=[]}get length(){return this.a.length}push(q){let a=this.a,i=a.length;a.push(q);while(i){let p=(i-1)>>1;if(a[p].f<=q.f)break;a[i]=a[p];i=p}a[i]=q}pop(){let a=this.a,q=a[0],tail=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].f<a[c].f)c++;if(a[c].f>=tail.f)break;a[i]=a[c];i=c}a[i]=tail}return q}}
const LAND_DIRS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
function landEdge(nav,x,z,dir,raid,cart=false){let cache=cart?(nav.cartEdges??=new Int8Array(WORLD_SIZE*WORLD_SIZE*8)):raid?(nav.raidEdges??=new Int8Array(WORLD_SIZE*WORLD_SIZE*8)):(nav.landEdges??=new Int8Array(WORLD_SIZE*WORLD_SIZE*8)),k=((x-MIN)*WORLD_SIZE+z-MIN)*8+dir;if(cache[k])return cache[k]===1;let [dx,dz]=LAND_DIRS[dir],X=x+dx,Z=z+dz,ok=inside(X,Z)&&segmentClear(x,z,X,Z,raid)&&(!cart||cartBridgeSegmentClear(nav,wet,walkable,x,z,X,Z))&&(Math.abs(ground(X,Z)-ground(x,z))<=1.05||nav.roads.get(X+','+Z)==='bridge'||nav.roads.get(x+','+z)==='bridge');cache[k]=ok?1:-1;return ok}
function workPointAllowed(nav,w,x,z){
 const key=Math.round(x)+','+Math.round(z),group=nav.workGroups?.get(key);
 return !group||w.workAssigned===group||w.workExit===group||w.workBridgeProof===group&&nav.bridgeProofCells?.has(key)
}
function workConnector(nav,w,a,b){
 if(!nav.workGroups?.size)return true;
 let previous=nav.workGroups.get(Math.round(a.x)+','+Math.round(a.z));
 const n=Math.max(1,Math.ceil(dist2(a,b)*8));
 for(let i=1;i<=n;i++){
  const x=Math.round(a.x+(b.x-a.x)*i/n),z=Math.round(a.z+(b.z-a.z)*i/n),key=x+','+z,group=nav.workGroups.get(key);
  if(group&&group!==w.workAssigned&&(group!==w.workExit||previous!==group)&&!(w.workBridgeProof===group&&nav.bridgeProofCells?.has(key)))return false;
  previous=group
 }
 return true
}
function search(w,p,full=false){
 const raid=w.kind==='raid',cart=w.cart,nav=snapshot,roads=nav.roads,dist=dist2(w,p),radius=typeof full==='number'?Math.max(RADIUS,Math.min(70,full)):full?Math.min(65,Math.max(RADIUS,Math.ceil(dist)+16)):RADIUS,local=(x,z)=>inside(x,z)&&Math.hypot(x-w.x,z-w.z)<=radius, key=(x,z)=>(x-MIN)*WORLD_SIZE+z-MIN;
 if(!workPointAllowed(nav,w,p.x,p.z))return null;
 const starts=[];for(let x=Math.round(w.x)-1;x<=Math.round(w.x)+1;x++)for(let z=Math.round(w.z)-1;z<=Math.round(w.z)+1;z++)if(local(x,z)&&workConnector(nav,w,w,{x,z})&&walkable(x,z,null,raid)&&routeConnectorClear(w.x,w.z,x,z,raid,cart))starts.push({x,z});
 if(!starts.length)return null;
 const exact=walkable(p.x,p.z,null,raid),near=dist<=radius,goals=[];
 if(near){let gx=Math.round(p.x),gz=Math.round(p.z);for(let r=0;r<=5&&!goals.length;r++)for(let x=gx-r;x<=gx+r;x++)for(let z=gz-r;z<=gz+r;z++)if(Math.max(Math.abs(x-gx),Math.abs(z-gz))===r&&local(x,z)&&workPointAllowed(nav,w,x,z)&&walkable(x,z,null,raid)&&(!exact||workConnector(nav,w,{x,z},p)&&routeConnectorClear(x,z,p.x,p.z,raid,cart)))goals.push({x,z});}
 const goalKeys=new Set(goals.map(g=>key(g.x,g.z))),heur=(x,z)=>{let d=Math.hypot(x-p.x,z-p.z);if(goals.length){d=Infinity;for(let g of goals)d=Math.min(d,Math.hypot(x-g.x,z-g.z));}return d*.72};
 const heap=new RouteHeap(),prev=new Map(),scores=new Map(),points=new Map();let best=null,bestScore=Infinity;
 for(let q of starts){let k=key(q.x,q.z),g=dist2(w,q);scores.set(k,g);points.set(k,q);heap.push({...q,k,g,f:g+heur(q.x,q.z)});}
 function result(q,final){let route=[];for(let k=q.k;k!==undefined;k=prev.get(k)){let a=points.get(k);route.unshift({x:a.x,z:a.z});}if(route.length&&dist2(w,route[0])<.08)route.shift();if(final&&exact&&workConnector(nav,w,q,p)&&routeConnectorClear(q.x,q.z,p.x,p.z,raid,cart)&&dist2(q,p)>.02)route.push({x:p.x,z:p.z});return {route,final};}
 while(heap.length){let q=heap.pop();if(q.g!==scores.get(q.k))continue;
 if(goalKeys.has(q.k))return result(q,true);
 let remaining=dist2(q,p),travel=dist2(q,w),score=remaining+q.g*.12;if(!near&&travel>2&&remaining<dist-1&&score<bestScore){best=q;bestScore=score;}
 for(let i=0;i<8;i++){let [dx,dz]=LAND_DIRS[i],x=q.x+dx,z=q.z+dz;if(!local(x,z)||!landEdge(nav,q.x,q.z,i,raid,cart)||!workConnector(nav,w,q,{x,z}))continue;let k=key(x,z),g=q.g+Math.hypot(dx,dz)*(roads.has(x+','+z)?.72:1)+Math.abs(ground(x,z)-ground(q.x,q.z))*.28;if(g>=(scores.get(k)??Infinity))continue;scores.set(k,g);prev.set(k,q.k);points.set(k,{x,z});heap.push({x,z,k,g,f:g+heur(x,z)});}
 }
 return best?result(best,false):null;
}
self.onmessage=e=>{let m=e.data;if(m.type==='snapshot'){snapshot=m.nav;MIN=m.min??-72;MAX=m.max??72;WORLD_SIZE=MAX-MIN;S.terrainEdits=m.edits;S.terrainVersion=m.terrainVersion??1;S.netherPools=m.netherPools||null;S.overworldBiomes=m.overworldBiomes||null;return}if(m.type==='route'){try{self.postMessage({id:m.id,result:search(m.w,m.p,m.full||false)})}catch(error){self.postMessage({id:m.id,result:null,error:String(error)})}}};
