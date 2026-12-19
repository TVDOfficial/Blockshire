'use strict';
const SAVE_BYTES = 2 * 1024 * 1024;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const REALMS = new Set(['Overworld','Nether','End']);
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
const number = (n,min,max) => typeof n === 'number' && Number.isFinite(n) && n>=min && n<=max;
const integer = (n,min=0,max=2147483647) => number(n,min,max) && Number.isInteger(n);
const text = (s,min,max) => typeof s === 'string' && s.length>=min && s.length<=max;
const point = o => plain(o) && number(o.x,-2048,2048) && number(o.z,-2048,2048);
const savedEntity = o => point(o) && integer(o.id,1) && REALMS.has(o.realm);
function uniqueIds(list,validate) {
 const ids=new Set();
 return list.every(o=>{if(!validate(o)||ids.has(o.id))return false;ids.add(o.id);return true});
}
function safeJsonTree(root) {
 const stack=[[root,0]];
 let size=0;
 while(stack.length) {
  const [v,depth]=stack.pop();
  if(++size>350000 || depth>32)return false;
  if(v===null||typeof v==='boolean')continue;
  if(typeof v==='number'){if(!Number.isFinite(v))return false;continue}
  if(typeof v==='string'){if(v.includes('\0')||!v.isWellFormed())return false;continue}
  if(typeof v!=='object')return false;
  if(Array.isArray(v)){for(const item of v)stack.push([item,depth+1]);continue}
  for(const k of Object.keys(v)){
   if(k==='__proto__'||k==='prototype'||k==='constructor'||k.includes('\0')||!k.isWellFormed())return false;
   stack.push([v[k],depth+1]);
  }
 }
 return true;
}
function validSave(s) {
 if(!plain(s)||s.version!==2||!REALMS.has(s.realm)||!integer(s.day,1,10000000)||
  !number(s.time,0,24)||!number(s.elapsed,0,1e12)||!integer(s.seq,1))return false;
 if(!plain(s.r)||Object.keys(s.r).length>80||!['wood','stone','food','gold'].every(k=>Object.hasOwn(s.r,k))||
  !Object.entries(s.r).every(([k,v])=>/^[a-z][a-zA-Z0-9]{0,39}$/.test(k)&&number(v,0,1e12)))return false;
 if(!plain(s.owned)||!Array.isArray(s.owned.Overworld)||!s.owned.Overworld.length||
  Object.entries(s.owned).some(([realm,tiles])=>!REALMS.has(realm)||!Array.isArray(tiles)||tiles.length>4096||
   !tiles.every(t=>typeof t==='string'&&/^-?\d{1,3},-?\d{1,3}$/.test(t))))return false;
 if(!Array.isArray(s.workers)||!s.workers.length||s.workers.length>2000||
  !uniqueIds(s.workers,w=>savedEntity(w)&&text(w.name,1,120)&&text(w.role,1,40)&&number(w.hp,0,10000)))return false;
 if(!Array.isArray(s.buildings)||s.buildings.length>30000||
  !uniqueIds(s.buildings,b=>savedEntity(b)&&text(b.type,1,60)&&number(b.progress,0,1)&&number(b.hp,0,10000)))return false;
 if(!Array.isArray(s.roads)||s.roads.length>30000||
  !s.roads.every(r=>point(r)&&(!Object.hasOwn(r,'realm')||REALMS.has(r.realm))))return false;
 if(!plain(s.depleted)||!Array.isArray(s.events)||s.events.length>4000||!Array.isArray(s.log)||s.log.length>400)return false;
 return safeJsonTree(s);
}
function header(req,key){const v=req.headers[key];return typeof v==='string'?v:''}
function clientId(v){return typeof v==='string'&&UUID.test(v)}
function generation(v){return integer(v,1)}
function headerGeneration(req){const v=header(req,'x-blockshire-generation');return /^\d{1,10}$/.test(v)?Number(v):null}
function fail(status,reason){throw Object.assign(new Error(reason),{publicStatus:status,publicCode:reason})}
async function readJson(req,limit) {
 if(!/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?\s*$/i.test(header(req,'content-type')))fail(415,'json_required');
 const encoding=header(req,'content-encoding');
 if(encoding&&encoding!=='identity')fail(415,'encoding_not_supported');
 const announced=header(req,'content-length');
 if(announced&&(!/^\d+$/.test(announced)||Number(announced)>limit))fail(413,'payload_too_large');
 let parts=[],received=0;
 const stream=typeof req.iterator==='function'?req.iterator({destroyOnReturn:false}):req;
 for await(const part of stream){
  const data=Buffer.isBuffer(part)?part:Buffer.from(part);received+=data.length;
  if(received>limit){req.resume?.();fail(413,'payload_too_large')}
  parts.push(data);
 }
 try {return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts,received)))}
 catch{fail(400,'invalid_json')}
}
function response(res,status,data,extra={}) {
 res.statusCode=status;
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Vary','Cookie');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 for(const [name,value] of Object.entries(extra))if(value!=null)res.setHeader(name,value);
 if(data==null||status===204)return res.end();
 res.setHeader('Content-Type','application/json; charset=utf-8');
 return res.end(JSON.stringify(data));
}
const apiRoutes={session:['GET','POST'],save:['GET','PUT'],lease:['GET','POST'],callback:['GET']};
function onlyKeys(body,list){return plain(body)&&Object.keys(body).every(k=>list.includes(k))}
const verifiedUser = r => r?.user&&r?.session&&text(r.user.id,1,255)&&r.session.userId===r.user.id&&
  Date.parse(r.session.expiresAt)>Date.now()?{id:r.user.id,name:r.user.name??null,email:r.user.email??null}:null;
function upstreamCookies(upstream){return {'Set-Cookie':upstream.headers.getSetCookie().length?upstream.headers.getSetCookie():null}}
function sendChange(res,r,cookies) {
 if(r.error==='rate_limited'){
  const {retryAfter,...body}=r;
  return response(res,429,body,{...cookies,'Retry-After':String(retryAfter)});
 }
 if(r.error)return response(res,409,r,cookies);
 return response(res,r.released?204:200,r,cookies);
}
// Neon may hand the browser a branch-scoped social init URL before Google.
function configuredSocialRedirect(raw,authBase){
 let url,base;
 try{url=new URL(raw)}catch{return null}
 if(url.protocol!=='https:'||url.username||url.password||url.hash)return null;
 if(url.origin==='https://accounts.google.com'&&['/o/oauth2/v2/auth','/o/oauth2/auth','/oauth/v2/auth'].includes(url.pathname))
  return {url:url.href};
 try{base=new URL(authBase)}catch{return null}
 const initPath=base.pathname.replace(/\/+$/,'')+'/sign-in/social/init';
 if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||url.origin!==base.origin||url.pathname!==initPath)return null;
 const query=[...url.searchParams],token=query[0]?.[1];
 if(query.length!==1||query[0][0]!=='token'||!text(token,1,8192)||/[\x00-\x20\x7f]/.test(token))return null;
 return {url:url.href,providerOrigin:base.origin,providerPath:initPath};
}
function createCloudHandler(route,{origin,auth,store,authBase,enabled=true}) {
 return async (req,res)=>{
  let cookies={};
  try {
   if(!enabled)return response(res,503,{error:'cloud_unavailable'});
   const method=req.method;
   if(!apiRoutes[route].includes(method))return response(res,405,{error:'method_not_allowed'},{Allow:apiRoutes[route].join(', ')});
   const reqOrigin=header(req,'origin'),site=header(req,'sec-fetch-site');
   if((reqOrigin&&reqOrigin!==origin)||(route!=='callback'&&site&&site!=='same-origin'&&site!=='none')||
     (method!=='GET'&&reqOrigin!==origin))return response(res,403,{error:'origin_forbidden'});
   if(route==='callback'){
    const verifier=new URL(req.url,origin).searchParams.get('neon_auth_session_verifier');
    if(!text(verifier,1,2048))return response(res,303,null,{Location:'/?cloudAuth=error'});
    const result=await auth('callback',req,{verifier});
    const user=result.ok&&verifiedUser(await result.json());
    return response(res,303,null,{...upstreamCookies(result),Location:user?'/' :'/?cloudAuth=error'});
   }
   if(route==='session'&&method==='POST'){
    const body=await readJson(req,1024);
    if(!onlyKeys(body,['action'])||!['sign-in','sign-out'].includes(body.action))
     return response(res,400,{error:'invalid_action'});
    const g=await auth(body.action,req,{});cookies=upstreamCookies(g);
    if(!g.ok)return response(res,g.status===429?429:503,{error:'auth_unavailable'},cookies);
    if(body.action==='sign-out')return response(res,200,{user:null},cookies);
    let next;
    try{next=configuredSocialRedirect((await g.json()).url,authBase)}catch(_){}
    if(!next)return response(res,503,{error:'auth_unavailable'},cookies);
    return response(res,200,next,cookies);
   }
   // Do not ask upstream at all if there is no session cookie. Authentication
   // (including state ownership) is derived exclusively from Neon.
   const upstream=await auth('get-session',req,{});
   let user=null;
   if(upstream) {
    cookies=upstreamCookies(upstream);
    if(upstream.ok){user=verifiedUser(await upstream.json())}
    else if(upstream.status!==401&&upstream.status!==403)return response(res,503,{error:'auth_unavailable'},cookies);
   }
   if(route==='session')return response(res,200,{user},cookies);
   if(!user)return response(res,401,{error:'sign_in_required'},cookies);
   if(route==='save'&&method==='GET'){
    const save=await store.read(user.id);
    return save?response(res,200,save,cookies):response(res,404,{error:'no_save'},cookies);
   }
   if(route==='save'){
    const body=await readJson(req,SAVE_BYTES);
    if(!onlyKeys(body,['clientId','generation','baseRevision','save'])||
      !clientId(body.clientId)||!generation(body.generation)||!integer(body.baseRevision))return response(res,400,{error:'invalid_envelope'},cookies);
    if(!validSave(body.save))return response(res,422,{error:'invalid_save'},cookies);
    return sendChange(res,await store.change(user.id,'save',body.clientId,body.generation,body.baseRevision,body.save),cookies);
   }
   if(method==='GET'){
    const device=header(req,'x-blockshire-client'),lease=headerGeneration(req);
    if(!clientId(device)||!generation(lease))return response(res,400,{error:'invalid_lease'},cookies);
    return sendChange(res,await store.status(user.id,device,lease),cookies);
   }
   const body=await readJson(req,1024);
   if(!onlyKeys(body,['action','clientId','generation'])||!['claim','switch','renew','release'].includes(body.action)||
     !clientId(body.clientId)||(['renew','release'].includes(body.action)&&!generation(body.generation)))
    return response(res,400,{error:'invalid_lease'},cookies);
   return sendChange(res,await store.change(user.id,body.action,body.clientId,
     ['renew','release'].includes(body.action)?body.generation:null,null,null),cookies);
  } catch(e){
   if(e?.publicCode)return response(res,e.publicStatus,{error:e.publicCode},cookies);
   // Never share raw provider/DB errors: they can include customer content.
   console.error('Blockshire cloud endpoint unavailable:',route);
   return response(res,503,{error:'cloud_unavailable'},cookies);
  }
 };
}
module.exports={createCloudHandler,validSave,SAVE_BYTES};
