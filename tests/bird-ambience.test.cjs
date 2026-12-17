'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
test('a bounded daytime flight of one or two birds uses the existing game renderer without creating entities',async()=>{
 const root=path.join(__dirname,'..'),shots=process.env.BIRD_SHOTS;
 const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',f=path.join(root,name);
  if(!/^[\w.-]+$/.test(name)||!types[path.extname(f)]||!fs.existsSync(f))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':types[path.extname(f)]});fs.createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-gpu']});
  for(const phone of [false,true]){
   const c=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:780},isMobile:phone,hasTouch:phone});
   await c.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());const page=await c.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto(url+'/?cpu=1&offline=1');
   await page.locator('#loading.hidden').waitFor({state:'attached'});await page.locator('#beginGuided').press('Enter');
   const result=await page.evaluate(()=>{
    speed=0;S.time=13;distance=36;az=.58;el=.8;target=[0,0,1];qualityMode='HD';prepareDynamicView();
    const snap=()=>JSON.stringify({...S,elapsed:0}),before=snap();
    const cycles=[0,1,2,3,4,5,6,7],one=cycles.find(i=>birdFlight(i).count===1),two=cycles.find(i=>birdFlight(i).count===2);
    const mesh=(i,t)=>{S.elapsed=birdStart(i)+t;return batches(drawFlyingBirds)};
    const quiet=mesh(two,-.1).length,a=mesh(one,3),b=mesh(two,3),next=mesh(two,3.25),after=mesh(two,8).length;
    const same=before===snap(),different=Array.from(b).some((v,i)=>v!==next[i]);
    qualityMode='Low';const low=mesh(two,3).length;qualityMode='HD';
    S.time=22;const night=mesh(two,3).length;S.time=13;
    S.realm='Nether';const nether=mesh(two,3).length;S.realm='Overworld';
    S.elapsed=birdStart(two)+3;renderer.update('dynamic',dynamicGeometry(.5));renderer.render(.5);
    return {one:a.length/9,two:b.length/9,quiet,after,same,different,low,night,nether};
   });
   assert.equal(result.one,324);assert.equal(result.two,648);assert.equal(result.different,true);assert.equal(result.same,true);
   assert.deepEqual([result.quiet,result.after,result.low,result.night,result.nether],[0,0,0,0,0]);
   if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,(phone?'phone':'desktop')+'.png')})}
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await page.evaluate(()=>batches(drawFlyingBirds).length),0);assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
