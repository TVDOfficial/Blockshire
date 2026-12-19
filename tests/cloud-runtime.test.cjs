'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');

test('Vercel entry points use the Neon server SDK to issue, exchange, check and revoke real-shaped cookies',async t=>{
 const originalFetch=globalThis.fetch;
 const origin='https://blockshire.example.test';
 const upstream='https://ep-test.neonauth.us-east-2.aws.neon.tech/neondb/auth';
 const tokenName='__Secure-neon-auth.session_token';
 const challengeName='__Secure-neon-auth.session_challenge';
 const cacheName='__Secure-neon-auth.local.session_data';
 process.env.BLOCKSHIRE_CLOUD_ORIGIN=origin;
 process.env.NEON_AUTH_BASE_URL=upstream;
 process.env.BLOCKSHIRE_DATABASE_URL='postgresql://test:test@localhost/test';
 process.env.NEON_AUTH_COOKIE_SECRET='test-secret-for-local-sdk-test-not-a-real-key';
 const handlers={
  '/api/cloud-session':require('../api/cloud-session'),
  '/api/cloud-callback':require('../api/cloud-callback'),
  '/api/cloud-save':require('../api/cloud-save'),
  '/api/cloud-lease':require('../api/cloud-lease')
 };
 const attempts=[];
 let revoked=false,startLocation='https://accounts.google.com/o/oauth2/v2/auth?client_id=test';
 globalThis.fetch=async(input,options)=>{
  const u=new URL(String(input)),headers=new Headers(options?.headers);
  assert.ok(u.href.startsWith(upstream+'/'));assert.equal(headers.get('origin'),origin);
  assert.equal(headers.get('x-neon-auth-middleware'),'true');
  const path=u.pathname.split('/auth/')[1];
  attempts.push(path);
  if(path==='sign-in/social'){
   assert.deepEqual(JSON.parse(options.body),{provider:'google',callbackURL:origin+'/api/cloud-callback',
    errorCallbackURL:origin+'/?cloudAuth=error',disableRedirect:true});
   return Response.json({url:startLocation},{
    headers:{'Set-Cookie':challengeName+'=challenge-1; Path=/neondb/auth; Domain=neon.tech; Secure; HttpOnly; SameSite=None; Partitioned'}});
  }
  if(path==='sign-out'){
   assert.match(headers.get('cookie'),/session_token=eligible-token/);
   revoked=true;
   return Response.json({success:true},{headers:{'Set-Cookie':tokenName+'=; Path=/; Secure; HttpOnly; Max-Age=0'}});
  }
  assert.equal(path,'get-session');
  const v=u.searchParams.get('neon_auth_session_verifier');
  assert.equal(u.searchParams.get('disableCookieCache'),'true');
  assert.doesNotMatch(headers.get('cookie'),/forgeable-cache/);
  if(v){assert.equal(v,'one-use-verified-by-neon');assert.match(headers.get('cookie'),/session_challenge=challenge-1/)}
  else assert.match(headers.get('cookie'),/session_token=eligible-token/);
  if(revoked)return Response.json(null);
  return Response.json({user:{id:'account-123',name:'Example',email:'person@example.test'},session:{
   userId:'account-123',expiresAt:new Date(Date.now()+60000).toISOString(),token:'private-upstream-token'
  }},{headers:v?{'Set-Cookie':tokenName+'=eligible-token; Path=/; Secure; HttpOnly'}:undefined});
 };
 const server=createServer((req,res)=>{
  const handler=handlers[req.url.split('?')[0]];
  return handler?handler(req,res):res.writeHead(404).end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{globalThis.fetch=originalFetch;await new Promise(resolve=>server.close(resolve))});
 const local='http://127.0.0.1:'+server.address().port+'/api/cloud-';
 const get=(route,cookie)=>originalFetch(local+route,{redirect:'manual',headers:cookie?{Cookie:cookie}:{}});
 const post=(route,data,cookie)=>originalFetch(local+route,{method:'POST',redirect:'manual',body:JSON.stringify(data),headers:{
  Origin:origin,'Content-Type':'application/json',...cookie&&{Cookie:cookie}
 }});
 assert.deepEqual(await (await get('session')).json(),{user:null});
 assert.equal(attempts.length,0);
 const signIn=await post('session',{action:'sign-in'});
 assert.equal(signIn.status,200);
 assert.match(signIn.headers.get('set-cookie'),/SameSite=lax/i);
 assert.doesNotMatch(signIn.headers.get('set-cookie'),/partitioned|domain|neondb/i);
 assert.equal((await get('callback?neon_auth_session_verifier=one-use-verified-by-neon')).headers.get('location'),'/?cloudAuth=error');
 const callback=await get('callback?neon_auth_session_verifier=one-use-verified-by-neon',challengeName+'=challenge-1');
 assert.equal(callback.status,303);assert.equal(callback.headers.get('location'),'/');
 assert.match(callback.headers.get('set-cookie'),/session_token=eligible-token;.*HttpOnly/i);
 const cookie=tokenName+'=eligible-token; '+cacheName+'=forgeable-cache';
 assert.deepEqual(await (await get('session',cookie)).json(),{user:{id:'account-123',name:'Example',email:'person@example.test'}});
 assert.deepEqual(await (await post('session',{action:'sign-out'},cookie)).json(),{user:null});
 assert.deepEqual(await (await get('session',cookie)).json(),{user:null});
 assert.equal((await get('save',cookie)).status,401);
 assert.equal((await get('lease',cookie)).status,401);
 startLocation=upstream+'/sign-in/social/init?token=synthetic-provider-token';
 const neonStart=await post('session',{action:'sign-in'});
 assert.deepEqual(await neonStart.json(),{url:startLocation,providerOrigin:new URL(upstream).origin,providerPath:'/neondb/auth/sign-in/social/init'});
 assert.match(neonStart.headers.get('set-cookie'),/SameSite=lax/i);
 assert.equal(attempts.filter(x=>x==='sign-in/social').length,2);
});
