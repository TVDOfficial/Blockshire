'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createServer,request}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {randomUUID}=require('node:crypto');
const {createCloudHandler,validSave,SAVE_BYTES}=require('../server/cloud-core.cjs');
const {createCloudStore}=require('../server/cloud-store.cjs');
const migration=readFileSync(join(__dirname,'../db/001-cloud-saves.sql'),'utf8');
const A='a0000000-0000-4000-8000-000000000001';
const B='b0000000-0000-4000-8000-000000000002';
function sample(wood=0){
 return {version:2,realm:'Overworld',time:8,day:1,elapsed:0,seq:8,
  r:{wood,stone:0,food:8,gold:25},workers:[{id:1,name:'Luna',role:'Idle',hp:100,x:0,z:1,realm:'Overworld'}],
  buildings:[],roads:[],depleted:{},events:[],log:[],owned:{Overworld:['0,0'],Nether:['0,0'],End:['0,0']}};
}
function session(id){return {user:{id,name:'Test '+id,email:id+'@example.test'},session:{userId:id,expiresAt:new Date(Date.now()+3600000),token:'never-return-token'}}}
async function createTestDatabase(t){
 const uri=process.env.BLOCKSHIRE_LOCAL_TEST_DATABASE;
 if(!uri){const db=new PGlite();t.after(()=>db.close());return db}
 const base=new URL(uri);
 if(base.hostname!=='127.0.0.1')throw new Error('Test DB must be disposable loopback Postgres');
 const {Pool}=require('pg');
 const admin=new Pool({connectionString:base.href});
 const name='cloud_test_'+randomUUID().replaceAll('-','');
 await admin.query('CREATE DATABASE '+name);
 base.pathname='/'+name;
 const pool=new Pool({connectionString:base.href});
 t.after(async()=>{await pool.end();await admin.query('DROP DATABASE '+name);await admin.end()});
 return {query:(sql,params)=>pool.query(sql,params),exec:sql=>pool.query(sql),
  connection:async fn=>{const c=await pool.connect();try{return await fn(c)}finally{c.release()}}};
}
async function fixture(t){
 const db=await createTestDatabase(t);
 await db.exec(migration);
 const store=createCloudStore(async(sql,args)=>(await db.query(sql,args)).rows);
 const testAuth=async(action,req)=>{
  const id=req.headers.cookie?.match(/^test=(alice|bob|expired|swapped)$/)?.[1];
  if(action==='sign-in')return Response.json({url:'https://accounts.google.com/oauth/v2/auth?test=1'},{headers:{'Set-Cookie':'test=challenge; Secure; HttpOnly'}});
  if(action==='sign-out')return Response.json({},{headers:{'Set-Cookie':'test=; Max-Age=0; HttpOnly'}});
  if(action==='callback')return Response.json(session('alice'),{headers:{'Set-Cookie':'test=alice; Secure; HttpOnly'}});
  if(id==='expired'){const bad=session('alice');bad.session.expiresAt=new Date(0);return Response.json(bad)}
  if(id==='swapped'){const bad=session('alice');bad.session.userId='bob';return Response.json(bad)}
  return id?Response.json(session(id)):null;
 };
 const server=createServer((req,res)=>{
  const route=req.url.split('?')[0].replace('/api/cloud-','');
  if(!handlers[route])return res.writeHead(404).end();
  return handlers[route](req,res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const handlers=Object.fromEntries(['session','save','lease','callback'].map(r=>[r,createCloudHandler(r,{origin,store,auth:testAuth})]));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 async function call(route,opts={}){
  const {method='GET',id='alice',body,raw,headers={}}=opts;
  const reqHeaders={...id&&{Cookie:'test='+id},...method!=='GET'&&{Origin:origin,'Content-Type':'application/json'},...headers};
  const response=await fetch(origin+'/api/cloud-'+route,{method,headers:reqHeaders,
    body:raw??(body===undefined?undefined:JSON.stringify(body)),redirect:'manual'});
  return {status:response.status,body:response.headers.get('content-type')?.includes('json')?await response.json():null,headers:response.headers};
 }
 return {db,store,call,origin};
}
const leaseArgs=(action,device=A,generation)=>({method:'POST',body:{action,clientId:device,...generation&&{generation}}});
const saveArgs=(baseRevision,save,clientId=A,generation=1,id='alice')=>({method:'PUT',id,body:{baseRevision,save,clientId,generation}});
function checkLease(device,generation){return {headers:{'X-Blockshire-Client':device,'X-Blockshire-Generation':String(generation)}}}
test('Neon OAuth continuation allows only the configured provider, exact init path and one token',async t=>{
 const base='https://example-branch.neonauth.ap-southeast-2.aws.neon.tech/db/auth';
 const init='/db/auth/sign-in/social/init';
 let destination=base+'/sign-in/social/init?token=synthetic-token';
 const auth=async()=>Response.json({url:destination}),store={};
 const server=createServer((req,res)=>handler(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port,handler=createCloudHandler('session',{origin,auth,store,authBase:base});
 const signIn=()=>fetch(origin+'/api/cloud-session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{"action":"sign-in"}'});
 const legit=await signIn();
 assert.equal(legit.status,200);
 assert.deepEqual(await legit.json(),{url:destination,providerOrigin:new URL(base).origin,providerPath:init});
 for(const next of [
  'https://example-branch.neonauth.ap-southeast-2.aws.neon.tech.evil.test'+init+'?token=t',
  'http://example-branch.neonauth.ap-southeast-2.aws.neon.tech'+init+'?token=t',
  'https://user@example-branch.neonauth.ap-southeast-2.aws.neon.tech'+init+'?token=t',
  base+'/other/sign-in/social/init?token=t',
  base+'/sign-in/social/init/',
  base+'/sign-in/social/init',
  base+'/sign-in/social/init?token=',
  base+'/sign-in/social/init?token=%20',
  base+'/sign-in/social/init?token=t&token=second',
  base+'/sign-in/social/init?token=t&redirect=https://evil.test',
  base+'/sign-in/social/init?token=t#fragment',
  'https://accounts.google.com/not-an-oauth-path?token=t'
 ]){
  destination=next;
  const result=await signIn();assert.equal(result.status,503,next);
  assert.deepEqual(await result.json(),{error:'auth_unavailable'});
 }
 destination='https://accounts.google.com/o/oauth2/v2/auth?client_id=synthetic';
 assert.deepEqual(await (await signIn()).json(),{url:destination});
});

test('auth derives the owner from a non-expired session, strips token and disallows cross-origin writes',async t=>{
 const {call,db}=await fixture(t);
 assert.equal((await call('session',{id:null})).body.user,null);
 assert.deepEqual((await call('session')).body,{user:{id:'alice',name:'Test alice',email:'alice@example.test'}});
 assert.equal((await call('save',{id:null})).status,401);
 assert.equal((await call('save',{id:'expired'})).status,401);
 assert.equal((await call('save',{id:'swapped'})).status,401);
 assert.equal((await call('save')).status,404);
 assert.equal((await call('save',{...saveArgs(0,sample()),headers:{Origin:'https://attacker.invalid'}})).status,403);
 assert.equal((await call('save',{...saveArgs(0,sample()),headers:{Origin:'null'}})).status,403);
 assert.equal((await call('save',{...saveArgs(0,sample()),headers:{'Content-Type':'text/plain'}})).status,415);
 assert.equal((await call('save',{...saveArgs(0,sample()),headers:{'Content-Encoding':'gzip'}})).status,415);
 assert.equal((await call('lease',{...leaseArgs('claim'),headers:{'Sec-Fetch-Site':'same-site'}})).status,403);
 assert.equal((await call('save',{...saveArgs(0,sample()),body:{...saveArgs(0,sample()).body,owner:'bob'}})).status,400);
 assert.equal((await call('lease',{method:'PUT'})).status,405);
 assert.equal((await call('callback?neon_auth_session_verifier=single-use',{id:null})).headers.get('location'),'/');
 assert.equal((await call('callback?return=https://attacker.invalid',{id:null})).headers.get('location'),'/?cloudAuth=error');
 const start=await call('session',{method:'POST',body:{action:'sign-in'}});
 assert.equal(start.body.url,'https://accounts.google.com/oauth/v2/auth?test=1');
 assert.match(start.headers.get('set-cookie'),/HttpOnly/);
 assert.deepEqual((await call('session',{method:'POST',body:{action:'sign-out'}})).body,{user:null});
 assert.equal((await db.query('SELECT owner FROM blockshire_cloud.presence')).rows.length,0);
});
test('real SQL enforces lease claim, explicit takeover, old-generation revocation, owner isolation and expiry',async t=>{
 const {call,db}=await fixture(t);
 const first=await call('lease',leaseArgs('claim'));
 assert.equal(first.status,200);assert.equal(first.body.generation,1);assert.equal(first.body.revision,0);
 const other=await call('lease',leaseArgs('claim',B));assert.equal(other.status,409);assert.equal(other.body.error,'already_playing');
 assert.equal((await call('save',saveArgs(0,sample(1)))).body.revision,1);
 const next=await call('lease',leaseArgs('switch',B));assert.equal(next.status,200);assert.equal(next.body.generation,2);assert.equal(next.body.revision,1);
 assert.equal((await call('save')).body.save.r.wood,1);
 assert.equal((await call('lease',checkLease(A,1))).body.error,'lease_lost');
 assert.equal((await call('lease',checkLease(B,2))).body.expiresAt,next.body.expiresAt);
 assert.equal((await call('save',saveArgs(1,sample(2),A,1))).body.error,'lease_lost');
 assert.equal((await call('lease',leaseArgs('release',A,1))).body.error,'lease_lost');
 assert.equal((await call('save',{id:'bob'})).status,404);
 assert.equal((await call('lease',{...checkLease(B,2),id:'bob'})).body.error,'lease_lost');
 const bob=await call('lease',{...leaseArgs('claim',B),id:'bob'});
 assert.equal(bob.body.generation,1);
 assert.equal((await call('save',saveArgs(0,sample(9),B,1,'bob'))).status,200);
 assert.equal((await call('save',{id:'bob'})).body.save.r.wood,9);
 assert.equal((await call('save')).body.save.r.wood,1);
 await db.exec("UPDATE blockshire_cloud.presence SET expires_at=clock_timestamp()-interval '1 second',last_takeover_at=clock_timestamp()-interval '3 minutes' WHERE owner='alice'");
 assert.equal((await call('lease',leaseArgs('renew',B,2))).body.error,'lease_lost');
 assert.equal((await call('save',saveArgs(1,sample(3),B,2))).body.error,'lease_lost');
 assert.equal((await call('lease',leaseArgs('claim',A))).body.generation,3);
 assert.equal((await call('lease',leaseArgs('release',A,3))).status,204);
 assert.equal((await call('lease',checkLease(A,3))).body.error,'lease_lost');
});
test('real SQL atomically prevents stale writes, avoids identical writes, and rate-limits changed snapshots',async t=>{
 const {call,db}=await fixture(t);
 assert.equal((await call('lease',leaseArgs('claim'))).status,200);
 const race=await Promise.all([call('save',saveArgs(0,sample(1))),call('save',saveArgs(0,sample(2)))]);
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 const accepted=(await call('save')).body;
 assert.equal(accepted.revision,1);
 const repeated=await call('save',saveArgs(0,accepted.save));
 assert.equal(repeated.body.unchanged,true);assert.equal(repeated.body.updatedAt,accepted.updatedAt);
 const paced=await call('save',saveArgs(1,sample(4)));
 assert.equal(paced.status,429);assert.ok(Number(paced.headers.get('retry-after'))>0);
 const stale=await call('save',saveArgs(0,sample(99)));
 assert.equal(stale.body.error,'revision_conflict');assert.equal(stale.body.revision,1);
 assert.equal(stale.body.updatedAt,accepted.updatedAt);
 const initialLease=(await call('lease',checkLease(A,1))).body;
 assert.equal((await call('lease',leaseArgs('renew',A,1))).body.expiresAt,initialLease.expiresAt);
 await db.exec("UPDATE blockshire_cloud.presence SET expires_at=clock_timestamp()+interval '25 seconds' WHERE owner='alice'");
 assert.equal((await call('save',saveArgs(1,accepted.save))).body.expiresAt,(await call('lease',checkLease(A,1))).body.expiresAt);
 const renewed=await call('lease',leaseArgs('renew',A,1));
 assert.ok(Date.parse(renewed.body.expiresAt)>Date.now()+140000);
 await db.exec("UPDATE blockshire_cloud.world SET saved_at=clock_timestamp()-interval '45 seconds' WHERE owner='alice'; UPDATE blockshire_cloud.presence SET expires_at=clock_timestamp()+interval '25 seconds' WHERE owner='alice'");
 const saved=await call('save',saveArgs(1,sample(6)));
 assert.equal(saved.body.revision,2);assert.ok(Date.parse(saved.body.expiresAt)>Date.now()+140000);
 assert.equal((await call('save')).body.save.r.wood,6);
});
test('validates save version, structural integrity and byte limit before storage',async t=>{
 const {call,origin}=await fixture(t);
 await call('lease',leaseArgs('claim'));
 assert.equal(validSave(sample()),true);
 for(const bad of [{garbage:1},{...sample(),version:999},{...sample(),realm:'Moon'},{...sample(),workers:[null]},
   {...sample(),r:{...sample().r,wood:-1}},{...sample(),workers:[sample().workers[0],sample().workers[0]]},
   {...sample(),name:'\ud800'},JSON.parse('{"__proto__":{},"version":2}')]){
  assert.equal((await call('save',saveArgs(0,bad))).status,422);
 }
 assert.equal((await call('save',{method:'PUT',raw:'{'})).status,400);
 assert.equal((await call('save',{method:'PUT',raw:Buffer.from([123,34,195,34,58,48,125])})).status,400);
 assert.equal((await call('save',saveArgs(0,{...sample(),padding:'a'.repeat(SAVE_BYTES)}))).status,413);
 const status=await new Promise((resolve,reject)=>{
  const req=request(origin+'/api/cloud-save',{method:'PUT',headers:{Origin:origin,Cookie:'test=alice','Content-Type':'application/json'}},res=>{
   res.resume();resolve(res.statusCode);
  });
  req.on('error',reject);
  for(let i=0;i<33;i++)req.write(Buffer.alloc(65536,97));
  req.end();
 });
 assert.equal(status,413);
 assert.equal((await call('save')).status,404);
});
test('migration grants only vetted functions; both runtime and ordinary roles cannot read raw tables',async t=>{
 const {db}=await fixture(t);
 await db.exec(migration);
 const run=async raw=>{
  const c={query:(sql,params)=>!params&&sql.includes(';')&&raw.exec?raw.exec(sql):raw.query(sql,params)};
  const suffix=randomUUID().replaceAll('-','');
  const ordinary='ordinary_'+suffix,runtime='runtime_'+suffix;
  await c.query('CREATE ROLE '+ordinary+'; CREATE ROLE '+runtime+';');
  try{
   await c.query('SET ROLE '+ordinary);
   await assert.rejects(c.query('SELECT * FROM blockshire_cloud.world'),/permission denied/);
   await assert.rejects(c.query("SELECT blockshire_cloud.change('alice','claim',$1::uuid,NULL)",[A]),/permission denied/);
   await c.query('RESET ROLE');
   await c.query('GRANT USAGE ON SCHEMA blockshire_cloud TO '+runtime+'; GRANT EXECUTE ON FUNCTION blockshire_cloud.read(text),blockshire_cloud.status(text,uuid,integer),blockshire_cloud.change(text,text,uuid,integer,integer,jsonb) TO '+runtime);
   await c.query('SET ROLE '+runtime);
   await assert.rejects(c.query('SELECT * FROM blockshire_cloud.world'),/permission denied/);
   await assert.rejects(c.query('DELETE FROM blockshire_cloud.presence'),/permission denied/);
   const cloud=createCloudStore(async(q,p)=>(await c.query(q,p)).rows);
   assert.equal(await cloud.read('alice'),null);
   assert.equal((await cloud.change('alice','claim',A,null,null,null)).generation,1);
   assert.equal((await cloud.status('alice',A,1)).generation,1);
   assert.equal((await cloud.change('alice','save',A,1,0,sample())).revision,1);
   assert.deepEqual((await cloud.read('alice')).save,sample());
  }finally{
   await c.query('RESET ROLE');
   await c.query('DROP OWNED BY '+ordinary+','+runtime+'; DROP ROLE '+ordinary+','+runtime);
  }
 };
 if(db.connection)await db.connection(run);
 else await run(db);
});
