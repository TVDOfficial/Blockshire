'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const hairCode=source.slice(source.indexOf(' // The crown covers'),source.indexOf('}else if(!military||!w.equip)',source.indexOf(' // The crown covers')));
const tunicCode=source.slice(source.indexOf('const build=fittedTunic?'),source.indexOf('}else part(0,.65',source.indexOf('const build=fittedTunic?')))+'}';
function boxes(code,extra={}){
 const out=[];
 vm.runInNewContext(code,{w:{id:1,hairStyle:0,role:'Idle'},hair:'hair',shirt:'shirt',fittedTunic:true,part:(x,y,z,w,h,d,c)=>out.push({lo:[x-w/2,y,z-d/2],hi:[x+w/2,y+h,z+d/2],c}),...extra});
 return out;
}
const covers=(b,p)=>p.every((n,i)=>n>=b.lo[i]&&n<=b.hi[i]);
const overlaps=(a,b)=>a.lo.every((x,i)=>x<b.hi[i]&&a.hi[i]>b.lo[i]);
test('three adult hairstyles have a continuous hairline, connected strands and open eyes',()=>{
 for(const hairStyle of [0,1,2])for(const id of [1,2]){
  const all=boxes(hairCode,{w:{id,hairStyle}}),hair=all.filter(b=>b.c==='hair');
  const seen=new Set([hair[0]]);for(const _ of hair)for(const b of hair)if([...seen].some(a=>overlaps(a,b)))seen.add(b);
  assert.equal(seen.size,hair.length,'every hair detail must connect physically to the crown');
  for(const x of [-.206,-.10,0,.10,.206])for(const z of [-.194,0,.194])
   assert(hair.some(b=>covers(b,[x,1.612,z])),'no bare scalp above the head surface');
  for(const x of [-.105,.105]){
   assert(hair.some(b=>covers(b,[x,1.529,.203])),'no exposed seam between hairline and cap');
   assert(!hair.some(b=>covers(b,[x,1.415,.213])),'eye openings stay clear');
  }
  assert(hair.length<=12);
 }
});
test('adult tunics have three restrained fits independent of work or hair',()=>{
 const profiles=new Set();
 for(let id=1;id<28;id++){
  const w={id,role:'Idle',hairStyle:0},first=boxes(tunicCode,{w}).filter(b=>b.c==='shirt');
  const different=boxes(tunicCode,{w:{...w,role:'Smith',hairStyle:2}}).filter(b=>b.c==='shirt');
  assert.deepEqual(first,different);
  assert(first.every(b=>b.lo[2]<.16&&b.hi[2]<=.213),'shirt layers seat inside the torso; no projecting block');
  profiles.add(JSON.stringify(first));
 }
 assert.equal(profiles.size,3);
});
