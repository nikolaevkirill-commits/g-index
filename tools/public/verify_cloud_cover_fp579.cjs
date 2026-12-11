'use strict';
// FP579: opt-in cloud cover under the first-screen event.
// Nothing leaves the device before consent; coordinates are rounded; failure keeps the event usable;
// turning it off removes the cache; the Google Play channel never shows or requests it.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');

const root=path.resolve(__dirname,'../..');
const at=Date.parse('2026-11-16T11:02:00Z'), first=Date.parse('2026-11-16T00:00:00Z');
const hours=Array.from({length:72},(_,i)=>new Date(first+i*3600e3).toISOString().slice(0,16));
const cover=hours.map((_,i)=>i%3===0?85:i%3===1?10:40);
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json',
 '.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'};
const server=http.createServer((request,response)=>{
 const rel=decodeURIComponent(new URL(request.url,'http://local').pathname).slice(1)||'index.html';
 const full=path.resolve(root,rel);
 if(!full.startsWith(root+path.sep))return response.writeHead(403).end();
 fs.readFile(full,(error,body)=>error?response.writeHead(404).end():
  response.writeHead(200,{'content-type':mime[path.extname(full)]||'application/octet-stream'}).end(body));
});
const places={
 kyiv:{cityId:'kyiv',lat:50.4501,lon:30.5234,zone:'Europe/Kyiv',cell:['50.5','30.5'],receivedAt:'13:02'},
 barcelona:{cityId:'barcelona',lat:41.38879,lon:2.15899,zone:'Europe/Madrid',cell:['41.4','2.2'],receivedAt:'12:02'},
};
async function open(browser,base,city,{query='',weather='ok'}={}){
 const context=await browser.newContext({viewport:{width:320,height:741},hasTouch:true,isMobile:true,locale:'uk-UA',
  timezoneId:'Europe/Kyiv',serviceWorkers:'block',reducedMotion:'reduce'});
 const {cell,receivedAt,...place}=places[city];
 await context.addInitScript(value=>{
  localStorage.setItem('gidx_onboard_done_v2','1');localStorage.setItem('srPrivacyNoticeDismissed','1');
  localStorage.setItem('gindex_local_context_v1',JSON.stringify(value));
 },{...place,saved_at:new Date(at).toISOString()});
 const weatherRequests=[];
 await context.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname==='api.open-meteo.com'){
   weatherRequests.push({search:url.searchParams,cookie:request.headers().cookie,referer:request.headers().referer});
   if(weather==='fail'||(weather==='recover'&&weatherRequests.length===1))return route.fulfill({status:503,body:''});
   return route.fulfill({json:{hourly:{time:hours,cloud_cover:cover}},headers:{'access-control-allow-origin':'*'}});
  }
  return request.url().startsWith(base)?route.continue():route.abort();
 });
 const p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.clock.setFixedTime(new Date(at));
 await p.goto(base+'/index.html'+query+'#today',{waitUntil:'load'});
 const preview=p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden])');
 await preview.locator('button[data-at]').first().waitFor({timeout:25000});
 return {p,context,errors,preview,weatherRequests};
}
async function verifyRevokedRequest(p,preview){
 const host=preview.locator('[data-sky-cloud]');
 const optin=host.locator('[data-cloud-optin]'),off=host.locator('[data-cloud-off]');
 await p.evaluate(()=>{
  const original=window.fetch;
  window.cloudFixtures=[];
  window.fetch=(url,options)=>{
   if(new URL(url,document.baseURI).hostname!=='api.open-meteo.com')return original(url,options);
   // Deliberately allow an already-delivered response body to settle after the request is aborted.
   let release;
   const body=new Promise(resolve=>{release=resolve;});
   window.cloudFixtures.push({signal:options.signal,release});
   return Promise.resolve({ok:true,json:()=>body});
  };
 });
 await optin.tap();
 await p.waitForFunction(()=>window.cloudFixtures.length===1);
 await host.locator('[data-cloud-state="loading"]').waitFor();
 await off.tap();
 await optin.waitFor();
 assert.equal(await p.evaluate(()=>window.cloudFixtures[0].signal.aborted),true,'turning off aborts the old request');
 assert.equal(await p.evaluate(()=>localStorage.getItem('sr_cloud_cache_v1')),null);
 assert.equal(await p.evaluate(()=>document.activeElement?.dataset.cloudOptin!==undefined),true);
 await optin.tap();
 await p.waitForFunction(()=>window.cloudFixtures.length===2);
 const release=async(index,cloudCover)=>{
  await p.evaluate(async({index,hours,cloudCover})=>{
   window.cloudFixtures[index].release({hourly:{time:hours,cloud_cover:hours.map(()=>cloudCover)}});
   await new Promise(resolve=>setTimeout(resolve,0));
  },{index,hours,cloudCover});
 };
 await release(0,85);
 assert.equal(await p.evaluate(()=>localStorage.getItem('sr_cloud_cache_v1')),null,'an old response cannot restore the cache after renewed consent');
 await host.locator('[data-cloud-state="loading"]').waitFor();
 await release(1,10);
 const current=host.locator('[data-cloud-state="ready"]');
 await current.waitFor();
 assert.equal(await current.getAttribute('data-cover'),'10','only the current consent can display a result');
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch(),base='http://127.0.0.1:'+server.address().port;
 try{
  for(const city of Object.keys(places)){
   const {p,context,errors,preview,weatherRequests}=await open(browser,base,city);
   try{
    const host=preview.locator('[data-sky-cloud]'),optin=host.locator('[data-cloud-optin]');
    await optin.waitFor();
    assert.match(await optin.innerText(),/~10 км на Open-Meteo/);
    await p.waitForTimeout(800);
    assert.equal(weatherRequests.length,0,'no weather request before consent');
    await optin.tap();
    const line=host.locator('[data-cloud-state="ready"]');
    await line.waitFor({timeout:10000});
    const eventTime=await preview.locator('button[data-at]').first().getAttribute('data-at');
    const hour=Math.floor((Date.parse(eventTime)-first)/3600e3);
    assert(Number.isInteger(cover[hour]),'the event must be inside the mocked forecast');
    const condition={10:'ясно',40:'мінлива',85:'похмуро'}[cover[hour]];
    assert.equal(await line.innerText(),'Хмарність '+cover[hour]+' % · '+condition+' · Open-Meteo · отримано '+places[city].receivedAt);
    assert.equal(weatherRequests.length,1);
    const sent=weatherRequests[0].search;
    assert.deepEqual([sent.get('latitude'),sent.get('longitude')],places[city].cell,'coordinates rounded to 0.1°');
    assert.equal(weatherRequests[0].cookie,undefined);assert.equal(weatherRequests[0].referer,undefined);
    assert.equal(await p.evaluate(()=>document.activeElement?.dataset.cloudOff!==undefined),true,'focus moves to the turn-off control');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await host.locator('[data-cloud-off]').tap();
    await optin.waitFor();
    assert.equal(await p.evaluate(()=>localStorage.getItem('sr_cloud_cache_v1')),null,'cache removed when turned off');
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context,errors,preview,weatherRequests}=await open(browser,base,'kyiv');
   try{
    await verifyRevokedRequest(p,preview);
    assert.equal(weatherRequests.length,0,'the deferred browser fixtures must never go to the weather endpoint');
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context,errors,preview,weatherRequests}=await open(browser,base,'kyiv',{weather:'fail'});
   try{
    await preview.locator('[data-cloud-optin]').tap();
    await preview.locator('[data-cloud-state="missing"]').waitFor({timeout:10000});
    const initialOff=await preview.locator('[data-cloud-off]').elementHandle();
    const initialRetry=await preview.locator('[data-cloud-retry]').elementHandle();
    const redraw=()=>p.evaluate(async({at,place})=>{
     const host=document.querySelector('#nrRoute-today [data-sky-cloud]');
     await SRCloudCover.render(host,place,at);
    },{at,place:places.kyiv});
    for(let i=0;i<3;i++)await redraw();
    assert.equal(weatherRequests.length,1,'a failed request is not repeated on each render');
    assert(await initialOff.evaluate(el=>el.isConnected&&el.matches('[data-cloud-off]')),'keep the turn-off target across redraws');
    assert(await initialRetry.evaluate(el=>el.isConnected&&el.matches('[data-cloud-retry]')),'keep the retry target across redraws');
    await p.clock.setFixedTime(new Date(at+31000));
    await redraw();
    assert.equal(weatherRequests.length,2,'after cooldown a new request can be attempted');
    await preview.locator('[data-cloud-off]').tap();
    await preview.locator('[data-cloud-optin]').tap();
    await preview.locator('[data-cloud-state="missing"]').waitFor();
    assert.equal(weatherRequests.length,3,'revocation clears the transient failure');
    await preview.locator('button[data-at]').first().tap();
    await p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time').waitFor({timeout:20000});
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context,errors,preview,weatherRequests}=await open(browser,base,'kyiv',{weather:'recover'});
   try{
    assert.equal(weatherRequests.length,0);
    await preview.locator('[data-cloud-optin]').tap();
    await preview.locator('[data-cloud-state="missing"]').waitFor();
    await preview.locator('[data-cloud-retry]').tap();
    await preview.locator('[data-cloud-state="ready"]').waitFor();
    assert.equal(weatherRequests.length,2,'explicit retry clears the failure immediately');
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context,errors,preview,weatherRequests}=await open(browser,base,'kyiv',{query:'?channel=play'});
   try{
    await p.waitForTimeout(800);
    assert.equal(await preview.locator('[data-sky-cloud]:not([hidden])').count(),0,'hidden in the Google Play channel');
    assert.equal(weatherRequests.length,0);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  console.log('PASS fp579 cloud cover: consent first, rounded coordinates, no cookie or referrer, Kyiv/Barcelona event hours, failure keeps the event, revocation blocks late responses, off in Play channel');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
