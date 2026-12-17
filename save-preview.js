'use strict';
(function(root){
  const W=860,H=388,PAD=34,MAX_SPAN=112,MAX_BUILDINGS=320,MAX_ROADS=1700;
  const REALM='Overworld';
  const FIELD=new Set(['farm','treefarm','melon','pen','sugarcane']);
  const ROAD={road:'#cfb88e',cobble:'#ced0bf',quartz:'#ebe0b7',bridge:'#d7a371',cobblebridge:'#d4d2c8',quartzbridge:'#ebe0bc'};
  const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<=210&&Math.abs(p.z)<=210;
  function crop(a,b,c){if(b-a<=MAX_SPAN)return [a,b];const left=Math.min(b-MAX_SPAN,Math.max(a,c-MAX_SPAN/2));return [left,left+MAX_SPAN]}
  function plan(save,options={}){
    if(!Array.isArray(save?.owned?.Overworld)||!save.owned.Overworld.length)return null;
    const size=16; // Match the game's 16-block claimed plots.
    const town=point(save.townPosition)?{x:save.townPosition.x,z:save.townPosition.z}:{x:0,z:0};
    let a=town.x-10,b=town.x+10,c=town.z-10,d=town.z+10;
    const plots=[],structures=[];
    function grow(x,z,rx,rz){a=Math.min(a,x-rx);b=Math.max(b,x+rx);c=Math.min(c,z-rz);d=Math.max(d,z+rz)}
    for(const key of save.owned.Overworld.slice(0,625)){
      if(typeof key!=='string'||!/^-?\d{1,2},-?\d{1,2}$/.test(key))continue;
      const [px,pz]=key.split(',').map(Number);
      if(Math.abs(px)>12||Math.abs(pz)>12)continue;
      const x=px*size-.5,z=pz*size-.5;plots.push({x,z});grow(x,z,size/2,size/2);
    }
    for(const o of (save.buildings||[]).slice(0,5000)){
      if(o.realm!==REALM||!point(o))continue;
      const spec=options.building?.(o.type);
      const half=Number.isFinite(spec?.size)?Math.max(.5,Math.min(8,spec.size/2)):.65;
      const kind=o.type==='house'?'house':FIELD.has(o.type)?'field':['civic','outpost','hall','castle','palace'].includes(o.type)?'civic':'work';
      structures.push({x:o.x,z:o.z,half,kind,rotation:o.rotation,ruin:o.hp<=0,draft:o.progress<1});
      grow(o.x,o.z,half,half);
    }
    const [x0,x1]=crop(a-3,b+3,town.x),[z0,z1]=crop(c-3,d+3,town.z);
    const hits=(x,z,s=.5)=>x+s>x0&&x-s<x1&&z+s>z0&&z-s<z1;
    const center=(x,z)=>Math.abs(x-town.x)+Math.abs(z-town.z);
    const compare=(p,q)=>center(p.x,p.z)-center(q.x,q.z)||p.z-q.z||p.x-q.x;
    const buildings=structures.filter(o=>hits(o.x,o.z,o.half)).sort(compare).slice(0,MAX_BUILDINGS);
    const lanes=new Map();let roadCount=0,roadOutside=0;
    for(const o of (save.roads||[]).slice(0,60000)){
      if(o.realm!==REALM||!point(o)||!Object.hasOwn(ROAD,o.type))continue;
      roadCount++;
      if(!hits(o.x,o.z)){roadOutside++;continue}
      const key=Math.round(o.x)+','+Math.round(o.z);
      if(!lanes.has(key))lanes.set(key,{x:o.x,z:o.z,type:o.type});
    }
    const roads=Array.from(lanes.values()).sort(compare).slice(0,MAX_ROADS);
    const xSpan=x1-x0,zSpan=z1-z0,span=xSpan+zSpan,scale=Math.min((W-2*PAD)/span,(H-2*PAD)/(.53*span+12));
    return {x0,x1,z0,z1,xSpan,zSpan,scale,town,plots:plots.filter(o=>hits(o.x,o.z,size/2)),plotsTotal:plots.length,size,
      buildings,buildingsTotal:structures.length,housesTotal:structures.filter(o=>o.kind==='house'&&!o.ruin).length,
      roads,roadCount,roadOutside,simplified:lanes.size>roads.length||roadCount-roadOutside>lanes.size,
      clipped:xSpan<b-a+6||zSpan<d-c+6||roadOutside>0||structures.length>buildings.length};
  }
  function paint(canvas,m,save,options={}){
    const g=canvas.getContext('2d',{alpha:false});
    if(!g||!m)return false;
    canvas.width=W;canvas.height=H;
    const {x0,x1,z0,z1,xSpan,zSpan,scale}=m;
    const project=(x,z,y=0)=>[W/2+(x-(x0+x1)/2-z+(z0+z1)/2)*scale,H/2+12+((x-(x0+x1)/2+z-(z0+z1)/2)*.53-y*.92)*scale];
    function face(pts,fill,stroke){
      g.beginPath();pts.forEach(([x,z,y],i)=>{const p=project(x,z,y);i?g.lineTo(...p):g.moveTo(...p)});g.closePath();
      if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.stroke()}
    }
    const square=(x,z,r,y)=>[[x-r,z-r,y],[x+r,z-r,y],[x+r,z+r,y],[x-r,z+r,y]];
    const terrain=(x,z)=>options.surface?options.surface(save,Math.round(x),Math.round(z)):0;
    const level=(x,z)=>terrain(x,z)??-.85;
    const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#264137');bg.addColorStop(1,'#101e1b');
    g.fillStyle=bg;g.fillRect(0,0,W,H);g.lineJoin='round';g.lineWidth=1;
    face([[x0,z0,-1],[x1,z0,-1],[x1,z1,-1],[x0,z1,-1]],'#14251f','#576d55');
    const countX=Math.ceil(xSpan/Math.max(1,Math.ceil(Math.max(xSpan,zSpan)/60)));
    const countZ=Math.ceil(zSpan/Math.max(1,Math.ceil(Math.max(xSpan,zSpan)/60)));
    const dx=xSpan/countX,dz=zSpan/countZ;
    for(let sum=0;sum<=countX+countZ-2;sum++)for(let i=Math.max(0,sum-countZ+1);i<=Math.min(sum,countX-1);i++){
      const j=sum-i,x=x0+i*dx,z=z0+j*dz,X=x+dx,Z=z+dz,cx=x+dx/2,cz=z+dz/2;
      const surface=terrain(cx,cz),y=surface??-.85;
      const t=(Math.imul(Math.floor(cx),113)+Math.imul(Math.floor(cz),43)&7)-3,h=Math.round(Math.max(0,Math.min(5,y)));
      const grass='rgb('+(79+h*6+t)+','+(117+h*8+t)+','+(70+h*5+t)+')';
      const east=i<countX-1?level(cx+dx,cz):-1.8,south=j<countZ-1?level(cx,cz+dz):-1.8;
      if(y>east)face([[X,z,y],[X,Z,y],[X,Z,east],[X,z,east]],surface===null?'#2b5067':'#5f5a41');
      if(y>south)face([[x,Z,y],[X,Z,y],[X,Z,south],[x,Z,south]],surface===null?'#203f52':'#454a34');
      const fill=surface===null?'#4b829a':grass;
      face([[x,z,y],[X,z,y],[X,Z,y],[x,Z,y]],fill,fill);
    }
    const inMap=([x,z])=>x>=x0&&x<=x1&&z>=z0&&z<=z1;
    for(const {x,z} of m.plots){
      const r=m.size/2;
      const corners=[[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]];
      if(!corners.every(inMap))continue;
      g.beginPath();
      for(let i=0;i<4;i++)for(let j=0;j<16;j++){
        const p=corners[i],q=corners[(i+1)%4],x=p[0]+(q[0]-p[0])*j/16,z=p[1]+(q[1]-p[1])*j/16;
        const at=project(x,z,level(x,z)+.07);i||j?g.lineTo(...at):g.moveTo(...at);
      }
      g.closePath();g.strokeStyle='#d6e0b098';g.lineWidth=1.2;g.stroke();
    }
    g.lineWidth=.9;
    const props=[...m.roads.map(o=>({...o,road:true})),...m.buildings,{...m.town,town:true}];
    props.sort((a,b)=>a.x+a.z-b.x-b.z||Number(!!b.road)-Number(!!a.road));
    for(const b of props){
      const {x,z}=b,y=level(x,z);
      if(b.road){const deck=b.type.includes('bridge')?Math.max(.13,y+.09):y+.06;face(square(x,z,.51,deck),ROAD[b.type]);continue}
      if(b.town){
        const [px,py]=project(x,z,y+.16),r=Math.max(5,Math.min(12,scale*1.1));g.beginPath();g.arc(px,py,r,0,Math.PI*2);g.fillStyle='#f6d47a';g.fill();g.strokeStyle='#55472c';g.lineWidth=2;g.stroke();g.lineWidth=.9;continue;
      }
      const r=Math.max(.54,b.half*.83);
      const tall=b.ruin?.26:b.draft?.36:b.kind==='field'?.13:b.kind==='civic'?Math.min(3,r*1.45):Math.min(2.4,r*1.15);
      const h=y+tall,roof=h+(b.ruin||b.draft||b.kind==='field'?0:Math.min(1.35,r*.65));
      const wall=b.ruin?'#8b8981':b.draft?'#c0ab86':'#e1bc85';
      const top=b.ruin?'#aca698':b.draft?'#d2bd8f':b.kind==='field'?'#6b533c':b.kind==='house'?'#b95f43':b.kind==='civic'?'#d9ab55':'#6d7b92';
      const dark=b.ruin?'#827e76':b.draft?'#b39b75':b.kind==='house'?'#894532':b.kind==='civic'?'#af7b43':'#546576';
      const [a,c,d,e]=square(x,z,r,h);
      face([c,d,[x+r,z+r,y],[x+r,z-r,y]],wall,'#443a2d85');
      face([d,e,[x-r,z+r,y],[x+r,z+r,y]],b.kind==='field'?'#564331':'#a48865','#443a2d85');
      if(roof===h){
        face([a,c,d,e],top,'#443a2d85');
        if(b.kind==='field'&&!b.ruin&&scale*r>4){
          for(const f of [-.54,0,.54]){
            const row=f*r,half=r*.83,t=r*.115;
            face([[x-half,z+row-t,h],[x+half,z+row-t,h],[x+half,z+row+t,h],[x-half,z+row+t,h]],'#afba6a');
          }
        }
      }else if(Number.isInteger(b.rotation)&&b.rotation%2){
        const m=[x-r,z,roof],n=[x+r,z,roof];
        face([a,c,n,m],dark);face([c,d,n],wall);face([m,n,d,e],top,'#443a2d85');
      }else{
        const m=[x,z-r,roof],n=[x,z+r,roof];
        face([a,m,n,e],top);face([m,c,d,n],dark,'#443a2d85');face([e,n,d],wall,'#443a2d85');
      }
    }
    // Show north in projected space instead of suggesting this is a north-up map.
    g.fillStyle='#e7e9c9';g.textAlign='center';g.font='bold 16px system-ui,sans-serif';g.fillText('N',W-31,28);
    g.beginPath();g.moveTo(W-29,35);g.lineTo(W-40,39);g.lineTo(W-34,47);g.closePath();g.fill();
    return true;
  }
  const api={plan,paint,limits:Object.freeze({buildings:MAX_BUILDINGS,roads:MAX_ROADS,span:MAX_SPAN,width:W,height:H})};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.BlockshireSavePreview=api;
})(globalThis);
