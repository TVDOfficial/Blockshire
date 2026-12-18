'use strict';
const APP_VERSION=document.querySelector('meta[name="blockshire-version"]')?.content||'Unversioned';
const $=id=>document.getElementById(id), canvas=$('view'), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), dist2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const TILE=16,KEY='blockshire-save-v2';let PLOT_RADIUS=4,PLOT_COUNT=81,MIN=-72,MAX=72,WORLD_SIZE=144;
const specs={
windmill:{name:'Windmill',icon:'🌾',cat:'Production',cost:{wood:30,stone:12},size:3,time:10,desc:'Mill grain into flour.'},
bakery:{name:'Bakery',icon:'🍞',cat:'Production',cost:{wood:20,stone:18,planks:4},size:3,time:8,desc:'Bake flour into nourishing bread.'},
sawmill:{name:'Sawmill',icon:'🪚',cat:'Production',cost:{wood:24,stone:10},size:3,time:8,desc:'Process timber into construction planks.'},
smelter:{name:'Smelter',icon:'🔥',cat:'Production',cost:{wood:12,stone:30,ore:4},size:3,time:10,desc:'Smelt ore into iron.'},
weaver:{name:'Weaving workshop',icon:'🧶',cat:'Production',cost:{wood:20,stone:8,planks:4},size:3,time:8,desc:'Turn wool into cloth.'},
tailor:{name:'Tailor',icon:'🧵',cat:'Production',cost:{wood:18,stone:8,planks:4},size:3,time:8,desc:'Make clothing from cloth.'},
library:{name:'Library',icon:'📚',cat:'Village',cost:{wood:30,stone:20,planks:8},size:4,time:10,desc:'Scholars generate research points.'},
tavern:{name:'Tavern',icon:'🍺',cat:'Village',cost:{wood:28,stone:12,planks:6},size:4,time:10,desc:'Improves nearby residents’ happiness.'},
clinic:{name:'Clinic',icon:'✚',cat:'Village',cost:{wood:24,stone:20,cloth:3},size:3,time:10,desc:'Heals nearby villagers.'},
school:{name:'School',icon:'🎓',cat:'Village',cost:{wood:30,stone:15,planks:8},size:4,time:10,desc:'Educates nearby children.'},
warehouse:{name:'Warehouse',icon:'📦',cat:'Village',cost:{wood:24,stone:24,planks:12},size:5,time:12,desc:'Regional delivery point with 2,000 storage units; upgrades to 5,000 and 10,000.'},

park:{name:'Village park',icon:'🌳',cat:'Village',cost:{wood:15,stone:5},size:5,time:6,desc:'A landscaped recreation area. Children play nearby and idle adults visit.'},
bench:{name:'Wooden bench',icon:'🪑',cat:'Village',cost:{wood:3},size:1,time:2,desc:'A resting spot for idle villagers. Rotate to face the street.'},
flowerbed:{name:'Flower bed',icon:'🌷',cat:'Village',cost:{wood:2,food:1},size:1,time:2,desc:'A colourful planted garden for decorating the village.'},
fountain:{name:'Stone fountain',icon:'⛲',cat:'Village',cost:{stone:18,wood:3},size:3,time:6,desc:'A decorative fountain and gathering place.'},
outpost:{name:'Settlement hall',icon:'🏘️',cat:'Kingdom',cost:{wood:45,stone:30,gold:50},size:3,time:12,desc:'Establish another settlement on a claimed plot.',rank:3},
castle:{name:'Royal castle',icon:'🏰',cat:'Kingdom',cost:{wood:90,stone:180,ore:35,gold:180},size:7,time:30,desc:'Required to proclaim a kingdom.',rank:3},
palace:{name:'Royal palace',icon:'👑',cat:'Kingdom',cost:{wood:160,stone:240,ore:70,gold:350},size:7,time:40,desc:'Required to proclaim an empire.',rank:4},
townmove:{name:'Settlement centre',icon:'🏛️',cat:'Village',cost:{},size:4,time:0,desc:'Move the town centre, supply chest and lamp together. No cost.',hidden:true},civic:{name:'Town Hall',icon:'🏛️',cat:'Village',cost:{wood:30,stone:20,gold:10},size:2.5,time:12,desc:'Settlement centre and elected mayor.',hidden:true},
redwire:{name:'Redstone wire',icon:'🔴',cat:'Redstone',cost:{redstone:1},size:1,time:1,desc:'Carries power between adjacent components.',tech:'redstone'},
lever:{name:'Lever',icon:'🎚️',cat:'Redstone',cost:{wood:1,stone:1,redstone:1},size:1,time:2,desc:'Switches connected redstone devices on or off.',tech:'redstone'},
redlamp:{name:'Redstone lamp',icon:'💡',cat:'Redstone',cost:{wood:3,stone:3,redstone:3},size:1,time:3,desc:'Lights up when powered.',tech:'redstone'},
ironfarm:{name:'Iron farm',icon:'🔩',cat:'Redstone',cost:{stone:54,wood:24,iron:5,redstone:18,gold:90},size:4,time:15,desc:'Automates smelting with redstone power. Converts 3 ore and 2 wood into 2 iron.'},
grinder:{name:'Mob grinder',icon:'⚙️',cat:'Redstone',cost:{stone:35,wood:15,ore:8,redstone:12,gold:60},size:4,time:12,desc:'Powered mob trap generates gold, arrows and ore.',tech:'grinder'},
sign:{name:'Road sign',icon:'🪧',cat:'Roads',cost:{wood:2},size:1,time:1,desc:'Editable destination sign.'},
fishdock:{name:'Fishing dock',icon:'🎣',cat:'Production',cost:{wood:10,stone:2},size:1,time:3,desc:'Build on a dry riverbank; assign a Fisher to catch food.'},
harbor:{name:'Boat harbour',icon:'⚓',cat:'Roads',cost:{wood:24,stone:10,gold:20},size:1,time:6,desc:'Build on a riverbank. Connect two harbours for boat transport.'},
treefarm:{name:'Tree farm',icon:'🌱',cat:'Production',cost:{stone:10,gold:6},baseCost:{wood:12,stone:3},size:5,time:7,desc:'Managed forestry. Plant trees, grow them for three game days, then harvest them using a woodcutter.'},lamp:{name:'Street lantern',icon:'🏮',cat:'Village',cost:{wood:3,stone:2},size:1,time:2,desc:'Automatically illuminates nearby streets at night.'},house:{name:'Cottage',icon:'🏠',cat:'Village',cost:{wood:15,stone:4},size:4,time:6,desc:'Level 1: one adult. Upgrade for partners and children.'},hall:{name:'Town hall',icon:'🏛️',cat:'Village',cost:{wood:45,stone:25},size:6,time:14,desc:'Advances your civilisation and enables realm travel.'},well:{name:'Well',icon:'🪣',cat:'Village',cost:{wood:8,stone:12},size:3,time:6,desc:'Extinguishes fires within 10 blocks.'},storage:{name:'Storage',icon:'📦',cat:'Village',cost:{wood:18,stone:5},size:4,time:8,desc:'Local drop-off point with 750 storage units; upgrades to 1,800 and 3,600.'},farm:{name:'Wheat farm',icon:'🌾',cat:'Production',cost:{wood:12,stone:2},size:5,time:5,desc:'Farmers harvest food.'},melon:{name:'Melon farm',icon:'🍉',cat:'Production',cost:{wood:16,stone:3},size:5,time:6,desc:'Produces extra food.'},pen:{name:'Animal pen',icon:'🐑',cat:'Production',cost:{wood:20},size:5,time:7,desc:'Herders capture animals and bring them here.'},mine:{name:'Mine',icon:'⛏️',cat:'Production',cost:{wood:20,stone:12},size:4,time:9,desc:'Miners work underground. Upgrade for minecarts and haulers.'},lumber:{name:'Lumber camp',icon:'🪓',cat:'Production',cost:{wood:15,stone:4},size:4,time:6,desc:'Local timber drop-off point.'},forge:{name:'Blacksmith',icon:'⚒️',cat:'Production',cost:{wood:25,stone:22,ore:4},size:4,time:10,desc:'Smiths forge armour and equipment.'},market:{name:'Market',icon:'🏪',cat:'Production',cost:{wood:28,stone:8},size:4,time:8,desc:'Merchants offer better gold prices.'},tower:{name:'Archer tower',icon:'🏹',cat:'Defence',cost:{wood:25,stone:12},size:3,time:8,range:12,desc:'Requires an assigned archer and arrows.'},wall:{name:'Stone wall',icon:'🧱',cat:'Defence',cost:{stone:4},size:1,time:1,desc:'Blocks raiders until breached.'},gate:{name:'Gate',icon:'🚪',cat:'Defence',cost:{wood:12,stone:8},size:2,time:3,desc:'Fortified entrance; permits friendly traffic.'},barracks:{name:'Barracks',icon:'🛡️',cat:'Defence',cost:{wood:28,stone:20},size:5,time:10,desc:'Trains guards and improves their damage.'},ballista:{name:'Ballista',icon:'🎯',cat:'Defence',cost:{wood:35,stone:18,ore:6},size:3,time:9,range:18,desc:'Heavy anti-dragon tower; requires archer.'},road:{name:'Dirt path',icon:'🟫',cat:'Roads',cost:{wood:1},size:1,time:0,desc:'Compacted earth. Automatically forms matching steps between connected road tiles.'},cobble:{name:'Cobblestone',icon:'◼️',cat:'Roads',cost:{stone:2},size:1,time:0,desc:'Textured stone paving with matching stairs; replaces dirt paths.'},quartz:{name:'Quartz road',icon:'⬜',cat:'Roads',cost:{quartz:1},size:1,time:0,desc:'Pale quartz paving with matching stairs from Nether resources.'},bridge:{name:'Wood bridge',icon:'🌉',cat:'Roads',cost:{wood:3},size:1,time:0,desc:'Bank-aligned timber crossing.'},cobblebridge:{name:'Cobblestone bridge',icon:'🌉',cat:'Roads',cost:{stone:4,wood:1},size:1,time:0,desc:'Stone crossing with bank-aligned steps.'},quartzbridge:{name:'Quartz bridge',icon:'🌉',cat:'Roads',cost:{quartz:3,stone:1},size:1,time:0,desc:'Pale masonry crossing with bank-aligned steps.'},nether:{name:'Nether portal',icon:'🟪',cat:'Realms',cost:{wood:25,stone:45,ore:12,gold:100},size:4,time:12,desc:'Unlocks the Nether for mining quartz.'},end:{name:'End portal',icon:'🌌',cat:'Realms',cost:{stone:50,ore:20,quartz:10,gold:250},size:4,time:16,desc:'Unlocks the End for rare gems.'}};
const roles=['Idle','Woodcutter','Miner','Hauler','Forager','Fisher','Farmer','Herder','Builder','Guard','Archer','Smith','Firefighter','Mayor','Miller','Baker','Sawyer','Smelter','Weaver','Tailor','Scholar','Medic','Teacher','Carrier','Market Seller']; const icons={grain:'🌾',flour:'◻',bread:'🍞',planks:'🪵',iron:'🔩',diamonds:'💎',wool:'🧶',cloth:'🧵',clothing:'👕',research:'📚',redstone:'🔴',wood:'🪵',stone:'🪨',food:'🍎',ore:'⛏',gold:'🪙',emerald:'💚',quartz:'◻',gems:'💎',gear:'🛡',arrows:'➶',animals:'🐑'};
const names=['Oliver','Mira','Rowan','Finn','Willow','Hazel','Theo','Ada','Jasper','Luna','Oak','Iris','Felix','Sage','Robin','Clover'];
const femaleNames=['Mira','Willow','Hazel','Ada','Luna','Iris','Sage','Clover','Elara','Freya','Ivy','Rose'],maleNames=['Oliver','Rowan','Finn','Theo','Jasper','Oak','Felix','Robin','Arthur','Hugo','Milo','Oscar'];
function identity(){let gender=Math.random()<.5?'female':'male',pool=gender==='female'?femaleNames:maleNames;return {gender,name:pool[Math.floor(Math.random()*pool.length)],hairStyle:Math.floor(Math.random()*3),hairColor:Math.floor(Math.random()*5),skinTone:Math.floor(Math.random()*5)}}
function ensureIdentity(w){if(!w.gender)w.gender=femaleNames.includes((w.name||'').split(' ')[0])?'female':'male';w.hairStyle??=w.id%3;w.hairColor??=w.id%5;w.skinTone??=w.id%5;w.name??=(w.gender==='female'?femaleNames:maleNames)[w.id%12];return w}
function newWorker(i=0,realm='Overworld'){return {id:i+1,...identity(),homeId:null,partnerId:null,parents:[],children:[],ageStage:'adult',x:0,z:1+i%3,role:'Idle',phase:'seek',timer:0,carry:null,target:null,hp:100,realm,equip:false,patrol:0}}
function initial(){return {version:2,mineStory:{revision:1,grandfathered:false},riverStory:{revision:2,grandfathered:false},terrainVersion:2,netherPoolsVersion:1,growthVersion:1,visitVersion:1,clockVersion:1,autoSkipNight:false,governance:{mayorId:null,policies:{},next:0,actions:[]},incoming:null,arrivalDue:null,trader:null,tutorialTraderUsed:false,r:{wood:0,stone:0,food:8,ore:0,redstone:0,gold:25,emerald:0,quartz:0,gems:0,gear:0,arrows:0,animals:0},workers:[newWorker()],buildings:[],roads:[],owned:{Overworld:['0,0'],Nether:['0,0'],End:['0,0']},depleted:{},terrainEdits:{},cleared:{},clearingMigrated:{},realm:'Overworld',time:8,day:1,elapsed:0,nextMerchant:170+Math.random()*60,nextEvent:1170+Math.random()*390,events:[],log:['A new settler arrived with 8 food and 25 gold. Gather timber and stone to build a home.'],seq:1,unlocks:['Overworld'],kills:0,harvest:0,patrol:[],lastRecruit:0}}
let S=initial();try{const raw=localStorage.getItem(KEY),save=JSON.parse(raw);if(save?.version===2&&Array.isArray(save.workers)&&save.workers.length&&Array.isArray(save.owned?.Overworld)){const base=initial();S={...base,...save,mineStory:save.mineStory,riverStory:save.riverStory,terrainVersion:save.terrainVersion??1,netherPoolsVersion:save.netherPoolsVersion===1?1:0,growthVersion:save.growthVersion,visitVersion:save.visitVersion,clockVersion:save.clockVersion,r:{...base.r,...save.r},owned:{...base.owned,...save.owned}};if(!['Overworld','Nether','End'].includes(S.realm))S.realm='Overworld';S.buildings=(Array.isArray(S.buildings)?S.buildings:[]).filter(b=>b&&specs[b.type]&&Number.isFinite(b.x)&&Number.isFinite(b.z));for(let k of ['roads','events','log','patrol','unlocks'])if(!Array.isArray(S[k]))S[k]=base[k];if(!S.depleted||typeof S.depleted!=='object')S.depleted={};for(let w of S.workers){if(!roles.includes(w.role))w.role='Idle';if(!Number.isFinite(w.x)||!Number.isFinite(w.z)){w.x=0;w.z=1}}}}catch(e){console.warn('Save could not be read',e)};let speed=1,tab='Village',mode=null,selected=null,hover=null,cover=false,hd=true,auto=false,dirty=true,terrainDirty=true,objectsDirty=true,uiDirty=true,toastUntil=0,fx=[],last=performance.now(),saveAt=0,uiAt=0;
const R=()=>S.realm, own=(x,z)=>S.owned[R()].includes(tile(x,z)), tile=(x,z)=>`${Math.floor((x+8)/16)},${Math.floor((z+8)/16)}`, tilecenter=k=>k.split(',').map(n=>Number(n)*16), inside=(x,z)=>x>=MIN&&x<MAX&&z>=MIN&&z<MAX, onrealm=o=>o.realm===R(), complete=b=>b.hp>0&&b.progress>=1, buildings=()=>S.buildings.filter(onrealm), workers=()=>S.workers.filter(onrealm), has=t=>buildings().some(b=>(b.type===t||t==='hall'&&b.type==='civic')&&complete(b)), can=c=>Object.entries(c).every(([k,v])=>(S.r[k]||0)>=v), pay=c=>Object.entries(c).forEach(([k,v])=>S.r[k]-=v), add=(k,v)=>storeResource(k,v), housing=()=>S.buildings.filter(b=>b.type==='house'&&complete(b)).length, capacity=()=>housing(), tier=()=>RANKS[kingdomState().rank].name;
let lastRecoverySave=0,loadingReplacementSave=false;function log(s){debugLog('game',s);S.log.unshift(s);S.log=S.log.slice(0,12);uiDirty=true}function toast(s){$('toast').hidden=false;$('toast').textContent=s;toastUntil=performance.now()+4500}function saveGame(silent=false){if(loadingReplacementSave)return;try{S.offlineAt=awaySince??Date.now();S.offlineEligible=awaySince!==null?awayEligible:backgroundEnabled&&speed>0;let data=JSON.stringify(S);if(!silent||lastRecoverySave===0||S.elapsed<lastRecoverySave||S.elapsed-lastRecoverySave>=120){let previous=localStorage.getItem(KEY);if(previous){try{localStorage.setItem(KEY+'-recovery',previous)}catch(e){}}lastRecoverySave=Math.max(.001,S.elapsed)}localStorage.setItem(KEY,data);if(!silent)toast('Kingdom saved in this browser.')}catch(e){if(!silent)toast('Browser storage unavailable.')}}
function hash(x,z,s=0){let n=Math.imul(x+4096,374761393)+Math.imul(z+4096,668265263)+Math.imul(s+17,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296}
const river=x=>13+Math.sin(x*.115)*4+Math.sin(x*.28)*1.4;
// Broad canyon reaches alternate with narrow, approachable crossings.
function riverHalfWidth(x,state=S){if(state.terrainVersion!==2)return 2.5;let a=Math.abs(x),reach=a<28?0:Math.min(1,(a-28)/12),wave=Math.pow(Math.max(0,Math.cos((a-48)*Math.PI/32)),2);return 2.5+reach*wave*(x<0?7.5:6.5)}
// New worlds get a handful of isolated pockets. Never rewrite previously saved Nether terrain.
const netherPoolRows=(()=>{
 const rows=new Map();
 const pockets=[[13,-6,2.6,2.1],[-24,-9,2.5,2.9],[30,3,3.0,2.0],[-36,27,2.5,3.0],[19,32,2.2,2.8]];
 for(const [cx,cz,rx,rz] of pockets)for(let x=cx-5;x<=cx+5;x++)for(let z=cz-5;z<=cz+5;z++){
  const dx=(x-cx)/rx,dz=(z-cz)/rz,k=dx*dx+dz*dz+(hash(x,z,864)-.5)*.28;
  if(k>=1.85)continue;
  if(!rows.has(x))rows.set(x,new Map());
  rows.get(x).set(z,k<1?1:2);
 }
 return rows;
})();
function netherPoolTile(x,z,state=S){return state.netherPoolsVersion===1?(netherPoolRows.get(Math.round(x))?.get(Math.round(z))||0):0}
function wet(x,z,r=R(),state=S){if(r==='Overworld')return Math.abs(z-river(x))<riverHalfWidth(x,state)||(x<-23&&Math.abs(x+27+Math.sin(z*.17)*2)<2&&z<12);if(r==='Nether')return Math.abs(z-13-Math.sin(x*.19)*3)<2.8||netherPoolTile(x,z,state)===1;return false}
function ground(x,z,r=R(),state=S){if(wet(x,z,r,state))return -.85;let edited=state.terrainEdits?.[r+':'+Math.round(x)+','+Math.round(z)];if(Number.isFinite(edited))return edited;if(Math.abs(x)<10&&Math.abs(z)<10)return 0;let edge=Math.max(Math.abs(x)-12,Math.abs(z)-12,0),n=(Math.sin(x*.18)+Math.cos(z*.16)+Math.sin((x+z)*.12))*0.45;return Math.max(0,Math.min(5,Math.floor((edge*.11+n)*2)*.5))}
const SUNRISE=6,SUNSET=19,BEDTIME=21,DAY_RATE=15/480,NIGHT_RATE=9/120,DAY_SECONDS=(BEDTIME-SUNRISE)/DAY_RATE+(24-BEDTIME+SUNRISE)/NIGHT_RATE;
const nodes={};function worldBounds(){let extent=0;for(let plots of Object.values(S.owned))for(let k of plots){let [x,z]=k.split(',').map(Number);extent=Math.max(extent,Math.abs(x),Math.abs(z))}let radius=Math.min(12,Math.max(4,extent+2));if(radius===PLOT_RADIUS)return;PLOT_RADIUS=radius;PLOT_COUNT=(radius*2+1)**2;MIN=-radius*16-8;MAX=radius*16+8;WORLD_SIZE=MAX-MIN;for(let k of Object.keys(nodes))delete nodes[k];navRevision++;terrainDirty=objectsDirty=true;mapBaseKey='';fishWaterCache=null}function baseNodes(r){if(nodes[r])return nodes[r];let a=[];for(let x=MIN+1;x<MAX-1;x+=2)for(let z=MIN+1;z<MAX-1;z+=2){if(wet(x,z,r)||Math.abs(x)<2&&Math.abs(z)<2)continue;let h=hash(x,z,r==='Overworld'?1:r==='Nether'?9:19),type=h<.21?'wood':h<.34?'stone':h<.40?'food':h<.425?'animals':null;if(r==='Overworld'&&type==='stone'&&hash(x,z,177)<.14)type='redstone';if(r!=='Overworld'&&type==='wood')type='ore';if(r==='Nether'&&type==='stone')type='quartz';if(r==='End'&&type==='stone')type='gems';if(type)a.push({x,z,type,id:r+':'+x+','+z})}return nodes[r]=a}
const STARTER_STONE_ID='Overworld:tutorial-stone';
let tutorialNodeMemo;
function makeNodes(realm){
 const base=baseNodes(realm),stone=realm==='Overworld'&&S.progression?.tutorialStone;
 if(!Number.isInteger(stone?.x)||!Number.isInteger(stone?.z)||!inside(stone.x,stone.z))return base;
 if(tutorialNodeMemo?.base===base&&tutorialNodeMemo.stone===stone)return tutorialNodeMemo.nodes;
 const list=[...base,{x:stone.x,z:stone.z,type:'stone',id:STARTER_STONE_ID}];
 tutorialNodeMemo={base,stone,nodes:list};return list
}
// A developed settlement excludes wild trees; buying land alone does not clear its forest.
let villageBoundsCache=null;
function villageBounds(){if(villageBoundsCache?.revision===navRevision&&villageBoundsCache.realm===R()&&villageBoundsCache.state===S)return villageBoundsCache;let p=townPosition(),minX=p.x-3,maxX=p.x+3,minZ=p.z-3,maxZ=p.z+3;for(let b of buildings()){let p=specs[b.type].size/2+1.3;minX=Math.min(minX,b.x-p);maxX=Math.max(maxX,b.x+p);minZ=Math.min(minZ,b.z-p);maxZ=Math.max(maxZ,b.z+p)}for(let r of S.roads.filter(onrealm)){minX=Math.min(minX,r.x-1.6);maxX=Math.max(maxX,r.x+1.6);minZ=Math.min(minZ,r.z-1.6);maxZ=Math.max(maxZ,r.z+1.6)}return villageBoundsCache={revision:navRevision,realm:R(),state:S,minX,maxX,minZ,maxZ}}
function developedLand(n){let b=villageBounds();return n.x>=b.minX&&n.x<=b.maxX&&n.z>=b.minZ&&n.z<=b.maxZ}function villageTree(n){return n.type==='wood'&&developedLand(n)}
function migrateClearing(){S.cleared??={};S.clearingMigrated??={};if(S.clearingMigrated[R()])return;S.clearingMigrated[R()]=true;for(let n of makeNodes(R()))if(n.type==='wood'&&developedLand(n)||n.type!=='animals'&&S.depleted[n.id]&&developedLand(n)){S.cleared[n.id]=true;delete S.depleted[n.id]}}
function permanentlyClear(n){S.cleared??={};S.cleared[n.id]=true;delete S.depleted[n.id]}
function resourceHidden(n){migrateClearing();return !!S.cleared[n.id]||n.type!=='animals'&&!!S.depleted[n.id]&&developedLand(n)}
function markDevelopment(){migrateClearing();for(let n of makeNodes(R()))if(n.type!=='animals'&&((S.depleted[n.id]&&developedLand(n))||blocked(n.x,n.z)||S.roads.some(r=>onrealm(r)&&dist2(n,r)<.5)))permanentlyClear(n)}
function timberReach(n){return own(n.x,n.z)||adjacent(tile(n.x,n.z))}
function levelOf(b){return Math.max(1,b?.level||1)}
function houseBeds(b){return [0,1,2,4][Math.min(3,levelOf(b))]}
function bestLevel(type){return Math.max(0,...buildings().filter(b=>b.type===type&&complete(b)).map(levelOf))}
let blockedIndex=null;function blocked(x,z,ignore=null){if(blockedIndex?.state!==S||blockedIndex.rev!==navRevision||blockedIndex.realm!==R()){let cells=new Map();for(let b of buildings()){if(b.hp<=0)continue;let h=specs[b.type].size*.5;for(let X=Math.floor((b.x-h)/4);X<=Math.floor((b.x+h)/4);X++)for(let Z=Math.floor((b.z-h)/4);Z<=Math.floor((b.z+h)/4);Z++){let k=X+','+Z;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(b)}}blockedIndex={state:S,rev:navRevision,realm:R(),cells}}return (blockedIndex.cells.get(Math.floor(x/4)+','+Math.floor(z/4))||[]).some(b=>b!==ignore&&b.hp>0&&Math.abs(b.x-x)<specs[b.type].size*.5&&Math.abs(b.z-z)<specs[b.type].size*.5)}
function resourceDelay(n){let variation=hash(n.x,n.z,81);return DAY_SECONDS*(n.type==='wood'?5+Math.floor(variation*3):n.type==='food'?2+variation:n.type==='animals'?3+variation:10+variation*4)}
let sceneryDirty=false;function depleteNode(n,manual=false){worldSound(n.type==='wood'?'chop':['stone','ore','redstone','quartz','gems'].includes(n.type)?'mine':'step',n,.8);migrateClearing();const lesson=n.id===S.progression?.starterObstacleTarget||n.id===STARTER_STONE_ID;if(n.type!=='animals'&&((manual||lesson)?resourceOverlapsOwned(n):developedLand(n)))permanentlyClear(n);else S.depleted[n.id]=S.elapsed+resourceDelay(n);if((manual||lesson)&&S.cleared[n.id])recordStarterObstacleClear(n);navRevision++;sceneryDirty=true}
function growStage(n){let due=S.depleted[n.id];if(!due)return 3;if(n.type!=='wood')return 0;let age=1-(due-S.elapsed)/resourceDelay(n);return age<.25?0:age<.65?1:2}
function migrateGrowth(){if(S.growthVersion===1)return;for(let r of ['Overworld','Nether','End'])for(let n of makeNodes(r))if(S.depleted[n.id])S.depleted[n.id]=S.elapsed+resourceDelay(n);S.growthVersion=1}
migrateGrowth();let growthVisualAt=-1;
// Calendar timers use the 390-second day; walking and construction retain simulation speed.
const visitDelay=(a,b)=>DAY_SECONDS*(a+Math.random()*(b-a));
function migrateVisits(){if(S.visitVersion===1)return;S.visitVersion=1;S.trader=null;S.tutorialTraderUsed=!!(S.merchant||S.elapsed>DAY_SECONDS*2);delete S.merchant;S.nextMerchant=S.elapsed+visitDelay(1.5,2.5);S.nextEvent=S.elapsed+visitDelay(3,5);}
migrateVisits();if(S.clockVersion!==1){let ratio=DAY_SECONDS/(24/.27);for(let k of Object.keys(S.depleted))if(S.depleted[k]>S.elapsed)S.depleted[k]=S.elapsed+(S.depleted[k]-S.elapsed)*ratio;for(let b of S.buildings)if(b.timberReady>S.elapsed)b.timberReady=S.elapsed+(b.timberReady-S.elapsed)*ratio;for(let k of ['nextMerchant','nextEvent'])if(S[k]>S.elapsed)S[k]=S.elapsed+(S[k]-S.elapsed)*ratio;S.clockVersion=1}
// Claims are assigned by plot centre to the nearest built settlement, as with local districts.
const WILD_HARVEST_REACH=10;
function withinWildHarvestEdge(n,p){
 const half=TILE/2,dx=Math.max(0,Math.abs(n.x-p.x)-half),dz=Math.max(0,Math.abs(n.z-p.z)-half);
 return dx*dx+dz*dz<=WILD_HARVEST_REACH**2
}
function wildHarvestRange(w={}){
 const realm=w.realm||R(),claims=S.owned[realm]||[];
 const settlements=realm==='Overworld'?settlementCenters():[{id:0,...townPosition(realm)}];
 const home=houseFor(w)||assignedWorkplace(w);
 // A worker's position is deliberately not used: a long trip must not silently change allegiance.
 const id=home?nearest(home,settlements)?.id:(settlements.some(s=>s.id===w.settlementId)?w.settlementId:0);
 const eligible=[],others=new Set();
 for(const k of claims){
  const [x,z]=tilecenter(k),owner=nearest({x,z},settlements)?.id;
  if(owner===id)eligible.push({x,z});else others.add(k);
 }
 return n=>inside(n.x,n.z)&&!others.has(tile(n.x,n.z))&&eligible.some(p=>withinWildHarvestEdge(n,p))
}
function hasWildGathering(w,kinds){const range=wildHarvestRange(w);return makeNodes(R()).some(n=>kinds.includes(n.type)&&validNode(n,false,range))}
function validNode(n,ordered=false,range=null){return !S.depleted[n.id]&&!resourceHidden(n)&&(ordered?manualHarvestTerritory(n):range?range(n):own(n.x,n.z)||n.type==='wood'&&timberReach(n))&&!blocked(n.x,n.z)&&!S.roads.some(r=>r.realm===R()&&dist2(n,r)<1)}
function nearest(a,arr){return arr.reduce((best,b)=>!best||dist2(a,b)<dist2(a,best)?b:best,null)}
function costText(c){return Object.entries(c).map(([k,v])=>`${icons[k]||k} ${v}`).join(' ')}
function territoryCost(k){let [x,z]=tilecenter(k),n=Math.abs(x/16)+Math.abs(z/16);return 55+45*n+30*(n-1)*(n-1)}
function adjacent(k){let [x,z]=k.split(',').map(Number);return [[x+1,z],[x-1,z],[x,z+1],[x,z-1]].some(([a,b])=>S.owned[R()].includes(`${a},${b}`))}
function validPlot(k){if(!/^-?\d+,-?\d+$/.test(k))return false;let [x,z]=k.split(',').map(Number);return Math.abs(x)<=PLOT_RADIUS&&Math.abs(z)<=PLOT_RADIUS}
function unlock(k){if(!validPlot(k)||S.owned[R()].includes(k))return;let c=territoryCost(k);if(!adjacent(k))return toast('Unlock an adjacent territory first.');if(R()==='Overworld'&&chapterIndex()===0&&!S.progression.goals.farm)return toast('Establish a farm before claiming new territory.');if(S.owned[R()].length>=progressLimits().plots)return toast('Territory limit reached · complete the next chapter');if(S.r.gold<c)return toast(`You need ${c} gold.`);pay({gold:c});S.owned[R()].push(k);worldBounds();discoverPlot(k);navRevision++;terrainDirty=objectsDirty=uiDirty=true;log(`New territory claimed for ${c} gold.`);toast('Territory unlocked. You can now build here.');renderUI()}
function techLocked(type){let t=specs[type],lock=progressLock(type);if(lock)return lock;if(t?.rank!=null&&(R()!=='Overworld'||kingdomState().rank<t.rank))return 'Requires '+RANKS[t.rank].name+' rank in Overworld';if(t?.tech==='redstone'&&(!has('hall')||adults().length<5))return 'Needs town hall + 5 villagers';if(t?.tech==='grinder'&&(!has('hall')||!has('forge')||adults().length<8))return 'Needs town hall + blacksmith + 8 villagers';if(type==='ironfarm'&&R()!=='Overworld')return 'Build the Iron farm in the Overworld';if(type==='ironfarm'&&!researchState().done.engineering)return 'Research Engineering first';if(type==='ironfarm'&&!has('smelter'))return 'Complete a Smelter first';return ''}
function shoreDirection(x,z){return [[0,1],[1,0],[0,-1],[-1,0]].find(([a,b])=>wet(x+a,z+b)&&!wet(x,z))||null}
const PLACE_EPS=1e-6;
function footprintCells(x,z,size){let q=size/2,loX=Math.floor(x-q+.5+PLACE_EPS),hiX=Math.ceil(x+q+.5-PLACE_EPS)-1,loZ=Math.floor(z-q+.5+PLACE_EPS),hiZ=Math.ceil(z+q+.5-PLACE_EPS)-1,cells=[];for(let a=loX;a<=hiX;a++)for(let b=loZ;b<=hiZ;b++)cells.push({x:a,z:b});return cells}
function footprintOwned(x,z,size){return footprintCells(x,z,size).every(p=>inside(p.x,p.z)&&own(p.x,p.z))}
let placementGrid=true,placementSnap=true;
try{let p=JSON.parse(localStorage.getItem(KEY+'-placement')||'null');if(p){placementGrid=p.grid!==false;placementSnap=p.snap!==false}}catch(_){}
function savePlacement(){try{localStorage.setItem(KEY+'-placement',JSON.stringify({grid:placementGrid,snap:placementSnap}))}catch(_){}}
function tileStructure(type){return specs[type]?.size===1}
function placementPoint(type,p){if(!p||!specs[type])return p;let x=p.rawX??p.x,z=p.rawZ??p.z,offset=specs[type].size%2===0?.5:0;if(tileStructure(type))return {x:Math.round(x),z:Math.round(z)};if(placementSnap)return {x:Math.round(x-offset)+offset,z:Math.round(z-offset)+offset};return {x:Math.round(x*4)/4,z:Math.round(z*4)/4}}
window.togglePlacementGrid=()=>{placementGrid=!placementGrid;savePlacement();overlayKey='';updatePlacementControls()};
window.togglePlacementSnap=()=>{placementSnap=!placementSnap;savePlacement();overlayKey='';placementCache.key='';updatePlacementControls()};
// A front entrance keeps a single usable landing, not a ring around the building.
const OPEN_DOOR_TILES=new Set(['road','cobble','quartz','bridge','cobblebridge','quartzbridge','redwire']);
const NO_FRONT_DOOR=new Set(['townmove','road','cobble','quartz','bridge','cobblebridge','quartzbridge','redwire','lever','redlamp','lamp','sign','bench','flowerbed','fountain','park','well','wall','gate','farm','melon','treefarm','pen','fishdock','harbor','ballista']);
function doorBlocker(b){return b.hp!==0&&!OPEN_DOOR_TILES.has(b.type)}
function doorPointInside(b,p,padding=0){const size=specs[b.type].size/2+padding;return Math.abs(b.x-p.x)<size-PLACE_EPS&&Math.abs(b.z-p.z)<size-PLACE_EPS}
function entranceStandingClear(p,ignore=null,ignoreCamp=false){
 if(!inside(Math.round(p.x),Math.round(p.z)))return false;
 const nav=navData(),r=ACTOR_RADIUS;
 for(const dx of [-r,r])for(const dz of [-r,r]){
  const x=Math.round(p.x+dx),z=Math.round(p.z+dz);
  if(wet(x,z)&&nav.roads.get(x+','+z)!=='bridge')return false;
 }
 return !(nav.buckets.get(Math.floor(p.x)+','+Math.floor(p.z))||[]).some(o=>
  (!ignore||o.buildingId!==ignore.id)&&(!ignoreCamp||!o.campObstacle)&&
  !(o.buildingId!=null&&OPEN_DOOR_TILES.has(o.buildingType))&&
  Math.abs(p.x-o.x)<o.rx+r&&Math.abs(p.z-o.z)<o.rz+r)
}
function usableDoorLanding(door,ignore,obstacle=null,ignoreCamp=false){
 const stand=buildingEntrance(door,.68);
 if(!entranceStandingClear(stand,ignore,ignoreCamp)||(obstacle&&doorPointInside(obstacle,stand,ACTOR_RADIUS)))return false;
 return entranceRoadTiles(door).some(p=>inside(p.x,p.z)&&own(p.x,p.z)&&
  entranceStandingClear(p,ignore,ignoreCamp)&&(!obstacle||!doorPointInside(obstacle,p,.5)));
}
function doorPlacementError(site,ignore=null,ignoreCamp=false){
 // Keep paving and bridges available even when an existing doorway was blocked in an older save.
 if(doorBlocker(site))for(const b of buildings()){
  if(b===ignore||b.hp<=0||NO_FRONT_DOOR.has(b.type))continue;
  const blocksStand=doorPointInside(site,buildingEntrance(b,.68),ACTOR_RADIUS);
  if(!blocksStand&&!entranceRoadTiles(b).some(p=>doorPointInside(site,p,.5)))continue;
  if(blocksStand||usableDoorLanding(b,null,null,ignoreCamp)&&!usableDoorLanding(b,ignore,site,ignoreCamp))return 'Keep one block clear in front of '+specs[b.type].name+'’s entrance';
 }
 if(site.rotation!==null&&!NO_FRONT_DOOR.has(site.type)&&!usableDoorLanding(site,ignore,null,ignoreCamp))return 'Leave one clear block in front of the '+specs[site.type].name+' entrance';
 return '';
}
function canBuild(type,x,z,ignore=null,plannedClear=null,orientation=0){if(type==='townmove')return townMoveError(x,z);if(type==='civic'||type==='hall'&&R()==='Overworld'&&!ignore)return 'Upgrade the town square instead';if(type==='outpost'&&buildings().filter(b=>b.type==='outpost'&&b.hp>0&&b!==ignore).concat([townPosition()]).some(c=>tile(c.x,c.z)===tile(x,z)||dist2(c,{x,z})<12))return 'Choose another plot at least 12 blocks from a settlement';if(['castle','palace'].includes(type)&&buildings().some(b=>b!==ignore&&b.type===type&&b.hp>0))return 'Only one royal seat of this type';let t=specs[type],s=t.size/2-.03,locked=techLocked(type);if(locked&&!ignore)return locked;if(!ignore){let limit=buildLimit(type);if(limit)return limit;}if(['fishdock','harbor'].includes(type)&&(R()!=='Overworld'||!shoreDirection(x,z)))return 'Place on a dry riverbank';if(!footprintOwned(x,z,t.size))return 'Footprint crosses unclaimed land';let cells=footprintCells(x,z,t.size);for(let p of cells)if(!isBridge(type)&&wet(p.x,p.z))return 'Footprint overlaps water';let center=townPosition(),radius=R()==='Overworld'&&S.townPosition?2:1.5;if(Math.abs(x-center.x)<radius+s&&Math.abs(z-center.z)<radius+s)return 'Keep the supply camp accessible';if(buildings().some(b=>b!==ignore&&b.hp>0&&Math.abs(b.x-x)<(specs[b.type].size+t.size)/2-PLACE_EPS&&Math.abs(b.z-z)<(specs[b.type].size+t.size)/2-PLACE_EPS))return 'Space occupied';if(discoveries().some(d=>d.landmark&&!d.dismantled&&d.realm===R()&&Math.abs(d.x-x)<s+.85&&Math.abs(d.z-z)<s+.85))return 'Preserve the landmark site';if(t.cat!=='Roads'&&S.roads.some(r=>r.realm===R()&&Math.abs(r.x-x)<(t.size+1)/2-PLACE_EPS&&Math.abs(r.z-z)<(t.size+1)/2-PLACE_EPS))return 'Keep existing roads clear';if(t.cat==='Roads'&&S.roads.some(r=>r.realm===R()&&r.x===x&&r.z===z&&((r.type===type&&!isBridge(type)||isBridge(type)&&r.type==='bridge'&&(r.material||'bridge')===type)||['sign','harbor'].includes(type))))return 'Already built';if(t.cat==='Realms'&&!has('hall'))return 'Build a town hall first';if(makeNodes(R()).some(n=>n.id!==plannedClear&&n.type!=='animals'&&!resourceHidden(n)&&(!S.depleted[n.id]||n.type==='wood'&&growStage(n)>0)&&!blocked(n.x,n.z)&&Math.abs(n.x-x)<s+.25&&Math.abs(n.z-z)<s+.25))return 'Clear trees and rocks first';let doorError=doorPlacementError({type,x,z,rotation:orientation},ignore);if(doorError)return doorError;if(!ignore&&!can(localConstructionQuote(type,{x,z})))return 'Not enough resources';return ''}
let navRevision=Date.now();
function flattenError(x,z,size=flattenBrush){
 let radius=(size-1)/2;
 for(let a=x-radius;a<=x+radius;a++)for(let b=z-radius;b<=z+radius;b++){
  if(!inside(a,b)||!own(a,b))return 'Choose land inside your territory.';
  if(wet(a,b))return 'Water cannot be levelled.';
  if(Math.abs(a-townPosition().x)<=2&&Math.abs(b-townPosition().z)<=2||blocked(a,b)||S.roads.some(r=>onrealm(r)&&r.x===a&&r.z===b))return 'Keep buildings, the camp and roads clear.';
  if(makeNodes(R()).some(n=>n.x===a&&n.z===b&&n.type!=='animals'&&!resourceHidden(n)&&!S.depleted[n.id]))return 'Clear trees, rocks and other resources first.';
 }
 return ''
}
window.resetFlattenHeight=()=>{if(!flattenMode)return;flattenLevel=null;flattenTarget=null;hover=null;overlayKey='';window.gameHUD?.sync()};
window.setFlattenBrush=size=>{if(!flattenMode||![1,3,5].includes(size))return;flattenBrush=size;overlayKey='';window.gameHUD?.sync()};
function flattenClick(p){
 if(flattenLevel===null){
  if(!inside(p.x,p.z)||!own(p.x,p.z)||wet(p.x,p.z))return toast('Choose a dry tile inside your territory.');
  flattenLevel=ground(p.x,p.z);flattenTarget=null;hover=p;overlayKey='';window.gameHUD?.sync();return
 }
 flattenTarget={x:p.x,z:p.z};hover=p;overlayKey='';window.gameHUD?.sync()
}
window.applyFlatten=()=>{
 if(!flattenMode||flattenLevel===null||!flattenTarget)return false;
 let {x,z}=flattenTarget,err=flattenError(x,z);if(err){toast(err);window.gameHUD?.sync();return false}
 let radius=(flattenBrush-1)/2,changed=0;
 S.terrainEdits??={};
 for(let a=x-radius;a<=x+radius;a++)for(let b=z-radius;b<=z+radius;b++)if(ground(a,b)!==flattenLevel){S.terrainEdits[R()+':'+a+','+b]=flattenLevel;changed++}
 flattenTarget=null;hover=null;overlayKey='';
 if(changed){navRevision++;terrainDirty=objectsDirty=true;saveGame(true)}
 toast(changed?'Levelled '+changed+' tile'+(changed===1?'':'s')+'.':'Area is already level.');
 renderUI();return true
};
function drawFlattenPreview(g,p){
 let point=flattenTarget||hover;if(!point)return;
 let selecting=flattenLevel===null,r=selecting?0:(flattenBrush-1)/2,err=selecting?(!own(point.x,point.z)||wet(point.x,point.z)):flattenError(point.x,point.z);
 g.strokeStyle=err?'#f58e80':'#cfeba7';g.fillStyle=err?'#f58e803b':'#cfeba733';g.lineWidth=2;
 for(let a=point.x-r;a<=point.x+r;a++)for(let b=point.z-r;b<=point.z+r;b++){
  let h=ground(a,b)+.09,pts=[[-.48,-.48],[.48,-.48],[.48,.48],[-.48,.48]].map(([dx,dz])=>p([a+dx,h,b+dz]));
  if(pts.some(v=>!v))continue;g.beginPath();pts.forEach((v,i)=>i?g.lineTo(v[0],v[1]):g.moveTo(v[0],v[1]));g.closePath();g.fill();g.stroke()
 }
 if(flattenTarget&&!err){let center=p([point.x,Math.max(ground(point.x,point.z),flattenLevel)+.2,point.z]);if(center){g.save();g.font='bold 12px system-ui';g.textAlign='center';g.fillStyle='#17251e';g.fillRect(center[0]-43,center[1]-22,86,18);g.fillStyle='#d7efb6';g.fillText('Height '+flattenLevel,center[0],center[1]-9);g.restore()}}
}
function constructionTime(type){return ({road:2,cobble:3,quartz:4,bridge:5,cobblebridge:6,quartzbridge:7,wall:4,gate:7,lamp:5,house:20})[type]||Math.max(12,specs[type].time*(["castle","palace","outpost","warehouse"].includes(type)?5:3))}
function trainedBuilder(w){return !!w&&!isChild(w)&&((w.primaryRole||jobRole(w))==='Builder'||w.backupRole==='Builder')}
function primaryBuilder(w){return (w.primaryRole||jobRole(w))==='Builder'}
function workingBuilder(w){return trainedBuilder(w)&&w.role==='Builder'&&!w.autoBuild&&(w.backupActive?w.backupRole==='Builder':(w.primaryRole||jobRole(w))==='Builder')}
function builderFree(w){return !!w&&w.hp>0&&!isChild(w)&&!w.regionalDuty&&!w.clearOrder&&!w.manualOrder&&!w.carry&&!w.sleepState&&!w.boatTrip&&!w.ferryOrder&&!w.insideMineId&&!w.mineEntry&&!w.storageSale&&!w.huntOrder&&!w.herd&&!w.mayorRestUntil}
function migrateAutomaticBuilders(){
 for(const w of S.workers){
  if(w.clearOrder?.autoBuild){
   const o=w.clearOrder;
   if(o.previous==='Builder')o.previous=w.primaryRole||o.builderPrevious||'Idle';
   delete o.autoBuild;delete o.builderPrevious
  }
  if(!w.autoBuild)continue;
  const previous=w.primaryRole||w.previous||'Idle';delete w.previous;w.autoBuild=false;
  // Restore profession in place; do not reset existing tasks, deposits or homes.
  if(w.role==='Builder')w.role=previous;
  clearBuildJob(w)
 }
}
function buildStaffHint(){const adults=localAdults();if(adults.some(workingBuilder))return '';return adults.some(trainedBuilder)?'<p class="muted">Waiting for an available Builder or a clear route.</p>':'<p class="muted">No Builder assigned. Assign Builder as a primary or backup profession.</p><button onclick="openBuildRoster()">Assign Builder</button>'}
function queuedConstruction(b){return b.hp>0&&(b.progress<1||!!b.upgrade)}
function renderBuildRosterNotice(){
 const notice=$('builderRosterNotice');if(!notice)return;
 notice.hidden=!buildings().some(queuedConstruction)||localAdults().some(w=>w.hp>0&&trainedBuilder(w))||
  !$('arrivalJobNotice').hidden;
}
window.openBuildRoster=()=>{
 const adults=localAdults().filter(w=>w.hp>0&&w.role!=='Mayor'&&!w.regionalDuty);
 if(adults.length===1){window.openWorkerProfession(adults[0].id);return}
 workforceFilter='All';window.gameHUD?.open('people');renderUI();
};
function build(type,x,z){if(type==='townmove')return moveTownTo(x,z);let existing=moveId===null?null:buildings().find(b=>b.id===moveId);if(moveId!==null&&!existing){resetTools();return false}let err=canBuild(type,x,z,existing,null,rotation);if(err){toast(err);return false}let t=specs[type],b;if(existing){b=existing;b.x=x;b.z=z;b.rotation=rotation;b.progress=0;b.relocating=true;moveId=null;for(let w of workers()){if(w.sleepHome===b.id){delete w.sleepState;delete w.sleepHome}w.routeKey=null}}else{let paidCost=localConstructionQuote(type,{x,z});pay(paidCost);b={id:S.seq++,type,x,z,realm:R(),progress:0,hp:100,fire:0,level:1,animals:0,rotation,paidCost};if(type==='house')b.style=mode==='house'?cottagePlacementStyle():life().style;S.buildings.push(b)}navRevision++;markDevelopment();terrainDirty=objectsDirty=true;selected={kind:'building',id:b.id};if(existing||['sign','harbor'].includes(type)||t.cat!=='Roads'&&!['wall','redwire'].includes(type)){mode=null;hover=null;revealInspector()}worldSound('place',{x,z},.8);log(t.name+' construction queued.');renderUI();return true}
const upgradeInfo={fishdock:'Cold storage and larger fish deliveries.',treefarm:'More timber per harvest.',house:'Improves family accommodation and increases daily tax income.',hall:'Adds daily kingdom revenue.',farm:'Increases wheat harvested per trip.',melon:'Increases melons harvested per trip.',mine:'Increases stone and ore per trip.',pen:'Increases livestock capacity.',forge:'Produces more armour and arrows.',market:'Improves selling prices.',tower:'Increases range and damage.',ballista:'Increases range and damage.',well:'Increases fire protection radius.',lamp:'Increases lantern intensity.',wall:'Reduces damage from hostile attacks.',gate:'Reduces damage from hostile attacks.',barracks:'Improves soldier damage.',storage:'Expands shared storage capacity without claiming additional land.',warehouse:'Greatly expands regional bulk storage.',lumber:'Increases timber delivered to lumber camps.'};
function upgradeCost(b){let l=levelOf(b),c={};for(let [k,n] of Object.entries(baseConstructionCost(b.type)))c[k]=Math.max(1,Math.ceil(n*(l===1?1.15:1.75)));c.gold=l===1?12:30;if(l>=2&&researchState().done.engineering)c.planks=(c.planks||0)+4;return c}
function upgradeRequirements(b){let next=levelOf(b)+1,chapter={ok:chapterIndex()>=next-1,text:'Reach Chapter '+CHAPTERS[next-1].name};return [chapter,...(b.type==='house'?(next===2?[{ok:localAdults().length>=2,text:'2 adult villagers'}]:[{ok:has('hall'),text:'Completed Town Hall'},{ok:localAdults().length>=4,text:'4 adult villagers'}]):[{ok:has('hall'),text:'Completed Town Hall'},...(next===3?[{ok:!!globalCivic()&&levelOf(globalCivic())>=2,text:'Grand Town Hall'}]:[])])]}
function upgradeBenefit(b){let l=levelOf(b),n=l+1;if(['storage','lumber','warehouse','outpost'].includes(b.type))return 'Storage capacity '+storageBuildingCapacity(b)+' → '+storageBuildingCapacity({...b,level:n})+' units.';if(b.type==='mine')return n===2?'Unlocks iron seams in Overworld mines, carts (24 items), and 1 Hauler position.':'40-item cart, 2 Hauler positions, faster extraction and rare diamond seams with iron pickaxes in the Overworld.';if(b.type==='fishdock')return 'Fish capacity per delivery '+fishCapacity(l)+' → '+fishCapacity(n)+'. '+(n===2?'Adds a cold storage box.':'Larger cold storage box and fewer delivery trips.');if(b.type==='house')return (n===2?'One adult → a couple; allows partners to share this home.':'Couple → couple plus two children; unlocks family growth.')+' Daily income '+4*l+' → '+4*n+' gold when food is available.';if(b.type==='pen')return 'Livestock capacity '+(5+5*l)+' → '+(5+5*n)+'; daily food per animal pair '+l+' → '+n+'; '+(n===2?'unlocks breeding every 3 days and adds feed storage.':'breeding every 2 days and a covered shelter.')+' ';if(['farm','melon'].includes(b.type))return 'Harvest bonus +'+35*(l-1)+'% → +'+35*l+'%; harvest speed +'+20*(l-1)+'% → +'+20*l+'%; '+(n===2?'hay bales and irrigation barrel.':'covered crop storage and tool shelter.');if(b.type==='forge')return 'Armour per craft '+l+' → '+n+'; arrows '+(8+4*(l-1))+' → '+(8+4*l)+'.';if(['tower','ballista'].includes(b.type))return 'Range '+defenceRange(b)+' → '+(defenceRange(b)+2)+' blocks; improved damage.';if(['farm','melon','mine','treefarm'].includes(b.type))return 'Harvest bonus +'+35*(l-1)+'% → +'+35*l+'% (rounded up).';return upgradeInfo[b.type]||''}
function requestUpgrade(id){let b=buildings().find(b=>b.id===id);if(!b||!complete(b)||b.upgrade||!upgradeInfo[b.type]||levelOf(b)>=3)return false;if(upgradeRequirements(b).some(r=>!r.ok)){toast('Meet the upgrade requirements first.');return false}if(b.hp<70||b.fire>0){toast('Repair and secure the building first.');return false}let c=upgradeCost(b);if(!can(c)){toast('Not enough resources to upgrade.');return false}pay(c);b.upgrade={progress:0,to:levelOf(b)+1,paidCost:{...c}};objectsDirty=true;log(specs[b.type].name+' upgrade queued.');renderUI();return true}
window.upgradeBuilding=requestUpgrade;
function finishUpgrade(b){debugLog('construction','Upgrade completed',{building:b.id,type:b.type,level:b.upgrade?.to});worldSound('complete',b,.9);b.level=b.upgrade.to;recordVillageUpgrade(b);const paid=b.upgrade.paidCost;if(paid){b.completedUpgradeCost??={};for(const [k,n] of Object.entries(paid))if(Number.isFinite(n)&&n>0)b.completedUpgradeCost[k]=(Number(b.completedUpgradeCost[k])||0)+n}delete b.upgrade;objectsDirty=true;navRevision++;log(specs[b.type].name+' upgraded to level '+b.level+'.');toast(specs[b.type].name+' upgrade complete.')}
function defenceRange(b){return (specs[b.type].range||0)+2*(levelOf(b)-1)}

const JOB_RULES={'Market Seller':{types:['market'],slots:[1,2,3],need:'Market'},Miller:{types:['windmill'],slots:[1,2,3],need:'Windmill'},Baker:{types:['bakery'],slots:[1,2,3],need:'Bakery'},Sawyer:{types:['sawmill'],slots:[1,2,3],need:'Sawmill'},Smelter:{types:['smelter'],slots:[1,2,3],need:'Smelter'},Weaver:{types:['weaver'],slots:[1,2,3],need:'Weaving workshop'},Tailor:{types:['tailor'],slots:[1,2,3],need:'Tailor'},Scholar:{types:['library'],slots:[1,2,3],need:'Library'},Medic:{types:['clinic'],slots:[1,2,3],need:'Clinic'},Teacher:{types:['school'],slots:[1,2,3],need:'School'},Carrier:{types:['warehouse'],slots:[1,2,3],need:'Warehouse'},Miner:{types:['mine'],slots:[2,3,4],need:'Mine'},Hauler:{types:['mine'],slots:[0,1,2],need:'Level 2 mine',minLevel:2},Farmer:{types:['farm','melon'],slots:[2,3,4],need:'Farm'},Fisher:{types:['fishdock'],slots:[1,2,3],need:'Fishing dock'},Herder:{types:['pen'],slots:[1,2,3],need:'Animal pen'},Smith:{types:['forge'],slots:[1,2,3],need:'Blacksmith'},Guard:{types:['barracks'],slots:[2,3,4],need:'Barracks'},Archer:{types:['tower','ballista'],slots:[1,2,3],need:'Archer tower or ballista'},Firefighter:{types:['well'],slots:[1,2,3],need:'Well'}};
function jobRole(w){return (w.clearOrder?.autoBuild?w.clearOrder.builderPrevious:null)||w.clearOrder?.previous||w.manualOrder?.previous||(w.autoBuild?w.previous:null)||w.role}
function jobBuildings(role,realm=R()){let rule=JOB_RULES[role];return rule?S.buildings.filter(b=>b.realm===realm&&rule.types.includes(b.type)&&levelOf(b)>=(rule.minLevel||1)&&(complete(b)||b.relocating&&b.hp>0)):[]}
function jobSlots(b,lv=levelOf(b),role=Object.keys(JOB_RULES).find(r=>JOB_RULES[r].types.includes(b.type))){return role?JOB_RULES[role].slots[clamp(lv,1,3)-1]:0}
function jobCapacity(role,realm=R()){let sites=jobBuildings(role,realm);if(role==='Miner'&&realm==='Overworld'&&!sites.length)return 1;return JOB_RULES[role]?sites.reduce((n,b)=>n+jobSlots(b,levelOf(b),role),0):Infinity}
function jobStaff(role,realm=R()){return S.workers.filter(w=>w.realm===realm&&!isChild(w)&&(jobRole(w)===role||w.backupActive&&w.primaryRole===role&&jobBuildings(role,realm).some(b=>b.id===w.primaryWorkplaceId)))}
function jobError(w,role){if(role==='Market Seller'&&w.realm!=='Overworld')return 'Trading is available in the Overworld';if(w.regionalDuty)return 'On expedition';let mayor=w.id===governance().mayorId;if(mayor&&role!=='Mayor')return 'Dismiss the '+deputyTitle().toLowerCase()+' in Town governance first';if(role==='Mayor'&&!mayor)return 'Elect through Town governance';if(!JOB_RULES[role])return '';let cap=jobCapacity(role,w.realm),used=jobStaff(role,w.realm).filter(v=>v!==w).length;if(!cap)return 'Build a '+JOB_RULES[role].need+' first';if(used>=cap)return 'All '+role.toLowerCase()+' positions filled ('+used+'/'+cap+')';return ''}
function jobOptions(w){return roles.filter(r=>r==='Mayor'?w.id===governance().mayorId:w.id!==governance().mayorId).map(role=>{let err=jobError(w,role),cap=jobCapacity(role,w.realm),used=jobStaff(role,w.realm).length;return '<option value="'+role+'" '+(role===(w.backupActive?w.primaryRole:jobRole(w))?'selected ':'')+(err&&role!==(w.backupActive?w.primaryRole:jobRole(w))?'disabled ':'')+'>'+professionLabel(role)+(JOB_RULES[role]?' · '+used+'/'+cap+(err&&role!==jobRole(w)?' · '+err:''):'')+'</option>'}).join('')}
function assignedWorkplace(w){return jobBuildings(jobRole(w),w.realm).find(b=>b.id===w.workplaceId&&complete(b))||null}
function chooseWorkplace(w,role){let sites=jobBuildings(role,w.realm),staff=jobStaff(role,w.realm).filter(v=>v!==w);return nearest(w,sites.filter(b=>staff.filter(v=>(v.backupActive&&v.primaryRole===role?v.primaryWorkplaceId:v.workplaceId)===b.id).length<jobSlots(b,levelOf(b),role)))}
function syncJobs(){syncMayorProfession();for(let realm of ['Overworld','Nether','End'])for(let role of Object.keys(JOB_RULES)){let sites=jobBuildings(role,realm),staff=jobStaff(role,realm).filter(w=>jobRole(w)===role).sort((a,b)=>Number(!!a.backupActive)-Number(!!b.backupActive)||a.id-b.id),used=new Map();for(let w of S.workers.filter(w=>w.realm===realm&&w.backupActive&&w.primaryRole===role)){let b=sites.find(b=>b.id===w.primaryWorkplaceId);if(b)used.set(b.id,(used.get(b.id)||0)+1)}for(let w of staff){let b=sites.find(b=>b.id===w.workplaceId);if(!b||(used.get(b.id)||0)>=jobSlots(b,levelOf(b),role)){leaveMine(w);w.workplaceId=null;continue}used.set(b.id,(used.get(b.id)||0)+1)}for(let w of staff){if(w.workplaceId!=null)continue;if(role==='Miner'&&realm==='Overworld'&&!sites.length&&staff[0]===w)continue;let b=nearest(w,sites.filter(b=>(used.get(b.id)||0)<jobSlots(b,levelOf(b),role)));if(b){w.workplaceId=b.id;used.set(b.id,(used.get(b.id)||0)+1);if(!w.clearOrder&&!w.manualOrder&&!w.autoBuild){w.target=null;w.timer=0;clearWorkerRoute(w)}continue}if(w.backupRole||w.backupActive){continue}if(w.clearOrder){w.clearOrder.previous='Idle';w.clearOrder.autoBuild=false}else if(w.manualOrder)w.manualOrder.previous='Idle';else if(w.autoBuild)w.previous='Idle';else{let carry=w.carry;setRole(w,'Idle',true);if(carry&&Object.keys(carry).length){w.carry=carry;w.phase='return'}log(w.name+' is available: no '+role.toLowerCase()+' position remains.')}}}}
function workplaceInfo(b){if(b.type==='mine')return mineInspector(b);let role=Object.keys(JOB_RULES).find(r=>JOB_RULES[r].types.includes(b.type));if(!role)return '';let cap=jobSlots(b),staff=jobStaff(role,b.realm).filter(w=>w.workplaceId===b.id);return advancedInspector(b)+(b.type==='fishdock'?'<div class="upgrade-box"><b>'+ (levelOf(b)>1?'Cold storage':'Fresh catch')+' · '+fishStored(b)+'/'+fishCapacity(levelOf(b))+' fish</b><div class="meter"><i style="width:'+Math.min(100,100*fishStored(b)/fishCapacity(levelOf(b)))+'%"></i></div><p class="muted">6 food per fish · delivered in batches of '+fishCapacity(levelOf(b))+'</p></div>':'')+'<div class="upgrade-box"><b>Workplace · '+staff.length+'/'+cap+' '+role.toLowerCase()+'s</b><p class="muted">'+(staff.length?staff.map(w=>escapeText(w.name)).join(', '):'No workers assigned')+'</p>'+(levelOf(b)<3?'<p class="muted">Next level: '+jobSlots(b,levelOf(b)+1)+' worker positions</p>':'')+'</div>'}
function setRole(w,role,temporary=false,preservePlan=false){if(w.regionalDuty)return false;if(w.id===governance().mayorId&&role!=='Mayor'||role==='Mayor'&&w.id!==governance().mayorId)return false;if(isChild(w)&&role!=='Idle')return false;if(!temporary&&jobError(w,role))return false;if(w.huntOrder)clearHuntOrder(w);leaveMayorOffice(w);cancelHerd(w);let workplace=!temporary&&JOB_RULES[role]?(jobRole(w)===role&&assignedWorkplace(w)?assignedWorkplace(w):chooseWorkplace(w,role)):null;leaveMine(w);delete w.mineApproach;delete w.mineApproachRevision;delete w.mineRetry;let existingCargo=w.carry;if(!temporary){w.workplaceId=workplace?.id??null;if(!preservePlan){delete w.foodRelief;delete w.backupActive;delete w.primaryWorkplaceId;w.primaryRole=role;if(role!=='Idle')delete w.newResidentNeedsRole;delete w.backupBlockedSince;delete w.backupReadySince;if(w.backupRole===role||role==='Mayor'||role==='Guard')delete w.backupRole}}delete w.clearOrder;delete w.leisureSite;delete w.leisureUntil;delete w.resting;delete w.idleProgress;delete w.idleGoal;delete w.idleUntil;delete w.jobRetryAt;delete w.jobFailures;gatheringScans.delete(w);delete w.waitReason;delete w.buildSite;delete w.priorityBuildId;delete w.buildApproach;delete w.buildRouteRevision;delete w.workingAt;delete w.manualOrder;delete w.sleepState;delete w.sleepHome;delete w.sleepSince;delete w.sleepFallback;delete w.fishStage;delete w.fishDock;delete w.fishBiteAt;w.role=role;if(role==='Miner')w.waitReason=workplace?'Walking to mine entrance':'Collecting surface stone';else if(role==='Hauler')w.waitReason='Walking to minecart';w.station=null;w.routeKey=null;w.route=null;w.phase='seek';w.target=null;w.timer=0;w.carry=existingCargo&&Object.keys(existingCargo).length?existingCargo:null;if(w.carry)w.phase='return';w.autoBuild=false;if((role==='Guard'||role==='Archer')&&!w.equip&&S.r.gear>0){S.r.gear--;w.equip=true}uiDirty=true;return true}
function recruit(){window.openFamilies()}
function loc(o){return {x:o.x,z:o.z}}
function isBridge(t){return ['bridge','cobblebridge','quartzbridge'].includes(t)}
function bridgeAt(x,z){return roadLookup().roads.get(Math.round(x)+','+Math.round(z))?.type==='bridge'}
// A connected crossing gets one shared axis and bank-to-bank grade, not one axis per tile.
let bridgeProfileCache=null;
function bridgeProfiles(){
 if(bridgeProfileCache?.state===S&&bridgeProfileCache.rev===navRevision&&bridgeProfileCache.realm===R())return bridgeProfileCache;
 let tiles=new Map(),profiles=new Map();
 for(let r of [...S.roads.filter(r=>onrealm(r)&&isBridge(r.type)),...buildings().filter(b=>b.hp>0&&isBridge(b.type))])tiles.set(r.x+','+r.z,r);
 let seen=new Set(),median=a=>{a.sort((x,y)=>x-y);let i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2};
 for(let [key,first] of tiles){if(seen.has(key))continue;let group=[first];seen.add(key);
 for(let i=0;i<group.length;i++){let q=group[i];for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let k=(q.x+dx)+','+(q.z+dz);if(tiles.has(k)&&!seen.has(k)){seen.add(k);group.push(tiles.get(k))}}}
 let water=group.filter(q=>wet(q.x,q.z)),options=[];
 for(let [dx,dz] of [[1,0],[0,1]]){let lanes=new Map(),along=q=>q.x*dx+q.z*dz,cross=q=>q.x*dz+q.z*dx;
 for(let q of water){let k=cross(q);if(!lanes.has(k))lanes.set(k,[]);lanes.get(k).push(q)}
 let ends=[],coverage=0;
 for(let lane of lanes.values()){let q=lane[0],a=null,b=null;for(let sign of [-1,1])for(let d=1;d<=32;d++){let x=q.x+dx*d*sign,z=q.z+dz*d*sign;if(!inside(x,z))break;if(!wet(x,z)){let e={pos:x*dx+z*dz,y:ground(x,z)+.045};if(sign<0)a=e;else b=e;break}}
 if(a&&b){ends.push({a,b});coverage+=lane.length/(b.pos-a.pos-1||1)}}
 if(ends.length){let lo=median(ends.map(e=>e.a.pos)),hi=median(ends.map(e=>e.b.pos));options.push({dx,dz,lo,hi,y0:median(ends.map(e=>e.a.y)),y1:median(ends.map(e=>e.b.y)),score:coverage/lanes.size,span:hi-lo})}}
 let p=options.sort((a,b)=>b.score-a.score||a.span-b.span)[0]||null;
 for(let q of group)profiles.set(q.x+','+q.z,p);
 }
 return bridgeProfileCache={state:S,rev:navRevision,realm:R(),tiles,profiles}
}
function bridgeProfile(x,z){return bridgeProfiles().profiles.get(Math.round(x)+','+Math.round(z))||null}
// Minecraft-style horizontal treads: never shear or rotate the deck into a ramp.
// Flat main span, shallow slab transitions confined to the lower landing.
function bridgeGrade(p,x,z){
 let pos=x*p.dx+z*p.dz, low=Math.min(p.y0,p.y1),high=Math.max(p.y0,p.y1),rise=high-low;
 if(rise<.001)return high;
 let fromLow=p.y0<=p.y1?pos-p.lo:p.hi-pos;
 // Quarter-world-unit risers on half-block treads (terrain blocks are .5 units).
 let count=Math.ceil(rise/.25), run=Math.min(count*.5,Math.max(.5,p.hi-p.lo-1));
 let steps=clamp(Math.floor(Math.max(0,fromLow-.5)/run*count)+1,0,count);
 if(fromLow<.5)return low;
 return Math.min(high,low+steps*.25)
}
function bridgeDeckHeight(x,z){
 let X=Math.round(x),Z=Math.round(z),p=bridgeProfile(X,Z);
 if(!p)return Math.max(0,ground(X,Z))+.045;
 let a=x*p.dx+z*p.dz,sample=Math.floor((a+.5)*4)/4-.375;
 return bridgeGrade(p,p.dx*sample,p.dz*sample)
}
// Decorative rails only: share the existing deck profile and never change collision or deck height.
function bridgeDecorations(r,p){
 if(!p||p.hi-p.lo<3)return;
 let x=r.x,z=r.z,dx=p.dx,dz=p.dz,material=r.material||r.type,stone=material!=='bridge';
 let along=x*dx+z*dz;
 // Rail the full crossing envelope, including dry landing cells beside a wet lane.
 if(along<Math.floor(p.lo)||along>Math.ceil(p.hi))return;
 let completed=roadLookup().roads,hasDeck=(xx,zz)=>isBridge(completed.get(xx+','+zz)?.type);
 let post=stone?(material==='quartzbridge'?'#d4cfc1':'#777e73'):'#80603d',rail=stone?(material==='quartzbridge'?'#e1dccf':'#9a9e92'):'#b39a70';
 for(let side of [-1,1]){
  // Rails protect exposed deck edges, not internal lanes or usable bank-side connections.
  const nx=x+dz*side,nz=z+dx*side,landing=completed.get(nx+','+nz);
  if(hasDeck(nx,nz)||landing&&ROAD_TYPES.has(landing.type)&&!wet(nx,nz)&&Math.abs(ground(nx,nz)+.045-bridgeDeckHeight(x,z))<.27)continue;
  let cx=dz*side*.43,cz=dx*side*.43;
  let point=t=>({x:x+dx*t+cx,z:z+dz*t+cz});
  let height=t=>bridgeDeckHeight(x+dx*clamp(t,-.499,.499),z+dz*clamp(t,-.499,.499));
  // One post per tile, plus a terminal post where the next wet span tile ends.
  let posts=[-.44];
  if(!hasDeck(x+dx,z+dz)||along>=Math.ceil(p.hi))posts.push(.44);
  for(let t of posts){let q=point(t),h=height(t);cube(q.x,h,q.z,stone?.12:.085,stone?.43:.51,stone?.12:.085,post);cube(q.x,h+(stone?.43:.51),q.z,.14,.045,.14,post)}
  // Continuous short rail sections; stepped vertical joins connect differing slab heights.
  for(let level of (stone?[.30]:[.22,.42])){
   // Merge contiguous flat quarter-treads into one beam; split only at grade changes.
   const th=stone?.09:.035;let begin=0,h=height(-.375)+level;
   for(let i=1;i<=4;i++){
    const next=i<4?height((i-1.5)*.25)+level:Infinity;
    if(Math.abs(next-h)<=.001)continue;
    const width=(i-begin)*.25,q=point((i+begin)*.125-.5);
    cube(q.x,h,q.z,dx?width:th,th,dz?width:th,rail);
    if(i<4){let edge=point(i*.25-.5);cube(edge.x,Math.min(h,next),edge.z,th,Math.abs(next-h)+th,th,rail)}
    begin=i;h=next;
   }
   let nx=x+dx,nz=z+dz;
   if(hasDeck(nx,nz)&&along<Math.ceil(p.hi)){let h=height(.375)+level,next=bridgeDeckHeight(nx-dx*.375,nz-dz*.375)+level;if(Math.abs(next-h)>.001){let q=point(.5),th=stone?.09:.035;cube(q.x,Math.min(h,next),q.z,th,Math.abs(next-h)+th,th,rail)}}
  }
 }
}
// Only genuinely long, completed, high-clearance crossings receive arches.
function bridgeArchPlan(p){
 if(!p||p.hi-p.lo<10)return null;
 let clearance=Math.min(p.y0,p.y1)+.85-.13;
 if(clearance<1.25)return null;
 let bays=Math.max(2,Math.ceil((p.hi-p.lo)/6));
 return {span:(p.hi-p.lo)/bays,rise:Math.min(clearance-.35,2.5)};
}
function bridgeArches(r,p,plan){
 let x=r.x,z=r.z,dx=p.dx,dz=p.dz,material=r.material||r.type,stone=material!=='bridge',base=ground(x,z);
 if(!wet(x,z))return;
 let roads=roadLookup().roads,has=(xx,zz)=>isBridge(roads.get(xx+','+zz)?.type);
 let col=material==='quartzbridge'?'#c9c5b7':stone?'#777e73':'#80603d';
 let sides=stone?[0]:[-1,1].filter(side=>!has(x+dz*side,z+dx*side));
 for(let i=0;i<8;i++){
  let off=(i-3.5)/8,xx=x+dx*off,zz=z+dz*off,u=xx*dx+zz*dz-p.lo;
  if(u<0||u>p.hi-p.lo)continue;
  let f=clamp((u%plan.span)/plan.span,0,1),deck=bridgeDeckHeight(xx,zz)-.13;
  let arch=Math.min(deck-.12,base+.15+Math.sin(Math.PI*f)*plan.rise);
  if(arch<base||deck<=arch)continue;
  for(let side of sides){
   let cross=side*.35,width=stone?1:.16,top=stone?deck:Math.min(deck,arch+.18);
   cube(xx+dz*cross,arch,zz+dx*cross,dx?.125:width,top-arch,dz?.125:width,col);
   if(f<.075||f>.925){let w=stone?1:.22;if(arch>base)cube(xx+dz*cross,base,zz+dx*cross,dx?.125:w,arch-base,dz?.125:w,col)}
  }
 }
}
function bridgeSupport(r,p,stone,material){
 const {x,z}=r,base=ground(x,z),h=bridgeDeckHeight(x,z),top=h-.14;
 if(top-base<.20)return;
 const beam=material==='quartzbridge'?'#b8b3a1':stone?'#686f67':'#745035';
 const foot=material==='quartzbridge'?'#969789':stone?'#59635e':'#573d2b';
 // Short crossings get real-looking beam and pile assemblies on the existing supports.
 // Crossbeams sit below the deck and use the lane's entire width, not its walking surface.
 const dx=p.dx,dz=p.dz,deckTop=h-.137,capBase=Math.max(base,deckTop-.115);
 if(deckTop>capBase)cube(x,capBase,z,dx?.20:1,deckTop-capBase,dz?.20:1,beam);
 const size=stone?.38:.18,shoe=Math.min(.15,(top-base)*.27);
 cube(x,base,z,size+.17,shoe,size+.17,foot);
 if(capBase>base+shoe)cube(x,base+shoe,z,size,capBase-base-shoe,size,beam);
}
function bridgeSurface(r){
 let x=r.x,z=r.z,p=bridgeProfile(x,z),dx=p?.dx??0,dz=p?.dz??1,material=r.material||r.type,stone=material!=='bridge',colors=material==='cobblebridge'?['#82877d','#9da096','#737b73','#a9aaa0']:material==='quartzbridge'?['#dfdbcd','#f0ede2','#c9c7bf','#e7e2d6']:['#b59669','#c4a77b','#bfa075','#ad8c60'];
 yOffset=0;stableSeed(x,z,72);
 for(let i=0;i<4;i++){
  let off=(i-1.5)*.25,xx=x+dx*off,zz=z+dz*off,h=bridgeDeckHeight(xx,zz);
  // Only thicken the actual riser, never the rest of the deck.
  let prev=p?bridgeGrade(p,xx-dx*.25,zz-dz*.25):h,next=p?bridgeGrade(p,xx+dx*.25,zz+dz*.25):h;
  let base=Math.min(h,prev,next)-.13;
  for(let j=0;j<(stone?2:1);j++){let cross=stone?(j-.5)*.5:0;cube(xx+dz*cross,base,zz+dx*cross,dx?.25:(stone?.5:1),h-base,dz?.25:(stone?.5:1),colors[(i+j)%colors.length])}
 }
 let arch=bridgeArchPlan(p);if(arch)bridgeArches(r,p,arch);else if(wet(x,z)&&p&&Math.round(x*dx+z*dz-p.lo)%3===0)bridgeSupport(r,p,stone,material);
 bridgeDecorations(r,p);
 yOffset=0
}
// Collision-aware navigation: physical clearance, reachable approach cells, no centre-of-building targets.
const ACTOR_RADIUS=.29;let navCache=null;
function navData(){if(navCache?.revision===navRevision&&navCache.realm===R()&&navCache.state===S)return navCache;let obs=buildings().filter(b=>b.hp>0&&!ROAD_TYPES.has(b.type)&&!(b.type==='redwire'&&complete(b))).map(b=>({x:b.x,z:b.z,rx:specs[b.type].size*.5,rz:specs[b.type].size*.5,gate:b.type==='gate'&&complete(b),rotation:b.rotation||0,buildingId:b.id,buildingType:b.type}));let roads=new Map(S.roads.filter(onrealm).map(r=>[r.x+','+r.z,r.type]));let resource=new Map();for(let n of makeNodes(R()))if(!resourceHidden(n)&&(!S.depleted[n.id]||n.type==='wood'&&growStage(n)>=2)&&!blocked(n.x,n.z)&&!roads.has(n.x+','+n.z)&&['wood','food','stone','ore','quartz','gems','redstone'].includes(n.type)){const radius=n.type==='wood'?.24:n.type==='food'?.41:.46;resource.set(n.x+','+n.z,{x:n.x,z:n.z,rx:radius,rz:radius})}let buckets=new Map();for(let o of [...obs,...campObstacles().map(o=>({...o,campObstacle:true})),...resource.values()])for(let x=Math.floor(o.x-o.rx-1);x<=Math.ceil(o.x+o.rx+1);x++)for(let z=Math.floor(o.z-o.rz-1);z<=Math.ceil(o.z+o.rz+1);z++){let k=x+','+z;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(o)}navCache={revision:navRevision,realm:R(),state:S,roads,buckets,work:new Set()};navCache.work=pathWorkBypasses();return navCache}
// Only tape off a component whose entire exterior ring is dry, walkable and grade-connected.
const PATH_WORK_STEPS=[[1,0],[-1,0],[0,1],[0,-1]];
function pathWorkBypasses(){
 const cells=new Map([...roadLookup().pending].filter(([,b])=>b.progress<1&&!wet(b.x,b.z)));
 const work=new Set(),seen=new Set(),key=(x,z)=>x+','+z;
 for(const [k,b] of cells){
  if(seen.has(k))continue;
  const group=[b];seen.add(k);
  for(let i=0;i<group.length;i++)for(const [dx,dz] of PATH_WORK_STEPS){
   const p=group[i],kk=key(p.x+dx,p.z+dz);
   if(cells.has(kk)&&!seen.has(kk)){seen.add(kk);group.push(cells.get(kk))}
  }
  // Defer visibly closing large or constrained corridors rather than pretend they have a diversion.
  if(group.length>64||work.size+group.length>96)continue;
  const ring=new Map();for(const p of group)for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
   const x=p.x+dx,z=p.z+dz,k=key(x,z);if(!cells.has(k))ring.set(k,{x,z});
  }
  if(!ring.size||[...ring.values()].some(p=>wet(p.x,p.z)||!walkable(p.x,p.z)))continue;
  const q=[[...ring.values()][0]],done=new Set([key(q[0].x,q[0].z)]);
  for(let i=0;i<q.length;i++)for(const [dx,dz] of PATH_WORK_STEPS){
   const p=q[i],x=p.x+dx,z=p.z+dz,k=key(x,z);
   if(!ring.has(k)||done.has(k)||Math.abs(ground(p.x,p.z)-ground(x,z))>1.05||!segmentClear(p.x,p.z,x,z))continue;
   done.add(k);q.push(ring.get(k));
  }
  if(done.size===ring.size)for(const p of group)work.add(key(p.x,p.z));
 }
 return work
}
function drawPathWorkTape(){
 const work=navData().work;
 for(const k of work){
  const [x,z]=k.split(',').map(Number);
  yOffset=0;const y=ground(x,z);
  for(const [dx,dz] of PATH_WORK_STEPS){
   if(work.has((x+dx)+','+(z+dz)))continue;
   const xx=x+dx*.5,zz=z+dz*.5;
   cube(xx-dz*.5,y,zz-dx*.5,.036,.38,.036,'#6a5845');
   for(let i=0;i<8;i++){const m=(i+.5)/8-.5;cube(xx+dz*m,y+.31,zz+dx*m,dx?.025:.125,.075,dz?.025:.125,i%2?'#483c2c':'#eacd63')}
  }
 }
}
// Bridge warning art is separate from the dry-path bypass/collision mask.
const BRIDGE_GHOST_OPACITY=.34;
let bridgeWorkMemo=null;
const bridgeGhostUploads=new WeakMap();
function bridgeWorkPlan(){
 if(bridgeWorkMemo?.state===S&&bridgeWorkMemo.realm===R()&&bridgeWorkMemo.rev===navRevision)return bridgeWorkMemo;
 const queued=buildings().filter(b=>b.hp>0&&b.progress<1&&isBridge(b.type)),groups=new Map(),legacy=new Map(),tape=[];
 const cell=(x,z)=>x+','+z;
 for(const b of queued){
  const o=b.bridgeOrder;
  if(Array.isArray(o)&&o.length===5&&o.every(Number.isFinite)){
   if(!groups.has(o[0]))groups.set(o[0],[]);
   groups.get(o[0]).push(b);
  }else legacy.set(cell(b.x,b.z),b);
 }
 if(legacy.size){
  const connected=new Map(S.roads.filter(r=>onrealm(r)&&isBridge(r.type)).map(b=>[cell(b.x,b.z),b]));
  for(const [k,b] of legacy)connected.set(k,b);
  const seen=new Set();
  for(const [k,b] of legacy){
   if(seen.has(k))continue;
   const all=[b];seen.add(k);
   for(const q of all)for(const [dx,dz] of PATH_WORK_STEPS){
    const id=cell(q.x+dx,q.z+dz);
    if(!seen.has(id)&&connected.has(id)){seen.add(id);all.push(connected.get(id))}
   }
   groups.set('legacy-'+b.id,all);
  }
 }
 for(const [key,group] of groups){
  const original=typeof key==='number'?group[0].bridgeOrder:null;
  const sample=group.find(q=>wet(q.x,q.z))||group[0],profile=bridgeProfile(sample.x,sample.z);
  const dx=profile?.dx??(original?.[3]?1:0),dz=profile?.dz??(dx?0:1);
  const along=q=>q.x*dx+q.z*dz,cross=q=>q.x*dz+q.z*dx;
  const lo=profile?.lo??Math.min(...group.map(along)),hi=profile?.hi??Math.max(...group.map(along)),mid=(lo+hi)/2;
  let side;
  if(original){
   const start=original[1]*dx+original[2]*dz,dir=original[3]*dx+original[4]*dz;
   side=start<mid?-1:start>mid?1:dir>0?-1:dir<0?1:0;
  }
  if(!side){
   const built=group.filter(q=>q.progress===undefined);
   const low=built.filter(q=>along(q)<=mid).length,high=built.length-low;
   side=low!==high?(low>high?-1:1):along(townPosition())<mid?-1:1;
  }
  const bank=side<0?lo:hi,lanes=[...new Set(group.map(cross))].sort((a,b)=>a-b);
  for(const lane of lanes){
   let a=bank;
   for(let i=0;i<7&&wet(a*dx+lane*dz,a*dz+lane*dx);i++)a+=side;
   const x=a*dx+lane*dz,z=a*dz+lane*dx;
   if(!inside(x,z)||wet(x,z))continue;
   tape.push({key,dx,dz,edge:a-side*.26,lane,y:Math.max(ground(x,z),bridgeDeckHeight(x,z))+.035});
  }
 }
 tape.sort((a,b)=>String(a.key).localeCompare(String(b.key))||a.dx-b.dx||a.edge-b.edge||a.lane-b.lane);
 const runs=[],painted=new Set();
 for(const q of tape){
  const line=[q.dx,q.edge,q.lane].join('|');if(painted.has(line))continue;painted.add(line);
  const last=runs.at(-1);
  if(last&&last.key===q.key&&last.dx===q.dx&&last.edge===q.edge&&last.hi===q.lane-.5&&Math.abs(last.y-q.y)<.13)last.hi=q.lane+.5;
  else runs.push({...q,lo:q.lane-.5,hi:q.lane+.5});
 }
 return bridgeWorkMemo={state:S,realm:R(),rev:navRevision,tape:runs,queued};
}
function drawBridgeWorkTape(){
 yOffset=0;
 for(const {dx,dz,edge,y,lo:from,hi:to} of bridgeWorkPlan().tape){
  const lo=from+.055,hi=to-.055,n=Math.ceil((hi-lo)/.22),step=(hi-lo)/n;
  const point=u=>({x:edge*dx+u*dz,z:edge*dz+u*dx});
  for(const u of [lo,hi]){const {x,z}=point(u);cube(x,y,z,.071,.85,.071,'#65513b')}
  for(let i=0;i<n;i++){
   const {x,z}=point(lo+(i+.5)*step);
   cube(x,y+.66,z,dx?.044:step,.134,dz?.044:step,i%2?'#282824':'#f2c64b');
  }
 }
}
function bridgeGhostGeometry(){
 const work=bridgeWorkPlan();
 return work.ghost??=batches(()=>{
  for(const {x,z} of work.queued){
   const profile=bridgeProfile(x,z),dx=profile?.dx??0,dz=profile?.dz??1;
   const heights=[-.375,-.125,.125,.375].map(off=>bridgeDeckHeight(x+off*dx,z+off*dz));
   const steps=heights.every(y=>Math.abs(y-heights[0])<.002)?1:4,rgb=color((x+z)%2?'#e4eef1':'#d3e4ea');
   for(let i=0;i<steps;i++){
    const u=(i+.5)/steps-.5,y=heights[i]+.042,cx=x+u*dx,cz=z+u*dz,along=.487/steps,across=.463;
    const hx=dx?along:across,hz=dz?along:across;
    const corners=[[cx-hx,cz-hz],[cx-hx,cz+hz],[cx+hx,cz+hz],[cx+hx,cz-hz]];
    for(const j of [0,1,2,0,2,3])v.push(corners[j][0],y,corners[j][1],0,1,0,...rgb);
   }
  }
 });
}
function syncBridgeGhost(next){
 const geometry=bridgeGhostGeometry();
 if(bridgeGhostUploads.get(next)!==geometry){next.update('bridgeGhost',geometry);bridgeGhostUploads.set(next,geometry)}
}
function pathWorkCrosses(nav,w,p){
 if(!nav.work.size||w.workExempt)return false;
 const n=Math.max(1,Math.ceil(dist2(w,p)*4));
 for(let i=1;i<=n;i++)if(nav.work.has(Math.round(w.x+(p.x-w.x)*i/n)+','+Math.round(w.z+(p.z-w.z)*i/n)))return true;
 return false
}
function walkable(x,z,goalBuilding=null,raider=false,r=ACTOR_RADIUS,escapeBuilding=null){if(x<MIN-.5+r||x>MAX-.5-r||z<MIN-.5+r||z>MAX-.5-r)return false;let n=navData();for(let a of [-r,r])for(let b of [-r,r]){let X=Math.round(x+a),Z=Math.round(z+b);if(wet(X,Z)&&n.roads.get(X+','+Z)!=='bridge')return false}for(let o of n.buckets.get(Math.floor(x)+','+Math.floor(z))||[]){if(escapeBuilding!=null&&o.buildingId===escapeBuilding)continue;if(o.gate&&!raider){let dx=x-o.x,dz=z-o.z;if(o.rotation%2)[dx,dz]=[dz,dx];if(Math.abs(dx-.85)<.275+r&&Math.abs(dz)<.35+r||Math.abs(dx+.85)<.275+r&&Math.abs(dz)<.35+r)return false;continue}if(Math.abs(x-o.x)<o.rx+r&&Math.abs(z-o.z)<o.rz+r)return false}return true}
function segmentClear(x,z,X,Z,raider=false){let d=Math.hypot(X-x,Z-z),n=Math.max(1,Math.ceil(d/.15));for(let i=1;i<=n;i++)if(!walkable(x+(X-x)*i/n,z+(Z-z)*i/n,null,raider))return false;return true}
// A sampled segment can miss a thin box corner, then per-frame walking
// repeatedly rejects that same supposedly clear route. Sweep actor clearance
// exactly on fractional grid connectors; leave cached grid edges unchanged.
function routeConnectorClear(x,z,X,Z,raid=false){
 if(!segmentClear(x,z,X,Z,raid))return false;
 const dx=X-x,dz=Z-z,r=ACTOR_RADIUS,seen=new Set(),{buckets}=navData();
 function crosses(cx,cz,rx,rz){
  const sx=x-cx,sz=z-cz;
  let lo=0,hi=1;
  if(dx){const a=(-rx-sx)/dx,b=(rx-sx)/dx;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))}
  else if(Math.abs(sx)>=rx)return false;
  if(dz){const a=(-rz-sz)/dz,b=(rz-sz)/dz;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))}
  else if(Math.abs(sz)>=rz)return false;
  return hi-lo>1e-9
 }
 for(let i=Math.floor(Math.min(x,X));i<=Math.floor(Math.max(x,X));i++)
  for(let j=Math.floor(Math.min(z,Z));j<=Math.floor(Math.max(z,Z));j++)
   for(const o of buckets.get(i+','+j)||[]){
    if(seen.has(o))continue;seen.add(o);
    if(o.gate&&!raid){
     const rotated=o.rotation%2,px=rotated?0:.85,pz=rotated?.85:0,rx=(rotated?.35:.275)+r,rz=(rotated?.275:.35)+r;
     if(crosses(o.x-px,o.z-pz,rx,rz)||crosses(o.x+px,o.z+pz,rx,rz))return false
    }else if(crosses(o.x,o.z,o.rx+r,o.rz+r))return false
   }
 return true
}
const routeMetrics={searches:0,expanded:0,failed:0,cacheHits:0,maxMs:0};
class RouteHeap{constructor(){this.a=[]}get length(){return this.a.length}push(q){let a=this.a,i=a.length;a.push(q);while(i){let p=(i-1)>>1;if(a[p].f<=q.f)break;a[i]=a[p];i=p}a[i]=q}pop(){let a=this.a,q=a[0],tail=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].f<a[c].f)c++;if(a[c].f>=tail.f)break;a[i]=a[c];i=c}a[i]=tail}return q}}
const LAND_DIRS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
function landEdge(nav,x,z,dir,raid){let cache=raid?(nav.raidEdges??=new Int8Array(WORLD_SIZE*WORLD_SIZE*8)):(nav.landEdges??=new Int8Array(WORLD_SIZE*WORLD_SIZE*8)),k=((x-MIN)*WORLD_SIZE+z-MIN)*8+dir;if(cache[k])return cache[k]===1;let [dx,dz]=LAND_DIRS[dir],X=x+dx,Z=z+dz,ok=inside(X,Z)&&segmentClear(x,z,X,Z,raid)&&(Math.abs(ground(X,Z)-ground(x,z))<=1.05||nav.roads.get(X+','+Z)==='bridge'||nav.roads.get(x+','+z)==='bridge');cache[k]=ok?1:-1;return ok}
let optionalRoadBudget=0;
let routeWorker=null,routeWorkerBroken=false,routeSnapshot=null,routeSerial=0,routePending=new Map(),routeResults=new Map(),walkRequests=new WeakMap(),autoFerries=new WeakMap(),routeFallbackTimer=0;
function finishLandRoute(t,result){
 if(routePending.get(t.id)!==t)return;
 routePending.delete(t.id);t.done=true;t.result=result;delete t.fallback;
 routeMetrics.maxMs=Math.max(routeMetrics.maxMs,performance.now()-t.started);
 if(!result){routeMetrics.failed++;debugLog('navigation','No land route found',t.context,'route-failed',2)}
}
function scheduleLandFallback(){
 if(!routeFallbackTimer&&routePending.size)routeFallbackTimer=setTimeout(stepLandFallback,16)
}
function* fallbackLandSearch(t){
 const {from,to,nav}=t,dist=dist2(from,to),raid=from.kind==='raid';
 if(!t.full&&dist>20){
  const f=20/dist,p={x:from.x+(to.x-from.x)*f,z:from.z+(to.z-from.z)*f};
  if(!pathWorkCrosses(nav,from,p)&&walkable(p.x,p.z,null,raid)&&routeConnectorClear(from.x,from.z,p.x,p.z,raid))return {route:[p],final:false}
 }
 const route=yield* searchLandPath(from,to,nav);
 return route?{route,final:true}:null
}
function stepLandFallback(){
 routeFallbackTimer=0;
 const t=routePending.values().next().value;
 if(!t||!routeWorkerBroken)return;
 if(t.nav.state!==S||t.nav.realm!==R()||t.nav.revision!==navRevision){
  routePending.delete(t.id);t.done=true;t.result=null;scheduleLandFallback();return
 }
 // Advance only the oldest request, in short slices, while the renderer can
 // still paint. The fallback must find detours, not test just a straight line.
 try{
  t.fallback??=fallbackLandSearch(t);
  const until=performance.now()+3;
  do{
   const step=t.fallback.next();
   if(step.done){finishLandRoute(t,step.value);break}
  }while(performance.now()<until);
 }catch(e){finishLandRoute(t,null)}
 scheduleLandFallback()
}
function failRouteWorker(){
 if(routeWorkerBroken)return;
 debugLog('error','Pathfinding worker failed; using fallback');
 routeWorkerBroken=true;routeWorker?.terminate();routeWorker=null;scheduleLandFallback()
}
function requestLandRoute(w,p,full=false){
 const nav=navData();
 const snapshot=()=>({type:'snapshot',nav:{realm:nav.realm,roads:nav.roads,buckets:nav.buckets,work:nav.work},edits:S.terrainEdits||{},terrainVersion:S.terrainVersion,netherPools:nav.realm==='Nether'&&S.netherPoolsVersion===1?netherPoolRows:null,min:MIN,max:MAX});
 if(routeSnapshot!==nav){
  routeSnapshot=nav;routeResults.clear();
  for(const t of routePending.values()){t.done=true;t.result=null}
  routePending.clear();
  if(routeWorker)try{routeWorker.postMessage(snapshot())}catch(e){failRouteWorker()}
 }
 if(!routeWorker&&!routeWorkerBroken)try{
  routeWorker=new Worker('pathfinding.worker.js?v='+encodeURIComponent(APP_VERSION));
  routeWorker.onmessage=e=>{const t=routePending.get(e.data.id);if(t)finishLandRoute(t,e.data.result)};
  routeWorker.onerror=failRouteWorker;routeWorker.postMessage(snapshot())
 }catch(e){failRouteWorker()}
 const workExempt=w.role==='Builder'&&w.buildSite!=null;
 const k=[w.kind==='raid'?'r':workExempt?'b':'w',full||'local',Math.round(w.x*20),Math.round(w.z*20),Math.round(p.x*20),Math.round(p.z*20)].join('|'),cached=routeResults.get(k);
 if(cached){routeMetrics.cacheHits++;return cached}
 if(routePending.size>=32)return null;
 const from={x:w.x,z:w.z,kind:w.kind,workExempt},to={x:p.x,z:p.z};
 const t={done:false,result:null,started:performance.now(),nav,full,id:++routeSerial,from,to,context:{from:{x:w.x,z:w.z},to,actor:w.id,role:w.role||w.kind}};
 routePending.set(t.id,t);routeResults.set(k,t);
 if(routeResults.size>512){for(const [key,v] of routeResults){if(v.done){routeResults.delete(key);break}}}
 routeMetrics.searches++;
 if(routeWorkerBroken)scheduleLandFallback();
 else try{routeWorker.postMessage({type:'route',id:t.id,w:from,p:to,full})}catch(e){failRouteWorker()}
 return t
}
 // Legacy selection probes are optimistic while the worker verifies the candidate. Actual movement never consumes a speculative route.
 function landPath(w,p){let t=requestLandRoute(w,p);if(!t||!t.done)return [{x:p.x,z:p.z}];if(!t.result)return null;return t.result.final?t.result.route:[...t.result.route,{x:p.x,z:p.z}]}

function* searchLandPath(w,p,nav){let raid=w.kind==='raid',direct=dist2(w,p),directRoute=null;if(direct<7&&!pathWorkCrosses(nav,w,p)&&walkable(p.x,p.z,null,raid)&&routeConnectorClear(w.x,w.z,p.x,p.z,raid)){let count=Math.max(1,Math.ceil(direct*2)),ok=true,previous=ground(Math.round(w.x),Math.round(w.z));for(let i=1;i<=count;i++){let x=Math.round(w.x+(p.x-w.x)*i/count),z=Math.round(w.z+(p.z-w.z)*i/count),g=ground(x,z);if(Math.abs(g-previous)>1.05&&nav.roads.get(x+','+z)!=='bridge'){ok=false;break}previous=g}if(ok){directRoute=direct<.02?[]:[{x:p.x,z:p.z}];let nearby=false;if(!raid&&direct>1.5&&nav.roads.size&&optionalRoadBudget>0){for(let i=0;i<=count&&!nearby;i++){let x=Math.round(w.x+(p.x-w.x)*i/count),z=Math.round(w.z+(p.z-w.z)*i/count);for(let dx=-2;dx<=2&&!nearby;dx++)for(let dz=-2;dz<=2;dz++)if(nav.roads.has((x+dx)+','+(z+dz))){nearby=true;break}}}if(!nearby)return directRoute;optionalRoadBudget--}}let sx=clamp(Math.round(w.x),MIN,MAX-1),sz=clamp(Math.round(w.z),MIN,MAX-1),gx=clamp(Math.round(p.x),MIN,MAX-1),gz=clamp(Math.round(p.z),MIN,MAX-1),key=(x,z)=>(x-MIN)*WORLD_SIZE+z-MIN,start=key(sx,sz),goals=[];let startOptions=[];for(let x=sx-1;x<=sx+1;x++)for(let z=sz-1;z<=sz+1;z++)if(inside(x,z)&&routeConnectorClear(w.x,w.z,x,z,raid))startOptions.push({x,z});startOptions.sort((a,b)=>dist2(w,a)-dist2(w,b));if(!startOptions.length)return directRoute;sx=startOptions[0].x;sz=startOptions[0].z;start=key(sx,sz);if(walkable(gx,gz,null,raid))goals.push({x:gx,z:gz});else{for(let radius=1;radius<=5&&!goals.length;radius++){for(let x=gx-radius;x<=gx+radius;x++)for(let z=gz-radius;z<=gz+radius;z++)if(Math.max(Math.abs(x-gx),Math.abs(z-gz))===radius&&walkable(x,z,null,raid))goals.push({x,z})}}if(!goals.length)return directRoute;let goalSet=new Set(goals.map(a=>key(a.x,a.z))),heur=(x,z)=>{let best=Infinity;for(let g of goals)best=Math.min(best,Math.hypot(x-g.x,z-g.z));return best*.72};let open=new RouteHeap();open.push({x:sx,z:sz,k:start,g:0,f:heur(sx,sz)});let prev=new Map(),scores=new Map([[start,0]]),tries=0,roads=nav.roads;while(open.length&&tries++<(directRoute?96:12000)){if(tries%24===0)yield;let q=open.pop();routeMetrics.expanded++;if(q.g!==scores.get(q.k))continue;if(goalSet.has(q.k)){let route=[],at=q.k;while(at!==start){route.unshift({x:Math.floor(at/WORLD_SIZE)+MIN,z:at%WORLD_SIZE+MIN});at=prev.get(at);if(at===undefined)return null}if(Math.hypot(w.x-sx,w.z-sz)>.08)route.unshift({x:sx,z:sz});if(walkable(p.x,p.z,null,raid)&&routeConnectorClear(q.x,q.z,p.x,p.z,raid)&&Math.hypot(q.x-p.x,q.z-p.z)>.02)route.push({x:p.x,z:p.z});if(directRoute){let length=0,prev=w;for(let step of route){length+=dist2(prev,step);prev=step}if(dist2(prev,p)>.22||length>direct*1.45+.35)return directRoute}return route}for(let dir=0;dir<8;dir++){let [dx,dz]=LAND_DIRS[dir],x=q.x+dx,z=q.z+dz,k=key(x,z);if(directRoute&&Math.hypot(x-w.x,z-w.z)+Math.hypot(x-p.x,z-p.z)>direct*1.45+.35)continue;if(!landEdge(nav,q.x,q.z,dir,raid))continue;let cost=q.g+Math.hypot(dx,dz)*(roads.has(x+','+z)?.72:1)+Math.abs(ground(x,z)-ground(q.x,q.z))*.28+(!w.workExempt&&nav.work.has(x+','+z)?40000:0);if(cost>=(scores.get(k)??Infinity))continue;scores.set(k,cost);prev.set(k,q.k);open.push({x,z,k,g:cost,f:cost+heur(x,z)})}}return directRoute}
// A completed harbour is a land-side boarding point with a water-only connection.
function harbors(){return buildings().filter(b=>b.type==='harbor'&&complete(b))}
function harborAccess(b){let dir=shoreDirection(b.x,b.z);if(!dir)return null;let [dx,dz]=dir,water={x:b.x+dx,z:b.z+dz};let land=[{x:b.x-dx,z:b.z-dz},{x:b.x+dz,z:b.z-dx},{x:b.x-dz,z:b.z+dx}].find(p=>walkable(p.x,p.z)&&!wet(p.x,p.z));return land?{water,land}:null}
let waterRouteCache=new Map(),waterRouteRevision;
function harborWaterRoute(a,b){if(waterRouteRevision!==navRevision){waterRouteCache.clear();waterRouteRevision=navRevision}let key=R()+':'+a.id+':'+b.id;if(waterRouteCache.has(key))return waterRouteCache.get(key);let A=harborAccess(a),B=harborAccess(b);if(!A||!B)return null;let start=A.water,end=B.water,k=p=>p.x+','+p.z,q=[start],prev=new Map([[k(start),null]]),found=false;for(let i=0;i<q.length;i++){let p=q[i];if(k(p)===k(end)){found=true;break}for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let n={x:p.x+dx,z:p.z+dz};if(!inside(n.x,n.z)||!wet(n.x,n.z)||bridgeAt(n.x,n.z)||prev.has(k(n)))continue;prev.set(k(n),p);q.push(n)}}let route=null;if(found){route=[];for(let p=end;p;p=prev.get(k(p)))route.unshift({...p});route.push({...B.land})}waterRouteCache.set(key,route);return route}
function pathfind(w,p){let land=landPath(w,p);if(land!==null||w.kind==='raid'||R()!=='Overworld')return land;let docks=harbors();if(docks.length<2)return null;let origins=docks.slice().sort((a,b)=>dist2(w,a)-dist2(w,b)).slice(0,4),destinations=docks.slice().sort((a,b)=>dist2(p,a)-dist2(p,b)).slice(0,4);for(let a of origins){let A=harborAccess(a);if(!A)continue;let first=landPath(w,A.land);if(first===null)continue;for(let b of destinations){if(a===b)continue;let B=harborAccess(b),water=harborWaterRoute(a,b);if(!B||!water)continue;let last=landPath({...w,...B.land},p);if(last!==null)return [...first,{...A.land,board:water},...last]}}return null}
function boatStep(w,dt){let trip=w.boatTrip;if(!trip)return false;let p=trip.points[trip.index];if(!p){delete w.boatTrip;clearWorkerRoute(w);return true}let d=dist2(w,p),amount=Math.min(d,dt*3.2);if(d>.001){w.angle=Math.atan2(p.x-w.x,p.z-w.z);w.x+=(p.x-w.x)*amount/d;w.z+=(p.z-w.z)*amount/d}if(d<=amount+.001){w.x=p.x;w.z=p.z;trip.index++;if(trip.index>=trip.points.length){delete w.boatTrip;clearWorkerRoute(w);return true}}return false}
function ferryTick(w,dt){let o=w.ferryOrder;if(!o)return false;if(w.boatTrip){if(boatStep(w,dt)){delete w.ferryOrder;w.waitReason=null;log(w.name+' arrived at the harbour.')}return true}let a=harbors().find(b=>b.id===o.from),b=harbors().find(b=>b.id===o.to),A=a&&harborAccess(a),route=a&&b&&harborWaterRoute(a,b);if(!A||!route){delete w.ferryOrder;w.waitReason='Harbour route unavailable';return true}w.waitReason='Heading to harbour';if(walk(w,A.land,dt)&&dist2(w,A.land)<.25){w.boatTrip={points:route.map(p=>({...p})),index:0};w.waitReason='Sailing';clearWorkerRoute(w)}return true}
window.openHarbor=id=>{let a=harbors().find(b=>b.id===id);if(!a)return;let destinations=harbors().filter(b=>b!==a&&harborWaterRoute(a,b)),people=localAdults().filter(w=>!w.clearOrder&&!w.boatTrip&&!w.ferryOrder&&!['Guard','Archer'].includes(w.role)&&!w.regionalDuty&&!w.sleepState);if(!destinations.length)return toast('Build another harbour on the same navigable waterway.');if(!people.length)return toast('No available civilian villagers.');modal('<h1>Harbour transport</h1><p>Choose a villager and a connected destination. They will walk to this harbour, sail across and resume their profession.</p><label>Villager</label><select id="ferryWorker">'+people.map(w=>'<option value="'+w.id+'">'+escapeText(w.name)+'</option>').join('')+'</select><label>Destination</label><select id="ferryDestination">'+destinations.map(b=>'<option value="'+b.id+'">Harbour '+b.id+' · X '+b.x+', Z '+b.z+'</option>').join('')+'</select><button class="gold" onclick="sendFerry('+id+')">Send villager</button><button onclick="closeModal()">Cancel</button>')};
window.sendFerry=id=>{let a=harbors().find(b=>b.id===id),b=harbors().find(b=>b.id===Number($('ferryDestination').value)),w=workers().find(w=>w.id===Number($('ferryWorker').value));if(!a||!b||!w||isChild(w)||w.regionalDuty||w.boatTrip||w.ferryOrder||!harborWaterRoute(a,b))return toast('Route unavailable');w.ferryOrder={from:a.id,to:b.id};delete w.sleepState;clearWorkerRoute(w);closeModal();saveGame(true);renderUI()};
function routeKeyFor(p){return R()+'|'+Math.round(p.x*4)+','+Math.round(p.z*4)+'|'+navRevision}
function recoverWalker(w){let raid=w.kind==='raid';if(walkable(w.x,w.z,null,raid)){w.lastSafeLand={x:w.x,z:w.z,realm:R()};return true}if(w.recoveryRev===navRevision&&S.elapsed<(w.recoveryRetry||0))return false;w.recoveryRev=navRevision;w.recoveryRetry=S.elapsed+2;let origin={x:w.x,z:w.z},safe=w.lastSafeLand,best=null,score=Infinity;for(let r=1;r<=10&&!best;r++){for(let x=Math.round(w.x*2)/2-r;x<=Math.round(w.x*2)/2+r;x+=.5)for(let z=Math.round(w.z*2)/2-r;z<=Math.round(w.z*2)/2+r;z+=.5){if(!walkable(x,z,null,raid))continue;let exits=[[.6,0],[-.6,0],[0,.6],[0,-.6]].filter(([dx,dz])=>segmentClear(x,z,x+dx,z+dz,raid)).length;if(!exits)continue;let d=Math.hypot(x-origin.x,z-origin.z)+(safe?.realm===R()?Math.hypot(x-safe.x,z-safe.z)*.15:0)-exits*.12;if(d<score){best={x,z};score=d}}}if(!best)return false;Object.assign(w,best);w.lastSafeLand={...best,realm:R()};w.station=null;delete w.defenceApproach;delete w.defenceGoal;clearWorkerRoute(w);debugLog('navigation','Recovered blocked walker',{worker:w.id,from:origin,to:best},'walker-recovery-'+w.id,5);return true}
function walk(w,p,dt,allowFerry=true,full=false){if(w.boatTrip){boatStep(w,dt);return false}if(!p)return false;let raid=w.kind==='raid';if(!recoverWalker(w))return false;let key=routeKeyFor(p);
 if(allowFerry){let ferry=autoFerries.get(w);if(ferry&&ferry.key!==key){autoFerries.delete(w);ferry=null}if(ferry){if(walk(w,ferry.land,dt,false)&&dist2(w,ferry.land)<.35){w.boatTrip={points:ferry.water.map(q=>({...q})),index:0};autoFerries.delete(w);clearWorkerRoute(w)}else if(w.route===null)autoFerries.delete(w);return false}}
 if(w.routeKey!==key||w.route===null&&S.elapsed>(w.routeRetry||0)){w.routeKey=key;w.route=[];w.routePartial=false;walkRequests.set(w,{key,task:null});}
 let pending=walkRequests.get(w);if(pending&&pending.key===key){if(!pending.task)pending.task=requestLandRoute(w,p,full);if(!pending.task||!pending.task.done)return false;walkRequests.delete(w);let res=pending.task.result;if(!res){if(allowFerry&&!raid&&R()==='Overworld'){let docks=harbors();let best=null;for(let a of docks){let A=harborAccess(a);if(!A)continue;for(let b of docks){if(a===b)continue;let B=harborAccess(b),water=B&&harborWaterRoute(a,b);if(!water)continue;let score=dist2(w,A.land)+dist2(p,B.land);if(score>=dist2(w,p)*2+10)continue;if(!best||score<best.score)best={key,land:A.land,water,score}}}if(best){autoFerries.set(w,best);w.route=[];w.routeKey=null;return false}}w.route=null;w.routeRetry=S.elapsed+1.4;return false}w.route=res.route.map(q=>({...q}));w.routePartial=!res.final;w.routeRetry=S.elapsed+1.4}
 if(w.route===null)return false;let aim=w.route?.[0];if(!aim){if(w.routePartial){w.routeKey=null;w.routePartial=false;return false}if(!walkable(p.x,p.z,null,raid)){w.route=null;w.routeRetry=S.elapsed+1.4;return false}if(dist2(w,p)>.18){w.routeKey=null;return false}return true}
 if(aim.board){w.boatTrip={points:aim.board.map(q=>({...q})),index:0};clearWorkerRoute(w);return false}
 let d=dist2(w,aim),step=dt*(navData().roads.has(Math.round(w.x)+','+Math.round(w.z))?3.4:2.4),ratio=d>1e-6?Math.min(1,step/d):1,X=w.x+(aim.x-w.x)*ratio,Z=w.z+(aim.z-w.z)*ratio;
 if(!segmentClear(w.x,w.z,X,Z,raid)){w.route=[];w.routeKey=null;return false}if(d>.012&&step>.001)w.angle=Math.atan2(aim.x-w.x,aim.z-w.z);w.x=X;w.z=Z;if(d>.002)w.movedAt=S.elapsed;w.walkDistance=(w.walkDistance||0)+Math.min(d,step);if(ratio===1)w.route.shift();if(w.route.length)return false;if(w.routePartial){w.routeKey=null;w.routePartial=false;return false}return true}

// Local +Z is the authored loading face. Use the same rotation and
// footprint as buildingEntrance instead of searching all four walls.
function depotFrontApproaches(b){
 const center=buildingEntrance(b,.68),a=(b.rotation||0)*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 const step=.68-ACTOR_RADIUS-.04,slots=specs[b.type].size>=4?[0,-.65,.65]:[0];
 return slots.flatMap(offset=>{
  const x=center.x+c*offset,z=center.z-s*offset;
  if(!own(Math.round(x),Math.round(z))||!walkable(x,z)||!segmentClear(x,z,x-s*step,z-c*step))return [];
  return [{x,z,depot:b.id,front:true}]
 })
}
function storageSites(w){let depots=buildings().filter(b=>complete(b)&&['storage','warehouse','lumber','outpost'].includes(b.type)&& (b.type!=='lumber'||Object.keys(w.carry||{}).every(k=>k==='wood'))),p=campChest(),fallback=[{x:p.x,z:p.z+.83,chest:true},...[[0,1],[1,0],[-1,0],[0,-1]].map(([x,z])=>({x:p.x+x*.95,z:p.z+z*.95,chest:true}))];let dedicated=depots.flatMap(depotFrontApproaches).sort((a,b)=>dist2(w,a)-dist2(w,b));return [...dedicated,...fallback.sort((a,b)=>dist2(w,a)-dist2(w,b))]}
function deliveryLabel(p){return p?.depot?specs[S.buildings.find(b=>b.id===p.depot)?.type]?.name||'Storage':'Town supplies'}
// A completed Town Hall is still the settlement's storage when its crate
// approaches become boxed in. Reuse the normal footprint approaches, but
// require a clear last step toward the actual facade, not a drop through a wall.
let hallStorageApproachCache=null;
function hallStorageApproaches(){
 const hall=civicCore();if(!hall||!complete(hall))return [];
 if(hallStorageApproachCache?.state===S&&hallStorageApproachCache.revision===navRevision&&hallStorageApproachCache.hall===hall)return hallStorageApproachCache.sites;
 const edge=specs[hall.type].size/2+ACTOR_RADIUS+.04;
 const sites=accessibleApproaches(hall,hall).filter(p=>{
  const dx=p.x-hall.x,dz=p.z-hall.z,side=Math.abs(dx)>Math.abs(dz);
  const x=side?hall.x+Math.sign(dx)*edge:p.x,z=side?p.z:hall.z+Math.sign(dz)*edge;
  return walkable(x,z)&&segmentClear(p.x,p.z,x,z)
 }).map(p=>({...p,depot:hall.id}));
 hallStorageApproachCache={state:S,revision:navRevision,hall,sites};
 return sites
}
// A route can exist outside the normal 20-cell worker search even when the
// door is close: a whole row of cottages can force a detour around either end.
const SETTLEMENT_DETOUR_RADIUS=44,dropSearches=new WeakMap();
function checkedSettlementArrival(w,p){
 if(!walkable(p.x,p.z))return {state:'blocked'};
 const completeRoute=t=>t.result?.final&&dist2(t.result.route.at(-1)||w,p)<.22;
 const local=requestLandRoute(w,p);
 if(!local?.done)return {state:'checking'};
 if(completeRoute(local))return {state:'ready',full:false};
 const wide=requestLandRoute(w,p,SETTLEMENT_DETOUR_RADIUS);
 if(!wide?.done)return {state:'checking'};
 if(completeRoute(wide))return {state:'ready',full:SETTLEMENT_DETOUR_RADIUS};
 // Keep existing legitimate harbour travel when both land legs connect.
 if(R()==='Overworld'&&harbors().length>=2&&exactRoute(w,p)!==null)return {state:'ready',full:false};
 return {state:'blocked'}
}
function dropPoint(w){
 let cached=w.dropChoice;
 if(w.dropRevision!==navRevision){delete w.dropChoice;delete w.dropRetry;delete w.dropFailures;w.dropRevision=navRevision;cached=null;dropSearches.delete(w)}
 w.dropFailures??={};const key=p=>[p.depot||'camp',p.x,p.z].join('|');
 if(cached&&walkable(cached.x,cached.z)&&w.route!==null)return cached;
 if(cached&&w.dropAttempted){w.dropFailures[key(cached)]=S.elapsed+20;delete w.dropChoice;dropSearches.delete(w)}
 if(S.elapsed<(w.dropRetry||0))return null;
 let search=dropSearches.get(w);
 if(!search||search.state!==S||search.realm!==R()||search.rev!==navRevision||dist2(w,search.from)>.4){
  const unique=new Map(),all=[...storageSites(w),...hallStorageApproaches().slice().sort((a,b)=>dist2(w,a)-dist2(w,b))];
  for(const p of all)if(!unique.has(key(p))&&(w.dropFailures[key(p)]||0)<=S.elapsed)unique.set(key(p),p);
  search={state:S,realm:R(),rev:navRevision,from:{x:w.x,z:w.z},points:[...unique.values()],index:0};
  dropSearches.set(w,search)
 }
 let budget=3;
 while(search.index<search.points.length&&budget-->0){
  const p=search.points[search.index],route=checkedSettlementArrival(w,p);
  if(route.state==='checking'){w.dropChecking=true;return null}
  search.index++;
  if(route.state!=='ready')continue;
  w.dropChoice={...p,full:route.full};w.dropAttempted=false;delete w.dropChecking;dropSearches.delete(w);
  return w.dropChoice
 }
 if(search.index<search.points.length){w.dropChecking=true;return null}
 delete w.dropChecking;dropSearches.delete(w);w.dropRetry=S.elapsed+3;
 return null
}
function finishBuilding(b){delete b.accessRoad;debugLog('construction','Completed '+b.type,{building:b.id,x:b.x,z:b.z,level:levelOf(b)});worldSound('complete',b,.85);countConstructionCompletion(b);b.progress=1;if(b.type==='storage')markVillagePractice('storage');if(b.type==='treefarm'&&b.realm==='Overworld')markVillagePractice('treefarm');if(b.type==='mine'&&b.realm==='Overworld')villageMineStory().completed=true;navRevision++;objectsDirty=true;if(b.type==='treefarm'&&!b.relocating)b.timberReady=S.elapsed+3*DAY_SECONDS;delete b.relocating;if(specs[b.type].cat==='Roads'&&!['sign','harbor'].includes(b.type)){S.roads=S.roads.filter(r=>!(r.realm===b.realm&&r.x===b.x&&r.z===b.z));S.roads.push({x:b.x,z:b.z,type:isBridge(b.type)?'bridge':b.type,realm:b.realm,...(isBridge(b.type)?{material:b.type}: {})});S.buildings=S.buildings.filter(r=>r!==b);navRevision++;markDevelopment();terrainDirty=true;if(selected?.id===b.id)selected=null;log(specs[b.type].name+' completed.');return}log(`${specs[b.type].name} completed.`);if(b.type==='nether'&&!S.unlocks.includes('Nether'))S.unlocks.push('Nether');if(b.type==='end'&&!S.unlocks.includes('End'))S.unlocks.push('End');if(b.type==='house'){syncHousing();toast('Cottage ready! A vacant home attracts a new settler.');}else toast(`${specs[b.type].name} completed.`)}
function nightHours(){return S.time>=BEDTIME||S.time<SUNRISE}
function lampsOn(){return R()==='Overworld'&&(S.time>=SUNSET||S.time<SUNRISE)}function nightLight(){return lampsOn()?(S.time>=SUNSET?.45+.55*clamp((S.time-SUNSET)/2,0,1):.45+.55*clamp((SUNRISE-S.time)/2,0,1)):0}
function buildingEntrance(b,offset=.6){let q=specs[b.type].size/2+offset,a=(b.rotation||0)*Math.PI/2;return {x:b.x+Math.sin(a)*q,z:b.z+Math.cos(a)*q}}
const CHILD_DAYS=5;
function calendarNow(){return S.day-1+S.time/24}
function isChild(w){return w.ageStage==='child'}
function adults(){return S.workers.filter(w=>!isChild(w))}
function localAdults(){return workers().filter(w=>!isChild(w))}
function houseFor(w){return S.buildings.find(b=>b.id===w.homeId&&b.type==='house'&&b.hp>0&&b.realm===w.realm)||null}
function bedroom(w){let b=houseFor(w);return b&&complete(b)?b:null}
function familyHouses(realm=R()){return S.buildings.filter(b=>b.realm===realm&&b.type==='house'&&complete(b)).sort((a,b)=>a.id-b.id)}
function residents(b){return S.workers.filter(w=>w.homeId===b.id&&(w.realm===b.realm||b.realm==='Overworld'&&portalDuty(w)))}
function vacantHouses(realm=R()){return familyHouses(realm).filter(b=>!residents(b).length)}
function nextPersonId(){return Math.max(0,Number.isSafeInteger(S.personIdHighWater)?S.personIdHighWater:0,...S.workers.map(w=>w.id),S.incoming?.id||0)+1}
function initFamily(w){w.ageStage??='adult';w.parents=Array.isArray(w.parents)?w.parents:[];w.children=Array.isArray(w.children)?w.children:[];w.ancestors=Array.isArray(w.ancestors)?w.ancestors:[...w.parents];w.partnerId??=null;w.homeId??=null;w.joinedOn??=calendarNow();if(isChild(w))w.role='Idle'}
function setHome(w,b){if(w.homeId===(b?.id??null))return;w.homeId=b?.id??null;if(b&&w.newResidentWaitingToMoveIn===true){delete w.newResidentWaitingToMoveIn;if(noteNewResident(w))saveGame(true)}delete w.sleepState;delete w.sleepHome;delete w.sleepFallback;clearWorkerRoute(w)}
function assignHousehold(w,b){setHome(w,b);let partner=S.workers.find(p=>p.id===w.partnerId&&p.realm===w.realm&&!isChild(p));if(partner)setHome(partner,b);for(let child of S.workers.filter(c=>c.realm===w.realm&&c.parents?.some(id=>id===w.id||id===partner?.id)&&(isChild(c)||c.waitingHome)))setHome(child,b)}
function syncHousing(){
 for(let w of S.workers){initFamily(w);if(!portalDuty(w)&&w.homeId!=null&&!houseFor(w))setHome(w,null);if(w.partnerId&&!S.workers.some(p=>p.id===w.partnerId&&p.partnerId===w.id))w.partnerId=null}
 for(let realm of ['Overworld','Nether','End']){
  for(let w of adults().filter(w=>w.realm===realm&&!portalDuty(w)&&w.waitingHome).sort((a,b)=>(a.adultOn||0)-(b.adultOn||0)||a.id-b.id)){let b=vacantHouses(realm)[0];if(!b)break;setHome(w,b);w.waitingHome=false;log(w.name+' moved into their own home.')}
  for(let w of adults().filter(w=>w.realm===realm&&!portalDuty(w)&&!w.waitingHome&&!houseFor(w)).sort((a,b)=>a.id-b.id)){let p=S.workers.find(p=>p.id===w.partnerId&&p.realm===realm),required=p?(w.children.length||p.children.length?3:2):1,b=(p&&houseFor(p))||vacantHouses(realm).find(b=>levelOf(b)>=required);if(b)assignHousehold(w,b)}
  for(let w of S.workers.filter(w=>w.realm===realm&&(isChild(w)||w.waitingHome)&&!houseFor(w))){let p=S.workers.find(p=>w.parents.includes(p.id)&&p.realm===realm&&houseFor(p));if(p)setHome(w,houseFor(p))}
 }}
function related(a,b){let aa=new Set([a.id,...a.ancestors]);return [b.id,...b.ancestors].some(id=>aa.has(id))}
function newFamilyBaby(a,b){let child=newWorker(nextPersonId()-1,a.realm);Object.assign(child,{ageStage:'child',bornOn:calendarNow(),joinedOn:calendarNow(),parents:[a.id,b.id],ancestors:[...new Set([a.id,b.id,...a.ancestors,...b.ancestors])],homeId:a.homeId,x:a.x,z:a.z,role:'Idle'});a.children.push(child.id);b.children.push(child.id);S.workers.push(child);log(a.name+' and '+b.name+' welcomed '+child.name+'!');return child}
function familyTick(){let now=calendarNow();for(let w of S.workers){initFamily(w);if(isChild(w)&&now-w.bornOn>=CHILD_DAYS){w.ageStage='adult';w.adultOn=now;w.waitingHome=true;w.joinedOn=now;log(w.name+' grew up and is waiting for a home.')}}syncHousing();
 let singles=adults().filter(w=>!portalDuty(w)&&!w.partnerId&&!w.waitingHome&&houseFor(w)&&now-w.joinedOn>=1);
 for(let a of singles){if(a.partnerId)continue;let b=singles.find(b=>b!==a&&!b.partnerId&&b.realm===a.realm&&b.gender!==a.gender&&!related(a,b)&&(levelOf(houseFor(a))>=2||levelOf(houseFor(b))>=2));if(!b)continue;a.partnerId=b.id;b.partnerId=a.id;a.pairedOn=b.pairedOn=now;a.nextBaby=b.nextBaby=now+1.5+Math.random();assignHousehold(a,levelOf(houseFor(a))>=2?houseFor(a):houseFor(b));log(a.name+' and '+b.name+' became partners and share a home.');if(!S.progression?.journal?.villagePractice_startFamily){markVillagePractice('startFamily');saveGame(true)}}
 for(let a of adults()){let b=S.workers.find(b=>b.id===a.partnerId&&b.partnerId===a.id);if(!b||a.id>b.id||a.realm!==b.realm||!bedroom(a)||a.homeId!==b.homeId||levelOf(houseFor(a))<3||S.workers.length+replacementQueue().length>=populationCap()||a.children.length>=2||b.children.length>=2)continue;if(now>=(a.nextBaby??(a.pairedOn??now)+2)&&S.r.food>=Math.max(8,S.workers.length*2)){newFamilyBaby(a,b);a.nextBaby=b.nextBaby=now+2+Math.random()}}syncHousing()}
const REPLACEMENT_WAIT=2;
function replacementQueue(){
 if(!Array.isArray(S.replacementQueue))S.replacementQueue=[];
 return S.replacementQueue;
}
function loseVillagerToWanderer(w,e){
 if(e.encounter!=='wanderer'||!S.workers.includes(w)||isChild(w)||S.workers.filter(q=>q.hp>0).length<=1)return false;
 let role=w.backupActive?w.primaryRole:jobRole(w);
 if(w.role==='Mayor')role=w.mayorPrevious;
 if(!roles.includes(role)||role==='Mayor')role='Idle';
 S.personIdHighWater=nextPersonId()-1;
 replacementQueue().push({id:w.id,realm:w.realm,home:w.homeId,role,name:w.name,due:calendarNow()+REPLACEMENT_WAIT});
 cancelHerd(w);clearWorkerRoute(w);
 if(governance().mayorId===w.id)governance().mayorId=null;
 for(let q of S.workers)if(q.partnerId===w.id)q.partnerId=null;
 S.workers=S.workers.filter(q=>q!==w);
 if(selected?.kind==='worker'&&selected.id===w.id)selected=null;
 if(followedWorkerId===w.id)stopFollowing();
 // Keep family ancestry and shared homes intact. A role is vacant, not reserved.
 e.hp=0;clearWorkerRoute(e);objectsDirty=uiDirty=true;
 log(w.name+' was lost to a wandering zombie. A new settler will approach in two game days.');
 toast(w.name+' was lost. Check Households for the next arrival.');
 saveGame(true);return true
}
function replacementPlans(free){
 let reserved=new Set();
 return replacementQueue().filter(q=>q?.realm==='Overworld'&&Number.isSafeInteger(q.id)&&Number.isFinite(q.due))
 .sort((a,b)=>a.due-b.due||a.id-b.id)
 .map(q=>{
  let b=free.find(b=>b.id===q.home&&!reserved.has(b.id))||free.find(b=>!reserved.has(b.id));
  if(b)reserved.add(b.id);
  return {q,b}
 })
}
// A first newcomer gets a short tutorial wait only while the village has
// never welcomed a second adult. Later arrivals and replacements stay unchanged.
const FIRST_SETTLER_WAIT=.015;
function firstTutorialSettler(){
 return R()==='Overworld'&&(S.progression?.chapter||0)===0&&!(S.realmGovernment?.rank||0)&&!S.progression?.goals?.settler&&!S.replacementQueue?.length&&S.workers.length===1&&
  S.workers[0].realm==='Overworld'&&!isChild(S.workers[0])
}
function firstSettlerReady(){return S.r.food>=4&&!activeHostiles('Overworld')}
function immigrationStatus(){
 if(S.workers.length>=populationCap())return 'Population limit reached · complete chapter objectives';
 let free=vacantHouses('Overworld'),waiting=adults().filter(w=>w.realm==='Overworld'&&w.waitingHome).length;
 if(waiting)return 'Grown children waiting for housing: '+waiting;
 if(S.incoming)return S.incoming.replaces!=null?'Replacement settler walking to town':'New settler walking to town';
 let replacement=replacementPlans(free)[0];
 if(replacement){
  let hours=Math.ceil((replacement.q.due-calendarNow())*24);
  return hours>0?'Replacement settler expected in '+hours+' in-game hours.':'Replacement settler · waiting for a safe route into town';
 }
 if(!free.length)return 'Build a vacant cottage to attract a settler';
 if(firstTutorialSettler())return !firstSettlerReady()?(activeHostiles('Overworld')?'First settler · waiting until the village is safe':'First settler · stock at least 4 food'):'Vacant home · first settler expected shortly';
 return S.arrivalDue==null?'Vacant home · settler expected within 2 days':'Next settler in '+Math.max(0,Math.ceil((S.arrivalDue-calendarNow())*24))+' in-game hours'
}
function homeApproaches(b){let q=specs[b.type].size/2+.75;return [buildingEntrance(b,.75),...[[-q,0],[q,0],[0,-q],[0,q]].map(([x,z])=>({x:b.x+x,z:b.z+z}))].filter(p=>walkable(p.x,p.z))}
function replacementCamp(){
 let c=townPosition();
 return {id:null,goals:[[2,0],[-2,0],[0,2],[0,-2],[3,3],[-3,3],[3,-3],[-3,-3]].map(([x,z])=>({x:c.x+x,z:c.z+z})).filter(p=>walkable(p.x,p.z)&&own(p.x,p.z))}
}
function immigrationApproaches(b){return b.goals||homeApproaches(b)}
// One in-world notice per arrival; the People marker, not the banner, survives a reload.
const ARRIVAL_NOTICE_MS=12000;
let arrivalNoticeWorld=null,arrivalNoticeIds=[],arrivalNoticeTimer=0,arrivalNoticeStarted=null,arrivalNoticeRemaining=0;
function mayorRunsTownReview(){return R()==='Overworld'&&!!globalCivic()&&!!electedMayor()&&(mayorTestMode()||kingdomState().rank>=1)}
function mayorHandlesResidentRoles(){return mayorRunsTownReview()&&governance().policies.roles===true}
function pauseArrivalNotice(){
 if(arrivalNoticeStarted!==null)arrivalNoticeRemaining=Math.max(0,arrivalNoticeRemaining-(performance.now()-arrivalNoticeStarted));
 arrivalNoticeStarted=null;clearTimeout(arrivalNoticeTimer);arrivalNoticeTimer=0;
}
function noteNewResident(w){
 if(w.hp<=0||!unassignedAdult(w)||w.newResidentNeedsRole===true||mayorHandlesResidentRoles())return false;
 w.newResidentNeedsRole=true;
 if(arrivalNoticeWorld!==S){arrivalNoticeIds=[];arrivalNoticeWorld=S}
 arrivalNoticeIds.push(w.id);
 pauseArrivalNotice();arrivalNoticeRemaining=ARRIVAL_NOTICE_MS;
 renderArrivalNotice();return true
}
function expireArrivalNotice(){
 arrivalNoticeTimer=0;arrivalNoticeStarted=null;
 if($('arrivalJobNotice')?.contains(document.activeElement)){arrivalNoticeRemaining=2000;renderArrivalNotice();return}
 arrivalNoticeRemaining=0;arrivalNoticeIds=[];renderArrivalNotice()
}
function renderArrivalNotice(){
 const box=$('arrivalJobNotice'),badge=$('newResidentBadge'),people=badge?.parentElement;if(!box||!badge||!people)return;
 if(arrivalNoticeWorld!==S){pauseArrivalNotice();arrivalNoticeIds=[];arrivalNoticeRemaining=0;arrivalNoticeWorld=S}
 for(const w of S.workers){if(w.newResidentNeedsRole===true&&(!unassignedAdult(w)||w.hp<=0))delete w.newResidentNeedsRole}
 let waiting=workers().filter(w=>w.newResidentNeedsRole===true&&w.hp>0&&unassignedAdult(w));
 if(waiting.length&&mayorHandlesResidentRoles())waiting=[];
 badge.hidden=!waiting.length;
 if(waiting.length){const label=waiting.length===1?waiting[0].name+' needs a role':waiting.length+' new residents need a role';if(people.getAttribute('aria-description')!==label){people.setAttribute('aria-description',label);people.title=label}}
 else{people.removeAttribute('aria-description');people.removeAttribute('title')}
 const current=waiting.filter(w=>arrivalNoticeIds.includes(w.id)),panel=document.body.dataset.hudPanel;
 // HUD panels and hidden tabs pause the visible-time budget instead of swallowing the announcement.
 const shown=current.length>0&&!document.hidden&&(!panel||panel==='none')&&!document.body.classList.contains('touch-placing')&&!$('modal').classList.contains('show');
 box.hidden=!shown;
 if(!shown){pauseArrivalNotice();return}
 const msg=$('arrivalJobMessage'),w=current[current.length-1],text=current.length===1?w.name+(w.homeId==null?' joined the village and needs a role.':' moved in and needs a role.'):current.length+' new residents need a role.';
 if(msg.textContent!==text)msg.textContent=text;
 const assign=$('assignArrivalJob');assign.textContent=current.length===1?'Assign role':'View unassigned';
 assign.onclick=()=>{window.dismissArrivalJob();if(current.length===1)window.openWorkerProfession(w.id);else{workforceFilter='Idle';window.gameHUD?.open('people');renderUI()}};
 if(!arrivalNoticeTimer){arrivalNoticeStarted=performance.now();arrivalNoticeTimer=setTimeout(expireArrivalNotice,arrivalNoticeRemaining)}
}
document.addEventListener('visibilitychange',renderArrivalNotice);
window.dismissArrivalJob=()=>{pauseArrivalNotice();arrivalNoticeRemaining=0;arrivalNoticeIds=[];renderArrivalNotice()};
function finishImmigration(w,b,record){
 const first=!record&&firstTutorialSettler();
 delete w.destination;delete w.kind;delete w.arrivalGoal;delete w.replaces;
 w.joinedOn=calendarNow();w.homeId=b.id;S.workers.push(w);S.incoming=null;S.arrivalDue=null;
 if(record){
  S.replacementQueue=replacementQueue().filter(q=>q!==record);
  let role=roles.includes(record.role)&&record.role!=='Mayor'?record.role:'Idle';
  let restored=role!=='Idle'&&setRole(w,role);
  if(restored)w.playerProfession=true;
  log(w.name+(b.id==null?' arrived and will camp until housing opens.':' arrived and moved into a vacant cottage.')+(restored?' The '+role.toLowerCase()+' position is filled again.':role!=='Idle'?' The previous job is no longer available.':''));
  noteNewResident(w);
  saveGame(true);
 }else {log(w.name+' arrived and moved into a vacant cottage.');if(first)chapterIndex();if(noteNewResident(w)||first)saveGame(true)}
 uiDirty=true
}
function immigrationTick(dt){
 if(R()!=='Overworld')return;
 let free=vacantHouses('Overworld'),priority=adults().some(w=>w.realm==='Overworld'&&w.waitingHome);
 if(S.workers.length>=populationCap()){if(S.incoming)clearWorkerRoute(S.incoming);S.incoming=null;S.arrivalDue=null;return}
 let plans=replacementPlans(priority?[]:free),openForOrdinaryArrival=!priority&&S.workers.length+plans.length<populationCap();
 let usable=openForOrdinaryArrival?free.filter(b=>!plans.some(p=>p.b===b)):[],now=calendarNow();
 let replacementDestinations=plan=>[...(plan.b?[plan.b]:[]),replacementCamp()];
 if(S.incoming){
  let w=S.incoming,plan=plans.find(p=>p.q.id===w.replaces);
  let destinations=plan?.q.due<=now?replacementDestinations(plan):w.replaces==null?usable:[];
  let b=destinations.find(b=>b.id===w.destination)||destinations[0];
  if(!b){clearWorkerRoute(w);S.incoming=null;return}
  if(w.destination!==b.id||!w.arrivalGoal||!walkable(w.arrivalGoal.x,w.arrivalGoal.z)){
   w.destination=b.id;clearWorkerRoute(w);w.arrivalGoal=immigrationApproaches(b).find(p=>landPath(w,p)!==null);
  }
  let goal=w.arrivalGoal;
  if(!goal){clearWorkerRoute(w);S.incoming=null;S.arrivalRetry=S.elapsed+5;return}
  if(walk(w,goal,dt)&&dist2(w,goal)<.65)finishImmigration(w,b,plan?.q);
  else if(w.route===null&&w.routeKey){clearWorkerRoute(w);S.incoming=null;S.arrivalRetry=S.elapsed+5}
  return
 }
 if(S.elapsed<(S.arrivalRetry||0))return;
 let plan=plans.find(p=>p.q.due<=now);
 if(!plan){
  if(!usable.length){S.arrivalDue=null;return}
  const first=firstTutorialSettler();
  if(first&&!firstSettlerReady())return;
  if(S.arrivalDue==null){S.arrivalDue=now+(first?FIRST_SETTLER_WAIT:.35+Math.random()*.65);if(first)saveGame(true);return}
  if(first&&S.arrivalDue>now+FIRST_SETTLER_WAIT+1e-9){S.arrivalDue=now+FIRST_SETTLER_WAIT;saveGame(true)}
  if(now<S.arrivalDue)return
 }
 let destinations=plan?replacementDestinations(plan):usable;
 for(let b of destinations){
  for(let goal of immigrationApproaches(b)){
   let entries=[];
   for(let x=MIN+2;x<MAX-1;x+=2)for(let z=MIN+2;z<MAX-1;z+=2){
    if(wet(x,z)||!walkable(x,z))continue;
    let d=dist2({x,z},goal);
    if(d>=5&&d<=32)entries.push({x,z,owned:own(x,z)})
   }
   entries.sort((a,b)=>Number(a.owned)-Number(b.owned)||dist2(a,goal)-dist2(b,goal));
   for(let entry of entries.slice(0,36)){
    let w=newWorker(nextPersonId()-1,'Overworld');
    Object.assign(w,{x:entry.x,z:entry.z,kind:'immigrant',destination:b.id,arrivalGoal:goal});
    if(plan){
     w.replaces=plan.q.id;
     if(w.name===plan.q.name){let pool=w.gender==='female'?femaleNames:maleNames;w.name=pool[(pool.indexOf(w.name)+1)%pool.length]}
    }
    if(landPath(w,goal)!==null){S.incoming=w;log(plan?'A replacement settler is approaching the village.':'A traveller is approaching the village.');if(!plan&&firstTutorialSettler())saveGame(true);return}
    clearWorkerRoute(w)
   }
  }
 }
 S.arrivalRetry=S.elapsed+5
}
function populationTick(dt){if(populationTick.state!==S||S.elapsed>=(populationTick.next||0)){populationTick.state=S;populationTick.next=S.elapsed+1;familyTick()}immigrationTick(dt)}
function housingOccupancy(home){
 const people=residents(home),lv=levelOf(home),adultBeds=lv>=2?2:1,childBeds=lv>=3?2:0;
 const children=people.filter(isChild).length,adults=people.length-children;
 const status=!people.length?'Vacant':adults>=adultBeds&&children>=childBeds?'Full':'Partly occupied';
 return {people,status,beds:adultBeds+childBeds,adultBeds,childBeds};
}
function housingRoster(people){
 return people.map(w=>escapeText(w.name)+(isChild(w)?' (child)':w.waitingHome?' (waiting for home)':'')).join(', ');
}
function houseOccupancyMarkup(home){
 const {people,status,beds,adultBeds,childBeds}=housingOccupancy(home);
 return '<div class="upgrade-box housing-occupancy"><h3>Household</h3><p><b>'+status+'</b> · '+people.length+' / '+beds+' beds occupied</p>'+
 (people.length?'<p class="housing-residents">'+housingRoster(people)+'</p>':'')+
 '<p class="muted">'+adultBeds+(adultBeds===1?' adult bed':' adult beds')+(childBeds?' · '+childBeds+' child beds':'')+'</p></div>';
}
function housingSummary(homes){
 const counts={'Vacant':0,'Partly occupied':0,'Full':0};
 for(const home of homes)counts[housingOccupancy(home).status]++;
 return '<div class="game-metrics housing-summary" aria-label="'+escapeText(R())+' housing">'+Object.entries(counts).map(([status,n])=>'<div><small>'+status+'</small><b>'+n+'</b></div>').join('')+'</div>';
}
window.openFamilies=()=>{
 syncHousing();
 const homes=familyHouses(),present=workers(),children=present.filter(isChild).length,rows=homes.map(home=>{
  const {people,status,beds}=housingOccupancy(home);
  return '<div class="family-row"><b>Cottage '+home.id+'</b><span><b>'+status+'</b> · '+people.length+' / '+beds+' beds occupied'+(people.length?'<br>'+housingRoster(people):'')+'</span></div>';
 }).join('');
 modal('<div class="eyebrow">Population & housing · '+escapeText(R())+'</div><h1>Village households</h1>'+housingSummary(homes)+
 '<p class="muted">'+(present.length-children)+' adults · '+children+' children here</p><p class="goal-tip">'+immigrationStatus()+'</p>'+(rows||'<p>No completed cottages in this realm yet.</p>')+
 '<p>Level 1 houses one adult; level 2 supports a couple; level 3 supports two children as well. Children grow up after five game days and get priority for vacant homes. Town Hall upgrades increase the population cap.</p>'+startFamilyLink()+'<button onclick="closeModal()">Close</button>');
};
function familyInfo(w){let p=S.workers.find(p=>p.id===w.partnerId),b=houseFor(w),kids=S.workers.filter(c=>w.children.includes(c.id));return '<div class="family-info"><p>'+ (isChild(w)?'Child · grows up in '+Math.max(0,Math.ceil(CHILD_DAYS-(calendarNow()-w.bornOn)))+' days':'Adult'+(w.waitingHome?' · waiting for own home':''))+'</p><p>Home: '+(b?'Cottage '+b.id:'Camp')+'</p>'+(p?'<p>Partner: '+escapeText(p.name)+'</p>':'')+(kids.length?'<p>Children: '+kids.map(c=>escapeText(c.name)).join(', ')+'</p>':'')+(w.parents.length?'<p>Parents: '+w.parents.map(id=>escapeText(S.workers.find(p=>p.id===id)?.name||'Unknown')).join(', ')+'</p>':'')+'</div>'}
function activeHostiles(realm=R()){return S.events.some(e=>e.realm===realm&&e.hp>0)}
function sleepDoorApproaches(home){
 const a=(home.rotation||0)*Math.PI/2,sin=Math.sin(a),cos=Math.cos(a);
 const entry=buildingEntrance(home,.72);
 return [0,-.39,.39,-.65,.65].flatMap(offset=>{
  const p={x:entry.x+cos*offset,z:entry.z-sin*offset};
  return walkable(p.x,p.z)&&segmentClear(p.x,p.z,p.x-sin*.30,p.z-cos*.30)?[{p,home:true}]:[]
 });
}
function sleepTick(w,dt){
 const emergency=w.role==='Firefighter'&&buildings().some(b=>b.fire>0&&b.hp>0),hostile=activeHostiles(w.realm);
 if(!nightHours()||emergency||(['Guard','Archer'].includes(w.role)&&hostile)){
  if(w.sleepState){delete w.sleepState;delete w.sleepHome;delete w.sleepSince;delete w.sleepFallback;delete w.sleepRouteStatus;delete w.sleepJourney;w.dropAttempted=false;delete w.deliveryWatch;clearWorkerRoute(w);uiDirty=true}
  return false
 }
 const b=bedroom(w);if(w.sleepState==='indoors'&&b?.id===w.sleepHome)return true;
 if(w.sleepState==='camp'&&(!b||w.sleepFallback))return true;
 if(w.sleepState!=='going'||w.sleepHome!==(b?.id??null)){
  clearLeisure(w);w.sleepState='going';w.sleepHome=b?.id??null;w.sleepSince=S.elapsed;delete w.sleepJourney;
  w.dropAttempted=false;delete w.deliveryWatch;uiDirty=true
 }
 let journey=w.sleepJourney;
 if(journey&&(journey.rev!==navRevision||!walkable(journey.p.x,journey.p.z)||S.elapsed-journey.movedAt>12)){
  delete w.sleepJourney;journey=null;clearWorkerRoute(w)
 }
 if(!journey){
  const camp=townLocal(-1+(w.id%3)*.8,(S.townPosition&&R()==='Overworld'?2.4:1.7)+Math.floor(w.id%6/3)*.65);
  const options=[...(b?sleepDoorApproaches(b):[]),{p:camp,home:false}];
  for(const q of options){
   const check=checkedSettlementArrival(w,q.p);
   if(check.state==='checking'){w.sleepRouteStatus=hostile?'Checking route to shelter':'Checking route to bed';return true}
   if(check.state==='ready'){journey=w.sleepJourney={...q,full:check.full,rev:navRevision,movedAt:S.elapsed,x:w.x,z:w.z};break}
  }
  if(!journey){w.sleepRouteStatus=hostile?'Shelter route blocked · clear a path':'Bed and camp routes blocked · clear a path';return true}
 }
 w.sleepRouteStatus=hostile?'Seeking shelter · hostile threat':journey.home?'Heading to bed':b?'Home route blocked · heading to camp':'Heading to camp';
 if(walk(w,journey.p,dt,true,journey.full)){
  w.sleepState=journey.home?'indoors':'camp';w.sleepFallback=!!b&&!journey.home;
  delete w.sleepJourney;delete w.sleepRouteStatus;clearWorkerRoute(w);uiDirty=true
 }else if(dist2(w,journey)>.20){journey.x=w.x;journey.z=w.z;journey.movedAt=S.elapsed}
 return true
}
// Plot outlines are drawn around whole cells, whose centers are integer grid
// coordinates. The same half-cell edge is used for exact resource overlap.
const plotMinEdge=i=>i*16-8.5;
function resourceHighlightBounds(n){
 const tree=n.type==='wood',stage=tree?growStage(n):3;
 if(!stage||!tree&&S.depleted[n.id])return null;
 const radius=tree?(stage===1?.32:stage===2?.72:1.16):.76;
 const height=tree?(stage===1?1.1:stage===2?2.6:4.7):1.25,y=ground(n.x,n.z)-.025;
 return {lo:[n.x-radius,y,n.z-radius],hi:[n.x+radius,y+height,n.z+radius]}
}
function highlightOverlapsOwned(bounds){
 if(!bounds)return false;
 const {lo,hi}=bounds;
 for(let x=Math.floor((lo[0]+8.5)/16);x<=Math.floor((hi[0]+8.5)/16);x++)
  for(let z=Math.floor((lo[2]+8.5)/16);z<=Math.floor((hi[2]+8.5)/16);z++){
   const left=plotMinEdge(x),top=plotMinEdge(z);
   if(Math.min(hi[0],left+16)-Math.max(lo[0],left)>1e-8&&Math.min(hi[2],top+16)-Math.max(lo[2],top)>1e-8&&S.owned[R()].includes(x+','+z))return true
  }
 return false
}
function resourceOverlapsOwned(n){return own(n.x,n.z)||highlightOverlapsOwned(resourceHighlightBounds(n))}
const HARVEST_NAMES={wood:'Tree',stone:'Stone deposit',food:'Berry bush',ore:'Ore deposit',quartz:'Quartz deposit',gems:'Gem deposit',redstone:'Redstone ore'};
const HARVEST_ROLES={wood:'Woodcutter',food:'Forager'};
const MANUAL_WILDERNESS=new Set(['wood','stone','food']);
function manualHarvestTerritory(n){
 if(resourceOverlapsOwned(n))return true;
 return MANUAL_WILDERNESS.has(n.type)&&inside(n.x,n.z)&&S.owned[R()].some(k=>{
  const [x,z]=tilecenter(k);return withinWildHarvestEdge(n,{x,z})
 })
}
let manualHarvestScan=null,manualHarvestTimer=null;
const HARVEST_MESSAGES={busy:'No civilian free · wait for a delivery or free an adult',checking:'Checking which villagers can reach this resource…',water:'Build a bridge to reach this resource.',blocked:'No safe route from an available villager · clear access and try again.'};
function directManualPath(from,to){
 if(dist2(from,to)>7||!walkable(from.x,from.z)||!walkable(to.x,to.z)||
    pathWorkCrosses(navData(),from,to)||!routeConnectorClear(from.x,from.z,to.x,to.z))return false;
 let last={x:Math.round(from.x),z:Math.round(from.z)},n=Math.max(1,Math.ceil(dist2(from,to)*5));
 for(let i=1;i<=n;i++){
  const x=Math.round(from.x+(to.x-from.x)*i/n),z=Math.round(from.z+(to.z-from.z)*i/n);
  if(Math.abs(ground(x,z)-ground(last.x,last.z))>1.05&&!bridgeAt(x,z)&&!bridgeAt(last.x,last.z))return false;
  last={x,z}
 }
 return true
}
function manualWaterSeparates(n,available){
 if(R()!=='Overworld'||harbors().length>=2)return false;
 const south=p=>p.z>river(p.x);
 // The main river spans the world from edge to edge. Only claim that a
 // bridge is needed when everyone is on its other dry bank and no deck exists
 // on that river. Other obstructions (including unfinished crossings) can use
 // the generic access text if a deck or possible boat link already exists.
 return available.every(w=>!wet(Math.round(w.x),Math.round(w.z))&&south(w)!==south(n))&&
  !S.roads.some(r=>r.realm==='Overworld'&&r.type==='bridge'&&Math.abs(r.z-river(r.x))<riverHalfWidth(r.x))
}
function harvestAccessMessage(n,status){return status==='water'&&n.type==='wood'?'Build a bridge to reach this tree.':HARVEST_MESSAGES[status]}
function scheduleManualHarvestInspector(n){
 if(manualHarvestTimer!==null||selected?.kind!=='resource'||selected.id!==n.id)return;
 const state=S,realm=R();
 manualHarvestTimer=setTimeout(()=>{
  manualHarvestTimer=null;
  if(S===state&&R()===realm&&selected?.kind==='resource'&&selected.id===n.id&&$('right').classList.contains('show'))renderSelection()
 },160)
}
function manualHarvestAccess(n){
 const role=HARVEST_ROLES[n.type]||'Miner',available=harvestCivilians().sort((a,b)=>Number(b.role===role)-Number(a.role===role)||dist2(n,a)-dist2(n,b));
 if(!available.length)return {status:'busy'};
 if(manualWaterSeparates(n,available))return {status:'water'};
 let scan=manualHarvestScan;
 const fresh=scan?.state===S&&scan.rev===navRevision&&scan.realm===R()&&scan.id===n.id;
 const belongs=scan?.from.length===available.length&&available.every(w=>scan.from.some(f=>f.w===w&&
  dist2(w,f)<=.8&&(dist2(w,f)<.045||directManualPath(w,f))));
 if(!fresh||!belongs){
  const from=available.map(w=>({w,x:w.x,z:w.z})),checks=[];
  const points=gatheringApproaches(n,n);
  for(const f of from)for(const p of points.slice().sort((a,b)=>dist2(f,a)-dist2(f,b))){
   if(directManualPath(f,p))return {status:'ready',w:f.w,p,route:[p],from:f};
   checks.push({from:f,p,legs:[[f,p]]})
  }
  if(R()==='Overworld'){
   const docks=harbors();
   if(docks.length>1)for(const f of from)for(const a of docks){const A=harborAccess(a);if(!A)continue;
    for(const b of docks){if(a===b)continue;const B=harborAccess(b),water=B&&harborWaterRoute(a,b);if(!water)continue;
     for(const p of points){if(dist2(f,A.land)+dist2(p,B.land)>=dist2(f,p)*2+10)continue;
      checks.push({from:f,p,board:{...A.land,board:water},legs:[[f,A.land],[B.land,p]]})
     }
    }
   }
  }
  scan=manualHarvestScan={state:S,rev:navRevision,realm:R(),id:n.id,from,checks,index:0,pending:[]}
 }
 if(scan.ready)return scan.ready;
 const ready=(q,legResults)=>{
  const f=q.from,route=q.board?[...legResults[0],q.board,...legResults[1]]:legResults[0];
  return scan.ready={status:'ready',w:f.w,p:q.p,route,from:f}
 };
 // Bound concurrent probes; an open inspector never monopolizes the shared path worker.
 for(let i=scan.pending.length-1;i>=0;i--){
  const {q,tickets}=scan.pending[i];
  if(tickets.some(t=>!t?.done))continue;
  scan.pending.splice(i,1);
  if(tickets.every((t,j)=>t.result?.final&&usefulGatherRoute(t,q.legs[j][1],q.legs[j][0])))return ready(q,tickets.map(t=>t.result.route));
 }
 while(scan.index<scan.checks.length&&scan.pending.length<4){
  const q=scan.checks[scan.index],tickets=q.legs.map(([from,to])=>requestLandRoute(from,to,true));
  if(tickets.some(t=>!t)){break}
  scan.index++;scan.pending.push({q,tickets})
 }
 if(!scan.pending.length&&scan.index>=scan.checks.length)return {status:'blocked'};
 scheduleManualHarvestInspector(n);
 return {status:'checking'}
}
function harvestCivilians(){
 return localAdults().filter(w=>!w.regionalDuty&&!w.clearOrder&&!w.boatTrip&&!w.ferryOrder&&!w.carry&&!w.manualOrder&&!w.storageSale&&w.hp>0&&!w.insideMineId&&!w.mineEntry&&!w.insideMayorHall&&!w.herd&&!w.station&&!w.autoBuild&&!['Guard','Archer','Builder','Mayor'].includes(w.role))
}
function harvestRestriction(n){
 if(!n||!Object.hasOwn(HARVEST_NAMES,n.type))return 'Resource cannot be harvested here.';
 if(S.cleared?.[n.id])return 'Permanently cleared';
 if(S.depleted[n.id])return 'Regrowing';
 if(resourceHidden(n))return 'Permanently cleared';
 if(!manualHarvestTerritory(n))return MANUAL_WILDERNESS.has(n.type)?'Outside gathering range · up to 10 blocks from claimed land':n.type==='food'?'Unclaimed land · claim this plot to harvest':'Unclaimed land · claim this plot to mine';
 if(blocked(n.x,n.z))return 'Blocked by a structure';
 if(S.roads.some(r=>r.realm===R()&&dist2(n,r)<1))return 'Blocked by a road';
 const limit=storageGatherFailure(gatheringOutput(n));if(limit)return limit;
 if(!gatheringApproaches(n,n).length)return 'No clear space beside this resource';
 return ''
}
function renderHarvestResource(n){
 if(!n)return 'Resource unavailable';
 const restriction=harvestRestriction(n),name=HARVEST_NAMES[n.type]||'Resource',assigned=workers().find(w=>w.manualOrder?.id===n.id||w.clearOrder?.targetId===n.id);
 const access=!restriction&&!assigned?manualHarvestAccess(n):null;
 const claimable=(restriction.startsWith('Unclaimed land')||restriction.startsWith('Outside gathering range'))&&validPlot(tile(n.x,n.z))&&adjacent(tile(n.x,n.z));
 const action=n.type==='wood'?'Cut down tree':n.type==='food'?'Harvest berries':'Mine deposit';
 let details=assigned?'<p class="good">Villager assigned: '+escapeText(assigned.name)+' · '+escapeText(workerStatus(assigned))+'</p>':
  restriction?'<p>'+escapeText(restriction)+'</p>'+(claimable?'<button onclick="showHarvestPlot('+n.x+','+n.z+')">View territory</button>':''):
  '<p role="status">'+escapeText(access.status==='ready'?'Available to harvest · '+access.w.name+' can reach it':harvestAccessMessage(n,access.status))+'</p>'+
  '<button class="gold" '+(access.status!=='ready'?'disabled ':'')+`onclick="harvestOrder('${n.id}')">${action}</button>`+
  '<p class="muted">'+(own(n.x,n.z)?'Cleared permanently on owned land.':resourceOverlapsOwned(n)?'Border cleanup · the highlighted footprint overlaps claimed land. No new territory is claimed.':'Within gathering range · no land is claimed. Wilderness resources regrow.')+'</p>';
 return '<div class="inspect-kicker">RESOURCE</div><b>'+escapeText(name)+'</b><p>X '+n.x+' · Z '+n.z+'</p>'+details
}
window.showHarvestPlot=(x,z)=>{
 const k=tile(x,z);if(!validPlot(k)||!adjacent(k)||own(x,z))return;
 toggleExpansion(true);selected={kind:'territory',key:k};revealInspector();renderUI()
};
function harvestOrder(id){
 let n=makeNodes(R()).find(n=>n.id===id),restriction=harvestRestriction(n);
 if(restriction)return toast(restriction);
 if(workers().some(w=>w.manualOrder?.id===id||w.clearOrder?.targetId===id))return toast('Already assigned.');
 const access=manualHarvestAccess(n);
 if(access.status!=='ready'){toast(harvestAccessMessage(n,access.status));return false}
 const role=HARVEST_ROLES[n.type]||'Miner',{w,p,from}=access,previous=w.role;
 if(!setRole(w,role,true)){toast('That villager is not free.');return false}
 clearWorkerRoute(w);
 w.manualOrder={id,previous};w.target={...n,approach:p};
 w.route=(dist2(w,from)>.045?[{x:from.x,z:from.z},...access.route]:access.route).map(q=>({...q}));
 w.routeKey=routeKeyFor(p);w.routePartial=false;
 w.waitReason='Walking to '+(role==='Woodcutter'?'tree':role==='Forager'?'berry bush':'mineral deposit');
 const message=w.name+' assigned to '+(role==='Woodcutter'?'cut this tree':role==='Forager'?'harvest this bush':'mine this deposit')+'.';
 log(message);toast(message);saveGame(true);renderUI();return true
}
window.harvestOrder=harvestOrder;
function finishManual(w){if(!w.manualOrder)return;delete w.manualBlockedSince;let previous=w.manualOrder.previous;if(!resumeFoodReliefAfterOrder(w)&&!setRole(w,previous||'Idle'))setRole(w,'Idle',true)}
// Keep idle villagers moving, and avoid selecting the same unreachable job indefinitely.
function clearWorkerRoute(w){walkRequests.delete(w);autoFerries.delete(w);w.route=null;w.routeKey=null;w.routeRetry=0;w.routePartial=false}
function exactRoute(w,p){if(!walkable(p.x,p.z))return null;let route=pathfind(w,p);if(route===null)return null;let end=route.at(-1)||w;return dist2(end,p)<.22?route:null}
function accessibleApproaches(w,b){let q=specs[b.type].size/2+.68,points=[];for(let d of [[0,1],[1,0],[0,-1],[-1,0]])for(let k of [0,-.65,.65,-1.3,1.3]){let p={x:b.x+d[0]*q+d[1]*k,z:b.z+d[1]*q+d[0]*k};if(own(Math.round(p.x),Math.round(p.z))&&walkable(p.x,p.z))points.push(p)}return points.sort((a,b)=>dist2(w,a)-dist2(w,b))}
function clearLeisure(w){delete w.leisureSite;delete w.leisureUntil;delete w.resting;delete w.idleGoal;delete w.idleProgress;clearWorkerRoute(w)}
function chooseLeisure(w,home){let sites=buildings().filter(b=>complete(b)&&['park','bench','fountain'].includes(b.type)&&(!isChild(w)||b.type!=='bench')&&(!home||dist2(home,b)<12)&&!workers().some(v=>v!==w&&v.leisureSite===b.id&&b.type==='bench'));for(let b of sites.sort((a,b)=>dist2(w,a)-dist2(w,b)).slice(0,5)){for(let p of accessibleApproaches(w,b)){let route=exactRoute(w,p);if(route!==null){w.leisureSite=b.id;return {p,route}}}}return null}
function idleWander(w,dt,reason='Available',home=null){
 if(w.leisureSite&&!buildings().some(b=>b.id===w.leisureSite&&complete(b))){clearLeisure(w)}
 if(w.leisureUntil>S.elapsed){w.waitReason=w.resting?'Resting by a bench':isChild(w)?'Playing at the park':'Enjoying the village';return}
 if(w.leisureUntil){clearLeisure(w);w.idleUntil=S.elapsed+1}
 w.waitReason=reason;
 if(w.idleGoal){let p=w.idleGoal,oldX=w.x,oldZ=w.z,arrived=walk(w,p,dt*.7);if(Math.hypot(w.x-oldX,w.z-oldZ)>.002)w.idleProgress=S.elapsed;w.idleProgress??=S.elapsed;
  if((arrived&&dist2(w,p)<.35)||dist2(w,p)<.20){let b=buildings().find(b=>b.id===w.leisureSite&&complete(b));w.idleGoal=null;clearWorkerRoute(w);if(b){w.leisureUntil=S.elapsed+4+Math.random()*5;w.resting=b.type==='bench';w.angle=Math.atan2(b.x-w.x,b.z-w.z)}else w.idleUntil=S.elapsed+1.5+Math.random()*3;return}
  if(w.route===null||arrived||S.elapsed-w.idleProgress>8){clearLeisure(w);w.idleUntil=S.elapsed+2}return}
 if(S.elapsed<(w.idleUntil||0))return;
 let visit=Math.random()<.5?chooseLeisure(w,home):null;if(visit){w.idleGoal=visit.p;w.idleProgress=S.elapsed;clearWorkerRoute(w);return}
 let center=home||w,choices=[];for(let i=0;i<24;i++){let a=Math.random()*Math.PI*2,r=home?specs[home.type].size/2+1.2+Math.random()*3:1.5+Math.random()*3;choices.push({x:Math.round(center.x+Math.sin(a)*r),z:Math.round(center.z+Math.cos(a)*r)})}
 for(let p of choices){if(!own(p.x,p.z)||dist2(w,p)<1||!walkable(p.x,p.z))continue;let route=exactRoute(w,p);if(route===null||!route.length)continue;w.idleGoal=p;w.idleProgress=S.elapsed;clearWorkerRoute(w);return}
 w.idleUntil=S.elapsed+3
}

function gatheringLine(from,n){
 if(n.building||n.type==='animals')return true;
 const steps=Math.max(1,Math.ceil(dist2(from,n)*8));
 for(let i=0;i<=steps;i++){
  const f=i/steps,x=from.x+(n.x-from.x)*f,z=from.z+(n.z-from.z)*f;
  if(blocked(x,z)||wet(Math.round(x),Math.round(z))&&!bridgeAt(Math.round(x),Math.round(z)))return false
 }
 return true
}
function gatheringApproaches(w,n){
 if(n.building)return walkable(n.x,n.z)?[{x:n.x,z:n.z}]:[];
 let points=[],radius=n.type==='wood'?.72:n.type==='food'?.78:.98;
 for(let r of [radius,radius+.22])for(let i=0;i<8;i++){let a=i*Math.PI/4,p={x:n.x+Math.cos(a)*r,z:n.z+Math.sin(a)*r};if(walkable(p.x,p.z)&&Math.abs(ground(p.x,p.z)-ground(n.x,n.z))<=1.05&&gatheringLine(p,n))points.push(p)}
 return points.sort((a,b)=>dist2(w,a)-dist2(w,b));
}
function gatherKey(n,p){return n.id+'|'+Math.round(p.x*20)+','+Math.round(p.z*20)}
function resetGatherRoute(w,reason,avoid=true){
 let t=w.target,p=t?.approach;if(avoid&&t&&p){w.jobFailures??={};w.jobFailures[gatherKey(t,p)]=S.elapsed+(w.manualOrder?120:20)}
 if(w.jobFailures)for(const [k,until] of Object.entries(w.jobFailures))if(until<=S.elapsed)delete w.jobFailures[k];
 w.target=null;w.timer=0;w.phase=w.carry?'return':'seek';w.jobRetryAt=S.elapsed+.5;delete w.gatherWatch;clearWorkerRoute(w);w.waitReason=reason;uiDirty=true;
}
const gatheringScans=new WeakMap();
const WILD_ROLES=['Woodcutter','Miner','Forager'];
// Ordinary wild jobs must establish a path before committing. Keep each
// scan cursor across routine road completions so the nearest blocked tree
// cannot win every update. Manual and ferry journeys keep their old rules.
function routedWildJob(w,role=w.role){
 return WILD_ROLES.includes(role)&&!w.manualOrder&&!(role==='Miner'&&backupSite(w,role))&&!(R()==='Overworld'&&harbors().length>=2)
}
function gatheringCandidates(w,role,storageState=null){
 const type={Woodcutter:'wood',Miner:'stone',Forager:'food',Herder:'animals',Farmer:'food'}[role];
 if(!type)return [];
 const range=!w.manualOrder&&WILD_ROLES.includes(role)?wildHarvestRange(w):null;
 let choices=makeNodes(R()).filter(n=>(!w.manualOrder||n.id===w.manualOrder.id)&&validNode(n,!!w.manualOrder,range)&&(n.type===type||(role==='Miner'&&['ore','quartz','gems','redstone'].includes(n.type))));
 if(role==='Woodcutter')choices.push(...buildings().filter(b=>b.type==='treefarm'&&complete(b)&&S.elapsed>=(b.timberReady??0)).map(b=>({x:b.x,z:b.z+specs[b.type].size/2+.6,type:'wood',id:'b'+b.id,building:'treefarm'})));
 if(role==='Farmer')choices=[assignedWorkplace(w)].filter(Boolean).map(b=>({...buildingEntrance(b,.7),type:'food',id:'b'+b.id,building:b.type}));
 if(role==='Miner'&&!w.manualOrder&&w.role==='Miner'&&assignedWorkplace(w))choices=[assignedWorkplace(w)].map(b=>({...buildingEntrance(b,.7),type:R()==='Nether'?'quartz':R()==='End'?'gems':'stone',id:'b'+b.id,building:'mine'}));
 if(role==='Herder')choices=choices.map(n=>{let a=animalStates.get(n.id);return a?{...n,x:a.x,z:a.z}:n});
 if(!w.manualOrder){
  const orders=new Set(),occupied=new Set(),wild=WILD_ROLES.includes(role);
  for(const other of workers()){
   if(other===w)continue;
   if(other.manualOrder)orders.add(other.manualOrder.id);
   if(other.clearOrder?.targetId!=null)orders.add(other.clearOrder.targetId);
   if(wild&&other.hp>0&&!other.sleepState&&!other.regionalDuty&&other.phase!=='return'&&
      WILD_ROLES.includes(other.role)&&other.target?.approach&&
      (w.target?.id!==other.target.id||other.id<w.id))occupied.add(other.target.id);
  }
  // Only natural nodes are reserved for regular gatherers; staffed workplaces
  // keep their own existing slot rules. Tie-break legacy shared targets by ID.
  choices=choices.filter(n=>!orders.has(n.id)&&(n.building||!occupied.has(n.id)));
  const hadChoices=choices.length,base=storageCapacity(),naturalRoom={};
  choices=choices.filter(n=>n.building?storageFits(gatheringOutput(n),{},base):(naturalRoom[n.type]??=storageFits(gatheringOutput(n),{},base)));
  if(storageState&&hadChoices&&!choices.length)storageState.limited=true;
 }
 return choices
}
function usefulGatherRoute(t,p,from){
 if(!t?.result)return false;
 const end=t.result.route.at(-1)||from;
 return t.result.final?dist2(end,p)<.22:dist2(end,from)>.2
}
// Use the resource's own plot, not the edge of its approach or the worker's position.
function localGatheringSource(n){return !!n.building||own(n.x,n.z)}
function probeGatheringJob(w,candidates,role=w.role){
 const local=[],outside=[];
 for(const n of candidates)(localGatheringSource(n)?local:outside).push(n);
 if(local.length){
  const near=probeGatheringTier(w,local,role,'local',!!outside.length);
  if(near.status!=='blocked'||!outside.length)return near;
 }
 return probeGatheringTier(w,outside,role,'outside')
}
function probeGatheringTier(w,candidates,role,tier,holdFallback=false){
 if(!candidates.length)return {status:'empty'};
 let byRole=gatheringScans.get(w);
 if(!byRole){byRole=new Map();gatheringScans.set(w,byRole)}
 const key=role+'|'+tier;
 let scan=byRole.get(key),signature=candidates.map(n=>n.id).join('|');
 const same=scan&&scan.state===S&&scan.realm===R()&&scan.signature===signature&&dist2(w,scan.origin)<=.38;
 if(!same||scan.blocked&&S.elapsed>=scan.retry){
  scan={state:S,realm:R(),signature,origin:{x:w.x,z:w.z},order:candidates.slice().sort((a,b)=>dist2(w,a)-dist2(w,b)).map(n=>({n})),index:0,round:0,pending:[],checked:0,rechecking:!!same};
  byRole.set(key,scan)
 }
 const usable=(n,p)=>walkable(p.x,p.z)&&gatheringLine(p,n)&&(w.jobFailures?.[gatherKey(n,p)]||0)<=S.elapsed;
 if(scan.found?.rev===navRevision&&usable(scan.found.n,scan.found.p))return {status:'ready',target:{...scan.found.n,approach:scan.found.p}};
 if(scan.found){scan.found=null;scan.done=false;scan.round=0;scan.index=0}
 if(scan.blocked)return {status:'blocked'};
 const ready=(n,p)=>{scan.rechecking=false;scan.found={n,p,rev:navRevision};return {status:'ready',target:{...n,approach:p}}};
 for(let i=scan.pending.length-1;i>=0;i--){
  const q=scan.pending[i],t=q.task;
  if(t.nav.revision!==navRevision||!usable(q.n,q.p)){scan.pending.splice(i,1);continue}
  if(!t.done)continue;
  scan.checked++;scan.pending.splice(i,1);
  if(!usefulGatherRoute(t,q.p,q.from))continue;
  if(t.result.final)return ready(q.n,q.p);
  // Verify the far end as well; a first leg alone could end at a river bank.
  const end=t.result.route.at(-1);
  const next=requestLandRoute({...end,id:w.id,kind:w.kind,role},q.p);
  if(next&&q.parts<10)scan.pending.push({...q,task:next,from:end,parts:q.parts+1});
 }
 let budget=6;
 while(!scan.done&&scan.pending.length<4&&budget-->0){
  const e=scan.order[scan.index];
  if(e.rev!==navRevision){e.rev=navRevision;e.points=gatheringApproaches(w,e.n)}
  const p=e.points[scan.round];
  if(p&&usable(e.n,p)){
   const task=requestLandRoute(w.role===role?w:{...w,role,buildSite:null},p);
   if(!task)break;
   if(task.done)scan.checked++;
   if(task.done&&task.result?.final&&usefulGatherRoute(task,p,w))return ready(e.n,p);
   if(!task.done||usefulGatherRoute(task,p,w))scan.pending.push({n:e.n,p,task,from:scan.origin,parts:0})
  }else if(scan.round===0&&!p)scan.checked++;
  if(++scan.index>=scan.order.length){scan.index=0;if(++scan.round>=16)scan.done=true}
 }
 if(scan.done&&!scan.pending.length){
  if(!scan.checked&&!scan.rechecking){scan.done=false;scan.round=0;scan.index=0;return {status:'checking'}}
  scan.blocked=true;scan.retry=S.elapsed+6;return {status:'blocked'}
 }
 return {status:scan.rechecking&&!holdFallback?'blocked':'checking'}
}
function wildJobStatus(w,role){
 if(!routedWildJob(w,role))return null;
 if(w.role===role&&w.target?.approach)return 'ready';
 return probeGatheringJob(w,gatheringCandidates(w,role),role).status
}
function nextGatheringJob(w,candidates){
 if(S.elapsed<(w.jobRetryAt||0))return null;
 if(routedWildJob(w)){
  const access=probeGatheringJob(w,candidates);
  const reason={empty:'No available resources within gathering range',blocked:'No safe route to an in-range resource · check roads or bridges',checking:'Checking routes to nearby resources'}[access.status];
  if(reason){w.waitReason=reason;return null}
  clearLeisure(w);delete w.gatherWatch;w.waitReason=null;
  debugLog('worker','Gathering target selected',{worker:w.id,name:w.name,role:w.role,target:access.target.id,resource:access.target.type,approach:access.target.approach},'gather-target-'+w.id,3);
  return access.target
 }
 if(w.failureRevision!==navRevision){w.jobFailures={};w.failureRevision=navRevision}
 // A paired harbour uses the older walk-and-ferry route; retain it and apply
 // the same preference. A temporary failed approach won't be retried immediately.
 const preferLocal=!w.manualOrder&&WILD_ROLES.includes(w.role);
 let options=candidates.slice().sort((a,b)=>(preferLocal?Number(localGatheringSource(b))-Number(localGatheringSource(a)):0)||dist2(w,a)-dist2(w,b));
 for(let n of preferLocal?options:options.slice(0,12)){
  const points=gatheringApproaches(w,n).filter(p=>(w.jobFailures?.[gatherKey(n,p)]||0)<=S.elapsed);
  let p=(w.manualOrder?points.find(q=>segmentClear(w.x,w.z,q.x,q.z)):null)||points[0];
  if(!p)continue;
  clearLeisure(w);delete w.gatherWatch;w.waitReason=null;
  debugLog('worker','Gathering target selected',{worker:w.id,name:w.name,role:w.role,target:n.id,resource:n.type,approach:p},'gather-target-'+w.id,3);
  return {...n,approach:p}
 }
 w.jobRetryAt=S.elapsed+2;return null
}
function gatherTravel(w,dt){
 let t=w.target,p=t?.approach;if(!p||!walkable(p.x,p.z)||!gatheringLine(p,t)){resetGatherRoute(w,'Resource access changed · finding another approach');return false}
 let watch=w.gatherWatch;if(!watch||watch.key!==gatherKey(t,p)||dist2(w,watch)>.35)watch=w.gatherWatch={key:gatherKey(t,p),x:w.x,z:w.z,since:S.elapsed};
 if(dist2(w,p)<.22&&gatheringLine(w,t)){delete w.gatherWatch;clearWorkerRoute(w);w.angle=Math.atan2(t.x-w.x,t.z-w.z);return true}
 w.waitReason='Walking to '+(t.type==='wood'?'tree':t.type==='food'?'berries or crops':'mineral deposit');
 let arrived=walk(w,p,dt);
 if(arrived&&dist2(w,p)<.25&&gatheringLine(w,t)){delete w.gatherWatch;w.angle=Math.atan2(t.x-w.x,t.z-w.z);return true}
 if(w.route===null&&w.routeKey||S.elapsed-watch.since>12){debugLog('worker','Gathering approach failed; retrying',{worker:w.id,name:w.name,target:t.id,approach:p,position:{x:w.x,z:w.z}},'gather-retry-'+w.id,3);resetGatherRoute(w,'Access blocked · trying another route')}
 return false
}

function releaseBuilder(w){delete w.buildSite;delete w.buildApproach;delete w.buildRouteRevision;delete w.workingAt;if(w.autoBuild){let previous=roles.includes(w.previous)&&w.previous!=='Builder'?w.previous:'Idle';delete w.previous;if(!setRole(w,previous,false,!!w.backupActive))setRole(w,'Idle',true);return true}return false}
// Construction and upgrades can use a small crew. Repairs keep one builder.
function buildJob(b){return b.hp>0&&(!b.accessRoad||b.accessRoad.every(p=>S.roads.some(r=>r.realm===b.realm&&r.x===p.x&&r.z===p.z&&['road','cobble','quartz','bridge','cobblebridge','quartzbridge'].includes(r.type))))&&(b.progress<1||b.upgrade||b.hp<100&&b.fire<=0&&S.r.wood>=1&&S.r.stone>=1)}
const builderSearches=new WeakMap();function clearBuildJob(w){builderSearches.delete(w);delete w.buildLastMove;delete w.buildProbe;delete w.buildRetryAt;delete w.buildSite;delete w.buildApproach;delete w.buildRouteRevision;delete w.workingAt;clearWorkerRoute(w)}
const BUILD_CREW_LIMIT=4,BUILD_CREW_SPACING=.60;
function builderCrewLimit(b){return b.progress<1||b.upgrade?BUILD_CREW_LIMIT:1}
function builderCrewPeers(w){return workers().filter(v=>v!==w&&workingBuilder(v)&&v.hp>0&&!v.sleepState&&!v.clearOrder&&!v.manualOrder&&!v.regionalDuty)}
function builderApproachFree(w,b,p,peers){
 return peers.every(q=>{
  if(q.buildSite!==b.id)return true;
  const spot=q.buildRouteRevision===navRevision?(q.buildApproach||builderSearches.get(q)?.p):null;
  return !spot||dist2(spot,p)>=BUILD_CREW_SPACING
 })
}
function builderTick(w,dt){
 if(!workingBuilder(w)){clearBuildJob(w);return}
 // A backup waiting for a verified next tile must not take an arbitrary crew slot.
 if(w.priorityBuildId!=null&&bridgeHandoffs.get(w)?.tile.id===w.priorityBuildId)return;
 let jobs=buildings().filter(buildJob),peers=builderCrewPeers(w);
 if(!recoverWalker(w)){clearBuildJob(w);w.waitReason='Builder trapped · clear nearby land';return}
 if(w.buildFailureRevision!==navRevision){w.buildFailures={};w.buildFailureRevision=navRevision}
 const assigned=b=>peers.filter(v=>v.buildSite===b.id);
 let b=jobs.find(b=>b.id===w.buildSite&&assigned(b).filter(v=>v.id<w.id).length<builderCrewLimit(b));
 if(!b){
  if(w.buildSite!=null||w.buildApproach||w.buildProbe)clearBuildJob(w);
  const occupied=new Map(jobs.map(b=>[b.id,assigned(b).length]));
  let free=jobs.filter(b=>occupied.get(b.id)<builderCrewLimit(b)&&(w.buildFailures?.[b.id]||0)<=S.elapsed);
  free.sort((a,b)=>(b.priority||0)-(a.priority||0)||Number(!!occupied.get(a.id))-Number(!!occupied.get(b.id))||Number(builderCrewLimit(b)>1)-Number(builderCrewLimit(a)>1)||occupied.get(a.id)-occupied.get(b.id)||a.id-b.id);
  b=free[0];if(!b){if(!jobs.length&&releaseBuilder(w))return;idleWander(w,dt,jobs.length?'Waiting for accessible construction':'Awaiting construction orders');return}clearLeisure(w);w.buildSite=b.id
 }
 w.idleGoal=null;w.waitReason=null;
 if(w.buildApproach&&!builderApproachFree(w,b,w.buildApproach,peers)){delete w.buildApproach;delete w.buildProbe;builderSearches.delete(w);clearWorkerRoute(w)}
 if(!w.buildApproach||w.buildRouteRevision!==navRevision||!walkable(w.buildApproach.x,w.buildApproach.z)){
 if(w.buildRouteRevision!==navRevision||!w.buildProbe){w.buildApproach=null;w.buildRouteRevision=navRevision;w.buildProbe={points:accessibleApproaches(w,b),index:0};builderSearches.delete(w);w.buildRetryAt=0;clearWorkerRoute(w)}
 if(S.elapsed<(w.buildRetryAt||0)){w.waitReason='Finding access to '+specs[b.type].name;return}
 let probe=w.buildProbe,route=null,p=null,task=builderSearches.get(w);
 while(!task&&probe.index<probe.points.length){p=probe.points[probe.index++];if(!builderApproachFree(w,b,p,peers))continue;task={p,request:null,start:{x:w.x,z:w.z},revision:navRevision};builderSearches.set(w,task)}
 if(task&&!builderApproachFree(w,b,task.p,peers)){builderSearches.delete(w);task=null}
 if(task){p=task.p;if(!task.request)task.request=requestLandRoute(w,p);if(!task.request||!task.request.done){w.waitReason='Finding access to '+specs[b.type].name;return}builderSearches.delete(w);let res=task.request.result;if(res&&(!res.final||dist2(res.route.at(-1)||task.start,p)<.22)){route=res.route.map(q=>({...q}));w.routePartial=!res.final}else if(harbors().length>=2){w.buildApproach=p;delete w.buildProbe;w.routeKey=null;w.route=[];w.buildLastMove=S.elapsed;return}}
 if(route!==null){w.buildApproach=p;delete w.buildProbe;w.buildLastMove=S.elapsed;w.route=route;w.routeKey=routeKeyFor(p);w.routeRetry=S.elapsed+1.4}
 else {if(probe.index>=probe.points.length){w.buildFailures[b.id]=S.elapsed+8;clearBuildJob(w);debugLog('construction','Construction access blocked',{worker:w.id,building:b.id,type:b.type},'build-blocked-'+w.id,5);w.waitReason='Construction blocked · clear access to '+specs[b.type].name}else{w.buildRetryAt=S.elapsed+.30;w.waitReason='Finding access to '+specs[b.type].name}return}
 }
 let bx=w.x,bz=w.z,arrived=walk(w,w.buildApproach,dt);if(Math.hypot(w.x-bx,w.z-bz)>.002)w.buildLastMove=S.elapsed;w.buildLastMove??=S.elapsed;if(!arrived||dist2(w,w.buildApproach)>.36){if(w.route===null||S.elapsed-w.buildLastMove>8){w.buildFailures[b.id]=S.elapsed+5;clearBuildJob(w);w.waitReason='Rechecking construction access';return}w.waitReason='Walking to '+specs[b.type].name;return}
 w.workingAt=S.elapsed;worldSound('hammer',w,.55);w.angle=Math.atan2(b.x-w.x,b.z-w.z);w.waitReason='Building '+specs[b.type].name;
 if(b.progress<1){
  let old=Math.floor(b.progress*12);b.progress=Math.min(1,b.progress+dt/constructionTime(b.type));
  if(Math.floor(b.progress*12)!==old)objectsDirty=true;
  if(b.progress>=1){
   finishBuilding(b);clearBuildJob(w);
   if(w.backupActive&&w.priorityBuildId===b.id&&isBridge(b.type))
    bridgeHandoffs.set(w,{tile:b,until:S.elapsed+2});
  }
 }
 else if(b.upgrade){w.waitReason='Upgrading '+specs[b.type].name;let old=Math.floor(b.upgrade.progress*10);b.upgrade.progress=Math.min(1,b.upgrade.progress+dt/(constructionTime(b.type)*.8));if(Math.floor(b.upgrade.progress*10)!==old)objectsDirty=true;if(b.upgrade.progress>=1){finishUpgrade(b);clearBuildJob(w)}}
 else if(S.r.wood>=1&&S.r.stone>=1){let old=Math.floor(b.hp/10);b.hp=Math.min(100,b.hp+dt*8);if(Math.floor(b.hp/10)>old){S.r.wood--;S.r.stone--;objectsDirty=true}if(b.hp>=100)clearBuildJob(w)}
 if(!w.buildSite){w.waitReason=null;if(!walkable(w.x,w.z)){let p=accessibleApproaches(w,b)[0];if(p){w.x=p.x;w.z=p.z}}if(!buildings().some(buildJob))releaseBuilder(w);uiDirty=true}
}
function mineCapacity(b){return levelOf(b)>=3?40:24}
function mineLoad(b){b.mineLoad??={};return b.mineLoad}
function loadCount(c){return Object.values(c||{}).reduce((n,v)=>n+Math.max(0,Number(v)||0),0)}
function mineYield(b,findRare=true){let l=levelOf(b),base=b.realm==='Nether'?{quartz:4,ore:1}:b.realm==='End'?{gems:2,ore:1}:{stone:6,ore:3,redstone:2};for(let k in base)base[k]+=Math.ceil(base[k]*(l-1)*.35);if(findRare&&l===3&&b.realm==='Overworld'&&Math.random()<.15)base.gems=1;return base}
const MINE_PICKAXE_COST={iron:3,wood:2};
function deepMiningRecord(){return S.progression.journal??={}}
function mineCanOutfit(b){return b&&b.realm==='Overworld'&&b.type==='mine'&&complete(b)&&levelOf(b)>=2&&!b.ironPickaxes}
window.fitMinePickaxes=id=>{
 const b=S.buildings.find(b=>b.id===id);
 if(!mineCanOutfit(b)||b.realm!==R()||!can(MINE_PICKAXE_COST))return;
 pay(MINE_PICKAXE_COST);b.ironPickaxes=true;uiDirty=true;
 log('Issued iron pickaxes to the miners.');saveGame(true);renderSelection(true)
};
function diamondSupply(){
 return (S.r.diamonds||0)+(S.storageOverflow?.diamonds||0)+
 S.buildings.reduce((n,b)=>n+(b.mineLoad?.diamonds||0),0)+S.workers.reduce((n,w)=>n+(w.carry?.diamonds||0),0)
}
function mineProspect(b,room){
 if(room<1||b.realm!=='Overworld'||levelOf(b)!==3||b.ironPickaxes!==true)return false;
 const j=deepMiningRecord();if(S.elapsed<(j.deepMineNextDiamond||0))return false;
 // One seeded eligible pass per seam; a full cart, no tools, or offline work cannot reroll it.
 const pass=Number.isSafeInteger(b.diamondPass)&&b.diamondPass>=0?b.diamondPass:0;
 b.diamondPass=pass+1;
 if(pass%14!==(Math.floor(hash(b.id,97,123)*14))||diamondSupply()>=8)return false;
 j.deepMineNextDiamond=S.elapsed+75;
 log('A miner broke into a diamond seam. Bring the minecart to storage.');
 return true
}
function recordDeepMineDelivery(w,resource,count){
 recordRealmQuestDelivery(w,resource,count);
 if(!w.deepMineCargo||count<=0)return;
 if(resource==='iron')deepMiningRecord().deepMineIronDelivered=true;
 if(resource==='diamonds')deepMiningRecord().deepMineDiamondDelivered=true
}
function deepMiningSteps(){
 const j=deepMiningRecord(),mines=S.buildings.filter(b=>b.type==='mine'&&b.realm==='Overworld'&&complete(b));
 return [
 [mines.some(b=>levelOf(b)>=2),'Upgrade an Overworld mine to level 2','The first iron seams feed its minecart. A Hauler or an available Miner brings a full cart back to storage.'],
 [!!j.deepMineIronDelivered,'Deliver iron from the minecart','Iron from the Smelter or Iron Farm is still usable, but this lesson tracks a real mine delivery.'],
 [mines.some(b=>b.ironPickaxes===true),'Fit iron pickaxes at the mine','Open the mine inspector and spend 3 iron and 2 wood to outfit its miners once.'],
 [mines.some(b=>levelOf(b)>=3&&b.ironPickaxes===true),'Open a level 3 deep shaft','Iron-equipped miners can then find rare diamonds. Finding one is not needed to finish this lesson.']
 ]
}
window.claimDeepMining=id=>{
 const j=deepMiningRecord();if(j.deepMineReward||!deepMiningSteps().every(q=>q[0]))return;
 j.deepMineReward=true;add('gold',12);log('Deep Mining lesson completed · 12 gold.');saveGame(true);openDeepMining(id)
};
window.openDeepMining=id=>{
 const b=id!=null&&S.buildings.find(b=>b.id===id),j=deepMiningRecord(),rows=deepMiningSteps();
 const reward=j.deepMineReward?'<p class="good">Lesson reward collected · 12 gold</p>':
 rows.every(q=>q[0])?'<button class="gold" onclick="claimDeepMining('+(b?.id??'null')+')">Claim lesson reward · 12 gold</button> ':'';
 modal('<div class="eyebrow">Optional prospecting quest</div><h1>Deep Mining</h1>'+rows.map(([done,title,body])=>'<div class="goal-req '+(done||j.deepMineReward?'good':'')+'"><span>'+(done||j.deepMineReward?'✓ ':'○ ')+title+'<br><small>'+body+'</small></span></div>').join('')+reward+(j.deepMineDiamondDelivered?'<p class="good">First diamond delivered!</p>':'')+(b?.type==='mine'&&b.realm===R()?'<button class="gold" onclick="closeModal();selectBuilding('+b.id+')">Back to mine</button>':'<button class="gold" onclick="closeModal()">Done</button>'))
};
function mineCart(b){b.cart??={state:'underground',progress:0};return b.cart}
function mineStaff(b,role){return jobStaff(role,b.realm).filter(w=>w.workplaceId===b.id)}
function leaveMine(w){delete w.mineEntry; if(!w.insideMineId)return;delete w.insideMineId;delete w.mineWork;w.timer=0;w.phase=w.carry?'return':'seek';w.waitReason=null;clearWorkerRoute(w);uiDirty=true}
function mineAccess(w,b){let p=w.mineApproach;if(p&&w.mineApproachRevision===navRevision&&walkable(p.x,p.z))return p;if(S.elapsed<(w.mineRetry||0)&&w.mineApproachRevision===navRevision)return null;let a=(b.rotation||0)*Math.PI/2,dx=Math.round(Math.sin(a)),dz=Math.round(Math.cos(a)),q=specs[b.type].size/2+.68;let front=[0,-.5,.5,-1,1].map(k=>({x:b.x+dx*q+dz*k,z:b.z+dz*q-dx*k}));p=front.find(p=>walkable(p.x,p.z)&&exactRoute(w,p)!==null)||null;w.mineApproach=p;w.mineApproachRevision=navRevision;w.mineRetry=S.elapsed+2;clearWorkerRoute(w);return p}
function approachMine(w,b,dt){let p=mineAccess(w,b);if(!p){w.waitReason='Mine entrance blocked · clear space in front';return false}let arrived=walk(w,p,dt);if(arrived&&dist2(w,p)<.35){w.angle=Math.atan2(b.x-w.x,b.z-w.z);return true}if(w.route===null||arrived){delete w.mineApproach;w.mineRetry=S.elapsed+1}return false}
function tickMineCarts(dt){for(let b of buildings().filter(b=>b.type==='mine'&&complete(b)&&levelOf(b)>=2)){let c=mineCart(b),duration=levelOf(b)>=3?1.5:2.5;if(c.state==='underground'&&loadCount(mineLoad(b))>=mineCapacity(b)){c.state='rising';c.progress=0;uiDirty=true}if(c.state==='rising'||c.state==='descending'){c.progress=Math.min(1,(c.progress||0)+dt/duration);if(c.progress>=1){c.state=c.state==='rising'?'ready':'underground';c.progress=0;uiDirty=true}}}}
function takeMineCart(w,b){let c=mineCart(b);if(c.state!=='ready'||!loadCount(mineLoad(b))||w.carry)return false;const stock=mineLoad(b),cargo=takeRoomyCargo(stock);if(!Object.keys(cargo).length){w.waitReason='Minecart waiting for storage space';return false}w.carry=cargo;if(b.realm==='Overworld'&&(w.carry.iron||w.carry.diamonds))w.deepMineCargo=true;if(!loadCount(stock)){c.state='descending';c.progress=0;}leaveMine(w);w.phase='return';w.timer=0;w.waitReason='Delivering minecart load';clearWorkerRoute(w);uiDirty=true;return true}
function mineWorker(w,dt){let b=assignedWorkplace(w);if(!b){leaveMine(w);idleWander(w,dt,'Needs a completed mine');return}let level=levelOf(b),cart=level>=2?mineCart(b):null,haulers=level>=2?mineStaff(b,'Hauler').filter(v=>v.role==='Hauler'&&!v.clearOrder&&!v.manualOrder&&!v.boatTrip&&!v.ferryOrder):[],fallback=cart?.state==='ready'&&!haulers.length&&mineStaff(b,'Miner').filter(v=>v.role==='Miner'&&!v.manualOrder&&!v.clearOrder&&!v.carry).sort((a,b)=>a.id-b.id)[0]===w;
 if(fallback){leaveMine(w);if(!storageHasRoomFor(mineLoad(b))){w.waitReason='Minecart waiting for storage space';return}w.waitReason='Collecting minecart · no hauler';if(approachMine(w,b,dt))takeMineCart(w,b);return}
 const output=mineYield(b,false),load=cart?mineLoad(b):{},fits={};
 for(const [k,n] of Object.entries(output))fits[k]=n+(load[k]||0);
 const limit=storageGatherFailure(fits);
 if(limit&&(!cart||cart.state==='underground')){
  if(cart&&loadCount(load)){cart.state='rising';cart.progress=0;uiDirty=true}
  w.waitReason=limit;return
 }
 if(!w.insideMineId){if(!w.mineEntry||w.mineEntry.id!==b.id){w.waitReason='Walking to mine entrance';if(!approachMine(w,b,dt))return;w.mineEntry={id:b.id,progress:0};clearWorkerRoute(w)}w.waitReason='Entering mine';w.mineEntry.progress=Math.min(1,w.mineEntry.progress+dt/.8);w.movedAt=S.elapsed;w.walkDistance=(w.walkDistance||0)+dt*1.8;if(w.mineEntry.progress<1)return;delete w.mineEntry;w.insideMineId=b.id;w.mineWork=0;w.phase='underground';clearWorkerRoute(w);uiDirty=true}
 if(cart&&cart.state!=='underground'){w.waitReason='Underground · waiting for empty cart';return}
 w.waitReason='Mining underground';w.mineWork=(w.mineWork||0)+dt;if(w.mineWork<[5,4,3.2][level-1])return;w.mineWork=0;if(level===1){leaveMine(w);w.carry=output;w.phase='return';w.waitReason='Delivering mined resources';clearWorkerRoute(w);return}
 let stock=mineLoad(b),room=mineCapacity(b)-loadCount(stock);if(storageIntakeFree('diamonds')>(stock.diamonds||0)&&mineProspect(b,room)){stock.diamonds=(stock.diamonds||0)+1;room--}if(b.realm==='Overworld'&&room>0&&storageIntakeFree('iron')>(stock.iron||0)){stock.iron=(stock.iron||0)+1;room--}if(level===3&&b.realm==='Overworld'&&room>0&&storageIntakeFree('gems')>(stock.gems||0)&&Math.random()<.15)output.gems=1;for(let [k,n] of Object.entries(output)){let amount=Math.min(room,n);if(amount>0)stock[k]=(stock[k]||0)+amount;room-=amount;if(room<=0)break}if(room<=0){cart.state='rising';cart.progress=0}uiDirty=true
}
function haulWorker(w,dt){let b=assignedWorkplace(w);if(!b){idleWander(w,dt,'Needs a level 2 mine');return}let c=mineCart(b);if(c.state==='ready'&&!storageHasRoomFor(mineLoad(b))){w.waitReason='Minecart waiting for storage space';return}w.waitReason=c.state==='ready'?'Collecting minecart':'Waiting for minecart';if(!approachMine(w,b,dt))return;if(c.state==='ready')takeMineCart(w,b)}
function mineWorkerActions(b){let staff=[...mineStaff(b,'Miner'),...mineStaff(b,'Hauler')];return staff.map(w=>'<button class="mine-assign" onclick="inspectWorker('+w.id+')">Manage '+escapeText(w.name)+'</button>').join('')}
function mineInspector(b){let miners=mineStaff(b,'Miner'),haulers=mineStaff(b,'Hauler'),inside=miners.filter(w=>w.insideMineId===b.id),list=staff=>staff.length?staff.map(w=>'<button class="mine-worker" onclick="inspectWorker('+w.id+')"><b>'+escapeText(w.name)+'</b><small>'+escapeText(workerStatus(w))+' ›</small></button>').join(''):'<p class="muted">No workers assigned</p>';let lv=levelOf(b),c=lv>=2?mineCart(b):null,load=loadCount(mineLoad(b));let deep=b.realm==='Overworld'?'<div class="upgrade-box"><b>Deep Mining</b><p class="muted">'+(lv<2?'Level 2 opens iron seams.':lv<3?'Iron is loaded into the minecart. Level 3 opens the deep shaft.':'Rare diamond seams need iron pickaxes; diamonds are delivered by cart.')+'</p>'+(b.ironPickaxes?'<p class="good">Iron pickaxes equipped</p>':mineCanOutfit(b)?'<button '+(can(MINE_PICKAXE_COST)?'':'disabled ')+'onclick="fitMinePickaxes('+b.id+')">Fit iron pickaxes · '+costText(MINE_PICKAXE_COST)+'</button>':'')+' <button onclick="openDeepMining('+b.id+')">Prospecting quest</button></div>':'';return deep+'<div class="upgrade-box"><b>Miners · '+miners.length+'/'+jobSlots(b,lv,'Miner')+'</b><p class="muted">'+inside.length+' underground · '+(miners.length-inside.length)+' outside</p>'+list(miners)+(c?'<b>Haulers · '+haulers.length+'/'+jobSlots(b,lv,'Hauler')+'</b>'+list(haulers)+'<p>Minecart · '+({underground:'Filling',rising:'On its way up',ready:'Ready for collection',descending:'Returning underground'}[c.state]||c.state)+'</p><div class="meter"><i style="width:'+Math.min(100,load/mineCapacity(b)*100)+'%"></i></div><p class="muted">'+load+' / '+mineCapacity(b)+' items · '+(load?costText(mineLoad(b)):'Empty')+'</p><p class="muted">'+(haulers.length?'Haulers deliver cart loads to storage.':'No hauler assigned: a miner will collect the full cart.')+'</p>':'<p class="muted">Miners bring each load to storage. Upgrade to level 2 for a minecart and Hauler jobs.</p>')+'</div>'}
// Herding is a reserved animal escort, not an inventory delivery.
function penPoint(b,side,along=0){let a=(b.rotation||0)*Math.PI/2,dx=Math.round(Math.sin(a)),dz=Math.round(Math.cos(a));return{x:b.x+dx*side+dz*along,z:b.z+dz*side-dx*along}}
function herdGate(b){return penPoint(b,(specs.pen.size-.4)/2)}
function cancelHerd(w){let o=w.herd;if(!o)return;let b=S.buildings.find(b=>b.id===o.pen&&b.realm===w.realm);if(o.stage==='enter'||o.stage==='exit'){let p=o.outside|| (b?penPoint(b,specs.pen.size/2+.8):null);if(p){w.x=p.x;w.z=p.z}}let a=animalStates.get(o.animal);if(a){if(o.stage==='enter'){let p=b?penPoint(b,specs.pen.size/2+.95,.75):o.outside;if(p){a.x=p.x;a.z=p.z}}a.goal=null;a.wait=S.elapsed+2;a.moving=false}delete w.herd;w.phase=w.carry?'return':'seek';clearWorkerRoute(w);uiDirty=true}
function herdAnimal(o){let a=animalList().find(a=>a.id===o.animal);if(a&&o.ax!=null){a.x=o.ax;a.z=o.az}return a}
function herdMoveAnimal(a,o,x,z,dt,y=null){let d=Math.hypot(x-a.x,z-a.z);if(d>.005){a.angle=Math.atan2(x-a.x,z-a.z);a.distance=(a.distance||0)+d;a.moving=true;a.gait=Math.min(1,(a.gait||0)+dt*7)}else{a.moving=false;a.gait=Math.max(0,(a.gait||0)-dt*4)}a.x=x;a.z=z;o.ax=x;o.az=z;o.animalY=y}
function herdFollow(w,a,o,dt){let trail=o.trail??=[{x:a.x,z:a.z}],last=trail.at(-1);if(dist2(last,w)>.13)trail.push({x:w.x,z:w.z});while(trail.length>1&&dist2(a,trail[0])<.12)trail.shift();let length=dist2(a,trail[0]);for(let i=1;i<trail.length;i++)length+=dist2(trail[i-1],trail[i]);length+=dist2(trail.at(-1),w);let budget=Math.min(Math.max(0,length-1.0),dt*2.8);while(budget>.001&&trail.length){let p=trail[0],d=dist2(a,p);if(d<.01){if(trail.length===1)break;trail.shift();continue}let step=Math.min(d,budget),f=step/d;herdMoveAnimal(a,o,a.x+(p.x-a.x)*f,a.z+(p.z-a.z)*f,dt);budget-=step;if(f===1&&trail.length>1)trail.shift();else break}}
function herderTick(w,dt){let b=assignedWorkplace(w);if(!b){cancelHerd(w);idleWander(w,dt,'Needs an animal pen');return}let o=w.herd;
 if(o?.stage==='exit'){let f=Math.min(1,(o.progress||0)+dt/1.0);o.progress=f;let p=penPoint(b,1.3+(specs.pen.size/2+.78-1.3)*f);w.x=p.x;w.z=p.z;w.angle=Math.atan2(o.outside.x-b.x,o.outside.z-b.z);w.movedAt=S.elapsed;w.walkDistance=(w.walkDistance||0)+dt*1.5;w.waitReason='Closing pen gate';if(f===1){w.x=o.outside.x;w.z=o.outside.z;cancelHerd(w);w.herdRetry=S.elapsed+1/(1+.25*(levelOf(b)-1))}return}
 if((b.animals||0)>=5+5*levelOf(b)){cancelHerd(w);idleWander(w,dt,'Animal pen full');return}
 if(!o){if(S.elapsed<(w.herdRetry||0)){w.waitReason='Preparing to collect livestock';return}let reserved=workers().filter(v=>v!==w&&v.herd?.pen===b.id).length;if((b.animals||0)+reserved>=5+5*levelOf(b)){idleWander(w,dt,'Waiting for a free livestock place');return}let list=animalList().filter(a=>!a.pen&&own(Math.round(a.x),Math.round(a.z))&&!workers().some(v=>v!==w&&(v.herd?.animal===a.id||v.huntOrder?.animal===a.id))).sort((a,b)=>dist2(w,a)-dist2(w,b));let candidate=list.find(a=>(w.herdFailures?.[a.id]||0)<=S.elapsed);if(!candidate){idleWander(w,dt,'No available wild animals in owned land');return}clearLeisure(w);o=w.herd={animal:candidate.id,pen:b.id,stage:'seek',ax:candidate.x,az:candidate.z,probe:0,revision:navRevision};w.waitReason='Approaching '+candidate.kind}
 let a=herdAnimal(o);if(!a){cancelHerd(w);w.herdRetry=S.elapsed+2;return}
 function fail(reason){w.herdFailures??={};w.herdFailures[o.animal]=S.elapsed+12;cancelHerd(w);w.herdRetry=S.elapsed+1.5;w.waitReason=reason}
 if(o.stage==='seek'){if(!o.approach||o.revision!==navRevision){if(S.elapsed<(o.retry||0))return;o.revision=navRevision;let angle=(o.probe++%8)*Math.PI/4;let p={x:a.x+Math.sin(angle)*1.05,z:a.z+Math.cos(angle)*1.05};if(!walkable(p.x,p.z)||exactRoute(w,p)===null){if(o.probe>=8)fail('Animal access blocked');else o.retry=S.elapsed+.25;return}o.approach=p;clearWorkerRoute(w)}w.waitReason='Approaching '+a.kind;if(walk(w,o.approach,dt)&&dist2(w,o.approach)<.3){o.stage='lead';o.outside=penPoint(b,specs.pen.size/2+.78);o.trail=[{x:a.x,z:a.z},{x:w.x,z:w.z}];o.lastMove=S.elapsed;clearWorkerRoute(w);w.waitReason='Leading '+a.kind+' to pen';uiDirty=true}return}
 if(o.stage==='lead'){let p=o.outside;if(!walkable(p.x,p.z)){fail('Pen gate blocked · clear the entrance');return}let x=w.x,z=w.z,arrived=walk(w,p,dt*.70);herdFollow(w,a,o,dt);if(Math.hypot(w.x-x,w.z-z)>.002)o.lastMove=S.elapsed;if(S.elapsed-o.lastMove>10||w.route===null){fail('No accessible route to pen gate');return}w.waitReason='Leading '+a.kind+' to pen';if(arrived&&dist2(w,p)<.32){if(workers().some(v=>v!==w&&v.herd?.pen===b.id&&['enter','exit'].includes(v.herd.stage))){o.lastMove=S.elapsed;w.waitReason='Waiting for pen gate';return}o.stage='enter';o.progress=0;o.animalStart={x:a.x,z:a.z};clearWorkerRoute(w);uiDirty=true}return}
 if(o.stage==='enter'){let f=Math.min(1,(o.progress||0)+dt/2.5);o.progress=f;let gate=herdGate(b),inside=penPoint(b,.65),outside=o.outside,wp=penPoint(b,specs.pen.size/2+.78+(1.3-specs.pen.size/2-.78)*Math.min(1,f*1.7));w.x=wp.x;w.z=wp.z;w.angle=Math.atan2(b.x-w.x,b.z-w.z);w.movedAt=S.elapsed;w.walkDistance=(w.walkDistance||0)+dt*1.4;let t=Math.max(0,Math.min(1,(f-.12)/.88)),p=t<.55?{x:o.animalStart.x+(gate.x-o.animalStart.x)*t/.55,z:o.animalStart.z+(gate.z-o.animalStart.z)*t/.55}:{x:gate.x+(inside.x-gate.x)*(t-.55)/.45,z:gate.z+(inside.z-gate.z)*(t-.55)/.45};let floor=foundationHeight(b.x,b.z,specs.pen.size);herdMoveAnimal(a,o,p.x,p.z,dt,t>.55?floor+.025:null);w.waitReason='Opening gate · guiding '+a.kind+' inside';if(f===1){let kinds=penKinds(b);kinds.push(a.kind);b.animals=kinds.length;let n=makeNodes(R()).find(n=>n.id===a.id);if(n)depleteNode(n);else{navRevision++;objectsDirty=true}let index=kinds.length-1,captive=getAnimal('pen:'+b.id+':'+index,b.x+(index%4-1.5)*.91,b.z+(Math.floor(index/4)-2)*.76,a.kind,b.id);captive.x=inside.x;captive.z=inside.z;captive.wait=S.elapsed+1;delete o.animal;o.stage='exit';o.progress=0;S.harvest++;worldSound('deposit',w,.6);uiDirty=true}return}
}
function fishCapacity(l){return [1,5,10][clamp(l,1,3)-1]}function fishStored(b){return Math.max(0,Math.floor(b.fishStored||0))}function fishingSpot(b){let d=shoreDirection(b.x,b.z);return d?{x:b.x-d[0],z:b.z-d[1]}:null}
function fishWorker(w,dt){let b=assignedWorkplace(w),p=b&&fishingSpot(b);if(!p){delete w.fishStage;idleWander(w,dt,'Needs a fishing dock');return}if(w.fishDock!==b.id){w.fishDock=b.id;w.fishStage='waiting';w.timer=0;delete w.fishBiteAt}if(!walk(w,p,dt)){w.waitReason='Walking to fishing dock';return}w.angle=Math.atan2(b.x-w.x,b.z-w.z);w.phase='work';let cap=fishCapacity(levelOf(b));function deliver(){let count=Math.min(cap,fishStored(b),Math.floor(storageIntakeFree('food')/6));if(!count)return false;b.fishStored=fishStored(b)-count;w.carry={food:count*6};w.fishCargo=count;w.phase='return';w.timer=0;w.fishStage='waiting';delete w.fishBiteAt;w.waitReason='Delivering '+count+' fish';clearWorkerRoute(w);objectsDirty=true;return true}if(w.fishStage!=='reeling'&&fishStored(b)>0&&(fishStored(b)>=cap||fishStored(b)*6>=storageIntakeFree('food'))&&deliver())return;if(w.fishStage!=='reeling'&&storageIntakeFree('food')<(fishStored(b)+1)*6){w.waitReason='Not enough room for fish in storage · check material limits';return}if(w.fishStage==='reeling'){w.timer+=dt;w.waitReason='Fish on the line!';if(w.timer>=1.05){b.fishStored=fishStored(b)+1;objectsDirty=true;worldSound('fish',w,.8);w.timer=0;w.fishStage='waiting';delete w.fishBiteAt;if(fishStored(b)>=cap)deliver()}return}w.fishStage='waiting';w.waitReason='Waiting for a bite · '+fishStored(b)+'/'+cap+' fish stored';w.fishBiteAt??=5+Math.random()*5;w.timer+=dt;if(w.timer>=w.fishBiteAt){w.timer=0;w.fishStage='reeling';w.waitReason='Fish on the line!'}}
// Bulk clearing is a temporary player-directed job, never a permanent profession.
const CLEAR_TYPES=new Set(['wood','stone','ore','redstone','quartz','gems','food']);
function clearableNode(n,ordered=false){return CLEAR_TYPES.has(n.type)&&(own(n.x,n.z)||ordered===true&&resourceOverlapsOwned(n))&&!resourceHidden(n)&&!blocked(n.x,n.z)&&!S.roads.some(r=>onrealm(r)&&dist2(n,r)<1)}
function villageClearNodes(ordered=false){return makeNodes(R()).filter(n=>clearableNode(n,ordered))}
function reservedClearNode(w,n){return workers().some(v=>v!==w&&(v.manualOrder?.id===n.id||v.clearOrder?.targetId===n.id))}
function clearRole(n){return n.type==='wood'?'Woodcutter':n.type==='food'?'Forager':'Miner'}
// Associate presentation with this actual load; it never enters saved worker data.
const carriedSource=new WeakMap();
function markCarriedSource(load,source){if(load&&source)carriedSource.set(load,source)}
const carriedMinerals=['stone','ore','redstone','quartz','gems'];
function carriedKind(w){
 const load=w.carry;if(!load)return null;
 const keys=Object.keys(load).filter(k=>load[k]>0);if(!keys.length)return null;
 const source=carriedSource.get(load);
 if(keys.every(k=>carriedMinerals.includes(k)))return (source&&keys.includes(source)?source:carriedMinerals.find(k=>keys.includes(k)));
 if(keys.length>1)return 'crate';
 if(keys[0]==='wood')return 'logs';
 if(keys[0]==='food')return source==='brush'?'brush':source==='berries'?'berries':w.fishCargo?'fish':'food';
 return 'sack'
}
function gatheringOutput(n,site=null){
 const b=site||(n.building&&buildings().find(b=>'b'+b.id===n.id));
 if(b?.type==='mine')return mineYield(b,false);
 const cargo=n.type==='wood'?{wood:7}:n.type==='stone'?{stone:6,ore:1}:n.type==='redstone'?{redstone:5,stone:2}:n.type==='ore'?{ore:5}:n.type==='food'?{food:n.building==='melon'?9:6}:n.type==='animals'?{animals:1,food:3}:n.type==='quartz'?{quartz:4,ore:1}:{gems:2,ore:1};
 if(b&&b.type!=='fishdock')for(const k of Object.keys(cargo))cargo[k]+=Math.ceil(cargo[k]*(levelOf(b)-1)*.35);
 if(b?.type==='treefarm')cargo.wood+=7;
 return cargo
}
function clearYield(n){return S.depleted[n.id]?{}:gatheringOutput(n)}
// Take only stock that can be accepted. Surplus stays in the workplace, not on a blocked villager.
function takeRoomyCargo(source,maximum=Infinity){
 const base=storageCapacity(),cargo={};
 for(const [k,v] of Object.entries(source||{})){
  const n=Math.min(v,maximum,storedResource(k)?storageMaterialFree(k,S.r,base):Infinity);
  if(n<=0)continue;cargo[k]=n;source[k]-=n;maximum-=n;if(source[k]<=0)delete source[k]
 }
 return cargo
}
function storageHasRoomFor(source){
 const base=storageCapacity();return Object.entries(source||{}).some(([k,v])=>v>0&&(!storedResource(k)||storageMaterialFree(k,S.r,base)>0))
}
function storageGatherFailure(cargo){
 const base=storageCapacity(),keys=Object.entries(cargo).filter(([k,n])=>storedResource(k)&&n>storageMaterialFree(k,S.r,base)).map(([k])=>storageName(k).toLowerCase());
 return keys.length?'Not enough room for '+keys.join(' and ')+' in storage · check material limits':''
}
function finishVillageClear(w,cancelled=false){let o=w.clearOrder;if(!o)return;let previous=roles.includes(o.previous)?o.previous:'Idle',wasAuto=o.autoBuild,old=o.builderPrevious,count=o.cleared||0;const requested=o.requestedProfession,applied=requested&&assignPrimaryRole(w,requested);if(applied)w.playerProfession=requested!=='Idle';else if(!resumeFoodReliefAfterOrder(w)&&!setRole(w,previous))setRole(w,'Idle',true);if(!applied&&wasAuto&&previous==='Builder'&&w.role==='Builder'){w.autoBuild=true;w.previous=old||'Idle'}log(w.name+(cancelled?' stopped clearing':' finished clearing')+' · '+count+' resources cleared.');saveGame(true);uiDirty=true}
window.startVillageClear=(id,byMayor=false)=>{let w=localAdults().find(w=>w.id===id);if(!w||w.role==='Mayor'||primaryGuard(w)||w.regionalDuty||w.hp<=0||w.boatTrip||w.ferryOrder||w.clearOrder)return false;let count=villageClearNodes(!byMayor).length;if(!count)return toast('No wild resources to clear on claimed land or its edge.');let previous=w.manualOrder?.previous||w.role,carry=w.carry,autoBuild=w.autoBuild,builderPrevious=w.previous;setRole(w,'Woodcutter',true);w.clearOrder={previous,autoBuild,builderPrevious,cleared:0,targetId:null,retryAt:0,byMayor:!!byMayor};if(carry&&Object.keys(carry).length){w.carry=carry;w.phase='return'}log(w.name+' will clear wild resources inside owned territory.');saveGame(true);renderUI();return true};
window.cancelVillageClear=id=>{let w=localAdults().find(w=>w.id===id&&w.clearOrder);if(!w)return false;if(w.carry&&Object.keys(w.carry).length){w.clearOrder.cancelled=true;w.clearOrder.targetId=null;w.target=null;w.phase='return';clearWorkerRoute(w)}else finishVillageClear(w,true);saveGame(true);renderUI();return true};
function clearingDrop(w){return dropPoint(w)}
function clearRegion(w){return R()+':'+Math.floor(w.x/8)+','+Math.floor(w.z/8)}
function clearTargetBlocked(w,n){let k=clearRegion(w)+'|'+n.id;return (S.clearBlocked?.[k]||0)>S.elapsed}
function clearingWaterBetween(a,b){let d=dist2(a,b);for(let i=1;i<Math.ceil(d);i++){let f=i/Math.ceil(d);if(wet(Math.round(a.x+(b.x-a.x)*f),Math.round(a.z+(b.z-a.z)*f)))return true}return false}
function markClearBlocked(w,n){let o=w.clearOrder;if(o){if(!o.accessNeed||!o.accessNeed.water||o.accessNeed.id===n.id){let water=clearingWaterBetween(w,n);o.accessNeed={x:n.x,z:n.z,id:n.id,at:o.accessNeed?.id===n.id?o.accessNeed.at:S.elapsed,water,from:{x:w.x,z:w.z},status:'Reported to mayor'};if(water){let g=governance();g.nextWorkAccess=0;debugLog('mayor',w.name+' reported blocked river access',{worker:w.id,target:n.id},'clear-access-'+w.id,30)}}}let map=S.clearBlocked??={};map[clearRegion(w)+'|'+n.id]=S.elapsed+90;if(Object.keys(map).length>1500)for(let k of Object.keys(map))if(map[k]<=S.elapsed)delete map[k]}
function villageClearTick(w,dt){
 let o=w.clearOrder;if(!o)return;
 if(w.phase==='return'&&w.carry){if(!o.drop||o.dropRevision!==navRevision||w.route===null&&w.dropAttempted){if(S.elapsed<(o.dropRetry||0))return;o.drop=clearingDrop(w);o.dropRevision=navRevision;o.dropRetry=S.elapsed+2;clearWorkerRoute(w)}if(!o.drop){w.waitReason='Clearing · storage route blocked';return}w.waitReason='Clearing · delivering to '+deliveryLabel(o.drop);w.dropAttempted=true;if(walk(w,o.drop,dt,true,o.drop.full)){let depot=buildings().find(b=>b.id===o.drop.depot&&complete(b));if(!depositCargo(w,depot))return;if(w.carry.animals){let pen=assignedWorkplace(w);if(pen){pen.animals=Math.min(5+5*levelOf(pen),(pen.animals||0)+1);objectsDirty=true}}S.harvest++;worldSound('deposit',w,.6);if(o.drop.chest){S.chestOpenedAt=S.elapsed;objectsDirty=true}w.carry=null;w.phase='seek';w.timer=0;w.target=null;o.drop=null;delete w.dropChoice;delete w.dropRetry;delete w.dropFailures;delete w.dropAttempted;clearWorkerRoute(w);if(o.cancelled)finishVillageClear(w,true);uiDirty=true}else if(w.route===null){o.drop=null;o.dropRetry=S.elapsed+2}return}
 if(o.cancelled){finishVillageClear(w,true);return}
 if(!storageFree()){w.waitReason='Clearing paused · storage full';return}
 let n=o.targetId&&makeNodes(R()).find(n=>n.id===o.targetId);
 if(n&&(!clearableNode(n,!o.byMayor)||reservedClearNode(w,n)||(n.type==='food'||!o.byMayor)&&(!o.approach||!walkable(o.approach.x,o.approach.z)||!gatheringLine(o.approach,n)))){o.targetId=null;delete o.approach;n=null;w.target=null;w.timer=0;clearWorkerRoute(w)}
 if(!n){if(o.accessWaitRevision!==undefined&&o.accessWaitRevision!==navRevision&&S.elapsed>=(o.accessProbeAt||0)){o.retryAt=0;o.accessProbeAt=S.elapsed+10;o.accessWaitRevision=navRevision;o.failed={};delete S.clearBlocked?.[clearRegion(w)+'|'+o.accessNeed?.id]}if(S.elapsed<(o.retryAt||0))return;let all=villageClearNodes(!o.byMayor);if(!all.length){finishVillageClear(w);return}const base=storageCapacity(),unreserved=all.filter(n=>!reservedClearNode(w,n));let options=unreserved.filter(n=>storageFits(clearYield(n),{},base)).sort((a,b)=>dist2(w,a)-dist2(w,b));if(!options.length&&unreserved.length){w.waitReason='Clearing paused · check material limits';return}o.failed??={};if(o.revision!==navRevision){o.revision=navRevision;if(o.bridgeRevision!==undefined&&o.bridgeRevision!==navRevision){o.failed={};o.bridgeRevision=navRevision}}let batch=options.filter(n=>(o.failed[n.id]||0)<=S.elapsed&&!clearTargetBlocked(w,n)).slice(0,3);let pending=false;for(let p of batch){
  const standRequired=p.type==='food'||!o.byMayor,stands=standRequired?gatheringApproaches(w,p):[p];
  let checking=false;
  for(const stand of stands){
   const t=requestLandRoute(w,stand);
   if(!t?.done){checking=true;continue}
   const end=t.result?.route.at(-1)||w;
   if(t.result?.final&&(!standRequired||dist2(stand,end)<.22)){n=p;o.approach=standRequired?stand:null;break}
  }
  if(n)break;
  if(checking){pending=true;continue}
  markClearBlocked(w,p);o.failed[p.id]=S.elapsed+90
 }if(!n&&pending){w.waitReason='Clearing · checking access';o.retryAt=S.elapsed+1;return}if(!n){w.waitReason=o.accessNeed?.water?'Clearing paused · bridge requested from mayor':options.length?'Clearing · waiting for access to remaining resources':'Clearing · other villagers are clearing remaining resources';o.retryAt=S.elapsed+(o.accessNeed?.water?30:8);if(o.accessNeed?.water){o.accessWaitRevision=navRevision;o.accessWaitUntil=S.elapsed+30}return}o.targetId=n.id;w.station=null;w.target=n;w.timer=0;w.phase='seek';clearWorkerRoute(w)}
 if(w.phase!=='work'){let p=o.travelWatch;if(!p||p.id!==n.id||dist2(w,p)>.7)o.travelWatch={id:n.id,x:w.x,z:w.z,since:S.elapsed};else if(S.elapsed-p.since>18&&dist2(w,n)>1.6){markClearBlocked(w,n);o.failed??={};o.failed[n.id]=S.elapsed+90;o.targetId=null;w.target=null;w.phase='seek';w.timer=0;delete o.travelWatch;clearWorkerRoute(w);w.waitReason='Clearing · route stalled, reported to mayor';o.retryAt=S.elapsed+8;return}}
 w.target=n;w.waitReason=n.type==='wood'?'Clearing · cutting trees':n.type==='food'?'Clearing · removing bushes':'Clearing · mining deposits';
 let arrived=walk(w,o.approach||n,dt);
 if(!arrived&&w.route===null){o.failed??={};o.failed[n.id]=S.elapsed+90;markClearBlocked(w,n);o.targetId=null;w.target=null;w.timer=0;w.phase='seek';o.retryAt=S.elapsed+3;clearWorkerRoute(w);return}
 if(!arrived)return;
 if(dist2(w,n)>1.6||o.approach&&!gatheringLine(w,n)){o.failed??={};o.failed[n.id]=S.elapsed+90;markClearBlocked(w,n);o.targetId=null;w.target=null;w.timer=0;w.phase='seek';o.retryAt=S.elapsed+3;clearWorkerRoute(w);return}
 delete o.travelWatch;if(o.accessNeed?.id===n.id)delete o.accessNeed;if(n.type==='food')w.angle=Math.atan2(n.x-w.x,n.z-w.z);w.role=clearRole(n);w.phase='work';w.timer+=dt;if(w.timer<2.4)return;
 let cargo=clearYield(n),limit=storageGatherFailure(cargo);if(limit){w.waitReason=limit;return}depleteNode(n,true);o.cleared++;o.targetId=null;delete o.approach;w.target=null;w.timer=0;clearWorkerRoute(w);
 if(Object.keys(cargo).length){w.carry=cargo;markCarriedSource(cargo,n.type==='food'?'brush':n.type);w.phase='return'}else w.phase='seek';uiDirty=true;
}
function clearingControls(w){if(isChild(w))return '';let o=w.clearOrder,count=villageClearNodes(!o?.byMayor).length;return o?'<p class="muted">'+(o.cleared||0)+' cleared · '+count+' remaining</p>'+(o.accessNeed?'<p class="info">Access report · '+(o.accessNeed.water?'River crossing':'Blocked route')+' · '+escapeText(o.accessNeed.status||'Awaiting mayor review')+'</p>':''):'<p class="muted">'+count+' wild resources on or overlapping claimed land. Clearing preserves buildings and farms.</p>'}
function clearingButtons(w){if(w.role==='Mayor'||isChild(w)||!w.clearOrder&&primaryGuard(w))return '';return w.clearOrder?'<button class="gold" onclick="cancelVillageClear('+w.id+')">Cancel clearing</button>':'<button class="gold" '+(!villageClearNodes(true).length||w.boatTrip||w.ferryOrder||w.hp<=0?'disabled':'')+' onclick="startVillageClear('+w.id+')">Clear village</button>'}
function leaveMayorOffice(w){if(!w.insideMayorHall)return;let b=S.buildings.find(b=>b.id===w.insideMayorHall&&b.realm===w.realm),p=b?buildingEntrance(b,.9):townLocal(0,2.6);w.x=p.x;w.z=p.z;delete w.insideMayorHall;clearWorkerRoute(w);w.waitReason=null;uiDirty=true}
function guardTravelWatch(w){if(!['Guard','Archer'].includes(w.role)||w.station||w.boatTrip||w.ferryOrder||w.sleepState||w.defenceTarget!=null||w.waitReason!=='Patrolling'){delete w.guardTravel;return}let p=w.guardTravel;if(!p||p.realm!==R()||dist2(w,p)>2){w.guardTravel={x:w.x,z:w.z,realm:R(),since:S.elapsed};return}if(S.elapsed-p.since<12)return;let choices=defaultDefencePatrol(w).filter(q=>dist2(w,q)>3).sort((a,b)=>dist2(w,a)-dist2(w,b));let q=choices.find(q=>workers().every(a=>a===w||dist2(a,q)>.8))||choices[0];if(q){let from={x:w.x,z:w.z};w.x=q.x;w.z=q.z;w.lastSafeLand={x:q.x,z:q.z,realm:R()};w.patrol=(w.patrol||0)+1;delete w.guardProgress;w.guardStalls=0;clearWorkerRoute(w);debugLog('navigation','Patrol displacement watchdog recovered guard',{worker:w.id,from,to:q,stalledSeconds:S.elapsed-p.since},'guard-travel-'+w.id,5)}w.guardTravel={x:w.x,z:w.z,realm:R(),since:S.elapsed}}function workerTick(w,dt){if(portalDuty(w))return;if(w.regionalDuty){let scout=regionalWorld().expeditions.find(e=>e.kind==='scout'&&e.units.includes(w.id));if(scout){scoutWorkerTick(w,scout,dt);return}if(regionalWorld().expeditions.some(e=>e.kind==='attack'&&e.units.includes(w.id))){w.waitReason='On regional military expedition';return}delete w.regionalDuty}guardTravelWatch(w);if(w.insideMayorHall&&(w.role!=='Mayor'||nightHours()||w.hp<=0||w.ferryOrder||w.boatTrip||w.carry||activeHostiles(w.realm)||!S.buildings.some(b=>b.id===w.insideMayorHall&&b.realm===w.realm&&complete(b)&&!b.fire)))leaveMayorOffice(w);if(w.herd&&(w.role!=='Herder'||nightHours()||w.hp<=0||w.clearOrder||w.ferryOrder||w.boatTrip||assignedWorkplace(w)?.id!==w.herd.pen))cancelHerd(w);if((w.insideMineId||w.mineEntry)&&(nightHours()||w.role!=='Miner'||w.manualOrder||w.clearOrder||w.ferryOrder||!assignedWorkplace(w)||assignedWorkplace(w).id!==(w.insideMineId||w.mineEntry?.id)))leaveMine(w);if(w.hp<=0){w.hp=100;Object.assign(w,townLocal(0,2.6));setRole(w,'Idle');log(`${w.name} recovered at camp after being injured.`);return}if(w.ferryOrder&&ferryTick(w,dt))return;if(w.boatTrip){boatStep(w,dt);return}if(!w.insideMineId&&!w.mineEntry&&!w.insideMayorHall&&!w.herd&&w.sleepState!=='indoors'&&!w.station&&!recoverWalker(w)){w.waitReason='Blocked terrain · awaiting safe access';return}let defenceAlert=['Guard','Archer'].includes(w.role)&&S.events.some(e=>onrealm(e)&&e.hp>0);if(defenceAlert&&w.sleepState){let home=bedroom(w);if(w.sleepState==='indoors'&&home){let p=buildingEntrance(home,.8);if(walkable(p.x,p.z)){w.x=p.x;w.z=p.z}}delete w.sleepState;delete w.sleepHome;delete w.sleepSince;delete w.sleepFallback;clearWorkerRoute(w);w.waitReason='Emergency defence · responding'}if(!defenceAlert&&sleepTick(w,dt)){if(w.huntOrder?.stage==='swing'){w.huntOrder.stage='travel';delete w.attackAt;delete w.attackAngle}return}if(w.huntOrder&&huntTick(w,dt))return;if(!defenceAlert&&mayorRestTick(w,dt))return;if(!defenceAlert&&storageTradeWorker(w,dt))return;foodReliefTick(w);backupProfessionTick(w);if(storagePause(w,dt))return;if(w.clearOrder&&!defenceAlert){villageClearTick(w,dt);return}if(isChild(w)){idleWander(w,dt*.85,'Playing near home',bedroom(w));return}if(w.role==='Mayor'&&w.phase!=='return'){let hall=globalCivic(),usable=hall&&complete(hall)&&!hall.fire&&!activeHostiles(w.realm);if(w.insideMayorHall&&usable){w.waitReason='Inside '+civicName(hall)+' · managing village';return}let p=usable?buildingEntrance(hall,.9):townLocal(0,2.6);w.waitReason=usable?'Walking to '+civicName(hall):'Managing village at camp';if(walk(w,p,dt)&&usable&&dist2(w,p)<.4){w.angle=Math.atan2(hall.x-w.x,hall.z-w.z);w.insideMayorHall=hall.id;w.waitReason='Inside '+civicName(hall)+' · managing village';clearWorkerRoute(w);uiDirty=true}return}if(w.role==='Idle'&&w.phase!=='return'){idleWander(w,dt);return}
if(workingBuilder(w)&&w.phase!=='return'){if(!ruinBuilderTick(w,dt))builderTick(w,dt);return}
if(w.role==='Miner'&&!w.manualOrder&&w.phase!=='return'&&(assignedWorkplace(w)||w.realm!=='Overworld')){mineWorker(w,dt);return}if(w.role==='Hauler'&&w.phase!=='return'){haulWorker(w,dt);return}
if(advancedWorker(w,dt))return;if(w.role==='Herder'&&w.phase!=='return'){herderTick(w,dt);return}if(w.role==='Fisher'&&w.phase!=='return'){fishWorker(w,dt);return}
if((w.role==='Guard'||w.role==='Archer')&&(w.phase!=='return'||S.events.some(e=>onrealm(e)&&e.hp>0))){if(!w.equip&&S.r.gear>0){S.r.gear--;w.equip=true}
 const threats=S.events.filter(e=>onrealm(e)&&e.hp>0),archer=w.role==='Archer',assigned=archer?assignedWorkplace(w):null;
 let e=defenceEnemy(w,threats.filter(e=>archer||e.kind!=='dragon')),tower=null,range=archer?6:1.6;w.timer=Math.max(0,w.timer-dt);
 if(e){if(w.defenceTarget!==e.id){debugLog('defence','Defender responding',{worker:w.id,name:w.name,role:w.role,enemy:e.id,target:e.attackingBuilding,personalDistance:dist2(w,e),post:assignedWorkplace(w)?.id,postDistance:assignedWorkplace(w)?dist2(assignedWorkplace(w),e):null});w.defenceTarget=e.id;delete w.defenceGoal;delete w.defenceApproach;clearWorkerRoute(w)}w.waitReason='Responding to '+(e.kind==='dragon'?'dragon attack':e.mobType?hostileName(e):'raid');
 if(assigned&&complete(assigned)&&dist2(assigned,e)<=defenceRange(assigned)){let p=buildingEntrance(assigned,.8);if(w.station===assigned.id||walk(w,p,dt)){w.station=assigned.id;tower=assigned;range=defenceRange(tower)}else{w.station=null;return}}
 else {w.station=null;if(dist2(w,e)>range){defenceApproach(w,e,range,dt)}else{delete w.defenceGoal;clearWorkerRoute(w)}}}
 else {if(w.defenceTarget!=null){delete w.defenceTarget;delete w.defenceGoal;clearWorkerRoute(w)}w.waitReason=threats.length?'Protecting village · airborne threat':'Patrolling';if(assigned&&complete(assigned)){if(w.station===assigned.id||walk(w,buildingEntrance(assigned,.8),dt))w.station=assigned.id;return}w.station=null;if(!guardPatrolSafe(w)&&buildings().some(b=>b.hp>0&&['fishdock','harbor'].includes(b.type)&&Math.hypot(b.x-w.x,b.z-w.z)<specs[b.type].size/2+3.5)&&S.elapsed-(w.movedAt??-99)>2){let safe=defaultDefencePatrol(w).sort((a,b)=>dist2(w,a)-dist2(w,b))[0];if(safe){let from={x:w.x,z:w.z};w.x=safe.x;w.z=safe.z;w.lastSafeLand={x:w.x,z:w.z,realm:R()};delete w.guardProgress;clearWorkerRoute(w);debugLog('navigation','Guard recovered from dock exclusion zone',{worker:w.id,from,to:{x:w.x,z:w.z}},'guard-dock-'+w.id,5)}}let rally=militaryState().rally;if(rally&&rally.realm===R()&&walkable(rally.x,rally.z)){w.waitReason='Holding rally point';walk(w,rally,dt);return}let post=guardPost(w),path=(S.patrol.length?S.patrol.filter(p=>p.realm===R()&&(!post||dist2(p,post)<=guardPatrolRadius(post))):defaultDefencePatrol(w)).filter(guardPatrolSafe);if(!path.length)path=defaultDefencePatrol(w);if(!path.length){w.waitReason='Patrol access blocked';if(post){let p=buildingEntrance(post,.8);if(walkable(p.x,p.z))walk(w,p,dt,false)}else idleWander(w,dt,'Patrol access blocked');return}let index=((w.patrol||0)+w.id*3)%path.length,p=path[index];let progress=w.guardProgress;if(!progress||progress.index!==index||dist2(w,progress)> .35)progress=w.guardProgress={index,rev:navRevision,x:w.x,z:w.z,since:S.elapsed};if(S.elapsed-progress.since>7){w.guardStalls=(w.guardStalls||0)+1;if(w.guardStalls>=2){let safe=defaultDefencePatrol(w).sort((a,b)=>dist2(w,a)-dist2(w,b))[0];if(safe){w.x=safe.x;w.z=safe.z;w.guardStalls=0;debugLog('navigation','Recovered isolated guard to patrol street',{worker:w.id})}}}else if(dist2(w,p)<.3)w.guardStalls=0;if(walk(w,p,dt,false)&&dist2(w,p)<.4||w.route===null&&w.routeKey||S.elapsed-progress.since>7){w.patrol=(w.patrol||0)+1;delete w.guardProgress;clearWorkerRoute(w)}return}
 if(e&&dist2(tower||w,e)<=range&&w.timer<=0){if(w.role==='Archer'&&S.r.arrows<=0){w.waitReason='Defending · out of arrows';return;}w.waitReason='Engaging '+(hostileName(e));let power=w.role==='Archer'?(tower?.type==='ballista'?19:8):10;power+=w.equip?5:0;power+=bestLevel('barracks')?2+bestLevel('barracks'):0;power+=tower?3*(levelOf(tower)-1):0;e.hp-=power;debugLog('combat','Defender hit enemy',{worker:w.id,enemy:e.id,damage:power,enemyHP:Math.max(0,e.hp)});worldSound('attack',w,.85);w.attackAt=S.elapsed;w.attackAngle=Math.atan2(e.x-(tower||w).x,e.z-(tower||w).z);w.timer=w.role==='Archer'?1.8:1.1;if(w.role==='Archer'){S.r.arrows--;fx.push({kind:'arrow',x:tower?tower.x:w.x,z:tower?tower.z:w.z,y:tower?ground(tower.x,tower.z)+5:1.5,tx:e.x,tz:e.z,ty:e.kind==='dragon'?6:1,ttl:.42,max:.42})}else if(Math.random()<.15&&e.encounter!=='wanderer')w.hp-=5;if(e.hp<=0){S.kills++;if(e.encounter!=='wanderer')add('gold',e.kind==='dragon'?100:12);if(e.kind==='dragon')add('gems',2);log(e.kind==='dragon'?'Dragon defeated! 100 gold and 2 gems recovered.':'A '+hostileName(e)+' was defeated.');uiDirty=true}}return}
if(w.role==='Firefighter'&&w.phase!=='return'){let b=nearest(w,buildings().filter(b=>b.fire>0&&b.hp>0));if(b&&walk(w,{x:b.x,z:b.z+specs[b.type].size/2},dt))b.fire=Math.max(0,b.fire-dt*.55);else if(!b)walk(w,dropPoint(w),dt);return}
if(w.role==='Smith'&&w.phase!=='return'){let b=assignedWorkplace(w);if(!b)return;if(!smithNeedsProduction()){w.waitReason='Armour and arrow reserves sufficient or storage full';w.timer=0;return} if(walk(w,buildingEntrance(b,.7),dt)){w.timer+=dt;if(w.timer>7){w.timer=0;if(smithGearNeeded()&&can({ore:2,wood:1})&&storageIntakeFree('gear')>=levelOf(b)){pay({ore:2,wood:1});add('gear',levelOf(b));log('Blacksmith crafted armour.')}else if(smithArrowsNeeded()&&can({wood:2})&&storageIntakeFree('arrows')>=5+3*(levelOf(b)-1)){pay({wood:2});add('arrows',5+3*(levelOf(b)-1));log('Blacksmith crafted arrows.')}}}return}
if(w.phase==='return'){let p=dropPoint(w);if(!p){w.waitReason=w.dropChecking?'Checking routes to storage':'Storage route blocked · clear a path or bridge';if(!w.dropChecking)debugLog('worker','No accessible drop-off',{worker:w.id,name:w.name,cargo:w.carry},'drop-blocked-'+w.id,10);return}w.waitReason='Delivering to '+deliveryLabel(p);w.dropAttempted=true;let watch=w.deliveryWatch;if(!watch||dist2(w,watch)>.35||watch.key!==routeKeyFor(p))watch=w.deliveryWatch={x:w.x,z:w.z,key:routeKeyFor(p),since:S.elapsed};if(S.elapsed-watch.since>12){w.dropFailures??={};w.dropFailures[[p.depot||'camp',p.x,p.z].join('|')]=S.elapsed+20;delete w.dropChoice;delete w.deliveryWatch;clearWorkerRoute(w);w.waitReason='Storage route stalled · finding another entrance';debugLog('worker','Delivery approach timed out',{worker:w.id,name:w.name,drop:p},'delivery-retry-'+w.id,5);return}if(walk(w,p,dt,true,p.full)&&dist2(w,p)<.4){delete w.deliveryWatch;if(w.carry){if(p.chest){S.chestOpenedAt=S.elapsed;objectsDirty=true}let depot=buildings().find(b=>b.id===p.depot&&complete(b));if(p.front&&depot)w.angle=Math.atan2(depot.x-w.x,depot.z-w.z);let receipt={},unloaded=depositCargo(w,depot,receipt);if(Object.keys(receipt.gains).length){debugLog('worker','Delivery completed',{worker:w.id,name:w.name,cargo:receipt.gains,storage:deliveryLabel(p)});w.lastDeliveryAt=S.elapsed;S.harvest++;worldSound('deposit',w,.6)}if(!unloaded)return;if(receipt.gains.animals){let pen=assignedWorkplace(w);if(pen){pen.animals=Math.min(5+5*levelOf(pen),(pen.animals||0)+1);objectsDirty=true}}}w.carry=null;delete w.fishCargo;w.phase='seek';w.target=null;w.timer=0;w.waitReason=null;delete w.dropChoice;delete w.dropRetry;delete w.dropFailures;delete w.dropAttempted;uiDirty=true;finishManual(w)}return}
let role=w.role;if(![...WILD_ROLES,'Herder','Farmer'].includes(role))return;if(role==='Herder'){let pen=assignedWorkplace(w);if(!pen||(pen.animals||0)>=5+5*levelOf(pen))return;}
let storageState={},candidates=gatheringCandidates(w,role,storageState);
if(w.manualOrder&&!candidates.length){finishManual(w);uiDirty=true;return}
if(!w.target?.approach||!candidates.find(n=>n.id===w.target.id)){w.target=nextGatheringJob(w,candidates);w.timer=0;w.phase='seek'}if(!w.target){if(storageState.limited){w.waitReason='Not enough room for an available harvest · check material limits';return}if(w.manualOrder&&!nightHours()){
 w.manualBlockedSince??=S.elapsed;
 if(S.elapsed-w.manualBlockedSince>20){
  manualHarvestScan=null;
  delete w.manualBlockedSince;finishManual(w);toast('No safe gathering route. Clear a path or try another worker.');uiDirty=true;return
 }
}if(!routedWildJob(w))w.waitReason=candidates.length?'Searching for a reachable resource · retrying':'No available resources for this job';debugLog('worker',w.waitReason,{worker:w.id,name:w.name,role:w.role,candidates:candidates.length},'gather-wait-'+w.id,12);return}w.waitReason=null;w.idleGoal=null;if(role==='Herder'){let p=candidates.find(n=>n.id===w.target.id);if(p)w.target=p}let arrived=gatherTravel(w,dt);if(arrived){delete w.manualBlockedSince;w.phase='work';w.waitReason=w.target.type==='wood'?'Chopping timber':w.target.type==='food'?'Gathering food':'Mining surface deposit';w.timer+=dt*(role==='Farmer'?cropRate():1);if(w.timer>=((role==='Farmer'&&w.target.building)?2.4/(1+.20*(levelOf(assignedWorkplace(w)||{level:1})-1)):2.4)){let t=w.target,cargo=gatheringOutput(t);const limit=storageGatherFailure(cargo);
if(limit){w.waitReason=limit;w.timer=2.4;return}
w.carry=cargo;if(t.building==='treefarm'){let b=buildings().find(b=>'b'+b.id===t.id);if(b){b.timberReady=S.elapsed+3*DAY_SECONDS;objectsDirty=true}}else if(!t.building){depleteNode(t,!!w.manualOrder)}markCarriedSource(w.carry,t.type==='food'&&!t.building?(w.manualOrder?'brush':'berries'):t.type);debugLog('worker','Resource gathered',{worker:w.id,name:w.name,cargo:{...w.carry},target:t.id});delete w.gatherWatch;w.phase='return';w.timer=0;w.target=null}}}
const NEXT_WANDER_MIN=1.8,NEXT_WANDER_SPREAD=1.4,FIRST_HOSTILE_WAIT=.14;
function readyDefence(){
 if(R()!=='Overworld')return null;
 let guard=localAdults().find(w=>w.role==='Guard'&&w.hp>0&&!w.regionalDuty&&!w.boatTrip&&!w.ferryOrder&&!w.clearOrder&&!w.manualOrder&&
  S.buildings.some(b=>b.id===w.workplaceId&&b.realm==='Overworld'&&b.type==='barracks'&&complete(b)));
 return guard&&!progressLock('barracks')?guard:null
}
function hostileSchedule(){
 let g=S.hostileSchedule;
 if(g?.version!==2)g=S.hostileSchedule={version:2,ready:false,nextMob:null,nextRaid:null};
 return g
}
function introductoryDefence(){return !(S.kills>0||S.progression?.goals?.defence||S.progression?.chapter>0)}
function hostileTick(){
 if(R()!=='Overworld')return null;
 let guard=readyDefence(),g=hostileSchedule(),now=calendarNow(),interval=difficultySettings().interval;
 if(!guard){g.ready=false;return null}
 let starter=introductoryDefence();
 if(!g.ready){
  g.ready=true;
  g.nextMob=now+(starter?FIRST_HOSTILE_WAIT:NEXT_WANDER_MIN*interval);
  g.nextRaid=now+5*interval;
  if(!g.announced){g.announced=true;log('Barracks staffed. '+(starter?'A single zombie will approach soon.':'Wandering zombies may appear near the frontier.'))}
 }
 if(activeHostiles())return guard;
 if(!starter&&chapterIndex()>=1&&now>=(g.nextRaid??Infinity)){
  if(startEvent(chapterIndex()>=2&&Math.random()<.2?'dragon':'raid','scheduled-raid',guard)){
   g.nextRaid=now+(4+Math.random()*3)*interval;
   g.nextMob=Math.max(g.nextMob||0,now+1)
  }else g.nextRaid=now+.15;
  return guard
 }
 if(now>=(g.nextMob??Infinity)){
  if(startEvent('mob',starter?'starter':'wanderer',guard)){
   g.nextMob=now+(NEXT_WANDER_MIN+Math.random()*NEXT_WANDER_SPREAD)*interval;
   g.nextRaid=Math.max(g.nextRaid||0,now+.75)
  }else g.nextMob=now+.1
 }
 return guard
}
function hostileName(e){return e.kind==='dragon'?'dragon':e.mobType||'raider'}
function hostileSpawn(){let c=townPosition(),def=workers().filter(w=>['Guard','Archer'].includes(w.role)&&w.hp>0),anchor=def.length?nearest(c,def):c,points=[];for(let radius of [8,11,14,17])for(let i=0;i<24;i++){let a=i*Math.PI/12,x=Math.round(anchor.x+Math.sin(a)*radius),z=Math.round(anchor.z+Math.cos(a)*radius);if(!inside(x,z)||!walkable(x,z,null,true)||buildings().some(b=>b.hp>0&&dist2(b,{x,z})<specs[b.type].size/2+1))continue;points.push({x,z})}points.sort((a,b)=>Number(own(a.x,a.z))-Number(own(b.x,b.z))||dist2(anchor,a)-dist2(anchor,b));return points.length?points[Math.floor(Math.random()*Math.min(8,points.length))]:null}
function scheduledMobSpawn(guard,starter){
 let barracks=assignedWorkplace(guard),fallback=barracks&&buildingEntrance(barracks,.8);
 let from=walkable(guard.x,guard.z)?guard:fallback;
 if(!from||!walkable(from.x,from.z))return null;
 let spots=[];
 for(let r of starter?[6,8,4,10]:[10,12,8])for(let i=0;i<20;i++){
  let a=Math.PI*i/10,p={x:Math.round(from.x+r*Math.cos(a)),z:Math.round(from.z+r*Math.sin(a))};
  if(!walkable(p.x,p.z)||buildings().some(b=>b.hp>0&&dist2(p,b)<specs[b.type].size/2+1))continue;
  spots.push(p)
 }
 spots.sort((a,b)=> (starter?0:Number(own(a.x,a.z))-Number(own(b.x,b.z)))||Math.abs(dist2(a,from)-(starter?6:10))-Math.abs(dist2(b,from)-(starter?6:10)));
 let direct=spots.find(p=>segmentClear(p.x,p.z,from.x,from.z,true));
 if(direct)return direct;
 // A bend in the street must not stall the first defence quest forever.
 // Probe at most four shared navigation tickets per attempt; the spawn timer retries later.
 for(let p of spots.slice(0,4)){
  let probe={...p,kind:'raid'};
  let ticket=requestLandRoute(probe,from);
  if(ticket?.done&&ticket.result?.final&&ticket.result.route.length<=70)return p
 }
 return null
}
function startEvent(kind,encounter,guard){
 if(R()!=='Overworld')return toast('World raids happen in the Overworld.');
 if(activeHostiles())return toast('An attack is already active.');
 if(!guard||!['starter','wanderer','scheduled-raid'].includes(encounter))return false;
 let planned=encounter==='starter'||encounter==='wanderer';
 let spawn=planned?scheduledMobSpawn(guard,encounter==='starter'):hostileSpawn();
 if(!spawn){debugLog('combat','Spawn failed: no accessible location',{},'spawn-failed',10);return false}
 debugLog('combat','Encounter started',{kind,encounter,spawn,defenders:workers().filter(w=>['Guard','Archer'].includes(w.role)).map(w=>({id:w.id,role:w.role,x:w.x,z:w.z}))});
 worldSound('alert');
 let n=planned?1:kind==='mob'?(chapterIndex()===0?1:1+Math.floor(Math.random()*2)):kind==='dragon'?1:Math.min([3,5,7,10,15,20][kingdomState().rank],2+Math.floor(S.workers.length/3));
 for(let i=0;i<n;i++){
  let hp=kind==='dragon'?125:encounter==='wanderer'?27:kind==='mob'?20:35;
  S.events.push({id:S.seq++,realm:R(),kind:kind==='mob'?'raid':kind,mobType:planned?'zombie':kind==='mob'?chooseMob():null,x:spawn.x,z:spawn.z,hp,maxhp:hp,timer:0,age:0,angle:0,...(encounter?{encounter,origin:spawn}:{})})
 }
 for(let w of workers().filter(w=>['Guard','Archer'].includes(w.role))){delete w.defenceTarget;delete w.defenceGoal;clearWorkerRoute(w);w.waitReason='Alert · responding to hostile threat'}
 log(encounter==='starter'?'A single zombie is approaching. The Guard will respond.':encounter==='wanderer'?'A wandering zombie was spotted at the frontier.':kind==='mob'?'Hostile creatures spotted near the village!':kind==='dragon'?'A fire dragon has been sighted!':'Raiders spotted at the frontier!');
 toast(planned?'Zombie spotted · Guard responding':kind==='mob'?'HOSTILE MOB — defenders responding':kind==='dragon'?'DRAGON ATTACK — station archers and protect your homes!':'RAID — defenders responding');uiDirty=true;return true
}
function retireScheduledThreat(e,reason){
 e.hp=0;clearWorkerRoute(e);objectsDirty=uiDirty=true;
 if(reason)log(reason)
}
function wanderingZombieTick(e,dt,guard){
 let starter=e.encounter==='starter',origin=e.origin||{x:e.x,z:e.z},leash=starter?15:12;
 if(e.age>(starter?100:75)||dist2(e,origin)>leash){retireScheduledThreat(e,'The zombie wandered away.');return}
 let exposed=w=>w.hp>0&&!isChild(w)&&!w.insideMineId&&!w.insideMayorHall&&!w.boatTrip&&!w.regionalDuty&&w.sleepState!=='indoors'&&walkable(w.x,w.z);
 let nearby=workers().filter(w=>exposed(w)&&dist2(w,origin)<=leash&&dist2(w,e)<=(starter?8:3.4));
 let target=starter?nearby.find(w=>w===guard):nearest(e,nearby);
 if(target){
  let distance=dist2(e,target);
  if(distance>1.37||!segmentClear(e.x,e.z,target.x,target.z,true)){
   if(!e.mobGoal||dist2(e.mobGoal,target)>1.1){e.mobGoal={x:target.x,z:target.z};clearWorkerRoute(e)}
   walk(e,e.mobGoal,dt*.68,false)
  }else if(e.timer<=0){
   e.attackAt=S.elapsed;e.timer=2.8;e.angle=Math.atan2(target.x-e.x,target.z-e.z);
   let left=target.hp-(starter?3:8)*difficultySettings().damage*(target.equip?.72:1);
   if(starter)target.hp=Math.max(1,left);
   else if(left<=0){
    if(!loseVillagerToWanderer(target,e)){target.hp=1;retireScheduledThreat(e,'The last resident escaped the zombie.')}
   }else target.hp=left;
   uiDirty=true
  }
  return
 }
 if(!e.mobGoal||S.elapsed>=(e.roamAt||0)||dist2(e,e.mobGoal)<.3){
  e.roamAt=S.elapsed+4;
  let choices=[];
  for(let i=0;i<8;i++){
   let a=Math.PI*i/4,p={x:origin.x+Math.cos(a)*2.8,z:origin.z+Math.sin(a)*2.8};
   if(walkable(p.x,p.z)&&segmentClear(e.x,e.z,p.x,p.z,true))choices.push(p)
  }
  e.mobGoal=choices.length?choices[Math.floor(Math.random()*choices.length)]:origin;
  clearWorkerRoute(e)
 }
 walk(e,e.mobGoal,dt*.39,false)
}
function buildingIncident(b,cause,detail){debugLog('damage',detail,{building:b.id,type:b.type,hp:b.hp,cause,x:b.x,z:b.z});b.lastIncident={cause,detail,day:S.day,time:S.time};if(b.hp<=0){b.destroyedBy={...b.lastIncident};b.fire=0;delete b.upgrade}uiDirty=true}
function incidentTime(i){let h=Math.floor(i.time||0)%24,m=Math.floor(((i.time||0)%1)*60);return 'Day '+i.day+' · '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')}
function buildingIncidentInfo(b){let i=b.hp<=0?b.destroyedBy:b.lastIncident;if(!i)return b.hp<=0?'<div class="upgrade-box"><b>Cause unknown</b><p class="muted">This building was destroyed before incident tracking was introduced.</p></div>':'';return '<div class="upgrade-box"><b>'+escapeText(i.cause)+'</b><p>'+escapeText(i.detail)+'</p><p class="muted">'+incidentTime(i)+'</p>'+(b.hp<=0?'<p class="muted">The structure is no longer usable. Clear the ruins to build again.</p>':'')+'</div>'}
function eventTick(dt,guard){let lostProtection=false;for(let e of S.events.filter(e=>e.realm===R()&&e.hp>0)){e.age+=dt;e.timer-=dt;if(e.encounter&&(!guard||guard.hp<=0||guard.role!=='Guard')){retireScheduledThreat(e,lostProtection?'':'The threat withdrew while the Barracks had no available Guard.');lostProtection=true;continue}if(e.encounter==='starter'||e.encounter==='wanderer'){wanderingZombieTick(e,dt,guard);continue}if(mobCombat(e,dt))continue;let targets=buildings().filter(b=>b.hp>0);let t=nearest(e,targets);let p=t||{x:0,z:0};if(e.kind==='dragon'){let a=e.age*.7;e.x=p.x+Math.cos(a)*6;e.z=p.z+Math.sin(a)*6;e.angle=-a;if(e.timer<=0){e.timer=5.5;if(t){t.fire=Math.max(t.fire,.75);t.hp=Math.max(0,t.hp-9/(1+.3*(levelOf(t)-1)));t.fireOrigin='Dragon attack';buildingIncident(t,'Dragon attack',t.hp<=0?'Destroyed directly by dragon fire.':'Struck by a dragon and set alight.');if(t.hp===0){t.fire=0;navRevision++;log(`${specs[t.type].name} destroyed by dragon fire.`)}fx.push({kind:'fire',x:e.x,z:e.z,y:6,tx:t.x,tz:t.z,ty:1.2,ttl:.9,max:.9});log(`Dragon set ${specs[t.type].name.toLowerCase()} alight!`);objectsDirty=true}else S.r.wood=Math.max(0,S.r.wood-2)}if(e.age>48){e.hp=0;log('The dragon flew away. Repair the damage.')}}else{if(t){let wall=nearest(e,targets.filter(b=>['wall','gate'].includes(b.type)&&dist2(b,e)<3));if(wall)p=wall}if((dist2(e,p)<(t?specs[p.type].size/2+1.5:1.5)||walk(e,p,dt*.57))&&e.timer<=0&&dist2(e,p)<(t?specs[p.type].size/2+1.5:1.5)){e.timer=3.2;e.attackAt=S.elapsed;e.attackingBuilding=t?p.id:null;if(t){p.hp=Math.max(0,p.hp-(e.mobType?3:12)*difficultySettings().damage/(1+.35*(levelOf(p)-1)));buildingIncident(p,e.mobType?'Hostile mob attack':'Raider attack',p.hp<=0?'Destroyed by '+hostileName(e)+'.':'Damaged by '+hostileName(e)+'.');if(p.hp===0){navRevision++;log(`${specs[p.type].name} destroyed by raiders.`)};objectsDirty=true}else{S.r.gold=Math.max(0,S.r.gold-5);S.r.food=Math.max(0,S.r.food-2)}}if(e.age>(e.mobType?110:65)){e.hp=0;log(e.mobType?'The hostile creature wandered away.':'Surviving raiders withdrew.')}}}S.events=S.events.filter(e=>e.hp>0)}
function separateWorkers(dt){let list=workers().filter(w=>!portalDuty(w)&&!w.insideMineId&&!w.boatTrip&&!w.station&&!['indoors','camp'].includes(w.sleepState));if(traderVisible())list.push(S.trader);let bins=new Map();for(let i=0;i<list.length;i++){let w=list[i],k=Math.floor(w.x/2)+','+Math.floor(w.z/2);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i)}for(let i=0;i<list.length;i++){let a=list[i],cx=Math.floor(a.x/2),cz=Math.floor(a.z/2),near=[];for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++)for(let j of bins.get(x+','+z)||[])if(j>i)near.push(j);near.sort((a,b)=>a-b);for(let j of near){let b=list[j],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d>=.53)continue;let moving=w=>S.elapsed-(w.movedAt??-99)<.1&&!!w.route?.length;for(let [w,other,sign] of [[a,b,-1],[b,a,1]]){if(w.kind==='trader'&&w.phase==='trading')continue;if(w.herd||w.leisureUntil>S.elapsed||w.idleGoal&&!moving(w)||w.role==='Builder'&&(w.buildProbe||S.elapsed-(w.workingAt??-99)<.15))continue;let active=moving(w),push=Math.min(dt*.8,Math.max(0,(.53-d)*.22)),vx=d>.001?dx/d*sign:Math.cos((a.id+b.id)*2.4)*sign,vz=d>.001?dz/d*sign:Math.sin((a.id+b.id)*2.4)*sign;if(active){let next=w.route[0],mx=next.x-w.x,mz=next.z-w.z,mag=Math.hypot(mx,mz);if(mag<.001)continue;mx/=mag;mz/=mag;let side=vx*mz-vz*mx;if(Math.abs(side)<.05)side=1;vx=mz*Math.sign(side);vz=-mx*Math.sign(side);push=Math.min(push,dt*.4)}let x=w.x+vx*push,z=w.z+vz*push;if(segmentClear(w.x,w.z,x,z)){w.x=x;w.z=z}}}}}
// On narrow bridges agents can pass through each other briefly rather than mutually blocking.
// The merchant is not a villager: no housing, rations or worker assignment.
function traderHere(){return R()==='Overworld'&&!nightHours()&&S.trader?.phase==='trading'&&S.trader.realm===R()}
function traderVisible(){return R()==='Overworld'&&S.trader?.realm===R()}
function traderLabel(){if(R()!=='Overworld')return 'Visits the Overworld only';let t=S.trader;if(t?.phase==='camping')return 'Camping outside town · trade resumes after sunrise';if(t?.phase==='campWalk')return 'Heading to camp · trade closed';if(t?.phase==='waitingDawn')return 'Sheltering until daylight · trade closed';if(t?.phase==='campReturn')return 'Returning from camp · walking to the trading spot';if(!t&&nightHours())return 'No visits after bedtime';if(!t)return S.nextMerchant<=S.elapsed?'Searching for a safe road':'Next visit expected in '+Math.max(1,Math.ceil((S.nextMerchant-S.elapsed)/DAY_SECONDS))+' game day(s)';return t.phase==='arriving'?'Walking into town':t.phase==='trading'?(t.specialist?t.specialist+' visiting · available to trade':t.roamGoal?'Exploring the village · available to trade':'Trading in town'):t.phase==='leaving'?'Departing the village':'Waiting for a clear route'}
function traderStops(){let markets=buildings().filter(b=>b.type==='market'&&complete(b));let p=[];for(let b of markets){let d=specs[b.type].size/2+1;for(let [dx,dz] of [[0,d],[d,0],[-d,0],[0,-d]])p.push({x:b.x+dx,z:b.z+dz})}p.push(...[[0,2.6],[2.6,0],[-2.6,0],[0,-2.6]].map(([x,z])=>townLocal(x,z)));return p.filter(p=>own(p.x,p.z)&&walkable(p.x,p.z))}
function traderEntrances(){let p=[];for(let x of [0,-6,6,-14,14,-22,22,-32,32])p.push({x,z:MIN+2});for(let z of [-8,-18,-28,0])p.push({x:MAX-2,z},{x:MIN+2,z});return p.filter(p=>walkable(p.x,p.z))}
const CLAIM_TRADER_DELAY=8;
let claimTraderCheckState,claimTraderCheckAt=-Infinity;
function syncClaimTrader(){
 const story=S.progression??={},pending=story.claimTrader;
 if(S.owned.Overworld.length>1){
  if(pending){
   if(!S.trader&&Number.isFinite(pending.previousDue))S.nextMerchant=Math.max(S.elapsed,pending.previousDue);
   delete story.claimTrader;uiDirty=true;
  }
  return false
 }
 if(pending)return true;
 if(claimTraderCheckState===S&&S.elapsed<claimTraderCheckAt)return false;
 claimTraderCheckState=S;claimTraderCheckAt=S.elapsed+1;
 if(chapterIndex()!==0||activeQuest()?.id!=='territory')return false;
 story.claimTrader={previousDue:Number.isFinite(S.nextMerchant)?S.nextMerchant:S.elapsed+visitDelay(2,3)};
 if(!S.trader)S.nextMerchant=Math.min(story.claimTrader.previousDue,S.elapsed+CLAIM_TRADER_DELAY);
 return true
}
function beginVisit(){if(R()!=='Overworld'||S.trader)return false;let stops=traderStops(),entries=traderEntrances();for(let stop of stops){let candidates=entries.slice().sort((a,b)=>dist2(a,stop)-dist2(b,stop));for(let entry of candidates){let t={id:S.seq,kind:'trader',role:'Trader',...identity(),realm:'Overworld',phase:'arriving',x:entry.x,z:entry.z,entry:{...entry},stop:{...stop},angle:0,walkDistance:0,arrivalStart:S.elapsed,routeKey:null,route:null,saleGoldSpent:0};let route=pathfind(t,stop);if(!route||!route.length)continue;S.seq++;t.route=route;t.routeKey=null;S.trader=t;S.tutorialTraderUsed=true;log('A wandering trader is approaching the village.');if(!S.progression?.claimTrader)toast('A trader is on the road. Select the merchant marker to follow.');return true}}S.nextMerchant=S.elapsed+DAY_SECONDS*.5;log('The trader could not find a safe route. Open a gate or clear a path.');return false}
function endVisit(){S.trader=null;S.nextMerchant=S.elapsed+visitDelay(2,3);log('The wandering trader left the region.');if(selected?.kind==='trader')selected=null;uiDirty=true}
function traderRoam(t,dt){if(t.roamGoal){if(walk(t,t.roamGoal,dt*.63)||S.elapsed>(t.roamDeadline??0)){t.roamGoal=null;t.routeKey=null;t.roamNext=S.elapsed+5+Math.random()*7}return}if(S.elapsed<(t.roamNext??0))return;let choices=[];for(let b of buildings().filter(complete)){let q=specs[b.type].size/2+1.15;for(let [dx,dz] of [[q,0],[-q,0],[0,q],[0,-q]])choices.push({x:b.x+dx,z:b.z+dz})}for(let i=0;i<16;i++){let a=Math.random()*Math.PI*2,d=3+Math.random()*6;choices.push({x:Math.round(t.stop.x+Math.sin(a)*d),z:Math.round(t.stop.z+Math.cos(a)*d)})}choices=choices.filter(p=>own(p.x,p.z)&&walkable(p.x,p.z)&&dist2(t,p)>1.8&&dist2(t,p)<18).sort(()=>Math.random()-.5);for(let p of choices.slice(0,10)){let route=pathfind(t,p);if(route?.length){t.roamGoal=p;t.route=route;t.routeKey=null;t.roamDeadline=S.elapsed+35;return}}t.roamNext=S.elapsed+5}
function merchantCampSafe(p){
 if(!p||activeHostiles('Overworld')||S.buildings.some(b=>b.hp>0&&b.realm==='Overworld'&&b.fire>0&&dist2(p,b)<10))return false;
 const y=ground(p.x,p.z);
 return [[0,0],[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]].every(([dx,dz])=>{
  const x=p.x+dx,z=p.z+dz;
  return inside(x,z)&&!own(x,z)&&!wet(x,z)&&walkable(x,z)&&Math.abs(ground(x,z)-y)<.42&&!pathAt(x,z)
 })
}
function merchantCampSite(t){
 const c=townPosition(),spots=[];
 for(let r=9;r<=23;r+=2)for(let i=0;i<16;i++){
  const p={x:Math.round(c.x+Math.sin(i*Math.PI/8)*r),z:Math.round(c.z+Math.cos(i*Math.PI/8)*r)};
  if(merchantCampSafe(p))spots.push(p)
 }
 spots.sort((a,b)=>dist2(t,a)-dist2(t,b)||a.x-b.x||a.z-b.z);
 return spots.slice(0,8).find(p=>exactRoute(t,p))||null
}
function merchantBeginCamp(t,holding){
 t.roamGoal=null;clearWorkerRoute(t);t.campPoint=merchantCampSite(t);
 t.campClock=S.elapsed;t.phase=t.campPoint?'campWalk':holding?'waitingDawn':'leaving';
 if(t.phase==='leaving')t.departureStart=S.elapsed;
 uiDirty=true
}
function merchantNightTick(t,holding,dt){
 const sleeping=nightHours(),camp=['campWalk','camping','waitingDawn','campReturn'].includes(t.phase);
 if(sleeping&&Number.isFinite(t.leaveAt)&&(camp||t.phase==='trading'))t.leaveAt+=dt;
 if(!camp&&!(sleeping&&['arriving','trading'].includes(t.phase)))return false;
 if(sleeping){
  if(!camp||t.phase==='campReturn')merchantBeginCamp(t,holding);
  if(t.phase==='camping'&&!merchantCampSafe(t.campPoint)){delete t.campPoint;t.phase=holding?'waitingDawn':'leaving';t.departureStart=S.elapsed}
  if(t.phase==='campWalk'){
   if(!merchantCampSafe(t.campPoint)||S.elapsed-t.campClock>35){t.phase=holding?'waitingDawn':'leaving';t.departureStart=S.elapsed;delete t.campPoint;clearWorkerRoute(t)}
   else if(walk(t,t.campPoint,dt*.82,false)&&dist2(t,t.campPoint)<.45){t.phase='camping';uiDirty=true;log('The trader pitched a tent outside town.')}
  }
  return true
 }
 if(t.phase!=='campReturn'){
  delete t.campPoint;t.phase='campReturn';t.campClock=S.elapsed;t.campRetryAt=0;t.campDestination=null;clearWorkerRoute(t);uiDirty=true
 }
 if(!t.campDestination||S.elapsed-t.campClock>35){
  if(S.elapsed<(t.campRetryAt||0))return true;
  const stops=traderStops();if(stops.some(p=>dist2(p,t.stop)<.1))stops.unshift(t.stop);
  t.campDestination=stops.find(p=>exactRoute(t,p))||null;t.campClock=S.elapsed;t.campRetryAt=S.elapsed+6;clearWorkerRoute(t);
  if(!t.campDestination&&!holding){t.phase='leaving';t.departureStart=S.elapsed;return true}
 }
 if(t.campDestination&&walk(t,t.campDestination,dt*.82,false)&&dist2(t,t.campDestination)<.45){
  t.stop=t.campDestination;delete t.campDestination;delete t.campClock;delete t.campRetryAt;
  t.phase='trading';t.roamNext=S.elapsed+5;clearWorkerRoute(t);
  if(!Number.isFinite(t.leaveAt)){lifeVisit(t);t.leaveAt=S.elapsed+visitDelay(.75,1.25)}
  log('The wandering trader returned at daylight and reopened for trade.');toast('Trader back in town · open Trading.');uiDirty=true
 }
 return true
}
function drawMerchantTent(){
 const t=S.trader,p=t?.campPoint;if(R()!=='Overworld'||t?.phase!=='camping'||!p||!dynamicVisible(p.x,p.z,2))return;
 const start=v.length;yOffset=0;
 cube(0,.025,0,1.72,.065,1.42,'#715b3e');
 // An A-frame canvas ridge, built with a few stepped voxel folds.
 for(let j=0;j<5;j++)for(let side of [-1,1])cube(side*(.72-j*.145),.12+j*.18,0,.235,.21,1.50,j%2?'#987960':'#b19375');
 cube(0,.05,-.66,.67,.65,.08,'#785c47');cube(0,.06,.65,.40,.48,.08,'#3b332e');
 cube(0,1.025,0,.085,.088,1.61,'#594332');cube(.80,.04,.49,.21,.18,.25,'#72563b');
 transformGeometry(start,p.x,ground(p.x,p.z),p.z,0);yOffset=0
}
function traderTick(dt){if(R()!=='Overworld'){S.nextMerchant+=dt;if(S.trader){let t=S.trader;for(let k of ['leaveAt','arrivalStart','retryAt','departureStart','roamNext','roamDeadline','campClock','campRetryAt'])if(Number.isFinite(t[k]))t[k]+=dt}return}const holding=syncClaimTrader();let t=S.trader;if(!t){if(!nightHours()&&S.elapsed>=S.nextMerchant)beginVisit();return}
 if(merchantNightTick(t,holding,dt))return;
 if(holding&&!nightHours()&&t.phase==='leaving'&&!t.claimTriedReturn){
  t.claimTriedReturn=true;t.phase='arriving';t.arrivalStart=S.elapsed;t.routeKey=null;t.roamGoal=null;
 }
 if(t.phase==='arriving'){if(walk(t,t.stop,dt*.82)&&dist2(t,t.stop)<.45){t.phase='trading';if(!t.claimTriedReturn)lifeVisit(t);t.leaveAt=S.elapsed+visitDelay(.75,1.25);t.roamNext=S.elapsed+5;t.routeKey=null;log('The wandering trader has arrived and opened for trade.');toast('Trader in town — select the blue merchant or open Trading.');return}if(S.elapsed-t.arrivalStart>DAY_SECONDS*1.5){t.phase='leaving';t.departureStart=S.elapsed;t.routeKey=null;log('The trader could not reach the trading spot and is turning back.')}return}if(t.phase==='trading'){if(!holding&&S.elapsed>=t.leaveAt){t.phase='leaving';t.departureStart=S.elapsed;t.routeKey=null;t.roamGoal=null;log('The trader packed up and is heading out.')}else traderRoam(t,dt);return}if(t.phase==='leaving'){if(S.elapsed-(t.departureStart??S.elapsed)>180&&S.elapsed-(t.movedAt??t.departureStart??S.elapsed)>45){debugLog('navigation','Stuck merchant departed after timeout',{id:t.id,x:t.x,z:t.z});endVisit();if(holding)S.nextMerchant=S.elapsed+60;return}if(walk(t,t.entry,dt*.82)&&dist2(t,t.entry)<.45){endVisit();return}if(S.elapsed-t.departureStart>DAY_SECONDS&&S.elapsed>=(t.retryAt||0)){t.retryAt=S.elapsed+12;for(let p of traderEntrances().sort((a,b)=>dist2(a,t)-dist2(b,t))){let route=pathfind(t,p);if(route){t.entry={...p};t.routeKey=null;break}}}}}
window.focusTrader=()=>{if(!traderVisible())return toast('The trader is not in this realm.');let t=S.trader;target=[t.x,Math.max(0,ground(t.x,t.z)),t.z];distance=12;selected={kind:'trader'};mode=null;closeModal();renderUI()};
window.openTrader=()=>tradeUI();
function beginCalendarDay(){S.day++;advancedDay();seasonDay();villageMilestones();communityDay();for(let b of S.buildings.filter(b=>b.type==='pen'&&complete(b))){let l=levelOf(b),count=b.animals||0;if(count>=2){add('food',Math.floor(count/2)*l);if(l>=2&&count<5+5*l&&S.day%(l===3?2:3)===0){let kinds=penKinds(b),pair=kinds.find(k=>kinds.filter(a=>a===k).length>=2);if(pair){kinds.push(pair);b.animals=kinds.length;log('A new '+pair+' was born in the animal pen.')}}}}let food=Math.ceil((adults().length*2+S.workers.filter(isChild).length)*(seasonName()==='Winter'?1.25:1));S.r.food=Math.max(0,S.r.food-food);if(S.r.food===0)log('Food shortage: gather food before inviting more settlers.');else add('gold',S.buildings.filter(b=>complete(b)&&['house','hall','civic'].includes(b.type)).reduce((n,b)=>n+(b.type==='house'?4*levelOf(b):4*(levelOf(b)-1)),0));log('Day '+S.day+' begins. '+food+' food consumed.');lifeDay()}
function advanceClock(dt){let before=lampsOn(),remaining=dt;while(remaining>1e-8){let rate=nightHours()?NIGHT_RATE:DAY_RATE,bound=S.time<SUNRISE?SUNRISE:S.time<BEDTIME?BEDTIME:24;let to=(bound-S.time)/rate;if(remaining+1e-8>=to){S.time=bound;remaining=Math.max(0,remaining-to);if(bound===24){S.time=0;beginCalendarDay()}}else{S.time+=remaining*rate;remaining=0}}if(before!==lampsOn())objectsDirty=true}
function sleepReadiness(){let people=workers().filter(w=>w.hp>0),hostiles=activeHostiles(),fire=buildings().some(b=>b.hp>0&&b.fire>0),danger=hostiles||fire,asleep=people.filter(w=>['indoors','camp'].includes(w.sleepState)).length;return {total:people.length,asleep,danger,hostiles,fire,ready:nightHours()&&people.length>0&&asleep===people.length&&!danger}}
function skipNight(){let r=sleepReadiness();if(!r.ready)return false;let beforeMidnight=S.time>=BEDTIME,skipped=(beforeMidnight?24-S.time+SUNRISE:SUNRISE-S.time)/NIGHT_RATE;
 for(let id of Object.keys(S.depleted))if(S.depleted[id]>S.elapsed)S.depleted[id]=Math.max(S.elapsed+.001,S.depleted[id]-skipped);
 for(let b of S.buildings)if(b.type==='treefarm'&&b.timberReady>S.elapsed)b.timberReady=Math.max(S.elapsed,b.timberReady-skipped);
 for(let k of ['nextMerchant','nextEvent'])if(S[k]>S.elapsed)S[k]=Math.max(S.elapsed,S[k]-skipped);
 if(S.trader?.phase==='trading'&&S.trader.leaveAt>S.elapsed)S.trader.leaveAt=Math.max(S.elapsed,S.trader.leaveAt-skipped);
 if(beforeMidnight)beginCalendarDay();S.time=SUNRISE;
 for(let w of S.workers){delete w.sleepState;delete w.sleepHome;delete w.sleepSince;delete w.sleepFallback;clearWorkerRoute(w)}
 objectsDirty=true;navRevision++;log('The village rested until sunrise.');saveGame(true);return true
}
window.skipVillageNight=()=>{if(skipNight()){renderUI();toast('Good morning! Day '+S.day+' · 06:00')}else toast(activeHostiles()?'Cannot skip night · hostile threat active':'Wait until everyone is asleep and the village is safe.')};
window.toggleAutoNight=()=>{S.autoSkipNight=!S.autoSkipNight;saveGame(true);renderClock()};
function formatWorldTime(hour){let min=Math.floor((hour%24+24)%24*60+1e-6)%1440;return String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0')}
function renderClock(){let r=sleepReadiness(),night=nightHours(),phase=night?'Night':S.time>=SUNSET?'Evening':'Daylight';$('day').textContent='Day '+S.day+' · '+['Spring','Summer','Autumn','Winter'][Math.floor((S.day-1)/7)%4];$('clock').textContent=formatWorldTime(S.time);$('dayPhase').textContent=phase+' · '+weatherType()+' · '+(night?'Sunrise 06:00':S.time>=SUNSET?'Bedtime 21:00':'Sunset 19:00');
 const auto=$('autoNight'),skip=$('skipNight'),on=!!S.autoSkipNight,label='Auto-skip: '+(on?'On':'Off'),pressed=String(on),status=night?(r.hostiles?'Night skip blocked · hostiles active':r.fire?'Night skip blocked · fire':r.asleep+'/'+r.total+' asleep'):'Bedtime 21:00';
 if($('autoNightLabel').textContent!==label)$('autoNightLabel').textContent=label;
 auto.title='Auto-skip night: '+(on?'On':'Off');auto.classList.toggle('active',on);
 if(auto.getAttribute('aria-pressed')!==pressed)auto.setAttribute('aria-pressed',pressed);
 if(!r.ready&&document.activeElement===skip)auto.focus({preventScroll:true});
 skip.hidden=!r.ready;skip.disabled=!r.ready;
 if($('sleepStatus').textContent!==status)$('sleepStatus').textContent=status
}
let jobSyncAt=-Infinity,jobSyncState=null;
/* The player is the decision-maker; residents and appointed officials bring requests. */
function councilState(){let c=S.council??={nextDay:Math.max(2,S.day+1),serial:0,history:[],pending:null};c.history??=[];return c}
function councilAdults(){return adults().filter(w=>w.realm==='Overworld'&&w.hp>0)}
function councilNeedsRations(people=councilAdults()){return people.length>=2&&S.r.food<people.length*5}
function councilPendingForPresentation(c){
 const p=c.pending;
 if(p?.type!=='rations'||p.shown||councilNeedsRations())return p;
 // Stock recovered before anyone saw the warning. Keep the usual council cadence
 // and do not add a decision to the history on the player's behalf.
 c.pending=null;uiDirty=true;saveGame(true);return null
}
function councilOptions(type,people){
 let n=people.length,food=Math.max(4,Math.ceil(n/2)),pair=people.slice(0,2).map(w=>w.id),names=people.slice(0,2).map(w=>w.name).join(' and '),choice=(title,description,cost={},gain={},effects={},ids=null,action=null)=>({title,description,cost,gain,effects,ids,action});
 switch(type){
 case 'rations':return {title:'A shortage of provisions',body:'Residents are worried about the food supply. How should the settlement respond?',choices:[
 choice('Buy emergency supplies','Spend gold to replenish food and reassure residents.',{gold:12},{food:Math.max(12,food*2)},{happiness:5}),
 choice('Share the reserve','Distribute a small ration now to those in need.',{food},{},{nutrition:8,happiness:3}),
 choice('Ask everyone to conserve','Keep the treasury intact, but accept lower morale.',{},{},{happiness:-5,nutrition:-3})]};
 case 'housing':return {title:'A place to call home',body:'Several residents have no suitable home. They ask what you intend to do.',choices:[
 choice('Plan more housing','Open the cottage blueprint. Residents appreciate a commitment.',{},{},{happiness:2},null,'house'),
 choice('Support temporary shelter','Provide timber and food for temporary accommodation.',{wood:6,food:4},{},{happiness:6,energy:5},people.filter(w=>!houseFor(w)).map(w=>w.id)),
 choice('Wait for resources','Keep supplies for other work; unhoused residents lose morale.',{},{},{happiness:-5},people.filter(w=>!houseFor(w)).map(w=>w.id))]};
 case 'dispute':return {title:'A dispute between neighbours',body:names+' disagree over shared supplies and duties. Both ask for a fair hearing.',choices:[
 choice('Mediate the disagreement','Share a meal and hear both sides.',{food:4},{},{happiness:6,social:10},pair),
 choice('Settle with compensation','Pay compensation from the treasury.',{gold:8},{},{happiness:9,social:5},pair),
 choice('Set a firm boundary','Resolve the matter without spending, but both feel unheard.',{},{},{happiness:-4,social:-6},pair)]};
 case 'trade':return {title:'An offer from travelling merchants',body:'A merchant offers a one-time exchange before continuing their journey.',choices:[
 choice('Sell surplus timber','Exchange timber for a small amount of gold.',{wood:10},{gold:12}),
 choice('Buy building stone','Spend gold on stone for future projects.',{gold:12},{stone:8}),
 choice('Decline the offer','Keep your current supplies and treasury.')]};
 case 'access':return {title:'A safer route to work',body:'Workers report a blocked route. They need your direction before investing in infrastructure.',choices:[
 choice('Plan a crossing','Open the Roads construction catalogue so you can choose a route.',{},{},{},null,'roads'),
 choice('Provide temporary provisions','Support the stranded workers while you plan a route.',{food:4},{},{happiness:5,energy:4},people.filter(w=>w.clearOrder?.accessNeed||/blocked|unreachable|access/i.test(w.waitReason||'')).map(w=>w.id)),
 choice('Leave the route for now','Save materials; workers remain frustrated.',{},{},{happiness:-3},people.filter(w=>w.clearOrder?.accessNeed||/blocked|unreachable|access/i.test(w.waitReason||'')).map(w=>w.id))]};
 default:return {title:'A day of rest',body:'Residents ask for a small celebration after their hard work. What can the settlement afford?',choices:[
 choice('Hold a village feast','Spend food and gold to improve morale and friendships.',{food:food*2,gold:8},{},{happiness:8,social:8}),
 choice('Share a modest meal','A smaller celebration improves morale.',{food},{},{happiness:4,social:3}),
 choice('Keep everyone working','Preserve supplies at the cost of a little morale.',{},{},{happiness:-3})]};
 }
}
function councilTick(){
 if(R()!=='Overworld'||nightHours()||S.events.some(e=>e.hp>0))return;
 let c=councilState();if(c.pending||S.day<c.nextDay||S.elapsed<(c.nextCheck||0))return;c.nextCheck=S.elapsed+12;
 let people=councilAdults();if(people.length<2||!worldBuildings('house').length)return;
 let last=c.history[0]?.type,options=[];
 if(councilNeedsRations(people))options.push('rations');
 if(people.some(w=>w.clearOrder?.accessNeed||/blocked|unreachable/i.test(w.waitReason||'')))options.push('access');
 if(people.filter(w=>!houseFor(w)).length>=2)options.push('housing');
 options.push('dispute','rest');if(kingdomState().rank>=1)options.push('trade');
 let type=options.find(t=>t!==last)||options[0];
 if(type==='dispute'||type==='rest'||type==='trade'){let routine=options.filter(t=>t!==last&&['dispute','rest','trade'].includes(t));type=routine[c.serial%routine.length]||type}
 let participants=people.slice().sort((a,b)=>needs(a).social-needs(b).social||a.id-b.id);
 c.pending={id:++c.serial,type,day:S.day,...councilOptions(type,participants),shown:false};c.nextDay=S.day+2;uiDirty=true;saveGame(true)
}
function councilCanChoose(o){return can(o.cost)&&storageFits(o.gain,o.cost)}
// Advisory only: compare named, authored choices rather than scoring unrelated effects.
function councilRecommendation(p){
 const reserve=councilAdults().length*5;
 const offer=(title,reason,preservesFood=false)=>{
  const index=p.choices.slice(0,3).findIndex(o=>o.title===title&&councilCanChoose(o)&&
   (!preservesFood||S.r.food-(o.cost.food||0)>=reserve));
  return index<0?null:{index,reason};
 };
 switch(p.type){
 case 'dispute':return offer('Mediate the disagreement','Helps both neighbours rebuild their relationship.',true)
  ||offer('Settle with compensation','Improves relations without using food.')
  ||offer('Set a firm boundary','Costs nothing when supplies are tight, but lowers morale.');
 case 'rations':return offer('Buy emergency supplies','Adds food to the settlement right away.')
  ||offer('Share the reserve','Improves nutrition when buying more food isn’t an option.')
  ||offer('Ask everyone to conserve','Preserves what remains when other options are unavailable.');
 case 'housing':return offer('Plan more housing','Opens the cottage blueprint without spending supplies.');
 case 'access':return offer('Plan a crossing','Lets you plan a better route without using supplies yet.');
 case 'rest':return offer('Share a modest meal','Boosts morale while keeping a food reserve.',true)
  ||offer('Keep everyone working','Keeps scarce food for the village, but lowers morale.');
 default:return null; // A trade depends on what the player is building next.
 }
}
function councilChoiceMarkup(p,o,i,recommendation){
 const enabled=councilCanChoose(o),suggested=enabled&&recommendation?.index===i;
 return '<button class="council-choice" '+(!enabled?'disabled':'')+' onclick="resolveCouncil('+p.id+','+i+')">'
  +'<span class="council-choice-heading"><b>'+escapeText(o.title)+'</b>'
  +(suggested?'<span class="council-recommended">Recommended</span>':'')+'</span>'
  +'<span>'+escapeText(o.description)+'</span><small>'+escapeText(councilEffectText(o))
  +(!enabled?' · Insufficient supplies or storage':'')+'</small>'
  +(suggested?'<span class="council-reason">'+escapeText(recommendation.reason)+'</span>':'')+'</button>';
}
function renderCouncilNotice(){
 let el=$('councilNotice');if(!el)return;
 let c=councilState(),p=councilPendingForPresentation(c);
 el.hidden=!p;if(p&&el.textContent!=='Decision required')el.textContent='Decision required';
 let menu=$('councilMenu');if(menu){menu.hidden=S.workers.length<2&&!p&&!c.history.length;menu.textContent='Council'+(p?' · 1 decision':'')}
 // Never interrupt placement, camera manipulation, the tutorial inspector or another menu.
 if(p&&!p.shown&&!document.hidden&&speed>0&&!mode&&!expandMode&&!flattenMode&&!inspectTool&&!removePathMode&&!militaryState().placing&&!drag&&!cameraMoving&&!$('modal').classList.contains('show')&&(!document.body.dataset.hudPanel||document.body.dataset.hudPanel==='none')){
  window.openCouncil()
 }
}
function councilEffectText(o){let labels={happiness:'Morale',social:'Social',nutrition:'Nutrition',energy:'Energy'};return [Object.keys(o.cost).length?'Cost: '+costText(o.cost):'',Object.keys(o.gain).length?'Gain: '+costText(o.gain):'',...Object.entries(o.effects).map(([k,v])=>labels[k]+' '+(v>0?'+':'')+v)].filter(Boolean).join(' · ')||'No resource cost'}
window.openCouncil=()=>{let c=councilState(),p=councilPendingForPresentation(c),source=electedMayor()?.name||'Village residents';if(p){const recommendation=councilRecommendation(p);p.shown=true;saveGame(true);modal('<div class="eyebrow">'+escapeText(source)+' · Day '+p.day+'</div><h1>'+escapeText(p.title)+'</h1><p>'+escapeText(p.body)+'</p><div class="council-choices">'+p.choices.slice(0,3).map((o,i)=>councilChoiceMarkup(p,o,i,recommendation)).join('')+'</div><p class="muted">You can close this and decide later. No decision is made without you.</p>');return}
 modal('<div class="eyebrow">Your rule · '+playerTitle()+'</div><h1>Council</h1><p>No outstanding decisions.</p><h3>Decision history</h3>'+(c.history.length?c.history.map(h=>'<div class="council-record"><small>Day '+h.day+' · '+escapeText(h.title)+'</small><b>'+escapeText(h.choice)+'</b><span>'+escapeText(h.effect)+'</span></div>').join(''):'<p class="muted">Your decisions will be recorded here.</p>'))};
window.resolveCouncil=(id,index)=>{
 let c=councilState(),p=c.pending,o=p?.choices[index];if(!p||p.id!==id||!o||index<0||index>2||!Number.isInteger(index)||!councilCanChoose(o))return false;
 pay(o.cost);for(let [k,v] of Object.entries(o.gain))add(k,v);
 for(let w of S.workers.filter(w=>w.realm==='Overworld'&&w.hp>0&&(!o.ids||o.ids.includes(w.id)))){let n=needs(w);for(let [k,v] of Object.entries(o.effects))n[k]=clamp((n[k]||0)+v,0,100)}
 c.history.unshift({type:p.type,title:p.title,choice:o.title,effect:councilEffectText(o),day:S.day});c.history=c.history.slice(0,30);c.pending=null;c.nextDay=S.day+2;log(playerTitle()+' decided: '+o.title);saveGame(true);closeModal();renderUI();toast('Decision recorded · '+o.title);
 if(o.action==='house'){window.changeTab('Village');window.gameHUD?.open('build')}else if(o.action==='roads'){window.changeTab('Roads');window.gameHUD?.open('build')}return true
};

function sim(dt){if(jobSyncState!==S||S.elapsed-jobSyncAt>=1){jobSyncState=S;jobSyncAt=S.elapsed;syncJobs()}let opened=S.elapsed-(S.chestOpenedAt??-99)<.8;S.elapsed+=dt;if(opened&&S.elapsed-(S.chestOpenedAt??-99)>=.8)objectsDirty=true;advanceClock(dt);advancedTick(dt);populationTick(dt);mayorTick();kingdomTick();councilTick();regionalTick();refreshRegionalScoutUI();traderTick(dt);realmTripsTick(dt);let guarded=hostileTick();
migrateClearing();for(let k of Object.keys(S.depleted))if(S.depleted[k]<=S.elapsed){let n=makeNodes(R()).find(n=>n.id===k);if(n&&n.type!=='animals'&&developedLand(n))permanentlyClear(n);else delete S.depleted[k];navRevision++;sceneryDirty=true}if(S.elapsed-growthVisualAt>=2){growthVisualAt=S.elapsed;let signature=makeNodes(R()).filter(n=>n.type==='wood'&&S.depleted[n.id]&&!resourceHidden(n)).map(n=>n.id+':'+growStage(n)).join('|')+'|'+buildings().filter(b=>b.type==='treefarm'&&complete(b)).map(b=>b.id+':'+farmTreeStage(b)).join('|');if(signature!==sim.growthSignature){sim.growthSignature=signature;navRevision++;objectsDirty=true}}tickAnimals(dt);tickMineCarts(dt);for(let w of workers())workerTick(w,dt);separateWorkers(dt);mayorOffscreenColony(dt);let wasAttacked=S.events.some(e=>e.realm===R()&&e.hp>0);eventTick(dt,guarded);if(R()==='Overworld'&&wasAttacked&&!activeHostiles()){let g=hostileSchedule();if(g.ready)g.nextMob=introductoryDefence()?calendarNow()+.2:Math.max(g.nextMob||0,calendarNow()+.6)}for(let b of buildings()){if(b.fire>0&&b.hp>0){let well=buildings().some(w=>w.type==='well'&&complete(w)&&dist2(w,b)<=10+3*(levelOf(w)-1));b.fire=clamp(b.fire+dt*(well?-.24:.027),0,1);let old=Math.floor(b.hp/10);b.hp=Math.max(0,b.hp-dt*b.fire*(well?.25:1.5));if(Math.floor(b.hp/10)!==old)objectsDirty=true;if(b.hp===0){buildingIncident(b,b.fireOrigin==='Dragon attack'?'Dragon fire':'Fire',b.fireOrigin==='Dragon attack'?'Burned down after being set alight by a dragon.':b.fireOrigin?'Burned down after fire spread from a nearby building.':'Burned down in a fire.');b.fire=0;navRevision++;log(`${specs[b.type].name} burned down.`);objectsDirty=true}else if(Math.random()<dt*.04*b.fire){let near=buildings().find(c=>c!==b&&c.hp>0&&!c.fire&&dist2(b,c)<(specs[b.type].size+specs[c.type].size)/2+2&&!['wall','well','tower'].includes(c.type));if(near){near.fire=.4;near.fireOrigin='Spread from '+specs[b.type].name;buildingIncident(near,'Fire spread','Caught fire from a nearby '+specs[b.type].name.toLowerCase()+'.');log('Fire spread to a nearby building!')}}}}tickGrinders(dt);if(S.autoSkipNight&&sleepReadiness().ready)skipNight();if(S.elapsed-saveAt>12&&performance.now()-(sim.lastRealSave||0)>10000){saveAt=S.elapsed;sim.lastRealSave=performance.now();saveGame(true)}}
let modalFocusOrigin=null,modalReturnPanel='';
const dialogControls='button,summary,input,select,textarea,a[href],[tabindex],[contenteditable="true"]';
function modalControlVisible(el,root){
 if(!el?.isConnected||el.matches(':disabled,[aria-disabled="true"]')||
    el.closest('[hidden],[inert],[aria-hidden="true"]')||!el.getClientRects().length||
    getComputedStyle(el).visibility!=='visible')return false;
 // Chromium can return a rect for closed <details> contents that are not
 // tabbable. In a closed details, only its first summary remains visible.
 for(let p=el.parentElement;p&&p!==root;p=p.parentElement){
  if(p.tagName==='DETAILS'&&!p.open){
   const summary=[...p.children].find(child=>child.tagName==='SUMMARY');
   if(!summary?.contains(el))return false
  }
 }
 return true
}
function modalTabStops(root){return [...root.querySelectorAll(dialogControls)].filter(el=>el.tabIndex>=0&&modalControlVisible(el,root))}
function focusWindow(root,selector=''){
 const preferred=selector&&root.querySelector(selector);
 if(preferred&&modalControlVisible(preferred,root)){preferred.focus({preventScroll:true});return}
 const fallback=modalTabStops(root)[0];
 if(fallback)fallback.focus({preventScroll:true});
 else{root.tabIndex=-1;root.focus({preventScroll:true})}
}
function modal(html,{kind='',focus=''}={}){
 const layer=$('modal'),d=$('dialog');
 if(!layer.classList.contains('show')){
  cancelWorldInputForModal();
  const active=document.activeElement;
  modalFocusOrigin=active!==document.body&&!d.contains(active)?active:null;
  const panel=document.body.dataset.hudPanel;
  modalReturnPanel=modalFocusOrigin?.matches(':focus-visible')&&
   ['build','people','inspector','kingdom','tools','map'].includes(panel)?panel:'';
 }
 d.dataset.window=kind;
 d.classList.remove('title-screen');d.innerHTML=html;d.classList.add('management-screen');
 if(d.querySelector('.title-menu')){d.classList.add('title-screen');d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.querySelector('h1').id='gameWindowTitle';d.setAttribute('aria-labelledby','gameWindowTitle');d.scrollTop=0;window.gameHUD?.hidePanels();layer.classList.add('show');focusWindow(d,focus);return}
 const heading=d.querySelector('h1'),eyebrow=d.querySelector('.eyebrow'),header=document.createElement('header');header.className='game-window-header';
 const copy=document.createElement('div');copy.className='game-window-heading';
 if(eyebrow)copy.append(eyebrow);if(heading){heading.id='gameWindowTitle';copy.append(heading)}else{const h=document.createElement('h1');h.id='gameWindowTitle';h.textContent='Blockshire';copy.append(h)}
 const close=document.createElement('button');close.type='button';close.className='window-close';close.setAttribute('aria-label','Close window');close.textContent='×';close.onclick=closeModal;header.append(copy,close);
 const footer=d.querySelector(':scope > .window-actions');
 footer?.remove();
 const content=document.createElement('div');content.className='window-scroll';while(d.firstChild)content.append(d.firstChild);
 d.append(header,content);if(footer)d.append(footer);
 d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','gameWindowTitle');
 d.scrollTop=0;window.gameHUD?.hidePanels();layer.classList.add('show');
 focusWindow(d,focus);
}
function closeModal(){
 const d=$('dialog'),layer=$('modal'),wasOpen=layer.classList.contains('show');
 if(d.classList.contains('title-screen')){d.classList.remove('title-screen');S.tutorialIntroduced=true;saveGame(true)}
 layer.classList.remove('show');window.gameHUD?.sync();if(lineDraw)clearLine();
 if(wasOpen){
  const origin=modalFocusOrigin,panel=d.dataset.window==='cottage-picker'&&cottagePickerFromBuild?'build':modalReturnPanel;
  if(d.dataset.window==='cottage-picker'&&cottagePickerFromBuild){cottagePickerFromBuild=false;window.gameHUD?.open('build')}
  modalFocusOrigin=null;modalReturnPanel='';
  // Reopen the launch drawer only if the keyboard trigger is still there
  // but hidden. Touch-only closes retain the normal return-to-world flow.
  if(panel&&origin?.isConnected&&!modalControlVisible(origin,document.body))window.gameHUD?.open(panel);
  if(modalControlVisible(origin,document.body))origin.focus({preventScroll:true});
  else{
   const key=panel==='inspector'?'people':panel||(d.dataset.window==='intro'?'people':'tools');
   const fallback=touchGame()?$('mobileNav')?.querySelector('[data-mobile-tab="'+key+'"]'):$('quickSettings');
   if(modalControlVisible(fallback,document.body))fallback.focus({preventScroll:true})
  }
 }
}
$('modal').onclick=e=>{if(e.target===$('modal'))closeModal()};
window.closeModal=closeModal;
document.addEventListener('keydown',e=>{
 const d=$('dialog');
 if(e.key!=='Tab'||e.altKey||e.ctrlKey||e.metaKey||!$('modal').classList.contains('show'))return;
 const items=modalTabStops(d);
 if(!items.length){e.preventDefault();focusWindow(d);return}
 const active=document.activeElement,first=items[0],last=items.at(-1);
 if(!items.includes(active)||(!e.shiftKey&&active===last)||(e.shiftKey&&active===first)){
  e.preventDefault();(e.shiftKey?last:first).focus()
 }
},true);
const TRADER_PURCHASE_GOLD_PER_VISIT=75;
const TRADE_REPUTATION_LIMIT=100;
function traderPurchaseGold(t=S.trader){return t?TRADER_PURCHASE_GOLD_PER_VISIT-clamp(Math.floor(Number(t.saleGoldSpent)||0),0,TRADER_PURCHASE_GOLD_PER_VISIT):0}
function traderFoodReserve(){return Math.max(8,Math.ceil((adults().length*2+S.workers.filter(isChild).length)*(seasonName()==='Winter'?1.25:1)))}
function traderSaleBlock(good,qty,gold){if(good==='food'&&(S.r.food||0)-qty<traderFoodReserve())return 'Keep at least '+traderFoodReserve()+' food for your villagers.';if(good==='grain'&&!hasWheatSurplus(qty))return 'Keep wheat for the mill and bakery first.';if(gold>traderPurchaseGold())return 'The trader does not have enough buying gold left this visit.';return ''}
function settleTraderSale(good,qty,gold){if(traderSaleBlock(good,qty,gold))return false;const spent=TRADER_PURCHASE_GOLD_PER_VISIT-traderPurchaseGold();pay({[good]:qty});add('gold',gold);S.trader.saleGoldSpent=spent+gold;lifeTrade(good,false,qty);return true}
function traderQuotes(){const base=[['Sell 10 wood','wood',10,'gold',5],['Sell 10 stone','stone',10,'gold',5],['Sell 8 food','food',8,'gold',6],['Sell 3 ore','ore',3,'gold',9],['Sell 1 emerald','emerald',1,'gold',12],['Sell 20 redstone','redstone',20,'gold',7],['Sell 20 arrows','arrows',20,'gold',3],['Sell 5 armour','gear',5,'gold',10],['Sell 5 quartz','quartz',5,'gold',7],['Buy 10 wood','gold',24,'wood',10],['Buy 10 stone','gold',24,'stone',10],['Buy 10 food','gold',32,'food',10],['Buy 1 armour','gold',30,'gear',1],['Buy 12 arrows','gold',12,'arrows',12],['Buy emerald','gold',25,'emerald',1],['Sell 6 wheat','grain',6,'gold',5]];return base.map(a=>has('market')&&a[3]==='gold'?[...a.slice(0,4),Math.floor(a[4]*(1.1+.1*bestLevel('market')))]:a).map(lifeQuote).map(q=>{if(q[3]!=='gold')return q;if(q[1]==='arrows')return [...q.slice(0,4),Math.min(q[4],4)];const buy=base.find(a=>a[1]==='gold'&&a[3]===q[1]);if(!buy)return q;const minBuy=Math.max(1,Math.round(buy[2]*.65*(1-TRADE_REPUTATION_LIMIT*.001)));return [...q.slice(0,4),Math.max(1,Math.min(q[4],Math.floor(minBuy*q[2]/buy[4]*.9)))]})}
let tradeTab='sell';window.setTradeTab=t=>{if(['sell','buy'].includes(t)){tradeTab=t;tradeUI(true)}};function tradeUI(keep=false){if(keep!==true)tradeTab='sell';let active=traderHere();modal(`<div class="eyebrow">${active?'Wandering trader · In town':'Wandering trader · '+traderLabel()}</div><h1>Trading post</h1>${active&&S.trader.specialist?'<p>'+escapeText(S.trader.specialist)+' visiting · <button onclick="openLifeVisitors()">View commission</button></p>':''}<p>${active?'Exchange your surplus resources for gold and emeralds, or buy supplies.':traderLabel()+'. Traders travel physically through the world and need a clear route into the village.'}</p>${active?`<p class="trade-purse"><b>${traderPurchaseGold()} / ${TRADER_PURCHASE_GOLD_PER_VISIT} gold</b> left to buy village goods this visit. Returns with the next trader.</p><div class="trade-tabs"><button class="${tradeTab==='sell'?'active':''}" onclick="setTradeTab('sell')">Sell</button><button class="${tradeTab==='buy'?'active':''}" onclick="setTradeTab('buy')">Buy</button></div>`+traderQuotes().filter(a=>a[0].toLowerCase().startsWith(tradeTab)).map((a,i)=>`<div class="row line"><span>${a[0]} <small class="muted">${a[2]} ${icons[a[1]]} → ${a[4]} ${icons[a[3]]}</small>${a[1]==='grain'?'<br><small class="muted">Keeps '+wheatReserve()+' wheat for the mill and bakery · '+Math.max(0,Math.floor((S.r.grain||0)-wheatReserve()))+' spare</small>':a[1]==='food'?'<br><small class="muted">Keeps '+traderFoodReserve()+' food for the village</small>':''}${a[3]==='gold'&&a[4]>traderPurchaseGold()?'<br><small class="muted">Not enough trader gold this visit</small>':''}</span><button ${(S.r[a[1]]||0)<a[2]||a[3]==='gold'&&!!traderSaleBlock(a[1],a[2],a[4])?'disabled':''} onclick="doTrade('${a[1]}',${a[2]},'${a[3]}',${a[4]})">${tradeTab==='sell'?'Sell':'Buy'}</button></div>`).join(''):(!S.tutorialTraderUsed&&!S.trader&&R()==='Overworld'?'<button onclick="callMerchant()">Invite first trader (once)</button>':'')}${traderVisible()?'<button onclick="focusTrader()">Locate trader</button>':''}<button onclick="closeModal()">Close</button>`)}window.doTrade=(a,n,b,m)=>{if(!traderHere()||(S.r[a]||0)<n||!traderQuotes().some(q=>q[1]===a&&q[2]===n&&q[3]===b&&q[4]===m))return;if(!storageCanExchange(a,n,b,m))return toast('Not enough room for that material in storage.');if(b==='gold'){const block=traderSaleBlock(a,n,m);if(block)return toast(block);if(!settleTraderSale(a,n,m))return}else{pay({[a]:n});add(b,m);lifeTrade(b,true,m)}log(`Traded ${n} ${a} for ${m} ${b}.`);saveGame(true);tradeUI(true);renderUI()};window.callMerchant=()=>{if(S.tutorialTraderUsed||S.trader||R()!=='Overworld')return;if(beginVisit()){S.tutorialTraderUsed=true;closeModal();if(!speed){speed=1;document.querySelectorAll('[data-speed]').forEach(b=>b.classList.toggle('active',+b.dataset.speed===1))}focusTrader();saveGame(true)}else tradeUI();renderUI()};
const PORTAL_REALMS={Nether:'nether',End:'end'};
const portalNavCaches=new Map();
function withRealm(realm,fn){
 const current=S.realm;if(current===realm)return fn();
 const localNav=navCache;S.realm=realm;navCache=portalNavCaches.get(realm)||null;
 try{return fn()}finally{portalNavCaches.set(realm,navCache);S.realm=current;navCache=localNav}
}
let realmJournalState;
function realmJournal(){
 if(realmJournalState===S)return S.realmJournal;
 realmJournalState=S;
 const saved=S.realmJournal,clean={trips:{},reports:{}},records=new Set();
 const pos=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<220&&Math.abs(p.z)<220?{x:p.x,z:p.z}:null;
 const supplies=counts=>Object.fromEntries(Object.keys(REALM_SURVEY_RESOURCES).map(k=>[k,Number.isFinite(counts?.[k])?clamp(Math.floor(counts[k]),0,1000):0]));
 for(const realm of Object.keys(PORTAL_REALMS)){
  const report=saved?.reports?.[realm];
  if(report&&Number.isFinite(report.day))clean.reports[realm]={day:Math.max(1,Math.floor(report.day)),supplies:supplies(report.supplies)};
  const t=saved?.trips?.[realm],w=t&&S.workers.find(w=>w.id===t.worker&&portalDuty(w));
  if(!w||records.has(w.id)||!Number.isSafeInteger(t.portal)||!Number.isFinite(t.deadline)||!pos(t.approach)||!pos(t.landing)||!pos(t.home))continue;
  const found=t.kind==='found';
  if(!found&&!['scout','visit'].includes(t.kind)||!(found?['depart','building-site','clearing','building']:['depart','survey','return']).includes(t.phase)||w.realm!==(t.phase==='depart'?'Overworld':realm))continue;
  const plan=found?(pos(t.plan)&&pos(t.plan.approach)?{...pos(t.plan),approach:pos(t.plan.approach),clear:t.plan.clear&&typeof t.plan.clear.id==='string'&&pos(t.plan.clear.approach)?{id:t.plan.clear.id,approach:pos(t.plan.clear.approach)}:null}:null):(pos(t.plan?.lookout)?{lookout:pos(t.plan.lookout),supplies:supplies(t.plan.supplies),destination:Number.isSafeInteger(t.plan.destination)?t.plan.destination:null}:null);
  if(!plan||t.phase==='building'&&!S.buildings.some(b=>b.id===t.cottage&&b.realm===realm&&b.type==='house'&&b.portalOutpost))continue;
  const home=S.buildings.find(b=>b.id===t.home.house&&b.realm==='Overworld'&&b.type==='house');
  clean.trips[realm]={kind:t.kind,worker:w.id,portal:t.portal,phase:t.phase,approach:pos(t.approach),landing:pos(t.landing),plan,home:{...pos(t.home),house:home?.id??null},deadline:Math.min(t.deadline,S.elapsed+65),cottage:t.phase==='building'?t.cottage:undefined,worked:Number.isFinite(t.worked)?clamp(t.worked,0,2.4):0,autonomous:t.autonomous===true};
  records.add(w.id)
 }
 for(const w of S.workers.filter(w=>portalDuty(w)&&!records.has(w.id))){
  const land=portalLand('Overworld');if(land)Object.assign(w,land,{realm:'Overworld',homeId:null,lastSafeLand:{...land,realm:'Overworld'}});
  delete w.regionalDuty;delete w.waitReason;clearWorkerRoute(w)
 }
 return S.realmJournal=clean
}
function portalDuty(w){return w.regionalDuty==='portal'}
function realmPortal(realm){
 if(!Object.hasOwn(PORTAL_REALMS,realm)||!S.unlocks.includes(realm))return null;
 return S.buildings.find(b=>b.realm==='Overworld'&&b.type===PORTAL_REALMS[realm]&&complete(b)&&!b.relocating&&!b.fire)||null
}
function portalLand(realm){
 return withRealm(realm,()=>{
  const p=townLocal(0,2.6),sites=[p];
  for(let r=1;r<=6;r++)for(let i=0;i<8;i++)sites.push({x:p.x+Math.cos(i*Math.PI/4)*r,z:p.z+Math.sin(i*Math.PI/4)*r});
  return sites.find(q=>own(q.x,q.z)&&walkable(q.x,q.z)&&[[1,0],[-1,0],[0,1],[0,-1]].some(([x,z])=>segmentClear(q.x,q.z,q.x+x,q.z+z)))||null
 })
}
// Portal paths are validated at the same finer resolution used to move an
// actor. A grid edge can otherwise skim a round-to-cell corner and stall.
function portalSegmentClear(from,to){
 const checks=Math.max(1,Math.ceil(dist2(from,to)*25));
 for(let i=1;i<=checks;i++){
  const a=i/checks;
  if(!walkable(from.x+(to.x-from.x)*a,from.z+(to.z-from.z)*a))return false
 }
 return true
}
function portalRoute(from,to){
 if(!walkable(from.x,from.z)||!walkable(to.x,to.z))return null;
 // Reuse the normal land-route generator against this realm's nav snapshot.
 // Find several ways onto the grid without ever moving across a blocked tile.
 const trace=start=>{
  const search=searchLandPath(start,to,navData());let step=search.next();
  while(!step.done)step=search.next();
  const path=step.value;
  return path!==null&&dist2(path.at(-1)||start,to)<.25&&path.every((q,i)=>portalSegmentClear(i?path[i-1]:start,q))?path:null
 };
 const route=trace(from);if(route)return route;
 const nudges=[[.42,0],[-.42,0],[0,.42],[0,-.42],[.38,.38],[.38,-.38],[-.38,.38],[-.38,-.38]];
 for(const [dx,dz] of nudges){
  const start={x:from.x+dx,z:from.z+dz};
  if(!portalSegmentClear(from,start))continue;
  const alt=trace(start);if(alt)return [start,...alt]
 }
 return null
}
const portalMotion=new WeakMap();
function portalStep(w,t,target,dt){
 let move=portalMotion.get(w);
 if(!move||move.trip!==t||move.phase!==t.phase||move.revision!==navRevision){
  move={trip:t,phase:t.phase,revision:navRevision,path:portalRoute(w,target),index:0};portalMotion.set(w,move)
 }
 if(!move.path)return false;
 const point=move.path[move.index];if(!point)return dist2(w,target)<.3;
 const d=dist2(w,point),advance=Math.min(d,dt*2.4),r=d>.001?advance/d:1;
 const x=w.x+(point.x-w.x)*r,z=w.z+(point.z-w.z)*r;
 if(!portalSegmentClear(w,{x,z})){move.path=null;return false}
 if(advance>.001){w.angle=Math.atan2(point.x-w.x,point.z-w.z);w.movedAt=S.elapsed;w.walkDistance=(w.walkDistance||0)+advance}
 w.x=x;w.z=z;if(r>=1)move.index++;
 return move.index>=move.path.length&&dist2(w,target)<.3
}
function portalLandPath(from,to){return portalRoute(from,to)!==null}
function portalEntrance(portal,from,skip=null){
 return withRealm('Overworld',()=>accessibleApproaches(from,portal).filter(q=>!skip||dist2(q,skip)>.22).slice(0,10).find(q=>portalLandPath(from,q))||null)
}
function outpostCottage(realm){
 const cottages=S.buildings.filter(b=>b.type==='house'&&b.realm===realm&&b.hp>0);
 return cottages.find(b=>complete(b)&&(b.portalOutpost||b.mayorTag==='nether-colony'))||cottages.find(b=>complete(b))||null
}
function portalCandidates(realm,found=false){
 const hometown=adults().filter(w=>w.realm==='Overworld'&&w.hp>0&&!w.regionalDuty);
 if(hometown.length<2)return [];
 if(found&&S.buildings.some(b=>b.realm===realm&&b.portalOutpost&&b.hp>0))return [];
 return hometown.filter(w=>(found?workingBuilder(w):w.role==='Idle')&&w.id!==governance().mayorId&&!w.clearOrder&&!w.manualOrder&&!w.carry&&!w.sleepState&&!w.boatTrip&&!w.ferryOrder&&!w.herd&&!w.insideMineId&&!w.insideMayorHall&&!w.station&&!w.autoBuild&&(found||!w.backupActive)&&!w.storageSale&&
  (!found||!w.partnerId&&!w.children?.length&&!w.parents?.length))
}
const REALM_SURVEY_RESOURCES={wood:'Timber',stone:'Stone',ore:'Ore',quartz:'Quartz',gems:'Gems',redstone:'Redstone',food:'Food'};
function portalSurvey(landing){
 const candidates=makeNodes(R()).filter(n=>Object.hasOwn(REALM_SURVEY_RESOURCES,n.type)&&own(n.x,n.z)&&dist2(n,landing)<14&&validNode(n)).sort((a,b)=>dist2(a,landing)-dist2(b,landing));
 const nearby=candidates.filter(n=>gatheringApproaches(landing,n).slice(0,3).some(q=>portalLandPath(landing,q)));
 const supplies=Object.fromEntries(Object.keys(REALM_SURVEY_RESOURCES).map(type=>[type,nearby.filter(n=>n.type===type).length]));
 const station=nearby[0],lookout=station&&gatheringApproaches(landing,station).find(q=>portalLandPath(landing,q));
 return {supplies,lookout:lookout||landing};
}
function portalCottageSite(landing){
 const empty=[],obstructed=[],realm=R(),plots=(S.owned[realm]||[]).map(tilecenter).filter(([x,z])=>dist2({x,z},landing)<30);
 const nodes=makeNodes(realm).filter(n=>n.type!=='animals'&&own(n.x,n.z)&&!resourceHidden(n)&&(!S.depleted[n.id]||n.type==='wood'&&growStage(n)>0));
 for(const [cx,cz] of plots)for(let dx=-7.5;dx<=7.5;dx++)for(let dz=-7.5;dz<=7.5;dz++){
  const x=cx+dx,z=cz+dz,p={x,z};
  if(dist2(p,landing)<3||dist2(p,landing)>22)continue;
  const problem=canBuild('house',x,z);
  if(!problem){empty.push(p);continue}
  if(problem!=='Clear trees and rocks first')continue;
  const blockers=nodes.filter(n=>Math.abs(n.x-x)<2.22&&Math.abs(n.z-z)<2.22);
  if(blockers.length===1&&!canBuild('house',x,z,null,blockers[0].id))obstructed.push({...p,node:blockers[0]})
 }
 for(const group of [empty,obstructed])for(const p of group.sort((a,b)=>dist2(landing,a)-dist2(landing,b)).slice(0,24)){
  const site={x:p.x,z:p.z,type:'house',rotation:0};
  const approach=homeApproaches(site).find(q=>portalLandPath(landing,q));
  if(!approach)continue;
  if(!p.node)return {x:p.x,z:p.z,approach};
  const stand=gatheringApproaches(landing,p.node).slice(0,6).find(q=>portalLandPath(landing,q)&&portalLandPath(q,approach));
  if(stand)return {x:p.x,z:p.z,approach,clear:{id:p.node.id,approach:stand}}
 }
 return null
}
function dispatchRealmTrip(realm,kind,w,autonomous=false){
 const journal=realmJournal(),portal=realmPortal(realm);
 if(R()!=='Overworld'||!portal||activeHostiles('Overworld')||activeHostiles(realm)||journal.trips[realm]||!portalCandidates(realm,kind==='found').includes(w))return false;
 if(kind==='visit'&&!outpostCottage(realm))return false;
 if(kind==='found'&&(!journal.reports[realm]||outpostCottage(realm)||!can(realmCottageQuote(realm))))return false;
 const approach=portalEntrance(portal,w),landing=portalLand(realm);
 if(!approach||!landing)return false;
 const plan=withRealm(realm,()=>{
  if(kind==='found')return portalCottageSite(landing);
  if(kind==='scout')return portalSurvey(landing);
  const cottage=outpostCottage(realm),lookout=homeApproaches(cottage).find(q=>portalLandPath(landing,q));
  return lookout?{lookout,destination:cottage.id}:null
 });
 if(!plan)return false;
 journal.trips[realm]={kind,worker:w.id,portal:portal.id,phase:'depart',approach,landing,plan,home:{x:w.x,z:w.z,house:w.homeId},deadline:S.elapsed+65,autonomous};
 w.regionalDuty='portal';clearWorkerRoute(w);
 log(w.name+' set out for the '+realm+' portal.');saveGame(true);uiDirty=true;return true
}
function portalTripHome(realm,t,w,success){
 const journal=realmJournal();
 if(w){
  portalMotion.delete(w);
  if(w.realm!=='Overworld'){
   const spot=withRealm('Overworld',()=>walkable(t.approach.x,t.approach.z)?t.approach:walkable(t.home.x,t.home.z)?t.home:null)||portalLand('Overworld');
   if(!spot){w.waitReason='Waiting for a safe Overworld landing';return false}
   Object.assign(w,spot,{realm:'Overworld',lastSafeLand:{...spot,realm:'Overworld'}})
  }
  w.homeId=t.home.house;w.phase='seek';delete w.regionalDuty;delete w.waitReason;clearWorkerRoute(w);
  if(success&&t.kind==='scout'){journal.reports[realm]={day:S.day,supplies:t.plan.supplies};log(w.name+' returned with a '+realm+' survey.')}
  else if(success&&t.kind==='visit')log(w.name+' visited the '+realm+' outpost and returned home.');
  else log(w.name+' returned safely from the '+realm+' expedition.')
 }
 if(t.cottage){const b=S.buildings.find(b=>b.id===t.cottage&&b.realm===realm&&b.type==='house'&&b.portalOutpost&&!complete(b));if(b){const returned=Object.fromEntries(Object.entries(b.paidCost||{}).map(([k,n])=>[k,Math.floor(n*(1-b.progress))]));for(const [k,n] of Object.entries(returned))add(k,n);S.buildings=S.buildings.filter(q=>q!==b);navRevision++;objectsDirty=terrainDirty=true}}
 delete journal.trips[realm];saveGame(true);uiDirty=true;return true
}
function portalTripPhase(t,w,phase){t.phase=phase;t.deadline=S.elapsed+65;clearWorkerRoute(w);uiDirty=true;saveGame(true)}
function realmTripsTick(dt){
 const journal=realmJournal();
 for(const [realm,t] of Object.entries(journal.trips)){
  const w=S.workers.find(w=>w.id===t.worker&&portalDuty(w));
  if(!w){portalTripHome(realm,t,null,false);continue}
  if(t.kind==='found'&&w.hp>0&&!workingBuilder(w)){
   if(t.cottage&&w.realm===realm){portalMotion.delete(w);delete journal.trips[realm];delete w.regionalDuty;delete w.waitReason;w.phase='seek';clearWorkerRoute(w);uiDirty=true;saveGame(true)}
   else portalTripHome(realm,t,w,false);
   continue
  }
  if(t.phase==='recalled'||S.elapsed>t.deadline||w.hp<=0){portalTripHome(realm,t,w,false);continue}
  if(t.phase==='depart'){
   if(!realmPortal(realm)||realmPortal(realm).id!==t.portal){portalTripHome(realm,t,w,false);continue}
   w.waitReason='Walking to the '+realm+' portal';
   if(!withRealm('Overworld',()=>portalStep(w,t,t.approach,dt))||dist2(w,t.approach)>.35){
    const motion=portalMotion.get(w);
    if(motion?.path===null&&S.elapsed>(motion.retry||0)){
     motion.retry=S.elapsed+2;
     const alternate=portalEntrance(realmPortal(realm),w,t.approach);
     if(alternate){t.approach=alternate;portalMotion.delete(w)}
    }
    continue
   }
   const land=portalLand(realm);
   if(!land){portalTripHome(realm,t,w,false);continue}
   t.landing=land;Object.assign(w,land,{realm,lastSafeLand:{...land,realm}});portalTripPhase(t,w,t.kind==='found'?(t.plan.clear?'clearing':'building-site'):'survey');
   continue
  }
  if(t.phase==='survey'){
   if(t.kind==='visit'&&!S.buildings.some(b=>b.id===t.plan.destination&&complete(b)&&!b.relocating)){portalTripHome(realm,t,w,false);continue}
   w.waitReason=t.kind==='visit'?'Visiting the '+realm+' outpost':'Surveying '+realm+' resources';
   if(withRealm(realm,()=>portalStep(w,t,t.plan.lookout,dt))&&dist2(w,t.plan.lookout)<.35)portalTripPhase(t,w,'return');
   continue
  }
  if(t.phase==='return'){
   w.waitReason=t.kind==='visit'?'Returning from the '+realm+' outpost':'Returning with the '+realm+' survey';
   if(withRealm(realm,()=>portalStep(w,t,t.landing,dt))&&dist2(w,t.landing)<.35)portalTripHome(realm,t,w,true);
   continue
  }
  if(t.phase==='clearing'){
   if(!realmPortal(realm)||!can(realmCottageQuote(realm))){portalTripHome(realm,t,w,false);continue}
   const instruction=t.plan.clear;
   const node=instruction&&withRealm(realm,()=>makeNodes(realm).find(n=>n.id===instruction.id&&clearableNode(n)));
   if(!node){w.phase='seek';portalTripPhase(t,w,'building-site');continue}
   w.waitReason='Preparing the '+realm+' outpost site';
   if(!withRealm(realm,()=>portalStep(w,t,instruction.approach,dt))||dist2(w,instruction.approach)>.35)continue;
   if(nightHours()){t.deadline+=dt;continue}
   w.phase='work';t.worked=(t.worked||0)+dt;if(t.worked<2.4)continue;
   withRealm(realm,()=>{
    if(canBuild('house',t.plan.x,t.plan.z,null,node.id))return;
    const yields=clearYield(node);depleteNode(node,true);for(const [k,n] of Object.entries(yields))add(k,n);
   });
   w.phase='seek';portalTripPhase(t,w,'building-site');continue
  }
  if(t.phase==='building-site'){
   if(!realmPortal(realm)){portalTripHome(realm,t,w,false);continue}
   w.waitReason='Walking to the '+realm+' outpost site';
   if(!withRealm(realm,()=>portalStep(w,t,t.plan.approach,dt))||dist2(w,t.plan.approach)>.35)continue;
   if(!can(realmCottageQuote(realm))||outpostCottage(realm)||!withRealm(realm,()=>!canBuild('house',t.plan.x,t.plan.z))){portalTripHome(realm,t,w,false);continue}
   const paidCost={...realmCottageQuote(realm)};
   const cottage={id:S.seq++,type:'house',realm,x:t.plan.x,z:t.plan.z,progress:0,hp:100,level:1,fire:0,rotation:0,style:t.autonomous?delegatedCottageStyle(realm):life().style,paidCost,portalOutpost:true};
   pay(paidCost);S.buildings.push(cottage);navRevision++;objectsDirty=terrainDirty=true;t.cottage=cottage.id;portalTripPhase(t,w,'building');saveGame(true);continue
  }
  if(t.phase==='building'){
   const b=S.buildings.find(b=>b.id===t.cottage&&b.hp>0);if(!b){portalTripHome(realm,t,w,false);continue}
   w.waitReason='Building the '+realm+' outpost';w.phase='work';
   if(!nightHours()){b.progress=Math.min(1,b.progress+dt/constructionTime('house'));uiDirty=true}
   else t.deadline+=dt;
   if(b.progress<1)continue;
   withRealm(realm,()=>finishBuilding(b));setHome(w,b);w.phase='seek';delete w.regionalDuty;delete w.waitReason;delete journal.trips[realm];clearWorkerRoute(w);
   markRealmQuest(realm,'founded');log(w.name+' founded the '+realm+' outpost.');saveGame(true);uiDirty=true
  }
 }
}
const REALM_QUESTS={
 Nether:{id:'netherQuest',type:'nether',title:'Into the Nether',resource:'quartz',label:'quartz',terrain:'Watch for lava and use clear dry approach tiles. Your outpost mine can supply quartz for the End portal.'},
 End:{id:'endQuest',type:'end',title:'Beyond the End portal',resource:'gems',label:'gems',terrain:'Explore the pale terrain from the landing. An outpost mine can recover rare gems.'}
};
function realmQuestState(realm){
 const quest=REALM_QUESTS[realm];if(!quest)return null;
 const j=S.progression.journal??={},log=realmJournal(),gate=realmPortal(realm),outpost=outpostCottage(realm);
 const trip=log.trips[realm],report=log.reports[realm],pendingPortal=S.buildings.find(b=>b.realm==='Overworld'&&b.type===quest.type&&b.hp>0&&!complete(b));
 const local=S.workers.filter(w=>w.realm===realm&&w.hp>0&&!isChild(w)&&!w.regionalDuty);
 const mine=S.buildings.find(b=>b.realm===realm&&b.type==='mine'&&b.hp>0&&complete(b)),mineOrder=!mine&&S.buildings.find(b=>b.realm===realm&&b.type==='mine'&&b.hp>0&&!complete(b));
 const flags=j[quest.id]||{},built=!!(gate||S.unlocks.includes(realm)),visited=!!(flags.visited||R()===realm||report||outpost);
 const surveyed=!!(report||outpost),founded=!!(flags.founded||outpost),delivered=!!flags.delivered;
 const expeditionDone=built&&visited&&surveyed&&founded,done=expeditionDone&&(!local.length||delivered);
 const opened=!techLocked(quest.type)||built||R()===realm||!!trip;
 return {...quest,gate,pendingPortal,built,visited,surveyed,founded,report,trip,outpost,local,mine,mineOrder,delivered,done,opened};
}
function markRealmQuest(realm,key){
 const quest=REALM_QUESTS[realm];if(!quest)return;
 const flags=((S.progression.journal??={})[quest.id]??={});
 if(flags[key])return;flags[key]=true;uiDirty=true;
}
function recordRealmQuestDelivery(w,resource,count){
 if(count>0&&REALM_QUESTS[w.realm]?.resource===resource)markRealmQuest(w.realm,'delivered');
}
function realmQuestOpenings(){
 return Object.keys(REALM_QUESTS).map(realm=>{
  const q=realmQuestState(realm);
  return {id:q.id,title:q.title,realm,ready:q.opened&&!q.done,open:()=>window.openRealmQuest(realm)}
 })
}
function realmQuestLinks(){
 return Object.keys(REALM_QUESTS).filter(realm=>realmQuestState(realm).opened).map(realm=>'<button type="button" onclick="openRealmQuest(\''+realm+'\')">'+REALM_QUESTS[realm].title+'</button> ').join('')
}
function realmQuestAction(realm,q){
 const button=(text,code)=>'<button type="button" class="gold" onclick="'+code+'">'+text+'</button>';
 const local=R()===realm,home=R()==='Overworld',returnHome=button('Return to Overworld',"travel('Overworld')");
 const visit=button('Visit '+realm,"travel('"+realm+"')");
 if(!home&&!local)return returnHome;
 if(q.done)return local?returnHome:button('Open Realms','openRealms()');
 if(!q.gate){
  if(!home)return returnHome;
  if(q.pendingPortal)return button('Locate portal construction','focusRealmQuestSite('+q.pendingPortal.id+')');
  if(!techLocked(q.type))return button('Review '+specs[q.type].name+' blueprint',"questNavigate('"+q.type+"')");
  return '';
 }
 if(!q.visited)return local?'':visit;
 if(!q.surveyed||!q.founded){
  if(!home)return returnHome;
  if(q.trip)return button('View expedition','openRealms()');
  return !q.surveyed?button('Choose a scout','openRealms()'):button('Review outpost expedition','openRealms()');
 }
 if(!local)return visit;
 if(!q.mine)return q.mineOrder?button('Locate mine construction','focusRealmQuestSite('+q.mineOrder.id+')'):button('Review Mine blueprint',"questNavigate('mine')")+' <button type="button" onclick="questNavigate(\'expand\')">Open expansion map</button>';
 const miner=q.local.find(w=>w.role==='Miner')||q.local.find(w=>w.role==='Idle')||q.local[0];
 return miner?button('Choose a local Miner','openRealmQuestMiner('+miner.id+')'):'';
}
window.openRealmQuestMiner=id=>{
 const w=workers().find(w=>w.id===id&&w.hp>0&&!isChild(w)&&!w.regionalDuty);if(!w)return;
 closeModal();returnToTownForQuest();window.openWorkerProfession(id)
};
window.focusRealmQuestSite=id=>{
 const b=buildings().find(b=>b.id===id&&b.hp>0);
 if(b)onboardingAction({kind:'construction',building:b});
};
window.openRealmQuest=realm=>{
 const q=realmQuestState(realm);if(!q?.opened)return;
 const mineCost=costText(specs.mine.cost),portalCopy=q.gate?'Portal is ready.':q.pendingPortal?'A Builder must finish the queued portal.':(q.built?'This portal was completed before; restore a working Overworld portal. ':'')+'Build in the Overworld under Build → Realms. Cost: '+costText(specs[q.type].cost)+'.';
 const rows=[
  [q.built,'Build the '+realm+' portal',portalCopy],
  [q.visited,'Visit '+realm,'Travel through the completed portal. Visiting moves your camera, not your villagers. '+q.terrain],
  [q.surveyed,'Bring back a resource survey',q.report?'Survey returned on day '+q.report.day+'.':q.trip?'Expedition underway. Follow the villager’s status in Realms.':'From the Overworld, open Realms and send a spare idle adult. The scout returns with a report; they do not settle there.'],
  [q.founded,'Found an outpost cottage','After the survey, send an available Builder from Realms. They construct the cottage and settle there. Cost: '+costText(specs.house.cost)+'.']
 ];
 if(q.local.length||q.delivered)rows.push([q.delivered,'Deliver '+q.label+' in '+realm,'Build a local level 1 Mine ('+mineCost+'), assign a resident as Miner, and let them deliver '+q.label+' to local supplies. You can also order a reachable deposit mined on claimed land. If the Mine won’t fit, clear a 4 × 4 site or claim another dry plot. Leave room for '+q.label+' in storage.']);
 const panel=rows.map(([done,title,body])=>'<section class="upgrade-box"><b>'+(done?'✓ ':'○ ')+escapeText(title)+'</b><p>'+escapeText(body)+'</p></section>').join('');
 modal('<div class="eyebrow">Optional realm quest</div><h1>'+q.title+'</h1>'+panel+(q.done?'<p class="good">✓ Expedition complete</p>':'')+
  realmQuestAction(realm,q)+' <button type="button" onclick="openObjectives()">Quest journal</button>');
};
window.openRealms=realmUI;
function realmUI(){
 const j=realmJournal(),details={Nether:'Lava rivers, quartz and ore',End:'Pale terrain, rare gems and ore'};
 const cards=Object.keys(PORTAL_REALMS).map(realm=>{
  const portal=realmPortal(realm),trip=j.trips[realm],report=j.reports[realm],outpost=outpostCottage(realm),pending=S.buildings.find(b=>b.realm===realm&&b.portalOutpost&&b.hp>0&&!complete(b)),inCapital=R()==='Overworld',people=portalCandidates(realm),settlers=portalCandidates(realm,true),found=!!report&&!outpost&&!pending;
  const title=escapeText(realm),worker=trip&&S.workers.find(w=>w.id===trip.worker);
  const survey=report?'<p>Survey · day '+report.day+' · '+(Object.entries(report.supplies).filter(([,n])=>n>0).map(([k,n])=>n+' '+REALM_SURVEY_RESOURCES[k].toLowerCase()).join(' · ')||'No reachable useful resources near the landing')+'</p>':'';
  const actions=inCapital&&portal&&!trip?'<div class="goal-actions"><button onclick="openRealmDispatch(\''+realm+'\',false)" '+(!people.length?'disabled':'')+'>Send scout</button>'+(outpost?'<button onclick="openRealmDispatch(\''+realm+'\',false,true)" '+(!people.length?'disabled':'')+'>Send visitor</button>':'')+(found?'<button onclick="openRealmDispatch(\''+realm+'\',true)" '+(!settlers.length||!can(realmCottageQuote(realm))?'disabled':'')+'>Found outpost · '+costText(realmCottageQuote(realm))+'</button>':'')+'</div>'+(!people.length?'<p class="muted">Leave an adult at home and free an idle villager to travel.</p>':'')+(found&&!settlers.length?'<p class="muted">Founding requires a spare idle adult with no household to leave behind.</p>':''):'';
  return '<section class="life-card"><h3>'+title+'</h3><p>'+details[realm]+'</p><p>'+(!portal?'Complete and maintain an Overworld '+realm+' portal.':outpost?'Outpost cottage ready · '+residents(outpost).length+' resident(s)':pending&&!trip?'Outpost cottage is queued. Visit this realm and assign a Builder to finish it.':'Portal ready')+'</p>'+
   (trip?'<p>'+escapeText(worker?.name||'Scout')+' · '+escapeText(worker?.waitReason||'Preparing to depart')+'</p><button onclick="recallRealmTrip(\''+realm+'\')">Recall villager</button>':'')+survey+actions+
   '<button onclick="travel(\''+realm+'\')" '+(!portal||R()===realm?'disabled':'')+'>'+(R()===realm?'Current realm':outpost?'Visit '+realm+' outpost':'Visit '+realm)+'</button>'+(realmQuestState(realm).opened?'<button type="button" onclick="openRealmQuest(\''+realm+'\')">View realm quest</button>':'')+'</section>'
 }).join('');
 modal('<div class="eyebrow">Beyond the Overworld</div><h1>Realms</h1><p>Visit without moving villagers. Send a spare idle adult to scout and return with a resource report. Once surveyed, send an available Builder to establish the first outpost cottage.</p>'+(R()!=='Overworld'?'<button class="gold" onclick="travel(\'Overworld\')">Return to Overworld</button>':'')+cards+'<button onclick="closeModal()">Close</button>');
}
window.openRealmDispatch=(realm,found,visitor=false)=>{
 if(R()!=='Overworld'||!realmPortal(realm))return;
 const options=portalCandidates(realm,found);
 if(!options.length)return toast(found?'No spare Builder available to found an outpost.':'No spare idle adult right now.');
 modal('<div class="eyebrow">Portal expedition</div><h1>'+(found?'Found ':visitor?'Visit ':'Scout ')+escapeText(realm)+'</h1><p>'+(found?'This villager settles permanently after building a cottage and clearing one obstruction if needed. Cost: '+costText(realmCottageQuote(realm))+'.':visitor?'This villager walks through the portal, visits the outpost cottage, and comes home.':'The scout travels to the portal, checks resources near the landing, and returns to the Overworld.')+'</p><label for="realmTraveller">Choose a villager</label><select id="realmTraveller">'+options.map(w=>'<option value="'+w.id+'">'+escapeText(w.name)+'</option>').join('')+'</select><button class="gold" onclick="sendRealmTrip(\''+realm+'\','+found+','+visitor+')">'+(found?'Dispatch settler':visitor?'Dispatch visitor':'Dispatch scout')+'</button><button onclick="realmUI()">Back to Realms</button>');
};
window.sendRealmTrip=(realm,found,visitor=false)=>{
 const w=S.workers.find(w=>w.id===Number($('realmTraveller')?.value));
 if(!dispatchRealmTrip(realm,found?'found':visitor?'visit':'scout',w))return toast(found?'Cannot settle yet. Check materials, portal access and a clear, reachable cottage site.':'No safe route to the portal or landing. Try clearing access.');
 closeModal();renderUI()
};
window.recallRealmTrip=realm=>{
 const t=realmJournal().trips[realm];if(!t)return;
 if(portalTripHome(realm,t,S.workers.find(w=>w.id===t.worker),false))realmUI()
};
window.travel=realm=>{
 if(realm===R()){closeModal();return}
 if(realm!=='Overworld'){const gate=realmPortal(realm),capital=portalLand('Overworld');if(!gate||!capital||!portalEntrance(gate,capital)||!portalLand(realm))return toast('No safe, completed portal route to this realm.')}
 if(player)playerStop();if(expandMode)toggleExpansion(false);
 resetTools();window.gameHUD?.hidePanels();selected=null;S.realm=realm;terrainDirty=objectsDirty=uiDirty=true;navRevision++;home();
 const outpost=outpostCottage(realm);
 if(outpost&&realm!=='Overworld'){target=[outpost.x,ground(outpost.x,outpost.z),outpost.z];distance=17}
 markRealmQuest(realm,'visited');log(realm==='Overworld'?'Returned to the Overworld.':'Visited the '+realm+(outpost?' outpost.':'.'));
 closeModal();saveGame(true);renderUI()
};
function audioControls(expanded=false,heading=true){
 const audio=window.BlockshireAudio,c=audio?.settings;
 if(!c)return '<p class="muted">Audio settings are unavailable.</p>';
 const toggle=(key,label)=>`<button type="button" class="audio-switch" id="${key}Toggle" aria-label="${label}" aria-pressed="${c[key]}" onclick="toggleAudio('${key}')"><span>${label}</span><span class="audio-switch-state" data-audio-state aria-hidden="true">${c[key]?'On':'Off'}</span></button>`;
 const volume=(key,label)=>`<label class="audio-volume" for="${key}Volume"><span>${label}</span><output id="${key}Value" for="${key}Volume">${c[key+'Volume']}%</output><input type="range" id="${key}Volume" min="0" max="100" value="${c[key+'Volume']}" aria-label="${label}" aria-valuetext="${c[key+'Volume']}%" oninput="setAudioVolume('${key}Volume',this.value)"></label>`;
 return `<section id="audioSettingsPanel" class="sound-settings"${heading?' aria-labelledby="soundHeading"':' aria-label="Audio preferences"'}>${heading?'<h2 id="soundHeading">Audio</h2>':''}
  <div class="audio-choices">${toggle('music','Music')}${toggle('effects','Sound effects')}</div>
  <div class="audio-track-row"><p class="muted" role="status" aria-live="polite">Track: <b id="currentMusicTrack">${escapeText((audio.track||'')+(audio.trackFailed?' · unavailable':''))}</b></p><button type="button" onclick="BlockshireAudio.nextTrack()"${audio.available?'':' disabled'}>Next track</button></div><details class="sound-levels"${expanded?' open':''}><summary>Volume &amp; test sound</summary><div class="sound-levels-body">
   ${volume('music','Music volume')}${volume('effects','Sound effects volume')}
   <div class="sound-level-actions"><button type="button" id="previewSound" onclick="BlockshireAudio.sound('preview')"${c.effects&&c.effectsVolume>0?'':' disabled'}>Test sound</button><button type="button" onclick="resetAudioPreferences()">Reset audio defaults</button></div>
   <p class="muted">${audio.available?'Changes save on this device. The game is silent in a hidden tab.':'This browser does not support Web Audio.'}</p>
  </div></details>
 </section>`;
}
function audioSettings(){
 modal('<div class="eyebrow">Settings</div><h1>Audio</h1>'+audioControls(true,false)+
  '<footer class="window-actions"><button type="button" onclick="gameMenu()">Back to settings</button><button type="button" class="gold" onclick="closeModal()">Done</button></footer>',
  {kind:'audio',focus:'#musicToggle'});
}
function syncAudioControls(c,kind){
 const keys=kind?[kind]:['music','effects'];
 for(const key of keys){
  const button=$(key+'Toggle'),volume=$(key+'Volume'),percent=$(key+'Value');
  if(button){
   button.setAttribute('aria-pressed',String(c[key]));
   button.querySelector('[data-audio-state]').textContent=c[key]?'On':'Off';
  }
  if(volume){volume.value=c[key+'Volume'];volume.setAttribute('aria-valuetext',c[key+'Volume']+'%')}
  if(percent)percent.textContent=c[key+'Volume']+'%';
 }
 const test=$('previewSound');if(test)test.disabled=!c.effects||c.effectsVolume<=0;
}
window.addEventListener('blockshiremusicchange',()=>{const current=$('currentMusicTrack'),audio=window.BlockshireAudio;if(current&&audio)current.textContent=audio.track+(audio.trackFailed?' · unavailable':'')});window.audioSettings=audioSettings;
window.toggleAudio=key=>{
 const audio=window.BlockshireAudio;if(!audio||!['music','effects'].includes(key))return;
 audio.set(key,!audio.settings[key]);syncAudioControls(audio.settings,key);
};
window.setAudioVolume=(key,value)=>{
 const audio=window.BlockshireAudio;if(!audio||!['musicVolume','effectsVolume'].includes(key))return;
 audio.set(key,value);syncAudioControls(audio.settings,key==='musicVolume'?'music':'effects');
};
window.resetAudioPreferences=()=>{
 const audio=window.BlockshireAudio;if(!audio)return;
 audio.reset();syncAudioControls(audio.settings);
};
function worldSound(name,p=null,strength=1){if(!window.BlockshireAudio||document.hidden)return;let d=p?Math.hypot(p.x-target[0],p.z-target[2]):0,range=Math.max(10,distance*.9);if(p&&d>range)return;let dx=p?p.x-target[0]:0,dz=p?p.z-target[2]:0,pan=p?clamp((dx*Math.cos(az)-dz*Math.sin(az))/range,-1,1):0;window.BlockshireAudio.sound(name,strength*(p?Math.max(.08,1-d/range):1),pan)}
let audioUpdateAt=-Infinity;function updateWorldAudio(now){if(!window.BlockshireAudio||now-audioUpdateAt<450)return;audioUpdateAt=now;let water=0;if(R()==='Overworld'){let d=Math.abs(target[2]-river(target[0]));water=Math.max(0,1-d/12)*Math.min(1,24/distance)}window.BlockshireAudio.updateScene({night:nightHours(),realm:R(),danger:S.events.some(e=>e.realm===R()&&e.hp>0),water,paused:speed===0||$('modal').classList.contains('show')});if(speed===0||$('modal').classList.contains('show'))return;let nearby=workers().filter(w=>!w.sleepState&&dist2(w,{x:target[0],z:target[2]})<Math.max(10,distance*.7));let walking=nearby.find(w=>S.elapsed-(w.movedAt??-100)<.16);if(walking)worldSound('step',walking,.28);let working=nearby.find(w=>w.phase==='work'&&S.elapsed-(w.movedAt??-100)>.16);if(working)worldSound(working.role==='Woodcutter'?'chop':working.role==='Miner'?'mine':working.role==='Fisher'?'fish':'step',working,.5)}
const MOUSE_DRAG_LAYOUTS={
 'pan-left':{label:'Left pan / Right rotate',help:'Left-drag to pan · right-drag to orbit'},
 'orbit-left':{label:'Left rotate / Right pan',help:'Left-drag to orbit · right-drag to pan'}
};
let mouseDragLayout='pan-left';
try{const saved=localStorage.getItem(KEY+'-mouse-drag');if(Object.hasOwn(MOUSE_DRAG_LAYOUTS,saved))mouseDragLayout=saved}catch(_){}
window.setMouseDragLayout=layout=>{
 if(!Object.hasOwn(MOUSE_DRAG_LAYOUTS,layout))return;
 mouseDragLayout=layout;
 try{localStorage.setItem(KEY+'-mouse-drag',layout)}catch(_){}
 const hint=$('mouseDragHelp');if(hint)hint.textContent=MOUSE_DRAG_LAYOUTS[layout].help;
};
function mouseDragControls(){
 return '<div class="upgrade-box"><label for="mouseDragLayout"><b>Mouse drag layout</b></label><p><select id="mouseDragLayout" onchange="setMouseDragLayout(this.value)" aria-describedby="mouseDragHelp">'+
 Object.entries(MOUSE_DRAG_LAYOUTS).map(([key,v])=>'<option value="'+key+'" '+(key===mouseDragLayout?'selected':'')+'>'+v.label+'</option>').join('')+
 '</select></p><p class="muted" id="mouseDragHelp" aria-live="polite">'+MOUSE_DRAG_LAYOUTS[mouseDragLayout].help+'</p><p class="muted">Affects mouse controls in the settlement view only.</p></div>';
}
function helpUI(){modal('<div class="eyebrow">Field guide</div><h1>Controls</h1><h3>Explore</h3>'+mouseDragControls()+'<p>Left-click to select and scroll to zoom. On touchscreens, drag with one finger to pan. Double-tap and keep the second finger down, then drag up to zoom in or down to zoom out. You can also pinch to zoom and twist to turn. Slide two fingers together to tilt up or down and turn left or right, even diagonally. If it zooms instead, lift both fingers and start again. Reset tilt restores the normal angle. Change one-finger drag in Menu.</p><h3>Build</h3><p>Open Build and select a blueprint. On a phone, tap the terrain to position the preview, then tap Build here. Use Find if the preview leaves the screen. On a computer, left-click a green placement tile to build. Press R to rotate the blueprint. Left-drag draws paths while a line tool is active; Shift + left-drag pans instead.</p><h3>Manage</h3><p>Select a villager or building to inspect it. Follow the current quest for your next step.</p><button onclick="gameMenu()">‹ Settings</button> <button class="gold" onclick="closeModal()">Back to game</button> <button onclick="restartTutorial();closeModal()">Restart guided tips</button>')}
function titleScreen(){let existing=S.tutorialIntroduced||S.day>1||S.elapsed>1||S.buildings.some(b=>b.type==='house');modal('<div class="title-menu"><img src="logo.svg" alt=""><div class="title-kicker">KINGDOMS &amp; CONQUEST</div><h1>Blockshire</h1><div class="title-rule"></div><div class="title-actions"><button class="gold" onclick="enterKingdom()">'+(existing?'Continue':'Start playing')+'</button>'+(existing?'<button onclick="resetGame()">New game</button>':'')+'</div></div>');$('dialog').classList.add('title-screen')}
window.enterKingdom=()=>{S.tutorialIntroduced=true;saveGame(true);closeModal();renderUI()};
function menuRow(icon,title,desc,action){return '<button class="menu-row" onclick="'+action+'"><span class="menu-symbol" aria-hidden="true">'+icon+'</span><span class="menu-label"><b>'+title+'</b><small>'+desc+'</small></span><span class="menu-chevron" aria-hidden="true">›</span></button>'}
window.gameMenu=()=>{modal('<h1>Settings</h1><div class="pause-summary"><img src="logo.svg" alt=""><div><b>Blockshire</b><small>'+escapeText(tier())+' · Day '+S.day+'</small></div><span class="pause-tag">Paused</span></div><button id="resumeSettings" class="gold resume-game" onclick="closeModal()">Resume game</button>'+audioControls()+'<section class="menu-section settings-quick"><h3>Save &amp; recovery</h3>'+menuRow('↓','Save game','Save your current kingdom','saveGame();closeModal()')+menuRow('↗','Save & world management','Export, import and recover a world','openSaveManagement()')+'</section><section class="menu-section"><h3>Gameplay & preferences</h3>'+menuRow('◷','Gameplay · Offline progress','Work while you are away','openOfflineSettings()')+menuRow('♜','Leadership','Settlement governance and assistant controls','openGovernance()')+menuRow('▣','Graphics','Visual quality and performance','graphicsSettings()')+menuRow('⌨','Controls & tutorials','Camera, building and tutorial tips','helpUI()')+'</section><section class="menu-section"><h3>Support</h3>'+menuRow('≡','Diagnostics','Game logs, worker status and performance','openDiagnostics()')+'</section>'+'<details class="menu-section advanced-world"><summary>Reset options</summary><button class="menu-row danger reset-world-row" onclick="resetGame()"><span class="menu-symbol" aria-hidden="true">↻</span><span class="menu-label"><b>Reset world</b><small>Start again from day one · backup retained</small></span><span class="menu-chevron" aria-hidden="true">›</span></button></details>'+'<footer class="settings-app-version" aria-label="Blockshire application version">Version <span id="gameApplicationVersion">'+escapeText(APP_VERSION)+'</span></footer>',{kind:'settings',focus:'#resumeSettings'})};
const saveTransferOptions=()=>({modal,back:window.openSaveManagement,storage:()=>{try{return window.localStorage}catch{return null}},key:KEY,current:()=>S,mapOptions:{building:type=>Object.hasOwn(specs,type)?specs[type]:null,surface:(save,x,z)=>wet(x,z,'Overworld',save)?null:ground(x,z,'Overworld',save)},rules:{buildings:new Set(Object.keys(specs)),roles:new Set(roles)},reopen:()=>{loadingReplacementSave=true;location.reload()}});
window.openSaveTransfer=()=>window.BlockshireSaveTransfer?.open(saveTransferOptions());
window.restoreSaveTransfer=()=>window.BlockshireSaveTransfer?.restore(saveTransferOptions());
window.openSaveManagement=()=>modal('<div class="eyebrow">Game menu</div><h1>Saved worlds</h1><section class="menu-section">'+menuRow('↓','Export save','Download a backup','exportKingdom()')+menuRow('↑','Import save','Load a backup file','importKingdom()')+(window.BlockshireSaveTransfer?menuRow('⇄','Move to another device','Copy or paste a local save code','openSaveTransfer()')+(BlockshireSaveTransfer.hasBackup(saveTransferOptions())?menuRow('↶','Restore transfer backup','Switch back to the previous local village','restoreSaveTransfer()'):''):'')+menuRow('↶','Recover autosave','Restore the previous autosave','recoverKingdom()')+menuRow('↶','Restore previous village','Recover a world from before a reset','restoreVillage()')+preTestRecoveryRow()+'</section>'+'<section class="menu-section"><h3>Start over</h3><button class="danger" onclick="resetGame()">Reset kingdom</button><p class="muted">Start a new world. Your current kingdom is backed up before resetting.</p></section><button onclick="gameMenu()">‹ Settings</button>');
window.openResourceLedger=()=>{modal('<div class="eyebrow">Kingdom inventory</div><h1>Resources</h1><div class="inventory-grid">'+Object.entries(S.r).filter(([k,v])=>v>0||['wood','stone','food','gold'].includes(k)).map(([k,v])=>'<div><span>'+(icons[k]||'')+' '+escapeText(k)+'</span><b>'+Math.floor(v).toLocaleString()+'</b></div>').join('')+'</div><button onclick="openTownStorage()">Manage storage</button> <button class="gold" onclick="closeModal()">Done</button>')};

window.restoreVillage=()=>{try{let b=JSON.parse(localStorage.getItem(KEY+'-backup'));if(!b?.workers?.length)return toast('No backed-up village found.');if(!confirm('Restore your previous village?'))return;S=b;S.offlineAt=Date.now();S.offlineEligible=false;worldBounds();migrateGrowth();migrateVisits();syncHousing();navRevision++;mode=null;selected=null;saveAt=S.elapsed;terrainDirty=objectsDirty=true;home();closeModal();renderUI();saveGame(true);toast('Previous village restored.')}catch(e){toast('Unable to restore village.')}};

window.resetGame=()=>{modal('<div class="eyebrow">Start over</div><h1>Reset your kingdom?</h1><p>This will erase your current active village, including buildings, villagers, resources and progression, and start a new game from day one.</p><p>A backup of your current village will be retained in this browser for recovery.</p><label for="resetWorldConfirm">Type RESET to confirm</label><input id="resetWorldConfirm" type="text" autocomplete="off" spellcheck="false" oninput="document.getElementById(\'confirmWorldReset\').disabled=this.value.trim().toUpperCase()!==\'RESET\'" onkeydown="event.stopPropagation()"><button onclick="gameMenu()">Cancel</button> <button id="confirmWorldReset" class="danger" disabled onclick="confirmResetGame()">Reset world</button>')};window.confirmResetGame=()=>{if($('resetWorldConfirm')?.value.trim().toUpperCase()!=='RESET')return;try{localStorage.setItem(KEY+'-backup',JSON.stringify(S));localStorage.setItem(KEY+'-recovery',JSON.stringify(S))}catch(e){toast('Reset cancelled: unable to back up current village');return}loadingReplacementSave=true;try{localStorage.setItem(KEY,JSON.stringify(initial()))}catch(e){loadingReplacementSave=false;toast('Reset cancelled: browser storage unavailable');return}location.reload()};
function compactHUD(){return true}function revealInspector(){if(!$('right').classList.contains('show')){inspectorSize(false);inspectorResetScroll()}if(window.gameHUD){window.gameHUD.open('inspector');return}$('right').classList.remove('folded');$('left').classList.remove('show');$('right').classList.add('show')}function selectBuilding(id){revealInspector();selected={kind:'building',id};mode=null;uiDirty=true;renderUI()}
window.repairBuilding=id=>{let b=S.buildings.find(b=>b.id===id);if(!b||b.hp<=0)return;if(!can({wood:5,stone:3}))return toast('Repair costs 5 wood and 3 stone.');pay({wood:5,stone:3});b.hp=Math.min(100,b.hp+35);objectsDirty=true;renderUI();toast('Building repaired.')};window.removeBuilding=id=>{let b=S.buildings.find(b=>b.id===id);if(!b||b.type==='civic')return;if(b.hp>0&&b.progress<1&&!b.relocating)return window.cancelBuildOrder(id);if(complete(b)||storageBuildingCapacity(b)>0)return openStorageRemoval(b,false);removeBuildingImmediately(b)};window.claimTerritory=k=>unlock(k);
function saleGoodLabel(good){return good==='grain'?'wheat':good}
function workerStatus(w){if(isChild(w)&&!w.sleepState)return w.waitReason||'Child · growing up';if(w.boatTrip)return 'Sailing between harbours';if(w.ferryOrder)return 'Travelling to harbour';if(w.sleepState==='indoors')return activeHostiles(w.realm)?'Sheltering at home · hostile threat':'Sleeping at home';if(w.sleepState==='camp')return activeHostiles(w.realm)?'Sheltering at camp · hostile threat':w.sleepHome!=null?'Sleeping at camp · home route blocked':'Sleeping at camp · needs housing';if(w.sleepState==='going')return w.sleepRouteStatus||'Checking route to bed';if(w.herd)return w.waitReason||'Herding livestock';if(w.insideMayorHall)return 'Inside Town Hall · managing village';if(w.insideMineId)return w.waitReason||'Mining underground';if(w.clearOrder)return w.waitReason||'Clearing village';if(w.waitReason)return w.waitReason;if(w.manualOrder&&w.phase!=='return')return 'Assigned clearing order';if(w.role==='Idle')return 'Available';if(w.phase==='return')return w.role==='Fisher'&&w.fishCargo?'Delivering '+w.fishCargo+' fish':'Returning with '+costText(w.carry||{});if(w.phase==='work')return 'Gathering resources';if(w.role==='Builder')return 'Constructing / repairing';if(w.role==='Guard')return 'Patrolling';if(w.role==='Archer')return 'Defending · '+S.r.arrows+' arrows';if(w.role==='Farmer'&&!has('farm')&&!has('melon'))return 'Needs a farm';if(w.role==='Herder'&&!has('pen'))return 'Needs an animal pen';if(w.role==='Smith'&&!has('forge'))return 'Needs a blacksmith';return w.role==='Woodcutter'?'Seeking timber':w.role==='Miner'?'Seeking minerals':w.role==='Firefighter'?'On fire watch':'Working'}
let workforceFilter='All';function roleCounts(){return Object.fromEntries(roles.map(r=>[r,localAdults().filter(w=>w.role===r).length]))}window.filterWorkforce=r=>{workforceFilter=r;renderUI()};
// Context-sensitive chapter help. All actions open existing controls rather than bypassing simulation rules.
function goalBuilding(type){let all=S.buildings.filter(b=>b.type===type&&b.hp>0);return all.find(complete)||all.sort((a,b)=>b.progress-a.progress)[0]}
function goalBuildProgress(type){let b=goalBuilding(type);return b?complete(b)?'Completed':Math.floor(b.progress*100)+'% constructed':'Not started'}
function goalPlotCost(){let prices=[];for(let x=-PLOT_RADIUS;x<=PLOT_RADIUS;x++)for(let z=-PLOT_RADIUS;z<=PLOT_RADIUS;z++){let k=x+','+z;if(!S.owned.Overworld.includes(k)&&[[x-1,z],[x+1,z],[x,z-1],[x,z+1]].some(p=>S.owned.Overworld.includes(p.join(','))))prices.push(territoryCost(k))}return prices.length?Math.min(...prices):0}
const gatheringRoles=['Woodcutter','Miner','Forager'];
function gatheringAssigned(){return !!S.progression?.goals?.resources||S.harvest>0||adults().some(w=>gatheringRoles.includes(w.primaryRole||w.role))}
const STARTER_OBSTACLES={stone:['stone deposit','Mine deposit'],wood:['tree','Cut down tree'],food:['berry bush','Harvest berries']};
let starterObstacleCache,explicitStarterMarker=null;
function starterObstacleOpen(){
 const g=S.progression;
 return R()==='Overworld'&&!!g?.goals?.resources&&!g.goals.clearObstacle&&!g.goals.cottage&&!(g.chapter>0)&&!goalBuilding('house')
}
function starterRoute(home,n){
 return gatheringApproaches(home,n).some(p=>own(p.x,p.z)&&exactRoute(home,p)!==null)
}
function starterDeliveryRoute(home){return storageSites({...home,carry:{stone:1}}).some(p=>exactRoute(home,p)!==null)}
function placeStarterStone(home,local){
 const story=S.progression;if(story.tutorialStone)return null;
 const town=townPosition(),chest=campChest(),sites=buildings(),roads=S.roads.filter(onrealm),residents=workers(),spots=[];
 for(let x=Math.ceil(home.x-10);x<=home.x+10;x++)for(let z=Math.ceil(home.z-10);z<=home.z+10;z++){
  const p={x,z},d=dist2(p,home);if(d<2.25||d>10||dist2(p,town)<3.5||dist2(p,chest)<2.5)continue;
  if(!inside(x,z)||![-.65,.65].every(dx=>[-.65,.65].every(dz=>own(x+dx,z+dz)))||wet(x,z)||!walkable(x,z))continue;
  if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>wet(x+dx,z+dz)||Math.abs(ground(x+dx,z+dz)-ground(x,z))>.55))continue;
  if(sites.some(b=>Math.abs(x-b.x)<specs[b.type].size/2+1.5&&Math.abs(z-b.z)<specs[b.type].size/2+1.5||
     dist2(p,buildingEntrance(b,.75))<2)||roads.some(r=>dist2(p,r)<1.7)||local.some(n=>dist2(p,n)<(n.type==='wood'?1.9:1.45))||
     residents.some(w=>dist2(p,w)<1.65))continue;
  if(gatheringApproaches(home,p).filter(q=>own(q.x,q.z)).length<2)continue;
  spots.push(p)
 }
 spots.sort((a,b)=>dist2(a,home)-dist2(b,home)||a.x-b.x||a.z-b.z);
 for(const p of spots.slice(0,12)){
  const stone={...p,type:'stone',id:STARTER_STONE_ID};
  story.tutorialStone=p;navRevision++;
  // Re-test with the stone actually in collision/navigation, and keep a way
  // between the town/chest and every nearby door we might otherwise isolate.
  const clear=walkable(home.x,home.z)&&starterRoute(home,stone)&&starterDeliveryRoute(home)&&sites.filter(b=>complete(b)&&dist2(b,p)<5).every(b=>{
   const door=buildingEntrance(b,.75);
   return !walkable(door.x,door.z)||exactRoute(home,door)!==null
  });
  if(clear){sceneryDirty=objectsDirty=uiDirty=true;return stone}
  delete story.tutorialStone;navRevision++
 }
 return null
}
function starterObstacle(){
 if(!starterObstacleOpen())return null;
 if(starterObstacleCache?.state===S&&starterObstacleCache.revision===navRevision)return starterObstacleCache.node;
 const home=townLocal(0,2.6),story=S.progression;
 const all=makeNodes('Overworld').filter(n=>dist2(n,home)<=12);
 const local=all.filter(n=>Object.hasOwn(STARTER_OBSTACLES,n.type)&&dist2(n,home)<=11&&own(n.x,n.z)&&validNode(n))
  .sort((a,b)=>dist2(a,home)-dist2(b,home)||a.x-b.x||a.z-b.z);
 const result=(node=null)=>{
  starterObstacleCache={state:S,revision:navRevision,node};
  if(node&&story.starterObstacleTarget!==node.id){story.starterObstacleTarget=node.id;saveGame(true)}
  return node
 };
 if(!walkable(home.x,home.z)||!starterDeliveryRoute(home))return result();
 const stones=local.filter(n=>n.type==='stone');
 const marked=stones.find(n=>n.id===story.starterObstacleTarget);
 if(marked&&starterRoute(home,marked))return result(marked);
 const natural=stones.find(n=>starterRoute(home,n));
 if(natural)return result(natural);
 const extra=placeStarterStone(home,all);if(extra)return result(extra);
 // When there truly is no place for a stone, retain the old spare-resource
 // fallback, or allow cottage teaching to advance rather than trapping a save.
 for(const type of ['wood','food']){
  const others=local.filter(n=>n.type===type&&starterRoute(home,n));
  if(others.length>=2)return result(others[0]);
 }
 return result()
}
function recordStarterObstacleClear(n){
 if(R()!=='Overworld'||!Object.hasOwn(STARTER_OBSTACLES,n.type)||goalBuilding('house')||S.progression.goals.clearObstacle)return;
 const wasLesson=onboardingActive()&&S.progression.goals.resources;
 S.progression.goals.clearObstacle=true;uiDirty=true;
 if(wasLesson&&selected?.kind==='resource'&&selected.id===n.id){selected=null;window.gameHUD?.hidePanels()}
}
function starterObstacleDone(){
 return !!S.progression.goals.clearObstacle||!!S.progression.goals.cottage||S.progression.chapter>0||!!goalBuilding('house')||R()==='Overworld'&&!!S.progression.goals.resources&&!starterObstacle();
}
const chapterGoals=[
 {id:'profession',title:'Assign your first profession',done:gatheringAssigned,progress:()=>gatheringAssigned()?'Profession assigned':'Choose a gathering job',intro:'Give your first villager a job so they can collect supplies.',steps:['Select your villager.','Choose Woodcutter, Miner or Forager in the profession list.'],tip:'You can change professions whenever you need different supplies.',actions:[['Choose villager','people']]},
 {id:'resources',title:'Receive your first delivery',done:()=>S.harvest>0,progress:()=>Math.min(1,S.harvest)+' / 1 delivery · '+deliveryQuestDetail(),intro:'Collect raw materials and deliver them to the village supply chest.',steps:['Your assigned villager gathers supplies automatically.','Keep the game running during daylight until they return to storage.'],tip:'Click a particular tree or rock to assign a one-off clearing order.',actions:[['View gatherer','people']]},
 {id:'clearObstacle',title:'Clear an obstacle for your cottage',done:starterObstacleDone,progress:()=>starterObstacleDone()?'Site ready':'Clear one resource on owned land',intro:'Practise clearing space before building. A one-off order temporarily gives an available villager the right job; they return to their usual profession after delivering the materials.',steps:['Use Locate obstacle, then click or tap the marked resource in the world.','Choose Mine deposit, Cut down tree, or Harvest berries in the inspector.','Let the villager finish. Resources on owned land stay cleared.'],tip:'If your villager is carrying supplies or the game is paused, let them finish delivering before assigning the order.',actions:[['Locate obstacle','clearObstacle']]},
 {id:'cottage',title:'Build a cottage',done:()=>!!goalBuilding('house')&&complete(goalBuilding('house')),progress:()=>goalBuildProgress('house'),intro:'A cottage provides a home for one household.',cost:()=>specs.house.cost,steps:['Collect the materials shown above.','Assign Builder once the materials are ready. A backup Builder helps when their primary work is unavailable.','Open Village and select Cottage.','Find clear, dry, owned land. Click when the placement preview is green.','Wait for the builder to arrive and finish the house.'],tip:'Clear trees and rocks or flatten land if the preview is red. Press R to rotate before placing.',actions:[['Open cottage blueprint','house'],['Gather materials','people']]},
 {id:'settler',title:'Welcome a second settler',done:()=>adults().length>=2,progress:()=>Math.min(2,adults().length)+' / 2 adults',intro:'Travellers arrive naturally when a home is vacant. No recruitment payment is needed.',requirements:()=>[{ok:vacantHouses('Overworld').length>0,text:'Vacant homes: '+vacantHouses('Overworld').length}],steps:['Build a cottage for your first villager.','Build another cottage to provide a vacant home.','Keep the game running. With at least 4 food and no active threat, your first newcomer will start walking to the vacant cottage shortly.','Click the new adult to assign a profession.'],tip:'Adult children get the first vacant homes. Adults consume two food per day; children consume one.',actions:[['View households','recruit'],['Open cottage blueprint','house']]},
 {id:'farm',title:'Establish a farm',done:()=>!!goalBuilding('farm')&&complete(goalBuilding('farm')),progress:()=>goalBuildProgress('farm'),intro:'A wheat farm provides renewable food.',cost:()=>specs.farm.cost,steps:['Collect the materials shown above.','Make sure there is a Builder.','Open Production and choose Wheat farm.','Place it on clear, level, owned land and wait for construction.','Assign a villager as Farmer to harvest wheat and deliver food.'],tip:'This objective specifically requires a completed wheat farm, not a melon farm.',actions:[['Open wheat farm blueprint','farm'],['Choose a villager','people']]},
 {id:'territory',title:'Claim new territory',done:()=>S.owned.Overworld.length>1,progress:()=>Math.min(2,S.owned.Overworld.length)+' / 2 Overworld territories',intro:'Buy neighbouring plots to grow your kingdom.',cost:()=>({gold:goalPlotCost()}),requirements:()=>[{ok:R()==='Overworld',text:'Currently in the Overworld'}],steps:['Earn gold from trading or daily cottage income when food is available.','Click Expand land to see the overhead plot map.','Select a gold-outlined neighbouring plot to inspect its price.','Click Claim territory in the inspector.'],tip:'The first neighbouring plot costs 100 gold. Purchasing land does not automatically clear trees and rocks.',actions:[['Open expansion map','expand'],['Open trading post','trade']]},
 {id:'defence',title:'Defeat a hostile creature',done:()=>S.kills>0,progress:()=>Math.min(1,S.kills)+' / 1 enemies defeated',intro:'Defeat a wandering hostile creature. Finish the Barracks and assign an active Guard to trigger the first encounter.',requirements:()=>[{ok:!!readyDefence(),text:'Finished Barracks with a local Guard assigned'},{ok:S.r.arrows>0,text:S.r.arrows+' arrows available (archers only)'}],steps:['Unlock the Barracks by establishing your farm, welcoming a settler and claiming land. Build the Barracks to unlock Guard positions.','Assign a Guard. Archers are optional and require a tower and arrows.','Keep the Barracks staffed. One weak zombie will approach shortly after the Guard takes the post.','Defenders automatically respond. Defeat one hostile creature to unlock Chapter II.'],tip:'Early settlements encounter only one weak mob at a time. Full raids unlock in Chapter II. No test raid is needed.',actions:[['Choose defenders','people'],['Open defence buildings','defence']]}
];
const CHAPTERS=[
 {name:'I · A New Home',population:6,plots:3,homes:6,production:2,unlocks:['house','farm','well','storage','lumber','mine','barracks','tower','wall','gate','road','bridge','lamp','bench','fishdock']},
 {name:'II · The Village',population:16,plots:8,homes:12,production:4,unlocks:['market','forge','pen','melon','treefarm','cobble','sign','flowerbed','park','harbor']},
 {name:'III · A Growing Town',population:32,plots:20,homes:24,production:8,unlocks:['fountain','ballista','redwire','lever','redlamp','grinder','nether']},
 {name:'IV · The City',population:64,plots:45,homes:48,production:16,unlocks:['quartz','outpost','castle','end','ironfarm']},
 {name:'V · The Kingdom',population:150,plots:100,homes:100,production:32,unlocks:['palace']},
 {name:'VI · The Empire',population:300,plots:225,homes:200,production:64,unlocks:[]}
];
function chapterIndex(){let g=S.progression??={chapter:0,goals:{}};g.goals??={};for(let goal of chapterGoals)if(goal.done()&&!g.goals[goal.id]){g.goals[goal.id]=true;debugLog('quest','Objective completed',{id:goal.id,title:goal.title})}let c=globalCivic(),rank=kingdomState().rank,earned=chapterGoals.every(q=>g.goals[q.id])?1:0;if(c&&levelOf(c)>=2&&rank>=1&&riverStoryComplete())earned=Math.max(earned,2);if(c&&levelOf(c)>=3&&rank>=2&&riverStoryComplete())earned=Math.max(earned,3);if(rank>=4)earned=4;if(rank>=5)earned=5;g.chapter=Math.max(clamp(g.chapter||0,0,5),earned);return g.chapter}
function progressLimits(){return CHAPTERS[chapterIndex()]}
function progressLock(type){if(type==='cobblebridge')return progressLock('cobble')||progressLock('bridge');if(type==='quartzbridge')return progressLock('quartz')||progressLock('bridge');let advanced=advancedLock(type);if(advanced)return advanced;if(!specs[type]||['townmove','civic','hall'].includes(type))return '';let c=chapterIndex(),unlock=CHAPTERS.findIndex(ch=>ch.unlocks.includes(type));if(unlock>c)return 'Unlocks in Chapter '+CHAPTERS[unlock].name;if(c===0){if(type==='storage'&&R()==='Overworld'&&storageQuestOffered())return '';let g=S.progression.goals,need=type==='house'?['resources']:['farm','fishdock','mine','storage','lumber','well'].includes(type)?['cottage']:['barracks','tower','wall','gate'].includes(type)?['settler','farm','territory']:['road','bridge','lamp','bench'].includes(type)?['cottage']:[];let missing=need.find(id=>!g[id]);if(missing)return 'Complete: '+chapterGoals.find(q=>q.id===missing).title}return ''}
function buildLimit(type,count=1){if(R()!=='Overworld')return '';let p=progressLimits(),earlyDepot=type==='storage'&&storageQuestOffered()&&S.progression.chapter===0&&!S.progression.goals.cottage,max=(type==='ironfarm'||earlyDepot)?1:type==='house'?p.homes:specs[type]?.cat==='Production'?p.production:type==='barracks'||type==='tower'||type==='ballista'?p.production:Infinity;if(!Number.isFinite(max))return '';let used=buildings().filter(b=>b.type===type&&b.hp>0).length;return used+count>max?'Chapter limit: '+max+' '+specs[type].name+' buildings':''}
function laterGoals(c){let rank=kingdomState().rank,lv=globalCivic()?levelOf(globalCivic()):0;let next=[null,[['Build Town Hall',lv>=1],['Proclaim Village rank',rank>=1],['Upgrade to Grand Town Hall',lv>=2]],[['Proclaim Town rank',rank>=2],['Upgrade to Civic Palace',lv>=3]],[['Proclaim City rank',rank>=3],['Found another settlement',inhabitedSettlements().length>=2],['Proclaim Kingdom rank',rank>=4]],[['Proclaim Empire rank',rank>=5]],[['Empire established',true]]][c]||[];return next.map(([title,done])=>'<button class="goal-link '+(done?'goal-done':'')+'" onclick="openKingdom()"><span class="goal-status">'+(done?'✓':'○')+'</span><span>'+title+'</span><span class="goal-arrow">›</span></button>').join('')}
// Optional village tasks never feed chapterIndex() or change a construction unlock.
const STORAGE_PRACTICE={id:'storage',title:'Room to spare',type:'storage',steps:'Build a Storage depot to increase the village’s shared capacity. Villagers can deliver to its entrance.',done:alreadyBuiltStorage};
const TREE_FARM_PRACTICE={id:'treefarm',title:'Plant a Tree Farm',type:'treefarm',steps:'Build a Tree Farm on a clear, dry 5 × 5 site on owned land. Assign a Builder. When the trees mature, a Woodcutter can harvest them.',done:()=>S.buildings.some(b=>b.realm==='Overworld'&&b.type==='treefarm'&&b.hp>0&&(complete(b)||b.relocating===true))};
const TREE_FARM_LOW_WOOD=5;
function treeFarmPracticePending(){
 if(TREE_FARM_PRACTICE.done()&&!S.progression?.journal?.villagePractice_treefarm){markVillagePractice('treefarm');saveGame(true)}
 if(R()!=='Overworld'||practiceDone(TREE_FARM_PRACTICE)||techLocked('treefarm'))return false;
 const j=S.progression.journal??={};
 if(!j.villagePractice_treefarmOffered&&!buildLimit('treefarm')&&S.r.wood<=TREE_FARM_LOW_WOOD&&!buildings().some(b=>b.type==='treefarm'&&b.hp>0)){
  markVillagePractice('treefarmOffered');saveGame(true)
 }
 return j.villagePractice_treefarmOffered===true
}
const VILLAGE_PRACTICE=[STORAGE_PRACTICE,TREE_FARM_PRACTICE,
 {id:'paths',title:'Link the village',type:'road',steps:'Lay three touching path tiles on owned land. Use Draw line for a straight stretch, or place them one at a time.',done:()=>{
  const paths=new Set(S.roads.filter(p=>p.realm==='Overworld'&&['road','cobble','quartz'].includes(p.type)).map(p=>p.x+','+p.z));
  for(const tile of paths){const [x,z]=tile.split(',').map(Number);if([[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dz])=>paths.has((x+dx)+','+(z+dz))).length>=2)return true}
  return false
 }},
 {id:'fishing',title:'From river to table',type:'fishdock',steps:'Build a Fishing dock on a riverbank, assign a Fisher, and let them bring their catch to storage.',done:()=>false},
 {id:'grinder',title:'The first grinder haul',type:'grinder',steps:'Build a Mob grinder and connect an on lever, using redstone wire if needed. Leave it powered through one production cycle. The Redstone workshop teaches how to wire a circuit.',done:()=>false}
];
function practiceDone(q){return !!S.progression?.journal?.['villagePractice_'+q.id]||!!q.done()}
function markVillagePractice(id){const p=S.progression??={};(p.journal??={})['villagePractice_'+id]=true}
function storageQuestOffered(){return S.progression?.journal?.villagePractice_storageOffered===true}
function storageQuestPending(){return R()==='Overworld'&&storageQuestOffered()&&!practiceDone(STORAGE_PRACTICE)}
let newStorageQuestWorld=null;
function alreadyBuiltStorage(){return S.buildings.some(b=>b.type==='storage'&&(complete(b)||b.relocating===true&&b.hp>0))}
function noteStorageQuestFull(){
 if(R()!=='Overworld'||storageQuestOffered()||S.progression?.journal?.villagePractice_storage||
    storagePressure()<1||alreadyBuiltStorage())return;
 markVillagePractice('storageOffered');
 newStorageQuestWorld=S;uiDirty=true;
 debugLog('quest','Optional quest offered: Build Storage');
}
function syncStorageQuest(){
 // Older records may predate the journal entry, including a depot being moved.
 if(!S.progression?.journal?.villagePractice_storage&&alreadyBuiltStorage()){
  markVillagePractice('storage');saveGame(true)
 }
 noteStorageQuestFull();
 if(newStorageQuestWorld!==S)return;
 // Save at the UI boundary, not halfway through depositing a cargo transaction.
 newStorageQuestWorld=null;saveGame(true);
}
function readStorageQuest(){
 if(storageQuestPending()&&!S.progression.journal.villagePractice_storageSeen){
  markVillagePractice('storageSeen');saveGame(true)
 }
}
function storageQuestButton(where){
 return '<button type="button" class="quest-storage-offer" data-storage-quest="'+where+'" onclick="openStorageQuest()"><span>Build Storage</span><small>Optional</small><span aria-hidden="true">›</span></button>'
}
const ASSISTANT_QUEST_TITLE='Appoint an Assistant Mayor';
function assistantQuestHallReady(){const hall=globalCivic();return !!hall&&levelOf(hall)>=1}
function assistantQuestReady(){return R()==='Overworld'&&assistantQuestHallReady()&&kingdomState().rank>=1}
function assistantQuestDone(){return S.progression?.journal?.villagePractice_assistantMayor===true}
function syncAssistantQuest(){
 // The former chapter entry was recorded only after an actual appointment.
 if(!assistantQuestDone()&&(S.progression?.journal?.mayor===true||S.governance?.mayorId!=null&&kingdomState().rank>=1&&electedMayor())){
  markVillagePractice('assistantMayor');saveGame(true)
 }
}
function assistantQuestNew(){return assistantQuestReady()&&!assistantQuestDone()&&!S.progression?.journal?.villagePractice_assistantMayorSeen}
function assistantQuestButton(where){
 let done=assistantQuestDone();
 return '<button type="button" class="quest-storage-offer" data-assistant-quest="'+where+'" onclick="openAssistantQuest()"><span>'+ASSISTANT_QUEST_TITLE+'</span><small>'+(done?'Complete':'Optional')+'</small><span aria-hidden="true">›</span></button>'
}
window.openAssistantQuest=()=>{
 syncAssistantQuest();
 const done=assistantQuestDone(),ready=assistantQuestReady(),hall=assistantQuestHallReady(),village=kingdomState().rank>=1,title=deputyTitle();
 if(ready&&!done&&!S.progression?.journal?.villagePractice_assistantMayorSeen){markVillagePractice('assistantMayorSeen');saveGame(true)}
 modal('<div class="eyebrow">Optional quest · Village governance</div><h1>'+ASSISTANT_QUEST_TITLE+'</h1>'+
  (done?'<div class="goal-progress good">✓ Completed</div><p>You have appointed a villager to help run your settlement.</p>':
   '<p>Choose an adult villager to handle routine jobs under the policies you set. You stay in charge, and this quest is not required for the story.</p>'+
   (ready?'<p>At your current rank this role is called <b>'+title+'</b>. Pick a villager and select Appoint.</p><button class="gold" onclick="openAssistantQuestAppointment()">Open '+title+' &amp; policies</button>':
    '<div class="goal-req '+(hall?'good':'')+'">'+(hall?'✓ ':'○ ')+'Complete Town Hall Level 1</div>'+
    '<div class="goal-req '+(village?'good':'')+'">'+(village?'✓ ':'○ ')+'Proclaim Village rank</div>'+
    (R()==='Overworld'?(!hall?'<button class="gold" onclick="questNavigate(&quot;town&quot;)">View Town Square</button>':'<button class="gold" onclick="questNavigate(&quot;rank&quot;)">View Village requirements</button>'):'<p class="muted">Return to the Overworld to appoint someone.</p>')))+
  ' <button onclick="openObjectives()">‹ Quest journal</button>');
};
window.openAssistantQuestAppointment=()=>{
 if(!assistantQuestReady())return window.openAssistantQuest();
 returnToTownForQuest();window.openMayorAppointment();
};
const START_FAMILY_TITLE='Start a Family';
function questFamilyHome(){const people=new Map(S.workers.map(w=>[w.id,w]));const shares=(w,p)=>p&&w.id!==p.id&&w.homeId!=null&&w.homeId===p.homeId&&w.realm===p.realm&&!!houseFor(w);return S.workers.find(w=>{if(isChild(w))return w.parents?.some(id=>{const p=people.get(id);return shares(w,p)&&!isChild(p)});const p=people.get(w.partnerId);return shares(w,p)&&!isChild(p)&&p.partnerId===w.id})}
function startFamilyDone(){if(S.progression?.journal?.villagePractice_startFamily===true)return true;if(!questFamilyHome())return false;markVillagePractice('startFamily');return true}
function localFamilyAdults(){return adults().filter(w=>w.realm==='Overworld'&&w.hp>0)}
function startFamilyReady(){return startFamilyDone()||chapterIndex()>=1&&localFamilyAdults().length>=2&&familyHouses('Overworld').length>0}
function startFamilyLink(){return startFamilyReady()?'<button onclick="openStartFamilyQuest()">'+START_FAMILY_TITLE+(startFamilyDone()?' · Complete':' · Optional')+'</button>':''}
function familyQuestCottage(){const homes=familyHouses('Overworld');return homes.find(b=>levelOf(b)>=2&&residents(b).some(w=>!isChild(w)&&!w.partnerId))||homes.find(b=>levelOf(b)<2&&b.upgrade)||homes.find(b=>levelOf(b)<2&&b.hp>=70&&!b.fire&&residents(b).length)||homes.find(b=>levelOf(b)<2)||homes[0]}
window.focusFamilyQuestCottage=()=>{if(R()!=='Overworld')return toast('Return to the Overworld first.');const b=familyQuestCottage();if(!b)return window.goalAction('house');return onboardingAction({kind:'construction',building:b})};
window.openStartFamilyQuest=()=>{const done=startFamilyDone(),homes=familyHouses('Overworld'),people=localFamilyAdults(),housed=people.filter(w=>houseFor(w)).length;const room=homes.some(b=>levelOf(b)>=2),pending=homes.some(b=>levelOf(b)<2&&b.upgrade?.to>=2);const checks=[{ok:housed>=2,text:housed>=2?'Two adults have homes':'House two adult villagers ('+housed+' / 2)'},{ok:room,text:room?'Level 2 cottage ready':pending?'Finish the cottage upgrade already under way':'Upgrade an occupied cottage to level 2'},{ok:done,text:'A family shares a cottage'}];modal('<div class="eyebrow">Optional quest · Households</div><h1>'+START_FAMILY_TITLE+'</h1>'+(done?'<div class="goal-progress good">✓ Completed</div><p>A family has shared a home in your settlement.</p>':'<p>Give your villagers room to start a family. This quest does not affect story progression.</p>'+checks.map(({ok,text})=>'<div class="goal-req '+(ok?'good':'')+'">'+(ok?'✓ ':'○ ')+escapeText(text)+'</div>').join('')+'<p>Keep both adults housed and let the game run. Compatible, unrelated single adults can partner up on their own after at least one in-game day as residents. Keep a vacant cottage for new arrivals if nobody can pair yet.</p><p>Children are not required. Level 3 cottages can later make room for children when there is enough food and spare population capacity.</p>'+(R()!=='Overworld'?'<button class="gold" onclick="travel(\'Overworld\')">Return to Overworld</button>':'<button class="gold" onclick="focusFamilyQuestCottage()">'+(homes.length?'Locate cottage':'Open cottage blueprint')+'</button>'))+' <button onclick="openFamilies()">View households</button> <button onclick="openVillagePractice()">Village projects</button>')};
function villagePracticeVisible(q){if(q.id==='treefarm')return practiceDone(q)||treeFarmPracticePending();return practiceDone(q)||(R()==='Overworld'&&(!techLocked(q.type)||q.id==='storage'&&storageQuestOffered()))}
function villagePracticeLink(){return (startFamilyReady()||VILLAGE_PRACTICE.some(villagePracticeVisible)?'<button onclick="openVillagePractice()">Optional village quests</button> ':'')+realmQuestLinks()}
function villagePracticeCard(q){
 const done=practiceDone(q),lock=techLocked(q.type);
 if(done&&!S.progression?.journal?.['villagePractice_'+q.id])markVillagePractice(q.id);
 let detail='',buttons='';
 if(q.id==='storage'&&!done){
  const project=goalBuilding('storage'),full=storagePressure()>=1;
  const missing=Object.fromEntries(Object.entries(specs.storage.cost).filter(([k,n])=>(S.r[k]||0)<n).map(([k,n])=>[k,n-(S.r[k]||0)]));
  if(project&&!complete(project)){
   detail='<p class="muted">'+Math.floor(project.progress*100)+'% constructed. A Builder can finish the depot.</p>';
   if(project.realm===R())buttons='<button onclick="focusStorageQuestBuild()">Show construction</button>'
  }else{
   detail='<p class="muted">'+(full?'Storage is full. ':'')+'Build cost: '+costText(specs.storage.cost)+'.'+
    (Object.keys(missing).length?' Still needed: '+costText(missing)+'.':'')+'</p>';
   if(!lock){
    if(!Object.keys(missing).length)buttons='<button class="gold" onclick="questNavigate(\'storage\')">Open Storage blueprint</button>';
    else{
     detail+='<p class="muted">'+(full?'Spend available supplies, or sell some to a trader to make room. Then gather the missing materials.':'Gather the missing materials, then return here.')+'</p>';
     if(full)buttons='<button onclick="questNavigate(\'trade\')">Open Trading post</button>'
    }
   }
  }
 }else if(q.id==='treefarm'&&!done&&!lock){
  const cost=specs.treefarm.cost, missing=Object.entries(cost).filter(([k,n])=>(S.r[k]||0)<n).map(([k,n])=>[k,Math.ceil(n-(S.r[k]||0))]);
  const pending=buildings().find(b=>b.type==='treefarm'&&b.hp>0&&!complete(b));
  const limit=buildLimit('treefarm');
  detail='<p class="muted">Build cost: '+costText(cost)+'. No wood required.</p>';
  if(pending){
   detail+='<p class="muted">'+Math.floor((pending.progress||0)*100)+'% constructed. A Builder must finish it.</p>';
   buttons='<button onclick="focusTreeFarmPractice()">Show construction</button>'
  }else if(limit)detail+='<p class="muted">'+escapeText(limit)+'</p>';
  else if(missing.length){
   detail+='<p class="muted">Still needed: '+missing.map(([k,n])=>n+' '+k).join(' · ')+'.</p>';
   if(missing.some(([k])=>k==='stone')){
    detail+='<p>Mine a reachable stone deposit or assign a Miner.</p>';
    buttons+='<button onclick="questNavigate(\'people\')">Choose a Miner</button> ';
   }
   if(missing.some(([k])=>k==='gold')){
    detail+='<p>Collect taxes or sell surplus goods to a visiting trader.</p>';
    buttons+='<button onclick="questNavigate(\'trade\')">Check trade</button>';
   }
  }else buttons='<button class="gold" onclick="questNavigate(\'treefarm\')">Open Tree Farm blueprint</button>';
 }else if(q.id==='grinder'&&!done&&!lock){
  const plant=buildings().find(b=>b.type==='grinder'&&complete(b)),pending=!plant&&buildings().find(b=>b.type==='grinder'&&b.hp>0);
  detail='<p class="muted">Build cost: '+costText(specs.grinder.cost)+'.</p>';
  if(plant){
   detail+='<p class="muted">'+(isPowered(plant)?'Powered · wait for a production cycle and keep storage space for the haul.':'Unpowered · place a lever at the grinder or connect it with redstone wire, then switch the lever on.')+'</p>';
   buttons='<button onclick="focusRealmQuestSite('+plant.id+')">Locate Mob grinder</button>';
  }else if(pending){
   detail+='<p class="muted">Construction in progress. Assign a Builder to finish the grinder.</p>';
   buttons='<button onclick="focusRealmQuestSite('+pending.id+')">Show construction</button>';
  }else buttons='<button onclick="questNavigate(\'grinder\')">Open Mob grinder blueprint</button>';
 }else if(!done&&!lock)buttons='<button onclick="questNavigate(\''+q.type+'\')">Open '+specs[q.type].name+' blueprint</button>';
 return '<section class="upgrade-box"><b>'+(done?'✓ ':'○ ')+q.title+'</b><p>'+q.steps+'</p>'+detail+
  (!done&&lock?'<p class="muted">'+escapeText(lock)+'</p>':'')+buttons+
  (q.id==='fishing'&&!done&&!lock?'<button onclick="questNavigate(\'people\')">Choose a villager</button>':'')+
  (q.id==='grinder'&&!done&&!lock?'<button onclick="openRedstoneWorkshop()">Wiring help</button>':'')+'</section>'
}
window.focusTreeFarmPractice=()=>{
 const b=buildings().find(b=>b.type==='treefarm'&&b.hp>0&&!complete(b));
 if(b)onboardingAction({kind:'construction',building:b});
};
window.openStorageQuest=()=>{
 syncStorageQuest();readStorageQuest();
 modal('<div class="eyebrow">Optional quest · Village projects</div><h1>Build Storage</h1>'+
  '<p>This project is optional. Your chapter quest stays as it is.</p>'+villagePracticeCard(STORAGE_PRACTICE)+
  '<button onclick="openObjectives()">‹ Quest journal</button>');
};
window.focusStorageQuestBuild=()=>{
 const b=goalBuilding('storage');
 if(b?.realm===R()&&!complete(b))onboardingAction({kind:'construction',building:b})
};
window.openVillagePractice=only=>{
 syncStorageQuest();if(!only)readStorageQuest();
 modal('<div class="eyebrow">Optional quests</div><h1>Village projects</h1><p>Try these whenever you like. They are not required for the story.</p>'+
  (!only&&startFamilyReady()?'<section class="upgrade-box"><b>'+(startFamilyDone()?'✓ ':'○ ')+START_FAMILY_TITLE+'</b><p>Make room for a family in a bigger cottage.</p>'+startFamilyLink()+'</section>':'')+VILLAGE_PRACTICE.filter(q=>(!only||q.id===only)&&villagePracticeVisible(q)).map(villagePracticeCard).join('')+(only?'<button onclick="openVillagePractice()">All village projects</button> ':'')+'<button onclick="openObjectives()">‹ Quest journal</button>');
};
function recordPracticeFishing(w,k,n){if(k==='food'&&n>0&&w.fishCargo)markVillagePractice('fishing')}
window.openObjectives=()=>{renderGoals();let el=$('goals');modal('<div class="eyebrow">Kingdom progression</div><h1>'+escapeText(el.parentElement.querySelector('h3').textContent)+'</h1>'+(storageQuestPending()?storageQuestButton('journal'):'')+(assistantQuestReady()||assistantQuestDone()?assistantQuestButton('journal'):'')+el.innerHTML+villagePracticeLink()+redstoneJournalLink()+riverRuinQuestLink()+(chapterIndex()>=1?'<button onclick="openDeepMining()">Deep Mining · side quest</button> ':'')+'<button class="gold" onclick="openKingdom()">Kingdom ranks</button>')};

const VILLAGE_UPGRADE_TASKS=[['house','Cottage'],['farm','Wheat farm']];
function recordVillageUpgrade(b){if(b?.realm==='Overworld'&&complete(b)&&levelOf(b)>=2&&VILLAGE_UPGRADE_TASKS.some(([type])=>type===b.type))(S.progression.journal??={})['villageUpgrade_'+b.type]=true}
function villageUpgradeTasks(){const journal=S.progression.journal??={};return VILLAGE_UPGRADE_TASKS.map(([type,label])=>{const choices=S.buildings.filter(b=>b.realm==='Overworld'&&b.type===type&&b.hp>0);const finished=choices.find(b=>complete(b)&&levelOf(b)>=2);if(finished)recordVillageUpgrade(finished);const target=choices.find(b=>complete(b)&&b.upgrade)||choices.find(b=>complete(b)&&b.hp>=70&&!b.fire)||choices.find(complete)||choices[0];return {type,label,done:journal['villageUpgrade_'+type]===true,target}})}
window.focusVillageUpgrade=type=>{const entry=villageUpgradeTasks().find(item=>item.type===type);if(!entry||entry.done)return;if(R()!=='Overworld')return toast('Return to the Overworld to find this building.');if(!entry.target)return window.goalAction(type);return onboardingAction({kind:'construction',building:entry.target})};
window.openVillageUpgradeQuest=()=>{const tasks=villageUpgradeTasks(),count=tasks.filter(v=>v.done).length;
 const rows=tasks.map(({type,label,done,target:b})=>{let detail='';if(!done){if(!b)detail='<p class="muted">Build a '+label.toLowerCase()+' first.</p>';else if(!complete(b))detail='<p class="muted">Finish construction before upgrading.</p>';else if(b.upgrade)detail='<p class="muted">Upgrade queued · '+Math.floor(b.upgrade.progress*100)+'%. Only a finished upgrade counts.</p>';else {const cost=upgradeCost(b),req=[...upgradeRequirements(b),{ok:b.hp>=70&&!b.fire,text:'At least 70% condition and no fire'}];detail=req.map(r=>'<p class="'+(r.ok?'good':'muted')+'">'+(r.ok?'✓ ':'○ ')+escapeText(r.text)+'</p>').join('')+'<p class="'+(can(cost)?'good':'muted')+'">Materials: '+costText(cost)+'</p>'}}
 return '<section class="upgrade-box"><b>'+(done?'✓ ':'○ ')+label+' · Level 2</b>'+detail+(!done?'<button onclick="focusVillageUpgrade(&quot;'+type+'&quot;)" '+(R()!=='Overworld'?'disabled':'')+'>'+(b?'Locate '+label.toLowerCase():'Open '+label.toLowerCase()+' blueprint')+'</button>':'')+'</section>'}).join('');
 modal('<div class="eyebrow">Chapter 2 · Quest guide</div><h1>Upgrade a cottage and wheat farm</h1><div class="goal-progress '+(count===2?'good':'')+'">'+count+' / 2 upgrades completed</div><p>Select each building and choose Upgrade. Any cottage style counts.</p>'+(R()!=='Overworld'?'<button class="gold" onclick="travel(&quot;Overworld&quot;)">Return to Overworld</button>':'')+rows+'<button onclick="openObjectives()">Quest journal</button>')
};
const VILLAGE_MINE_QUEST='villageMine';
const VILLAGE_MINE_TITLE='Build a village mine';
function villageMineStory(){
 if(S.mineStory?.revision!==1){
  const d=riverRuin();
  S.mineStory={revision:1,grandfathered:kingdomState().rank>=1||(S.progression?.chapter||0)>1||
   !!(d?.work||d?.restored||d?.dismantled||S.riverStory?.terrainRecovery)};
 }
 return S.mineStory
}
function villageMineComplete(){
 const story=villageMineStory();
 if(!story.completed&&worldBuildings('mine').some(b=>levelOf(b)>=1))story.completed=true;
 return !!story.completed
}
function villageMineRequired(){return !villageMineStory().grandfathered&&!villageMineComplete()}
function villageMineQuestState(){
 if(villageMineComplete())return {done:true,detail:'Completed Overworld mine',label:'View mine quest'};
 const pending=S.buildings.find(b=>b.realm==='Overworld'&&b.type==='mine'&&b.hp>0&&!complete(b));
 if(R()!=='Overworld')return {detail:'Return to the Overworld',label:'View mine quest',hint:'This story objective needs a mine in your Overworld village.'};
 if(pending){
  const percent=Math.floor(clamp(pending.progress||0,0,.99)*100);
  return {pending,detail:'Mine under construction · '+percent+'%',label:'Locate mine construction',
   hint:'Placement reserves materials. Keep a Builder assigned until construction finishes.'}
 }
 const cost=specs.mine.cost,missing=Object.entries(cost).filter(([k,n])=>(S.r[k]||0)<n).map(([k,n])=>Math.ceil(n-(S.r[k]||0))+' '+k);
 const lock=techLocked('mine')||buildLimit('mine');
 return {cost,missing,lock,detail:lock|| (missing.length?'Need '+missing.join(' · '):'Choose a clear, dry 4 × 4 build site'),
  label:lock||missing.length?'View mine requirements':'Find mine build area',hint:'Build → Production → Mine. Keep a tile clear at the entrance, then assign a Builder.'}
}
function villageMineQuestRow(q){
 const p=villageMineQuestState();
 return q(VILLAGE_MINE_QUEST,1,VILLAGE_MINE_TITLE,!!p.done,p.detail,p.hint||'A completed mine supplies stone and ore with assigned Miners.','villageMine',p.label)
}
function findVillageMineSite(){
 const home=townPosition(),spots=[],seen=new Set(),origins=localAdults().filter(workingBuilder).map(w=>({x:w.x,z:w.z}));
 const hallApproach=riverTownApproach();if(hallApproach)origins.push(hallApproach);
 for(const plot of S.owned.Overworld.slice().sort((a,b)=>{
  const [x,z]=tilecenter(a),[X,Z]=tilecenter(b);return dist2(home,{x,z})-dist2(home,{x:X,z:Z})
 }).slice(0,6)){
  const [px,pz]=tilecenter(plot);
  for(let x=px-6.5;x<=px+5.5;x++)for(let z=pz-6.5;z<=pz+5.5;z++){
   const k=x+','+z;if(seen.has(k)||wet(Math.round(x),Math.round(z)))continue;
   seen.add(k);spots.push({x,z})
  }
 }
 for(const point of spots.sort((a,b)=>dist2(home,a)-dist2(home,b)).slice(0,300)){
  for(let rotation=0;rotation<4;rotation++){
   if(canBuild('mine',point.x,point.z,null,null,rotation))continue;
   const b={...point,rotation,type:'mine'},landing=buildingEntrance(b,.8);
   const direct=origins.some(o=>walkable(o.x,o.z)&&offlinePath(o,landing)&&routeConnectorClear(o.x,o.z,landing.x,landing.z));
   if(direct)return {...point,rotation};
  }
 }
 return null
}
window.openVillageMineQuest=(noSite=false)=>{
 if(kingdomState().rank<1&&!villageMineComplete())return window.openKingdom();
 const p=villageMineQuestState(),status='<div class="goal-progress '+(p.done?'good':'')+'">'+escapeText(p.detail)+'</div>',tasks=
  '<ol class="goal-steps"><li>Collect wood and stone. A surface Miner can gather stone before the mine exists.</li><li>Choose Mine under Build → Production and place it on clear, dry, claimed land. Leave the entrance open.</li><li>Assign a Builder and wait for construction to finish. Afterward, assign a Miner to produce stone and ore.</li></ol>';
 const resources=p.cost?'<h3>Materials</h3>'+Object.entries(p.cost).map(([k,n])=>'<div class="goal-req '+((S.r[k]||0)>=n?'good':'')+'">'+(icons[k]||'')+' '+escapeText(k)+' · '+Math.floor(S.r[k]||0)+' / '+n+'</div>').join(''):'';
 const tools=p.done?'':R()!=='Overworld'?'<button class="gold" onclick="travel(&quot;Overworld&quot;)">Return to Overworld</button>':p.pending?
  buildStaffHint()+'<button class="gold" onclick="focusVillageMine()">Locate mine construction</button>':p.lock?'':p.missing?.length?
  (storageFree()===0?'<p>Storage is full. Free capacity so villagers can deliver the missing materials.</p><button onclick="openTownStorage()">Review storage</button>':'')+
  '<button class="gold" onclick="questNavigate(&quot;people&quot;)">Manage gatherers</button>':
  (noSite?'<p class="muted">No clear build area was found nearby. Clear a 4 × 4 spot and leave a block at the entrance, or claim more land.</p><button onclick="questNavigate(&quot;expand&quot;)">Open expansion map</button> <button onclick="goalAction(&quot;mine&quot;)">Open Mine blueprint</button>':
   '<button class="gold" onclick="focusVillageMine()">Find mine build area</button>');
 modal('<div class="eyebrow">Chapter 2 · Quest guide</div><h1>'+VILLAGE_MINE_TITLE+'</h1>'+status+
  (!p.done?'<p>Finish a Mine before investigating the ruined watchtower.</p>'+resources+tasks:'<p>Your completed mine counts. Continue to Across the River.</p>')+
  tools+' <button onclick="openObjectives()">Quest journal</button>')
};
window.focusVillageMine=()=>{
 const p=villageMineQuestState();
 if(kingdomState().rank<1||p.done||R()!=='Overworld'||p.lock||p.missing?.length)return window.openVillageMineQuest();
 if(p.pending)return onboardingAction({kind:'construction',building:p.pending});
 const site=findVillageMineSite();if(!site)return window.openVillageMineQuest(true);
 closeModal();returnToTownForQuest();stopFollowing();window.gameHUD?.hidePanels();resetTools();
 window.changeTab('Production');window.choose('mine');
 if(mode!=='mine')return;
 rotation=site.rotation;hover={x:site.x,z:site.z,rawX:site.x,rawZ:site.z};
 target=[site.x,foundationHeight(site.x,site.z,specs.mine.size)+.3,site.z];distance=15;
 if(touchPlacement())refocusPlacement(hover);
 overlayKey='';touchBuildStatusKey='';updatePlacementControls();renderTouchPlacement();renderUI();
 toast(touchPlacement()?'Mine preview · tap Build here to place it.':'Mine blueprint ready · click the highlighted site to place it.');
};
window.villageMineQuestAction=()=>{
 const p=villageMineQuestState();
 if(R()!=='Overworld'||p.done||p.lock||p.missing?.length)return window.openVillageMineQuest();
 return window.focusVillageMine()
};
// A permanent quest journal. Completed milestones are never reintroduced by later losses.
function storyQuests(){
 let c=chapterIndex(),p=S.progression,rank=kingdomState().rank,core=globalCivic(),lv=core?levelOf(core):0;
 let first=chapterGoals.map(q=>({id:q.id,chapter:0,title:q.title,done:!!p.goals[q.id],detail:q.progress(),hint:q.steps[0],action:q.actions[0][1],label:q.actions[0][0],original:true}));
 let q=(id,chapter,title,done,detail,hint,action,label)=>({id,chapter,title,done,detail,hint,action,label});
 let region=rank>=1?regionalWorld():null,discovered=region&&(region.explored?.length||region.factions.some(f=>f.discovered)),scouts=region?activeRegionalScouts().filter(e=>!e.recalled):[],eta=scouts.length?Math.min(...scouts.map(scoutEta)):0;
 const upgrades=villageUpgradeTasks(),upgraded=upgrades.filter(item=>item.done).length,villageReady=rank===0&&lv>=1&&rankRequirements(1).every(r=>r.ok);
 let later=[
 q('hall',1,'Establish your Town Hall',lv>=1,'Civic building · '+lv+'/1','Select Town Square, meet the requirements and commission the upgrade.','town','Town Square'),
 q('village',1,'Proclaim your Village',rank>=1,rank>=1?'Village proclaimed':villageReady?'Town Hall ready · all requirements met':lv>=1?'Town Hall ready · meet the remaining requirements':'Finish the Town Hall first',
  'Once your settlement qualifies, proclaim it a Village. Build a mine before heading across the river. The Adviser appointment is optional.',
  villageReady?'proclaimVillage':'rank',villageReady?'Proclaim Village':'Review Village requirements'),
 ...(lv>=1&&rank>=1&&!villageMineStory().grandfathered?[villageMineQuestRow(q)]:[]),
 ...(lv>=1&&rank>=1&&!villageMineRequired()&&!riverStoryState().grandfathered?[riverStoryQuest(q)]:[]),
 q('scout',1,scouts.length?'Wait for a scout report':'Send a scout beyond the borders',discovered||!!p.scoutGuideDone,scouts.length?scouts.length+' out scouting · '+scoutEtaLabel(eta):'Exploration',scouts.length?'Keep the game running while your scout explores and returns. Discoveries appear when the scout gets home.':'Dispatch an adult scout. New settlements remain hidden until the scout returns.',scouts.length?'scoutStatus':'scout',scouts.length?'View scouts':'Dispatch scout'),
 ...((c===1&&lv>=1&&rank>=1)||upgraded===2?[q('villageUpgrades',1,'Upgrade a cottage and wheat farm',upgraded===2,upgraded+' / 2 upgrades completed','Finish a level 2 upgrade on one cottage of any style and a wheat farm.','villageUpgrades','View upgrades')]:[]),
 q('grand',1,'Upgrade to Grand Town Hall',lv>=2,'Civic level '+lv+'/2','Upgrade the Town Hall to grow the population limit.','town','Town Hall'),
 q('market',2,'Establish a market',!!worldBuildings('market').length,'Trade infrastructure','Build a market to expand trade.','market','Build market'),
 q('forge',2,'Establish a blacksmith',!!worldBuildings('forge').length,'Production infrastructure','Build a blacksmith to manufacture equipment.','forge','Build blacksmith'),
 q('townrank',2,'Become a Town',rank>=2,'Kingdom rank','Meet the population and infrastructure requirements. You become Mayor.','rank','View requirements'),
 q('palacecore',2,'Upgrade to Civic Palace',lv>=3,'Civic level '+lv+'/3','Upgrade your Grand Town Hall.','town','Town Hall'),
 q('city',3,'Become a City',rank>=3,'Kingdom rank','Grow your population and complete the city defences.','rank','View requirements'),
 q('outpost',3,'Establish a second settlement',rank>=4||rank>=3&&inhabitedSettlements().length>=2,'Regional expansion','Build an outpost and provide housing, or incorporate an inhabited regional settlement.','rank','Manage settlements'),
 q('castle',3,'Build a royal castle',!!worldBuildings('castle').length,'Royal infrastructure','Choose a suitable site for the castle.','castle','Build castle'),
 q('kingdom',3,'Become a Kingdom',rank>=4,'Kingdom rank','Meet the requirements and proclaim Kingdom rank.','rank','View requirements'),
 q('monarch',4,'Become King of Blockshire',rank>=4,'Royal government','Your Kingdom rank makes you King. Appoint local mayors to administer settlements.','rank','Royal government'),
 q('palace',4,'Build a royal palace',!!worldBuildings('palace').length,'Royal infrastructure','Construct the royal palace.','palace','Build palace'),
 q('empire',4,'Become an Empire',rank>=5,'Kingdom rank','Establish four inhabited settlements and a Nether colony.','rank','View requirements')
 ];
 p.journal??={};for(let item of later){
  if(item.id==='riverRuin'){if(item.done)p.journal[item.id]=true;else delete p.journal[item.id];continue}
  if(item.done||item.chapter<c&&item.id!=='scout')p.journal[item.id]=true;
  item.done=!!p.journal[item.id]
 }
 return [...first,...later]
}
function activeQuest(){let c=chapterIndex(),all=storyQuests();return all.find(q=>q.chapter===c&&!q.done)||all.find(q=>q.chapter<c&&!q.done)||null}
// A quest can be read while walking, but task actions that use the town
// camera, an inspector or placement must return to the town HUD first.
function returnToTownForQuest(){
 if(!player)return;
 playerStop();toast('Back in town view for this quest')
}
function questNavigate(action){closeModal();if(action==='town'){returnToTownForQuest();return window.selectTownCore()}if(action==='clearObstacle'){const n=starterObstacle();if(n)onboardingAction({kind:'clearObstacle',node:n});return}if(action==='villageMine')return window.villageMineQuestAction();if(action==='villageUpgrades')return window.openVillageUpgradeQuest();if(action==='riverRuin')return window.openRiverRuinQuest();if(action==='riverPlot'){returnToTownForQuest();const plot=riverQuestPlan(riverRuin()).claim;return plot?window.focusRiverPlot(plot):window.openRiverRuinQuest()}if(action==='riverBuild')return window.prepareRiverBridge();if(action==='riverBank')return window.focusRiverRuinBank();if(action==='riverFind')return window.focusDiscovery(riverRuin()?.id);if(action==='proclaimVillage')return window.proclaimVillageFromQuest();if(action==='rank')return window.openKingdom();if(action==='mayor')return window.openGovernance();if(action==='scout'||action==='scoutStatus')return window.openRegionalWorld(action==='scoutStatus');return window.goalAction(action)}
window.questNavigate=questNavigate;
window.questGuideAction=()=>{let q=activeQuest();if(q)window.openStoryQuest(q.id);else window.openObjectives()};
window.questQuickAction=()=>{let q=activeQuest();if(onboardingAction(onboardingPlan(q)))return;let w=firstGatherer();if(q?.id==='resources'&&w){closeModal();returnToTownForQuest();return window.focusWorker(w.id)}if(q)questNavigate(q.action);else window.openKingdom()};
window.openStoryQuest=id=>{let q=storyQuests().find(q=>q.id===id);if(!q)return;if(q.original)return openGoal(id);if(q.id===VILLAGE_MINE_QUEST)return window.openVillageMineQuest();if(q.id==='villageUpgrades')return window.openVillageUpgradeQuest();if(q.id==='riverRuin')return window.openRiverRuinQuest();let reward=q.id==='village'?villageBlueprintReward():'';let req=q.id==='village'&&!q.done?rankRequirements(1):q.action==='rank'&&kingdomState().rank<5?rankRequirements(kingdomState().rank+1):q.action==='town'?civicRequirements(civicCore()):[];modal('<div class="eyebrow">Chapter '+(q.chapter+1)+' · Quest guide</div><h1>'+escapeText(q.title)+'</h1><div class="goal-progress '+(q.done?'good':'')+'">'+(q.done?'✓ Completed':escapeText(q.detail))+'</div><p>'+escapeText(q.hint)+'</p>'+reward+(!q.done&&req.length?'<h3>Requirements</h3>'+req.map(r=>'<div class="goal-req '+(r.ok?'good':'')+'">'+(r.ok?'✓ ':'○ ')+escapeText(r.text)+'</div>').join(''):'')+(!q.done?'<button class="'+(q.action==='proclaimVillage'?'rank-ready-action':'gold')+'" onclick="questNavigate(\''+q.action+'\')">'+escapeText(q.label)+'</button>':'')+' <button onclick="openObjectives()">Quest journal</button>')};



/* Adaptive Chapter I onboarding, using real requirements rather than scripted clicks. */
function onboardingActive(){return R()==='Overworld'&&chapterIndex()===0&&!S.progression.tutorialDismissed&&!S.progression.onboardingGraduated}
function onboardingWorker(role){let p=localAdults().filter(w=>w.hp>0&&!w.regionalDuty&&!w.clearOrder&&!w.manualOrder&&!w.boatTrip&&!w.ferryOrder&&!w.autoBuild&&w.role!=='Mayor'&&!['Guard','Archer'].includes(w.role)&&!jobError(w,role));return p.find(w=>w.role===role)||p.find(w=>w.role==='Idle'&&!w.carry)||p.find(w=>!w.carry&&w.role!=='Farmer'&&w.role!=='Builder')||p.find(w=>!w.carry&&w.role!=='Builder')||p.find(w=>!w.carry&&w.role==='Builder'&&!buildings().some(buildJob))||p.find(w=>w.carry&&w.role!=='Builder')}
function onboardingPlan(q){
 if(!q||!onboardingActive())return null;
 const plan=(kind,tip,label,extra={})=>({kind,tip,label,...extra});
 const rolePlan=(role,reason,cost=null)=>{
  let w=onboardingWorker(role),name=w?.name||'a villager';
  if(!w)return plan('people','Choose an available adult to assign as '+role+'.','View villagers',{cost});
  if(w.carry&&w.role!==role)return plan('waitWorker',name+' is carrying supplies. Let them deliver these before changing to '+role+'. '+reason,'Focus '+name,{worker:w,role,cost});
  if(w.role===role)return plan('waitWorker',name+' is already '+role.toLowerCase()+'. '+reason+' '+(nightHours()?'Wait for daylight.':workerStatus(w)+'. Let the game run.'),'Focus '+name,{worker:w,role,cost});
  return plan('role',reason+' Tap below, then assign '+role+' to '+name+'.','Change '+name+' to '+role,{worker:w,role,cost});
 };
 const goldPlan=cost=>{
  let need=Math.max(0,Math.ceil(cost.gold-(S.r.gold||0))),reserve=Math.max(8,localAdults().length*4),quotes=traderQuotes().filter(a=>a[3]==='gold'&&S.r[a[1]]>=a[2]&&(a[1]!=='food'||S.r.food-a[2]>=reserve)&&!traderSaleBlock(a[1],a[2],a[4]));
  if(traderHere()&&quotes.length){let q=quotes.sort((a,b)=>b[4]-a[4])[0];return plan('trade','Need '+need+' more gold. Sell surplus '+q[1]+' to the trader.','Open trading post',{cost,quote:q})}
  if(!S.tutorialTraderUsed&&!S.trader)return plan('trade','Need '+need+' more gold. Invite the first trader or earn daily cottage income while food is available.','Invite trader',{cost});
  if(S.r.food<=reserve)return rolePlan(has('farm')?'Farmer':'Forager','Keep food available so cottages earn gold each day.',cost);
  return plan('waitGold','Need '+need+' more gold. Cottages earn gold each day while food is available. Sell surplus materials when a trader visits.','Trading post',{cost});
 };
 const material=(type,reason='')=>{
  let cost=specs[type].cost,missing=Object.entries(cost).filter(([k,n])=>(S.r[k]||0)<n);
  if(missing.length){let [k,n]=missing[0],role={wood:'Woodcutter',stone:'Miner',ore:'Miner',food:'Forager'}[k],need=Math.ceil(n-(S.r[k]||0)),why='Need '+need+' more '+k+'. '+reason;
   if(k==='gold')return goldPlan(cost);
   if(role==='Forager'&&has('farm')&&localAdults().some(w=>!jobError(w,'Farmer')))role='Farmer';
   if(storedResource(k)&&storageMaterialCap(k)<n)return plan('storage','Your '+storageName(k).toLowerCase()+' storage limit is below the amount needed for this job. Raise the limit or build more storage.','View storage',{cost});
   if(role)return rolePlan(role,why,cost);
   return plan('requirements','Gather '+need+' more '+k+' before building.','View requirements',{cost});
  }
  return plan('build',(reason?reason+' ':'')+'Open Build, choose '+specs[type].cat+', then select '+(type==='house'?'the cottage':specs[type].name)+'.','Open '+(type==='house'?'cottage':specs[type].name)+' blueprint',{type,cost});
 };
 const construction=b=>{let w=localAdults().find(workingBuilder);if(!w&&!localAdults().some(trainedBuilder))return rolePlan('Builder','Assign a Builder to finish '+specs[b.type].name+'.');if(!w)return plan('construction','Waiting for a Builder. An available Backup Builder can take the job if no primary Builder can.','Focus construction',{building:b});return plan('construction',w.name+' is your builder. '+Math.floor(b.progress*100)+'% complete. '+(nightHours()?'Work resumes in daylight.':'Let the simulation run.'),'Focus construction',{building:b,worker:w})};
 if(q.id==='profession')return rolePlan('Woodcutter','Collect timber for your first home.');
 if(q.id==='resources'){let w=firstGatherer();return w?plan('waitWorker',w.name+' · '+workerStatus(w)+'. Let them deliver their first supplies to camp.','Focus '+w.name,{worker:w}):rolePlan('Woodcutter','Assign a gathering profession first.')}
 if(q.id==='clearObstacle'){
  const n=starterObstacle(),w=localAdults().find(w=>w.manualOrder?.id===n?.id&&n);
  if(w)return plan('waitWorker',w.name+' is clearing the '+STARTER_OBSTACLES[n.type][0]+'. '+(nightHours()?'Work resumes in daylight.':'Let the game run.'),'Focus '+w.name,{worker:w});
  if(n){const [name,order]=STARTER_OBSTACLES[n.type],tap=touchGame()?'Tap':'Click',inspecting=selected?.kind==='resource'&&selected.id===n.id;
   return plan('clearObstacle',inspecting?'Choose '+order+' to give an available villager a one-off job.':tap+' the marked '+name+', then choose '+order+'.','Locate obstacle',{node:n});
  }
 }
 if(['cottage','settler','farm'].includes(q.id)){
  let type=q.id==='farm'?'farm':'house',b=buildings().find(b=>b.type===type&&b.hp>0&&!complete(b));
  if(q.id==='settler'){let vacant=vacantHouses('Overworld')[0];if(vacant){if(firstTutorialSettler()&&!S.incoming&&!firstSettlerReady()&&!activeHostiles('Overworld'))return rolePlan('Forager','Stock at least 4 food before the first settler arrives.');return plan('arrival',firstTutorialSettler()&&activeHostiles('Overworld')?'Your first settler waits until the village is safe.':'A vacant cottage attracts a settler automatically. Keep the game running; no recruitment payment is needed.','View households',{building:vacant})}}
  if(b)return construction(b);
  if(can(specs[type].cost)&&!localAdults().some(trainedBuilder))return rolePlan('Builder','Assign a Builder before placing '+(type==='house'?'a cottage':'a wheat farm')+'. In a solo village, switch your gatherer once the materials are ready.',specs[type].cost);
  return material(type,q.id==='settler'?'Build another cottage to welcome a settler.':'');
 }
 if(q.id==='territory'){
  if(has('farm')&&!localAdults().some(w=>w.role==='Farmer'||w.primaryRole==='Farmer')&&!S.progression.onboardingFarmerTaught)return rolePlan('Farmer','Assign a Farmer to your completed farm to keep food available.');
  let cost={gold:goalPlotCost()};
  if(expandMode&&selected?.kind==='territory'&&adjacent(selected.key)&&!S.owned[R()].includes(selected.key))cost.gold=territoryCost(selected.key);
  return can(cost)?plan('expand','You have enough gold. Open the territory map, select a gold-outlined neighbouring plot, then press Claim territory.','Open expansion map',{cost}):goldPlan(cost);
 }
 if(q.id==='defence'){
  let guard=readyDefence();
  if(guard)return plan('waitWorker',guard.name+' is defending the settlement. Keep the Barracks staffed until the first zombie arrives.','Focus '+guard.name,{worker:guard});
  let barracks=buildings().find(b=>b.type==='barracks'&&b.hp>0&&!complete(b));if(barracks)return construction(barracks);
  if(!localAdults().some(w=>!jobError(w,'Guard')))return material('barracks','Build a Barracks to unlock a Guard position.');
  return rolePlan('Guard','Defenders respond automatically to hostile creatures.');
 }
 return null
}
function onboardingCard(p){if(!p)return '';let cost=p.cost?'<div class="onboard-cost">'+Object.entries(p.cost).map(([k,n])=>{let have=Math.floor(S.r[k]||0);return '<span class="'+(have>=n?'ready':'missing')+'">'+(icons[k]||'')+' '+escapeText(k)+' <b>'+have+'/'+n+'</b></span>'}).join('')+'</div>':'';return '<div class="onboard-next"><small>NEXT STEP</small><p>'+escapeText(p.tip)+'</p>'+cost+'</div>'}
function onboardingAction(p){if(!p)return false;closeModal();
 if(['role','waitWorker','build','construction','clearObstacle'].includes(p.kind))returnToTownForQuest();
 switch(p.kind){
 case 'role':if(touchGame()){
  window.openWorkerProfession(p.worker.id,activeQuest()?.id==='profession');
  if(p.role==='Builder'&&selected?.kind==='worker'&&selected.id===p.worker.id)selected.guidedBuilder=true
 }else window.focusWorker(p.worker.id);break;
 case 'waitWorker':if(touchGame())window.peekWorker(p.worker.id);else window.focusWorker(p.worker.id);break;
 case 'clearObstacle':{
  if(expandMode)toggleExpansion(false);resetTools();stopFollowing();selected=null;window.gameHUD?.hidePanels();
  const n=p.node;explicitStarterMarker={state:S,id:n.id};target=[n.x,ground(n.x,n.z)+(n.type==='wood'?1:.35),n.z];distance=9;el=.9;renderUI();if(!onboardingActive())toast((touchGame()?'Tap':'Click')+' the '+STARTER_OBSTACLES[n.type][0]+' in the centre, then choose '+STARTER_OBSTACLES[n.type][1]+'.');break;
 }
 case 'people':window.goalAction('people');break;
 case 'build':if(expandMode)toggleExpansion(false);resetTools();window.changeTab(specs[p.type].cat);if(touchGame()&&!techLocked(p.type)&&!buildLimit(p.type)&&can(specs[p.type].cost)){window.choose(p.type);break}if(window.gameHUD)window.gameHUD.open('build');else $('buildDock').classList.add('mobile-open');renderUI();break;
 case 'construction':stopFollowing();resetTools();target=[p.building.x,ground(p.building.x,p.building.z),p.building.z];distance=14;selectBuilding(p.building.id);break;
 case 'arrival':window.openFamilies();break;
 case 'expand':window.goalAction('expand');break;
 case 'trade':case 'waitGold':window.goalAction('trade');break;
 case 'storage':window.openTownStorage();break;
 default:return false;
 }return true}
function onboardingComplete(){let p=S.progression;if(!p||p.onboardingGraduated||p.tutorialDismissed||chapterIndex()===0||!chapterGoals.every(q=>p.goals[q.id])||$('modal').classList.contains('show')||!$('loading').classList.contains('hidden'))return;p.onboardingGraduated=true;tutorialClear();saveGame(true);modal('<div class="eyebrow">Chapter I complete</div><h1>Your settlement is ready!</h1><p>You have learned to assign and change professions, collect supplies, build homes and farms, claim land and defend your people.</p><p>From Chapter II onward, you are in charge. The quest journal and its help button remain available whenever you need them.</p><button class="gold" onclick="closeModal()">Continue to Chapter II</button>')}

let tutorialHighlighted=null,tutorialWorldPoint=null;
function tutorialVisible(el){return !!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'}
function tutorialMark(el){if(tutorialHighlighted!==el){tutorialHighlighted?.classList.remove('tutorial-target');tutorialHighlighted=el}if(el)el.classList.add('tutorial-target')}
function tutorialClear(){tutorialMark(null);tutorialWorldPoint=null;let marker=$('tutorialWorldMarker');if(marker)marker.hidden=true}
function tutorialMobile(){return matchMedia('(pointer:coarse), (max-width:740px)').matches}
function tutorialPoint(p,label,height=1,actor=false){if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return;tutorialWorldPoint={state:S,realm:R(),p,label,height,actor}}
function tutorialRectOverlaps(a,b,pad=6){return a.left<b.right+pad&&a.right>b.left-pad&&a.top<b.bottom+pad&&a.bottom>b.top-pad}
// Keep marker positions on the same rendered camera frame; only the slow HUD
// occlusion rectangles and changed label dimensions need layout reads.
let riverBankMarkerUntil=0,riverMarkerState=null,riverCrossingMarker=null,riverFarBankMarker=null,worldMarkerLayout=null;
const worldMarkerBoxes=new WeakMap();
const markerObstacles='.top>.panel,#questGuide,#tutorialHint,#mobileNav,#right.show,#left.show,#buildDock.mobile-open,#buildDock.mobile-placement,#managementDock.mobile-open,.cam.mobile-open,#mapDock.phone-map-open,#worldToolBar,#placementControls,#councilNotice';
function worldMarkerLayoutFor(t,w,h){
 const panel=document.body.dataset.hudPanel,old=worldMarkerLayout;
 if(old&&old.w===w&&old.h===h&&old.panel===panel&&t-old.at<100)return old;
 worldMarkerLayout={at:t,w,h,panel,canvas:canvas.getBoundingClientRect(),ui:
  Array.from(document.querySelectorAll(markerObstacles)).filter(tutorialVisible).map(el=>el.getBoundingClientRect())};
 return worldMarkerLayout
}
function setWorldMarker(el,p,layout,label='',starter=false){
 if(!el)return;
 const hide=()=>{if(!el.hidden)el.hidden=true};
 if(!p||p[0]<18||p[0]>layout.w-18||p[1]<20||p[1]>layout.h-30)return hide();
 const x=layout.canvas.left+p[0],y=layout.canvas.top+p[1];
 let metrics=worldMarkerBoxes.get(el);
 if(!metrics||metrics.layout!==layout||metrics.label!==label||metrics.starter!==starter){
  const text=label&&el.querySelector('span');if(text&&text.textContent!==label)text.textContent=label;
  el.classList.remove('starter-marker-compact');el.hidden=false;
  const full=[el.offsetWidth,el.offsetHeight];let compact=full;
  if(starter){el.classList.add('starter-marker-compact');compact=[el.offsetWidth,el.offsetHeight]}
  metrics={layout,label,starter,full,compact};worldMarkerBoxes.set(el,metrics)
 }
 const overlaps=([w,h])=>{
  const r={left:x-w/2,right:x+w/2,top:y-h,bottom:y},c=layout.canvas;
  return r.left<c.left+4||r.right>c.right-4||r.top<c.top+4||r.bottom>c.bottom-4||layout.ui.some(ui=>tutorialRectOverlaps(r,ui))
 };
 const compact=starter&&overlaps(metrics.full);
 if(overlaps(compact?metrics.compact:metrics.full))return hide();
 const pos='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
 if(el.style.transform!==pos)el.style.transform=pos;
 if(starter)el.classList.toggle('starter-marker-compact',compact);
 if(el.hidden)el.hidden=false
}
function tutorialFrame(t){
 const marker=$('tutorialWorldMarker'),starter=marker?.classList.contains('starter-obstacle');
 const modalOpen=$('modal').classList.contains('show'),guide=tutorialWorldPoint;
 let point=null;
 if(guide?.state===S&&guide.realm===R()&&!player&&!modalOpen&&(!tutorialMobile()||starter)&&
    (!S.progression?.tutorialDismissed||explicitStarterMarker)){
  if(guide.actor){
   const bounds=actorOverlayBounds(guide.p);
   if(bounds)point=[(bounds.lo[0]+bounds.hi[0])/2,bounds.hi[1]+.23,(bounds.lo[2]+bounds.hi[2])/2]
  }else point=[guide.p.x,ground(guide.p.x,guide.p.z)+guide.height,guide.p.z];
 }
 if(riverMarkerState!==S){riverMarkerState=S;riverBankMarkerUntil=0}
 if(t>=riverBankMarkerUntil&&!(mode&&isBridge(mode)))riverBankMarkerUntil=0;
 const guideCrossing=riverBankMarkerUntil>0&&!player&&!modalOpen&&!expandMode&&!flattenMode&&R()==='Overworld';
 const ruin=guideCrossing?riverRuin():null;
 const bankHint=ruin&&!ruin.dismantled&&!ruin.restored?ruin.bridgeHint:null;
 const bank=bankHint&&!wet(bankHint.x,bankHint.z)?bankHint:null;
 const farHint=bank&&ruin?.bridgeBank,far=farHint&&!wet(farHint.x,farHint.z)?farHint:null;
 if(bank&&!riverCrossingMarker){
  const make=label=>{
   const m=document.createElement('span');m.className='river-narrative-marker';m.textContent=label;m.hidden=true;document.body.append(m);return m
  };
  riverCrossingMarker=make('Suggested crossing');riverFarBankMarker=make('Far bank')
 }
 if(!point&&marker&&!marker.hidden)marker.hidden=true;
 if(!bank&&riverCrossingMarker&&!riverCrossingMarker.hidden)riverCrossingMarker.hidden=true;
 if(!far&&riverFarBankMarker&&!riverFarBankMarker.hidden)riverFarBankMarker.hidden=true;
 if(!point&&!bank)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const project=projectionOverlay(w,h),layout=worldMarkerLayoutFor(t,w,h);
 if(point)setWorldMarker(marker,project(point),layout,guide.label,starter);
 if(bank)setWorldMarker(riverCrossingMarker,project([bank.x,ground(bank.x,bank.z)+1,bank.z]),layout);
 if(far)setWorldMarker(riverFarBankMarker,project([far.x,ground(far.x,far.z)+1,far.z]),layout)
}
function tutorialWelcome(){
 const firstJob=touchGame()?'Tap <b>Choose job</b> on the quest card, then pick Woodcutter.':'Open People, choose your villager and assign the Woodcutter profession.';
 modal('<div class="eyebrow">Chapter I · A new home</div><h1>Welcome to Blockshire</h1>'+
  '<p class="intro-lead">A new settlement starts with one villager. You decide how it grows.</p>'+
  '<article class="intro-first"><span class="intro-step" aria-hidden="true">01</span><div><div class="eyebrow">Your first task</div><h2>Give your villager a job</h2><p>'+firstJob+' You’ll use that timber for your first cottage.</p></div></article>'+
  '<p class="intro-guide"><b>Look for the gold hints.</b> They show you what to do next as new features unlock.</p>'+
  '<footer class="window-actions"><button type="button" onclick="skipGuidedGame()">Play without tips</button><button type="button" id="beginGuided" class="gold" onclick="startGuidedGame()">Start guided game</button></footer>',
  {kind:'intro',focus:'#beginGuided'});
}
window.startGuidedGame=()=>{S.progression.guideWelcome=true;S.progression.tutorialDismissed=false;questCollapsed=touchGame();closeModal();saveGame(true);renderUI()};
window.skipGuidedGame=()=>{S.progression.guideWelcome=true;window.dismissTutorial();closeModal()};
function tutorialModalGuide(q){let d=$('dialog'),h=d.querySelector('#gameWindowTitle')?.textContent||'',targetEl=null,tip='',key='',keepHighlight=false;
 let find=s=>Array.from(d.querySelectorAll(s)).find(x=>tutorialVisible(x)&&!x.disabled);
 if(q?.action==='rank'&&d.querySelector('[onclick="proclaimRank()"]')){key='rank';targetEl=find('[onclick="proclaimRank()"]');tip=targetEl?'All requirements met. Proclaim your next rank.':'Meet the listed population and infrastructure requirements, then proclaim the next rank.'}
 else if(h==='World map'){key='scout';targetEl=find('#scoutSend:not(:disabled)')||find('#scoutCandidate');tip='Choose a villager and a compass direction, then select Dispatch scout. The map fills in only when scouts return.'}
 else if(d.querySelector('#mayorCandidate')){key='deputy';targetEl=find('#mayorCandidate');tip='Choose a villager and press Appoint. Your deputy handles routine work, while you retain major decisions.'}
 else if(h==='Village households'&&q?.id==='settler'){key='households';tip='A free cottage attracts a new settler. Build another cottage if all homes are occupied.'}
 else if(h==='Trading post'){key='trade';let step=onboardingPlan(q);if(q?.id==='territory'&&step?.quote){key='trade-territory-sale';keepHighlight=true;let a=step.quote;targetEl=tradeTab==='sell'?find('[onclick="doTrade(\''+a[1]+'\','+a[2]+',\''+a[3]+'\','+a[4]+')"]'):find('.trade-tabs button:not(.active)');tip='Sell '+a[2]+' '+a[1]+' for '+a[4]+' gold. Use the Sell tab.'}else if(!traderHere()){if(q?.id==='territory'){key='trade-territory-wait';keepHighlight=true}targetEl=find('[onclick="callMerchant()"]');tip=targetEl?'Invite the first trader. Close this window and let the game run while they travel.':'Close this window to resume simulation and let the trader arrive or cottages earn their daily income.'}else{targetEl=find('[onclick^="doTrade("]');tip='Choose a sale or purchase. Keep enough food for your villagers.'}}
 else if(h==='Kingdom chronicle'){key='chronicle';targetEl=find('.menu-row');tip='Review your settlement history, visitors, blueprints, reputation and long-term projects here.'}
 else if(h==='Blueprint collection'){key='blueprint';targetEl=find('[onclick^="lifeChooseStyle("]');tip='Collect blueprints from chests or specialists, then select a design for future houses.'}
 else if(h==='Great projects'){key='projects';targetEl=find('[onclick^="lifeFund("]');tip='Fund stages whenever you have spare resources. Projects never expire.'}
 else if(h==='World landmarks'){key='landmarks';targetEl=find('[onclick^="lifeFocusLandmark("], [onclick^="lifeRestore("]');tip='Locate a cache, collect it and contribute restoration materials to preserve the monument.'}
 else if(h==='Travelling specialists'){key='visitors';targetEl=find('[onclick^="lifeCommission("]');tip='Complete commissions when you have spare supplies. They stay available after the visitor leaves.'}
 else if(h==='Settings'){key='settings';tip='Change preferences here. Music and sound are right here. Save and recover below.'}
 else if(h==='Living economy'){key='economy';tip='Review prices before buying or selling. Supplies, seasons and recent trading influence prices.'}
 else if(h==='Settlement reputations'){key='reputation';tip='Each settlement has its own scores. Improve local services, jobs and defences to build its reputation.'}
 else if(h==='Offline progress'){key='offline';tip='Enable limited work while away. You can return whenever you want without raids or hunger being simulated in your absence.'}
 else if(h==='Saved worlds'){key='saves';tip='Export a backup before making major changes. Import or recover a previous save here.'}
 else if(h==='Resources'){key='inventory';tip='Resources are shared across settlements. Construct storage when space runs low.'}
 let old=d.querySelector('.guide-modal-tip');let seen=S.progression.guideSeen??={};if(!key||seen[key]){old?.remove();tutorialMark(keepHighlight?targetEl:null);return}
 if(!old||old.dataset.guide!==key){old?.remove();old=document.createElement('div');old.className='guide-modal-tip';old.dataset.guide=key;let p=document.createElement('p');p.textContent=tip;let button=document.createElement('button');button.textContent='Got it';button.onclick=()=>{seen[key]=true;old.remove();tutorialMark(keepHighlight?targetEl:null);saveGame(true)};old.append(p,button);d.querySelector('.game-window-header')?.after(old)}else if(old.querySelector('p').textContent!==tip)old.querySelector('p').textContent=tip;
 tutorialMark(targetEl)
}
function tutorialGuide(){
 let el=$('tutorialHint');if(!el)return;el.style.removeProperty('display');let p=S.progression;if(!p||!onboardingActive()){
  el.hidden=true;$('dialog').querySelector('.guide-modal-tip')?.remove();tutorialClear();
  const n=explicitStarterMarker?.state===S?starterObstacle():null;
  if(n&&n.id===explicitStarterMarker.id&&selected?.id!==n.id){$('tutorialWorldMarker')?.classList.add('starter-obstacle');tutorialPoint(n,STARTER_OBSTACLES[n.type][0],n.type==='wood'?1.45:.63)}
  else explicitStarterMarker=null;
  return
 }
 let q=activeQuest(),plan=onboardingPlan(q),targetEl=null,tip='',world=null,worldLabel='',height=1;let sel=$('selection'),right=$('right').classList.contains('show'),left=$('left').classList.contains('show'),build=$('buildDock'),nav=s=>document.querySelector('#mobileNav [data-mobile-tab="'+s+'"]'),find=s=>Array.from(document.querySelectorAll(s)).find(tutorialVisible);
 tutorialWorldPoint=null;
 $('tutorialWorldMarker')?.classList.toggle('starter-obstacle',plan?.kind==='clearObstacle');
 if($('modal').classList.contains('show')){el.hidden=true;tutorialModalGuide(q);return}
 if(!q){el.hidden=true;tutorialClear();return}

 if(!plan){el.hidden=true;tutorialClear();return}
 tip=plan.tip;
 if(plan.kind==='role'&&plan.worker){
  world=plan.worker;worldLabel='Choose '+plan.role;height=2;
  if(right&&selected?.kind==='worker'&&selected.id===plan.worker.id){targetEl=sel.querySelector('[data-recommended-role="'+plan.role+'"]')||sel.querySelector('[data-profession="'+plan.role+'"]')||sel.querySelector('#inspectorJob');tip='Tap Assign '+plan.role+' in the villager panel.'}
  else if(left){targetEl=find('#people [onclick="inspectWorker('+plan.worker.id+')"]')}
  else targetEl=nav('people');
 }
 else if(plan.kind==='waitWorker'){world=plan.worker;worldLabel=plan.worker.name+' · '+plan.worker.role;height=2;if(speed===0)tip='Press Play to resume the simulation. '+tip}
 else if(plan.kind==='construction'){world=plan.building;worldLabel='Construction in progress';height=2}
 else if(plan.kind==='clearObstacle'){
  if(right&&selected?.kind==='resource'&&selected.id===plan.node.id)targetEl=sel.querySelector('[onclick^="harvestOrder("]');
  else{world=plan.node;worldLabel=STARTER_OBSTACLES[plan.node.type][0];height=plan.node.type==='wood'?1.45:.63}
 }
 else if(plan.kind==='build'){
  if(mode===plan.type){targetEl=touchPlacement()?$('touchBuildConfirm'):$('placementControls');tip=touchPlacement()?'Tap ground to position the preview, then tap Build here.':'Tap or click clear, dry land when the placement preview is green. Rotate if needed.';if(hover){world=hover;worldLabel='Place building';height=.3}}
  else if(build.classList.contains('mobile-open')){let tile=build.querySelector('[onclick="choose(\''+plan.type+'\')"]');targetEl=tutorialVisible(tile)?tile:Array.from($('tabs').querySelectorAll('button')).find(b=>b.textContent.trim()===specs[plan.type].cat);tip=tile&&tutorialVisible(tile)?'Select the highlighted blueprint.':'Open '+specs[plan.type].cat+' and select '+specs[plan.type].name+'.'}
  else targetEl=nav('build');
 }
 else if(plan.kind==='expand'){if(expandMode){if(right&&selected?.kind==='territory'){targetEl=sel.querySelector('[onclick^="claimTerritory("]');tip=targetEl&&!targetEl.disabled?'Press Claim territory to purchase this plot.':'Select an affordable gold-outlined neighbouring plot.'}else{targetEl=$('expandLegend');tip='Tap a gold-outlined neighbouring plot to inspect it.'}}else targetEl=nav('map')}
 else if(plan.kind==='trade'||plan.kind==='waitGold'){if(traderVisible()){world=S.trader;worldLabel='Travelling trader';height=2}targetEl=find('#questGuide .quest-go,#questGuide .quest-summary')}
 else if(plan.kind==='people')targetEl=nav('people');
 else if(plan.kind==='storage'){targetEl=find('.storage-hud')||find('#moreResources');}

 if(world&&(!tutorialMobile()||plan.kind==='clearObstacle')&&!tutorialVisible(targetEl))tutorialPoint(world,worldLabel,height,world===plan.worker||world===S.trader);
 if(tutorialMobile()&&!right&&!left&&!build.classList.contains('mobile-open')&&!mode&&!expandMode){let action=find('#questGuide .quest-go,#questGuide .quest-summary');if(tutorialVisible(action))targetEl=action;}
 if(!tutorialVisible(targetEl)&&!['waitWorker','construction','arrival'].includes(plan.kind))targetEl=find('#questGuide .quest-go,#questGuide .quest-summary');
 tutorialMark(targetEl||null);
 // The tracker owns the tip wherever it is visible, including its compact form.
 // Avoid a second floating copy and keep the real highlighted control unobstructed.
 const inline=$('questInlineHint');
 if(tutorialVisible(inline)){
  const msg=inline.querySelector('p');
  if(msg&&msg.textContent!==tip)msg.textContent=tip;
 }
 const fallback=!tutorialVisible(inline)&&!tutorialVisible($('questGuide')?.querySelector('.quest-short-summary'))&&!touchPlacement()&&!right&&!left&&!build.classList.contains('mobile-open')&&!expandMode&&(!document.body.dataset.hudPanel||document.body.dataset.hudPanel==='none');
 el.hidden=!fallback;
 if(fallback){
  // On compact layouts the old floating hint is deliberately hidden by CSS.
  // Only override that when the tracker is off and there is no competing panel.
  el.style.setProperty('display','block','important');
  const msg=el.querySelector('span');if(msg.textContent!==tip)msg.textContent=tip;
  let action=$('tutorialFallbackAction');
  if(!action){action=document.createElement('button');action.type='button';action.id='tutorialFallbackAction';action.onclick=()=>window.questQuickAction();el.querySelector('.guide-hint-row').after(action)}
  if(action.textContent!==plan.label)action.textContent=plan.label;
 }else el.style.removeProperty('display');
}
window.dismissTutorial=()=>{S.progression.tutorialDismissed=true;$('tutorialHint').hidden=true;$('tutorialHint').style.removeProperty('display');$('dialog').querySelector('.guide-modal-tip')?.remove();tutorialClear();saveGame(true);renderQuestGuide()};
window.restartTutorial=()=>{if(chapterIndex()>0){toast('Chapter I is complete. Use the quest journal for optional instructions.');return}S.progression.tutorialDismissed=false;S.progression.guideSeen={};questCollapsed=false;saveGame(true);renderQuestGuide();tutorialGuide()};

let questRefreshAt=0,questCollapsed=false;try{let stored=localStorage.getItem(KEY+'-quest-compact');questCollapsed=stored===null?touchGame():stored==='1'}catch(_){}
const questShortViewport=matchMedia('(max-height:480px)');
let questShortExpanded=false;
questShortViewport.addEventListener('change',()=>{questShortExpanded=false;renderQuestGuide();tutorialGuide()});
let questTrackerHidden=false;try{questTrackerHidden=localStorage.getItem(KEY+'-quest-hidden')==='1'}catch(_){}
const OPTIONAL_OFFER_GAP=25;let currentOptionalOffer=null,optionalOfferWorld=null;
function optionalQuestOffers(forNotice=true){const project=id=>VILLAGE_PRACTICE.find(q=>q.id===id);const ready=id=>!practiceDone(project(id))&&!techLocked(project(id).type);const j=S.progression.journal??={};return [
{id:'storage',title:'Build Storage',ready:storageQuestPending()&&(!forNotice||!j.villagePractice_storageSeen),open:()=>window.openStorageQuest()},
{id:'treefarm',title:TREE_FARM_PRACTICE.title,ready:treeFarmPracticePending(),open:()=>window.openVillagePractice('treefarm')},
{id:'paths',title:'Link the village',ready:!!S.progression.goals?.cottage&&ready('paths'),open:()=>window.openVillagePractice('paths')},
{id:'fishing',title:'From river to table',ready:!!S.progression.goals?.farm&&ready('fishing'),open:()=>window.openVillagePractice('fishing')},
{id:'family',title:START_FAMILY_TITLE,ready:startFamilyReady()&&!startFamilyDone(),open:()=>window.openStartFamilyQuest()},
{id:'assistant',title:ASSISTANT_QUEST_TITLE,ready:assistantQuestReady()&&!assistantQuestDone()&&(!forNotice||!j.villagePractice_assistantMayorSeen),open:()=>window.openAssistantQuest()},
{id:'mining',title:'Deep Mining',ready:chapterIndex()>=1&&!j.deepMineReward&&buildings().some(b=>b.type==='mine'&&complete(b)),open:()=>window.openDeepMining()},
{id:'redstone',title:'Redstone workshop',ready:redstoneWorkshopUnlocked()&&!j.wiredLamp,open:()=>window.openRedstoneWorkshop()},
{id:'grinder',title:'The first grinder haul',ready:ready('grinder'),open:()=>window.openVillagePractice('grinder')},...realmQuestOpenings()]}
function availableOptionalQuests(){return R()==='Overworld'?optionalQuestOffers(false).filter(q=>q.ready):realmQuestOpenings().filter(q=>q.realm===R()&&q.ready)}
window.openAvailableOptionalQuests=()=>{
 const quests=availableOptionalQuests();
 modal('<div class="eyebrow">Quest journal</div><h1>Optional quests</h1><p>These projects do not block the main story.</p>'+
  (quests.length?'<div class="optional-quest-list">'+quests.map(q=>'<button type="button" onclick="selectAvailableOptionalQuest(\''+q.id+'\')">'+escapeText(q.title)+' <span aria-hidden="true">›</span></button>').join('')+'</div>':'<p class="muted">No optional quests available right now.</p>')+
  '<button type="button" onclick="openObjectives()">‹ Quest journal</button>');
};
window.selectAvailableOptionalQuest=id=>availableOptionalQuests().find(q=>q.id===id)?.open();
function optionalQuestOffer(canShow=false){if(optionalOfferWorld!==S){optionalOfferWorld=S;currentOptionalOffer=null}if(!S?.progression||R()!=='Overworld')return null;const eligible=optionalQuestOffers().filter(q=>q.ready);let record=S.progression.optionalOfferState,changed=false;if(!record||record.version!==1||!Array.isArray(record.pending)||!record.seen||typeof record.seen!=='object'||!Number.isFinite(record.nextAt)){record=S.progression.optionalOfferState={version:1,pending:[],seen:{},nextAt:0};changed=true;const fresh=S.elapsed<1&&!S.harvest&&!S.progression.goals?.cottage;if(!fresh)for(const q of eligible)if(q.id!=='storage'&&q.id!=='treefarm')record.seen[q.id]=true}for(const q of eligible)if(!record.seen[q.id]&&!record.pending.includes(q.id)){record.pending.push(q.id);changed=true}if(currentOptionalOffer&&!eligible.some(q=>q.id===currentOptionalOffer))currentOptionalOffer=null;if(canShow&&!currentOptionalOffer&&S.elapsed>=record.nextAt){const next=eligible.find(q=>record.pending.includes(q.id)&&!record.seen[q.id]);if(next){currentOptionalOffer=next.id;record.pending=record.pending.filter(id=>id!==next.id);record.seen[next.id]=true;record.nextAt=S.elapsed+OPTIONAL_OFFER_GAP;changed=true}}if(changed)saveGame(true);return eligible.find(q=>q.id===currentOptionalOffer)||eligible.find(q=>record.pending.includes(q.id)&&!record.seen[q.id])||null}
function optionalOfferMarkup(){const canShow=!questTrackerHidden&&!player&&!['toast','arrivalJobNotice','builderRosterNotice'].some(id=>$(id)&&!$(id).hidden)&&$('loading').classList.contains('hidden')&&!$('modal').classList.contains('show')&&(!document.body.dataset.hudPanel||document.body.dataset.hudPanel==='none');const offer=optionalQuestOffer(canShow);if(!canShow||!offer||offer.id!==currentOptionalOffer)return '';const special=offer.id==='storage'?' data-storage-quest="tracker"':offer.id==='assistant'?' data-assistant-quest="tracker"':'';return '<div class="quest-optional-notice" role="group" aria-label="Optional quest available"><button type="button" class="quest-storage-offer"'+special+' onclick="openOptionalOffer()"><span>'+escapeText(offer.title)+'</span><small>Optional</small><span aria-hidden="true">›</span></button><button type="button" class="quest-optional-dismiss" aria-label="Dismiss optional quest notice" onclick="dismissOptionalOffer()">×</button></div>'}
function closeOptionalOffer(){currentOptionalOffer=null;const rec=S.progression.optionalOfferState;if(rec){rec.nextAt=Math.max(rec.nextAt,S.elapsed+OPTIONAL_OFFER_GAP);saveGame(true)}}
window.dismissOptionalOffer=()=>{closeOptionalOffer();renderQuestGuide();$('questTrackerToggle')?.focus()};
window.openOptionalOffer=()=>{const offer=optionalQuestOffer(false);if(!offer||offer.id!==currentOptionalOffer)return;closeOptionalOffer();offer.open()};
function syncQuestTrackerButton(){
 const button=$('questTrackerToggle'),widget=$('questGuide');
 if(!button||!widget)return;
 const showing=widget.getClientRects().length>0;
 button.setAttribute('aria-pressed',String(showing));
 button.classList.toggle('active',showing);
 const offer=optionalQuestOffer();
 button.classList.toggle('storage-quest-unread',!!offer);
 button.title=(showing?'Hide quest tracker':'Show quest tracker')+(offer?' · Optional: '+offer.title:'');
}
window.toggleQuestTracker=()=>{
 const widget=$('questGuide'),panel=document.body.dataset.hudPanel;
 if(!widget||panel==='placement'||panel==='world-tool'||panel==='modal')return;
 const showing=widget.getClientRects().length>0;
 questTrackerHidden=showing;
 try{localStorage.setItem(KEY+'-quest-hidden',showing?'1':'0')}catch(_){}
 if(!showing&&panel&&panel!=='none')window.gameHUD?.hidePanels();
 renderQuestGuide();tutorialGuide();window.gameHUD?.sync();
};
window.toggleQuestWidget=()=>{if(questShortViewport.matches)questShortExpanded=!questShortExpanded;else{questCollapsed=!questCollapsed;try{localStorage.setItem(KEY+'-quest-compact',questCollapsed?'1':'0')}catch(_){}}renderQuestGuide();tutorialGuide()};
function touchQuestActionLabel(plan,q){
 if(plan?.kind==='role')return 'Choose job';
 if(plan?.kind==='build')return 'Blueprint';
 if(plan?.kind==='expand')return 'Claim land';
 if(plan?.kind==='waitWorker'||plan?.kind==='construction')return 'Show me';
 return plan?.label||q?.label||'Kingdom';
}
function renderQuestGuide(){let el=$('questGuide');if(!el)return;el.hidden=questTrackerHidden;syncQuestTrackerButton();let q=activeQuest(),c=chapterIndex(),all=storyQuests(),current=all.filter(v=>v.chapter===c),done=current.filter(v=>v.done).length;
 const questActionClass=q?.action==='proclaimVillage'?'rank-ready-action':'gold';
 const short=questShortViewport.matches,collapsed=short?!questShortExpanded:questCollapsed;
 const optionalShortcut=!collapsed&&!questTrackerHidden&&availableOptionalQuests().length>0;
 el.classList.toggle('quest-short',short);el.classList.toggle('quest-collapsed',collapsed);let gather=q?.id==='resources'?firstGatherer():null,plan=onboardingPlan(q),html=collapsed&&short?'<div class="quest-short-summary"><button type="button" class="quest-summary" onclick="toggleQuestWidget()" aria-expanded="false" aria-label="Expand current quest" title="'+escapeText(q?.title||'Kingdom established')+'"><span class="quest-short-copy"><small>Chapter '+(c+1)+' · '+done+'/'+current.length+'</small><b>'+escapeText(q?.title||'Kingdom established')+'</b></span><span class="quest-expand" aria-hidden="true">＋</span></button><button type="button" class="' +questActionClass+ ' quest-go" onclick="questQuickAction()" title="'+escapeText(plan?.label||q?.label||'Kingdom')+'" aria-label="'+escapeText(plan?.label||q?.label||'Kingdom')+'"><span>'+escapeText(touchQuestActionLabel(plan,q))+'</span></button><button type="button" class="quest-journal" onclick="openObjectives()" aria-label="Open quest journal">Journal</button></div>':collapsed&&touchGame()?'<div class="touch-quest-summary"><button class="quest-summary" onclick="toggleQuestWidget()" aria-expanded="false" aria-label="Expand current quest" title="'+escapeText(q?.title||'Kingdom established')+'"><span><small>Chapter '+(c+1)+' · '+done+'/'+current.length+'</small><b>'+escapeText(q?.title||'Kingdom established')+'</b></span><span class="quest-expand" aria-hidden="true">＋</span></button><button class="' +questActionClass+ ' quest-go" onclick="questQuickAction()" aria-label="'+escapeText(plan?.label||q?.label||'Kingdom')+'">'+escapeText(touchQuestActionLabel(plan,q))+'</button></div>':collapsed?'<button class="quest-summary" onclick="toggleQuestWidget()" aria-expanded="false" aria-label="Expand current quest"><span class="quest-summary-icon">◆</span><span><small>Chapter '+(c+1)+' · '+done+'/'+current.length+'</small><b>'+escapeText(q?.title||'Kingdom established')+'</b></span><span class="quest-expand">＋</span></button>':'<div class="quest-topline'+(optionalShortcut?' quest-topline-optional':'')+'"><small>Chapter '+(c+1)+' <span>· '+done+'/'+current.length+'</span></small><button class="quest-journal" onclick="openObjectives()" aria-label="Open quest journal">Journal ›</button>'+ (optionalShortcut?'<button type="button" class="quest-journal quest-optional-link" onclick="openAvailableOptionalQuests()">Optional quests</button>':'')+'<button class="quest-minimize" onclick="toggleQuestWidget()" aria-label="Minimize current quest" aria-expanded="true">−</button></div><div class="quest-copy"><b>'+escapeText(q?.title||'Your empire is established')+'</b><span>'+escapeText(q?.detail||'Continue developing your kingdom')+'</span><div class="quest-meter"><i style="width:'+(current.length?done/current.length*100:100)+'%"></i></div></div>'+onboardingCard(plan)+'<div class="quest-buttons"><button class="' +questActionClass+ ' quest-go" onclick="questQuickAction()">'+escapeText(plan?.label||(gather?'Focus '+gather.name:q?.label||'Kingdom'))+' <span aria-hidden="true">›</span></button><button class="quest-all" onclick="questGuideAction()" aria-label="Quest instructions">?</button></div>'+(gather?'<div class="quest-help-actions"><button onclick="openQuestHelp()">Why is this stalled?</button><button onclick="openDebugLogs(\'worker\')">Logs</button></div>':'');
 if(plan&&(!short||!collapsed)){
  const skip='<button type="button" aria-label="Turn off guided tips" onclick="dismissTutorial()">Skip tips</button>';
  if(collapsed)html+='<div id="questInlineHint" class="onboard-next"><p>'+escapeText(plan.tip)+'</p>'+skip+'</div>';
  else html=html.replace('<div class="onboard-next">','<div id="questInlineHint" class="onboard-next">').replace('</div><div class="quest-buttons">',skip+'</div><div class="quest-buttons">');
 }
 html+=optionalOfferMarkup();
 updateMarkup(el,html);
 let dock=$('managementDock');if(dock){for(let [selector,show] of [['[onclick="openGovernance()"]',!!globalCivic()&&complete(globalCivic())&&(mayorTestMode()||kingdomState().rank>=1)],['[onclick="openResearch()"]',c>=1],['[onclick="openEconomy()"]',c>=1],['[onclick="openMilitary()"]',!techLocked('barracks')],['[onclick="openTrader()"]',!!S.progression.goals.cottage||c>0],['[onclick="openRegionalWorld()"]',explorationUnlocked()]]){let b=dock.querySelector(selector);if(b)b.hidden=!show}}
 document.documentElement.classList.toggle('early-game',c===0);
 let expand=$('expandTool');if(expand)expand.hidden=c===0&&!S.progression.goals.farm;
 let coverage=$('coverage');if(coverage)coverage.hidden=!!techLocked('barracks');
}
function renderGoals(){queueRiverSurvey();questRefreshAt=performance.now();syncStorageQuest();syncAssistantQuest();renderQuestGuide();tutorialGuide();let c=chapterIndex(),all=storyQuests(),current=activeQuest(),limits=progressLimits(),rows=all.filter(q=>q.chapter<=c&&!q.done),past=all.filter(q=>q.done),row=q=>'<button class="goal-link '+(q.done?'goal-done':q.id===current?.id?'quest-current':'')+'" onclick="openStoryQuest(\''+q.id+'\')"><span class="goal-status">'+(q.done?'✓':'○')+'</span><span>'+escapeText(q.title)+'</span><span class="goal-arrow">›</span></button>';
 let html=rows.map(row).join('')+(past.length?'<details class="quest-history"><summary>Completed quests · '+past.length+'</summary>'+past.map(row).join('')+'</details>':'')+'<p class="muted">Population limit '+limits.population+' · Territory limit '+limits.plots+'</p>';
 let el=$('goals');el.parentElement.querySelector('h3').textContent='CHAPTER '+limits.name.toUpperCase();if(renderGoals.last!==html){el.innerHTML=html;renderGoals.last=html}
}
function openGoal(id){let g=chapterGoals.find(g=>g.id===id);if(!g)return;let step=activeQuest()?.id===id?onboardingPlan(activeQuest()):null;let done=!!S.progression.goals[g.id]||g.done(),cost=done?{}:g.cost?.()||{},requirements=done?[]:g.requirements?.()||[];
 let rows=Object.entries(cost).map(([k,n])=>'<div class="goal-req '+((S.r[k]||0)>=n?'good':'')+'"><span>'+ (icons[k]||'')+' '+k+'</span><b>'+Math.floor(S.r[k]||0)+' / '+n+'</b></div>').join('')+requirements.map(r=>'<div class="goal-req '+(r.ok?'good':'')+'">'+(r.ok?'✓ ':'○ ')+r.text+'</div>').join('');
 modal('<div class="eyebrow">Chapter I · A new home</div><h1>'+g.title+'</h1><div class="goal-progress '+(done?'good':'')+'">'+(done?'✓ Completed':'In progress')+' · '+(done?'Recorded in journal':g.progress())+'</div><p>'+g.intro+'</p>'+(rows?'<h3>Requirements</h3><div class="goal-requirements">'+rows+'</div>':'')+(!done&&step?onboardingCard(step)+'<button class="gold" onclick="questQuickAction()">'+escapeText(step.label)+'</button>':'')+'<h3>How to complete it</h3><ol class="goal-steps">'+g.steps.map(x=>'<li>'+x+'</li>').join('')+'</ol><p class="goal-tip"><b>Tip:</b> '+g.tip+'</p><div class="goal-actions">'+(done?[]:g.actions).map(([label,action],i)=>'<button '+(i===0?'class="gold" ':'')+'onclick="goalAction(\''+action+'\')">'+label+'</button>').join('')+'<button onclick="closeModal()">Close guide</button></div>')}
window.openGoal=openGoal;
window.goalAction=action=>{closeModal();if(['people','expand','defence'].includes(action)||Object.hasOwn(specs,action))returnToTownForQuest();if(expandMode)toggleExpansion(false);resetTools();if(action==='people'||action==='recruit'){$('left').classList.remove('folded');if(window.gameHUD)window.gameHUD.open('people');else{$('right').classList.remove('show');$('left').classList.add('show')}workforceFilter='All';renderUI();if(action==='people'){let w=workers().find(w=>!isChild(w)&&w.role==='Idle')||workers().find(w=>!isChild(w));if(w)window.inspectWorker(w.id)}else window.openFamilies();return}if(action==='expand'){toggleExpansion(true);return}if(action==='trade'){tradeUI();return}if(action==='defence'){window.changeTab('Defence');if(window.gameHUD)window.gameHUD.open('build');else $('buildDock').classList.add('mobile-open');return}if(specs[action]){window.changeTab(specs[action].cat);if(can(specs[action].cost)&&!techLocked(action)&&!buildLimit(action))window.choose(action);else{if(window.gameHUD)window.gameHUD.open('build');else $('buildDock').classList.add('mobile-open');toast('Review blueprint requirements: '+costText(specs[action].cost))}renderUI()}};
function escapeText(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function showGraphicsInfo(){let forced=new URLSearchParams(location.search).has('cpu'),name=renderer?.name||'Starting',hardware=gpuInfo?escapeText(gpuInfo.renderer):'Not detected';modal('<div class="eyebrow">Performance diagnostics</div><h1>Graphics engine</h1><p><b>'+escapeText(name)+'</b> · '+perfFPS+' FPS · '+escapeText(graphicsLabel())+'</p><p>GPU: '+hardware+'</p>'+(forced?'<p>CPU mode is forced by the URL. Open the normal game address to enable GPU detection.</p>':gpuInfo?.software?'<p>The browser reports a software WebGL device instead of hardware acceleration.</p>':'')+(gpuErrors.length?'<h3>GPU initialization messages</h3><pre class="gpu-errors">'+escapeText(gpuErrors.map(e=>e.stage+': '+e.message).join('\n\n'))+'</pre>':'<p>No GPU initialization errors recorded.</p>')+'<p>In Edge, open edge://gpu and check Graphics Feature Status → WebGL / WebGL2. In Chrome use chrome://gpu. Hardware acceleration must be active for those features, not just enabled in settings.</p><button class="gold" onclick="retryGraphics()">Retry GPU</button><button onclick="closeModal()">Close</button>')}
window.showGraphicsInfo=showGraphicsInfo;window.retryGraphics=()=>{closeModal();if(new URLSearchParams(location.search).has('cpu'))return toast('Open the game without ?cpu=1.');tryGPU()};
const hudMarkup=new WeakMap();function updateMarkup(el,markup){if(hudMarkup.get(el)===markup)return;el.innerHTML=markup;hudMarkup.set(el,markup)}
function renderPeople(){
 const container=$('people'),all=workers();
 if(!all.length){
  if(!container.querySelector('.people-empty')){
   const p=document.createElement('p');p.className='people-empty muted line';p.textContent='No settlers here. Return through a portal to recruit.';container.replaceChildren(p)
  }return
 }
 const entries=all.filter(w=>workforceFilter==='All'||(workforceFilter==='Children'?isChild(w):workforceFilter==='Idle'?unassignedAdult(w):!isChild(w)&&jobRole(w)===workforceFilter));
 container.querySelectorAll('.people-empty').forEach(el=>el.remove());
 const existing=new Map([...container.children].map(el=>[+el.dataset.person,el]));
 let cursor=container.firstElementChild;
 for(const w of entries){
  let item=existing.get(w.id);existing.delete(w.id);
  if(!item){
   item=document.createElement('article');item.className='worker';item.dataset.person=w.id;
   item.innerHTML='<div class="row"><div class="worker-content"><button class="worker-name"></button><div class="worker-activity muted" data-people-refresh></div></div><button class="tiny focus-people" aria-label="Focus villager" title="Focus villager">◎</button><button class="tiny follow-people" aria-label="Follow villager" title="Follow villager">↗</button></div><button class="people-profession"><span></span><b>Change job ›</b></button><small class="muted worker-child-note">Child · no profession</small><button type="button" class="people-scout-status" onclick="openRegionalWorld(true)" hidden>Scout status ›</button>';
   item.querySelector('.worker-name').onclick=()=>window.inspectWorker(w.id);
   item.querySelector('.focus-people').onclick=()=>window.peekWorker(w.id);
   item.querySelector('.follow-people').onclick=()=>window.followWorker(w.id);
   item.querySelector('.people-profession').onclick=()=>window.openWorkerProfession(w.id);
  }
  if(item!==cursor)container.insertBefore(item,cursor);cursor=item.nextElementSibling;
  const put=(sel,value)=>{const el=item.querySelector(sel);if(el.textContent!==value)el.textContent=value};
  item.classList.toggle('chosen',selected?.kind==='worker'&&selected.id===w.id);
  put('.worker-name',(w.equip?'🛡 ':'')+w.name);
  put('.worker-activity',workerStatus(w));
  item.querySelector('.people-scout-status').hidden=!(w.regionalDuty<0&&activeRegionalScouts().some(e=>e.id===-w.regionalDuty&&e.units[0]===w.id));
  const role=displayedRole(w);
  put('.people-profession span',(ROLE_ICONS[role]||'•')+' '+professionLabel(role));
  put('.people-profession b',role==='Mayor'?'View role ›':unassignedAdult(w)?'Assign role ›':'Change job ›');
  item.querySelector('.people-profession').hidden=isChild(w);
  item.querySelector('.worker-child-note').hidden=!isChild(w);
  const f=item.querySelector('.follow-people'),following=followedWorkerId===w.id;
  f.title=following?'Stop following':'Follow villager';
  if(f.getAttribute('aria-pressed')!==String(following)){f.classList.toggle('active',following);f.setAttribute('aria-pressed',String(following));f.setAttribute('aria-label',f.title);f.textContent=following?'■':'↗';}
 }
 for(const el of existing.values())el.remove();
 if(!entries.length){
  const p=document.createElement('p');p.className='people-empty muted line';p.textContent=workforceFilter==='Idle'?'All adults here have a role.':'No villagers match this filter.';container.append(p)
 }
}
function renderUI(){flushStorageOverflow();syncJobs();updateVillageAlerts();renderArrivalNotice();renderBuildRosterNotice();let store=$('hudStorage');if(store){let pressure=storagePressure();store.textContent=Math.floor(storageUsed()).toLocaleString()+' stored';store.parentElement.classList.toggle('storage-warning',pressure>=.9);store.parentElement.title='Wood '+storageQuantity('wood')+' · Stone '+storageQuantity('stone')+' · Food '+storageQuantity('food')}let resources=['wood','stone','food','ore','gold','emerald',...Object.keys(ADV_RES).filter(k=>(S.r[k]||0)>0),...(S.r.redstone>0||!techLocked('redwire')?['redstone']:[]),...(S.unlocks.length>1?['quartz','gems']:[])];updateMarkup($('resources'),resources.map(k=>`<div class="item resource-${k}"><span class="resource-icon" aria-hidden="true">${icons[k]}</span><div><small>${k[0].toUpperCase()+k.slice(1)}</small><b>${Math.floor(S.r[k]||0).toLocaleString()}</b></div></div>`).join(''));$('tier').textContent=playerTitle()+' · '+tier();let govButton=$('governanceMenu');if(govButton){govButton.querySelector('.gov-label').textContent=deputyTitle();govButton.hidden=!globalCivic()||!mayorTestMode()&&kingdomState().rank<1}$('kingdomRank').textContent='Rank: '+tier()+' · '+(kingdomState().rank===5?'Maximum rank':'Next: '+RANKS[kingdomState().rank+1].name);renderClock();$('pop').textContent=S.workers.length+' / '+populationCap()+' · '+vacantHouses().length+' vacant';let counts=roleCounts();counts.Idle=workers().filter(unassignedAdult).length;updateMarkup($('workforce'),['All','Children',...roles.filter(r=>counts[r]>0||r==='Idle'||JOB_RULES[r]&&jobCapacity(r)>0||workforceFilter===r)].map(r=>`<button class="role-chip ${workforceFilter===r?'active':''}" aria-pressed="${workforceFilter===r}" onclick="filterWorkforce('${r}')">${r==='Idle'?'Unassigned':professionLabel(r)} <b>${r==='All'?workers().length:r==='Children'?workers().filter(isChild).length:JOB_RULES[r]?jobStaff(r).length+'/'+jobCapacity(r):counts[r]}</b></button>`).join(''));renderPeople();$('recruit').disabled=false;$('recruit').textContent='Households & arrivals';$('arrivalStatus').textContent=immigrationStatus();renderTabs();$('realmInfo').textContent=`${S.owned[R()].length} territories · ${S.r.gear} armour · ${S.r.arrows} arrows`;let active=S.events.filter(e=>e.realm===R());$('event').innerHTML=active.length?`<b class="bad">${active[0].kind==='dragon'?'Dragon attack':active[0].mobType?'Hostile creatures nearby':'Raid in progress'}</b><div class="meter"><i style="background:#de805c;width:${active.reduce((a,b)=>a+b.hp,0)/active.reduce((a,b)=>a+b.maxhp,0)*100}%"></i></div><small>${active.length} hostile creature${active.length===1?'':'s'}</small>`:`<span class="good">● Peaceful</span><div class="muted">${R()!=='Overworld'?'Overworld threats paused':progressLock('barracks')?'Protected · unlock barracks to begin encounters':S.hostileSchedule?.nextMob>calendarNow()?'Next hostile encounter in about '+Math.max(1,Math.ceil(S.hostileSchedule.nextMob-calendarNow()))+' game day(s)':'No hostile activity detected'}</div>`;$('trade').innerHTML=`<span class="${traderHere()?'good':'muted'}">${traderHere()?'● ':''}${traderLabel()}</span>${traderVisible()?`<br><button class="tiny" onclick="focusTrader()">Locate trader</button>`:''}`;$('log').innerHTML=S.log.slice(0,6).map(s=>`<div>${s}</div>`).join('');$('landcount').textContent=S.owned[R()].length+' / '+progressLimits().plots;renderSelection();renderTiles();renderGoals();drawMap();uiDirty=false;window.gameHUD?.sync();renderCouncilNotice();onboardingComplete()}
// Only the tutorial's first-job shortcut hands the player straight back to the quest.
function guidingFirstJob(id){return touchGame()&&workerSheet==='profession'&&selected?.kind==='worker'&&selected.id===id&&selected.guideFirstJob===true&&!S.progression.tutorialDismissed&&!S.progression.goals.profession}
function assignPrimaryRole(w,role){
 const prior=displayedRole(w),swap=w.backupRole===role&&prior!==role&&prior!=='Idle'&&prior!=='Mayor'&&prior!=='Guard'&&role!=='Guard';
 if(!setRole(w,role))return false;
 if(swap)w.backupRole=prior;
 return true;
}
window.assign=(id,role)=>{
 document.activeElement?.blur?.();let w=S.workers.find(w=>w.id===id);
 if(!w||isChild(w)||!roles.includes(role)||(w.role===role&&!w.backupActive&&!w.clearOrder&&!w.autoBuild&&!w.manualOrder))return;
 let err=jobError(w,role);if(err){toast(err);renderUI();return}
 if(w.clearOrder&&w.carry&&Object.keys(w.carry).length){w.clearOrder.requestedProfession=role;window.cancelVillageClear(w.id);return}
 const first=!S.progression?.goals?.profession&&gatheringRoles.includes(role);
 const inInspector=document.body.dataset.hudPanel==='inspector';
 const handoff=inInspector&&first&&guidingFirstJob(id);
 const builderHandoff=inInspector&&role==='Builder'&&touchGame()&&selected?.kind==='worker'&&selected.id===id&&selected.guidedBuilder===true&&onboardingActive();
 if(!assignPrimaryRole(w,role))return;
 w.playerProfession=role!=='Idle';if(role==='Farmer'&&S.progression)S.progression.onboardingFarmerTaught=true;
 chapterIndex();
 const next=(builderHandoff||handoff&&S.progression.goals.profession)&&window.gameHUD;
 if(next)next.dismiss();
 toast(first?'Quest complete · First profession assigned':w.name+' assigned as '+role.toLowerCase()+'.');
 renderUI();
 if(next)document.querySelector('#questGuide .quest-go')?.focus({preventScroll:true});
 else renderSelection(true);
 saveGame(true);
};
window.inspectWorker=(id,section='details',guideFirstJob=false)=>{
 let w=workers().find(w=>w.id===id);if(!w)return;
 mode=null;selected={kind:'worker',id};workerSheet=touchGame()&&section==='profession'&&!isChild(w)?'profession':'details';
 if(guideFirstJob&&workerSheet==='profession')selected.guideFirstJob=true;
 revealInspector();renderUI();
};
window.openWorkerProfession=(id,guideFirstJob=false)=>{window.inspectWorker(id,'profession',guideFirstJob);if(!touchGame())$('inspectorJob')?.querySelector('button:not([disabled])')?.focus()};
window.peekWorker=id=>{
 if(!touchGame())return window.focusWorker(id);
 let w=workers().find(w=>w.id===id);if(!w)return;
 stopFollowing();resetTools();target=workerCameraPoint(w);distance=12;selected={kind:'worker',id};
 window.gameHUD?.hidePanels();renderUI();toast(w.name+' · '+workerStatus(w));
};
window.worldFollowWorker=id=>{window.followWorker(id);if(touchGame())window.gameHUD?.hidePanels()};let workerSheet='details',followedWorkerId=null;function workerCameraPoint(w){if(w.sleepState==='camp'){const q=campSleepBounds(w);return [q.x,q.y+.30,q.z]}let b=w.insideMayorHall?S.buildings.find(b=>b.id===w.insideMayorHall):w.insideMineId?S.buildings.find(b=>b.id===w.insideMineId):w.sleepState==='indoors'?bedroom(w):null;let p=b||w;return [p.x,Math.max(0,ground(p.x,p.z))+.7,p.z]}function stopFollowing(){if(followedWorkerId===null)return;followedWorkerId=null;uiDirty=true}window.stopFollowingWorker=()=>{stopFollowing();renderUI();renderSelection(true);toast('Camera follow stopped')};window.focusWorker=id=>{let w=workers().find(w=>w.id===id);if(w){stopFollowing();resetTools();workerSheet='details';revealInspector();target=workerCameraPoint(w);distance=12;selected={kind:'worker',id};renderUI()}};window.followWorker=id=>{let w=workers().find(w=>w.id===id);if(!w)return;if(followedWorkerId===id)return window.stopFollowingWorker();window.focusWorker(id);followedWorkerId=id;renderUI();renderSelection(true);toast('Following '+w.name+' · Esc or pan to stop')};function updateFollowCamera(dt){if(followedWorkerId===null)return;let w=workers().find(w=>w.id===followedWorkerId);if(!w||mode||expandMode||flattenMode){stopFollowing();return}let p=workerCameraPoint(w),f=1-Math.exp(-Math.max(0,dt)*9);target=target.map((v,i)=>v+(p[i]-v)*f)}
let lineStyle='follow',lineDraw=null,lineVersion=0,removePathMode=false;function pathAt(x,z){return S.roads.find(r=>onrealm(r)&&r.x===x&&r.z===z)||buildings().find(b=>['road','cobble','quartz','bridge','cobblebridge','quartzbridge'].includes(b.type)&&b.x===x&&b.z===z)}function removePathTiles(cells){let keys=new Set(cells.map(p=>p.x+','+p.z));let match=r=>onrealm(r)&&keys.has(r.x+','+r.z);S.roads=S.roads.filter(r=>!match(r));S.buildings=S.buildings.filter(b=>!(['road','cobble','quartz','bridge','cobblebridge','quartzbridge'].includes(b.type)&&match(b)));navRevision++;terrainDirty=objectsDirty=true;selected=null;saveGame(true);renderUI();toast(cells.length+' path tiles removed')}window.togglePathRemoval=()=>{let was=removePathMode;resetTools();stopFollowing();if(expandMode)toggleExpansion(false);removePathMode=!was;mode=removePathMode?'road':null;selected=null;renderUI();toast(removePathMode?'Click or drag paths to remove · Esc cancels':'Path removal cancelled')};window.removeSinglePath=(x,z)=>{if(!pathAt(x,z))return;modal('<h1>Remove path?</h1><p>This removes the selected tile. No material refund.</p><button class="gold" onclick="confirmSinglePath('+x+','+z+')">Remove path</button> <button onclick="closeModal()">Cancel</button>')};window.confirmSinglePath=(x,z)=>{closeModal();if(pathAt(x,z))removePathTiles([{x,z}])};
function lineTool(type=mode){return moveId===null&&['road','cobble','quartz','wall','bridge','cobblebridge','quartzbridge','redwire'].includes(type)}
function clearLine(){lineDraw=null;lineVersion++;overlayKey=''}
window.setLineStyle=style=>{if(!['follow','straight'].includes(style))return;clearLine();lineStyle=style;updatePlacementControls();toast(style==='follow'?'Drag to draw bends':'Drag to draw a straight line')};
function lineSegment(a,b,straight=false){let x=a.x,z=a.z,dx=b.x-x,dz=b.z-z;if(straight){if(Math.abs(dx)>=Math.abs(dz))dz=0;else dx=0}let nx=Math.abs(dx),nz=Math.abs(dz),sx=Math.sign(dx),sz=Math.sign(dz),ix=0,iz=0,out=[{x,z}];while(ix<nx||iz<nz){if(ix<nx&&(iz>=nz||(ix+.5)/nx<=(iz+.5)/nz)){x+=sx;ix++}else{z+=sz;iz++}out.push({x,z})}return out}
function extendLine(p){if(!lineDraw||!p)return;let at={x:Math.round(p.x),z:Math.round(p.z)},d=lineDraw;if(d.last.x===at.x&&d.last.z===at.z)return;let points=lineSegment(lineStyle==='straight'?d.start:d.last,at,lineStyle==='straight');if(lineStyle==='straight')d.cells=new Map();for(let q of points)d.cells.set(q.x+','+q.z,q);d.last=at;lineVersion++;overlayKey=''}
function lineCheck(){if(!lineDraw)return {cells:[],cost:{},err:'No selection'};if(removePathMode){let cells=[...lineDraw.cells.values()].filter(p=>pathAt(p.x,p.z));return {cells,invalid:[],cost:{},err:cells.length?'':'No paths selected'}}let type=lineDraw.type,cells=[],invalid=[],cost={};for(let q of lineDraw.cells.values()){let same=S.roads.some(r=>onrealm(r)&&(r.type===type||isBridge(type)&&r.type==='bridge'&&(r.material||'bridge')===type)&&r.x===q.x&&r.z===q.z)||buildings().some(b=>b.hp>0&&b.type===type&&b.x===q.x&&b.z===q.z);if(same)continue;let err=canBuild(type,q.x,q.z);if(err)invalid.push({...q,err});cells.push(q)}for(let [k,v] of Object.entries(specs[type].cost))cost[k]=v*cells.length;return {cells,invalid,cost,err:invalid.length?invalid[0].err:buildLimit(type,cells.length)||(!cells.length?'No new tiles selected':!can(cost)?'Not enough resources for entire selection':'')}}
function confirmLine(){if(!lineDraw)return;let check=lineCheck();if(removePathMode){modal('<div class="eyebrow">Demolition selection</div><h1>Remove '+check.cells.length+' path tiles?</h1><p>No material refund. Other buildings are unaffected.</p><button class="gold" '+(check.err?'disabled':'')+' onclick="confirmPathRemoval()">Remove selection</button> <button onclick="clearDrawnLine()">Clear selection</button>');return}modal('<div class="eyebrow">Construction selection</div><h1>'+specs[lineDraw.type].name+' · '+check.cells.length+' tiles</h1><p>Total cost: '+costText(check.cost)+'</p><p class="muted">Existing matching tiles are skipped. Builders construct the new tiles in order.</p>'+(check.err?'<p class="bad">'+escapeText(check.err)+'</p>':'')+'<button class="gold" '+(check.err?'disabled':'')+' onclick="buildDrawnLine()">Build selection</button> <button onclick="clearDrawnLine()">Clear selection</button>')}
window.confirmPathRemoval=()=>{if(!removePathMode||!lineDraw||lineDraw.realm!==R())return;let check=lineCheck();if(check.err)return;clearLine();closeModal();removePathTiles(check.cells)};window.clearDrawnLine=()=>{clearLine();closeModal();renderUI()};
window.buildDrawnLine=()=>{if(!lineDraw||lineDraw.type!==mode||lineDraw.realm!==R())return window.clearDrawnLine();let check=lineCheck();if(check.err){toast(check.err);return}let type=lineDraw.type;const start=lineDraw.start,last=[...lineDraw.cells.values()].at(-1)||start;
 const bridgeOrder=isBridge(type)?[S.seq,start.x,start.z,Math.sign(last.x-start.x),Math.sign(last.z-start.z)]:null;
 pay(check.cost);for(let p of check.cells)S.buildings.push({id:S.seq++,type,x:p.x,z:p.z,realm:R(),progress:0,hp:100,fire:0,level:1,rotation:0,...(bridgeOrder?{bridgeOrder}:null)});navRevision++;markDevelopment();terrainDirty=objectsDirty=true;worldSound('place',check.cells[0],.8);log(check.cells.length+' '+specs[type].name+' tiles queued.');clearLine();closeModal();saveGame(true);renderUI();if(localAdults().some(trainedBuilder))toast('Construction queued · '+check.cells.length+' tiles')};
let pathSize=1;function sizedPath(type){return ['road','cobble','quartz'].includes(type)&&moveId===null}function pathCells(x,z){let dx=Math.round(Math.sin(rotation*Math.PI/2)),dz=Math.round(Math.cos(rotation*Math.PI/2));return Array.from({length:pathSize},(_,i)=>({x:x+i*dx,z:z+i*dz}))}function pathCost(type){return Object.fromEntries(Object.entries(specs[type].cost).map(([k,v])=>[k,v*pathSize]))}function pathError(type,x,z){for(let p of pathCells(x,z)){let err=canBuild(type,p.x,p.z);if(err)return err}return can(pathCost(type))?'':'Not enough resources for entire path'}window.setPathSize=n=>{if(![1,2,3].includes(n))return;pathSize=n;overlayKey='';placementCache.key='';updatePlacementControls();renderSelection(true)};function canRotateBlueprint(type){return sizedPath(type)?pathSize>1:!!specs[type]&&!['road','cobble','quartz','bridge','cobblebridge','quartzbridge','redwire'].includes(type)}
function updatePlacementControls(){let bar=$('placementControls'),active=!!(mode&&specs[mode]);if(!bar)return;let sizes=$('pathSizes');if(!sizes){sizes=document.createElement('span');sizes.id='pathSizes';sizes.style.cssText='display:flex;gap:4px;align-items:center';sizes.innerHTML='<span>Length:</span>'+[1,2,3].map(n=>`<button class="tiny" onclick="setPathSize(${n})" data-path-size="${n}">${n}×1</button>`).join('');bar.append(sizes)}sizes.hidden=!active||!sizedPath(mode)||removePathMode;sizes.style.display=sizes.hidden?'none':'flex';for(let b of sizes.querySelectorAll('button')){let on=+b.dataset.pathSize===pathSize;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));b.style.background=on?'#cbe2a4':'';b.style.color=on?'#21331d':''}let line=$('lineStyles');if(!line){line=document.createElement('span');line.id='lineStyles';line.style.cssText='display:flex;gap:4px;align-items:center';line.innerHTML='<button class="tiny" data-line="follow" onclick="setLineStyle(\'follow\')">Freehand</button><button class="tiny" data-line="straight" onclick="setLineStyle(\'straight\')">Straight line</button>';bar.append(line)}line.hidden=!active||!lineTool();line.style.display=line.hidden?'none':'flex';for(let b of line.querySelectorAll('button')){let on=b.dataset.line===lineStyle;b.setAttribute('aria-pressed',String(on));b.style.background=on?'#cbe2a4':'';b.style.color=on?'#21331d':''}let status=$('placementStatus');if(!status){status=document.createElement('span');status.id='placementStatus';status.style.cssText='font-size:11px;font-weight:600;white-space:normal';bar.append(status)}bar.hidden=!active;if(!active){status.textContent='';return}let rotatable=!removePathMode&&canRotateBlueprint(mode);let grid=$('placementGrid'),snap=$('placementSnap');if(grid){grid.textContent='Grid: '+(placementGrid?'On':'Off');grid.setAttribute('aria-pressed',String(placementGrid))}if(snap){snap.textContent=tileStructure(mode)?'Snap: Tile':('Snap: '+(placementSnap?'On':'Off'));snap.disabled=tileStructure(mode);snap.setAttribute('aria-pressed',String(tileStructure(mode)||placementSnap));snap.title=tileStructure(mode)?'Single-tile structures must align to terrain squares':'Snap the building edges to terrain squares'}$('placementName').textContent=removePathMode?'Remove paths':(moveId!==null?'Move ':'Place ')+specs[mode].name;$('placementRotate').hidden=!rotatable;$('placementAngle').hidden=!rotatable;$('placementAngle').textContent='Front: '+['South ↓','East →','North ↑','West ←'][rotation%4];$('placementRotate').setAttribute('aria-label','Rotate blueprint 90 degrees. Current orientation '+rotation*90+' degrees')}
window.rotateBlueprint=()=>{if(!canRotateBlueprint(mode))return false;rotation=(rotation+1)%4;placementCache.key='';overlayKey='';updatePlacementControls();renderSelection();return true};window.moveBuilding=id=>{let b=buildings().find(b=>b.id===id);if(!b||b.type==='civic'||!complete(b)||b.upgrade||b.fire)return;if(expandMode)toggleExpansion(false);resetTools();moveId=id;objectsDirty=true;lastDynamic=0;hover={rawX:b.x,rawZ:b.z,x:b.x,z:b.z};rotation=b.rotation||0;mode=b.type;selected=null;if(touchPlacement()){window.gameHUD?.hidePanels();touchInitPreview()}else revealInspector();renderUI();if(!touchPlacement())toast('Choose a new location · R rotates · Esc cancels')};window.rotateBuilding=id=>{let b=buildings().find(b=>b.id===id);if(!b||b.type==='civic'||!complete(b)||b.upgrade||b.fire)return;let orientation=((b.rotation||0)+1)%4,err=doorPlacementError({...b,rotation:orientation},b);if(err){toast(err);return false}b.rotation=orientation;selected={kind:'building',id:b.id};navRevision++;objectsDirty=true;saveGame(true);renderSelection();return b.rotation};

function displayedRole(w){return w.backupActive?w.primaryRole||w.role:jobRole(w)||w.role}
function unassignedAdult(w){return !isChild(w)&&displayedRole(w)==='Idle'}
function professionLabel(role){return role==='Idle'?'No role':role==='Mayor'?deputyTitle():role}
const ROLE_SUMMARY={
 Idle:'No assigned work',Woodcutter:'Gathers timber',Miner:'Gathers stone and ore',Forager:'Collects wild food',
 Builder:'Builds and repairs',Farmer:'Plants and harvests crops',Fisher:'Supplies food at a dock',Guard:'Patrols and defends',
 Herder:'Tends livestock',Archer:'Ranged defence',Hauler:'Delivers mine supplies',Smith:'Forges equipment',
 Firefighter:'Responds to fires',Mayor:'Manages the settlement',Miller:'Mills grain',Baker:'Bakes bread',Sawyer:'Cuts planks',
 Smelter:'Refines ore',Weaver:'Makes cloth',Tailor:'Makes clothing',Scholar:'Researches technology',Medic:'Treats villagers',
 Teacher:'Educates children',Carrier:'Moves workshop supplies','Market Seller':'Sells spare goods to visiting traders; never buys'
};
const QUICK_ROLES=['Woodcutter','Miner','Forager','Builder','Farmer','Guard','Idle'];
const ROLE_ICONS={Woodcutter:'🪓',Miner:'⛏',Forager:'🍎',Builder:'🔨',Farmer:'🌾',Guard:'🛡',Idle:'—',Fisher:'🐟',Herder:'🐑',Archer:'🏹',Hauler:'📦',Smith:'⚒',Firefighter:'💧',Mayor:'♜',Miller:'🌾',Baker:'🍞',Sawyer:'🪵',Smelter:'🔥',Weaver:'🧶',Tailor:'👕',Scholar:'📚',Medic:'✚',Teacher:'📖',Carrier:'📦','Market Seller':'⚖'};
function roleChoice(w,role,recommended=false,explain=false){let active=displayedRole(w)===role,err=jobError(w,role),locked=!!err&&!active;return '<button type="button" class="profession-choice '+(active?'role-current ':'')+(recommended?'role-recommended ':'')+(locked?'role-locked':'')+'" data-profession="'+role+'" '+(recommended?'data-recommended-role="'+role+'" ':'')+'aria-pressed="'+active+'" '+(locked?'disabled ':'')+'onclick="assign('+w.id+',\''+role+'\')"><span class="profession-icon" aria-hidden="true">'+(ROLE_ICONS[role]||'•')+'</span><span><b>'+professionLabel(role)+'</b>'+(locked||explain?'<small>'+escapeText(locked?err:recommended?'Recommended · '+(ROLE_SUMMARY[role]||''):ROLE_SUMMARY[role]||'')+'</small>':'')+'</span>'+(active?'<span class="role-tick" aria-label="Current">✓</span>':'')+'</button>'}
function professionPicker(w,suggestion){let allowed=roles.filter(r=>r==='Mayor'?w.id===governance().mayorId:w.id!==governance().mayorId),current=w.backupActive?w.primaryRole:jobRole(w),quick=QUICK_ROLES.filter(r=>allowed.includes(r));if(!quick.includes(current)&&allowed.includes(current))quick.unshift(current);if(suggestion&&allowed.includes(suggestion.role)&&!quick.includes(suggestion.role))quick.unshift(suggestion.role);let other=allowed.filter(r=>!quick.includes(r));return '<section class="profession-panel" data-inspector-part="profession"><div class="profession-heading"><b>Profession</b><small>Tap to assign</small></div><div id="inspectorJob" class="profession-grid" aria-label="Choose profession">'+quick.map(r=>roleChoice(w,r,suggestion?.role===r)).join('')+'</div>'+(other.length?'<details class="inspector-extra profession-more" data-inspector-section="more-roles"><summary>More professions <span>'+other.length+'</span></summary><div class="profession-grid">'+other.map(r=>roleChoice(w,r)).join('')+'</div></details>':'')+'</section>'}
function phoneProfessionPicker(w,suggestion){
 const current=displayedRole(w),mayor=w.id===governance().mayorId,pool=mayor?['Mayor']:roles.filter(r=>r!=='Mayor');
 const available=pool.filter(r=>r===current||!jobError(w,r)),locked=pool.filter(r=>!available.includes(r));
 const order=[...QUICK_ROLES,...roles.filter(r=>!QUICK_ROLES.includes(r))];available.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
 return '<section class="profession-panel" data-inspector-part="profession"><div class="profession-heading"><b>Available jobs</b><small>'+(guidingFirstJob(w.id)?'Pick a gathering job':'Tap to assign')+'</small></div><div id="inspectorJob" class="profession-role-list" aria-label="Choose profession">'+available.map(r=>roleChoice(w,r,r===suggestion?.role,true)).join('')+'</div>'+
 (locked.length?'<details class="inspector-extra profession-more" data-inspector-section="more-roles"><summary>Locked jobs <span>'+locked.length+'</span></summary><div class="profession-role-list">'+locked.map(r=>roleChoice(w,r,false,true)).join('')+'</div></details>':'')+'</section>';
}
function workerInspectorMarkup(w,child,suggestion){
 const sex=w.gender==='male'?'Male':w.gender==='female'?'Female':'Unknown';
 let t=workerTask(w),site=assignedWorkplace(w),recommended=suggestion&&!jobError(w,suggestion.role),identity='<div class="resident-title" data-inspector-part="identity"><div><b>'+escapeText(w.name)+'</b><small>'+(child?'Child':escapeText(professionLabel(displayedRole(w)))+' · Adult')+'</small><small class="resident-sex">Sex: '+sex+'</small></div><span class="resident-health">'+Math.ceil(w.hp)+'% HP</span></div>';
 let advise=recommended?'<div class="onboard-role-tip profession-advice" data-inspector-part="recommendation"><div><small>RECOMMENDED NEXT</small><b>'+escapeText(suggestion.role)+'</b><p>'+escapeText(suggestion.tip.split(/ Select | Tap below,/)[0])+'</p></div><button class="gold" data-recommended-role="'+suggestion.role+'" onclick="assign('+w.id+',\''+suggestion.role+'\')">Assign '+suggestion.role+'</button></div>':'';
 if(touchGame()&&workerSheet==='profession'&&!child){
  const current=displayedRole(w),footer='<div class="building-actions worker-footer profession-footer"><button onclick="gameHUD.open(\'people\')">Villagers</button><button onclick="inspectWorker('+w.id+')">Details</button><button class="gold" onclick="gameHUD.dismiss()">Done</button></div>';
  const description='<p class="worker-identity-note" data-inspector-part="identity">Currently '+escapeText(professionLabel(current).toLowerCase())+(site?' · '+escapeText(specs[site.type].name):'')+'</p>';
  return '<div class="building-details worker-inspector">'+description+phoneProfessionPicker(w,suggestion)+backupControls(w)+'</div>'+footer
 }
 let why=t.blocked?(/no available/i.test(t.status)?'No eligible supplies in range. Try another profession, or wait for resources to regrow.':/storage/i.test(t.status)?'Check storage space and access.':'The villager is retrying access. Check nearby terrain.'):'';
 let activity='<section class="compact-activity '+(t.blocked?'activity-warning':'')+'" data-inspector-part="activity"><small>CURRENT ACTIVITY</small><b>'+escapeText(t.status)+'</b>'+(why?'<p>'+escapeText(why)+'</p>':'')+'<details data-inspector-section="task-details"><summary>Task details</summary><div class="task-grid"><span>Target</span><span>'+escapeText(t.name)+'</span><span>Carrying</span><span>'+escapeText(t.cargo)+'</span><span>Drop-off</span><span>'+escapeText(t.drop)+'</span></div></details></section>';
 let extras='<div class="worker-advanced" data-inspector-part="advanced"><details class="inspector-extra" data-inspector-section="household"><summary>Household &amp; wellbeing</summary>'+familyInfo(w)+needsInspector(w)+'</details>'+'<details class="inspector-extra" data-inspector-section="orders"><summary>Work orders</summary>'+clearingControls(w)+clearingButtons(w)+'</details></div>';
 let footer='<div class="building-actions worker-footer"><button onclick="peekWorker('+w.id+')">Focus</button><button class="'+(followedWorkerId===w.id?'gold':'')+'" onclick="worldFollowWorker('+w.id+')" aria-pressed="'+(followedWorkerId===w.id)+'">'+(followedWorkerId===w.id?'Unfollow':'Follow')+'</button><button onclick="openWorkerHelp('+w.id+')">Help</button></div>';
 const roleAssigned=!unassignedAdult(w);
 const jobs=child?'<p class="muted" data-inspector-part="profession">Professions unlock in adulthood.</p>':touchGame()?'<div class="worker-overview-jobs" data-inspector-part="profession"><button onclick="openWorkerProfession('+w.id+')"><span>'+escapeText(professionLabel(displayedRole(w)))+'</span><b>'+(displayedRole(w)==='Mayor'?'View role ›':roleAssigned?'Change profession ›':'Assign role ›')+'</b></button></div>':(!roleAssigned?'<div class="worker-overview-jobs" data-inspector-part="assign-role"><button onclick="openWorkerProfession('+w.id+')"><span>No role</span><b>Assign role ›</b></button></div>':'')+professionPicker(w,suggestion);
 return '<div class="building-details worker-inspector">'+identity+advise+jobs+backupControls(w)+(site?'<p class="resident-workplace" data-inspector-part="workplace">Workplace: '+escapeText(specs[site.type].name)+' #'+site.id+'</p>':'')+activity+extras+'</div>'+footer
}
let inspectorPointerDown=false,inspectorCompact=false;
function inspectorResetScroll(){let panel=$('right'),el=$('selection');if(panel)panel.scrollTop=0;if(el){el.scrollTop=0;let body=el.querySelector('.worker-inspector');if(body)body.scrollTop=0}}
function inspectorSize(compact){inspectorCompact=!!compact;$('right').classList.toggle('inspector-compact',inspectorCompact);let b=$('inspectorSnap');if(b){b.setAttribute('aria-expanded',String(!inspectorCompact));b.setAttribute('aria-label',inspectorCompact?'Expand inspector':'Minimize inspector')}if(!compact)inspectorResetScroll()}
window.toggleInspectorSize=()=>inspectorSize(!inspectorCompact);
function bindInspectorInput(){let el=$('selection');if(!el||el.dataset.stableInput)return;el.dataset.stableInput='1';el.addEventListener('pointerdown',()=>{inspectorPointerDown=true},true);let release=()=>setTimeout(()=>{inspectorPointerDown=false},0);window.addEventListener('pointerup',release,true);window.addEventListener('pointercancel',release,true);window.addEventListener('blur',()=>{inspectorPointerDown=false})}
function inspectorRestoreDetails(root,opened){for(let d of root.querySelectorAll('details[data-inspector-section]'))d.open=opened.has(d.dataset.inspectorSection)}
function patchInspectorParts(oldBody,newBody,opened){
 let existing=new Map([...oldBody.children].map(e=>[e.dataset.inspectorPart,e])),cursor=oldBody.firstElementChild;
 for(let next of [...newBody.children]){
  let key=next.dataset.inspectorPart,old=existing.get(key),node=next;
  if(old){existing.delete(key);let normalized=old.cloneNode(true);normalized.classList.remove('tutorial-target');for(let marked of normalized.querySelectorAll('.tutorial-target'))marked.classList.remove('tutorial-target');for(let d of normalized.querySelectorAll('details[open]'))d.removeAttribute('open');if(normalized.outerHTML===next.outerHTML)node=old;else{inspectorRestoreDetails(next,opened);if(cursor===old)cursor=old.nextElementSibling;old.replaceWith(next);node=next}}
  else inspectorRestoreDetails(next,opened);
  if(node!==cursor&&(node.nextElementSibling!==cursor||node.parentNode!==oldBody))oldBody.insertBefore(node,cursor);cursor=node.nextElementSibling;
 }
 for(let old of existing.values())old.remove()
}
function renderSelectionContent(el){if(removePathMode){el.innerHTML='<b>Remove paths</b><p>Click a path or drag over multiple tiles. Confirm before removing.</p>';return}if(mode&&specs[mode]){let t=specs[mode];el.innerHTML=`<b>${t.icon} ${moveId!==null?'Move ':''}${t.name}</b><p>${t.desc}</p><p class="muted">${moveId!==null?'No extra material cost':costText(sizedPath(mode)?pathCost(mode):localConstructionQuote(mode,placementPoint(mode,hover)||buildCataloguePoint()))} · ${constructionTime(mode)*(sizedPath(mode)?pathSize:1)}s builder work</p>${canRotateBlueprint(mode)?`<button onclick="rotateBlueprint()" aria-keyshortcuts="R">↻ Rotate 90° <kbd>R</kbd></button><p class="muted">Orientation: ${rotation*90}° · Rotate before placing</p>`:''}`;return}if(mode==='patrol'){el.innerHTML='Click owned land to place guard patrol waypoints. <button class="tiny" onclick="clearPatrol()">Clear route</button>';return}if(!selected){if(expandMode){el.innerHTML='<div class="inspect-kicker">EXPAND YOUR KINGDOM</div><b>Claim neighbouring land</b><p>Gold plots are available. Green is owned; grey is locked. Click a plot to inspect its price.</p>';return}if(flattenMode){el.innerHTML='<div class="inspect-kicker">TERRAIN TOOL</div><b>Flatten land</b><p>'+ (flattenLevel===null?'Select a reference tile to copy its height.':'Height '+flattenLevel+' · click to level a 3 × 3 area.')+'</p><p class="muted">Owned dry, clear land only. No cost.</p><button onclick="resetFlattenHeight()">Pick new height</button>';return}el.innerHTML=inspectTool?'Inspect mode: click a terrain block, tree, animal, chest or structure.':'Click a villager to change their job, or a building to manage it.';return}if(selected.kind==='discovery'){let d=discoveries().find(d=>d.id===selected.id&&d.realm===R()&&!d.dismantled&&(d.landmark||!d.claimed));el.innerHTML=d?.landmark?ruinInspect(d):d?'<div class="inspect-kicker">DISCOVERY</div><b>'+escapeText(d.name)+'</b><p>Found while expanding your territory.</p><p>'+costText(d.reward)+'</p><button class="gold" onclick="claimDiscovery(\''+escapeText(d.id)+'\')">Collect reward</button>':'Discovery collected.';return}if(selected.kind==='hostile'){let e=S.events.find(e=>e.id===selected.id&&e.hp>0);el.innerHTML=e?'<div class="inspect-kicker">HOSTILE</div><b>'+hostileName(e)+'</b><p>Health '+Math.ceil(e.hp)+' / '+e.maxhp+'</p><div class="meter"><i style="width:'+Math.max(0,e.hp/e.maxhp*100)+'%"></i></div><p class="muted">Defenders respond automatically.</p>':'Threat eliminated.';return}if(selected.kind==='town'){el.innerHTML=civicInspector();return}if(selected.kind==='block'){let {x,z}=selected,r=pathAt(x,z),name=r?specs[r.type].name:wet(x,z)?R()==='Nether'?'Lava':'Water':R()==='Nether'?'Nether rock':R()==='End'?'End stone':'Grass block';el.innerHTML=`<div class="inspect-kicker">BLOCK</div><b>${name}</b><p>Coordinates: X ${x} · Y ${ground(x,z)} · Z ${z}</p><p class="muted">${R()} · ${own(x,z)?'Owned territory':'Unclaimed territory'}</p>${r?`<button class="demolish-action" onclick="removeSinglePath(${x},${z})">Remove path</button>`:''}`;return}if(selected.kind==='resource'){el.innerHTML=renderHarvestResource(makeNodes(R()).find(n=>n.id===selected.id));return}if(selected.kind==='animal'){let a=animalList().find(a=>a.id===selected.id);el.innerHTML=a?`<div class="inspect-kicker">ANIMAL</div><b>${a.kind[0].toUpperCase()+a.kind.slice(1)}</b><p>${a.pen?'Livestock':'Wild animal'} · ${a.moving?'Walking':'Resting'}</p><p class="muted">X ${a.x.toFixed(1)} · Z ${a.z.toFixed(1)}</p>${huntActionMarkup(a)}`:'Animal no longer here';return}if(selected.kind==='chest'){el.innerHTML='<div class="inspect-kicker">STORAGE</div><b>Village supply chest</b><p class="muted">Shared kingdom inventory · capacity provided by completed storage buildings.</p>'+storageSummary()+''+Object.entries(S.r).filter(([k])=>!storedResource(k)).map(([k,v])=>'<div class="row line"><span>'+icons[k]+' '+k+'</span><b>'+Math.floor(v)+'</b></div>').join('');return}if(selected.kind==='territory'){let k=selected.key,owned=S.owned[R()].includes(k),near=validPlot(k)&&adjacent(k),cost=territoryCost(k),rs=makeNodes(R()).filter(n=>tile(n.x,n.z)===k&&!resourceHidden(n)),count=t=>rs.filter(n=>n.type===t).length;el.innerHTML=`<div class="inspect-kicker">TERRITORY · 16 × 16</div><b>${owned?'Owned land':near?'Available plot':'Locked plot'}</b><p class="muted">${owned?'Build freely within this plot.':near?'Connect this land to your kingdom.':'Claim an adjacent plot first.'}</p><p>🪵 ${count('wood')} trees · 🪨 ${count('stone')} deposits</p><p>Treasury: ${Math.floor(S.r.gold)} gold</p>${owned?'':`<button class="gold" ${!near||S.r.gold<cost?'disabled':''} onclick="claimTerritory('${k}')">Claim territory · ${cost} gold</button>${near&&S.r.gold<cost?`<p class="muted">Need ${cost-S.r.gold} more gold.</p>`:''}`}`;return}if(selected.kind==='trader'){el.innerHTML=traderVisible()?`<div class="trader-inspector"><b>${escapeText(ensureIdentity(S.trader).name)} · Wandering trader</b><p>${escapeText(traderLabel())}</p><div class="trader-actions"><button onclick="focusTrader()">Focus camera</button>${traderHere()?'<button class="gold" onclick="openTrader()">Trade</button>':''}</div></div>`:'Trader has left.';return}if(selected.kind==='worker'){
 let w=S.workers.find(w=>w.id===selected.id);if(!w){el.innerHTML='No villager selected.';return}
 let child=isChild(w),step=onboardingPlan(activeQuest()),suggestion=step?.kind==='role'&&step.worker?.id===w.id?step:null;
 el.innerHTML=workerInspectorMarkup(w,child,suggestion);return
 }let b=S.buildings.find(b=>b.id===selected.id);if(!b){selected=null;return renderSelectionContent(el)}if(b.type==='civic'){el.innerHTML=civicInspector();return}let t=specs[b.type],lv=levelOf(b),up=b.upgrade,c=complete(b)&&!up&&lv<3&&upgradeInfo[b.type]?upgradeCost(b):null;el.innerHTML=`<div class="building-details"><div class="inspect-kicker">${b.hp<=0?'RUINS':complete(b)?'LEVEL '+lv:'CONSTRUCTION SITE'}</div><b>${t.icon} ${t.name}</b><p class="muted">${t.desc}</p><p>${b.hp<=0?'<span class="bad">Destroyed</span>':b.progress<1?'Building '+Math.floor(b.progress*100)+'%':'Condition '+Math.ceil(b.hp)+'%'} ${b.fire>0?'<span class="bad">🔥 On fire</span>':''}</p><div class="meter"><i style="width:${b.hp<=0?0:b.progress<1?b.progress*100:b.hp}%"></i></div>${b.hp>0&&(b.progress<1||up)?buildStaffHint():''}${buildingIncidentInfo(b)}${storageBuildingCapacity(b)&&b.hp>0?'<p>'+(b.relocating?'Storage retained while moving · ':complete(b)?'Storage capacity · ':'Adds when finished · ')+storageBuildingCapacity(b)+' units</p>':''}${b.hp>0&&up?`<p>Upgrading to level ${up.to} · ${Math.floor(up.progress*100)}%</p><div class="meter"><i style="width:${up.progress*100}%"></i></div>`:''}${complete(b)&&b.type==='house'?houseOccupancyMarkup(b):''}${complete(b)?workplaceInfo(b):''}${complete(b)&&b.type==='treefarm'?`<p>${farmTreeStage(b)===3?'Timber ready for a woodcutter':'Growing · '+Math.ceil(((b.timberReady??0)-S.elapsed)/DAY_SECONDS)+' day(s) remaining'}</p>`:''}${c?`<div class="upgrade-box"><b>Upgrade to level ${lv+1}</b><p class="muted">${upgradeBenefit(b)}${jobSlots(b)?' · Worker capacity '+jobSlots(b)+' → '+jobSlots(b,lv+1):''}</p>${upgradeRequirements(b).map(r=>`<p class="${r.ok?'good':'muted'}">${r.ok?'✓':'○'} ${r.text}</p>`).join('')}<p class="muted">Requires 70% condition and no fire.</p><button class="gold" ${!can(c)||upgradeRequirements(b).some(r=>!r.ok)||b.hp<70||b.fire>0?'disabled':''} onclick="upgradeBuilding(${b.id})">Upgrade · ${costText(c)}</button></div>`:complete(b)&&lv>=3?'<p class="good">Maximum level reached</p>':''}${complete(b)&&electrical(b)?`${redstoneSignalInfo(b)}${b.type==='ironfarm'?ironFarmStatus(b):''}`:''}${complete(b)&&b.type==='sign'?`<p>Sign: ${escapeText(b.label||'Village')}</p>`:''}${complete(b)?`<p class="building-orientation">Orientation · ${((b.rotation||0)%4)*90}°</p>`:''}</div><div class="building-actions">${b.hp>0&&b.progress<1?`<button onclick="prioritizeBuild(${b.id})">${b.priority?'Normal priority':'Prioritize construction'}</button><button onclick="cancelBuildOrder(${b.id})">Cancel construction</button>`:''}${complete(b)&&b.type==='mine'?mineWorkerActions(b):''}${complete(b)&&b.type==='lever'?`<button onclick="toggleLever(${b.id})">Switch ${b.on?'off':'on'}</button>`:''}${complete(b)&&b.type==='sign'?`<button onclick="editRoadSign(${b.id})">Edit text</button>`:''}${complete(b)&&Object.values(PORTAL_REALMS).includes(b.type)?'<button onclick="realmUI()">Realm travel</button>':''}${complete(b)&&b.type==='harbor'?`<button onclick="openHarbor(${b.id})">Boat travel</button>`:''}${complete(b)&&b.type==='outpost'?`<button onclick="openSettlement(${b.id})">Manage settlement</button>`:''}${complete(b)&&['castle','palace'].includes(b.type)?`<button onclick="openKingdom()">Royal government</button>`:''}${complete(b)&&!up&&!b.fire?`<button onclick="moveBuilding(${b.id})">Move</button><button onclick="rotateBuilding(${b.id})">Rotate 90°</button>`:''}${b.hp>0&&b.hp<100?`<button class="repair-action" onclick="repairBuilding(${b.id})">Repair · 5🪵 3🪨</button>`:''}${b.hp<=0?`<button class="gold" ${!can(rebuildCost(b))?'disabled':''} onclick="rebuildRuins(${b.id})">Rebuild · ${costText(rebuildCost(b))}</button>`:''}<button class="demolish-action" onclick="removeBuilding(${b.id})">${b.hp<=0?'Clear ruins':'Demolish'}</button></div>`}
let inspectorLastMarkup='',inspectorLastKey='',inspectorActionMarkup='';
function renderSelection(force=false){
 let el=$('selection'),panel=$('right');bindInspectorInput();
 const worker=selected?.kind==='worker',roleCheck=worker&&touchGame()&&workerSheet==='profession',w=worker?S.workers.find(w=>w.id===selected.id):null;
 if(!worker)workerSheet='details';
 const title=panel.querySelector('h2'),text=roleCheck&&w?w.name+' · Profession':w?w.name:'Inspector';if(title.textContent!==text)title.textContent=text;
 panel.classList.toggle('role-sheet',roleCheck);
 const key=R()+'|'+(selected?.kind||'')+'|'+(selected?.id??selected?.key??'')+'|'+(mode||'')+'|'+(touchGame()?workerSheet:'desktop')+(selected?.guideFirstJob?'|guided':''),same=key===inspectorLastKey;
 if(same&&!force&&(inspectorPointerDown||document.activeElement?.matches?.('#selection select,#selection input,#selection textarea')))return;
 const output={innerHTML:''};renderSelectionContent(output);let html=output.innerHTML;
 if(html===inspectorLastMarkup&&same)return;
 let opened=new Set(same?Array.from(el.querySelectorAll('details[data-inspector-section][open]'),d=>d.dataset.inspectorSection):[]);
 let template=document.createElement('template');template.innerHTML=html;
 let nextBody=template.content.querySelector('.worker-inspector'),oldBody=el.querySelector('.worker-inspector'),oldActions=el.querySelector('.worker-footer'),nextActions=template.content.querySelector('.worker-footer');
 panel.classList.toggle('worker-sheet',!!nextBody);el.classList.toggle('worker-selection',!!nextBody);
 if(same&&oldBody&&nextBody&&oldActions&&nextActions){patchInspectorParts(oldBody,nextBody,opened);if(oldActions.outerHTML!==nextActions.outerHTML)oldActions.replaceWith(nextActions)}
 else if(same&&!worker&&el.querySelector('.building-details')&&template.content.querySelector('.building-details')&&el.querySelector('.building-actions')&&template.content.querySelector('.building-actions')){let details=el.querySelector('.building-details'),next=template.content.querySelector('.building-details'),actions=el.querySelector('.building-actions'),nextA=template.content.querySelector('.building-actions');if(details.innerHTML!==next.innerHTML)details.innerHTML=next.innerHTML;if(actions.innerHTML!==nextA.innerHTML)actions.innerHTML=nextA.innerHTML;inspectorRestoreDetails(el,opened)}
 else {el.replaceChildren(template.content);inspectorRestoreDetails(el,opened)}
 if(!same){inspectorSize(false);inspectorResetScroll()}
 inspectorLastMarkup=html;inspectorLastKey=key;
}
window.clearPatrol=()=>{S.patrol=[];renderUI()};
const cats=['Village','Production','Defence','Roads','Redstone','Kingdom','Realms'];
function buildCategories(){return cats.filter(c=>c==='Village'||Object.entries(specs).some(([k,t])=>t.cat===c&&!t.hidden&&!techLocked(k)))}
function renderTabs(){
 const categories=buildCategories(),tabs=$('tabs');
 if(!categories.includes(tab))tab='Village';
 tabs.hidden=categories.length<2;
 tabs.closest('.buildHead')?.classList.toggle('build-single-category',tabs.hidden);
 updateMarkup(tabs,tabs.hidden?'':categories.map(c=>'<button class="tiny '+(c===tab?'active':'')+'" aria-pressed="'+(c===tab)+'" onclick="changeTab('+"'"+c+"'"+')">'+c+'</button>').join(''))
}
const blueprintArt={
 house:'<path fill="#7a6244" d="M7 15 16 8l9 7v11H7z"/><path fill="#e0be88" d="M8 16h16v9H8z"/><path fill="#a2543b" d="M3 15 14 4h4l11 11v3h-4L16 9l-9 9H3z"/><path fill="#cf7851" d="m5 15 11-9 11 9h-3l-8-7-8 7z"/><path fill="#66422f" d="M14 19h5v7h-5z"/><path fill="#c3d9b2" d="M9 18h4v4H9z"/><path fill="#756544" d="M6 26h20v2H6z"/>',
 styles:'<path fill="#5c6f59" d="M9 3h17v22H9z"/><path fill="#ccae7b" d="M6 7h17v23H6z"/><path fill="#e9d3a2" d="M8 8h14v20H8z"/><path fill="none" stroke="#83543d" stroke-width="1.7" d="m10 18 5-5 5 5m-8-1v5h6v-5m-8 8h10"/><path fill="#9e774e" d="M6 8h2v20H6z"/>',
 town:'<path fill="#85774d" d="M4 23h24v5H4z"/><path fill="#d0b17b" d="M7 20h18v4H7z"/><path fill="#ccae78" d="M8 13h3v8H8zm7 0h3v8h-3zm7 0h3v8h-3z"/><path fill="#6e865f" d="m16 4 13 7v3H3v-3z"/><path fill="#b3bf8c" d="m16 6 10 5H6z"/>'
};
function buildTileArt(type,icon){
 const art=blueprintArt[type];
 return '<span class="emoji build-plan-art" aria-hidden="true">'+(art?'<svg viewBox="0 0 32 32" focusable="false">'+art+'</svg>':icon)+'</span>'
}
function buildTileCost(cost){
 return Object.entries(cost).map(([resource,amount])=>'<span class="plan-cost-item'+((S.r[resource]||0)<amount?' plan-cost-short':'')+'" title="'+escapeText(((S.r[resource]||0)<amount?'Not enough ':'')+resource)+'"><span aria-hidden="true">'+(icons[resource]||resource)+'</span> <span>'+amount+'</span></span>').join('')
}
function syncBuildCatalogue(size){
 const dock=$('buildDock'),tools=$('buildSearch'),input=$('blueprintSearch'),compact=buildCategories().length===1&&size<=4;
 const density=compact?'compact':'catalogue',columns=String(size<1?1:size===3?3:Math.min(2,size));
 if(dock.dataset.buildDensity!==density)dock.dataset.buildDensity=density;
 if(dock.dataset.buildColumns!==columns)dock.dataset.buildColumns=columns;
 const wantSearch=size>=7;
 if(tools.hidden===wantSearch){
  const wasFocused=document.activeElement===input;
  if(!wantSearch&&input.value){input.value='';input.dispatchEvent(new Event('input'))}
  tools.hidden=!wantSearch;
  if(!wantSearch&&wasFocused)dock.querySelector('.build-drawer-header button')?.focus()
 }
}
window.changeTab=c=>{$('buildDock').classList.remove('folded');$('foldBuild').textContent='−';tab=c;removePathMode=false;clearLine();mode=null;renderTabs();renderTiles(true)};window.inspectBlueprintRequirements=type=>{let t=specs[type];if(!t)return;let cost=localConstructionQuote(type,buildCataloguePoint()),missing=Object.entries(cost).filter(([k,n])=>(S.r[k]||0)<n),why=techLocked(type)||buildLimit(type)||(missing.length?'Gather the missing materials first.':'Ready to build.');modal('<div class="eyebrow">Construction blueprint</div><h1>'+escapeText(t.name)+'</h1><p>'+escapeText(t.desc)+'</p><h3>Materials</h3><div class="goal-requirements">'+Object.entries(cost).map(([k,n])=>'<div class="goal-req '+((S.r[k]||0)>=n?'good':'')+'"><span>'+(icons[k]||'')+' '+escapeText(k)+'</span><b>'+Math.floor(S.r[k]||0)+' / '+n+'</b></div>').join('')+'</div><p>'+escapeText(why+growthPriceLabel(type,buildCataloguePoint()))+'</p>'+(!missing.length&&!techLocked(type)&&!buildLimit(type)?'<button class="gold" onclick="closeModal();choose(\''+type+'\')">Place building</button>':'')+(onboardingActive()&&onboardingPlan(activeQuest())?'<button class="gold" onclick="questQuickAction()">Follow current quest</button>':'')+'<button onclick="closeModal();gameHUD.open(\'build\')">Back to build</button>')};
function refreshBuildGuidance(){
 const el=$('phoneBuildGuidance');if(!el)return;
 const q=activeQuest(),first=touchGame()&&(q?.id==='profession'||q?.id==='resources');
 el.hidden=!first;
 if(first)updateMarkup(el,'<div><b>Build your first cottage</b><br>Unlock it by assigning a villager and receiving the first delivery.</div><button class="gold" onclick="questQuickAction()">'+(q.id==='profession'?'Choose a profession':'Find your gatherer')+'</button>')
}
const VILLAGE_BUILD_ORDER={house:0,hall:1,storage:10,well:11,warehouse:12,lumber:13,market:20,clinic:21,school:22,library:23,tavern:24,lamp:90,park:91,bench:92,flowerbed:93,fountain:94};
function renderTiles(force=false){
 updatePlacementControls();
 if($('buildDock').classList.contains('mobile-open'))refreshBuildGuidance();
 const plans=Object.entries(specs).filter(([k,t])=>t.cat===tab&&!t.hidden&&!techLocked(k)&&!(R()==='Overworld'&&k==='hall'));
 if(tab==='Village')plans.sort(([a],[b])=>(VILLAGE_BUILD_ORDER[a]??40)-(VILLAGE_BUILD_ORDER[b]??40));
 const extras=(tab==='Village'&&R()==='Overworld'?1:0)+(tab==='Roads'||tab==='Defence'?1:0);
 syncBuildCatalogue(plans.length+extras);
 const catalogPoint=buildCataloguePoint();const key=tab+'|'+mode+'|'+removePathMode+'|'+chapterIndex()+'|'+buildings().length+'|'+plans.map(([k,t])=>k+':'+Object.entries(localConstructionQuote(k,catalogPoint)).map(([r,n])=>r+n+((S.r[r]||0)<n?'!':'')).join('/')+':'+!!buildLimit(k)).join(',')+'|'+has('hall')+'|'+R()+'|'+civicName()+'|'+kingdomState().rank+'|'+availableCottageStyles().join(',');
 if(!force&&key===renderTiles.key)return;
 renderTiles.key=key;
 const rows=[],q="'";
 for(const [k,t] of plans){
  const planCost=localConstructionQuote(k,catalogPoint),limit=buildLimit(k),affordable=can(planCost),unavailable=!!limit||!affordable||t.cat==='Realms'&&!has('hall');
  const name=t.name;
  const reason=limit||(!affordable?'Gather materials':t.cat==='Realms'&&!has('hall')?'Town Hall required':'');
  const costs=buildTileCost(planCost),costName=Object.entries(planCost).map(([resource,amount])=>amount+' '+resource).join(', ');
  rows.push('<button class="tile build-plan'+(mode===k?' active':'')+'" title="'+escapeText((reason||t.desc)+growthPriceLabel(k,catalogPoint))+'"'+(unavailable?' data-unavailable="true"':'')+' aria-label="'+escapeText(name+(costName?', '+costName:'')+(reason?', '+reason+', view requirements':''))+'" onclick="'+(unavailable?'inspectBlueprintRequirements':'choose')+'('+q+k+q+')">'+buildTileArt(k,t.icon)+'<b>'+escapeText(name)+'</b><small class="blueprint-cost">'+(limit?escapeText(limit):costs||'No material cost')+'</small></button>');
 }
 if(tab==='Village'&&R()==='Overworld')rows.splice(plans[0]?.[0]==='house'?1:0,0,'<button class="tile build-shortcut" onclick="selectTownCore()">'+buildTileArt('town','🏛️')+'<b>'+escapeText(civicName())+'</b><small>Upgrade &amp; govern</small></button>');
 if(tab==='Roads')rows.push('<button class="tile build-shortcut '+(removePathMode?'active':'')+'" onclick="togglePathRemoval()">'+buildTileArt('remove','✕')+'<b>Remove paths</b><small>Click or drag</small></button>');
 if(tab==='Defence')rows.push('<button class="tile build-shortcut '+(mode==='patrol'?'active':'')+'" onclick="choose('+q+'patrol'+q+')">'+buildTileArt('route','↝')+'<b>Patrol route</b><small>Click waypoints</small></button>');
 $('tiles').innerHTML=rows.join('');
 $('buildHint').textContent=mode?mode==='patrol'?'Click land to add patrol waypoints':'Place '+specs[mode].name+' · Esc to cancel':'Select a blueprint to build';
}
let pendingCottageStyle=null,cottagePickerFromBuild=false;
window.choose=(k,style=null)=>{if(specs[k]&&(techLocked(k)||buildLimit(k))){toast(techLocked(k)||buildLimit(k));return}
 if(k==='house'&&mode!=='house'){
  const eligible=availableCottageStyles();
  if(style===null&&eligible.length>1&&can(localConstructionQuote('house',buildCataloguePoint()))){openCottageStylePicker();return}
  style=eligible.includes(style)?style:eligible[0];
 }
 let old=mode;if(expandMode)toggleExpansion(false);resetTools();inspectTool=false;$('inspectTool').classList.remove('active');$('inspectTool').setAttribute('aria-pressed','false');mode=old===k?null:k;if(mode==='house')pendingCottageStyle=style;selected=null;if(touchPlacement()){window.gameHUD?.hidePanels();touchInitPreview()}renderTiles(true);renderSelection();window.gameHUD?.sync();if(mode&&!touchPlacement())toast(mode==='patrol'?'Click owned land to add waypoints.':`Click to place ${specs[mode].name.toLowerCase()}${canRotateBlueprint(mode)?' · R rotate 90°':''} · Esc cancel`)};
let mapBase=null,mapBaseKey='',mapState=null;
function drawMap(){
 const c=$('map');if(!c||!c.getClientRects().length)return;
 const r=c.getBoundingClientRect(),w=c.clientWidth,h=c.clientHeight;if(w<10||h<10)return;
 const dpr=Math.min(3,window.devicePixelRatio||1),pw=Math.round(w*dpr),ph=Math.round(h*dpr);
 if(c.width!==pw||c.height!==ph){c.width=pw;c.height=ph}
 const g=c.getContext('2d'),sx=x=>(x-MIN+.5)/WORLD_SIZE*w,sz=z=>(z-MIN+.5)/WORLD_SIZE*h,key=R()+'|'+WORLD_SIZE+'|'+pw+'|'+ph+'|'+JSON.stringify(S.terrainEdits||{});
 if(!mapBase||mapState!==S||mapBaseKey!==key){
  mapBase=document.createElement('canvas');mapBase.width=pw;mapBase.height=ph;const base=mapBase.getContext('2d');base.setTransform(pw/w,0,0,ph/h,0,0);
  base.fillStyle='#253a2b';base.fillRect(0,0,w,h);const step=WORLD_SIZE>256?2:1;
  for(let x=MIN;x<MAX;x+=step)for(let z=MIN;z<MAX;z+=step){
   let level=ground(x,z),shade=hash(x,z,73)*8;
   base.fillStyle=wet(x,z)?(R()==='Nether'?'#d7843c':wet(x-1,z)&&wet(x+1,z)&&wet(x,z-1)&&wet(x,z+1)?'#306c89':'#467f93'):R()==='Nether'?'#784437':R()==='End'?'#a89d70':'rgb('+Math.round(56+level*14+shade)+','+Math.round(96+level*13+shade)+','+Math.round(65+level*10+shade)+')';
   base.fillRect(sx(x-.5),sz(z-.5),w*step/WORLD_SIZE+.6,h*step/WORLD_SIZE+.6);
  }mapBaseKey=key;mapState=S;
 }
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,pw,ph);g.drawImage(mapBase,0,0);g.setTransform(pw/w,0,0,ph/h,0,0);
 const owned=new Set(S.owned[R()]),ww=w/(PLOT_RADIUS*2+1),hh=h/(PLOT_RADIUS*2+1),claimable=[];
 for(let a=-PLOT_RADIUS;a<=PLOT_RADIUS;a++)for(let b=-PLOT_RADIUS;b<=PLOT_RADIUS;b++){
  let k=a+','+b,x=sx(a*16-8.5),z=sz(b*16-8.5),mine=owned.has(k),claim=!mine&&adjacent(k);
  g.fillStyle=mine?'#e5df8a20':claim?'#e2c46730':'#0b221e42';g.fillRect(x,z,ww,hh);
  g.strokeStyle='#d6deb832';g.lineWidth=.8;g.strokeRect(x+.35,z+.35,ww-.7,hh-.7);if(claim)claimable.push({k,x,z});
 }
 for(const {k,x,z} of claimable){
  g.strokeStyle='#e5cc83';g.lineWidth=1.1;g.setLineDash([3,2]);g.strokeRect(x+1,z+1,ww-2,hh-2);g.setLineDash([]);
  if(ww>=22&&hh>=18){g.font='600 '+Math.min(12,Math.max(8,ww*.29))+'px system-ui';g.textAlign='center';g.textBaseline='middle';g.lineWidth=2.5;g.strokeStyle='#18271e';g.fillStyle='#f2dda2';let label=territoryCost(k)+'g';g.strokeText(label,x+ww/2,z+hh/2,ww-3);g.fillText(label,x+ww/2,z+hh/2,ww-3)}
 }
 for(const k of owned){let [a,b]=k.split(',').map(Number);g.strokeStyle='#f1d789';g.lineWidth=1.8;g.strokeRect(sx(a*16-8.5)+1,sz(b*16-8.5)+1,ww-2,hh-2)}
 g.save();g.strokeStyle='#e5d3a8a8';g.lineWidth=Math.max(1,ww*.07);g.lineCap='round';
 for(const road of S.roads){if(!onrealm(road)||!own(road.x,road.z))continue;const px=sx(road.x),py=sz(road.z);g.beginPath();g.moveTo(px-.15,py);g.lineTo(px+.15,py);g.stroke()}g.restore();
 for(const b of buildings()){g.fillStyle=b.fire?'#f66b33':b.hp>0?'#e3c299':'#696761';g.fillRect(sx(b.x)-1.5,sz(b.z)-1.5,3,3)}
 const ruin=R()==='Overworld'?riverRuin():null;if(ruin&&!ruin.dismantled){const x=sx(ruin.x),y=sz(ruin.z);g.fillStyle='#dfc474';g.strokeStyle='#413b28';g.lineWidth=1.6;g.beginPath();g.moveTo(x,y-5);g.lineTo(x+5,y);g.lineTo(x,y+5);g.lineTo(x-5,y);g.closePath();g.fill();g.stroke()}
 const town=townPosition();g.fillStyle='#f1deb0';g.strokeStyle='#25362a';g.lineWidth=1.5;g.beginPath();g.arc(sx(town.x),sz(town.z),3.8,0,Math.PI*2);g.fill();g.stroke();
 for(const e of S.events.filter(onrealm)){g.fillStyle='#f96955';g.beginPath();g.arc(sx(e.x),sz(e.z),3,0,Math.PI*2);g.fill()}
 if(traderVisible()){let t=S.trader;g.fillStyle='#67dce6';g.strokeStyle='#122329';g.lineWidth=1.5;g.beginPath();g.arc(sx(t.x),sz(t.z),3.5,0,Math.PI*2);g.fill();g.stroke()}
 if(selected?.kind==='territory'){let [a,b]=selected.key.split(',').map(Number);g.strokeStyle='#fff3bd';g.lineWidth=2;g.strokeRect(sx(a*16-8.5)+2,sz(b*16-8.5)+2,ww-4,hh-4)}
 g.strokeStyle='#fff';g.lineWidth=1.4;g.strokeRect(sx(target[0])-7,sz(target[2])-7,14,14);
 if(w>=148&&h>=130){
  g.save();g.translate(w-19,20);g.fillStyle='#13291fdc';g.beginPath();g.arc(0,0,13,0,Math.PI*2);g.fill();
  g.strokeStyle='#d9dcb075';g.lineWidth=1;g.stroke();g.fillStyle='#f6eacb';g.font='700 10px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('N',0,-4);
  g.beginPath();g.moveTo(0,2);g.lineTo(-3,7);g.lineTo(3,7);g.closePath();g.fill();g.restore()
 }
}
$('map').onclick=e=>{revealInspector();let r=e.target.getBoundingClientRect(),x=MIN-.5+(e.clientX-r.left-e.target.clientLeft)/e.target.clientWidth*(MAX-MIN),z=MIN-.5+(e.clientY-r.top-e.target.clientTop)/e.target.clientHeight*(MAX-MIN);const ruin=R()==='Overworld'?riverRuin():null;if(!expandMode&&ruin&&!ruin.dismantled&&dist2({x,z},ruin)<2){window.focusDiscovery(ruin.id);return}if(!expandMode&&traderVisible()&&dist2({x,z},S.trader)<2){focusTrader();return}let k=tile(Math.round(x),Math.round(z));if(!validPlot(k))return;selected={kind:'territory',key:k};mode=null;if(!expandMode){target=[x,0,z];distance=29}renderUI()};$('recruit').onclick=recruit;$('market').onclick=tradeUI;$('realm').onclick=realmUI;$('help').onclick=helpUI;$('save').onclick=()=>saveGame();$('clear').onclick=()=>{if(window.gameHUD){window.gameHUD.dismiss();return}document.activeElement?.blur?.();selected=null;mode=null;overlayKey='';renderUI();renderSelection(true)};document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{speed=+b.dataset.speed;document.querySelectorAll('[data-speed]').forEach(a=>a.classList.toggle('active',a===b))});function toggleSide(id){if(window.gameHUD){window.gameHUD.toggle(id==='left'?'people':'inspector');return}let e=$(id);if(compactHUD()){e.classList.remove('folded');let opening=!e.classList.contains('show');if(opening)$(id==='left'?'right':'left').classList.remove('show');e.classList.toggle('show',opening)}else e.classList.toggle('folded')} $('peopleToggle').onclick=()=>toggleSide('left');$('inspectToggle').onclick=()=>toggleSide('right');$('hidePeople').onclick=()=>toggleSide('left');$('hideInfo').onclick=()=>toggleSide('right');for(let [button,dock] of [['foldBuild','buildDock'],['foldMap','mapDock']])$(button).onclick=()=>{if(window.gameHUD){window.gameHUD.dismiss();return}$(dock).classList.toggle('folded');$(button).textContent=$(dock).classList.contains('folded')?'+':'−'};

// Geometry adapted from the original Blockshire 3D prototype.
let v=[], seed=2048;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;const pick=a=>a[Math.floor(rng()*a.length)];const stableSeed=(x,z,salt=0)=>{seed=(hash(Math.round(x*100),Math.round(z*100),salt)*4294967296)|0};
const colors={};function color(c){if(!colors[c]){let n=parseInt(c.replace('#',''),16);colors[c]=[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}return colors[c]}
const faces=[[[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]],[[-1,0,0],[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]],[[0,1,0],[[0,1,1],[1,1,1],[1,1,0],[0,1,0]]],[[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],[[0,0,1],[[1,0,1],[1,1,1],[0,1,1],[0,0,1]]],[[0,0,-1],[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]]];
function cube(x,y,z,w,h,d,c,top=c){let shade=1;for(let [n,pts] of faces){let co=color(n[1]===1?top:c);for(let i of [0,1,2,0,2,3]){let p=pts[i];v.push(x+(p[0]-.5)*w,y+p[1]*h,z+(p[2]-.5)*d,...n,co[0]*shade,co[1]*shade,co[2]*shade)}}}
const grass=['#779d43','#83aa48','#729b43','#8ab44c','#69913c'], dirt=['#8c6541','#926c48','#a07b50'], wood=['#aa713d','#bd8347','#986036','#cc9352'], roof=['#9a5f32','#b4783d','#be8648','#85502f'], stone=['#8c8f83','#a2a497','#7d8179','#969b91'];
function house(x,z,w=5,d=5,h=3,kind='house',style=0,stage=12){const hw=w/2,hd=d/2,grand=kind==='hall',design=LIFE_STYLES[style]||LIFE_STYLES[0];if(stage<8){houseFrame(x,z,w,d,h,grand?'#d3c5a4':design[2],stage);return}cube(x,0,z,w+.18,.33,d+.18,'#85877f');cube(x,.33,z,w,h-.33,d,grand?'#d3c5a4':design[2]);for(let a of [-1,1])for(let b of [-1,1])cube(x+a*hw,.31,z+b*hd,.23,h-.30,.23,'#63452e');for(let a of [-1,1]){cube(x,h-.26,z+a*(hd+.045),w-.19,.22,.13,'#785032');cube(x+a*(hw+.045),h-.26,z,.13,.22,d-.19,'#785032');for(let p=-hw+.78;p<hw-.60;p+=1.5){if(a===1&&Math.abs(p)<.9)continue;windowAt(x+p,1.03,z+a*hd,false,a)}for(let p=-hd+.78;p<hd-.60;p+=1.5)windowAt(x+a*hw,1.03,z+p,true,a)}cube(x,.34,z+hd+.045,.93,1.77,.085,'#5a3927');for(let i=0;i<5;i++)cube(x-.35+i*.175,.39,z+hd+.10,.15,1.65,.022,i%2?'#8c5c37':'#95673e');cube(x+.30,1.12,z+hd+.142,.065,.065,.05,'#d0a64d');cube(x,.015,z+hd+.34,1.28,.19,.58,'#a3a396');for(let a of [-1,1])cube(x+a*.57,.34,z+hd+.075,.12,1.9,.16,'#62452f');cube(x,2.17,z+hd+.075,1.26,.16,.17,'#62452f');if(stage<12){houseRoofWork(x,z,w,d,h,style,grand,design,stage);return}let roofW=w+.70,roofD=d+.70,steps=Math.ceil(roofW/.83),rise=style===1?.40:style===3?.22:style===4?.36:style===5?.42:.28;let ridge=h+steps*rise;
 if(style===3&&!grand){
  // Slate terrace and parapets: a deliberately different silhouette on the same foundation.
  ridge=h+.40;cube(x,h,z,w+.38,.16,d+.38,'#59666b','#768689');
  for(let a of [-1,1]){
   cube(x,h+.16,z+a*(hd+.08),w+.34,.27,.17,'#858d85','#a9afa2');
   cube(x+a*(hw+.09),h+.16,z,.17,.27,d+.10,'#858d85','#a9afa2');
   for(let b of [-1,1])cube(x+a*(hw+.08),h+.29,z+b*(hd+.08),.34,.23,.34,'#818a80','#a4ad9f');
  }
 }else{
  const trim=grand?'#80502f':style===1?'#a68246':style===2?'#826744':style===4?'#6b4236':style===5?'#4a4165':'#80502f';
  for(let i=0;i<steps;i++){
   let ww=roofW-i*.83;if(ww<=.10)break;
   let y=h+i*rise;cube(x,y,z,ww,rise,roofD,design[3]||pick(roof));
   for(let a of [-1,1]){let edge=x+a*(ww/2-.12);cube(edge,y+rise,z,.21,.032,roofD+.05,trim)}
  }
  cube(x,ridge,z,.25,.13,roofD+.11,trim);
  if(!grand&&style===1){
   for(let a of [-1,1])cube(x+a*(hw+.21),h-.12,z,.28,.23,roofD+.12,'#9c793c','#c6a452');
  }else if(!grand&&style===2){
   cube(x,h-.76,z+hd+.23,1.92,.14,.48,'#7b583b','#9e7851');
   for(let a of [-1,1])cube(x+a*.84,h-1.03,z+hd+.172,.11,.31,.14,'#6a4c33');
  }else if(!grand&&style===4){
   cube(x,h+.015,z+hd-.32,1.55,.49,.87,'#9d5040','#b86855');
   cube(x,h+.49,z+hd-.32,1.08,.29,.91,'#8a4539','#a95e49');
   cube(x,h+.24,z+hd+.124,.32,.21,.025,'#7e7360','#9c997e');
  }else if(!grand&&style===5){
   for(let i=0;i<3;i++){const width=d*.52-i*.64;cube(x,h+.16+i*.34,z+hd*.36,w+.16,.34,width,'#625487','#7b6e9a')}
   for(let a of [-1,1])cube(x+a*(hw-.11),h+1.16,z+hd*.36,.24,.24,.24,'#b08b56','#d0ac70');
  }
 }if(style===2||style===4){for(let a of [-1,1]){cube(x+a*hw*.72,.35,z+hd+.10,.14,h-.35,.14,'#64452f');cube(x+a*hw*.72,h*.55,z+hd+.13,.68,.14,.12,'#64452f')}}if(style===3||style===5){for(let y=.55;y<h-.2;y+=.48)cube(x,y,z+hd+.01,w,.045,.045,'#85877f')}if(style===5){for(let a of [-1,1])cube(x+a*(hw-.18),h-.5,z+hd+.13,.22,.55,.22,'#c9a35b')}let cx=x+hw*.48,cz=z-hd*.32;
 if(style===1&&!grand){cube(cx,h+.48,cz,.37,.95,.41,'#8b6646');cube(cx,h+1.43,cz,.47,.12,.49,'#75553a')}
 else if(style===3&&!grand){cube(cx,h+.16,cz,.48,.66,.54,'#858b83');cube(cx,h+.82,cz,.61,.12,.65,'#636c68')}
 else{cube(cx,h+.33,cz,.60,1.75,.60,'#83867d');cube(cx,h+2.08,cz,.77,.15,.77,'#62695f')}if(grand){cube(x,h-.07,z+hd+.14,.84,.85,.07,'#70548d');cube(x,h+.15,z+hd+.192,.42,.17,.022,'#d6b657');cube(x,h+.02,z+hd+.202,.12,.44,.021,'#d6b657')}else{for(let a of [-1,1]){let xx=x+a*(hw-.45);cube(xx,.56,z+hd+.16,.48,.17,.31,'#8b5d35');cube(xx,.73,z+hd+.16,.42,.08,.24,'#527d36');for(let i=0;i<3;i++)cube(xx+(i-1)*.13,.82,z+hd+.16,.09,.08,.09,i%2?'#e9bf60':'#c7625a')}}}
function windowAt(x,y,z,side,sign=1){const p=(u,v,w,a,h,d,c)=>side?cube(x+sign*w,y+v,z+u,d,h,a,c):cube(x+u,y+v,z+sign*w,a,h,d,c);p(0,0,.035,.85,.93,.07,'#62452e');p(0,.10,.083,.65,.72,.026,lampsOn()?'#eac47b':'#8d9a96');p(0,.43,.115,.69,.055,.025,'#765436');p(0,.10,.137,.055,.72,.02,'#765436');p(0,-.09,.12,1.0,.10,.31,'#9a7046');}
function fence(x,z,w,d,gate=false){for(let a of [-1,1])for(let b of [-1,1])cube(x+a*w/2,0,z+b*d/2,.15,.88,.15,'#835833');for(let xx=-w/2+1;xx<w/2-.2;xx+=1)for(let a of [-1,1])if(!gate||a<0||Math.abs(xx)>.75)cube(x+xx,0,z+a*d/2,.14,.83,.14,'#835833');for(let zz=-d/2+1;zz<d/2-.2;zz+=1)for(let a of [-1,1])cube(x+a*w/2,0,z+zz,.14,.83,.14,'#835833');for(let h of [.3,.64])for(let a of [-1,1]){if(gate&&a===1){let len=(w-.15-1.5)/2;for(let k of [-1,1])cube(x+k*(.75+len/2),h,z+d/2,len,.09,.085,'#ad7946')}else cube(x,h,z+a*d/2,w-.15,.09,.085,'#ad7946');cube(x+a*w/2,h,z,.085,.09,d-.15,'#ad7946')}}
function gateLeaves(b,open=0){let q=(specs[b.type].size-(b.type==='pen'?.4:.3))/2,z=q,base=foundationHeight(b.x,b.z,specs[b.type].size),turn=(b.rotation||0)*Math.PI/2;yOffset=0;let start=v.length;for(let a of [-1,1]){cube(a*.78,base,z,.13,.88,.15,'#795132');let st=v.length;for(let y of [.29,.61])cube(-a*.35,base+y,0,.70,.105,.10,'#b7824b');cube(-a*.65,base+.15,0,.10,.65,.10,'#8d633d');transformGeometry(st,a*.75,0,z,a*open*Math.PI/2)}transformGeometry(start,b.x,0,b.z,turn)}
function farm(x,z,w,d,type){fence(x,z,w,d,true);tilledRows(x,z,w,d,Infinity,type==='wheat'?'farm':'melon');for(let a=-w/2+.48;a<w/2-.2;a+=.72)for(let b=-d/2+.48;b<d/2-.2;b+=.72){if(type==='wheat'){for(let i=0;i<4;i++){let xx=x+a+(rng()-.5)*.46,zz=z+b+(rng()-.5)*.45,h=.35+rng()*.32;cube(xx,.12,zz,.045,h,.045,'#c5a74a');cube(xx,.12+h,zz,.095,.17,.095,pick(['#d5ac43','#e4c05c','#c99b39']))}}else{for(let i=0;i<3;i++){let xx=x+a+(rng()-.5)*.4,zz=z+b+(rng()-.5)*.4;cube(xx,.12,zz,.19,.13,.18,'#c96d36');cube(xx,.24,zz,.27,.13,.25,pick(['#4d8e31','#66a23b','#7bb348']))}}}}
function lamp(x,z){cube(x,0,z,.35,.28,.35,'#8c9188');cube(x,.28,z,.13,1.65,.13,'#765337');cube(x,1.9,z,.35,.42,.35,lampsOn()?'#edc36e':'#706a54');cube(x,1.86,z,.45,.09,.45,'#514b39');cube(x,2.31,z,.45,.12,.45,'#514b39');for(let a of [-1,1])for(let b of [-1,1])cube(x+a*.15,1.95,z+b*.15,.05,.35,.05,'#6b5837')}
// Articulated voxel rigs share local-space geometry transforms for every limb.
function transformGeometry(start,x,y,z,yaw=0,pitch=0,pivotY=0,pivotZ=0,roll=0,pivotX=0){let c=Math.cos(yaw),sn=Math.sin(yaw),pc=Math.cos(pitch),ps=Math.sin(pitch),rc=Math.cos(roll),rs=Math.sin(roll);for(let i=start;i<v.length;i+=9){let X=v[i]-pivotX,Y=v[i+1]-pivotY,Z=v[i+2]-pivotZ,nx=v[i+3],ny=v[i+4],nz=v[i+5];let xx=X*rc-Y*rs+pivotX,ry=X*rs+Y*rc,nnx=nx*rc-ny*rs,nny=nx*rs+ny*rc;let yy=ry*pc-Z*ps+pivotY,zz=ry*ps+Z*pc+pivotZ,nyy=nny*pc-nz*ps,nzz=nny*ps+nz*pc;v[i]=x+xx*c+zz*sn;v[i+1]=y+yy;v[i+2]=z-xx*sn+zz*c;v[i+3]=nnx*c+nzz*sn;v[i+4]=nyy;v[i+5]=-nnx*sn+nzz*c}}
const WILD_HUNT_FOOD=Object.freeze({chicken:1,sheep:2,pig:3,cow:3});
function wildHuntYield(a){
 if(R()!=='Overworld'||!a||a.pen!=null||a.juvenile||a.cosmetic||!Object.hasOwn(WILD_HUNT_FOOD,a.kind)
  ||S.cleared?.[a.id]||S.depleted[a.id]||workers().some(w=>w.herd?.animal===a.id))return 0;
 return makeNodes(R()).some(n=>n.type==='animals'&&n.id===a.id)?WILD_HUNT_FOOD[a.kind]:0;
}
function activeAnimalHunt(id){return workers().find(w=>w.huntOrder?.animal===id)}
function huntReadyWorker(w){
 return w.hp>0&&!isChild(w)&&!['Guard','Archer','Mayor','Firefighter','Carrier'].includes(w.role)
  &&!w.huntOrder&&!w.carry&&!w.clearOrder&&!w.manualOrder&&!w.autoBuild&&!w.buildSite&&!w.herd&&!w.storageSale&&!w.backupActive
  &&!w.regionalDuty&&!portalDuty(w)&&!w.boatTrip&&!w.ferryOrder&&!w.insideMineId&&!w.mineEntry&&!w.insideMayorHall&&!w.sleepState
  &&(!w.phase||w.phase==='seek');
}
function chooseHuntWorker(a){
 return workers().filter(huntReadyWorker).sort((x,y)=>(x.role==='Idle'?0:1)-(y.role==='Idle'?0:1)||dist2(x,a)-dist2(y,a)||x.id-y.id)[0];
}
function huntActionMarkup(a){
 const food=wildHuntYield(a);if(!food)return '';
 const hunter=activeAnimalHunt(a.id);
 if(hunter)return '<p class="muted">'+escapeText(hunter.name)+' is hunting this '+escapeText(a.kind)+'.</p><button type="button" onclick="cancelSelectedHunt()">Cancel hunt</button>';
 const full=storageIntakeFree('food')<food,ready=!full&&chooseHuntWorker(a);
 return '<button type="button" class="action" onclick="huntSelectedAnimal()"'+(ready?'':' disabled')+'>Hunt for food (+'+food+')</button>'
  +(full?'<p class="muted">Make room for '+food+' food in storage first.</p>':!ready?'<p class="muted">No adult villager is available to hunt.</p>':
   '<p class="muted">Send an available adult with a sword. Food is collected after the hunt.</p>');
}
function clearHuntOrder(w){
 const order=w.huntOrder;if(!order)return;
 if(w.attackAt===order.swingAt){delete w.attackAt;delete w.attackAngle}
 delete w.huntOrder;delete w.waitReason;clearWorkerRoute(w);
 animalListMemo=null;lastDynamic=0;uiDirty=true;
}
function cancelWorkerHunt(w,message){
 clearHuntOrder(w);if(message)toast(message);saveGame(true);uiDirty=true;
}
window.cancelSelectedHunt=()=>{
 if(selected?.kind!=='animal')return false;
 const w=activeAnimalHunt(selected.id);if(!w||w.huntOrder.stage==='recovery')return false;
 cancelWorkerHunt(w,'Hunt cancelled.');renderUI();return true
};
window.huntSelectedAnimal=()=>{
 if(selected?.kind!=='animal')return false;
 const a=animalList().find(a=>a.id===selected.id),food=wildHuntYield(a);
 if(!food||activeAnimalHunt(a.id))return false;
 if(storageIntakeFree('food')<food){toast('Not enough storage for the food.');return false}
 const w=chooseHuntWorker(a);if(!w){toast('No adult villager is available to hunt.');return false}
 clearLeisure(w);w.target=null;w.timer=0;
 w.huntOrder={animal:a.id,stage:'travel',remaining:60};w.waitReason='Hunting wild '+a.kind;
 animalListMemo=null;lastDynamic=0;uiDirty=true;saveGame(true);
 toast(w.name+' is going to hunt the wild '+a.kind+'.');renderUI();return true;
};
function huntTick(w,dt){
 const o=w.huntOrder;if(!o)return false;
 if(o.stage==='recovery'){
  if(S.elapsed-(o.swingAt??-1)>=.5){clearHuntOrder(w);saveGame(true)}
  return true
 }
 if(typeof o.animal!=='string'||w.hp<=0||w.carry||w.clearOrder||w.manualOrder||isChild(w)){
  cancelWorkerHunt(w);return false
 }
 const a=animalList().find(v=>v.id===o.animal),food=wildHuntYield(a);
 if(!food){cancelWorkerHunt(w,'Hunt cancelled: the wild animal is no longer available.');return true}
 if(storageIntakeFree('food')<food){cancelWorkerHunt(w,'Hunt cancelled: not enough storage for the food.');return true}
 o.remaining=(Number.isFinite(o.remaining)?o.remaining:60)-dt;
 if(o.remaining<=0){cancelWorkerHunt(w,'Hunt cancelled: no safe route to the animal.');return true}
 const inReach=dist2(w,a)<=1.45&&Math.abs(ground(w.x,w.z)-ground(a.x,a.z))<.76&&segmentClear(w.x,w.z,a.x,a.z);
 if(inReach){
  w.angle=Math.atan2(a.x-w.x,a.z-w.z);w.waitReason='Hunting wild '+a.kind+' · sword strike';
  if(o.stage!=='swing'){clearWorkerRoute(w);o.stage='swing';o.swingAt=S.elapsed;w.attackAt=o.swingAt;w.attackAngle=w.angle;lastDynamic=0;uiDirty=true;return true}
  if(S.elapsed-o.swingAt<.24)return true;
  // Directly credit the same food as the original action, only after a real strike.
  // The permanent node marker and payment share a synchronous save.
  S.cleared??={};S.cleared[a.id]=true;S.r.food=(S.r.food||0)+food;o.stage='recovery';
  animalStates.delete(a.id);animalListMemo=null;lastDynamic=0;
  if(selected?.kind==='animal'&&selected.id===a.id)selected=null;
  worldSound('attack',w,.75);log(w.name+' hunted a wild '+a.kind+' for '+food+' food.');saveGame(true);
  toast('Collected '+food+' food.');uiDirty=true;
  return true
 }
 if(o.stage==='swing'){o.stage='travel';delete w.attackAt;delete w.attackAngle}
 w.waitReason='Hunting wild '+a.kind+' · approaching';
 if(!o.anchor||dist2(o.anchor,a)>.70||o.revision!==navRevision){
  o.anchor={x:a.x,z:a.z};o.revision=navRevision;o.failed=[];delete o.goal;delete o.approachAngle;clearWorkerRoute(w)
 }
 if(!o.goal){
  const front=o.approachAngle??=Math.atan2(w.x-a.x,w.z-a.z);
  const candidates=[0,1,-1,2,-2,3,-3,4].map(k=>{
   const angle=front+k*Math.PI/4;
   return {x:a.x+Math.sin(angle)*1.08,z:a.z+Math.cos(angle)*1.08,k}
  });
  o.goal=candidates.find(p=>!o.failed.includes(p.k)&&walkable(p.x,p.z)&&segmentClear(p.x,p.z,a.x,a.z)&&exactRoute(w,p)!==null);
  if(!o.goal){
   w.waitReason='Hunting wild '+a.kind+' · finding access';
   if(o.failed.length&&S.elapsed>=(o.retryAt||0)){o.failed=[];o.retryAt=S.elapsed+2}return true
  }
  o.routeSince=S.elapsed;o.lastProgress={x:w.x,z:w.z};clearWorkerRoute(w)
 }
 const arrived=walk(w,o.goal,dt,true);
 if(dist2(o.lastProgress,w)>.28){o.lastProgress={x:w.x,z:w.z};o.routeSince=S.elapsed}
 if(w.route===null||S.elapsed-o.routeSince>7||arrived){
  o.failed.push(o.goal.k);delete o.goal;o.retryAt=S.elapsed+.7;clearWorkerRoute(w)
 }
 return true
}
const animalSpecies=['sheep','cow','pig','chicken'];
function animalKind(n,i=0){return animalSpecies[Math.floor(hash(n.x??n.id,n.z??i,54+i)*4)%4]}
let animalWorld=null,animalStates=new Map(),animalClock=0;
function getAnimal(id,x,z,kind,pen=null){if(animalWorld!==S){animalWorld=S;animalStates.clear();animalClock=S.elapsed}let a=animalStates.get(id);if(!a){a={id,x,z,homeX:x,homeZ:z,kind,pen,angle:hash(x*10,z*10,63)*Math.PI*2,goal:null,wait:S.elapsed+hash(x*10,z*10,67)*3,distance:0,moving:false,last:S.elapsed,step:0};animalStates.set(id,a)}return a}
function penKinds(b){b.livestock??=[];if(b.livestock.length>(b.animals||0))b.livestock.length=b.animals||0;while(b.livestock.length<(b.animals||0))b.livestock.push(animalKind(b,b.livestock.length));return b.livestock}
let animalListMemo=null;function animalList(){if(R()!=='Overworld')return [];let penKey=buildings().filter(b=>b.type==='pen'&&complete(b)).map(b=>b.id+':'+b.animals+':'+levelOf(b)).join('|'),key=navRevision+'|'+detailOrigin.join(',')+'|'+penKey;if(animalListMemo?.state===S&&animalListMemo.key===key)return animalListMemo.list;let list=[];for(let n of makeNodes(R()))if(n.type==='animals'&&!S.cleared?.[n.id]&&!S.depleted[n.id]&&(own(n.x,n.z)||detailedAt(n.x,n.z)||workers().some(w=>w.herd?.animal===n.id||w.huntOrder?.animal===n.id)))list.push(getAnimal(n.id,n.x,n.z,animalKind(n)));for(let b of buildings().filter(b=>b.type==='pen'&&complete(b)))for(let i=0;i<Math.min(5+5*levelOf(b),b.animals||0);i++){let a=getAnimal('pen:'+b.id+':'+i,b.x+(i%4-1.5)*.91,b.z+(Math.floor(i/4)-2)*.76,penKinds(b)[i],b.id);list.push(a)}animalListMemo={state:S,key,list};return list}
// Animal centres alone used to leave cattle clipping into foundations. Reserve room
// for the body in any heading, without tightening ordinary villager navigation.
function wildSite(a,x,z,escapeBuilding=null){
 const pad=a.kind==='cow'?.94:a.kind==='sheep'?.73:a.kind==='pig'?.68:.40;
 return (navData().buckets.get(Math.floor(x)+','+Math.floor(z))||[]).find(o=>
  o.buildingId!=null&&o.buildingId!==escapeBuilding&&!o.gate&&!OPEN_DOOR_TILES.has(o.buildingType)&&
  Math.abs(x-o.x)<o.rx+pad&&Math.abs(z-o.z)<o.rz+pad);
}
function animalGroundClear(a,x,z,from=a,escapeBuilding=null){
 return inside(x,z)&&walkable(x,z,null,false,.24,escapeBuilding)&&!wildSite(a,x,z,escapeBuilding)&&
  Math.abs(ground(Math.round(x),Math.round(z))-ground(Math.round(from.x),Math.round(from.z)))<.75;
}
function animalClear(a,x,z){if(a.pen){let b=buildings().find(b=>b.id===a.pen&&complete(b));return !!b&&Math.abs(x-b.x)<specs[b.type].size/2-.52&&Math.abs(z-b.z)<specs[b.type].size/2-.52&&!wet(x,z)}return animalGroundClear(a,x,z)}
function animalSegmentClear(a,from,to,escapeBuilding=null){
 const steps=Math.max(1,Math.ceil(dist2(from,to)/.12));
 let last=from;
 for(let i=1;i<=steps;i++){const p={x:from.x+(to.x-from.x)*i/steps,z:from.z+(to.z-from.z)*i/steps};if(!animalGroundClear(a,p.x,p.z,last,escapeBuilding))return false;last=p}
 return true;
}
function animalEscapePlan(a,site){
 const id=site.buildingId,b=S.buildings.find(b=>b.id===id&&onrealm(b)),half=site.rx;
 if(!b)return null;
 const dx=a.x-b.x,dz=a.z-b.z,inFootprint=Math.abs(dx)<half&&Math.abs(dz)<half;
 const fronts=buildingEntrance(b,1.07);
 if(inFootprint&&(complete(b)||b.type==='barracks'&&constructionStage(b)>=3)){
  // The Barracks has a visibly open entrance. Line up inside, then pass through
  // that opening; don't animate an animal through the finished side walls.
  const yaw=(b.rotation||0)*Math.PI/2,forward=dx*Math.sin(yaw)+dz*Math.cos(yaw);
  const mouth=buildingEntrance(b,Math.min(forward, .30)-half);
  if(b.type==='barracks'&&animalClear(a,fronts.x,fronts.z)&&animalSegmentClear(a,a,mouth,id)&&animalSegmentClear(a,mouth,fronts,id))return [mouth,fronts];
  return null;
 }
 const gap=half+1.06,edge=[{x:b.x-gap,z:a.z,near:-dx},{x:b.x+gap,z:a.z,near:dx},{x:a.x,z:b.z-gap,near:-dz},{x:a.x,z:b.z+gap,near:dz}];
 edge.sort((p,q)=>q.near-p.near);
 // If only the body overlaps, prefer the side the centre is already outside of.
 for(const p of edge){if(!inFootprint&&p.near<half)continue;if(animalClear(a,p.x,p.z)&&animalSegmentClear(a,a,p,id))return [p]}
 if(!inFootprint||complete(b))return null;
 // Queued sites can still be crossed outwards through a clear corner when
 // the closest straight edge contains a tree or meets the river.
 for(const p of edge)for(const shift of [-.45,.45,-.9,.9]){
  const q=Math.abs(Math.abs(p.x-b.x)-gap)<1e-6?{x:p.x,z:p.z+shift}:{x:p.x+shift,z:p.z};
  if(animalClear(a,q.x,q.z)&&animalSegmentClear(a,a,q,id))return [q];
 }
 return null;
}
function animalSafeExterior(a,crowded){
 // This rare fallback is for old, closed or obstructed sites. Only use dry
 // exterior connected to another walkable tile, preferring the nearest spot.
 const origin=ground(Math.round(a.x),Math.round(a.z));
 for(let ring=1;ring<=12;ring++){
  let best=null,score=Infinity;
  for(let dx=-ring;dx<=ring;dx++)for(let dz=-ring;dz<=ring;dz++){
   if(Math.max(Math.abs(dx),Math.abs(dz))!==ring)continue;
   const x=Math.round(a.x)+dx,z=Math.round(a.z)+dz,p={x,z};
   if(wet(x,z)||!animalGroundClear(a,x,z,p)||crowded(a,x,z)||
    !PATH_WORK_STEPS.some(([u,v])=>!wet(x+u,z+v)&&animalSegmentClear(a,p,{x:x+u,z:z+v})))continue;
   const d=dist2(a,p)+Math.abs(ground(x,z)-origin)*3;
   if(d<score){best=p;score=d}
  }
  if(best)return best;
 }
 return null;
}
let animalVillageMemo=null;function animalVillagePressure(x,z){if(animalVillageMemo?.state!==S||animalVillageMemo.rev!==navRevision||animalVillageMemo.realm!==R()){animalVillageMemo={state:S,rev:navRevision,realm:R(),sites:buildings().filter(b=>b.hp>0&&specs[b.type].size>=3).map(b=>({x:b.x,z:b.z,r:specs[b.type].size/2+3})),roads:new Set(S.roads.filter(r=>onrealm(r)).map(r=>r.x+','+r.z))}}let m=animalVillageMemo,t=townPosition(),pressure=Math.max(0,1-dist2({x,z},t)/8)*2;for(let b of m.sites)pressure+=Math.max(0,1-Math.hypot(x-b.x,z-b.z)/b.r);if(m.roads.has(Math.round(x)+','+Math.round(z)))pressure+=.65;return pressure}
function wildAnimalGoal(a){let current=animalVillagePressure(a.x,a.z),best=null,score=Infinity,visit=hash(a.step,a.homeX+a.homeZ,93)<.08;for(let i=0;i<12;i++){let angle=hash(a.step*13+i,a.homeX*31+a.homeZ,79)*Math.PI*2,range=1.4+hash(a.step*13+i,a.homeZ,80)*(current>.45?7:4),origin=current>.45||wildSite(a,a.homeX,a.homeZ)?a:{x:a.homeX,z:a.homeZ},p={x:origin.x+Math.sin(angle)*range,z:origin.z+Math.cos(angle)*range};if(!animalClear(a,p.x,p.z)||!animalSegmentClear(a,a,p))continue;let pressure=animalVillagePressure(p.x,p.z);if(!visit&&pressure>Math.max(.35,current-.12))continue;let s=(visit?.15:4)*pressure+dist2(a,p)*.04+hash(a.step,i,91)*.6;if(s<score){best=p;score=s}}return best}
function tickAnimals(step){
 if(R()!=='Overworld')return;
 const list=animalList(),dt=clamp(step??S.elapsed-animalClock,0,.05);animalClock=S.elapsed;
 if(dt<=0)return;
 const active=new Set(list.map(a=>a.id));
 for(const k of animalStates.keys())if(!active.has(k))animalStates.delete(k);
 const crew=workers(),reserved=new Map(crew.filter(w=>w.herd?.animal).map(w=>[w.herd.animal,w]));
 const hunting=new Set(crew.filter(w=>w.huntOrder?.stage==='swing').map(w=>w.huntOrder.animal));
 const bins=new Map(),bin=(x,z)=>Math.floor(x)+','+Math.floor(z);
 function put(a){const k=bin(a.x,a.z);if(!bins.has(k))bins.set(k,new Set());bins.get(k).add(a)}
 for(const a of list)put(a);
 function place(a,x,z){const prev=bin(a.x,a.z),next=bin(x,z);if(prev!==next)bins.get(prev)?.delete(a);a.x=x;a.z=z;if(prev!==next)put(a)}
 function crowded(a,x,z){for(let i=Math.floor(x-.46);i<=Math.floor(x+.46);i++)for(let j=Math.floor(z-.46);j<=Math.floor(z+.46);j++)for(const b of bins.get(i+','+j)||[])if(b!==a&&(x-b.x)**2+(z-b.z)**2<.46**2)return true;return false}
 for(const a of list){
  const leader=reserved.get(a.id);
  // A deliberately escorted animal may cross its own pen gate.
  if(leader?.herd?.stage==='enter')continue;
  const currentSite=!a.pen&&wildSite(a,a.x,a.z);
  if(leader){if(!currentSite)continue;cancelHerd(leader)}
  if(hunting.has(a.id)&&!currentSite&&!a.escape)continue;
  a.gait=Math.max(0,(a.gait||0)-dt*3);a.moving=false;
  if(currentSite||a.escape){
   const id=currentSite?.buildingId??a.escape.id;
   if(a.escape?.revision!==navRevision||a.escape.id!==id){
    a.goal=null;
    a.escape={id,revision:navRevision,route:currentSite?animalEscapePlan(a,currentSite):[],retry:S.elapsed+1.4};
   }
   const e=a.escape,route=e.route,p=route?.[0];
   if(!currentSite&&!p){a.escape=null;a.wait=S.elapsed+1;continue}
   if(p){
    const d=dist2(a,p),amount=Math.min(d,dt*1.34),x=d?a.x+(p.x-a.x)*amount/d:p.x,z=d?a.z+(p.z-a.z)*amount/d:p.z;
    if(animalGroundClear(a,x,z,a,e.id)&&!crowded(a,x,z)){
     if(amount>.0001){a.angle=Math.atan2(p.x-a.x,p.z-a.z);place(a,x,z);a.distance+=amount;a.moving=true;a.gait=Math.min(1,a.gait+dt*8)}
     if(amount>=d)route.shift();
     e.retry=S.elapsed+1;
     continue;
    }
    if(S.elapsed<e.retry)continue;
    e.route=null;
   }
   if(S.elapsed>=e.retry||!p&&e.route===null&&!e.attempted){
    e.attempted=true;
    const q=animalSafeExterior(a,crowded);
    if(q){place(a,q.x,q.z);a.escape=null;a.wait=S.elapsed+1;continue}
    e.retry=S.elapsed+2;
   }
   continue;
  }
  if(!a.goal){
   if(S.elapsed<a.wait)continue;
   a.step++;
   let p;
   if(a.pen){
    const angle=hash(a.step,a.homeX*31+a.homeZ,79)*6.283,range=.6+hash(a.step,a.homeZ,80)*1.5,b=buildings().find(b=>b.id===a.pen);
    p={x:a.homeX+Math.sin(angle)*range,z:a.homeZ+Math.cos(angle)*range};
    if(b){p.x=clamp(p.x,b.x-1.65,b.x+1.65);p.z=clamp(p.z,b.z-1.65,b.z+1.65)}
   }else{p=wildAnimalGoal(a);if(!p){a.wait=S.elapsed+3;continue}}
   if(!animalClear(a,p.x,p.z)){a.wait=S.elapsed+1;continue}
   a.goal=p;
  }
  const dx=a.goal.x-a.x,dz=a.goal.z-a.z,d=Math.hypot(dx,dz);
  if(d<.08){a.goal=null;a.wait=S.elapsed+(a.pen?1.4:animalVillagePressure(a.x,a.z)>.45?.8:2.5)+hash(a.step,a.homeX,81)*(a.pen?5:3);continue}
  const want=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(want-a.angle),Math.cos(want-a.angle));
  a.angle+=clamp(delta,-dt*4.2,dt*4.2);
  if(Math.abs(delta)>.45)continue;
  const amount=Math.min(d,dt*(a.kind==='chicken'?1.05:.78)*Math.min(1,d/.35+.25)),x=a.x+Math.sin(a.angle)*amount,z=a.z+Math.cos(a.angle)*amount;
  if(!animalClear(a,x,z)||crowded(a,x,z)){a.goal=null;a.wait=S.elapsed+1.4;continue}
  place(a,x,z);a.distance+=amount;a.moving=true;a.gait=Math.min(1,a.gait+dt*8);
 }
}
// Silhouette first: cattle are tall, long and high-contrast; sheep read as round fleece
// and a charcoal face even at the normal settlement zoom. The LOD uses six boxes at most.
const CATTLE_COATS=['#2c3032','#594237','#352c2c'], SHEEP_FLEECE=['#eee7d4','#e5dbc1','#efe4cd'];
function livestockMesh(a,leg,tilt,lod=false){
 const cow=a.kind==='cow',variant=Math.floor(hash(a.homeX,a.homeZ,393)*3)%3;
 const dark=CATTLE_COATS[variant],cream=cow?'#e9e6d9':SHEEP_FLEECE[variant];
 if(lod){
  if(cow){cube(0,0,-.39,.53,.39,.17,dark);cube(0,0,.40,.54,.39,.17,dark);cube(0,.38,0,.78,.64,1.36,cream);cube(variant===1?.20:-.16,.60,-.19,.39,.43,.69,dark);cube(0,.49,.75,.62,.56,.42,dark);cube(0,.50,1.01,.48,.22,.18,'#b28b80');}
  else{cube(0,0,-.35,.49,.24,.14,'#463b35');cube(0,0,.22,.47,.23,.14,'#463b35');cube(0,.15,-.1,.83,.61,1.02,cream);cube(0,.56,-.12,1.02,.28,1.04,cream);cube(0,.40,.50,.41,.36,.41,'#3b3530');}
  return;
 }
 if(cow){
  cube(0,.52,-.04,.84,.63,1.39,cream,'#f1e8d7');
  // A coat patch wraps over the back and down one side, and does not lie coplanar.
  const q=variant===1?1:-1;
  cube(q*.225,1.154,-.20,.40,.015,.76,dark);
  cube(q*.429,.66,-.19,.023,.487,.75,dark);
  cube(-q*.426,.59,.29,.024,.40,.41,dark);
  cube(-q*.17,1.156,.33,.29,.018,.36,dark);
  cube(0,.54,-.741,.07,.41,.079,dark);cube(0,.43,-.742,.114,.13,.10,dark);
  const head=v.length;
  cube(0,.65,.70,.57,.58,.50,dark);
  cube(0,.61,.999,.55,.255,.28,'#b98d82','#d3a99b');
  cube(0,1.04,.964,.17,.187,.082,cream);
  for(const f of [-1,1]){
   cube(f*.38,1.024,.71,.24,.112,.22,dark);
   let horn=v.length;cube(0,0,0,.12,.245,.147,'#c8bd9d','#e8dcbe');transformGeometry(horn,f*.27,1.176,.68,0,0,0,0,-f*.60);
   cube(f*.192,1.002,.957,.092,.09,.037,cream);cube(f*.196,1.020,.981,.052,.05,.02,'#201d21');
   cube(f*.138,.726,1.143,.076,.056,.021,'#6d4c46');
  }
  transformGeometry(head,0,0,0,0,tilt,.87,.52);
  for(const f of [-1,1])for(const r of [-1,1]){let st=v.length; const z=r*.45;cube(f*.255,.065,z,.164,.515,.18,(f*r>0)?dark:cream);cube(f*.255,0,z+.019,.183,.135,.205,'#332e2d');transformGeometry(st,0,0,0,0,f*r*leg,.55,z);}
 }else{
  // Interlocking tiers form a wide wool silhouette with short dark feet.
  cube(0,.18,-.10,.83,.60,1.02,'#c5bba4',cream);
  cube(0,.39,-.11,1.10,.40,1.14,cream,'#f5edd9');
  cube(0,.70,-.17,.83,.255,.88,cream,'#f8edda');
  cube(-.455,.64,.214,.21,.217,.33,cream,'#f3ebd6');
  cube(.453,.46,-.338,.212,.23,.31,cream,'#e9e0c6');
  cube(0,.53,-.711,.21,.23,.17,cream);
  const head=v.length;
  cube(0,.43,.565,.42,.385,.43,'#393330');
  cube(0,.405,.78,.395,.19,.16,'#524841');
  cube(0,.758,.55,.49,.188,.42,cream,'#f8edda');
  for(const f of [-1,1]){cube(f*.271,.676,.58,.202,.098,.188,'#514741');cube(f*.142,.685,.786,.089,.080,.026,'#e9e0cb');cube(f*.143,.701,.801,.049,.046,.017,'#222124');}
  transformGeometry(head,0,0,0,0,tilt,.61,.40);
  for(const f of [-1,1])for(const r of [-1,1]){let st=v.length;const z=r*.36;cube(f*.266,0,z,.151,.25,.16,'#463b35');transformGeometry(st,0,0,0,0,f*r*leg,.25,z);}
 }
}
// This is a view of the living herd, not a change to simulation or pen storage.
const PEN_DISPLAY_FULL=5, PEN_DISPLAY_CAP={cow:2,sheep:1,pig:1,chicken:1};
function visiblePenLivestock(all=animalList()){
 const byPen=new Map(),rendered=[];
 for(const a of all){
  if(a.pen==null){rendered.push(a);continue;}
  let list=byPen.get(a.pen);if(!list){list=[];byPen.set(a.pen,list)}list.push(a);
 }
 // Preserve actively led or inspected livestock, drawing it instead of a representative when possible.
 const focus=selected?.kind==='animal'?selected.id:null;
 const led=byPen.size?new Set(workers().map(w=>w.herd?.animal).filter(Boolean)):null;
 for(const list of byPen.values()){
  if(list.length<=PEN_DISPLAY_FULL){rendered.push(...list);continue;}
  const counts=new Map(),keep=new Set();
  for(const a of list)if(a.id===focus||led.has(a.id)){keep.add(a.id);counts.set(a.kind,(counts.get(a.kind)||0)+1);}
  // Slots from animalList are ascending and stable across movement, camera changes and reloads.
  for(const a of list){
   if(keep.has(a.id))continue;
   const count=counts.get(a.kind)||0;if(count>=(PEN_DISPLAY_CAP[a.kind]||1))continue;
   keep.add(a.id);counts.set(a.kind,count+1);
  }
  for(const a of list)if(keep.has(a.id))rendered.push(a);
 }
 return rendered;
}
function scaleLivestockMesh(start,kind){
 const sheep=kind==='sheep';if(!sheep&&kind!=='cow')return;
 const sx=sheep?.64:.89,sy=sheep?.90:.89,sz=sheep?.87:.89;
 for(let i=start;i<v.length;i+=9){
  v[i]*=sx;v[i+1]*=sy;v[i+2]*=sz;
  if(sheep){const nx=v[i+3]/sx,ny=v[i+4]/sy,nz=v[i+5]/sz,l=Math.hypot(nx,ny,nz);v[i+3]=nx/l;v[i+4]=ny/l;v[i+5]=nz/l;}
 }
}
function renderedAnimalHeight(a){let b=a.pen==null?null:buildings().find(b=>b.id===a.pen);return b?foundationHeight(b.x,b.z,specs.pen.size)+.025:supportHeight(a.x,a.z,.43);}
function renderedAnimalBounds(a){
 const ang=a.angle||0,c=Math.abs(Math.cos(ang)),s=Math.abs(Math.sin(ang));
 const cow=a.kind==='cow',sheep=a.kind==='sheep',chicken=a.kind==='chicken';
 const w=cow?.54:sheep?.365:chicken?.32:.40, d=cow?.91:sheep?.77:chicken?.42:.70;
 return [renderedAnimalHeight(a),c*w+s*d,s*w+c*d,cow?1.38:sheep?.93:chicken?.78:1.07];
}
function animalModel(a,now){let start=v.length;let kind=a.kind,phase=a.distance*9,walking=speed>0?(a.gait??(a.moving?1:0)):0,leg=Math.sin(phase)*.34*walking,headTilt=Math.sin(S.elapsed*.8+a.homeX)*.075*(1-walking);const pen=a.pen&&buildings().find(b=>b.id===a.pen),leader=workers().find(w=>w.herd?.animal===a.id);const y=pen?foundationHeight(pen.x,pen.z,specs.pen.size)+.025:leader?.herd?.animalY??supportHeight(a.x,a.z,.43);yOffset=0;let body=kind==='sheep'?'#e3dbc8':kind==='cow'?'#65483b':kind==='pig'?'#dc9a91':'#eee9d9',face=kind==='sheep'?'#827e73':kind==='cow'?'#875d4b':kind==='pig'?'#e7a49c':'#f1e8da',foot=kind==='chicken'?'#d7a749':'#51453c';
if(kind==='chicken'){cube(0,.20,0,.38,.38,.48,body);cube(0,.44,.13,.29,.33,.29,face);cube(0,.48,.32,.20,.105,.14,'#daa139');cube(0,.36,.29,.095,.15,.05,'#b34e43');for(let q of [-1,1]){cube(q*.09,.61,.288,.065,.064,.021,'#eee9d9');cube(q*.09,.622,.302,.035,.044,.015,'#332e2a');cube(q*.18,.29,-.02,.09,.23,.29,'#d9d4c6');let l=v.length;cube(q*.085,.035,0,.045,.20,.05,foot);cube(q*.085,0,.06,.09,.05,.15,foot);transformGeometry(l,0,0,0,0,q*leg,.23,0)}cube(0,.38,-.29,.19,.22,.15,body)}else if(kind==='cow'||kind==='sheep'){livestockMesh(a,leg,headTilt);
}else{const body='#dc9a91',face='#e7a49c',w=.57,d=.80,h=.54,lo=.31;
cube(0,lo,0,w,h,d,body);let head=v.length;cube(0,lo+h*.52,d/2+.17,w*.72,h*.76,.43,face);cube(0,lo+h*.45,d/2+.39,w*.58,.17,.14,'#bb746e');for(let q of [-1,1]){cube(q*w*.235,lo+h*.94,d/2+.405,.088,.085,.024,'#eee9dd');cube(q*w*.235,lo+h*.951,d/2+.424,.047,.058,.018,'#312a29');cube(q*w*.40,lo+h*1.06,d/2+.12,.15,.115,.18,face);cube(q*.09,lo+h*.50,d/2+.47,.04,.04,.01,'#885650')}transformGeometry(head,0,0,0,0,headTilt,lo+h*.75,d/2);for(let q of [-1,1])for(let r of [-1,1]){let l=v.length;cube(q*w*.31,.04,r*d*.32,.13,lo+.07,.15,body);cube(q*w*.31,0,r*d*.32+.02,.15,.10,.18,foot);transformGeometry(l,0,0,0,0,q*r*leg,lo+.05,r*d*.32)}cube(0,lo+h*.65,-d/2-.05,.1,.13,.15,body)}
scaleLivestockMesh(start,kind);transformGeometry(start,a.x,y,a.z,a.angle);raiseGeometry(start)}
function raiseGeometry(start){let lift=0;for(let i=start;i<v.length;i+=9){let x=v[i],z=v[i+2],g=bridgeAt(x,z)?bridgeDeckHeight(x,z):ground(Math.round(x),Math.round(z));lift=Math.max(lift,g+.015-v[i+1])}if(lift>0)for(let i=start;i<v.length;i+=9)v[i+1]+=lift}
let dynamicView=null,dynamicCounts={};function prepareDynamicView(){let eye=eyePosition(),f=norm(sub(target,eye)),r=norm(cross(f,[0,1,0])),u=cross(r,f);dynamicView={eye,f,r,u,aspect:Math.max(.4,canvas.clientWidth/Math.max(1,canvas.clientHeight)),tan:Math.tan(.73/2)};dynamicCounts={full:0,lod:0,culled:0}}function dynamicVisible(x,z,pad=8){let {eye,f,r,u,aspect,tan}=dynamicView,v=[x-eye[0],2-eye[1],z-eye[2]],d=dot(v,f);if(d< -pad)return false;return Math.abs(dot(v,r))<=Math.max(0,d)*tan*aspect+pad&&Math.abs(dot(v,u))<=Math.max(0,d)*tan+pad}function distantActor(x,z){let {eye,f}=dynamicView;return dot([x-eye[0],2-eye[1],z-eye[2]],f)>Math.min(42,canvas.clientHeight/18)||dynamicCounts.full>=adaptiveActorBudget}function animateAnimals(now){for(let a of visiblePenLivestock()){if(!dynamicVisible(a.x,a.z)){dynamicCounts.culled++;continue}if(distantActor(a.x,a.z)&&!a.pen){let y=supportHeight(a.x,a.z,.43),c=a.kind==='cow'?'#79523f':a.kind==='pig'?'#dc9a91':'#deddd1';yOffset=0;if(a.kind==='cow'||a.kind==='sheep'){let st=v.length;livestockMesh(a,0,0,true);scaleLivestockMesh(st,a.kind);transformGeometry(st,a.x,y,a.z,a.angle)}else{cube(a.x,y,a.z,.65,.42,.48,c);cube(a.x,y+.25,a.z+.32,.30,.30,.30,c)}dynamicCounts.lod++}else{animalModel(a,now);dynamicCounts.full++}}}

const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{let l=Math.hypot(...a);return a.map(x=>x/l)};
function look(eye,at){let z=norm(sub(eye,at)),x=norm(cross([0,1,0],z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]}
function mul(a,b){let c=[];for(let j=0;j<4;j++)for(let i=0;i<4;i++)c.push(a[i]*b[j*4]+a[i+4]*b[j*4+1]+a[i+8]*b[j*4+2]+a[i+12]*b[j*4+3]);return c}
function persp(f,a,n,far){let s=1/Math.tan(f/2);return [s/a,0,0,0,0,s,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0]}
function ortho(l,r,b,t,n,f){return [2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}
let yOffset=0;const baseCube=cube;cube=function(x,y,z,w,h,d,c,top=c){baseCube(x,y+yOffset,z,w,h,d,c,top)};
function treeModel(x,z,y,pink=false,stage=3){stableSeed(x,z,33);yOffset=y;const height=2.65+rng()*1.1, width=.36+rng()*.13,co=pink?['#cc759e','#e3a0ba','#edb5ca','#bb6b93']:['#3e6933','#4d7d39','#608b41','#72a04d','#85aa58'];if(stage===0){yOffset=0;return}if(stage===1){cube(x,0,z,.12,.62,.12,'#89643e');cube(x,.43,z,.48,.36,.43,pick(co));cube(x,.76,z,.31,.23,.31,pick(co));yOffset=0;return}let scale=stage===2?.57:1,h=height*scale;cube(x,0,z,width*scale,h,width*scale,'#805536','#b08a59');for(let a of [-1,1]){cube(x+a*.22*scale,0,z,.3*scale,.18*scale,.24*scale,'#735036');cube(x,0,z+a*.23*scale,.24*scale,.17*scale,.3*scale,'#795337')}for(let layer=0;layer<3;layer++){let rad=[1.03,.83,.47][layer]*scale,step=rad*.82,yy=h-.85*scale+layer*.48*scale;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){if(layer===2&&Math.abs(a)+Math.abs(b)>1||layer===0&&Math.abs(a)+Math.abs(b)>1&&rng()<.55)continue;let wx=step,depth=step,leafHeight=.47*scale+rng()*.04*scale;cube(x+a*step,yy,z+b*step,wx,leafHeight,depth,pick(co))}}yOffset=0}
// Low-poly details stay inside their existing game footprints. Geometry is shared by all renderers.
const ROCK_DARK=['#656c6a','#787b72','#6e756f'],ROCK_TOP=['#969b90','#a4a59a','#929a94'];
const BUSH_DARK=['#375338','#3b5834','#405e38'],BUSH_TOP=['#65844b','#789358','#5d7b47'];
function artTri(ax,ay,az,bx,by,bz,cx,cy,cz,c){
 let ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
 let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz),co=color(c);
 if(len<.00001)return;
 nx/=len;ny/=len;nz/=len;
 v.push(ax,ay+yOffset,az,nx,ny,nz,...co,bx,by+yOffset,bz,nx,ny,nz,...co,cx,cy+yOffset,cz,nx,ny,nz,...co);
}
// Outline winds clockwise viewed from above in world space. Its cap faces up.
// Canvas walks two triangles as one quad, so an isolated facet uses a degenerate fourth point.
function artTriFace(a,b,c,color){
 const start=v.length;artTri(...a,...b,...c,color);if(v.length===start)return;
 for(let j=0;j<9;j++)v.push(v[start+j]);
 for(let i=0;i<2;i++)for(let j=0;j<9;j++)v.push(v[start+18+j]);
}
const ART_RING=[[-.5,-.27],[-.27,-.5],[.26,-.5],[.5,-.24],[.47,.31],[.18,.5],[-.31,.47],[-.5,.19]];
function artBevel(x,y,z,w,h,d,shiftX,shiftZ,angle,side,top,narrow=.73){
 const ca=Math.cos(angle),sa=Math.sin(angle),base=[],rim=[];
 for(let i=0;i<8;i++){let [u,q]=ART_RING[i],X=u*w*ca+q*d*sa,Z=q*d*ca-u*w*sa;base.push([x+X,y,z+Z]);rim.push([x+X*narrow+shiftX,y+h,z+Z*narrow+shiftZ])}
 for(let i=0;i<8;i++){
  let j=(i+1)%8;
  artTri(...base[i],...rim[i],...rim[j],side);
  artTri(...base[i],...rim[j],...base[j],side);
 }
 for(let i=1;i<7;i+=2){
  artTri(...rim[0],...rim[i+2],...rim[i+1],top);
  artTri(...rim[0],...rim[i+1],...rim[i],top);
 }
}
function depositModel(n,detailed=true){
 const {x,z}=n,red=n.type==='redstone',roll=rng(),turn=rng()*Math.PI*2,h=.56+roll*.36,w=.79+roll*.27,d=.66+rng()*.22;
 const dark=pick(ROCK_DARK),top=pick(ROCK_TOP),sx=(rng()-.5)*.19,sz=(rng()-.5)*.16;
 if(!detailed){
  cube(x,0,z,w*.82,h,d*.78,dark,top);
  cube(x-.28,0,z+.15,.42,.27+roll*.23,.42,pick(ROCK_DARK),pick(ROCK_TOP));
  if(red)cube(x+sx,h+.001,z+sz,.38,.022,.102,'#a74040','#bc5248');
  else cube(x+.28,0,z-.14,.39,.25,.36,pick(ROCK_DARK),pick(ROCK_TOP));
  return;
 }
 artBevel(x,-.035,z,w,h,d,sx,sz,turn,dark,top,.72);
 artBevel(x-.32,-.025,z+.16,.43,.30+roll*.28,.43,-.035,.02,turn+.64,pick(ROCK_DARK),pick(ROCK_TOP));
 artBevel(x+.33,-.02,z-.14,.39,.23+rng()*.24,.38,.015,-.04,turn-.88,pick(ROCK_DARK),pick(ROCK_TOP));
 if(red){
  // Raised little polygon veins, just above the main stone's flat cut.
  const ca=Math.cos(turn),sa=Math.sin(turn),y=h-.033,xx=x+sx,zz=z+sz;
  const point=(u,q)=>[xx+u*ca+q*sa,y,zz+q*ca-u*sa];
  const a=point(-.24,-.04),b=point(-.075,.045),c=point(.025,-.072),e=point(.229,-.022),
    f=point(.225,.052),g=point(.052,.007),k=point(-.057,.125),l=point(-.218,.039);
  artTriFace(a,l,b,'#9d3535');artTriFace(b,l,k,'#b74540');artTriFace(b,k,c,'#bd4f46');
  artTriFace(c,k,g,'#a6393c');artTriFace(c,g,e,'#bd4f46');artTriFace(e,g,f,'#ac4141');
  artTriFace(point(-.02,-.21),point(-.093,-.12),point(.013,-.141),'#ca6558');
  artTriFace(point(.11,.09),point(.068,.18),point(.176,.14),'#a73b41');
 }
}
function berryShrub(n,detailed=true){
 const {x,z}=n,angle=rng()*Math.PI*2,shift=(rng()-.5)*.19;
 if(!detailed){
  cube(x-.11,.01,z,.53,.36,.56,'#405e38','#65844b');
  cube(x+.11,.06,z-.06,.52,.42,.48,'#3b5834','#789358');
  cube(x+shift*.17,.31,z+.08,.42,.24,.48,'#4d703e','#65844b');
  for(let i of [-1,1])cube(x+i*.11,.535,z+.12,.09,.09,.09,'#b94c4b','#cf6253');
  return;
 }
 cube(x,0,z,.12,.29,.14,'#715843');
 artBevel(x-.14,.09,z+.08,.57,.34,.53,-.045,.015,angle,pick(BUSH_DARK),pick(BUSH_TOP),.78);
 artBevel(x+.15,.12,z-.1,.58,.40,.56,.055+shift,-.04,angle+1.4,pick(BUSH_DARK),pick(BUSH_TOP),.75);
 artBevel(x+shift*.14,.29,z+.11,.49,.34,.49,shift*.25,.055,angle-.7,pick(BUSH_DARK),pick(BUSH_TOP),.70);
 for(let i=0;i<4;i++){let a=angle+i*2.34,rad=.11+rng()*.085;
  cube(x+Math.sin(a)*rad,.45+rng()*.16,z+.13+Math.cos(a)*rad,.071,.075,.070,i%2?'#b94c4b':'#cf6253')}
}
function crystal(x,z,h,c){cube(x,0,z,.6,h,.6,c);cube(x+.35,0,z+.3,.35,h*.57,.38,c);cube(x-.4,0,z-.2,.3,h*.73,.3,c)}
function batches(fn){v=[];seed=2048;yOffset=0;fn();let a=new Float32Array(v);v=[];yOffset=0;return a}
function guardGround(x,z){let step=roadStepHeight(x,z);if(step!==null)return step;return bridgeAt(x,z)?bridgeDeckHeight(x,z):ground(Math.round(x),Math.round(z))+.025}
function supportHeight(x,z,r=.32){let p=townPosition();if(R()==='Overworld'&&S.townPosition&&Math.abs(x-p.x)<2&&Math.abs(z-p.z)<2)return townHeight(p)+.075;let step=roadStepHeight(x,z);if(step!==null)return step;if(bridgeAt(x,z))return bridgeDeckHeight(x,z);let m=ground(Math.round(x),Math.round(z));for(let a of [-r,r])for(let b of [-r,r])m=Math.max(m,ground(Math.round(x+a),Math.round(z+b)));return m+.025}
function foundationHeight(x,z,size){return Math.max(...footprintCells(x,z,size).map(p=>ground(p.x,p.z)))}
function groundBlock(x,z,y,side,top){for(let [n,pts] of faces){if(n[1]<0)continue;let ny=n[1]===0&&inside(x+n[0],z+n[2])?ground(x+n[0],z+n[2]):-1.8;if(n[1]===0&&ny>=y-.001)continue;let c=color(n[1]>0?top:side);for(let i of [0,1,2,0,2,3]){let p=pts[i];v.push(x+p[0]-.5,n[1]>0?y:p[1]?y:ny,z+p[2]-.5,...n,...c)}}}
let detailOrigin=[0,0],treeView=null;let lastSceneryBuild=0,adaptiveActorBudget=36;
function updateDetailOrigin(){
 if(cameraMoving)return;
 const x=Math.round(target[0]/24)*24,z=Math.round(target[2]/24)*24;
 if(x!==detailOrigin[0]||z!==detailOrigin[1]){detailOrigin=[x,z];terrainDirty=objectsDirty=true}
 const next=BlockshireTreeLOD.updateView(treeView,eyePosition(),canvas.clientHeight);
 if(next!==treeView){treeView=next;sceneryDirty=true}
}
function detailedAt(x,z){return Math.abs(x-detailOrigin[0])<=49&&Math.abs(z-detailOrigin[1])<=49}
function terrainGeometry(){return batches(()=>{let r=R(),roadKeys=new Set(S.roads.filter(onrealm).map(a=>a.x+','+a.z));let palette=r==='Nether'?['#804238','#8d4c41','#754036','#a05140']:r==='End'?['#c5b77c','#b6a571','#cebf84','#bfae75']:['#799849','#7c9a4b','#7b994a','#7e9b4b','#789747'];for(let x=MIN;x<MAX;x++)for(let z=MIN;z<MAX;z++){stableSeed(x,z,11);let y=ground(x,z),w=wet(x,z),locked=!own(x,z),c=pick(palette);if(r==='Overworld'&&seasonName()==='Winter')c=pick(['#d6ded5','#e4e9e1','#c8d4ce']);else if(r==='Overworld'&&seasonName()==='Autumn')c=pick(['#a4a05b','#a99c58','#96944e']);let basin=r==='Nether'?netherPoolTile(x,z):0;if(basin===2)c=pick(['#4e3a3b','#594043','#5f4144','#644044']);if(locked&&!w){let a=color(c).map(v=>Math.round(v*242));c='#'+a.map(n=>n.toString(16).padStart(2,'0')).join('')}if(w){groundBlock(x,z,-.85,r==='Nether'?'#642c26':'#827e5b',r==='Nether'?'#b94c2d':'#999573');if(basin===1&&hash(x,z,951)>.78){yOffset=0;const dx=(hash(x,z,952)-.5)*.46,dz=(hash(x,z,953)-.5)*.46;cube(x+dx,-.50,z+dz,.24+hash(x,z,954)*.18,.037,.11+hash(x,z,955)*.15,'#92503b','#743833');}continue}groundBlock(x,z,y,r==='Overworld'?pick(dirt):r==='Nether'?(basin===2?'#4b3034':'#693a35'):'#99906d',c);let h=hash(x,z,41);if(!detailedAt(x,z))continue;if(r==='Overworld'&&h>.86&&Math.abs(x)+Math.abs(z)>4&&!villageTree({x,z,type:'wood'})&&!blocked(x,z)&&!roadKeys.has(x+','+z)){for(let i=0;i<3;i++){let a=hash(x,z,50+i)-.5,b=hash(x,z,60+i)-.5;cube(x+a*.65,y,z+b*.65,.035,.10+hash(x,z,70+i)*.19,.07,pick(['#688c39','#90ab4d','#a3b65e']))}}if(r==='Overworld'&&h<.045&&Math.abs(x)+Math.abs(z)>3&&!villageTree({x,z,type:'wood'})&&!blocked(x,z)&&!roadKeys.has(x+','+z)){cube(x+.15,y,z-.15,.055,.16,.055,'#659043');cube(x+.15,y+.16,z-.15,.1,.08,.1,pick(['#e9df97','#dca8bc','#eee9ca']))}}})}
function waterGeometry(){return batches(()=>{for(let x=MIN;x<MAX;x++)for(let z=MIN;z<MAX;z++)if(wet(x,z)){let c=color(R()==='Nether'?(netherPoolTile(x,z)===1?['#d9551d','#ec7829','#fc8429','#d04b18'][Math.floor(hash(x,z,865)*4)]:'#e66a22'):'#338eaa');for(let i of [0,1,2,0,2,3]){let p=faces[2][1][i];v.push(x+p[0]-.5,-.49,z+p[2]-.5,0,1,0,...c)}}})}
function oldCamp(){cube(0,.01,0,2.8,.07,2.8,'#b1a080');for(let a of [-1,1]){cube(a*.88,.08,-.68,.7,.65,.7,'#926338');cube(a*.88,.68,-.68,.74,.07,.74,'#c2a16b');cube(a*.88,.18,-.29,.09,.42,.02,'#b99c6c')}cube(0,.05,.2,.7,.19,.7,'#79766a');cube(0,.23,.2,.46,.12,.46,'#784b30');for(let i=0;i<4;i++)cube((rng()-.5)*.4,.32,.2+(rng()-.5)*.25,.13,.22+rng()*.2,.13,pick(['#f6a63c','#f4ce65','#ee6d34']));lamp(-1.5,.8)}
function chestModel(x,z,open=false){
 const outside='#956438',rim='#c59259',inside='#795434',floor='#9f7045';
 // Four real walls on a planked floor. Nothing fills the cavity above the floor.
 const thick=.078,side=.47-thick/2,end=.335-thick/2,span=.94-2*thick;
 cube(x,0,z,.94,.086,.67,'#79502f',floor);
 for(const q of [-1,1]){
  cube(x+q*side,.086,z,thick,.414,.67,outside,rim);
  cube(x,.086,z+q*end,span,.414,thick,outside,rim);
  // Non-coplanar, thin inner liners stop below the upper edge of the box.
  cube(x+q*(.47-thick-.004),.088,z,.008,.374,.499,inside);
  cube(x,.088,z+q*(.335-thick-.004),.763,.374,.008,inside);
 }
 for(let i=0;i<4;i++)cube(x+(i-1.5)*.187,.087,z,.178,.009,.485,i%2?'#a57447':'#95673f');
 for(let i=0;i<3;i++){
  cube(x,.08+i*.13,z+.340,.81,.017,.018,'#69452d');
  cube(x-.475,.08+i*.13,z,.018,.018,.61,'#69452d');
  cube(x+.475,.08+i*.13,z,.018,.018,.61,'#69452d');
 }
 for(const q of [-1,1]){
  cube(x+q*.36,.04,z+.350,.065,.44,.031,'#947956');
  cube(x+q*.36,.040,z-.345,.065,.44,.028,'#63513a');
  cube(x+q*.276,.444,z-.351,.104,.058,.055,'#a28151','#bd9a66');
 }
 cube(x,.18,z+.360,.14,.18,.04,'#473c2c');cube(x,.21,z+.388,.075,.10,.023,'#d7b26a');
 const lid=v.length;
 cube(x,.501,z,.99,.139,.72,'#a9733e');
 cube(x,.641,z,.90,.034,.64,'#cb9957');
 // On lifting the lid the inset planks and crossed braces reveal its wooden underside.
 if(open){
  for(let i=0;i<4;i++)cube(x+(i-1.5)*.205,.476,z,.196,.021,.590,i%2?'#94663e':'#895d39');
  for(const q of [-1,1])cube(x+q*.291,.453,z,.071,.019,.599,'#745136');
 }
 for(const q of [-1,1])cube(x+q*.36,.515,z,.07,.165,.731,'#68513b');
 if(open)transformGeometry(lid,0,0,0,0,-1.21,.505,z-.346);
}
/* Keep a clear aisle through the supply camp between the north storage row and the fire. */
const STARTER_CAMP_FIRE_Z=.84;
function campHearth(){
 const z=STARTER_CAMP_FIRE_Z;
 cube(0,.061,z,.62,.055,.62,'#5f6056');
 for(let i=0;i<8;i++){const a=i*Math.PI/4;cube(Math.sin(a)*.276,.09,z+Math.cos(a)*.276,.20,.115+(i%3)*.021,.19,'#777a6c','#96978a')}
 let start=v.length;
 cube(0,0,0,.45,.079,.093,'#674935','#8e6244');transformGeometry(start,0,.155,z,.63);
 start=v.length;
 cube(0,0,0,.45,.092,.094,'#80553b','#98694a');transformGeometry(start,0,.186,z,-.58);
 cube(0,.248,z,.24,.039,.23,'#a44c32','#d27743');
}
function campFlame(now){
 if(R()!=='Overworld'||moveId==='town'||civicCore())return;
 const {x,z}=townLocal(0,STARTER_CAMP_FIRE_Z);
 if(!dynamicVisible(x,z))return;
 yOffset=townHeight();
 const fade=.74+.18*Math.sin(now*9.1)+.08*Math.sin(now*14.3),turn=(townPosition().rotation||0)*Math.PI/2;
 for(let i=0;i<3;i++){
  const a=turn+i*2.4,t=now*(7+i)+i*2.6,xx=x+Math.sin(a)*.096,zz=z+Math.cos(a)*.092;
  const h=(.27+.15*(i===1)+.07*Math.sin(t))*fade,w=.109+(i===1?.045:0);
  artBevel(xx,.277+i*.006,zz,w,h,w,Math.sin(t)*.072,Math.cos(t*.8)*.053,a,i===1?'#f0aa45':'#df7134',i===1?'#ffd177':'#f38a42',.16);
 }
 // Two ember flecks are enough to signal upward flow without a particle system.
 for(let i=0;i<2;i++){
  const u=(now*.93+i*.51)%1,d=.044*(1-u)+.014;
  cube(x+Math.sin(now*2.6+i*2.1)*.14*u,.43+u*.52,z+Math.cos(now*2.1+i*2.1)*.13*u,d,d,d,u<.7?'#f4b557':'#a36842');
 }
 yOffset=0;
}
function campLocal(hasHall){if(hasHall){cube(0,.01,0,2.95,.07,2.95,'#aaa493');chestModel(-1.35,1.35,S.elapsed-(S.chestOpenedAt??-99)<.8);lamp(1.38,1.32);return}cube(0,.01,0,2.8,.07,2.8,'#a99c81');chestModel(-.79,-.67,S.elapsed-(S.chestOpenedAt??-99)<.8);cube(.70,.07,-.7,.66,.49,.62,'#9f7547');for(let k=0;k<3;k++)cube(.70,.12+k*.14,-.38,.63,.025,.03,'#65482e');campHearth();lamp(-1.5,.8)}
function camp(p=townPosition(),hasHall=!!civicCore()){let start=v.length;yOffset=0;campLocal(hasHall);transformGeometry(start,p.x,townHeight(p),p.z,(p.rotation||0)*Math.PI/2);yOffset=0;if(R()==='Overworld'&&(S.townPosition||p.preview)){let top=townHeight(p);for(let c of footprintCells(p.x,p.z,4)){let g=ground(c.x,c.z),l=Math.max(c.x-.5,p.x-2),r=Math.min(c.x+.5,p.x+2),n=Math.max(c.z-.5,p.z-2),f=Math.min(c.z+.5,p.z+2);if(top>g+.005&&r>l&&f>n)cube((l+r)/2,g-.005,(n+f)/2,r-l,top-g+.01,f-n,'#777d74')}cube(p.x,top-.015,p.z,3.97,.075,3.97,'#a9a493')}}
function farmTreeStage(b){let remaining=(b.timberReady??0)-S.elapsed;return remaining<=0?3:remaining<DAY_SECONDS*1.1?2:1}
function constructionTape(b){
 if(ROAD_TYPES.has(b.type)||isBridge(b.type))return; // Path components own their shared perimeter.
 const q=specs[b.type].size/2+.045,x=b.x,z=b.z;
 const gate=q>=1.5?Math.min(.65,q*.36):0;
 const post=(px,pz)=>cube(x+px,.01,z+pz,.067,.67,.067,'#65513b');
 const rail=(lo,hi,side,across)=>{
  const n=Math.max(1,Math.ceil((hi-lo)/.23)),step=(hi-lo)/n;
  for(let i=0;i<n;i++){
   const off=lo+step*(i+.5),col=(i+Number(side>0))%2?'#282824':'#f2c64b';
   cube(x+(across?off:side*q),.49,z+(across?side*q:off),across?step:.038,.12,across?.038:step,col)
  }
 };
 for(const a of [-1,1])for(const c of [-1,1])post(a*q,c*q);
 rail(-q,q,-1,true);rail(-q,q,-1,false);rail(-q,q,1,false);
 if(gate){rail(-q,-gate,1,true);rail(gate,q,1,true);post(-gate,q);post(gate,q)}
 else rail(-q,q,1,true);
}
// The builder already invalidates the static object mesh at twelve work increments.
// Derive assembly directly from that same progress; add no simulation, save fields or animation loop.
const BUILD_ASSEMBLY_STEPS=12;
function constructionStage(b){return clamp(Math.floor(b.progress*BUILD_ASSEMBLY_STEPS),0,BUILD_ASSEMBLY_STEPS)}
function houseFrame(x,z,w,d,h,wall,stage){
 const q=w/2,r=d/2,front=r-.08;
 if(stage<3){
  for(let a of [-1,1])for(let b of [-1,1])cube(x+a*q*.77,.009,z+b*r*.77,.39,.17+stage*.035,.39,'#85877f');
  if(stage>=1){cube(x,.015,z-r*.77,w*.80,.095,.14,'#8e673f');for(let a of [-1,1])cube(x+a*q*.77,.015,z,.14,.095,d*.78,'#8e673f')}
  return;
 }
 cube(x,0,z,w+.18,.33,d+.18,'#85877f');
 const post=stage>=5?h-.30:stage===4?Math.min(h-.30,1.46):.79;
 for(let a of [-1,1])for(let b of [-1,1])cube(x+a*q,.31,z+b*r,.23,post,.23,'#63452e');
 for(let a of [-1,1]){
  cube(x+a*q,.335,z,.19,.15,d-.10,'#875d3b');
  if(stage>=6){cube(x+a*q,h-.25,z,.19,.25,d,'#785032');cube(x,h-.25,z+a*r,w,.25,.19,'#785032')}
 }
 if(stage<5){cube(x,.335,z-r,w-.16,.14,.19,'#875d3b');return}
 const fill=stage===7?Math.min(1.67,h-.62):stage===6?.82:.39;
 const side=(w-.98)/2;
 cube(x,.33,z-r+.10,w-.14,fill,.18,wall);
 for(let a of [-1,1]){
  cube(x+a*(q-.095),.33,z,.20,fill,d-.16,wall);
  cube(x+a*(.49+side/2),.33,z+front,side,fill,.19,wall);
  if(stage>=6)cube(x+a*.54,.34,z+r+.045,.13,Math.min(2.0,h-.32),.16,'#63452e');
 }
 if(stage===7)cube(x,Math.min(2.17,h-.14),z+r+.045,1.18,.14,.17,'#63452e');
}
function houseRoofWork(x,z,w,d,h,style,grand,design,stage){
 const roofW=w+.70,roofD=d+.70,steps=Math.ceil(roofW/.83),rise=style===1?.40:style===3?.22:style===4?.36:style===5?.42:.28;
 const cover=[0,.37,.65,.88][stage-8],front=z+roofD*(cover-.5);
 if(style===3&&!grand){
  for(let u of [-.35,0,.35])if(z+u*roofD>front+.04)cube(x,h,z+u*roofD,w+.31,.16,.16,'#68584b');
  if(cover)cube(x,h,z-(d+.38)*(1-cover)*.5,w+.38,.16,(d+.38)*cover,'#59666b','#768689');
  return;
 }
 const trim=grand?'#80502f':style===1?'#a68246':style===2?'#826744':style===4?'#6b4236':style===5?'#4a4165':'#80502f';
 for(let i=0;i<steps;i++){
  const ww=roofW-i*.83;if(ww<=.10)break;
  const y=h+i*rise,paint=design[3]||pick(roof);
  if(cover){
   const depth=roofD*cover,mid=z-(roofD-depth)/2;
   cube(x,y,mid,ww,rise,depth,paint);
   for(let a of [-1,1])cube(x+a*(ww/2-.12),y+rise,mid,.21,.032,depth,trim);
  }
  for(let u of [-.34,0,.34])if(z+u*roofD>front+.075)cube(x,y,z+u*roofD,ww,rise,.14,'#785335');
 }
 if(cover)cube(x,h+steps*rise,z-roofD*(1-cover)*.5,.25,.13,roofD*cover,trim);
}
function fenceWork(x,z,w,d,gate,stage){
 if(stage<2){
  for(let a of [-1,1])for(let b of [-1,1])cube(x+a*w/2,0,z+b*d/2,.11,.24+stage*.15,.11,'#835833');
  return;
 }
 if(stage>=10){fence(x,z,w,d,gate);return}
 const h=stage<5?.65:.88;
 for(let a of [-1,1])for(let b of [-1,1])cube(x+a*w/2,0,z+b*d/2,.15,h,.15,'#835833');
 if(stage>=3)for(let u=-w/2+1;u<w/2-.2;u+=1){
  cube(x+u,0,z-d/2,.14,h-.055,.14,'#835833');
  if(stage>=7&&(!gate||Math.abs(u)>.75))cube(x+u,0,z+d/2,.14,h-.055,.14,'#835833');
 }
 if(stage>=4)for(let u=-d/2+1;u<d/2-.20;u+=1)for(let a of stage>=6?[-1,1]:[-1])cube(x+a*w/2,0,z+u,.14,h-.055,.14,'#835833');
 for(let y of stage>=6?[.30,.64]:stage>=3?[.30]:[]){
  cube(x,y,z-d/2,w-.15,.09,.085,'#ad7946');
  if(stage>=4)cube(x-w/2,y,z,.085,.09,d-.15,'#ad7946');
  if(stage>=6)cube(x+w/2,y,z,.085,.09,d-.15,'#ad7946');
  if(stage>=8){
   if(gate){let len=(w-.15-1.5)/2;for(let a of [-1,1])cube(x+a*(.75+len/2),y,z+d/2,len,.09,.085,'#ad7946')}
   else cube(x,y,z+d/2,w-.15,.09,.085,'#ad7946');
  }
 }
}
// Furrows also belong under the mature plants. Subdued soil avoids the timber material on the old square beds.
function tilledRows(x,z,w,d,stage,type){
 const aCount=Math.min(Math.ceil((w-.68)/.72),stage),bCount=Math.min(Math.ceil((d-.68)/.72),stage);
 if(aCount<=0||bCount<=0)return;
 const soil=['#655445','#5e4b3d','#695746','#624f41'],len=bCount*.72-.061,mid=z-d/2+.48+(bCount-1)*.36;
 for(let a=0;a<aCount;a++){
  const u=x-w/2+.48+a*.72,i=(a+(type==='melon'?2:0))%soil.length;
  cube(u,.008,mid,.665,.073,len,'#514235',soil[i]);
  cube(u,.081,mid,.30+(a%2)*.018,.033,len-.095,soil[i],soil[(i+2)%soil.length]);
 }
}
function farmWork(b,stage){
 const {x,z,type}=b,s=specs[type].size,pen=type==='pen',orchard=type==='treefarm',w=s-(pen?.4:orchard?.35:.30);
 fenceWork(x,z,w,w,!orchard,stage);
 if(pen){if(stage>=7)cube(x,0,z-s*.3,stage>=10?2:1.15,.12,.7,'#bc9948');return}
 if(orchard){
  if(stage>=2){const depth=(s-.4)*Math.min(1,stage/7);cube(x,.012,z-(s-.4-depth)*.5,s-.4,.07,depth,'#8c7650')}
  if(stage>=6)for(let a of [-1,1])for(let c of stage>=9?[-1,1]:[-1])cube(x+a*1.25,.088,z+c*1.25,.6,.035,.65,'#6d5238');
  return;
 }
 tilledRows(x,z,w,w,Math.max(0,stage-1),type);
}
function roadWork(b,stage){
 const {x,z,type}=b,col=ROAD_GROUND_ART[type],{roads,pending}=roadLookup();
 const neighbor=(dx,dz)=>{const k=(x+dx)+','+(z+dz);const r=roads.get(k)||pending.get(k);return r&&(ROAD_TYPES.has(r.type)||isBridge(r.type))};
 // A resurfacing order sits just above the road already underneath it.
 const y=ground(x,z)+(roads.has(x+','+z)?.052:0),st=stairDirection(b),n=clamp(1+Math.floor((stage-5)/2),0,4);
 yOffset=0;
 if(st){
  const {dx,dz,rise}=st;
  for(let i=0;i<4;i++){
   const p=(i+.5)/4-.5,top=rise*(i+1)/4,across=stage<3?.66:.96;
   cube(x+p*dx,y-.009,z+p*dz,dx?.249:across,top+.020,dz?.249:across,col[0]);
   if(i<n)for(let j=-1;j<=1;j++)cube(x+p*dx+dz*j*.313,y+top+.019,z+p*dz+dx*j*.313,dx?.238:.30,.014,dz?.238:.30,col[1+Math.floor(hash(x+i,z+j,109)*4)]);
  }
  return;
 }
 const left=neighbor(-1,0)?-.5:-.393,right=neighbor(1,0)?.5:.393,back=neighbor(0,-1)?-.5:-.393,front=neighbor(0,1)?.5:.393;
 const w=right-left,d=front-back,cx=x+(left+right)*.5,cz=z+(front+back)*.5;
 const dx=neighbor(-1,0)||neighbor(1,0)?1:0,dz=dx?0:1;
 cube(cx,y+.010,cz,w-(stage<3?.12:0),.024,d-(stage<3?.12:0),stage<3?'#8a704d':col[0]);
 if(stage>=3&&stage<5)cube(cx,y+.034,cz,w*.82,.013,d*.82,type==='road'?'#a3855a':type==='cobble'?'#797e70':'#b7b2a3');
 const side=roads.has((x+dx)+','+(z+dz))&&!roads.has((x-dx)+','+(z-dz))?-1:1,along=dx?w:d,across=dx?d:w;
 const strips=type==='road'?1:type==='quartz'?2:3;
 for(let i=0;i<n;i++)for(let j=0;j<strips;j++){
  const u=side*((i+.5)/4-.5)*along;
  const r=((j+.5)/strips-.5)*across;
  cube(cx+dx*u+dz*r,y+.036,cz+dz*u+dx*r,type==='road'?.16:(dx?along*.25-.013:across/strips-.020),.013,type==='road'?.12:(dz?along*.25-.013:across/strips-.020),col[1+Math.floor(hash(x*4+i,z*3+j,114)*4)]);
 }
}
function bridgeWork(b,stage){
 const {x,z,type}=b,p=bridgeProfile(x,z),dx=p?.dx||0,dz=p?.dz||1,masonry=type!=='bridge';
 const pier=type==='quartzbridge'?'#a9a79b':masonry?'#70776a':'#705339',deck=type==='quartzbridge'?'#d8d4c5':masonry?'#94998d':'#b28a5c';
 const mid=bridgeDeckHeight(x,z),base=ground(x,z);yOffset=0;
 for(let s of [-1,1]){
  const height=Math.max(.09,mid-base-.13);
  cube(x+dz*s*.30,base-.005,z+dx*s*.30,.14,height*(stage<3?.45:1),.14,pier);
  if(stage>=3)cube(x+dz*s*.30,mid-.135,z+dx*s*.30,dx?1:.13,.13,dz?1:.13,pier);
 }
 const n=clamp(Math.floor((stage-3)/2),0,4);
 for(let i=0;i<n;i++){
  const a=(i+.5)/4-.5,xx=x+dx*a,zz=z+dz*a;
  cube(xx,bridgeDeckHeight(xx,zz)-.064,zz,dx?.240:.97,.090,dz?.240:.97,deck);
 }
 if(stage>=10&&p){
  const {tiles}=bridgeProfiles();
  for(let a of [-1,1])if(!isBridge(tiles.get((x+dz*a)+','+(z+dx*a))?.type)){
   cube(x+dz*a*.42,mid+.023,z+dx*a*.42,.12,.33,.12,pier);
  }
 }
}
// The tower stays inside the existing 4 x 4 navigation footprint and 4.8-unit inspection volume.
function grinderLantern(x,y,z,lit=true){
 cube(x,y,z,.245,.042,.245,'#47392c');
 cube(x,y+.040,z,.183,.166,.183,lit?'#ffa744':'#82654a',lit?'#ffe3a3':'#8c6e4e');
 cube(x,y+.206,z,.245,.045,.245,'#655444');
 for(let s of [-1,1])cube(x+s*.092,y+.042,z,.026,.165,.202,'#6e533a');
 if(lit){
  cube(x,y+.079,z,.194,.078,.113,'#ffd16b');
  cube(x,y+.079,z,.113,.078,.194,'#ffd16b');
 }
}
const GRINDER_ENTRY=Object.freeze({half:.567,back:.645,front:1.999,threshold:.504});
const GRINDER_DIRECTIONS=[[0,1],[1,0],[0,-1],[-1,0]];
function grinderEntryPoint(b,u,d){
 const [sx,cz]=GRINDER_DIRECTIONS[(Number(b.rotation)||0)&3];
 return {x:b.x+u*cz+d*sx,z:b.z-u*sx+d*cz};
}
function grinderEntryGround(b,u,d){
 const p=grinderEntryPoint(b,u,d),x=Math.round(p.x),z=Math.round(p.z);
 return inside(x,z)&&!wet(x,z)?ground(x,z):null;
}
function grinderEntryMask(b){
 // The opening reaches the actual footprint edge; even a thin remaining strip would hide the lower steps.
 const {half,back}=GRINDER_ENTRY,a=grinderEntryPoint(b,-half,back),c=grinderEntryPoint(b,half,specs.grinder.size/2);
 return {l:Math.min(a.x,c.x),r:Math.max(a.x,c.x),n:Math.min(a.z,c.z),f:Math.max(a.z,c.z)};
}
function grinderEntrySteps(b,foundation){
 const {half,back,front,threshold}=GRINDER_ENTRY,sides=[-half*.5,half*.5],last=foundation+threshold;
 const groundAt=sides.map(u=>grinderEntryGround(b,u,front-.031)??foundation);
 const legalSlope=sides.map((u,i)=>{
  const from=grinderEntryGround(b,u,front+.058);
  // Retain the land at the foot. A shore or tall neighbouring ledge is not assumed to be a road.
  return from===null?groundAt[i]:Math.max(groundAt[i],Math.min(from,last-.09));
 });
 const first=Math.min(last-.08,Math.min(...legalSlope)+.065);
 const count=clamp(Math.ceil((last-first)/.171)+1,3,8),length=(front-back)/count;
 return Array.from({length:count},(_,i)=>{
  const lo=front-(i+1)*length,hi=front-i*length,top=first+(last-first)*i/(count-1);
  const bed=sides.map(u=>Math.min(grinderEntryGround(b,u,lo+.007)??foundation,grinderEntryGround(b,u,hi-.007)??foundation));
  return {lo,hi,top,bed}
 });
}
function grinderSlab(x,y,z,width,depth,height,paint,cut){
 if(!cut){cube(x,y,z,width,height,depth,paint);return}
 const {half,back}=GRINDER_ENTRY;
 const rear=-depth/2;
 cube(x,y,z+(rear+back)*.5,width,height,back-rear,paint);
 for(let s of [-1,1])cube(x+s*(width/2+half)*.5,y,z+(back+depth/2)*.5,width/2-half,height,depth/2-back,paint);
}
function grinderStairMesh(b){
 const {half}=GRINDER_ENTRY,sill=['#888375','#7e8072','#818476','#8e897b'],stone=['#6e7163','#78776b','#6d7468'];
 // This only cuts the rendered stone plinth, not terrain, collision, or access to the service door.
 for(const [i,{lo,hi,top,bed}] of grinderEntrySteps(b,yOffset).entries()){
  for(let j=0;j<2;j++){
   const u=(j-.5)*half, xx=b.x+u,zz=b.z+(lo+hi)*.5;
   const h=top-bed[j];if(h<.007)continue;
   const shade=stone[(i+j*2)%stone.length],c=sill[(i+j*3)%sill.length],lip=Math.min(.048,h*.5);
   cube(xx,bed[j]-yOffset-.004,zz,half-.005,h+.004-lip,hi-lo,shade);
   cube(xx,top-yOffset-lip,zz,half-.003,lip,hi-lo-.004,c,i%3===1?'#98917f':c);
  }
 }
}
const GRINDER_MASONRY=[
 ['#74776c','#656b60','#78766a','#696f61','#7b7b6d','#656d5f','#6e7367'],
 ['#7a7a6e','#6a7063','#807d6e','#747768','#686f64','#756f60','#777e71'],
 ['#696d62','#606a5c','#737369','#687064','#6c7061','#777568','#60695c']
];
const GRINDER_WEATHER=['#626d52','#6c7553','#68715a','#748061'];
function grinderStonePanel(b,side,half,lo,hi,y,height,rows,course,palette){
 const [sx,cz]=GRINDER_DIRECTIONS[side],tones=GRINDER_MASONRY[palette],
       qx=Math.round(b.x*37),qz=Math.round(b.z*37),pieces=Math.max(1,Math.ceil((hi-lo)/course));
 for(let r=0;r<rows;r++){
  const rise=height/rows,base=y+r*rise,lower=base+.012,upper=base+rise-.013;
  let left=lo;
  for(let i=0;i<pieces;i++){
   const random=hash(qx+side*27+i*19,qz+r*37+(Math.round(y*31)),133+palette);
   const offset=pieces>1?(r%2?.16:-.11)+(random-.5)*.18:0;
   const right=i+1===pieces?hi:lo+(hi-lo)*(i+1+offset)/pieces;
   const l=left+.011,h=right-.012;left=right;
   if(h-l<.055)continue;
   const grain=hash(qx+i*9,qz+side*63+r*23,159+Math.round(y*27)),rock=random>.80?GRINDER_WEATHER[(side+i+r)%4]:tones[Math.floor(grain*tones.length)];
   const depth=half+.012+(random>.67?.010:.003);
   // Add a few clipped corners among broad faces; recesses are the underlying stone, not more boxes or a new pass.
   const chip=random<.21?Math.min(.059,(h-l)*.16):0;
   const points=chip?[[l+chip,lower],[h,lower],[h,upper-chip*.64],[h-chip,upper],[l,upper],[l,lower+chip*.67]]:[[l,lower],[h,lower],[h,upper],[l,upper]];
   const tint=color(rock);
   for(let j=1;j<points.length-1;j++)for(const k of [0,j,j+1]){
    const [u,Y]=points[k];
    v.push(b.x+u*cz+depth*sx,Y+yOffset,b.z-u*sx+depth*cz,sx,0,cz,...tint);
   }
  }
 }
}
function grinderModel(b,stage=BUILD_ASSEMBLY_STEPS){
 const {x,z}=b,foot='#666c62',brick='#565e54',edge='#868478',dark='#2d372f';
 const completeTower=stage===BUILD_ASSEMBLY_STEPS;
 if(stage<2){
  for(let s of [-1,1])for(let t of [-1,1])cube(x+s*1.64,.005,z+t*1.64,.47,.165,.47,edge);
  cube(x,.006,z,1.29,.175,1.29,foot);
  if(stage)for(let s of [-1,1])cube(x+s*1.61,.006,z,.25,.10,2.72,brick);
  return;
 }

 // Recessed collection yard, with masonry around three sides and a real gap at the front steps.
 grinderSlab(x,0,z,3.88,3.88,.17,foot,stage>=3);
 grinderSlab(x,.170,z,3.34,3.33,.043,'#777b6c',stage>=3);
 const rim=stage<4?.25:.46;
 for(let s of [-1,1]){
  cube(x+s*1.78,.17,z,.28,rim,3.58,brick);
  cube(x+s*1.252,.17,z+1.78,1.334,rim,.28,brick);
  if(stage>=4){
   cube(x+s*1.78,.17+rim,z,.31,.093,3.64,edge);
   cube(x+s*1.252,.17+rim,z+1.78,1.364,.093,.31,'#8e897a');
   for(let t of [-1,1])cube(x+s*1.78,.17+rim,z+t*1.78,.337,.115,.337,'#898778');
  }
 }
 cube(x,.17,z-1.78,3.29,rim,.28,brick);
 if(stage>=4)cube(x,.17+rim,z-1.78,3.28,.093,.31,edge);
 if(stage>=3)grinderStairMesh(b);
 if(stage>=4){
  for(let f=1;f<4;f++)grinderStonePanel(b,f,1.92,-1.71,1.71,.185,.420,2,.63,1);
  for(let a of [-1,1])grinderStonePanel(b,0,1.92,a<0?-1.89:.59,a<0?-.59:1.89,.185,.420,2,.55,1);
 }
 if(stage<3)return;

 // A single central masonry chute carries the hopper, with a small service door at ground level.
 cube(x,.204,z,1.68,.145,1.68,edge);
 cube(x,.348,z,1.42,.160,1.42,'#747b6e');
 const shaft=stage===3?.52:stage===4?1.11:stage===5?1.72:2.14;
 cube(x,.508,z,1.18,shaft,1.18,'#525b50');
 // Keep a deliberate darker mortar line, and don't paint over the service door or the shaft slots.
 for(let f of [1,2,3])grinderStonePanel(b,f,.59,-.581,.581,.524,shaft-.035,Math.ceil(shaft/.29),.49,2);
 for(let a of [-1,1])grinderStonePanel(b,0,.59,a<0?-.584:.371,a<0?-.371:.584,.524,Math.min(1.038,shaft-.035),Math.ceil(Math.min(1.038,shaft-.035)/.29),.4,2);
 if(shaft>1.08)grinderStonePanel(b,0,.59,-.584,.584,1.565,shaft-1.08,Math.ceil((shaft-1.08)/.29),.48,2);
 if(stage>=4){
  cube(x,.482,z+.598,.57,.99,.058,'#30342c');
  cube(x,.523,z+.630,.423,.755,.030,'#ad9369');
  for(let s of [-1,1])cube(x+s*.285,.49,z+.618,.096,.91,.107,edge);
  cube(x,1.395,z+.623,.71,.12,.122,'#8c8b7d');
  for(let s of [-1,1])cube(x+s*.081,.931,z+.650,.039,.176,.014,'#4e5546');
  cube(x+.133,.769,z+.654,.044,.041,.016,'#d3a35e');
 }
 if(stage>=5){
  for(let s of [-1,1]){
   cube(x+s*.601,1.28,z,.029,.52,.19,dark);
   cube(x+s*.623,1.25,z,.052,.052,.245,'#81867a');
  }
 }
 if(stage<6)return;

 // Stepped bracket courses broaden into one overhanging chamber, not four posts or a cage.
 const steps=[1.52,1.94,2.39,2.84,3.31],c=[brick,'#747c70','#697368','#747c70',brick];
 for(let i=0;i<(stage===6?3:5);i++)cube(x,2.125+i*.185,z,steps[i],.184,steps[i],c[i]);
 if(stage<7)return;
 cube(x,3.05,z,3.76,.195,3.76,'#676f61');
 if(stage>=8)for(let f=0;f<4;f++)grinderStonePanel(b,f,1.88,-1.861,1.861,3.072,.153,1,.66,1);
 if(stage<8)return;
 cube(x,3.245,z,3.27,.30,3.27,dark);
 for(let s of [-1,1]){
  for(let t of [-1,1])cube(x+s*1.69,3.245,z+t*1.69,.297,.319,.297,brick);
  cube(x+s*1.70,3.245,z,.17,.319,.26,brick);
  cube(x,3.245,z+s*1.70,.26,.319,.17,brick);
 }
 if(stage<9)return;
 const wall=stage===9?.47:.75;
 for(let s of [-1,1]){
  cube(x,3.548,z+s*1.733,3.68,wall,.214,'#505950');
  cube(x+s*1.733,3.548,z,.214,wall,3.253,'#505950');
 }
 for(let f=0;f<4;f++)grinderStonePanel(b,f,1.84,-1.828,1.828,3.564,wall-.029,stage>=10?3:2,.61,0);
 if(stage<10)return;

 const cover=stage===10?.55:stage===11?.84:1,depth=3.98*cover;
 cube(x,4.292,z-(3.98-depth)/2,3.98,.188,depth,'#747b6d','#858577');
 if(stage>=11){
  cube(x,4.48,z-1.884,3.97,.136,.198,'#626c60');
  for(let s of [-1,1])cube(x+s*1.884,4.48,z-(3.98-depth)/2,.197,.136,depth-.08,'#687267');
 }
 if(!completeTower)return;
 cube(x,4.48,z+1.884,3.97,.136,.198,'#626c60');
 for(let f=0;f<4;f++)grinderStonePanel(b,f,1.974,-1.88,1.88,4.312,.143,1,.685,1);
 for(let s of [-1,1])for(let t of [-1,1]){
  cube(x+s*1.798,4.615,z+t*1.798,.376,.119,.376,'#858477');
  grinderLantern(x+s*1.852,4.020,z+t*1.852);
 }
 for(let s of [-1,1])grinderLantern(x+s*1.30,2.859,z+1.25,false);
 for(let s of [-1,1])grinderLantern(x+s*1.871,.328,z+1.871);
 // Like the old indicator, this is fed only by the existing redstone circuit.
 cube(x+.476,.527,z+.681,.198,.219,.120,'#4c4b3f');
 cube(x+.476,.600,z+.748,.112,.085,.020,isPowered(b)?'#ffb74b':'#695b47');
}
function ironFarmModel(b,stage=BUILD_ASSEMBLY_STEPS){
 const {x,z}=b,live=stage===12&&isPowered(b)&&!b.fire;
 cube(x,0,z,3.8,.24,3.7,'#575c65');
 if(stage<3)return;
 cube(x-.64,.24,z-.35,1.6,stage<6?.52:1.53,1.72,'#737771');
 if(stage>=6){
  cube(x-.64,1.77,z-.35,1.78,.16,1.84,'#404650');
  cube(x-.7,1.92,z-.62,.56,.87,.56,'#333a43');cube(x-.7,2.79,z-.62,.69,.12,.68,'#646971');
  cube(x-.64,.43,z+.526,.82,.59,.1,'#42414a');cube(x-.64,.5,z+.585,.64,.34,.065,live?'#dd8544':'#61493e');
 }
 if(stage>=4){
  cube(x+.89,.24,z-.56,.89,.87,.96,'#626972');cube(x+.89,1.11,z-.56,1.04,.15,1.12,'#424a52');
 }
 if(stage>=8){
  cube(x+.89,.39,z+.55,1.23,.23,1.1,'#423d35');cube(x+.89,.61,z+.55,.92,.045,.8,live?'#719ead':'#516e76');
  for(let i=0;i<3;i++)cube(x+.57+i*.28,.25,z+1.39,.19,.2,.39,'#a5adb3');
 }
 if(stage===12)cube(x+1.26,.93,z-.05,.17,.15,.12,live?'#6bef95':'#92665a');
}
function structureWork(b,stage){
 const {x,z,type}=b,s=specs[type].size,q=s/2;
 if(advancedModel(b,stage))return;
 if(type==='civic'||type==='outpost'){
  if(type==='civic')house(x,z,2.08,1.55,2.3+levelOf(b)*.66,'hall',0,stage);
  else house(x,z,2.55,2.55,3.1,'hall',0,stage);
  return;
 }
 if(type==='castle'||type==='palace'){
  cube(x,0,z,s-.20,.35,s-.20,'#8c9690');
  const royal=type==='palace',top=royal?5.95:4.95,corner=q-.75;
  const rise=[.3,.9,1.65,2.9,top-.35][Math.min(4,Math.floor(stage*.42))];
  for(let a of [-1,1])for(let c of [-1,1]){
   cube(x+a*corner,.35,z+c*corner,1.15,rise,1.15,'#a6ada4');
   if(stage>=10)cube(x+a*corner,top,z+c*corner,1.4,.25,1.4,'#727d76');
  }
  if(stage>=4)cube(x,.35,z,royal?4.8:3.9,Math.min(royal?4.80:3.90,rise),3.8,'#c0b9a4');
  if(stage>=7)cube(x,.36,z+1.92,1.2,2.1,.12,'#654b3d');
  if(stage>=10)cube(x,royal?5.15:4.25,z,4.55,.32,3.0,royal?'#b49a58':'#737f76');
  return;
 }
 if(type==='mine'){
  const h=stage>=8?2.35:stage>=5?1.44:stage>=3?.75:.24;
  for(let a of [-1,1]){
   cube(x+a*1.44,0,z,.94,h,3.72,a>0?'#8c8f83':'#7d8179');
   if(stage>=6)cube(x+a*1.04,0,z+1.68,.24,Math.min(2.22,h+.24),.26,levelOf(b)>=3?'#697773':'#805839');
  }
  if(stage>=2)cube(x,.008,z+.52,1.94,.047,2.45,'#514a3c');
  if(stage>=7)cube(x,0,z-1.53,2.0,h,.72,'#747d74');
  if(stage>=8){cube(x,2.0,z+1.68,2.30,.28,.32,levelOf(b)>=3?'#8d9b92':'#96693d');cube(x,2.28,z-1.04,2.0,.38,2.35,'#91988b')}
  if(stage>=10)cube(x,0,z-.77,1.94,2.02,.08,'#171e1b');
  return;
 }
 if(type==='nether'||type==='end'){
  const c=type==='nether'?'#41304f':'#536350',h=stage>=9?3.6:stage>=7?2.59:stage>=5?1.77:stage>=3?.80:.43;
  cube(x,0,z,3,.45,.60,c);
  if(h>.45)for(let a of [-1,1])cube(x+a*1.3,.45,z,.50,h-.45,.60,c);
  if(stage>=10)cube(x,3.35,z,stage===10?2.3:3,.45,.60,c);
  return;
 }
 if(type==='tower'||type==='ballista'){
  const h=stage>=9?3.8:stage>=7?3.2:stage>=5?2.0:stage>=3?1.10:.4;
  for(let a of [-1,1])for(let c of [-1,1])cube(x+a*.85,0,z+c*.85,.28,h,.28,'#765031');
  if(stage>=5)cube(x,1.60,z,2.1,.22,2.1,'#a77b49');
  if(stage>=8)cube(x,3.10,z,2.1,.22,2.1,'#a77b49');
  if(stage>=10)cube(x,3.65,z,2.4,.22,2.4,'#958e7c');
  if(stage>=11&&type==='ballista')cube(x,3.90,z,.4,.32,1.9,'#774a30');
  return;
 }
 if(type==='wall'||type==='gate'){
  const h=stage>=10?1.85:stage>=8?1.45:stage>=6?1.03:stage>=4?.70:stage>=2?.38:.16;
  if(type==='wall'){
   cube(x,0,z,1,h,1,'#81877c');
   for(let y of [.35,.80,1.25,1.70])if(y+.045<h)cube(x,y,z,1.02,.045,1.02,'#a6aa9b');
  }else{
   for(let a of [-1,1])cube(x+a*.85,0,z,.55,h*(2.65/1.85),.70,'#888b7e');
   if(stage>=10)cube(x,2.4,z,2.1,.38,.75,'#8c8e80');
   if(stage>=11)for(let a of [-1,1])cube(x+a*.57,0,z-.52,.13,1.12,1.05,'#80542d');
  }
  return;
 }
 if(type==='well'||type==='fountain'){
  const h=stage>=7?.59:stage>=4?.39:.22;
  if(type==='well'){
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(a||b)cube(x+a*.54,.03,z+b*.54,.55,h,.55,'#8c8f83');
   if(stage>=8)for(let a of [-1,1])for(let b of [-1,1])cube(x+a*.8,.55,z+b*.8,.15,1.5,.15,'#8c5a37');
   if(stage>=10)cube(x,2,z,2.30,.20,stage===10?1.15:2.1,'#a66a3c');
  }else{
   cube(x,.02,z,2.75,.22,2.75,'#a5aaa2');
   if(stage>=3)for(let a of [-1,1]){
    cube(x+a*1.22,.24,z,.25,h*.76,2.70,'#87948f');
    if(stage>=5)cube(x,.24,z+a*1.22,2.20,h*.76,.25,'#87948f');
   }
   if(stage>=9)cube(x,.43,z,.48,.88,.48,'#b8bcb0');
  }
  return;
 }
 if(type==='park'||type==='flowerbed'){
  if(type==='flowerbed'){cube(x,0,z,.97,.15,.97,'#886443');if(stage>=4)cube(x,.15,z,.79,.035,.79,'#594a37');return}
  cube(x,.01,z,4.86,.07,4.86,'#688d47');
  if(stage>=3)cube(x,.08,z,1.04,.045,Math.min(4.64,stage*.56),'#a58c62');
  if(stage>=6)for(let a of [-1,1])cube(x+a*1.90,.08,z,.18,.17,4.75,'#a3a499');
  if(stage>=9)for(let a of [-1,1])cube(x,.08,z+a*2.36,4.75,.17,.18,'#a3a499');
  return;
 }
 if(type==='harbor'||type==='fishdock'){
  for(let a of [-1,1])for(let c of [-1,1])cube(x+a*.39,-.25,z+c*.39,.12,stage<3?.32:.5,.12,'#755331');
  if(stage>=3)for(let i=0;i<Math.min(4,1+Math.floor((stage-3)/2));i++)cube(x,.04,z-.367+i*.245,.98,.15,.235,'#a77b49');
  if(stage>=9&&type==='harbor')cube(x,.20,z,.15,1.60,.15,'#795331');
  return;
 }
 if(type==='bench'||type==='sign'){
  if(type==='sign'){
   cube(x,0,z,.13,stage<4?.39:1.48,.13,'#795332');
   if(stage>=8)cube(x,1.03,z,.92,.45,.12,'#b3844d');
  }else{
   for(let a of [-1,1])cube(x+a*.32,.03,z,.10,.39,.32,'#64665c');
   if(stage>=4)for(let i=0;i<Math.min(3,1+Math.floor((stage-4)/2));i++)cube(x,.40,z+(i-1)*.13,.91,.085,.12,'#a47a4b');
   if(stage>=9)for(let a of [-1,1])cube(x+a*.36,.39,z-.18,.09,.39,.09,'#795335');
  }
  return;
 }
 if(type==='lamp'||type==='redlamp'||type==='lever'||type==='redwire'){
  if(type==='redwire'){
   cube(x,.016,z,.30,.018,.30,'#676257');
   if(stage>=4)cube(x,.035,z,.24,.035,.24,'#722e29');
   if(stage>=9)cube(x,.021,z,.55,.009,.10,'#676257');
   return;
  }
  if(type==='lever'){
   cube(x,.02,z,.64,.15,.64,'#83847c');
   if(stage>=6)cube(x,.17,z,.13,.40,.13,'#ac8254');
   return;
  }
  cube(x,0,z,.35,.28,.35,'#8c9188');
  if(stage>=3)cube(x,.28,z,.14,stage>=7?1.63:.74,.14,'#765337');
  if(stage>=9)cube(x,1.90,z,.35,.42,.35,'#706a54');
  return;
 }
 // Future or hidden build types still have quiet site footings, without fabricating a complete building.
 for(let a of [-1,1])for(let c of [-1,1])cube(x+a*q*.70,.009,z+c*q*.70,Math.min(.4,s*.18),.12+stage*.012,Math.min(.4,s*.18),'#8e8673');
}
function advancedBuildingWork(b,stage,c){
 const {x,z,type}=b,s=specs[type].size;
 cube(x,0,z,s-.15,.18,s-.15,'#85877e');
 if(stage<3)return;
 const h=stage>=8?1.8:stage>=5?1.22:.50;
 if(stage>=6)cube(x,.18,z,s-.4,h,s-.4,c);
 else for(let a of [-1,1])for(let d of [-1,1])cube(x+a*(s/2-.27),.18,z+d*(s/2-.27),.16,h,.16,'#75543a');
 if(stage>=8){
  for(let a of [-1,1]){
   cube(x+a*(s/2-.28),.18,z+s/2-.19,.14,1.8,.15,'#75543a');
   cube(x+a*.65,.9,z+s/2-.18,.43,.5,.06,'#547b89');
  }
  cube(x,.18,z+s/2-.17,.6,1.1,.10,'#79553a');
  const cover=Math.min(.89,(stage-7)*.24);
  for(let i=0;i<5;i++){
   const d=s+.1-i*.22;
   cube(x,1.98+i*.16,z-d*(1-cover)*.5,s+.1-i*.35,.18,d*cover,'#97744d');
  }
  if(type==='windmill'&&stage>=10)cube(x,2.2,z,1,2.1,1,'#c7b99b');
 }
}
// One anchored display in the left alcove, not an NPC or a new furnishing slot.
function barracksArmourDisplay(box,level){
 const x=-1.31,z=1.00,wood='#795a40',leather='#58453b';
 const steel=['#728b9b','#678296','#7594a3'][level-1],
       rim=['#9db7c3','#91afc0','#a2bec8'][level-1],
       cloth=['#785949','#60634f','#774d49'][level-1],brass='#bb9865';
 const piece=(dx,y,dz,w,h,d,col)=>box(x+dx,y,z+dz,w,h,d,col);
 // A stepped stone weight, mortised socket and an exposed oak upright.
 piece(0,.163,0,.63,.082,.58,'#606862');
 piece(0,.243,0,.53,.070,.48,'#858d80');
 piece(0,.311,-.022,.235,.088,.205,leather);
 piece(0,.393,-.037,.135,1.104,.145,wood);
 // Gambeson, overlapping breast plates and the belt that holds them in place.
 piece(0,.643,.009,.352,.267,.259,cloth);
 piece(0,.857,.003,.427,.412,.302,cloth);
 piece(0,.915,.118,.427,.322,.159,steel);
 piece(0,1.114,.148,.355,.121,.126,rim);
 piece(0,.858,.131,.385,.087,.145,steel);
 piece(0,.800,.140,.425,.083,.146,leather);
 piece(0,.818,.215,.099,.049,.041,brass);
 for(const side of [-1,1]){
  piece(side*.233,1.006,-.010,.159,.184,.249,steel);
  piece(side*.242,1.152,.010,.181,.121,.289,rim);
 }
 // Low helmets have a broad open brim. Upgraded guard kit has a closed visor
 // and more pale edging; there are no face features on the wooden head block.
 piece(0,1.292,-.026,.165,.175,.169,wood);
 piece(0,1.426,-.026,.334,.233,.304,steel);
 piece(0,1.644,-.035,.281,.102,.258,rim);
 if(level===1){
  piece(0,1.505,.006,.403,.064,.387,rim);
  for(const side of [-1,1])piece(side*.140,1.388,.087,.069,.145,.149,steel);
 }else{
  piece(0,1.401,.119,.321,.211,.155,steel);
  piece(0,1.529,.202,.253,.037,.023,'#27363c');
  piece(0,1.595,.174,.330,.046,.080,level===3?brass:rim);
 }
 // A shallow eave fixed to the stone wall. The front of the display stays
 // visible from the yard, and the centre of the gate stays open.
 box(x,1.879,.599,.892,.117,.509,'#6b6253');
 box(x,1.899,.858,.904,.086,.076,'#927359');
 for(const side of [-1,1])box(x+side*.332,1.750,.405,.105,.143,.141,'#70503a');
}
// The clear middle of the +Z forecourt shares the existing entrance axis.
function barracksModel(b,stage=12){
 const {x,z}=b,lv=levelOf(b),stone='#777f79',cap='#a3a69a',timber='#70503a',iron='#465750',trim='#997651';
 const box=(a,y,c,w,h,d,col)=>cube(x+a,y,z+c,w,h,d,col);
 box(0,.026,-.41,4.58,.14,3.80,'#84847b');
 box(0,.05,1.84,4.59,.10,1.22,'#928577');
 box(0,.125,1.59,1.62,.035,1.72,'#ada38d');
 if(stage<3)return;
 const wall=stage<5?.74:stage<7?1.45:2.05,head=stage<7?.85:1.37;
 box(0,.165,-2.13,4.41,wall,.32,stone);
 for(const q of [-1,1]){
  box(q*2.10,.165,-.96,.38,wall,2.23,stone);
  box(q*1.47,.165,.18,1.39,wall,.42,stone);
  box(q*.80,.17,.434,.16,wall,.18,timber);
  box(q*2.12,.16,1.58,.32,head,1.33,stone);
  box(q*2.12,.16+head,1.57,.45,.125,1.35,cap);
 }
 if(stage<5)return;
 for(const q of [-1,1]){
  box(q*1.41,1.13,.407,.32,.48,.05,iron);
  box(q*1.41,1.59,.448,.48,.084,.123,cap);
 }
 if(stage<7)return;
 box(0,1.72,.143,1.62,.47,.52,timber);
 // Set the back plate deep in the stone portal; it must not look like a painted door.
 box(0,.166,-1.95,1.27,1.65,.065,'#3c4037');
 for(const q of [-1,1]){
  box(q*.84,.166,.47,.20,1.77,.24,timber);
  box(q*1.88,.16,2.10,.57,1.55+(lv-1)*.14,.58,stone);
  box(q*1.88,1.71+(lv-1)*.14,2.10,.64,.14,.63,cap);
 }
 if(stage<9)return;
 for(let i=0;i<(stage>=11?5:3);i++)box(0,2.19+i*.159,-1.00,4.63-i*.63,.171,2.68,lv===1?'#635d50':'#595e56');
 for(const q of [-1,1]){
  box(q*1.98,2.17,-.98,.13,.11,2.81,timber);
  box(q*1.92,.19,1.12,.59,.60,.59,trim);
  box(q*1.93,.50,1.43,.55,.065,.038,timber);
 }
 if(stage<11)return;
 // Shield standard and armour display sit out of the walk-through.
 box(1.32,1.26,.513,.20,1.72,.098,timber);
 box(1.32,1.96,.585,.61,.72,.077,'#80443c');
 box(1.32,1.84,.588,.39,.17,.076,'#80443c');
 box(1.32,2.41,.64,.33,.16,.029,'#d4b576');
 box(1.32,2.15,.64,.13,.31,.030,'#d4b576');
 barracksArmourDisplay(box,lv);
 if(lv>=2){
  box(-1.45,.16,1.93,.70,.22,.38,stone);
  for(let i=0;i<3;i++)box(-1.69+i*.21,.37,1.92,.045,.84+i*.07,.076,iron);
 }
 if(lv>=3){
  for(const q of [-1,1])for(const d of [-1,1])box(q*1.88+d*.175,2.13,2.10,.17,.22,.55,cap);
  box(0,2.98,-1.31,.09,.68,.09,timber);
  box(.23,3.34,-1.31,.42,.27,.055,'#80443c');
 }
}
function constructionModel(b){
 const stage=constructionStage(b),{x,z,type}=b,s=specs[type].size;
 if(ROAD_TYPES.has(type)){roadWork(b,stage);return}
 if(isBridge(type)){bridgeWork(b,stage);return}
 if(type==='grinder'){grinderModel(b,stage);return}
 if(type==='ironfarm'){ironFarmModel(b,stage);return}
 if(type==='barracks'){barracksModel(b,stage);return}
 if(['farm','melon','pen','treefarm'].includes(type)){farmWork(b,stage);return}
 if(['house','hall','storage','lumber','forge','market'].includes(type)){
  house(x,z,s-.3,s-.3,(type==='hall'?3.9:2.7)+(levelOf(b)-1)*.65,type==='hall'?'hall':'house',type==='house'?b.style:0,stage);return
 }
 // More special-purpose footprints below use the same progress and keep their normal final state.
 structureWork(b,stage);
}
function modelStoneFooting(l,r,n,f,bottom,top){
 if(r-l<=PLACE_EPS||f-n<=PLACE_EPS)return;
 const height=top-bottom;
 for(let row=0;row<Math.ceil(height/.25);row++){
  const y=bottom+row*.25,th=Math.min(.25,top-y);
  cube((l+r)*.5,y-.005,(n+f)*.5,r-l,th+.006,f-n,row%2?'#81867c':'#777d74');
 }
}
function drawBuildingFooting(b,sz,gy){
 if(isBridge(b.type))return;
 const q=sz/2,cut=b.type==='grinder'&&b.hp>0&&constructionStage(b)>=3?grinderEntryMask(b):null;
 for(const p of footprintCells(b.x,b.z,sz)){
  const g=ground(p.x,p.z);if(g>=gy-.01)continue;
  const l=Math.max(p.x-.5,b.x-q),r=Math.min(p.x+.5,b.x+q),n=Math.max(p.z-.5,b.z-q),f=Math.min(p.z+.5,b.z+q);
  if(!cut||r<=cut.l||l>=cut.r||f<=cut.n||n>=cut.f){modelStoneFooting(l,r,n,f,g,gy);continue}
  const u=Math.max(l,cut.l),w=Math.min(r,cut.r);
  modelStoneFooting(l,u,n,f,g,gy);modelStoneFooting(w,r,n,f,g,gy);
  modelStoneFooting(u,w,n,Math.max(n,cut.n),g,gy);
  modelStoneFooting(u,w,Math.min(f,cut.f),f,g,gy);
 }
}
function modelBuilding(b){let sz=specs[b.type].size,gy=foundationHeight(b.x,b.z,sz);yOffset=0;drawBuildingFooting(b,sz,gy);let start=v.length;modelBuildingRaw(b);let turn=(b.rotation||0)*Math.PI/2;if(turn&&!(b.progress<1&&(ROAD_TYPES.has(b.type)||isBridge(b.type)))){let c=Math.cos(turn),s=Math.sin(turn);for(let i=start;i<v.length;i+=9){let x=v[i]-b.x,z=v[i+2]-b.z,nx=v[i+3],nz=v[i+5];v[i]=b.x+x*c+z*s;v[i+2]=b.z-x*s+z*c;v[i+3]=nx*c+nz*s;v[i+5]=-nx*s+nz*c}}}
function electrical(b){return ['redwire','lever','redlamp','grinder','ironfarm'].includes(b.type)}
let circuitCache;
function circuitPower(){let parts=buildings().filter(b=>electrical(b)&&complete(b)),sig=parts.map(b=>[b.id,b.x,b.z,b.type,!!b.on].join(',')).join('|');if(circuitCache?.state===S&&circuitCache.realm===R()&&circuitCache.sig===sig)return circuitCache.ids;let ids=new Set(),best=new Map(),sources=new Map(),q=parts.filter(b=>b.type==='lever'&&b.on).map(b=>[b,15,b.id]);while(q.length){let [b,n,source]=q.shift();if((best.get(b.id)??-1)>=n)continue;best.set(b.id,n);sources.set(b.id,source);ids.add(b.id);if(n<=0||!['lever','redwire'].includes(b.type))continue;for(let c of parts){if(c===b||c.type==='lever')continue;let dx=Math.abs(c.x-b.x),dz=Math.abs(c.z-b.z),e=(specs[c.type].size+specs[b.type].size)/2;if(dx<=e+.51&&dz<e-.01||dz<=e+.51&&dx<e-.01)q.push([c,n-1,source])}}circuitCache={state:S,realm:R(),sig,ids,best,sources};return ids}
function isPowered(b){return circuitPower().has(b.id)}
function redstoneWorkshopUnlocked(){return !techLocked('lever')}
function redstoneJournalLink(){return redstoneWorkshopUnlocked()||S.progression?.journal?.wiredLamp?'<div class="upgrade-box"><b>Optional workshop</b><p>Switch on a wired lamp, then put redstone to work.</p><button onclick="openRedstoneWorkshop()">Redstone workshop</button></div>':''}
function redstoneSignalInfo(b){
 let powered=isPowered(b), signal=circuitCache.best.get(b.id),source=circuitCache.sources.get(b.id);
 let readout=powered?(signal>0?'Powered · signal '+signal+'/15':'Powered · end of the line'):'Unpowered';
 let locate=powered&&source!==b.id?'<button onclick="focusRedstoneSource('+b.id+')">Find powering lever</button>':'';
 return '<div class="upgrade-box"><b>'+readout+'</b>'+locate+' <button onclick="openRedstoneWorkshop()">Redstone workshop</button></div>'
}
window.focusRedstoneSource=id=>{
 circuitPower();
 let source=buildings().find(x=>x.id===circuitCache.sources.get(id)&&x.type==='lever'&&complete(x));
 if(!source)return toast('No active lever powers this device.');
 closeModal();returnToTownForQuest();resetTools();stopFollowing();target=[source.x,ground(source.x,source.z),source.z];distance=14;selectBuilding(source.id)
};
window.openRedstoneWorkshop=()=>{
 let j=S.progression?.journal||{}, unlocked=redstoneWorkshopUnlocked();
 let steps=[
 ['Light a wired lamp',j.wiredLamp,'Place a Lever, Redstone wire and Redstone lamp edge-to-edge in a line. Select the lever and switch it on. A lamp needs to light through at least one wire.'],
 ['Make the circuit work for you',j.poweredWorkshop,'Power a Mob grinder or Iron farm and let it finish one cycle. The grinder needs a Town Hall, a blacksmith and eight adults; an Iron farm needs Engineering research and a finished Smelter.']
 ];
 let reward=j.redstoneWorkshopReward?'<p class="good">✓ Workshop supply reward collected</p>':j.wiredLamp&&j.poweredWorkshop?'<button class="gold" onclick="claimRedstoneWorkshop()">Collect 4 redstone</button>':'<p class="muted">Complete both steps to earn 4 redstone once.</p>';
 let rows=steps.map(([title,done,tip])=>'<div class="upgrade-box"><b>'+(done?'✓ ':'○ ')+title+'</b><p>'+tip+'</p></div>').join('');
 modal('<div class="eyebrow">Optional · powered buildings</div><h1>Redstone workshop</h1>'+(!unlocked?'<p>'+escapeText(techLocked('lever'))+'</p>':'')+rows+reward+(unlocked?'<button onclick="openRedstonePlans()">Open Redstone plans</button>':'')+' <button onclick="openObjectives()">Quest journal</button>')
};
window.openRedstonePlans=()=>{
 if(!redstoneWorkshopUnlocked())return;
 closeModal();returnToTownForQuest();window.changeTab('Redstone');window.gameHUD?.open('build')
};
window.claimRedstoneWorkshop=()=>{
 let j=S.progression?.journal;
 if(!j?.wiredLamp||!j.poweredWorkshop||j.redstoneWorkshopReward)return false;
 if(storageIntakeFree('redstone')<4)return toast('Make room for 4 redstone in shared storage.');
 j.redstoneWorkshopReward=true;add('redstone',4);saveGame(true);renderUI();window.openRedstoneWorkshop();return true
};
function markWorkshop(key){let j=S.progression.journal??={};if(j[key])return;j[key]=true;uiDirty=true;saveGame(true)}
window.toggleLever=id=>{
 let b=buildings().find(b=>b.id===id&&b.type==='lever'&&complete(b));if(!b)return;
 let check=!b.on&&!S.progression?.journal?.wiredLamp&&redstoneWorkshopUnlocked(), before=check?circuitPower():null;
 b.on=!b.on;objectsDirty=true;
 if(check){
  let after=circuitPower();
  if(buildings().some(l=>l.type==='redlamp'&&complete(l)&&!before.has(l.id)&&after.has(l.id)&&circuitCache.sources.get(l.id)===b.id&&circuitCache.best.get(l.id)<=13))markWorkshop('wiredLamp')
 }
 saveGame(true);renderUI()
};
const IRON_FARM_SECONDS=36, IRON_FARM_INPUT={ore:3,wood:2}, IRON_FARM_OUTPUT=2, IRON_FARM_TARGET=24;
function ironFarmBlock(b,powered){
 if(!powered)return 'Connect a powered redstone line or lever.';
 if(b.fire>0)return 'Repair the fire damage to resume production.';
 if((S.r.iron||0)+IRON_FARM_OUTPUT>IRON_FARM_TARGET)return 'Iron target met · keeps up to '+IRON_FARM_TARGET+' in shared storage.';
 if((S.r.ore||0)<9||(S.r.wood||0)<12)return 'Waiting for ore and wood · keeps 6 ore and 10 wood for other jobs.';
 if(!storageFits({iron:IRON_FARM_OUTPUT},IRON_FARM_INPUT))return 'Not enough room for iron in storage.';
 return ''
}
function ironFarmStatus(b){
 let block=ironFarmBlock(b,isPowered(b)), progress=Math.floor(Math.min(1,(b.ironFarmTime||0)/IRON_FARM_SECONDS)*100);
 return '<div class="upgrade-box"><b>Automatic smelting</b><p class="muted">'+(block||'Smelting · '+progress+'%')+'</p><div class="meter"><i style="width:'+progress+'%"></i></div><p>3 ore + 2 wood → 2 iron · no worker required.</p></div>'
}
function tickGrinders(dt){
 let plants=buildings().filter(b=>['grinder','ironfarm'].includes(b.type)&&complete(b));
 if(!plants.length)return;
 let power=circuitPower();
 for(let b of plants){
  if(!power.has(b.id))continue;
  if(b.type==='grinder'){
   b.grindTime=(b.grindTime||0)+dt;
   if(b.grindTime>=25){b.grindTime-=25;let before=(S.r.gold||0)+(S.r.arrows||0)+(S.r.ore||0);add('gold',3);add('arrows',2);add('ore',1);const delivered=(S.r.gold||0)+(S.r.arrows||0)+(S.r.ore||0)>before;if(delivered&&!S.progression?.journal?.villagePractice_grinder){markVillagePractice('grinder');saveGame(true)}if(delivered&&!S.progression?.journal?.poweredWorkshop&&redstoneWorkshopUnlocked())markWorkshop('poweredWorkshop');uiDirty=true}
   continue
  }
  if(ironFarmBlock(b,true))continue;
  b.ironFarmTime??=0;
  b.ironFarmTime+=dt;
  if(b.ironFarmTime>=IRON_FARM_SECONDS){
   b.ironFarmTime-=IRON_FARM_SECONDS;
   pay(IRON_FARM_INPUT);add('iron',IRON_FARM_OUTPUT);if(!S.progression?.journal?.poweredWorkshop&&redstoneWorkshopUnlocked())markWorkshop('poweredWorkshop');
   debugLog('game','Iron farm deposited 2 iron',{building:b.id});
   uiDirty=true
  }
 }
}
window.editRoadSign=id=>{let b=buildings().find(b=>b.id===id&&b.type==='sign'&&complete(b));if(!b)return;modal('<h1>Edit road sign</h1><input id="signText" maxlength="28" value="'+escapeText(b.label||'Village')+'"><button onclick="saveRoadSign('+id+')">Save</button><button onclick="closeModal()">Cancel</button>')};
window.saveRoadSign=id=>{let b=buildings().find(b=>b.id===id&&b.type==='sign');if(!b)return;b.label=$('signText').value.trim().slice(0,28)||'Village';b.customSign=true;delete b.mayorTag;overlayKey='';closeModal();saveGame(true);renderUI()};
function townPosition(realm=R()){return realm==='Overworld'&&S.townPosition?S.townPosition:{x:0,z:0,rotation:0}}
function townLocal(x,z,p=townPosition()){let a=(p.rotation||0)*Math.PI/2,c=Math.cos(a),s=Math.sin(a);return{x:p.x+x*c+z*s,z:p.z-x*s+z*c}}
function townHeight(p=townPosition()){return foundationHeight(p.x,p.z,(R()==='Overworld'&&S.townPosition)||p.preview?4:3)}
function civicCore(){return R()==='Overworld'?S.buildings.find(b=>b.type==='civic'&&b.realm==='Overworld'):null}
function globalCivic(){return S.buildings.find(b=>b.type==='civic'&&b.realm==='Overworld'&&complete(b))}
function populationCap(){return progressLimits().population}
const RANKS=[
 ['Settlement',6,1,1,'Survival, basic houses and gathering'],
 ['Village',16,4,1,'Town Hall and local governance'],
 ['Town',32,12,3,'Market, blacksmith and organised defence'],
 ['City',64,25,6,'Found settlements and construct a royal castle'],
 ['Kingdom',150,50,12,'Become King and appoint local mayors'],
 ['Empire',300,120,25,'Royal palace and a network of settlements']
].map(([name,cap,pop,plots,desc])=>({name,cap,pop,plots,desc}));
function kingdomState(){S.realmGovernment??={rank:0,monarchId:null,royalPolicy:{},settlements:{}};let g=S.realmGovernment;g.rank=clamp(Math.floor(Number(g.rank)||0),0,5);g.settlements??={};g.royalPolicy??={};if(g.rank>=4)g.monarchId='player';return g}
function worldBuildings(type){return S.buildings.filter(b=>b.realm==='Overworld'&&complete(b)&&(!type||b.type===type))}
function settlementCenters(){return [{id:0,...townPosition('Overworld'),name:'Blockshire',capital:true},...worldBuildings('outpost').map(b=>({id:b.id,x:b.x,z:b.z,name:kingdomState().settlements[b.id]?.name||'Settlement '+b.id}))]}
function settlementOf(p){return nearest(p,settlementCenters())?.id??0}
function settlementResidents(id){return S.workers.filter(w=>w.realm==='Overworld'&&settlementOf(houseFor(w)||w)===id)}
function settlementBuildings(id){return worldBuildings().filter(b=>settlementOf(b)===id)}
function inhabitedSettlements(){return [...settlementCenters().filter(c=>c.capital||settlementResidents(c.id).some(w=>!isChild(w)&&!!houseFor(w))),...regionalWorld().factions.filter(f=>f.status==='annexed'&&f.population>0&&f.loyalty>=60).map(f=>({id:'regional-'+f.id,name:f.name,regional:true}))]}
function settlementRecord(id){let g=kingdomState();return g.settlements[id]??={name:'Settlement '+id,focus:'General',mayorId:null,assignIdle:false}}
function playerTitle(rank=kingdomState().rank){return ['Chief','Village Chief','Mayor','Lord Mayor','King','Emperor'][rank]||'Chief'}
function deputyTitle(rank=kingdomState().rank){return rank<2?'Adviser':rank<4?'Deputy Mayor':'Capital Mayor'}
function royalMonarch(){return kingdomState().rank>=4?{id:'player',name:'You',player:true}:null}
function rankRequirements(i){let t=RANKS[i],c=globalCivic(),check=(ok,text)=>({ok:!!ok,text}),count=t=>worldBuildings(t).length,guards=adults().filter(w=>w.realm==='Overworld'&&['Guard','Archer'].includes(w.role)).length,req=[check(S.workers.length>=t.pop,S.workers.length+' / '+t.pop+' population'),check(S.owned.Overworld.length>=t.plots,S.owned.Overworld.length+' / '+t.plots+' claimed plots')];
if(i===1)req.push(check(chapterIndex()>=1,'Complete Chapter I objectives'),check(c,'Completed Town Hall'));
if(i===2)req.push(check(riverStoryComplete(),'Complete Across the River'),check(c&&levelOf(c)>=2,'Grand Town Hall'),check(count('market'),'Market'),check(count('forge'),'Blacksmith'));
if(i===3)req.push(check(c&&levelOf(c)>=3,'Civic Palace'),check(count('barracks'),'Barracks'),check(count('wall')+count('gate')>=8,'8 completed wall or gate sections'));
if(i===4)req.push(check(count('castle'),'Royal Castle'),check(inhabitedSettlements().length>=2,'2 inhabited settlements'),check(guards>=5,guards+' / 5 defenders'));
if(i===5)req.push(check(count('palace'),'Royal Palace'),check(inhabitedSettlements().length>=4,'4 inhabited settlements'),check(S.workers.some(w=>w.realm==='Nether'&&!!houseFor(w)),'Inhabited Nether outpost'),check(royalMonarch(),'Crowned monarch'));return req}
window.proclaimRank=(automatic=false)=>{let g=kingdomState(),n=g.rank+1;if(n>=RANKS.length||!rankRequirements(n).every(r=>r.ok))return false;g.rank=n;g.monarchId=n>=4?'player':null;log('Blockshire is now a '+RANKS[n].name+'! You are '+playerTitle(n)+'.');saveGame(true);renderUI();if(n===1&&!automatic){closeModal();window.gameHUD?.hidePanels();toast(villageMineRequired()?'Village proclaimed · build your first mine':'Village proclaimed · Across the River is ready');return true}if(!automatic)window.openKingdom();return true};
window.proclaimVillageFromQuest=()=>{
 if(kingdomState().rank!==0||!rankRequirements(1).every(r=>r.ok))return window.openKingdom();
 return window.proclaimRank()
};
window.focusSettlement=id=>{let c=settlementCenters().find(c=>c.id===id);if(!c||R()!=='Overworld')return toast('Return to the Overworld first.');closeModal();if(expandMode)toggleExpansion(false);resetTools();target=[c.x,0,c.z];distance=24;selected=id===0?{kind:'town',id:'core'}:{kind:'building',id};revealInspector();renderUI()};
window.kingdomBlueprint=type=>{closeModal();if(R()!=='Overworld')return toast('Return to the Overworld first.');window.changeTab('Kingdom');if(!techLocked(type)&&can(specs[type].cost))window.choose(type);else toast(techLocked(type)||'Collect '+costText(specs[type].cost))};
window.openSettlement=id=>{let c=settlementCenters().find(c=>c.id===id&&!c.capital);if(!c)return;let g=settlementRecord(id),p=settlementResidents(id),bs=settlementBuildings(id);modal('<div class="eyebrow">Local settlement</div><h1>'+escapeText(c.name)+'</h1><p>'+p.length+' residents · '+bs.filter(b=>b.type==='house').length+' homes</p><label>Name</label><input id="settlementName" maxlength="28" value="'+escapeText(c.name)+'"><label>Specialisation</label><select id="settlementFocus">'+['General','Farming','Mining','Forestry','Fishing'].map(v=>'<option '+(g.focus===v?'selected':'')+'>'+v+'</option>').join('')+'</select><label>Local mayor</label><select id="localMayor"><option value="">None</option>'+p.filter(w=>!isChild(w)).map(w=>'<option value="'+w.id+'" '+(g.mayorId===w.id?'selected':'')+'>'+escapeText(w.name)+'</option>').join('')+'</select><button class="gold" onclick="saveSettlement('+id+')">Save settings</button><button onclick="toggleLocalJobs('+id+')" '+(!p.some(w=>w.id===g.mayorId&&!isChild(w))?'disabled':'')+'>Assign idle adults: '+(g.assignIdle?'On':'Off')+'</button><h3>Workforce</h3><p>'+roles.map(r=>r+': '+p.filter(w=>!isChild(w)&&w.role===r).length).join(' · ')+'</p><p class="muted">Homes and residents are assigned to the nearest completed settlement hall. Resources use the shared kingdom treasury.</p><button onclick="openKingdom()">Kingdom overview</button>')};
window.saveSettlement=id=>{if(!settlementCenters().some(c=>c.id===id&&!c.capital))return;let g=settlementRecord(id),name=$('settlementName').value.trim().slice(0,28),f=$('settlementFocus').value,m=Number($('localMayor').value)||null;if(name)g.name=name;if(['General','Farming','Mining','Forestry','Fishing'].includes(f))g.focus=f;if(m!==g.mayorId){g.mayorId=settlementResidents(id).some(w=>w.id===m&&!isChild(w))?m:null;g.assignIdle=false}saveGame(true);renderUI();window.openSettlement(id)};
window.toggleLocalJobs=id=>{let g=settlementRecord(id);if(!settlementResidents(id).some(w=>w.id===g.mayorId&&!isChild(w)))return;g.assignIdle=!g.assignIdle;saveGame(true);window.openSettlement(id)};
window.crownMonarch=()=>{if(kingdomState().rank<4)return false;window.openKingdom();return true};
window.toggleRoyalPolicy=key=>{let g=kingdomState();if(g.rank<4||!['supply','defence'].includes(key))return;g.royalPolicy[key]=!g.royalPolicy[key];saveGame(true);window.openKingdom()};
function kingdomTick(){let g=kingdomState();if(R()!=='Overworld'||nightHours()||S.events.some(e=>e.hp>0)||S.elapsed<(g.next||0))return;g.next=S.elapsed+12;let available=w=>!w.huntOrder&&!w.regionalDuty&&!w.clearOrder&&!isChild(w)&&w.role==='Idle'&&!w.carry&&!w.manualOrder&&!w.sleepState&&!w.boatTrip&&!w.ferryOrder;for(let c of settlementCenters().filter(c=>!c.capital)){let r=settlementRecord(c.id),p=settlementResidents(c.id);if(!r.assignIdle||!p.some(w=>w.id===r.mayorId&&!isChild(w)))continue;let w=p.find(available),bs=settlementBuildings(c.id);if(!w)continue;let role={Farming:bs.some(b=>b.type==='farm')?'Farmer':'Forager',Mining:'Miner',Forestry:'Woodcutter',Fishing:bs.some(b=>b.type==='fishdock')?'Fisher':'Forager',General:S.r.food<p.length*5?'Forager':'Woodcutter'}[r.focus];if(!setRole(w,role))continue;log(c.name+' mayor assigned '+w.name+' to '+role+'.')}
if(g.rank<4||!royalMonarch())return;let p=localAdults(),w=p.find(available);if(!w)return;if(g.royalPolicy.defence&&p.filter(w=>['Guard','Archer'].includes(w.role)).length<Math.ceil(p.length/8)){if(!setRole(w,'Guard'))return;log('Royal order: '+w.name+' assigned to defence.')}else if(g.royalPolicy.supply&&S.r.food<S.workers.length*4){if(!setRole(w,has('farm')?'Farmer':has('fishdock')?'Fisher':'Forager'))setRole(w,'Forager');log('Royal order: '+w.name+' assigned to food production.')}}

/* Regional simulation: one record per faction, no offscreen actor meshes or path searches. */
const REGIONAL_NAMES=['Oakvale','Ironhold','Goldhaven','Stonebrook','Ravenmoor','Pinewatch','Westmere','Ashford'];
function regionalWorld(){let g=kingdomState();if(g.regional?.version===1)return g.regional;let factions=REGIONAL_NAMES.map((name,i)=>{let a=i*Math.PI/4+.3,range=3+(i%3)*2;return {id:i+1,name,x:Math.round(Math.cos(a)*range),z:Math.round(Math.sin(a)*range),population:8+i*3,army:3+i*2,food:70+i*15,wood:45+i*10,stone:40,gold:60+i*15,fort:1+i%3,relation:0,status:'neutral',discovered:false,loyalty:100,focus:['Farming','Mining','Forestry','General'][i%4],ruler:['Alden','Mara','Edric','Iris','Rowan','Elin','Hugo','Ada'][i]}});return g.regional={version:1,factions,expeditions:[],seq:1,lastDay:S.day,log:[]}}
function regionalLog(msg){let w=regionalWorld();w.log.unshift({day:S.day,msg});w.log=w.log.slice(0,30);log(msg)}
function regionalFaction(id){return regionalWorld().factions.find(f=>f.id===id)}
function regionalRank(f){return f.population>=100?'Kingdom':f.population>=50?'City':f.population>=25?'Town':'Village'}
function regionalArmy(){let assigned=new Set(regionalWorld().expeditions.filter(e=>e.kind==='attack').flatMap(e=>e.units));return S.workers.filter(w=>w.realm==='Overworld'&&w.hp>0&&!isChild(w)&&['Guard','Archer'].includes(jobRole(w))&&!assigned.has(w.id)&&!w.clearOrder&&!w.manualOrder&&!w.boatTrip&&!w.ferryOrder&&!w.carry&&!w.sleepState)}
function regionalCost(f,kind,count=1){return kind==='scout'?{food:8,gold:5}:kind==='attack'?{food:count*8,gold:count*3}:kind==='gift'?{gold:25}:{}}
function regionalDistance(f){return Math.max(1,Math.hypot(f.x,f.z))}
function regionalTravel(f){return Math.max(.5,regionalDistance(f)*.35)*DAY_SECONDS}
function regionalReveal(f){if(!f.discovered){f.discovered=true;regionalLog('Discovered '+f.name+' · '+regionalRank(f))}}
function regionalTick(){let w=regionalWorld();if(S.day>w.lastDay){let days=Math.min(30,S.day-w.lastDay);w.lastDay=S.day;for(let f of w.factions){if(f.status==='occupied')continue;if(f.status==='annexed'){f.loyalty=Math.min(100,f.loyalty+days*3);if(f.loyalty>=60){add(f.focus==='Mining'?'stone':f.focus==='Forestry'?'wood':'food',Math.floor(f.population/5)*days);add('gold',Math.floor(f.population/12)*days)}continue}f.food=Math.min(10000,f.food+days*Math.max(2,Math.floor(f.population*.4)));f.wood=Math.min(10000,f.wood+days*3);f.gold=Math.min(10000,f.gold+days*2);if(f.food>f.population*2&&f.population<250){let growth=Math.min(days,250-f.population);f.population+=growth;f.food-=growth*2}f.army=Math.min(Math.floor(f.population*.4),f.army+Math.floor(days/2)+(S.day%2===0?1:0));f.fort=Math.min(5,1+Math.floor(f.population/30));if(f.status==='trade'||f.status==='alliance'){let qty=Math.min(f.wood,days*4);if(qty&&S.r.gold>=qty){pay({gold:qty});f.gold+=qty;f.wood-=qty;add('wood',qty)}}if(f.status==='vassal'){let tribute=Math.min(f.gold,days*5);f.gold-=tribute;add('gold',tribute)}}}
for(let e of w.expeditions.slice()){if(e.kind==='scout'&&e.phase){if(e.phase==='survey'&&S.elapsed>=e.arrive){e.phase='return';e.deadline=S.elapsed+DAY_SECONDS*2;let q=S.workers.find(q=>q.id===e.units[0]);if(q)clearWorkerRoute(q);else scoutFinish(e,false)}continue}if(S.elapsed<e.arrive)continue;let f=regionalFaction(e.target);w.expeditions=w.expeditions.filter(q=>q.id!==e.id);if(!f)continue;if(e.kind==='scout'){continue}let troops=S.workers.filter(q=>e.units.includes(q.id)&&q.hp>0),power=troops.reduce((n,q)=>n+(jobRole(q)==='Archer'?1.25:1)*(q.equip?1.35:1)*q.hp/100,0),defence=f.army*.85+f.fort*1.5;for(let q of troops){delete q.regionalDuty;if(f.status==='war')q.hp=Math.max(1,q.hp-(power>=defence?15:40));clearWorkerRoute(q)}if(f.status!=='war'){regionalLog('Expedition returned from '+f.name+' after peace');continue}if(power>=defence){f.army=Math.max(0,f.army-Math.ceil(power));f.status='occupied';f.loyalty=35;regionalLog('Victory at '+f.name+' · choose annexation or vassalage')}else{f.army=Math.max(0,f.army-Math.floor(power*.5));regionalLog('Expedition repelled at '+f.name+' · surviving troops returned injured')}}}

const SCOUT_SECTORS=['East','South-east','South','South-west','West','North-west','North','North-east'];
function explorationUnlocked(){return kingdomState().rank>=1}
function scoutAvailable(w){return w.realm==='Overworld'&&w.hp>0&&!isChild(w)&&!w.regionalDuty&&!w.clearOrder&&!w.manualOrder&&!w.carry&&!w.sleepState&&!w.boatTrip&&!w.ferryOrder&&!w.herd&&!w.insideMineId&&!w.insideMayorHall&&!w.station&&!w.autoBuild&&!w.backupActive&&!['Mayor','Guard','Archer'].includes(w.role)}
function scoutSector(f){return (Math.round(Math.atan2(f.z,f.x)/(Math.PI/4))+8)%8}
function scoutExit(w,sector){let a=sector*Math.PI/4,center=townPosition(),points=[];for(let d=12;d<=32;d+=4)for(let offset of [0,-.25,.25,-.5,.5]){let p={x:Math.round(center.x+Math.cos(a+offset)*d),z:Math.round(center.z+Math.sin(a+offset)*d)};if(inside(p.x,p.z)&&walkable(p.x,p.z)&&!own(p.x,p.z))points.push(p)}return points.slice(0,16)}
function scoutFinish(e,success){let world=regionalWorld(),w=S.workers.find(q=>q.id===e.units[0]);world.expeditions=world.expeditions.filter(q=>q!==e);if(w){delete w.regionalDuty;delete w.waitReason;clearWorkerRoute(w)}if(success&&e.recalled)regionalLog((w?.name||'Scout')+' returned after being recalled from '+SCOUT_SECTORS[e.sector]);else if(success){let found=world.factions.filter(f=>!f.discovered&&scoutSector(f)===e.sector);for(let f of found)regionalReveal(f);world.explored??=[];if(!world.explored.includes(e.sector))world.explored.push(e.sector);regionalLog((w?.name||'Scout')+' returned from '+SCOUT_SECTORS[e.sector]+(found.length?' with a discovery':' · no settlement found'))}else regionalLog('Scouting expedition cancelled · no safe route');saveGame(true)}
function scoutWorkerTick(w,e,dt){if(e.phase==='survey')return;if(S.elapsed>e.deadline){scoutFinish(e,false);return}let p=e.phase==='return'?e.home:e.points[e.index];if(!p){scoutFinish(e,false);return}w.waitReason=e.phase==='return'?(e.recalled?'Returning after recall':'Returning with scout report'):'Scouting '+SCOUT_SECTORS[e.sector];if(walk(w,p,dt,false)&&dist2(w,p)<.5){if(e.phase==='return'){scoutFinish(e,true);return}e.phase='survey';e.arrive=S.elapsed+DAY_SECONDS*.65;e.exit={x:w.x,z:w.z};clearWorkerRoute(w);return}if(w.route===null&&S.elapsed>(e.retryAt||0)){e.retryAt=S.elapsed+3;if(e.phase==='depart'){e.index++;clearWorkerRoute(w)}}}
function dispatchRegionalScout(sector){let world=regionalWorld();if(!explorationUnlocked()||!Number.isInteger(sector)||sector<0||sector>7||world.explored?.includes(sector)||world.expeditions.some(e=>e.kind==='scout'&&e.sector===sector)||R()!=='Overworld')return;let w=S.workers.find(q=>q.id===Number($('scoutCandidate')?.value)&&scoutAvailable(q));if(!w)return toast('Choose an available adult scout');let points=scoutExit(w,sector);if(!points.length)return toast('No safe land exit in this direction');let cost=regionalCost(null,'scout');if(!can(cost))return toast('Need '+costText(cost));pay(cost);let e={id:world.seq++,kind:'scout',sector,units:[w.id],phase:'depart',points,index:0,home:{x:w.x,z:w.z},deadline:S.elapsed+DAY_SECONDS*2};w.regionalDuty=-e.id;clearWorkerRoute(w);world.expeditions.push(e);regionalLog(w.name+' departed to scout '+SCOUT_SECTORS[sector]);saveGame(true);openRegionalWorld(true);toast(w.name+' is scouting '+SCOUT_SECTORS[sector]+'.')}
window.regionalDiplomacy=(id,action)=>{let f=regionalFaction(id);if(!f?.discovered||f.status==='annexed'||f.status==='occupied')return;let peaceful=['neutral','trade','alliance'].includes(f.status);if(action==='gift'&&peaceful){if(!can({gold:25}))return toast('Need 25 gold');pay({gold:25});f.gold+=25;f.relation=Math.min(100,f.relation+20)}else if(action==='trade'&&peaceful&&f.relation>=10)f.status='trade';else if(action==='alliance'&&peaceful&&f.relation>=50)f.status='alliance';else if(action==='war'&&peaceful&&kingdomState().rank>=2){if(!confirm('Declare war on '+f.name+'? Trade and alliances will end.'))return;f.status='war';f.relation=-100}else if(action==='peace'&&f.status==='war'){f.status='neutral';f.relation=-20}else if(action==='protection'&&peaceful&&f.relation>=80&&kingdomState().rank>=3&&S.workers.length>=f.population*2){f.status='vassal';f.loyalty=80}else return;regionalLog(f.name+' · '+action);saveGame(true);openRegionalWorld()};
window.regionalAttack=id=>{let f=regionalFaction(id),w=regionalWorld();if(!f?.discovered||f.status!=='war'||kingdomState().rank<2||w.expeditions.some(e=>e.target===id))return;let army=regionalArmy(),count=Math.floor(Number($('regionalTroops')?.value));if(!Number.isFinite(count)||count<1||count>Math.max(0,army.length-2))return toast('Leave at least two defenders at home');let cost=regionalCost(f,'attack',count);if(!can(cost))return toast('Need '+costText(cost));if(!confirm('Send '+count+' soldiers against '+f.name+'?'))return;pay(cost);let units=army.slice(0,count);for(let q of units){q.regionalDuty=id;clearWorkerRoute(q)}w.expeditions.push({id:w.seq++,kind:'attack',target:id,units:units.map(q=>q.id),arrive:S.elapsed+regionalTravel(f)*2});regionalLog('Army dispatched to '+f.name);saveGame(true);openRegionalWorld()};
window.regionalCapture=(id,action)=>{let f=regionalFaction(id);if(!f||f.status!=='occupied'||!['annexed','vassal','neutral'].includes(action))return;if(action==='annexed'&&kingdomState().rank<3)return toast('City rank required to administer remote settlements');f.status=action;f.relation=action==='neutral'?-20:50;regionalLog(f.name+' · '+action);saveGame(true);openRegionalWorld()};
window.openRegionalFaction=id=>{let f=regionalFaction(id);if(!f?.discovered)return;let w=regionalWorld(),army=regionalArmy(),busy=w.expeditions.some(e=>e.target===id),peaceful=['neutral','trade','alliance'].includes(f.status),button=(action,label,ok=true)=>'<button '+(ok?'':'disabled')+' onclick="regionalDiplomacy('+id+',\''+action+'\')">'+label+'</button>';modal('<div class="eyebrow">Regional diplomacy</div><h1>'+escapeText(f.name)+'</h1><p>'+regionalRank(f)+' · '+escapeText(f.ruler)+' · '+f.status+'</p><p>Population '+f.population+' · Army '+f.army+' · Fortification '+f.fort+' · Relations '+f.relation+'</p><p>Wood '+f.wood+' · Food '+f.food+' · Gold '+f.gold+' · '+f.focus+'</p>'+(peaceful?button('gift','Send gift (25 gold)')+button('trade','Trade agreement',f.relation>=10)+button('alliance','Alliance',f.relation>=50)+button('protection','Offer protection',f.relation>=80&&kingdomState().rank>=3&&S.workers.length>=f.population*2)+button('war','Declare war',kingdomState().rank>=2):'')+(f.status==='war'?button('peace','Negotiate peace')+'<h3>Military expedition</h3><p>'+army.length+' available defenders · leave two at home · cost per soldier: 8 food and 3 gold</p><label>Troops</label><input id="regionalTroops" type="number" min="1" max="'+Math.max(0,army.length-2)+'" value="'+Math.max(1,army.length-2)+'"><button class="danger" '+(busy||army.length<3?'disabled':'')+' onclick="regionalAttack('+id+')">Launch expedition</button>':'')+(f.status==='occupied'?'<h3>Victory terms</h3><button onclick="regionalCapture('+id+',\'annexed\')">Annex settlement</button><button onclick="regionalCapture('+id+',\'vassal\')">Establish vassal</button><button onclick="regionalCapture('+id+',\'neutral\')">Release settlement</button>':'')+(f.status==='annexed'?'<p>Regional administration · loyalty '+f.loyalty+'% · local economic contributions begin at 60% loyalty.</p>':'')+'<button onclick="openRegionalWorld()">World map</button>')};
function activeRegionalScouts(){
 return regionalWorld().expeditions.filter(e=>e.kind==='scout'&&['depart','survey','return'].includes(e.phase));
}
function scoutEta(e){
 const w=S.workers.find(q=>q.id===e.units[0]),home=e.home;
 if(!w||!home)return Infinity;
 const routeDistance=fallback=>{
  if(w.routePartial||!w.route?.length)return dist2(w,fallback)*1.3;
  return w.route.reduce((a,p)=>[a[0]+dist2(a[1],p),p],[0,w])[0];
 };
 let seconds;
 if(e.phase==='return')seconds=routeDistance(home)/2.4;
 else if(e.phase==='survey')seconds=Math.max(0,e.arrive-S.elapsed)+dist2(w,home)*1.3/2.4;
 else {const dest=e.points?.[e.index]||w;seconds=DAY_SECONDS*.65+(routeDistance(dest)+dist2(dest,home)*1.3)/2.4;}
 return Math.max(1,Math.ceil(seconds*24/DAY_SECONDS));
}
function scoutEtaLabel(hours){return Number.isFinite(hours)?'~'+hours+' game '+(hours===1?'hour':'hours')+' to return':'Return time unknown'}
function scoutRecallWorker(e){
 return e&&R()==='Overworld'&&explorationUnlocked()&&['depart','survey'].includes(e.phase)&&S.workers.find(w=>w.id===e.units[0]&&w.realm==='Overworld'&&w.hp>0&&w.regionalDuty===-e.id);
}
window.recallRegionalScout=id=>{
 const e=activeRegionalScouts().find(q=>q.id===id),w=scoutRecallWorker(e);
 if(!w||!confirm('Recall '+w.name+'? They will walk home without a report. Expedition supplies will not be refunded.'))return;
 e.recalled=true;e.phase='return';e.deadline=S.elapsed+DAY_SECONDS*2;e.retryAt=0;
 clearWorkerRoute(w);w.waitReason='Returning after recall';saveGame(true);
 openRegionalWorld(true);toast(w.name+' is returning to Blockshire.');
};
function regionalScoutChoices(){
 return S.workers.filter(scoutAvailable).map(w=>'<option value="'+w.id+'">'+escapeText(w.name)+' · '+escapeText(w.role==='Idle'?'No role':w.role)+'</option>').join('');
}
function regionalScoutOpen(){return $('dialog')?.dataset.window==='regional-world'&&$('modal')?.classList.contains('show')}
window.updateRegionalScoutDraft=()=>{
 if(!regionalScoutOpen())return;
 const picked=document.querySelector('#dialog input[name="scout-direction"]:checked'),sector=picked?Number(picked.value):-1,candidate=$('scoutCandidate');
 const w=S.workers.find(w=>w.id===Number(candidate.value)&&scoutAvailable(w)),cost=regionalCost(null,'scout'),gold=Math.max(0,cost.gold-Math.floor(S.r.gold||0)),food=Math.max(0,cost.food-Math.floor(S.r.food||0));
 const left=[food?food+' more food':'',gold?gold+' more gold':''].filter(Boolean).join(' and ');
 const reason=R()!=='Overworld'?'Return to the Overworld to dispatch scouts.':!w?'No available adult right now.':left?'Need '+left+'.':sector<0?'Choose a direction.':w.name+' will scout '+SCOUT_SECTORS[sector]+'.';
 if($('scoutDraft').textContent!==reason)$('scoutDraft').textContent=reason;
 $('scoutSend').disabled=R()!=='Overworld'||!w||!can(cost)||!picked||picked.disabled;
};
window.confirmRegionalScout=()=>{
 if(!regionalScoutOpen()||$('scoutSend').disabled)return;
 const picked=document.querySelector('#dialog input[name="scout-direction"]:checked:not(:disabled)');
 if(picked)dispatchRegionalScout(Number(picked.value));
};
function updateScoutHTML(id,html){
 const node=$(id);
 if(node&&node.scoutHTML!==html){node.scoutHTML=html;node.innerHTML=html;}
}
let lastScoutUI=0;
function refreshRegionalScoutUI(force=false){
 if(!regionalScoutOpen())return;
 const now=performance.now();
 if(!force&&now-lastScoutUI<350)return;
 lastScoutUI=now;
 const world=regionalWorld(),active=activeRegionalScouts(),candidate=$('scoutCandidate'),options=regionalScoutChoices(),old=candidate.value;
 if(candidate.scoutHTML!==options){
  candidate.scoutHTML=options;candidate.innerHTML=options||'<option value="">No adult available</option>';
  if([...candidate.options].some(o=>o.value===old))candidate.value=old;
 }
 candidate.disabled=!options||R()!=='Overworld';
 for(const input of document.querySelectorAll('#dialog input[name="scout-direction"]')){
  const idx=Number(input.value),done=world.explored?.includes(idx),busy=active.some(e=>e.sector===idx);
  input.disabled=R()!=='Overworld'||done||busy;
  if(input.disabled)input.checked=false;
  input.parentElement.title=SCOUT_SECTORS[idx]+(done?' (explored)':busy?' (scout already out)':'');
  input.parentElement.querySelector('small').textContent=done?'✓':busy?'•':'';
 }
 updateRegionalScoutDraft();
 updateScoutHTML('scoutExpeditions',active.map(e=>{
  const w=S.workers.find(q=>q.id===e.units[0]),name=escapeText(w?.name||'Scout'),dir=SCOUT_SECTORS[e.sector]||'Unknown route';
  return '<article class="scout-card" data-scout-id="'+e.id+'"><div><strong>'+name+' · '+dir+'</strong><small>'+(e.phase==='return'?(e.recalled?'Returning after recall':'Returning with report'):e.phase==='survey'?'Surveying':'On the way')+'</small><small class="muted" data-scout-eta></small></div>'+(scoutRecallWorker(e)?'<button type="button" onclick="recallRegionalScout('+e.id+')">Recall scout</button>':'')+'</article>';
 }).join('')||'<p class="muted">No scouts out right now.</p>');
 for(const e of active){
  const eta=document.querySelector('[data-scout-id="'+e.id+'"] [data-scout-eta]'),label=scoutEtaLabel(scoutEta(e));
  if(eta&&eta.textContent!==label)eta.textContent=label;
 }
 const known=world.factions.filter(f=>f.discovered),colors={neutral:'#b6ac83',trade:'#7bb8a0',alliance:'#7ac98c',war:'#d86d61',occupied:'#c5a25b',annexed:'#76a9e0',vassal:'#9e92ce'};
 updateScoutHTML('scoutPins',known.map(f=>'<circle cx="'+(160+f.x*15)+'" cy="'+(105+f.z*12)+'" r="9" fill="'+(colors[f.status]||colors.neutral)+'"/><text x="'+(160+f.x*15)+'" y="'+(109+f.z*12)+'">'+escapeText(f.name.slice(0,1))+'</text>').join(''));
 updateScoutHTML('scoutKnown',known.map(f=>'<div class="scout-card"><span>'+escapeText(f.name)+' · '+regionalRank(f)+'</span><button type="button" onclick="openRegionalFaction('+f.id+')">Manage</button></div>').join('')||'<p class="muted">None discovered yet.</p>');
 updateScoutHTML('scoutReports',world.log.slice(0,6).map(e=>'<li>Day '+e.day+' · '+escapeText(e.msg)+'</li>').join('')||'<li class="muted">No reports yet.</li>');
}
window.openRegionalWorld=(showActive=false)=>{
 if(!explorationUnlocked())return toast('Proclaim Village rank to unlock exploration');
 const compass=[5,6,7,4,-1,0,3,2,1].map(idx=>idx<0?'<span class="scout-rose" aria-hidden="true">＋</span>':'<label><input type="radio" name="scout-direction" value="'+idx+'" aria-label="'+SCOUT_SECTORS[idx]+'" onchange="updateRegionalScoutDraft()"><span>'+['E','SE','S','SW','W','NW','N','NE'][idx]+'<small aria-hidden="true"></small></span></label>').join('');
 const chart='<svg class="scout-chart" viewBox="0 0 320 210" role="img" aria-label="Regional chart with Blockshire at the centre and discovered settlements only"><g fill="none" stroke="#6b8578" stroke-opacity=".38"><path d="M25 105h270M160 20v170M90 45l140 120M90 165L230 45" stroke-dasharray="3 6"/><circle cx="160" cy="105" r="39"/><circle cx="160" cy="105" r="76"/></g><text x="160" y="18">N</text><text x="308" y="109">E</text><text x="160" y="200">S</text><text x="12" y="109">W</text><circle cx="160" cy="105" r="20" fill="#528367"/><circle cx="160" cy="105" r="7" fill="#d6b96d"/><text x="160" y="141">Blockshire</text><g id="scoutPins"></g></svg>';
 modal('<div class="eyebrow">Exploration</div><h1>World map</h1><div class="scout-layout'+(showActive?' scout-show-active':'')+'"><section class="scout-orders"><h3>Plan an expedition</h3><label for="scoutCandidate">Scout</label><select id="scoutCandidate" onchange="updateRegionalScoutDraft()"></select><fieldset><legend>Choose a direction</legend><div class="scout-compass">'+compass+'</div></fieldset><p class="muted scout-key">• Scout out · ✓ Explored</p><div class="scout-submit"><div><strong>8 food · 5 gold</strong><small id="scoutDraft" aria-live="polite"></small></div><button type="button" id="scoutSend" class="gold" disabled onclick="confirmRegionalScout()">Dispatch scout</button></div></section><section class="scout-active" aria-labelledby="scoutActiveTitle"><h3 id="scoutActiveTitle" tabindex="-1">Scouts in the field</h3><div id="scoutExpeditions"></div><p class="muted">Estimates use game time. Close the map and unpause to let scouts travel.</p></section><section class="scout-map"><h3>Regional chart</h3>'+chart+'<p class="muted">Gold marker: Blockshire · Letter markers: discovered settlements. Reports reveal new locations when scouts return.</p><h3>Discovered settlements</h3><div id="scoutKnown"></div></section><section class="scout-report"><h3>Scout reports</h3><ul id="scoutReports"></ul><button type="button" onclick="openKingdom()">Kingdom overview</button></section></div>',{kind:'regional-world'});
 refreshRegionalScoutUI(true);
 if(showActive)$('scoutActiveTitle').focus();
};

window.openKingdom=()=>{let g=kingdomState(),n=g.rank+1,m=royalMonarch(),req=n<RANKS.length?rankRequirements(n):[],steps=RANKS.map((v,i)=>'<div class="rank-step '+(i===g.rank?'current':i<g.rank?'passed':'')+'"><span>'+(i<g.rank?'✓':i===g.rank?'●':'○')+'</span><div><b>'+v.name+'</b><small>'+v.desc+'</small></div><span>'+v.cap+'</span></div>').join(''),centers=settlementCenters().map(c=>'<div class="rank-settlement"><div><b>'+escapeText(c.name)+(c.capital?' · Capital':'')+'</b><small>'+settlementResidents(c.id).length+' residents · '+settlementBuildings(c.id).filter(b=>b.type==='house').length+' homes</small></div><button onclick="focusSettlement('+c.id+')">Locate</button>'+(c.capital?'':'<button onclick="openSettlement('+c.id+')">Manage</button>')+'</div>').join('');let royal=g.rank>=4?'<h3>Royal government</h3><p><b>You · '+playerTitle()+'</b></p><p class="muted">Appoint local mayors to administer settlements. You retain control of expansion, diplomacy, wars and royal projects.</p><div class="royal-policies"><button onclick="toggleRoyalPolicy(\'supply\')">Food reserves: '+(g.royalPolicy.supply?'On':'Off')+'</button><button onclick="toggleRoyalPolicy(\'defence\')">Idle guard recruitment: '+(g.royalPolicy.defence?'On':'Off')+'</button></div>':'';modal('<div class="eyebrow">Kingdom progression</div><h1>'+RANKS[g.rank].name+' of Blockshire</h1><p><b>Your title: '+playerTitle()+'</b></p><p>'+S.workers.length+' / '+populationCap()+' people · '+S.owned.Overworld.length+' / '+PLOT_COUNT+' plots</p><div class="rank-track">'+steps+'</div>'+(n<RANKS.length?'<h3>Next: '+RANKS[n].name+'</h3>'+req.map(r=>'<p class="'+(r.ok?'good':'muted')+'">'+(r.ok?'✓ ':'○ ')+r.text+'</p>').join('')+'<button class="'+(n===1&&req.every(r=>r.ok)?'rank-ready-action':'gold')+'" '+(!req.every(r=>r.ok)?'disabled':'')+' onclick="proclaimRank()">Proclaim '+RANKS[n].name+'</button>':'<p class="good">Maximum realm rank achieved.</p>')+(explorationUnlocked()?'<button class="gold" onclick="openRegionalWorld()">World map · Exploration</button>':'')+'<button class="gold" onclick="openLivingKingdom()">Kingdom chronicle</button><h3>Settlements</h3>'+centers+(g.rank>=3?'<button onclick="kingdomBlueprint(\'outpost\')">Found settlement</button> <button onclick="kingdomBlueprint(\'castle\')">Royal castle</button>':'<p class="muted">Additional settlements unlock at City rank.</p>')+(g.rank>=4?'<button onclick="kingdomBlueprint(\'palace\')">Royal palace</button>':'')+royal+'<p class="muted">Ranks are permanent. Early population capacity comes from Town Hall upgrades; Kingdom and Empire raise it to 150 and 300. Settlements share resources.</p><button onclick="closeModal()">Close</button>')};

function campChest(){return civicCore()?townLocal(-1.35,1.35):townLocal(-.79,-.67)}
function campObstacles(){let p=campChest(),flip=(townPosition().rotation||0)%2;return civicCore()?[{...p,rx:flip?.36:.48,rz:flip?.48:.36},{...townLocal(1.38,1.32),rx:.18,rz:.18}]:[{...p,rx:flip?.36:.48,rz:flip?.48:.36},{...townLocal(.70,-.7),rx:.33,rz:.33},{...townLocal(0,STARTER_CAMP_FIRE_Z),rx:.31,rz:.31},{...townLocal(-1.5,.8),rx:.18,rz:.18}]}
function civicName(b=civicCore()){return !b?'Town Square':b.hp<=0?'Ruined Town Hall':b.progress<1?'Town Hall under construction':['','Town Hall','Grand Town Hall','Civic Palace'][levelOf(b)]}
const mayorTestMode=()=>false;
let delegationCache=null;
function mayorDelegationUnlocked(){let rank=kingdomState().rank;if(rank>=4)return true;let stamp=Math.floor(S.elapsed/10);if(delegationCache?.state===S&&delegationCache.stamp===stamp&&delegationCache.rank===rank)return delegationCache.value;let value=rank>=3&&inhabitedSettlements().length>=2;delegationCache={state:S,stamp,rank,value};return value}
function mayorPolicyAllowed(k){if(mayorTestMode())return true;return ['roles','backups','food','repairs','defence'].includes(k)||mayorDelegationUnlocked()&&['housing','storage','paths','lighting','signs','paving','wellbeing','upgrades','planningReview','zoning','industry'].includes(k)}
function mayorDefaults(){return Object.fromEntries(MAYOR_POLICIES.map(([k])=>[k,MAYOR_PRESETS.normal.includes(k)]))}
function governance(){
 S.governance??={mayorId:null,policies:{},next:0,actions:[]};let g=S.governance;g.policies??={};g.actions??=[];
 if(g.policyVersion!==2){if(!mayorTestMode()||!g.preset){g.preset='normal';g.policies=mayorDefaults()}g.policyVersion=2}
 if(!mayorTestMode()){if(g.preset==='charge'){g.preset='normal';g.policies=mayorDefaults()}for(let k of Object.keys(g.policies))if(g.policies[k]&&!mayorPolicyAllowed(k))g.policies[k]=false}
 return g
}
const MAYOR_POLICIES=[['zoning','Plan town districts','Group homes, farms, markets, industry and civic facilities into coherent districts.'],['relocation','Reorganise existing buildings','Move poorly positioned buildings using builders and surplus materials.'],['planningReview','Review town layout','Identify blocked bridges, disconnected streets, overcrowding and redundant walls built through town planning.'],['expansion','Claim territory','Purchase adjacent buildable land for housing, districts, roads, relocation and objectives while protecting gold reserves.'],['realms','Develop other realms','Construct portals and establish a Nether colony.'],['research','Advance research','Staff libraries and unlock available technologies.'],['industry','Develop production','Construct and staff essential production chains.'],['royalty','Manage royal progression','Establish settlements and crown a monarch when eligible.'],['backups','Manage backup professions','Suggest and assign secondary jobs to villagers who allow it, without replacing their primary profession.'],['storage','Maintain storage capacity','Expand storage and send a spare villager to sell surplus goods when traders visit. Protect food and mission reserves.'],['lighting','Build street lighting','Queue street lanterns beside existing paths, spaced apart and using surplus materials.'],['missions','Advance chapter objectives','Plan towards current missions, reserve resources, construct required buildings and upgrades, and proclaim earned ranks. Expansion remains player-controlled.'],['wellbeing','Look after villager wellbeing','Monitor happiness, nutrition, energy and health. Arrange food, shelter, rest, healthcare and recreation using surplus resources.'],['clearing','Clear village land','Temporarily assign spare villagers to clear trees and rocks on owned land. Stop when other work is needed.'],['housing','Maintain housing','Queue a cottage when no vacant homes remain.'],['defence','Maintain defence','Assign idle adults to available guard positions.'],['upgrades','Upgrade workplaces','Upgrade eligible production buildings using surplus resources.'],['roles','Assign idle villagers','Assign idle adults by resource needs and workplace capacity; rebalance surplus gatherers.'],['food','Balance food production','Temporarily sends willing idle adults or surplus gatherers to help when food is low. They return to their usual jobs after supplies recover by a day’s worth of food.'],['paths','Build roads and bridges','Connect buildings using matching paving and three-block-wide river bridges.'],['paving','Upgrade road materials','Gradually improve existing streets as the kingdom grows, using surplus materials.'],['signs','Name streets and districts','Place occasional street names and district signs beside roads, not labels on individual buildings.'],['repairs','Arrange repairs','Repair damaged structures and rebuild ruins.']];
function electedMayor(){return adults().find(w=>w.id===governance().mayorId&&w.realm==='Overworld'&&w.hp>0)||null}
function syncMayorProfession(){let m=S.workers.find(w=>w.id===governance().mayorId&&w.realm==='Overworld'&&!isChild(w));if(m&&m.role!=='Mayor'){m.mayorPrevious=jobRole(m);setRole(m,'Mayor');}for(let w of S.workers)if(w.role==='Mayor'&&w!==m){let prev=w.mayorPrevious||'Idle';delete w.mayorPrevious;if(!setRole(w,prev))setRole(w,'Idle')}}
function mayorLog(msg){debugLog('mayor',msg);let g=governance();g.status=msg;g.lastDecision=S.elapsed;let entry=(electedMayor()?.name||deputyTitle())+': '+msg;g.actions.unshift(entry);g.actions=g.actions.slice(0,6);log(entry)}
function civicRequirements(b=civicCore()){let lv=b?levelOf(b):0;return [{ok:chapterIndex()>=Math.max(1,lv),text:lv===0?'Complete Chapter I objectives':'Reach the required chapter'},{ok:localAdults().length>=[4,8,16][lv],text:[4,8,16][lv]+' adult villagers'},{ok:familyHouses().length>=[1,4,8][lv],text:[1,4,8][lv]+' completed cottages'}]}
function civicCost(b=civicCore()){return !b?specs.civic.cost:b.hp<=0?{wood:20,stone:15}:levelOf(b)===1?{wood:45,stone:35,gold:30}:{wood:80,stone:65,gold:70}}
window.selectTownCore=()=>{if(R()!=='Overworld')return toast('Return to the Overworld.');if(expandMode)toggleExpansion(false);resetTools();revealInspector();selected={kind:'town',id:'core'};renderUI()};
window.upgradeTownCore=(automatic=false)=>{if(R()!=='Overworld')return false;let b=civicCore(),cost=civicCost(b);if(b&&b.hp>0&&(!complete(b)||b.upgrade||levelOf(b)>=3||b.fire>0||b.hp<70))return false;if((!b||b.hp>0)&&civicRequirements(b).some(r=>!r.ok))return toast('Meet the town upgrade requirements first.');if(!can(cost))return toast('Collect the required materials first.');pay(cost);if(!b){b={id:S.seq++,type:'civic',...townLocal(0,-.35),realm:'Overworld',progress:0,hp:100,fire:0,level:1,rotation:townPosition().rotation||0};S.buildings.push(b)}else if(b.hp<=0){b.hp=100;b.fire=0;b.progress=0;delete b.upgrade;delete b.destroyedBy;delete b.lastIncident;delete b.fireOrigin}else b.upgrade={progress:0,to:levelOf(b)+1};navRevision++;objectsDirty=terrainDirty=true;if(!automatic)selected={kind:'town',id:'core'};log('Town centre construction queued.');renderUI();return true};
let mayorTab='overview';
const MAYOR_GROUPS=[['Workforce',['roles','backups','food']],['Infrastructure',['zoning','relocation','planningReview','paths','paving','housing','repairs','upgrades','clearing','lighting','signs','expansion']],['Economy & community',['storage','wellbeing','research','industry']],['Security & progression',['defence','missions','realms','royalty']]];
window.setMayorTab=t=>{if(['overview','policies','planning','activity','requests'].includes(t)){mayorTab=t;window.openGovernance()}};
window.openMayorAppointment=()=>{mayorTab='overview';window.openGovernance();const election=$('dialog').querySelector('.gov-election');if(election){election.open=true;election.querySelector('select')?.focus()}}
window.openGovernance=()=>{let b=civicCore(),g=governance(),m=electedMayor();if(!b||!complete(b))return toast('Complete the Town Hall first.');if(!mayorTestMode()&&kingdomState().rank<1)return toast('Proclaim Village rank first.');let options=localAdults().map(w=>'<option value="'+w.id+'" '+(w.id===g.mayorId?'selected':'')+'>'+escapeText(w.name)+' · '+professionLabel(w.role)+'</option>').join(''),available=MAYOR_POLICIES.filter(([k])=>mayorPolicyAllowed(k)),availableKeys=new Set(available.map(([k])=>k)),enabled=m?available.filter(([k])=>g.policies[k]).length:0,policy=k=>{if(!availableKeys.has(k))return '';let [key,title,desc]=MAYOR_POLICIES.find(p=>p[0]===k);return '<div class="mayor-policy"><div><b>'+title+'</b><small>'+desc+'</small></div><button class="mayor-switch '+(g.policies[key]?'active':'')+'" role="switch" aria-checked="'+!!g.policies[key]+'" aria-label="'+escapeText(title)+'" onclick="toggleMayorPolicy(\''+key+'\')" '+(!m?'disabled':'')+'><i></i><span>'+(g.policies[key]?'On':'Off')+'</span></button></div>'},status='<div class="gov-status"><small>Current activity</small><b>'+escapeText(g.status||'Waiting for next review')+'</b><span>'+(g.lastReview!=null?'Reviewed '+Math.max(0,Math.floor(S.elapsed-g.lastReview))+' simulation seconds ago':'Not reviewed yet')+'</span></div>',recent=g.actions.length?g.actions.map(s=>'<div class="gov-decision"><span>·</span>'+escapeText(s)+'</div>').join(''):'<p class="muted">No recorded decisions yet.</p>',content='';
if(mayorTab==='overview')content=mayorPresetControls(g,m)+status+'<div class="gov-metrics"><div><small>Available policies enabled</small><b>'+enabled+' of '+available.length+'</b></div><div><small>Residents</small><b>'+workers().length+'</b></div><div><small>Most-filled material</small><b>'+Math.round(storagePressure()*100)+'%</b></div></div>'+(g.policies.missions?mayorMissionSummary(g):'')+(g.policies.wellbeing?mayorWellbeingSummary(g):'')+'<button onclick="setMayorTab(\'requests\')">Resident requests · '+(g.requests?.length||0)+'</button><h3>Recent decisions</h3>'+recent.slice(0,recent.length);
if(mayorTab==='policies')content='<p class="muted">'+(m?'Choose which tasks your '+deputyTitle().toLowerCase()+' may handle.':'Appoint a villager to delegate these tasks.')+' Work still needs supplies and workers.</p>'+MAYOR_GROUPS.map(([title,keys])=>{let shown=keys.filter(k=>availableKeys.has(k));return shown.length?'<section class="gov-group"><h3>'+title+' <span>'+(m?shown.filter(k=>g.policies[k]).length:0)+'/'+shown.length+'</span></h3>'+shown.map(policy).join('')+'</section>':''}).join('');
if(mayorTab==='planning')content=mayorLayoutControls(g)+mayorPlanningPanel(g)+['zoning','planningReview','relocation'].map(policy).join('')+'<section class="gov-group"><h3>Road network</h3><div class="gov-metrics"><div><small>Preferred paving</small><b>'+specs[mayorRoadMaterial()].name+'</b></div><div><small>Bridge width</small><b>3 blocks</b></div></div><p class="muted">'+escapeText(g.roadStatus||'Road planning ready')+'</p><p class="muted">'+escapeText(g.pavingStatus||'Road upgrades use surplus resources.')+'</p>'+['paths','paving','lighting','signs'].map(policy).join('')+'</section>';
if(mayorTab==='requests')content=mayorRequestsPanel(g);
if(mayorTab==='activity')content=status+'<h3>Recent decisions</h3>'+recent+'<button onclick="openDebugLogs(\'mayor\')">Delegation logs</button>';
modal('<div class="governance-window"><div class="gov-header"><div><div class="eyebrow">Town governance · '+escapeText(civicName(b))+'</div><h1>'+deputyTitle()+' &amp; policies</h1></div></div><div class="gov-profile"><div class="gov-avatar" aria-hidden="true">♜</div><div class="gov-identity"><b>'+(m?escapeText(m.name):'No '+deputyTitle().toLowerCase()+' appointed')+'</b><small>'+(m?deputyTitle()+' · '+enabled+' active policies':'You are '+playerTitle()+'. Appoint a villager to assist you.')+'</small></div></div><details class="gov-election" '+(!m?'open':'')+'><summary>'+(m?'Change '+deputyTitle().toLowerCase():'Appoint '+deputyTitle().toLowerCase())+'</summary><div class="mayor-election"><select id="mayorCandidate">'+options+'</select><button class="gold" onclick="electMayor()">Appoint</button>'+(m?'<button onclick="dismissMayor()">Dismiss</button>':'')+'</div></details><nav class="gov-tabs" aria-label="Governance sections">'+[['overview','Overview'],['policies','Policies'],['planning','Planning'],['requests','Requests'],['activity','Activity']].map(([k,label])=>'<button class="'+(mayorTab===k?'active':'')+'" onclick="setMayorTab(\''+k+'\')">'+label+'</button>').join('')+'</nav><div class="gov-content">'+content+'</div><footer class="gov-footer"><button onclick="openDebugLogs(\'mayor\')">Logs</button><button onclick="closeModal()">Close</button></footer></div>')};
window.electMayor=()=>{if(!mayorTestMode()&&kingdomState().rank<1)return toast('Proclaim Village rank before appointing an adviser.');let b=civicCore(),w=localAdults().find(w=>w.id===Number($('mayorCandidate').value));if(!b||!complete(b)||!w)return;let g=governance();if(g.mayorId!==w.id){stopMayorClearing();g.mayorId=w.id;g.policies=mayorDefaults();g.preset='normal';g.policyVersion=2;syncMayorProfession();if(assistantQuestReady()&&electedMayor()?.id===w.id)markVillagePractice('assistantMayor');log(w.name+' was appointed '+deputyTitle()+'. Everyday village management enabled.')}saveGame(true);renderUI();window.openGovernance()};
window.dismissMayor=()=>{let g=governance();stopMayorClearing();g.mayorId=null;g.policies={};syncMayorProfession();saveGame(true);renderUI();window.openGovernance()};
window.toggleMayorPolicy=key=>{if(!mayorPolicyAllowed(key)||!MAYOR_POLICIES.some(p=>p[0]===key)||!electedMayor()||!complete(civicCore()||{hp:0}))return;let g=governance();g.policies[key]=!g.policies[key];g.preset='custom';if(key==='food'&&!g.policies.food)for(const w of S.workers)releaseFoodRelief(w);if(key==='clearing'&&!g.policies[key])stopMayorClearing();if(key==='wellbeing'&&!g.policies[key])for(let w of workers())delete w.mayorRestUntil;saveGame(true);renderUI();window.openGovernance()};
function mayBuildForMayor(w){return builderFree(w)&&trainedBuilder(w)&&(workingBuilder(w)||w.backupRole==='Builder'&&!w.backupActive&&!professionReady(w,w.primaryRole||jobRole(w)))}
function mayorBuilder(){const p=localAdults();return p.find(w=>workingBuilder(w)&&builderFree(w))||p.find(mayBuildForMayor)}

function mayorBridgeClear(type,p){if(specs[type].cat==='Roads'||type==='gate')return true;let half=specs[type].size/2+.5-PLACE_EPS;return !mayorBridgeApproaches().some(q=>Math.abs(q.x-p.x)<half&&Math.abs(q.z-p.z)<half)}
let bridgeApproachCache=null;function mayorBridgeApproaches(){if(bridgeApproachCache?.state===S&&bridgeApproachCache.rev===navRevision&&bridgeApproachCache.realm===R())return bridgeApproachCache.points;let roads=mayorRoads().filter(r=>r.type==='bridge'),keys=new Set(roads.map(r=>r.x+','+r.z)),out=new Map();for(let r of roads){if(!wet(r.x,r.z))continue;for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let x=r.x+dx,z=r.z+dz;if(wet(x,z)||!keys.has(x+','+z))continue;for(let n=1;n<=4;n++){let q={x:r.x+dx*n,z:r.z+dz*n};if(!inside(q.x,q.z)||wet(q.x,q.z))break;out.set(q.x+','+q.z,q)}}}let points=[...out.values()];bridgeApproachCache={state:S,rev:navRevision,realm:R(),points};return points}
function mayorQueue(type,p,w,label,tag){const quote=localConstructionQuote(type,p);if(!mayorTestMode()&&(!mayorDelegationUnlocked()||['civic','hall','outpost','castle','palace','nether','end'].includes(type)||specs[type].cat==='Realms'))return false;if(!mayorBridgeClear(type,p)||!mayBuildForMayor(w)||!mayorCanSpend(quote,tag==='mission')||canBuild(type,p.x,p.z,null,null,p.rotation||0))return false;let roadPlan=governance().policies.paths&&specs[type].size>=3&&specs[type].cat!=='Defence'&&specs[type].cat!=='Roads'?mayorAccessPlan(type,p):[];if(roadPlan===null){governance().roadStatus='No buildable entrance road for '+specs[type].name;debugLog('mayor',governance().roadStatus,{type,x:p.x,z:p.z},'access-'+type,10);return false}let paidCost=quote,total={...paidCost};for(let q of roadPlan)for(let [k,v] of Object.entries(specs[q.type||'road'].cost))total[k]=(total[k]||0)+v;if(!mayorCanSpend(total,tag==='mission')){governance().roadStatus='Saving materials for '+specs[type].name+' and its access road';return false}let b={id:S.seq++,type,x:p.x,z:p.z,realm:R(),progress:0,hp:100,fire:0,level:1,rotation:p.rotation||0,mayorTag:tag,paidCost};if(type==='house')b.style=delegatedCottageStyle(b.realm);if(label)b.label=label;if(roadPlan.length){b.accessRoad=roadPlan.map(q=>({x:q.x,z:q.z,type:q.type}));for(let q of roadPlan)S.buildings.push({id:S.seq++,type:q.type||'road',x:q.x,z:q.z,realm:R(),progress:0,hp:100,fire:0,level:1,priority:3,mayorTag:b.id});debugLog('mayor','Access road queued before building',{building:b.id,type,tiles:roadPlan.length});}pay(total);S.buildings.push(b);navRevision++;markDevelopment();objectsDirty=terrainDirty=true;mayorLog('Queued '+specs[type].name+(label?' for '+label:'')+'.');return true}
const TEMP_FOOD_ROLES=['Farmer','Fisher','Forager','Herder'];
function mayorFoodThresholds(people=localAdults()){const daily=Math.ceil((adults().length*2+S.workers.filter(isChild).length)*(seasonName()==='Winter'?1.25:1));const minimum=Math.max(people.length*6,daily);return {minimum,recovered:minimum+Math.max(1,daily)}}
function mayorFoodRelief(g,people,available){const {minimum,recovered}=mayorFoodThresholds(people);if(!g.policies.food||!storageIntakeFree('food')||storageMaterialCap('food')<recovered||(S.r.food||0)>=minimum||people.filter(w=>TEMP_FOOD_ROLES.includes(w.role)).length>=Math.max(1,Math.ceil(people.length/4)))return false;const canHelp=w=>available(w)&&w.hp>0&&!w.playerProfession&&w.mayorBackup!==false&&!w.backupManual&&!w.foodRelief&&!w.insideMineId&&!w.mineEntry&&!w.herd;const floor=Math.max(1,Math.ceil(people.length*.20));const w=people.find(w=>w.role==='Idle'&&canHelp(w))||people.find(w=>['Woodcutter','Miner'].includes(w.role)&&canHelp(w)&&people.filter(p=>p.role===w.role).length>floor);if(!w)return false;const role=TEMP_FOOD_ROLES.filter(r=>!jobError(w,r)&&(r!=='Forager'||hasWildGathering(w,['food']))).sort((a,b)=>jobStaff(a).length-jobStaff(b).length)[0];if(!role||!switchBackup(w,role))return false;w.foodRelief={version:1,role};w.mayorRoleNext=S.elapsed+60;mayorLog(w.name+' is helping with food until the village has a reserve.');saveGame(true);return true}
function foodReliefTick(w){const relief=w.foodRelief;if(!relief)return;if(relief.version!==1||!TEMP_FOOD_ROLES.includes(relief.role)||!w.backupActive||!['Idle','Woodcutter','Miner'].includes(w.primaryRole)){delete w.foodRelief;return}if(!(w.role===relief.role||w.clearOrder||w.manualOrder)){delete w.foodRelief;return}if(!relief.returning&&(!(S.governance?.policies?.food&&mayorRunsTownReview())||w.playerProfession||w.mayorBackup===false||storageMaterialCap('food')<mayorFoodThresholds().recovered||(S.r.food||0)>=mayorFoodThresholds().recovered))relief.returning=true;if(!relief.returning||w.carry||w.clearOrder||w.manualOrder||w.regionalDuty||w.boatTrip||w.ferryOrder||w.sleepState||w.huntOrder||w.storageSale||w.herd)return;const prior=w.primaryRole;if(!switchBackup(w,prior,true))return;delete w.foodRelief;w.mayorRoleNext=S.elapsed+60;mayorLog(w.name+' returned to '+professionLabel(prior).toLowerCase()+' after helping with food.');saveGame(true)}
function releaseFoodRelief(w){if(w.foodRelief){w.foodRelief.returning=true;foodReliefTick(w)}}
function resumeFoodReliefAfterOrder(w){const relief=w.foodRelief;if(!relief)return false;if(!relief.returning&&switchBackup(w,relief.role)){foodReliefTick(w);return true}if(switchBackup(w,w.primaryRole,true)){delete w.foodRelief;w.mayorRoleNext=S.elapsed+60;return true}return false}
function mayorChangeRole(w,role){if(!w||!mayorTestMode()&&w.playerProfession&&w.role!=='Idle'||w.backupActive||w.storageSale||S.elapsed<(w.mayorRoleNext||0)||!setRole(w,role))return false;w.mayorRoleNext=S.elapsed+60;return true}
function mayorWorkforce(people,worker){let counts=Object.fromEntries(roles.map(r=>[r,jobStaff(r).length])),n=people.length,foodN=counts.Farmer+counts.Fisher+counts.Forager+counts.Herder,foodTarget=Math.max(1,Math.ceil(n*.30)),woodTarget=Math.max(1,Math.ceil(n*.20)),mineTarget=Math.max(1,Math.ceil(n*.20)),foodWild=hasWildGathering(worker,['food']),woodWild=hasWildGathering(worker,['wood']),choices=[];
 let add=(role,score)=>{if(role!==worker?.role&&(!worker||!jobError(worker,role))&&(!JOB_RULES[role]||counts[role]<jobCapacity(role))&&score>0)choices.push({role,score})};
 let shortage=(key,target)=>Math.max(0,1-(S.r[key]||0)/target),foodScore=100*(foodTarget-foodN)+70*shortage('food',n*12);
 if(foodN<foodTarget||S.r.food<n*6){if(jobCapacity('Farmer'))add('Farmer',foodScore+12-counts.Farmer*5);if(jobCapacity('Fisher'))add('Fisher',foodScore+8-counts.Fisher*5);if(foodWild&&counts.Forager<Math.max(1,foodTarget))add('Forager',foodScore-counts.Forager*8);if(jobCapacity('Herder'))add('Herder',foodScore-10-counts.Herder*8)}
 if(storageIntakeFree('wood')>0&&(woodWild||buildings().some(b=>b.type==='treefarm'&&complete(b)))&&counts.Woodcutter<woodTarget)add('Woodcutter',65*(woodTarget-counts.Woodcutter)+50*shortage('wood',n*12));
 if(['stone','ore','redstone'].some(k=>storageIntakeFree(k)>0)&&counts.Miner<mineTarget)add('Miner',65*(mineTarget-counts.Miner)+50*Math.max(shortage('stone',n*10),shortage('ore',n*5)));
 if(jobCapacity('Hauler')&&counts.Miner>0&&counts.Hauler<Math.ceil(counts.Miner/3))add('Hauler',55);
 if(jobCapacity('Smith')&&counts.Smith<1)add('Smith',25+35*shortage('gear',Math.max(2,n/4)));
 if(jobCapacity('Herder')&&counts.Herder<1)add('Herder',40);
 if(jobCapacity('Farmer')&&counts.Farmer<1)add('Farmer',35);
 if(jobCapacity('Fisher')&&counts.Fisher<1)add('Fisher',30);
 return choices.sort((a,b)=>b.score-a.score)[0]||null}
 function stopMayorClearing(){for(let w of localAdults().filter(w=>w.clearOrder?.byMayor&&!w.clearOrder.cancelled))window.cancelVillageClear(w.id)}
function mayorClearingTick(g,people,available){let active=people.filter(w=>w.clearOrder?.byMayor&&!w.clearOrder.cancelled),urgent=S.r.food<people.length*6||buildings().some(buildJob)&&!people.some(w=>w.role==='Builder'&&!w.clearOrder)||g.policies.defence&&jobStaff('Guard').length<Math.max(1,Math.floor(people.length/8))&&jobCapacity('Guard')>jobStaff('Guard').length;if(!g.policies.clearing||urgent||!storageFree()){if(active.length){stopMayorClearing();mayorLog('Recalled clearing workers · '+(urgent?'essential jobs take priority':'policy disabled'));return true}return false}if(active.length>=Math.max(1,Math.floor(people.length/8)))return false;let w=people.find(w=>w.role==='Idle'&&available(w));if(w&&villageClearNodes().length&&window.startVillageClear(w.id,true)){mayorLog('Assigned '+w.name+' to clear village land');return true}return false}
// Material recovery runs before discretionary construction or backup assignments.
function mayorTimberTarget(people){return Math.max(2,Math.ceil(people.length*.30))}
function mayorTimberReserve(people){return Math.max(45,people.length*5)}
function mayorTimberRecovery(g,people){
 if(!g.policies.roles)return false;
 let target=mayorTimberTarget(people),reserve=mayorTimberReserve(people),stock=S.r.wood||0;
 if(stock>=reserve){delete g.timberRecovery;return false}
 let active=people.filter(w=>w.role==='Woodcutter'&&!w.clearOrder&&!w.manualOrder),free=w=>w.role!=='Mayor'&&!w.carry&&!w.clearOrder&&!w.manualOrder&&!w.regionalDuty&&!w.boatTrip&&!w.ferryOrder&&!w.sleepState&&!w.insideMineId&&!w.mineEntry&&!w.mayorRestUntil&&!w.backupManual&&w.mayorBackup!==false&&w.hp>0;
 g.timberRecovery={stock,target,active:active.length,reserve};
 if(active.length>=target)return false;
 let builders=people.filter(w=>w.role==='Builder'),candidates=people.filter(w=>free(w)&&((w.role==='Builder'&&builders.length>Math.max(1,Math.ceil(people.length*.12))&&w.backupActive)||w.role==='Idle'||w.role==='Miner'&&S.r.stone>people.length*20&&S.r.ore>people.length*10||w.role==='Sawyer'||w.role==='Smelter'));
 candidates.sort((a,b)=>(a.role==='Builder'&&a.primaryRole==='Idle'?0:a.role==='Idle'?1:a.role==='Builder'?2:3)-(b.role==='Builder'&&b.primaryRole==='Idle'?0:b.role==='Idle'?1:b.role==='Builder'?2:3));
 let w=candidates.find(w=>mayorTestMode()||!w.playerProfession||w.backupActive);
 if(w&&setRole(w,'Woodcutter')){if(w.backupRole==='Builder')delete w.backupRole;w.mayorRoleNext=S.elapsed+60;g.status='Timber recovery · reassigned '+w.name;mayorLog(g.status);return true}
 return false
}

 function mayorTick(){if(!mayorRunsTownReview())return;let g=governance();if(nightHours()||activeHostiles()){g.status=activeHostiles()?'Paused during hostile activity':'Resting overnight';return}if(S.elapsed<(g.next||0))return;g.next=S.elapsed+2;g.lastReview=S.elapsed;g.status='Reviewing enabled policies';let people=localAdults(),available=w=>!w.huntOrder&&!w.regionalDuty&&!w.clearOrder&&!w.carry&&!w.manualOrder&&!w.autoBuild&&!w.boatTrip&&!w.ferryOrder&&!w.sleepState&&!w.backupActive&&!w.storageSale&&!w.mayorRestUntil&&S.elapsed>=(w.mayorRoleNext||0);if(mayorTimberRecovery(g,people))return;if(g.policies.backups)mayorBackupReview(g,people,available);if(mayorRequestTick(g,people,available))return;if(g.policies.paths&&mayorWorkAccess(g))return;if(!g.policies.paths)delete g.bridgeWoodReserve;if(g.policies.paths&&mayorResumeAccess(g))return;if(g.policies.repairs&&mayorRecovery(g))return;if(g.policies.storage&&mayorStorageTick(g))return;if(g.policies.planningReview||g.policies.relocation){if(mayorPlanningReview(g))return}if(g.policies.expansion&&mayorExpansionReview(g))return;if(g.policies.paths&&mayorRoadPriority(g))return;if(mayorDevelopmentTick(g,people,available))return;if(mayorClearingTick(g,people,available))return;if(mayorWellbeing(g,people,available))return;if(mayorMissionTick(g,people,available))return;if(extendedMayor(g,people,available))return;let idle=people.find(w=>w.role==='Idle'&&available(w)),builder=mayorBuilder();
 
 if(builder&&!buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade))&&S.r.wood>=12){let targets=buildings().filter(b=>complete(b)&&specs[b.type].size>=3&&b.type!=='civic'&&specs[b.type].cat!=='Defence').sort((a,b)=>dist2(a,townPosition())-dist2(b,townPosition()));
 if(g.policies.paving&&mayorPavingTick(g,builder))return;if(g.policies.lighting&&storagePressure()<.85&&mayorLampTick(g,builder))return;
 if(g.policies.signs&&storagePressure()<.85&&mayorDistrictSigns(g,builder))return;}
 if(mayorFoodRelief(g,people,available))return;
 if(g.policies.roles){let counts=roleCounts(),surplus=people.find(w=>(mayorTestMode()||!w.playerProfession)&&available(w)&&!w.insideMineId&&!w.mineEntry&&['Woodcutter','Miner'].includes(w.role)&&counts[w.role]>Math.max(1,Math.ceil(people.length*.20))),w=idle||surplus;if(w){let choice=mayorWorkforce(people,w);if(choice&&mayorChangeRole(w,choice.role)){mayorLog((idle?'Assigned ':'Rebalanced ')+w.name+' to '+choice.role+' · workforce needs.');return}}}g.status=mayorStatus(g,builder);debugLog('mayor',g.status,{mission:g.missionPlan?.title,recovery:g.recoveryStatus,roads:g.roadStatus,lighting:g.lampStatus},'mayor-status',10);
}
function townMoveError(x,z){if(R()!=='Overworld')return 'Return to the Overworld';let core=civicCore();if(core&&(!complete(core)||core.upgrade||core.fire))return 'Finish construction and put out fires first';if(!footprintOwned(x,z,4))return 'Footprint crosses unclaimed land';if(footprintCells(x,z,4).some(p=>wet(p.x,p.z)))return 'Footprint overlaps water';if(buildings().some(b=>b!==core&&b.hp>0&&Math.abs(b.x-x)<2+specs[b.type].size/2-PLACE_EPS&&Math.abs(b.z-z)<2+specs[b.type].size/2-PLACE_EPS))return 'Space occupied';if(S.roads.some(r=>onrealm(r)&&Math.abs(r.x-x)<2.5-PLACE_EPS&&Math.abs(r.z-z)<2.5-PLACE_EPS))return 'Keep existing roads clear';if(makeNodes(R()).some(n=>n.type!=='animals'&&!resourceHidden(n)&&(!S.depleted[n.id]||n.type==='wood'&&growStage(n)>0)&&Math.abs(n.x-x)<2.45&&Math.abs(n.z-z)<2.45&&!blocked(n.x,n.z)))return 'Clear trees and rocks first';const outer=doorPlacementError({type:'townmove',x,z,rotation:null},core,true);if(outer)return outer;if(core){const town={x,z,rotation},entry={...core,...townLocal(0,-.35,town),rotation};return doorPlacementError(entry,core,true)}return ''}
window.moveTownCore=()=>{if(R()!=='Overworld')return;let b=civicCore();if(b&&(!complete(b)||b.upgrade||b.fire))return toast('Finish town construction first.');if(expandMode)toggleExpansion(false);resetTools();mode='townmove';moveId='town';objectsDirty=true;lastDynamic=0;hover={rawX:townPosition().x,rawZ:townPosition().z,x:townPosition().x,z:townPosition().z};rotation=townPosition().rotation||0;selected=null;if(touchPlacement()){window.gameHUD?.hidePanels();touchInitPreview()}else revealInspector();renderUI();if(!touchPlacement())toast('Choose a new town centre location · R rotates · Esc cancels')};
function moveTownTo(x,z){let err=townMoveError(x,z);if(err){toast(err);return false}let b=civicCore();S.townPosition={x,z,rotation};if(b){Object.assign(b,townLocal(0,-.35));b.rotation=rotation}for(let w of workers()){if(w.sleepState==='camp'){let p=townLocal(-1+(w.id%3)*.8,2.4+Math.floor(w.id%6/3)*.65);w.x=p.x;w.z=p.z}clearWorkerRoute(w);delete w.dropChoice;delete w.dropRetry;delete w.idleGoal;if(w.clearOrder){delete w.clearOrder.drop;delete w.clearOrder.dropRetry}if(w.sleepState==='going'){delete w.sleepState;delete w.sleepHome}}navRevision++;markDevelopment();for(let n of makeNodes(R()))if(n.type!=='animals'&&Math.abs(n.x-x)<2&&Math.abs(n.z-z)<2)permanentlyClear(n);terrainDirty=objectsDirty=uiDirty=true;resetTools();selected={kind:'town',id:'core'};log(civicName()+' relocated.');saveGame(true);renderUI();toast(civicName()+' moved.');return true}
function civicRankCard(){
 const rank=kingdomState().rank,next=RANKS[rank+1];
 const heading='<div class="upgrade-box civic-rank-card"><div class="inspect-kicker">KINGDOM RANK</div><b>'+RANKS[rank].name+' · '+playerTitle(rank)+'</b>';
 if(!next)return heading+'<p class="muted">Maximum rank reached.</p><button onclick="openKingdom()">View ranks</button></div>';
 const missing=rankRequirements(rank+1).filter(r=>!r.ok);
 const summary=missing.map(r=>r.text).slice(0,2).join(' · ')+(missing.length>2?' · +'+(missing.length-2)+' more':'');
 return heading+'<p><b>Next: '+next.name+'</b></p>'+
  (missing.length?'<p class="muted">Still needed: '+escapeText(summary)+'</p><button class="gold" onclick="openKingdom()">Review '+next.name+' requirements</button>':
   (rank===0?'<p class="good">Town Hall ready · proclaim your Village to begin the mine and river quests.</p>':'')+
   '<button class="'+(rank===0?'rank-ready-action':'gold')+'" onclick="proclaimRank()">Proclaim '+next.name+'</button> <button onclick="openKingdom()">View ranks</button>')+'</div>';
}
function civicGovernanceActions(m){
 const title=deputyTitle();
 if(kingdomState().rank<1&&!mayorTestMode())return '<p class="muted">Proclaim Village rank to appoint an Adviser.</p>';
 if(!m)return '<button class="gold" onclick="openMayorAppointment()">Appoint '+(/^[AEIOU]/.test(title)?'an ':'a ')+title+'</button>';
 return '<button class="gold" onclick="openGovernance()">'+title+' &amp; policies</button><button onclick="inspectWorker('+m.id+')">Inspect appointee</button>';
}
function civicUpgradeShortage(cost){const missing=Object.entries(cost).filter(([key,required])=>(S.r[key]||0)<required).map(([key,required])=>'Need '+Math.ceil(required-(S.r[key]||0))+' more '+key);return missing.length?'<p id="civicUpgradeShortage" class="bad">'+escapeText(missing.join(' · '))+'</p>':''}
function civicInspector(){let b=civicCore(),cost=civicCost(b),m=electedMayor(),lv=b?levelOf(b):0,req=civicRequirements(b),canUpgrade=(!b||b.hp<=0||complete(b)&&!b.upgrade&&b.hp>=70&&!b.fire&&lv<3),reqOK=b?.hp<=0||req.every(r=>r.ok),affordable=can(cost),shortage=canUpgrade&&reqOK&&!affordable?civicUpgradeShortage(cost):'';return '<div class="inspect-kicker">SETTLEMENT CENTRE · LEVEL '+lv+'</div><b>'+civicName(b)+'</b><p>Population '+S.workers.length+' / '+populationCap()+'</p><p>'+localAdults().length+' adults · '+workers().filter(isChild).length+' children</p><p>'+familyHouses().length+' homes · '+vacantHouses().length+' vacant</p><p>'+immigrationStatus()+'</p>'+(b?buildingIncidentInfo(b):'')+(b&&complete(b)?civicRankCard():'')+(b&&b.hp>0&&b.progress<1?'<p>Construction '+Math.floor(b.progress*100)+'%</p>':b?.upgrade?'<p>Upgrade '+Math.floor(b.upgrade.progress*100)+'%</p>':'')+(b&&b.hp>0&&(b.progress<1||b.upgrade)?buildStaffHint():'')+(canUpgrade?'<div class="upgrade-box"><b>'+(b?.hp<=0?'Rebuild Town Hall':['Upgrade to Town Hall','Upgrade to Grand Town Hall','Upgrade to Civic Palace'][lv])+'</b><p class="muted">'+(b?.hp<=0?'Restore governance.':'Population limit '+[6,16,32][lv]+' → '+[16,32,64][lv]+(lv===0?' · Unlocks local administration and advanced technology.':' · Higher daily income.'))+'</p>'+(b?.hp<=0?'':req.map(r=>'<p class="'+(r.ok?'good':'muted')+'">'+(r.ok?'✓ ':'○ ')+r.text+'</p>').join(''))+'<button class="gold" '+(!reqOK||!affordable?'disabled':'')+(shortage?' aria-describedby="civicUpgradeShortage"':'')+' onclick="upgradeTownCore()">'+costText(cost)+'</button>'+shortage+'</div>':'')+(b&&complete(b)?'<p>'+(m?deputyTitle()+': '+escapeText(m.name)+(m.insideMayorHall===b.id?' · Inside office':' · '+escapeText(workerStatus(m))):'You are '+playerTitle())+'</p>'+civicGovernanceActions(m)+(b.hp<100?'<button onclick="repairBuilding('+b.id+')">Repair hall</button>':''):'')+'<div class="civic-actions">'+(!b||complete(b)&&!b.upgrade&&!b.fire?'<button onclick="moveTownCore()">Move '+escapeText(civicName(b))+'</button>':'')+'<button onclick="openFamilies()">Households</button><button onclick="openTownStorage()">Storage</button></div>'}
window.openTownStorage=()=>{revealInspector();selected={kind:'chest',id:'camp'};renderUI()};
// Static closed chest for the depot: the camp chest's proportions, lid, and
// brass catch without duplicating the hollow interior or moving hinge geometry.
function storageDisplayChest(beam,side,y,z,wood){
 const wallChest=(a,h,d,w,height,depth,...colors)=>
  beam(side*(1.174-d),h,z+a,depth,height,w,...colors);
 // The local front (+depth) always turns towards the centre aisle.
 wallChest(0,y,0,.65,.365,.476,wood,'#b67e49');
 wallChest(0,y+.342,0,.684,.024,.500,'#593e29');
 wallChest(0,y+.365,0,.705,.143,.520,'#a97544','#c59658');
 wallChest(0,y+.265,.264,.142,.172,.043,'#493e30');
 wallChest(0,y+.300,.290,.076,.091,.021,'#e6bc6d');
}
function storageDepotModel(b){
 const {x,z}=b,lv=levelOf(b),wood='#806040',dark='#513b2c',trim='#ac895d',stone='#80827a';
 const beam=(a,y,c,w,h,d,color,top=color)=>cube(x+a,y,z+c,w,h,d,color,top);
 // +Z is the loading face, matching buildingEntrance before model rotation.
 // Leave the middle clear for carts and both lateral hand-off positions.
 beam(0,.035,-.10,3.54,.14,3.16,stone);
 beam(0,.015,1.64,2.60,.11,.59,'#939388');
 beam(0,.11,1.35,2.32,.06,.69,'#ab946e');
 for(const q of [-1,1]){
  beam(q*1.58,.15,-.38,.24,1.86,2.65,wood);
  beam(q*1.20,.15,1.04,.70,1.72,.22,wood);
  for(let j=0;j<4;j++)beam(q*1.709,.29+j*.37,-.40,.024,.050,2.47,dark);
  beam(q*.99,.15,1.151,.117,1.78,.15,dark);
  beam(q*1.60,.13,1.69,.15,1.80,.16,dark);
  beam(q*1.60,.11,1.69,.23,.17,.23,stone);
 }
 beam(0,.15,-1.62,3.27,1.90,.22,'#71563b');
 beam(0,1.80,1.12,3.40,.21,.26,dark);
 // Darker rear wall makes the recessed opening read as a proper bay, not a painted door.
 beam(0,.17,-1.492,3.11,1.67,.040,'#554334');
 for(let j=0;j<5;j++){
  beam(0,2.06+(4-j)*.077,-1.44+j*.76,3.72,.108,.80,lv===1?'#69604b':'#626965');
 }
 beam(0,2.055,1.943,3.72,.105,.09,trim);
 beam(0,1.908,1.199,.65,.125,.080,trim);
 // Three non-overlapping bays per wall leave space over every lid.
 // The upper-tier platform is backed by the wall, not stacked on another chest.
 for(const side of [-1,1]){
  storageDisplayChest(beam,side,.175,.39,'#98663b');
  if(lv>=2)storageDisplayChest(beam,side,.175,-.360,'#8c5c35');
  if(lv>=3){
   beam(side*1.194,.39,-1.108,.548,.114,.742,dark);
   storageDisplayChest(beam,side,.504,-1.108,'#98663b');
  }
 }
 if(lv===3){
  for(const q of [-1,1])beam(q*1.668,.18,-.20,.108,1.77,.11,'#aaa798');
  beam(0,1.66,1.07,1.73,.09,.122,'#aca898');
 }
}
function modelBuildingRaw(b){let t=b.type,x=b.x,z=b.z,sz=specs[t].size;stableSeed(x,z,100+b.id);let gy=t==='civic'?(b.previewTown?townHeight(b.previewTown):townHeight()):foundationHeight(x,z,sz);yOffset=gy;if(b.hp<=0){for(let i=0;i<15;i++){let a=(rng()-.5)*sz,d=(rng()-.5)*sz;cube(x+a,0,z+d,.3+rng()*.65,.15+rng()*.55,.35+rng()*.5,pick(['#514b40','#75675a','#60534a']))}yOffset=0;return}if(b.progress<1){constructionModel(b);yOffset=gy;constructionTape(b);yOffset=0;return}if(advancedModel(b)){yOffset=0;return}
if(t==='bench'){for(let a of [-1,1]){cube(x+a*.32,.03,z,.10,.39,.32,'#64665c');cube(x+a*.36,.39,z-.18,.09,.39,.09,'#795335')}for(let i=0;i<3;i++)cube(x,.40,z+(i-1)*.13,.91,.085,.12,'#a47a4b');for(let i=0;i<2;i++)cube(x,.61+i*.15,z-.20,.91,.12,.09,'#a47a4b')}
else if(t==='flowerbed'){cube(x,0,z,.97,.15,.97,'#886443');cube(x,.15,z,.79,.035,.79,'#594a37');for(let i=0;i<7;i++){let a=(rng()-.5)*.64,c=(rng()-.5)*.64;cube(x+a,.18,z+c,.045,.20,.045,'#568a3f');cube(x+a,.36,z+c,.13,.08,.13,pick(['#dd7896','#eec66b','#f2eee0','#9475c9']))}}
else if(t==='park'){cube(x,.01,z,4.86,.07,4.86,'#688d47');for(let a of [-1,1]){cube(x+a*1.9,.08,z,.18,.17,4.75,'#a3a499');cube(x,.08,z+a*2.36,4.75,.17,.18,'#a3a499')}cube(x,.08,z,1.04,.045,4.64,'#a58c62');for(let a of [-1,1])for(let c of [-1,1]){let xx=x+a*1.42,zz=z+c*1.42;if(a===c){treeModel(xx,zz,gy+.08,false,3);yOffset=gy}else{for(let j=0;j<6;j++){let u=(rng()-.5)*.85,vv=(rng()-.5)*.85;cube(xx+u,.08,zz+vv,.05,.22,.05,'#51813a');cube(xx+u,.30,zz+vv,.14,.10,.14,pick(['#d78a9a','#f1d16a','#eae8d8']))}}}for(let a of [-1,1]){cube(x+a*1.30,.08,z,.10,.35,.48,'#6f6556');cube(x+a*1.30,.43,z,.55,.10,1.20,'#a77a4a');cube(x+a*1.53,.53,z,.09,.35,1.2,'#93673e')}}
else if(t==='fountain'){cube(x,.02,z,2.75,.22,2.75,'#a5aaa2');for(let a of [-1,1]){cube(x+a*1.22,.24,z,.25,.45,2.70,'#87948f');cube(x,.24,z+a*1.22,2.20,.45,.25,'#87948f');cube(x+a*1.22,.69,z,.34,.12,2.75,'#c4c9bd');cube(x,.69,z+a*1.22,2.20,.12,.34,'#c4c9bd')}cube(x,.32,z,2.18,.14,2.18,'#568f9e');cube(x,.43,z,.48,.88,.48,'#b8bcb0');cube(x,1.28,z,1.02,.15,1.02,'#a6b7b5');cube(x,1.43,z,.12,.48,.12,'#81bcc5')}
else if(t==='storage'){storageDepotModel(b)}
else if(t==='barracks'){barracksModel(b)}
else if(t==='outpost'){house(x,z,2.55,2.55,3.1,'hall');cube(x,3.9,z,.12,1.2,.12,'#775439');cube(x+.35,4.6,z,.65,.36,.08,'#44877e')}else if(t==='castle'||t==='palace'){let royal=t==='palace',q=sz/2-.75;cube(x,0,z,sz-.2,.35,sz-.2,'#8c9690');for(let a of [-1,1])for(let c of [-1,1]){let top=royal?5.95:4.95;cube(x+a*q,.35,z+c*q,1.15,top-.35,1.15,'#a6ada4');cube(x+a*q,top,z+c*q,1.4,.25,1.4,'#727d76');for(let u of [-1,1])for(let j of [-1,1])cube(x+a*q+u*.52,top+.25,z+c*q+j*.52,.25,.42,.25,'#d4d0b7')}cube(x,.35,z,4.25,royal?4.8:3.9,3.8,'#c0b9a4');cube(x,royal?5.15:4.25,z,4.55,.32,4.1,royal?'#b49a58':'#737f76');cube(x,.36,z+1.92,1.2,2.1,.12,'#654b3d');for(let a of [-1,1]){cube(x+a*1.5,2.5,z+1.94,.48,.9,.08,'#455a61');cube(x+a*1.5,3.6,z+1.96,.4,.55,.08,'#946447')}cube(x,4.5,z,.14,2.7,.14,'#775439');cube(x+.65,6.4,z,1.2,.65,.1,royal?'#8063a0':'#b14943')}else if(t==='civic'){let l=levelOf(b);house(x,z,2.08,1.55,2.3+l*.66,'hall');cube(x,3.1+l*.66,z,.12,1.1,.12,'#72533a');cube(x+.33,3.8+l*.66,z,.61,.32,.055,'#718b78');if(l>=2)for(let a of [-1,1])cube(x+a*.96,.3,z,.24,2.8,.25,'#a6a99d');if(l>=3){cube(x,4.5,z,.95,.7,.95,'#8f988c');cube(x,5.2,z,1.15,.2,1.15,'#c6a86c')}}else if(['house','hall','storage','lumber','forge','market','barracks'].includes(t)){house(x,z,sz-.3,sz-.3,(t==='hall'?3.9:2.7)+(levelOf(b)-1)*.65,t==='hall'||t==='barracks'?'hall':'house',t==='house'?b.style:0);if(t==='forge'){cube(x+sz*.25,0,z+sz*.55,1,.95,1,'#66655e');cube(x+sz*.25,.4,z+sz*.56,1,.25,.96,'#ff9c37')}if(t==='lumber'||t==='storage')for(let i=0;i<3;i++)cube(x-sz*.3+i*.46,0,z+sz*.6,.42,.4,.65,t==='lumber'?'#ad7849':'#8e968a');if(t==='market'){for(let i=-2;i<=2;i++)cube(x+i*.45,2.1,z+sz*.65,.45,.14,1.3,i%2?'#e2d2a6':'#9e5368');for(let a of [-1,1])cube(x+a*.95,0,z+sz*.95,.12,2.1,.12,'#795131')}}
else if(t==='treefarm'){let y=gy;cube(x,.012,z,sz-.4,.07,sz-.4,'#8c7650');fence(x,z,sz-.35,sz-.35);for(let a of [-1,1])for(let c of [-1,1])treeModel(x+a*1.25,z+c*1.25,y+.075,false,farmTreeStage(b));yOffset=gy}
else if(t==='farm'||t==='melon'){farm(x,z,sz-.3,sz-.3,t==='farm'?'wheat':'carrot');if(t==='melon')for(let i=0;i<12;i++)cube(x+(rng()-.5)*3,.15,z+(rng()-.5)*3,.35,.35,.35,'#598e42')}
else if(t==='pen'){fence(x,z,sz-.4,sz-.4,true);cube(x,0,z-sz*.3,2,.12,.7,'#bc9948')}
else if(t==='mine'){let lv=levelOf(b);for(let a of [-1,1]){cube(x+a*1.44,0,z,.94,2.35,3.72,pick(stone));for(let j=0;j<3;j++)cube(x+a*(1.45+rng()*.12),2.30,z+(j-1)*1.1,.82,.20+rng()*.28,.95,pick(stone))}cube(x,0,z-1.53,2.0,2.30,.72,'#747d74');cube(x,2.04,z,2.0,.62,3.7,'#91988b');cube(x,0,z-.77,1.94,2.02,.08,'#171e1b');cube(x,0,z+.52,1.94,.055,2.45,'#514a3c');for(let a of [-1,1])cube(x+a*1.04,0,z+1.68,.24,2.22,.26,lv>=3?'#697773':'#805839');cube(x,2.0,z+1.68,2.30,.28,.32,lv>=3?'#8d9b92':'#96693d');if(lv>=2){for(let j=0;j<7;j++)cube(x,.06,z-.48+j*.35,1.14,.07,.13,'#7b573b');for(let a of [-1,1])cube(x+a*.37,.13,z+.58,.07,.065,2.7,'#a3adb0');for(let a of [-1,1])cube(x+a*1.35,2.67,z-.45,.46,lv>=3?.72:.38,.53,'#89938a');cube(x,1.72,z+1.87,.25,.27,.10,'#cfab56');if(lv>=3){cube(x,2.65,z,1.45,.32,2.7,'#7e8984');for(let a of [-1,1])cube(x+a*1.05,1.20,z+1.82,.22,.12,.18,'#b9bcb1');if(b.realm==='Overworld'){cube(x+.66,.67,z-.71,.50,.49,.14,'#455454');for(let [dx,dy,sz] of [[-.12,.07,.12],[.10,-.10,.14],[.13,.13,.085]])cube(x+.66+dx,.67+dy,z-.626,sz,sz,.024,'#5dcac5')}}}}
else if(t==='redwire'){let col=isPowered(b)?'#f14b35':'#722e29';cube(x,.035,z,.24,.035,.24,col);for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(buildings().some(c=>c!==b&&complete(c)&&electrical(c)&&Math.abs(c.x-x-dx)<specs[c.type].size/2&&Math.abs(c.z-z-dz)<specs[c.type].size/2))cube(x+dx*.27,.035,z+dz*.27,dx?.52:.12,.035,dz?.52:.12,col)}
else if(t==='lever'){cube(x,.02,z,.64,.15,.64,'#83847c');let st=v.length;cube(x,.17,z,.13,.54,.13,'#ac8254');transformGeometry(st,0,0,0,0,b.on?-.6:.6,.17,z);cube(x,.18,z+.23,.14,.06,.14,b.on?'#f34332':'#622e29')}
else if(t==='redlamp'){cube(x,0,z,.32,.24,.32,'#85827a');cube(x,.24,z,.14,1.53,.14,'#685139');cube(x,1.77,z,.53,.5,.53,isPowered(b)?'#ffce66':'#725747');cube(x,2.27,z,.64,.12,.64,'#4c4537')}
else if(t==='ironfarm')ironFarmModel(b);
else if(t==='grinder')grinderModel(b);
else if(t==='sign'){cube(x,0,z,.13,1.48,.13,'#795332');cube(x,1.03,z,.92,.45,.12,'#b3844d');cube(x,1.19,z+.07,.64,.04,.03,'#e7c78b')}
else if(t==='fishdock'||t==='harbor'){cube(x,.04,z,.98,.15,.98,'#a77b49');for(let a of [-1,1])for(let c of [-1,1])cube(x+a*.39,-.25,z+c*.39,.12,.5,.12,'#755331');if(t==='fishdock'&&levelOf(b)>=2){let bx=x+.26,bz=z-.22,wide=levelOf(b)>=3?.56:.44;cube(bx,.19,bz,wide,.34,.38,'#8bafb6');cube(bx,.49,bz,wide+.06,.07,.43,'#dce9e6');cube(bx,.31,bz+.20,.12,.08,.035,'#496775');cube(bx,.25,bz-.19,wide,.055,.025,'#dce9e6')}if(t==='harbor'){cube(x,.2,z,.15,1.6,.15,'#795331');cube(x,.2+1.3,z,.65,.35,.11,'#487c91')}}
else if(t==='lamp'){lamp(x,z)}
else if(t==='well'){for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++)if(a||c)cube(x+a*.54,.03,z+c*.54,.55,.62,.55,pick(stone));cube(x,.21,z,1.05,.05,1.05,'#54aab4');for(let a of [-1,1])for(let c of [-1,1])cube(x+a*.8,.55,z+c*.8,.15,1.5,.15,'#8c5a37');for(let i=0;i<4;i++)cube(x,2+i*.18,z,2.3-i*.49,.2,2.1,'#a66a3c')}
else if(t==='tower'||t==='ballista'){for(let a of [-1,1])for(let c of [-1,1])cube(x+a*.85,0,z+c*.85,.28,3.8,.28,'#765031');for(let y of [1.6,3.1]){cube(x,y,z,2.1,.22,2.1,'#a77b49');for(let a of [-1,1]){cube(x+a,.2+y,z,.12,.5,2.0,'#a77b49');cube(x,y+.2,z+a,2,.5,.12,'#a77b49')}}cube(x,3.65,z,2.4,.22,2.4,'#958e7c');for(let a of [-1,1])for(let c of [-1,1])cube(x+a,3.9,z+c,.36,.5,.36,'#8d9081');if(t==='ballista'){cube(x,3.9,z,.4,.32,1.9,'#774a30');cube(x,4.24,z,2.1,.18,.25,'#b68c55');cube(x,4.38,z,.12,.12,2.1,'#a5a5a0')}else{cube(x,4,z,.09,1.5,.09,'#805d3c');cube(x+.45,4.7,z,.9,.58,.06,'#846ca7')}}
else if(t==='wall'){cube(x,0,z,1,1.85,1,'#81877c');for(let y of [.35,.8,1.25,1.7])cube(x,y,z,1.02,.045,1.02,'#a6aa9b');cube(x,1.85,z,.6,.3,.6,'#a2a595')}
else if(t==='gate'){for(let a of [-1,1])cube(x+a*.85,0,z,.55,2.65,.7,'#888b7e');cube(x,2.4,z,2.1,.38,.75,'#8c8e80');for(let a of [-1,1]){cube(x+a*.57,0,z-.52,.13,2.15,1.05,'#80542d');for(let i=0;i<4;i++)cube(x+a*.49,.1,z-.92+i*.25,.035,1.95,.05,'#a77d49')}}
else if(t==='nether'||t==='end'){let co=t==='nether'?'#41304f':'#536350';for(let a of [-1,1])cube(x+a*1.3,0,z,.5,3.6,.6,co);for(let y of [0,3.35])cube(x,y,z,3,.45,.6,co);cube(x,.43,z,2.1,2.9,.17,t==='nether'?'#b45deb':'#83c6ac');for(let i=0;i<10;i++)cube(x+(rng()-.5)*1.9,.5+rng()*2.8,z+.12,.08,.12,.06,t==='nether'?'#e5a1fe':'#c4ffd4')}
if(levelOf(b)>1){let l=levelOf(b),q=sz*.5-.18;
 if(t==='house'){let hd=(sz-.3)/2,upper=2.7+(l-1)*.65;for(let a of [-1,1]){windowAt(x+a*.85,upper-1.0,z+hd,false,1);cube(x+a*.9,upper-.22,z+hd+.12,.85,.12,.35,'#8c6542')}if(l===3){cube(x,upper-.9,z+hd+.19,1.9,.13,.48,'#b49365');for(let a of [-1,1])cube(x+a*.92,upper-.77,z+hd+.37,.10,.50,.09,'#795838');cube(x,upper-.32,z+hd+.37,1.9,.10,.10,'#795838');cube(x,upper+.02,z+hd+.04,.65,.50,.09,'#638477')}}
 else if(['farm','melon','treefarm','pen'].includes(t)){for(let a of [-1,1]){let X=x+a*(q-.45),Z=z-q+.45;cube(X,.10,Z,.70,.45,.62,'#b99a43');for(let k of [-1,1])cube(X+k*.20,.095,Z,.05,.47,.64,'#947032');if(a===1){cube(X,.55,Z,.66,.50,.66,'#876344');for(let k of [.60,.92])cube(X,k,Z,.70,.08,.70,'#626c67');cube(X,1.05,Z,.53,.035,.53,'#67939b')}}if(l===3){let Z=z-q+.50;for(let a of [-1,1])for(let d of [-1,1])cube(x+a*.95,.1,Z+d*.48,.13,1.6,.13,'#775439');for(let i=0;i<3;i++)cube(x,1.68+i*.14,Z,2.23-i*.32,.16,1.28,'#a97b49');cube(x,.1,Z-.49,1.75,.60,.10,'#977044');cube(x-.55,.12,Z,.55,.54,.60,'#a38350')}}
 else if(['tower','ballista','wall','gate'].includes(t)){let y=t==='wall'?2.15:t==='gate'?2.8:4.15;for(let a of [-1,1]){cube(x+a*q*.75,y,z,.28,.32+l*.12,.28,'#a3a69c');if(l===3)cube(x+a*q*.75,y+.55,z,.32,.13,.32,'#6a7773')}}
 else if(t==='lamp'){cube(x,2.4,z,.55,.12,.55,'#a8a18b');if(l===3){cube(x,.2,z,.45,.24,.45,'#80877e');cube(x,1.6,z,.24,.12,.24,'#b9a16e')}}
 else if(t!=='civic'&&t!=='storage'&&t!=='barracks'){for(let a of [-1,1]){cube(x+a*q,.05,z+q,.36,.35*l,.36,'#8f958c');if(l===3)cube(x+a*q,.35*l,z+q,.43,.13,.43,'#baad91')}}
 }if(b.upgrade)constructionTape(b);if(b.hp<70){for(let i=0;i<6;i++)cube(x+(rng()-.5)*sz,0,z+(rng()-.5)*sz,.35,.22,.4,'#544e45')}yOffset=0}
const ROAD_TYPES=new Set(['road','cobble','quartz']);
let roadLookupCache=null;function roadLookup(){if(roadLookupCache?.state===S&&roadLookupCache.rev===navRevision&&roadLookupCache.realm===R())return roadLookupCache;const roads=new Map(),pending=new Map(),doors=new Map();for(const r of S.roads)if(onrealm(r))roads.set(r.x+','+r.z,r);for(const b of buildings()){
 if(b.hp>0&&ROAD_TYPES.has(b.type)){pending.set(b.x+','+b.z,b);continue}
 if(!complete(b)||specs[b.type]?.cat==='Roads'||['pen','farm','melon','orchard','wall','gate'].includes(b.type))continue;
 const a=(b.rotation||0)*Math.PI/2,dx=Math.round(Math.sin(a)),dz=Math.round(Math.cos(a)),q=specs[b.type].size/2;
 for(const p of entranceRoadTiles(b)){const key=p.x+','+p.z,r=roads.get(key);
  if(!r||!ROAD_TYPES.has(r.type))continue;
  const length=dx?(p.x-b.x)*dx-q:(p.z-b.z)*dz-q;
  if(length>=.44&&length<=1.12)doors.set(key,{dx,dz,length,cx:b.x,cz:b.z});
 }
}return roadLookupCache={state:S,rev:navRevision,realm:R(),roads,pending,doors}}function roadNeighbor(x,z){let m=roadLookup(),k=x+','+z,r=m.roads.get(k);return r&&ROAD_TYPES.has(r.type)?r:m.pending.get(k)}
function stairDirection(r){if(!ROAD_TYPES.has(r.type))return null;let y=ground(r.x,r.z),options=[];for(let [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){let x=r.x+dx,z=r.z+dz,rise=ground(x,z)-y;if(!inside(x,z)||!own(x,z)||wet(x,z)||rise<.24||rise>1.05||!roadNeighbor(x,z))continue;options.push({dx,dz,rise})}return options.sort((a,b)=>b.rise-a.rise)[0]||null}
const ROAD_GROUND_ART={
 road:['#8e7654','#978161','#8a7355','#a28b69','#9a8160'],
 cobble:['#586261','#82928e','#929f9a','#74847f','#a5b0a6'],
 quartz:['#aaa69c','#d6d2ca','#ede8e0','#dfddd5','#f5f1e9']
};
function roadLanding(r,y){
 const {x,z,type}=r,col=ROAD_GROUND_ART[type],roads=roadLookup().roads;
 const linked=(dx,dz)=>{let q=roads.get((x+dx)+','+(z+dz));return !!q&&(ROAD_TYPES.has(q.type)||isBridge(q.type));};
 const left=linked(-1,0)?-.5:-.393,right=linked(1,0)?.5:.393,near=linked(0,-1)?-.5:-.393,far=linked(0,1)?.5:.393;
 // Matching insets create a clear connected strip across corners/tees and preserve full-width joins.
 const cx=x+(left+right)*.5,cz=z+(near+far)*.5,w=right-left,d=far-near;
 cube(cx,y+.006,cz,w,.026,d,col[0]);
 if(type==='road'){
  // Broken, compact soil flecks, never long parallel boards or tile seams.
  for(let i=0;i<5;i++){
   const px=hash(x*13+i,z,116),pz=hash(x,z*13+i,117),sw=.035+hash(x+i,z,118)*.115,sd=.025+hash(x+i,z,119)*.095;
   cube(cx+(px-.5)*(w-.19),y+.032,cz+(pz-.5)*(d-.19),sw,.004,sd,col[1+i%4]);
  }
 }else if(type==='quartz'){
  for(let a of [-1,1])for(let b of [-1,1])cube(cx+a*w/4,y+.033,cz+b*d/4,w/2-.021,.011,d/2-.019,col[1+Math.floor(hash(x*5+a,z*5+b,111)*4)]);
 }else{
  for(let row=0;row<3;row++){
   const flip=hash(x,z+row,113)>.5,split=flip?[.26,.32,.42]:[.42,.30,.28];let off=0;
   for(let i=0;i<3;i++){const f=split[i];
    cube(cx-w/2+(off+f/2)*w,y+.033,cz+(row-1)*d/3,f*w-.020,.010,d/3-.022,col[1+Math.floor(hash(x*5+i,z*5+row,114)*4)]);
    off+=f;
   }
  }
 }
}
function roadDoorstep(r,y){
 const door=roadLookup().doors.get(r.x+','+r.z);
 if(!door)return;
 const {dx,dz,length,cx,cz}=door,start=.28,mid=(start+length)*.5,col=ROAD_GROUND_ART[r.type];
 const x=r.x-dx*mid+(dx?0:clamp(cx-r.x,-.25,.25)),z=r.z-dz*mid+(dz?0:clamp(cz-r.z,-.25,.25));
 cube(x,y+.013,z,dx?length-start:.57,.026,dz?length-start:.57,col[0]);
 cube(x,y+.039,z,dx?length-start-.014:.53,.006,dz?length-start-.014:.53,col[1]);
}
function roadSurface(r){let x=r.x,z=r.z,y=ground(x,z),st=stairDirection(r),colors=r.type==='road'?['#a88754','#b39565','#ae8e58','#9d7e4e']:r.type==='cobble'?['#82877d','#9da096','#737b73','#a9aaa0']:['#dfdbcd','#f0ede2','#c9c7bf','#e7e2d6'];stableSeed(x,z,72);yOffset=0;
 if(st){let {dx,dz,rise}=st;for(let i=0;i<4;i++){let p=(i+.5)/4-.5,top=rise*(i+1)/4;cube(x+dx*p,y-.012,z+dz*p,dx?.25:1,top+.034,dz?.25:1,pick(colors));for(let j=0;j<3;j++){let u=(j-1)/3;cube(x+dx*p+dz*u,y+top+.023,z+dz*p+dx*u,dx?.245:.32,.012,dz?.245:.32,pick(colors))}}}
 else {roadLanding(r,y);roadDoorstep(r,y);}
 yOffset=0}
function roadStepHeight(x,z){let X=Math.round(x),Z=Math.round(z),r=roadLookup().roads.get(X+','+Z);if(!r||!ROAD_TYPES.has(r.type))return null;let st=stairDirection(r);return st?ground(X,Z)+st.rise*Math.min(1,Math.max(0,Math.floor(((x-X)*st.dx+(z-Z)*st.dz+.5)*4)+1)/4)+.045:null}
const SCENERY_KEYS=Array.from({length:16},(_,i)=>'scenery'+i),SCENE_SLOTS=['terrain','objects',...SCENERY_KEYS,'water','dynamic','placement','bridgeGhost'];
let sceneryState=null,sceneryRevision=-1,sceneryDetail='',sceneryRealm='',scenerySignatures=[],sceneryRenderer=null;
let sceneryTreeLOD=new Map();
function sceneryChunk(n){return Math.min(3,Math.floor((n.x-MIN)/(WORLD_SIZE/4)))*4+Math.min(3,Math.floor((n.z-MIN)/(WORLD_SIZE/4)))}
function sceneryNode(n,y,lod,stage){stableSeed(n.x,n.z,17);if(n.type==='wood'){let pink=hash(n.x,n.z,3)<.09;if(lod===2||stage<3)treeModel(n.x,n.z,y,pink,stage);else{stableSeed(n.x,n.z,33);let height=2.65+rng()*1.1,width=.36+rng()*.13,c=pink?'#cc759e':'#4d7d39',top=pink?'#e3a0ba':'#608b41';yOffset=y;cube(n.x,0,n.z,width,height,width,'#805536');if(lod===1){cube(n.x,height-.85,n.z,2.12,.50,1.42,c);cube(n.x,height-.85,n.z,1.42,.50,2.12,c);cube(n.x,height-.37,n.z,1.75,.49,1.75,top);cube(n.x,height+.1,n.z,.85,.48,.85,top)}else{cube(n.x,height-.85,n.z,2.0,.99,2.0,c);cube(n.x,height+.1,n.z,1.05,.48,1.05,top)}yOffset=0}}else{yOffset=y;if(n.type==='stone'||n.type==='redstone')depositModel(n,lod===2);else if(n.type==='food')berryShrub(n,lod===2);else if(n.type==='animals'){}else crystal(n.x,n.z,.6+rng()*.5,n.type==='quartz'?'#e1d2c0':n.type==='gems'?'#93c7e0':'#b17b5b');yOffset=0}}
function updateScenery(next,force=false){
 const detail=treeView?.key||0,realm=R();
 if(!force&&next===sceneryRenderer&&sceneryState===S&&sceneryRevision===navRevision&&sceneryDetail===detail&&sceneryRealm===realm)return;
 const worldChanged=sceneryState!==S||sceneryRealm!==realm,reset=force||next!==sceneryRenderer||worldChanged;
 const view=treeView||{eye:eyePosition(),height:canvas.clientHeight||1};
 const lists=SCENERY_KEYS.map(()=>[]),roads=new Set(S.roads.filter(onrealm).map(r=>r.x+','+r.z)),nextLOD=new Map();
 for(const n of makeNodes(realm)){
  if(n.type==='animals'||resourceHidden(n)||(S.depleted[n.id]&&n.type!=='wood')||blocked(n.x,n.z)||roads.has(n.x+','+n.z))continue;
  const y=ground(n.x,n.z),wood=n.type==='wood',stage=wood?growStage(n):0;
  const previous=worldChanged?undefined:sceneryTreeLOD.get(n.id);
  const small=['food','stone','redstone'].includes(n.type);
  const px=wood||small?BlockshireTreeLOD.projectedSize(n.x,y+(wood?2:.5),n.z,view):0;
  const lod=wood?BlockshireTreeLOD.detail(px,previous):small&&px>=(previous===2?81:108)?2:0;
  if(wood||small)nextLOD.set(n.id,lod);
  lists[sceneryChunk(n)].push({n,y,stage,lod})
 }
 for(let i=0;i<lists.length;i++){
  const list=lists[i],signature=list.map(({n,y,stage,lod})=>n.id+':'+y+':'+stage+(n.type!=='wood'||stage>=3?':'+lod:'')).join('|');
  if(reset||signature!==scenerySignatures[i]){
   next.update(SCENERY_KEYS[i],batches(()=>{for(const {n,y,stage,lod} of list)sceneryNode(n,y,lod,stage)}));
   scenerySignatures[i]=signature
  }
 }
 sceneryTreeLOD=nextLOD;sceneryRenderer=next;sceneryState=S;sceneryRevision=navRevision;sceneryDetail=detail;sceneryRealm=realm
}

let buildingMeshCache=new Map(),buildingMeshState=null,buildingMeshTerrain=null;function cachedBuilding(b){let safe=['house','hall','storage','lumber','forge','market','barracks','wall','tower','ballista','well','grinder'].includes(b.type)&&complete(b)&&!b.upgrade&&!b.fire;if(!safe){modelBuilding(b);return}let key=[b.type,b.x,b.z,b.rotation,levelOf(b),b.hp,b.realm,b.style].join('|')+(b.type==='grinder'?(isPowered(b)?'|powered':'|unpowered'):''),old=buildingMeshCache.get(b.id);if(old?.key===key){for(let i=0;i<old.data.length;i++)v.push(old.data[i]);return}let start=v.length;modelBuilding(b);buildingMeshCache.set(b.id,{key,data:new Float32Array(v.slice(start))})}
function worldObjects(){let terrain=JSON.stringify(S.terrainEdits||{});if(buildingMeshState!==S||buildingMeshTerrain!==terrain){buildingMeshCache.clear();buildingMeshState=S;buildingMeshTerrain=terrain}let ids=new Set(S.buildings.map(b=>b.id));for(let id of buildingMeshCache.keys())if(!ids.has(id))buildingMeshCache.delete(id);return batches(()=>{drawDiscoveries();drawPathWorkTape();drawBridgeWorkTape();stableSeed(0,0,105);if(moveId!=='town')camp();for(let r of S.roads.filter(onrealm)){stableSeed(r.x,r.z,72);yOffset=r.type==='bridge'?Math.max(0,ground(r.x,r.z)):ground(r.x,r.z);if(isBridge(r.type)){bridgeSurface(r);continue}roadSurface(r)}for(let b of buildings())if(b.id!==moveId&&!(moveId==='town'&&b.type==='civic'))cachedBuilding(b);if(S.merchant>S.elapsed){yOffset=ground(2,0);cube(2,0,0,1.4,.9,.85,'#91704c');cube(2,1.65,0,1.65,.15,1.05,'#6f94a3');for(let a of [-1,1])for(let b of [-1,1])cube(2+a*.6,.8,b*.35,.09,.9,.09,'#755538');yOffset=0}})}
// Articulated voxel characters: local-space limbs rotate about joints; heading follows movement.
const actorUniforms={Woodcutter:'#98704b',Miner:'#647e94',Hauler:'#8b7656',Farmer:'#bea065',Fisher:'#4c8691',Builder:'#b87748',Forager:'#71954a',Herder:'#8c6c94',Smith:'#696967',Firefighter:'#b7553b',Mayor:'#354f80','Market Seller':'#51715d'};
const actorSkins=['#edc6a1','#d6a17b','#a66e4e','#865539','#c58b64'],actorHair=['#60422c','#342a26','#b18a4f','#855038','#a69a87'];
// Match the existing rod's grip and shoulder transforms so the line stays on its tip.
const fisherMotion=matchMedia('(prefers-reduced-motion: reduce)');
function fishingRodTip(x,y,z,a,shoulder){
 const fromGripY=1.81-.61,fromGripZ=.115-.085;
 const ry=.61+fromGripY*Math.cos(1.10)-fromGripZ*Math.sin(1.10)-1.04;
 const rz=.085+fromGripY*Math.sin(1.10)+fromGripZ*Math.cos(1.10);
 const yy=1.04+ry*Math.cos(shoulder)-rz*Math.sin(shoulder),zz=ry*Math.sin(shoulder)+rz*Math.cos(shoulder);
 return [x+.35*Math.cos(a)+zz*Math.sin(a),y+yy,z-.35*Math.sin(a)+zz*Math.cos(a)];
}
function fishingThread(a,b,sag){
 let previous=a,n=qualityMode==='Low'?2:4;
 for(let j=1;j<=n;j++){
  const t=j/n,point=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t];
  const dx=point[0]-previous[0],dy=point[1]-previous[1],dz=point[2]-previous[2],h=Math.hypot(dx,dy,dz);
  if(h>.001){
   const q=v.length;
   cube(0,-h/2,0,.028,h,.028,'#c2cec1');
   transformGeometry(q,(point[0]+previous[0])*.5,(point[1]+previous[1])*.5,(point[2]+previous[2])*.5,Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy));
  }
  previous=point;
 }
}
function fishingVisual(w,x,base,z,yaw,shoulder){
 const b=assignedWorkplace(w),d=b&&shoreDirection(b.x,b.z);
 if(!d)return;
 yOffset=0;
 const [dx,dz]=d,tip=fishingRodTip(x,base,z,yaw,shoulder);
 const reel=w.fishStage==='reeling',gentle=fisherMotion.matches;
 const p=reel?clamp(w.timer/1.05,0,1):gentle?1:clamp(w.timer/.56,0,1);
 const ease=p*p*(3-2*p),reach=1.17;
 const bx=b.x+dx*reach,bz=b.z+dz*reach;
 let fx=bx,fy=-.45,fz=bz;
 if(reel){
  const inwards=ease*.88;fx=bx+(tip[0]-bx)*inwards;fz=bz+(tip[2]-bz)*inwards;
  fy=-.45+(tip[1]+.34)*ease*.86+(gentle?0:Math.sin(p*Math.PI)*.4);
 }else if(p<1){
  fx=tip[0]+(bx-tip[0])*ease;fz=tip[2]+(bz-tip[2])*ease;
  fy=tip[1]+(-.45-tip[1])*ease+Math.sin(p*Math.PI)*.62;
 }else if(!gentle)fy+=Math.sin(S.elapsed*5)*.026;
 fishingThread(tip,[fx,fy,fz],reel?.035:p<1?.10:.22);
 cube(fx,fy-.03,fz,.085,.115,.085,'#dd7561');
 cube(fx,fy-.047,fz,.088,.043,.088,'#eee1c1');
 if(reel){
  // A fish is shown only during the simulation's genuine reeling stage.
  const start=v.length,tail=v.length;
  cube(0,-.04,-.205,.19,.11,.125,'#6297a1');
  transformGeometry(tail,0,0,0,0,0,0,-.14,gentle?0:.4*Math.sin(w.timer*45));
  cube(0,-.11,-.012,.18,.17,.37,'#7faeb2','#638e9f');
  cube(0,-.14,.027,.123,.07,.28,'#e4dac0');
  cube(.094,-.018,.106,.012,.035,.038,'#253d44');
  cube(-.094,-.018,.106,.012,.035,.038,'#253d44');
  transformGeometry(start,fx,fy-.185,fz,Math.atan2(dx,dz),-.65+(gentle?0:.18*Math.sin(w.timer*24)));
 }
 if(!gentle&&(!reel&&p>.9&&w.timer<.75||reel&&p<.2)){
  const splash=reel?p/.2:(w.timer-.51)/.24;
  for(let j=0;j<4;j++){
   const a=j*Math.PI/2+.55,r=.045+clamp(splash,0,1)*.39;
   cube(bx+Math.cos(a)*r,-.47+Math.sin(Math.PI*clamp(splash,0,1))*.14,bz+Math.sin(a)*r,.039,.045,.039,'#abcdd1');
  }
 }
}
const MINER_LENS_LIMIT=6,MINER_LENS_RANGE_SQ=14*14;
function minerLensColor(w,rest,x,y,z){
 const eye=dynamicView?.eye;
 if(!eye||rest||w.sleepState||w.insideMineId||w.insideMayorHall||w.regionalDuty||w.kind||w.hp<=0||
    !graphics.bloom||qualityMode==='Low'||!lampsOn()||((dynamicCounts.minerLenses||0)>=MINER_LENS_LIMIT)||
    !(w.phase==='work'||w.phase==='return'||w.target||w.mineEntry))return '#fff3be';
 const dx=x-eye[0],dy=y+1.69-eye[1],dz=z-eye[2];
 if(dx*dx+dy*dy+dz*dz>MINER_LENS_RANGE_SQ||!dynamicVisible(x,z,0))return '#fff3be';
 dynamicCounts.minerLenses=(dynamicCounts.minerLenses||0)+1;
 // Recolour the existing lens for the shared warm-emission material. No point light or extra geometry.
 return '#f7ca7b';
}
const RAIN_CAPE_LIMIT=8,FOG_LENS_LIMIT=4;
let weatherProps=null;
function sampleWeatherProps(){
 const detail=graphicsLevel('weatherProps');
 if(detail==='off'||qualityMode==='Auto'&&adaptiveActorBudget<=18||R()!=='Overworld'||!dynamicView)return null;
 const weather=ambientWeather(),fog=graphicsLevel('fog')==='off'?0:weather.fog;
 return weather.rain>.12||fog>.12?{rain:weather.rain,fog,rainLimit:detail==='low'?4:RAIN_CAPE_LIMIT,fogLimit:detail==='low'?2:FOG_LENS_LIMIT}:null;
}
function rainCapeVisible(w,x,y,z,rest){
 if(!weatherProps||weatherProps.rain<=.12||rest||w.sleepState||w.kind||w.hp<=0||w.mineEntry||w.insideMineId||w.insideMayorHall||w.boatTrip||w.regionalDuty||
   ['Hauler','Forager','Archer','Mayor'].includes(w.role)||!w.target&&w.phase!=='work'&&w.phase!=='return'&&!w.clearOrder||
   (dynamicCounts.rainCapes||0)>=weatherProps.rainLimit)return false;
 const eye=dynamicView.eye,dx=x-eye[0],dy=y+.9-eye[1],dz=z-eye[2];
 if(dx*dx+dy*dy+dz*dz>18*18||!dynamicVisible(x,z,0))return false;
 dynamicCounts.rainCapes=(dynamicCounts.rainCapes||0)+1;return true;
}
function drawFogLanternGlass(){
 if(!weatherProps||weatherProps.fog<=.12||!graphics.bloom)return;
 let count=0;
 function glass(x,y,z){
  const eye=dynamicView.eye,dx=x-eye[0],dy=y+2-eye[1],dz=z-eye[2];
  if(dx*dx+dy*dy+dz*dz>26*26||!dynamicVisible(x,z,0))return;
  // Just a warm glass surface in the existing lantern; no light or shadow source.
  yOffset=0;cube(x,y+1.982,z,.356,.25,.356,'#f0c786');count++;
 }
 if(moveId!=='town'){const p=civicCore()?townLocal(1.38,1.32):townLocal(-1.5,.8);glass(p.x,townHeight(),p.z)}
 for(const b of buildings()){if(count>=weatherProps.fogLimit)break;if(b.type==='lamp'&&complete(b)&&b.id!==moveId)glass(b.x,foundationHeight(b.x,b.z,specs.lamp.size),b.z)}
 dynamicCounts.fogLenses=count;
}
let actorOverlayFrame=null;
function noteActorOverlay(w,start){
 const frame=actorOverlayFrame,kind=w===S.trader?'trader':'worker';
 if(!frame||(!tutorialWorldPoint?.actor||tutorialWorldPoint.p!==w)&&!(selected?.kind===kind&&selected.id===w.id))return;
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=start;i<v.length;i+=9)for(let j=0;j<3;j++){const a=v[i+j];lo[j]=Math.min(lo[j],a);hi[j]=Math.max(hi[j],a)}
 if(Number.isFinite(lo[0]))frame.bounds.set(w,{lo,hi})
}
function actorOverlayBounds(w){
 if(actorOverlayFrame?.state!==S||actorOverlayFrame.realm!==R()||w.sleepState==='indoors'||w.insideMineId||w.insideMayorHall)return null;
 return actorOverlayFrame.bounds.get(w)||null
}
const poseCache=new Map();function actor(w,now,station=null,rest=0){if(w.kind!=='raid')ensureIdentity(w);let actorStart=v.length,key=(w.kind||'worker')+w.id,old=poseCache.get(key),moving=!rest&&(w.kind==='visitor'?w.moving:speed>0&&S.elapsed-(w.movedAt??-100)<.14&&!station),working=!rest&&speed>0&&!moving&&(w.phase==='work'||w.role==='Builder'&&S.elapsed-(w.workingAt??-99)<.16||w.role==='Smith'&&w.route?.length===0||w.role==='Firefighter'&&w.route?.length===0),heading=w.angle||0,attacking=S.elapsed-(w.attackAt??-99)<.5;if(attacking&&Number.isFinite(w.attackAngle))heading=w.attackAngle;if(working&&w.role!=='Builder'&&w.target)heading=Math.atan2(w.target.x-w.x,w.target.z-w.z);if(station){let e=nearest(station,S.events.filter(e=>e.realm===R()&&e.hp>0));if(e)heading=Math.atan2(e.x-station.x,e.z-station.z)}let x=rest?0:station?station.x:w.x,z=rest?0:station?station.z:w.z,entry=!rest&&w.mineEntry&&buildings().find(b=>b.id===w.mineEntry.id&&complete(b));if(entry){let p=buildingEntrance(entry,-.85),f=clamp(w.mineEntry.progress||0,0,1);x+=(p.x-x)*f;z+=(p.z-z)*f}let gy=rest?0:station?ground(x,z)+3.9:entry?foundationHeight(entry.x,entry.z,specs[entry.type].size):w.herd?herderHeight(w):['Guard','Archer'].includes(w.role)?guardGround(x,z):supportHeight(x,z,.33);let dt=old?clamp(now-old.t,0,.12):.04,a=rest?0:old?old.a+Math.atan2(Math.sin(heading-old.a),Math.cos(heading-old.a))*Math.min(1,dt*15):heading,base=w.kind==='visitor'?w.y:gy;if(!rest)poseCache.set(key,{a,y:base,t:now,x,z});let phase=(w.walkDistance||0)*6.8, swing=moving?Math.sin(phase)*.59:0, bob=moving?Math.abs(Math.cos(phase))*.035:0, work=working?(w.role==='Fisher'?(w.fishStage==='reeling'?-0.65-1.15*Math.sin(Math.PI*clamp(w.timer/1.05,0,1)):-.65):-.65-.72*Math.sin(S.elapsed*7)):0;let military=['Guard','Archer'].includes(w.role),shirt=w.kind==='trader'?'#345e91':w.kind==='raid'?(w.mobType==='zombie'?'#497d64':w.mobType==='skeleton'?'#c9c5b3':'#824b43'):military?w.equip?'#a4b5bf':'#68796b':actorUniforms[w.role]||'#b7a27d',skin=w.mobType==='zombie'?'#79965d':w.mobType==='skeleton'?'#ddd8c5':actorSkins[w.skinTone??w.id%5],hair=actorHair[w.hairColor??w.id%5];let co=Math.cos(a),si=Math.sin(a);yOffset=0;
function part(X,Y,Z,W,H,D,C,pivot=null,rot=0){let start=v.length;cube(X,Y,Z,W,H,D,C);let cr=Math.cos(rot),sr=Math.sin(rot);for(let i=start;i<v.length;i+=9){let lx=v[i],ly=v[i+1],lz=v[i+2],nx=v[i+3],ny=v[i+4],nz=v[i+5];if(pivot){let yy=ly-pivot[0],zz=lz-pivot[1];ly=pivot[0]+yy*cr-zz*sr;lz=pivot[1]+yy*sr+zz*cr;let nY=ny*cr-nz*sr;nz=ny*sr+nz*cr;ny=nY}v[i]=x+lx*co+lz*si;v[i+1]=base+ly+bob;v[i+2]=z-lx*si+lz*co;v[i+3]=nx*co+nz*si;v[i+4]=ny;v[i+5]=-nx*si+nz*co}}
// Leave real depth between the animated boot and trouser faces, and between the belt and torso.
for(let side of [-1,1]){let p=[.55,0],r=rest?(side===1?.09:.05)*rest:side*swing;part(side*.135,.10,0,.23,.45,.26,'#474e4e',p,r);part(side*.135,.015,.025,.25,.15,.365,'#624b36',p,r);if(military&&w.equip)part(side*.135,.18,.08,.25,.27,.19,'#a2aeb5',p,r)}part(0,.53,0,.53,.59,.32,shirt);
const adultVillager=w.kind!=='raid'&&w.kind!=='trader'&&w.kind!=='visitor'&&!isChild(w),
      fittedTunic=adultVillager&&w.gender==='female'&&!(military&&w.equip);
// A visual-only body profile, independent of hair, profession and saved identity data.
const build=fittedTunic?(((Math.imul(w.id,0x9e3779b1)>>>0)^((w.id>>>2)*17))>>>0)%3:1,
      front=build===0?.181:build===1?.196:.212,
      tunicWidth=build===0?.386:build===1?.426:.458;
if(fittedTunic){
 // Shoulders, body and hem overlap; a shallow contour is built into the fabric.
 part(0,.731,.155,tunicWidth-.020,.123,2*(front-.159),shirt);
 part(0,.812,.154,tunicWidth,.147,2*(front-.154),shirt);
 part(0,.948,.149,tunicWidth-.034,.083,2*(front-.154),shirt);
 if(w.role==='Idle'||w.role==='Mayor'){
  part(0,.980,front,.236,.042,.016,['#b7866b','#99aaa1','#c2a275'][w.hairStyle%3]);
  part(0,.925,front+.005,.054,.048,.018,'#d2b677');
 }
}else part(0,.65,.167,.38,.37,.024,military&&w.equip?'#8598a6':shirt);for(let q of [-1,1]){
 const strap=military&&w.equip?'#62737f':'#72553d';
 if(fittedTunic&&w.role!=='Builder'){
  part(q*.143,.69,.161,.037,.067,.025,strap);
  part(q*.143,.750,front-.006,.037,.069,.021,strap);
  part(q*.143,.811,front+.002,.037,.225,.021,strap);
 }else if(!fittedTunic)part(q*.155,.69,.185,.045,.35,.025,strap);
 part(q*.195,.97,.03,.115,.12,.34,shirt);
}part(0,.55,0,.56,.105,.38,'#5d4533');
if(adultVillager&&rainCapeVisible(w,x,base+bob,z,rest)){
 // Short waxed shoulder cape; the profession's sleeves, headwear and hand props remain visible.
 const cape=w.id%2?'#52625a':'#687253',trim=w.id%2?'#67766a':'#808565';
 part(0,.535,-.196,.565,.505,.072,cape);
 part(0,.983,-.075,.586,.087,.342,trim);
} part(0,.57,.194,.11,.075,.035,'#d9b66d');part(0,1.10,0,.19,.12,.19,skin);const headStart=v.length;part(0,1.18,0,.43,.43,.40,skin);const sculpted=adultVillager&&w.gender==='female'&&!(military&&w.equip);
if(!sculpted){
 part(0,1.53,0,.46,.12,.43,military&&w.equip?'#83939d':hair);
 part(0,1.30,-.19,.44,.24,.06,hair);
}
if(sculpted){
 // The crown covers the entire head top. The swept edge and side locks overlap it;
 // keep the lower front open for eyes and the side open around the ear.
 const side=w.id%2?-1:1,style=w.hairStyle%3,tie=['#926454','#897c52','#617d75'][w.id%3];
 part(0,1.516,-.012,.458,.119,.445,hair);
 part(-side*.034,1.60,-.026,.360,.055,.345,hair);
 part(side*.064,1.489,.178,.319,.077,.099,hair);
 part(side*.148,1.455,.171,.148,.064,.099,hair);
 part(0,1.314,-.202,.444,.255,.103,hair);
 for(const q of [-1,1])part(q*.193,1.435,-.041,.083,.133,.286,hair);
 if(style===0){
  // A small bun tucked into the back rather than suspended behind the head.
  part(side*.055,1.377,-.275,.220,.166,.167,hair);
  part(side*.055,1.411,-.338,.145,.101,.081,hair);
 }else if(style===1){
  // Full neck-length bob, lower at the back with stepped curled ends.
  part(0,1.155,-.208,.435,.242,.104,hair);
  for(const q of [-1,1]){
   part(q*.191,1.230,-.104,.088,.260,.201,hair);
   part(q*.171,1.159,-.166,.108,.112,.153,hair);
  }
 }else{
  // Side braid grown from the nape. Broad voxel segments merge into one silhouette.
  part(side*.140,1.213,-.233,.163,.169,.159,hair);
  part(side*.177,1.109,-.218,.139,.146,.138,hair);
  part(side*.198,1.042,-.188,.111,.114,.116,hair);
  part(side*.198,1.071,-.188,.115,.027,.120,tie);
 }
}else if(!military||!w.equip){if(w.gender==='female'){
 part(0,1.14,-.205,.45,.39,.095,hair);
 if(w.hairStyle===0){
  part(0,1.47,-.255,.24,.21,.20,hair);part(0,1.26,-.30,.13,.21,.13,hair);
  if(adultVillager&&!rest)part(0,1.454,-.296,.156,.043,.153,'#b59b66');
 }else if(w.hairStyle===1){
  for(let q of [-1,1])part(q*.207,1.17,-.04,.085,.32,.31,hair);
  if(adultVillager&&!rest)part(.175,1.465,.139,.103,.056,.049,'#c1a86f');
 }else{
  part(0,.93,-.23,.19,.31,.15,hair);part(0,1.12,-.29,.2,.095,.17,'#ad986d');
  if(adultVillager&&!rest)part(.022,.925,-.264,.155,.092,.121,hair);
 }
}else if(w.hairStyle===1){part(0,1.20,.218,.20,.08,.04,hair);part(0,1.165,.195,.24,.055,.065,hair)}}for(let side of [-1,1]){
 if(rest>.48)part(side*.105,1.399,.208,.075,.020,.022,'#594239');
 else{part(side*.105,1.38,.204,.075,.065,.022,'#e9dfc8');part(side*.092,1.39,.219,.036,.044,.016,'#35463d')}
 part(side*.23,1.32,0,.08,.12,.13,skin);
}
part(0,1.28,.224,.095,.12,.09,skin);part(0,1.225,.209,sculpted?.096:.12,sculpted?.018:.025,.019,'#865c47');
if(rest)for(let i=headStart;i<v.length;i+=9)v[i+2]+=.125*rest;
if(!rest){
if(military&&w.equip){part(0,.73,.17,.48,.33,.08,'#c1c9cb');part(0,1.49,.11,.49,.13,.39,'#aab6bb');part(0,1.31,-.18,.47,.19,.085,'#8798a2')}if(w.role==='Farmer'){part(0,1.55,0,.75,.065,.69,'#bda15e');part(0,1.62,0,.43,.15,.42,'#d8bd79');part(0,1.62,.214,.44,.045,.025,'#876c3e')}else if(w.role==='Herder'){part(0,1.55,0,.61,.08,.60,'#745941');part(0,1.63,0,.43,.18,.43,'#9a7957');part(0,.65,fittedTunic?front+.012:.19,.43,.34,.06,'#c1b199');part(.25,.59,.12,.15,.18,.17,'#a7895d')}else if(w.role==='Forager'){part(0,1.51,0,.48,.18,.48,'#6b8949');part(0,1.49,.24,.45,.06,.25,'#8da864');part(0,.62,-.23,.34,.32,.21,'#a68a52')}
if(w.role==='Miner'){part(0,1.55,0,.57,.075,.55,'#e4b82e');part(0,1.625,-.015,.49,.16,.47,'#f2c533');part(0,1.785,-.015,.37,.045,.34,'#ffda54');part(0,1.67,.253,.18,.15,.085,'#586264');part(0,1.69,.305,.115,.105,.045,minerLensColor(w,rest,x,base+bob,z))}
if(w.role==='Builder'){
 const cap=w.gender==='female'&&fittedTunic;
 part(0,1.56,cap?-.026:0,cap?.523:.59,.08,cap?.478:.54,'#a96b37');
 part(0,1.634,cap?-.025:0,cap?.435:.46,.125,.43,'#bb864e');
 if(fittedTunic){
  // A centred canvas work bib follows the tunic instead of two thick blocks.
  // The leather tool pouch hangs from the belt behind the swinging arm.
  part(0,.633,front-.044,tunicWidth-.055,.235,.092,'#987754');
  part(0,.834,front-.008,tunicWidth-.118,.160,.033,'#a88864');
  part(0,.677,front+.006,.174,.080,.017,'#866749');
  for(const q of [-1,1])part(q*.092,.982,front-.017,.038,.056,.024,'#987754');
  part(.226,.529,-.146,.119,.130,.115,'#6f5038');
  // Let a short seeded lock emerge beneath the brim without masking the eye or ear.
  const side=w.id%2?-1:1,h=w.hairStyle%3;
  part(side*.204,h===1?1.278:1.338,-.153,.072,h===1?.179:.111,.143,hair);
 }else for(const q of [-1,1]){part(q*.19,.60,.20,.11,.42,.05,'#d69d58');part(q*.22,.51,.10,.14,.17,.18,'#6f5038')}
}
if(w.role==='Woodcutter'){part(0,1.54,0,.50,.16,.49,'#784c39');part(0,1.50,.22,.49,.065,.22,'#8c5d43');for(let j=0;j<3;j++)part(0,.65+j*.13,fittedTunic&&j>0?front+.010:.187,.48,.045,.032,'#654b3b');part(.18,.58,.21,.085,.43,.035,'#b08d5e')}
if(w.role==='Fisher'){part(0,1.54,0,.64,.07,.58,'#527885');part(0,1.61,0,.46,.13,.44,'#71959c');part(0,.70,fittedTunic?front+.008:.19,.42,.32,.035,'#c1a879')}
if(w.role==='Hauler'){part(0,1.54,0,.53,.15,.50,'#8d7250');part(0,1.51,.22,.50,.06,.24,'#b29467');part(0,.59,-.24,.44,.49,.23,'#977646');for(let a of [-1,1])part(a*.17,.60,.19,.07,.44,.04,'#ccb07e')}
if(w.role==='Smith'){part(0,.51,fittedTunic?front+.008:.204,.43,.52,.055,'#4e4138');part(0,1.51,0,.47,.13,.46,'#6e6659');part(0,1.39,.23,.43,.12,.065,'#555c58');for(let a of [-1,1])part(a*.108,1.41,.27,.15,.085,.025,'#a19b7d')}
if(w.role==='Firefighter'){part(0,1.54,0,.63,.08,.57,'#b43c30');part(0,1.62,0,.47,.17,.45,'#d25540');part(0,1.65,.25,.13,.12,.06,'#d8b659');part(0,.73,.19,.50,.08,.045,'#e6c36d')}
if(w.role==='Guard'&&!w.equip){part(0,1.54,0,.53,.16,.48,'#798681');part(0,1.47,-.20,.49,.19,.08,'#697771')}
if(w.role==='Archer'){part(0,1.53,0,.53,.17,.48,'#4a6a4a');part(0,1.31,-.23,.50,.26,.12,'#4a6a4a');part(.17,.60,-.27,.23,.69,.23,'#87623e');for(let i=0;i<3;i++)part(.10+i*.08,1.29,-.27,.04,.24,.04,'#d2bd83')}
if(w.kind==='trader'){part(0,1.53,0,.53,.16,.5,'#345e91');part(0,1.30,-.23,.5,.34,.13,'#345e91');part(0,1.11,.18,.49,.075,.055,'#d9b66d');part(0,.55,-.245,.46,.47,.23,'#8a643f');part(0,1.04,-.25,.49,.1,.25,'#b39362');for(let side of [-1,1])part(side*.16,.62,.174,.06,.43,.035,'#c6a15b');part(.26,.61,-.19,.14,.19,.16,'#b99250')}
}
// Tools use the exact same shoulder transform as the gripping hand.
const cargo=!rest&&carriedKind(w);
let role=w.role,huntSword=!rest&&!!w.huntOrder,arch=!huntSword&&role==='Archer',tool=huntSword||['Woodcutter','Miner','Builder','Guard','Archer','Farmer','Smith','Firefighter','Herder','Fisher'].includes(role);
for(let side of [-1,1]){
 let armed=!rest&&tool&&!cargo&&(arch?side===-1:side===1),swinging=armed&&(working||attacking);
 let r=rest?-(side===1?.51:.28)*rest:cargo?-1.08:arch&&attacking?(side===-1?-1.35:-1.05):swinging?(attacking?-1.45+.65*Math.sin((S.elapsed-w.attackAt)*8):work):armed?-.34-side*swing*.36:-side*swing*.8,p=[1.04,0],X=side*.35;
 const joint=(xx,yy,zz,ww,hh,dd,col)=>part(X+xx,yy,zz,ww,hh,dd,col,p,r);
 joint(0,.79,0,.20,.28,.23,shirt);joint(0,.66,.025,.175,.16,.19,skin);joint(0,.53,.085,.19,.16,.21,skin);
 if(!rest&&military&&w.equip){joint(0,.91,0,.25,.18,.27,'#9eafb8');joint(0,.67,.015,.19,.19,.21,'#8799a6');joint(0,.53,.05,.19,.10,.20,'#6c7c86')}
 if(cargo||!armed){if(!rest&&role==='Guard'&&!cargo&&side===-1){joint(0,.49,.19,.34,.44,.07,'#805838');joint(0,.50,.235,.30,.40,.035,'#a07b4a');joint(0,.65,.263,.10,.10,.045,'#bac2c2');for(let q of [-1,1])joint(q*.15,.50,.24,.035,.40,.05,'#7c8587')}continue}
 // Grip center: (X, .61, .105). Shaft/handle intersects the closed fist, never floats.
 let wood='#8e6542',metal='#aab9bc',edge='#dbe5e3';const held=(xx,yy,zz,ww,hh,dd,col)=>{let st=v.length;cube(X+xx,yy,zz-.035,ww,hh,dd,col);transformGeometry(st,0,0,0,0,arch?0:(huntSword||role==='Guard')?.72:role==='Firefighter'?0:1.10,.61,.085);transformGeometry(st,0,0,0,0,r,1.04,0);transformGeometry(st,x,base+bob,z,a)};
 if(arch){
  held(0,.55,.11,.07,.18,.08,wood);
  for(let i=-3;i<=3;i++){let f=i/3; held(0,.57+i*.105,.12+.19*f*f,.065,.13,.075,'#a97a45')}
  held(0,.26,.34,.024,.71,.023,'#ddd4b6');
  if(attacking){held(.025,.62,.16,.035,.035,.43,'#c2a477');held(.025,.61,.39,.085,.07,.08,metal)}
 }else if(huntSword||role==='Guard'){
  held(0,.48,.11,.065,.24,.065,wood);held(0,.72,.11,.30,.065,.095,'#aa914f');held(0,.78,.11,.13,.49,.07,metal);held(.055,.80,.11,.035,.45,.07,edge);held(0,1.27,.11,.08,.10,.06,edge);held(0,.45,.11,.11,.07,.10,'#ad9256');
 }else if(role==='Fisher'){held(0,.46,.12,.052,1.08,.052,'#99774b');held(0,1.52,.15,.038,.29,.038,'#b5a47c');held(0,.59,.17,.15,.14,.08,'#697b7d');if(working)fishingVisual(w,x,base+bob,z,a,r)}
 else if(role==='Firefighter'){
  held(0,.40,.12,.24,.22,.24,'#778c8f');held(0,.59,.12,.29,.045,.29,'#a7b9bc');held(0,.62,.12,.22,.025,.22,'#5b9ab2');
 }else{
  held(0,.36,.12,.065,.69,.065,wood);held(0,.96,.12,.085,.12,.085,'#75604a');
  const head=(xx,yy,zz,ww,hh,dd,col)=>held(.12-zz,yy,.12+xx,dd,hh,ww,col);
  if(role==='Woodcutter'){head(.095,.91,.12,.26,.18,.085,metal);head(.21,.88,.12,.09,.24,.09,edge)}
  else if(role==='Miner'){head(0,.99,.12,.39,.085,.08,metal);for(let q of [-1,1]){head(q*.19,.93,.12,.10,.09,.08,metal);head(q*.24,.88,.12,.055,.09,.07,edge)}}
  else if(role==='Farmer'){head(.10,1.0,.12,.26,.07,.09,metal);head(.22,.94,.12,.065,.13,.09,edge)}
  else if(role==='Herder'){held(0,.98,.12,.08,.13,.08,wood);held(.07,1.07,.12,.18,.07,.08,wood)}
  else{head(0,.97,.12,.25,.15,.13,metal);head(.13,.98,.12,.065,.13,.14,edge)}
 }
}
if(cargo)carriedMesh(cargo,part);
if(isChild(w)){for(let i=actorStart;i<v.length;i+=9){v[i]=x+(v[i]-x)*.63;v[i+1]=base+(v[i+1]-base)*.63;v[i+2]=z+(v[i+2]-z)*.63}}if(!rest&&!station&&!w.herd&&!military)raiseGeometry(actorStart);
if(!rest)noteActorOverlay(w,actorStart)
}
// Voxel cargo sits at the same chest-height grip as both bent hands.
const cargoColors={
 logs:['#906439','#e8b579'],brush:['#4c6939','#a1b765'],berries:['#ba8b51','#ce3754'],
 food:['#b89b63','#e3ba65'],fish:['#8caaa5','#c3dcd1'],stone:['#727d82','#a8b2b0'],
 ore:['#5c5854','#c68b53'],redstone:['#625554','#e3544b'],quartz:['#a09280','#ece4d2'],
 gems:['#5e617b','#86cff0'],crate:['#a67946','#cfaa6e'],sack:['#aaa17a','#d9c59b']
};
function carriedMesh(kind,part,lod=false,q=1){
 const [dark,light]=cargoColors[kind];
 if(lod){
  part(0,.53*q,.35*q,(kind==='logs'||kind==='brush'?.55:.42)*q,.17*q,.28*q,dark);
  part(0,.69*q,.36*q,.38*q,.075*q,.22*q,light);return
 }
 if(kind==='logs'){
  for(const [y,z,width] of [[.77,.37,.62],[.77,.53,.56],[.91,.44,.57]]){
   part(0,y,z,width,.15,.15,dark);
   for(const side of [-1,1])part(side*(width/2-.008),y+.024,z,.025,.102,.103,light)
  }
 }else if(kind==='brush'){
  part(0,.79,.43,.64,.09,.105,'#755231');part(-.015,.84,.49,.58,.07,.085,'#9c7545');
  part(.08,.88,.40,.39,.13,.20,dark);part(.17,.94,.48,.24,.115,.19,light);
  part(-.04,.88,.52,.30,.115,.14,'#718953');part(-.14,.80,.44,.045,.14,.28,'#c7a969');
 }else if(kind==='berries'||kind==='food'||kind==='fish'){
  part(0,.76,.43,.54,.15,.32,dark);part(0,.895,.43,.58,.055,.35,'#8c613f');
  part(0,.943,.43,.49,.033,.27,kind==='fish'?'#517879':'#626848');
  for(const [x,z,h] of [[-.14,.38,.085],[.10,.42,.118],[-.07,.51,.074],[.15,.51,.083]])part(x,.971,z,kind==='fish'?.18:.096,h,.094,light);
 }else if(carriedMinerals.includes(kind)){
  part(-.14,.76,.42,.28,.18,.26,dark);part(.14,.78,.43,.31,.18,.26,dark);
  part(-.165,.923,.40,.175,.08,.18,light);part(.135,.942,.44,.16,.115,.17,light);
  if(kind!=='stone')part(.105,.845,.569,.095,.065,.014,light);
 }else if(kind==='crate'){
  part(0,.749,.435,.57,.255,.36,dark);part(0,.985,.435,.59,.052,.38,light);
  for(const side of [-1,1])part(side*.20,.758,.623,.042,.22,.019,'#765130');
 }else{
  part(0,.75,.43,.55,.22,.33,dark);part(0,.95,.429,.39,.065,.24,light);part(0,1.009,.428,.102,.065,.092,'#847556');
 }
}
function dragonModel(e,now){let start=v.length,t=e.age||0,flap=Math.sin(t*5.4),y=6+Math.sin(t*2)*.55;yOffset=0;cube(0,.06,0,1.18,.81,2.22,'#613735');cube(0,.10,.05,.90,.36,1.92,'#a05a45');cube(0,.63,.96,.72,.61,.75,'#75413b');let head=v.length;cube(0,.83,1.47,.73,.63,.76,'#824a41');cube(0,.82,1.97,.78,.31,.66,'#9a5847');cube(0,.63,1.98,.70,.14,.62,'#5d3432');for(let q of [-1,1]){cube(q*.37,1.13,1.58,.05,.10,.18,'#f5c65b');cube(q*.392,1.13,1.61,.012,.07,.05,'#322421');cube(q*.24,1.39,1.28,.13,.37,.15,'#d6c7a8');cube(q*.24,1.70,1.18,.09,.17,.10,'#e1d4bd');cube(q*.22,.73,2.24,.06,.12,.06,'#f0dfb8')}transformGeometry(head,0,0,0,0,-.07+Math.sin(t*2)*.07,.8,1);for(let q of [-1,1]){let wing=v.length;cube(q*1.12,.53,.27,1.17,.18,.28,'#6e3b39');cube(q*2.08,.53,.13,.95,.13,.18,'#74403a');for(let j=0;j<6;j++){let xx=q*(.72+j*.38);cube(xx,.43,-.42-j*.12,.39,.07,1.53-j*.17,j%2?'#94524a':'#a55b50');cube(xx,.51,.27-j*.06,.39,.095,.09,'#693b36');cube(xx,.49,-.97+j*.035,.075,.08,.30,'#74403a')}transformGeometry(wing,0,0,0,0,0,.54,0,q*(flap*.57+.12),q*.56);for(let j of [-1,1]){let limb=v.length;cube(q*.43,-.32,j*.66,.23,.48,.25,'#75423a');cube(q*.43,-.38,j*.66+.14,.28,.13,.30,'#65403a');for(let k=-1;k<=1;k++)cube(q*.43+k*.07,-.39,j*.66+.30,.05,.07,.10,'#d5c3a1');transformGeometry(limb,0,0,0,0,.25+Math.sin(t*2+j)*.09,.12,j*.66)}}for(let j=0;j<7;j++){let a=Math.sin(t*2-j*.48)*j*.055;cube(a,.21,-1.18-j*.35,.68-j*.085,.39-j*.042,.37,'#74423d');if(j<5)cube(a,.57-j*.036,-1.18-j*.35,.13,.19,.18,'#553335')}for(let j=0;j<5;j++)cube(0,.87,-.83+j*.37,.15,.22,.21,'#503331');transformGeometry(start,e.x,y,e.z,e.angle||0)}
// Ephemeral daytime scenery; no saved birds or simulation work.
const birdWindow=58,birdDuration=20,birdRun=64,birdMotion=matchMedia('(prefers-reduced-motion: reduce)');
let birdBeat=null;
function birdStart(cycle){return cycle*birdWindow+8+hash(cycle,62,516)*27}
function birdFlight(cycle){
 const a=hash(cycle,8,516)*Math.PI*2,dx=Math.sin(a),dz=Math.cos(a);
 const x=clamp(target[0]+dz*2,MIN+36,MAX-36),z=clamp(target[2]-dx*2,MIN+36,MAX-36);
 let height=0;
 for(let t=-birdRun/2;t<=birdRun/2;t+=2)for(let w of [-2,0,2])height=Math.max(height,ground(Math.round(x+dx*t+dz*w),Math.round(z+dz*t-dx*w)));
 return {x,z,dx,dz,a,y:height+6.7,count:1+(hash(cycle,73,516)>.52?1:0)};
}
function birdInView(x,y,z){
 const {eye,f,r,u,aspect,tan}=dynamicView,v=[x-eye[0],y-eye[1],z-eye[2]],depth=dot(v,f);
 return depth>0&&Math.abs(dot(v,r))<depth*tan*aspect+1.2&&Math.abs(dot(v,u))<depth*tan+1.2;
}
function birdMesh(x,y,z,yaw,phase,i,glide,scale){
 yOffset=0;const start=v.length,back=i?'#587685':'#5e6060',tummy='#dcd1ba',outer=i?'#395263':'#3b484d';
 cube(0,-.104,.035,.22,.185,.46,back);
 cube(0,-.103,.115,.18,.056,.31,tummy);
 cube(0,-.043,.25,.173,.143,.19,back);
 cube(0,-.018,.363,.085,.06,.13,'#cfaf73');
 cube(0,-.035,-.266,.13,.053,.24,outer);
 for(let side of [-1,1]){
  const wing=v.length;
  cube(side*.225,0,0,.46,.051,.185,back);
  cube(side*.522,.002,-.051,.214,.042,.124,outer);
  transformGeometry(wing,side*.073,0,.035,0,0,0,0,side*(.09+glide*Math.sin(phase)*.60));
 }
 // Recede through the last part of the flight even if the camera follows.
 if(scale<1)for(let j=start;j<v.length;j+=9){v[j]*=scale;v[j+1]*=scale;v[j+2]*=scale}
 transformGeometry(start,x,y,z,yaw,0,0,0,Math.sin(phase*.25)*.045);
}
function drawFlyingBirds(){
 if(R()!=='Overworld'||S.time<6||S.time>=19||qualityMode==='Low'||birdMotion.matches)return;
 const cycle=Math.floor(S.elapsed/birdWindow),t=S.elapsed-birdStart(cycle);
 if(t<0||t>=birdDuration)return;
 if(birdBeat?.world!==S||birdBeat.cycle!==cycle)birdBeat={world:S,cycle,...birdFlight(cycle)};
 const d=birdBeat;
 for(let i=0;i<d.count;i++){
  const p=(t-i*.7)/(birdDuration-i*.8);
  if(p<=0||p>=1)continue;
  const along=(p-.5)*birdRun,across=i*1.35+Math.sin(p*Math.PI)*.52;
  const x=d.x+d.dx*along+d.dz*across,z=d.z+d.dz*along-d.dx*across,y=d.y+Math.sin(Math.PI*p)*.7+i*.38+4*p*p*p*p;
  const edge=clamp(Math.min(p/.12,(1-p)/.2),0,1),scale=edge*edge*(3-2*edge);
  if(birdInView(x,y,z))birdMesh(x,y,z,d.a,t*10.8+i*2,i,(.3+.7*Math.pow(Math.sin(p*Math.PI*1.6),4)),scale);
 }
}
let fishWaterCache;
function drawJumpingFish(){drawFlyingBirds();if(!graphics.fish||weatherMotion.matches||R()!=='Overworld')return;let cycle=Math.floor(S.elapsed/5),phase=S.elapsed%5;if(phase>1.1)return;if(!fishWaterCache){fishWaterCache=[];for(let x=MIN+1;x<MAX-1;x++)for(let z=MIN+1;z<MAX-1;z++)if(wet(x,z)&&wet(x+1,z)&&wet(x,z+1))fishWaterCache.push({x,z})}let near=fishWaterCache.filter(p=>Math.hypot(p.x-target[0],p.z-target[2])<22&&!bridgeAt(p.x,p.z));if(!near.length)return;let p=near[Math.floor(hash(cycle,3,291)*near.length)],u=phase/1.1,y=-.49+Math.sin(Math.PI*u)*.75;cube(p.x+(u-.5)*.75,y,p.z,.32,.13,.15,'#b9c7b9');cube(p.x+(u-.5)*.75-.19,y-.01,p.z,.12,.20,.035,'#7e9eaa')}
// Local ambience only: no dolphin is added to the world, save, or animal simulation.
const dolphinWindow=76,dolphinDuration=2.6,dolphinWaterY=-.49;
const dolphinMotion=matchMedia('(prefers-reduced-motion: reduce)');
let dolphinBeat=null;
function dolphinStart(cycle){return cycle*dolphinWindow+17+hash(cycle,43,713)*31}
function openDolphinWater(x,z,dx,dz,roads){
 // Check the swept body/flukes and a water margin as well as the flight centre.
 for(let along=-2;along<=2;along+=.5)for(let side of [-1.3,0,1.3]){
  const gx=Math.round(x+along*dx-side*dz),gz=Math.round(z+along*dz+side*dx);
  if(!inside(gx,gz)||!wet(gx,gz)||roads.has(gx+','+gz))return false;
 }
 return true;
}
function dolphinSite(cycle){
 const {eye}=dynamicView,roads=roadLookup().roads,structures=buildings(),sites=[];
 for(let x=Math.max(MIN+7,Math.floor((eye[0]-36)/4)*4);x<=Math.min(MAX-7,eye[0]+36);x+=4){
  if(riverHalfWidth(x)<4.2)continue;
  const z=river(x),dist=Math.hypot(x-eye[0],z-eye[2]);
  if(dist<2||dist>39||!dynamicVisible(x,z,0))continue;
  if(structures.some(b=>Math.hypot(b.x-x,b.z-z)<(specs[b.type]?.size||1)/2+4))continue;
  const dir=hash(cycle,x,814)<.5?1:-1,run=3.7*dir,rise=river(x+run/2)-river(x-run/2),len=Math.hypot(run,rise);
  const dx=run/len,dz=rise/len;
  if(![-.5,-.25,0,.25,.5].every(f=>openDolphinWater(x+run*f,z+rise*f,dx,dz,roads)))continue;
  sites.push({x,z,run,rise,yaw:Math.atan2(dx,dz)});
 }
 sites.sort((a,b)=>Math.hypot(a.x-target[0],a.z-target[2])-Math.hypot(b.x-target[0],b.z-target[2]));
 return sites.length?sites[Math.floor(hash(cycle,19,727)*Math.min(3,sites.length))]:null;
}
function dolphinMesh(x,y,z,yaw,pitch,p){
 const start=v.length;
 const blue='#527e99',light='#769eb3',belly='#b9ced1',fin='#426b85';
 cube(0,-.19,.01,.59,.43,.88,blue,light);
 cube(0,-.23,.12,.46,.13,.76,belly);
 cube(0,-.14,.52,.48,.35,.38,blue,light);
 cube(0,-.095,.80,.29,.14,.30,light);
 cube(0,-.118,.825,.25,.034,.25,belly);
 for(let side of [-1,1]){
  cube(side*.245,.052,.53,.017,.072,.076,'#182d3f');
  const flipper=v.length;
  cube(0,0,0,.38,.064,.19,fin);
  transformGeometry(flipper,side*.342,-.095,-.09,side*.36,0,0,0,-side*.22);
 }
 const dorsal=v.length;
 cube(0,0,0,.12,.34,.25,fin,light);
 transformGeometry(dorsal,0,.19,-.12,0,.36);
 const tail=v.length;
 cube(0,-.105,-.56,.30,.21,.47,blue,light);
 cube(0,-.07,-.83,.16,.13,.32,blue);
 for(let side of [-1,1]){
  const wing=v.length;
  cube(0,0,0,.46,.065,.22,fin,light);
  transformGeometry(wing,side*.176,-.055,-.992,-side*.31);
 }
 transformGeometry(tail,0,0,0,0,Math.sin(p*2*Math.PI)*.24,0,-.35);
 transformGeometry(start,x,y,z,yaw,pitch);
}
function dolphinSplash(x,z,p){
 if(p<0||p>1)return;
 const spread=.12+p*.92,low=dolphinWaterY+.02;
 for(let i=0;i<5;i++){
  const a=i*2*Math.PI/5,s=.085*(1-p)+.025;
  cube(x+Math.cos(a)*spread,low+Math.sin(Math.PI*p)*(.17+i*.045),z+Math.sin(a)*spread,s,s,s,i%2?'#9bc5d3':'#d6e4dc');
 }
}
function drawJumpingDolphin(){
 if(!graphics.water||!graphics.fish||dolphinMotion.matches||R()!=='Overworld')return;
 const cycle=Math.floor(S.elapsed/dolphinWindow),when=dolphinStart(cycle),t=S.elapsed-when;
 if(t<0||t>=dolphinDuration)return;
 if(dolphinBeat?.world!==S||dolphinBeat.cycle!==cycle)dolphinBeat={world:S,cycle,site:dolphinSite(cycle)};
 const d=dolphinBeat.site;
 if(!d||!dynamicVisible(d.x,d.z,3))return;
 yOffset=0;
 const p=clamp(t/1.92,0,1);
 if(p>.035&&p<.965){
  const x=d.x+(p-.5)*d.run,z=d.z+(p-.5)*d.rise;
  const y=dolphinWaterY-.33+Math.sin(Math.PI*p)*1.85;
  dolphinMesh(x,y,z,d.yaw,-Math.atan2(1.85*Math.PI*Math.cos(Math.PI*p),Math.hypot(d.run,d.rise)),p);
 }
 dolphinSplash(d.x-d.run/2,d.z-d.rise/2,t/.68);
 dolphinSplash(d.x+d.run/2,d.z+d.rise/2,(t-1.75)/.78);
}
function boatModel(w){let st=v.length;yOffset=0;cube(0,-.46,0,.76,.15,1.36,'#986536');for(let side of [-1,1]){cube(side*.34,-.36,0,.12,.30,1.38,'#b38449');cube(0,-.35,side*.64,.75,.25,.13,'#a77340');cube(side*.47,-.21,.1,.12,.07,.95,'#76512e')}cube(0,-.29,0,.61,.12,.32,'#bc9155');cube(0,-.17,0,.40,.43,.31,'#77929a');cube(0,.26,0,.34,.32,.32,'#d6a17b');cube(0,.57,0,.37,.09,.35,'#694b32');transformGeometry(st,w.x,0,w.z,w.angle||0);noteActorOverlay(w,st)}
function mineCartModel(b){let c=mineCart(b);if(c.state==='underground')return;let f=c.state==='ready'?1:c.state==='rising'?c.progress:1-c.progress;f=clamp(f,0,1);let x=b.x,z=b.z-.48+f*1.95,y=foundationHeight(b.x,b.z,specs[b.type].size)+.18-(1-f)*.60,start=v.length;yOffset=0;for(let a of [-1,1])for(let d of [-1,1])cube(x+a*.40,y+.02,z+d*.29,.15,.24,.23,'#444e4d');cube(x,y+.18,z,.91,.13,.79,'#6b7778');for(let a of [-1,1]){cube(x+a*.43,y+.31,z,.10,.35,.81,'#879292');cube(x,y+.31,z+a*.38,.80,.35,.10,'#879292')}let load=loadCount(mineLoad(b));if(load)for(let i=0;i<6;i++)cube(x+(i%3-1)*.23,y+.36+(i%2)*.08,z+(Math.floor(i/3)-.5)*.33,.23,.18,.29,i===1&&mineLoad(b).diamonds?'#5dcac5':i===4&&mineLoad(b).iron?'#c8b296':i%3?'#9a9c88':'#92705b');let angle=(b.rotation||0)*Math.PI/2,co=Math.cos(angle),si=Math.sin(angle);for(let i=start;i<v.length;i+=9){let X=v[i]-b.x,Z=v[i+2]-b.z,nx=v[i+3],nz=v[i+5];v[i]=b.x+X*co+Z*si;v[i+2]=b.z-X*si+Z*co;v[i+3]=nx*co+nz*si;v[i+5]=-nx*si+nz*co}}
function leashModel(w){let o=w.herd,a=o&&animalStates.get(o.animal);if(!a||!['lead','enter'].includes(o.stage))return;let yaw=w.angle||0,x=w.x+Math.cos(yaw)*.35+Math.sin(yaw)*.25,z=w.z-Math.sin(yaw)*.35+Math.cos(yaw)*.25,y=herderHeight(w)+.78,ay=(o.animalY??supportHeight(a.x,a.z,.43))+(a.kind==='chicken'?.55:.83),ax=a.x,az=a.z;let n=Math.max(2,Math.ceil(Math.hypot(ax-x,az-z)*5));for(let i=0;i<n;i++){let t=i/n,u=(i+1)/n,p=[x+(ax-x)*t,y+(ay-y)*t-.12*Math.sin(t*Math.PI),z+(az-z)*t],q=[x+(ax-x)*u,y+(ay-y)*u-.12*Math.sin(u*Math.PI),z+(az-z)*u],dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],len=Math.hypot(dx,dy,dz),st=v.length;cube(0,0,0,.038,len,.038,'#98724b');transformGeometry(st,p[0],p[1],p[2],Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy))}}
function herderHeight(w){let b=w.herd&&buildings().find(b=>b.id===w.herd.pen);return b&&['enter','exit'].includes(w.herd.stage)?Math.max(supportHeight(w.x,w.z,.33),foundationHeight(b.x,b.z,specs.pen.size)):supportHeight(w.x,w.z,.33)}
// Campsite poses are render-only. They neither move a worker's saved position nor delay a morning job.
const campRestCache=new WeakMap();
const restQuilts=[['#547889','#7494a1'],['#736557','#a28b72'],['#647959','#86976e']];
function campSleepFloor(x,z){
 const pos=townPosition(),raised=R()==='Overworld'&&!!S.townPosition,r=raised?1.985:civicCore()?1.475:1.4;
 if(Math.abs(x-pos.x)<r&&Math.abs(z-pos.z)<r)return townHeight(pos)+(raised?.060:.080);
 const stairs=roadStepHeight(x,z);
 if(stairs!==null)return stairs+.014;
 if(bridgeAt(x,z))return bridgeDeckHeight(x,z);
 const tx=Math.round(x),tz=Math.round(z);
 const road=roadLookup().roads.get(tx+','+tz);
 return ground(tx,tz)+(road?(road.type==='road'?.037:.064):0);
}
function campBedFrame(w){
 const p=townPosition(),angle=(p.rotation||0)*Math.PI/2,scale=isChild(w)?.63:1;
 const other=workers().filter(q=>q!==w&&q.sleepState==='camp').map(q=>campRestCache.get(q)?.bed).filter(Boolean);
 // Find a clear, level patch of ground close to the arrival point; other sleepers reserve their occupied bedrolls.
 const c0=Math.cos(angle),s0=Math.sin(angle);
 for(const [side,push] of [[0,0],[0,.34],[0,.68],[0,-.34],[0,-.68],[0,1.02],[0,-1.02],[-.38,.46],[.38,.46],[-.46,-.45],[.46,-.45],[-.57,.9],[.57,.9]]){
  const x=w.x+s0*push+c0*side,z=w.z+c0*push-s0*side;
  for(const turn of [angle,angle+Math.PI/2]){
   const c=Math.cos(turn),s=Math.sin(turn),halfW=.385*scale,halfL=.89*scale,rx=Math.abs(c)*halfW+Math.abs(s)*halfL,rz=Math.abs(s)*halfW+Math.abs(c)*halfL;
   if(other.some(b=>Math.abs(b.x-x)<b.rx+rx+.015&&Math.abs(b.z-z)<b.rz+rz+.015))continue;
   let lo=Infinity,hi=-Infinity,clear=true;
   for(const a of [-halfW,0,halfW])for(const b of [-halfL,0,halfL]){
    const X=x+a*c+b*s,Z=z-a*s+b*c;
    if(!walkable(X,Z,null,false,.045)){clear=false;break}
    const h=campSleepFloor(X,Z);lo=Math.min(lo,h);hi=Math.max(hi,h)
   }
   if(clear&&hi-lo<.07)return{x,z,y:hi,angle:turn,rx,rz,scale,compact:false,rev:navRevision,wx:w.x,wz:w.z};
  }
 }
 // If a later town builds right up to camp, doze seated instead of bridging a cliff or a prop with the bedding.
 return{x:w.x,z:w.z,y:campSleepFloor(w.x,w.z),angle:w.angle||angle,rx:.40*scale,rz:.40*scale,scale,compact:true,rev:navRevision,wx:w.x,wz:w.z};
}
function campRestPose(w,now){
 const camp=w.sleepState==='camp';
 let rec=campRestCache.get(w);
 if(!rec){
  rec={camp,from:Number(camp),p:Number(camp),at:now,bed:null};
  campRestCache.set(w,rec)
 }
 if(rec.camp!==camp){rec.from=rec.p;rec.camp=camp;rec.at=now}
 const t=clamp((now-rec.at)/(camp?.56:.35),0,1),ease=t*t*(3-2*t);
 rec.p=rec.from+(Number(camp)-rec.from)*ease;
 if(!camp&&rec.p<=0){rec.bed=null;return null}
 if(!rec.bed||camp&&(rec.bed.rev!==navRevision||rec.bed.wx!==w.x||rec.bed.wz!==w.z))rec.bed=campBedFrame(w);
 return rec
}
function campSleeper(w,now,rec,lod=false){
 const {bed,p}=rec,q=bed.scale,[cloth,seam]=restQuilts[w.id%restQuilts.length],skin=actorSkins[w.skinTone??w.id%5];
 yOffset=0;
 const bedStart=v.length,matY=bed.y+.004;
 if(!bed.compact){
  cube(0,0,0,.72*q,.044*p*q,1.73*q,'#715946');
  if(!lod){
   cube(0,.041*p*q,-.03*q,.67*q,.027*p*q,1.61*q,'#ad9572');
   cube(0,.062*p*q,-.58*q,.47*q,.075*p*q,.40*q,'#e1ceb0');
   for(const side of [-1,1])cube(side*.318*q,.065*p*q,-.02*q,.023*q,.010*p*q,1.52*q,'#c1aa83');
  }
 }else cube(0,0,0,.61*q,.042*p*q,.57*q,'#ad9572');
 if(lod){
  if(bed.compact){cube(0,.038*q,0,.53*q,.47*q,.46*q,cloth);cube(0,.51*q,.05*q,.38*q,.34*q,.37*q,skin)}
  else{cube(0,.052*q,.20*q,.56*q,.30*q,1.03*q,cloth);cube(0,.095*q,-.55*q,.39*q,.33*q,.40*q,skin)}
  transformGeometry(bedStart,bed.x,matY,bed.z,bed.angle);
  noteActorOverlay(w,bedStart);return
 }
 transformGeometry(bedStart,bed.x,matY,bed.z,bed.angle);
 const bodyStart=v.length;
 actor(w,now,null,p||Number.EPSILON);
 if(p>.41){
  // Tight roll over the shins and a small folded edge across the torso, in the same rig as the body.
  const cover=clamp((p-.41)/.34,0,1),breath=Math.sin(now*2.35+w.id)*.012*p;
  cube(0,.19*q,.176*q,.56*q*cover,.55*q,.099*q,cloth);
  cube(0,.63*q,(.207+breath)*q,.582*q*cover,.28*q,.088*q,cloth);
  cube(0,.882*q,(.253+breath)*q,.584*q*cover,.035*q,.027*q,seam);
 }
 const yaw=(w.angle||0)+Math.atan2(Math.sin(bed.angle-(w.angle||0)),Math.cos(bed.angle-(w.angle||0)))*p;
 const x=w.x+(bed.x-w.x)*p,z=w.z+(bed.z-w.z)*p;
 const pitch=-(bed.compact?.28:Math.PI/2)*p;
 if(bed.compact)for(let i=bodyStart;i<v.length;i+=9)v[i+1]*=1-.4*p;
 transformGeometry(bodyStart,x,0,z,yaw,pitch,.83*q);
 let min=Infinity;
 for(let i=bodyStart;i<v.length;i+=9)min=Math.min(min,v[i+1]);
 const floor=Math.max(bed.y*p+campSleepFloor(w.x,w.z)*(1-p),campSleepFloor(x,z)*(1-p)+bed.y*p);
 const support=floor+.009+(bed.compact?.043:.069)*q*p;
 for(let i=bodyStart;i<v.length;i+=9)v[i+1]+=support-min;
 noteActorOverlay(w,bedStart);
}
function campSleepBounds(w){
 const rec=campRestCache.get(w);
 const b=rec?.bed||campBedFrame(w);
 if(!rec)campRestCache.set(w,{camp:true,from:1,p:1,at:performance.now()/1000,bed:b});
 return {x:b.x,z:b.z,y:b.y,rx:b.rx+.045,rz:b.rz+.045,h:(b.compact?.98:.76)*b.scale}
}
function farWorker(w){
 ensureIdentity(w);
 const military=w.role==='Guard'||w.role==='Archer',
       y=military?guardGround(w.x,w.z):supportHeight(w.x,w.z,.33),
       c=military?'#a4b5bf':actorUniforms[w.role]||'#b7a27d',
       skin=actorSkins[w.skinTone??w.id%5],hair=military?c:actorHair[w.hairColor??w.id%5],
       q=isChild(w)?.63:1,st=v.length;
 yOffset=0;
 cube(0,0,0,.38*q,.66*q,.28*q,c);cube(0,.66*q,0,.36*q,.35*q,.34*q,skin);
 cube(0,1.01*q,0,.39*q,.12*q,.37*q,hair);
 if(!military&&w.gender==='female'&&!isChild(w))cube(0,.72*q,-.17*q,.375*q,(.20+w.hairStyle*.035)*q,.082*q,hair);
 const cargo=carriedKind(w);if(cargo)carriedMesh(cargo,cube,true,q);
 transformGeometry(st,w.x,y,w.z,w.angle||0);
 noteActorOverlay(w,st);
}
// Keep the detail level stable while a worker takes short steps at the zoom boundary.
const workerDistanceLOD=new WeakMap();
function distantWorker(w){
 const {eye,f}=dynamicView;
 const depth=dot([w.x-eye[0],2-eye[1],w.z-eye[2]],f);
 const limit=Math.min(42,canvas.clientHeight/18),margin=Math.min(2,limit*.08);
 const previous=workerDistanceLOD.get(w);
 const far=depth>limit+(previous===undefined?0:previous?-margin:margin);
 workerDistanceLOD.set(w,far);
 // This only adds hysteresis to distance. The adaptive render budget is still a hard limit.
 return far||dynamicCounts.full>=adaptiveActorBudget
}
function dynamicGeometry(now){actorOverlayFrame={state:S,realm:R(),bounds:new Map()};prepareDynamicView();weatherProps=sampleWeatherProps();return batches(()=>{drawFogLanternGlass();drawSnowTraces();drawMerchantTent();campFlame(now);drawWalkTorches(now);for(let b of buildings())if(b.id!==moveId&&b.type==='mine'&&complete(b)&&levelOf(b)>=2)mineCartModel(b);drawJumpingFish();drawJumpingDolphin();for(let b of buildings())if(b.id!==moveId&&complete(b)&&['pen','farm','melon'].includes(b.type)){let o=workers().find(w=>w.herd?.pen===b.id&&['enter','exit'].includes(w.herd.stage))?.herd,open=o?(o.stage==='enter'?Math.min(1,o.progress*5):Math.min(1,(1-o.progress)*4)):0;gateLeaves(b,open)}if(player&&!player.firstPerson)actor(player,now);if(R()==='Overworld'&&S.incoming)actor(S.incoming,now);if(traderVisible()&&S.trader.phase!=='camping')actor(S.trader,now);for(let w of workers()){if(w.regionalDuty&&!portalDuty(w)&&!regionalWorld().expeditions.some(e=>e.kind==='scout'&&e.units.includes(w.id)&&e.phase!=='survey'))continue;if(w.boatTrip){boatModel(w);continue}if(w.sleepState==='indoors'||w.insideMineId||w.insideMayorHall){campRestCache.delete(w);continue}if(!w.station&&!w.herd&&!dynamicVisible(w.x,w.z)){dynamicCounts.culled++;continue}const rest=campRestPose(w,now);if(rest){const lod=rest.p>.99&&selected?.id!==w.id&&distantWorker(w);campSleeper(w,now,rest,lod);dynamicCounts[lod?'lod':'full']++;continue}let t=w.role==='Archer'&&assignedWorkplace(w);if(!t&&!w.herd&&!w.huntOrder&&selected?.id!==w.id&&distantWorker(w)){farWorker(w);dynamicCounts.lod++}else{actor(w,now,t&&w.station===t.id?t:null);dynamicCounts.full++}if(w.herd)leashModel(w)}animateAnimals(now);for(let e of S.events.filter(onrealm)){if(e.kind==='dragon')dragonModel(e,now);else if(e.mobType==='spider')spiderModel(e,now);else actor({...e,role:e.mobType==='skeleton'?'Archer':'Guard',equip:false,id:e.id},now)}for(let b of buildings())if(b.fire>0&&b.hp>0){yOffset=ground(b.x,b.z);for(let i=0;i<7;i++){let a=hash(i,b.id,1)*2-1,c=hash(i,b.id,2)*2-1,h=.5+Math.sin(now*9+i)*.25;cube(b.x+a*specs[b.type].size*.35,.8+hash(i,b.id,3)*2.6,b.z+c*specs[b.type].size*.35,.24,h,.23,i%2?'#ffb534':'#ed6332');cube(b.x+a*.6+Math.sin(now+i)*.3,2.8+(now*.7+i*.7)%3,b.z+c*.6,.37,.32,.38,'#89857c')}yOffset=0}for(let f of fx){let a=1-f.ttl/f.max,x=f.x+(f.tx-f.x)*a,z=f.z+(f.tz-f.z)*a,y=f.y+(f.ty-f.y)*a;cube(x,y,z,f.kind==='fire'?.6:.10,f.kind==='fire'?.5:.1,f.kind==='fire'?.6:.35,f.kind==='fire'?'#ff9033':'#e6d5a1')}if(cover){for(let b of buildings().filter(b=>complete(b)&&specs[b.type].range)){let range=defenceRange(b);for(let i=0;i<64;i++){let a=i*Math.PI/32,x=b.x+Math.cos(a)*range,z=b.z+Math.sin(a)*range;if(inside(x,z))cube(x,ground(x,z)+.05,z,.27,.045,.27,'#bce789')}}for(let p of S.patrol.filter(onrealm))cube(p.x,ground(p.x,p.z)+.09,p.z,.4,.09,.4,'#e6cc6b')}})}
// Shared geometry is rendered by Three.js where available, with an offline WebGL2 renderer.
const DEFAULT_CAMERA_PITCH=.86;
let touchTiltUsed=false;
let az=.58,el=DEFAULT_CAMERA_PITCH,distance=36,target=[0,0,0],drag=null,renderer=null,engine='Loading',viewport={w:1,h:1},frameCount=0,lastDynamic=0,terrainData=null,waterData=null,objectData=null,dynamicData=null;
function home(){stopFollowing();let p=townPosition();az=.58;el=DEFAULT_CAMERA_PITCH;touchTiltUsed=false;distance=36;target=[p.x,townHeight(p),p.z]}
function eyePosition(){if(player?.firstPerson)return [player.x,player.y+1.48,player.z];return [target[0]+Math.sin(az)*Math.cos(el)*distance,target[1]+Math.sin(el)*distance,target[2]+Math.cos(az)*Math.cos(el)*distance]}
// Shared local lighting: lanterns, campfire and warm door/window light.
const MAX_LAMPS=24;
function activeLights(){let list=lampsOn()&&moveId!=='town'?(civicCore()?[{...townLocal(1.38,1.32),y:townHeight()+2.12,power:.58}]:[{...townLocal(-1.5,.8),y:townHeight()+2.12,power:.58},{...townLocal(0,STARTER_CAMP_FIRE_Z),y:townHeight()+.65,power:.40}]):[];for(let b of buildings()){if(b.id===moveId||moveId==='town'&&b.type==='civic'||!complete(b))continue;let gy=ground(b.x,b.z);if(b.type==='redlamp'&&isPowered(b))list.push({x:b.x,y:gy+2,z:b.z,power:.9});else if(b.type==='lamp'&&lampsOn())list.push({x:b.x,y:gy+2.12,z:b.z,power:.64+.15*(levelOf(b)-1)});else if(lampsOn()&&['house','hall','civic','market','forge','barracks','storage','lumber'].includes(b.type))list.push({x:b.x,y:gy+1.5,z:b.z+specs[b.type].size/2+.3,power:.24});if(b.fire>0)list.push({x:b.x,y:gy+2,z:b.z,power:1.1*b.fire})}if(player?.kit?.torch.size)for(const q of walkTorchVisuals())list.push({...q,y:ground(q.x,q.z)+.87,power:lampsOn()?.72:.33});return list.sort((a,b)=>Math.hypot(a.x-target[0],a.z-target[2])-Math.hypot(b.x-target[0],b.z-target[2])).slice(0,MAX_LAMPS)}
function lightArray(){let a=new Float32Array(MAX_LAMPS*4);activeLights().forEach((l,i)=>a.set([l.x,l.y,l.z,l.power],i*4));return a}
// Nearby lanterns illuminate the actual material instead of painting an amber
// overlay. Both renderers leave the ambient/daylight curve unchanged.
const lanternTint=[.98,.79,.57],lanternFill=.18,lanternResponse=.68,lanternEmission=[.20,.116,.043];
const localLightGLSL=`uniform vec4 villageLamps[24];uniform float nightGlow;uniform float softGlow;
float villageLight(vec3 p,vec3 normal){
 float light=0.;
 for(int i=0;i<24;i++){
  vec4 l=villageLamps[i];if(l.w<=0.)continue;
  vec3 d=l.xyz-p;float rr=dot(d,d);if(rr>=49.)continue;
  float r=sqrt(rr),falloff=1.-r/7.;
  float facing=.35+.65*max(0.,dot(normal,d/max(r,.001)));
  light+=l.w*falloff*falloff*facing*(1.+softGlow*.16*min(1.,r/3.));
 }
 return 1.-exp(-light*.80);
}
vec3 applyVillageLight(vec3 lit,vec3 albedo,vec3 p,vec3 normal,float emission){
 vec3 reflected=(vec3(${lanternFill})+${lanternResponse}*clamp(albedo,0.,1.))*vec3(${lanternTint.join(',')});
 vec3 extra=reflected*villageLight(p,normal)+vec3(${lanternEmission.join(',')})*emission;
 float headroom=max(.055,.95-max(max(lit.r,lit.g),lit.b));
 float peak=max(max(extra.r,extra.g),extra.b);
 // Roll off only the extra local light. Daylight, fog and dark adaptation
 // are untouched, even if a surface is already bright.
 return lit+extra*(headroom/(headroom+max(0.,peak-.65*headroom)));
}
float windowGlow(vec3 c){return smoothstep(.88,.94,c.r)*smoothstep(.65,.76,c.g)*(1.-smoothstep(.50,.64,c.b));}`;
// Shared astronomical lighting curve: darkness by bedtime, daylight after sunrise.
function lightingAt(hour,realm='Overworld'){let h=((hour%24)+24)%24,smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)},day=realm==='Nether'?.45:realm==='End'?.18:Math.min(smooth((h-5)/2.5),1-smooth((h-18)/3)),twilight=realm==='Overworld'?Math.max(0,1-Math.abs(h-19.25)/1.75)*.18:0;
 let dark=[.026,.044,.095],bright=[.43,.60,.73],sky=dark.map((v,i)=>v+(bright[i]-v)*day);sky[0]+=twilight;sky[1]+=twilight*.28;
 if(realm==='Nether')sky=[.22,.065,.04];if(realm==='End')sky=[.045,.032,.09];
 return {day,sky,world:.125+.68*day,sun:.035+1.715*day,ambient:.095+.825*day,exposure:.90-.04*day,water:.10+.70*day}}
function worldLighting(){let l=lightingAt(S.time,R());if(R()==='Overworld'&&weatherType()==='Rain')return {...l,sun:l.sun*.72,ambient:l.ambient*.92};return l}
function skyColor(){return worldLighting().sky}
// World-space materials use several scales of procedural detail, without external texture downloads.
// Use them only on stationary surfaces. Animated geometry has authored vertex colours;
// projecting this texture onto a moving rig causes swimming and abrupt axis changes on turns.
const materialGLSL=`float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float lineAA(float x,float w){return 1.-smoothstep(w,w+max(fwidth(x),.005),x);}
vec3 surfaceDetail(vec3 p,vec3 n,vec3 c){vec2 uv=abs(n.y)>.65?p.xz:abs(n.x)>.65?p.zy:p.xy;float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));float green=smoothstep(.04,.15,c.g-c.r)*smoothstep(.06,.18,c.g-c.b);float brown=smoothstep(.06,.16,c.r-c.g)*smoothstep(.13,.25,c.r-c.b)*(1.-smoothstep(.70,.9,c.r));float stone=(1.-smoothstep(.055,.15,sat))*smoothstep(.28,.45,c.r)*(1.-smoothstep(.72,.86,c.r));float plaster=smoothstep(.69,.82,c.r)*smoothstep(.08,.17,c.r-c.b);float d=1.;vec2 cell=floor(uv*12.);float patchNoise=n2(uv*1.8);d+=green*(.12*(patchNoise-.5)+.07*(h2(cell)-.5));float seams=lineAA(min(fract(uv.y*3.4),1.-fract(uv.y*3.4)),.028);float grain=n2(vec2(uv.x*1.8,uv.y*25.+sin(uv.x*2.)*.5));d+=brown*(.10*(grain-.5)-.12*seams+.07*(h2(vec2(floor(uv.y*3.4),0.))-.5));vec2 brick=vec2(uv.x*1.8+floor(uv.y*2.6)*.5,uv.y*2.6);vec2 e=min(fract(brick),1.-fract(brick));float joint=lineAA(min(e.x,e.y),.036);d+=stone*(.13*(h2(floor(brick))-.5)-.14*joint+.045*(n2(uv*7.)-.5));d+=plaster*.035*(n2(uv*2.)-.5);return c*d;}`;
const waterGLSL=`${materialGLSL}
vec3 waterNormal(vec3 p,float t){vec2 q=p.xz;float a=sin(dot(q,vec2(2.4,1.1))+t*1.7),b=cos(dot(q,vec2(-1.8,3.1))-t*1.25),c=sin(dot(q,vec2(6.8,-4.5))+t*2.4),d=cos(dot(q,vec2(12.5,9.4))-t*2.8);return normalize(vec3(.032*a+.018*b+.009*c+.004*d,1.,.026*b-.015*a+.008*c-.004*d));}
float bank(vec2 p,float lava){float rv=13.+sin(p.x*.115)*4.+sin(p.x*.28)*1.4;float d=2.5-abs(p.y-rv);if(p.x< -23.&&p.y<12.)d=max(d,2.-abs(p.x+27.+sin(p.y*.17)*2.));return mix(d,2.8-abs(p.y-13.-sin(p.x*.19)*3.),lava);}
vec3 waterShade(vec3 P,vec3 eye,float tm,float lava){vec3 N=waterNormal(P,tm),V=normalize(eye-P);float f=.025+.975*pow(1.-clamp(dot(N,V),0.,1.),5.);float bankDist=bank(P.xz,lava);float depth=smoothstep(-.25,2.4,bankDist);vec2 q=P.xz+N.xz*.42;float caust=pow(1.-abs(sin(q.x*8.2+sin(q.y*5.8+tm*.8)*1.5+tm*.9)*sin(q.y*9.5+sin(q.x*5.1-tm*.6)*1.6)),12.);vec3 bed=mix(vec3(.25,.36,.25),vec3(.49,.51,.30),n2(q*4.3));bed=mix(bed,vec3(.025,.23,.30),depth*.91);bed+=vec3(.13,.19,.16)*caust*(1.-depth*.80);vec3 refl=reflect(-V,N);vec3 sky=mix(vec3(.72,.85,.89),vec3(.17,.43,.68),clamp(refl.y,0.,1.));float clouds=smoothstep(.59,.82,n2(refl.xz*6.+tm*.012));sky=mix(sky,vec3(.88,.91,.90),clouds*.65);vec3 col=mix(bed,sky,f);float sun=pow(max(0.,dot(reflect(-normalize(vec3(-.65,1.,.48)),N),V)),100.);col+=vec3(1.,.88,.61)*sun*.85;float foam=(1.-smoothstep(.03,.31,abs(bankDist+.08)))*smoothstep(.38,.78,n2(q*8.+vec2(tm*.3,-tm*.45)));col=mix(col,vec3(.77,.88,.81),foam*.65);vec3 magma=vec3(.72,.115,.018)+vec3(.28,.42,.025)*pow(n2(q*2.2+tm*.17),1.8);return mix(col,magma,lava);}`;
function makeNative(surface=canvas){const gl=surface.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)throw Error('WebGL2 context could not be created. Check browser GPU status.');captureGPU(gl);function sh(t,s){let o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error((t===gl.VERTEX_SHADER?'Vertex':'Fragment')+' shader compile failed: '+gl.getShaderInfoLog(o));return o}function program(a,b){let p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,a));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,b));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
const depth=program(`#version 300 es
layout(location=0) in vec3 pos;uniform mat4 light;void main(){gl_Position=light*vec4(pos,1.);}`,`#version 300 es
precision highp float;void main(){}`), main=program(`#version 300 es
layout(location=0) in vec3 pos;layout(location=1) in vec3 normal;layout(location=2) in vec3 col;uniform mat4 vp,light;out vec3 P,N,C;out vec4 S;void main(){P=pos;N=normal;C=col;S=light*vec4(pos,1.);gl_Position=vp*vec4(pos,1.);}`,`#version 300 es
precision highp float;in vec3 P,N,C;in vec4 S;uniform sampler2D shadow,actorShadow;uniform float shadowsOn,waterEffects,worldSurfaceDetail;uniform vec3 eye,sky;uniform float tm,daylight,isWater,lava,bridgeGhostOpacity;out vec4 frag;${waterGLSL}${localLightGLSL}void main(){vec3 q=S.xyz/S.w*.5+.5;vec3 sun=normalize(vec3(-.65,1.,.48));float nd=max(0.,dot(N,sun));float vis=1.;if(shadowsOn>.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){vis=0.;float bias=max(.00035,.0014*(1.-nd));for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 off=vec2(float(x),float(y));float d=min(texture(shadow,q.xy+off/2048.).r,texture(actorShadow,q.xy+off/1024.).r);vis+=q.z-bias<=d?1.:0.;}vis/=9.;}vec3 ambient=vec3(.43,.51,.59)*(.76+.24*max(N.y,0.));float grain=1.;vec3 material=worldSurfaceDetail>.5?surfaceDetail(P,N,C):C;vec3 c=material*(ambient+vec3(.64,.58,.46)*nd*(.23+.77*vis))*grain;float night=mix(.125,.805,daylight);c*=night*mix(vec3(.69,.83,1.14),vec3(1.),daylight);if(isWater>.5)c=(waterEffects>.5?waterShade(P,eye,tm,lava):mix(vec3(.16,.43,.54),vec3(.87,.31,.08),lava))*mix(mix(.10,.80,daylight),1.,lava);c=applyVillageLight(c,isWater>.5?vec3(.18,.47,.56):material,P,normalize(N),windowGlow(C)*nightGlow);float fog=smoothstep(65.,290.,distance(P,eye));c=mix(c,sky,fog*.73);frag=bridgeGhostOpacity>0.?vec4(mix(C*.80,sky,fog*.73),bridgeGhostOpacity):vec4(c,1.);}`);
const slots={};for(let k of SCENE_SLOTS){let vao=gl.createVertexArray(),buf=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}slots[k]={vao,buf,count:0}}gl.enable(gl.DEPTH_TEST);let shadowEnabled=graphics.shadows;const shadow=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowEnabled?2048:1,shadowEnabled?2048:1,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer incomplete');gl.bindFramebuffer(gl.FRAMEBUFFER,null);const actorShadow=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,actorShadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowEnabled?1024:1,shadowEnabled?1024:1,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);for(let p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);for(let p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);const actorFb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,actorFb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,actorShadow,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Actor shadow framebuffer incomplete');gl.bindFramebuffer(gl.FRAMEBUFFER,null);let actorShadowDirty=true;let light=mul(ortho(-62,62,-62,62,1,170),look([-55,80,45],[0,0,0])), shadowDirty=true,shadowCenter='';let u={};for(let k of ['vp','light','eye','sky','shadow','actorShadow','shadowsOn','waterEffects','worldSurfaceDetail','tm','daylight','isWater','lava','bridgeGhostOpacity','villageLamps[0]','nightGlow','softGlow'])u[k]=gl.getUniformLocation(main,k);function slot(k){let s=slots[k];if(!s.count)return;gl.bindVertexArray(s.vao);gl.drawArrays(gl.TRIANGLES,0,s.count)}return {name:'WebGL2 offline',surface,contextLost:()=>gl.isContextLost(),update(k,data){let s=slots[k];gl.bindBuffer(gl.ARRAY_BUFFER,s.buf);if(k==='dynamic'){if(!s.capacity||s.capacity<data.byteLength){s.capacity=Math.max(4096,Math.ceil(data.byteLength*1.25));gl.bufferData(gl.ARRAY_BUFFER,s.capacity,gl.DYNAMIC_DRAW)}if(data.length)gl.bufferSubData(gl.ARRAY_BUFFER,0,data)}else gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);s.count=data.length/9;if(k==='terrain'||k==='objects'||k.startsWith('scenery'))shadowDirty=true;if(k==='dynamic')actorShadowDirty=true},render(now){let dpr=gpuPixelRatio(),w=Math.max(1,Math.floor(canvas.clientWidth*dpr)),h=Math.max(1,Math.floor(canvas.clientHeight*dpr));if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h}let center=detailOrigin.join(',');if(center!==shadowCenter){shadowCenter=center;let [x,z]=detailOrigin;light=mul(ortho(-62,62,-62,62,1,170),look([x-55,80,z+45],[x,0,z]));shadowDirty=actorShadowDirty=true}if(graphics.shadows!==shadowEnabled){shadowEnabled=graphics.shadows;for(const [tex,size] of [[shadow,2048],[actorShadow,1024]]){const side=shadowEnabled?size:1;gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,side,side,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)}shadowDirty=actorShadowDirty=true}if(graphics.shadows&&shadowDirty){shadowDirty=false;gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,2048,2048);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(depth);gl.uniformMatrix4fv(gl.getUniformLocation(depth,'light'),false,light);slot('terrain');slot('objects');for(let k of SCENERY_KEYS)slot(k);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}if(graphics.shadows&&actorShadowDirty){actorShadowDirty=false;gl.bindFramebuffer(gl.FRAMEBUFFER,actorFb);gl.viewport(0,0,1024,1024);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(depth);gl.uniformMatrix4fv(gl.getUniformLocation(depth,'light'),false,light);slot('dynamic');gl.bindFramebuffer(gl.FRAMEBUFFER,null)}let eye=eyePosition(),sky=skyColor();gl.viewport(0,0,w,h);gl.clearColor(...sky,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(main);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadow);gl.uniform1i(u.shadow,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,actorShadow);gl.uniform1i(u.actorShadow,1);gl.uniform1f(u.shadowsOn,graphics.shadows?1:0);gl.uniform1f(u.waterEffects,graphics.water?1:0);gl.uniformMatrix4fv(u.light,false,light);gl.uniformMatrix4fv(u.vp,false,mul(persp(.73,w/h,.15,360),look(eye,target)));gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.sky,sky);gl.uniform1f(u.tm,weatherMotion.matches?0:now);gl.uniform1f(u.daylight,worldLighting().day);gl.uniform1f(u.lava,R()==='Nether'?1:0);gl.uniform4fv(u['villageLamps[0]'],lightArray());gl.uniform1f(u.nightGlow,nightLight());gl.uniform1f(u.softGlow,graphics.bloom?1:0);gl.uniform1f(u.isWater,0);gl.uniform1f(u.worldSurfaceDetail,1);slot('terrain');slot('objects');for(let k of SCENERY_KEYS)slot(k);
gl.uniform1f(u.worldSurfaceDetail,0);slot('dynamic');
gl.uniform1f(u.worldSurfaceDetail,1);slot('placement');gl.uniform1f(u.isWater,1);slot('water');if(slots.bridgeGhost.count){gl.uniform1f(u.bridgeGhostOpacity,BRIDGE_GHOST_OPACITY);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);slot('bridgeGhost');gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(u.bridgeGhostOpacity,0)}}}}

// Static scenery can keep its sun depth until it changes. Moving voxel meshes
// need depth from the same geometry now on screen, not an earlier walk pose.
function threeMovingShadow(T,renderer,sun){
 // WebGL2 does the bilinear comparison in one lookup. Older contexts can use packed depth.
 const side=1024,hardwareCompare=renderer.capabilities.isWebGL2;
 const stage=new T.Scene(),material=new T.MeshDepthMaterial({
  side:T.BackSide,colorWrite:!hardwareCompare,depthPacking:T.RGBADepthPacking
 });
 const caster=new T.Mesh(new T.BufferGeometry(),material);
 caster.frustumCulled=false;stage.add(caster);
 if(!hardwareCompare)stage.background=new T.Color(1,1,1);
 const depthUniform={value:null},ready={value:0};
 let target=null,dirty=true;
 const sampler=hardwareCompare?'highp sampler2DShadow':'sampler2D';
 const sample=hardwareCompare?'return texture(blockshireMovingDepth,q);':`
  vec2 px=vec2(1./${side}.);
  vec2 grid=q.xy*${side}.-.5,f=fract(grid),uv=(floor(grid)+.5)*px;
  return mix(mix(step(q.z,unpackRGBAToDepth(texture2D(blockshireMovingDepth,uv))),
                 step(q.z,unpackRGBAToDepth(texture2D(blockshireMovingDepth,uv+vec2(px.x,0.)))),f.x),
             mix(step(q.z,unpackRGBAToDepth(texture2D(blockshireMovingDepth,uv+vec2(0.,px.y)))),
                 step(q.z,unpackRGBAToDepth(texture2D(blockshireMovingDepth,uv+px))),f.x),f.y);`;
 const receive=`
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 uniform ${sampler} blockshireMovingDepth;
 uniform float blockshireMovingReady;
 float movingShadowAt(vec4 coord,float bias){
  if(blockshireMovingReady<.5)return 1.;
  vec3 q=coord.xyz/coord.w;q.z+=bias;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  ${sample}
 }
 #endif
 `;
 // Use the same direction, receiver bias and light coordinates as Three's
 // static map. Take the darker visibility, not a second light or double shade.
 const staticTerm='getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
 const lighting=T.ShaderChunk.lights_fragment_begin.replace(staticTerm,
  'min('+staticTerm+', movingShadowAt( vDirectionalShadowCoord[ i ], directionalLightShadow.shadowBias ))');
 if(lighting===T.ShaderChunk.lights_fragment_begin)throw Error('Three.js shadow shader does not match the pinned renderer');
 function release(){
  target?.dispose();target=null;depthUniform.value=null;ready.value=0;dirty=true;
 }
 return {
  inject(shader){
   shader.uniforms.blockshireMovingDepth=depthUniform;shader.uniforms.blockshireMovingReady=ready;
   shader.fragmentShader=shader.fragmentShader.replace('#include <packing>','#include <packing>\n'+receive)
    .replace('#include <lights_fragment_begin>',lighting);
  },
  invalidate(){dirty=true},
  release,
  dispose(){release();material.dispose()},
  render(geometry){
   if(!geometry.getAttribute('position')?.count){ready.value=0;return}
   if(!dirty)return;
   if(!target){
    if(hardwareCompare){
     const depth=new T.DepthTexture(side,side,T.UnsignedShortType);
     depth.minFilter=depth.magFilter=T.LinearFilter;depth.compareFunction=T.LessEqualCompare;
     target=new T.WebGLRenderTarget(side,side,{format:T.RedFormat,depthTexture:depth});
    }else target=new T.WebGLRenderTarget(side,side,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    depthUniform.value=hardwareCompare?target.depthTexture:target.texture;
   }
   // Reuse the animated interleaved geometry buffer; no new mesh data or CPU skinning.
   caster.geometry=geometry;
   sun.updateMatrixWorld();sun.target.updateMatrixWorld();sun.shadow.updateMatrices(sun);
   renderer.setRenderTarget(target);
   try{renderer.render(stage,sun.shadow.camera)}finally{renderer.setRenderTarget(null)}
   ready.value=1;dirty=false;
  }
 }
}
function makeThree(T,surface=canvas){let r=new T.WebGLRenderer({canvas:surface,antialias:true,alpha:false,powerPreference:'high-performance'});captureGPU(r.getContext());r.debug.checkShaderErrors=true;r.debug.onShaderError=(gl,program,vs,fs)=>{throw Error('Three.js shader error: '+gl.getProgramInfoLog(program)+' '+gl.getShaderInfoLog(fs))};r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false;r.shadowMap.type=T.PCFSoftShadowMap;r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.04;let scene=new T.Scene(),cam=new T.PerspectiveCamera(.73*180/Math.PI,1,.15,360),sun=new T.DirectionalLight(0xffe6c2,2.35),hemi=new T.HemisphereLight(0xc4e2ff,0x8d805e,1.25);scene.add(sun,hemi);sun.position.set(-55,80,45);scene.add(sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-62,right:62,top:62,bottom:-62,near:1,far:170});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00012;sun.shadow.normalBias=.045;sun.shadow.radius=3;const movingShadow=threeMovingShadow(T,r,sun);let mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.85}),animatedMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.85}),lampUniform={value:lightArray()},nightUniform={value:0},glowUniform={value:0};mat.defines.BLOCKSHIRE_STATIC_SURFACE=1;mat.onBeforeCompile=animatedMat.onBeforeCompile=shader=>{shader.uniforms.villageLamps=lampUniform;shader.uniforms.nightGlow=nightUniform;shader.uniforms.softGlow=glowUniform;movingShadow.inject(shader);shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vTerrainPos; varying vec3 vTerrainNormal;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTerrainPos=position;vTerrainNormal=normal;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vTerrainPos;varying vec3 vTerrainNormal;\n#ifdef BLOCKSHIRE_STATIC_SURFACE\n'+materialGLSL+'\n#endif\n'+localLightGLSL).replace('#include <color_fragment>','#include <color_fragment>\n#ifdef BLOCKSHIRE_STATIC_SURFACE\ndiffuseColor.rgb=surfaceDetail(vTerrainPos,vTerrainNormal,diffuseColor.rgb);\n#endif').replace('#include <opaque_fragment>','#include <opaque_fragment>'.replace('#include <opaque_fragment>','outgoingLight=applyVillageLight(outgoingLight,diffuseColor.rgb,vTerrainPos,normalize(vTerrainNormal),windowGlow(vColor.rgb)*nightGlow);\n#include <opaque_fragment>'))};let reflection=new T.WebGLRenderTarget(512,512,{depthBuffer:true}),mirror=new T.PerspectiveCamera(),reflectMatrix=new T.Matrix4(),reflectionPlane=new T.Plane(new T.Vector3(0,1,0),.49),lastReflect=-1,shadowCenterX=NaN,shadowCenterZ=NaN,shadowChanged=true,reflectionAllocated=false;let waterMat=new T.ShaderMaterial({uniforms:{tm:{value:0},eye:{value:new T.Vector3()},lava:{value:0},daylight:{value:1},waterEffects:{value:1},reflectionMap:{value:reflection.texture},reflectMatrix:{value:reflectMatrix},reflectOn:{value:0}},vertexShader:'varying vec3 P;void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 P;uniform float tm,lava,daylight,reflectOn,waterEffects;uniform vec3 eye;uniform sampler2D reflectionMap;uniform mat4 reflectMatrix;${waterGLSL}void main(){vec3 col=(waterEffects>.5?waterShade(P,eye,tm,lava):mix(vec3(.16,.43,.54),vec3(.87,.31,.08),lava))*mix(mix(.10,.80,daylight),1.,lava);vec3 N=waterNormal(P,tm),V=normalize(eye-P);vec4 q=reflectMatrix*vec4(P,1.);vec2 uv=q.xy/q.w*.5+.5+N.xz*.018;float f=.09+.74*pow(1.-clamp(dot(N,V),0.,1.),4.);if(reflectOn>.5&&lava<.5&&q.w>0.&&all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.))))col=mix(col,texture2D(reflectionMap,uv).rgb,f);gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`});const bridgeGhostMat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:BRIDGE_GHOST_OPACITY,depthWrite:false});let meshes={},staticChunks={};for(let k of SCENE_SLOTS){let m=new T.Mesh(new T.BufferGeometry(),k==='water'?waterMat:k==='dynamic'?animatedMat:k==='bridgeGhost'?bridgeGhostMat:mat);m.castShadow=k!=='water'&&k!=='dynamic'&&k!=='bridgeGhost';m.receiveShadow=k!=='water'&&k!=='bridgeGhost';m.frustumCulled=k==='bridgeGhost';scene.add(m);meshes[k]=m}let w0=0,h0=0,d0=0;return {name:'Three.js',surface,contextLost:()=>r.getContext().isContextLost(),dispose(){movingShadow.dispose();sun.shadow.dispose();r.dispose();reflection.dispose();animatedMat.dispose();bridgeGhostMat.dispose()},update(k,data){let mesh=meshes[k];if(k==='terrain'||k==='objects'||k.startsWith('scenery')){for(let m of staticChunks[k]||[]){scene.remove(m);m.geometry.dispose()}let groups=new Map(),keys=new Int32Array(data.length/27);for(let i=0,t=0;i<data.length;i+=27,t++){let key=(Math.floor((data[i]+data[i+9]+data[i+18])/96)+1024)*2048+Math.floor((data[i+2]+data[i+11]+data[i+20])/96)+1024;keys[t]=key;let a=groups.get(key);if(!a){a={count:0,offset:0};groups.set(key,a)}a.count+=27}for(let a of groups.values())a.data=new Float32Array(a.count);for(let i=0,t=0;i<data.length;i+=27,t++){let a=groups.get(keys[t]);for(let j=0;j<27;j++)a.data[a.offset+j]=data[i+j];a.offset+=27}staticChunks[k]=[];for(let a of groups.values()){let geo=new T.BufferGeometry(),buf=new T.InterleavedBuffer(a.data,9);geo.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0));geo.setAttribute('normal',new T.InterleavedBufferAttribute(buf,3,3));geo.setAttribute('color',new T.InterleavedBufferAttribute(buf,3,6));geo.computeBoundingSphere();let m=new T.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;scene.add(m);staticChunks[k].push(m)}mesh.visible=false;shadowChanged=true;lastReflect=-1;return}if(k==='dynamic')movingShadow.invalidate();if(k==='placement')shadowChanged=true;let existing=mesh.geometry.getAttribute('position')?.data;if(k==='dynamic'&&existing&&existing.array.length===data.length){existing.array.set(data);existing.needsUpdate=true;return}let geo=new T.BufferGeometry(),buf=new T.InterleavedBuffer(data,9);if(k==='dynamic')buf.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0));geo.setAttribute('normal',new T.InterleavedBufferAttribute(buf,3,3));geo.setAttribute('color',new T.InterleavedBufferAttribute(buf,3,6));mesh.geometry.dispose();mesh.geometry=geo;if(k==='terrain'||k==='objects'||k.startsWith('scenery')){shadowChanged=true;lastReflect=-1}},render(now){let w=canvas.clientWidth,h=canvas.clientHeight,d=gpuPixelRatio();if(w!==w0||h!==h0||d!==d0){w0=w;h0=h;d0=d;r.setPixelRatio(d);r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();lastReflect=-1;reflection.setSize(Math.max(128,Math.min(384,Math.floor(w*.25))),Math.max(128,Math.min(256,Math.floor(h*.25))))}let eye=eyePosition(),lighting=worldLighting(),sky=lighting.sky,light=lighting.day;cam.position.set(...eye);cam.lookAt(...target);if(shadowCenterX!==detailOrigin[0]||shadowCenterZ!==detailOrigin[1]){
  [shadowCenterX,shadowCenterZ]=detailOrigin;
  sun.target.position.set(shadowCenterX,0,shadowCenterZ);
  sun.position.set(shadowCenterX-55,80,shadowCenterZ+45);
  shadowChanged=true;movingShadow.invalidate();
 }scene.background=new T.Color(...sky);scene.fog=new T.Fog(scene.background,Math.max(42,distance*.85),Math.max(135,distance+110));lampUniform.value=lightArray();nightUniform.value=nightLight();glowUniform.value=graphics.bloom?1:0;sun.intensity=lighting.sun;hemi.intensity=lighting.ambient;r.toneMappingExposure=lighting.exposure;sun.color.setRGB(.65+.35*light,.76+.21*light,1-.07*light);hemi.color.setRGB(.38+.39*light,.53+.35*light,.88+.12*light);hemi.groundColor.setRGB(.30+.25*light,.34+.16*light,.52-.15*light);waterMat.uniforms.tm.value=weatherMotion.matches?0:now;waterMat.uniforms.eye.value.set(...eye);waterMat.uniforms.lava.value=R()==='Nether'?1:0;waterMat.uniforms.daylight.value=light;if(r.shadowMap.enabled!==graphics.shadows){r.shadowMap.enabled=graphics.shadows;if(!graphics.shadows){
  sun.shadow.map?.dispose();sun.shadow.map=null;movingShadow.release();
 }mat.needsUpdate=animatedMat.needsUpdate=true;shadowChanged=true}
 if(graphics.shadows){
  movingShadow.render(meshes.dynamic.geometry);
  if(shadowChanged){r.shadowMap.needsUpdate=true;shadowChanged=false}
 }
 let reflect=graphics.water&&R()==='Overworld';waterMat.uniforms.waterEffects.value=graphics.water?1:0;waterMat.uniforms.reflectOn.value=reflect&&lastReflect>=0?1:0;if(!reflect&&reflectionAllocated){reflection.dispose();reflectionAllocated=false;lastReflect=-1}if(reflect&&(lastReflect<0||now-lastReflect>(cameraMoving?.10:.25))){lastReflect=now;mirror.copy(cam);mirror.position.set(eye[0],-.98-eye[1],eye[2]);mirror.up.set(0,-1,0);mirror.lookAt(target[0],-.98-target[1],target[2]);mirror.updateMatrixWorld();reflectMatrix.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);meshes.water.visible=false;r.clippingPlanes=[reflectionPlane];r.shadowMap.autoUpdate=false;r.setRenderTarget(reflection);reflectionAllocated=true;r.render(scene,mirror);r.setRenderTarget(null);r.clippingPlanes=[];meshes.water.visible=true;waterMat.uniforms.reflectOn.value=1}r.render(scene,cam)},stats(){return {fps:perfFPS,triangles:r.info.render.triangles,drawCalls:r.info.render.calls,geometries:r.info.memory.geometries,textures:r.info.memory.textures,pixelRatio:r.getPixelRatio(),verticesBySlot:Object.fromEntries(Object.entries(meshes).map(([k,m])=>[k,staticChunks[k]?staticChunks[k].reduce((n,c)=>n+c.geometry.getAttribute('position').count,0):m.geometry.getAttribute('position')?.count||0])),staticChunks:Object.values(staticChunks).reduce((n,a)=>n+a.length,0)}}}}
// Canvas 2D perspective fallback for browsers where GPU APIs are blocked.
// Geometry, orbital camera, hit-testing and simulation are shared with the GPU renderers.
function makeSoftware(){let out=document.createElement('canvas');out.id='softwareView';out.className='worldCanvas';out.style.visibility='hidden';canvas.before(out);let ctx=out.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas rendering is unavailable.');let slots={},image=null,depth=null,pixels=null,lastDraw=-1,dirty=true,cpuScale=.60,lastCost=16,settledFrames=0,renderedFrames=0,visibleFaces=0,drawFPS=0;
const pattern=new Uint8Array(64*64);for(let y=0;y<64;y++)for(let x=0;x<64;x++)pattern[y*64+x]=Math.floor(hash(x,y,159)*255);
function buildFaces(data,k){let groups=new Map();for(let i=0;i<data.length;i+=54){let n=[data[i+3],data[i+4],data[i+5]],c=[data[i+6],data[i+7],data[i+8]],pts=[i,i+9,i+18,i+45].map(j=>[data[j],data[j+1],data[j+2]]);if(k==='terrain'&&n[1]<0||k==='water'&&n[1]!==1)continue;let center=pts.reduce((a,p)=>a.map((v,j)=>v+p[j]*.25),[0,0,0]);let key=Math.floor(center[0]/8)+','+Math.floor(center[2]/8),g=groups.get(key);if(!g){g={faces:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};groups.set(key,g)}g.faces.push({n,c,pts,center,k});for(let p of pts)for(let j=0;j<3;j++){g.lo[j]=Math.min(g.lo[j],p[j]);g.hi[j]=Math.max(g.hi[j],p[j])}}return [...groups.values()].map(g=>{g.center=g.lo.map((v,j)=>(v+g.hi[j])*.5);g.radius=Math.hypot(...g.hi.map((v,j)=>(v-g.lo[j])*.5));return g})}
function clipNear(poly){let next=[];for(let i=0;i<poly.length;i++){let a=poly[i],b=poly[(i+1)%poly.length],ain=a[2]>=.20,bin=b[2]>=.20;if(ain)next.push(a);if(ain!==bin){let t=(.20-a[2])/(b[2]-a[2]);next.push(a.map((v,j)=>v+(b[j]-v)*t))}}return next}
function raster(a,b,c,w,h,base,mat,tm,lr,lg,lb,emit,alpha=1){
 const er=255*lanternEmission[0]*emit,eg=255*lanternEmission[1]*emit,eb=255*lanternEmission[2]*emit;
let area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(Math.abs(area)<.001)return;let inv=1/area,minx=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxx=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),miny=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxy=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));if(minx>maxx||miny>maxy)return;let xa=(b[1]-c[1])*inv,ya=(c[0]-b[0])*inv,xb=(c[1]-a[1])*inv,yb=(a[0]-c[0])*inv,ra=a[2],rb=b[2],rc=c[2];for(let y=miny;y<=maxy;y++){let px=minx+.5,py=y+.5,u=((b[0]-px)*(c[1]-py)-(b[1]-py)*(c[0]-px))*inv,vv=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))*inv;for(let x=minx;x<=maxx;x++,u+=xa,vv+=xb){let t=1-u-vv;if(u<-.00001||vv<-.00001||t<-.00001)continue;let iz=u*ra+vv*rb+t*rc,idx=y*w+x;if(iz<=depth[idx])continue;depth[idx]=iz;let shade=1;if(mat){let U=(u*a[3]+vv*b[3]+t*c[3])/iz,V=(u*a[4]+vv*b[4]+t*c[4])/iz;let U0=U*9,V0=V*9,ix=Math.floor(U0),iy=Math.floor(V0),fx=U0-ix,fy=V0-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);let a0=pattern[(iy&63)*64+(ix&63)],a1=pattern[(iy&63)*64+((ix+1)&63)],b0=pattern[((iy+1)&63)*64+(ix&63)],b1=pattern[((iy+1)&63)*64+((ix+1)&63)],noise=((a0+(a1-a0)*fx)*(1-fy)+(b0+(b1-b0)*fx)*fy)/255-.5;if(mat===1){shade=1+noise*.075}else if(mat===2){let v=V*4,edge=v-Math.floor(v);shade=1+noise*.065-(edge<.065?.18:0)}else if(mat===3){let v=V*3,edge=v-Math.floor(v),u2=U*2+Math.floor(v)*.5;shade=1+noise*.095-((edge<.075||u2-Math.floor(u2)<.055)?.17:0)}else if(mat===4){shade=1+Math.sin(U*3.1+Math.sin(V*2.8+tm*.9)*1.6+tm*1.1)*.035+Math.sin(V*4.2-U*1.7-tm*.8)*.025+noise*.025}}const glow=(u*a[5]+vv*b[5]+t*c[5])/iz;
 let R=Math.min(255,Math.max(0,base[0]*shade+glow*lr+er))|0,
  G=Math.min(255,Math.max(0,base[1]*shade+glow*lg+eg))|0,
  B=Math.min(255,Math.max(0,base[2]*shade+glow*lb+eb))|0;
 if(alpha<1){const old=pixels[idx],back=1-alpha;R=(R*alpha+(old&255)*back)|0;G=(G*alpha+((old>>>8)&255)*back)|0;B=(B*alpha+((old>>>16)&255)*back)|0}
 pixels[idx]=0xff000000|(B<<16)|(G<<8)|R}}}
return {name:'Canvas 3D fallback',surface:out,update(k,data){slots[k]=buildFaces(data,k);dirty=true},render(now){if(now-lastDraw<.024&&image)return;let started=performance.now();if(lastDraw>=0)drawFPS=Math.round(.8*drawFPS+.2/(now-lastDraw));lastDraw=now;let resolution=graphicsLevel('resolution'),desired=resolution==='HD'?1:resolution==='Low'?.45:resolution==='Medium'?.70:cpuScale;let scale=Math.min(Math.round(desired*20)/20,1920/Math.max(1,canvas.clientWidth),1200/Math.max(1,canvas.clientHeight)),w=Math.max(1,Math.round(canvas.clientWidth*scale)),h=Math.max(1,Math.round(canvas.clientHeight*scale));if(!image||out.width!==w||out.height!==h){out.width=w;out.height=h;image=ctx.createImageData(w,h);depth=new Float32Array(w*h);pixels=new Uint32Array(image.data.buffer)}depth.fill(0);let lighting=worldLighting(),sky=lighting.sky,light=lighting.world,night=nightLight(),lamps=activeLights(),eye=eyePosition(),forward=norm(sub(target,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),sc=h/(2*Math.tan(.73/2)),sun=norm([-.65,1,.48]);for(let y=0;y<h;y++){let k=.83+.17*y/h,R=sky[0]*k*255|0,G=sky[1]*k*255|0,B=sky[2]*k*255|0;pixels.fill(0xff000000|(B<<16)|(G<<8)|R,y*w,(y+1)*w)}
const softGlow=graphics.bloom ? .16 : 0;
function glowAt(p,n){if(!lamps.length)return 0;let g=0;
 for(const l of lamps){
  const x=l.x-p[0],y=l.y-p[1],z=l.z-p[2],rr=x*x+y*y+z*z;
  if(rr>=49)continue;
  const d=Math.sqrt(rr),falloff=1-d/7,facing=.35+.65*Math.max(0,(n[0]*x+n[1]*y+n[2]*z)/Math.max(.001,d));
  g+=l.power*falloff*falloff*facing*(1+softGlow*Math.min(1,d/3));
 }
 return g>0?1-Math.exp(-g*.8):0
}
let groups=[];let tan=Math.tan(.73/2),tanX=tan*w/h;for(let k of SCENE_SLOTS)for(let g of slots[k]||[]){let rel=sub(g.center,eye),z=dot(rel,forward),r=g.radius;if(z+r<.15||z-r>340||Math.abs(dot(rel,right))>z*tanX+r*Math.hypot(1,tanX)||Math.abs(dot(rel,up))>z*tan+r*Math.hypot(1,tan))continue;groups.push({g,k,z})}groups.sort((a,b)=>Number(a.k==='bridgeGhost')-Number(b.k==='bridgeGhost')||a.z-b.z);visibleFaces=0;for(let {g,k} of groups)for(let f of g.faces){visibleFaces++;if(dot(f.n,sub(eye,f.center))<=0)continue;let n=f.n,base=f.c,shade=(.68+.36*Math.max(0,dot(n,sun)))*light,mat=0;if(k==='water'){base=R()==='Nether'?[.87,.31,.08]:[.18,.47,.56];shade=R()==='Nether'?1:lighting.water;mat=graphics.water?4:0}else if(k==='terrain'&&n[1]>.5||base[1]>base[0]+.055&&base[1]>base[2]+.07)mat=1;else if(base[0]>base[1]+.09&&base[1]>base[2]+.035&&base[0]<.83)mat=2;else if(Math.max(...base)-Math.min(...base)<.12&&base[0]>.37&&base[0]<.73)mat=3;if(k==='dynamic')mat=0;if(k==='bridgeGhost'){shade=.80;mat=0}let dist=dot(sub(f.center,eye),forward);if(dist<-.5||dist>340)continue;let fog=clamp((dist-Math.max(47,distance*.85))/Math.max(110,distance*.6),0,.66),emit=base[0]>.93&&base[1]>.70&&base[2]<.52?night:0;let rgb=base.map((v,i)=>255*(v*shade*(1-fog)*(k==='water'?1:([.69,.83,1.14][i]+(1-[.69,.83,1.14][i])*lighting.day))+sky[i]*fog));const lr=255*lanternTint[0]*(lanternFill+lanternResponse*base[0]),
 lg=255*lanternTint[1]*(lanternFill+lanternResponse*base[1]),
 lb=255*lanternTint[2]*(lanternFill+lanternResponse*base[2]),
 lampPeak=Math.max(lr,lg,lb);
 // Do the soft knee at the lit vertices so the compatibility pixel loop
 // keeps just one interpolated light value, as before.
 const room=Math.max(14,242.25-Math.max(rgb[0],rgb[1],rgb[2])*1.075-255*lanternEmission[0]*emit);
 let poly=f.pts.map(p=>{
  const a=sub(p,eye),u=Math.abs(n[0])>.6?p[2]:p[0],v=Math.abs(n[1])>.6?p[2]:p[1];
  let glow=glowAt(p,n);const peak=glow*lampPeak;
  if(peak>room*.65)glow*=room/(room+peak-room*.65);
  return [dot(a,right),dot(a,up),dot(a,forward),u,v,glow]
 });if(poly.every(p=>p[2]<.2))continue;if(poly.some(p=>p[2]<.2))poly=clipNear(poly);let pp=poly.map(p=>{let iz=1/p[2];return [w/2+p[0]*sc*iz,h/2-p[1]*sc*iz,iz,p[3]*iz,p[4]*iz,p[5]*iz]});if(pp.every(p=>p[0]<0)||pp.every(p=>p[0]>w)||pp.every(p=>p[1]<0)||pp.every(p=>p[1]>h))continue;for(let j=1;j<pp.length-1;j++)raster(pp[0],pp[j],pp[j+1],w,h,rgb,mat,mat===4&&weatherMotion.matches?0:now,lr,lg,lb,emit,k==='bridgeGhost'?BRIDGE_GHOST_OPACITY:1)}ctx.putImageData(image,0,0);dirty=false;renderedFrames++;lastCost=performance.now()-started;if(resolution==='Auto'&&renderedFrames%6===0){if(lastCost>32){cpuScale=Math.max(.3,cpuScale-.05);settledFrames=0}else if(lastCost<17&&!cameraMoving){if(++settledFrames>=3){cpuScale=Math.min(1,cpuScale+.05);settledFrames=0}}else settledFrames=0}},stats(){return {renderedFrames,visibleFaces,scale:cpuScale,lastCost,width:out.width,height:out.height,fps:drawFPS}}}
}
function rayGround(clientX,clientY){let rect=canvas.getBoundingClientRect(),u=(clientX-rect.left)/rect.width*2-1,vs=1-(clientY-rect.top)/rect.height*2,eye=eyePosition(),forward=norm(sub(target,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),f=Math.tan(.73/2),ray=norm(forward.map((a,i)=>a+right[i]*u*f*rect.width/rect.height+up[i]*vs*f));if(ray[1]>=-.005)return null;for(let t=0;t<360;t+=.25){let p=eye.map((v,i)=>v+t*ray[i]),x=Math.round(p[0]),z=Math.round(p[2]);if(!inside(x,z))continue;if(p[1]<=(wet(x,z)?-.49:ground(x,z))+.045)return {x,z,rawX:p[0],rawZ:p[2]}}return null}
function rayBox(ray,lo,hi){let near=0,far=360;for(let i=0;i<3;i++){let d=ray.dir[i],o=ray.eye[i];if(Math.abs(d)<1e-7){if(o<lo[i]||o>hi[i])return Infinity;continue}let a=(lo[i]-o)/d,b=(hi[i]-o)/d;near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));if(near>far)return Infinity}return near}
let expandMode=false,previousCamera=null,moveId=null,rotation=0,flattenMode=false,flattenLevel=null,flattenBrush=3,flattenTarget=null;
function resetTools(){pendingCottageStyle=null;touchBuildDrawing=false;touchBuildStatusKey='';removePathMode=false;clearLine();pathSize=1;if(moveId!==null){objectsDirty=true;lastDynamic=0;placementCache.key='';overlayKey=''}mode=null;moveId=null;flattenMode=false;flattenLevel=null;flattenTarget=null;rotation=0;hover=null;$('flattenTool').classList.remove('active')}
function toggleExpansion(force){let next=typeof force==='boolean'?force:!expandMode;if(next===expandMode)return;expandMode=next;resetTools();inspectTool=false;$('inspectTool').classList.remove('active');$('inspectTool').setAttribute('aria-pressed','false');$('expandTool').classList.toggle('active',next);$('expandTool').setAttribute('aria-pressed',String(next));$('expandLegend').classList.toggle('show',next);if(next){previousCamera={target:[...target],az,el,distance};selected=null;target=[0,0,0];az=0;el=1.52;distance=220;window.gameHUD?.hidePanels();toast('Select a gold-outlined neighbouring plot to claim it.')}else if(previousCamera){({az,el,distance}=previousCamera);target=previousCamera.target;previousCamera=null}renderUI()}window.toggleExpansion=toggleExpansion;
function toggleFlatten(){stopFollowing();if(expandMode)toggleExpansion(false);let next=!flattenMode;resetTools();flattenMode=next;inspectTool=false;$('inspectTool').classList.remove('active');$('flattenTool').classList.toggle('active',next);$('inspectTool').setAttribute('aria-pressed','false');selected=null;window.gameHUD?.hidePanels();renderUI();if(next)toast('Pick a reference tile, select an area, then Apply.')}window.toggleFlatten=toggleFlatten;
let inspectTool=false;function toggleInspect(){if(expandMode)toggleExpansion(false);resetTools();inspectTool=!inspectTool;mode=null;hover=null;selected=null;window.gameHUD?.hidePanels();$('inspectTool').classList.toggle('active',inspectTool);$('inspectTool').setAttribute('aria-pressed',String(inspectTool));renderUI();toast(inspectTool?'Inspect mode · click any block, resource or creature':'Inspect mode off')}window.toggleInspect=toggleInspect;
function pickWorld(cx,cy,reach=Infinity){let ray=screenRay(cx,cy),hits=[];function test(kind,id,x,z,y,rx,rz,height){if(Math.abs(x-ray.eye[0])>reach+rx||Math.abs(z-ray.eye[2])>reach+rz)return;let d=rayBox(ray,[x-rx,y,z-rz],[x+rx,y+height,z+rz]);if(Number.isFinite(d)&&d<=reach)hits.push({kind,id,d})}
for(let d of discoveries().filter(d=>d.realm===R()&&!d.dismantled&&(d.landmark||!d.claimed)))test('discovery',d.id,d.x,d.z,ground(d.x,d.z),.65,.65,d.riverRuin?3.6:.9);for(let e of S.events.filter(e=>onrealm(e)&&e.hp>0))test('hostile',e.id,e.x,e.z,e.kind==='dragon'?5:ground(Math.round(e.x),Math.round(e.z)),e.kind==='dragon'?2:.5,e.kind==='dragon'?2:.5,e.kind==='dragon'?3:1.9);for(let w of workers()){if(w.sleepState==='indoors'||w.insideMineId||w.insideMayorHall)continue;if(w.sleepState==='camp'){const b=campSleepBounds(w);test('worker',w.id,b.x,b.z,b.y,b.rx,b.rz,b.h);continue}let tower=w.station&&buildings().find(b=>b.id===w.station&&complete(b));let x=tower?tower.x:w.x,z=tower?tower.z:w.z,y=tower?ground(x,z)+3.9:bridgeAt(x,z)?bridgeDeckHeight(x,z):Math.max(-.35,ground(Math.round(x),Math.round(z)));test('worker',w.id,x,z,y,isChild(w)?.30:.45,isChild(w)?.28:.4,isChild(w)?1.15:1.85)}
if(traderVisible()){let t=S.trader;test('trader',t.id,t.x,t.z,Math.max(-.35,ground(Math.round(t.x),Math.round(t.z))),.43,.38,1.85)}
{let p=campChest();test('chest','camp',p.x,p.z,townHeight(),.51,.51,.72);if(R()==='Overworld'){let c=townPosition(),y=townHeight(),q=S.townPosition?2:1.48;test('town','core',c.x,c.z,y,q,q,.20);if(!civicCore()){for(let [x,z,rx,height] of [[0,.24,.36,.65],[.7,-.7,.36,.6],[-1.5,.8,.19,2.5]]){let p=townLocal(x,z);test('town','core',p.x,p.z,y,rx,rx,height)}}}for(let a of visiblePenLivestock())test('animal',a.id,a.x,a.z,...renderedAnimalBounds(a));for(let n of makeNodes(R())){if(resourceHidden(n)||blocked(n.x,n.z)||n.type==='animals'||S.depleted[n.id]&&n.type!=='wood'||n.type==='wood'&&growStage(n)===0)continue;let tree=n.type==='wood';test('resource',n.id,n.x,n.z,ground(n.x,n.z),tree?.85:.48,tree?.85:.48,tree?3.8:.9)}}
for(let b of buildings()){let q=specs[b.type].size/2,height=b.hp<=0?.7:!complete(b)?Math.max(.65,b.progress*3):['farm','melon','pen','road','cobble','quartz','bridge','fishdock','redwire','lever'].includes(b.type)?1.0:['tower','ballista','hall'].includes(b.type)?5.5:b.type==='wall'?2.2:b.type==='lamp'?2.5:b.type==='well'?2.8:4.8;test(b.type==='civic'?'town':'building',b.type==='civic'?'core':b.id,b.x,b.z,b.type==='civic'?townHeight():foundationHeight(b.x,b.z,specs[b.type].size),q,q,['civic','castle','palace'].includes(b.type)?7.5:height+Math.max(0,levelOf(b)-1)*.7)}
hits.sort((a,b)=>a.d-b.d);return hits[0]||null}

/* Touch construction: preview first, commit only from the dedicated action bar. */
let touchBuildDrawing=false,touchBuildStatusKey='';
function touchGame(){return window.phoneLayout?.matches??matchMedia('(pointer:coarse), (max-width:740px), (max-width:950px) and (max-height:560px)').matches}
function touchPlacement(){return touchGame()&&!!mode&&!!specs[mode]&&!removePathMode&&!player}
function touchPlacementCheck(){
 if(!touchPlacement())return {err:'No blueprint selected',cost:{}};
 if(lineDraw){let check=lineCheck();return {...check,line:true}}
 let cost=moveId!==null?{}:sizedPath(mode)?pathCost(mode):localConstructionQuote(mode,placementPoint(mode,hover)||buildCataloguePoint());
 if(!hover)return {err:'Tap clear ground to position the preview',cost};
 let p=placementPoint(mode,hover),ignore=moveId===null?null:buildings().find(b=>b.id===moveId);
 let err=sizedPath(mode)?pathError(mode,p.x,p.z):canBuild(mode,p.x,p.z,ignore,null,rotation);
 if(!err&&!can(cost))err='Not enough resources';
 return {p,cost,err}
}
// A phone gesture grabs only the actual ghost mesh or its marked footprint.
function touchCanGrabPreview(){return touchPlacement()&&!lineTool()&&!lineDraw&&!expandMode&&!flattenMode}
function rayHitsPreview({eye:[ox,oy,oz],dir:[dx,dy,dz]},vertices){
 for(let i=0;i<vertices.length;i+=27){
  const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
  const ax=vertices[i+9]-x,ay=vertices[i+10]-y,az=vertices[i+11]-z;
  const bx=vertices[i+18]-x,by=vertices[i+19]-y,bz=vertices[i+20]-z;
  const hx=dy*bz-dz*by,hy=dz*bx-dx*bz,hz=dx*by-dy*bx,det=ax*hx+ay*hy+az*hz;
  if(Math.abs(det)<1e-7)continue;
  const sx=ox-x,sy=oy-y,sz=oz-z,u=(sx*hx+sy*hy+sz*hz)/det;
  if(u<0||u>1)continue;
  const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax,w=(dx*qx+dy*qy+dz*qz)/det;
  if(w<0||u+w>1)continue;
  const t=(bx*qx+by*qy+bz*qz)/det;
  if(t>=.15&&t<=360)return true
 }
 return false
}
function pickTouchGhost(e){
 if(!touchCanGrabPreview()||!hover)return null;
 const at=placementPoint(mode,hover),q=specs[mode].size/2,anchor=placementScreenPoint(at);
 if(!anchor)return null;
 const ray=screenRay(e.clientX,e.clientY),base=foundationHeight(at.x,at.z,q*2)+.055;
 const t=(base-ray.eye[1])/ray.dir[1],x=ray.eye[0]+t*ray.dir[0],z=ray.eye[2]+t*ray.dir[2];
 if(!(t>=.15&&t<=360&&Math.abs(x-at.x)<=q&&Math.abs(z-at.z)<=q)){
  const vertices=placementMeshData&&placementMeshKey===placementKey(at)?placementMeshData:placementGeometry(at.x,at.z);
  if(!rayHitsPreview(ray,vertices))return null
 }
 // Keep a roof grab offset from the centre of the ground footprint. It
 // won't jump to the tile directly beneath the fingertip when the drag begins.
 const from=rayGround(...anchor);
 return {mode,realm:R(),moveId,hover,dx:e.clientX-anchor[0],dy:e.clientY-anchor[1],
  biasX:from?at.x-from.rawX:0,biasZ:from?at.z-from.rawZ:0};
}
function matchingTouchGhost(grab){return !!grab&&mode===grab.mode&&moveId===grab.moveId&&R()===grab.realm}
function moveTouchGhost(e,grab){
 if(!touchCanGrabPreview()||!matchingTouchGhost(grab))return;
 const p=rayGround(e.clientX-grab.dx,e.clientY-grab.dy);
 if(!p)return;
 const rawX=p.rawX+grab.biasX,rawZ=p.rawZ+grab.biasZ;
 const next={x:Math.round(rawX),z:Math.round(rawZ),rawX,rawZ},a=placementPoint(mode,hover),b=placementPoint(mode,next);
 if(a?.x===b.x&&a?.z===b.z)return;
 hover=next;overlayKey='';touchBuildStatusKey='';renderTouchPlacement()
}
function touchPreviewAt(p){if(!touchPlacement()||!p)return false;clearLine();hover={...p};const options=$('touchBuildDock')?.querySelector('details');if(options)options.open=false;overlayKey='';touchBuildStatusKey='';renderTouchPlacement();return true}
function placementViewport(){
 const r=canvas.getBoundingClientRect(),dockEl=$('touchBuildDock'),dock=dockEl.getBoundingClientRect(),header=document.querySelector('.top .res').getBoundingClientRect();
 return {r,dockEl,dock,side:dock.width>0&&dock.width<r.width*.6,top:Math.max(r.top+14,header.bottom+14)}
}
function placementPlayArea(view=placementViewport()){
 // Keep a dependable clear rectangle for Find and for the full-width portrait dock.
 const {r,dock,top,side}=view;
 return {left:r.left+16,right:Math.max(r.left+70,side?dock.left-16:r.right-16),top,bottom:Math.max(top+34,!side&&dock.height?dock.top-12:r.bottom-18)}
}
function placementScreenPoint(p){
 if(!p)return null;
 const r=canvas.getBoundingClientRect(),q=projectionOverlay(r.width,r.height)([p.x,foundationHeight(p.x,p.z,specs[mode].size)+.08,p.z]);
 return q?[q[0]+r.left,q[1]+r.top]:null
}
function placementAreaPoint(){
 const a=placementPlayArea();
 return [(a.left+a.right)*.5,(a.top+a.bottom)*.5]
}
function placementVisible(p,drawn=null){
 const view=placementViewport(),{r,dockEl,dock,top,side}=view,project=projectionOverlay(r.width,r.height);
 // Portrait retains its existing anchor bounds. With a side dock the world
 // extends above and beside it, so use the full canvas and subtract the actual obstruction.
 const bounds=side?{left:r.left+16,right:r.right-16,top,bottom:r.bottom-18}:placementPlayArea(view);
 const blocked=side?[dock]:[],options=side&&dockEl.querySelector('details[open]>div');
 if(options)blocked.push(options.getBoundingClientRect());
 const covered=(left,up,right,bottom)=>blocked.some(b=>b.width&&b.height&&left<b.right+8&&right>b.left-8&&up<b.bottom+8&&bottom>b.top-8);
 function point(q,h){
  const v=project([q.x,h,q.z]);return v?[v[0]+r.left,v[1]+r.top]:null
 }
 function visible(q,h){
  const at=point(q,h);if(!at)return false;
  const [x,y]=at;return x>=bounds.left&&x<=bounds.right&&y>=bounds.top&&y<=bounds.bottom&&!covered(x,y,x,y)
 }
 if(drawn){
  // Long routes do not need to fit on-screen, but some of the preview must be visible.
  for(const q of drawn.cells.values())if(visible(q,ground(q.x,q.z)+.12))return true;
  return false
 }
 if(!p)return false;
 const size=specs[mode].size,floorY=foundationHeight(p.x,p.z,size)+.08;
 if(!visible(p,floorY))return false;
 if(!side)return true;
 // Keep the staged centre in view as before, but reject a ground footprint
 // that really overlaps the side controls even if the centre is clear.
 let left=Infinity,up=Infinity,right=-Infinity,bottom=-Infinity;
 const half=size*.5;
 for(const dx of [-half,half])for(const dz of [-half,half]){
  const v=point({x:p.x+dx,z:p.z+dz},floorY);if(!v)return false;
  left=Math.min(left,v[0]);up=Math.min(up,v[1]);right=Math.max(right,v[0]);bottom=Math.max(bottom,v[1])
 }
 return !covered(left,up,right,bottom)
}
function refocusPlacement(p){
 if(!p)return;
 target=[p.x,Math.max(-.42,ground(Math.round(p.x),Math.round(p.z))),p.z];
 distance=clamp(distance,10,30);
 const q=placementScreenPoint(p),c=placementAreaPoint();
 if(q)panCamera(q[0],q[1],c[0],c[1]);
 overlayKey='';touchBuildStatusKey='';
}
function touchInitPreview(){
 if(!touchPlacement())return;
 stopFollowing();renderTouchPlacement();
 if(!hover){
  const [x,y]=placementAreaPoint();
  hover=rayGround(x,y)||{x:Math.round(target[0]),z:Math.round(target[2]),rawX:target[0],rawZ:target[2]};
 }else{
  const at=placementPoint(mode,hover);
  if(!placementVisible(at))refocusPlacement(at);
 }
 overlayKey='';touchBuildStatusKey='';renderTouchPlacement()
}
function renderTouchPlacement(){
 let dock=$('touchBuildDock');if(!dock)return;let active=touchPlacement()&&!$('modal').classList.contains('show');if(dock.hidden===active)dock.hidden=!active;if(!active){touchBuildStatusKey='';return}
 const interacting=!!drag||touchPoints.size>0,here=hover?placementPoint(mode,hover):null,visible=placementVisible(here,lineDraw);
 let key=[R(),mode,moveId,rotation,pathSize,placementSnap,placementGrid,touchBuildDrawing,visible,interacting,lineVersion,hover?.rawX,hover?.rawZ,hover?.x,hover?.z,navRevision,kingdomState().rank,...Object.values(S.r)].join('|');
 if(touchBuildStatusKey===key)return;touchBuildStatusKey=key;
 let check=touchPlacementCheck(),name=(moveId!==null?'Move ':'')+(mode==='house'?LIFE_STYLES[cottagePlacementStyle()]?.[0]||specs[mode].name:specs[mode].name),status=$('touchBuildStatus'),confirm=$('touchBuildConfirm');
 $('touchBuildName').textContent=name;$('touchBuildIcon').textContent=specs[mode].icon||'▧';$('touchBuildCost').textContent=moveId!==null?'No material cost':(costText(check.cost)||'No material cost')+(check.p?growthPriceLabel(mode,check.p):'');
 const offscreen=!!(here||lineDraw)&&!visible;
 const feedback=offscreen?'Preview is offscreen · tap Find':check.err||(check.line?check.cells.length+' tiles ready · tap Build':touchCanGrabPreview()?(drag?.ghost?'Drag to position · release to preview':'Drag preview or tap ground'):'Tap ground to adjust, or Build here');
 if(status.textContent!==feedback)status.textContent=feedback;status.classList.toggle('invalid',!!check.err||offscreen);
 confirm.disabled=interacting||!!check.err||offscreen;
 confirm.textContent=moveId!==null?'Move here':check.line?'Build '+check.cells.length:'Build here';
 $('touchBuildRotate').hidden=!canRotateBlueprint(mode);$('touchBuildLength').hidden=!sizedPath(mode);$('touchBuildLength').textContent='Length '+pathSize;$('touchBuildDraw').hidden=!lineTool();$('touchBuildDraw').textContent=touchBuildDrawing?'Drawing on':'Draw line';$('touchBuildDraw').classList.toggle('draw-active',touchBuildDrawing);$('touchBuildDraw').setAttribute('aria-pressed',String(touchBuildDrawing));$('touchBuildGrid').textContent=placementGrid?'Grid on':'Grid off';$('touchBuildSnap').textContent=tileStructure(mode)?'Tile snap':placementSnap?'Snap on':'Snap off';$('touchBuildSnap').disabled=tileStructure(mode);
 $('touchBuildHint').textContent=touchBuildDrawing?'Drag to draw. Pinch to move the camera.':touchCanGrabPreview()?'Drag the preview to move it. Drag elsewhere to pan or pinch to zoom.':'Tap ground to move preview. Drag to pan; pinch to zoom.';
}
$('touchBuildDock').querySelector('details').addEventListener('toggle',()=>{if(touchPlacement())renderTouchPlacement()});
window.touchBuildConfirm=()=>{if(!touchPlacement()||drag||touchPoints.size)return;let check=touchPlacementCheck();if(check.err){toast(check.err);return}if(!placementVisible(check.p,lineDraw)){toast('Tap Find to see the preview before building.');return}if(check.line){window.buildDrawnLine();hover=null;touchInitPreview();return}let type=mode,p=check.p;if(sizedPath(type)&&pathSize>1){let cells=pathCells(p.x,p.z);for(let cell of cells)if(!build(type,cell.x,cell.z))break}else if(!build(type,p.x,p.z))return;
 if(mode&&specs[mode]){hover=null;touchInitPreview()}else{window.gameHUD?.hidePanels();selected=null;renderSelection(true);toast((specs[type]?.name||'Construction')+(type==='townmove'?' moved':' · work queued'))}saveGame(true);window.gameHUD?.sync();renderTouchPlacement()};
window.touchBuildLength=()=>window.setPathSize(pathSize%3+1);
window.touchBuildToggleDraw=()=>{if(!touchPlacement()||!lineTool())return;touchBuildDrawing=!touchBuildDrawing;clearLine();touchBuildStatusKey='';renderTouchPlacement()};
window.touchBuildBack=()=>{window.cancelPlacement();window.gameHUD?.open('build');renderTabs();renderTiles(true)};
window.touchBuildCenter=()=>{
 if(!touchPlacement())return;
 const drawn=lineDraw?.cells;
 if(drawn?.size){
  const middle=[...drawn.values()][Math.floor(drawn.size/2)];
  refocusPlacement(middle);renderTouchPlacement();
 }else if(hover){refocusPlacement(placementPoint(mode,hover));renderTouchPlacement()}
 else touchInitPreview()
};
function clickWorld(e){if(window.gameHUD?.worldTap())return;let p=rayGround(e.clientX,e.clientY);if(militaryState().placing){if(p&&own(p.x,p.z)&&walkable(p.x,p.z)){militaryState().placing=false;militaryState().rally={...p,realm:R()};saveGame(true);window.gameHUD?.sync();toast('Guard rally point set')}else toast('Choose clear owned land');return}if(expandMode){if(p&&validPlot(tile(p.x,p.z))){selected={kind:'territory',key:tile(p.x,p.z)};revealInspector();renderUI()}return}if(flattenMode){if(p)flattenClick(p);return}if(!mode){let hit=pickWorld(e.clientX,e.clientY);if(hit){workerSheet='details';selected={kind:hit.kind,id:hit.id};revealInspector();renderUI();return}}if(!p)return;if(removePathMode){window.removeSinglePath(p.x,p.z);return}if(mode==='patrol'){if(!own(p.x,p.z))return toast('Patrols must be inside owned territory.');S.patrol.push({x:p.x,z:p.z,realm:R()});cover=true;toast('Patrol waypoint added.');return}if(mode){if(touchPlacement()){touchPreviewAt(p);return}let at=placementPoint(mode,p);if(sizedPath(mode)&&pathSize>1){let err=pathError(mode,at.x,at.z);if(err){toast(err);return}for(let p of pathCells(at.x,at.z))build(mode,p.x,p.z)}else build(mode,at.x,at.z);return}if(e.pointerType==='touch'&&!inspectTool&&!pathAt(p.x,p.z)){selected=null;window.gameHUD?.hidePanels();return}revealInspector();selected=inspectTool||pathAt(p.x,p.z)?{kind:'block',x:p.x,z:p.z}:{kind:'territory',key:tile(p.x,p.z)};renderUI()}

function screenRay(cx,cy){let rect=canvas.getBoundingClientRect(),eye=eyePosition(),forward=norm(sub(target,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),f=Math.tan(.73/2),u=(cx-rect.left)/rect.width*2-1,v=1-(cy-rect.top)/rect.height*2;return {eye,dir:norm(forward.map((a,i)=>a+right[i]*u*f*rect.width/rect.height+up[i]*v*f))}}
function panPlane(cx,cy,y){let {eye,dir}=screenRay(cx,cy);if(dir[1]>-.065)return null;let t=(y-eye[1])/dir[1];if(t<0||t>distance*6)return null;return [eye[0]+dir[0]*t,y,eye[2]+dir[2]*t]}
function panCamera(x0,y0,x1,y1){stopFollowing();let a=panPlane(x0,y0,target[1]),b=panPlane(x1,y1,target[1]);let dx=x1-x0,dy=y1-y0,s=2*distance*Math.tan(.73/2)/Math.max(1,canvas.clientHeight),sx=a&&b?a[0]-b[0]:(-Math.cos(az)*dx-Math.sin(az)*dy/Math.max(.35,Math.sin(el)))*s,sz=a&&b?a[2]-b[2]:(Math.sin(az)*dx-Math.cos(az)*dy/Math.max(.35,Math.sin(el)))*s;let max=Math.hypot(dx,dy)*s*3,mag=Math.hypot(sx,sz);if(mag>max&&mag>0){sx*=max/mag;sz*=max/mag}target[0]=clamp(target[0]+sx,MIN,MAX);target[2]=clamp(target[2]+sz,MIN,MAX)}
window.cancelPlacement=()=>{resetTools();mode=null;selected=null;hover=null;overlayKey='';renderUI();renderSelection(true)};
const touchPoints=new Map();let touchMulti=false,touchCameraMode='pan';try{if(localStorage.getItem(KEY+'-touch-camera-v2')==='orbit')touchCameraMode='orbit'}catch(_){};window.toggleTouchCamera=()=>{touchCameraMode=touchCameraMode==='orbit'?'pan':'orbit';try{localStorage.setItem(KEY+'-touch-camera-v2',touchCameraMode)}catch(_){};window.gameHUD?.sync();toast(touchCameraMode==='orbit'?'One finger turns the camera':'One finger pans the camera')};
let touchCameraGesture=null,touchCameraFrame=0,pendingWorldTap=null;
const MAP_TAP_GAP=260,MAP_TAP_RADIUS=30,MAP_TAP_AGE=300;
function worldTapContext(){
 return [S,R(),mode,moveId,expandMode,flattenMode,removePathMode,inspectTool,touchBuildDrawing,
  touchPlacement(),document.body.dataset.hudPanel,militaryState().placing];
}
function tapContextMatches(tap){
 return touchGame()&&!player&&!$('modal').classList.contains('show')&&
  worldTapContext().every((value,i)=>value===tap.context[i]);
}
function finishWorldTap(commit=false){
 const tap=pendingWorldTap;pendingWorldTap=null;
 if(!tap)return;
 clearTimeout(tap.timer);
 if(commit&&tap.action&&tapContextMatches(tap)){
  clickWorld({clientX:tap.x,clientY:tap.y,pointerType:'touch'});
  if(touchPlacement())renderTouchPlacement()
 }
}
function queueWorldTap(e,drag,action){
 if(!touchGame()){if(action)clickWorld(e);return}
 if(e.timeStamp-drag.startedAt>MAP_TAP_AGE)return;
 finishWorldTap(true);
 const tap={x:e.clientX,y:e.clientY,at:e.timeStamp,action,context:worldTapContext()};
 if(action&&drag.staged&&touchPlacement()&&!expandMode&&!flattenMode&&!militaryState().placing&&!$('modal').classList.contains('show')){
  // A blueprint tap only previews a tile, so it can land immediately.
  // Waiting for double-tap recognition left Build here on the previous tile.
  tap.action=false;
  const p=rayGround(tap.x,tap.y);
  if(p){
   const d=drag.beforeLine,previous=d?.mode===mode&&d.realm===R()?d:{hover,line:lineDraw};
   tap.previewBefore={hover:previous.hover,line:previous.line,optionsOpen:$('touchBuildDock').querySelector('details')?.open??false};
   touchPreviewAt(p)
  }
 }
 pendingWorldTap=tap;tap.timer=setTimeout(()=>{if(pendingWorldTap===tap)finishWorldTap(true)},MAP_TAP_GAP);
}
function takeMapZoom(e){
 const tap=pendingWorldTap;
 if(!tap)return false;
 const gap=e.timeStamp-tap.at;
 const match=gap>=0&&gap<=MAP_TAP_GAP&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=MAP_TAP_RADIUS&&tapContextMatches(tap);
 // A matched map gesture consumes both taps, even when the second finger never drags.
 // Undo only the live preview for that gesture, never for a separate HUD tap.
 if(match&&tap.previewBefore){
  hover=tap.previewBefore.hover;lineDraw=tap.previewBefore.line;++lineVersion;
  const options=$('touchBuildDock').querySelector('details');if(options)options.open=tap.previewBefore.optionsOpen;
  overlayKey='';touchBuildStatusKey=''
 }
 finishWorldTap(!match);
 return match
}
document.addEventListener('pointerdown',e=>{if(e.target!==canvas&&pendingWorldTap)finishWorldTap()},true);
document.addEventListener('keydown',e=>{if(pendingWorldTap&&e.key==='Escape')finishWorldTap()},true);
function touchPair(){
 const [a,b]=touchPoints.values();
 return a&&b?{a,b,x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(8,Math.hypot(a.x-b.x,a.y-b.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)}:null
}
function touchAngle(from,to){return Math.atan2(Math.sin(to-from),Math.cos(to-from))}
function canResetTouchTilt(){
 return touchGame()&&!player&&!expandMode&&touchTiltUsed&&Math.abs(el-DEFAULT_CAMERA_PITCH)>.004
}
window.resetTouchTilt=()=>{
 if(!canResetTouchTilt()||touchPoints.size||drag)return;
 el=DEFAULT_CAMERA_PITCH;touchTiltUsed=false;overlayKey='';
 window.gameHUD?.sync()
};
function startTouchCameraGesture(){
 const p=touchPair();
 if(p)touchCameraGesture={start:p,last:p,kind:null,anchor:null,canOrbit:touchGame()&&!expandMode&&p.d>=24}
}
function stopTouchCameraGesture(commit=false){
 if(touchCameraFrame){cancelAnimationFrame(touchCameraFrame);touchCameraFrame=0}
 if(commit)advanceTouchCamera(true);
 touchCameraGesture=null
}
function queueTouchCamera(){
 if(!touchCameraFrame)touchCameraFrame=requestAnimationFrame(()=>{
  touchCameraFrame=0;advanceTouchCamera(false)
 })
}
function advanceTouchCamera(final){
 const g=touchCameraGesture,to=touchPair();if(!g||!to||touchPoints.size!==2)return;
 if(!g.kind){
  const start=g.start,dx=to.x-start.x,dy=to.y-start.y;
  const ax=to.a.x-start.a.x,ay=to.a.y-start.a.y,bx=to.b.x-start.b.x,by=to.b.y-start.b.y;
  const aTravel=Math.hypot(ax,ay),bTravel=Math.hypot(bx,by);
  const major=Math.max(aTravel,bTravel),minor=Math.min(aTravel,bTravel),dot=ax*bx+ay*by;
  const drift=Math.hypot(dx,dy),spread=Math.hypot(ax-bx,ay-by)*.5;
  const scale=to.d-start.d,turn=touchAngle(start.angle,to.angle);
  const pinch=Math.abs(scale)>=Math.max(7,start.d*.08);
  const twist=Math.abs(turn)>.12&&Math.min(start.d,to.d)>=24;
  const apart=dot<=0&&minor>=Math.max(5,Math.min(8,major*.24));
  if(g.canOrbit&&drift>=8&&minor>=4&&drift>spread*1.5&&dot>0)g.kind='orbit';
  else if(!g.canOrbit){
   if(pinch||twist||drift>=9)g.kind='transform'
  }else if(!pinch&&!twist)g.anchor=null;
  else if(final||apart)g.kind='transform';
  else if(minor<4){
   // A stalled contact may be a delayed projection of the same swipe. Wall
   // time alone is not evidence of a pinch or twist. An intentional anchored
   // gesture can still respond before lift after several real, coherent moves.
   const angular=twist&&(!pinch||Math.abs(turn)*start.d>Math.abs(scale));
   const signed=angular?turn*start.d:scale,amount=Math.abs(signed);
   const key=(aTravel>=bTravel?'a':'b')+(angular?'turn':'zoom')+Math.sign(signed);
   const prev=g.anchor;
   if(!prev||prev.key!==key||amount<prev.amount-4)g.anchor={key,amount,samples:1};
   else if(amount>=prev.amount+4){prev.amount=amount;prev.samples++}
   if(g.anchor.samples>=3&&major>=26)g.kind='transform'
  }else g.anchor=null; // Both are moving, but not yet clearly together or apart.
  if(!g.kind)return;
 }
 const from=g.last;g.last=to;
 if(g.kind==='orbit'){
  const deadzone=d=>Math.sign(d)*Math.max(0,Math.abs(d)-5);
  const dx=deadzone(to.x-g.start.x)-deadzone(from.x-g.start.x);
  const dy=deadzone(to.y-g.start.y)-deadzone(from.y-g.start.y);
  if(!dx&&!dy)return;
  stopFollowing();
  const before=canResetTouchTilt(),pitch=clamp(el+dy*.006,.23,1.52);
  az+=dx*.006;
  if(pitch!==el){el=pitch;touchTiltUsed=Math.abs(el-DEFAULT_CAMERA_PITCH)>.004}
  overlayKey='';
  if(before!==canResetTouchTilt())window.gameHUD?.sync();
  return
 }
 // Pinch and twist retain their anchored zoom/yaw path. Territory overview
 // also keeps the old two-finger pan rather than tilting its map.
 if(to.x===from.x&&to.y===from.y&&to.d===from.d&&to.angle===from.angle)return;
 stopFollowing();const anchor=panPlane(from.x,from.y,target[1]);
 const turn=touchAngle(from.angle,to.angle);
 if(Math.min(from.d,to.d)>24)az+=clamp(turn,-.3,.3);
 distance=clamp(distance*clamp(from.d/to.d,.8,1.25),5,240);
 const next=panPlane(to.x,to.y,target[1]);
 if(anchor&&next){
  target[0]=clamp(target[0]+anchor[0]-next[0],MIN,MAX);
  target[2]=clamp(target[2]+anchor[2]-next[2],MIN,MAX)
 }else panCamera(from.x,from.y,to.x,to.y)
}
function zoomAround(x,y,factor){let before=panPlane(x,y,target[1]);distance=clamp(distance*factor,5,240);let after=panPlane(x,y,target[1]);if(before&&after){target[0]=clamp(target[0]+before[0]-after[0],MIN,MAX);target[2]=clamp(target[2]+before[2]-after[2],MIN,MAX)}}
function abandonLineGesture(d){
 if(!d?.line)return;
 clearLine();
 // A camera gesture or OS cancel is not a path drawing. If a deliberate
 // preview was already present, keep that preview instead of the partial stroke.
 if(d.beforeLine&&mode===d.beforeLine.mode&&R()===d.beforeLine.realm){
  hover=d.beforeLine.hover;
  lineDraw=d.beforeLine.line;
  touchBuildStatusKey='';
 }
}
function abandonPlacementGesture(d){
 abandonLineGesture(d);
 if(matchingTouchGhost(d?.ghost)){
  hover=d.ghost.hover;overlayKey='';touchBuildStatusKey=''
 }
}
function touchDown(e){
 touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(touchPoints.size===2){
  finishWorldTap();
  if(!touchMulti){
   touchMulti=true;
   abandonPlacementGesture(drag);drag=null;
   if(touchPlacement())renderTouchPlacement();
   else{hover=null;if(lineDraw)clearLine()}
  }
  startTouchCameraGesture()
 }else if(touchPoints.size>2)stopTouchCameraGesture();
 return touchMulti
}
function touchMove(e){
 if(!touchPoints.has(e.pointerId))return false;
 touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(!touchMulti)return false;
 if(touchCameraGesture&&touchPoints.size===2)queueTouchCamera();
 return true
}
function touchEnd(e,commit){
 if(!touchPoints.has(e.pointerId))return false;
 const multi=touchMulti;
 if(touchPoints.size===2)stopTouchCameraGesture(commit);
 touchPoints.delete(e.pointerId);
 if(touchPoints.size===2)startTouchCameraGesture();
 if(!touchPoints.size)touchMulti=false;
 return multi
}
// iOS can start native text interaction even when the corresponding
// PointerEvent is cancelled and the canvas has user-select:none. Cancel only
// touches starting on the game surface; HUD controls and editable fields
// keep native focus, links, selection and clipboard behavior.
function suppressNativeWorldTouch(e){if(e.target===canvas&&e.cancelable)e.preventDefault()}
for(const type of ['touchstart','touchmove'])canvas.addEventListener(type,suppressNativeWorldTouch,{passive:false});
const blockingWorldInput=()=>$('modal').classList.contains('show');
function cancelWorldInputForModal(){
 finishWorldTap();abandonPlacementGesture(drag);drag=null;
 stopTouchCameraGesture();touchPoints.clear();touchMulti=false;
 endPlayerLook();endPlayerStick();playerKeys.clear();
 canvas.style.cursor='grab';
 if(document.pointerLockElement===canvas)document.exitPointerLock?.()
}
document.addEventListener('contextmenu',e=>{
 // Preserve native Copy/Paste for save codes and other editable fields.
 if(!e.target.closest?.('input,textarea,[contenteditable]:not([contenteditable="false"]),a[href]'))e.preventDefault()
});
canvas.onpointerdown=e=>{
 if(blockingWorldInput())return;
 if(player){beginPlayerLook(e);return}
 const touching=e.pointerType==='touch';
 let zoom=false;
 if(touching){
  e.preventDefault();
  if(!touchPoints.size)zoom=takeMapZoom(e);
  if($('modal').classList.contains('show'))return;
  canvas.setPointerCapture(e.pointerId);
  if(touchDown(e))return
 }else if(pendingWorldTap)finishWorldTap();
 if(drag||![0,1,2].includes(e.button))return;
 if(!touching){e.preventDefault();canvas.setPointerCapture(e.pointerId)}
 const staged=touchPlacement();
 drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,
  pan:touching?(staged||touchCameraMode==='pan'||expandMode):mouseDragLayout==='orbit-left'?(e.button!==0||e.shiftKey||staged):e.button!==2,
  panOnly:!touching&&!staged&&e.shiftKey,
  button:e.button,id:e.pointerId,moved:false,staged,startedAt:e.timeStamp,zoom};
 if(zoom){canvas.style.cursor='ns-resize';if(staged)renderTouchPlacement();return}
 if(touching&&staged&&e.button===0){
  const ghost=pickTouchGhost(e);
  if(ghost){drag.ghost=ghost;canvas.style.cursor='grabbing';renderTouchPlacement();return}
 }
 if(lineTool()&&e.button===0&&!e.shiftKey&&!expandMode&&!flattenMode&&(!staged||touchBuildDrawing)){
  const p=rayGround(e.clientX,e.clientY);
  if(p){
   if(staged)drag.beforeLine={mode,realm:R(),hover,line:lineDraw};
   const at={x:p.x,z:p.z};clearLine();lineDraw={type:mode,realm:R(),start:at,last:at,cells:new Map([[at.x+','+at.z,at]])};
   drag.line=true;hover=p;canvas.style.cursor='crosshair';
   if(staged)renderTouchPlacement();
   return
  }
 }
 canvas.style.cursor='grabbing';
 if(staged)renderTouchPlacement();
 else if(moveId===null)hover=null
};
canvas.onpointermove=e=>{
 if(blockingWorldInput())return;
 if(player){
  if(document.pointerLockElement===canvas&&player.firstPerson){az-=e.movementX*.003;el=clamp(el+e.movementY*.003,-1.35,1.35);playerViewTarget();return}
  if(playerLook?.id===e.pointerId&&e.pointerType==='mouse'&&!e.buttons){endPlayerLook(e.pointerId);return}
  if(playerLook?.id===e.pointerId){az-=(e.clientX-playerLook.x)*.005;el=clamp(el+(e.clientY-playerLook.y)*.005,player.firstPerson?-1.35:.22,player.firstPerson?1.35:1.2);playerViewTarget();playerLook.x=e.clientX;playerLook.y=e.clientY}
  return
 }
 if(e.pointerType==='touch'&&touchMove(e))return;
 if(drag&&e.pointerId===drag.id){
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(drag.zoom){
   if(!drag.moved){
    if(Math.abs(dy)<6||Math.abs(dy)<Math.abs(dx)*.62)return;
    drag.moved=true;stopFollowing()
   }
   if(dy)zoomAround(drag.startX,drag.startY,Math.exp(clamp(dy,-160,160)*.0085));
   drag.x=e.clientX;drag.y=e.clientY;return
  }
  if(!drag.moved&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<(drag.ghost?5:3))return;
  drag.moved=true;
  if(drag.ghost){moveTouchGhost(e,drag.ghost);return}
  if(drag.line){extendLine(rayGround(e.clientX,e.clientY));return}
  if(drag.pan)panCamera(drag.x,drag.y,e.clientX,e.clientY);
  else{stopFollowing();const sensitivity=e.pointerType==='touch'?.006:.005;az+=(e.pointerType==='touch'?dx:-dx)*sensitivity;el=clamp(el+dy*sensitivity,.23,1.52)}
  drag.x=e.clientX;drag.y=e.clientY
 }else if(!drag&&(mode||expandMode||flattenMode)&&!touchPlacement())hover=rayGround(e.clientX,e.clientY)
};
function endDrag(e,click=false){
 if(player){endPlayerLook(e.pointerId);return}
 const touching=e.pointerType==='touch';
 if(touching&&touchEnd(e,click)){
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  canvas.style.cursor='grab';
  if(touchPlacement())renderTouchPlacement();
  return
 }
 if(!drag||e.pointerId!==drag.id)return;
 const d=drag;drag=null;canvas.style.cursor='grab';
 if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
 const staged=touchPlacement();
 // Crossing a layout breakpoint mid-gesture must not commit a placement.
 if(!click||d.staged!==staged){
  abandonPlacementGesture(d);
  if(staged)renderTouchPlacement();
  return
 }
 if(d.zoom){if(staged)renderTouchPlacement();return}
 if(d.ghost){
  // Touch-up only leaves a staged preview. The tap is eligible for zoom, not a build.
  if(d.moved)moveTouchGhost(e,d.ghost);
  else if(touching)queueWorldTap(e,d,false);
  renderTouchPlacement();
  return
 }
 if(d.line){
  if(d.moved){
   extendLine(rayGround(e.clientX,e.clientY));
   if(lineDraw){if(staged){touchBuildStatusKey='';renderTouchPlacement()}else confirmLine();return}
  }
  clearLine()
 }
 if(!d.moved&&!d.panOnly&&d.button===0){
  if(touching)queueWorldTap(e,d,true);else clickWorld(e)
 }
 if(staged)renderTouchPlacement()
}
canvas.onpointerup=e=>endDrag(e,!blockingWorldInput());
canvas.onpointercancel=e=>endDrag(e);
canvas.onlostpointercapture=e=>endDrag(e);
window.addEventListener('blur',()=>{
 finishWorldTap();abandonPlacementGesture(drag);drag=null;stopTouchCameraGesture();touchPoints.clear();touchMulti=false;canvas.style.cursor='grab';
 if(touchPlacement())renderTouchPlacement()
});
canvas.addEventListener('wheel',e=>{e.preventDefault();if(blockingWorldInput())return;if(player){if(!player.firstPerson)distance=clamp(distance*Math.exp(e.deltaY*.0014),3,10);return}let before=panPlane(e.clientX,e.clientY,target[1]);let delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);distance=clamp(distance*Math.exp(clamp(delta,-180,180)*.0014),5,240);let after=panPlane(e.clientX,e.clientY,target[1]);if(before&&after){target[0]=clamp(target[0]+before[0]-after[0],MIN,MAX);target[2]=clamp(target[2]+before[2]-after[2],MIN,MAX)}},{passive:false});document.addEventListener('keydown',e=>{if($('modal').classList.contains('show')){if(e.key==='Escape'){e.preventDefault();closeModal()}return}if(e.key!=='Escape'&&(e.target?.closest?.('input,select,textarea,[contenteditable=true]')||((e.key===' '||e.key==='Enter')&&e.target?.closest?.('button,summary,a[href]'))))return;if(player){let k=e.key.toLowerCase();if(walkKitKey(e,k))return;if(k==='v'&&!e.repeat){e.preventDefault();playerToggleView();return}if(k==='escape'){e.preventDefault();playerStop();return}if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift',' '].includes(k)){e.preventDefault();playerKeys.add(k);if(k===' '&&!e.repeat)playerJump()}return}if(e.key==='Escape'){e.preventDefault();if(window.gameHUD?.back())return;if(followedWorkerId!==null){window.stopFollowingWorker();return}if(lineDraw){window.clearDrawnLine();return}if(moveId!==null){let id=moveId;resetTools();selected=id==='town'?{kind:'town',id:'core'}:{kind:'building',id};renderUI();renderSelection(true);toast('Move cancelled');return}document.activeElement?.blur?.();closeModal();if(expandMode)toggleExpansion(false);resetTools();inspectTool=false;$('inspectTool').classList.remove('active');$('inspectTool').setAttribute('aria-pressed','false');selected=null;mode=null;overlayKey='';renderUI();renderSelection(true);return}if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;if(e.key.toLowerCase()==='r'&&canRotateBlueprint(mode)&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('modal').classList.contains('show')&&!document.body?.classList.contains('hud-edit')){e.preventDefault();if(!e.repeat)window.rotateBlueprint();return}if(e.key===' '){e.preventDefault();speed=speed?0:1;document.querySelectorAll('[data-speed]').forEach(b=>b.classList.toggle('active',+b.dataset.speed===speed))}let k=e.key.toLowerCase(),s=distance*.035;if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k))stopFollowing();if(k==='w'||k==='arrowup'){target[0]-=Math.sin(az)*s;target[2]-=Math.cos(az)*s}if(k==='s'||k==='arrowdown'){target[0]+=Math.sin(az)*s;target[2]+=Math.cos(az)*s}if(k==='a'||k==='arrowleft'){target[0]-=Math.cos(az)*s;target[2]+=Math.sin(az)*s}if(k==='d'||k==='arrowright'){target[0]+=Math.cos(az)*s;target[2]-=Math.sin(az)*s}target[0]=clamp(target[0],MIN,MAX);target[2]=clamp(target[2],MIN,MAX)});$('home').onclick=()=>{if(expandMode)toggleExpansion(false);home()};$('overhead').onclick=()=>{stopFollowing();target=[0,0,0];distance=220;el=1.48;az=.01;touchTiltUsed=false;window.gameHUD?.sync()};$('coverage').onclick=()=>{cover=!cover;$('coverage').classList.toggle('active',cover)};$('quality').onclick=()=>window.graphicsSettings();$('fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.()};window.addEventListener('beforeunload',()=>{saveGame(true)});
const GRAPHICS_PRESETS={
 HD:{shadows:true,bloom:true,water:true,fish:true},
 Auto:{shadows:true,bloom:false,water:true,fish:false},
 Medium:{shadows:true,bloom:false,water:false,fish:false},
 Low:{shadows:false,bloom:false,water:false,fish:false}
};
const GRAPHICS_EFFECT_PRESETS={
 HD:{resolution:'HD',particles:'high',fog:'high',clouds:'high',snowCover:'high',weatherProps:'high'},
 Auto:{resolution:'Auto',particles:'high',fog:'high',clouds:'high',snowCover:'high',weatherProps:'high'},
 Medium:{resolution:'Medium',particles:'low',fog:'low',clouds:'low',snowCover:'low',weatherProps:'low'},
 Low:{resolution:'Low',particles:'off',fog:'low',clouds:'low',snowCover:'off',weatherProps:'off'}
};
const GRAPHICS_PRESET_LABELS={Low:'Low',Medium:'Medium',HD:'High',Auto:'Auto'};
const GRAPHICS_DETAIL_VALUES={off:'Off',low:'Low',high:'High'},GRAPHICS_BOOLEAN_VALUES={off:'Off',on:'On'};
const GRAPHICS_ROWS={
 resolution:['Render resolution','Lower settings draw fewer pixels and use smaller buffers.',GRAPHICS_PRESET_LABELS],
 particles:['Rain & falling snow','Change the number of visible drops and flakes.',GRAPHICS_DETAIL_VALUES],
 fog:['Fog & storm haze','Reduce atmospheric mist without changing the weather.',GRAPHICS_DETAIL_VALUES],
 clouds:['Clouds','Reduce the number of stylised clouds in the sky.',GRAPHICS_DETAIL_VALUES],
 snowCover:['Ground snow','Choose how much settled snow is drawn on land.',GRAPHICS_DETAIL_VALUES],
 weatherProps:['Weather details','Limit or hide rain capes and fog lantern details.',GRAPHICS_DETAIL_VALUES],
 shadows:['Shadows','Turn off shadow maps on supported graphics engines.',GRAPHICS_BOOLEAN_VALUES],
 water:['Water detail','Simple water or detailed ripples and supported reflections.',{off:'Simple',on:'Detailed'}],
 bloom:['Soft glow','Turn warm environmental glow on or off.',GRAPHICS_BOOLEAN_VALUES],
 fish:['Fish & dolphins','Show decorative river wildlife without changing fishing.',GRAPHICS_BOOLEAN_VALUES]
};
let graphics={...GRAPHICS_PRESETS.HD},graphicsEffects={};
let qualityMode='HD',renderScale=1,cameraMotionAt=-Infinity,perfFPS=0,perfMS=0,perfSampleAt=0,perfFrames=0,lastCameraKey='',cameraMoving=false;
function graphicsLevel(key){return graphicsEffects[key]??GRAPHICS_EFFECT_PRESETS[qualityMode][key]}
try{
 const saved=JSON.parse(localStorage.getItem(KEY+'-graphics')||'null'),preset=saved?.preset==='High'?'HD':saved?.preset;
 if(Object.hasOwn(GRAPHICS_PRESETS,preset)){
  qualityMode=preset;graphics={...GRAPHICS_PRESETS[preset]};
  for(const k of Object.keys(graphics))if(typeof saved.options?.[k]==='boolean')graphics[k]=saved.options[k];
  for(const k of Object.keys(GRAPHICS_EFFECT_PRESETS[preset])){
   const value=saved.effects?.[k];
   if(typeof value==='string'&&Object.hasOwn(GRAPHICS_ROWS[k][2],value)&&value!==GRAPHICS_EFFECT_PRESETS[preset][k])graphicsEffects[k]=value;
  }
 }
}catch(_){}
function saveGraphics(){try{localStorage.setItem(KEY+'-graphics',JSON.stringify({preset:qualityMode,options:graphics,effects:graphicsEffects}))}catch(_){}}
function graphicsCustomized(){return Object.keys(graphicsEffects).length!==0||Object.keys(graphics).some(k=>graphics[k]!==GRAPHICS_PRESETS[qualityMode][k])}
function graphicsLabel(){return graphicsCustomized()?'Custom':GRAPHICS_PRESET_LABELS[qualityMode]}
function graphicsChoice(key){return Object.hasOwn(graphics,key)?(graphics[key]?'on':'off'):graphicsLevel(key)}
function syncGraphicsSettings(){
 const button=$('quality');if(button)button.textContent=graphicsLabel();
 const pane=$('graphicsPreferences');if(!pane)return;
 const custom=graphicsCustomized();
 pane.querySelectorAll('[data-graphics-preset]').forEach(button=>{
  const selected=!custom&&button.dataset.graphicsPreset===qualityMode;
  button.classList.toggle('gold',selected);button.setAttribute('aria-pressed',String(selected));
 });
 pane.querySelectorAll('[data-graphics-option]').forEach(input=>{const value=graphicsChoice(input.dataset.graphicsOption);if(input.value!==value)input.value=value});
 $('graphicsPreferenceStatus').textContent=custom?'Custom · based on '+GRAPHICS_PRESET_LABELS[qualityMode]:GRAPHICS_PRESET_LABELS[qualityMode]+' preset';
 $('graphicsMotionNote').hidden=!weatherMotion.matches;
}
function refreshGraphics(resolutionChanged=false){
 if(resolutionChanged)renderScale=1;
 hd=graphicsLevel('resolution')!=='Low';lastDynamic=0;weatherAt=-Infinity;
 saveGraphics();syncGraphicsSettings();
}
window.setGraphicsPreset=p=>{
 if(p==='High')p='HD';
 if(!Object.hasOwn(GRAPHICS_PRESETS,p))return;
 qualityMode=p;graphics={...GRAPHICS_PRESETS[p]};graphicsEffects={};objectsDirty=true;
 refreshGraphics(true);
};
window.setGraphicsEffect=(key,value)=>{
 if(!Object.hasOwn(GRAPHICS_ROWS,key)||typeof value!=='string'||!Object.hasOwn(GRAPHICS_ROWS[key][2],value))return;
 if(Object.hasOwn(graphics,key))graphics[key]=value==='on';
 else if(value===GRAPHICS_EFFECT_PRESETS[qualityMode][key])delete graphicsEffects[key];
 else graphicsEffects[key]=value;
 refreshGraphics(key==='resolution');
};
window.toggleGraphics=key=>{if(Object.hasOwn(graphics,key))window.setGraphicsEffect(key,graphics[key]?'off':'on')};
window.graphicsSettings=()=>{
 const headings={
  resolution:'Display',particles:'Weather',shadows:'World effects'
 };
 const choices=Object.entries(GRAPHICS_ROWS).map(([key,[name,description,values]])=>
  (headings[key]?'<h3 class="graphics-group-title">'+headings[key]+'</h3>':'')+
  '<div class="graphics-option"><div><label for="graphics-'+key+'">'+name+'</label><small id="graphics-'+key+'-hint">'+description+'</small></div><select id="graphics-'+key+'" data-graphics-option="'+key+'" aria-describedby="graphics-'+key+'-hint" onchange="setGraphicsEffect(this.dataset.graphicsOption,this.value)">'+
  Object.entries(values).map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('')+'</select></div>'
 ).join('');
 modal('<div id="graphicsPreferences"><div class="eyebrow">Game settings</div><h1>Graphics</h1><p class="graphics-intro">Pick a preset, or tune effects one at a time. Changes apply immediately and are saved on this device.</p>'+
 '<div class="graphics-preset-grid" role="group" aria-label="Graphics preset">'+
 Object.entries(GRAPHICS_PRESET_LABELS).map(([key,label])=>'<button data-graphics-preset="'+key+'" type="button" onclick="setGraphicsPreset(this.dataset.graphicsPreset)" aria-pressed="false">'+label+'</button>').join('')+
 '</div><p class="graphics-current" id="graphicsPreferenceStatus" role="status"></p><p class="graphics-motion muted" id="graphicsMotionNote" hidden>Reduced motion is on. Falling particles, wildlife animation and cloud drift are paused.</p>'+
 '<details class="menu-section graphics-advanced"'+(graphicsCustomized()?' open':'')+'><summary>Adjust individual effects</summary>'+choices+'<button class="graphics-reset" type="button" onclick="setGraphicsPreset(\'HD\')">Reset to High</button></details>'+
 '<p class="graphics-renderer muted">Renderer: '+escapeText(renderer?.name||'Starting')+'. Shadows require WebGL.</p><div class="graphics-actions"><button onclick="gameMenu()">‹ Settings</button><button class="gold" onclick="closeModal()">Done</button></div></div>');
 syncGraphicsSettings();
};
let bloomCanvas=null,bloomKey='';
function drawBloom(){if(bloomCanvas){bloomCanvas.remove();bloomCanvas=null}bloomKey=''}
function cameraActivity(now){let k=[az,el,distance,...target].map(v=>v.toFixed(3)).join('|');if(k!==lastCameraKey){lastCameraKey=k;cameraMotionAt=now}cameraMoving=!!drag||touchMulti||now-cameraMotionAt<180}
function gpuPixelRatio(){const d=Math.min(Math.max(window.devicePixelRatio||1,1),1.75),mode=graphicsLevel('resolution');return mode==='HD'?d:mode==='Low'?.8:mode==='Medium'?Math.min(1.25,d):Math.round(clamp(d*renderScale,.65,1.5)*10)/10}
function perfFrame(now){perfFrames++;if(!perfSampleAt)perfSampleAt=now;if(now-perfSampleAt>=1000){let sec=(now-perfSampleAt)/1000;perfFPS=Math.round(perfFrames/sec);adaptiveActorBudget=perfFPS<25?18:perfFPS<40?28:36;perfFrames=0;perfSampleAt=now;if(graphicsLevel('resolution')==='Auto'&&renderer?.name!=='Canvas 3D fallback'){if(perfFPS<38)renderScale=Math.max(.55,renderScale-.1);else if(perfFPS>55&&!cameraMoving)renderScale=Math.min(1,renderScale+.05)}let e=$('perf');if(e)e.title='Frame CPU time: '+Object.entries(frameProfile).map(([k,v])=>k+' '+v.toFixed(1)+'ms').join(' · ')+' · Click for graphics diagnostics';if(e)e.textContent=(renderer?.stats?Math.min(perfFPS,renderer.stats().fps||perfFPS):perfFPS)+' FPS · '+(renderer?.name==='Canvas 3D fallback'?'CPU':gpuInfo?.software?'Software GL':'GPU');}}
let placementCache={key:'',faces:[]};
function drawTerritories(g,p,w,h){let owned=new Set(S.owned[R()]),point=(x,z)=>p([x,Math.max(-.49,ground(Math.round(clamp(x,MIN,MAX-1)),Math.round(clamp(z,MIN,MAX-1))))+.10,z]);function edge(x,z,X,Z,color,width){g.beginPath();let started=false;for(let i=0;i<=16;i++){let t=i/16,a=point(x+(X-x)*t,z+(Z-z)*t);if(!a){started=false;continue}if(!started){g.moveTo(a[0],a[1]);started=true}else g.lineTo(a[0],a[1])}g.strokeStyle=color;g.lineWidth=width;g.stroke()}for(let a=-PLOT_RADIUS;a<=PLOT_RADIUS;a++)for(let b=-PLOT_RADIUS;b<=PLOT_RADIUS;b++){let k=a+','+b,x=plotMinEdge(a),z=plotMinEdge(b),ownPlot=owned.has(k),available=!ownPlot&&adjacent(k),chosen=selected?.kind==='territory'&&selected.key===k,hot=expandMode&&hover&&tile(hover.x,hover.z)===k,color=ownPlot?'#9bd58e':available?'#e8c36f':'#83918e';if(expandMode){let corners=[[x,z],[x+16,z],[x+16,z+16],[x,z+16]].map(([x,z])=>point(x,z));if(corners.every(Boolean)){g.beginPath();corners.forEach((v,i)=>i?g.lineTo(v[0],v[1]):g.moveTo(v[0],v[1]));g.closePath();g.fillStyle=ownPlot?'#74d29b24':available?(hot||chosen?'#eac26c55':'#eac26c21'):'#17252066';g.fill();g.lineWidth=chosen||hot?3:1.25;g.strokeStyle=color;g.stroke()}let c=point(a*16,b*16);if(c&&c[0]>40&&c[0]<w-40&&c[1]>20&&c[1]<h-25){let label=ownPlot?'OWNED':available?territoryCost(k)+' GOLD':'LOCKED';g.font='700 12px system-ui';let ww=g.measureText(label).width+18;g.fillStyle='#13251fea';g.fillRect(c[0]-ww/2,c[1]-12,ww,24);g.fillStyle=color;g.textAlign='center';g.fillText(label,c[0],c[1]+4);g.textAlign='start'}}if(ownPlot){for(let [da,db,dx,dz,X,Z] of [[-1,0,0,0,0,16],[1,0,16,0,16,16],[0,-1,0,0,16,0],[0,1,0,16,16,16]])if(!owned.has((a+da)+','+(b+db)))edge(x+dx,z+dz,x+X,z+Z,expandMode?'#a7e4ac':'#a0e2b6bb',expandMode?2.5:1.5)}}}
let selectionGeometryCache=null;
function selectionBounds(){
 if(!selected||mode||flattenMode||expandMode)return null;
 const box=(x,z,y,rx,rz,h)=>({lo:[x-rx,y,z-rz],hi:[x+rx,y+h,z+rz]});
 if(selected.kind==='building'){
  let b=buildings().find(b=>b.id===selected.id);if(!b)return null;
  let key=[R(),b.id,b.x,b.z,b.rotation,b.level,Math.floor(b.progress*12),b.hp<=0,Math.floor(b.hp/10),!!b.upgrade,Math.floor((b.fire||0)*4),navRevision].join('|');
  if(selectionGeometryCache?.state===S&&selectionGeometryCache.key===key)return selectionGeometryCache.bounds;
  let data=batches(()=>modelBuilding(b)),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<data.length;i+=9)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],data[i+j]);hi[j]=Math.max(hi[j],data[i+j])}
  let bounds=data.length?{lo:lo.map(v=>v-.09),hi:hi.map(v=>v+.09)}:box(b.x,b.z,foundationHeight(b.x,b.z,specs[b.type].size),specs[b.type].size/2+.1,specs[b.type].size/2+.1,.9);
  selectionGeometryCache={state:S,key,bounds};return bounds
 }
 if(selected.kind==='worker'||selected.kind==='trader'){
  let w=selected.kind==='trader'?(traderVisible()&&S.trader.id===selected.id?S.trader:null):workers().find(w=>w.id===selected.id);
  const bounds=w&&actorOverlayBounds(w);
  return bounds?{lo:bounds.lo.map(v=>v-.10),hi:bounds.hi.map(v=>v+.10)}:null;
 }
 if(selected.kind==='animal'){let a=visiblePenLivestock().find(a=>a.id===selected.id);if(!a)return null;let [y,w,d,h]=renderedAnimalBounds(a);return box(a.x,a.z,y-.025,w,d,h)}
 if(selected.kind==='resource'){let n=makeNodes(R()).find(n=>n.id===selected.id);if(!n||resourceHidden(n)||blocked(n.x,n.z)||S.depleted[n.id]&&growStage(n)===0)return null;return resourceHighlightBounds(n)}
 if(selected.kind==='town'){let b=civicCore(),p=townPosition(),q=S.townPosition?2.05:1.72;return box(p.x,p.z,townHeight(),q,q,b?(b.progress<1?.85:4.8+levelOf(b)*.66):2.5)}if(selected.kind==='chest'){let p=campChest();return box(p.x,p.z,townHeight(),.57,.57,.85)}
 if(selected.kind==='block'){let {x,z}=selected;return box(x,z,(wet(x,z)?-.49:ground(x,z))+.035,.5,.5,.10)}
 return null
}
function drawSelectionBox(g,p,bounds){
 if(!bounds)return;let {lo,hi}=bounds,pts=Array.from({length:8},(_,i)=>p([i&1?hi[0]:lo[0],i&2?hi[1]:lo[1],i&4?hi[2]:lo[2]]));
 const edges=[];for(let i=0;i<8;i++)for(let bit of [1,2,4])if(!(i&bit)&&pts[i]&&pts[i|bit])edges.push([pts[i],pts[i|bit]]);
 if(!edges.length)return;g.save();g.lineJoin='round';g.lineCap='round';
 function path(){g.beginPath();for(let [a,b] of edges){g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1])}}
 path();g.strokeStyle='#12271ddc';g.lineWidth=3.5;g.stroke();
 path();g.strokeStyle='#d5f5ac';g.lineWidth=1.65;g.stroke();
 g.beginPath();for(let [a,b] of edges){for(let [u,v] of [[a,b],[b,a]]){g.moveTo(u[0],u[1]);g.lineTo(u[0]+(v[0]-u[0])*.18,u[1]+(v[1]-u[1])*.18)}}g.lineWidth=3;g.strokeStyle='#f3ffd8';g.stroke();g.restore()
}
let overlayKey='';function drawSignLabels(g,p,w,h){if(expandMode||distance>48)return;for(let b of buildings().filter(b=>b.id!==moveId&&b.type==='sign'&&complete(b))){let a=p([b.x,foundationHeight(b.x,b.z,1)+1.6,b.z]);if(!a||a[0]<0||a[0]>w||a[1]<0||a[1]>h)continue;let label=b.label||'Village';g.save();g.font='600 11px system-ui';let ww=g.measureText(label).width+12;g.fillStyle='#392b1edb';g.fillRect(a[0]-ww/2,a[1]-14,ww,18);g.fillStyle='#f4dfb2';g.textAlign='center';g.fillText(label,a[0],a[1]-1);g.restore()}}
function drawBuildGrid(g,p,x,z){let rad=9,loX=Math.max(MIN,Math.floor(x)-rad),hiX=Math.min(MAX-1,Math.floor(x)+rad),loZ=Math.max(MIN,Math.floor(z)-rad),hiZ=Math.min(MAX-1,Math.floor(z)+rad);g.lineWidth=.8;for(let a=loX;a<=hiX;a++)for(let b=loZ;b<=hiZ;b++){let y=Math.max(-.49,ground(a,b))+.025,pts=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([u,v])=>p([a+u,y,b+v]));if(pts.some(v=>!v))continue;g.beginPath();pts.forEach((v,i)=>i?g.lineTo(v[0],v[1]):g.moveTo(v[0],v[1]));g.closePath();g.strokeStyle=own(a,b)?'#d6f1c54a':'#ff968a2e';g.stroke()}}
function drawPlacementOverlay(){let out=$('placementOverlay');if(!out)return;let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;let d=Math.min(window.devicePixelRatio||1,2);let bounds=selectionBounds();let overlaySignature=[w,h,d,az,el,distance,...target,navRevision,kingdomState().rank,R(),S.owned[R()].join(';'),expandMode,flattenMode,flattenLevel,flattenBrush,flattenTarget?.x,flattenTarget?.z,mode,moveId,rotation,pathSize,lineVersion,removePathMode,placementGrid,placementSnap,hover?.x,hover?.z,mode&&specs[mode]?placementPoint(mode,hover)?.x:null,mode&&specs[mode]?placementPoint(mode,hover)?.z:null,selected?.kind,selected?.id,selected?.key,...(bounds?[...bounds.lo,...bounds.hi].map(v=>v.toFixed(3)):[]),mode?Object.values(S.r).join(','):''].join('|');if(overlaySignature===overlayKey)return;overlayKey=overlaySignature;if(out.width!==Math.round(w*d)||out.height!==Math.round(h*d)){out.width=Math.round(w*d);out.height=Math.round(h*d)}let g=out.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);if(player?.firstPerson){if(player.kit?.open)drawWalkKitAim(g,projectionOverlay(w,h));return}if(placementGrid&&mode&&specs[mode]&&hover){let a=placementPoint(mode,hover);drawBuildGrid(g,projectionOverlay(w,h),a.x,a.z)}drawTerritories(g,projectionOverlay(w,h),w,h);drawSelectionBox(g,projectionOverlay(w,h),bounds);drawSignLabels(g,projectionOverlay(w,h),w,h);if(lineDraw&&lineDraw.type===mode){let p=projectionOverlay(w,h),check=lineCheck(),bad=new Set(check.invalid?.map(q=>q.x+','+q.z)||[]),fresh=new Set(check.cells.map(q=>q.x+','+q.z));for(let q of lineDraw.cells.values()){let y=ground(q.x,q.z)+.12,pts=[[-.48,-.48],[.48,-.48],[.48,.48],[-.48,.48]].map(([a,b])=>p([q.x+a,y,q.z+b]));if(pts.some(v=>!v))continue;let k=q.x+','+q.z,invalid=removePathMode?fresh.has(k):bad.has(k)||!can(check.cost);g.beginPath();pts.forEach((v,i)=>i?g.lineTo(v[0],v[1]):g.moveTo(v[0],v[1]));g.closePath();g.fillStyle=invalid?'#ff766966':fresh.has(k)?'#a8db7977':'#ffffff33';g.strokeStyle=invalid?'#ff9389':'#d1eab2';g.lineWidth=2;g.fill();g.stroke()}let status=$('placementStatus');if(status)status.textContent=removePathMode?check.cells.length+' path tiles to remove':check.cells.length+' tiles · '+costText(check.cost)+(check.err?' · '+check.err:'');return}if(removePathMode&&hover){let p=projectionOverlay(w,h),x=hover.x,z=hover.z,y=ground(x,z)+.14,pts=[[-.48,-.48],[.48,-.48],[.48,.48],[-.48,.48]].map(([a,b])=>p([x+a,y,z+b]));if(pts.every(Boolean)){g.beginPath();pts.forEach((v,i)=>i?g.lineTo(v[0],v[1]):g.moveTo(v[0],v[1]));g.closePath();g.fillStyle='#ff766966';g.strokeStyle='#ff9389';g.lineWidth=2;g.fill();g.stroke()}let status=$('placementStatus');if(status)status.textContent='Click or drag paths to remove';return}if(expandMode)return;if(flattenMode){drawFlattenPreview(g,projectionOverlay(w,h));return}if(!mode||mode==='patrol'||!hover||!specs[mode]){let status=$('placementStatus');if(status)status.textContent=mode&&specs[mode]?'Point at terrain':'';return;}let p=projectionOverlay(w,h),{x,z}=placementPoint(mode,hover),q=specs[mode].size/2,y=foundationHeight(x,z,specs[mode].size),err=sizedPath(mode)?pathError(mode,x,z):canBuild(mode,x,z,moveId===null?null:buildings().find(b=>b.id===moveId)),ok=!err,col=ok?'#d1eab2':'#ff9389',corners=[[-q,-q],[q,-q],[q,q],[-q,q]].map(([a,b])=>p([x+a,y+.055,z+b]));if(corners.some(a=>!a))return;function poly(a){g.beginPath();g.moveTo(a[0][0],a[0][1]);a.slice(1).forEach(v=>g.lineTo(v[0],v[1]));g.closePath()}poly(corners);g.fillStyle=ok?'#a8d8793d':'#f16d603d';g.fill();g.lineWidth=touchPlacement()?5:2;g.strokeStyle=touchPlacement()?'#12251de8':col;g.stroke();
 if(touchPlacement()){g.lineWidth=2.2;g.strokeStyle=col;g.stroke();const centre=p([x,y+.11,z]);if(centre){g.save();g.lineWidth=4;g.strokeStyle='#13261d';g.beginPath();g.arc(centre[0],centre[1],8,0,Math.PI*2);g.stroke();g.lineWidth=2;g.strokeStyle=col;g.stroke();g.fillStyle=col;g.beginPath();g.arc(centre[0],centre[1],2.1,0,Math.PI*2);g.fill();g.restore()}}
 if(sizedPath(mode)&&pathSize>1){for(let cell of pathCells(x,z).slice(1)){let Y=foundationHeight(cell.x,cell.z,1),pts=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([a,b])=>p([cell.x+a,Y+.055,cell.z+b]));if(pts.every(Boolean)){poly(pts);g.fill();g.stroke()}}}

if(canRotateBlueprint(mode)){let a=rotation*Math.PI/2,dx=Math.sin(a),dz=Math.cos(a),reach=q+(sizedPath(mode)?pathSize-1:0),base=p([x+dx*(reach+.18),Math.max(y,ground(Math.round(x+dx*(reach+.18)),Math.round(z+dz*(reach+.18))))+.14,z+dz*(reach+.18)]),tip=p([x+dx*(reach+1.35),Math.max(y,ground(Math.round(x+dx*(reach+1.35)),Math.round(z+dz*(reach+1.35))))+.14,z+dz*(reach+1.35)]);if(base&&tip){let vx=tip[0]-base[0],vy=tip[1]-base[1],len=Math.hypot(vx,vy);if(len>1){vx/=len;vy/=len;let L=Math.max(24,Math.min(48,len)),tx=base[0]+vx*L,ty=base[1]+vy*L,head=12,wide=9;g.save();g.lineCap='round';g.lineJoin='round';g.strokeStyle='#18251c';g.lineWidth=9;g.beginPath();g.moveTo(base[0],base[1]);g.lineTo(tx-vx*5,ty-vy*5);g.stroke();g.strokeStyle='#fff1a3';g.lineWidth=5;g.stroke();poly([[tx,ty],[tx-vx*head-vy*wide,ty-vy*head+vx*wide],[tx-vx*head+vy*wide,ty-vy*head-vx*wide]]);g.fillStyle='#fff1a3';g.fill();g.strokeStyle='#18251c';g.lineWidth=2;g.stroke();g.restore()}}}
let status=$('placementStatus');if(status){status.textContent=(err|| (moveId!==null?'Ready to move':lineTool()?'Click to place · drag to draw':'Ready to build'))+(moveId===null?' · '+(costText(sizedPath(mode)?pathCost(mode):localConstructionQuote(mode,{x,z}))||'No material cost')+growthPriceLabel(mode,{x,z}):'');status.style.color=ok?'#cbe2a4':'#ff9389'}}
function placementGeometry(x,z){let y=foundationHeight(x,z,specs[mode].size);return batches(()=>{if(mode==='townmove'){let p={x,z,rotation,preview:true},b=civicCore();camp(p,!!b);if(b){let q=townLocal(0,-.35,p);modelBuilding({...b,...q,rotation,previewTown:p})}}else if(specs[mode].cat==='Roads'&&!['sign','harbor'].includes(mode)){if(ROAD_TYPES.has(mode)){for(let cell of sizedPath(mode)?pathCells(x,z):[{x,z}])roadSurface({type:mode,...cell})}else if(isBridge(mode))bridgeSurface({x,z,type:mode});else cube(x,y+.08,z,.91,.12,.91,'#a98452')}else {let source=moveId===null?null:buildings().find(b=>b.id===moveId);let preview={...source,id:source?.id??0,type:mode,x,z,realm:R(),progress:1,hp:source?.hp??100,level:source?.level??1,rotation,style:mode==='house'?(source?.style??cottagePlacementStyle()):source?.style};modelBuilding(preview);if(['pen','farm','melon'].includes(mode))gateLeaves(preview,0)}})}
let placementMeshKey='',placementMeshRenderer=null,placementMeshData=null;
function placementKey(p){return [R(),mode,p.x,p.z,rotation,pathSize,moveId,pendingCottageStyle,navRevision].join('|')}
function updatePlacementMesh(next){
 const active=!!(mode&&specs[mode]&&hover&&!expandMode&&!flattenMode&&!lineDraw&&!removePathMode);
 const p=active?placementPoint(mode,hover):null,key=active?placementKey(p):'off';
 if(key===placementMeshKey&&next===placementMeshRenderer)return;
 placementMeshKey=key;placementMeshRenderer=next;
 placementMeshData=active?placementGeometry(p.x,p.z):null;
 next.update('placement',placementMeshData||new Float32Array(0))
}

function projectionOverlay(w,h){let eye=eyePosition(),f=norm(sub(target,eye)),r=norm(cross(f,[0,1,0])),u=cross(r,f),sc=h/(2*Math.tan(.73/2));return p=>{let v=sub(p,eye),d=dot(v,f);return d>.15?[w/2+dot(v,r)*sc/d,h/2-dot(v,u)*sc/d,d]:null}}
// Hidden simulation uses a dedicated heartbeat when available, never a catch-up queue.
// Long browser suspensions are treated as pauses, not as simulation time owed.
// Offline work is a deliberately conservative, bounded approximation of productive activity.
let backgroundEnabled=true,backgroundFrozen=false,backgroundMode='inactive',backgroundSkippedSeconds=0,backgroundSimulatedSeconds=0,awaySince=null,awayEligible=false;
try{backgroundEnabled=localStorage.getItem(KEY+'-background')!=='off'}catch(e){}
function simulationAllowed(){return speed>0&&!$('modal').classList.contains('show')&&!backgroundFrozen&&!document.hidden}
function runSimulation(seconds){if(!simulationAllowed()||seconds<=0)return;let remaining=seconds,started=performance.now();while(remaining>1e-8){let step=Math.min(.05,remaining);sim(step);remaining-=step;if(performance.now()-started>8)break}for(let f of fx)f.ttl-=seconds-remaining;fx=fx.filter(f=>f.ttl>0)}
function offlineBudget(seconds){return seconds>=120?Math.min(60,seconds/120):0}
function offlinePath(a,b){
 let distance=dist2(a,b);if(distance>28||!walkable(b.x,b.z)||!segmentClear(a.x,a.z,b.x,b.z))return false;
 let steps=Math.max(1,Math.ceil(distance*2)),prev=ground(Math.round(a.x),Math.round(a.z));
 for(let i=1;i<=steps;i++){let x=Math.round(a.x+(b.x-a.x)*i/steps),z=Math.round(a.z+(b.z-a.z)*i/steps),h=ground(x,z);if(Math.abs(h-prev)>1.05&&!bridgeAt(x,z))return false;prev=h}return true
}
function offlineDrop(w,from,cargo){let sites=storageSites({...w,...from,carry:cargo});return sites.slice(0,8).find(p=>offlinePath(from,p))||null}
function offlineDeposit(w,p,cargo){
 if(!storageFits(cargo))return false;
 for(let [k,v] of Object.entries(cargo)){S.r[k]=(S.r[k]||0)+v;recordDeepMineDelivery(w,k,v);recordPracticeFishing(w,k,v)}
 delete w.deepMineCargo;w.x=p.x;w.z=p.z;w.carry=null;w.target=null;w.phase='seek';w.timer=0;w.waitReason=null;delete w.dropChoice;delete w.dropRetry;delete w.dropFailures;delete w.dropAttempted;delete w.fishCargo;clearWorkerRoute(w);S.harvest++;return true
}
function advanceOfflineBuild(w,b,work,report){
 const upgrading=b.progress>=1&&!!b.upgrade;
 const state=upgrading?b.upgrade:b;
 const duration=Math.max(.05,constructionTime(b.type)*(upgrading ? .8 : 1));
 const before=clamp(Number(state.progress)||0,0,1);
 const next=Math.min(1,before+work/duration);
 if(next<=before&&!(upgrading&&before===1))return;
 const name=specs[b.type].name+(upgrading?' upgrade':'');
 state.progress=next;
 report.construction+=next-before;
 report.orders.push({name,completed:next>=1,percent:Math.floor(next*100)});
 if(next>=1){
  report.buildings.push(name); // Keep historical recap and save-code readers compatible.
  if(upgrading)finishUpgrade(b);else finishBuilding(b);
  clearBuildJob(w);
 }
 objectsDirty=true;uiDirty=true
}
function offlineWork(seconds){
 let budget=offlineBudget(seconds),before={...S.r},report={seconds:Math.floor(seconds),workSeconds:budget,resources:{},buildings:[],orders:[],construction:0,deliveries:0};
 if(!budget||S.events.some(e=>e.hp>0)||S.buildings.some(b=>b.hp>0&&b.fire>0))return report;
 // Only the currently loaded realm, existing job assignments and reachable, real sources.
 let crew=workers().filter(w=>w.hp>0&&!isChild(w)&&!w.regionalDuty&&!w.boatTrip&&!w.ferryOrder&&!w.clearOrder&&!w.manualOrder&&!w.insideMayorHall&&!w.station&&!w.sleepState&&!w.mineEntry&&!w.insideMineId).slice(0,32);
 let reserved=new Set(),started=performance.now(),deliveryCap=Math.min(12,Math.max(2,Math.ceil(crew.length/2)));
 for(let w of crew){
  if(performance.now()-started>100)break;
  let remaining=budget;
  if(w.carry){if(report.deliveries>=deliveryCap)continue;let cargo=w.carry;if(cargo.animals||!Object.keys(cargo).length)continue;let depot=offlineDrop(w,w,cargo),travel=depot?dist2(w,depot):Infinity;if(!depot||travel+2>remaining||!offlineDeposit(w,depot,cargo))continue;remaining-=travel+2;report.deliveries++}
  if(workingBuilder(w)){
   if(reserved.size>=2)continue;let jobs=buildings().filter(b=>!reserved.has(b.id)&&!b.fire&&buildJob(b)&&(b.progress<1||b.upgrade)).sort((a,b)=>(b.id===w.buildSite?1:0)-(a.id===w.buildSite?1:0)||(b.priority||0)-(a.priority||0)||a.id-b.id);
   for(let b of jobs.slice(0,5)){let p=accessibleApproaches(w,b).slice(0,6).find(p=>offlinePath(w,p));if(!p)continue;let work=Math.max(0,remaining-dist2(w,p)-2);if(work<=0)continue;reserved.add(b.id);w.x=p.x;w.z=p.z;clearWorkerRoute(w);
    advanceOfflineBuild(w,b,work,report);break
   }continue
  }
  if(!['Woodcutter','Forager','Farmer','Miner','Fisher'].includes(w.role))continue;
  let workplace=['Farmer','Miner','Fisher'].includes(w.role)?assignedWorkplace(w):null;if(['Farmer','Fisher'].includes(w.role)&&!workplace||w.role==='Miner'&&!workplace&&R()!=='Overworld')continue;
  if(w.role==='Miner'&&workplace&&levelOf(workplace)>1)continue; // Advanced mines need their live cart/hauler cycle.
  for(let i=0;i<2&&report.deliveries<deliveryCap&&remaining>=5&&storageFree()>0;i++){
   if(performance.now()-started>100)break;
   let spot=workplace&&(w.role==='Fisher'?fishingSpot(workplace):buildingEntrance(workplace,.7));const range=workplace?null:wildHarvestRange(w);let candidates=workplace?(spot?[{...spot,type:w.role==='Miner'?'stone':'food',building:workplace.type}]:[]):makeNodes(R()).filter(n=>(w.role==='Miner'?['stone','ore','redstone'].includes(n.type):n.type===(w.role==='Woodcutter'?'wood':'food'))&&validNode(n,false,range)&&!workers().some(other=>other!==w&&(other.manualOrder?.id===n.id||other.clearOrder?.targetId===n.id)));
   const base=storageCapacity();
   candidates=candidates.map(n=>({n,cargo:gatheringOutput(n,workplace)})).filter(({cargo})=>storageFits(cargo,{},base));
   candidates.sort((a,b)=>dist2(w,a.n)-dist2(w,b.n));
   let result=null;
   for(const {n,cargo} of candidates.slice(0,6)){let approach=workplace?n:gatheringApproaches(w,n).find(p=>offlinePath(w,p));if(!approach||!storageFits(cargo)||!offlinePath(w,approach))continue;let depot=offlineDrop(w,approach,cargo);if(!depot)continue;let cost=dist2(w,approach)+dist2(approach,depot)+(w.role==='Miner'?7:w.role==='Fisher'?12:3);if(cost>remaining)continue;result={n,cargo,depot,cost};break}
   if(!result)break;
   if(!offlineDeposit(w,result.depot,result.cargo))break;
   if(!workplace)depleteNode(result.n);remaining-=result.cost;report.deliveries++
  }
 }
 for(let [k,v] of Object.entries(S.r)){let diff=v-(before[k]||0);if(diff>0)report.resources[k]=diff}
 chapterIndex();return report
}
function offlineDuration(seconds){let minutes=Math.floor(seconds/60);return minutes<60?minutes+' min':Math.floor(minutes/60)+'h '+minutes%60+'m'}
const OFFLINE_THREAT_REASON='Work paused safely because of an existing threat.';
function settleOffline(now=Date.now()){
 let since=awaySince??S.offlineAt,eligible=awaySince!==null?awayEligible:S.offlineEligible;
 awaySince=null;awayEligible=false;backgroundMode='inactive';
 S.offlineAt=now;S.offlineEligible=false;
 let seconds=Number.isFinite(since)?Math.max(0,(now-since)/1000):0;
 if(seconds<120)return null;
 let reason=!backgroundEnabled?'Offline progress is disabled.':!eligible?'The game was paused when you left.':S.events.some(e=>e.hp>0)||S.buildings.some(b=>b.hp>0&&b.fire>0)?OFFLINE_THREAT_REASON:'';
 let report=reason?{seconds:Math.floor(seconds),workSeconds:0,resources:{},buildings:[],orders:[],construction:0,deliveries:0,reason}:offlineWork(seconds);
 backgroundSimulatedSeconds+=report.workSeconds;S.lastOfflineReport=report;let l=life();l.reports.unshift(report);l.reports=l.reports.slice(0,12);lifeLog('Returned after '+offlineDuration(seconds)+' · '+report.deliveries+' deliveries.');return report
}
function beginAway(){
 if(loadingReplacementSave)return;
 if(awaySince===null){awaySince=Date.now();awayEligible=backgroundEnabled&&speed>0;backgroundMode=awayEligible?'offline':'paused';saveGame(true)}
}
function visibilityChanged(){let now=performance.now();if(document.hidden){beginAway()}else{backgroundFrozen=false;last=now;if(awaySince!==null){let report=settleOffline();saveGame(true);renderUI();if(shouldShowOfflineRecap(report)&&!$('modal').classList.contains('show'))window.openLifeReturn()}uiDirty=true}}
function suspendBackground(){beginAway();backgroundFrozen=true;saveGame(true)}
function resumeBackground(){backgroundFrozen=false;last=performance.now();visibilityChanged()}
document.addEventListener('visibilitychange',visibilityChanged);document.addEventListener('freeze',suspendBackground);document.addEventListener('resume',resumeBackground);window.addEventListener('pagehide',suspendBackground);window.addEventListener('pageshow',e=>{if(e.persisted)resumeBackground()});
window.openOfflineSettings=()=>{let report=S.lastOfflineReport;modal('<div class="eyebrow">Game settings</div><h1>Offline progress</h1><p>Assigned builders can advance or finish construction already in the queue, if they can reach it. The first two hours away count at one second of work per two minutes away (up to 60 seconds per eligible villager). Each return is capped at two construction orders and twelve deliveries. The game must be running when you leave. No raids, food consumption, population changes or mayor spending are simulated.</p><button class="gold" aria-pressed="'+backgroundEnabled+'" onclick="toggleBackgroundSimulation()">Offline progress: '+(backgroundEnabled?'On':'Off')+'</button>'+(report?menuRow('↶','View last return','Deliveries and existing construction','openLifeReturn()'):'')+'<button onclick="gameMenu()">‹ Settings</button>')};
window.toggleBackgroundSimulation=()=>{backgroundEnabled=!backgroundEnabled;try{localStorage.setItem(KEY+'-background',backgroundEnabled?'on':'off')}catch(e){}saveGame(true);window.openOfflineSettings()};
const frameProfile={simulation:0,geometry:0,render:0,ui:0},frameSamples=[],geometrySamples=[],geometryTotals={};let geometryCurrent=null;function measureGeometry(k,fn){let start=performance.now();try{return fn()}finally{let ms=performance.now()-start;if(geometryCurrent)geometryCurrent[k]=(geometryCurrent[k]||0)+ms;let p=geometryTotals[k]??={calls:0,totalMs:0,maxMs:0};p.calls++;p.totalMs+=ms;p.maxMs=Math.max(p.maxMs,ms)}}function frameSummary(){let result={};for(let k of Object.keys(frameProfile)){let a=frameSamples.map(p=>p[k]);result[k]={averageMs:a.length?a.reduce((n,v)=>n+v,0)/a.length:0,maxMs:a.length?Math.max(...a):0}}return result}function frame(t){if(!renderer)return;if(document.hidden){last=t;requestAnimationFrame(frame);return}try{cameraActivity(t);updateDetailOrigin();let frameStart=performance.now();let dt=Math.max(0,Math.min(.10,(t-last)/1000));optionalRoadBudget=2;last=t;let phase=performance.now();if(simulationAllowed())runSimulation(dt*speed);frameProfile.simulation=performance.now()-phase;phase=performance.now();updateFollowCamera(dt);playerTick(dt);geometryCurrent={frame:frameCount,navRevision,cameraMoving,terrainDirty,objectsDirty,sceneryDirty,speed};if(terrainDirty){terrainDirty=false;terrainData=measureGeometry('terrainGenerate',terrainGeometry);waterData=measureGeometry('waterGenerate',waterGeometry);measureGeometry('terrainUpload',()=>renderer.update('terrain',terrainData));measureGeometry('waterUpload',()=>renderer.update('water',waterData));terrainData=waterData=null}if((objectsDirty||sceneryDirty)&&!cameraMoving&&t-lastSceneryBuild>1000&&!geometryCurrent.terrainDirty){lastSceneryBuild=t;sceneryDirty=false;measureGeometry('scenery',()=>updateScenery(renderer))}else if(objectsDirty)sceneryDirty=true;if(objectsDirty){objectsDirty=false;objectData=measureGeometry('objectsGenerate',worldObjects);measureGeometry('objectsUpload',()=>renderer.update('objects',objectData));syncBridgeGhost(renderer);objectData=null}if(t-lastDynamic>(renderer.name==='Canvas 3D fallback'?80:cameraMoving?80:perfFPS<25?100:50)){lastDynamic=t;dynamicData=measureGeometry('dynamicGenerate',()=>dynamicGeometry(t/1000));measureGeometry('dynamicUpload',()=>renderer.update('dynamic',dynamicData))}measureGeometry('placement',()=>updatePlacementMesh(renderer));geometryCurrent.actors={...dynamicCounts};geometrySamples.push(geometryCurrent);if(geometrySamples.length>120)geometrySamples.shift();geometryCurrent=null;frameProfile.geometry=performance.now()-phase;phase=performance.now();renderer.render(t/1000);drawAtmosphere(t);drawBloom();frameProfile.render=performance.now()-phase;phase=performance.now();updateWorldAudio(t);drawPlacementOverlay();renderTouchPlacement();tutorialFrame(t);if(t-uiAt>(cameraMoving?1200:750)){uiAt=t;renderUI()}else if(uiDirty&&t-questRefreshAt>=250){questRefreshAt=t;renderGoals();if($('right').classList.contains('show'))renderSelection()}if(toastUntil&&t>toastUntil){toastUntil=0;$('toast').hidden=true;$('toast').textContent=''}frameProfile.ui=performance.now()-phase;frameSamples.push({...frameProfile});if(frameSamples.length>60)frameSamples.shift();frameCount++;perfMS=performance.now()-frameStart;perfFrame(t);}catch(e){console.error('Frame failed',e);if(renderer?.name!=='Canvas 3D fallback'){recoverRenderer(e)}else{speed=0;showRenderNotice('World paused: '+e.message+' · save is unchanged');return}}requestAnimationFrame(frame)}
let upgrading=false,noticeTimer,gpuErrors=[],gpuInfo=null;function recordGpuError(stage,e){let message=String(e?.message||e);debugLog('error',stage,{message});gpuErrors.push({stage,message});gpuErrors=gpuErrors.slice(-8);console.warn('Blockshire '+stage+':',message)}function captureGPU(gl){let ext=gl.getExtension('WEBGL_debug_renderer_info');gpuInfo={renderer:String(gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)),vendor:String(gl.getParameter(ext?ext.UNMASKED_VENDOR_WEBGL:gl.VENDOR))};gpuInfo.software=/swiftshader|llvmpipe|software|lavapipe|basic render/i.test(gpuInfo.renderer);return gpuInfo}function showRenderNotice(msg){$('renderNotice').textContent=msg;$('renderNotice').classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('renderNotice').classList.remove('show'),6500)}
function primeRenderer(next){next.update('terrain',terrainGeometry());next.update('water',waterGeometry());next.update('objects',worldObjects());syncBridgeGhost(next);updateScenery(next,true);next.update('dynamic',dynamicGeometry(performance.now()/1000));updatePlacementMesh(next);next.render(performance.now()/1000);if(next.contextLost?.())throw Error('Renderer lost its context before the first frame')}
function switchRenderer(next){let old=renderer;renderer=next;terrainDirty=objectsDirty=true;lastDynamic=0;$('engine').textContent=next.name;if(old&&old!==next){old.dispose?.();old.surface?.remove()}if(next.surface)next.surface.style.visibility='visible';$('loading').classList.add('hidden')}
function recoverRenderer(err){recordGpuError('Runtime '+(renderer?.name||''),err);let oldName=renderer?.name;if(oldName==='Three.js'){let surface=gpuSurface();try{let next=makeNative(surface);primeRenderer(next);switchRenderer(next);watchGPU(next);return}catch(e){recordGpuError('WebGL2 recovery',e);surface.remove()}}try{let next=makeSoftware();primeRenderer(next);switchRenderer(next);showRenderNotice('Compatibility mode · click FPS for GPU diagnostics')}catch(e){$('fatal').style.display='block';$('fatalText').textContent=e.message;speed=0}}
function watchGPU(next){next.surface.addEventListener('webglcontextlost',e=>{e.preventDefault();if(renderer===next)recoverRenderer(Error('WebGL context lost'))})}function gpuSurface(){let c=document.createElement('canvas');c.className='worldCanvas';c.style.visibility='hidden';canvas.before(c);return c}
function loadThreeRenderer(){
 // A failed or slow module must never leave the startup curtain up indefinitely.
 let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('CDN unavailable')),6500)});
 return Promise.race([import('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js'),deadline]).finally(()=>clearTimeout(timer))
}
function primeGPU(factory,stage){
 let surface=gpuSurface(),next;
 try{next=factory(surface);primeRenderer(next);switchRenderer(next);watchGPU(next);return true}
 catch(e){next?.dispose?.();surface.remove();recordGpuError(stage,e);return false}
}
async function tryGPU(startup=false){
 const flags=new URLSearchParams(location.search);
 if(upgrading||flags.has('cpu'))return false;
 upgrading=true;
 try{
  if(!flags.has('offline')&&!flags.has('native')&&navigator.onLine){
   if(startup)loadingStage('Preparing high-quality graphics…',82);
   let T;
   try{T=await loadThreeRenderer()}catch(e){recordGpuError('Three.js initialization',e)}
   if(T&&primeGPU(surface=>makeThree(T,surface),'Three.js initialization'))return true
  }
  if(renderer?.name==='WebGL2 offline')return true;
  if(startup)loadingStage('Starting built-in graphics…',90);
  if(primeGPU(makeNative,'WebGL2 initialization'))return true;
  if(!startup)showRenderNotice('Compatibility graphics · click FPS for details');
  return false
 }finally{upgrading=false}
}

const ADV_RES={grain:1,flour:1,bread:1,planks:1,iron:1,diamonds:1,wool:1,cloth:1,clothing:1,research:1};
const RECIPES={Miller:{input:{grain:3},output:{flour:3}},Baker:{input:{flour:3,wood:1},output:{bread:3,food:9}},Sawyer:{input:{wood:4},output:{planks:4}},Smelter:{input:{ore:3,wood:2},output:{iron:2}},Weaver:{input:{wool:3},output:{cloth:2}},Tailor:{input:{cloth:2},output:{clothing:1}},Scholar:{input:{},output:{research:2}}};
const TECH={agriculture:{name:'Agriculture',chapter:1,cost:8,requires:[],desc:'Windmills and bakeries'},craft:{name:'Craftsmanship',chapter:1,cost:8,requires:[],desc:'Weaving and tailoring'},metal:{name:'Metalworking',chapter:2,cost:15,requires:[],desc:'Smelters'},engineering:{name:'Engineering',chapter:2,cost:18,requires:['metal'],desc:'Warehouses and advanced upgrade materials'},medicine:{name:'Medicine',chapter:2,cost:12,requires:['craft'],desc:'Clinics'},education:{name:'Education',chapter:2,cost:12,requires:[],desc:'Schools'}};
const ADV_BUILD={sawmill:[1],library:[1],windmill:[1,'agriculture'],bakery:[1,'agriculture'],weaver:[1,'craft'],tailor:[1,'craft'],tavern:[1],smelter:[2,'metal'],warehouse:[2,'engineering'],clinic:[2,'medicine'],school:[2,'education']};
function researchState(){let g=S.researchState??={done:{}};g.done??={};return g}
function advancedLock(type){let rule=ADV_BUILD[type];if(!rule)return '';if(chapterIndex()<rule[0])return 'Unlocks in Chapter '+(rule[0]+1);if(rule[1]&&!researchState().done[rule[1]])return 'Research '+TECH[rule[1]].name+' first';return ''}
window.openResearch=()=>{let g=researchState(),chapter=chapterIndex(),points=Math.floor(S.r.research||0);let entries=Object.entries(TECH).filter(([k,t])=>t.chapter<=chapter||g.done[k]);modal('<div class="eyebrow">Kingdom</div><h1>Research</h1><div class="game-metrics"><div><small>Available points</small><b>'+points+'</b></div><div><small>Technologies learned</small><b>'+Object.keys(g.done).filter(k=>g.done[k]).length+'</b></div></div><p class="muted">Scholars at a Library generate research points.</p>'+entries.map(([k,t])=>{let unlocked=t.requires.every(k=>g.done[k]),done=!!g.done[k];return '<article class="research-card"><div><b>'+escapeText(t.name)+'</b><p>'+escapeText(t.desc)+'</p><small>'+ (done?'Completed':!unlocked?'Requires '+t.requires.filter(k=>!g.done[k]).map(k=>TECH[k].name).join(', '):t.cost+' research points')+'</small></div><button '+(done||!unlocked||points<t.cost?'disabled':'class="gold"')+' onclick="researchTechnology(\''+k+'\')">'+(done?'✓':unlocked?'Research':'Locked')+'</button></article>'}).join('')+(entries.length?'':'<p>No technologies available yet.</p>')+'<p class="muted">More technologies unlock as your kingdom progresses.</p>')};
window.researchTechnology=k=>{let t=TECH[k],g=researchState();if(!t||g.done[k]||chapterIndex()<t.chapter||!t.requires.every(q=>g.done[q])||!can({research:t.cost}))return;pay({research:t.cost});g.done[k]=true;log('Researched '+t.name);saveGame(true);renderUI();window.openResearch()};
function needs(w){return w.needs??={happiness:75,energy:100,nutrition:85,social:70,xp:0}}
function needsInspector(w){let n=needs(w),requests=(governance().requests||[]).filter(q=>q.people.includes(w.id));return (requests.length?'<div class="upgrade-box"><b>Requests to mayor</b>'+requests.map(q=>'<p>'+escapeText(q.type)+' · '+escapeText(q.status)+'</p>').join('')+'</div>':'')+'<div class="upgrade-box"><b>Wellbeing</b>'+[['Happiness',n.happiness],['Energy',n.energy],['Nutrition',n.nutrition],['Social',n.social]].map(([k,v])=>'<p>'+k+' · '+Math.round(v)+'%</p><div class="meter"><i style="width:'+clamp(v,0,100)+'%"></i></div>').join('')+'<p class="muted">Experience '+Math.floor(n.xp||0)+' · '+(w.traits??=['Hardworking','Social','Curious'][w.id%3])+'</p></div>'}
function seasonName(){return ['Spring','Summer','Autumn','Winter'][Math.floor((S.day-1)/7)%4]}function weatherType(){return S.weather||'Clear'}function cropRate(){return seasonName()==='Winter'?.60:weatherType()==='Rain'?1.25:weatherType()==='Drought'?.75:seasonName()==='Spring'?1.15:1}function seasonDay(){let last=S.weatherSeason;S.weatherSeason=seasonName();S.weather=Math.random()<.28?'Rain':seasonName()==='Summer'&&Math.random()<.25?'Drought':'Clear';if(last!==S.weatherSeason){terrainDirty=objectsDirty=true;log(S.weatherSeason+' has begun.')}if(seasonName()==='Winter'){let fuel=Math.min(S.r.wood,Math.ceil(S.workers.length/2));S.r.wood-=fuel;if(fuel<Math.ceil(S.workers.length/2))for(let w of S.workers)needs(w).happiness=Math.max(0,needs(w).happiness-8)}}
// Atmosphere reads the existing season and weather; it never changes the sim.
const calmAtmosphere={rain:0,snow:0,fog:0,frost:0,cloud:0},weatherMotion=matchMedia('(prefers-reduced-motion: reduce)');
function weatherEase(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
function atmosphereWindows(day){
 const winter=Math.floor((day-1)/7)%4===3;
 // Visual windows are repeatable on reload and don't touch the daily crop roll.
 return {
  rain:hash(day,13,841)<.52?9+5*hash(day,17,841):null,
  fog:hash(day,41,841)<.14?6+.35*hash(day,43,841):null,
  snow:winter&&hash(day,29,841)<.12?7+.4*hash(day,31,841):null
 };
}
function weatherPulse(start,duration,edge,h){
 return start===null?0:weatherEase(start,start+edge,h)*(1-weatherEase(start+duration-edge,start+duration,h))
}
function ambientWeather(){
 if(R()!=='Overworld')return calmAtmosphere;
 const h=S.time,w=weatherType(),{rain:wetStart,fog:mistStart,snow:snowStart}=atmosphereWindows(S.day);
 const rain=w==='Rain'?weatherPulse(wetStart,1.5,.20,h):0;
 const fog=weatherPulse(mistStart,.85,.15,h);
 const snow=weatherPulse(snowStart,.75,.14,h);
 const frost=snowStart===null?0:weatherEase(snowStart+.20,snowStart+.75,h)*(1-weatherEase(snowStart+.75,snowStart+2,h));
 return {rain,snow,fog,frost,cloud:w==='Drought'?.32:.55+.35*Math.max(rain,snow)};
}
let weatherCanvas,weatherCtx,weatherAt=-Infinity,weatherWorld;
function hideWeatherOverlay(){
 if(!weatherCanvas||weatherCanvas.hidden)return;
 weatherCanvas.hidden=true;
 // Free the pixel backing on inactive scenes instead of retaining a screen-size transparent surface.
 weatherCanvas.width=weatherCanvas.height=1;
}
// Clouds are keyed to world coordinates, never viewport percentages.
function worldClouds(w,h,t,cap){
 const zoom=weatherEase(20,32,distance);
 if(player||!zoom||!cap)return [];
 const project=projectionOverlay(w,h),step=32,wind=t*.28;
 const gx=Math.floor((target[0]-wind)/step),gz=Math.floor(target[2]/step),clouds=[];
 for(let i=gx-2;i<=gx+2;i++)for(let j=gz-2;j<=gz+2;j++){
  if(hash(i,j,861)<.28)continue;
  const x=i*step+hash(i,j,862)*step+wind,z=j*step+hash(i,j,863)*step;
  const y=12+hash(i,j,864)*6,size=5+hash(i,j,865)*8;
  const p=project([x,y,z]);
  if(!p||p[2]<17||p[2]>115)continue;
  const scale=h/(2*Math.tan(.73/2)*p[2]),r=size*scale;
  if(p[0]+r<0||p[0]-r>w||p[1]+r*.28<0||p[1]-r*.28>h)continue;
  const fade=zoom*weatherEase(17,32,p[2])*(1-weatherEase(92,115,p[2]));
  clouds.push({i,j,x:p[0],y:p[1],r,fade,depth:p[2]});
 }
 return clouds.sort((a,b)=>a.depth-b.depth).slice(0,cap).reverse();
}
function paintWorldClouds(ctx,visibleClouds,cloud,daylight){
 for(const {x,y,r,fade} of visibleClouds){
  ctx.fillStyle='rgba(219,230,238,'+cloud*(.065+daylight*.19)*fade+')';
  ctx.beginPath();ctx.rect(x-r*.66,y+r*.07,r*1.30,r*.20);
  ctx.rect(x-r*.39,y-r*.06,r*.78,r*.20);
  ctx.rect(x-r*.15,y-r*.14,r*.43,r*.18);ctx.fill();
 }
}
function drawAtmosphere(t){
 if(R()!=='Overworld'){hideWeatherOverlay();return}
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const a=ambientWeather(),still=weatherMotion.matches,small=touchGame()||w<650;
 const clouds=graphicsLevel('clouds'),fog=graphicsLevel('fog'),particles=still?'off':graphicsLevel('particles');
 const cloudCount=!player&&distance>20&&a.cloud>.003?(clouds==='high'?4:clouds==='low'?2:0):0;
 const max=(high,low)=>particles==='high'?high:particles==='low'?low:0;
 const n=Math.round((small?max(28,10):max(54,21))*a.rain),flakes=Math.round((small?max(13,5):max(24,9))*a.snow);
 const mistScale=fog==='high'?1:fog==='low'?.62:0;
 const density=Math.max(a.fog*.14,a.rain*.05,a.snow*.04)*mistScale;
 if(!cloudCount&&!n&&!flakes&&density<=.003){hideWeatherOverlay();return}
 if(!weatherCanvas){
  weatherCanvas=document.createElement('canvas');
  weatherCanvas.setAttribute('aria-hidden','true');
  weatherCanvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none';
  $('placementOverlay').before(weatherCanvas);
  weatherCtx=weatherCanvas.getContext('2d');
 }
 if(!weatherCtx)return;
 const waking=weatherCanvas.hidden||weatherWorld!==S;
 weatherCanvas.hidden=false;weatherWorld=S;
 const fine=cloudCount>2||particles==='high'&&(n+flakes>0)||fog==='high'&&density>.003;
 if(!waking&&t-weatherAt<(still||!fine?200:64))return;
 weatherAt=t;
 const scale=Math.min(fine?.5:.36,1400/w,1000/h),cw=Math.max(1,Math.ceil(w*scale)),ch=Math.max(1,Math.ceil(h*scale));
 if(weatherCanvas.width!==cw||weatherCanvas.height!==ch){
  weatherCanvas.width=cw;weatherCanvas.height=ch;
 }
 const ctx=weatherCtx;
 ctx.setTransform(cw/w,0,0,ch/h,0,0);ctx.clearRect(0,0,w,h);
 const daylight=worldLighting().day,drift=still?0:t/1000;
 paintWorldClouds(ctx,worldClouds(w,h,drift,cloudCount),a.cloud,daylight);
 const mist=density*(.38+.62*daylight);
 if(mist>.003){
  const g=ctx.createRadialGradient(w*.5,h*.54,h*.17,w*.5,h*.54,Math.max(w,h)*.67);
  g.addColorStop(0,'rgba(176,198,205,0)');g.addColorStop(1,'rgba(176,198,205,'+mist+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 }
 if(n){
  ctx.strokeStyle='rgba(183,216,243,'+(.17+.22*daylight)+')';ctx.lineWidth=2;ctx.beginPath();
  for(let i=0;i<n;i++){
   const y=(hash(i,47,841)*h+drift*(330+(i%5)*15))%h,x=hash(i,48,841)*w-y*.24;
   const xx=(x+w+Math.ceil(h/w)*w)%w;
   ctx.moveTo(xx,y);ctx.lineTo(xx-3,y+10+i%5);
  }
  ctx.stroke();
 }
 if(flakes){
  ctx.fillStyle='rgba(243,248,251,'+(.28+.32*daylight)+')';
  for(let i=0;i<flakes;i++){
   const y=(hash(i,27,841)*h+drift*(27+i%8))%h;
   const x=hash(i,26,841)*w+Math.sin(drift*.9+i)*9;
   ctx.fillRect(x,y,2+i%2,2+i%2);
  }
 }
}
weatherMotion.addEventListener?.('change',()=>{weatherAt=-Infinity;lastDynamic=0;syncGraphicsSettings()});
function drawSnowTraces(){
 const detail=graphicsLevel('snowCover');
 if(detail==='off'||weatherMotion.matches)return;
 const frost=ambientWeather().frost;if(frost<.02)return;
 // Only the visual traces use the quality setting; ground, footprints and melt timing are unchanged.
 const ox=Math.floor(target[0]/12)*12,oz=Math.floor(target[2]/12)*12,low=detail==='low';
 const road=roadLookup().roads,sites=buildings();let count=0;
 for(let bx=ox-12;bx<=ox+12;bx+=12)for(let bz=oz-12;bz<=oz+12;bz+=12){
  if(low&&count>=4)return;
  const x=bx+Math.floor(hash(bx,bz,857)*10),z=bz+Math.floor(hash(bx,bz,858)*10);
  if(!inside(x,z)||!dynamicVisible(x,z,2)||wet(x,z)||road.has(x+','+z)||sites.some(b=>Math.hypot(x-b.x,z-b.z)<(specs[b.type]?.size||1)*.75+1))continue;
  yOffset=0;count++;
  for(let i=0;i<(low?1:3);i++)cube(x+(i-1)*.24,ground(x,z)+.017,z+(i%2)*.22,.34*frost,.013,.29*frost,'#d3e5e6','#e9f2ef');
 }
}
function advancedDay(){let pop=S.workers.length,food=S.r.food>=pop*2;for(let b of S.buildings.filter(b=>b.type==='pen'&&complete(b))){let sheep=penKinds(b).filter(k=>k==='sheep').length;if(sheep)add('wool',sheep)}for(let w of S.workers){let n=needs(w),home=houseFor(w),near=t=>S.buildings.some(b=>b.realm===w.realm&&b.type===t&&complete(b)&&dist2(b,home||w)<16);n.nutrition=clamp(n.nutrition+(food?12:-22),0,100);n.social=clamp(n.social+(w.partnerId||near('tavern')?8:-3),0,100);n.happiness=clamp(n.happiness+(home?4:-8)+(food?2:-12)+(near('tavern')?7:0)+(n.social<30?-4:0),0,100);if(food&&(S.r.bread||0)>0&&n.nutrition<100){S.r.bread--;n.nutrition=Math.min(100,n.nutrition+12)}if(near('school')&&isChild(w)&&S.workers.some(p=>p.realm===w.realm&&p.role==='Teacher'))n.xp+=2;if((S.r.clothing||0)>0&&n.happiness<80){S.r.clothing--;n.happiness=Math.min(100,n.happiness+10);w.clothedDay=S.day}if(near('clinic')&&S.workers.some(p=>p.realm===w.realm&&p.role==='Medic'))w.hp=Math.min(100,w.hp+20)}}
let advancedAt=0,advancedState=null;function advancedTick(dt){if(advancedState!==S){advancedState=S;advancedAt=0}if(S.elapsed<advancedAt&&S.elapsed<1)advancedAt=0;if(S.elapsed<advancedAt)return;advancedAt=S.elapsed+2;for(let w of workers()){let n=needs(w);n.energy=clamp(n.energy+(['indoors','camp'].includes(w.sleepState)?5:-.25),0,100);if(w.phase==='work')n.xp=(n.xp||0)+.2}}
function advancedWorker(w,dt){if(w.role==='Carrier'&&w.phase!=='return'&&carrierTick(w,dt))return true;let recipe=RECIPES[w.role],service=['Medic','Teacher','Carrier'].includes(w.role);if(!recipe&&!service||w.phase==='return')return false;let b=assignedWorkplace(w);if(!b){idleWander(w,dt,'Needs workplace');return true}let p=buildingEntrance(b,.7);if(!walk(w,p,dt)){w.waitReason='Walking to '+specs[b.type].name;return true}if(service){w.waitReason=w.role==='Medic'?'Treating villagers':w.role==='Teacher'?'Teaching children':'Managing warehouse';w.phase='work';return true}b.inventory??={};let n=needs(w),cap=12*levelOf(b),amount=Object.values(b.inventory).reduce((a,b)=>a+b,0);if(amount>=cap){const cargo=takeRoomyCargo(b.inventory);if(!Object.keys(cargo).length){w.waitReason='Workshop supplies waiting for storage space';return true}w.carry=cargo;w.phase='return';w.timer=0;clearWorkerRoute(w);return true}if(!can(recipe.input)||Object.entries(recipe.input).some(([k,v])=>k==='wood'&&(S.r.wood||0)-v<8)){w.waitReason='Waiting for '+costText(recipe.input);w.phase='seek';return true}w.phase='work';w.waitReason='Producing '+Object.keys(recipe.output).join(', ');w.timer+=dt*(.65+.35*n.happiness/100)*(1+Math.min(.35,n.xp/1000));if(w.timer>=5/levelOf(b)){w.timer=0;pay(recipe.input);for(let [k,v] of Object.entries(recipe.output))b.inventory[k]=(b.inventory[k]||0)+v;let total=Object.values(b.inventory).reduce((a,b)=>a+b,0);if(total>=cap||w.role==='Scholar'||!can(recipe.input)){w.carry={...b.inventory};b.inventory={};w.phase='return';clearWorkerRoute(w)}}return true}
window.prioritizeBuild=id=>{let b=buildings().find(b=>b.id===id&&b.progress<1);if(b){b.priority=b.priority?0:1;renderUI();saveGame(true)}};window.cancelBuildOrder=id=>{let b=buildings().find(b=>b.id===id&&b.progress<1&&!b.relocating&&b.type!=='civic');if(!b)return toast('This construction cannot be cancelled here');if(storageBuildingCapacity(b)>0)return openStorageRemoval(b,true);if(!confirm('Cancel construction and recover unused materials?'))return;cancelConstructionImmediately(b,constructionRefund(b))};function extendedMayor(g,people,available){let idle=people.find(w=>w.role==='Idle'&&available(w)),reserve={wood:30,stone:20,food:people.length*6,gold:30};if(g.policies.defence&&idle&&jobStaff('Guard').length<Math.max(1,Math.floor(people.length/8))&&!jobError(idle,'Guard')){setRole(idle,'Guard');mayorLog('Assigned '+idle.name+' to Guard');return true}if(g.policies.housing&&mayorCanSpend(specs.house.cost)&&(!vacantHouses().length||people.some(w=>!houseFor(w))&&vacantHouses().length<people.filter(w=>!houseFor(w)).length)&&(S.workers.length<populationCap()||people.some(w=>!houseFor(w)))&&!buildings().some(b=>b.type==='house'&&b.progress<1)&&!buildLimit('house')&&!techLocked('house')&&S.r.wood>=20&&S.r.stone>=8&&mayorBuilder()){let p=mayorLayout('house');if(p&&mayorQueue('house',p,mayorBuilder(),null,'housing'))return true;g.layoutStatus='Housing needs a clear, well-spaced plot';}if(g.policies.upgrades&&S.r.food>=reserve.food){let b=buildings().find(b=>complete(b)&&specs[b.type].cat==='Production'&&upgradeInfo[b.type]&&!b.upgrade&&levelOf(b)<3&&b.hp>=70&&!b.fire&&upgradeRequirements(b).every(q=>q.ok)&&mayorCanSpend(upgradeCost(b))&&Object.entries(upgradeCost(b)).every(([k,v])=>(S.r[k]||0)>=v+(reserve[k]||0)));if(b){requestUpgrade(b.id);mayorLog('Queued upgrade for '+specs[b.type].name);return true}}return false}
function advancedInspector(b){if(!ADV_BUILD[b.type])return '';return '<div class="upgrade-box"><b>Local inventory</b><p>'+ (Object.keys(b.inventory||{}).length?costText(b.inventory):'Empty')+'</p><p class="muted">Workers deliver finished goods in batches.</p></div>'}
window.openEconomy=()=>{let n=S.workers.map(needs),avg=k=>Math.round(n.reduce((a,b)=>a+b[k],0)/Math.max(1,n.length));modal('<div class="eyebrow">Kingdom</div><h1>Economy</h1><h3>Resident wellbeing</h3><div class="game-metrics">'+[['Happiness','happiness'],['Nutrition','nutrition'],['Energy','energy']].map(([label,k])=>'<div><small>'+label+'</small><b>'+avg(k)+'%</b><div class="meter"><i style="width:'+avg(k)+'%"></i></div></div>').join('')+'</div><h3>Production inventory</h3><div class="inventory-grid">'+Object.keys(ADV_RES).filter(k=>(S.r[k]||0)>0).map(k=>'<div><span>'+icons[k]+' '+k+'</span><b>'+Math.floor(S.r[k]||0)+'</b></div>').join('')+'</div>'+menuRow('▤','All resources','Inspect shared inventory','openResourceLedger()')+menuRow('✧','Research','Unlock new technology','openResearch()'))};
function advancedModel(b,stage=12){if(!ADV_BUILD[b.type])return false;let {x,z}=b,s=specs[b.type].size,l=levelOf(b),color={windmill:'#d4c6a7',bakery:'#cfac82',sawmill:'#a88a60',smelter:'#8e8b83',weaver:'#a7a5be',tailor:'#a2b6a0',library:'#d6c5a2',tavern:'#c9a478',clinic:'#dce0d4',school:'#d8c6a5',warehouse:'#a3a28e'}[b.type];if(stage<12){advancedBuildingWork(b,stage,color);return true}cube(x,0,z,s-.15,.18,s-.15,'#85877e');cube(x,.18,z,s-.4,1.8,s-.4,color);for(let q of [-1,1]){cube(x+q*(s/2-.28),.18,z+s/2-.19,.14,1.8,.15,'#75543a');cube(x+q*.65,.9,z+s/2-.18,.43,.5,.06,'#547b89')}cube(x,.18,z+s/2-.17,.6,1.1,.10,'#79553a');for(let i=0;i<5;i++)cube(x,1.98+i*.16,z,s+.1-i*.35,.18,s+.1-i*.22,'#97744d');if(b.type==='windmill'){cube(x,2.2,z,1,2.1,1,'#c7b99b');cube(x,3.65,z+.62,.17,.17,.22,'#75543a');cube(x,2.65,z+.65,.15,2,.10,'#d1c5aa');cube(x,3.6,z+.65,2,.15,.10,'#d1c5aa')}if(b.type==='smelter'||b.type==='bakery')cube(x+.7,2,z-.5,.35,1.4,.35,'#777b76');if(b.type==='clinic'){cube(x,1.6,z+s/2-.16,.45,.12,.05,'#b65347');cube(x,1.45,z+s/2-.15,.12,.43,.05,'#b65347')}if(l>1)for(let i=0;i<l;i++)cube(x-s/2+.3,.2,z-.7+i*.45,.35,.5,.35,'#b29058');return true}


function discoveries(){return S.discoveries??=[]}
function discoverPlot(k){if(R()!=='Overworld'||k==='0,0'||discoveries().some(d=>!d.riverRuin&&d.plot===k&&d.realm===R()))return;let [cx,cz]=tilecenter(k),roll=hash(cx,cz,810),first=!discoveries().some(d=>!d.riverRuin);if(!first&&roll>.55)return;let points=[];for(let x=cx-6;x<=cx+6;x++)for(let z=cz-6;z<=cz+6;z++)if(!wet(x,z)&&!blocked(x,z)&&walkable(x,z)&&!discoveries().some(d=>d.realm===R()&&!d.dismantled&&dist2(d,{x,z})<2))points.push({x,z});if(!points.length)return;let p=points[Math.floor(hash(cx,cz,811)*points.length)],kind=first?'Abandoned supply chest':roll<.18?'Ancient relic cache':roll<.35?'Lost merchant supplies':'Forgotten provisions',reward=first?{wood:12,stone:8,gold:20}:roll<.18?{gold:40,emerald:2}:roll<.35?{wood:15,stone:12,gold:15}:{food:25,gold:10};discoveries().push({id:'cache'+S.seq++,plot:k,realm:R(),...p,name:kind,reward,claimed:false,...(!first&&roll<.35?{landmark:roll<.12?1:roll<.23?2:3}:{})});log('Discovered '+kind.toLowerCase()+' in new territory.');objectsDirty=true}
function drawRuinedLandmark(d){
 const {x,z,landmark}=d,g=ground(x,z);yOffset=g;
 // The existing quest marker/chest and walkable approach stay in front.
 if(d.riverRuin){
  // Exposed corner and ragged stair-step masonry read at normal play zoom.
  cube(x,.02,z,1.65,.24,1.5,'#78796f','#a6a591');
  for(let i=0;i<9;i++){
   const y=.24+i*.34,shade=['#8c9081','#a0a191','#797f73'][i%3];
   cube(x-.58,y,z-.47,.45,.32,.43,shade,'#b3af98');
   if(i<6)cube(x-.11,y,z-.47,.49,.32,.43,shade,'#a3a28b');
   if(i<4)cube(x+.47,y,z-.47,.63,.32,.43,shade,'#a3a28b');
   if(i<5)cube(x-.58,y,z+.03,.45,.32,.53,shade,'#b3af98');
  }
  cube(x-.57,3.29,z-.47,.48,.30,.45,'#777f75','#c3c2a8');
  cube(x+.46,.23,z+.36,.58,.18,.45,'#969883','#a5ab91');
 }else if(landmark===2){
  for(let a of [-1,1]){cube(x+a*.64,.01,z,.25,.16,1.33,'#727e71','#8e9686');cube(x+a*.60,.04,z-.55,.32,.30,.30,'#808b7d')}
  cube(x,.02,z-.65,1.05,.22,.28,'#778376','#99a28f');
  cube(x+.43,.31,z-.55,.26,.11,.20,'#899588');
 }else{
  const tall=landmark===3,hh=tall?.91:.62;
  cube(x-.60,.015,z-.44,.34,hh,.42,'#818b7e','#9ba393');
  cube(x+.58,.015,z-.46,.36,hh*.51,.38,'#747f74','#929f8f');
  cube(x-.57,hh+.01,z-.43,.42,.13,.44,'#899385');
  cube(x+.29,.015,z-.70,.28,.19,.25,'#7c8879');
  if(tall)cube(x-.43,hh+.14,z-.44,.26,.22,.29,'#838c7f');
 }
 yOffset=0;
}
function drawDiscoveries(){for(let d of discoveries())if(d.realm===R()&&d.landmark&&!d.restored&&!d.dismantled&&!blocked(d.x,d.z))drawRuinedLandmark(d);for(let d of discoveries().filter(d=>d.realm===R()&&d.restored)){yOffset=ground(d.x,d.z);if(d.landmark===2){for(let a of [-1,1]){cube(d.x+a*.65,0,d.z,.28,.65,1.5,'#8a9387');cube(d.x,0,d.z+a*.65,1.5,.65,.28,'#8a9387')}cube(d.x,.1,d.z,.95,.15,.95,'#5c9ea8')}else if(d.landmark===3){
 cube(d.x,.01,d.z,1.58,.16,1.39,'#7a847a');
 for(const a of [-1,1])for(const b of [-1,1]){cube(d.x+a*.55,.16,d.z+b*.49,.28,2.4,.28,'#8e968c');cube(d.x+a*.55,2.47,d.z+b*.49,.28,.47,.28,'#69513d')}
 cube(d.x,2.38,d.z,1.61,.17,1.46,'#8a6c4b');cube(d.x,2.92,d.z,1.63,.18,1.39,'#5f6250');
 cube(d.x+.52,2.65,d.z+.58,.23,.46,.033,'#8a4b41');
}else{for(let a of [-1,1])cube(d.x+a*.6,0,d.z,.45,1.8,.6,'#92978c');cube(d.x,1.8,d.z,1.7,.4,.75,'#a5a79c')}yOffset=0}for(let d of discoveries().filter(d=>d.realm===R()&&!d.claimed)){yOffset=ground(d.x,d.z);cube(d.x,0,d.z,.75,.48,.54,'#93673e');cube(d.x,.48,d.z,.80,.13,.58,'#b39159');for(let q of [-1,1])cube(d.x+q*.23,.15,d.z+.28,.07,.4,.035,'#777e79');cube(d.x,.35,d.z+.30,.12,.13,.045,'#f2ca65');yOffset=0}}
window.claimDiscovery=id=>{let d=discoveries().find(q=>q.id===id&&!q.claimed&&q.realm===R());if(!d||!own(d.x,d.z))return;if(!storageFits(d.reward))return toast('Make room in storage before collecting this discovery.');d.claimed=true;for(let [k,v] of Object.entries(d.reward))add(k,v);let blueprint=lifeChest();if(blueprint)log('Blueprint recovered: '+blueprint);if(d.landmark)lifeLog(lifeLandmark(d)+' discovered.');objectsDirty=true;selected=null;log('Recovered '+d.name.toLowerCase()+'.');saveGame(true);renderUI();toast('Recovered '+costText(d.reward)+(blueprint?' · '+blueprint+' blueprint':''))};
window.focusDiscovery=id=>{let d=discoveries().find(q=>q.id===id&&!q.dismantled&&(q.landmark||!q.claimed)&&q.realm===R());if(!d)return;closeModal();resetTools();stopFollowing();target=[d.x,ground(d.x,d.z),d.z];distance=14;selected={kind:'discovery',id};revealInspector();renderUI()};
function villageAlerts(){let out=[],p=S.workers.length,local=workers();if(storagePressure()>=.9)out.push([storagePressure()>=1?'A material store is full':'A material store is nearly full','Check material limits, or build or upgrade storage.','storage']);if(S.r.food<p*4)out.push(['Food supplies low','Assign a Farmer, Fisher or Forager.','people']);if(local.some(w=>!isChild(w)&&!houseFor(w)))out.push(['Villagers need homes','Build cottages for homeless villagers.','house']);if(buildings().some(b=>b.fire>0&&b.hp>0))out.push(['Building fire','Build wells and assign firefighters.','well']);if(activeHostiles())out.push(['Hostiles nearby','Your defenders are responding.','defence']);if(buildings().some(buildJob)&&!local.some(w=>w.role==='Builder'&&!w.clearOrder))out.push(['Construction needs a builder','Assign a Builder to finish queued work.','people']);if(local.some(w=>w.route===null&&w.waitReason?.includes('blocked')))out.push(['Access blocked','Check paths and clear obstructions.','people']);return out}
function updateVillageAlerts(){let el=$('villageAlerts');if(!el){el=document.createElement('div');el.id='villageAlerts';el.style.cssText='margin:6px 0;font-size:12px';$('goals').insertAdjacentElement('beforebegin',el)}let a=villageAlerts();let html=a.length?'<button class="tiny" onclick="openVillageOverview()" title="View village needs">'+a.length+' village '+(a.length===1?'alert':'alerts')+' · '+a[0][0]+'</button>':'<span class="muted">Village running smoothly</span>';let shortcut=$('managementAlert');if(shortcut){shortcut.textContent=a.length?String(a.length):'';shortcut.hidden=!a.length;shortcut.parentElement.title=a.length?a.map(q=>q[0]).join(' · '):'Village overview'}if(el.innerHTML!==html)el.innerHTML=html}
let villageOverviewTab='summary';
window.setOverviewTab=t=>{if(['summary','construction','discoveries'].includes(t)){villageOverviewTab=t;window.openVillageOverview()}};
window.openVillageOverview=()=>{let alerts=villageAlerts(),jobs=buildings().filter(buildJob),found=discoveries().filter(d=>d.realm===R()&&!d.claimed),content='';
 if(villageOverviewTab==='summary')content='<div class="game-metrics"><div><small>Residents</small><b>'+workers().length+'</b></div><div><small>Building orders</small><b>'+jobs.length+'</b></div></div><h3>Housing · '+escapeText(R())+'</h3>'+housingSummary(familyHouses())+'<h3>Needs attention</h3>'+(alerts.length?alerts.map(([title,desc])=>'<div class="upgrade-box"><b>'+escapeText(title)+'</b><p>'+escapeText(desc)+'</p></div>').join(''):'<p class="good">Your settlement is running smoothly.</p>')+'<h3>Settlement services</h3>'+menuRow('♟','Households','Residents, arrivals and available homes','openFamilies()')+menuRow('▤','Storage','Manage shared inventory','openTownStorage()')+menuRow('♧','Community','Festivals and trade','openCommunity()');
 if(villageOverviewTab==='construction')content='<h3>Active orders · '+jobs.length+'</h3>'+(jobs.length?buildStaffHint()+jobs.map(b=>'<div class="row line"><span>'+escapeText(specs[b.type].name)+' · '+(b.progress<1?Math.floor(b.progress*100)+'%':b.upgrade?'Upgrade':'Repair')+'</span>'+(b.progress<1?'<button onclick="prioritizeBuild('+b.id+');openVillageOverview()">'+(b.priority?'Normal':'Prioritize')+'</button>':'')+'</div>').join(''):'<p>No pending construction.</p>');
 if(villageOverviewTab==='discoveries')content='<h3>Unclaimed discoveries · '+found.length+'</h3>'+(found.length?found.map(q=>'<div class="row line"><span>'+escapeText(q.name)+'</span><button onclick="focusDiscovery(\''+q.id+'\')">Locate</button></div>').join(''):'<p>No unclaimed discoveries.</p>');
 modal('<div class="eyebrow">Kingdom</div><h1>Settlement overview</h1><div class="settings-tabs">'+[['summary','Overview'],['construction','Construction'],['discoveries','Discoveries']].map(([k,label])=>'<button class="'+(villageOverviewTab===k?'gold':'')+'" aria-pressed="'+(villageOverviewTab===k)+'" onclick="setOverviewTab(\''+k+'\')">'+label+'</button>').join('')+'</div>'+content)};

window.exportKingdom=()=>{let blob=new Blob([JSON.stringify(S,(k,v)=>k==='diagnosticLog'?undefined:v,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='blockshire-day-'+S.day+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
function loadKingdomData(raw){let b=JSON.parse(raw);if(b?.version!==2||!Array.isArray(b.workers)||!b.workers.length||!Array.isArray(b.buildings)||!b.owned||!['Overworld','Nether','End'].every(r=>Array.isArray(b.owned[r]))||!b.r)throw Error('Invalid Blockshire save');for(const w of b.workers)migrateGuardBackup(w);localStorage.setItem(KEY+'-backup',JSON.stringify(S));b.offlineAt=Date.now();b.offlineEligible=false;localStorage.setItem(KEY,JSON.stringify(b));loadingReplacementSave=true;location.reload()}
window.importKingdom=()=>{let input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{try{if(input.files[0]&&confirm('Replace current village? A backup will be retained.'))loadKingdomData(await input.files[0].text())}catch(e){toast('Unable to import: '+e.message)}};input.click()};
window.recoverKingdom=()=>{try{let raw=localStorage.getItem(KEY+'-recovery');if(!raw)return toast('No recovery save yet.');if(confirm('Restore the previous autosave?'))loadKingdomData(raw)}catch(e){toast('Recovery failed: '+e.message)}};
function villageMilestones(){let m=S.milestones??={};for(let [id,done,reward,title] of [['ten',S.workers.length>=10,{gold:30},'Ten residents'],['twentyfive',S.workers.length>=25,{gold:75},'Twenty-five residents'],['roads',S.roads.length>=25,{wood:15},'Connected village'],['food',S.r.food>=100,{gold:20},'Food surplus'],['research',Object.keys(researchState().done).length>=3,{gold:40},'Centre of learning']])if(done&&!m[id]){m[id]=true;for(let [k,v] of Object.entries(reward))add(k,v);log('Milestone achieved: '+title+' · '+costText(reward))}}


function difficultySettings(){return ({Relaxed:{interval:1.7,damage:.55},Normal:{interval:1,damage:1},Hard:{interval:.7,damage:1.5}})[S.difficulty]||{interval:1,damage:1}}
function militaryState(){return S.military??={rally:null}}
window.openMilitary=()=>{let m=militaryState(),crew=workers(),guards=crew.filter(w=>w.role==='Guard').length,archers=crew.filter(w=>w.role==='Archer').length;modal('<div class="eyebrow">Kingdom</div><h1>Defence</h1><div class="game-metrics"><div><small>Guards</small><b>'+guards+'</b></div><div><small>Archers</small><b>'+archers+'</b></div><div><small>Hostiles</small><b>'+S.events.filter(e=>onrealm(e)&&e.hp>0).length+'</b></div></div><p class="muted">Wandering zombies appear only while a finished Barracks has an active Guard. A replacement settler can arrive two game days after a loss and camp if there is no free cottage.</p><h3>Orders</h3>'+menuRow('⚑','Set rally point','Choose where defenders assemble','placeRally()')+(m.rally?menuRow('×','Clear rally point','Return to normal patrols','clearRally()'):'')+'<h3>Difficulty</h3><div class="settings-tabs">'+['Relaxed','Normal','Hard'].map(k=>'<button class="'+((S.difficulty||'Normal')===k?'gold':'')+'" aria-pressed="'+((S.difficulty||'Normal')===k)+'" onclick="setDifficulty(\''+k+'\')">'+k+'</button>').join('')+'</div><p class="muted">Changes enemy damage and encounter frequency, not chapter objectives.</p>')};
window.setDifficulty=k=>{if(!['Relaxed','Normal','Hard'].includes(k))return;S.difficulty=k;saveGame(true);window.openMilitary()};
window.placeRally=()=>{closeModal();resetTools();stopFollowing();militaryState().placing=true;window.gameHUD?.hidePanels();toast('Click clear owned land to set the guard rally point')};window.clearRally=()=>{militaryState().rally=null;militaryState().placing=false;saveGame(true);window.openMilitary()};
function chooseMob(){let x=Math.random();return chapterIndex()>=2&&x<.25?'spider':x<.55?'zombie':'skeleton'}
function mobCombat(e,dt){if(!e.mobType)return false;let defenders=workers().filter(w=>['Guard','Archer'].includes(w.role)&&w.hp>0),w=nearest(e,defenders);if(!w||dist2(e,w)>9)return false;let range=e.mobType==='skeleton'?5:1.35;if(dist2(e,w)>range){if(!e.mobGoal||dist2(e.mobGoal,w)>2){e.mobGoal={x:w.x,z:w.z};clearWorkerRoute(e)}walk(e,e.mobGoal,dt*(e.mobType==='spider'?1.05:.65),false)}else if(e.timer<=0){e.timer=e.mobType==='spider'?1.4:2.5;e.attackAt=S.elapsed;e.angle=Math.atan2(w.x-e.x,w.z-e.z);w.hp=Math.max(1,w.hp-(e.mobType==='skeleton'?5:4)*difficultySettings().damage);if(e.mobType==='skeleton')fx.push({kind:'arrow',x:e.x,z:e.z,y:1.5,tx:w.x,tz:w.z,ty:1,ttl:.4,max:.4})}if(e.age>110)e.hp=0;return true}
function spiderModel(e,now){yOffset=ground(Math.round(e.x),Math.round(e.z));cube(e.x,.28,e.z,.75,.45,.9,'#413c3b');cube(e.x,.26,e.z+.55,.53,.38,.48,'#524545');for(let q of [-1,1])for(let i=0;i<4;i++){cube(e.x+q*.57,.12,e.z+(i-1.5)*.23,.65,.10,.12,'#393536');cube(e.x+q*.86,.02,e.z+(i-1.5)*.23,.12,.26,.12,'#393536')}for(let q of [-1,1])cube(e.x+q*.14,.47,e.z+.79,.10,.09,.04,'#ce5045');yOffset=0}
function communityState(){return S.community??={festivalDay:-99,partner:null,nextTrade:0}}
window.openCommunity=()=>{let g=communityState(),c=chapterIndex(),partners=[['Oakford','wood','stone'],['Riverhaven','food','wood'],['Stonebrook','stone','ore']];modal('<div class="eyebrow">Community</div><h1>Festivals &amp; trade</h1><h3>Village festival</h3><p>Spend 20 food and 15 gold for a happiness boost. Available from Chapter II, once every 5 days.</p><button '+(c<1||S.day-g.festivalDay<5||!can({food:20,gold:15})?'disabled':'')+' onclick="holdFestival()">Hold festival</button><h3>Neighbouring settlements</h3><p>Chapter III unlocks trade agreements. One automatic exchange every two days, using surplus supplies.</p>'+partners.map(([name,give,get])=>'<div class="row line"><span><b>'+name+'</b> · '+give+' → '+get+'</span><button '+(c<2?'disabled':'')+' onclick="setTradePartner(\''+name+'\')">'+(g.partner===name?'End agreement':'Trade agreement')+'</button></div>').join('')+'<button onclick="closeModal()">Close</button>')};
window.holdFestival=()=>{let g=communityState();if(chapterIndex()<1||S.day-g.festivalDay<5||!can({food:20,gold:15}))return;pay({food:20,gold:15});g.festivalDay=S.day;for(let w of S.workers){let n=needs(w);n.happiness=Math.min(100,n.happiness+15);n.social=Math.min(100,n.social+15)}log('The village celebrated a festival!');saveGame(true);window.openCommunity()};
window.setTradePartner=k=>{if(chapterIndex()<2||!['Oakford','Riverhaven','Stonebrook'].includes(k))return;let g=communityState();g.partner=g.partner===k?null:k;g.nextTrade=S.day+2;saveGame(true);window.openCommunity()};
function communityDay(){let g=communityState(),deal={Oakford:['wood','stone'],Riverhaven:['food','wood'],Stonebrook:['stone','ore']}[g.partner];if(deal&&S.day>=g.nextTrade){g.nextTrade=S.day+2;let [give,get]=deal;if((S.r[give]||0)>=20+(give==='food'?S.workers.length*6:20)&&storageCanExchange(give,20,get,15)){pay({[give]:20});add(get,15);log('Trade caravan from '+g.partner+' exchanged supplies.')}}}
function carrierTick(w,dt){let depot=assignedWorkplace(w);if(!depot)return false;let sources=buildings().filter(b=>complete(b)&&b!==depot&&Object.values(b.inventory||{}).reduce((a,b)=>a+b,0)>=6&&storageHasRoomFor(b.inventory)),b=sources.find(b=>b.id===w.carrierTarget)||nearest(w,sources);if(!b)return false;w.carrierTarget=b.id;let p=buildingEntrance(b,.7);if(!walk(w,p,dt)){w.waitReason='Collecting workshop supplies';return true}let load=takeRoomyCargo(b.inventory,24*levelOf(depot));if(Object.keys(load).length){w.carry=load;w.phase='return';delete w.carrierTarget;clearWorkerRoute(w);w.waitReason='Delivering bulk supplies'}return true}



// Unified resident requests: stable per-worker evidence, grouped town priorities, and delegated responses.
function mayorCollectRequests(g){
 let old=g.requests||[], previous=new Map(old.map(q=>[q.key,q])), groups=new Map(), residents=workers().filter(w=>w.hp>0), adults=localAdults(), foodLow=S.r.food<residents.length*6, guards=adults.filter(w=>['Guard','Archer'].includes(w.role)), sites=buildings().filter(b=>b.hp>0);
 let submit=(w,type,category,policy,urgency,detail,site=null)=>{let key=type+(site?':'+site.id:'');let q=groups.get(key);if(!q){let p=previous.get(key);q={key,type,category,policy,urgency,detail,siteId:site?.id??null,people:[],since:p?.since??S.elapsed,status:p?.status||'Awaiting review'};groups.set(key,q)}q.urgency=Math.max(q.urgency,urgency);if(!q.people.includes(w.id))q.people.push(w.id)};
 for(let w of residents){let n=needs(w),a=w.clearOrder?.accessNeed,home=houseFor(w)||w;
 if(a)submit(w,'Access','Infrastructure','paths',90,'Blocked work route');
 if(foodLow||n.nutrition<40)submit(w,'Food','Public services','food',foodLow?95:75,'Food or nutrition shortage');
 if(!houseFor(w))submit(w,'Housing','Public services','housing',80,'Needs a home');
 if(w.hp<75)submit(w,'Healthcare','Public services','wellbeing',w.hp<40?98:85,'Needs medical care');
 if(n.energy<35&&!isChild(w))submit(w,'Rest','Public services','wellbeing',65,'Needs a rest break');
 if((n.happiness<70||n.social<55)&&!sites.some(b=>complete(b)&&dist2(home,b)<12&&(['park','fountain'].includes(b.type)||b.type==='bench'&&!isChild(w)&&n.social>=45)))submit(w,'Recreation','Public services','wellbeing',35,'Needs local recreation');
 if(w.role==='Farmer'&&(!assignedWorkplace(w)||foodLow&&jobStaff('Farmer').length>=jobCapacity('Farmer')))submit(w,'Farmland','Development','industry',foodLow?88:50,'Needs additional farm capacity');
 if(w.role==='Herder'&&!assignedWorkplace(w))submit(w,'Livestock','Development','industry',50,'Needs an animal pen');
 if(w.role==='Miner'&&!assignedWorkplace(w))submit(w,'Mining','Development','industry',50,'Needs a mine');
 if(['Guard','Archer'].includes(w.role)){if(guards.length<Math.max(1,Math.ceil(adults.length/8))||!assignedWorkplace(w))submit(w,'Defence','Infrastructure','defence',75,'Needs more defensive capacity');let damaged=sites.find(b=>specs[b.type].cat==='Defence'&&complete(b)&&b.hp<85);if(damaged)submit(w,'Repairs','Infrastructure','repairs',90,'Damaged defences',damaged)}
 if(w.carry&&Object.keys(w.carry).some(k=>storedResource(k)&&(S.r[k]||0)>=storageAutoCap(k)*.85))submit(w,'Storage','Infrastructure','storage',70,'Storage nearing capacity');
 }
 g.requests=[...groups.values()].map(q=>({...q,score:q.urgency+Math.min(12,q.people.length*2)+Math.min(8,Math.floor((S.elapsed-q.since)/30))})).sort((a,b)=>b.score-a.score);
 for(let q of g.requests){if(!g.policies[q.policy])q.status='Policy disabled';else if(q.status==='Policy disabled')q.status='Awaiting review'}
}
function mayorRequestTick(g,people,available){
 if(S.elapsed<(g.nextRequestReview||0))return false;g.nextRequestReview=S.elapsed+10;mayorCollectRequests(g);
 let busy=()=>buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)), reserve={wood:15,stone:10,food:workers().length*6,gold:15};
 let build=(q,type)=>{if(techLocked(type)||buildLimit(type)){q.status='Awaiting unlock or building limit';return false}if(buildings().some(b=>b.type===type&&b.hp>0&&!complete(b))){q.status='Construction in progress';return false}if(busy()){q.status='Waiting for construction';return false}if(!mayorTestMode()&&!mayorDelegationUnlocked()){q.status='Needs your decision · '+specs[type].name;return false}if(!mayorCanSpend(specs[type].cost)||!Object.entries(specs[type].cost).every(([k,v])=>(S.r[k]||0)>=v+(reserve[k]||0))){q.status='Saving resources';return false}let w=mayorBuilder();if(!w){q.status='Waiting for builder';return false}let p=mayorLayout(type);if(!p||!mayorQueue(type,p,w,null,'resident-request')){q.status='Waiting for suitable connected land';return false}q.status='Construction queued: '+specs[type].name;mayorLog(q.status+' · resident request');return true};
 for(let q of g.requests){if(!g.policies[q.policy]){q.status='Needs your decision';continue}let acted=false;
 switch(q.type){
 case 'Access': acted=mayorWorkAccess(g);q.status=g.roadStatus||'Reviewing route';break;
 case 'Food':case 'Healthcare':case 'Rest':case 'Recreation': if(g.policies.wellbeing){acted=mayorWellbeing(g,people,available);q.status=q.type==='Recreation'?(g.amenityReport?.action||'Awaiting wellbeing review'):(g.wellbeingReport?.action||'Awaiting wellbeing review')}else if(q.type==='Food'){q.status='Awaiting food allocation'}break;
 case 'Housing':if(vacantHouses().length){q.status='Vacant housing available';break}acted=build(q,'house');break;
 case 'Farmland':if(!g.policies.food&&S.r.food<workers().length*6){q.status='Food policy disabled; reviewing farmland only'}if(jobStaff('Farmer').length<jobCapacity('Farmer')&&has('farm')){q.status='Farm capacity available';break}acted=build(q,'farm');break;
 case 'Livestock':if(jobStaff('Herder').length<jobCapacity('Herder')&&has('pen')){q.status='Pen capacity available';break}acted=build(q,'pen');break;
 case 'Mining':if(jobStaff('Miner').length<jobCapacity('Miner')&&has('mine')){q.status='Mine capacity available';break}acted=build(q,'mine');break;
 case 'Defence':{let w=people.find(w=>w.role==='Idle'&&available(w));if(w&&jobStaff('Guard').length<jobCapacity('Guard')&&!jobError(w,'Guard')){acted=mayorChangeRole(w,'Guard');if(acted){q.status='Assigned '+w.name+' to Guard';mayorLog(q.status)}}else if(jobStaff('Guard').length>=jobCapacity('Guard'))acted=build(q,'barracks');else q.status='Waiting for available guard';break}
 case 'Repairs':acted=mayorRecovery(g);q.status=acted?'Repair crew dispatched':'Waiting for repair crew or materials';break;
 case 'Storage':acted=mayorStorageTick(g);q.status=g.storageStatus||'Reviewing storage';break;
 }
 if(acted){g.status=q.type+' request · '+q.status;return true}
 }
 return false
}
function mayorRequestsPanel(g){let rows=g.requests||[];return '<div class="upgrade-box"><b>Resident requests · '+rows.length+' groups</b><p class="muted">Prioritised by urgency, affected residents and waiting time.</p>'+(!rows.length?'<p>No outstanding requests.</p>':rows.map(q=>'<div class="row line"><div><b>'+escapeText(q.type)+' · '+q.people.length+'</b><p class="muted">'+escapeText(q.category)+' · '+escapeText(q.detail)+' · '+(q.urgency>=85?'Urgent':q.urgency>=65?'High':'Normal')+'</p><p>'+escapeText(q.status)+'</p><details><summary>Residents</summary>'+q.people.map(id=>{let w=workers().find(w=>w.id===id);return w?'<button onclick="closeModal();inspectWorker('+w.id+')">'+escapeText(w.name)+'</button>':''}).join('')+'</details></div></div>').join(''))+'</div>'}

function mayorWellbeingSummary(g){let s=g.wellbeingReport;if(!s)return '<p class="muted">Wellbeing review pending.</p>';return '<div class="upgrade-box"><b>Wellbeing review · day '+s.day+'</b><p>Happiness '+s.happiness+'% · Nutrition '+s.nutrition+'% · Energy '+s.energy+'% · Social '+s.social+'%</p><p class="muted">'+s.homeless+' without housing · '+s.injured+' injured · '+escapeText(s.action||'No urgent action needed')+'</p>'+(g.amenityReport?'<p>Recreation requests: '+g.amenityReport.count+' · '+escapeText(g.amenityReport.action)+'</p>':'')+'</div>'}
function mayorRestTick(w,dt){if(!w.mayorRestUntil)return false;if(!governance().policies.wellbeing||!electedMayor()||S.elapsed>=w.mayorRestUntil||w.carry||w.manualOrder||w.clearOrder||w.autoBuild||['Guard','Archer','Mayor','Builder'].includes(w.role)){delete w.mayorRestUntil;clearWorkerRoute(w);return false}let n=needs(w),home=bedroom(w),p=home?buildingEntrance(home,.8):townLocal(0,2.6);w.waitReason='Taking a short rest · Mayor';if(walk(w,p,dt)){n.energy=Math.min(100,n.energy+dt*3);n.happiness=Math.min(100,n.happiness+dt*.12);if(n.energy>=80)delete w.mayorRestUntil}return true}
function mayorAmenityRequests(g,residents){if(S.elapsed<(g.nextAmenityReview||0))return false;g.nextAmenityReview=S.elapsed+25;let amenities=buildings().filter(b=>b.hp>0&&['park','bench','fountain'].includes(b.type)),requests=[];for(let w of residents){let n=needs(w),home=houseFor(w)||w,near=amenities.filter(b=>dist2(home,b)<12),unhappy=n.happiness<70||n.social<55;if(!unhappy||near.some(b=>b.type==='park'||b.type==='fountain')||(!isChild(w)&&near.some(b=>b.type==='bench')&&n.social>=45)){delete w.amenityRequest;continue}if(!w.amenityRequest){w.amenityRequest={since:S.elapsed,status:'Requested recreation'}}requests.push({w,home})}g.amenityReport={count:requests.length,action:requests.length?'Reviewing neighbourhood recreation requests':'Recreation needs covered'};if(!requests.length)return false;let clusters=requests.map(q=>({center:q.home,people:requests.filter(v=>dist2(v.home,q.home)<12)})).sort((a,b)=>b.people.length-a.people.length),cluster=clusters[0];let parkCount=amenities.filter(b=>b.type==='park').length,benchCount=amenities.filter(b=>b.type==='bench').length,parkCap=Math.max(1,Math.ceil(residents.length/18)),benchCap=Math.max(1,Math.ceil(residents.length/8));let type=cluster.people.length>=3&&parkCount<parkCap&&!techLocked('park')?'park':benchCount<benchCap&&!techLocked('bench')?'bench':null;let status=t=>{g.amenityReport.action=t;for(let q of requests)q.w.amenityRequest.status=t;return false};if(!type)return status('Existing amenity budget reached or awaiting unlock');if(amenities.some(b=>!complete(b))||buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)))return status('Waiting for current construction');if(S.elapsed<(g.lastAmenityBuilt||-1000)+90)return status('Reviewing use of existing amenities');if(S.r.food<residents.length*6||!mayorCanSpend(specs[type].cost)||S.r.wood<(specs[type].cost.wood||0)+15||S.r.stone<(specs[type].cost.stone||0)+10)return status('Essential supplies take priority');let builder=mayorBuilder();if(!builder)return status('Waiting for builder');let p=mayorLayout(type,cluster.center);if(!p||dist2(p,cluster.center)>12)return status('Need clear land near affected residents');if(amenities.some(b=>b.type===type&&dist2(p,b)<9))return status('Avoiding duplicate recreation facilities');if(!mayorQueue(type,p,builder,null,'wellbeing-request'))return status('Waiting for affordable connected site');g.lastAmenityBuilt=S.elapsed;status('Building '+specs[type].name+' for '+cluster.people.length+' residents');mayorLog(g.amenityReport.action);return true}
function mayorWellbeing(g,people,available){if(!g.policies.wellbeing)return false;let residents=workers().filter(w=>w.hp>0),n=residents.length;if(!n)return false;let avg=k=>Math.round(residents.reduce((sum,w)=>sum+(Number(needs(w)[k])||0),0)/n),homeless=residents.filter(w=>!houseFor(w)),injured=residents.filter(w=>w.hp<75),report=g.wellbeingReport={day:S.day,happiness:avg('happiness'),nutrition:avg('nutrition'),energy:avg('energy'),social:avg('social'),homeless:homeless.length,injured:injured.length,action:'No urgent action needed'},idle=people.find(w=>w.role==='Idle'&&available(w)),reserve={wood:30,stone:20,food:n*6,gold:30},surplus=cost=>Object.entries(cost).every(([k,v])=>(S.r[k]||0)>=v+(reserve[k]||0)),act=msg=>{report.action=msg;mayorLog(msg);return true},safe=w=>available(w)&&w.hp>0&&w.role!=='Mayor'&&!w.mayorRestUntil;
if(S.r.food<reserve.food){report.action='Food reserves low';let foodRoles=['Farmer','Fisher','Forager','Herder'],current=people.filter(w=>foodRoles.includes(w.role)).length;if(current<Math.max(1,Math.ceil(people.length*.5))){let candidate=idle||people.find(w=>safe(w)&&['Woodcutter','Miner'].includes(w.role)&&people.filter(p=>p.role===w.role).length>1);if(candidate){let role=foodRoles.find(role=>!jobError(candidate,role)&&(role!=='Forager'||hasWildGathering(candidate,['food'])));if(role&&mayorChangeRole(candidate,role))return act('Assigned '+candidate.name+' to '+role+' to improve food security')}}return false}
let tired=people.find(w=>safe(w)&&!['Guard','Archer','Builder'].includes(w.role)&&!['Mayor','Idle'].includes(w.role)&&needs(w).energy<35);if(tired&&!people.some(w=>w.mayorRestUntil)&&S.r.food>=reserve.food){tired.mayorRestUntil=S.elapsed+25;clearWorkerRoute(tired);return act('Arranged a rest break for '+tired.name)}
if(injured.length&&idle&&jobCapacity('Medic')>jobStaff('Medic').length&&!jobError(idle,'Medic')&&setRole(idle,'Medic'))return act('Assigned '+idle.name+' to healthcare');
if(buildings().some(b=>b.progress<1||b.upgrade)){report.action='Waiting for current construction';return false}
let type=homeless.length&&!vacantHouses().length?'house':injured.length>=Math.max(1,Math.ceil(n*.2))&&!buildings().some(b=>b.type==='clinic'&&b.hp>0)?'clinic':(report.happiness<70||report.social<60)&&!buildings().some(b=>b.type==='tavern'&&b.hp>0)?'tavern':null;
if(type&&!techLocked(type)&&!buildLimit(type)&&surplus(specs[type].cost)&&idle){let placed=mayorLayout(type),builder=mayorBuilder();if(placed&&builder&&mayorQueue(type,placed,builder,null,'wellbeing'))return act('Queued '+specs[type].name+' to improve wellbeing');report.action='Needs clear space for '+specs[type].name}
if(mayorAmenityRequests(g,residents)){report.action=g.amenityReport.action;return true}
if(chapterIndex()>=1&&(report.happiness<75||report.social<60)&&S.day-communityState().festivalDay>=5&&mayorTestMode()&&surplus({food:20,gold:15})){pay({food:20,gold:15});communityState().festivalDay=S.day;for(let w of residents){let v=needs(w);v.happiness=Math.min(100,v.happiness+15);v.social=Math.min(100,v.social+15)}return act('Organised a village festival')}
if(type&&techLocked(type))report.action='Waiting to unlock '+specs[type].name;else if(type&&!surplus(specs[type].cost))report.action='Saving resources for '+specs[type].name;return false}


let mayorRoadPlan=null;
function mayorWorkAccess(g){if(S.elapsed<(g.nextWorkAccess||0))return false;g.nextWorkAccess=S.elapsed+35;if(techLocked('bridge'))return false;if(buildings().some(b=>b.hp>0&&b.progress<1&&b.mayorTag==='work-access')){g.roadStatus='Completing work-zone bridge';for(let q of workers())if(q.clearOrder?.accessNeed)q.clearOrder.accessNeed.status=g.roadStatus;return false}let crew=workers().filter(w=>w.clearOrder&&!w.clearOrder.cancelled),nodes=villageClearNodes(),roads=mayorRoads(),center=townPosition(),existing=roads.filter(r=>r.type==='bridge'&&wet(r.x,r.z));let waterBetween=(a,b)=>{let d=dist2(a,b);if(d<3)return false;for(let i=1;i<Math.ceil(d);i++){let f=i/Math.ceil(d);if(wet(Math.round(a.x+(b.x-a.x)*f),Math.round(a.z+(b.z-a.z)*f)))return true}return false};let candidates=[];for(let w of crew){let n=w.clearOrder.accessNeed;if(n&&nodes.some(q=>q.id===n.id)&&(n.water||waterBetween(w,n)))candidates.push({...n,worker:w.id,score:100-dist2(w,n),reason:'blocked clearing route'})}if(g.policies.clearing||crew.length||g.policies.expansion){let zones=new Map();for(let n of nodes){if(dist2(center,n)>65||!waterBetween(center,n))continue;let k=Math.floor(n.x/12)+','+Math.floor(n.z/12),z=zones.get(k)||[];z.push(n);zones.set(k,z)}for(let list of zones.values()){if(list.length<3)continue;let n=list.sort((a,b)=>dist2(a,center)-dist2(b,center))[0];candidates.push({...n,score:Math.min(30,list.length*2)-dist2(n,center)*.2,reason:'future resource access'})}}let target=candidates.filter(n=>n.worker||!existing.some(r=>dist2(r,n)<12)).sort((a,b)=>b.score-a.score)[0];if(!target){delete g.bridgeWoodReserve;return false}let w=mayorBuilder();if(!w){g.roadStatus='Work-zone bridge needed · no available builder';return false}if(S.r.wood<9){g.bridgeWoodReserve=60;g.roadStatus='Work-zone bridge needed · prioritising timber';if(traderHere()&&S.r.gold>=14&&storageCanExchange('gold',14,'wood',10)){pay({gold:14});add('wood',10);mayorLog('Purchased timber for essential bridge');return true}debugLog('mayor',g.roadStatus,{target,wood:S.r.wood},'work-bridge-wood',60);return false}let plan=mayorAccessPlan('road',target,true);if(!plan?.length){g.roadStatus='Reviewing river access · no suitable new connected span';for(let q of crew)if(q.clearOrder.accessNeed)q.clearOrder.accessNeed.status=g.roadStatus;return false}let required=plan.reduce((sum,p)=>sum+(specs[p.type].cost.wood||0),0);if(S.r.wood<required){g.bridgeWoodReserve=required;g.roadStatus='Saving '+required+' timber for requested crossing';for(let q of crew)if(q.clearOrder.accessNeed)q.clearOrder.accessNeed.status=g.roadStatus;return false}g.bridgeSpending=true;let queued;try{queued=mayorQueueRoadBatch(plan,w,'work-access')}finally{delete g.bridgeSpending}if(!queued){g.roadStatus='Work-zone bridge planned · awaiting materials or clear land';return false}delete g.bridgeWoodReserve;for(let q of crew){q.clearOrder.bridgeRevision=navRevision;q.clearOrder.retryAt=0;q.clearOrder.failed={};if(q.clearOrder.accessNeed)q.clearOrder.accessNeed.status='Access construction queued'}S.clearBlocked={};g.roadStatus='Building three-wide bridge for '+target.reason;debugLog('mayor',g.roadStatus,{target,tiles:plan.length,bridgeTiles:plan.filter(p=>isBridge(p.type)).length});return true}
function mayorRoadPriority(g){if(S.elapsed<(g.nextRoadPriority||0))return false;g.nextRoadPriority=S.elapsed+8;if(buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)) )return false;let w=mayorBuilder();if(!w)return false;return mayorRoadTick(g,buildings().filter(b=>complete(b)&&specs[b.type].size>=3&&b.type!=='civic'&&specs[b.type].cat!=='Defence'),w)}
function mayorRoadTick(g,targets,builder){let roads=mayorRoads(),connected=mayorConnectedRoads(roads),candidates=targets.filter(b=>!entranceRoadTiles(b).some(p=>connected.has(p.x+','+p.z))).sort((a,b)=>Number(!!b.mayorTag)-Number(!!a.mayorTag)||dist2(a,townPosition())-dist2(b,townPosition()));for(let b of candidates.filter(b=>S.elapsed>=(b.roadPlanRetry||0)).slice(0,2)){b.roadPlanRetry=S.elapsed+45;let plan=mayorAccessPlan(b.type,b);if(!plan?.length)continue;if(mayorQueueRoadBatch(plan,builder,b.id)){g.roadStatus='Connecting '+specs[b.type].name+' with '+specs[plan[0].type].name;return true}}if(mayorRepairRoadGap(roads,builder)){g.roadStatus='Repairing disconnected road tiles';return true}g.roadStatus=candidates.length?'Waiting for buildable road access or materials':'Existing buildings connected';return false}
function mayorStatus(g,builder){if(g.policies.missions&&g.missionPlan?.status)return g.missionPlan.title+' · '+g.missionPlan.status;let pending=buildings().filter(b=>b.hp>0&&(b.progress<1||b.upgrade));if(!Object.values(g.policies).some(Boolean))return 'No delegated policies enabled';if(pending.length)return 'Waiting for '+pending.length+' construction or upgrade order(s)';if(g.policies.housing&&!vacantHouses().length){if(S.workers.length>=populationCap()&&!localAdults().some(w=>!houseFor(w)))return 'Housing paused: population limit reached';if(buildLimit('house'))return 'Housing paused: chapter cottage limit';if(S.r.wood<20||S.r.stone<8)return 'Housing paused: needs 20 wood and 8 stone';if(!builder)return 'Housing paused: no spare builder';return 'Housing: looking for clear owned land'}if(g.policies.paths||g.policies.signs||g.policies.lighting){if(!builder)return 'Roads and signs paused: no spare builder';if(S.r.wood<12)return 'Roads and signs paused: timber reserve below 12';if(g.policies.lighting&&g.lampStatus&&!g.policies.paths)return g.lampStatus;if(g.policies.paths&&g.roadStatus)return g.roadStatus}return 'Monitoring village · no action needed'}


function mayorMissionSummary(g){let p=g.missionPlan;if(!p)return '<p class="muted">Mission review pending.</p>';return '<div class="upgrade-box"><b>Current mission: '+escapeText(p.title)+'</b><p>'+escapeText(p.status)+'</p>'+ (p.cost?'<p class="muted">Materials: '+costText(p.cost)+'</p>':'')+(p.requirements||[]).map(q=>'<p class="'+(q.ok?'good':'muted')+'">'+(q.ok?'✓ ':'○ ')+escapeText(q.text)+'</p>').join('')+'</div>'}
function mayorCanSpend(cost,mission=false){let g=governance();if(!mayorTestMode()&&!mayorDelegationUnlocked())return false;if(!mayorTestMode()&&Object.entries(cost||{}).some(([k,v])=>(S.r[k]||0)-v<({wood:40,stone:25,gold:60,food:localAdults().length*8}[k]||0)))return false;if(cost?.wood&&g.policies.roles&&!g.bridgeSpending&&S.r.wood-cost.wood<Math.min(30,mayorTimberReserve(localAdults())/2))return false;if(cost?.wood&&!g.bridgeSpending&&g.bridgeWoodReserve&&S.r.wood-cost.wood<g.bridgeWoodReserve)return false;let hold=g.policies.missions&&!mission?g.missionPlan?.cost||{}:{};return Object.entries(cost||{}).every(([k,v])=>(S.r[k]||0)>=v+(hold[k]||0))}
function mayorMissionTick(g,people,available){if(!mayorTestMode()||!g.policies.missions){delete g.missionPlan;return false}let c=chapterIndex(),rank=kingdomState().rank,hall=globalCivic(),lv=hall?levelOf(hall):0,goal=c===1?(rank<1?'rank':'civic'):c===2?(rank<2?'rank':'civic'):c===3?'rank':c===4?'rank':null;
let nextRank=rank+1,rankGoal=goal==='rank'&&RANKS[nextRank],title=goal==='civic'?(lv===1?'Upgrade to Grand Town Hall':'Upgrade to Civic Palace'):rankGoal?'Proclaim '+rankGoal.name+' rank':'Chapter objectives complete';
let req=goal==='civic'?civicRequirements(hall):rankGoal?rankRequirements(nextRank):[],p=g.missionPlan={title,status:'Reviewing requirements',requirements:req},status=t=>{p.status=t;return false},act=t=>{p.status=t;mayorLog('Mission · '+t);return true},builder=mayorBuilder(),pending=type=>buildings().some(b=>b.type===type&&b.hp>0&&!complete(b));
function construct(type,center=townPosition()){p.cost={...specs[type].cost};if(pending(type))return status('Waiting for '+specs[type].name+' construction');if(techLocked(type)||buildLimit(type))return status(techLocked(type)||buildLimit(type));if(!can(p.cost))return status('Saving materials for '+specs[type].name);if(!builder)return status('Waiting for an available builder');if(buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)))return status('Waiting for current construction');let site=mayorLayout(type,center);if(site&&mayorQueue(type,site,builder,null,'mission'))return act('Queued '+specs[type].name+' for '+title);return status('Need clear owned land for '+specs[type].name)}
function materialWorkers(){let short=Object.entries(p.cost||{}).find(([k,v])=>(S.r[k]||0)<v);if(!short||!['wood','stone','ore'].includes(short[0]))return false;let role=short[0]==='wood'?'Woodcutter':'Miner',w=people.find(w=>w.role==='Idle'&&available(w));if(!w||jobError(w,role)||!setRole(w,role))return false;return act('Assigned '+w.name+' to '+role+' for mission materials')}
function buildNeeded(type,center){let result=construct(type,center);return result||materialWorkers()}
function population(target){if(S.workers.length>=populationCap())return status('Population cap reached');if(vacantHouses().length||S.incoming)return status('Waiting for new residents ('+S.workers.length+'/'+target+')');return buildNeeded('house')}
if(!goal)return status('All available chapter missions complete');
if(goal==='civic'){if(!hall)return status('Town Hall needs rebuilding');if(hall.upgrade)return status('Town centre upgrade in progress');let adultsNeeded=lv===1?8:16,homesNeeded=lv===1?4:8;if(familyHouses().length<homesNeeded)return buildNeeded('house');if(people.length<adultsNeeded)return population(adultsNeeded);p.cost=civicCost(hall);if(!req.every(q=>q.ok))return status('Waiting for chapter requirements');if(hall.fire||hall.hp<70)return status('Town Hall requires repairs');if(!can(p.cost)){status('Saving materials for '+title);return materialWorkers()}if(!builder)return status('Waiting for an available builder');if(buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)))return status('Waiting for current construction');if(window.upgradeTownCore(true))return act('Queued '+title);return status('Town upgrade not available')}
if(req.every(q=>q.ok)){if(window.proclaimRank(true))return act('Proclaimed '+rankGoal.name+' rank');return false}
if(S.owned.Overworld.length<rankGoal.plots){if(g.policies.expansion&&mayorClaimLand())return act('Claimed territory for '+title);return status('Need '+(rankGoal.plots-S.owned.Overworld.length)+' more territory plot(s)')}
if(S.workers.length<rankGoal.pop)return population(rankGoal.pop);
if(nextRank===2){if(!worldBuildings('market').length)return buildNeeded('market');if(!worldBuildings('forge').length)return buildNeeded('forge')}
if(nextRank===3){if(!worldBuildings('barracks').length)return buildNeeded('barracks');if(worldBuildings('wall').length+worldBuildings('gate').length<8){if(g.policies.royalty&&mayorWallTick(builder))return act('Queued defensive wall for City rank');return status('Need 8 completed wall or gate sections')}}
if(nextRank===4||nextRank===5){if(!worldBuildings(nextRank===4?'castle':'palace').length)return buildNeeded(nextRank===4?'castle':'palace');if(inhabitedSettlements().length<(nextRank===4?2:4)){if(g.policies.royalty){let empty=settlementCenters().find(c=>!c.capital&&!inhabitedSettlements().some(q=>q.id===c.id));if(empty){if(!settlementBuildings(empty.id).some(b=>b.type==='house'&&b.hp>0))return buildNeeded('house',empty);let h=settlementBuildings(empty.id).find(b=>b.type==='house'&&complete(b)&&!residents(b).length),w=people.find(w=>w.role==='Idle'&&available(w)&&!w.partnerId&&!w.children.length&&!w.parents.length);if(h&&w){setHome(w,h);return act('Settled '+w.name+' in '+empty.name)}return status('Waiting for residents in '+empty.name)}if(buildNeeded('outpost'))return true;if(g.policies.expansion&&mayorClaimLand())return act('Expanded land for new settlement')}return status('Need additional inhabited settlements')}if(nextRank===4){let count=people.filter(w=>['Guard','Archer'].includes(w.role)).length;if(count<5){let w=people.find(w=>w.role==='Idle'&&available(w));if(w&&!jobError(w,'Guard')&&setRole(w,'Guard'))return act('Assigned '+w.name+' to Guard for kingdom objective');if(jobCapacity('Guard')<=jobStaff('Guard').length)return buildNeeded('barracks');return status('Waiting for spare defenders')}}if(nextRank===5){if(g.policies.royalty&&!royalMonarch()){let w=people.find(w=>w.id!==g.mayorId&&w.hp>0);if(w){kingdomState().monarchId=w.id;return act('Crowned '+w.name+' as monarch')}}return status('Waiting for inhabited Nether colony and monarch')}}
return status('Waiting for remaining rank requirements')}


function mayorLampTick(g,builder){if(!builder||techLocked('lamp'))return false;let cost=specs.lamp.cost;if(!mayorCanSpend(cost)||S.r.wood<cost.wood+12||S.r.stone<cost.stone+8){g.lampStatus='Street lighting paused · saving materials';return false}let roads=S.roads.filter(r=>onrealm(r)&&['road','cobble','quartz'].includes(r.type)),lamps=buildings().filter(b=>b.hp>0&&['lamp','redlamp'].includes(b.type));if(!roads.length){g.lampStatus='Waiting for roads';return false}if(lamps.length>=Math.max(1,Math.ceil(roads.length/12))){g.lampStatus='Street lighting coverage sufficient';return false}let origin=townPosition(),candidates=roads.slice().sort((a,b)=>dist2(a,origin)-dist2(b,origin));for(let r of candidates){if(lamps.some(b=>dist2(b,r)<8.5))continue;for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let p={x:r.x+dx,z:r.z+dz};if(roads.some(q=>q.x===p.x&&q.z===p.z)||lamps.some(b=>dist2(b,p)<9)||canBuild('lamp',p.x,p.z))continue;if(mayorQueue('lamp',p,builder,null,'streetlight')){g.lampStatus='Queued street lantern beside path';return true}}}g.lampStatus='Roads illuminated or no clear roadside space';return false}



const MAYOR_DISTRICTS={residential:['house'],farming:['farm','melon','pen','treefarm','fishdock','windmill'],market:['market','bakery'],industrial:['mine','forge','smelter','sawmill','warehouse','storage','lumber','weaver','tailor','grinder'],civic:['school','library','clinic','park','fountain'],military:['barracks','tower','ballista']};
function mayorDistrict(type){return Object.keys(MAYOR_DISTRICTS).find(k=>MAYOR_DISTRICTS[k].includes(type))||null}
function mayorFarmConflict(b,sites=buildings()){if(!['farm','melon','pen','treefarm','windmill'].includes(b.type))return false;let urban=sites.filter(q=>q!==b&&q.hp>0&&['residential','market','civic'].includes(mayorDistrict(q.type))&&dist2(q,b)<13);return urban.length>=3||dist2(b,townPosition())<10}
function mayorFarmSite(p,sites=buildings()){return dist2(p,townPosition())>=15&&sites.filter(q=>q.hp>0&&['residential','market','civic'].includes(mayorDistrict(q.type))&&dist2(q,p)<13).length<2}
function mayorMasterPlan(g=governance()){let center=townPosition(),bs=buildings().filter(b=>b.hp>0),homes=bs.filter(b=>b.type==='house'),stage=Math.max(0,Math.floor(Math.max(homes.length,S.workers.length)/12)),key=R()+'|'+center.x+','+center.z+'|'+stage;if(g.masterPlan?.key===key)return g.masterPlan;let reach=24+Math.min(30,stage*6),urban=12+Math.min(15,stage*3),zones={},used=[];let offsets={residential:[-1,0],market:[0,1],civic:[0,-1],farming:[-1,1],industrial:[1,-1],military:[1,1]};for(let [d,[dx,dz]] of Object.entries(offsets)){let outer=['farming','industrial'].includes(d),radius=outer?reach:d==='residential'?urban: d==='military'?urban+5:8,ideal={x:center.x+dx*radius,z:center.z+dz*radius},best=null;for(let i=0;i<16;i++){let a=i*Math.PI/8;for(let rr of [radius,radius+8,radius+16]){let p={x:Math.round(center.x+Math.cos(a)*rr),z:Math.round(center.z+Math.sin(a)*rr)};if(!inside(p.x,p.z))continue;let dry=0,owned=0;for(let x=-6;x<=6;x+=3)for(let z=-6;z<=6;z+=3){if(inside(p.x+x,p.z+z)&&!wet(p.x+x,p.z+z)){dry++;if(own(p.x+x,p.z+z))owned++}}if(dry<15)continue;let peers=bs.filter(b=>mayorDistrict(b.type)===d&&dist2(b,p)<13).length,conflicts=bs.filter(b=>['residential','market','civic'].includes(mayorDistrict(b.type))&&dist2(b,p)<13).length,score=dist2(p,ideal)*.45+(25-dry)*2+(25-owned)*.35+used.reduce((n,q)=>n+Math.max(0,16-dist2(q,p))*2,0)-Math.min(4,peers)*3+(outer?conflicts*5:0);if(!best||score<best.score)best={...p,score}}}let p=best||ideal;zones[d]={x:p.x,z:p.z,radius:outer?14+stage*2:d==='residential'?15:10};used.push(p)}g.masterPlan={key,stage,zones,urban,created:S.elapsed};return g.masterPlan}
function mayorZonePenalty(type,p,bs,plan){let d=mayorDistrict(type),zone=plan.zones[d];if(!zone)return 0;let outer=['farming','industrial'].includes(d)&&!['fishdock','mine','lumber'].includes(type),n=Math.max(0,dist2(p,zone)-zone.radius)*1.5;for(let q of bs){let other=mayorDistrict(q.type);if(!other||other===d)continue;let gap=dist2(p,q)-(specs[type].size+specs[q.type].size)/2;if(gap<5&&((outer&&['residential','market','civic'].includes(other))||(d==='residential'&&['industrial','farming'].includes(other))))n+=Math.max(0,5-gap)*2}if(outer&&dist2(p,townPosition())<plan.urban)n+=20;return n}
function mayorZoneConflict(b,sites,plan){if(!mayorDistrict(b.type)||['fishdock','mine','lumber','tower','ballista','barracks'].includes(b.type))return false;return mayorFarmConflict(b,sites)||mayorZonePenalty(b.type,b,sites.filter(q=>q!==b),plan)>=22}
function mayorDistrictAnchor(k,center=townPosition(),ignore=null){if(governance().policies.zoning&&R()==='Overworld'&&dist2(center,townPosition())<2){let z=mayorMasterPlan().zones[k];if(z)return z}let peers=buildings().filter(b=>b!==ignore&&b.hp>0&&mayorDistrict(b.type)===k&&dist2(b,center)<45&&(k!=='farming'||mayorFarmSite(b)));if(peers.length)return {x:peers.reduce((n,b)=>n+b.x,0)/peers.length,z:peers.reduce((n,b)=>n+b.z,0)/peers.length};let offsets={residential:[-10,0],farming:[-25,22],market:[0,7],industrial:[16,-10],civic:[0,-8],military:[13,12]},p=offsets[k]||[0,0];return {x:center.x+p[0],z:center.z+p[1]}}
function mayorPlanningPanel(g){let report=g.planningReport||{},master=g.policies.zoning?mayorMasterPlan(g):null,rows=Object.keys(MAYOR_DISTRICTS).map(k=>'<p><b>'+k[0].toUpperCase()+k.slice(1)+'</b> · '+buildings().filter(b=>b.hp>0&&mayorDistrict(b.type)===k).length+' buildings'+(master?.zones[k]?' · planned centre '+master.zones[k].x+', '+master.zones[k].z+' · radius '+master.zones[k].radius:'')+'</p>').join('');return '<div class="upgrade-box"><b>Town master plan</b><p class="muted">'+(master?'Growth stage '+(master.stage+1)+' · district reserves adapt as population grows':'Zoning disabled')+'</p>'+rows+'<p class="muted">'+escapeText(report.summary||'Town review pending')+'</p><p class="muted">'+escapeText(report.action||'No relocation queued')+'</p></div>'}
function mayorPlanningReview(g){if(S.elapsed<(g.nextPlanningReview||0))return false;g.nextPlanningReview=S.elapsed+45;let bs=buildings().filter(complete),roads=mayorRoads(),connected=mayorConnectedRoads(roads),sites=bs.filter(b=>mayorDistrict(b.type)),master=g.policies.zoning?mayorMasterPlan(g):null,zoneConflicts=master?sites.filter(b=>mayorZoneConflict(b,sites,master)):[],farmConflicts=g.policies.zoning?sites.filter(b=>mayorFarmConflict(b,sites)):[],bridge=sites.filter(b=>!mayorBridgeClear(b.type,b)),disconnected=sites.filter(b=>specs[b.type].size>=3&&!entranceRoadTiles(b).some(p=>connected.has(p.x+','+p.z))),crowded=sites.filter(b=>sites.some(q=>q!==b&&Math.abs(q.x-b.x)<(specs[q.type].size+specs[b.type].size)/2+.6&&Math.abs(q.z-b.z)<(specs[q.type].size+specs[b.type].size)/2+.6)),walls=bs.filter(b=>b.type==='wall'&&b.mayorTag&&sites.some(q=>dist2(q,b)<specs[q.type].size/2+2)),mixed=sites.filter(b=>{let d=mayorDistrict(b.type);return ['residential','industrial'].includes(d)&&sites.some(q=>mayorDistrict(q.type)===(d==='residential'?'industrial':'residential')&&dist2(q,b)<(specs[q.type].size+specs[b.type].size)/2+2)});g.planningReport={day:S.day,summary:bridge.length+' blocked bridge approaches · '+disconnected.length+' disconnected buildings · '+crowded.length+' crowded buildings · '+walls.length+' interior mayor walls · '+mixed.length+' mixed-use conflicts · '+farmConflicts.length+' farms occupying urban land · '+zoneConflicts.length+' district conflicts',action:'Monitoring layout'};if(!g.policies.relocation){g.planningReport.action='Enable relocation (Take Charge or Custom) to reorganise existing buildings';return false}if(bs.some(b=>b.upgrade)||buildings().some(b=>b.hp>0&&b.progress<1)){g.planningReport.action='Completing current construction before redevelopment';return false}if(!mayorBuilder()){g.planningReport.action='Redevelopment needs an available builder';return false}let w=mayorBuilder();let checkedLayouts=0;for(let b of [...new Set([...bridge,...farmConflicts,...zoneConflicts,...mixed.filter(b=>mayorDistrict(b.type)==='industrial'),...crowded])]){if(!['house','farm','melon','pen','treefarm','market','forge','sawmill','storage','warehouse','weaver','tailor','bakery','windmill'].includes(b.type)||(S.elapsed<(b.mayorMovedAt||-1000)+180||S.elapsed<(b.mayorPlanRetry||0))||b.fire||b.hp<90||(b.type==='house'&&residents(b).some(q=>q.sleepState||q.boatTrip)||b.type==='house'&&residents(b).length&&vacantHouses().length===0||workers().some(q=>q.workplaceId===b.id&&(q.carry||q.herd||q.insideMineId||q.boatTrip))))continue;let cost={wood:Math.ceil((specs[b.type].cost.wood||0)*.2)+2,stone:Math.ceil((specs[b.type].cost.stone||0)*.2)};if(!mayorCanSpend(cost)||S.r.wood<cost.wood+30||S.r.stone<cost.stone+20){g.planningReport.action='Relocation of '+specs[b.type].name+' awaiting timber and stone';continue}if(checkedLayouts++>=1)break;b.mayorPlanRetry=S.elapsed+120;let p=mayorLayout(b.type,townPosition(),b);if(!p||canBuild(b.type,p.x,p.z,b)){g.planningReport.action='District needs clear accessible land for '+specs[b.type].name;g.districtLandNeed={type:b.type,id:b.id,at:S.elapsed};continue}let plan=mayorAccessPlan(b.type,p);if(plan===null)continue;let total={...cost};for(let q of plan)for(let [k,v] of Object.entries(specs[q.type].cost))total[k]=(total[k]||0)+v;if(!mayorCanSpend(total)||S.r.wood<(total.wood||0)+30||S.r.stone<(total.stone||0)+20)continue;delete g.districtLandNeed;pay(total);for(let q of plan)S.buildings.push({id:S.seq++,type:q.type,x:q.x,z:q.z,realm:R(),progress:0,hp:100,fire:0,level:1,priority:3,mayorTag:b.id});if(plan.length)b.accessRoad=plan.map(q=>({...q}));for(let q of workers()){if(q.herd?.pen===b.id)cancelHerd(q);if(q.workplaceId===b.id){clearWorkerRoute(q);q.target=null;q.phase='seek';q.timer=0}if(q.homeId===b.id){clearWorkerRoute(q);delete q.sleepFallback}if(q.homeId===b.id&&q.sleepState){delete q.sleepState;delete q.sleepHome;clearWorkerRoute(q)}}for(let k of animalStates.keys())if(k.startsWith('pen:'+b.id+':'))animalStates.delete(k);Object.assign(b,{x:p.x,z:p.z,rotation:p.rotation,progress:0,relocating:true,mayorMovedAt:S.elapsed});navRevision++;markDevelopment();terrainDirty=objectsDirty=uiDirty=true;if(w)g.planningReport.action='Relocating '+specs[b.type].name+(farmConflicts.includes(b)?' to agricultural outskirts':'');mayorLog(g.planningReport.action+' to improve town layout');saveGame(true);return true}if(walls.length){let b=walls.find(b=>!mayorBridgeClear('wall',b)||sites.some(q=>entranceRoadTiles(q).some(p=>dist2(p,b)<1.2)));if(b&&bs.filter(q=>['wall','gate'].includes(q.type)&&q!==b).length>=8){S.buildings=S.buildings.filter(q=>q!==b);navRevision++;terrainDirty=objectsDirty=uiDirty=true;g.planningReport.action='Removed obstructive interior wall';mayorLog(g.planningReport.action);saveGame(true);return true}}return false}

let mayorLayoutCache=null,layoutMemoState=null,layoutMemo=new Map();
function mayorLayout(type,center=townPosition(),ignore=null){
 let district=governance().policies.zoning?mayorDistrict(type):null,master=district&&R()==='Overworld'?mayorMasterPlan():null,anchor=district?mayorDistrictAnchor(district,center,ignore):null;
 let style=governance().layoutStyle||'spacious',gap=ignore?Math.max(.65,style==='compact'?0:style==='balanced'?1:1.75):style==='compact'?0:style==='balanced'?1:1.75,size=specs[type].size,half=size/2,off=size%2===0?.5:0,bs=buildings().filter(b=>b!==ignore&&b.hp>0&&specs[b.type].size>=2),roads=S.roads.filter(r=>onrealm(r)&&['road','cobble','quartz','bridge','cobblebridge','quartzbridge'].includes(r.type)),key=[style,type,center.x,center.z,navRevision,district,ignore?.id,governance().policies.paths,master?.key].join('|');
 if(layoutMemoState!==S){layoutMemoState=S;layoutMemo.clear()}let cached=layoutMemo.get(key);if(cached&&S.elapsed-cached.at<30)return cached.site;
 let snap=v=>Math.round(v-off)+off,points=new Map(),add=(x,z)=>{x=snap(x);z=snap(z);if(inside(Math.round(x),Math.round(z))&&own(Math.round(x),Math.round(z)))points.set(x+','+z,{x,z})};
 let localRoads=roads.slice().sort((a,b)=>dist2(a,center)-dist2(b,center)).slice(0,180);
 for(let r of localRoads)for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])for(let setback of (style==='compact'?[.5,1.5,2.5]:style==='balanced'?[1.5,2.5]:[1.5,2.5,3.5]))add(r.x+dx*(half+setback),r.z+dz*(half+setback));
 for(let b of bs.filter(b=>b.type===type||type==='house'&&b.type==='house').sort((a,b)=>dist2(a,center)-dist2(b,center)).slice(0,30)){let q=half+specs[b.type].size/2+Math.ceil(gap);for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])add(b.x+dx*q,b.z+dz*q)}
 for(let r=type==='outpost'?16:5;r<=(type==='outpost'?64:34);r+=2)for(let i=0;i<16;i++)add(center.x+Math.sin(i*Math.PI/8)*r,center.z+Math.cos(i*Math.PI/8)*r);
 if(anchor)for(let r=0;r<=20;r+=2)for(let i=0;i<16;i++)add(anchor.x+Math.sin(i*Math.PI/8)*r,anchor.z+Math.cos(i*Math.PI/8)*r);let similar=bs.filter(b=>district?mayorDistrict(b.type)===district:b.type===type),candidates=[];
 for(let p of points.values()){
  if(district==='farming'&&['farm','melon','pen','treefarm','windmill'].includes(type)&&!mayorFarmSite(p,bs))continue;
  if(bs.some(b=>Math.abs(b.x-p.x)<half+specs[b.type].size/2+gap-.001&&Math.abs(b.z-p.z)<half+specs[b.type].size/2+gap-.001))continue;
  let cells=footprintCells(p.x,p.z,size),heights=cells.map(q=>ground(q.x,q.z));if(Math.max(...heights)-Math.min(...heights)>1)continue;
  let near=nearest(p,roads),peer=nearest(p,similar),roadDist=near?dist2(p,near):20,peerDist=peer?dist2(p,peer):20;
  let score=dist2(p,center)*.22+Math.max(0,roadDist-half-2)*2+Math.min(20,peerDist)*.22;if(anchor){score+=dist2(p,anchor)*1.7;for(let other of bs){let d=mayorDistrict(other.type);if(d&&d!==district&&dist2(p,other)<half+specs[other.type].size/2+4)score+=district==='residential'&&d==='industrial'||district==='industrial'&&d==='residential'?8:2}}
  if(master){let penalty=mayorZonePenalty(type,p,bs,master);score+=penalty*3;if(ignore&&mayorZoneConflict(ignore,bs,master)&&penalty>=mayorZonePenalty(type,ignore,bs,master)-6)continue}if(peer)score+=Math.min(Math.abs(p.x-peer.x),Math.abs(p.z-peer.z))*.6;
  candidates.push({p,score,peer});
 }
 candidates.sort((a,b)=>a.score-b.score);
 let site=null;
 for(let {p,peer} of candidates.slice(0,90)){
  if(!mayorBridgeClear(type,p)||canBuild(type,p.x,p.z,ignore,null,null)||ignore&&dist2(p,ignore)<specs[type].size+1)continue;
  let best=null;
  for(let rotation=0;rotation<4;rotation++){
   let b={...p,type,rotation},e=buildingEntrance(b,.8);
   if(!own(Math.round(e.x),Math.round(e.z))||!walkable(e.x,e.z)||doorPlacementError(b,ignore))continue;
   let road=nearest(e,roads),d=road?dist2(e,road):dist2(e,center);
   let facing=d+(peer&&rotation!==(peer.rotation||0)?.65:0);
   if(!best||facing<best.score)best={...p,rotation,score:facing};
  }
  if(best){let proposed={x:best.x,z:best.z,rotation:best.rotation};if(governance().policies.paths&&specs[type].size>=3&&specs[type].cat!=='Defence'&&specs[type].cat!=='Roads'&&mayorAccessPlan(type,proposed)===null)continue;site=proposed;break}
 }
 if(layoutMemo.size>=64)layoutMemo.clear();layoutMemo.set(key,{site,at:S.elapsed});mayorLayoutCache={state:S,key,site};return site;
}


function mayorLayoutControls(g){let style=g.layoutStyle||'spacious';return '<div class="upgrade-box"><b>Town planning style</b><p class="muted">Choose the spacing for new buildings planned by the town. Existing buildings may be reorganised if relocation is enabled.</p><div class="settings-tabs">'+[['compact','Compact'],['balanced','Balanced'],['spacious','Spacious']].map(([k,label])=>'<button class="'+(style===k?'gold':'')+'" onclick="setMayorLayout(\''+k+'\')">'+label+'</button>').join('')+'</div><p class="muted">'+({compact:'Side-by-side buildings where practical, with clear entrances.',balanced:'About one block between buildings.',spacious:'About two blocks between buildings for future paths and expansion.'})[style]+'</p></div>'}
window.setMayorLayout=k=>{if(!['compact','balanced','spacious'].includes(k)||!electedMayor())return;governance().layoutStyle=k;mayorLayoutCache=null;saveGame(true);window.openGovernance()};


function rebuildCost(b){return Object.fromEntries(Object.entries(baseConstructionCost(b.type)).map(([k,v])=>[k,Math.ceil(v*(1+.5*(levelOf(b)-1)))]))}
function queueRebuild(b,builder){if(!b||b.hp>0||!mayBuildForMayor(builder)||b.type==='civic'||!can(rebuildCost(b))||canBuild(b.type,b.x,b.z,b,null,b.rotation||0))return false;let paidCost=rebuildCost(b);pay(paidCost);b.paidCost=paidCost;delete b.completedUpgradeCost;b.previousIncident=b.destroyedBy||b.lastIncident;b.hp=100;b.progress=0;b.fire=0;b.priority=2;delete b.upgrade;delete b.destroyedBy;delete b.lastIncident;delete b.fireOrigin;navRevision++;terrainDirty=objectsDirty=uiDirty=true;saveGame(true);return true}
window.rebuildRuins=id=>{let b=buildings().find(b=>b.id===id),w=mayorBuilder();if(!queueRebuild(b,w))return toast('Rebuilding requires materials, clear footprint and an available builder');log('Rebuilding '+specs[b.type].name);renderUI()};
function mayorRecovery(g){let w=mayorBuilder(),ruins=buildings().filter(b=>b.hp<=0&&b.type!=='civic').sort((a,b)=>Number(['house','barracks','tower','market','farm'].includes(b.type))-Number(['house','barracks','tower','market','farm'].includes(a.type)));if(w){let b=ruins.find(b=>can(rebuildCost(b))&&!canBuild(b.type,b.x,b.z,b));if(b&&mayorCanSpend(rebuildCost(b))&&queueRebuild(b,w)){mayorLog('Rebuilding destroyed '+specs[b.type].name+' at its original location');return true}let damaged=buildings().filter(b=>complete(b)&&b.hp<85&&!b.fire).sort((a,b)=>a.hp-b.hp)[0];if(damaged&&S.r.wood>=1&&S.r.stone>=1&&!workers().some(q=>q.role==='Builder'&&q.buildSite===damaged.id)){damaged.priority=Math.max(2,damaged.priority||0);if(w.buildSite!==damaged.id){clearBuildJob(w);w.buildSite=damaged.id}mayorLog('Sent '+w.name+' to repair '+specs[damaged.type].name);return true}}if(ruins.length)g.recoveryStatus=w?'Waiting for rebuilding materials or clear footprint':'Waiting for a builder to rebuild ruins';else g.recoveryStatus='';return false}
function defenceEnemy(w,threats){let allies=workers().filter(q=>q!==w&&['Guard','Archer'].includes(q.role)&&q.hp>0);return threats.slice().sort((a,b)=>{let score=e=>dist2(w,e)+(allies.filter(q=>q.defenceTarget===e.id).length*3)-(e.attackingBuilding&&S.elapsed-(e.attackAt||0)<5?10:0);return score(a)-score(b)})[0]}
function defenceApproach(w,e,range,dt){let d=w.defenceApproach;if(!d||d.id!==e.id||dist2(d.origin,e)>1.5||d.rev!==navRevision){let r=range>2?Math.min(4.5,range-.5):1.15,points=[];for(let i=0;i<16;i++){let angle=i*Math.PI/8,p={x:e.x+Math.sin(angle)*r,z:e.z+Math.cos(angle)*r};if(walkable(p.x,p.z))points.push(p)}points.sort((a,b)=>dist2(w,a)-dist2(w,b));d=w.defenceApproach={id:e.id,origin:{x:e.x,z:e.z},rev:navRevision,points,index:0,since:S.elapsed};clearWorkerRoute(w)}let p=d.points[d.index];if(!p){w.waitReason='Defence access blocked · retrying';debugLog('defence',w.waitReason,{worker:w.id,enemy:e.id},'defence-blocked-'+w.id,5);if(S.elapsed-d.since>3)delete w.defenceApproach;return}if(w.route===null&&w.routeKey&&S.elapsed>=(w.routeRetry||0)||S.elapsed-d.since>8){d.index++;d.since=S.elapsed;clearWorkerRoute(w);return}walk(w,p,dt*1.35)}
function guardPatrolSafe(p){return !wet(p.x,p.z)&&walkable(p.x,p.z)&&!buildings().some(b=>b.hp>0&&['fishdock','harbor'].includes(b.type)&&Math.hypot(b.x-p.x,b.z-p.z)<specs[b.type].size/2+3.5)&&[[1,0],[-1,0],[0,1],[0,-1]].filter(([x,z])=>segmentClear(p.x,p.z,p.x+x*.85,p.z+z*.85)).length>=2}function guardPost(w){return w.role==='Guard'?(assignedWorkplace(w)||nearest(w,buildings().filter(b=>b.type==='barracks'&&complete(b)))):null}
function guardPatrolRadius(b){return b?12+4*(levelOf(b)-1):16}
let defencePatrolCache=new Map(),defencePatrolState=null,defencePatrolRev=null;
function defaultDefencePatrol(w){
 const post=guardPost(w),center=post||townPosition(),radius=guardPatrolRadius(post);
 const key=R()+'|'+(post?.id??'town')+'|'+center.x+','+center.z+'|'+radius;
 if(defencePatrolState!==S||defencePatrolRev!==navRevision){defencePatrolCache.clear();defencePatrolState=S;defencePatrolRev=navRevision}
 if(defencePatrolCache.has(key))return defencePatrolCache.get(key).slice();
 const allowed=p=>own(p.x,p.z)&&dist2(p,center)<=radius&&guardPatrolSafe(p);
 const roads=mayorRoads(),connected=mayorConnectedRoads(roads);
 const streets=roads.filter(r=>r.type!=='bridge'&&connected.has(r.x+','+r.z)&&allowed(r));
 const points=[],separated=p=>points.every(q=>dist2(p,q)>=2.5);
 // Prefer a nearby street per sector; don't let one street collapse the whole circuit.
 for(let i=0;i<8;i++){
  const angle=i*Math.PI/4,outer=radius*.72;
  const offset=(d,a=angle)=>({x:center.x+Math.sin(a)*d,z:center.z+Math.cos(a)*d});
  const goal=offset(outer),street=nearest(goal,streets.filter(p=>separated(p)&&dist2(p,goal)<=radius*.24));
  if(street){points.push(street);continue}
  let point=null;
  for(const distance of [outer,radius*.56,radius*.42]){
   for(const turn of [0,-Math.PI/12,Math.PI/12]){
    const p=offset(distance,angle+turn);
    if(separated(p)&&allowed(p)){point=p;break}
   }
   if(point)break
  }
  if(point)points.push(point)
 }
 defencePatrolCache.set(key,points);return points.slice()
}


function debugLog(category,message,data=null,key=null,interval=0){try{if(!S)return;let logs=S.diagnosticLog??=[];if(key){let recent=logs.slice(-40).findLast(e=>e.key===key);if(recent&&recent.message===message&&S.elapsed-recent.elapsed<interval)return}logs.push({day:S.day,time:S.time,elapsed:Math.round(S.elapsed*100)/100,realm:S.realm,category,message:String(message),...(data?{data}:{}),...(key?{key}:{})});if(logs.length>300)logs.splice(0,logs.length-300)}catch(_){}}
window.openDebugLogs=(filter='all')=>{let logs=(S.diagnosticLog||[]).filter(e=>filter==='all'||e.category===filter),cats=['all','worker','quest','mayor','construction','defence','combat','damage','navigation','error','game'];modal('<div class="eyebrow">Support diagnostics</div><h1>Game logs</h1><p>Last '+(S.diagnosticLog||[]).length+' recorded events (maximum 300). Recent events are saved with your world.</p><select onchange="openDebugLogs(this.value)">'+cats.map(c=>'<option value="'+c+'" '+(c===filter?'selected':'')+'>'+(c==='mayor'?'Delegation':c)+'</option>').join('')+'</select><button onclick="exportDebugLogs()">Download diagnostic report</button> <button onclick="copyDebugLogs()">Copy report</button> <button onclick="clearDebugLogs()">Clear logs</button><div style="max-height:45vh;overflow:auto">'+logs.slice(-100).reverse().map(e=>'<div class="upgrade-box"><b>'+escapeText(e.category==='mayor'?'Delegation':e.category)+' · '+incidentTime(e)+'</b><p>'+escapeText(e.message)+'</p>'+(e.data?'<small style="overflow-wrap:anywhere">'+escapeText(JSON.stringify(e.data))+'</small>':'')+'</div>').join('')+'</div><button onclick="openDiagnostics()">‹ Diagnostics</button> <button onclick="closeModal()">Close</button>')};
function diagnosticReport(){return {format:'blockshire-diagnostics-v1',exportedAt:new Date().toISOString(),state:window.blockshireDiagnostics(),governance:governance(),progression:S.progression,hostileSchedule:S.hostileSchedule,logs:S.diagnosticLog||[]}}
window.clearDebugLogs=()=>{if(!confirm('Clear diagnostic history and reset navigation statistics? Your village and save will not be reset.'))return;S.diagnosticLog=[];for(let k of Object.keys(routeMetrics))if(typeof routeMetrics[k]==='number')routeMetrics[k]=0;saveGame(true);window.openDebugLogs();toast('Diagnostic logs cleared')};
window.exportDebugLogs=()=>{let blob=new Blob([JSON.stringify(diagnosticReport(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='blockshire-diagnostics-day-'+S.day+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
window.copyDebugLogs=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(diagnosticReport(),null,2));toast('Diagnostic report copied')}catch(e){toast('Clipboard unavailable; download the report instead')}};
window.addEventListener('error',e=>debugLog('error',e.message,{file:e.filename,line:e.lineno,column:e.colno}));window.addEventListener('unhandledrejection',e=>debugLog('error','Unhandled promise rejection',{message:String(e.reason?.message||e.reason)}));


function storedResource(k){return !['gold','emerald','research','animals'].includes(k)}
function storageBuildingCapacity(b){let lv=Math.max(1,Math.min(3,levelOf(b)));if(b.type==='storage')return [750,1800,3600][lv-1];if(b.type==='warehouse')return [2000,5000,10000][lv-1];return ({civic:300,hall:300,lumber:150,outpost:250}[b.type]||0)*lv}
function storageCapacity(exclude=null){let bs=S.buildings.filter(b=>b!==exclude&&(complete(b)||(b.hp>0&&b.relocating===true&&storageBuildingCapacity(b)>0))),core=bs.some(b=>b.type==='civic'||b.type==='hall');return (core?0:150)+bs.reduce((n,b)=>n+storageBuildingCapacity(b),0)}
function constructionRefund(b){return Object.fromEntries(Object.entries(b.paidCost||baseConstructionCost(b.type)).map(([k,v])=>[k,Math.floor(v*(1-b.progress))]).filter(([,n])=>n>0))}
function removeBuildingImmediately(b){S.buildings=S.buildings.filter(x=>x!==b);navRevision++;selected=null;objectsDirty=true;renderUI();toast('Structure cleared.')}
function cancelConstructionImmediately(b,refund){for(let [k,v] of Object.entries(refund))add(k,v);S.buildings=S.buildings.filter(x=>x!==b);navRevision++;terrainDirty=objectsDirty=true;selected=null;saveGame(true);renderUI()}
const STORAGE_LOSS_FIRST=['wood','stone','grain','wool','ore','planks','flour','cloth','quartz','clothing','bread','arrows','gear','redstone','iron','food','gems','diamonds'];
const STORAGE_ITEM_NAME={wood:'Wood',stone:'Stone',grain:'Wheat',wool:'Wool',ore:'Ore',planks:'Planks',flour:'Flour',cloth:'Cloth',quartz:'Quartz',clothing:'Clothing',bread:'Bread',arrows:'Arrows',gear:'Armour',redstone:'Redstone',iron:'Iron',food:'Food',gems:'Gems',diamonds:'Diamonds',gold:'Gold'};
// Historic buildings with no reliable payment record (including seeded/demo
// structures) earn no estimate. Moved structures retain the original record.
const SALVAGE_MATERIALS=['wood','stone','planks','ore','iron','cloth','wool','redstone','quartz','gems','diamonds'];
function demolitionSalvage(b){
 if(!complete(b))return {};
 const paid=[b.paidCost,b.completedUpgradeCost],gross={};
 for(const k of SALVAGE_MATERIALS){
  const total=paid.reduce((n,record)=>{
   const v=record?.[k];return n+(Number.isSafeInteger(v)&&v>0?v:0)
  },0);
  if(Number.isSafeInteger(total)&&total>=10)gross[k]=Math.floor(total/10);
 }
 return gross
}
function storageRemovalPlan(b,cancelled){
 const before=storageCapacity(),after=storageCapacity(b),refund=cancelled?constructionRefund(b):{},spent={};
 if(cancelled)for(const [k,n] of Object.entries(b.paidCost||baseConstructionCost(b.type)))if(n>(refund[k]||0))spent[k]=n-(refund[k]||0);
 const loss={};
 if(after<before)for(const k of Object.keys(S.r).filter(storedResource)){
  const n=Math.max(0,Math.floor(S.r[k]||0));
  const reduction=Math.min(n,storageMaterialCap(k,before))-Math.min(n,storageMaterialCap(k,after));
  if(reduction>0)loss[k]=reduction;
 }
 const gross=cancelled?{}:demolitionSalvage(b),salvage={},unreturned={};
 for(const [k,n] of Object.entries(gross)){
  const fit=Math.min(n,Math.max(0,storageMaterialCap(k,after)-(S.r[k]||0)+(loss[k]||0)));
  if(fit)salvage[k]=fit;if(n>fit)unreturned[k]=n-fit;
 }
 return {before,after,refund,spent,loss,salvage,unreturned,
  missingPayment:!cancelled&&complete(b)&&!b.paidCost&&!b.completedUpgradeCost}
}
function storagePlanItems(items){return '<ul>'+Object.entries(items).map(([k,n])=>'<li>'+escapeText(STORAGE_ITEM_NAME[k]||k)+' × '+n.toLocaleString()+'</li>').join('')+'</ul>'}
let pendingStorageRemoval=null;
function openStorageRemoval(b,cancelled,changed=false){
 const plan=storageRemovalPlan(b,cancelled),has=items=>Object.keys(items).length>0;
 pendingStorageRemoval={state:S,building:b,cancelled,snapshot:JSON.stringify(plan)};
 modal('<div class="eyebrow">'+(storageBuildingCapacity(b)>0?'Storage':'Construction')+'</div><h1>'+ (cancelled?'Cancel construction?':'Demolish '+escapeText(specs[b.type].name)+'?')+'</h1>'+
  (changed?'<p class="bad">The numbers changed. Check them again before confirming.</p>':'')+
  (plan.after!==plan.before?'<p>Material storage allowances will shrink.</p>':'<p>Storage capacity won’t change.</p>')+
  (has(plan.loss)?'<p class="bad"><strong>These stored supplies will be lost:</strong></p>'+storagePlanItems(plan.loss):'<p>No stored supplies will be lost.</p>')+
  (cancelled?'':'<p>Demolition recovers 10% of recorded construction materials, rounded down per material.</p>'+
   (plan.missingPayment?'<p>No recorded construction cost; nothing can be recovered.</p>':
    has(plan.salvage)?'<p><strong>Materials you’ll recover:</strong></p>'+storagePlanItems(plan.salvage):
    has(plan.unreturned)?'<p>No recovered materials fit in storage.</p>':'<p>No whole units to recover.</p>')+
   (has(plan.unreturned)?'<p class="bad"><strong>Salvage that won’t fit:</strong></p>'+storagePlanItems(plan.unreturned):''))+
  (has(plan.refund)?'<p><strong>Unused materials returned:</strong></p>'+storagePlanItems(plan.refund):'')+
  (has(plan.spent)?'<p><strong>Materials already used (not refunded):</strong></p>'+storagePlanItems(plan.spent):'')+
  '<div class="window-actions"><button id="storageRemovalCancel" onclick="closeModal()">Cancel</button><button class="gold" onclick="confirmStorageRemoval()">Confirm</button></div>',{kind:'storage-removal',focus:'#storageRemovalCancel'});
}
window.confirmStorageRemoval=()=>{
 const p=pendingStorageRemoval;
 if(!p||!$('modal').classList.contains('show')||$('dialog').dataset.window!=='storage-removal'||p.state!==S)return;
 const b=p.building;
 if(!S.buildings.includes(b)||p.cancelled&&(b.hp<=0||b.progress>=1||b.relocating)){pendingStorageRemoval=null;closeModal();return toast('Construction state changed.')}
 const plan=storageRemovalPlan(b,p.cancelled);
 if(JSON.stringify(plan)!==p.snapshot)return openStorageRemoval(b,p.cancelled,true);
 pendingStorageRemoval=null;closeModal();
 for(const [k,n] of Object.entries(plan.loss))S.r[k]-=n;
 if(p.cancelled)cancelConstructionImmediately(b,plan.refund);else{for(const [k,n] of Object.entries(plan.salvage))S.r[k]=(S.r[k]||0)+n;removeBuildingImmediately(b);saveGame(true)}
};
function storageUnits(c){return Object.entries(c||{}).reduce((n,[k,v])=>n+(storedResource(k)?Math.max(0,Number(v)||0):0),0)}
function storageUsed(){return storageUnits(S.r)}
// Storage infrastructure grants independent room for each material; currencies and livestock use no material slots.
const STORAGE_SHARES={wood:.72,stone:.60,food:.66,ore:.30,grain:.32,planks:.30,flour:.24,bread:.22,
 iron:.28,redstone:.18,quartz:.22,wool:.22,cloth:.20,clothing:.16,gear:.22,arrows:.44,gems:.14,diamonds:.14};
const STORAGE_TRACKED=['wood','stone','food','ore',...Object.keys(STORAGE_SHARES).filter(k=>!['wood','stone','food','ore'].includes(k))];
const STORAGE_GATHER_OUTPUTS={Woodcutter:['wood'],Forager:['food'],Farmer:['food'],Fisher:['food'],Herder:['food','wool','grain'],Miner:['stone','ore','redstone','quartz','gems','diamonds'],Hauler:STORAGE_TRACKED,Carrier:STORAGE_TRACKED};
function storageAutoCap(k,base=storageCapacity()){return storedResource(k)?Math.floor(base*(STORAGE_SHARES[k]||.18)):Infinity}
function storageCustomCap(k){let n=S.storageMaterialLimits?.[k];return storedResource(k)&&Number.isSafeInteger(n)&&n>=0?n:undefined}
function storageMaterialCap(k,base=storageCapacity()){return Math.min(storageAutoCap(k,base),storageCustomCap(k)??Infinity)}
function storageMaterialFree(k,stock=S.r,base=storageCapacity()){return Math.max(0,storageMaterialCap(k,base)-(Number(stock[k])||0))}
function storageIntakeFree(k){return storageMaterialFree(k)}
function storageFits(gains,spend={},base=storageCapacity()){return Object.entries(gains||{}).every(([k,n])=>!storedResource(k)||n<=Math.max(0,storageMaterialCap(k,base)-(S.r[k]||0)+(spend[k]||0)))}
function storagePressure(){let base=storageCapacity();return Math.max(0,...Object.keys(S.r).filter(storedResource).map(k=>(S.r[k]||0)/Math.max(1,storageAutoCap(k,base))))}
function storageFree(k){const base=storageCapacity();return k?storageMaterialFree(k,S.r,base):Math.max(...STORAGE_TRACKED.map(k=>storageMaterialFree(k,S.r,base)))}
function storageGatherSpace(w,role=w.role){const outputs=role==='Miner'?(w.realm==='Nether'?['quartz','ore']:w.realm==='End'?['gems','ore']:['stone','ore','redstone']):STORAGE_GATHER_OUTPUTS[role];if(!outputs)return true;const base=storageCapacity();return outputs.some(k=>storageMaterialFree(k,S.r,base)>=1)}
function storageName(k){return STORAGE_ITEM_NAME[k]||k}
function storageQuantity(k){return Math.floor(S.r[k]||0).toLocaleString()+' / '+storageMaterialCap(k).toLocaleString()}
window.openStorageMaterialLimits=()=>{
 const rows=STORAGE_TRACKED.map(k=>{
  const auto=storageAutoCap(k),custom=storageCustomCap(k),cap=storageMaterialCap(k),stock=S.r[k]||0,pending=S.storageOverflow?.[k]||0;
  return '<div class="storage-cap-row"><div><label for="storage-limit-'+k+'">'+storageName(k)+'</label><span>'+storageQuantity(k)+'</span><small>Auto '+auto.toLocaleString()+(stock>cap?' · Extra stock kept':'')+(pending?' · '+pending.toLocaleString()+' waiting':'')+'</small></div><input id="storage-limit-'+k+'" data-material="'+k+'" type="number" inputmode="numeric" min="0" max="999999" step="1" value="'+(custom??'')+'" placeholder="Auto"></div>';
 }).join('');
 const growth=Object.keys(STORAGE_SHARES).slice(0,3).map(k=>storageName(k)+' +'+Math.floor(STORAGE_SHARES[k]*750)).join(' · ');
 modal('<div class="eyebrow">Town storage</div><h1>Material limits</h1><p>Each material has its own space. Full food storage never blocks wood or stone. Completed storage buildings and upgrades add capacity.</p><p class="muted">New Storage building: '+growth+' at Auto. Leave a maximum blank to use Auto, or enter a lower maximum. Existing stock is kept when a limit drops.</p><div class="storage-cap-list">'+rows+'</div><div class="window-actions"><button type="button" onclick="closeModal()">Cancel</button><button type="button" class="gold" onclick="saveStorageMaterialLimits()">Save limits</button></div>',{kind:'storage-limits'});
};
window.saveStorageMaterialLimits=()=>{
 if(!$('modal').classList.contains('show')||$('dialog').dataset.window!=='storage-limits')return;
 const out={};
 for(const input of $('dialog').querySelectorAll('input[data-material]')){
  if(!input.validity.valid){input.reportValidity();return}
  if(input.value==='')continue;
  const n=Number(input.value),k=input.dataset.material;
  if(!STORAGE_TRACKED.includes(k)||!Number.isSafeInteger(n)||n<0||n>999999){input.reportValidity();return}
  out[k]=n;
 }
 S.storageMaterialLimits=out;flushStorageOverflow();saveGame(true);closeModal();window.openTownStorage();toast('Material limits saved.');
};
function storageCanExchange(a,n,b,m){return storageFits({[b]:m},{[a]:n})}
function storeResource(k,v){let n=storedResource(k)&&v>0?Math.min(v,storageIntakeFree(k)):v;S.r[k]=(S.r[k]||0)+n;if(n>0&&storedResource(k))noteStorageQuestFull();if(n<v){S.storageOverflow??={};S.storageOverflow[k]=(S.storageOverflow[k]||0)+v-n;debugLog('game',storageName(k)+' storage limit · supplies waiting',{resource:k,amount:v-n},'storage-full-'+k,10)}return n}
function flushStorageOverflow(){for(let [k,v] of Object.entries(S.storageOverflow||{})){let n=Math.min(v,storageIntakeFree(k));if(n<=0)continue;S.r[k]=(S.r[k]||0)+n;S.storageOverflow[k]-=n;if(S.storageOverflow[k]<=0)delete S.storageOverflow[k]}}
// Small, bounded reserve only for the real supplies already carried to a
// drop-off. New jobs, trade purchases, rewards and optional bonuses never use it.
function carriedDeliveryReserve(cap){return Math.min(40,Math.ceil(Math.max(0,cap)*.10))}
function normalDeliveryRoom(k){return typeof storageIntakeFree==='function'?storageIntakeFree(k):storageFree()}
function carriedDeliveryRoom(k){
 if(typeof storageAutoCap==='function'){
  if(typeof storageCustomCap==='function'&&storageCustomCap(k)!=null)return normalDeliveryRoom(k);
  const cap=storageAutoCap(k);
  return Math.max(0,cap+carriedDeliveryReserve(cap)-(S.r[k]||0))
 }
 const cap=storageCapacity();
 return Math.max(0,cap+carriedDeliveryReserve(cap)-storageUsed())
}
function depositCargo(w,depot,receipt=null){
 const original=w.carry||{},remaining={},gains={},bonus={};
 for(const [k,v] of Object.entries(original)){
  const n=storedResource(k)?Math.min(v,carriedDeliveryRoom(k)):v;
  if(n>0){
   S.r[k]=(S.r[k]||0)+n;gains[k]=n;recordDeepMineDelivery(w,k,n);recordPracticeFishing(w,k,n);
   const extra=(depot?.type==='storage'&&['wood','stone','food','ore'].includes(k)||depot?.type==='lumber'&&k==='wood')?levelOf(depot)-1:0;
   if(extra>0)bonus[k]=extra;
   if(k==='food'&&w.role==='Farmer'&&chapterIndex()>=1)bonus.grain=Math.max(1,Math.floor(n/2));
  }
  if(v>n)remaining[k]=v-n;
 }
 for(const [k,v] of Object.entries(bonus))S.r[k]=(S.r[k]||0)+Math.min(v,normalDeliveryRoom(k));
 noteStorageQuestFull();
 if(receipt)Object.assign(receipt,{gains,discarded:{}});
 if(Object.keys(remaining).length){
  markCarriedSource(remaining,carriedSource.get(original));w.carry=remaining;
  const capped=typeof storageCustomCap==='function'&&Object.keys(remaining).some(k=>storageCustomCap(k)!=null);
  w.waitReason=capped?'Material limit reached · waiting with supplies':'Storage full · waiting with supplies';
  if(Object.keys(gains).length)uiDirty=true;
  return false
 }
 delete w.deepMineCargo;return true
}
function smithGearNeeded(){return (S.r.gear||0)+(S.storageOverflow?.gear||0)<Math.max(4,S.workers.filter(w=>['Guard','Archer'].includes(w.primaryRole||w.role)).length*2)}
function smithArrowsNeeded(){return (S.r.arrows||0)+(S.storageOverflow?.arrows||0)<Math.max(24,S.workers.filter(w=>(w.primaryRole||w.role)==='Archer').length*48)}
function smithNeedsProduction(){return (storageIntakeFree('gear')>0&&smithGearNeeded())||(storageIntakeFree('arrows')>0&&smithArrowsNeeded())}
function storagePause(w,dt){
 if(['Woodcutter','Forager','Farmer'].includes(w.role)&&!storageGatherSpace(w)&&!w.manualOrder&&!w.clearOrder&&!w.carry){
  if(w.insideMineId||w.mineEntry)leaveMine(w);
  const reason='Material limit reached · waiting for storage';
  if(w.waitReason!==reason){clearWorkerRoute(w);w.target=null;w.timer=0;w.phase='seek';uiDirty=true}
  w.waitReason=reason;return true
 }
 return false
}
function storageSummary(){
 let pending=storageUnits(S.storageOverflow);
 const rows=STORAGE_TRACKED.filter(k=>['wood','stone','food','ore'].includes(k)||(S.r[k]||0)>0||storageCustomCap(k)!==undefined||S.storageOverflow?.[k]).map(k=>{
  const n=S.r[k]||0,cap=storageMaterialCap(k);
  return '<div class="row line"><span>'+escapeText(storageName(k))+'</span><b class="'+(n>=cap?'bad':'')+'">'+storageQuantity(k)+'</b></div>'
 }).join('');
 return '<div class="upgrade-box"><b>Material storage</b><p class="muted">Each material has its own space.'+(pending?' '+pending.toLocaleString()+' supplies are waiting for room.':'')+'</p>'+rows+
 '<button class="gold" onclick="openStorageMaterialLimits()">Set material limits</button>'+(storageQuestPending()?storageQuestButton('inventory'):'')+'</div>'
}
const AUTO_TRADER_VISIT_CAP=3;
const MARKET_SELLER_GOODS=new Set(['wood','stone','food','grain']);
function wheatReserve(){
 const people=S.workers.filter(w=>w.hp>0).length;
 const mills=S.buildings.filter(b=>b.realm==='Overworld'&&complete(b)&&['windmill','bakery'].includes(b.type)).length;
 return Math.max(24,people*5)+mills*9;
}
function hasWheatSurplus(quantity){return Number.isFinite(quantity)&&(S.r.grain||0)-quantity>=wheatReserve()}
function autoSaleCount(visit=S.trader){return Number.isInteger(visit?.autoSaleCount)?Math.max(0,visit.autoSaleCount):0}
function storageSaleQuote(seller=false){
 if(!traderHere()||autoSaleCount()>=AUTO_TRADER_VISIT_CAP)return;
 const g=governance(),population=S.workers.filter(w=>w.hp>0).length,
  reserve={wood:Math.max(40,population*5),stone:Math.max(30,population*4),food:Math.max(30,population*8),grain:wheatReserve(),ore:20,gear:Math.max(4,population),arrows:Math.max(48,S.workers.filter(w=>w.role==='Archer').length*48)};
 for(const [k,v] of Object.entries(g.missionPlan?.cost||{}))reserve[k]=(reserve[k]||20)+v;
 return traderQuotes().filter(q=>q[0].toLowerCase().startsWith('sell')&&storedResource(q[1])&&q[3]==='gold'&&!traderSaleBlock(q[1],q[2],q[4])&&(!seller||MARKET_SELLER_GOODS.has(q[1]))&&
  (S.r[q[1]]||0)-q[2]>=(reserve[q[1]]||20)).sort((a,b)=>((S.r[b[1]]||0)-(reserve[b[1]]||20))-((S.r[a[1]]||0)-(reserve[a[1]]||20)))[0];
}
function endStorageSale(w,reason){
 if(w.storageSale){delete w.storageSale;clearWorkerRoute(w)}
 if(reason)w.waitReason=reason;
}
function storageTradeWorker(w,dt){
 const seller=w.role==='Market Seller',t=S.trader,active=w.storageSale;
 if(!seller&&!active)return false;
 if(w.carry||w.clearOrder||w.manualOrder||w.boatTrip||w.ferryOrder||w.herd||isChild(w)){
  endStorageSale(w);return false;
 }
 if(!seller&&(active.owner==='seller'||!governance().policies.storage||!electedMayor()||storagePressure()<.72||!['Idle','Woodcutter','Miner','Farmer','Forager','Fisher'].includes(w.role))){
  endStorageSale(w);return false;
 }
 if(seller&&!jobBuildings('Market Seller',w.realm).some(complete)){
  endStorageSale(w,'Waiting for a completed Market');return true;
 }
 if(!traderHere()){
  endStorageSale(w,seller?'Waiting for a visiting trader':null);return seller;
 }
 if(seller&&w.lastMarketSale?.visit===t.id){
  const r=w.lastMarketSale;
  endStorageSale(w,MARKET_SELLER_GOODS.has(r.good)&&Number.isInteger(r.qty)&&Number.isInteger(r.gold)?'Sold '+r.qty+' '+saleGoodLabel(r.good)+' for '+r.gold+' gold · this visit':'Sale completed this visit');
  return true;
 }
 if(autoSaleCount(t)>=AUTO_TRADER_VISIT_CAP){
  endStorageSale(w,seller?'Waiting · automatic sales limit reached this visit':null);return seller;
 }
 const q=storageSaleQuote(seller);
 if(!q){endStorageSale(w,seller?'Waiting · no surplus above village reserves':null);return seller}
 if(seller&&S.elapsed<(w.storageSaleRetry||0)){
  w.waitReason='Waiting for a clear path to the trader';return true;
 }
 if(!w.storageSale||w.storageSale.visit!=null&&w.storageSale.visit!==t.id){
  endStorageSale(w);w.storageSale={owner:seller?'seller':'mayor',visit:t.id,started:S.elapsed};
 }
 w.storageSale.started??=S.elapsed;
 if(S.elapsed-w.storageSale.started>90){
  endStorageSale(w,seller?'Waiting for a clear path to the trader':null);
  w.storageSaleRetry=S.elapsed+60;return seller;
 }
 let p=w.storageSale.goal;
 if(!p||dist2(p,t)>3||w.route===null&&w.routeKey&&S.elapsed>(w.routeRetry||0)){
  p=nearest(w,[[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>({x:t.x+x,z:t.z+z})).filter(p=>walkable(p.x,p.z)));
  w.storageSale.goal=p;clearWorkerRoute(w);
 }
 w.waitReason='Selling surplus supplies to trader';
 if(dist2(w,t)>2.2){if(p)walk(w,p,dt);return true}
 if(S.elapsed<(w.storageSale.next||0))return true;
 // Quotes and visit limits are checked at the point of hand-off, never on assignment.
 // Both automation sources use this single synchronous accounting path.
 if(!settleTraderSale(q[1],q[2],q[4]))return seller;t.autoSaleCount=autoSaleCount(t)+1;
 if(seller){
  w.lastMarketSale={visit:t.id,good:q[1],qty:q[2],gold:q[4]};
  endStorageSale(w,'Sold '+q[2]+' '+saleGoodLabel(q[1])+' for '+q[4]+' gold · this visit');
  log(w.name+' sold '+q[2]+' '+saleGoodLabel(q[1])+' for '+q[4]+' gold');
 }else{
  w.storageSale.next=S.elapsed+2;mayorLog(w.name+' sold '+q[2]+' '+q[1]+' for '+q[4]+' '+q[3]+' to free storage');
 }
 saveGame(true);return true
}

function mayorStorageUpgrades(){return buildings().filter(b=>['storage','warehouse'].includes(b.type)&&complete(b)&&levelOf(b)<3&&upgradeRequirements(b).every(r=>r.ok))}
function mayorStorageTick(g){if(storagePressure()<.85){g.storageStatus='Capacity sufficient';return false;}if(traderHere()&&storageSaleQuote()&&!workers().some(w=>w.storageSale)){let p=localAdults(),safe=w=>!w.carry&&!w.clearOrder&&!w.manualOrder&&!w.sleepState&&!w.insideMineId&&!w.boatTrip&&!w.ferryOrder&&S.elapsed>=(w.storageSaleRetry||0),w=p.find(w=>w.role==='Idle'&&safe(w))||p.find(w=>safe(w)&&['Woodcutter','Miner','Farmer','Forager','Fisher'].includes(w.role)&&p.filter(q=>q.role===w.role).length>1);if(w){w.storageSale={};clearWorkerRoute(w);mayorLog('Sent '+w.name+' to sell surplus resources');return true}}if(workers().some(w=>w.storageSale))return false;if(S.elapsed<(g.nextStorageReview||0))return false;g.nextStorageReview=S.elapsed+20;for(let w of workers().filter(w=>w.clearOrder?.byMayor&&!w.carry))finishVillageClear(w,true);if(buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)))return false;let w=mayorBuilder();if(!w)return false;let upgrades=mayorStorageUpgrades();if(upgrades.length){let gain=b=>storageBuildingCapacity({...b,level:levelOf(b)+1})-storageBuildingCapacity(b),score=b=>gain(b)/Math.max(1,Object.values(upgradeCost(b)).reduce((n,v)=>n+v,0));let b=upgrades.filter(b=>!b.upgrade&&b.hp>=70&&!b.fire&&mayorCanSpend(upgradeCost(b))).sort((a,b)=>score(b)-score(a)||a.id-b.id)[0];if(b){pay(upgradeCost(b));b.upgrade={progress:0,to:levelOf(b)+1};objectsDirty=uiDirty=true;g.storageStatus='Upgrading '+specs[b.type].name+' to level '+b.upgrade.to+' (+'+gain(b)+' capacity)';mayorLog(g.storageStatus);return true}g.storageStatus='Saving materials or awaiting repairs for existing storage upgrades';return false}let type=!techLocked('warehouse')&&!buildLimit('warehouse')?'warehouse':'storage';if(techLocked(type)||buildLimit(type)||!mayorCanSpend(specs[type].cost)){g.storageStatus='Saving materials for '+specs[type].name;return false}let p=mayorLayout(type);let queued=!!(p&&mayorQueue(type,p,w,null,'storage'));g.storageStatus=queued?'Adding '+specs[type].name+' after existing storage upgrades':'Waiting for suitable storage site';return queued}


function primaryGuard(w){return (w.primaryRole||jobRole(w))==='Guard'}
function guardBackupConflict(w){return primaryGuard(w)||w.backupRole==='Guard'}
function migrateGuardBackup(w){if(!w||!guardBackupConflict(w))return;const previous=w.backupRole,primary=w.primaryRole||jobRole(w);delete w.backupRole;if(!w.backupActive)return;delete w.backupActive;delete w.backupNext;delete w.backupCheck;delete w.backupBlockedSince;delete w.backupReadySince;const reserved=w.primaryWorkplaceId;delete w.primaryWorkplaceId;if(!roles.includes(primary))return;if(w.clearOrder||w.manualOrder){const order=w.clearOrder||w.manualOrder;if(order.previous===previous||order.previous==='Guard')order.previous=primary;return}if(w.role===primary)return;w.role=primary;w.workplaceId=reserved??null;for(const k of ['buildSite','buildApproach','buildRouteRevision','buildProbe','priorityBuildId','workingAt','guardTravel','defenceTarget','defenceGoal','station','insideMineId','mineEntry','mineApproach','waitReason'])delete w[k];if(!w.regionalDuty&&!w.boatTrip&&!w.ferryOrder){w.route=null;w.routeKey=null;w.phase=w.carry?'return':'seek';w.target=null;w.timer=0}}
function backupOptions(w){
 const primary=displayedRole(w);
 return primary==='Guard'?[]:roles.filter(r=>r!==primary&&r!=='Guard'&&r!=='Idle'&&r!=='Mayor'&&jobCapacity(r,w.realm)>0);
}
function backupControls(w){
 if(isChild(w)||['Mayor','Guard'].includes(displayedRole(w)))return '';
 const primary=displayedRole(w),options=backupOptions(w),unavailable=w.backupRole&&!options.includes(w.backupRole);
 return '<section class="upgrade-box backup-profession" data-inspector-part="backup"><h3>Backup profession</h3><p class="muted">Primary: '+escapeText(professionLabel(primary))+(w.role!==primary?' · Working as '+escapeText(professionLabel(w.role)):'')+'</p>'+
 '<select aria-label="Backup profession" onchange="setBackupRole('+w.id+',this.value)"><option value="">None</option>'+
 options.map(r=>'<option value="'+r+'" '+(w.backupRole===r?'selected':'')+'>'+r+'</option>').join('')+'</select>'+
 (w.foodRelief?'<p class="muted">Temporary food duty · '+(w.foodRelief.returning?'returning to the primary job when free':'returns to the primary job once the reserve recovers')+'</p>':'')+(unavailable?'<p class="muted">Saved backup unavailable: '+escapeText(w.backupRole)+'</p>':'')+
 '<p><label><input type="checkbox" '+(w.mayorBackup!==false?'checked':'')+' onchange="setBackupPermission('+w.id+',this.checked)"> Allow '+deputyTitle().toLowerCase()+' to manage backup</label></p></section>';
}
window.setBackupRole=(id,role)=>{
 const w=workers().find(w=>w.id===id);
 if(!w||isChild(w)||['Mayor','Guard'].includes(displayedRole(w))||role&&!backupOptions(w).includes(role)){renderSelection(true);return}
 w.primaryRole??=displayedRole(w);w.backupRole=role||null;w.backupManual=true;releaseFoodRelief(w);delete w.backupBlockedSince;delete w.backupReadySince;saveGame(true);renderUI();renderSelection(true);
};
window.setBackupPermission=(id,allowed)=>{let w=S.workers.find(w=>w.id===id);if(w&&!primaryGuard(w)){w.mayorBackup=!!allowed;if(!allowed)releaseFoodRelief(w);if(allowed)delete w.backupManual;saveGame(true);renderUI()}};
function backupSite(w,role){if(!JOB_RULES[role])return null;if(w.backupActive&&role===w.primaryRole){let b=jobBuildings(role,w.realm).find(b=>b.id===w.primaryWorkplaceId&&complete(b));if(b)return b}if(role===jobRole(w)&&assignedWorkplace(w))return assignedWorkplace(w);return chooseWorkplace(w,role)}
function professionReady(w,role){if(!role||role==='Idle'||role==='Mayor')return false;let b=backupSite(w,role);if(JOB_RULES[role]&&!b&&!(role==='Miner'&&w.realm==='Overworld'&&!jobBuildings('Miner',w.realm).length))return false;if(role==='Miner'&&!b){let status=wildJobStatus(w,role);return storageGatherSpace(w,role)&&(status?status==='ready'||status==='checking'&&w.role===role:hasWildGathering(w,['stone','ore','redstone']))}if(['Woodcutter','Miner','Hauler','Forager','Farmer','Fisher','Herder','Carrier'].includes(role)&&!storageGatherSpace(w,role))return false;if(role==='Builder'){let g=governance(),crew=localAdults(),cap=Math.max(1,Math.ceil(crew.length*.15));if(!w.backupManual&&g.policies.roles&&w.role!=='Builder'&&crew.filter(workingBuilder).length>=cap)return false;if(!w.backupManual&&g.policies.roles&&w.role==='Woodcutter'&&S.r.wood<mayorTimberReserve(crew))return false;return buildings().some(b=>buildJob(b)&&workers().filter(q=>q!==w&&workingBuilder(q)&&q.buildSite===b.id).length<builderCrewLimit(b)&&(w.buildFailures?.[b.id]||0)<=S.elapsed)}if(role==='Woodcutter'||role==='Forager'){let status=wildJobStatus(w,role);if(status)return status==='ready'||status==='checking'&&w.role===role;return role==='Woodcutter'?makeNodes(R()).some(n=>n.type==='wood'&&validNode(n))||buildings().some(b=>b.type==='treefarm'&&complete(b)&&farmTreeStage(b)===3):makeNodes(R()).some(n=>n.type==='food'&&validNode(n))}if(role==='Hauler')return b&&mineCart(b).state==='ready';if(role==='Smith')return smithNeedsProduction()&&(can({wood:2})||can({ore:2,wood:1}));if(role==='Firefighter')return buildings().some(b=>b.hp>0&&b.fire>0);if(['Guard','Archer'].includes(role))return activeHostiles(w.realm);if(RECIPES[role])return can(RECIPES[role].input);return true}
function switchBackup(w,role,returning=false){if(!returning&&(primaryGuard(w)||role==='Guard'))return false;let old=w.role,primary=w.primaryRole||jobRole(w),reserved=w.primaryWorkplaceId??w.workplaceId,site=backupSite(w,role);if(JOB_RULES[role]&&!site&&!returning&&!(role==='Miner'&&w.realm==='Overworld'&&!jobBuildings('Miner',w.realm).length))return false;if(!setRole(w,role,true,true))return false;w.primaryRole=primary;w.workplaceId=site?.id??null;w.backupActive=!returning;w.primaryWorkplaceId=returning?null:reserved;w.backupNext=S.elapsed+18;delete w.backupBlockedSince;delete w.backupReadySince;clearWorkerRoute(w);debugLog('game',w.name+' switched '+old+' → '+role,{worker:w.id,primary,backup:w.backupRole,returning});return true}
const priorityBuildSearch=new WeakMap(),priorityBuildPoll=new WeakMap(),bridgeHandoffs=new WeakMap();
function assignedRuin(w){return discoveries().some(d=>d.realm===w.realm&&d.work?.crew?.includes(w.id))}
function constructionStaffFree(w){
 return builderFree(w)&&w.realm===R()&&w.phase!=='return'&&walkable(w.x,w.z)&&!assignedRuin(w);
}
function siteFailureActive(w,b){return w.buildFailureRevision===navRevision&&(w.buildFailures?.[b.id]||0)>S.elapsed}
function openPriorityBuildSites(w,returning=false){
 const crew=localAdults().filter(q=>q!==w&&workingBuilder(q)&&constructionStaffFree(q));
 const jobs=buildings().filter(buildJob),assigned=new Map(jobs.map(b=>[b.id,b]));
 const occupied=new Map();
 for(const q of crew)if(assigned.has(q.buildSite)&&!siteFailureActive(q,assigned.get(q.buildSite)))occupied.set(q.buildSite,(occupied.get(q.buildSite)||0)+1);
 if(returning)return jobs.filter(b=>(occupied.get(b.id)||0)<builderCrewLimit(b)&&!siteFailureActive(w,b));
 const primaryAvailable=localAdults().filter(q=>q!==w&&primaryBuilder(q)&&constructionStaffFree(q)&&
  (workingBuilder(q)||q.backupActive)&&(!assigned.has(q.buildSite)||siteFailureActive(q,assigned.get(q.buildSite))));
 return jobs.filter(b=>queuedConstruction(b)&&!occupied.has(b.id)&&!siteFailureActive(w,b)&&
  !primaryAvailable.some(q=>!siteFailureActive(q,b)&&!exhaustedPrimaryRoute(q,b)&&accessibleApproaches(q,b).length));
}
function verifyPriorityBuildLeg(probe,actor,p){
 probe.from??=actor;
 probe.route??=[];
 probe.task??=requestLandRoute(probe.from,p);
 if(!probe.task?.done)return null;
 const res=probe.task.result,end=res?.route.at(-1)||probe.from;
 if(!res||res.final&&dist2(end,p)>=.22)return false;
 probe.route.push(...res.route);
 if(res.final)return {route:probe.route,final:true};
 if(dist2(end,probe.from)<=.2||(probe.parts=(probe.parts||0)+1)>8)return false;
 probe.task=null;probe.from={...actor,...end};return null;
}
function priorityBuildFerry(w,p){
 if(R()!=='Overworld')return null;
 const docks=harbors(),limit=dist2(w,p)*2+10;
 let best=null;
 for(const a of docks){
  const from=harborAccess(a);if(!from)continue;
  for(const b of docks){
   const to=a!==b&&harborAccess(b);if(!to)continue;
   const score=dist2(w,from.land)+dist2(p,to.land);
   if(score>=limit||best&&score>=best.score||!harborWaterRoute(a,b))continue;
   best={from:from.land,to:to.land,score}
  }
 }
 return best
}
function exhaustedPrimaryRoute(w,b){
 const scan=priorityBuildSearch.get(w);
 return scan?.state===S&&scan.returning&&scan.revision===navRevision&&scan.done&&
  scan.entries.some(e=>e.b.id===b.id)&&dist2(w,scan.start)<=1.25&&S.elapsed<scan.retry;
}
function checkPriorityBuild(w,returning=false,previousTile=null){
 const key=R(),order=previousTile?.bridgeOrder?.[0];
 let jobs=openPriorityBuildSites(w,returning);
 // Old saves without a line ID can continue on an adjacent bridge tile.
 if(previousTile)jobs=jobs.filter(b=>isBridge(b.type)&&b.progress<1&&
  (order!=null?b.bridgeOrder?.[0]===order:b.bridgeOrder==null&&dist2(previousTile,b)===1));
 jobs.sort((a,b)=>(b.priority||0)-(a.priority||0)||dist2(w,a)-dist2(w,b)||a.id-b.id);
 if(!jobs.length){priorityBuildSearch.delete(w);return null}
 const ids=jobs.map(b=>b.id).join('|');
 let scan=priorityBuildSearch.get(w);
 if(!scan||scan.state!==S||scan.realm!==key||scan.revision!==navRevision||scan.returning!==returning||scan.ids!==ids||dist2(w,scan.start)>1.25||scan.done&&S.elapsed>=scan.retry){
  scan={state:S,realm:key,revision:navRevision,returning,ids,start:{x:w.x,z:w.z},index:0,round:0,entries:jobs.map(b=>({b})),pending:null};
  priorityBuildSearch.set(w,scan)
 }
 if(scan.done)return null;
 const actor={...w,role:'Builder'};
 let budget=4;
 while(budget-->0){
  const entry=scan.entries[scan.index],b=entry.b;
  entry.points??=accessibleApproaches(w,b);
  const p=entry.points[scan.round];
  if(p){
   actor.buildSite=b.id;
   // Most next approaches are one step along the newly walkable deck.
   if(previousTile&&!scan.pending&&directManualPath(actor,p))return {b,p,res:{route:[p],final:true}};
   const pending=scan.pending??={land:{},board:{},leave:{}};
   if(!pending.landFailed){
    const res=verifyPriorityBuildLeg(pending.land,actor,p);
    if(res===null)return null;
    if(res)return {b,p,res};
    pending.landFailed=true;pending.ferry=priorityBuildFerry(actor,p);
   }
   if(pending.ferry){
    if(!pending.boarded){
     const res=verifyPriorityBuildLeg(pending.board,actor,pending.ferry.from);
     if(res===null)return null;
     pending.boarded=!!res;
     if(!res)pending.ferry=null;
    }
    if(pending.ferry){
     const res=verifyPriorityBuildLeg(pending.leave,{...actor,...pending.ferry.to},p);
     if(res===null)return null;
     if(res)return {b,p,res:null};
    }
   }
   scan.pending=null;
  }
  if(++scan.index>=scan.entries.length){scan.index=0;if(++scan.round>=20){scan.done=true;scan.retry=S.elapsed+4;break}}
 }
 return null
}
function usePriorityBackupBuilder(w,primary){
 if(!constructionStaffFree(w)||['Guard','Archer'].includes(primary)&&activeHostiles(w.realm)||
    primary==='Firefighter'&&buildings().some(b=>b.hp>0&&b.fire>0))return false;
 if((priorityBuildPoll.get(w)||0)>S.elapsed)return false;
 priorityBuildPoll.set(w,S.elapsed+.15);
 const choice=checkPriorityBuild(w);
 if(!choice||!switchBackup(w,'Builder'))return false;
 startVerifiedBuild(w,choice,true);
 return true
}
function startVerifiedBuild(w,{b,p,res},temporary=false){
 bridgeHandoffs.delete(w);
 priorityBuildSearch.delete(w);
 if(temporary)w.priorityBuildId=b.id;
 w.buildSite=b.id;w.buildApproach=p;w.buildRouteRevision=navRevision;w.buildLastMove=S.elapsed;
 if(res){w.route=res.route.map(q=>({...q}));w.routeKey=routeKeyFor(p);w.routePartial=!res.final;w.routeRetry=S.elapsed+1.4}
}
function continueBackupBridge(w,primary,{tile,until}){
 if(!workingBuilder(w)||!w.backupManual||!constructionStaffFree(w)||tile.realm!==R()||
    tile.id!==w.priorityBuildId||primary==='Firefighter'&&buildings().some(b=>b.hp>0&&b.fire>0))return false;
 const choice=checkPriorityBuild(w,false,tile);
 if(choice){startVerifiedBuild(w,choice,true);return true}
 // Finishing a tile invalidates navigation. Bound only this pending route check.
 const scan=priorityBuildSearch.get(w);
 if(!scan||scan.done||S.elapsed>=until)return false;
 w.waitReason='Finding access to '+specs[tile.type].name;
 return true
}
function returnPrimaryBuilder(w){
 if(!constructionStaffFree(w)||['Guard','Archer'].includes(w.role)&&activeHostiles(w.realm)||
    w.role==='Firefighter'&&buildings().some(b=>b.hp>0&&b.fire>0))return;
 if((priorityBuildPoll.get(w)||0)>S.elapsed)return;
 priorityBuildPoll.set(w,S.elapsed+.15);
 const choice=checkPriorityBuild(w,true);
 if(choice&&switchBackup(w,'Builder',true))startVerifiedBuild(w,choice)
}
function primaryBuilderReady(w){
 if(assignedRuin(w))return true;
 if(w.buildApproach&&w.buildSite!=null&&buildings().some(b=>b.id===w.buildSite&&buildJob(b)&&!siteFailureActive(w,b)))return true;
 return !!checkPriorityBuild(w,true)
}

function backupProfessionTick(w){if(w.foodRelief)return;if(guardBackupConflict(w))migrateGuardBackup(w);if(primaryGuard(w))return;if(isChild(w)||w.role==='Mayor'||w.autoBuild||w.clearOrder||w.manualOrder||w.storageSale||w.boatTrip||w.ferryOrder||w.herd||w.sleepState)return;let primary=w.primaryRole||jobRole(w);if(w.backupActive&&['Guard','Archer'].includes(primary)&&activeHostiles(w.realm)){switchBackup(w,primary,true);return}if(w.carry)return;
if(w.priorityBuildId!=null){
 const site=buildings().find(b=>b.id===w.priorityBuildId);
 if(w.backupActive&&w.role==='Builder'&&w.backupRole==='Builder'&&site&&w.buildSite===site.id&&queuedConstruction(site)&&buildJob(site))return;
 const handoff=bridgeHandoffs.get(w);
 if(handoff&&continueBackupBridge(w,primary,handoff))return;
 bridgeHandoffs.delete(w);
 delete w.priorityBuildId;clearBuildJob(w);
 if(w.backupActive&&w.role==='Builder')switchBackup(w,primary,true);
 return
}
if(w.backupManual&&w.backupRole==='Builder'&&primary!=='Builder'){
 if(w.backupActive&&w.role==='Builder'){
  // Older saves may have qualified backup labour already on an actual job.
  const site=buildings().find(b=>b.id===w.buildSite&&queuedConstruction(b)&&buildJob(b));
  if(site){w.priorityBuildId=site.id;return}
  if(!assignedRuin(w))switchBackup(w,primary,true);
  return
 }
 if(!w.backupActive)usePriorityBackupBuilder(w,primary);
 return
}
if(!w.backupRole&&!w.backupActive)return;if(primary==='Builder'&&w.backupActive&&w.role===w.backupRole){returnPrimaryBuilder(w);return}if(S.elapsed<(w.backupCheck||0))return;w.backupCheck=S.elapsed+2;let ready=primary==='Builder'?primaryBuilderReady(w):professionReady(w,primary);if(w.backupActive){if(!w.backupRole||w.role!==w.backupRole){switchBackup(w,primary,true);return}if(!ready){delete w.backupReadySince;return}w.backupReadySince??=S.elapsed;if(S.elapsed>=(w.backupNext||0)&&S.elapsed-w.backupReadySince>=4)switchBackup(w,primary,true);return}if(ready){delete w.backupBlockedSince;return}w.backupBlockedSince??=S.elapsed;if(S.elapsed-w.backupBlockedSince>=18&&S.elapsed>=(w.backupNext||0)&&professionReady(w,w.backupRole)){w.primaryRole=primary;w.primaryWorkplaceId=w.workplaceId;switchBackup(w,w.backupRole)}}
function mayorBackupReview(g,people,available){if(S.elapsed<(g.nextBackupReview||0))return;g.nextBackupReview=S.elapsed+12;let w=people.find(w=>w.role!=='Mayor'&&!primaryGuard(w)&&!w.backupRole&&!w.backupManual&&w.mayorBackup!==false&&available(w)&&!w.backupActive);if(!w)return;let primary=w.primaryRole||jobRole(w),choice=primary==='Builder'?mayorWorkforce(people,w)?.role:primary==='Woodcutter'&&S.r.wood<mayorTimberReserve(people)?null:people.filter(q=>q.backupRole==='Builder').length<Math.max(1,Math.ceil(people.length*.15))?'Builder':mayorWorkforce(people,w)?.role;if(!choice||choice===primary||choice==='Guard'||primary==='Guard')return;w.primaryRole=primary;w.backupRole=choice;mayorLog('Assigned '+choice+' as backup profession for '+w.name)}


function mayorRoads(){return S.roads.filter(r=>onrealm(r)&&['road','cobble','quartz','bridge','cobblebridge','quartzbridge'].includes(r.type))}
function mayorRoadMaterial(roads=mayorRoads()){let preferred=governance().policies.paving?mayorPavingTarget():null;if(preferred&&preferred!=='road')return preferred;let counts={road:0,cobble:0,quartz:0};for(let r of roads)if(r.type in counts)counts[r.type]++;return Object.keys(counts).filter(t=>!techLocked(t)).sort((a,b)=>counts[b]-counts[a])[0]||'road'}
function mayorPavingTarget(){let rank=kingdomState().rank,c=chapterIndex(),hall=globalCivic();if(rank>=4&&c>=4&&!techLocked('quartz')&&(S.r.quartz||0)>=80)return 'quartz';if((rank>=1||hall&&levelOf(hall)>=2)&&!techLocked('cobble'))return 'cobble';return 'road'}
function mayorPavingTick(g,builder){if(S.elapsed<(g.nextPaving||0)||S.r.food<localAdults().length*6)return false;g.nextPaving=S.elapsed+12;let target=mayorPavingTarget(),tier={road:0,cobble:1,quartz:2},roads=mayorRoads(),connected=mayorConnectedRoads(roads),cost={},plan=[],reserve={stone:Math.max(60,localAdults().length*6),quartz:60,wood:30};if(target==='road')return false;let options=roads.filter(r=>tier[r.type]!=null&&tier[r.type]<tier[target]&&connected.has(r.x+','+r.z)&&!wet(r.x,r.z)).sort((a,b)=>dist2(a,townPosition())-dist2(b,townPosition()));if(!options.length)return false;let seed=options[0],ordered=options.filter(r=>dist2(r,seed)<=4).slice(0,6);for(let r of ordered){if(canBuild(target,r.x,r.z))continue;let next={...cost};for(let [k,v] of Object.entries(specs[target].cost))next[k]=(next[k]||0)+v;if(!mayorCanSpend(next)||Object.entries(next).some(([k,v])=>(S.r[k]||0)-v<(reserve[k]||0)+(g.policies.missions?(g.missionPlan?.cost?.[k]||0):0)))break;cost=next;plan.push({x:r.x,z:r.z,type:target})}if(!plan.length){g.pavingStatus='Waiting for surplus paving materials';return false}if(mayorQueueRoadBatch(plan,builder,'paving-upgrade')){g.pavingStatus='Upgrading '+plan.length+' road tiles to '+specs[target].name;mayorLog(g.pavingStatus);return true}return false}
function mayorConnectedRoads(roads){let keys=new Set(roads.map(r=>r.x+','+r.z)),seen=new Set();if(!roads.length)return seen;let start=nearest(townLocal(0,2.6),roads),queue=[start];seen.add(start.x+','+start.z);for(let i=0;i<queue.length;i++){let q=queue[i];for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let x=q.x+dx,z=q.z+dz,k=x+','+z;if(keys.has(k)&&!seen.has(k)){seen.add(k);queue.push({x,z})}}}return seen}
function entranceRoadTiles(b){let size=specs[b.type].size,angle=(b.rotation||0)*Math.PI/2,dx=Math.round(Math.sin(angle)),dz=Math.round(Math.cos(angle)),edge=(dx?b.x:b.z)+(dx||dz)*size/2,sign=dx||dz,front=sign>0?Math.ceil(edge+.5-PLACE_EPS):Math.floor(edge-.5+PLACE_EPS),cross=dx?b.z:b.x,out=[];for(let c=Math.floor(cross);c<=Math.ceil(cross);c++){if(Math.abs(c-cross)>.51)continue;out.push(dx?{x:front,z:c}:{x:c,z:front})}return out}
function mayorAccessPlan(type,p,workZone=false){let b={...p,type},e=buildingEntrance(b,.8),roads=mayorRoads(),material=mayorRoadMaterial(roads),roadMap=new Map(roads.map(r=>[r.x+','+r.z,r])),connected=mayorConnectedRoads(roads),start=townLocal(0,2.6),half=(specs[type].size+1)/2-PLACE_EPS,seen=new Map(),queue=[];
let key=q=>q.x+','+q.z,free=q=>inside(q.x,q.z)&&own(q.x,q.z)&&(workZone||Math.abs(q.x-p.x)>=half||Math.abs(q.z-p.z)>=half),valid=(q,t)=>free(q)&&(roadMap.has(key(q))&&(!isBridge(t)||!wet(q.x,q.z)||roadMap.get(key(q)).type==='bridge')||!canBuild(t,q.x,q.z));
let goal=q=>connected.has(key(q))||!roads.length&&dist2(q,start)<=2;
let push=(q,path,cost)=>{let k=key(q);if(cost>=(seen.get(k)??Infinity))return;seen.set(k,cost);queue.push({q,path,cost})};
for(let q of (workZone?[[1,0],[-1,0],[0,1],[0,-1],[2,0],[-2,0],[0,2],[0,-2]].map(([x,z])=>({x:Math.round(p.x)+x,z:Math.round(p.z)+z})):entranceRoadTiles(b))){if(!wet(q.x,q.z)&&valid(q,material))push(q,[[{...q,type:material}]],0)}
for(let i=0;i<900&&queue.length;i++){queue.sort((a,b)=>a.cost-b.cost);let {q,path,cost}=queue.shift();if(cost!==seen.get(key(q)))continue;if(goal(q)){let out=[],used=new Set();for(let row of path.slice().reverse())for(let v of row){let k=key(v);if(!used.has(k)&&!roadMap.has(k)){used.add(k);out.push(v)}}return out}if(cost>=38)continue;
for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let v={x:q.x+dx,z:q.z+dz};if(!wet(v.x,v.z)||roadMap.get(key(v))?.type==='bridge'){if(valid(v,material)&&(Math.abs(ground(q.x,q.z)-ground(v.x,v.z))<=1.05||roadMap.get(key(q))?.type==='bridge'||roadMap.get(key(v))?.type==='bridge'))push(v,[...path,[{...v,type:material}]],cost+1);continue}
if(techLocked('bridge'))continue;
let bridgeType=material==='quartz'&&!techLocked('quartzbridge')?'quartzbridge':material==='cobble'&&!techLocked('cobblebridge')?'cobblebridge':'bridge';
// Cross a river as a straight, complete three-tile-wide span, including dry landings.
let rows=[],land=null;for(let d=0;d<=28;d++){let c={x:q.x+dx*d,z:q.z+dz*d},row=[0,-1,1].map(k=>({x:c.x-dz*k,z:c.z+dx*k,type:bridgeType}));let dry=row.every(t=>!wet(t.x,t.z));if(d===0&&!dry)break;if(!row.every(t=>valid(t,bridgeType)))break;rows.push(row);if(d>0&&dry){land=c;break}}
if(land&&rows.length>=3&&Math.abs(ground(land.x,land.z)-ground(q.x,q.z))/(rows.length-1)<=.75)push(land,[...path,...rows],cost+rows.length+4);
}}
return null}
function mayorQueueRoadBatch(plan,w,tag){if(!mayBuildForMayor(w)||!plan.length)return false;let cost={};for(let p of plan){if(canBuild(p.type,p.x,p.z))return false;for(let [k,v] of Object.entries(specs[p.type].cost))cost[k]=(cost[k]||0)+v}if(!mayorCanSpend(cost))return false;pay(cost);for(let p of plan)S.buildings.push({id:S.seq++,type:p.type,x:p.x,z:p.z,realm:R(),progress:0,hp:100,fire:0,level:1,rotation:0,priority:3,mayorTag:tag});navRevision++;markDevelopment();objectsDirty=terrainDirty=uiDirty=true;mayorLog('Queued '+plan.length+' connected '+specs[plan[0].type].name+' tiles');return true}
function mayorRepairRoadGap(roads,w){let keys=new Set(roads.map(r=>r.x+','+r.z)),material=mayorRoadMaterial(roads),connected=mayorConnectedRoads(roads);for(let r of roads){if(!connected.has(r.x+','+r.z))continue;for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let p={x:r.x+dx,z:r.z+dz,type:material};if(keys.has(p.x+','+p.z))continue;if([[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>keys.has((p.x+a)+','+(p.z+b))&&!connected.has((p.x+a)+','+(p.z+b)))&&mayorQueueRoadBatch([p],w,'road-gap'))return true}}return false}
function mayorResumeAccess(g){let b=buildings().find(b=>b.hp>0&&b.progress<1&&b.accessRoad);if(!b)return false;let missing=b.accessRoad.filter(p=>!mayorRoads().some(r=>r.x===p.x&&r.z===p.z));if(!missing.length)return false;let w=mayorBuilder();if(!w)return false;let pending=missing.some(p=>buildings().some(q=>q.hp>0&&['road','cobble','quartz','bridge','cobblebridge','quartzbridge'].includes(q.type)&&q.x===p.x&&q.z===p.z));if(pending){g.roadStatus='Completing access road before '+specs[b.type].name;return true}let material=mayorRoadMaterial(),plan=missing.map(p=>({...p,type:p.type||material}));if(mayorQueueRoadBatch(plan,w,b.id))return true;g.roadStatus='Access road blocked or missing materials';return false}

function migrateMayorSigns(){let old=S.buildings.filter(b=>b.type==='sign'&&!b.customSign&&typeof b.mayorTag==='number'&&(!b.label||Object.values(specs).some(s=>s.name===b.label)));if(!old.length)return;let ids=new Set(old.map(b=>b.id));for(let b of old)for(let [k,v] of Object.entries(specs.sign.cost))add(k,v);S.buildings=S.buildings.filter(b=>!ids.has(b.id));for(let w of S.workers)if(ids.has(w.buildSite))clearBuildJob(w);navRevision++;objectsDirty=terrainDirty=uiDirty=true;debugLog('mayor','Removed obsolete automatic building labels',{count:old.length})}
function mayorDistrictSigns(g,builder){let roads=S.roads.filter(r=>onrealm(r)&&['road','cobble','quartz'].includes(r.type)),signs=buildings().filter(b=>b.type==='sign'&&b.hp>0),bs=buildings().filter(complete);if(roads.length<5||signs.length>=Math.max(2,Math.ceil(roads.length/22)))return false;let candidates=[],town=townPosition(),groups=[['Town Square',[town]],['Residential District',bs.filter(b=>b.type==='house')],['Farming District',bs.filter(b=>['farm','melon','pen','treefarm','fishdock'].includes(b.type))],['Industrial District',bs.filter(b=>['mine','forge','smelter','sawmill','warehouse','storage','lumber','weaver','tailor'].includes(b.type))],['Mob Farm',bs.filter(b=>b.type==='grinder')],['Market District',bs.filter(b=>b.type==='market')],['Military District',bs.filter(b=>['barracks','tower','ballista'].includes(b.type))]];for(let [name,list] of groups){if(!list.length||(['Residential District','Farming District','Industrial District','Military District'].includes(name)&&list.length<2)||signs.some(s=>s.label===name))continue;let center={x:list.reduce((n,b)=>n+b.x,0)/list.length,z:list.reduce((n,b)=>n+b.z,0)/list.length};for(let r of roads.filter(r=>dist2(r,center)<=14).sort((a,b)=>dist2(a,center)-dist2(b,center)).slice(0,20))candidates.push({r,name,tag:'district:'+name})}
let keys=new Set(roads.map(r=>r.x+','+r.z)),names=['Oak Street','Mill Road','Willow Lane','Stonebridge Road','Market Street','Maple Avenue','River Road','Copper Lane','Meadow Way','Elm Street'];for(let r of roads){let horizontal=keys.has((r.x-1)+','+r.z)&&keys.has((r.x+1)+','+r.z),vertical=keys.has(r.x+','+(r.z-1))&&keys.has(r.x+','+(r.z+1));if(!horizontal&&!vertical)continue;let axis=horizontal?'x':'z',start=axis==='x'?r.x:r.z,fixed=axis==='x'?r.z:r.x;while(keys.has(axis==='x'?(start-1)+','+fixed:fixed+','+(start-1)))start--;let end=axis==='x'?r.x:r.z;while(keys.has(axis==='x'?(end+1)+','+fixed:fixed+','+(end+1)))end++;if(end-start<5)continue;let tag='street:'+axis+':'+fixed+':'+start;if(signs.some(s=>s.mayorTag===tag||String(s.mayorTag).startsWith('street:'+axis+':'+fixed+':')&&dist2(s,r)<end-start+2))continue;if((axis==='x'?r.x:r.z)!==start+1)continue;let name=names.find(n=>!signs.some(s=>s.label===n))||'Lane '+(signs.length+1);candidates.push({r,name,tag})}
for(let {r,name,tag} of candidates){if(signs.some(s=>dist2(s,r)<9))continue;for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let p={x:r.x+dx,z:r.z+dz,rotation:dx===1?3:dx===-1?1:dz===1?2:0};if(keys.has(p.x+','+p.z)||signs.some(s=>dist2(s,p)<9)||canBuild('sign',p.x,p.z))continue;if(mayorQueue('sign',p,builder,name,tag))return true}}return false}


const MAYOR_PRESETS={low:['backups','repairs'],normal:['roles','backups','food','repairs','defence'],balanced:['roles','backups','food','repairs','defence','housing','storage','paths','lighting','wellbeing','upgrades'],charge:null};
function mayorPresetControls(g,m){let current=g.preset||'normal',options=[['low','Minimal'],['normal','Daily management'],...(mayorDelegationUnlocked()||mayorTestMode()?[['balanced','Local steward']]:[]),...(mayorTestMode()?[['charge','Full control · Test']]:[])];return '<div class="upgrade-box"><b>Delegation</b><p class="muted">You lead the settlement. '+(m?'Choose how much everyday work your '+deputyTitle().toLowerCase()+' handles.':'Appoint a villager to help with everyday work.')+'</p><div class="settings-tabs">'+options.map(([k,label])=>'<button class="'+(current===k?'gold':'')+'" '+(!m?'disabled':'')+' onclick="setMayorPreset(\''+k+'\')">'+label+'</button>').join('')+'</div><p>'+escapeText(({low:'Your appointee handles backup jobs and routine repairs.',normal:'Your appointee handles jobs, food supplies, routine repairs and guard staffing. You choose what to build and when to advance.',balanced:'Your appointee also oversees local infrastructure, housing and workplace upkeep. You make kingdom-wide decisions.',charge:'Developer testing: full automation.',custom:'Custom local policies.'})[current]||'Custom local policies.')+'</p>'+(!mayorDelegationUnlocked()&&!mayorTestMode()?'<p class="muted">More delegation unlocks at Kingdom rank or when you manage two inhabited settlements.</p>':'')+'</div>'}
window.setMayorPreset=k=>{if(!Object.hasOwn(MAYOR_PRESETS,k)||!electedMayor()||k==='charge'&&!mayorTestMode()||k==='balanced'&&!mayorTestMode()&&!mayorDelegationUnlocked())return;if(k==='charge'&&!confirm('Enable full developer automation for this test world?'))return;let g=governance(),keys=MAYOR_PRESETS[k]||MAYOR_POLICIES.map(p=>p[0]);g.policies=Object.fromEntries(MAYOR_POLICIES.map(([key])=>[key,keys.includes(key)&&mayorPolicyAllowed(key)]));g.preset=k;if(!g.policies.clearing)stopMayorClearing();if(!g.policies.wellbeing)for(let w of S.workers)delete w.mayorRestUntil;mayorLog('Automation preset: '+k);saveGame(true);window.openGovernance()};
function mayorExpansionReview(g){if(R()!=='Overworld'||S.elapsed<(g.nextExpansionReview||0)||buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)))return false;g.nextExpansionReview=S.elapsed+60;if(S.owned.Overworld.length>=progressLimits().plots)return false;let bs=buildings().filter(complete),needs=[];if(g.policies.housing&&!vacantHouses().length&&S.workers.length<populationCap()&&!buildLimit('house'))needs.push('house');if(g.policies.storage&&storagePressure()>=.85&&!mayorStorageUpgrades().length){let t=!techLocked('warehouse')&&!buildLimit('warehouse')?'warehouse':'storage';if(!buildLimit(t))needs.push(t)}if(g.policies.food&&S.r.food<localAdults().length*6&&!buildLimit('farm'))needs.push('farm');if(g.policies.relocation){let master=g.policies.zoning?mayorMasterPlan(g):null;if(g.districtLandNeed&&S.elapsed-g.districtLandNeed.at<180){let d=mayorDistrict(g.districtLandNeed.type);if(d&&mayorClaimLand(mayorDistrictAnchor(d))){delete g.districtLandNeed;mayorLog('Reserved territory for '+d+' district');return true}}for(let b of bs.filter(b=>mayorDistrict(b.type)&&(master&&mayorZoneConflict(b,bs,master)||mayorFarmConflict(b,bs)||!mayorBridgeClear(b.type,b)||bs.some(q=>q!==b&&mayorDistrict(q.type)&&Math.abs(q.x-b.x)<(specs[q.type].size+specs[b.type].size)/2+.6&&Math.abs(q.z-b.z)<(specs[q.type].size+specs[b.type].size)/2+.6))).slice(0,3))if(!mayorLayout(b.type,townPosition(),b)){let d=mayorDistrict(b.type);if(mayorClaimLand(mayorDistrictAnchor(d,townPosition(),b))){mayorLog('Claimed territory for '+d+' redevelopment');return true}}}for(let type of needs){if(techLocked(type)||!mayorCanSpend(specs[type].cost)||mayorLayout(type))continue;let d=mayorDistrict(type);if(mayorClaimLand(d?mayorDistrictAnchor(d):townPosition())){mayorLog('Claimed territory for '+specs[type].name+' space');return true}}return false}
function mayorClaimLand(target=null){if(!mayorTestMode())return false;if(R()!=='Overworld'||S.owned.Overworld.length>=progressLimits().plots)return false;let keys=new Set();for(let k of S.owned.Overworld){let [x,z]=k.split(',').map(Number);for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){let v=(x+dx)+','+(z+dz);if(validPlot(v)&&!S.owned.Overworld.includes(v))keys.add(v)}}let options=[...keys].map(k=>{let [x,z]=tilecenter(k),dry=0;for(let dx=-6;dx<=6;dx+=3)for(let dz=-6;dz<=6;dz+=3)if(!wet(x+dx,z+dz))dry++;return {k,c:territoryCost(k),dry,d:target?dist2({x,z},target):0}}).sort((a,b)=>target?(a.d-b.d||b.dry-a.dry||a.c-b.c):(a.c-b.c||b.dry-a.dry)),q=options.find(q=>q.dry>=15&&S.r.gold>=q.c+40&&mayorCanSpend({gold:q.c}));if(!q)return false;let count=S.owned.Overworld.length;unlock(q.k);return S.owned.Overworld.length>count}
function mayorWallTick(w){if(!w||techLocked('wall')||buildings().some(b=>b.hp>0&&b.progress<1))return false;let town=townPosition(),sites=buildings().filter(b=>b.hp>0&&specs[b.type].size>=2&&specs[b.type].cat!=='Roads'&&b.type!=='gate'),roads=mayorRoads(),walls=buildings().filter(b=>b.type==='wall'&&b.hp>0),minX=Math.floor(Math.min(town.x-5,...sites.map(b=>b.x-specs[b.type].size/2))-3),maxX=Math.ceil(Math.max(town.x+5,...sites.map(b=>b.x+specs[b.type].size/2))+3),minZ=Math.floor(Math.min(town.z-5,...sites.map(b=>b.z-specs[b.type].size/2))-3),maxZ=Math.ceil(Math.max(town.z+5,...sites.map(b=>b.z+specs[b.type].size/2))+3),points=[];for(let x=minX;x<=maxX;x++)for(let z of [minZ,maxZ])points.push({x,z});for(let z=minZ+1;z<maxZ;z++)for(let x of [minX,maxX])points.push({x,z});points=points.filter(p=>inside(p.x,p.z)&&own(p.x,p.z)&&!wet(p.x,p.z)&&mayorBridgeClear('wall',p)&&!roads.some(q=>dist2(q,p)<2.5)&&!sites.some(b=>entranceRoadTiles(b).some(q=>dist2(q,p)<2.5))&&!canBuild('wall',p.x,p.z));points.sort((a,b)=>(walls.length?Math.min(...walls.map(q=>dist2(q,a)))-Math.min(...walls.map(q=>dist2(q,b))):0)||dist2(a,town)-dist2(b,town));for(let p of points)if(mayorQueue('wall',p,w,null,'mission'))return true;return false}
function mayorDevelopmentTick(g,people,available){if(S.elapsed<(g.nextDevelopment||0))return false;g.nextDevelopment=S.elapsed+10;let builder=mayorBuilder(),busy=buildings().some(b=>b.hp>0&&(b.progress<1||b.upgrade)),build=(type,center=townPosition())=>{if(busy||!builder||techLocked(type)||buildLimit(type)||!mayorCanSpend(specs[type].cost))return false;let p=mayorLayout(type,center);return !!(p&&mayorQueue(type,p,builder,null,'development'))},staff=role=>{if(jobStaff(role).length>=jobCapacity(role))return false;let w=people.find(w=>w.role==='Idle'&&available(w));return !!(w&&!jobError(w,role)&&mayorChangeRole(w,role)&&(mayorLog('Assigned '+w.name+' to '+role),true))};
if(g.policies.research){let state=researchState();for(let [k,t] of Object.entries(TECH))if(!state.done[k]&&chapterIndex()>=t.chapter&&t.requires.every(q=>state.done[q])&&can({research:t.cost})){pay({research:t.cost});state.done[k]=true;mayorLog('Researched '+t.name);return true}if(!has('library')&&build('library'))return true;if(has('library')&&!jobStaff('Scholar').length&&staff('Scholar'))return true}
if(g.policies.realms){for(let [realm,type] of [['Nether','nether'],['End','end']])if(!S.unlocks.includes(realm)&&!buildings().some(b=>b.type===type&&b.hp>0)&&build(type))return true;if(realmPortal('Nether')&&mayorNetherColony(g,people,available))return true;for(const realm of Object.keys(PORTAL_REALMS)){if(!realmPortal(realm)||outpostCottage(realm)||realmJournal().trips[realm])continue;const found=!!realmJournal().reports[realm],w=portalCandidates(realm,found).find(available);if(w&&(!found||mayorCanSpend(realmCottageQuote(realm)))&&dispatchRealmTrip(realm,found?'found':'scout',w,true))return true}}
if(g.policies.industry){let needs=[['farm','Farmer',S.r.food<people.length*12],['mine','Miner',S.r.stone<people.length*10||S.r.ore<20],['lumber','Woodcutter',S.r.wood<people.length*10],['sawmill','Sawyer',(S.r.planks||0)<30],['windmill','Miller',(S.r.grain||0)>10],['bakery','Baker',(S.r.flour||0)>5],['smelter','Smelter',(S.r.ore||0)>25],['weaver','Weaver',(S.r.wool||0)>8],['tailor','Tailor',(S.r.cloth||0)>8],['well','Firefighter',people.length>=8],['barracks','Guard',people.length>=6],['clinic','Medic',people.length>=12],['school','Teacher',people.length>=12],['tavern',null,people.length>=12]];for(let [type,role,needed] of needs){if(!needed)continue;if(!has(type)&&!buildings().some(b=>b.type===type&&b.hp>0)&&build(type))return true;if(role&&has(type)&&!jobStaff(role).length&&staff(role))return true}}
if(g.policies.expansion&&!busy&&g.policies.housing&&!vacantHouses().length&&S.workers.length<populationCap()&&!mayorLayout('house')&&mayorClaimLand()){mayorLog('Claimed land for future housing');return true}return false}
function mayorOffscreenColony(dt){if(R()!=='Overworld'||!governance().policies.realms||!electedMayor())return;let b=S.buildings.find(b=>b.realm==='Nether'&&b.mayorTag==='nether-colony'&&b.hp>0&&b.progress<1),w=S.workers.find(w=>w.realm==='Nether'&&workingBuilder(w)&&builderFree(w));if(!b||!w||nightHours())return;b.progress=Math.min(1,b.progress+dt/constructionTime('house'));if(b.progress>=1){countConstructionCompletion(b);setHome(w,b);log('Nether colony cottage completed by '+w.name);syncHousing();uiDirty=true}}
function mayorNetherColony(g,people,available){let realm='Nether',existing=S.workers.find(w=>w.realm===realm&&!isChild(w)),homes=S.buildings.filter(b=>b.realm===realm&&b.type==='house'&&b.hp>0);if(existing&&houseFor(existing))return false;if(!existing||!workingBuilder(existing)||!builderFree(existing))return false;if(homes.length)return false;let old=S.realm;try{S.realm=realm;let p=mayorLayout('house',{x:0,z:0});if(p&&mayorCanSpend(specs.house.cost)){let paidCost={...specs.house.cost};pay(paidCost);S.buildings.push({id:S.seq++,type:'house',realm,x:p.x,z:p.z,rotation:p.rotation||0,hp:100,progress:0,level:1,fire:0,mayorTag:'nether-colony',paidCost,style:delegatedCottageStyle(realm)});mayorLog('Queued Nether colony cottage');return true}}finally{S.realm=old;navRevision++;objectsDirty=true}return false}


// Existing pre-test checkpoints are recovery data, not permission to enable tools.
const PRE_TEST_CHECKPOINT=KEY+'-developer-checkpoint';
function preTestRecoveryRow(){
 try{if(localStorage.getItem(PRE_TEST_CHECKPOINT))return menuRow('↶','Restore pre-test save','Recover the local backup made before testing','restorePreTestSave()')}catch(_){}
 return '';
}
window.restorePreTestSave=()=>{
 try{
  const raw=localStorage.getItem(PRE_TEST_CHECKPOINT);if(!raw)return;
  const saved=JSON.parse(raw);
  if(saved?.version!==2||!saved.r||!Array.isArray(saved.workers)||!saved.workers.length||!Array.isArray(saved.buildings))throw Error('invalid restore point');
  if(!confirm('Restore the pre-test save and reload? Changes made since that restore point will be replaced.'))return;
  saved.offlineAt=Date.now();saved.offlineEligible=false;
  localStorage.setItem(KEY,JSON.stringify(saved));loadingReplacementSave=true;location.reload()
 }catch(_){toast('Could not restore the pre-test save. Your world was not replaced.')}
};



let player=null,playerKeys=new Set(),playerStick={x:0,y:0},playerCamera=null,playerLook=null,playerStickPointer=null;
function setWalkCapture(element,id,release=false){
 try{if(release){if(element?.hasPointerCapture?.(id))element.releasePointerCapture(id)}else element?.setPointerCapture?.(id)}
 catch(error){if(error?.name!=='InvalidStateError'&&error?.name!=='NotFoundError')throw error}
}
// Returning focus to the play surface keeps Space from replaying a clicked HUD button.
function focusWalkWorld(){canvas.focus({preventScroll:true})}
function beginPlayerLook(e){
 e.preventDefault();
 if(playerLook||document.pointerLockElement===canvas)return;
 if(e.pointerType==='mouse')focusWalkWorld();
 playerLook={id:e.pointerId,x:e.clientX,y:e.clientY};
 if(player.firstPerson&&e.pointerType==='mouse'&&e.button===0&&canvas.requestPointerLock){
  // Pointer lock can retire the current mouse pointer immediately. Reserve
  // capture for drag-only input, never request both for the same pointer.
  // If lock is denied, drag on the canvas still uses playerLook.
  try{canvas.requestPointerLock()?.catch?.(()=>{})}catch(_){}
  return
 }
 setWalkCapture(canvas,e.pointerId)
}
function endPlayerLook(id=null){
 if(!playerLook||(id!==null&&id!==playerLook.id))return;
 const pointer=playerLook.id;playerLook=null;setWalkCapture(canvas,pointer,true)
}
function endPlayerStick(id=null){
 if(id!==null&&id!==playerStickPointer)return;
 const pointer=playerStickPointer;playerStickPointer=null;playerStick={x:0,y:0};
 const thumb=$('playerThumb');if(thumb)thumb.style.transform='none';
 if(pointer!==null)setWalkCapture($('playerJoystick'),pointer,true)
}
function playerHeight(x,z){return guardGround(x,z)}
function playerStart(){if(player)return playerStop();const focusOrigin=document.activeElement;let p=townLocal(0,2.6),spots=[p];for(let r=1;r<=8;r++)for(let i=0;i<16;i++)spots.push({x:p.x+Math.cos(i*Math.PI/8)*r,z:p.z+Math.sin(i*Math.PI/8)*r});let spawn=spots.find(q=>walkable(q.x,q.z));if(!spawn)return toast('No safe spawn near town square');stopFollowing();if(expandMode)toggleExpansion(false);resetTools();closeModal();window.gameHUD?.hidePanels();playerCamera={az,el,distance,target:target.slice(),focusOrigin};player={id:-999,kind:'visitor',role:'Idle',name:'Visitor',gender:'male',hairStyle:0,hairColor:0,skinTone:1,x:spawn.x,z:spawn.z,realm:R(),angle:az+Math.PI,walkDistance:0,phase:'seek',jump:0,vy:0,y:playerHeight(spawn.x,spawn.z),moving:false,kit:newWalkKit()};playerKeys.clear();endPlayerStick();distance=5.8;el=.42;target=[player.x,player.y+1,player.z];document.body.classList.add('player-mode');$('playerControls').hidden=false;$('playerView').textContent='First person';$('playerCrosshair').hidden=true;$('playerEnter').textContent='Exit walk';syncWalkKit(true);focusWalkWorld();lastDynamic=0;toast(touchGame()?'Walk mode · Move with the stick, drag the world to look':'Walk mode · WASD / arrows, Space to jump, Esc to exit')}
function playerStop(){
 if(!player)return;
 const active=document.activeElement,restoreFocus=active===canvas||$('playerControls').contains(active),origin=playerCamera?.focusOrigin;
 if(document.pointerLockElement===canvas)document.exitPointerLock();
 player=null;playerKeys.clear();endPlayerStick();endPlayerLook();syncWalkKit(true);overlayKey='';
 document.body.classList.remove('player-mode');$('playerControls').hidden=true;$('playerEnter').textContent='Walk around';
 if(playerCamera){({az,el,distance,target}=playerCamera);playerCamera=null}
 lastDynamic=0;renderUI();
 if(restoreFocus&&!blockingWorldInput()){
  const fallback=touchGame()?$('playerQuick'):$('quickSettings');
  if(modalControlVisible(origin,document.body))origin.focus({preventScroll:true});
  else if(modalControlVisible(fallback,document.body))fallback.focus({preventScroll:true})
 }
}
function playerJump(){if(player&&Math.abs(player.y-playerHeight(player.x,player.z))<.06&&player.vy<=0)player.vy=5.5}
function playerViewTarget(){if(!player)return;let p=player;target=p.firstPerson?[p.x-Math.sin(az)*Math.cos(el),p.y+1.48-Math.sin(el),p.z-Math.cos(az)*Math.cos(el)]:[p.x,p.y+1,p.z]}function playerToggleView(){if(!player)return;endPlayerLook();player.firstPerson=!player.firstPerson;if(player.firstPerson){player.thirdDistance=distance;el=0}else{player.kit.open=false;player.kit.pending=null;distance=player.thirdDistance||5.8;el=.42;if(document.pointerLockElement===canvas)document.exitPointerLock()}$('playerView').textContent=player.firstPerson?'Third person':'First person';$('playerCrosshair').hidden=!player.firstPerson;playerViewTarget();syncWalkKit(true);focusWalkWorld();lastDynamic=0}function playerTick(dt){if(!player)return;if(player.realm!==R()){playerStop();return}let p=player,axis=(a,b)=>Number(playerKeys.has(a))-Number(playerKeys.has(b)),forward=axis('w','s')+axis('arrowup','arrowdown')-playerStick.y,side=axis('d','a')+axis('arrowright','arrowleft')+playerStick.x,len=Math.hypot(forward,side);if(len>1){forward/=len;side/=len}let vx=-Math.sin(az)*forward+Math.cos(az)*side,vz=-Math.cos(az)*forward-Math.sin(az)*side,step=dt*(playerKeys.has('shift')?5.6:3.6),oldX=p.x,oldZ=p.z;let attempt=(x,z)=>{if(!walkable(x,z)||!segmentClear(p.x,p.z,x,z)||playerHeight(x,z)>p.y+.52)return false;p.x=x;p.z=z;return true};if(len>.08){p.angle=Math.atan2(vx,vz);if(!attempt(p.x+vx*step,p.z+vz*step)){attempt(p.x+vx*step,p.z);attempt(p.x,p.z+vz*step)}}let moved=Math.hypot(p.x-oldX,p.z-oldZ);p.moving=moved>.0001;p.walkDistance+=moved;let floor=playerHeight(p.x,p.z);p.vy-=15*dt;p.y+=p.vy*dt;if(p.y<=floor){p.y=floor;p.vy=0}p.jump=Math.max(0,p.y-floor);playerViewTarget();syncWalkKit();}
// First-person utility tools. Only a confirmed shallow cut changes the settlement save.
const WALK_KIT_REACH=4.5,WALK_KIT_TORCH_LIMIT=3,WALK_KIT_CUT_LIMIT=9;
const walkKitIcons={
 inspect:'<svg aria-hidden="true" viewBox="0 0 28 28"><path d="M3 14c3-5 6-7.5 11-7.5s8 2.5 11 7.5c-3 5-6 7.5-11 7.5S6 19 3 14Z"/><circle cx="14" cy="14" r="3.1"/></svg>',
 pick:'<svg aria-hidden="true" viewBox="0 0 28 28"><path class="tool-grip" d="M6 24L19 9"/><path d="M8 5c8-2 14 1 16 9l-4-3-3-4-9-2z" class="tool-metal"/><path d="M7 22l2 2M9 20l2 2"/></svg>',
 torch:'<svg aria-hidden="true" viewBox="0 0 28 28"><path class="tool-grip" d="M9 26l7-14"/><path class="tool-flame" d="M15 15c-4-1-4-5-1-7 0 2 2 2 2 0 2-1 2-4 2-5 5 3 7 10 2 12z"/></svg>',
};
function newWalkKit(){return {open:false,tool:'inspect',torch:new Map(),undo:[],cuts:0,pending:null,aim:null,checkedAt:-Infinity,markKey:'',buttonKey:'',torchRevision:null}}
function fieldTileKey(x,z){return R()+':'+x+','+z}
function walkKitAvailable(){return !!(player?.kit&&player.firstPerson)&&!blockingWorldInput()}
function walkKitRay(){
 const rect=canvas.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2,ray=screenRay(cx,cy),{eye,dir}=ray;
 let land=null;
 for(let d=.1;d<=WALK_KIT_REACH;d+=.10){
  const x=Math.round(eye[0]+d*dir[0]),z=Math.round(eye[2]+d*dir[2]);
  if(!inside(x,z))break;
  const h=bridgeAt(x,z)?bridgeDeckHeight(x,z):wet(x,z)?-.49:(roadStepHeight(x,z)??ground(x,z));
  if(eye[1]+d*dir[1]<=h+.045){land={x,z,d,h};break}
 }
 const object=pickWorld(cx,cy,Math.min(WALK_KIT_REACH,land?land.d+.065:Infinity));
 let torch=null;
 for(const p of player.kit.torch.values()){
  const y=ground(p.x,p.z),d=rayBox(ray,[p.x-.17,y,p.z-.17],[p.x+.17,y+1.03,p.z+.17]);
  if(d<=Math.min(WALK_KIT_REACH,object?.d??Infinity,land?.d??Infinity,torch?.d??Infinity))torch={...p,d,h:y}
 }
 return {land,object,torch}
}
function walkTileProtection(p){
 if(!p||dist2(p,player)>WALK_KIT_REACH)return 'Aim at land within 4½ blocks.';
 const {x,z}=p;
 if(nearFallenLandmark(x,z))return 'Leave the landmark site undisturbed.';
 const base=flattenError(x,z,1);
 if(base)return base;
 if(makeNodes(R()).some(n=>n.x===x&&n.z===z&&n.type==='wood'&&!resourceHidden(n)&&growStage(n)>0))return 'Leave the tree’s regrowth space clear.';
 if(dist2(p,player)<.72)return 'Step off the target tile first.';
 if(workers().some(w=>!w.insideMineId&&!w.insideMayorHall&&w.sleepState!=='indoors'&&dist2(p,w)<.76)
  ||animalList().some(a=>dist2(p,a)<.72))return 'Wait for this tile to clear.';
 return ''
}
function nearFallenLandmark(x,z){
 return discoveries().some(d=>d.realm===R()&&d.landmark&&Math.abs(d.x-x)<1.1&&Math.abs(d.z-z)<1.1)
}
function walkDigNeighbours(x,z){
 const heights=[];
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)if(dx||dz)heights.push(ground(x+dx,z+dz));
 return heights
}
function walkDigPlan(p){
 const k=player.kit,fail=reason=>({p,reason});
 const reason=walkTileProtection(p);
 if(reason)return fail(reason);
 const {x,z}=p,key=fieldTileKey(x,z),from=ground(x,z),to=from-.5;
 if(k.torch.has(key))return fail('Remove the torch before digging.');
 if(Object.hasOwn(S.terrainEdits||{},key))return fail('This tile was already worked.');
 if(k.cuts>=WALK_KIT_CUT_LIMIT)return fail('Nine cuts used. Undo a cut to continue.');
 if(to<-.5)return fail('One shallow half-step is the safe limit.');
 const neighbours=walkDigNeighbours(x,z);
 if(neighbours.some(h=>Math.abs(h-to)>.501))return fail('That cut would leave a steep edge.');
 return {p,key,from,to,neighbours,reason:''}
}
function walkInspectText(aim){
 if(aim.torch)return 'Trail torch · temporary light';
 const o=aim.object;
 if(o?.kind==='chest')return 'Supply chest · open inventory';
 if(o?.kind==='town')return civicName();
 if(o?.kind==='worker'){const w=workers().find(q=>q.id===o.id);if(w)return w.name+' · '+workerStatus(w)}
 if(o?.kind==='building'){const b=buildings().find(q=>q.id===o.id);if(b)return specs[b.type].name+(complete(b)?' · Level '+levelOf(b):' · Construction')}
 if(o?.kind==='resource'){const n=makeNodes(R()).find(q=>q.id===o.id);if(n)return ({wood:'Tree',food:'Berry bush',stone:'Stone deposit',ore:'Ore deposit',redstone:'Redstone',quartz:'Quartz',gems:'Gem deposit'})[n.type]||'Natural resource'}
 if(o?.kind==='animal'){const a=animalList().find(q=>q.id===o.id);if(a)return a.kind[0].toUpperCase()+a.kind.slice(1)+(a.pen!=null?' · Livestock':' · Wild animal')}
 if(o?.kind==='discovery'){const d=discoveries().find(q=>q.id===o.id);if(d)return d.title||d.name||'Discovery'}
 if(o?.kind==='trader')return 'Travelling trader';
 if(o?.kind==='hostile')return 'Hostile nearby';
 if(!aim.land)return 'Aim at a villager, object or nearby ground.';
 const {x,z,h}=aim.land;
 return (wet(x,z)?'Water':own(x,z)?'Owned ground':'Unclaimed ground')+' · Tile '+x+', '+z+' · Height '+h.toFixed(2)
}
function walkKitAim(){
 const k=player.kit,a=walkKitRay(),blockedText=a.object?.kind==='worker'?'A villager is in the way. Aim at clear ground.':'Move to see the ground in front of you.';
 if(k.tool==='inspect')return {...a,text:walkInspectText(a),label:a.object?.kind==='chest'?'Open chest':'Inspect',target:a.land};
 if(k.tool==='torch'){
  if(a.torch)return {...a,target:a.torch,text:'Trail torch · remove it to reuse this slot.',label:'Remove',reason:''};
  const reason=a.object?blockedText:walkTileProtection(a.land)||(k.torch.size>=WALK_KIT_TORCH_LIMIT?'Three torches are out. Remove one first.':'');
  return {...a,target:a.land,text:reason||'Place a temporary light here. Torches go out when you exit Walk.',label:'Place',reason}
 }
 const plan=a.torch||a.object?{p:null,reason:a.torch?'Remove the torch before digging.':blockedText}:walkDigPlan(a.land);
 const same=k.pending&&plan.key===k.pending.key;
 const reason=plan.reason||(k.pending&&!same?'Aim back at the marked tile, or select Pickaxe to cancel.':'');
 return {...a,plan,target:a.land,text:reason||(same?'Confirm the marked half-step cut.':'Preview a half-step cut · '+plan.p.x+', '+plan.p.z),label:same?'Dig':'Preview',reason}
}
function walkKitSetNotice(text){
 const k=player?.kit;if(!k)return;
 k.notice=text;k.noticeUntil=performance.now()+1700;$('walkKitNotice').textContent=text
}
function walkKitCaption(k){
 const a=k.aim;
 const notices={'Tile marked; use Dig to confirm.':'Cut marked','Torch placed · temporary while walking.':'Trail torch lit','Torch removed.':'Torch recovered','Shallow cut complete · no resources gained.':'Earth cut','Last cut restored.':'Earth restored'};
 if(k.notice&&performance.now()<k.noticeUntil&&!(k.pending&&a.reason))return notices[k.notice]||k.notice;
 if(a.reason){
  if(!a.target&&!a.object)return 'Look down at nearby ground';
  if(a.object)return a.object.kind==='worker'?'Villager in the way':'Aim past the obstacle';
  if(a.reason.startsWith('Aim back'))return 'Keep the marked tile in sight';
  return a.reason
 }
 if(k.tool==='torch')return a.torch?'Trail torch':'Temporary trail light';
 if(k.tool==='pick')return k.pending?'Confirm shallow cut':'Shallow cut · half a block';
 if(a.object||a.torch)return a.text;
 if(a.land)return wet(a.land.x,a.land.z)?'Water':own(a.land.x,a.land.z)?'Owned ground':'Unclaimed ground';
 return 'Look at a nearby target'
}
function syncWalkKit(force=false){
 const k=player?.kit,button=$('walkKitToggle');if(!button)return;
 const view=!!player?.firstPerson,visible=!!(view&&k?.open&&!blockingWorldInput());
 const toggleHidden=!view,expanded=String(visible),panel=$('walkKitPanel'),held=$('walkHeldTool'),heldHidden=!visible||k.tool==='inspect';
 if(button.hidden!==toggleHidden)button.hidden=toggleHidden;
 if(button.getAttribute('aria-expanded')!==expanded)button.setAttribute('aria-expanded',expanded);
 if(panel.hidden===visible)panel.hidden=!visible;
 if(held.hidden!==heldHidden)held.hidden=heldHidden;
 if(!visible){
  if(k&&k.markKey){k.markKey='';overlayKey=''}
  if($('playerCrosshair').dataset.aim)$('playerCrosshair').removeAttribute('data-aim');
  return
 }
 const now=performance.now();
 drawWalkViewModel(now);
 if(!force&&now-k.checkedAt<135)return;
 k.checkedAt=now;k.aim=walkKitAim();
 const newKey=[k.tool,k.aim.target?.x,k.aim.target?.z,k.aim.target?.h,!!k.aim.reason,k.pending?.key].join('|');
 if(k.markKey!==newKey){k.markKey=newKey;overlayKey=''}
 const caption=walkKitCaption(k),aim=k.aim.reason||!k.aim.object&&!k.aim.target&&!k.aim.torch?'neutral':k.pending?'marked':'ready';
 const buttonKey=[k.tool,caption,k.aim.text,k.aim.label,aim,!!k.aim.reason,k.undo.length,k.cuts,k.torch.size].join('|');
 if(buttonKey===k.buttonKey)return;
 k.buttonKey=buttonKey;$('walkKitAim').textContent=caption;$('walkKitAim').title=k.aim.text;
 $('playerCrosshair').dataset.aim=aim;
 const use=$('walkKitUse');$('walkKitUseLabel').textContent=k.aim.label;use.disabled=!!k.aim.reason;
 $('walkKitUndo').hidden=k.tool!=='pick';$('walkKitUndo').disabled=!k.undo.length;
 $('walkKitSupply').textContent=k.tool==='torch'?k.torch.size+' / '+WALK_KIT_TORCH_LIMIT+' torches':k.tool==='pick'?k.cuts+' / '+WALK_KIT_CUT_LIMIT+' cuts':'';
 for(const b of panel.querySelectorAll('[data-walk-tool]'))b.setAttribute('aria-pressed',String(b.dataset.walkTool===k.tool))
}
function toggleWalkKit(){
 if(!walkKitAvailable())return;
 const k=player.kit;k.open=!k.open;k.pending=null;
 if(k.open){
  if(document.pointerLockElement===canvas)document.exitPointerLock();
  // The welcome shortcuts are redundant once a player has deliberately opened the hotbar.
  if($('toast').textContent.startsWith('Walk mode · '))$('toast').hidden=true
 }
 walkKitSetNotice('');syncWalkKit(true)
}
function equipWalkTool(tool){
 if(!walkKitAvailable()||!player.kit.open||!Object.hasOwn(walkKitIcons,tool))return;
 const k=player.kit;k.tool=tool;k.pending=null;k.equipAt=performance.now();walkViewDrawAt=-Infinity;
 walkKitSetNotice('');syncWalkKit(true)
}
function finishWalkDig(){
 navRevision++;terrainDirty=objectsDirty=true;mapBaseKey='';overlayKey='';
 saveGame(true)
}
function walkKitUse(){
 if(!walkKitAvailable()||!player.kit.open)return false;
 const k=player.kit,a=walkKitAim();k.aim=a;
 if(a.reason){walkKitSetNotice(a.reason);syncWalkKit(true);return false}
 if(k.tool==='inspect'){
  if(a.object?.kind==='chest'){
   focusWalkWorld();playerKeys.clear();endPlayerStick();endPlayerLook();window.openResourceLedger()
  }else walkKitSetNotice(walkInspectText(a));
  return true
 }
 if(k.tool==='torch'){
  const p=a.target,key=fieldTileKey(p.x,p.z),already=k.torch.has(key);
  if(already)k.torch.delete(key);else k.torch.set(key,{x:p.x,z:p.z,realm:R()});
  k.strikeAt=performance.now();lastDynamic=0;if(!already)worldSound('place',p,.38);
  walkKitSetNotice(already?'Torch removed.':'Torch placed · temporary while walking.');
 }else{
  const plan=a.plan,now=performance.now();
  if(!k.pending){k.pending={key:plan.key,at:now};walkKitSetNotice('Tile marked; use Dig to confirm.');syncWalkKit(true);return true}
  if(now-k.pending.at<180)return false;
  if(plan.key!==k.pending.key)return false;
  S.terrainEdits??={};S.terrainEdits[plan.key]=plan.to;
  k.undo.push({x:plan.p.x,z:plan.p.z,key:plan.key,height:plan.to,neighbours:plan.neighbours});k.cuts++;k.pending=null;
  finishWalkDig();walkKitSetNotice('Shallow cut complete · no resources gained.');
  k.strikeAt=performance.now();worldSound('place',plan.p,.68);
 }
 syncWalkKit(true);return true
}
function walkKitUndo(){
 if(!walkKitAvailable()||!player.kit.open||player.kit.tool!=='pick')return false;
 const k=player.kit,cut=k.undo.at(-1);
 if(!cut)return false;
 const reason=walkTileProtection(cut)||(!Object.is(S.terrainEdits?.[cut.key],cut.height)||walkDigNeighbours(cut.x,cut.z).some((h,i)=>h!==cut.neighbours[i])?'The ground changed after this cut.':'');
 if(reason){walkKitSetNotice(reason);return false}
 delete S.terrainEdits[cut.key];k.undo.pop();k.cuts--;k.pending=null;
 finishWalkDig();walkKitSetNotice('Last cut restored.');syncWalkKit(true);return true
}
function walkKitKey(e,key){
 if(!walkKitAvailable()||e.altKey||e.ctrlKey||e.metaKey)return false;
 const keymap={t:toggleWalkKit,'1':()=>equipWalkTool('inspect'),'2':()=>equipWalkTool('pick'),'3':()=>equipWalkTool('torch'),e:walkKitUse,u:walkKitUndo};
 if(key!=='t'&&!player.kit.open||!Object.hasOwn(keymap,key))return false;
 e.preventDefault();if(!e.repeat)keymap[key]();return true
}
function attachWalkKit(panel){
 const toggle=document.createElement('button');toggle.type='button';toggle.id='walkKitToggle';toggle.hidden=true;toggle.textContent='Tools';
 toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','walkKitPanel');toggle.setAttribute('aria-keyshortcuts','T');
 $('playerActions').append(toggle);
 const kit=document.createElement('section');kit.id='walkKitPanel';kit.hidden=true;kit.setAttribute('aria-label','First-person tools');
 kit.innerHTML='<div class="walk-kit-info"><span id="walkKitAim"></span><small id="walkKitSupply"></small></div>'+
  '<div class="walk-kit-row"><div class="walk-kit-slots" role="group" aria-label="Equip a tool">'+[['inspect','Inspect','1'],['pick','Pickaxe','2'],['torch','Torch','3']].map(([id,label,key])=>
  '<button type="button" data-walk-tool="'+id+'" aria-keyshortcuts="'+key+'" aria-pressed="false" title="'+label+' · '+key+'"><kbd aria-hidden="true">'+key+'</kbd>'+walkKitIcons[id]+'<span>'+label+'</span></button>').join('')+
  '</div><div class="walk-kit-actions" role="group" aria-label="Use equipped tool"><button type="button" id="walkKitUse" aria-keyshortcuts="E" title="Use · E"><kbd aria-hidden="true">E</kbd><span id="walkKitUseLabel">Use</span></button><button type="button" id="walkKitUndo" aria-keyshortcuts="U" title="Undo last cut · U" hidden>Undo</button></div></div>'+
  '<span id="walkKitNotice" class="walk-kit-notice" role="status" aria-live="polite"></span>';
 const held=document.createElement('canvas');held.id='walkHeldTool';held.hidden=true;held.setAttribute('aria-hidden','true');
 panel.append(kit,held);
 const press=fn=>()=>{focusWalkWorld();fn()};
 toggle.onclick=press(toggleWalkKit);$('walkKitUse').onclick=press(walkKitUse);$('walkKitUndo').onclick=press(walkKitUndo);
 for(const button of kit.querySelectorAll('[data-walk-tool]'))button.onclick=press(()=>equipWalkTool(button.dataset.walkTool))
}
function drawWalkKitAim(g,project){
 const k=player?.kit;if(!walkKitAvailable()||!k?.open||k.tool==='inspect')return;
 const p=k.aim?.target;if(!p||k.aim.reason)return;
 const Y=(p.h??ground(p.x,p.z))+.036,margin=k.aim.torch?.21:.39;
 const points=[[-margin,-margin],[margin,-margin],[margin,margin],[-margin,margin]].map(([x,z])=>project([p.x+x,Y,p.z+z]));
 if(points.some(q=>!q))return;
 g.save();g.beginPath();g.lineCap='round';g.lineJoin='round';
 for(let i=0;i<4;i++){
  const q=points[i],a=points[(i+3)%4],b=points[(i+1)%4];
  const la=Math.hypot(a[0]-q[0],a[1]-q[1]),lb=Math.hypot(b[0]-q[0],b[1]-q[1]);
  if(la<4||lb<4)continue;
  const da=Math.min(.24,14/la),db=Math.min(.24,14/lb);
  g.moveTo(q[0]+(a[0]-q[0])*da,q[1]+(a[1]-q[1])*da);
  g.lineTo(q[0],q[1]);g.lineTo(q[0]+(b[0]-q[0])*db,q[1]+(b[1]-q[1])*db)
 }
 g.strokeStyle='#17211bcf';g.lineWidth=3.8;g.stroke();
 g.strokeStyle=k.pending?'#ffdc87':'#eedfbcba';g.lineWidth=k.pending?1.8:1.45;g.stroke();g.restore()
}
function walkTorchVisuals(){
 const k=player?.kit;if(!k?.torch.size)return [];
 if(k.torchRevision!==navRevision){
  k.torchRevision=navRevision;
  for(const [key,q] of k.torch)if(q.realm!==R()||wet(q.x,q.z)||blocked(q.x,q.z)||roadLookup().roads.has(q.x+','+q.z))k.torch.delete(key)
 }
 return [...k.torch.values()];
}
function drawWalkTorches(now){
 if(!player?.kit?.torch.size)return;
 for(const p of walkTorchVisuals()){
  const y=ground(p.x,p.z),h=.15+Math.sin(now*9+p.x+p.z)*.035;
  yOffset=0;cube(p.x,y+.01,p.z,.23,.060,.23,'#72634b');
  cube(p.x,y+.061,p.z,.082,.68,.082,'#9b6b3d');
  cube(p.x,y+.67,p.z,.122,.105,.122,'#463a31');
  cube(p.x,y+.77,p.z,.12,h,.115,'#eb873e','#ffcb62');
  cube(p.x-.017,y+.79,p.z,.059,h*.66,.068,'#ffe19d');
 }
}

// The held item is a small camera-space voxel mesh, not a menu icon pasted over the scene.
// Paint in its own canvas so it cannot intersect world geometry, cast a floating shadow or require a second GL context.
const walkViewBlocks={
  hand:[
    [.36,-.27,.11,.31,.43,.24,'#344838',.80],
    [.27,-.18,.07,.259,.10,.228,'#657349',.80],
    [.25,-.17,.05,.257,.055,.229,'#aa8554',.80],
    [.15,-.10,.015,.22,.24,.19,'#684a35',.76],
    [.032,-.016,-.019,.224,.202,.193,'#835e40',.57],
    [-.047,.061,-.052,.111,.085,.159,'#bc8b5c',.31],
    [.024,.005,-.111,.172,.109,.052,'#ad7e54',.44],
    [.033,-.042,-.133,.143,.047,.035,'#c09562',.44],
  ],
  pick:[
    [0,.122,.012,.076,.641,.082,'#8f653d',.06],
    [-.014,.168,-.026,.029,.50,.014,'#bc8e59',.06],
    [.013,-.191,.012,.105,.087,.105,'#544230',.06],
    [-.016,.396,.022,.297,.091,.122,'#84948f',.06],
    [-.156,.362,.02,.151,.084,.100,'#73847f',.28],
    [-.229,.332,.015,.071,.063,.072,'#b5beb0',.52],
    [.112,.385,.027,.124,.087,.107,'#6d7f7e',-.24],
    [.181,.356,.021,.065,.071,.074,'#b5beb0',-.44],
    [-.027,.365,-.042,.068,.103,.021,'#62736d',.06],
    [-.039,.361,-.054,.024,.023,.013,'#c3aa73',.06],
    [-.006,.280,.014,.097,.061,.103,'#4b4536',.06],
    [-.021,.289,-.043,.042,.018,.012,'#998261',.06],
  ],
  torch:[
    [-.01,.112,.012,.088,.579,.088,'#8c5e37',.10],
    [-.031,.09,-.032,.023,.48,.017,'#bb8a54',.10],
    [-.021,.301,.012,.117,.123,.120,'#493d32',.10],
    [-.027,.273,.012,.122,.036,.123,'#9d774f',.10],
    [-.033,.350,.013,.137,.045,.128,'#6b5140',.10],
  ]
};
const walkViewColors=new Map();
let walkViewDrawAt=-Infinity,walkViewCtx=null,walkReducedMotion=null;
function drawWalkViewModel(now){
 const surface=$('walkHeldTool'),k=player?.kit;
 if(!surface||surface.hidden||!k||k.tool==='inspect'||now-walkViewDrawAt<42)return;
 walkViewDrawAt=now;
 const w=surface.clientWidth,h=surface.clientHeight,dpr=Math.min(1.75,devicePixelRatio||1);
 if(!w||!h)return;
 if(surface.width!==Math.round(w*dpr)||surface.height!==Math.round(h*dpr)){surface.width=Math.round(w*dpr);surface.height=Math.round(h*dpr)}
 const ctx=walkViewCtx??=surface.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const reduced=(walkReducedMotion??=matchMedia('(prefers-reduced-motion: reduce)')).matches;
 const moving=player.moving&&!reduced,walk=player.walkDistance*6.8;
 const strike=reduced?0:Math.sin(Math.PI*clamp((now-(k.strikeAt??-1000))/245,0,1));
 const entry=reduced?0:1-clamp((now-(k.equipAt??-1000))/185,0,1);
 const sway=reduced?0:moving?Math.sin(walk)*.023:Math.sin(now*.0019)*.007;
 const angle=.28-strike*(k.tool==='pick'?.58:.32)+sway*.7,pitch=.12+strike*.16,yaw=-.42+sway*1.1;
 const c=Math.cos(angle),s=Math.sin(angle),cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const moveY=(moving?Math.cos(walk*2)*.014:0)-entry*.17+(reduced?0:clamp(player.vy*.003,-.018,.018));
 const local=(x,y,z)=>{
  const X=x*c-y*s,Y=x*s+y*c,xx=X*cy+z*sy,zz=z*cy-X*sy;
  return [xx,Y*cp-zz*sp,zz*cp+Y*sp]
 };
 const phone=touchGame(),cx=w*(phone?.63:.60),floor=h*(phone?.74:.72),focal=w*(phone?1.23:1.30);
 const polys=[],light=worldLighting().day;
 // Authored fire blocks remain legible even where the arm is lit only by the torch.
 const embers=k.tool==='torch'?[
  [-.044,.409,-.004,.122,.137,.114,'#e98038',.11,1],
  [-.063,.482,.021,.079,.111,.071,'#ffb950',.19,1],
  [-.051,.555,-.001,.039,.070+(!reduced?Math.sin(now*.014)*.016:0),.043,'#ffd881',.25,1],
  [-.021,.401,-.056,.058,.078,.044,'#f4a447',.07,1],
  [-.036,.448,-.066,.032,.069,.033,'#ffe5a6',.11,1]
 ]:[];
 for(const [x,y,z,W,H,D,material,roll,emit=0] of [...walkViewBlocks.hand,...walkViewBlocks[k.tool],...embers]){
  const rc=Math.cos(roll),rs=Math.sin(roll);
  const base=walkViewColors.get(material)||color(material).map(v=>Math.round(v*255));
  if(!walkViewColors.has(material))walkViewColors.set(material,base);
  for(const [normal,quad] of faces){
   const n=local(normal[0]*rc-normal[1]*rs,normal[0]*rs+normal[1]*rc,normal[2]);
   if(n[2]>.12)continue;
   const q=quad.map(([a,b,d])=>{
    const X=(a-.5)*W,Y=(b-.5)*H;
    const v=local(x+X*rc-Y*rs,y+X*rs+Y*rc,z+(d-.5)*D),depth=v[2]+1.31;
    return [cx+(v[0]+sway)*focal/depth,floor-(v[1]+moveY)*focal/depth,depth]
   });
   const area=q.reduce((sum,p,i)=>sum+p[0]*q[(i+1)%4][1]-p[1]*q[(i+1)%4][0],0);
   if(area<.14)continue;
   const shade=emit?.98:(.51+.49*light)*(.65+.34*Math.max(0,n[1]*.69-n[0]*.50-n[2]*.53))+(k.tool==='torch'?.12*(1-light):0);
   polys.push({q,z:q.reduce((v,r)=>v+r[2]*.25,0),rgb:base.map(v=>Math.round(Math.min(255,v*shade)))})
  }
 }
 for(const {q,rgb} of polys.sort((a,b)=>b.z-a.z)){
  ctx.beginPath();q.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();
  ctx.fillStyle='rgb('+rgb.join(',')+')';ctx.fill();
  ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.64;ctx.stroke()
 }
}

function initPlayerControls(){
 canvas.tabIndex=-1;
 const b=document.createElement('button');b.type='button';b.id='playerEnter';b.textContent='Walk around';b.onclick=playerStart;b.classList.add('tool-row');b.dataset.symbol='↟';$('home').after(b);
 const quick=document.createElement('button');quick.type='button';quick.id='playerQuick';quick.textContent='Walk';quick.onclick=playerStart;document.body.append(quick);
 const panel=document.createElement('div');panel.id='playerControls';panel.hidden=true;
 panel.innerHTML='<div class="playerHelp">WASD / arrows · Space jump · Shift run · V camera · T tools · Drag to look</div><div id="playerActions" role="group" aria-label="Walk controls"><button type="button" id="playerView" aria-keyshortcuts="V">First person</button><button type="button" id="playerExit" aria-keyshortcuts="Escape">Exit walk <span aria-hidden="true">✕</span></button></div><div id="playerCrosshair" hidden aria-hidden="true"></div><div id="playerJoystick" aria-label="Movement joystick"><div id="playerThumb"></div></div><button type="button" id="playerJump"><span aria-hidden="true">↑</span> Jump</button>';
 document.body.append(panel);attachWalkKit(panel);
 $('playerExit').onclick=playerStop;$('playerView').onclick=playerToggleView;
 $('playerJump').onpointerdown=e=>{if(e.button===0){e.preventDefault();playerJump()}};
 $('playerJump').onclick=e=>{if(e.detail===0)playerJump()};
 const stick=$('playerJoystick'),thumb=$('playerThumb');
 const move=e=>{
  const r=stick.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.35),y=(e.clientY-r.top-r.height/2)/(r.height*.35),l=Math.max(1,Math.hypot(x,y)),travel=r.width*.29;
  playerStick={x:x/l,y:y/l};thumb.style.transform='translate('+playerStick.x*travel+'px,'+playerStick.y*travel+'px)'
 };
 stick.onpointerdown=e=>{if(!player||playerStickPointer!==null||e.button!==0)return;e.preventDefault();playerStickPointer=e.pointerId;setWalkCapture(stick,e.pointerId);move(e)};
 stick.onpointermove=e=>{if(e.pointerId===playerStickPointer)move(e)};
 stick.onlostpointercapture=e=>endPlayerStick(e.pointerId);
 // A denied lock can leave a mouse drag uncaptured. Release it even if
 // pointer-up occurs over another HUD control instead of over the canvas.
 const released=e=>{endPlayerLook(e.pointerId);endPlayerStick(e.pointerId)};
 document.addEventListener('pointerup',released);
 document.addEventListener('pointercancel',released);
 document.addEventListener('pointerlockchange',()=>{
  endPlayerLook();
  if(document.pointerLockElement===canvas&&!player?.firstPerson)document.exitPointerLock()
 });
 document.addEventListener('keyup',e=>playerKeys.delete(e.key.toLowerCase()));
 window.addEventListener('blur',()=>{playerKeys.clear();endPlayerStick();endPlayerLook()});
}

function loadingStage(text,percent){let status=$('loadingStatus'),bar=$('loadingProgress');if(status)status.textContent=text;if(bar)bar.style.width=percent+'%'}
async function boot(){loadingStage('Reading your saved settlement…',18);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));initPlayerControls();constructionBook();migrateAutomaticBuilders();for(const w of S.workers)migrateGuardBackup(w);$('toast').hidden=true;$('toast').textContent='';S.diagnosticLog=Array.isArray(S.diagnosticLog)?S.diagnosticLog.slice(-300):[];migrateMayorSigns();worldBounds();if(S.townPosition)home();for(let w of S.workers){cancelHerd(w);clearLeisure(w);delete w.idleUntil;delete w.buildLastMove;delete w.dropChoice;delete w.dropRetry}hd=qualityMode!=='Low';$('quality').textContent=graphicsLabel();syncHousing();syncJobs();governance();S.workers.forEach(w=>{ensureIdentity(w);clearWorkerRoute(w);delete w.jobFailures;delete w.jobRetryAt;delete w.waitReason;delete w.idleGoal;delete w.idleUntil;delete w.buildApproach;delete w.buildRouteRevision});if(S.trader)ensureIdentity(S.trader);migrateClearing();lifeInit();riverStoryState();villageMineStory();queueRiverSurvey();let returnReport=settleOffline();saveGame(true);loadingStage('Preparing villagers and interface…',48);renderTabs();renderUI();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));loadingStage('Building terrain and starting graphics…',75);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));try{const started=await tryGPU(true);if(!started){loadingStage('Starting compatibility graphics…',95);const next=makeSoftware();try{primeRenderer(next);switchRenderer(next)}catch(e){next.surface?.remove();throw e}if(!new URLSearchParams(location.search).has('cpu'))showRenderNotice('Compatibility graphics · click FPS for details')}loadingStage('Your settlement is ready',100)}catch(e){console.error(e);$('fatal').style.display='block';$('fatalText').textContent=e.message;return}last=performance.now();requestAnimationFrame(frame);if(document.hidden)visibilityChanged();S.tutorialIntroduced=true;if(shouldShowOfflineRecap(returnReport))window.openLifeReturn();else if(!S.progression.guideWelcome&&!S.progression.tutorialDismissed&&S.day===1&&S.elapsed<1&&!S.harvest)tutorialWelcome()};
const CONSTRUCTION_RANK_PREMIUM=[0,.05,.10,.16,.22,.28];
function constructionSubject(type){return specs[type]?.cat!=='Roads'&&!['wall','gate','redwire','redlamp','lever','civic','hall','townmove'].includes(type)}
let constructionCentersCache=null;
function constructionZone(p,realm){if(realm!=='Overworld')return realm;if(constructionCentersCache?.state!==S||constructionCentersCache.rev!==navRevision)constructionCentersCache={state:S,rev:navRevision,centers:settlementCenters()};return 'Overworld:'+(p?nearest(p,constructionCentersCache.centers)?.id??0:0)}
function constructionBook(){if(S.constructionPricing?.version===1&&S.constructionPricing.completed)return S.constructionPricing.completed;const completed={};S.constructionPricing={version:1,completed};for(const b of S.buildings)if(constructionSubject(b.type)&&b.progress>=1){b.constructionPriceZone=constructionZone(b,b.realm);const key=b.constructionPriceZone+'|'+b.type;completed[key]=(completed[key]||0)+1}return completed}
function countConstructionCompletion(b){if(!constructionSubject(b.type))return;const completed=constructionBook();if(b.constructionPriceZone)return;b.constructionPriceZone=constructionZone(b,b.realm);const key=b.constructionPriceZone+'|'+b.type;completed[key]=Math.max(0,Number(completed[key])||0)+1;costCountCache=null}
function baseConstructionCost(type){return specs[type].baseCost||specs[type].cost}
let costCountCache=null;
function constructionRate(type,p=null,realm=R()){const rank=kingdomState().rank;if(!rank||!constructionSubject(type))return 1;const zone=constructionZone(p,realm),key=zone+'|'+type,history=constructionBook();if(costCountCache?.state!==S||costCountCache.rev!==navRevision||costCountCache.length!==S.buildings.length){const live={},queued={};for(const b of S.buildings)if(constructionSubject(b.type)){const key=constructionZone(b,b.realm)+'|'+b.type;if(b.progress>=1||b.relocating&&b.constructionPriceZone)live[key]=(live[key]||0)+1;else if(b.hp>0&&!b.constructionPriceZone)queued[key]=(queued[key]||0)+1}costCountCache={state:S,rev:navRevision,length:S.buildings.length,live,queued}}const n=Math.max(Number(history[key])||0,costCountCache.live[key]||0)+(costCountCache.queued[key]||0);return !n?1:Math.min(2.25,1+CONSTRUCTION_RANK_PREMIUM[rank]+Math.min(.95,Math.max(0,n-1)*.048))}
function pricedConstructionCost(type,base,p=null,realm=R()){const rate=constructionRate(type,p,realm);return Object.fromEntries(Object.entries(base).map(([k,v])=>[k,Math.round(v*rate+1e-8)]))}
// Build quotes use the current recipe; recorded order refunds and legacy upgrades use their historical basis.
function localConstructionQuote(type,p=null,realm=R()){return pricedConstructionCost(type,specs[type].buildCost||baseConstructionCost(type),p,realm)}
function buildCataloguePoint(){return {x:target[0],z:target[2]}}
function growthPriceLabel(type,p){const rate=constructionRate(type,p);return rate>1?' · Local growth pricing':''}
function realmCottageQuote(realm){return localConstructionQuote('house',null,realm)}
for(let [type,t] of Object.entries(specs)){let base=Object.freeze({...t.cost});Object.defineProperty(t,'buildCost',{value:base});Object.defineProperty(t,'baseCost',{value:t.baseCost||base});Object.defineProperty(t,'cost',{get:()=>pricedConstructionCost(type,base),enumerable:true,configurable:true})}

// Read-only diagnostics for browser QA; no state mutation exposed.

/* Living kingdom systems */
const LIFE_STYLES=[
 ['Founder cottage',0,'#e5d8ba',null],
 ['Thatched hut',0,'#bd9a70','#b99a48'],
 ['Timber lodge',1,'#b78b62','#654b37'],
 ['Stone house',2,'#b1b7af','#576d76'],
 ['Guild townhouse',3,'#e7c5a4','#9d5040'],
 ['Royal residence',4,'#e0d9c5','#625487']
];
const LIFE_VISITORS=[
 ['Mira the architect','Architect',{wood:18,stone:12},{gold:20},2],
 ['Orin the cartographer','Cartographer',{food:15,wood:10},{gold:25},null],
 ['Elara the scholar','Scholar',{food:20,gold:15},{emerald:2},null],
 ['Bram the mason','Master mason',{stone:35,wood:15},{gold:35},3],
 ['Saffron the merchant','Merchant',{wood:25,food:20},{gold:50},null]
];
const LIFE_PROJECTS=[
 ['Great Reserve',1,[{wood:60,stone:40},{food:120,gold:40},{food:180,gold:80}],150,'Keeper of the Harvest'],
 ['Royal Road Commission',2,[{stone:80,wood:40},{stone:120,gold:70},{stone:180,gold:110}],250,'Master of Roads'],
 ['Grand Academy',3,[{wood:100,stone:80},{gold:140,planks:35},{gold:250,emerald:4}],400,'Patron of Knowledge'],
 ['Pact of the Realms',4,[{gold:150,food:100},{gold:250,wood:100},{gold:400,emerald:6}],600,'Unifier of Realms'],
 ['Imperial Legacy',5,[{stone:240,wood:160},{gold:500,ore:80},{gold:800,emerald:10}],1000,'Legend of Blockshire']
];
function life(){let l=S.living??={};l.styles??=[0];l.style??=0;l.visitors??=[];l.visits??=0;l.prices??={};l.pressure??={};l.projects??={};l.reputation??={};l.journal??=[];l.reports??=[];return l}
function lifeLog(message){let l=life();l.journal.unshift({day:S.day,message});l.journal=l.journal.slice(0,80)}
function lifeUnlockStyle(i){let l=life();if(!LIFE_STYLES[i]||l.styles.includes(i))return false;l.styles.push(i);lifeLog('Blueprint discovered: '+LIFE_STYLES[i][0]);return true}
const VILLAGE_REWARD_STYLE=2;
// Mix eligible designs in each realm, including queued cottages. The selected
// design belongs to the new order, not the player's manual build preference.
function delegatedCottageStyle(realm){
 const rank=kingdomState().rank,available=life().styles.filter(i=>LIFE_STYLES[i]&&LIFE_STYLES[i][1]<=rank);
 const counts=new Map(available.map(i=>[i,0]));
 for(const b of S.buildings){
  const i=b.style??0;
  if(b.type==='house'&&b.realm===realm&&b.hp>0&&counts.has(i))counts.set(i,counts.get(i)+1);
 }
 return available.sort((a,b)=>counts.get(a)-counts.get(b)||a-b)[0]??0;
}
function villageBlueprintReward(){
 const name=LIFE_STYLES[VILLAGE_REWARD_STYLE][0],owned=life().styles.includes(VILLAGE_REWARD_STYLE);
 return '<h3>Blueprint reward</h3><p>'+name+' · '+(owned?'Already in your blueprint collection':kingdomState().rank>=1?'Ready to claim':'Proclaim Village rank to unlock')+'</p>'+
 (owned?lifeButton('View cottage styles','openLifeBlueprints()'):lifeButton('Claim '+name+' blueprint','claimVillageBlueprint()',kingdomState().rank<1));
}
window.claimVillageBlueprint=()=>{
 if(kingdomState().rank<1||!lifeUnlockStyle(VILLAGE_REWARD_STYLE))return;
 saveGame(true);window.openStoryQuest('village');toast(LIFE_STYLES[VILLAGE_REWARD_STYLE][0]+' blueprint collected · Build → Cottage');
};
function lifeChest(){let i=LIFE_STYLES.findIndex((s,i)=>!life().styles.includes(i)&&s[1]<=kingdomState().rank+1);return i>=0&&lifeUnlockStyle(i)?LIFE_STYLES[i][0]:''}
function lifeCard(title,body){return '<section class="life-card"><h3>'+title+'</h3>'+body+'</section>'}
function lifeButton(label,fn,disabled=false){return '<button '+(disabled?'disabled ':'')+'onclick="'+fn+'">'+label+'</button>'}
function lifeBack(){return lifeButton('‹ Chronicle','openLivingKingdom()')}
window.lifeChooseStyle=(i,fromBuild=false)=>{if(!availableCottageStyles().includes(i))return;life().style=i;saveGame(true);renderTiles(true);window.openLifeBlueprints(fromBuild)};
window.backFromCottageStyles=()=>{closeModal();window.gameHUD?.open('build')};
function availableCottageStyles(){
 const rank=kingdomState().rank,owned=life().styles;
 return LIFE_STYLES.map((_,i)=>i).filter(i=>(i===0||owned.includes(i))&&LIFE_STYLES[i][1]<=rank);
}
function cottagePlacementStyle(){return pendingCottageStyle??life().style}
function cottageThumbnail(i){
 return '<span class="cottage-model" aria-hidden="true" style="--model-x:'+((i%3)*50)+'%;--model-y:'+Math.floor(i/3)*100+'%"></span>';
}
function openCottageStylePicker(){
 cottagePickerFromBuild=document.body.dataset.hudPanel==='build'||$('buildDock').classList.contains('mobile-open');
 const designs=availableCottageStyles();
 modal('<h1>Choose a cottage</h1><p>Same materials, different looks. Choose a design to place.</p><div class="cottage-card-grid">'+
 designs.map(i=>'<button class="cottage-choice" type="button" onclick="placeCottageStyle('+i+')">'+cottageThumbnail(i)+'<b>'+escapeText(LIFE_STYLES[i][0])+'</b></button>').join('')+
 '</div><button type="button" onclick="closeModal()">'+(cottagePickerFromBuild?'‹ Back to Build':'Cancel')+'</button>',{kind:'cottage-picker'});
}
window.placeCottageStyle=i=>{
 if(!availableCottageStyles().includes(i))return;
 if(techLocked('house')||buildLimit('house')||!can(localConstructionQuote('house',buildCataloguePoint()))){closeModal();inspectBlueprintRequirements('house');return}
 cottagePickerFromBuild=false;modalReturnPanel='';closeModal();window.choose('house',i);
};
window.openLifeBlueprints=(fromBuild=false)=>{
 const l=life(),eligible=availableCottageStyles();
 modal('<h1>Blueprint collection</h1><p>Discover designs in chests, specialist commissions and the Become a Village quest. Set a default here, or choose a one-off design in Build.</p><div class="cottage-card-grid">'+
 LIFE_STYLES.map((s,i)=>{
  const known=i===0||l.styles.includes(i),available=eligible.includes(i),selected=known&&available&&l.style===i;
  return '<section class="cottage-collection-card">'+(known?cottageThumbnail(i):'<span class="cottage-model-placeholder" aria-hidden="true">?</span>')+
   '<h3>'+escapeText(known?s[0]:'Undiscovered design')+'</h3><small>'+(known?(selected?'Selected default':available?'Available':'Collected · requires '+RANKS[s[1]].name):'Not yet collected')+'</small>'+
   (available&&!selected?lifeButton('Set as default','lifeChooseStyle('+i+','+fromBuild+')'):'')+'</section>';
 }).join('')+'</div>'+(fromBuild?lifeButton('‹ Back to Build','backFromCottageStyles()'):lifeBack()),{kind:'cottage-collection'});
};
function lifeVisit(t){if(t.lifeRegistered)return;t.lifeRegistered=true;if(kingdomState().rank<1)return;let l=life(),i=l.visits++%LIFE_VISITORS.length,v=LIFE_VISITORS[i];t.specialist=v[1];if(!l.visitors.some(x=>x.type===i&&!x.done)){l.visitors.unshift({id:S.seq++,type:i,day:S.day,done:false});l.visitors=l.visitors.filter((x,i)=>!x.done||i<30);lifeLog(v[0]+' arrived and left a commission.');toast(v[0]+' is visiting. See the Chronicle.')}}
window.lifeCommission=id=>{let x=life().visitors.find(x=>x.id===id&&!x.done),v=x&&LIFE_VISITORS[x.type];if(!v||!can(v[2]))return;pay(v[2]);for(let [k,n] of Object.entries(v[3]))add(k,n);if(v[4]!==null)lifeUnlockStyle(v[4]);x.done=true;lifeLog(v[0]+' commission completed.');saveGame(true);window.openLifeVisitors()};
window.openLifeVisitors=()=>modal('<h1>Travelling specialists</h1><p>Specialists arrive alongside travelling traders from Village rank. Commissions remain available after departure, with no deadline.</p>'+(life().visitors.map(x=>{let v=LIFE_VISITORS[x.type];return lifeCard(v[0],'<p>Visited day '+x.day+' · '+v[1]+'</p><p>'+costText(v[2])+' → '+costText(v[3])+(v[4]!==null?' · '+LIFE_STYLES[v[4]][0]+' blueprint':'')+'</p>'+lifeButton(x.done?'Completed':'Fulfil commission','lifeCommission('+x.id+')',x.done||!can(v[2])))}).join('')||'<p>No specialists have visited yet.</p>')+lifeBack());
function lifeRep(c){let p=settlementResidents(c.id).filter(w=>w.hp>0),b=settlementBuildings(c.id),n=types=>b.filter(x=>types.includes(x.type)).length,h=p.length?p.reduce((a,w)=>a+(needs(w).happiness||0),0)/p.length:0;return {Prosperity:Math.round(clamp(n(['market','warehouse','forge','sawmill','bakery'])*9+p.length*2,0,100)),Hospitality:Math.round(clamp(h*.55+n(['park','tavern','clinic','house'])*4,0,100)),Defence:Math.round(clamp(n(['tower','ballista','barracks','gate'])*12+p.filter(w=>['Guard','Archer'].includes(w.role)).length*5,0,100)),Craftsmanship:Math.round(clamp(n(['forge','lumber','weaver','tailor','library','school','mine'])*10,0,100))}}
function lifeRepLabel(r){let [k,v]=Object.entries(r).sort((a,b)=>b[1]-a[1])[0];return v<25?'Emerging settlement':({Prosperity:'Trading hub',Hospitality:'Welcoming community',Defence:'Fortified stronghold',Craftsmanship:'Craft centre'})[k]}
window.openLifeReputation=()=>modal('<h1>Settlement reputations</h1><p>Each settlement earns its own reputation through local residents, buildings and services.</p>'+settlementCenters().map(c=>{let r=lifeRep(c);return lifeCard(escapeText(c.name),'<p>'+lifeRepLabel(r)+'</p>'+Object.entries(r).map(([k,v])=>'<p>'+k+' · '+v+'/100</p><div class="meter"><i style="width:'+v+'%"></i></div>').join(''))}).join('')+lifeBack());
function lifePrice(k){let l=life();return clamp((l.prices[k]||1)+(l.pressure[k]||0),.65,1.6)}
function lifeMarketDay(){let l=life(),p=Math.max(1,S.workers.length);for(let k of ['wood','stone','food','ore','redstone','arrows','gear','quartz','emerald']){let target=k==='food'?p*6:k==='wood'||k==='stone'?Math.max(30,p*4):Math.max(8,p);let stock=(S.r[k]||0)/target,season=k==='food'?(seasonName()==='Winter'?.18:seasonName()==='Autumn'?-.1:0):0;l.prices[k]=clamp(.72+.68/(.6+stock)+season,.7,1.5);l.pressure[k]=(l.pressure[k]||0)*.5}}
function lifeQuote(a){let buy=a[1]==='gold',k=buy?a[3]:a[1],rep=clamp(life().reputation[0]?.Prosperity||0,0,TRADE_REPUTATION_LIMIT),price=Math.max(1,Math.round((buy?a[2]:a[4])*lifePrice(k)*(buy?1-rep*.001:1+rep*.001)));return buy?['Buy '+a[4]+' '+a[3],'gold',price,a[3],a[4]]:[a[0],a[1],a[2],'gold',price]}
function lifeTrade(k,buy,n){let l=life();l.pressure[k]=clamp((l.pressure[k]||0)+(buy?1:-1)*n*.003,-.2,.2)}
window.openLifeEconomy=()=>modal('<h1>Living economy</h1><p>Market prices respond to stock levels, seasons and recent trading. Capital prosperity improves your offers.</p>'+['wood','stone','food','ore','redstone','gear','arrows','quartz','emerald'].map(k=>lifeCard(k,'<p>'+Math.round(lifePrice(k)*100)+'% of standard price · '+(lifePrice(k)>1.1?'Scarce':lifePrice(k)<.9?'Surplus':'Stable')+'</p>')).join('')+lifeButton('Trading post','openTrader()')+lifeBack());
function lifeLandmark(d){return ['','Ancient stone arch','Forgotten sacred well','Ruined watchtower'][d.landmark]||'Ancient ruins'}
function lifeLandmarkCost(d){return [{},{stone:35,wood:15},{stone:25,wood:10},{stone:50,wood:20,gold:15}][d.landmark]||{}}
const RUIN_WORK_SECONDS=12;
let riverRuinPlanner=null,riverRuinSurveySites=null,riverSurveyTimer=null;
function riverStoryState(){
 if(S.riverStory?.revision!==2)S.riverStory={...S.riverStory,revision:2,grandfathered:
  (S.progression?.chapter||0)>1||kingdomState().rank>=2};
 return S.riverStory
}
function riverStoryComplete(){
 const d=riverRuin(),state=riverStoryState();
 return !!(d?.restored||d?.dismantled||state.grandfathered||state.terrainRecovery)
}
function riverRuin(){return discoveries().find(d=>d.riverRuin===true&&d.realm==='Overworld')}
function newRiverWorkUnlocked(){return !!globalCivic()&&kingdomState().rank>=1&&!villageMineRequired()}
function waterCrossed(origin,route){
 let last=origin;
 for(const p of route||[]){
  const n=Math.max(1,Math.ceil(dist2(last,p)*5));
  for(let i=0;i<=n;i++){
   const x=Math.round(last.x+(p.x-last.x)*i/n),z=Math.round(last.z+(p.z-last.z)*i/n);
   if(wet(x,z)&&bridgeAt(x,z))return true
  }
  last=p
 }
 return false
}
function riverTownApproach(){
 const home=townPosition(),points=[[0,2.6],[-2,2.6],[2,2.6],[0,-2.6],[-2,-2.6],[2,-2.6],[-3.2,0],[3.2,0]];
 for(const r of [4,5,6])for(let i=0;i<8;i++)points.push([Math.cos(i*Math.PI/4)*r,Math.sin(i*Math.PI/4)*r]);
 return points.map(([x,z])=>townLocal(x,z,home)).find(p=>own(p.x,p.z)&&walkable(p.x,p.z))||null
}
function riverRuinPlan(fixed=null){
 if(R()!=='Overworld')return null;
 if(riverRuinPlanner?.state===S&&riverRuinPlanner.rev===navRevision&&riverRuinPlanner.fixed===fixed)return riverRuinPlanner.plan;
 const home=townPosition(),origin=riverTownApproach(),nearTown=tile(home.x,home.z);
 if(!origin){riverRuinPlanner={state:S,rev:navRevision,fixed,plan:null};return null}
 let starts;
 if(riverRuinSurveySites?.state===S&&riverRuinSurveySites.rev===navRevision&&riverRuinSurveySites.fixed===fixed)starts=riverRuinSurveySites.starts;
 else{
  starts=[];
  const bounds=22,resources=makeNodes(R()).filter(n=>n.type!=='animals'&&!resourceHidden(n));
  const populated=new Set(resources.filter(n=>!S.depleted[n.id]||n.type==='wood'&&growStage(n)>0).map(n=>n.x+','+n.z)),trees=new Set(resources.filter(n=>n.type==='wood').map(n=>n.x+','+n.z));
  const entrances=buildings().filter(b=>b.hp>0&&!NO_FRONT_DOOR.has(b.type)).flatMap(b=>[buildingEntrance(b,.68),...entranceRoadTiles(b)]);
  const occupied=new Set(discoveries().filter(d=>d.realm==='Overworld'&&!d.dismantled).map(d=>d.x+','+d.z));
  const plotAvailable=p=>own(p.x,p.z)||[...S.owned.Overworld,nearTown].some(k=>{
   const [cx,cz]=tilecenter(k),[x,z]=tilecenter(tile(p.x,p.z));return Math.abs(x-cx)+Math.abs(z-cz)===16
  });
  const riverSide=(x,z)=>z-river(x)>0?1:-1;
  const started=new Set(buildings().filter(b=>b.hp>0&&isBridge(b.type)).map(b=>b.x+','+b.z));
  const key=p=>p.x+','+p.z;
  const deck=p=>bridgeAt(p.x,p.z)||started.has(key(p));
  const landing=(p,dx,dz)=>[[dx,dz],[dz,-dx],[-dz,dx]].map(([a,b])=>({x:p.x+a,z:p.z+b}))
   .filter(q=>inside(q.x,q.z)&&!wet(q.x,q.z)&&walkable(q.x,q.z)&&Math.abs(ground(q.x,q.z)-ground(p.x,p.z))<=1.05).length;
  const previous=fixed?.bridgeHint&&fixed.bridgeBank;

  for(let x=Math.floor(home.x)-bounds;x<=home.x+bounds;x++)for(let z=Math.floor(home.z)-bounds;z<=home.z+bounds;z++){
   const near={x,z};
   if(!inside(x,z)||wet(x,z)||!walkable(x,z)||!plotAvailable(near))continue;
   for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
    if(!inside(x+dx,z+dz)||!wet(x+dx,z+dz))continue;
    let len=1;while(len<=10&&inside(x+dx*len,z+dz*len)&&wet(x+dx*len,z+dz*len))len++;
    const bank={x:x+dx*len,z:z+dz*len};
    if(len>10||!inside(bank.x,bank.z)||!walkable(bank.x,bank.z)||wet(bank.x,bank.z))continue;
    if(riverSide(x,z)!==riverSide(home.x,home.z)||riverSide(x,z)===riverSide(bank.x,bank.z))continue;
    const water=[];for(let i=1;i<len;i++)water.push({x:x+i*dx,z:z+i*dz});
    // Keep the recommended bridge physically available after claiming nearby plots.
    if(!water.every(p=>plotAvailable(p)&&(deck(p)||!blocked(p.x,p.z)&&!populated.has(key(p)))))continue;
    const nearLanding=landing(near,-dx,-dz),farLanding=landing(bank,dx,dz);
    if(!nearLanding||!farLanding)continue;
    const rise=Math.abs(ground(near.x,near.z)-ground(bank.x,bank.z)),slope=(river(x+2)-river(x-2))/4;
    // Align with the bank normal, not the long axis of the river.
    const skew=dx?1/Math.sqrt(1+slope*slope):Math.abs(slope)/Math.sqrt(1+slope*slope);
    const heads=[water,water.slice().reverse()].map(l=>{
     const stop=l.findIndex(p=>!deck(p));return stop<0?l.length:stop
    });
    const begun=Math.max(heads[0]+(deck(near)?.5:0),heads[1]+(deck(bank)?.5:0)),existing=water.every(p=>bridgeAt(p.x,p.z));
    const retained=!!(previous&&fixed.bridgeHint.x===near.x&&fixed.bridgeHint.z===near.z&&previous.x===bank.x&&previous.z===bank.z);
    const destinations=fixed?[fixed]:[3,2,4,5].flatMap(inset=>[0,-1,1].map(side=>({x:bank.x+dx*inset+dz*side,z:bank.z+dz*inset-dx*side})));
    for(const far of destinations){
     if(fixed&&(dist2(bank,far)>13||(far.x-bank.x)*dx+(far.z-bank.z)*dz<-.1))continue;
     if(!inside(far.x,far.z)||wet(far.x,far.z)||!walkable(far.x,far.z)||!segmentClear(bank.x,bank.z,far.x,far.z))continue;
     const farPlot=tile(far.x,far.z),footprint=footprintCells(far.x,far.z,2.25);
     if(!fixed&&(!validPlot(farPlot)||!plotAvailable(far)||footprint.some(p=>tile(p.x,p.z)!==farPlot)))continue;
     if(!fixed&&(footprint.some(p=>{const k=p.x+','+p.z;return wet(p.x,p.z)||blocked(p.x,p.z)||populated.has(k)||occupied.has(k)||pathAt(p.x,p.z)})||
        discoveries().some(d=>d.realm==='Overworld'&&!d.dismantled&&dist2(d,far)<2)||
        entrances.some(p=>dist2(p,far)<1.4)))continue;
     const foliage=[...footprintCells(far.x,far.z,5)].filter(p=>trees.has(p.x+','+p.z)).length;
     const unseen=water.filter(p=>!own(p.x,p.z)).length;
     const claims=new Set(water.filter(p=>!own(p.x,p.z)).map(p=>tile(p.x,p.z)));
     const extra=[...claims].reduce((cost,k)=>cost+territoryCost(k),0);
     const aligned=own(far.x,far.z)||claims.has(farPlot);
     const landingCost=(6-nearLanding-farLanding)*.7+rise*3;
     const alignment=fixed?Math.abs((far.x-bank.x)*dz-(far.z-bank.z)*dx):0;
     starts.push({near,bank,far,water,existing,begun,retained,
      score:dist2(near,origin)*.42+dist2(far,home)*.35+dist2(bank,far)*1.1+alignment*.6+
       len*2.25+skew*6+landingCost+foliage*.9+unseen*.25+claims.size*7+extra*.018+(aligned?0:3)-(retained?1.4:0)});
    }
   }
  }
  starts.sort((a,b)=>Number(b.existing)-Number(a.existing)||Number(b.begun>0)-Number(a.begun>0)||b.begun-a.begun||a.score-b.score);
  // Vary crossings before trying multiple footprints on the same bank.
  const distinct=new Set();
  starts=starts.filter(p=>{const key=p.near.x+','+p.near.z+'>'+p.bank.x+','+p.bank.z;if(distinct.has(key))return false;distinct.add(key);return true});
  riverRuinSurveySites={state:S,rev:navRevision,fixed,starts,index:0};
 }
 let plan=null;
 // Sequential short queue: surveys cannot monopolize the shared route worker.
 {
  const survey=riverRuinSurveySites;
  while(survey.index<starts.length){
   const p=starts[survey.index],dry=requestLandRoute(origin,p.near);
   if(!dry?.done)return null;
   if(!dry.result?.final||waterCrossed(origin,dry.result.route)){survey.index++;continue}
   const other=requestLandRoute(origin,p.far,55);
   if(!other?.done)return null;
   if(other.result?.final&&!waterCrossed(origin,other.result.route)||p.existing&&!other.result?.final){survey.index++;continue}
   if(fixed){
    const finish=requestLandRoute(p.bank,fixed,18);
    if(!finish?.done)return null;
    if(!finish.result?.final||waterCrossed(p.bank,finish.result.route)){survey.index++;continue}
   }
   plan=p;break
  }
 }
 riverRuinPlanner={state:S,rev:navRevision,fixed,plan};
 return plan
}
function riverSurveySettled(){return riverRuinPlanner?.state===S&&riverRuinPlanner.rev===navRevision}
function riverSuggestionStable(d){
 return d&&(d.restored||d.dismantled||d.work||mode&&isBridge(mode)||riverBankMarkerUntil>performance.now()&&riverMarkerState===S);
}
function queueRiverSurvey(){
 if(R()!=='Overworld'||riverSurveyTimer!==null)return;
 const world=S,d=riverRuin()||null;
 if(riverSuggestionStable(d)||riverSurveySettled()&&riverRuinPlanner.fixed===d)return;
 if(d&&ruinAccess(d)==='ready')return; // A usable player-built crossing already wins.
 function run(){
  riverSurveyTimer=null;
  if(R()!=='Overworld'||S!==world||(riverRuin()||null)!==d||riverSuggestionStable(d))return;
  const plan=riverRuinPlan(d);
  if(plan){
   if(!d){finishRiverRuinSurvey(plan);riverRuinPlanner.fixed=riverRuin();renderUI();return}
   if(!plan.retained){d.bridgeHint=plan.near;d.bridgeBank=plan.bank;d.bridgeWater=plan.water;saveGame(true);renderUI()}
   return
  }
  if(!riverSurveySettled())riverSurveyTimer=setTimeout(run,90);
 }
 riverSurveyTimer=setTimeout(run,0);
}
// Only the quest remembers guidance. Access, orders and work still require a fresh route.
const riverQuestGuidance=new WeakMap();
function riverQuestPlan(d){
 if(!d)return {action:'riverRuin',label:'View river quest',detail:riverSurveySettled()?'No safe site found':'Surveying for a crossing',steps:'Survey the riverbanks to find a usable route.'};
 if(d.work)return {action:'riverRuin',label:'View ruin work',detail:'Builders are on the job',steps:'Your Builders must reach the ruin before work begins.'};
 if(R()!=='Overworld')return {action:'riverRuin',label:'View river quest',detail:'Return to the Overworld',steps:'The watchtower is in the Overworld.'};
 const access=ruinAccess(d),water=d.bridgeWater||[];
 const bridges=navData().riverBridges??=S.roads.filter(r=>r.realm==='Overworld'&&r.type==='bridge'&&wet(r.x,r.z))
  .map(r=>r.x+','+r.z).join('|');
 const last=riverQuestGuidance.get(d);
 const refreshing=access==='checking'&&bridges&&last?.state===S&&last.bridges===bridges;
 if(access!=='checking')riverQuestGuidance.set(d,{state:S,bridges,access});
 const checking='Checking whether an existing crossing reaches the watchtower.';
 if(access==='ready'||refreshing&&last.access==='ready')
  return {action:'riverFind',label:'Locate ruin',detail:'Restore or salvage the ruin',
   steps:access==='ready'?'The bridge is usable. Locate the ruin and assign Builders to restore it or recover the materials.':checking};
 if(riverSurveySettled()&&riverRuinPlanner.fixed===d&&!riverRuinPlanner.plan)
  return {action:'riverRuin',label:'View river quest',detail:access==='far'?'Route is too far from the village':'No safe suggested crossing',
   steps:'No suitable nearby line is available at the moment. Clear the riverbank approaches, or build another usable crossing. The ruin stays where it is.'};
 if(access==='far')return {action:d.bridgeHint?'riverBank':'riverRuin',label:d.bridgeHint?'Locate a shorter crossing':'View river quest',detail:'Route is too far from the village',
  steps:'The bridge is walkable, but the route travels more than about '+MAX_RUIN_OUTSIDE+' blocks outside claimed land. Use a closer crossing or extend the village along the route.'};
 // Recompute claims, queued tiles and wood from the live crossing even while checking.
 if(access==='checking'&&bridges&&!(refreshing&&last.access==='blocked'&&water.some(p=>!bridgeAt(p.x,p.z))))
  return {action:'riverRuin',label:'View river quest',detail:'Checking the walking route',steps:checking};
 const plots=[...new Set(water.map(p=>tile(p.x,p.z)))].filter(k=>!S.owned.Overworld.includes(k));
 const claim=plots.find(k=>validPlot(k)&&adjacent(k));
 if(claim){
  const cost=territoryCost(claim);
  return {action:'riverPlot',label:'Review crossing plot',detail:'Claim the crossing land · '+cost+' gold',claim,
   steps:'Open the expansion map and select Claim territory · '+cost+' gold on the marked river plot. Nothing is spent until you confirm the claim.'}
 }
 if(plots.length)return {action:'riverBank',label:'Locate crossing',detail:'Connect territory to the crossing',steps:'Claim a neighbouring plot that connects your land to the suggested crossing, or build another usable bridge.'};
 const unseen=water.filter(p=>!bridgeAt(p.x,p.z)),pending=buildings().filter(b=>b.hp>0&&b.progress<1&&isBridge(b.type)&&unseen.some(p=>p.x===b.x&&p.z===b.z)).length;
 if(pending&&pending===unseen.length)return {action:'riverBank',label:'Locate crossing',detail:'Bridge under construction · '+pending+' remaining',
  steps:localAdults().some(workingBuilder)?'Your Builders are finishing the bridge. Wait until it reaches the far bank.':'The crossing is queued. Assign an available villager as Builder, then wait for construction.'};
 if(water.length&&!unseen.length)return {action:'riverBank',label:'Check crossing access',detail:'Bridge built · walking route blocked',steps:'Clear the approaches on both banks or connect another bridge. A completed deck must give villagers a walking route to the ruin.'};
 const cost=(unseen.length-pending)*specs.bridge.cost.wood;
 return {action:d.bridgeHint?'riverBuild':'riverRuin',label:d.bridgeHint?'Choose wood bridge':'View river quest',detail:cost?'Build a bridge · '+cost+' wood':'Build a bridge to the far bank',
  steps:(cost&&S.r.wood<cost?'Gather '+Math.ceil(cost-S.r.wood)+' more wood. ':'')+
   'Open Build → Roads → Wood bridge. Draw from the suggested crossing to the marked far bank, confirm Build, and assign a Builder. Another usable crossing also counts.'}
}
function riverStoryQuest(q){
 const d=riverRuin(),done=riverStoryComplete(),plan=riverQuestPlan(d);
 return q('riverRuin',1,'Across the River',done,done?'Resolved':plan.detail,plan.steps,plan.action,plan.label)
}
const MAX_RUIN_OUTSIDE=50;
function riverOutsideLength(from,route){
 let outside=0,prev=from;
 for(const p of route||[]){
  const span=dist2(prev,p),parts=Math.max(1,Math.ceil(span*4));
  for(let i=0;i<parts;i++){
   const t=(i+.5)/parts,x=prev.x+(p.x-prev.x)*t,z=prev.z+(p.z-prev.z)*t;
   if(!own(Math.round(x),Math.round(z)))outside+=span/parts
  }
  prev=p
 }
 return outside
}
function ruinAccess(d,from=d?.riverRuin?riverTownApproach():townLocal(0,2.6)){
 if(!from||!d||d.realm!==R()||wet(d.x,d.z)||blocked(d.x,d.z)||!walkable(d.x,d.z))return 'blocked';
 const to={x:d.x,z:d.z},route=requestLandRoute(from,to,d.riverRuin?62:false);
 if(!route?.done)return 'checking';
 const steps=route.result?.route;
 if(!route.result?.final||dist2(steps?.at(-1)||from,to)>.27)return 'blocked';
 if(!d.riverRuin||from?.role==='Builder')return 'ready';
 if(!waterCrossed(from,steps))return 'blocked';
 return !d.work&&riverOutsideLength(from,steps)>MAX_RUIN_OUTSIDE+.5?'far':'ready'
}
function ruinWorkCost(d){return d.riverRuin?{wood:6,stone:12}:lifeLandmarkCost(d)}
function ruinSalvage(d){return d.landmark===3?{stone:12,wood:6}:d.landmark===2?{stone:9,wood:3}:{stone:8,wood:4}}
function ruinWorkerAvailable(w){return workingBuilder(w)&&w.hp>0&&!isChild(w)&&!w.regionalDuty&&!w.clearOrder&&!w.manualOrder&&!w.autoBuild&&!w.sleepState&&!w.carry&&!w.boatTrip&&!w.ferryOrder}
function ruinCrew(d){return workers().filter(w=>ruinWorkerAvailable(w)&&d.work?.crew?.includes(w.id)).slice(0,BUILD_CREW_LIMIT)}
function actionableRuin(id){return discoveries().find(d=>d.id===id&&d.realm===R()&&d.landmark&&!d.dismantled)}
function ruinInspect(d){
 const title=lifeLandmark(d),args=escapeText(JSON.stringify(d.id));
 if(d.restored)return '<div class="inspect-kicker">RESTORED LANDMARK</div><b>'+title+'</b><p>Restored by your builders. The old stonework is now a permanent landmark.</p>'+(d.landmark===3?'<button onclick="viewRuinLookout('+args+')">View from the lookout</button>':'');
 if(d.riverRuin&&!d.work&&!newRiverWorkUnlocked())return '<div class="inspect-kicker">RUINED WATCHTOWER</div><b>'+title+'</b><p>A ruined watchtower across the river. '+(globalCivic()?(kingdomState().rank>=1?'Finish your village mine to begin this quest.':'Proclaim your Village to begin this quest.'):'Complete your Town Hall and proclaim your Village to begin this quest.')+'</p>';
 const access=ruinAccess(d);
 if(d.work){
  const active=ruinCrew(d),verb=d.work.kind==='restore'?'Restoration':'Dismantling';
  let note=access==='checking'?'Checking the walking route…':access!=='ready'?'Paused · restore access to the ruin.':d.work.progress>=1?'Paused · make room in storage for salvage.':!active.length?'Waiting for assigned Builders. Change crew if none return.':'Builders travel to the ruin before work begins.';
  return '<div class="inspect-kicker">RUIN WORK ORDER</div><b>'+verb+' · '+Math.floor(d.work.progress*100)+'%</b><p>'+note+'</p><p>'+active.map(w=>escapeText(w.name)).join(', ')+'</p>'+
   '<button type="button" onclick="openRuinCrew('+args+')">Change builders</button> <button type="button" onclick="cancelRuinWork('+args+')">Cancel work</button>';
 }
 if(access!=='ready')return '<div class="inspect-kicker">RUIN</div><b>'+title+'</b><p>'+ (access==='checking'?'Checking the walking route…':access==='far'?'Route is too far from the village. Use a closer crossing or extend your claimed land.':d.riverRuin?'Build or reconnect a bridge from town to the far bank to reach this ruin.':'This ruin needs a walkable approach before work can start.')+'</p>';
 if(!d.claimed&&!d.riverRuin)return '<div class="inspect-kicker">RUIN</div><b>'+title+'</b><p>Recover the cache before assigning work.</p><p>'+costText(d.reward)+'</p><button class="gold" onclick="claimDiscovery('+args+')">Collect reward</button>';
 return '<div class="inspect-kicker">RUIN · ACCESS OPEN</div><b>'+title+'</b><p>Choose one outcome. Builders must travel here to do the work.</p><p>Restore: '+costText(ruinWorkCost(d))+' → permanent monument and 40 gold.</p><p>Dismantle: removes the ruin → '+costText(ruinSalvage(d))+'.</p>'+
  '<button type="button" onclick="openRuinCrew('+args+',\'restore\')">Restore ruin…</button> <button type="button" onclick="openRuinCrew('+args+',\'dismantle\')">Dismantle ruin…</button>';
}
window.viewRuinLookout=id=>{
 const d=actionableRuin(id);if(!d?.restored||d.landmark!==3)return;
 closeModal();resetTools();stopFollowing();window.gameHUD?.hidePanels();
 target=[d.x,ground(d.x,d.z)+2.2,d.z];distance=13;el=.38;
};
window.openRuinCrew=(id,kind)=>{
 const d=actionableRuin(id);kind=d?.work?.kind||kind;if(!d||d.restored||!['restore','dismantle'].includes(kind)||!d.claimed&&!d.riverRuin||d.riverRuin&&!d.work&&!newRiverWorkUnlocked())return;
 const args=escapeText(JSON.stringify(id)),crew=workers().filter(ruinWorkerAvailable);
 const task=kind==='restore'?'Restore the ruin':'Dismantle the ruin';
 modal('<h1>'+task+'</h1><p>'+ (kind==='restore'?'Cost: '+costText(ruinWorkCost(d))+' · Keep a restored monument and earn 40 gold.':'Removes the landmark · Recover '+costText(ruinSalvage(d))+'.')+'</p><p>Choose up to '+BUILD_CREW_LIMIT+' Builders. If their route closes or they change jobs, work pauses.</p>'+
 (crew.length?crew.map(w=>'<label class="row line"><span>'+escapeText(w.name)+'</span><input type="checkbox" name="ruinCrew" value="'+w.id+'" '+(d.work?.crew?.includes(w.id)?'checked':'')+'></label>').join(''):'<p>No available Builders. Use People to assign one, then return.</p>')+
 '<button class="gold" onclick="confirmRuinCrew('+args+',\''+kind+'\')" '+(!crew.length?'disabled':'')+'>'+(d.work?'Save crew':'Assign builders')+'</button> <button onclick="closeModal()">Back</button>');
};
window.confirmRuinCrew=(id,kind)=>{
 const d=actionableRuin(id);if(!d||d.restored||!['restore','dismantle'].includes(kind)||!d.claimed&&!d.riverRuin||d.riverRuin&&!d.work&&!newRiverWorkUnlocked()||d.work&&d.work.kind!==kind)return false;
 const requested=[...document.querySelectorAll('input[name="ruinCrew"]:checked')].map(el=>+el.value);
 const valid=workers().filter(w=>requested.includes(w.id)&&ruinWorkerAvailable(w)&&!discoveries().some(q=>q!==d&&q.work?.crew?.includes(w.id)));
 if(!valid.length||valid.length>BUILD_CREW_LIMIT)return toast('Choose '+(valid.length?'at most '+BUILD_CREW_LIMIT:'available')+' Builders.');
 const access=ruinAccess(d);if(access!=='ready')return toast(access==='far'?'Route is too far from the village. Use a closer crossing.':'Builders need a clear walking route to the ruin.');
 if(!d.work){const cost=kind==='restore'?ruinWorkCost(d):{};if(!can(cost))return toast('Gather restoration materials first.');pay(cost);d.work={kind,progress:0,crew:[],paid:{...cost}}}
 d.work.crew=valid.map(w=>{clearBuildJob(w);return w.id});
 closeModal();selected={kind:'discovery',id};revealInspector();renderUI();saveGame(true);return true
};
window.cancelRuinWork=id=>{
 const d=actionableRuin(id);if(!d?.work)return;
 for(const w of workers().filter(w=>d.work.crew.includes(w.id)))clearBuildJob(w);
 if(d.work.kind==='restore')for(const [key,amount] of Object.entries(ruinWorkCost(d)))if(d.work.paid?.[key]===amount)add(key,amount);
 delete d.work;toast('Ruin work cancelled. Reserved materials returned or queued for storage.');renderUI();saveGame(true)
};
function ruinBuilderTick(w,dt){
 const d=discoveries().find(d=>d.realm===R()&&d.work?.crew?.includes(w.id));if(!d||!ruinWorkerAvailable(w))return false;
 if(ruinAccess(d)!=='ready'){w.waitReason='Ruin work paused · walking access blocked';return true}
 if(dist2(w,d)>.58){w.waitReason='Walking to the ruin';walk(w,d,dt,false,d.riverRuin?62:false);return true}
 const order=d.work;w.waitReason=order.kind==='restore'?'Restoring the ruin':'Dismantling the ruin';w.workingAt=S.elapsed;
 order.progress=Math.min(1,order.progress+dt/RUIN_WORK_SECONDS);
 if(order.progress<1)return true;
 const result=order.kind==='restore'?{gold:40}:ruinSalvage(d);
 if(!storageFits(result)){w.waitReason='Ruin work complete · make room in storage';return true}
 const paid=d.work;delete d.work;
 if(paid.kind==='restore')d.restored=true;else d.dismantled=true;
 for(const [k,v] of Object.entries(result))add(k,v);
 for(const mate of workers().filter(m=>paid.crew.includes(m.id)))clearBuildJob(mate);
 if(d.dismantled&&selected?.id===d.id)selected=null;
 objectsDirty=true;lastDynamic=0;lifeLog(lifeLandmark(d)+(d.restored?' restored':' dismantled')+'.');saveGame(true);renderUI();
 return true
}
function riverRuinQuestLink(){
 const d=riverRuin(),done=d?.restored||d?.dismantled;
 if(R()!=='Overworld'||!(d?.work&&!newRiverWorkUnlocked()||newRiverWorkUnlocked()&&riverStoryState().grandfathered))return '';
 return '<button type="button" onclick="openRiverRuinQuest()">Across the River · '+(done?'complete':'return to the ruin')+'</button> ';
}
function finishRiverRuinSurvey(plan){
 const existing=riverRuin();if(existing||!plan)return existing;
 const d={id:'river-ruin-'+S.seq++,realm:'Overworld',plot:tile(plan.far.x,plan.far.z),...plan.far,landmark:3,name:'Ruined watchtower',reward:{},claimed:true,riverRuin:true,bridgeHint:plan.near,bridgeBank:plan.bank,bridgeWater:plan.water};
 discoveries().push(d);objectsDirty=true;saveGame(true);return d
}
function riverRuinButtons(d,plan){
 const button=(label,call,primary=false)=>'<button type="button" '+(primary?'class="gold" ':'')+'onclick="'+call+'">'+label+'</button>';
 const focus='focusDiscovery('+escapeText(JSON.stringify(d.id))+')';
 if(plan.action==='riverFind'||d.work)return button('Locate ruin',focus,true);
 const plot=plan.claim,usableHint=!(riverSurveySettled()&&riverRuinPlanner.fixed===d&&!riverRuinPlanner.plan),locate=d.bridgeHint&&usableHint?button('Locate crossing','focusRiverRuinBank()',!plot&&plan.action!=='riverBuild'):'';
 return (plot?button('Review crossing plot','focusRiverPlot('+escapeText(JSON.stringify(plot))+')',true):plan.action==='riverBuild'?button('Choose wood bridge','prepareRiverBridge()',true):'')+
  locate+' '+button('Locate ruin',focus)
}
window.prepareRiverBridge=()=>{
 const d=riverRuin();if(!d?.bridgeHint||R()!=='Overworld'||!newRiverWorkUnlocked())return;
 const plan=riverQuestPlan(d);if(plan.action!=='riverBuild')return window.openRiverRuinQuest();
 returnToTownForQuest();window.focusRiverRuinBank();window.choose('bridge')
};
window.openRiverRuinQuest=()=>{
 const panel=()=>document.getElementById('riverRuinSurveyStatus');
 if(R()!=='Overworld'){modal('<h1>Across the River</h1><p>Return to the Overworld to reach the ruined watchtower.</p>');return}
 const d=riverRuin();
 if(d?.dismantled||d?.restored){modal('<h1>Across the River · Complete</h1><p>You '+(d.restored?'restored the old watchtower.':'dismantled the old watchtower and recovered its materials.')+'</p>');return}
 if(!newRiverWorkUnlocked()&&!d?.work){modal('<h1>Across the River</h1><p>'+(globalCivic()?(kingdomState().rank>=1?'Finish your village mine to begin this quest.':'Proclaim your Village to begin this quest.'):'Complete your Town Hall and proclaim your Village to begin this quest.')+'</p>');return}
 if(!d&&riverStoryState().terrainRecovery){modal('<h1>Across the River · Recovered</h1><p>There was no safe site in this settlement’s current layout. Your story can continue, and a ruin can still appear if a suitable crossing becomes available.</p>');return}
 const steps=d=>{
  if(!d)return riverSurveySettled()?'No safe river crossing and ruin site in this settlement layout.':'Surveying the riverbanks…';
  return riverQuestPlan(d).steps;
 };
 const acts=d=>d?riverRuinButtons(d,riverQuestPlan(d)):riverSurveySettled()?'<button onclick="openRiverRuinQuest()">Check again</button> <button onclick="recoverRiverQuest()">Continue without a safe site</button>':'';
 queueRiverSurvey();
 modal('<h1>Across the River</h1><ol class="river-quest-checklist"><li>Claim crossing land if needed.</li><li>Build a bridge that villagers can cross.</li><li>Assign Builders to restore or dismantle the ruin.</li></ol><p id="riverRuinSurveyStatus" role="status">'+escapeText(steps(d))+'</p><div id="riverRuinSurveyActions">'+acts(d)+'</div>');
 const status=panel(),world=S;
 let previous=d,markup=acts(d);
 function refresh(){
  if(S!==world||R()!=='Overworld'||!status.isConnected)return;
  const next=riverRuin(),message=steps(next),buttons=acts(next);
  if(message!==status.textContent)status.textContent=message;
  if(next!==previous||buttons!==markup){$('riverRuinSurveyActions').innerHTML=buttons;previous=next;markup=buttons}
  if(!riverSurveySettled()||next&&ruinAccess(next)==='checking')setTimeout(refresh,200)
 }
 if(!d||ruinAccess(d)==='checking')setTimeout(refresh,200)
};
window.focusRiverPlot=key=>{
 if(!validPlot(key)||R()!=='Overworld')return;
 closeModal();resetTools();stopFollowing();
 if(!expandMode)toggleExpansion(true);
 selected={kind:'territory',key};revealInspector();renderSelection(true)
};
window.recoverRiverQuest=()=>{
 if(!newRiverWorkUnlocked()||R()!=='Overworld'||riverRuin()||!riverSurveySettled())return;
 riverStoryState().terrainRecovery=true;saveGame(true);renderUI();window.openRiverRuinQuest()
};
window.focusRiverRuinBank=()=>{
 const d=riverRuin();if(!d?.bridgeHint||R()!=='Overworld'||!newRiverWorkUnlocked()&&!d.work)return;
 closeModal();resetTools();stopFollowing();
 const near=d.bridgeHint,far=d.bridgeBank||d;
 target=[(near.x+far.x)/2,.35,(near.z+far.z)/2];distance=18;riverMarkerState=S;riverBankMarkerUntil=performance.now()+15000;
 const started=S.roads.some(r=>r.realm==='Overworld'&&r.type==='bridge'&&d.bridgeWater?.some(p=>p.x===r.x&&p.z===r.z))||buildings().some(b=>b.hp>0&&isBridge(b.type)&&d.bridgeWater?.some(p=>p.x===b.x&&p.z===b.z));
 toast(started?'Continue this bridge to the marked far bank.':'Build from this bank across the river to dry land.');
};
window.lifeRestore=i=>{const d=discoveries()[i];if(d)window.focusDiscovery(d.id)};
window.openLifeLandmarks=()=>modal('<h1>World landmarks</h1><p>Inspect ruins with walking access, then choose what your Builders should do.</p>'+riverRuinQuestLink()+(discoveries().map((d,i)=>d.landmark&&!d.dismantled?lifeCard(lifeLandmark(d),'<p>Plot '+escapeText(d.plot)+' · '+(d.restored?'Restored':d.work?'Work ordered':d.claimed?'Ready to inspect':'Unexplored cache')+'</p>'+lifeButton('Locate landmark','lifeFocusLandmark('+i+')')):'').join('')||'<p>No landmarks found yet.</p>')+lifeBack());
window.lifeFocusLandmark=i=>{let d=discoveries()[i];if(d)window.focusDiscovery(d.id)};
function lifeProjectReady(i){return i===1?S.roads.filter(r=>r.realm==='Overworld').length>=35:i===2?worldBuildings('library').length>0:i===3?regionalWorld().factions.filter(f=>['trade','alliance'].includes(f.status)).length>=2:i===4?worldBuildings('palace').length>0:true}
window.lifeFund=i=>{let p=LIFE_PROJECTS[i],l=life(),n=l.projects[i]||0;if(!p||kingdomState().rank<p[1]||n>=p[2].length||!lifeProjectReady(i)||!can(p[2][n]))return;pay(p[2][n]);l.projects[i]=++n;lifeLog(p[0]+' stage '+n+' funded.');if(n===p[2].length){add('gold',p[3]);lifeLog('Honour earned: '+p[4]);toast(p[0]+' completed!')}saveGame(true);window.openLifeProjects()};
window.openLifeProjects=()=>modal('<h1>Great projects</h1><p>Multi-stage commissions and permanent honours. No deadlines, no lost progress.</p>'+LIFE_PROJECTS.map((p,i)=>{let n=life().projects[i]||0,done=n===p[2].length,locked=kingdomState().rank<p[1],req=['','35 completed roads','Completed library','Two regional trade or alliance partners','Completed royal palace'][i];return lifeCard(p[0],'<div class="meter"><i style="width:'+n/p[2].length*100+'%"></i></div><p>'+n+' / '+p[2].length+' stages · '+(done?p[4]:locked?'Unlocks at '+RANKS[p[1]].name:costText(p[2][n]))+'</p>'+(req?'<p>'+req+'</p>':'')+lifeButton(done?'Completed':'Fund next stage','lifeFund('+i+')',done||locked||!lifeProjectReady(i)||!can(p[2][n]||{})))}).join('')+lifeBack());
function lifeDay(){let l=life();for(let c of settlementCenters()){let r=lifeRep(c),old=l.reputation[c.id];l.reputation[c.id]=r;if(old&&lifeRepLabel(old)!==lifeRepLabel(r))lifeLog(c.name+' is now known as '+lifeRepLabel(r)+'.')}lifeMarketDay();let season=seasonName();if(S.day>1&&(S.day-1)%7===0){lifeLog(({Spring:'Planting fair',Summer:'Midsummer gathering',Autumn:'Harvest celebration',Winter:'Winter lantern festival'})[season]);for(let w of S.workers)if(w.hp>0)needs(w).happiness=clamp(needs(w).happiness+4,0,100)}l.daily={day:S.day,pop:S.workers.length,food:S.r.food,wood:S.r.wood,stone:S.r.stone,gold:S.r.gold,season,building:S.buildings.filter(b=>b.hp>0&&(b.progress<1||b.upgrade)).length};lifeLog('Council report: '+l.daily.pop+' residents · '+l.daily.building+' construction orders · '+season+'.')}
function chronicleHistory(journal,limit){
 const days=new Map();
 for(const item of journal.slice(0,limit)){
  if(!item||typeof item.message!=='string')continue;
  const day=Number.isFinite(item.day)?'Day '+item.day:'Earlier';
  if(!days.has(day))days.set(day,[]);
  days.get(day).push('<li>'+escapeText(item.message)+'</li>');
 }
 return [...days].map(([day,entries])=>'<div class="chronicle-day"><h3>'+day+'</h3><ul>'+entries.join('')+'</ul></div>').join('')||'<p class="muted">No chronicle entries yet.</p>';
}
window.openLivingKingdom=(view='overview',stay=false)=>{
 const l=life(),d=l.daily,reports=S.lastOfflineReport,history=view==='history';
 const openView=(name,label,active)=>'<button type="button" '+(active?'class="gold" ':'')+'aria-pressed="'+active+'" data-chronicle-view="'+name+'" onclick="openLivingKingdom(\''+name+'\',true)">'+label+'</button>';
 const links=(title,entries)=>'<section class="chronicle-links"><h2>'+title+'</h2>'+entries.join('')+'</section>';
 const row=(icon,title,desc,action)=>menuRow(icon,title,desc,action);
 const council=d?'<section class="chronicle-summary"><div><small>COUNCIL REPORT</small><h2>Day '+escapeText(String(d.day))+'</h2></div><div><p>'+escapeText(String(d.pop))+' residents · '+escapeText(String(d.season))+' · '+escapeText(String(d.building))+' building orders</p><p>'+costText({food:d.food,wood:d.wood,stone:d.stone,gold:d.gold})+'</p></div></section>':'';
 const returnLink=reports?row('↶','Welcome-back report','What happened while you were away','openLifeReturn()'):'';
 const overview=council+returnLink+'<div class="chronicle-grid">'+links('People & places',[
  row('♜','Settlement reputations','Local identities','openLifeReputation()'),
  row('◇','World landmarks','Discover and restore ruins','openLifeLandmarks()'),
  row('✦','Travelling specialists','Optional commissions','openLifeVisitors()')
 ])+links('Trade & building',[
  row('⚖','Living economy','Current market prices','openLifeEconomy()'),
  row('▤','Blueprint collection',l.styles.length+' / '+LIFE_STYLES.length+' designs','openLifeBlueprints()'),
  row('★','Great projects','Long-term ambitions','openLifeProjects()')
 ])+'</div><section class="chronicle-recent"><h2>Recent activity</h2>'+chronicleHistory(l.journal,3)+'</section>';
 modal('<h1>Kingdom chronicle</h1><nav aria-label="Chronicle sections" class="chronicle-switch">'+openView('overview','Overview',!history)+openView('history','History',history)+'</nav>'+(history?'<section aria-label="Recorded history" class="chronicle-recent"><h2>Recorded history</h2>'+chronicleHistory(l.journal,l.journal.length)+'</section>':overview),{kind:'chronicle',focus:stay?'[data-chronicle-view][aria-pressed="true"]':'[data-chronicle-view="overview"]'});
 const dialog=$('dialog'),switcher=dialog.querySelector('.chronicle-switch'),content=dialog.querySelector('.window-scroll');
 if(switcher&&content){dialog.insertBefore(switcher,content);if(stay)switcher.querySelector('[aria-pressed="true"]').focus({preventScroll:true})}
};
function offlineResourceGains(report){
 const resources=report?.resources;
 return resources&&typeof resources==='object'?Object.entries(resources).filter(([k,v])=>/^[a-z][a-z0-9_-]{0,39}$/i.test(k)&&typeof v==='number'&&Number.isFinite(v)&&v>0):[];
}
function offlineBuildingNames(report){
 return Array.isArray(report?.buildings)?report.buildings.filter(name=>typeof name==='string'&&name.trim()).slice(0,10):[];
}
function offlineReportDidWork(report){
 return !!report&&(report.deliveries>0||report.construction>.001||offlineResourceGains(report).length>0||offlineBuildingNames(report).length>0);
}
function shouldShowOfflineRecap(report){
 return offlineReportDidWork(report)||report?.reason===OFFLINE_THREAT_REASON;
}
function recapDuration(s){
 if(!Number.isFinite(s)||s<0)return 'Not recorded';
 if(s<86400)return offlineDuration(s);
 const d=Math.floor(s/86400),hours=Math.floor(s%86400/3600);
 return d+'d'+(hours?' '+hours+'h':'');
}
window.openLifeReturn=()=>{
 const r=S.lastOfflineReport;if(!r||typeof r!=='object')return;
 const gains=offlineResourceGains(r),finished=offlineBuildingNames(r),built=r.construction>.001;
 const advancing=Array.isArray(r.orders)?r.orders.filter(o=>o&&!o.completed&&typeof o.name==='string'&&Number.isFinite(o.percent)).slice(0,2):[];
 const orderCount=finished.length+advancing.length;
 const countLabel=(n,label)=>n+' '+label+(n===1?'':'s');
 const deliveries=Number.isFinite(r.deliveries)?Math.max(0,Math.floor(r.deliveries)):0;
 const hasWork=offlineReportDidWork(r),reason=typeof r.reason==='string'?r.reason:'';
 const icon='<svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><path d="M9 23 24 10l15 13M14 22v16h20V22M21 38V27h6v11M30 13v-4h5v8M7 38h34" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 6V3M9 11 6 8m33 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".6"/></svg>';
 const subtitle=reason?'Work paused while you were away':hasWork?'Your settlement made progress':'No changes to report';
 modal(`<div class="eyebrow">Village chronicle · Last return</div><h1>Welcome home</h1>
  <article class="return-overview"><div class="return-emblem">${icon}</div><div><b>${subtitle}</b><span>Time away: <strong>${recapDuration(r.seconds)}</strong></span></div></article>
  ${reason?'<p class="return-note">'+escapeText(reason)+'</p>':''}
  ${gains.length?`<section class="recap-section"><h2>Added to storage</h2><ul class="return-resources">${gains.map(([key,count])=>`<li><span class="return-resource-icon" aria-hidden="true">${Object.hasOwn(icons,key)?icons[key]:'•'}</span><span>${escapeText(key[0].toUpperCase()+key.slice(1).replace(/[_-]/g,' '))}</span><b>+${count.toLocaleString()}</b></li>`).join('')}</ul></section>`:''}
  ${deliveries||built||finished.length?`<section class="recap-section"><h2>Village activity</h2><ul class="return-activity">
    ${deliveries?`<li><span aria-hidden="true">◆</span> ${deliveries} ${deliveries===1?'delivery made':'deliveries made'}</li>`:''}
    ${orderCount?'<li>'+countLabel(finished.length,'order')+' finished · '+countLabel(advancing.length,'order')+' still in progress</li>':''}
    ${advancing.map(o=>'<li><span aria-hidden="true">◆</span> '+escapeText(o.name)+' · '+clamp(Math.floor(o.percent),0,99)+'% built</li>').join('')}
    ${finished.map(name=>'<li><span aria-hidden="true">✓</span> Completed: <b>'+escapeText(name)+'</b></li>').join('')}
    ${built&&!orderCount?'<li><span aria-hidden="true">◆</span> Work advanced on existing construction.</li>':''}
   </ul></section>`:''}
  ${!hasWork&&!reason?'<p class="return-note">No deliveries or construction progress were recorded this visit.</p>':''}
  <details class="return-details"><summary>How offline progress works</summary><p>Only assigned villagers and existing orders count. Work is limited to the first two hours away and needs a safe, reachable site. No raids, food consumption or required decisions are simulated.</p></details>
  <footer class="window-actions"><button type="button" onclick="openLivingKingdom()">Chronicle</button><button type="button" id="resumeReturn" class="gold" onclick="closeModal()">Continue playing</button></footer>`,
  {kind:'return',focus:'#resumeReturn'});
};
function lifeInit(){if(!life().daily)lifeDay();let dock=$('managementDock');if(dock&&!$('lifeButton')){let b=document.createElement('button');b.id='lifeButton';b.textContent='▤ Chronicle';b.title='Kingdom chronicle';b.onclick=()=>window.openLivingKingdom();dock.querySelector('.management-group')?.append(b)}}


function firstGatherer(){return workers().find(w=>!isChild(w)&&w.hp>0&&gatheringRoles.includes(w.role))||workers().find(w=>!isChild(w)&&w.hp>0&&gatheringRoles.includes(w.primaryRole))}
function workerTask(w){let t=w.target,cargo=Object.keys(w.carry||{}).length?costText(w.carry):'Empty',status=workerStatus(w),blocked=/blocked|no available|unreachable|not enough room|material limit|waiting for space|waiting with supplies|searching for a reachable/i.test(status),site=assignedWorkplace(w);return {status,blocked,name:t?(t.type==='wood'?'Tree':t.type==='food'?'Food source':'Mineral deposit')+' ('+Math.round(t.x)+', '+Math.round(t.z)+')':w.buildSite?'Construction #'+w.buildSite:site?specs[site.type].name:'Not assigned',cargo,stage:w.sleepState?'Resting':w.carry?'Delivering':w.phase==='work'?'Working':t?'Travelling':blocked?'Waiting for access':'Seeking work',drop:w.dropChoice?deliveryLabel(w.dropChoice):'Not selected'}}
function workerTaskHtml(w){let t=workerTask(w);return '<div class="task-status '+(t.blocked?'task-blocked':'')+'"><small>CURRENT ACTIVITY · '+escapeText(t.stage)+'</small><b>'+escapeText(t.status)+'</b><div class="task-grid"><span>Target</span><span>'+escapeText(t.name)+'</span><span>Carrying</span><span>'+escapeText(t.cargo)+'</span><span>Drop-off</span><span>'+escapeText(t.drop)+'</span></div></div>'}
function deliveryQuestDetail(){let w=firstGatherer();return S.harvest?'Delivered':!w?'Assign a Woodcutter, Miner or Forager':w.name+' · '+workerStatus(w)}
window.openWorkerHelp=id=>{let w=S.workers.find(w=>w.id===id);if(!w)return;let t=workerTask(w),tip=w.sleepState||nightHours()?'Villagers rest at night. Let the game run until daylight.':storageFree()<=0?'Storage is full. Free some space so deliveries can continue.':/storage route/i.test(t.status)?'Clear an accessible route to the supply chest or depot.':/no available/i.test(t.status)?'No eligible resources remain in range. Try another profession or expand when available.':t.blocked?'The worker is retrying accessible positions. Inspect the terrain and clear obstacles or build a bridge if necessary.':'No specific access problem is currently reported. Gathering and delivery require travel time.';modal('<div class="eyebrow">Worker diagnostics</div><h1>'+escapeText(w.name)+' · Work status</h1>'+workerTaskHtml(w)+'<p>'+escapeText(tip)+'</p><div class="diagnostic-actions"><button class="gold" onclick="closeModal();focusWorker('+id+')">Focus villager</button><button onclick="retryWorkerJob('+id+')">Retry gathering route</button><button onclick="openDebugLogs(\'worker\')">Worker logs</button></div><p class="muted">Retry preserves cargo and the assigned profession.</p>')};
window.retryWorkerJob=id=>{let w=workers().find(w=>w.id===id);if(!w||!gatheringRoles.includes(w.role)||w.manualOrder||w.clearOrder||w.boatTrip||w.ferryOrder||w.insideMineId||w.mineEntry)return toast('This job cannot safely be restarted.');delete w.jobFailures;gatheringScans.delete(w);delete w.dropFailures;delete w.dropChoice;delete w.dropRetry;resetGatherRoute(w,'Retry requested',false);w.jobRetryAt=0;debugLog('worker','Player requested route retry',{worker:w.id,name:w.name});saveGame(true);window.openWorkerHelp(id)};
window.openQuestHelp=()=>{let w=firstGatherer();if(w&&activeQuest()?.id==='resources')return window.openWorkerHelp(w.id);window.questGuideAction()};
window.openDiagnostics=()=>{let blocked=workers().filter(w=>/blocked|unreachable|no available|searching for a reachable/i.test(workerStatus(w)));modal('<div class="eyebrow">Support & troubleshooting</div><h1>Diagnostics</h1><div class="game-metrics"><div><small>FPS</small><b>'+perfFPS+'</b></div><div><small>Route failures</small><b>'+routeMetrics.failed+'</b></div><div><small>Workers needing access</small><b>'+blocked.length+'</b></div></div>'+menuRow('≡','Game logs','Filter worker, pathfinding, quest, mayor and error events','openDebugLogs()')+menuRow('▣','Graphics & performance','Renderer, GPU and performance information','showGraphicsInfo()')+menuRow('♟','Worker status','See live job and access information','openWorkerDiagnostics()')+menuRow('↓','Download diagnostics','Export a JSON report for troubleshooting','exportDebugLogs()')+menuRow('▤','Copy diagnostics','Copy the full report to your clipboard','copyDebugLogs()')+'<button onclick="gameMenu()">‹ Settings</button>')};
window.openWorkerDiagnostics=()=>modal('<h1>Worker diagnostics</h1>'+workers().map(w=>'<div class="life-card"><b>'+escapeText(w.name)+' · '+escapeText(professionLabel(w.role))+'</b>'+workerTaskHtml(w)+'<button onclick="openWorkerHelp('+w.id+')">Inspect job</button></div>').join('')+'<button onclick="openDiagnostics()">‹ Diagnostics</button>');

window.blockshireDiagnostics=()=>({engine:renderer?.name,backgroundEnabled,backgroundMode,backgroundDebt:0,backgroundSkippedSeconds,backgroundSimulatedSeconds,rank:tier(),populationCap:populationCap(),gpuInfo,gpuErrors:gpuErrors.map(e=>({...e})),quality:qualityMode,fps:perfFPS,frameWorkMs:perfMS,framePhases:frameSummary(),framePhaseLast:{...frameProfile},geometryProfile:{totals:geometryTotals,recent:geometrySamples},pathfinding:{...routeMetrics},renderStats:renderer?.stats?.(),frames:frameCount,realm:R(),day:S.day,time:S.time,lighting:worldLighting(),elapsed:S.elapsed,resources:{...S.r},storage:{used:storageUsed(),capacity:storageCapacity(),pending:{...S.storageOverflow}},workers:S.workers.map(w=>({...w})),buildings:S.buildings.map(b=>({...b})),owned:[...S.owned[R()]],events:S.events.map(e=>({...e})),depleted:{...S.depleted},trader:S.trader?{...S.trader}:null,nextMerchant:S.nextMerchant,nextEvent:S.nextEvent,mode,regional:regionalWorld()});boot().catch(e=>{console.error('Blockshire startup failed',e);debugLog('error','Startup failed',{message:String(e?.message||e)});loadingStage('Unable to start your settlement',100);$('fatal').style.display='block';$('fatalText').textContent=String(e?.message||e);});
