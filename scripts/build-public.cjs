'use strict';
const fs=require('node:fs');
const path=require('node:path');

const root=fs.realpathSync(path.resolve(__dirname,'..'));
const output=path.join(root,'public-build');
if(path.relative(root,output)!=='public-build')throw new Error('Invalid public build directory');
if(fs.existsSync(output)){
 if(fs.lstatSync(output).isSymbolicLink()||fs.realpathSync(output)!==output)
  throw new Error('Refusing to replace a redirected public build directory');
 fs.rmSync(output,{recursive:true,force:true});
}
fs.mkdirSync(output);

const copy=(rel)=>fs.copyFileSync(path.join(root,rel),path.join(output,rel));
for(const item of fs.readdirSync(root,{withFileTypes:true})){
 if(item.isFile()&&/^[a-z0-9.-]+\.(?:html|css|js|svg|webp|png|ico|woff2?)$/i.test(item.name))copy(item.name);
}
const music=path.join(root,'music');
fs.mkdirSync(path.join(output,'music'));
for(const item of fs.readdirSync(music,{withFileTypes:true})){
 if(item.isFile()&&/^[a-z0-9.-]+\.(?:mp3|ogg|wav)$/i.test(item.name))copy(path.join('music',item.name));
}
