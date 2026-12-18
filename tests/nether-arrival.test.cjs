'use strict';
const test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../game.js'),'utf8');
const pick=(x)=>src.split(/\r?\n/).find(line=>line.startsWith('function '+x+'('));
function fixture(realm){
 const state={realm,buildings:[],r:{gold:123,quartz:800}};
 const context=vm.createContext({S:state,R:()=>state.realm,buildings:()=>state.buildings,complete:b=>b.progress===1,hypot:Math.hypot,
  campChest:()=>({x:0,z:0}),townPosition:()=>({rotation:0}),civicCore:()=>null,townLocal:(x,z)=>({x,z}),STARTER_CAMP_FIRE_Z:1,
  depotFrontApproaches:b=>[{x:b.x,z:b.z+2,depot:b.id}],levelOf:b=>b.level||1,dist2:(x,y)=>Math.hypot(x.x-y.x,x.z-y.z)});
 vm.runInContext(['storageSites','campObstacles','netherLegacyHall','storageBuildingCapacity','storageRoster','storageCapacity'].map(pick).join('\n'),context);
 return {state,...context};
}
test('Nether has no fallback chest or camp obstacles; a real depot remains a valid delivery site',()=>{
 const {state,storageSites,campObstacles}=fixture('Nether');
 a.equal(campObstacles().length,0);a.equal(storageSites({x:0,z:0,carry:{quartz:4}}).length,0);
 state.buildings.push({id:6,type:'storage',realm:'Nether',x:3,z:3,progress:1});
 const sites=storageSites({x:0,z:0,carry:{quartz:4}});
 a.equal(sites.length,1);a.equal(sites[0].depot,6);a.equal(sites.some(x=>x.chest),false);
 state.realm='Overworld';state.buildings=[];a.ok(campObstacles().length);a.ok(storageSites({x:0,z:0}).some(x=>x.chest));
});
test('old Nether halls remain in saved data without pretending to be Town Halls or reducing stock',()=>{
 const {state,storageBuildingCapacity,storageCapacity}=fixture('Nether');
 const capital={id:1,type:'civic',realm:'Overworld',level:1,progress:1};
 const legacy={id:2,type:'hall',realm:'Nether',level:2,progress:1};
 const storage={id:3,type:'storage',realm:'Nether',level:1,progress:1};
 state.buildings.push(capital,legacy,storage);
 a.equal(storageBuildingCapacity(legacy),0);a.equal(storageCapacity(),1050);
 a.equal(state.buildings.includes(legacy),true);a.equal(state.r.quartz,800);
});

test('a Nether keep reserves walls but not its usable courtyard or entrance',()=>{
 const before=src.indexOf('function netherFortresses(){'),after=src.indexOf('function linkedNetherGate(origin){',before);
 const S={netherFortresses:[{id:1,x:24,z:-20}]};
 let realm='Nether';
 const context=vm.createContext({S,R:()=>realm});
 vm.runInContext(src.slice(before,after),context);
 a.equal(context.netherFortressBoxes().length,11);
 a.equal(context.netherFortressConflict(24,-20,1.9),false);
 a.equal(context.netherFortressConflict(24,-15.85,1),false);
 a.equal(context.netherFortressConflict(19.65,-20,.49),true);
 realm='Overworld';a.deepEqual(Array.from(context.netherFortressBoxes()),[]);
});
