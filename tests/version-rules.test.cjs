'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {versionFrom,nextVersion,verifyAssets,verifyPush,writeVersion}=require('../scripts/version.cjs');
const html=(v,asset=v)=>'<meta name="blockshire-version" content="'+v+'"><script src="game.js?v='+asset+'"></script><link href="phone-ui.css?v='+asset+'">';
test('normal major, minor and patch increments reset lower fields',()=>{
  assert.equal(nextVersion('0.1.9','patch'),'0.1.10');
  assert.equal(nextVersion('2.1.10','minor'),'2.2.0');
  assert.equal(nextVersion('2.1.10','major'),'3.0.0');
});
test('first versioned release bootstraps at 0.1.0',()=>{
  assert.deepEqual(verifyPush(html('0.1.0'),'<html></html>'),{current:'0.1.0',previous:null});
  assert.throws(()=>verifyPush(html('9.0.0'),'<html></html>'),/first versioned/);
});
test('each later deployment needs a strictly greater unpadded x.y.z',()=>{
  assert.deepEqual(verifyPush(html('0.1.10'),html('0.1.9')),{current:'0.1.10',previous:'0.1.9'});
  assert.throws(()=>verifyPush(html('0.1.9'),html('0.1.9')),/must increase/);
  assert.throws(()=>verifyPush(html('0.1.9'),html('0.1.10')),/must increase/);
  assert.throws(()=>verifyPush(html('0.1.09'),html('0.1.8')),/unpadded/);
  assert.throws(()=>versionFrom(html('0.1.0')+html('0.1.0')),/must contain one/);
});
test('stale script and stylesheet tokens fail, and the bumper synchronizes each',()=>{
  assert.throws(()=>verifyAssets(html('0.1.10','0.1.9')),/game.js, phone-ui.css/);
  assert.equal(verifyAssets(writeVersion(html('0.1.9'),'0.1.10')),'0.1.10');
});
