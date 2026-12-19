'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const INDEX=path.join(ROOT,'index.html');
const VERSION=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const META=/<meta name="blockshire-version" content="([^"]*)">/g;
const ASSETS=/((?:src|href)="([a-z0-9-]+\.(?:css|js|svg)))(?:\?v=([^"]+))?(")/gi;

function versionFrom(html, {allowMissing=false}={}) {
  const matches=[...html.matchAll(META)];
  if(allowMissing&&!matches.length)return null;
  if(matches.length!==1||!VERSION.test(matches[0][1])) {
    throw new Error('index.html must contain one unpadded x.y.z application version.');
  }
  return matches[0][1];
}
function numberParts(version){
  if(!VERSION.test(version))throw new Error('Invalid application version: '+version);
  return version.split('.').map(BigInt);
}
function compareVersions(a,b) {
  const av=numberParts(a),bv=numberParts(b);
  for(let i=0;i<3;i++)if(av[i]!==bv[i])return av[i]>bv[i]?1:-1;
  return 0;
}
function nextVersion(current,part) {
  const index=['major','minor','patch'].indexOf(part);
  if(index<0)throw new Error('Use major, minor, or patch.');
  return numberParts(current).map((n,i)=>i<index?n:i===index?n+1n:0n).join('.');
}
function writeVersion(html,version) {
  numberParts(version);
  versionFrom(html);
  return html.replace(META,'<meta name="blockshire-version" content="'+version+'">')
    .replace(ASSETS,(_,open,_file,_old,close)=>open+'?v='+version+close);
}
function verifyAssets(html) {
  const version=versionFrom(html);
  const matches=[...html.matchAll(ASSETS)];
  if(!matches.some(match=>match[2]==='game.js'))throw new Error('No game.js runtime reference to verify.');
  const stale=matches.filter(match=>match[3]!==version).map(match=>match[2]);
  if(stale.length)throw new Error('Asset cache version does not match '+version+': '+[...new Set(stale)].join(', ')+'. Run sync.');
  return version;
}
// Only Markdown notes may reach main without a release. Anything the browser
// loads, plus tests, scripts and workflows, still needs a higher version.
const NOTES=/^(?:docs\/(?:[^/]+\/)*[^/]+|[^/]+)\.md$/i;
function documentationOnly(files) {
  return files.length>0&&files.every(file=>NOTES.test(file));
}
function verifyPush(currentHtml,baseHtml,{changed=[]}={}) {
  const current=verifyAssets(currentHtml), previous=versionFrom(baseHtml,{allowMissing:true});
  if(previous!==null&&current===previous&&documentationOnly(changed))return {current,previous,notesOnly:true};
  if(previous===null) {
    if(current!=='0.1.0')throw new Error('The first versioned release must be 0.1.0.');
  } else if(compareVersions(current,previous)<=0) {
    throw new Error('Application version must increase on every release push ('+previous+' → '+current+').');
  }
  return {current,previous};
}
function checkRef(ref) {
  if(/^0{40}$/.test(ref))throw new Error('No prior main revision in this push. Run the preflight against a known release ref.');
  if(!/^[0-9A-Za-z][0-9A-Za-z._/-]*$/.test(ref)||ref.includes('..'))throw new Error('Use a local branch or commit as the comparison base.');
}
// Renames are split into a removal and an addition, so moving a game file into
// docs/ is never mistaken for a notes change. Untracked files count as well.
function changedSince(ref) {
  checkRef(ref);
  const list=args=>execFileSync('git',args,{cwd:ROOT,encoding:'utf8'}).split('\0').filter(Boolean);
  return [...new Set([...list(['diff','--name-only','--no-renames','-z',ref,'--']),...list(['ls-files','--others','--exclude-standard','-z'])])];
}
function indexAt(ref) {
  checkRef(ref);
  return execFileSync('git',['show',ref+':index.html'],{cwd:ROOT,encoding:'utf8'});
}
if(require.main===module){
  try{
    const [command,arg]=process.argv.slice(2),html=fs.readFileSync(INDEX,'utf8');
    if(command==='bump'){
      const version=nextVersion(versionFrom(html),arg);
      fs.writeFileSync(INDEX,writeVersion(html,version));
      console.log('Blockshire '+version+'. Include index.html in the release commit.');
    } else if(command==='sync'){
      const version=versionFrom(html);
      fs.writeFileSync(INDEX,writeVersion(html,version));
      console.log('Asset version tokens synced to '+version+'.');
    } else if(command==='check'){
      if(!arg)throw new Error('Supply the current deployed ref, e.g. origin/main.');
      const {current,previous,notesOnly}=verifyPush(html,indexAt(arg),{changed:changedSince(arg)});
      if(notesOnly)console.log('Only Markdown notes changed. Blockshire stays at '+current+'.');
      else console.log('Blockshire version check: '+(previous||'unversioned')+' → '+current+'.');
    } else throw new Error('Usage: node scripts/version.cjs bump <patch|minor|major> | sync | check <base-ref>');
  } catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={changedSince,compareVersions,documentationOnly,nextVersion,verifyAssets,verifyPush,versionFrom,writeVersion};
