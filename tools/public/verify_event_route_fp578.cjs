'use strict';
// FP578: first-screen event order, the same UTC in Sky, scroll restored on Back,
// and the NOAA source state stated before any tap.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const Astronomy=require('../../astronomy-engine-2.1.19.min.js');

const root=path.resolve(__dirname,'../..');
const step = 10 * 60_000;
const day = '2026-11-16';
const daylight = Date.parse(day+'T13:02:00Z');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json',
 '.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'};
const server=http.createServer((request,response)=>{
 const rel=decodeURIComponent(new URL(request.url,'http://local').pathname).slice(1)||'index.html';
 const full=path.resolve(root,rel);
 if(!full.startsWith(root+path.sep))return response.writeHead(403).end();
 fs.readFile(full,(error,body)=>error?response.writeHead(404).end():
  response.writeHead(200,{'content-type':mime[path.extname(full)]||'application/octet-stream'}).end(body));
});
const cities={
 kyiv:{
  place:{cityId:'kyiv',lat:50.4501,lon:30.5234,zone:'Europe/Kyiv'},label:'Київ',
  afterDark:'18:02',sunset:'14:11:10.851',firstDarkPlanet:'14:50',
 },
 barcelona:{
  place:{cityId:'barcelona',lat:41.38879,lon:2.15899,zone:'Europe/Madrid'},label:'Барселона',
  afterDark:'18:00',sunset:'16:31:01.695',firstDarkPlanet:'17:10',
 },
};
const utc = time => Date.parse(day+'T'+time+(time.length===5?':00':'')+'Z');

function solarAltitude(place,millis,refraction){
 const time=new Date(millis),observer=new Astronomy.Observer(place.lat,place.lon,0);
 const sun=Astronomy.Equator('Sun',time,observer,true,true);
 return Astronomy.Horizon(time,observer,sun.ra,sun.dec,refraction).altitude;
}
async function open(browser,base,city,{noaa,at=daylight}){
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'uk-UA',
  timezoneId:'Europe/Kyiv',serviceWorkers:'block',reducedMotion:'reduce'});
 await context.addInitScript(place=>{
  localStorage.setItem('gidx_onboard_done_v2','1');localStorage.setItem('srPrivacyNoticeDismissed','1');
  localStorage.setItem('gindex_local_context_v1',JSON.stringify(place));
 },{...cities[city].place,saved_at:new Date(at).toISOString()});
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(noaa==='missing'&&url.includes('/noaa/receipts/cloud.json'))return route.abort();
  return url.startsWith(base)?route.continue():route.abort();
 });
 const p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.clock.setFixedTime(new Date(at));
 await p.goto(base+'/index.html?channel=play#today',{waitUntil:'load'});
 return {p,context,errors};
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch(),base='http://127.0.0.1:'+server.address().port;
 try{
  for(const [city,spec] of Object.entries(cities)){
   const darkClock=utc(spec.afterDark);
   const cases=[
    {name:'sunset before the dark planet window',clock:daylight,expected:utc(spec.sunset),label:'Захід Сонця'},
    {name:'planet on the first future grid step',clock:darkClock,expected:utc('18:10'),label:'Сатурн над горизонтом'},
   ];
   assert(cases[0].expected<utc(spec.firstDarkPlanet),city+': sunset fixture must precede the planet window');
   assert.equal(cases[1].expected,(Math.floor(darkClock/step)+1)*step);
   assert(solarAltitude(spec.place,darkClock)<-6,city+': planet test must start after civil twilight');
   if(city==='kyiv'){
    const clock=utc('14:42'),expected=utc(spec.firstDarkPlanet);
    assert.equal(expected,(Math.floor(clock/step)+1)*step);
    assert(solarAltitude(spec.place,expected-step)>-6&&solarAltitude(spec.place,expected)<=-6&&
      solarAltitude(spec.place,expected,'normal')>-6,'verify a step where refraction would change the cutoff');
    cases.push({name:'above-horizon planet at the geometric twilight cutoff',clock,expected,label:'Сатурн над горизонтом'});
   }
   for(const test of cases){
    const {p,context,errors}=await open(browser,base,city,{noaa:'fixture',at:test.clock});
    try{
     const next=p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden]) button[data-at]').first();
     await next.waitFor({timeout:25000});
     const offered=await next.getAttribute('data-at');
     assert(Date.parse(offered)>test.clock,city+': the event must be strictly in the future');
     if(test.clock===daylight){
      // The approximate rise/set search can differ by a millisecond between runtimes.
      assert(Math.abs(Date.parse(offered)-test.expected)<=5,city+': expected sunset, got '+offered);
     }else{
      assert.equal(Date.parse(offered),test.expected,city+': '+test.name);
     }
     assert.match(await next.innerText(),new RegExp(test.label+' · '+spec.label));
     const localClock=new Intl.DateTimeFormat('uk-UA',{timeZone:spec.place.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
     assert.equal(await next.locator('time').innerText(),localClock.format(Date.parse(offered)));
     await p.evaluate(()=>window.scrollTo(0,120));
     await p.waitForFunction(()=>Math.abs(window.scrollY-120)<=2);
     await next.tap();
     const time=p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time');
     await time.waitFor({timeout:20000});
     assert.equal(await time.getAttribute('datetime'),offered,city+': Sky opens the exact offered UTC');
     assert.equal(await time.innerText(),localClock.format(Date.parse(offered)));
     const guide=p.locator('#nrRoute-panch.active [data-look-body]').first();
     await guide.waitFor({timeout:15000});
     assert.equal(await guide.getAttribute('data-look-body'),test.clock===daylight?'Sun':'Saturn');
     assert(await guide.getAttribute('data-event-body')!==null,'the guide must mark the event body at the selected moment');
     await p.goBack();
     await p.waitForFunction(()=>location.hash==='#today'&&document.querySelector('#nrRoute-today.active')&&
      Math.abs(window.scrollY-120)<=2,null,{timeout:10000});
     assert.deepEqual(errors,[]);
     console.log('PASS fp578 '+city+': '+test.name+', '+offered+', local '+localClock.format(Date.parse(offered))+' and Back');
    }finally{await context.close();}
   }
  }
  const {p,context,errors}=await open(browser,base,'kyiv',{noaa:'missing'});
  try{
   await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-p0-source] [data-hourly-source]')?.dataset.state==='unavailable',null,{timeout:15000});
   assert.match(await p.locator('#nrRoute-today [data-hourly-source]').innerText(),/немає квитанції/);
   assert.equal(await p.locator('[data-hourly-noaa]:not([hidden])').count(),0,'stated without opening the panel');
   assert.deepEqual(errors,[]);
  }finally{await context.close();}
  console.log('PASS fp578: event order and exact UTC in Sky (Kyiv, Barcelona), Back restores scroll, NOAA state before tap');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
