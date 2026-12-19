'use strict';
const {test}=require('node:test'),A=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.join(__dirname,'..'),build=path.join(root,'public-build');
const type={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
test('Public privacy builds, opens from Google account gate and never requires an account',{timeout:50000},async t=>{
 execFileSync(process.execPath,[path.join(root,'scripts/build-public.cjs')]);
 const calls=[];
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/cloud-session'){calls.push(url.pathname);res.writeHead(200,{'Content-Type':'application/json'}).end('{"user":null}');return}
  const file=url.pathname==='/'?'index.html':url.pathname==='/privacy'?'privacy.html':url.pathname.slice(1);
  if(!/^[a-z0-9.-]+\.(?:html|js|css|svg|webp)$/.test(file)||!fs.existsSync(path.join(build,file)))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type[file.split('.').at(-1)]}).end(fs.readFileSync(path.join(build,file)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--disable-gpu','--disable-dev-shm-usage']});
 t.after(async()=>{await browser.close();await new Promise(r=>{server.close(r);server.closeAllConnections()})});
 const phone=await browser.newContext({viewport:{width:320,height:568},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 await phone.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await phone.newPage();
 await p.goto(origin+'/?cpu=1');
 await p.getByRole('button',{name:'Continue with Google',exact:true}).waitFor();
 await p.getByText(/voxel city-builder/).waitFor();
 const privacy=p.getByRole('link',{name:'Privacy policy',exact:true});
 A.equal(await privacy.getAttribute('href'),'/privacy');
 await privacy.tap();
 await p.getByRole('heading',{name:'Blockshire privacy policy'}).waitFor();
 A.equal(new URL(p.url()).pathname,'/privacy');
 A.equal(await p.locator('a[href="mailto:assetwarden@gmail.com"]').count(),1);
 A.equal(await p.locator('script').count(),0);
 A.equal(calls.length,1);
 const direct=await browser.newContext({javaScriptEnabled:false});
 const q=await direct.newPage();
 A.equal((await q.goto(origin+'/privacy')).status(),200);
 await q.getByRole('heading',{name:'Blockshire privacy policy'}).waitFor();
 A.equal(calls.length,1);
});
