'use strict';

const {before,after,test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path'),http=require('node:http'),fs=require('node:fs/promises');
const root=path.resolve(__dirname,'..');
const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,origin;
before(async()=>{
 server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!/^[a-z0-9.-]+\.(html|js|css|svg)$/i.test(name))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'}).end(await fs.readFile(path.join(root,name)))}
  catch{res.destroy()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--disable-background-networking','--disable-gpu']})
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>{server.close(r);server.closeAllConnections()})});
async function launch(t,phone){
 const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1000,height:750},isMobile:phone,hasTouch:phone,serviceWorkers:'block'});t.after(()=>ctx.close());
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/?cpu=1',{waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'Start guided game',exact:true}).click({timeout:30000});
 await p.evaluate(()=>{
  speed=0;closeModal();S.r.stone=2;S.r.wood=2;S.r.food=2;S.storageMaterialLimits={};
  renderStorageCapacityNotice(true);
 });
 return {p,errors}
}
test('Full storage is grouped, dismisses, and rearms only after meaningful space returns',{timeout:50000},async t=>{
 const {p,errors}=await launch(t,false),notice=p.getByRole('complementary',{name:'Storage warning'});
 await p.evaluate(()=>{S.r.wood=storageAutoCap('wood');S.r.stone=storageAutoCap('stone');renderStorageCapacityNotice()});
 await notice.getByText('Storage full: Wood, Stone',{exact:true}).waitFor();
 await notice.getByRole('button',{name:'Dismiss storage warning'}).click();
 assert.equal(await notice.isVisible(),false);
 assert.equal(await p.evaluate(()=>{
  S.r.wood--;renderStorageCapacityNotice();S.r.wood++;renderStorageCapacityNotice();
  return !$('storageCapacityNotice').hidden;
 }),false);
 await p.evaluate(()=>{S.r.stone-=12;renderStorageCapacityNotice();S.r.stone+=12;renderStorageCapacityNotice()});
 await notice.getByText('Storage full: Stone',{exact:true}).waitFor();
 await notice.getByRole('button',{name:'Manage storage'}).click();
 assert.equal(await p.evaluate(()=>selected?.kind), 'chest');
 assert.deepEqual(errors,[])
});
test('Mobile custom limit leads to Material limits, not physical capacity, and baseline is quiet',{timeout:50000},async t=>{
 const {p,errors}=await launch(t,true),notice=p.getByRole('complementary',{name:'Storage warning'});
 assert.equal(await p.evaluate(()=>{
  S.r.ore=storageAutoCap('ore');renderStorageCapacityNotice(true);renderStorageCapacityNotice();
  return !$('storageCapacityNotice').hidden;
 }),false);
 await p.evaluate(()=>{S.storageMaterialLimits.stone=3;S.r.stone=3;renderStorageCapacityNotice()});
 await notice.getByText('Custom limit reached: Stone',{exact:true}).waitFor();
 await p.evaluate(()=>$('builderRosterNotice').hidden=false);
 const build=await p.locator('#builderRosterNotice').boundingBox(),above=await notice.boundingBox();
 assert.ok(build&&above&&above.y+above.height<build.y+1);
 const rect=await notice.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=391&&rect.y>=0&&rect.y+rect.height<844);
 await notice.getByRole('button',{name:'Manage storage'}).tap();
 await p.getByRole('heading',{name:'Material limits',exact:true}).waitFor();assert.deepEqual(errors,[])
});
