'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../game.js'),'utf8');
const engine=src.slice(src.indexOf('const NETHER_NATIVES='),src.indexOf('function hostileName(e){'));
function run(){
 const S={realm:'Nether',seq:100,day:1,time:12,elapsed:100,netherNextThreat:0,unlocks:['Overworld','Nether'],events:[],netherLoot:[],r:{blazeRod:0,enderPearl:0}};
 const window={},v=[],people=[{id:8,name:'Ada',x:2,z:2,hp:100,realm:'Nether',role:'Guard'}],depot={id:222,x:6,z:4,type:'storage',realm:'Nether',progress:1},gates=[{id:1,type:'nether',realm:'Nether',x:0,z:0,progress:1}];
 const drop={x:6,z:6,depot:222};
 let room=10,walkNow=true,storage=true,toastMsg='';
 const dist2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const box=vm.createContext({S,window,uiDirty:false,objectsDirty:false,fx:[],v,nightHours(){throw Error('native spawn must not depend on night')},
  R:()=>S.realm,workers:()=>people,netherFortresses:()=>[],buildings:()=>[...gates,...(storage?[depot]:[])],inside:()=>true,walkable:()=>true,wet:()=>false,
  PATH_WORK_STEPS:[[1,0],[-1,0],[0,1],[0,-1]],own:()=>true,ground:()=>0,segmentClear:()=>true,isChild:()=>false,complete:b=>b.progress===1,
  difficultySettings:()=>({damage:1}),clearWorkerRoute(){},hash:()=>.5,dist2,nearest:(a,b)=>b.slice().sort((x,y)=>dist2(a,x)-dist2(a,y))[0],
  log(){},saveGame(){},renderSelection(){},worldSound(){},toast:s=>{toastMsg=s;return false},storageIntakeFree:()=>room,
  storageSites:()=>storage?[drop]:[],dropPoint:()=>storage?drop:null,
  walk:(w,p)=>{if(!walkNow)return false;w.x=p.x;w.z=p.z;return true},
  depositCargo:(w,d)=>{assert.equal(d,depot);for(const [k,n] of Object.entries(w.carry))S.r[k]+=n;w.carry=null}});
 vm.runInContext(engine,box);
 return {S,worker:people[0],box,window,setRoom:n=>{room=n},setWalk:b=>{walkNow=b},setDepot:b=>{storage=b},toast:()=>toastMsg}
}
test('Blazes and Endermen spawn without a night gate, away from portals and only in the Nether',()=>{
 const {S,box}=run();
 box.netherEncounterTick();assert.equal(S.events[0].netherNative,'blaze');
 assert.ok(Math.hypot(S.events[0].x,S.events[0].z)>=7);
 S.time=23;S.elapsed=200;box.netherEncounterTick();
 assert.deepEqual(Array.from(S.events,e=>e.netherNative),['blaze','enderman']);
 S.realm='Overworld';S.elapsed=300;assert.equal(box.spawnNetherNative(),false);
 const e=S.events[0];box.netherNativeTick(e,.2);assert.equal(e.hp,0);
});
test('defeated native loot is reserved, carried and deposited once, never credited from a click',()=>{
 const {S,box,window,worker,setRoom,setWalk,setDepot,toast}=run();
 const blaze={id:82,realm:'Nether',netherNative:'blaze',hp:0,x:8,z:9},ender={...blaze,id:83,netherNative:'enderman'};
 assert.equal(box.recordNetherDrop(blaze),true);assert.equal(box.recordNetherDrop(blaze),false);
 assert.equal(box.recordNetherDrop(ender),true);
 assert.deepEqual(Array.from(S.netherLoot,x=>x.material),['blazeRod','enderPearl']);
 const id=S.netherLoot[0].id;
 setDepot(false);assert.equal(window.sendNetherLootCollector(id),false);assert.match(toast(),/Storage/);
 setDepot(true);setRoom(0);assert.equal(window.sendNetherLootCollector(id),false);assert.match(toast(),/room/);
 setRoom(10);assert.equal(window.sendNetherLootCollector(id),true);
 assert.equal(window.sendNetherLootCollector(id),false);assert.equal(S.r.blazeRod,0);
 setWalk(false);box.netherLootWorkerTick(worker,1);assert.equal(S.netherLoot.length,2);
 setWalk(true);box.netherLootWorkerTick(worker,1);
 assert.equal(S.netherLoot.length,1);assert.equal(worker.carry.blazeRod,1);assert.equal(S.r.blazeRod,0);
 setDepot(false);box.netherLootWorkerTick(worker,1);assert.equal(worker.carry.blazeRod,1);
 setDepot(true);box.netherLootWorkerTick(worker,1);assert.equal(S.r.blazeRod,1);
 assert.equal(box.netherLootWorkerTick(worker,1),false);assert.equal(S.r.blazeRod,1);
});
