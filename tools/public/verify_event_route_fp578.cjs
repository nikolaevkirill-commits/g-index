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
  afterDark:'18:02',sunset:'14:11:10.851',
 },
 barcelona:{
  place:{cityId:'barcelona',lat:41.38879,lon:2.15899,zone:'Europe/Madrid'},label:'Барселона',
  afterDark:'18:00',sunset:'16:31:01.695',
 },
};
const utc = time => Date.parse(day+'T'+time+(time.length===5?':00':'')+'Z');

function altitude(place,millis,body,refraction){
 const time=new Date(millis),observer=new Astronomy.Observer(place.lat,place.lon,0);
 const eq=Astronomy.Equator(body,time,observer,true,true);
 return Astronomy.Horizon(time,observer,eq.ra,eq.dec,refraction).altitude;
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
    {name:'sunset before the dark planet window',clock:daylight,expected:utc(spec.sunset),label:'Захід Сонця',body:'Sun'},
    {name:'planet above the horizon now',clock:darkClock,expected:darkClock,label:'Зараз над горизонтом · Сатурн',body:'Saturn',current:true},
   ];
   assert(altitude(spec.place,darkClock,'Sun')<-6,city+': planet test must start after civil twilight');
   if(city==='kyiv'){
    const clock=utc('14:42'),expected=utc('14:47:13.601');
    assert(altitude(spec.place,expected-1000,'Sun')>-6&&altitude(spec.place,expected+1000,'Sun')<=-6&&
      altitude(spec.place,expected,'Sun','normal')>-6,'refraction would change the twilight cutoff');
    cases.push({name:'already elevated planet at civil dusk',clock,expected,label:'Кінець цивільних сутінків · Сатурн',body:'Saturn'});
    for(const minutes of [38,41,51]){
     cases.push({name:'independent opening at 22:'+minutes+', Saturn is already up',clock:Date.UTC(2026,10,28,20,minutes),
      expected:Date.parse('2026-11-28T21:21:18.295Z'),label:'Юпітер досягає висоти 10°',body:'Jupiter',already:'Saturn'});
    }
   }
   for(const test of cases){
    const {p,context,errors}=await open(browser,base,city,{noaa:'fixture',at:test.clock});
    try{
     const current=p.locator('#nrRoute-today.active [data-planet-now]:not([hidden])');
     const nextEvent=p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden]) button[data-at]').first();
     const next=test.current?current:nextEvent;
     await next.waitFor({timeout:25000});
     const offered=await next.getAttribute('data-at');
     if(test.current){
      assert.equal(Date.parse(offered),test.clock);
      assert(Date.parse(await nextEvent.getAttribute('data-at'))>test.clock);
      assert.notEqual(await nextEvent.getAttribute('data-body'),'Saturn','a visible planet is not its own next event');
     }else{
      assert(Date.parse(offered)>test.clock,city+': the event must be strictly in the future');
      assert(Math.abs(Date.parse(offered)-test.expected)<=(test.clock===daylight?5:1000),city+': '+test.name+' UTC '+offered);
     }
     if(test.already){
      assert.equal(await current.getAttribute('data-body'),test.already);
      assert.equal(Date.parse(await current.getAttribute('data-at')),test.clock);
      assert(altitude(spec.place,test.clock,test.already,'normal')>10);
      assert(altitude(spec.place,Date.parse(offered)-1000,test.body,'normal')<10);
      assert(altitude(spec.place,Date.parse(offered)+1000,test.body,'normal')>=10);
     }
     if(city==='kyiv'&&test.clock===daylight){
      await next.evaluate(button=>{
       const offered=button.dataset.at;
       button.dataset.at='invalid';button.click();
       delete button.dataset.at;button.click();
       button.dataset.at=offered;
      });
      assert.equal(new URL(p.url()).hash,'#today','invalid or missing event times must stay on Today');
     }
     if(process.env.SKY_EVENT_SCREENSHOTS && (test.already&&test.clock===Date.UTC(2026,10,28,20,38)||test.current&&city==='barcelona')){
      const dir=process.env.SKY_EVENT_SCREENSHOTS;
      fs.mkdirSync(dir,{recursive:true});
      await nextEvent.screenshot({path:path.join(dir,city+' next event.png')});
      await current.screenshot({path:path.join(dir,city+' now.png')});
     }
     assert((await next.innerText()).includes(test.label+(test.current?'':' · '+spec.label)));
     const localClock=new Intl.DateTimeFormat('uk-UA',{timeZone:spec.place.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
     if(!test.current)assert.equal(await next.locator('time').innerText(),localClock.format(Date.parse(offered)));
     await p.evaluate(()=>window.scrollTo(0,120));
     await p.waitForFunction(()=>Math.abs(window.scrollY-120)<=2);
     if(test.current)await next.scrollIntoViewIfNeeded();
     const returnScroll=await p.evaluate(()=>window.scrollY);
     await next.tap();
     const time=p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time');
     await time.waitFor({timeout:20000});
     assert.equal(await time.getAttribute('datetime'),offered,city+': Sky opens the exact offered UTC');
     assert.equal(await time.innerText(),localClock.format(Date.parse(offered)));
     const guide=p.locator('#nrRoute-panch.active [data-look-body]').first();
     await guide.waitFor({timeout:15000});
     assert.equal(await guide.getAttribute('data-look-body'),test.body);
     assert(await guide.getAttribute('data-event-body')!==null,'the guide must mark the event body at the selected moment');
     await p.goBack();
     await p.waitForFunction(y=>location.hash==='#today'&&document.querySelector('#nrRoute-today.active')&&
      Math.abs(window.scrollY-y)<=2,returnScroll,{timeout:10000}).catch(async error=>{
       throw Error(test.name+': Back expected scroll '+returnScroll+', got '+await p.evaluate(()=>window.scrollY)+'; '+error.message);
      });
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
