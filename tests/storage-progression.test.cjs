'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=readFileSync(path.join(__dirname,'../game.js'),'utf8');
function segment(start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'Expected source segment '+start);
 return source.slice(a,b)
}
function fixture(){
 const hall={type:'civic',realm:'Overworld',hp:100,level:1,progress:1};let realm='Overworld';
 const S={buildings:[hall],r:{wood:760,food:900},storageMaterialLimits:{}};
 const context=vm.createContext({
  S,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),complete:b=>b.hp>0&&b.progress>=1,levelOf:b=>Math.max(1,b?.level||1),
  globalCivic:()=>S.buildings.find(b=>b.type==='civic'&&b.realm==='Overworld'&&b.hp>0&&b.progress>=1),
  buildings:()=>S.buildings.filter(b=>b.realm===realm),R:()=>realm,
  chapterIndex:()=>3,CHAPTERS:[{name:'I'},{name:'II'},{name:'III'},{name:'IV'}],
 });
 vm.runInContext([
  segment('function storageInfrastructure(', 'function buildLimit('),
  segment('function upgradeRequirements(', '\nfunction'),
  segment('function storedResource(', 'function storageRemovalPlan(').split('\n').filter(l=>l.startsWith('function storedResource(')||l.startsWith('function storageBuildingCapacity(')||l.startsWith('function netherLegacyHall(')||l.startsWith('function storageCapacity(')||l.startsWith('function storageRoster(')).join('\n'),
  source.split(/\r?\n/).find(l=>l.startsWith('const NETHER_RELICS=')),
  segment('const STORAGE_SHARES=', 'function storageIntakeFree('),
 ].join('\n'),context);
 const add=(type='storage',properties={})=>{
  const node={id:S.buildings.length+1,type,realm,hp:100,level:1,progress:1,...properties};S.buildings.push(node);return node;
 };
 return {context,add,S,hall,realm:r=>{realm=r}};
}
test('storage curve preserves starting slots and gives 500 each to a Grand Town Hall with one L2 depot',()=>{
 const {context:c,add,S,hall}=fixture(),caps=()=>['wood','stone','food'].map(k=>c.storageAutoCap(k));
 S.buildings=[];assert.deepEqual(caps(),[108,90,99]);S.buildings=[hall];
 assert.deepEqual(caps(),[216,180,198]);
 const depot=add('storage',{progress:0});assert.deepEqual(caps(),[216,180,198]);
 depot.progress=1;assert.deepEqual(caps(),[366,330,348]);assert.equal(c.storageAutoCap('gold'),Infinity);assert.equal(c.storageAutoCap('ore'),315);
 depot.progress=0;depot.relocating=true;assert.deepEqual(caps(),[366,330,348]);
 hall.level=2;depot.level=2;assert.deepEqual(caps(),[500,500,500]);assert.equal(c.storageAutoCap('ore'),720);
 assert.equal(c.storageMaterialCap('food',c.storageCapacity(depot),depot),250);
 add();assert.deepEqual(caps(),[650,650,650]);
 hall.level=3;depot.level=3;assert.deepEqual(caps(),[1480,1480,1480]);
 assert.deepEqual(S.r,{wood:760,food:900});assert.equal(c.storageMaterialFree('food'),Math.max(0,c.storageAutoCap('food')-900));
 S.storageMaterialLimits.food=20;assert.equal(c.storageMaterialCap('food'),20);
});
test('new depots and storage upgrades follow the completed hall without invalidating legacy storage',()=>{
 const {context:c,add,S,hall,realm}=fixture();
 const req=b=>c.upgradeRequirements(b).every(r=>r.ok);
 assert.equal(c.storageBuildLimit('storage',1),'');
 assert.match(c.storageBuildLimit('warehouse',1),/Grand Town Hall/);
 const one=add('storage',{progress:0});assert.match(c.storageBuildLimit('storage',1),/Storage limit: 1.*Grand Town Hall/);
 one.progress=1;assert.equal(req(one),false);
 hall.level=2;assert.equal(req(one),true);assert.equal(c.storageBuildLimit('storage',1),'');
 const two=add('storage');assert.match(c.storageBuildLimit('warehouse',1),/Storage limit: 2.*Civic Palace/);
 one.level=2;assert.equal(req(one),false);
 hall.level=3;assert.equal(req(one),true);
 assert.equal(c.storageBuildLimit('warehouse',2),'');assert.match(c.storageBuildLimit('warehouse',3),/Storage limit: 4/);
 hall.level=1;assert.match(c.storageBuildLimit('storage',1),/Storage limit: 1/);
 assert.equal(two.hp,100);assert.equal(one.level,2);assert.equal(c.storageCapacity(),2850);
 realm('Nether');assert.equal(c.storageBuildLimit('storage',1),'');add();
 assert.match(c.storageBuildLimit('storage',1),/Storage limit: 1/);
 assert.equal(S.buildings.length,4);
});
