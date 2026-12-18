'use strict';
(function(root){
  const PREFIX='BS1.';
  const MAX_CODE=24000,MAX_INPUT=MAX_CODE+1024,MAX_JSON=1536*1024,MAX_LOCAL_UNDO=3*1024*1024;
  const INVALID='This is not a valid Blockshire save code.';
  const TOO_LARGE='This village is too large for a save code. Use Export save (JSON) instead.';
  const STORAGE_BLOCKED='Browser storage is unavailable. Your village was not replaced.';
  const BACKUP_BLOCKED='There is not enough local storage to keep a safe copy. Your village was not replaced.';
  const CHANGED='The saved village changed while you were reviewing it. Close other Blockshire tabs and check again.';
  const REALMS=new Set(['Overworld','Nether','End']);
  const ROAD_TYPES=new Set(['road','cobble','quartz','bridge','cobblebridge','quartzbridge']);
  const REQUIRED_ROLES=new Set(['Idle','Woodcutter','Miner','Hauler','Forager','Fisher','Farmer','Herder','Builder','Guard','Archer','Smith','Firefighter','Mayor','Miller','Baker','Sawyer','Smelter','Weaver','Tailor','Scholar','Medic','Teacher','Carrier']);
  const VERSION_OK=2;
  const LOCAL_ONLY=new Set(['diagnosticLog','offlineAt','offlineEligible','lastOfflineReport']);
  const COUNCIL_RESOURCES=new Set(['food','gold','wood','stone']);
  const COUNCIL_EFFECTS=new Set(['happiness','social','nutrition','energy']);

  const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const integer=(v,lo,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
  const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
  const optional=(v,check)=>v===undefined||v===null||check(v);
  const point=v=>record(v)&&finite(v.x,-210,210)&&finite(v.z,-210,210);
  const withRealm=v=>point(v)&&REALMS.has(v.realm);
  const text=(v,max=384)=>typeof v==='string'&&v.length<=max;
  const token=v=>text(v,112)&&/^[\p{L}\p{N} _,.:+\-]+$/u.test(v);
  const id=v=>integer(v,1)||token(v);
  const countMap=v=>record(v)&&Object.values(v).every(x=>finite(x,-.00001,1e9));
  const councilMap=(v,keys,min)=>record(v)&&Object.entries(v).every(([k,n])=>keys.has(k)&&finite(n,min,1e9));
  const rejects=()=>{throw Error(INVALID)};
  const jsonSize=(raw,limit)=>typeof raw==='string'&&raw.length<=limit&&new TextEncoder().encode(raw).byteLength<=limit;

  function validCouncil(c){
    // Every released council writer includes all three maps, even when empty.
    // Don't supply defaults here: a missing price is not a free choice.
    const choice=o=>record(o)&&text(o.title,200)&&text(o.description,1200)&&
      councilMap(o.cost,COUNCIL_RESOURCES,0)&&councilMap(o.gain,COUNCIL_RESOURCES,0)&&
      councilMap(o.effects,COUNCIL_EFFECTS,-1e9)&&optional(o.action,token)&&
      optional(o.ids,v=>Array.isArray(v)&&v.length<=750&&v.every(n=>integer(n,1)));
    return integer(c.serial,0,Number.MAX_SAFE_INTEGER-1)&&integer(c.nextDay,2,1000002)&&
      optional(c.nextCheck,v=>finite(v,0,1e9))&&
      optional(c.history,v=>Array.isArray(v)&&v.every(h=>record(h)&&integer(h.day,1,1000000)&&
        optional(h.type,token)&&text(h.title,200)&&text(h.choice,200)&&text(h.effect,1200)))&&
      optional(c.pending,p=>record(p)&&integer(p.id,1,c.serial)&&integer(p.day,1,1000000)&&
        token(p.type)&&text(p.title,200)&&text(p.body,1200)&&optional(p.shown,v=>typeof v==='boolean')&&
        Array.isArray(p.choices)&&p.choices.length>0&&p.choices.length<=3&&p.choices.every(choice));
  }

  function readWorld(raw,rules={},limit=MAX_JSON){
    if(!jsonSize(raw,limit))throw Error(TOO_LARGE);
    let save;
    try{save=JSON.parse(raw)}catch{rejects()}
    if(!record(save)||save.version!==VERSION_OK||!integer(save.day,1,1000000)||
       !optional(save.elapsed,x=>finite(x,0,1e9))||!optional(save.time,x=>finite(x,0,24))||
       !countMap(save.r)||!record(save.owned)||!Array.isArray(save.workers)||!save.workers.length||
       save.workers.length>750||!optional(save.buildings,v=>Array.isArray(v)&&v.length<=5000)||
       !optional(save.roads,v=>Array.isArray(v)&&v.length<=60000)||
       !optional(save.realm,v=>REALMS.has(v)))rejects();

    const rulesRoles=rules.roles||REQUIRED_ROLES;
    for(const realm of REALMS){
      const plots=save.owned[realm];
      // Older v2 worlds may omit dormant realms. The live loader supplies their defaults.
      if(plots===undefined&&realm!=='Overworld')continue;
      if(!Array.isArray(plots)||plots.length>625||new Set(plots).size!==plots.length||
         plots.some(k=>typeof k!=='string'||!/^-?\d{1,2},-?\d{1,2}$/.test(k)||k.split(',').some(v=>Math.abs(Number(v))>12)))rejects();
    }
    if(!save.owned.Overworld.length||Object.keys(save.owned).some(k=>!REALMS.has(k)))rejects();

    function objects(items,check){
      const ids=new Set();
      for(const obj of items){
        if(!withRealm(obj)||!integer(obj.id,1)||ids.has(obj.id)||!check(obj))rejects();
        ids.add(obj.id);
      }
    }
    if(!optional(save.manualOrders,orders=>Array.isArray(orders)&&orders.every(q=>record(q)&&REALMS.has(q.realm)&&token(q.id))&&
      new Set(orders.map(q=>q.realm+':'+q.id)).size===orders.length))rejects();
    const ruinWork=v=>record(v)&&optional(v.auto,a=>typeof a==='boolean')&&['restore','dismantle'].includes(v.kind)&&finite(v.progress,0,1)&&
      Array.isArray(v.crew)&&v.crew.length<=4&&new Set(v.crew).size===v.crew.length&&v.crew.every(i=>integer(i,1))&&
      countMap(v.paid)&&Object.keys(v.paid).every(k=>['wood','stone','gold'].includes(k)&&v.paid[k]<=50);
    const worker=w=>optional(w.name,v=>text(v,160))&&rulesRoles.has(w.role)&&optional(w.hp,v=>finite(v,0,1e5))&&
      ['parents','children','ancestors'].every(k=>optional(w[k],v=>Array.isArray(v)&&v.every(x=>integer(x,1))))&&
      optional(w.carry,countMap)&&optional(w.ageStage,v=>v==='adult'||v==='child');
    objects(save.workers,worker);
    if(!optional(save.golems,v=>Array.isArray(v)&&v.length<=3))rejects();
    objects(save.golems||[],g=>g.realm==='Overworld'&&finite(g.hp,0,180)&&integer(g.settlementId,0));
    if(!optional(save.golemNextDay,v=>integer(v,1,1000015)))rejects();
    objects(save.buildings||[],b=>token(b.type)&&(!rules.buildings||rules.buildings.has(b.type))&&
      finite(b.progress,0,1.00001)&&finite(b.hp,0,1e5)&&optional(b.level,v=>integer(v,1,3))&&
      optional(b.upgrade,v=>record(v)&&optional(v.progress,p=>finite(p,0,1.00001))&&optional(v.to,i=>integer(i,1,3))));
    if((save.roads||[]).some(r=>!withRealm(r)||!ROAD_TYPES.has(r.type)))rejects();
    if(!optional(save.incoming,w=>withRealm(w)&&integer(w.id,1)&&worker(w))||
       !optional(save.trader,w=>withRealm(w)&&integer(w.id,1)&&optional(w.name,v=>text(v,160)))||
       !optional(save.events,v=>Array.isArray(v)&&v.every(e=>withRealm(e)&&integer(e.id,1)&&token(e.kind)&&finite(e.hp,-1e5,1e5)))||
       !optional(save.discoveries,v=>Array.isArray(v)&&v.every(d=>withRealm(d)&&id(d.id)&&token(d.plot)&&text(d.name,200)&&countMap(d.reward)&&optional(d.work,ruinWork)&&optional(d.bridgeHint,point)&&optional(d.riverRuin,v=>typeof v==='boolean')&&optional(d.dismantled,v=>typeof v==='boolean')))||
       !optional(save.log,v=>Array.isArray(v)&&v.every(s=>text(s,10000)))||
       !optional(save.patrol,v=>Array.isArray(v)&&v.every(withRealm))||
       !optional(save.unlocks,v=>Array.isArray(v)&&v.every(r=>REALMS.has(r))))rejects();

    for(const key of ['governance','military','progression','realmGovernment','council','living','milestones','researchState','hostileSchedule','community','depleted','terrainEdits','cleared','clearingMigrated']){
      if(!optional(save[key],record))rejects();
    }
    const g=save.realmGovernment,p=save.progression,l=save.living,c=save.council;
    if(g&&(!optional(g.rank,v=>integer(v,0,5))||!optional(g.settlements,record)||
       !optional(g.regional,v=>record(v)&&v.version===1&&Array.isArray(v.factions)&&v.factions.length<=80&&v.factions.every(f=>point(f)&&integer(f.id,1)&&text(f.name,80)&&token(f.status))&&
       Array.isArray(v.expeditions)&&v.expeditions.every(e=>record(e)&&integer(e.id,1)&&Array.isArray(e.units)&&e.units.every(u=>integer(u,1)))&&
       Array.isArray(v.log)&&v.log.every(k=>record(k)&&text(k.msg,1600)))))rejects();
    if(p&&(!optional(p.chapter,v=>integer(v,0,5))||!optional(p.goals,record)||!optional(p.journal,record)||!optional(p.guideSeen,record)))rejects();
    if(l&&(!optional(l.styles,v=>Array.isArray(v)&&v.every(i=>integer(i,0,20)))||
       !['prices','pressure','projects','reputation','daily'].every(k=>optional(l[k],record))||
       !['visitors','journal','reports'].every(k=>optional(l[k],v=>Array.isArray(v)&&v.every(record)))))rejects();
    // Pre-council v2 saves omit this section; the original loader creates it.
    if(c&&!validCouncil(c))rejects();

    // Bounded, plain data only. Transport does not accept text containing markup
    // or code-like identifiers. Use the existing JSON path for unusual local data.
    const stack=[[save,0]];
    let visited=0;
    while(stack.length){
      const [v,depth]=stack.pop();
      if(++visited>180000||depth>64)throw Error(TOO_LARGE);
      if(typeof v==='number'&&!Number.isFinite(v))rejects();
      if(typeof v==='string'&&(/[<>`\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(v)||v.length>65536))rejects();
      if(v===null||typeof v!=='object')continue;
      for(const [key,item] of Object.entries(v)){
        if(key==='__proto__'||key==='constructor'||key==='prototype'||/[<>"'`\u0000-\u001f]/u.test(key))rejects();
        if(typeof item==='string'&&(/^(?:id|.*Id|role|kind|phase|realm|type|action)$/u.test(key))&&!token(item))rejects();
        stack.push([item,depth+1]);
      }
    }
    return save;
  }

  function summary(save){
    return {day:save.day,villagers:save.workers.length,buildings:save.buildings?.length||0,
      rank:save.realmGovernment?.rank||0,chapter:(save.progression?.chapter||0)+1,plots:save.owned.Overworld.length};
  }
  function available(){
    return typeof root.CompressionStream==='function'&&typeof root.DecompressionStream==='function';
  }
  async function readLimited(stream,max){
    const reader=stream.getReader(),chunks=[];
    let length=0;
    try{
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        length+=value.byteLength;
        if(length>max){await reader.cancel().catch(()=>{});throw Error(TOO_LARGE)}
        chunks.push(value);
      }
    }finally{reader.releaseLock()}
    const all=new Uint8Array(length);
    let offset=0;
    for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength}
    return all;
  }
  function base64url(b){
    let bytes='';
    for(let i=0;i<b.length;i+=4096)bytes+=String.fromCharCode(...b.subarray(i,i+4096));
    return btoa(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function omitLocal(save){
    const result={...save};
    for(const key of LOCAL_ONLY)delete result[key];
    return result;
  }
  async function encode(world,rules){
    if(!available())throw Error('Save codes aren’t supported by this browser. Use Export save (JSON) instead.');
    const raw=JSON.stringify(omitLocal(world));
    readWorld(raw,rules);
    const bytes=new TextEncoder().encode(raw);
    const packed=await readLimited(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),Math.floor((MAX_CODE-PREFIX.length)*3/4));
    const code=PREFIX+base64url(packed);
    if(code.length>MAX_CODE)throw Error(TOO_LARGE);
    return code;
  }
  async function decode(text,rules){
    if(!available())throw Error('Save codes aren’t supported by this browser. Use Import save (JSON) instead.');
    if(typeof text!=='string')rejects();
    if(text.length>MAX_INPUT)throw Error(TOO_LARGE);
    const code=text.replace(/[ \r\n\t]/g,'');
    if(code.length>MAX_CODE)throw Error(TOO_LARGE);
    if(!code.startsWith(PREFIX))rejects();
    const payload=code.slice(PREFIX.length);
    if(!/^[A-Za-z0-9_-]+$/.test(payload)||payload.length%4===1)rejects();
    try{
      const b64=payload.replace(/-/g,'+').replace(/_/g,'/');
      const packed=Uint8Array.from(atob(b64.padEnd(Math.ceil(b64.length/4)*4,'=')),c=>c.charCodeAt(0));
      if(base64url(packed)!==payload)rejects();
      const bytes=await readLimited(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')),MAX_JSON);
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      const save=readWorld(raw,rules);
      return {raw:JSON.stringify(omitLocal(save)),summary:summary(save)};
    }catch(e){
      if(e.message===TOO_LARGE)throw e;
      rejects();
    }
  }
  function snapshot(store,key){
    try{
      return {active:store.getItem(key),backup:store.getItem(key+'-transfer-backup')};
    }catch{throw Error(STORAGE_BLOCKED)}
  }
  const readLocalUndo=(raw,rules)=>readWorld(raw,rules,MAX_LOCAL_UNDO);
  function replace(store,key,destination,current,expected,rules,now=Date.now()){
    const save=readLocalUndo(destination,rules);
    try{readLocalUndo(current,rules)}catch{
      throw Error('The current village cannot be safely backed up for this transfer. Export a JSON backup instead. Nothing was replaced.');
    }
    const stored=snapshot(store,key);
    if(!expected||stored.active!==expected.active||stored.backup!==expected.backup)throw Error(CHANGED);
    const backupKey=key+'-transfer-backup';
    const next=JSON.stringify({...save,offlineAt:now,offlineEligible:false});
    if(!jsonSize(next,MAX_LOCAL_UNDO))throw Error(TOO_LARGE);
    try{store.setItem(backupKey,current)}catch{throw Error(BACKUP_BLOCKED)}
    try{store.setItem(key,next)}catch{
      try{
        if(stored.backup===null)store.removeItem(backupKey);
        else store.setItem(backupKey,stored.backup);
      }catch{
        throw Error('Your current village was not replaced. This browser could not restore the previous transfer backup.');
      }
      throw Error(STORAGE_BLOCKED);
    }
    return summary(save);
  }

  const api={available,encode,decode,readWorld,readLocalUndo,summary,snapshot,replace,limits:{code:MAX_CODE,input:MAX_INPUT,json:MAX_JSON},messages:{invalid:INVALID,tooLarge:TOO_LARGE}};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.BlockshireSaveCode=api;
})(globalThis);
