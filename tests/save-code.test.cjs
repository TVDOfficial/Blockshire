'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {gzipSync}=require('node:zlib');
const codec=require('../save-code.js');
const KEY='blockshire-save-v2',UNDO=KEY+'-transfer-backup';
const rules={buildings:new Set(['house','barracks','civic','farm']),roles:new Set(['Idle','Woodcutter','Farmer','Guard'])};
const originDayOne=()=>({
  version:2,day:1,r:{food:8,wood:0,gold:25},owned:{Overworld:['0,0']},
  workers:[{id:1,realm:'Overworld',name:'Rówan',x:0,z:1,role:'Idle',hp:100}],buildings:[],log:['A new settler arrived.']
});
const fixture=()=>({
  version:2,day:12,elapsed:2740,time:9.22,realm:'Overworld',
  r:{food:31,wood:15,gold:81},
  owned:{Overworld:['0,0','0,-1'],Nether:['0,0'],End:['0,0']},
  workers:[{id:1,realm:'Overworld',name:'Rówan',x:-2.5,z:1,role:'Guard',hp:99,parents:[],children:[]}],
  buildings:[{id:1,realm:'Overworld',type:'house',x:-3.5,z:-.5,hp:100,progress:1,level:1}],
  roads:[{realm:'Overworld',type:'road',x:3,z:2}],
  log:['Town Hall completed.'],kills:1,unlocks:['Overworld'],
  realmGovernment:{rank:1,settlements:{},regional:{version:1,factions:[{id:1,name:'Westmere',x:1,z:-3,status:'neutral',discovered:true}],expeditions:[],log:[{day:12,msg:'Discovered Westmere'}]}},
  progression:{chapter:1,goals:{defence:true}},
  council:{nextDay:14,serial:2,history:[{day:9,type:'rest',title:'A day of rest',choice:'Keep working',effect:'Morale -3'}],
    pending:{id:2,type:'rations',day:12,title:'A shortage of provisions',body:'Residents are worried about food.',shown:true,
      choices:[{title:'Share the reserve',description:'Distribute a small ration.',cost:{food:4},gain:{},effects:{happiness:-4}}]}},
  offlineAt:12345678,offlineEligible:true,lastOfflineReport:{text:'Local device return note'},diagnosticLog:[{message:'Do not include this log in a copy.'}]
});
const wrapped=raw=>'BS1.'+gzipSync(raw).toString('base64url');
class FakeStorage {
  constructor(initial={}){this.data=new Map(Object.entries(initial));this.writes=[];this.failSet=()=>false;this.failGet=false;}
  getItem(k){if(this.failGet)throw Error('storage blocked');return this.data.get(k)??null;}
  setItem(k,v){this.writes.push(['set',k]);if(this.failSet(k,v))throw Error('storage blocked');this.data.set(k,v);}
  removeItem(k){this.writes.push(['remove',k]);this.data.delete(k);}
}
const snapshot=(store)=>codec.snapshot(store,KEY);

test('an ordinary world round-trips, including relationships and world flags, without device-local metadata',async()=>{
  const world=fixture(),code=await codec.encode(world,rules);
  assert.match(code,/^BS1\.[A-Za-z0-9_-]+$/);
  const result=await codec.decode(code.slice(0,14)+'\n '+code.slice(14),rules);
  const {diagnosticLog,offlineAt,offlineEligible,lastOfflineReport,...worldOnly}=world;
  assert.deepEqual(JSON.parse(result.raw),worldOnly);
  assert.deepEqual(result.summary,{day:12,villagers:1,buildings:1,rank:1,chapter:2,plots:2});
  assert.ok(world.diagnosticLog.length);
  // Older valid BS1 codes sometimes included a local report and timestamps.
  assert.deepEqual(JSON.parse((await codec.decode(wrapped(JSON.stringify(world)),rules)).raw),worldOnly);
});
test('older v2 without dormant realms, roads or newer modules remains valid; incompatible major version does not',async()=>{
  const old=originDayOne();
  const roundtrip=await codec.decode(await codec.encode(old,rules),rules);
  assert.deepEqual(JSON.parse(roundtrip.raw),old);
  assert.equal(roundtrip.summary.chapter,1);
  await assert.rejects(()=>codec.decode(wrapped(JSON.stringify({...old,version:1})),rules),/not a valid/);
});
test('unknown, invalid, truncated and overlong codes are rejected without any storage write',async()=>{
  const code=await codec.encode(fixture(),rules);
  const store=new FakeStorage({[KEY]:JSON.stringify(originDayOne()),[UNDO]:'prior unreadable backup'});
  for(const pasted of ['BS1.BAD','BS99.'+code.slice(4),code.slice(0,-8),code+'-',wrapped('{')]){
    await assert.rejects(()=>codec.decode(pasted,rules),/not a valid/);
  }
  await assert.rejects(()=>codec.decode('BS1.'+'A'.repeat(codec.limits.input+1),rules),/too large/);
  const generousZip=wrapped(JSON.stringify({...fixture(),notes:' '.repeat(codec.limits.json+1000)}));
  assert.ok(generousZip.length<codec.limits.code);
  await assert.rejects(()=>codec.decode(generousZip,rules),/too large/);
  assert.deepEqual(store.writes,[]);
});
test('wrong-shaped data, unsupported types and out-of-range fields are rejected locally',async()=>{
  const a=fixture();
  const malformed=[
    {...a,owned:{...a.owned,Overworld:['0,0','0,not-a-plot']}},
    {...a,workers:[{...a.workers[0],role:'Unlisted role'}]},
    {...a,workers:[{...a.workers[0],x:9000}]},
    {...a,buildings:[{...a.buildings[0],progress:2}]},
    {...a,workers:[...a.workers,...a.workers]},
    {...a,buildings:[{...a.buildings[0],type:'unknown-old-hut'}]},
    {...a,events:{bad:true}},
    {...a,realmGovernment:{regional:{version:1,expeditions:[],log:[]}}},
    {...a,council:{pending:{id:1,choices:['not a choice']}}}
  ];
  for(const w of malformed)await assert.rejects(()=>codec.decode(wrapped(JSON.stringify(w)),rules),/not a valid/);
});
test('council records preserve paid choices, signed effects, history and exactly who receives them',async()=>{
  const base=fixture(),pending=base.council.pending,first=pending.choices[0];
  const variants=[first,{...first,ids:null},{...first,ids:[]},{...first,ids:[1,88],action:'roads'}];
  for(const choice of variants){
    const world={...base,council:{...base.council,pending:{...pending,choices:[choice]}}};
    assert.deepEqual(codec.readWorld(JSON.stringify(world),rules),world);
    const result=await codec.decode(await codec.encode(world,rules),rules);
    assert.deepEqual(JSON.parse(result.raw).council,world.council);
  }
  // A departed resident may still be listed for a valid pending choice.
  // Empty list, missing list, and null must not be collapsed to one another.
  assert.equal(base.council.pending.choices[0].ids,undefined);
});

test('incomplete or wrong-shaped council records never reach review or write storage',async()=>{
  const s=fixture(),c=s.council,p=c.pending,o=p.choices[0];
  const withChoice=patch=>({...c,pending:{...p,choices:[{...o,...patch}]}});
  const invalid=[
    ['missing all price/effect records',{...c,pending:{...p,choices:[{title:o.title,description:o.description}]}}],
    ['missing cost',withChoice({cost:undefined})],
    ['missing gain',withChoice({gain:undefined})],
    ['missing effects',withChoice({effects:undefined})],
    ['null price',withChoice({cost:null})],
    ['non-record gain',withChoice({gain:[]})],
    ['non-record effects',withChoice({effects:1})],
    ['negative cost',withChoice({cost:{food:-.000001}})],
    ['invalid gain amount',withChoice({gain:{wood:'2'}})],
    ['unknown council resource',withChoice({cost:{missingResource:0}})],
    ['unknown council effect',withChoice({effects:{missingEffect:1}})],
    ['numeric recipient list',withChoice({ids:1})],
    ['string recipient list',withChoice({ids:'1'})],
    ['object recipient list',withChoice({ids:{one:1}})],
    ['non-numeric recipient',withChoice({ids:['1']})],
    ['non-positive recipient',withChoice({ids:[0]})],
    ['missing clock serial',{...c,serial:undefined}],
    ['non-numeric next day',{...c,nextDay:'13'}],
    ['wrong pending serial',{...c,pending:{...p,id:0}}],
    ['wrong pending day',{...c,pending:{...p,day:{value:12}}}],
    ['wrong history day',{...c,history:[{...c.history[0],day:'9'}]}]
  ];
  const current=JSON.stringify(originDayOne()),initial={[KEY]:current,[UNDO]:'untouched'};
  const store=new FakeStorage(initial);
  for(const [label,council] of invalid){
    const world={...s,council},raw=JSON.stringify(world);
    await assert.rejects(()=>codec.decode(wrapped(raw),rules),{message:codec.messages.invalid},label);
    await assert.rejects(()=>codec.encode(world,rules),{message:codec.messages.invalid},label);
    assert.throws(()=>codec.replace(store,KEY,raw,current,snapshot(store),rules),{message:codec.messages.invalid},label);
  }
  const inconsistent=JSON.stringify({...s,council:invalid[0][1]});
  assert.throws(()=>codec.replace(store,KEY,current,inconsistent,snapshot(store),rules),/safely backed up/);
  assert.deepEqual([...store.data],Object.entries(initial));
  assert.deepEqual(store.writes,[]);
});

test('confirmed install makes a reversible copy, preserves existing reset/recovery slots and disables offline grants',()=>{
  const old=JSON.stringify(originDayOne()),original=JSON.stringify(fixture());
  const store=new FakeStorage({[KEY]:old,[KEY+'-backup']:'old reset backup',[KEY+'-recovery']:'old recovery'});
  const staged=snapshot(store);
  assert.deepEqual(store.writes,[],'looking at the source doesn’t import it');
  codec.replace(store,KEY,original,old,staged,rules,90000);
  const installed=JSON.parse(store.getItem(KEY));
  assert.equal(installed.day,12);assert.equal(installed.offlineAt,90000);assert.equal(installed.offlineEligible,false);
  assert.equal(store.getItem(UNDO),old);
  assert.equal(store.getItem(KEY+'-backup'),'old reset backup');
  assert.equal(store.getItem(KEY+'-recovery'),'old recovery');
  codec.replace(store,KEY,store.getItem(UNDO),store.getItem(KEY),snapshot(store),rules,95000);
  assert.equal(JSON.parse(store.getItem(KEY)).day,1);
  assert.deepEqual(JSON.parse(store.getItem(UNDO)),installed);
  assert.equal(store.getItem(KEY+'-backup'),'old reset backup');
});
test('a backup write failure prevents replacement; an active write failure rolls back the transfer slot',()=>{
  const old=JSON.stringify(originDayOne()),now=JSON.stringify(fixture()),previous='previous transfer slot';
  for(const slot of [UNDO,KEY]){
    for(const preserve of [true,false]){
      const store=new FakeStorage(preserve?{[KEY]:old,[UNDO]:previous}:{[KEY]:old});
      store.failSet=k=>k===slot;
      assert.throws(()=>codec.replace(store,KEY,now,old,snapshot(store),rules),/not replaced/);
      assert.equal(store.getItem(KEY),old);
      assert.equal(store.getItem(UNDO),preserve?previous:null);
      if(slot===UNDO)assert.ok(store.writes.every(([,key])=>key!==KEY));
    }
  }
});
test('a larger local world can be swapped safely without making it a portable code',async()=>{
  const big={...originDayOne(),archive:Array.from({length:30},()=> 'a'.repeat(60000))};
  const current=JSON.stringify(big),next=JSON.stringify(fixture());
  assert.ok(current.length>codec.limits.json);
  await assert.rejects(()=>codec.encode(big,rules),/too large/);
  const store=new FakeStorage({[KEY]:current});
  codec.replace(store,KEY,next,current,snapshot(store),rules);
  assert.equal(store.getItem(UNDO),current);
  codec.replace(store,KEY,store.getItem(UNDO),store.getItem(KEY),snapshot(store),rules);
  assert.deepEqual(JSON.parse(store.getItem(KEY)).archive,big.archive);
});

test('stale review or a non-restorable current snapshot cannot replace the active save',()=>{
  const old=JSON.stringify(originDayOne()),next=JSON.stringify(fixture()),store=new FakeStorage({[KEY]:old});
  const staged=snapshot(store);
  store.data.set(KEY,JSON.stringify({...originDayOne(),day:2}));
  assert.throws(()=>codec.replace(store,KEY,next,old,staged,rules),/changed while/);
  assert.throws(()=>codec.replace(store,KEY,next,'unreadable world',snapshot(store),rules),/safely backed up/);
  assert.deepEqual(store.writes,[]);
  store.failGet=true;
  assert.throws(()=>snapshot(store),/not replaced/);
});
if(process.env.BLOCKSHIRE_DAY5_EXPORT)test('the real played Day 5 export round-trips all complex game state',async()=>{
  const w=JSON.parse(fs.readFileSync(process.env.BLOCKSHIRE_DAY5_EXPORT,'utf8'));
  const {diagnosticLog,offlineAt,offlineEligible,lastOfflineReport,...expected}=w;
  const code=await codec.encode(w,rules), result=await codec.decode(code,rules);
  assert.deepEqual(JSON.parse(result.raw),expected);
  assert.deepEqual(result.summary,{day:5,rank:1,chapter:2,villagers:4,buildings:7,plots:2});
  assert.deepEqual(w.realmGovernment.regional.factions.filter(f=>f.discovered).map(f=>f.name),['Westmere']);
  console.log('real Day 5 save code length:',code.length);
});

test('unassigned clearing and restoration orders survive transfer without duplicate targets',async()=>{
  const world=fixture();
  world.manualOrders=[{realm:'Overworld',id:'Overworld:-1,-9'},{realm:'Overworld',id:'Overworld:3,5'}];
  world.discoveries=[{id:'river-ruin-12',plot:'0,-1',realm:'Overworld',x:1,z:-10,
    name:'Ruined watchtower',reward:{},landmark:3,claimed:true,riverRuin:true,
    work:{kind:'restore',progress:0,crew:[],auto:true,paid:{wood:6,stone:12}}}];
  const saved=JSON.parse((await codec.decode(await codec.encode(world,rules),rules)).raw);
  assert.deepEqual(saved.manualOrders,world.manualOrders);
  assert.deepEqual(saved.discoveries,world.discoveries);
  world.manualOrders.push(world.manualOrders[0]);
  assert.throws(()=>codec.readWorld(JSON.stringify(world),rules),/not a valid/);
});

test('a river ruin work order survives portable save and rejects malformed crew lists',async()=>{
  const world=fixture();
  world.discoveries=[{id:'river-ruin-12',plot:'0,-1',realm:'Overworld',x:1,z:-10,
    name:'Ruined watchtower',reward:{},landmark:3,claimed:true,riverRuin:true,bridgeHint:{x:1,z:-3},
    work:{kind:'restore',progress:.35,crew:[1],paid:{wood:6,stone:12}}}];
  const result=await codec.decode(await codec.encode(world,rules),rules);
  assert.deepEqual(JSON.parse(result.raw).discoveries,world.discoveries);
  world.discoveries[0].work.crew=[1,1];
  assert.throws(()=>codec.readWorld(JSON.stringify(world),rules),/not a valid/);
});
