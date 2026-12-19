'use strict';
const { test }=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const apronCode=source.slice(source.indexOf('function portalApronApproaches('),source.indexOf('function cottageRubble('));
const linkCode=source.slice(source.indexOf('function syncNetherPortalLinks(){'),source.indexOf('function portalLand(realm,origin=null){'));
function fixture(){
 const base={x:19.5,z:1.5,realm:'Overworld',type:'nether',hp:100,progress:1,id:13,rotation:2};
 const other={...base,id:14,x:27.5,z:1.5};
 const S={seq:40,owned:{Overworld:['1,0','2,0'],Nether:['0,0']},buildings:[base,other],realm:'Overworld',terrainEdits:{},roads:[],r:{gold:876}};
 const tile=(x,z)=>Math.floor((x+8)/16)+','+Math.floor((z+8)/16);
 const context=vm.createContext({S,R:()=>S.realm,complete:b=>b.hp>0&&b.progress===1,tile,navRevision:0,objectsDirty:false,terrainDirty:false,uiDirty:false,
  withRealm:(realm,f)=>{S.realm=realm;try{return f()}finally{S.realm='Overworld'}},specs:{nether:{size:4},house:{size:4}},PLACE_EPS:1e-6,
  own:(x,z)=>S.owned[S.realm].includes(tile(x,z)),buildings:()=>S.buildings.filter(b=>b.realm===S.realm),
  MAX:100,structureSize:()=>4,inside:()=>false,dist2:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),footprintCells:(x,z)=>[{x,z}],wet:(x,z)=>!!S.blockedWater,ground:()=>0,foundationHeight:()=>0,
  accessibleApproaches:g=>[{x:g.x+2.68,z:g.z},{x:g.x-2.68,z:g.z}],PATH_WORK_STEPS:[[1,0],[-1,0],[0,1],[0,-1]],
  walkable:()=>!S.blockedExit,portalSegmentClear:()=>!S.blockedExit});
 vm.runInContext(apronCode+linkCode,context);
 return {base,other,S,...context}
}
test('portals mirror 1:1 with one free Nether partner per completed origin, including older saves',()=>{
 const {S,base,other,syncNetherPortalLinks,linkedNetherGate}=fixture();
 syncNetherPortalLinks();
 const a=linkedNetherGate(base),b=linkedNetherGate(other),ids=[a.id,b.id];
 assert.equal(b.x-a.x,8);assert.equal(b.z-a.z,0);
 assert.deepEqual([a.x,a.z,a.rotation],[base.x,base.z,base.rotation]);
 const before=[S.seq,S.r.gold,S.buildings.length];
 syncNetherPortalLinks();assert.deepEqual([S.seq,S.r.gold,S.buildings.length],before);
 base.x=19;base.rotation=0;syncNetherPortalLinks();
 assert.deepEqual([a.id,a.x,a.rotation],[ids[0],base.x,base.rotation]);
 S.buildings.push({...b,id:999});syncNetherPortalLinks();
 assert.equal(S.buildings.filter(q=>q.linkedNetherOrigin===other.id).length,1);
 S.buildings.splice(S.buildings.indexOf(base),1);syncNetherPortalLinks();
 assert.equal(linkedNetherGate(base),null);assert.deepEqual(S.terrainEdits,{})
});
test('unclaimed plot, lava, collision and blocked approaches deny villagers without clearing terrain',()=>{
 const {S,base,syncNetherPortalLinks,netherLanding}=fixture();syncNetherPortalLinks();
 assert.match(netherLanding(base).problem,/Claim/);assert.equal(netherLanding(base).spot,null);
 S.owned.Nether.push('1,0');
 assert.ok(netherLanding(base).spot);
 S.blockedWater=true;assert.match(netherLanding(base).problem,/No safe landing/);
 S.blockedWater=false;S.blockedExit=true;assert.equal(netherLanding(base).spot,null);
 S.blockedExit=false;S.buildings.push({...base,id:801,type:'house',realm:'Nether'});
 assert.equal(netherLanding(base).spot,null);assert.equal(S.buildings.at(-1).id,801);
 assert.deepEqual(S.terrainEdits,{});
});
