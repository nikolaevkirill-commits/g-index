'use strict';
// FP579: a reminder 15 minutes before the sky moment opened from an event.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium,webkit}=require('playwright');

const useWebKit=process.argv.includes('--webkit');
const browserType=useWebKit?webkit:chromium;
const entry=useWebKit?'classic.html':'index.html';
const delay=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
const unavailableFeeds=['/future_kp.json','/SPACE_WEATHER_CONTEXT_v1.json',
 '/consumer_cloud/sky.json','/consumer_cloud/forecast.json','/consumer_cloud/space_weather.json',
 '/panchanga_reference_check_v1.json'];

const root=path.resolve(__dirname,'../..');
const at=Date.parse('2026-11-16T13:02:00Z');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json',
 '.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'};
const server=http.createServer((request,response)=>{
 const rel=decodeURIComponent(new URL(request.url,'http://local').pathname).slice(1)||'index.html';
 const full=path.resolve(root,rel);
 if(!full.startsWith(root+path.sep))return response.writeHead(403).end();
 fs.readFile(full,(error,body)=>error?response.writeHead(404).end():
  response.writeHead(200,{'content-type':mime[path.extname(full)]||'application/octet-stream'}).end(body));
});
const place={cityId:'kyiv',lat:50.4501,lon:30.5234,zone:'Europe/Kyiv',saved_at:new Date(at).toISOString()};
async function open(browser,base,{permission='granted',stored=null}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'uk-UA',
  timezoneId:'Europe/Kyiv',serviceWorkers:'block',reducedMotion:'reduce'});
 await context.addInitScript(({place,permission,stored,fixedAt,unavailableFeeds})=>{
  // External weather services are outside the reminder fixture. Keep WebKit's
  // navigation-time fetches local even before its request routes are active.
  const fetchLocal=window.fetch.bind(window);
  window.fetch=(request,options)=>{
   const address=new URL(request instanceof Request?request.url:request,location.href);
   if(address.origin===location.origin&&!unavailableFeeds.includes(address.pathname))return fetchLocal(request,options);
   return Promise.resolve(new Response('',{status:503}));
  };
  if(fixedAt!==null){
   const RealDate=Date;
   const now=()=>Number(sessionStorage.getItem('reminder-test-clock')??fixedAt);
   window.Date=new Proxy(RealDate,{
    apply:()=>new RealDate(now()).toString(),
    construct:(target,args,newTarget)=>Reflect.construct(target,args.length?args:[now()],newTarget),
    get:(target,key)=>key==='now'?now:Reflect.get(target,key),
   });
  }
  localStorage.setItem('gidx_onboard_done_v2','1');localStorage.setItem('srPrivacyNoticeDismissed','1');
  localStorage.setItem('gindex_local_context_v1',JSON.stringify(place));
  if(stored&&!sessionStorage.getItem('reminder-test-initialized')){
   localStorage.setItem('sr_event_reminder_v1',JSON.stringify(stored));
   sessionStorage.setItem('reminder-test-initialized','1');
  }
  window.__shown=[];
  class FakeNotification{constructor(title,options){window.__shown.push({title,...options});}
   static get permission(){return permission;} static async requestPermission(){return permission;}}
  window.Notification=FakeNotification;
  navigator.serviceWorker.getRegistration=async()=>({showNotification:async(title,options)=>window.__shown.push({title,...options})});
 },{place,permission,stored,fixedAt:useWebKit?at:null,unavailableFeeds:useWebKit?unavailableFeeds:[]});
 const localAuthority=new URL(base).host.replaceAll('.','\\.');
 await context.route(new RegExp('^https?://(?!'+localAuthority+'/)'),route=>
  route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'},body:''}));
 const p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await startClock(p);
 await p.goto(base+'/'+entry+'?channel=play#today',{waitUntil:'load'});
 return {p,context,errors};
}
async function startClock(p){
 if(!useWebKit)await p.clock.install({time:new Date(at)});
}
function setWebKitTime(p,instant){
 return p.evaluate(value=>sessionStorage.setItem('reminder-test-clock',String(value)),instant);
}
async function waitForDelivery(p,due){
 const fireAt=due-15*60000;
 if(useWebKit){
  // Advance Date independently of WebKit's native timers and let the real timer fire.
  await p.waitForLoadState('networkidle');
  await setWebKitTime(p,fireAt-5000);
  await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.SREventReminder?.pending(),null,{timeout:10000});
  assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),due,'reload preserves the reminder');
  await delay(3000);
  assert.equal(await p.evaluate(()=>window.__shown.length),0,'notification must not fire before its due time');
  await setWebKitTime(p,fireAt);
 }else{
  await p.reload({waitUntil:'load'});
  const before=fireAt-(await p.evaluate(()=>Date.now()))-1000;
  assert(before>0,'fixture must still be before its due time after reload');
  await p.clock.fastForward(before);
  assert.equal(await p.evaluate(()=>window.__shown.length),0,'notification must not fire before its due time');
  await p.clock.fastForward(1100);
 }
 await p.waitForFunction(()=>window.__shown.length===1,null,{timeout:15000});
}
async function openSky(p){
 const next=p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden]) button[data-at]').first();
 await next.waitFor({timeout:25000});
 await next.tap();
 await p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time').waitFor({timeout:20000});
 return p.locator('#nrRoute-panch.active [data-event-reminder]');
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await browserType.launch(),base='http://127.0.0.1:'+server.address().port;
 console.log(`${browserType.name()} ${browser.version()} / ${entry}`);
 try{
  {
   const {p,context,errors}=await open(browser,base);
   try{
    const box=await openSky(p),button=box.locator('button');
    await button.waitFor();
    assert.equal(await button.innerText(),'Нагадати за 15 хв · 15:56');
    await button.tap();
    await p.waitForFunction(()=>document.querySelector('[data-event-reminder] button')?.getAttribute('aria-pressed')==='true');
    assert.match(await box.locator('[data-reminder-status]').innerText(),/Нагадування о 15:56/);
    const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('sr_event_reminder_v1')));
    assert.equal(saved.at,Date.parse('2026-11-16T14:11:10.851Z'));
    assert.equal(saved.label,'Захід Сонця · Київ · 16:11');
    const later=new Date(saved.at+30*60000).toISOString();
    await p.evaluate(iso=>window.SRSkyTime.selectMoment(iso),later);
    assert.equal(await button.innerText(),'Замінити нагадування о 15:56 на 16:26');
    assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),saved.at,'changing the sky moment does not replace a reminder');
    await button.tap();
    assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),Date.parse(later));
    await button.tap();
    assert.equal(await p.evaluate(()=>localStorage.getItem('sr_event_reminder_v1')),null,'cancel removes the reminder');
    assert.match(await box.locator('[data-reminder-status]').innerText(),/скасовано/);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context}=await open(browser,base,{permission:'denied'});
   try{
    const box=await openSky(p);await box.locator('button').tap();
    assert.match(await box.locator('[data-reminder-status]').innerText(),/не дозволені/);
    assert.equal(await p.evaluate(()=>localStorage.getItem('sr_event_reminder_v1')),null);
   }finally{await context.close();}
  }
  {
   const {p,context,errors}=await open(browser,base);
   try{
    await p.evaluate(()=>{
     let permission='default';
     window.Notification=class {
      static get permission(){return permission;}
      static requestPermission(){
       return new Promise(resolve=>{
        window.grantReminderPermission=()=>{permission='granted';resolve(permission);};
       });
      }
     };
    });
    const first=await openSky(p);
    const button=first.locator('button');
    assert.match(await button.innerText(),/^Нагадати за 15 хв/);
    await button.tap();
    await p.waitForFunction(()=>typeof window.grantReminderPermission==='function');

    const other=await context.newPage();
    other.on('pageerror',e=>errors.push(String(e)));
    await startClock(other);
    await other.goto(base+'/'+entry+'?channel=play#today',{waitUntil:'load'});
    const second=await openSky(other);
    const moment='2026-11-16T15:34:56.789Z';
    await other.evaluate(instant=>SRSkyTime.selectMoment(instant),moment);
    await second.locator('button').tap();
    assert.equal(await other.evaluate(()=>SREventReminder.pending()?.at),Date.parse(moment));
    await p.evaluate(()=>window.grantReminderPermission());
    assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),Date.parse(moment),
     'consenting to notifications must not authorize replacement of a newly saved reminder');
    assert.match(await button.innerText(),/^Замінити нагадування/);
    assert.match(await first.locator('[data-reminder-status]').innerText(),/^Нагадування змінилося/);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const due=at+16*60000+851;
   const label='Захід Сонця · Київ · 15:17';
   const {p,context,errors}=await open(browser,base,{stored:{at:due,zone:'Europe/Kyiv',label,token:'test-wakeup'}});
   try{
    await waitForDelivery(p,due);
    const shown=await p.evaluate(()=>window.__shown[0]);
    assert.equal(shown.title,'SkyRhythm · небо');
    assert.equal(shown.body,'За 15 хв: '+label);
    assert.equal(await p.evaluate(()=>localStorage.getItem('sr_event_reminder_v1')),null,'delivered reminder is consumed');
    const target=new URL(shown.data.url,base);
    assert.equal(target.hash,'#panch');
    assert.equal(target.searchParams.get('channel'),'play');
    const expected=new Date(due).toISOString();
    assert.equal(target.searchParams.get('skyAt'),expected);
    // Exercise Chromium's existing-tab target and WebKit's cold target.
    const targetPage=useWebKit?await context.newPage():p;
    if(useWebKit)targetPage.on('pageerror',e=>errors.push(String(e)));
    await targetPage.goto(target.href,{waitUntil:'load'});
    const stamp=targetPage.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time');
    await stamp.waitFor({timeout:20000});
    assert.equal(await stamp.getAttribute('datetime'),expected,'open the exact reminder moment, including milliseconds');
    assert.equal(new URL(targetPage.url()).searchParams.has('skyAt'),false,'consume the one-time link');
    assert.equal(await targetPage.evaluate(()=>window.__shown.length),0);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const expiredAt=at+15*60000+(useWebKit?4000:62000);
   const {p,context,errors}=await open(browser,base,{stored:{at:expiredAt,zone:'Europe/Kyiv',label:'earlier event',token:'test-late'}});
   try{
    if(useWebKit){
     await setWebKitTime(p,at+3*60000);
     await p.waitForFunction(()=>window.SREventReminder&&SREventReminder.pending()===null,null,{timeout:10000});
    }else await p.clock.fastForward(3*60000);
    assert.equal(await p.evaluate(()=>window.__shown.length),0,'a suspended browser must not show an expired notification on wake');
    assert.equal(await p.evaluate(()=>SREventReminder.pending()),null,'expired reminder is no longer pending');
    await p.evaluate(()=>window.SRSkyTime.openMoment(new Date(Date.now()).toISOString()));
    const notice=p.locator('#nrRoute-panch.active [data-reminder-status]');
    const missedTime=useWebKit?'15:02':'15:03';
    await notice.filter({hasText:`Нагадування о ${missedTime} пропущено.`}).waitFor();
    if(useWebKit)await p.waitForLoadState('networkidle');
    await p.reload({waitUntil:'load'});
    await notice.filter({hasText:`Нагадування о ${missedTime} пропущено.`}).waitFor();
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  console.log('PASS fp579 event reminder: exact notification moment, Play channel, reload, cancel, denied permission and stale wake-up');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
