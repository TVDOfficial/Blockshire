'use strict';
function iso(v){return v==null?null:new Date(v).toISOString()}
function createCloudStore(query){
 async function run(statement,params){
  const [row]=await query(statement,params);
  const result=row.outcome;
  if(!result)return null;
  if(Object.hasOwn(result,'expiresAt'))result.expiresAt=iso(result.expiresAt);
  if(Object.hasOwn(result,'updatedAt'))result.updatedAt=iso(result.updatedAt);
  return result;
 }
 return {
  read(owner){
   return run('SELECT blockshire_cloud.read($1) AS outcome',[owner]);
  },
  status(owner,device,generation){
   return run('SELECT blockshire_cloud.status($1,$2::uuid,$3::integer) AS outcome',[owner,device,generation]);
  },
  change(owner,action,device,generation,base,save){
   return run('SELECT blockshire_cloud.change($1,$2,$3::uuid,$4::integer,$5::integer,$6::jsonb) AS outcome',
    [owner,action,device,generation,base,save===null?null:JSON.stringify(save)]);
  }
 };
}
module.exports={createCloudStore};
