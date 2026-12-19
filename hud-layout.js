(()=>{
'use strict';
const KEY='blockshire-hud-layout-v1', root=document.documentElement, body=document.body;
const widgets=Object.entries({brand:'.brand',resources:'.res',clock:'.clock-dock',villagers:'#left',inspector:'#right',construction:'#buildDock',minimap:'#mapDock',camera:'.cam',controls:'.statusDock'}).map(([id,selector])=>({id,el:document.querySelector(selector),dx:0,dy:0})).filter(w=>w.el);
let positions={desktop:{},mobile:{}},editing=false,drag=null,scheduled=false,suppressClick=false;
try{let data=JSON.parse(localStorage.getItem(KEY)||'null');if(data&&typeof data==='object')for(let k of ['desktop','mobile'])if(data[k]&&typeof data[k]==='object')for(let w of widgets){let p=data[k][w.id];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))positions[k][w.id]={x:Math.max(0,Math.min(1,p.x)),y:Math.max(0,Math.min(1,p.y))}}}catch(e){}
const viewport=()=>({w:root.clientWidth||innerWidth,h:root.clientHeight||innerHeight,m:innerWidth<=740||(innerWidth<=950&&innerHeight<=560)?8:14});
const profile=()=>innerWidth<=740||(innerWidth<=950&&innerHeight<=560)?'mobile':'desktop';
const clamp=(v,a,b)=>Math.max(a,Math.min(Math.max(a,b),v));
const rect=el=>el?.getBoundingClientRect();
const visible=el=>!!(el&&el.getClientRects().length);
const set=(name,value)=>{let str=Math.round(value)+'px';if(root.style.getPropertyValue(name)!==str)root.style.setProperty(name,str)};
function save(){try{localStorage.setItem(KEY,JSON.stringify(positions))}catch(e){}}
function offset(w,x,y){w.dx=x;w.dy=y;w.el.style.setProperty('--hud-x',x+'px');w.el.style.setProperty('--hud-y',y+'px')}
function baseRect(w){let r=rect(w.el);return {left:r.left-w.dx,top:r.top-w.dy,width:r.width,height:r.height}}
function place(w,p){if(!visible(w.el))return;let v=viewport(),r=baseRect(w);if(!p){offset(w,0,0);return}let x=v.m+p.x*Math.max(0,v.w-2*v.m-r.width),y=v.m+p.y*Math.max(0,v.h-2*v.m-r.height);offset(w,x-r.left,y-r.top)}
function remember(w,x,y){let v=viewport(),r=baseRect(w);x=clamp(x,v.m,v.w-v.m-r.width);y=clamp(y,v.m,v.h-v.m-r.height);positions[profile()][w.id]={x:(x-v.m)/Math.max(1,v.w-2*v.m-r.width),y:(y-v.m)/Math.max(1,v.h-2*v.m-r.height)};offset(w,x-r.left,y-r.top)}
function calculateZones(v,headerBottom,footerTop,camWidth,camHeight,statusWidth,statusHeight,toastHeight){let room=v.w-2*v.m,gap=8,shared=camWidth+statusWidth+gap<=room,base=v.h-footerTop+gap,statusBottom=base,camBottom=shared?base:base+statusHeight+gap,toolsTop=v.h-Math.max(statusBottom+statusHeight,camBottom+camHeight),toastBottom=v.h-toolsTop+gap;return {shared,statusBottom,camBottom,toastBottom,sideTop:headerBottom+gap,sideEnd:toolsTop-gap-toastHeight-gap}}
function layout(){scheduled=false;if(profile()==='mobile'){for(let w of widgets)if(w.dx||w.dy)offset(w,0,0);return}let v=viewport(),top=document.querySelector('.top'),bottom=document.querySelector('.bottom'),cam=document.querySelector('.cam'),status=document.querySelector('.statusDock'),toast=document.querySelector('.toast');
set('--hud-margin',v.m);
let headerBottom=rect(top).bottom,footerTop=rect(bottom).top;
let zones=calculateZones(v,headerBottom,footerTop,Math.max(cam.scrollWidth,rect(cam).width),rect(cam).height,rect(status).width,rect(status).height,visible(toast)?rect(toast).height:0);
set('--hud-status-bottom',zones.statusBottom);set('--hud-cam-bottom',zones.camBottom);set('--hud-toast-bottom',zones.toastBottom);
let y=zones.sideTop;for(let [id,varName] of [['warning','--hud-warning-top'],['renderNotice','--hud-notice-top'],['expandLegend','--hud-legend-top']]){let el=document.getElementById(id);set(varName,y);if(visible(el))y+=rect(el).height+6}
set('--hud-side-top',y);set('--hud-side-height',Math.max(90,zones.sideEnd-y));set('--hud-map-bottom',zones.camBottom+rect(cam).height+8);
// On very short screens keep side panels scrollable rather than letting them cover the header.
// Users can explicitly move any widget out of its default slot.
for(let w of widgets){if(drag?.w===w)continue;place(w,positions[profile()][w.id])}
}
function schedule(){if(profile()==='mobile')return;if(!scheduled){scheduled=true;requestAnimationFrame(layout)}}
for(let w of widgets){w.el.dataset.hudWidget=w.id;w.el.dataset.hudName=w.id;let handle=document.createElement('button');handle.type='button';handle.className='hud-handle';handle.dataset.dragHandle=w.id;handle.title='Drag to move '+w.id;handle.setAttribute('aria-label','Move '+w.id+' widget');handle.textContent='⠿';w.handle=handle;let head=w.el.querySelector('.sideHead,.buildHead')||(w.id==='minimap'?w.el.querySelector('.row'):null);if(head){head.classList.add('hud-heading');head.prepend(handle)}else (w.id==='clock'?w.el.querySelector('.time'):w.el).prepend(handle)}
const button=document.getElementById('layoutToggle'),editor=document.getElementById('hudEditor');
function edit(next){editing=next;editor.classList.toggle('open',next);button.setAttribute('aria-pressed',String(next))}
button.addEventListener('click',()=>edit(!editing));
document.getElementById('hudDone').addEventListener('click',()=>edit(false));
document.getElementById('hudReset').addEventListener('click',()=>{positions={desktop:{},mobile:{}};for(let w of widgets)offset(w,0,0);save();schedule();edit(false)});
const mobileMap=document.getElementById('mobileMapToggle'),map=document.getElementById('mapDock');
mobileMap.addEventListener('click',()=>{let open=!map.classList.contains('phone-map-open');map.classList.toggle('phone-map-open',open);mobileMap.setAttribute('aria-pressed',String(open));schedule()});
document.addEventListener('pointerdown',e=>{if(profile()==='mobile'||e.button!==0||e.target.closest('#hudEditor'))return;let el=e.target.closest('[data-hud-widget]'),w=widgets.find(w=>w.el===el);if(!w||!visible(el))return;let handle=e.target.closest('[data-drag-handle]'),heading=e.target.closest('.hud-heading');if(!handle&&(!heading||e.target.closest('button,select,input,a,textarea,[contenteditable]')))return;let r=rect(el);drag={w,id:e.pointerId,startX:e.clientX,startY:e.clientY,x:r.left,y:r.top,moved:false};w.handle.focus({preventScroll:true});el.classList.add('hud-dragging');try{el.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault();e.stopImmediatePropagation()},true);
document.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;let dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;if(!drag.moved&&Math.hypot(dx,dy)<3)return;drag.moved=true;remember(drag.w,drag.x+dx,drag.y+dy);e.preventDefault();e.stopImmediatePropagation()},true);
function endDrag(e){if(!drag||e.pointerId!==drag.id)return;let d=drag;drag=null;d.w.el.classList.remove('hud-dragging');try{d.w.el.releasePointerCapture(e.pointerId)}catch(_){}if(d.moved){save();suppressClick=true;setTimeout(()=>suppressClick=false,0)}e.preventDefault();e.stopImmediatePropagation()}
document.addEventListener('pointerup',endDrag,true);document.addEventListener('pointercancel',endDrag,true);document.addEventListener('lostpointercapture',endDrag,true);
document.addEventListener('click',e=>{if(e.target.closest('[data-drag-handle]')||suppressClick){e.preventDefault();e.stopImmediatePropagation()}suppressClick=false},true);
document.addEventListener('keydown',e=>{if(editing&&e.key==='Escape'){edit(false);e.preventDefault();e.stopImmediatePropagation();return}let w=widgets.find(w=>w.handle===e.target),d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(w&&d){let r=rect(w.el),step=e.shiftKey?25:8;remember(w,r.left+d[0]*step,r.top+d[1]*step);save();e.preventDefault();e.stopImmediatePropagation()}},true);
let previousProfile=profile();window.addEventListener('resize',()=>{if(profile()!==previousProfile){previousProfile=profile();document.getElementById('left').classList.remove('show');document.getElementById('right').classList.remove('show')}schedule()});window.addEventListener('orientationchange',schedule);document.addEventListener('fullscreenchange',schedule);document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
if(typeof ResizeObserver!=='undefined'){let observer=new ResizeObserver(schedule);for(let el of [document.querySelector('.top'),document.querySelector('.bottom'),document.querySelector('.toast'),document.getElementById('warning'),document.getElementById('renderNotice'),document.getElementById('expandLegend'),...widgets.map(w=>w.el)])if(el)observer.observe(el)}
window.addEventListener('pagehide',save);layout();
})();