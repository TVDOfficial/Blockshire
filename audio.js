/* Blockshire original score and procedural sound design. Same-origin music files; no samples or third-party recordings. */
(()=>{
'use strict';
const KEY='blockshire-audio-v1',defaults={music:true,effects:true,musicVolume:35,effectsVolume:60},cfg={...defaults};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
try{let o=JSON.parse(localStorage.getItem(KEY)||'null');if(o){for(let k of ['music','effects'])if(typeof o[k]==='boolean')cfg[k]=o[k];for(let k of ['musicVolume','effectsVolume'])if(Number.isFinite(o[k]))cfg[k]=clamp(o[k],0,100)}}catch(_){}
let ctx,musicBus,fxBus,master,ambience=null,noiseBuffer,started=false,hidden=document.hidden,scene={night:false,danger:false,warning:false,raidAlert:'',arrivalAlert:'',fireAlerts:[],realm:'Overworld',water:0,paused:false},last=new Map(),nextBird=0,active=0;
const freq=n=>440*Math.pow(2,(n-69)/12);
function persist(){try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch(_){}}
function level(node,v){if(ctx&&node)node.gain.setTargetAtTime(v,ctx.currentTime,.055)}
function mix(){level(master,hidden?0:.72);level(musicBus,cfg.music?cfg.musicVolume/100*.5*(scene.danger?.66:scene.night?.86:1):0);level(fxBus,cfg.effects?cfg.effectsVolume/100*.65:0);if(ambience)level(ambience.gain,hidden||scene.paused?0:scene.water*.055)}
function init(){if(ctx)return true;let C=window.AudioContext||window.webkitAudioContext;if(!C)return false;try{ctx=new C();master=ctx.createGain();musicBus=ctx.createGain();fxBus=ctx.createGain();let limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-12;limiter.ratio.value=5;master.connect(limiter);limiter.connect(ctx.destination);musicBus.connect(master);fxBus.connect(master);noiseBuffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);let samples=noiseBuffer.getChannelData(0),brown=0;for(let i=0;i<samples.length;i++){brown=(brown+Math.random()*.04-.02)/1.018;samples[i]=clamp(brown*4,-1,1)}mix();return true}catch(e){ctx=null;return false}}
function unlock(){if(!cfg.music&&!cfg.effects)return;if(!init())return;try{let p=ctx.resume();if(p?.then)p.then(()=>{updateThreatScore();syncMusic()},()=>{});if(!started){started=true;setInterval(pulse,180);makeAmbience()}mediaBlocked=false;syncMusic()}catch(_){}}
function makeAmbience(){if(!ctx||ambience)return;try{let src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=noiseBuffer;src.loop=true;f.type='lowpass';f.frequency.value=750;g.gain.value=0;src.connect(f);f.connect(g);g.connect(fxBus);src.start();ambience={src,gain:g};mix()}catch(_){}}
function voice(bus,f,t,d,vol,type='sine',end=f,attack=.014,release=.14,pan=0){if(!ctx||active>=96)return;let o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(Math.max(20,f),t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+Math.max(.03,d));g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol),t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+d+release);o.connect(g);let p=ctx.createStereoPanner?.();if(p){p.pan.value=clamp(pan,-1,1);g.connect(p);p.connect(bus)}else g.connect(bus);active++;o.onended=()=>{active=Math.max(0,active-1);o.disconnect();g.disconnect();p?.disconnect()};o.start(t);o.stop(t+d+release+.02);return o}
function noise(t,d,vol,filter=900,pan=0){if(!ctx||active>=96)return;let o=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.buffer=noiseBuffer;f.type='bandpass';f.frequency.value=filter;f.Q.value=.75;g.gain.setValueAtTime(Math.max(.0002,vol),t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(f);f.connect(g);let p=ctx.createStereoPanner?.();if(p){p.pan.value=pan;g.connect(p);p.connect(fxBus)}else g.connect(fxBus);active++;o.onended=()=>{active=Math.max(0,active-1);o.disconnect();f.disconnect();g.disconnect();p?.disconnect()};o.start(t,Math.random()*.7);o.stop(t+d+.02)}
const TRACKS=[['Morning at the Mill','morning-at-the-mill'],['Lanterns by the River','lanterns-by-the-river'],['Across the Meadow','across-the-meadow'],['Embers in the Hall','embers-in-the-hall']];
let deck=[],track=-1,media=null,loaded=-1,mediaConnected=false,mediaPending=null,mediaFailed=false,mediaBlocked=false;
function nextTrackIndex(){if(!deck.length){deck=TRACKS.map((_,i)=>i);for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}if(deck[0]===track&&deck.length>1)[deck[0],deck[1]]=[deck[1],deck[0]]}return deck.shift()}
track=nextTrackIndex();
function trackEvent(){window.dispatchEvent(new Event('blockshiremusicchange'))}
function nextTrack(){track=nextTrackIndex();mediaPending=null;mediaFailed=false;mediaBlocked=false;if(media){media.pause();if(!musicWanted()){media.removeAttribute('src');media.load();loaded=-1}}trackEvent();syncMusic();return TRACKS[track][0]}
function musicWanted(){return !!(started&&ctx&&!hidden&&cfg.music&&cfg.musicVolume>0)}
function syncMusic(){if(!musicWanted()||threatPausesAlbum()){media?.pause();return}if(!media){try{media=new Audio();media.preload='none';media.addEventListener('ended',()=>{if(media.ended&&loaded===track&&musicWanted())nextTrack()});media.addEventListener('error',()=>{if(loaded>=0&&loaded===track&&media.error){mediaFailed=true;trackEvent()}});try{ctx.createMediaElementSource(media).connect(musicBus);mediaConnected=true}catch(_){}}catch(_){mediaFailed=true;trackEvent();return}}if(!mediaConnected)media.volume=clamp(cfg.musicVolume/100*.36*(scene.danger?.66:scene.night?.86:1),0,1);if(loaded!==track){loaded=track;media.src='music/'+TRACKS[track][1]+'.mp3';mediaPending=null}if(mediaFailed||mediaBlocked||mediaPending||!media.paused)return;if(media.ended){nextTrack();return}try{const pending=media.play();if(pending?.then){mediaPending=pending;pending.then(()=>{if(mediaPending===pending)mediaPending=null;if(!musicWanted()||threatPausesAlbum())media.pause()},err=>{if(mediaPending!==pending)return;mediaPending=null;if(err?.name==='NotAllowedError')mediaBlocked=true;else if(err?.name!=='AbortError'){mediaFailed=true;trackEvent()}})}}catch(_){mediaFailed=true;trackEvent()}}
// Two original procedural motifs. Use the existing music mixer and never layer battle over album playback.
let threatMode='',warningUntil=0,combatNext=0,combatStep=0,warningPlayed=false,heardRaid='';
const heardFires=new Set();
const threatVoices=new Set(),BATTLE_NOTES=[45,45,48,43,45,52,48,43];
function threatWanted(){return ctx&&ctx.state==='running'&&!hidden&&!scene.paused&&cfg.music&&cfg.musicVolume>0}
function stopThreatVoices(){for(const note of threatVoices)try{note.stop()}catch(_){}threatVoices.clear()}
function threatTone(n,t,d,v,wave='triangle'){const note=voice(musicBus,freq(n),t,d,v,wave,freq(n),.038,.14);if(note){threatVoices.add(note);note.addEventListener('ended',()=>threatVoices.delete(note),{once:true})}}
const heardArrivals=new Set();
function updateThreatScore(){
 if(!ctx)return;
 const mode=scene.danger?'combat':scene.warning?'warning':'',t=ctx.currentTime;
 if(mode!==threatMode){
  stopThreatVoices();threatMode=mode;warningUntil=0;combatStep=0;combatNext=0;warningPlayed=false;
 }
 // A browser may still be suspended after the UI click. Only remember a warning
 // once a real audio cue was queued, and never repeat it on the combat transition.
 if(scene.arrivalAlert&&!heardArrivals.has(scene.arrivalAlert)&&sound('townBell')){
  heardArrivals.add(scene.arrivalAlert);
  if(heardArrivals.size>128)heardArrivals.delete(heardArrivals.values().next().value)
 }
 if(scene.raidAlert&&scene.raidAlert!==heardRaid&&sound('raidAlarm'))heardRaid=scene.raidAlert;
 for(const key of scene.fireAlerts){if(heardFires.has(key))continue;if(sound('fireAlarm')){heardFires.add(key);if(heardFires.size>256)heardFires.delete(heardFires.values().next().value)}break}
 if(!threatWanted()){stopThreatVoices();warningUntil=0;combatNext=0;return}
 if(threatMode==='warning'&&!warningPlayed){
  warningPlayed=true;warningUntil=t+1.44;media?.pause();
  [45,51,48].forEach((n,i)=>threatTone(n,t+.035+i*.34,.28,.13,i===0?'triangle':'sine'))
 }
 if(threatMode!=='combat'||t<combatNext)return;
 media?.pause();
 const step=combatStep++%BATTLE_NOTES.length,n=BATTLE_NOTES[step];
 threatTone(n,t+.018,.24,step%2?.092:.155);
 if(step%2===0)threatTone(n-12,t+.02,.28,.085,'sine');
 if(step===3||step===7)threatTone(n+12,t+.11,.14,.07,'sine');
 combatNext=t+.34
}
function threatPausesAlbum(){return !!(scene.danger||ctx&&ctx.currentTime<warningUntil)}
function pulse(){if(!ctx||ctx.state!=='running'||hidden)return;const t=ctx.currentTime;updateThreatScore();syncMusic();if(cfg.effects&&!scene.paused&&scene.realm==='Overworld'&&!scene.danger&&t>=nextBird){nextBird=t+5+Math.random()*8;sound(scene.night?'cricket':'bird',.5,Math.random()*1.5-.75)}}
function sound(name,strength=1,pan=0){if(!ctx||ctx.state!=='running'||hidden||!cfg.effects||cfg.effectsVolume<=0||(name==='raidAlarm'||name==='fireAlarm'||name==='townBell')&&active>90)return false;if(scene.paused&&!['click','confirm','preview','decision'].includes(name))return false;let t=ctx.currentTime+.008,lim={click:.08,step:.27,chop:.46,mine:.48,hammer:.38,fish:.6,deposit:.5,bird:2,cricket:2,attack:.2,complete:.6,alert:1,raidAlarm:1.1,townBell:.9,fireAlarm:.85,fire:.7}[name]||.18;if(t-(last.get(name)??-100)<lim)return false;last.set(name,t);let a=clamp(strength,0,1),p=clamp(pan,-1,1),tone=(f,d,v,kind='sine',end=f,delay=0)=>voice(fxBus,f,t+delay,d,v*a,kind,end,.008,.08,p),n=(d,v,f,delay=0)=>noise(t+delay,d,v*a,f,p);
switch(name){case 'townBell':for(let i=0;i<3;i++){const d=i*.29;tone(467,.6,.23,'sine',462,d);tone(741,.27,.095,'sine',713,d);tone(195,.45,.1,'triangle',194,d)}break;case 'decision':tone(783.99,.13,.095,'sine');tone(1046.50,.19,.065,'sine',1046.50,.065);tone(1567.98,.06,.014,'sine');break;case 'click':tone(610,.035,.045,'sine',420);break;case 'place':case 'hammer':n(.09,.14,1100);tone(190,.07,.12,'triangle',92);break;case 'chop':n(.14,.23,680);tone(150,.08,.10,'triangle',65);break;case 'mine':n(.13,.20,2300);tone(830,.045,.06,'triangle',590);break;case 'step':n(.08,.12,480);break;case 'fish':n(.22,.19,1050);tone(380,.1,.045,'sine',150);break;case 'deposit':tone(470,.055,.05,'triangle');tone(700,.07,.045,'sine',700,.07);n(.055,.06,820);break;case 'attack':n(.13,.19,2400);tone(240,.1,.11,'triangle',95);break;case 'complete':case 'confirm':case 'preview':[523.25,659.25,783.99].forEach((f,i)=>tone(f,.17,.07,'sine',f,i*.085));break;case 'fireAlarm':[0,.18,.36].forEach(t=>{tone(988,.11,.20,'triangle',930,t);tone(1730,.095,.045,'sine',1530,t)});break;case 'raidAlarm':tone(349.23,.34,.27,'triangle',293.66);tone(261.63,.36,.23,'triangle',220,.38);tone(523.25,.16,.075,'sine',440,.38);n(.10,.085,1650);break;case 'alert':tone(220,.38,.12,'triangle',155);tone(196,.4,.1,'triangle',130,.48);break;case 'bird':tone(1700,.09,.055,'sine',2520);tone(2300,.13,.04,'sine',1500,.16);break;case 'cricket':for(let i=0;i<3;i++)tone(3500,.035,.035,'sine',3100,i*.09);break;case 'fire':n(.18,.10,1600);break;default:return false}return true}
function updateScene(next){const previous=scene;scene={...scene,...next};mix();if(previous.danger!==scene.danger||previous.warning!==scene.warning||previous.raidAlert!==scene.raidAlert||previous.arrivalAlert!==scene.arrivalAlert||previous.fireAlerts.join()!==scene.fireAlerts.join()||previous.paused!==scene.paused){updateThreatScore();syncMusic()}}
function set(key,value){if(key==='music'||key==='effects')cfg[key]=!!value;else if(key==='musicVolume'||key==='effectsVolume')cfg[key]=clamp(Number(value)||0,0,100);else return;persist();if(cfg.music||cfg.effects)unlock();mix();updateThreatScore();syncMusic()}
function reset(){Object.assign(cfg,defaults);persist();unlock();mix();updateThreatScore();syncMusic()}
function visibility(){hidden=!!document.hidden;mix();if(!hidden&&started){nextBird=ctx.currentTime+2;mediaBlocked=false}updateThreatScore();syncMusic()}
document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',()=>{hidden=true;mix();updateThreatScore();syncMusic();try{ctx?.suspend()}catch(_){}});window.addEventListener('pageshow',e=>{if(e.persisted){visibility();unlock()}});
document.addEventListener('pointerdown',unlock,{capture:true,passive:true});document.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')unlock()},{capture:true,passive:true});document.addEventListener('keydown',unlock,{capture:true,passive:true});document.addEventListener('click',e=>{if(e.target.closest?.('button:not(:disabled)')&&!e.target.closest('#audioSettingsPanel'))sound('click')});
window.BlockshireAudio={get settings(){return {...cfg}},get available(){return !!(window.AudioContext||window.webkitAudioContext)},get state(){return ctx?.state||'waiting for interaction'},get track(){return TRACKS[track][0]},get trackFailed(){return mediaFailed},get threatStatus(){return {mode:threatMode,pending:!!scene.raidAlert&&scene.raidAlert!==heardRaid,alarmPlayed:!!scene.raidAlert&&scene.raidAlert===heardRaid}},get fireStatus(){return {pending:scene.fireAlerts.filter(k=>!heardFires.has(k)).length,playing:scene.fireAlerts.filter(k=>heardFires.has(k)).length}},nextTrack,set,reset,unlock,sound,updateScene};
})();