'use strict';
const assert=require('node:assert/strict'), {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const engine=source.slice(source.indexOf('function electrical(b)'),source.indexOf('function redstoneWorkshopUnlocked()'));
function circuit(){
 const state={buildings:[],realm:'Overworld'},window={};
 const box=vm.createContext({S:state,window,moveId:null,isPiston:()=>false,samplePressurePlates(){},saveGame(){},renderSelection(){},objectsDirty:false,uiDirty:false,
  complete:b=>b.hp>0&&b.progress>=1,buildings:()=>state.buildings.filter(b=>b.realm===state.realm),R:()=>state.realm,
  specs:{redwire:{size:1},lever:{size:1},redlamp:{size:1},lamp:{size:1},grinder:{size:6},ironfarm:{size:5}},structureSize:b=>b.type==='grinder'?(b.grinderDesign===2?6:4):b.type==='ironfarm'?5:1});
 vm.runInContext(engine,box);
 const put=(type,x,z,extra={})=>{
  const b={id:state.buildings.length+1,type,x,z,hp:100,progress:1,realm:'Overworld',rotation:0,...extra};
  state.buildings.push(b);return b
 };
 return {state,put,box,power:box.isPowered}
}
test('rotating a straight wire immediately drops it and its lamps without dropping alternate feeds',()=>{
 const {put,power,box}=circuit();
 const source=put('lever',0,0,{on:true}),wire=put('redwire',1,0),lamp=put('redlamp',2,0),street=put('lamp',1,-1);
 assert.deepEqual([power(wire),power(lamp),power(street)],[true,true,false]);
 wire.rotation=1;
 assert.deepEqual([power(wire),power(lamp),power(street)],[false,false,false]);
 const alternate=put('lever',1,1,{on:true});
 assert.deepEqual([power(wire),power(lamp),power(street)],[true,false,true]);
 alternate.on=false;wire.rotation=2;
 assert.deepEqual([power(wire),power(lamp),power(street)],[true,true,false]);
 wire.x=1.5;
 assert.equal(power(lamp),false,'half-tile gap does not jump');
 wire.x=1;box.moveId=wire.id;
 assert.equal(power(lamp),false,'preview does not carry current through the old site');
 box.moveId=null;wire.relocating=true;
 assert.equal(power(lamp),false,'rebuilding at the new site carries no current');
 wire.relocating=false;source.on=false;
 assert.equal(power(lamp),false);
 source.on=true;assert.equal(power(lamp),true)
});
test('reciprocal wire ports carry corner and T-junction signals, terminal lamps do not relay',()=>{
 const {put,power,box}=circuit();
 put('lever',0,0,{on:true});put('redwire',1,0);
 const corner=put('redwire',2,0,{wirePorts:3,rotation:1}),second=put('redwire',2,-1),lamp=put('lamp',2,-2),end=put('redwire',2,-3,{rotation:1});
 assert.equal(power(corner),true);assert.equal(power(second),false,'neighbor must have a reciprocal port');
 second.rotation=1;
 assert.equal(power(second),true);assert.equal(power(lamp),true);assert.equal(power(end),false,'lamp is a terminal');
 assert.equal(box.window.setRedstoneWireLayout(corner.id,7),true);
 assert.equal(power(lamp),true);
});
test('migration preserves an old multi-direction branch and saves it as a rotatable shape',()=>{
 const {put,power,box,state}=circuit();
 put('lever',0,0,{on:true});const wire=put('redwire',1,0,{rotation:2});const a=put('redlamp',2,0),b=put('redlamp',1,-1);
 assert.deepEqual([power(a),power(b)],[true,false]);
 box.migrateRedstonePorts();assert.equal(state.redstonePortVersion,1);
 assert.deepEqual([power(a),power(b)],[true,true]);
 const old=wire.wirePorts;wire.rotation=3;box.migrateRedstonePorts();
 assert.equal(wire.wirePorts,old);assert.deepEqual([power(a),power(b)],[false,true])
});
