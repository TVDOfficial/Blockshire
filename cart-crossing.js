'use strict';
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
