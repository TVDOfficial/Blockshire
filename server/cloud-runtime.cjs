'use strict';
const {createCloudHandler}=require('./cloud-core.cjs');
const {createCloudStore}=require('./cloud-store.cjs');
let config;
async function initialize(){
 const url=process.env.BLOCKSHIRE_DATABASE_URL;
 const base=process.env.NEON_AUTH_BASE_URL?.replace(/\/+$/,'');
 const secret=process.env.NEON_AUTH_COOKIE_SECRET;
 const origin=process.env.BLOCKSHIRE_CLOUD_ORIGIN;
 let app,neon;
 try{app=new URL(origin);neon=new URL(base)}catch{return {enabled:false}}
 if(!url||!secret||secret.length<32||app.origin!==origin||
   !(app.protocol==='https:'||app.protocol==='http:'&&app.hostname==='localhost')||
   neon.protocol!=='https:'||neon.username||neon.password||neon.hash||neon.search||!neon.hostname.endsWith('.neon.tech'))
  return {enabled:false};
 const [{neon:connect},{handleAuthProxyRequest,extractNeonAuthCookies,parseCookieValue,
  NEON_AUTH_SESSION_COOKIE_NAME,NEON_AUTH_SESSION_CHALLENGE_COOKIE_NAME,NEON_AUTH_SESSION_DATA_COOKIE_NAME,
  NEON_AUTH_COOKIE_PREFIX,parseSetCookies,serializeSetCookie}]=await Promise.all([
   import('@neondatabase/serverless'),import('@neon/auth/server')
  ]);
 const sql=connect(url);
 const store=createCloudStore((statement,args)=>sql.query(statement,args));
 async function auth(action,req,params){
  let cookie=extractNeonAuthCookies(typeof req.headers.cookie==='string'?req.headers.cookie:'');
  // Read fresh session from provider. Never consume the SDK-signed cache on
  // protected operations; revoked provider sessions must stop immediately.
  cookie=cookie.split(';').filter(c=>!c.trimStart().startsWith(NEON_AUTH_SESSION_DATA_COOKIE_NAME+'=')).join(';');
  if(action==='get-session'&&!parseCookieValue(cookie,NEON_AUTH_SESSION_COOKIE_NAME))return null;
  if(action==='callback'&&!parseCookieValue(cookie,NEON_AUTH_SESSION_CHALLENGE_COOKIE_NAME)&&
    !parseCookieValue(cookie,'__Secure-neon-auth.session_challange'))return new Response(null,{status:401});
  const headers={origin,cookie,accept:'application/json'};
  const forwarded=new URL('/api/cloud-session',origin);
  let request,path,body;
  if(action==='get-session'||action==='callback'){
   path='get-session';
   forwarded.searchParams.set('disableCookieCache','true');
   if(action==='callback')forwarded.searchParams.set('neon_auth_session_verifier',params.verifier);
   request=new Request(forwarded,{headers});
  }else{
   path=action==='sign-in'?'sign-in/social':'sign-out';
   body=action==='sign-in'?{provider:'google',callbackURL:origin+'/api/cloud-callback',
    errorCallbackURL:origin+'/?cloudAuth=error',disableRedirect:true}:{};
   headers['content-type']='application/json';
   request=new Request(forwarded,{method:'POST',headers,body:JSON.stringify(body)});
  }
  const upstream=await handleAuthProxyRequest({request,path,baseUrl:base,cookieSecret:secret,sameSite:'lax',
   log:{error(){},warn(){},info(){},debug(){}}});
  const responseHeaders=new Headers(upstream.headers);
  responseHeaders.delete('set-cookie');
  for(const raw of upstream.headers.getSetCookie())for(const c of parseSetCookies(raw)){
   if(!c.name.startsWith(NEON_AUTH_COOKIE_PREFIX+'.')||c.name===NEON_AUTH_SESSION_DATA_COOKIE_NAME)continue;
   responseHeaders.append('set-cookie',serializeSetCookie({...c,domain:undefined,path:'/',
    secure:true,httpOnly:true,sameSite:'lax',partitioned:undefined}));
  }
  return new Response(upstream.body,{status:upstream.status,headers:responseHeaders});
 }
 return {origin,auth,store,authBase:base};
}
function cloudEndpoint(route){
 return async(req,res)=>{
  config??=initialize().catch(()=>({enabled:false}));
  return createCloudHandler(route,await config)(req,res);
 };
}
module.exports={cloudEndpoint};
