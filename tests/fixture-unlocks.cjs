'use strict';

// These Playwright fixtures start from a disposable advanced build catalog.
// The hook exists only in responses from the tests' local HTTP servers.
const {strict:assert}=require('node:assert');
function withFixtureUnlocks(file,data){
 if(file!=='game.js')return data;
 let code=data.toString('utf8');
 for(const [from,to] of [
  ['function techLocked(type){','function techLocked(type){if(devOptions.unlocks)return "";'],
  ['function buildLimit(type,count=1){','function buildLimit(type,count=1){if(devOptions.unlocks)return "";'],
  ['if(upgradeRequirements(b).some(r=>!r.ok))','if(!devOptions.unlocks&&upgradeRequirements(b).some(r=>!r.ok))']
 ]){
  assert.equal(code.split(from).length,2,'Fixture hook drifted: '+from);
  code=code.replace(from,to);
 }
 return 'const devOptions={unlocks:false};\n'+code;
}
module.exports={withFixtureUnlocks};
