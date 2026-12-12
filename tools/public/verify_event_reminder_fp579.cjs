'use strict';
// FP579: a reminder 15 minutes before the sky moment opened from an event.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');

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
 await context.addInitScript(({place,permission,stored})=>{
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
 },{place,permission,stored});
 await context.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
 const p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.clock.install({time:new Date(at)});
 await p.goto(base+'/index.html?channel=play#today',{waitUntil:'load'});
 return {p,context,errors};
}
async function openSky(p){
 const next=p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden]) button[data-at]').first();
 await next.waitFor({timeout:25000});
 await next.tap();
 await p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time').waitFor({timeout:20000});
 return p.locator('#nrRoute-panch.active [data-event-reminder]');
}
async function holdPermission(page){
 await page.evaluate(()=>{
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
}
async function grantWithoutWriting(page,staleReads){
 const activity=await page.evaluate(async staleReads=>{
  const key='sr_event_reminder_v1',storage=Storage.prototype;
  const original={getItem:storage.getItem,setItem:storage.setItem,removeItem:storage.removeItem};
  const activity={writes:[],staleReads:0};
  storage.getItem=function(k){
   if(staleReads&&this===localStorage&&k===key){activity.staleReads++;return null;}
   return original.getItem.call(this,k);
  };
  for(const op of ['setItem','removeItem']){
   storage[op]=function(k,...args){
    if(this===localStorage&&k===key)activity.writes.push(op);
    return original[op].call(this,k,...args);
   };
  }
  try{
   window.grantReminderPermission();
   // Let the permission continuation and promise reactions finish before the next task.
   await new Promise(resolve=>{const ch=new MessageChannel();ch.port1.onmessage=()=>{
    ch.port1.close();ch.port2.close();resolve();};ch.port2.postMessage(null);});
  }finally{Object.assign(storage,original);}
  return activity;
 },staleReads);
 assert.deepEqual(activity.writes,[],'granting permission must not write or remove any reminder');
 if(staleReads)assert.ok(activity.staleReads>0,'the delayed-replica case must exercise stale reads');
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch(),base='http://127.0.0.1:'+server.address().port;
 try{
  {
   const {p,context,errors}=await open(browser,base);
   try{
    const box=await openSky(p),button=box.locator('button');
    await button.waitFor();
    assert.equal(await button.innerText(),'Нагадати за 15 хв · 15:56');
    await button.click();
    await p.waitForFunction(()=>document.querySelector('[data-event-reminder] button')?.getAttribute('aria-pressed')==='true');
    assert.match(await box.locator('[data-reminder-status]').innerText(),/Нагадування о 15:56/);
    const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('sr_event_reminder_v1')));
    assert.equal(saved.at,Date.parse('2026-11-16T14:11:10.851Z'));
    assert.equal(saved.label,'Захід Сонця · Київ · 16:11');
    const later=new Date(saved.at+30*60000).toISOString();
    await p.evaluate(iso=>window.SRSkyTime.selectMoment(iso),later);
    assert.equal(await button.innerText(),'Замінити нагадування о 15:56 на 16:26');
    assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),saved.at,'changing the sky moment does not replace a reminder');
    await button.click();
    await p.waitForFunction(iso=>SREventReminder.pending()?.at===Date.parse(iso),later);
    assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),Date.parse(later));
    await button.click();
    await p.waitForFunction(()=>SREventReminder.pending()===null);
    assert.equal(await p.evaluate(()=>localStorage.getItem('sr_event_reminder_v1')),null,'cancel removes the reminder');
    assert.match(await box.locator('[data-reminder-status]').innerText(),/скасовано/);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context}=await open(browser,base,{permission:'denied'});
   try{
    const box=await openSky(p);await box.locator('button').click();
    assert.match(await box.locator('[data-reminder-status]').innerText(),/не дозволені/);
    assert.equal(await p.evaluate(()=>localStorage.getItem('sr_event_reminder_v1')),null);
   }finally{await context.close();}
  }
  for(const staleReads of [false,true]){
   const {p,context,errors}=await open(browser,base);
   try{
    await holdPermission(p);
    const first=await openSky(p);
    const button=first.locator('button');
    assert.match(await button.innerText(),/^Нагадати за 15 хв/);
    await button.click();
    await p.waitForFunction(()=>typeof window.grantReminderPermission==='function');

    const other=await context.newPage();
    other.on('pageerror',e=>errors.push(String(e)));
    await other.clock.install({time:new Date(at)});
    await other.goto(base+'/index.html?channel=play#today',{waitUntil:'load'});
    const second=await openSky(other);
    const moment='2026-11-16T15:34:56.789Z';
    await other.evaluate(instant=>SRSkyTime.selectMoment(instant),moment);
    await second.locator('button').click();
    await other.waitForFunction(iso=>SREventReminder.pending()?.at===Date.parse(iso),moment);
    const saved=await other.evaluate(()=>SREventReminder.pending());
    assert.equal(saved?.at,Date.parse(moment));
    assert.ok(saved.token);
    await grantWithoutWriting(p,staleReads);
    assert.deepEqual(await other.evaluate(()=>SREventReminder.pending()),saved);
    await p.waitForFunction(item=>SREventReminder.pending()?.token===item.token,saved);
    assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),Date.parse(moment),
     'consenting to notifications must not authorize replacement of a newly saved reminder');
    // The renderer can now see the second tab's write, including after simulated delayed reads.
    await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    assert.match(await button.innerText(),/^Замінити нагадування/);
    assert.match(await first.locator('[data-reminder-status]').innerText(),/^Нагадування змінилося/);
    await button.click();
    await p.waitForFunction(()=>SREventReminder.pending()?.at===Date.parse('2026-11-16T14:11:10.851Z'));
    const replacement=await p.evaluate(()=>SREventReminder.pending());
    assert.equal(replacement.at,Date.parse('2026-11-16T14:11:10.851Z'));
    assert.notEqual(replacement.token,saved.token);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context}=await open(browser,base);
   try{
    await holdPermission(p);
    const box=await openSky(p),button=box.locator('button');
    await button.click();
    await p.waitForFunction(()=>typeof window.grantReminderPermission==='function');
    await grantWithoutWriting(p,false);
    assert.match(await box.locator('[data-reminder-status]').innerText(),/підтвердити нагадування о 15:56/);
    assert.equal(await p.evaluate(()=>SREventReminder.pending()),null);
    await button.click();
    await p.waitForFunction(()=>SREventReminder.pending()?.at===Date.parse('2026-11-16T14:11:10.851Z'));
    assert.equal(await p.evaluate(()=>SREventReminder.pending()?.at),Date.parse('2026-11-16T14:11:10.851Z'));
    await button.click();
    await p.waitForFunction(()=>SREventReminder.pending()===null);
    assert.equal(await p.evaluate(()=>SREventReminder.pending()),null);
   }finally{await context.close();}
  }
  {
   const {p,context}=await open(browser,base);
   try{
    const first=await openSky(p),other=await context.newPage();
    await other.clock.install({time:new Date(at)});
    await other.goto(base+'/index.html?channel=play#today',{waitUntil:'load'});
    const second=await openSky(other),later='2026-11-16T15:34:56.789Z';
    await other.evaluate(instant=>SRSkyTime.selectMoment(instant),later);
    const buttons=[first.locator('button'),second.locator('button')],pages=[p,other];
    for(const b of buttons)assert.match(await b.innerText(),/^Нагадати за 15 хв/);
    // Queue both granted clicks before either transaction can publish its result.
    // The existing code without a transaction also runs: it would accept both.
    await p.evaluate(()=>new Promise((resolve,reject)=>{
     const request=indexedDB.open('sr-event-reminders',1);
     request.onupgradeneeded=()=>request.result.createObjectStore('reminders');
     request.onerror=()=>reject(request.error);
     request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('reminders','readwrite'),store=tx.objectStore('reminders');
      let hold=true;
      window.releaseReminderWrites=()=>{hold=false;};
      tx.oncomplete=()=>db.close();
      tx.onabort=()=>{db.close();reject(tx.error);};
      function read(){store.get('probe').onsuccess=()=>{resolve();if(hold)read();};}
      read();
     };
    }));
    try{
     await Promise.all(buttons.map(button=>button.dispatchEvent('pointerdown')));
     await Promise.all(buttons.map(button=>button.dispatchEvent('click')));
    }finally{await p.evaluate(()=>window.releaseReminderWrites());}
    const statuses=await Promise.all(pages.map(page=>page.waitForFunction(()=>{
     const text=document.querySelector('[data-reminder-status]')?.textContent;
     return /^Нагадування (о |змінилося)/.test(text)&&text;
    }).then(handle=>handle.jsonValue())));
    const losers=statuses.map(s=>s.startsWith('Нагадування змінилося'));
    assert.equal(losers.filter(Boolean).length,1,'one concurrent granted click must keep the first reminder and request explicit replacement');
    const loser=losers.indexOf(true),winner=1-loser;
    const times=[Date.parse('2026-11-16T14:11:10.851Z'),Date.parse(later)];
    const saved=await pages[winner].evaluate(()=>SREventReminder.pending());
    assert.equal(saved.at,times[winner]);
    await pages[loser].waitForFunction(token=>SREventReminder.pending()?.token===token,saved.token);
    assert.deepEqual(await pages[loser].evaluate(()=>SREventReminder.pending()),saved);
    assert.match(await buttons[loser].innerText(),/^Замінити нагадування/);
    await buttons[loser].click();
    await pages[loser].waitForFunction(expected=>SREventReminder.pending()?.at===expected,times[loser]);
    const replacement=await pages[loser].evaluate(()=>SREventReminder.pending());
    assert.notEqual(replacement.token,saved.token);
    await pages[winner].waitForFunction(token=>SREventReminder.pending()?.token===token,replacement.token);
    // An interruption after the transactional commit can leave the old mirror absent.
    await pages[loser].evaluate(()=>localStorage.removeItem('sr_event_reminder_v1'));
    await pages[loser].reload({waitUntil:'load'});
    await pages[loser].waitForFunction(token=>SREventReminder.pending()?.token===token,replacement.token);
    assert.deepEqual(await pages[loser].evaluate(()=>SREventReminder.pending()),replacement);
    console.log('PASS simultaneous granted reminders: one winner, same record in both tabs, explicit replacement, reload');
   }finally{await context.close();}
  }
  {
   const due=at+16*60000+851;
   const label='Захід Сонця · Київ · 15:17';
   const {p,context,errors}=await open(browser,base,{stored:{at:due,zone:'Europe/Kyiv',label,token:'test-wakeup'}});
   try{
    await p.reload({waitUntil:'load'});
    const before=due-15*60000-(await p.evaluate(()=>Date.now()))-1000;
    assert(before>0,'fixture must still be before its due time after reload');
    await p.clock.fastForward(before);
    assert.equal(await p.evaluate(()=>window.__shown.length),0,'notification must not fire before its due time');
    await p.clock.fastForward(1100);
    await p.waitForFunction(()=>window.__shown.length===1,null,{timeout:10000});
    const shown=await p.evaluate(()=>window.__shown[0]);
    assert.equal(shown.title,'SkyRhythm · небо');
    assert.equal(shown.body,'За 15 хв: '+label);
    assert.equal(await p.evaluate(()=>localStorage.getItem('sr_event_reminder_v1')),null,'delivered reminder is consumed');
    const target=new URL(shown.data.url,base);
    assert.equal(target.hash,'#panch');
    assert.equal(target.searchParams.get('channel'),'play');
    const expected=new Date(due).toISOString();
    assert.equal(target.searchParams.get('skyAt'),expected);
    // Reproduce the service worker's target navigation in the same browser.
    await p.goto(target.href,{waitUntil:'load'});
    const stamp=p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time');
    await stamp.waitFor({timeout:20000});
    assert.equal(await stamp.getAttribute('datetime'),expected,'open the exact reminder moment, including milliseconds');
    assert.equal(new URL(p.url()).searchParams.has('skyAt'),false,'consume the one-time link');
    assert.equal(await p.evaluate(()=>window.__shown.length),0);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   const {p,context,errors}=await open(browser,base,{stored:{at:at+16*60000+2000,zone:'Europe/Kyiv',label:'earlier event',token:'test-late'}});
   try{
    await p.clock.fastForward(3*60000);
    await p.waitForFunction(()=>SREventReminder.pending()===null);
    assert.equal(await p.evaluate(()=>window.__shown.length),0,'a suspended browser must not show an expired notification on wake');
    assert.equal(await p.evaluate(()=>SREventReminder.pending()),null,'expired reminder is no longer pending');
    await p.evaluate(()=>window.SRSkyTime.openMoment(new Date(Date.now()).toISOString()));
    const notice=p.locator('#nrRoute-panch [data-reminder-status]');
    await notice.filter({hasText:'Нагадування о 15:03 пропущено.'}).waitFor();
    await p.reload({waitUntil:'load'});
    await p.getByText('Нагадування о 15:03 пропущено.').waitFor();
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  console.log('PASS fp579 event reminder: exact notification moment, Play channel, reload, cancel, denied permission and stale wake-up');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
