'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
require('../../civil_time_v1.js');
const model=require('../../three_day_forecast_v1.js');

const root=path.resolve(__dirname,'../..');
const NOAA='https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json';
const STEP=3*3600e3, at=Date.parse('2026-11-16T11:02:00Z');
const first=Date.parse('2026-11-16T00:00:00Z');
const days=['2026-11-16','2026-11-17','2026-11-18'];
const fixture=process.env.NR3D_FIXTURE?JSON.parse(fs.readFileSync(process.env.NR3D_FIXTURE,'utf8')):
 Array.from({length:24},(_,i)=>({
  time_tag:new Date(first+i*STEP).toISOString().replace('.000Z',''),
  kp:i===7?3.67:[15,16].includes(i)?4.67:2,
  observed:i<3?'observed':i<8?'estimated':'predicted',
  noaa_scale:[15,16].includes(i)?'G1':null,
 }));
const data=model.parse(fixture);
assert.deepEqual(days.map(d=>model.extrema(model.daySlots(d,'Europe/Kyiv',data)).peak.kp),[3.67,4.67,4.67]);
const g1=Date.parse('2026-11-17T21:00:00Z'),other=Date.parse('2026-11-18T00:00:00Z');
assert.equal(data.get(g1).scale,'G1');assert.equal(data.get(other).scale,'G1');
const conflict=fixture.find(r=>Date.parse(r.time_tag+'Z')===g1);
assert.equal(model.parse([...fixture,{...conflict,kp:2}]).has(g1),false);
assert.equal(model.extrema(model.daySlots(days[1],'Europe/Kyiv',new Map())),null);
assert.equal(model.extrema([{kp:null},{kp:4.67},{kp:2}]).peak.kp,4.67);
assert.equal(model.daySlots(days[1],'America/New_York',data).find(r=>r.start===g1).scale,'G1');
assert.equal(model.daySlots('2026-10-25','Europe/Kyiv',data).length,9);
assert.equal(model.daySlots('2026-03-29','Europe/Kyiv',data).length,7);
const table=[['time_tag','kp','observed','noaa_scale'],['2026-11-17 21:00:00','4.67','predicted','G1']];
assert.equal(model.parse(table).get(g1).kp,4.67);

const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json',
 '.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'};
const server=http.createServer((request,response)=>{
 const rel=decodeURIComponent(new URL(request.url,'http://local').pathname).slice(1)||'index.html';
 const full=path.resolve(root,rel);
 if(!full.startsWith(root+path.sep))return response.writeHead(403).end();
 fs.readFile(full,(error,body)=>error?response.writeHead(404).end():
  response.writeHead(200,{'content-type':mime[path.extname(full)]||'application/octet-stream'}).end(body));
});
const panelSelector='[data-forecast-three-days]';
const tabSelector='[data-p0-forecast-tabs] [data-horizon=';
const active='#nrRoute-forecast ';
async function setup(browser,base,{width=390,height=width>900?920:844,lang='uk',mode='fixture',hourlyState=null,routeName='today',receiptSlots=fixture,delayedCore=null,place=null,beforeLoad=null}={}){
 const context=await browser.newContext({viewport:{width,height},hasTouch:!!hourlyState,isMobile:!!hourlyState,locale:({uk:'uk-UA',en:'en-GB',es:'es-ES',fr:'fr-FR'})[lang],
  timezoneId:'Europe/Kyiv',serviceWorkers:'block',reducedMotion:'reduce'});
 await context.addInitScript(url=>{
  localStorage.setItem('gidx_onboard_done_v2','1');
  localStorage.setItem('srPrivacyNoticeDismissed','1');
  const fetchOriginal=window.fetch;
  window.__threeDayNoaaRequests=0;
  window.fetch=function(input,...extra){
   if(String(input)===url&&new Error().stack.includes('three_day_forecast_v1.js'))window.__threeDayNoaaRequests++;
   return fetchOriginal.call(this,input,...extra);
  };
 },NOAA);
 if(place&&delayedCore)await context.addInitScript(date=>{
  localStorage.setItem('gindex_daily_key_v1',JSON.stringify({date,category:'business'}));
 },days[0]);
 if(place)await context.addInitScript(value=>localStorage.setItem('gindex_local_context_v1',JSON.stringify(value)),place);
 const body=JSON.stringify(receiptSlots), digest=createHash('sha256').update(body).digest('hex');
 const receiptTime=new Date(at-(hourlyState==='stale'?9:1)*3600e3).toISOString();
 let testFeed;
 if(hourlyState){
  testFeed=JSON.parse(fs.readFileSync(path.join(root,'consumer_cloud/forecast.json'),'utf8'));
  const row=structuredClone(Object.values(testFeed.days)[0]);row.date=days[0];
  Object.assign(row.channels.source_formula,{available:true,value:0,expert_override_used:false,kp_source:'NOAA_3day_slots',
   generated_at:receiptTime,noaa_issued_at:receiptTime,noaa_retrieved_at:receiptTime});
  testFeed.days={[days[0]]:row};
 }
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(delayedCore&&new URL(url).pathname==='/preview-v4/core_runtime_v1.js'){
   delayedCore.requested=true;
   return delayedCore.promise.then(()=>route.continue());
  }
  if(hourlyState&&url.includes('/consumer_cloud/forecast.json'))return route.fulfill({json:testFeed});
  if(hourlyState&&url.includes('/consumer_cloud/final_score_decisions.json'))return route.fulfill({json:{schema:'consumer-final-decisions-v1',decisions:[]}});
  if(url===NOAA){
   if(mode==='live')return route.continue();
   if(mode==='fallback'||mode==='missing')return route.abort();
   const age=mode==='stale'?13*3600e3:60e3;
   return route.fulfill({json:fixture,headers:{'Last-Modified':new Date(at-age).toUTCString()}});
  }
  if(mode==='fallback'&&url.includes('/noaa/receipts/cloud.json'))
   return route.fulfill({json:{url:NOAA,body:'bodies/'+digest+'.json',sha256:digest,retrieved_at:receiptTime}});
  if(mode==='fallback'&&url.endsWith('/noaa/bodies/'+digest+'.json'))
   return route.fulfill({body,contentType:'application/json'});
  if(['missing','stale'].includes(mode)&&url.includes('/noaa/receipts/cloud.json'))return route.abort();
  return url.startsWith(base)?route.continue():route.abort();
 });
 await beforeLoad?.(context);
 const p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.clock.setFixedTime(mode==='live'?new Date():new Date(at));
 await p.goto(base+'/index.html?channel=play#'+routeName,{waitUntil:delayedCore?'commit':'load'});
 if(delayedCore)return {p,context,errors};
 await p.waitForFunction(()=>typeof window.fp434Go==='function');
 if(hourlyState)return {p,context,errors};
 await p.evaluate(()=>fp434Go('forecast',false));
 await p.locator(active+tabSelector+'"3"]').click();
 return {p,context,panel:p.locator(active+panelSelector),errors};
}
async function holdShortcutLayout(button){
 await button.evaluate(el=>{
  const native=window.requestAnimationFrame;
  const pending=[];
  window.__shortcutFrames=pending;
  // Delay only frames queued by this shortcut so input can arrive before placement.
  el.addEventListener('click',()=>{
   window.requestAnimationFrame=first=>native.call(window,stamp=>{
    const restore=window.requestAnimationFrame;
    window.requestAnimationFrame=second=>native.call(window,time=>pending.push(()=>second(time)));
    try{first(stamp);}finally{window.requestAnimationFrame=restore;}
   });
  },{capture:true,once:true});
  el.addEventListener('click',()=>{window.requestAnimationFrame=native;},{once:true});
 });
}
async function checkDelayedCore(browser,base,place,input='tap'){
 let release;
 const gate={requested:false,promise:new Promise(resolve=>{release=resolve;})};
 const {p,context,errors}=await setup(browser,base,{mode:'fallback',hourlyState:'fresh',delayedCore:gate,place});
 const zone=place?.zone||'Europe/Kyiv';
 const localClock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 try{
  const today=p.locator('#nrRoute-today');
  const panel=today.locator('[data-hourly-noaa]');
  await panel.waitFor({state:'attached',timeout:10000});
  await panel.evaluate(el=>{
   const button=el.querySelector('[data-hourly-day-strip]');
   const observer=new MutationObserver(()=>{
    if(el.hidden)return;
    const offset=button.getBoundingClientRect().top-el.getBoundingClientRect().top;
    if(!el.querySelector('li'))el.shortcutLoadingOffset=offset;
    else if(el.shortcutLoadingOffset!==undefined){
     el.shortcutLoadedOffset=offset;
     observer.disconnect();
    }
   });
   observer.observe(el,{attributes:true,childList:true,subtree:true});
  });
  await today.locator('[data-hourly-toggle]').click({timeout:10000});
  assert(gate.requested,'core response must be held during the navigation');
  if(place)assert(await p.locator('#nrRoute-categories').evaluate(route=>route.inert && route.getAttribute('aria-busy')==='true'));
  await panel.locator('li').first().waitFor();
  const offset=({'Europe/Kyiv':'UTC+2','Europe/Madrid':'UTC+1'})[zone];
  const header=await panel.locator('div > p').first().innerText();
  assert(offset&&header.includes(' '+offset+' (')&&/\(\d\d:\d\d UTC\)/.test(header)&&!header.includes(zone),'NOAA panel must use the selected city timezone with a readable offset');
  const firstHour=localClock.format(new Date('2026-11-16T09:00:00Z'));
  assert((await panel.locator('li').first().innerText()).includes(firstHour),'first NOAA interval must display its local start');
  const offsets=await panel.evaluate(el=>[el.shortcutLoadingOffset,el.shortcutLoadedOffset]);
  assert(offsets.every(Number.isFinite) && Math.abs(offsets[0]-offsets[1])<1,
   'hourly shortcut moved when NOAA arrived: '+JSON.stringify(offsets));
  console.log('PASS hourly shortcut offset before and after NOAA ('+zone+'): '+offsets.join(' -> ')+' px');
  const shortcut=today.locator('[data-hourly-day-strip]');
  if(input!=='tap')await holdShortcutLayout(shortcut);
  await shortcut.click();
  const strip=p.locator('#nrRoute-forecast.active [data-day-three][data-strip-state=ready]');
  await strip.waitFor({timeout:15000});
  assert((await strip.locator('.sr-ds-place').innerText()).includes(zone),'saved zone must be available before core');
  const timeline=p.locator('#nrRoute-forecast [data-day-three]');
  const readRows=()=>timeline.locator('li[data-slot]').evaluateAll(items=>items.map(item=>({
   slot:item.dataset.slot,kp:item.dataset.kp||null,light:item.dataset.light,
   from:item.querySelector('.sr-ds-time time').dateTime,at:item.querySelector('[data-strip-sky]').dataset.at,
   skyName:item.querySelector('[data-strip-sky]').getAttribute('aria-label'),
   meter:item.querySelector('[role=meter]')?.getAttribute('aria-valuenow')??null,
   sky:item.querySelector('.sr-ds-sky')?.textContent,
   jyotish:item.querySelector('.sr-ds-expert')?.textContent,
   current:item.getAttribute('aria-current')
  })));
  const rows=await readRows();
  assert.equal(rows.length,9);
  const firstSlot=first-STEP;
  const dayStart=Date.parse(place?'2026-11-15T23:00:00Z':'2026-11-15T22:00:00Z');
  const current=rows.findIndex(row=>row.current==='time');
  assert(current>=0&&current<rows.length-1);
  for(const [i,row] of rows.entries()){
   const slot=firstSlot+i*STEP;
   assert.equal(Date.parse(row.slot),slot);
   const source=data.get(slot);
   assert.equal(row.kp,source?String(source.kp):null);
   assert.equal(row.meter,row.kp);
   assert.match(row.light,/^(day|twilight|night)$/);
   assert.match(row.jyotish||'',/тітхі.+йога/iu);
   assert((row.sky||'').trim().length>'Небо:'.length,'missing sky content at '+row.slot+': '+row.sky);
   assert.equal(Date.parse(row.from),Math.max(slot,dayStart));
   const expected=i===current?at:Math.max(slot,dayStart);
   assert.equal(Date.parse(row.at),expected);
   assert.equal(row.skyName,'Відкрити небо о '+localClock.format(expected));
  }
  const target=rows[current+1].at;
  const button=strip.locator('[data-strip-sky][data-at="'+target+'"]');
  if(input==='keyboard'){
   await p.waitForFunction(()=>window.__shortcutFrames?.length);
   const previous=strip.locator('[data-strip-sky][data-at="'+rows[current].at+'"]');
   await previous.focus();
   await previous.evaluate(el=>{
    el.addEventListener('keydown',e=>{el.dataset.trustedTab=String(e.isTrusted&&e.key==='Tab');},{once:true});
   });
   await p.keyboard.press('Tab');
   assert.equal(await previous.getAttribute('data-trusted-tab'),'true','use a real Tab before placement');
   const result=await button.evaluate(async el=>{
    const focusedBefore=document.activeElement===el, y=window.scrollY, top=el.getBoundingClientRect().top;
    const frames=window.__shortcutFrames.splice(0);
    for(const run of frames)run();
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    return {frames:frames.length,focusedBefore,focusedAfter:document.activeElement===el,scrollShift:window.scrollY-y,rowShift:el.getBoundingClientRect().top-top};
   });
   assert(result.frames>0&&result.focusedBefore,'Tab must reach the next row while placement is still queued');
   assert(result.focusedAfter,'deferred placement took focus from the keyboard-selected row');
   assert.equal(result.scrollShift,0,'deferred placement scrolled after keyboard input');
   assert.equal(result.rowShift,0,'keyboard-selected row moved during deferred placement');
   await p.keyboard.press('Enter');
  }else if(input==='held-touch'){
   await p.waitForFunction(()=>window.__shortcutFrames?.length);
   await button.scrollIntoViewIfNeeded();
   const box=await button.boundingBox(), point={x:box.x+box.width/2,y:box.y+box.height/2};
   const cdp=await context.newCDPSession(p);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   try{
    const stillTarget=await p.evaluate(({point,at})=>{
     for(const run of window.__shortcutFrames.splice(0))run();
     return document.elementFromPoint(point.x,point.y)?.closest('[data-strip-sky]')?.dataset.at===at;
    },{point,at:target});
    assert(stillTarget,'shortcut layout moved the selected row out from under the finger');
   }finally{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
   }
  }else await button.tap();
  const clock=p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time');
  await clock.waitFor({timeout:10000});
  const verify=async()=>{
   assert.equal(await clock.getAttribute('datetime'),target);
   assert.equal(await clock.innerText(),localClock.format(Date.parse(target)));
   assert.equal(await p.locator('#nrRoute-panch.active [data-sky-live]').getAttribute('data-time'),target);
   assert.equal(await p.evaluate(()=>SRSkyTime.snapshot().zone),zone);
  };
  await verify();
  release();
  await p.waitForLoadState('load',{timeout:30000});
  await verify();
  await p.waitForFunction(()=>document.querySelector('#nrRoute-forecast [data-day-three]')?.dataset.stripState==='ready',null,{timeout:10000});
  assert.deepEqual(await readRows(),rows,'late core must preserve all nine interval layers');
  if(place){
   const categories=p.locator('#nrRoute-categories');
   assert.equal(await categories.evaluate(route=>route.inert || route.hasAttribute('aria-busy')),false);
   assert.equal(await categories.locator('#nrCategoryGrid button[onclick*="business"]').getAttribute('aria-pressed'),'true');
   assert.equal(await categories.locator('#nrCategoryDetail').evaluate(detail=>detail.hidden),false);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS delayed core: '+zone+', 9 historical rows, selected UTC '+target+' retained after load');
  if(input!=='tap')console.log('PASS deferred placement: '+zone+' '+input);
 }finally{release();await context.close();}
}
async function checkDynamicTextScale(browser,base,lang){
 const {p,context}=await setup(browser,base,{width:320,height:741,lang,mode:'fallback',hourlyState:'fresh',
  place:{cityId:'kyiv',lat:50.4501,lon:30.5234,zone:'Europe/Kyiv',saved_at:new Date(at).toISOString()}});
 try{
  const preview=p.locator('#nrRoute-today .sr-p0-sky-preview:not([hidden])');
  await preview.locator('button[data-at]').waitFor();
  await p.evaluate(value=>NRLocale.set(value),lang);
  await p.waitForFunction(value=>document.documentElement.lang===value,lang);
  await p.evaluate(()=>document.fonts.ready);
  await p.evaluate(()=>{
   window.resizeDeliveryErrors=[];
   addEventListener('error',event=>{
    if(event.message?.startsWith('ResizeObserver loop'))window.resizeDeliveryErrors.push(event.message);
   });
  });
  const hourly=p.locator('#nrRoute-today [data-hourly-toggle]');
  const fullHourlyName=({
   uk:'NOAA · Kp кожні 3 години',en:'NOAA · Kp every 3 hours',
   es:'NOAA · Kp cada 3 horas',fr:'NOAA · Kp toutes les 3 heures',
  })[lang];
  for(const size of [32,16]){
   await p.evaluate(px=>{document.documentElement.style.fontSize=px+'px';},size);
   await p.waitForFunction(large=>document.querySelector('.sr-p0-sky-preview:not([hidden])')?.hasAttribute('data-large-text')===large,size===32);
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.deepEqual(await p.evaluate(()=>window.resizeDeliveryErrors),[],'font reflow must not re-enter ResizeObserver delivery');
   assert.equal(await p.locator('#__errOverlay').isVisible(),false,'font changes must leave the first screen free of diagnostic overlays');
   assert(await preview.evaluate(el=>{
    const nav=document.getElementById('mobileNav');
    return el.getBoundingClientRect().bottom<=Math.min(innerHeight,nav.getBoundingClientRect().top);
   }),'solar chart must fit above bottom navigation after font changes');
   assert(await p.getByRole('button',{name:fullHourlyName,exact:true}).isVisible(),lang+': accessible source and interval');
   assert.equal(await hourly.innerText(),size===32?'NOAA · Kp':fullHourlyName.slice('NOAA · '.length),
    lang+': the compact label must flip back at the normal text size');
   assert.equal(await hourly.getAttribute('aria-expanded'),'false');
   if(size===32){
    const tone=p.locator('#nrRoute-today [data-day-verdict] .nr-dv-tone');
    await tone.waitFor({state:'attached'});
    assert.equal(await tone.isVisible(),false,lang+': the repeated neutral tone should stay out of the compact view');
    const adviceVisible=await p.evaluate(()=>{
     const read=window.fp469ConsumerForDate;
     window.fp469ConsumerForDate=input=>{
      const result=read(input),row=result.feed;
      if(!row)return result;
      const source=row.channels.source_formula;
      return {...result,feed:{...row,channels:{...row.channels,source_formula:{...source,
       factors:[...source.factors,{factor:'Книги',value:1}]}}}};
     };
     try{
      NRDayVerdict.render();
      return Boolean(document.querySelector('#nrRoute-today .nr-dv-good')?.getClientRects().length);
     }finally{window.fp469ConsumerForDate=read;NRDayVerdict.render();}
    });
    assert(adviceVisible,lang+': the neutral tone must not hide distinct practical advice');
    const layout=await preview.evaluate(el=>{
     const hero=el.closest('.nr-o-hero'),label=hero.querySelector('.nr-o-verdict h3'),
      weather=hero.querySelector('[data-hourly-toggle]'),nav=document.getElementById('mobileNav');
     const limit=Math.min(innerHeight,nav.getBoundingClientRect().top);
     const node=label.firstChild;
     const words=[...node.textContent.matchAll(/\S+/gu)].map(({0:word,index})=>{
      const r=document.createRange();r.setStart(node,index);r.setEnd(node,index+word.length);
      return [word,[...r.getClientRects()].map(box=>({left:box.left,right:box.right}))];
     });
     const edges=label.getBoundingClientRect(), action=weather.getBoundingClientRect();
     const lines=document.createRange();
     lines.selectNodeContents(weather.querySelector('[data-hourly-label-compact]'));
     const source=hero.querySelector('[data-p0-source] [data-hourly-source]');
     return {label:label.textContent,broken:words.filter(([,rects])=>rects.length!==1||rects.some(r=>r.left<edges.left-1||r.right>edges.right+1)),
      actionInView:action.bottom<=limit&&action.height>=44&&weather.scrollWidth<=weather.clientWidth+1,
      lines:new Set([...lines.getClientRects()].map(rect=>rect.top)).size,
      source:source.textContent,sourceInView:source.getBoundingClientRect().bottom<=limit,
      noOverflow:document.documentElement.scrollWidth<=innerWidth+1};
    });
    assert.deepEqual(layout.broken,[],lang+': verdict words must fit on whole lines: '+JSON.stringify(layout));
    assert(layout.actionInView&&layout.noOverflow,lang+': NOAA action and viewport must fit: '+JSON.stringify(layout));
    assert(layout.lines>0&&layout.lines<=2,lang+': compact NOAA label should fit in at most two lines: '+JSON.stringify(layout));
    assert(layout.sourceInView&&layout.source.includes('NOAA'),lang+': NOAA source should stay in the first screen: '+JSON.stringify(layout));
   }else{
    assert(await p.locator('#nrRoute-today [data-day-verdict] .nr-dv-tone').isVisible(),lang+': normal text keeps the full verdict');
   }
  }
  console.log('PASS dynamic text scale 100%→200%→100%, whole verdict words, compact NOAA action and localized accessible name ('+lang+')');
 }finally{await context.close();}
}

async function checkHourlyViewport(browser,base,width,height,large,touch){
 let release;
 const gate={requested:false,promise:new Promise(resolve=>{release=resolve;})};
 const {p,context}=await setup(browser,base,{width,height,mode:'fallback',hourlyState:'fresh',delayedCore:gate});
 try{
  const toggle=p.locator('#nrRoute-today [data-hourly-toggle]');
  const panel=p.locator('#nrRoute-today [data-hourly-noaa]');
  await toggle.waitFor({state:'visible'});
  if(large)await p.evaluate(()=>document.documentElement.style.fontSize='32px');
  if(touch)await toggle.tap();
  else{await toggle.focus();await p.keyboard.press('Enter');}
  const waitForControls=message=>p.waitForFunction(()=>{
   const panel=document.querySelector('#nrRoute-today [data-hourly-noaa]');
   const title=panel?.firstElementChild,shortcut=panel?.querySelector('[data-hourly-day-strip]');
   return !!(title&&shortcut&&title.getBoundingClientRect().top>=0&&shortcut.getBoundingClientRect().bottom<=innerHeight);
  },null,{timeout:3000}).catch(error=>{throw new Error(message,{cause:error});});
  await panel.locator('li').first().waitFor();
  await panel.evaluate(el=>{
   const padding=document.createElement('div');
   padding.style.height='1350px';
   // Force the upstream layout shift even on a fast CI runner.
   el.before(padding);
   document.scrollingElement.style.overflowAnchor='none';
  });
  await waitForControls('heading and shortcut must stay inside the viewport after upstream growth');
  release();
  await p.waitForFunction(()=>!!window.fp434Go);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await waitForControls('heading and shortcut must stay visible after releasing core');
  if(touch)await toggle.tap();
  else await toggle.press('Enter');
  await panel.waitFor({state:'hidden'});
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  console.log('PASS hourly viewport '+width+'x'+height+' '+(large?'200%':'100%')+' '+(touch?'touch':'Enter'));
 }finally{release();await context.close();}
}

async function checkStripRedraw(browser,base,scenario){
 const remount=scenario.startsWith('remount-');
 const delayed=scenario==='remount-delayed-tap';
 const focusOn=delayed?'tap':scenario.replace(/^remount-/,'');
 const {p,context}=await setup(browser,base,{hourlyState:'fresh',mode:'fallback'});
 let releaseKp;
 const gate=new Promise(resolve=>{releaseKp=resolve;});
 try{
  await p.route('**/noaa/bodies/*.json',async route=>{await gate;await route.fallback();});
  await p.evaluate(day=>{
   const original=window.SRDayLineAsync;
   let release;
   const gate=new Promise(resolve=>{release=resolve;});
   window.__releaseCalendar=release;
   window.SRDayLineAsync={...original,existingCivil:async input=>{
    await gate;
    const value=await original?.existingCivil?.(input) || window.SkyRhythmDayLine.build(input).civil;
    window.__calendarDelivered=true;
    return value;
   }};
   const host=document.createElement('section');
   host.id='focus-fixture';
   document.querySelector('#nrRoute-today').prepend(host);
   NRThreeDayForecast.mountDayStrip(host,day);
  },days[0]);
  const host=p.locator('#focus-fixture');
  const disclosure=host.locator('.sr-ds-past details');
  await disclosure.locator('summary').click();
  const target=focusOn==='external'?p.locator('#nrRoute-today [data-hourly-toggle]'):
   focusOn==='summary'?disclosure.locator('summary'):
   focusOn==='past'?disclosure.locator('[data-strip-sky]').nth(1):
   host.locator(':scope > ol > li[data-slot] [data-strip-sky]').nth(1);
  const at=await target.getAttribute('data-at');
  await target.focus();
  const verify=async stage=>{
   const state=await p.evaluate(()=>{
    const el=document.activeElement;
    return {inside:!!el.closest('#focus-fixture'),at:el.dataset.at||null,summary:el.matches('.sr-ds-past summary'),external:el.matches('[data-hourly-toggle]')};
   });
   assert(focusOn==='external'?state.external:state.inside&&(focusOn==='summary'?state.summary:state.at===at),focusOn+' focus lost after '+stage+' '+JSON.stringify(state));
   assert(await disclosure.evaluate(el=>el.open),'earlier intervals collapsed after '+stage);
   assert.equal(await target.getAttribute('data-at'),at);
  };
  await verify('setup');
  releaseKp();
  await host.locator('[role=meter]').first().waitFor({state:'attached'});
  await verify('NOAA response');
  const replace=()=>p.evaluate(day=>{
   const host=document.querySelector('#focus-fixture');
   host.dataset.stripAt='0';
   window.__oldStripButton=host.querySelector('[data-strip-sky]');
   const getFocus=()=>({tag:document.activeElement.tagName, slot:document.activeElement.closest('[data-slot]')?.dataset.slot,earlier:document.querySelector('#focus-fixture .sr-ds-past details').open});
   const before=getFocus();
   NRThreeDayForecast.mountDayStrip(host,day);
   return {before,after:getFocus()};
  },days[0]);
  if(remount&&!['tap','cancel'].includes(focusOn)){
   const {before,after}=await replace();
   assert.deepEqual(after,before,'focus and disclosure must survive the synchronous full remount');
   await verify('full remount');
  }
  if(['tap','cancel','route','outside'].includes(focusOn)){
   await target.scrollIntoViewIfNeeded();
   const session=await context.newCDPSession(p),rect=await target.boundingBox();
   const point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
   if(delayed)await p.evaluate(()=>{
    const defer=e=>{
     const button=e.target.closest('#focus-fixture [data-strip-sky]');
     if(!button)return;
     window.removeEventListener('click',defer,true);
     e.stopImmediatePropagation();
     setTimeout(()=>{
      window.__deferredClickTargetAlive=button.isConnected;
      button.click();
     },90);
    };
    window.addEventListener('click',defer,true);
   });
   if(focusOn==='outside'){await p.mouse.move(point.x,point.y);await p.mouse.down();}
   else await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   if(remount){
    await replace();
    assert(await p.evaluate(()=>window.__oldStripButton.isConnected),'full remount removed the button during the gesture');
   }
   await p.evaluate(()=>window.__releaseCalendar());
   await p.waitForFunction(()=>window.__calendarDelivered);
   assert.equal(await host.getAttribute('data-strip-state'),'loading','ready must wait for the actual redraw');
   if(focusOn==='route')await p.evaluate(()=>fp434Go('forecast',false));
   if(focusOn==='outside'){await p.mouse.move(1,1);await p.mouse.up();}
   else await session.send('Input.dispatchTouchEvent',{type:focusOn==='cancel'?'touchCancel':'touchEnd',touchPoints:[]});
   await p.waitForFunction(()=>document.querySelector('#focus-fixture')?.dataset.stripState==='ready');
   assert(await host.locator('.sr-ds-expert').first().textContent(),'calendar must be rendered');
   if(remount&&focusOn==='cancel')assert(await p.evaluate(()=>!window.__oldStripButton.isConnected),'queued remount must run after cancellation');
   if(focusOn==='tap'){
    const clock=p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time');
    await clock.waitFor();
    assert.equal(await clock.getAttribute('datetime'),at);
    if(delayed)assert.equal(await p.evaluate(()=>window.__deferredClickTargetAlive),true);
   }else assert.equal(await p.locator('#nrRoute-panch.active').count(),0);
   console.log('PASS strip redraw: '+scenario);return;
  }
  await p.evaluate(()=>window.__releaseCalendar());
  await p.waitForFunction(()=>document.querySelector('#focus-fixture')?.dataset.stripState==='ready');
  await verify('calendar response');
  if(at){
   await p.keyboard.press('Enter');
   const clock=p.locator('#nrRoute-panch.active [data-sky-live] .sr-time-controls[data-mode=selected] time');
   await clock.waitFor();
   assert.equal(await clock.getAttribute('datetime'),at);
  }
  console.log('PASS strip redraw: '+scenario);
 }finally{releaseKp();await context.close();}
}

async function checkFirstArchiveHandoff(browser,base){
 let allowed=true,requests=0;
 let body,digest,issued,bulletin;
 function issue(level,time){
  body=JSON.stringify(fixture.map(row=>({...row,kp:level})));
  digest=createHash('sha256').update(body).digest('hex');issued=new Date(time).toISOString();
 }
 issue(2,at-3600e3);
 const beforeLoad=async context=>{
  await context.route('**/noaa/receipts/cloud.json',r=>{
   requests++;
   return allowed?r.fulfill({json:{url:NOAA,sha256:digest,body:'bodies/'+digest+'.json',retrieved_at:issued,bulletin}}):r.fulfill({status:503,body:''});
  });
  await context.route('**/noaa/bodies/*.json',r=>r.request().url().endsWith(digest+'.json')?r.fulfill({body,contentType:'application/json'}):r.abort());
 };
 // Keep the core's independent hourly alert out of the receipt count.
 let releaseCore;
 const delayedCore={requested:false,promise:new Promise(resolve=>{releaseCore=resolve;})};
 const {p,context,errors}=await setup(browser,base,{mode:'fallback',hourlyState:'fresh',beforeLoad,delayedCore});
 const today=p.locator('#nrRoute-today'),panel=today.locator('[data-hourly-noaa]');
 const strip=p.locator('#nrRoute-forecast [data-day-strip]');
 try{
  await today.locator('[data-hourly-source][data-state="verified"]').waitFor();
  assert(delayedCore.requested,'the core alert must be held before counting the first receipt');
  assert.equal(requests,1,'cold Today must verify the receipt exactly once before tapping');
  await p.evaluate(async()=>{
   dispatchEvent(new PageTransitionEvent('pageshow',{persisted:false}));
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  assert.equal(requests,1,'initial pageshow must not repeat the verified receipt GET');
  await p.evaluate(()=>{
   const original=window.fetch,monotonic=performance.now.bind(performance);
   window.testStripReads=0;window.testPanelReads=0;window.testHandoffAge=0;
   Object.defineProperty(performance,'now',{value:()=>monotonic()+window.testHandoffAge});
   window.fetch=function(input,...args){
    if(String(input).includes('receipts/cloud.json')){
     const stack=new Error().stack;
     if(stack.includes('stripKp'))window.testStripReads++;
     if(stack.includes('updateHourly'))window.testPanelReads++;
    }
    return original.call(this,input,...args);
   };
  });
  async function openPanel(level,prefetched=false){
   await p.evaluate(()=>fp434Go('today',false));
   const toggle=today.locator('[data-hourly-toggle]');
   const before=await p.evaluate(()=>window.testPanelReads);
   if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
   await toggle.click();
   await p.waitForFunction(([level,issued])=>{
    const box=document.querySelector('#nrRoute-today [data-hourly-noaa]');
    const stamp=new Intl.DateTimeFormat('uk-UA',{timeZone:'Europe/Kyiv',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(issued));
    return box?.querySelector('li')?.textContent.includes('Kp '+level)&&box.querySelector('div > p')?.textContent.includes(stamp);
   },[level,issued]);
   assert.equal(await p.evaluate(()=>window.testPanelReads),before+(prefetched?0:1),
    prefetched?'first tap repeated the verified receipt GET':'next opening must request the current issue once');
  }
  async function enter(expected){
   await panel.locator('[data-hourly-day-strip]').click();
   await p.waitForFunction(()=>document.querySelector('#nrRoute-forecast.active [data-day-strip]')?.dataset.stripState==='ready');
   assert.equal(await strip.locator('[data-slot]').count(),9);
   const levels=await strip.locator('[data-slot] [role=meter]').evaluateAll(items=>items.map(el=>el.getAttribute('aria-valuenow')));
   assert.deepEqual(levels,expected===null?[]:Array(8).fill(String(expected)));
  }
  await openPanel(2,true);
  assert.equal(requests,1,'first tap must reuse the verified receipt');
  assert.equal(await strip.count(),0,'must exercise creation of the destination on its first visit');
  allowed=false;await enter(2);
  assert.equal(await p.evaluate(()=>window.testStripReads),0,'first strip repeated the verified receipt GET');
  allowed=true;issue(4,at-3600e3);await openPanel(4);
  allowed=false;await enter(4);
  await strip.evaluate(el=>{window.testStripRequest=el.stripRequest;});
  allowed=true;issue(4,at-1800e3);await openPanel(4);
  allowed=false;await enter(4);
  assert(await strip.evaluate(el=>el.stripRequest!==window.testStripRequest),'same bytes with a new receipt time must refresh');
  await strip.evaluate(el=>{window.testStripRequest=el.stripRequest;});
  allowed=true;await openPanel(4);allowed=false;await enter(4);
  assert(await strip.evaluate(el=>el.stripRequest===window.testStripRequest),'same verified issue must reuse ready rows');
  assert.equal(await p.evaluate(()=>window.testStripReads),0);

  allowed=true;issue(3,at-1500e3);await openPanel(3);
  await p.evaluate(()=>{
   const original=window.SRDayLineAsync;
   window.testCivilGate=new Promise(resolve=>{window.releaseOldCivil=resolve;});
   let once=true;
   window.SRDayLineAsync={...original,async existingCivil(input){
    const result=original.existingCivil(input);
    if(once&&new Error().stack.includes('mountDayStrip')){
     once=false;window.testCivilBlocked=true;await window.testCivilGate;
    }
    return result;
   }};
  });
  await panel.locator('[data-hourly-day-strip]').click();
  await p.waitForFunction(()=>window.testCivilBlocked&&document.querySelector('[data-day-strip]')?.dataset.stripState==='loading');
  issue(4,at-1200e3);await openPanel(4);allowed=false;await enter(4);
  await p.evaluate(async()=>{window.releaseOldCivil();await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));});
  assert.deepEqual(await strip.locator('[data-slot] [role=meter]').evaluateAll(items=>items.map(el=>el.getAttribute('aria-valuenow'))),Array(8).fill('4'));
  assert.equal(await strip.getAttribute('data-strip-state'),'ready');
  console.log('PASS newer issue survives late settlement of previous strip');

  await p.evaluate(()=>fp434Go('today',false));
  const toggle=today.locator('[data-hourly-toggle]');
  if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
  allowed=true;issue(3,at-1000e3);
  let release;
  const held=new Promise(ok=>{release=ok;});
  const hold=async route=>{await held;await route.fallback();};
  await context.route('**/noaa/receipts/cloud.json',hold);
  try{
   await Promise.all([p.waitForRequest(req=>req.url().endsWith('/noaa/receipts/cloud.json'),{timeout:10000}),toggle.click()]);
   await panel.locator('[data-hourly-day-strip]').click();
   await p.waitForFunction(()=>document.querySelector('#nrRoute-forecast.active [data-day-strip]')?.dataset.stripState==='loading');
   assert.equal(await strip.locator('[role=meter]').count(),0,'a previous issue must not be handed off while a recheck is pending');
   const before=requests;
   release();
   await p.waitForFunction(()=>document.querySelector('[data-day-strip]')?.dataset.stripState==='ready');
   assert.equal(requests-before,1,'panel and strip should share the pending receipt request');
   assert.deepEqual(await strip.locator('[data-slot] [role=meter]').evaluateAll(items=>items.map(el=>el.getAttribute('aria-valuenow'))),Array(8).fill('3'));
  }finally{release();await context.unroute('**/noaa/receipts/cloud.json',hold);}
  allowed=true;await openPanel(3);
  await p.evaluate(()=>{window.testHandoffAge=15001;});
  allowed=false;await enter(null);
  assert((await p.evaluate(()=>window.testStripReads))>0,'expired handoff must request the receipt');
  assert.deepEqual(errors,[]);

  // One publication feeds the overview and integrated strip at the six-hour edge.
  async function openAtFreshnessEdge(){
   await p.evaluate(()=>fp434Go('today',false));
   if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
   await toggle.click();
  }
  allowed=true;issue(4,at-6*3600e3-1);
  await openAtFreshnessEdge();
  await today.locator('[data-hourly-source][data-state="stale"]').waitFor();
  await panel.getByText('Квитанція NOAA застаріла').waitFor();
  assert.equal(await panel.locator('li').count(),0,'Today must hide stale observations');
  await enter(null);
  assert.match(await strip.locator('.sr-ds-kpstate').innerText(),/квитанція NOAA застаріла/);
  assert.equal(await strip.locator('[data-kp]').count(),0,'the strip must hide stale observations');
  assert.equal(await strip.locator('[data-slot] .sr-ds-sky').count(),9,'calendar and sky rows survive expiry');

  issue(3,at-6*3600e3);
  await openPanel(3);
  await today.locator('[data-hourly-source][data-state="verified"]').waitFor();
  await enter(3);
  const localStamp=new Intl.DateTimeFormat('uk-UA',{timeZone:'Europe/Kyiv',month:'2-digit',day:'2-digit',
   hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(issued));
  assert((await strip.locator('.sr-ds-kpstate').innerText()).includes(localStamp),'both views must show the same receipt time');
  // JSON bytes and receipt stay identical across two independently dated bulletins.
  // The last source slot is outside this test bulletin's validity period.
  for(const [date,stamp,expected] of [
   ['2026 Nov 15 1230','2026-11-15T12:30:00Z','12:30 UTC'],
   ['2026 Nov 16 0030','2026-11-16T00:30:00Z','00:30 UTC'],
  ]){
   const text=':Product: 3-Day Forecast\n:Issued: '+date+' UTC\n';
   bulletin={url:'https://services.swpc.noaa.gov/text/3-day-forecast.txt',text,
    sha256:createHash('sha256').update(text).digest('hex'),issued_at:stamp,table_sha256:digest,
    coverage_from:'2026-11-15T00:00:00Z',coverage_until:'2026-11-18T00:00:00Z',matched_slots:8};
   await openPanel(3);await enter(3);
   const metadata=await strip.locator('.sr-ds-kpstate').innerText();
   assert(metadata.includes('Бюлетень NOAA')&&metadata.includes(expected)&&metadata.includes('Час випуску таблиці Kp не вказано.'));
  }
  bulletin.table_sha256='0'.repeat(64);
  await openPanel(3);await enter(3);
  assert(!(await strip.locator('.sr-ds-kpstate').innerText()).includes('Бюлетень NOAA'),'mixed receipt must never supply a bulletin time');
  // Hold an old receipt through resume. Both visible panels must show the new issue
  // while the first transfer is still held, including its local receipt timestamp.
  await p.evaluate(()=>fp434Go('today',false));
  if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
  await today.locator('[data-hourly-source][data-state="verified"]').waitFor();
  let releaseOld, markHeld;
  const oldReceiptHeld=new Promise(resolve=>{markHeld=resolve;});
  const pending=new Promise(resolve=>{releaseOld=resolve;});
  const receiptURL='**/noaa/receipts/cloud.json';
  const holdOld=async route=>{markHeld();await pending;await route.abort().catch(()=>{});};
  await context.route(receiptURL,holdOld,{times:1});
  try{
   await p.evaluate(()=>{window.oldRead=NRThreeDayForecast.archivedDayIntervals().then(()=>'accepted',error=>error.name);});
   let timeout;
   try{
    await Promise.race([oldReceiptHeld,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Old receipt was not requested')),10000);})]);
   }finally{clearTimeout(timeout);}
   bulletin=undefined;issue(5,at-17*60000);
   await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
   await toggle.click();
   await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-hourly-noaa] li')?.textContent.includes('Kp 5'));
   const stamp=new Intl.DateTimeFormat('uk-UA',{timeZone:'Europe/Kyiv',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(issued));
   assert((await panel.innerText()).includes(stamp));
   await enter(5);
   assert((await strip.locator('.sr-ds-kpstate').innerText()).includes(stamp));
   assert.equal(await p.evaluate(()=>window.oldRead),'AbortError');
  }finally{releaseOld();await context.unroute(receiptURL,holdOld);}
  console.log('PASS new receipt in both views after resume while old transfer remains held');
  console.log('PASS shared NOAA freshness: overview and strip expire together and recover from the same receipt');
  console.log('PASS first NOAA handoff, changed digest, changed receipt time, identical issue and expired handoff with HTTP 503');
 }finally{releaseCore();await context.close();}
}
async function checkDayBoundaryLabels(browser,base,lang){
 const firstLabel={uk:'цієї місцевої доби',en:'this local date',es:'esta fecha local',fr:'cette date locale'}[lang];
 const overlapLabel={uk:'напередодні',en:'the day before',es:'el día anterior',fr:'la veille'}[lang];
 const prior={...fixture[0],time_tag:new Date(first-STEP).toISOString().replace('.000Z','Z'),kp:6};
 const {p,context}=await setup(browser,base,{width:320,lang,mode:'fallback',hourlyState:'fresh',routeName:'forecast',receiptSlots:[prior,...fixture.slice(0,2)]});
 try{
  await p.locator(active+'[data-horizon="1"]').click();
  const strip=p.locator(active+'[data-day-strip]');
  await strip.locator('.sr-ds-kpstate').filter({hasText:overlapLabel}).waitFor();
  assert.equal(await strip.locator('li.sr-ds-block[data-kp]').count(),3);
  assert.equal(await strip.locator('.is-peak').getAttribute('data-kp'),'6','strip includes the interval already in progress at midnight');
  if(lang==='uk'){
   assert.match(await strip.locator('.sr-ds-summary-lines').innerText(),/за доступними інтервалами/);
   assert(!/спокійне весь день/i.test(await strip.locator('.sr-ds-summary').innerText()));
  }
  await p.locator(active+tabSelector+'"3"]').click();
  const panel=p.locator(active+panelSelector);
  await p.waitForFunction(sel=>document.querySelector(sel)?.dataset.validSlots==='2',active+panelSelector);
  assert.equal(await panel.locator('.sr-3d-activity strong').innerText(),'Kp 2','daily maximum excludes prior start');
  assert((await panel.locator('.sr-3d-activity small').first().innerText()).includes(firstLabel),'partial coverage retains the day rule');
  const carry=panel.locator('[data-midnight-interval]');
  const visibleCarry=await carry.innerText();
  assert.equal(await carry.isVisible(),true);
  assert.match(visibleCarry,/02:00/);
  assert.match(visibleCarry,/\b6\b/);
  assert(visibleCarry.includes(overlapLabel),'midnight note identifies where the higher value came from');
  if(process.env.NR3D_EVIDENCE&&lang==='uk'){
   async function capture(locator,file){
    await locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const clip=await locator.boundingBox();
    assert(clip&&clip.width>0&&clip.height>0);
    await p.screenshot({clip,path:path.join(process.env.NR3D_EVIDENCE,file)});
   }
   await capture(panel.locator('.sr-3d-activity'),'Київ правило максимуму.png');
   await p.locator(active+'[data-horizon="1"]').click();
   await capture(strip.locator('.sr-ds-kpstate').filter({hasText:overlapLabel}),'Київ правило стрічки.png');
  }
  if(lang==='uk'){
   await p.locator(active+tabSelector+'"3"]').click();
   await p.evaluate(()=>NRLocalContext.choose({lat:51.5,lon:0,zone:'Europe/London'}));
   await panel.locator('.sr-3d-head small').filter({hasText:'Europe/London'}).waitFor();
   assert.equal(await carry.count(),0,'an interval ending at local midnight must not appear as ongoing');
  }
 }finally{await context.close();}
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch(process.env.FP463_BROWSER?{executablePath:process.env.FP463_BROWSER}:{});
  const base='http://127.0.0.1:'+server.address().port;
  if(process.argv.includes('--day-boundary-only')){
   for(const lang of ['uk','en','es','fr'])await checkDayBoundaryLabels(browser,base,lang);
   console.log('PASS midnight interval and day maximum, partial coverage, uk/en/es/fr');
   return;
  }
  if(process.argv.includes('--text-scale-only')){
   for(const lang of ['uk','en','es','fr'])await checkDynamicTextScale(browser,base,lang);
   return;
  }
  if(!process.argv.some(value=>['--redraw-only','--handoff-only','--remount-only'].includes(value))){
   for(const lang of ['uk','en','es','fr'])await checkDynamicTextScale(browser,base,lang);
   for(const [width,height] of [[320,741],[390,844]])for(const large of [false,true])for(const touch of [false,true])
    await checkHourlyViewport(browser,base,width,height,large,touch);
   if(process.argv.includes('--viewport-only'))return;
  }
  if(!process.argv.includes('--delayed-core-only')){
   if(!process.argv.includes('--handoff-only')){
    for(const control of (process.argv.includes('--remount-only')?['remount-upcoming','remount-past','remount-summary','remount-tap','remount-delayed-tap','remount-cancel']:['upcoming','past','summary','external','tap','cancel','route','outside','remount-upcoming','remount-past','remount-summary','remount-tap','remount-delayed-tap','remount-cancel']))await checkStripRedraw(browser,base,control);
    if(process.argv.some(value=>['--redraw-only','--remount-only'].includes(value)))return;
   }
   await checkFirstArchiveHandoff(browser,base);
   if(process.argv.includes('--handoff-only'))return;
  }
  const barcelona={cityId:'barcelona',lat:41.38879,lon:2.15899,zone:'Europe/Madrid',saved_at:new Date(at).toISOString()};
  for(const place of [null,barcelona]){
   for(const input of ['tap','held-touch','keyboard'])await checkDelayedCore(browser,base,place,input);
  }
  if(process.argv.includes('--delayed-core-only'))return;
  for(const lang of ['uk','en','es','fr'])await checkDayBoundaryLabels(browser,base,lang);
  for(const [width,lang] of [[320,'uk'],[390,'uk'],[1280,'uk'],[390,'en'],[390,'es'],[390,'fr']]){
   const t=await setup(browser,base,{width,lang}),{p,panel}=t;
   await p.waitForFunction(selector=>document.querySelector(selector)?.dataset.validSlots==='8',active+panelSelector);
   assert.match(await panel.locator('.sr-3d-activity strong').innerText(),/^Kp 3[,.]67$/);
   assert.equal(await panel.locator('.sr-3d-score, .sr-3d-choices button b').count(),0);
   assert.equal(await panel.locator('.sr-3d-choices button[aria-label]').count(),0);
   assert.equal(await panel.locator('.sr-3d-activity h3').innerText(),({uk:'Геомагнітна активність',en:'Geomagnetic activity',es:'Actividad geomagnética',fr:'Activité géomagnétique'})[lang]);
   const captions=await p.locator(active+'[data-p0-forecast-tabs] button').allTextContents();
   assert.deepEqual(captions,({
    uk:['День','3 дні','Тиждень','27 днів'],en:['Day','3 days','Week','27 days'],
    es:['Día','3 días','Semana','27 días'],fr:['Jour','3 jours','Semaine','27 jours']
   })[lang]);
   assert.equal(await panel.locator('.sr-3d-slots li').count(),8);
   if(width===320){
    await p.evaluate(()=>{
     window.dispatchEvent(new Event('engine-data-stale'));
     document.getElementById('swStaleBar').style.display='block';
     document.getElementById('offlineBanner').style.display='block';
     window.scrollTo({top:0,behavior:'instant'});
    });
    // A refresh replaces the status node. Resolve it and read the painted
    // geometry in one browser task so a detached handle cannot report zero.
    const placement=await p.evaluate(()=>{
     const el=document.querySelector('#nrRoute-forecast.active [data-forecast-three-days]:not([hidden]) .sr-3d-head [role="status"]');
     if(!el)return null;
     const r=el.getBoundingClientRect();
     const hit=document.elementFromPoint(r.left+3,r.top+r.height/2);
     return {text:el.innerText,top:r.top,bottom:r.bottom,width:r.width,height:r.height,
      viewportHeight:innerHeight,exposed:el.contains(hit),hit:hit?.outerHTML.slice(0,150)};
    });
    assert(placement&&placement.width>0&&placement.height>0&&placement.top>=0&&
     placement.bottom<=placement.viewportHeight&&placement.exposed,
     'NOAA source and timestamp visible and unobstructed at 320 px: '+JSON.stringify(placement));
    assert.match(placement.text,/Отримано з NOAA.*Час оновлення NOAA/s);
    for(const banner of ['#swStaleBar','#offlineBanner','#nrRuntimeState'])
     assert.equal(await p.locator(banner).isVisible(),false,banner);
    await p.locator(active+tabSelector+'"7"]').click();
    assert.equal(await p.locator('#swStaleBar').isVisible(),true);
    assert.equal(await p.locator('#nrRuntimeState').isVisible(),true);
    await p.locator(active+tabSelector+'"3"]').click();
   }
   if(lang==='uk')assert.match(await panel.locator('[data-extremes]').innerText(),/Найвищий Kp 3[,.]67 · .*23:00 → .*02:00\. Найнижчий Kp 2 · 02:00–05:00/s);
   assert.match(await panel.locator('.sr-3d-advice').innerText(),/09:49.*22:37/s);
   if(process.env.NR3D_EVIDENCE&&width===390&&lang==='uk')
    await p.screenshot({path:path.join(process.env.NR3D_EVIDENCE,'3days_16_390.png')});
   await panel.locator('[data-control="'+days[1]+'"]').press('Enter');
   assert.equal(await panel.getAttribute('data-day'),days[1]);
   assert.equal(await p.evaluate(()=>document.activeElement.dataset.control),days[1]);
   assert.match(await panel.locator('.sr-3d-activity strong').innerText(),/^Kp 4[,.]67$/);
   assert.equal(await panel.locator('[data-midnight-interval]').count(),0,'lower carry must not obscure the selected day peak');
   const cross=panel.locator('[data-storm="G1"]');
   assert.equal(await cross.count(),1);
   assert.match(await cross.innerText(),/23:00.*02:00.*4[,.]67/s);
   if(process.env.NR3D_EVIDENCE&&width===390&&lang==='uk')
    await cross.screenshot({path:path.join(process.env.NR3D_EVIDENCE,'3days_17_cross_midnight_390.png')});
   await panel.locator('[data-control="'+days[2]+'"]').click();
   assert.equal(await panel.getAttribute('data-day'),days[2]);
   assert.match(await panel.locator('.sr-3d-activity strong').innerText(),/^Kp 4[,.]67$/);
   assert.match(await panel.locator('[data-storm="G1"]').innerText(),/02:00.*05:00/s);
   assert.match(await panel.locator('.sr-3d-advice').innerText(),/02:35.*03:36/s);
   if(process.env.NR3D_EVIDENCE&&width===320&&lang==='uk')
    await p.screenshot({path:path.join(process.env.NR3D_EVIDENCE,'3days_18_320.png')});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await p.locator(active+tabSelector+'"7"]').click();
   assert.equal(await panel.isVisible(),false);
   assert.equal(await p.locator(active+'.nr-o-horizon-list [data-day]:visible').count(),7);
   await p.locator(active+tabSelector+'"3"]').click();
   assert.equal(await panel.isVisible(),true);
   assert.equal(await p.evaluate(()=>window.__threeDayNoaaRequests),1);
   assert.deepEqual(t.errors,[]);
   await t.context.close();
  }
  for(const mode of ['fallback','missing','stale']){
   const t=await setup(browser,base,{mode});
   await t.p.waitForFunction(selector=>!document.querySelector(selector)?.textContent.includes('Оновлюємо NOAA…'),active+panelSelector);
   if(mode==='fallback'){
    assert.equal(await t.panel.getAttribute('data-valid-slots'),'8');
    assert.match(await t.panel.locator('.sr-3d-status').innerText(),/Збережена копія NOAA/);
    await t.p.evaluate(()=>NRLocalContext.choose({lat:40.71,lon:-74.01,zone:'America/New_York'}));
    assert.match(await t.panel.locator('.sr-3d-head small').innerText(),/America\/New_York/);
    await t.panel.locator('[data-control="'+days[1]+'"]').click();
    assert.match(await t.panel.locator('[data-storm="G1"]').first().innerText(),/16:00.*19:00/s);
   }else{
    assert.equal(await t.panel.getAttribute('data-valid-slots'),'0');
    assert.equal(await t.panel.locator('.sr-3d-activity strong').innerText(),'—');
    assert.match(await t.panel.locator('.sr-3d-status').innerText(),mode==='stale'?/застаріли/:/недоступні/);
    assert.match(await t.panel.locator('.sr-3d-advice').innerText(),/Санкранті/);
   }
   assert.deepEqual(t.errors,[]);
   await t.context.close();
  }
  const saved=await setup(browser,base);
  const selector=active+panelSelector;
  await saved.p.waitForFunction(s=>document.querySelector(s)?.textContent.includes('Отримано з NOAA'),selector);
  // The copy shares the latest observation with every network response below
  // but has a newer issue time and a revised forecast.
  const revise=()=>saved.p.evaluate(()=>{
   const key='skyrhythm_three_day_noaa_v1', snapshot=JSON.parse(localStorage.getItem(key));
   snapshot.at+=30000;
   snapshot.rows.find(row=>row.time_tag==='2026-11-16T21:00:00Z').kp=5;
   localStorage.setItem(key,JSON.stringify(snapshot));
  });
  const reopen=async text=>{
   await saved.p.reload({waitUntil:'load'});
   await saved.p.locator(active+tabSelector+'"3"]').click();
   await saved.p.waitForFunction(([s,text])=>document.querySelector(s)?.textContent.includes(text)&&
    document.querySelector(s+' [data-control=refresh]')?.getAttribute('aria-disabled')==='false',[selector,text]);
   return saved.panel.locator('.sr-3d-activity strong').innerText();
  };
  // A direct NOAA response outranks the device copy at the same observation
  // hour, so a damaged or altered local record cannot hide current data.
  await revise();
  assert.equal(await reopen('Отримано з NOAA'),'Kp 3,67');
  assert.equal(await saved.p.evaluate(()=>JSON.parse(localStorage.getItem('skyrhythm_three_day_noaa_v1')).rows
   .find(row=>row.time_tag==='2026-11-16T21:00:00Z').kp),3.67);
  // The older verified archive cannot replace a newer saved issue.
  await revise();
  const body=JSON.stringify(fixture), digest=createHash('sha256').update(body).digest('hex');
  const noNoaa=route=>route.abort();
  const receipt=route=>route.fulfill({json:{url:NOAA,body:'bodies/'+digest+'.json',sha256:digest,retrieved_at:new Date(at-3600e3).toISOString()}});
  const archive=route=>route.fulfill({body,contentType:'application/json'});
  await saved.context.route(url=>url.href===NOAA,noNoaa);
  await saved.context.route(url=>url.pathname.endsWith('/noaa/receipts/cloud.json'),receipt);
  await saved.context.route(url=>url.pathname.endsWith('/noaa/bodies/'+digest+'.json'),archive);
  assert.equal(await reopen('Збережена копія NOAA'),'Kp 5');
  // Another tab that saves a fresher copy updates this one without a reload.
  await saved.context.route(url=>url.pathname.endsWith('/noaa/receipts/cloud.json'),route=>route.abort());
  const other=await saved.context.newPage();
  await other.clock.setFixedTime(new Date(at));
  await other.goto(base+'/index.html?channel=play#today',{waitUntil:'load'});
  await other.evaluate(()=>{
   const key='skyrhythm_three_day_noaa_v1', snapshot=JSON.parse(localStorage.getItem(key));
   snapshot.at+=30000;
   snapshot.rows.find(row=>row.time_tag==='2026-11-16T21:00:00Z').kp=4;
   localStorage.setItem(key,JSON.stringify(snapshot));
  });
  await saved.p.waitForFunction(s=>document.querySelector(s+' .sr-3d-activity strong')?.textContent==='Kp 4',selector);
  await other.close();
  assert.equal(await reopen('Збережена копія NOAA'),'Kp 4');
  assert.equal(await saved.panel.getAttribute('data-valid-slots'),'8');
  await saved.p.clock.setFixedTime(new Date(at+13*3600e3));
  await saved.p.reload({waitUntil:'load'});
  await saved.p.locator(active+tabSelector+'"3"]').click();
  await saved.p.waitForFunction(s=>document.querySelector(s)?.textContent.includes('застаріли'),selector);
  assert.equal(await saved.panel.getAttribute('data-valid-slots'),'0');
  assert.equal(await saved.panel.locator('.sr-3d-activity strong').innerText(),'—');
  assert.deepEqual(saved.errors,[]);
  await saved.context.close();
  // A device clock far behind NOAA rejects every source; the status says why.
  const behind=await setup(browser,base);
  await behind.p.clock.setFixedTime(new Date(at-3600e3));
  await behind.p.evaluate(()=>localStorage.removeItem('skyrhythm_three_day_noaa_v1'));
  await behind.p.reload({waitUntil:'load'});
  await behind.p.locator(active+tabSelector+'"3"]').click();
  await behind.p.waitForFunction(s=>document.querySelector(s)?.textContent.includes('Перевірте дату й час'),selector);
  assert.equal(await behind.panel.getAttribute('data-valid-slots'),'0');
  assert.deepEqual(behind.errors,[]);
  await behind.context.close();
  for(const [width,height] of [[320,741],[390,844]])for(const state of ['fresh','stale'])for(const routeName of ['today','forecast']){
   const {p,context,errors}=await setup(browser,base,{width,height,mode:'fallback',hourlyState:state,routeName});
   try{
    const route='#nrRoute-'+routeName+' ';
    const tapVisible=async locator=>{
     const point=await locator.evaluate(e=>{
      const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return {x,y,top:r.top,bottom:r.bottom,width:r.width,height:r.height,viewport:innerHeight,scroll:scrollY,hit:e.contains(document.elementFromPoint(x,y))};
     });
     assert(point.scroll<2&&point.top>=0&&point.bottom<=point.viewport&&point.width>=44&&point.height>=44&&point.hit,
      routeName+' '+state+' '+width+' × '+height+' before scrolling: '+JSON.stringify(point));
     await p.touchscreen.tap(point.x,point.y);
    };
    await p.waitForFunction(([day,state])=>window.fp469ConsumerForDate?.({ds:day})?.consumer.state===state,[days[0],state]);
    if(routeName==='forecast'){
     await tapVisible(p.locator(active+tabSelector+'"1"]'));
     const jump=p.locator(route+'[data-day-three-jump]');
     const timeline=p.locator(route+'[data-day-three]');
     const status=timeline.locator('.sr-ds-kpstate');
     await jump.waitFor({state:'visible'});
     assert.equal(await p.locator(route+'[data-hourly-toggle]').count(),0);
     await tapVisible(jump);
     await p.waitForFunction(sel=>document.activeElement===document.querySelector(sel),route+'[data-day-three]');
     await p.waitForFunction(({sel,text})=>document.querySelector(sel)?.textContent.includes(text),{
      sel:route+'.sr-ds-kpstate',text:state==='stale'?'квитанція NOAA застаріла':'NOAA'
     });
     await p.waitForFunction(sel=>document.querySelector(sel)?.dataset.stripState==='ready',route+'[data-day-three]');
     assert.equal(await timeline.locator('li[data-slot]').count(),9);
     assert.equal(await timeline.locator('li[data-slot] > :is(.sr-ds-kp,.sr-ds-jyotish,.sr-ds-sky)').count(),27);
     assert.match(await timeline.locator('.sr-ds-place').textContent(),/Київ · типове місце · Europe\/Kyiv$/);
     assert.match(await timeline.textContent(),/тітхі/i);
     assert.match(await timeline.textContent(),/схід Сонця/i);
     const activeRows=await timeline.locator('li[data-slot][data-kp]').count();
     assert.equal(activeRows,state==='stale'?0:8);
     assert(await status.isVisible());
     if(state==='stale'){
      assert.equal(await timeline.locator('.sr-ds-summary .sr-ds-kpstate').count(),1);
      assert.equal(await timeline.locator('.sr-ds-block .sr-ds-kp').allTextContents().then(texts=>texts.filter(t=>!t.endsWith('—')).length),0);
      assert.equal(await timeline.locator('.sr-ds-block .sr-ds-headline').filter({hasText:/NOAA|магнітне поле/i}).count(),0);
     }
     await p.locator(active+tabSelector+'"7"]').click();
     assert.equal(await jump.isVisible(),false);
     assert.equal(await timeline.isVisible(),false);
     assert.deepEqual(errors,[]);
     continue;
    }
    const button=p.locator(route+'[data-hourly-toggle]'),box=p.locator(route+'[data-hourly-noaa]');
    await button.waitFor({state:'visible'});
    assert.equal(await box.isVisible(),false);
    await tapVisible(button);
    await p.waitForFunction(sel=>document.activeElement===document.querySelector(sel),route+'[data-hourly-noaa]');
    assert.equal(await button.getAttribute('aria-expanded'),'true');
    assert.equal(await box.locator('a').getAttribute('href'),'personal_dayline.html');
    const waitContent=text=>p.waitForFunction(([sel,text])=>document.querySelector(sel).textContent.includes(text),[route+'[data-hourly-noaa]',text]);
    if(state==='stale'){await waitContent('Квитанція NOAA застаріла');assert.equal(await box.locator('li').count(),0);}
    else{
     await waitContent('Отримано з NOAA');
     assert.equal(await box.locator('li').count(),5);
     assert.match(await box.innerText(),/Попередня оцінка/);
     if(width===320){
      const bodyURL=url=>url.pathname.endsWith('/noaa/bodies/'+digest+'.json');
      await context.route(bodyURL,r=>r.fulfill({body:'[]',contentType:'application/json'}));
      await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
      await waitContent('Немає підтверджених');
      assert.equal(await box.locator('li').count(),0);
      await context.unroute(bodyURL);
      await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
      await waitContent('Отримано з NOAA');
      await p.evaluate(()=>loadKpHourlyAlert());
      assert.match(await p.locator('#kpHourlyBody').textContent(),/Отримано з NOAA/);
     }
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  for(const [lang,prefix] of Object.entries({uk:'Погодинний NOAA',en:'Hourly NOAA',es:'NOAA por horas',fr:'NOAA horaire'})){
   const {p,context,errors}=await setup(browser,base,{mode:'fallback',hourlyState:'fresh',lang});
   try{
    const chip=p.locator('#nrRoute-today [data-p0-source]'),note=chip.locator('[data-hourly-source]');
    const toggle=p.locator('#nrRoute-today [data-hourly-toggle]'),receiptURL='**/noaa/receipts/cloud.json';
    await toggle.waitFor({state:'visible'});const daily=await chip.evaluate(b=>b.firstChild.textContent),score=p.locator('#nrRoute-today .nr-o-score').first(),dailyScore=await score.textContent();

    const expectState=async state=>{
     const result=await p.waitForFunction(state=>{
      const chip=document.querySelector('#nrRoute-today [data-p0-source]');
      const note=chip?.querySelector('[data-hourly-source]');
      const score=document.querySelector('#nrRoute-today .nr-o-score');
      if(note?.dataset.state!==state||!note.getClientRects().length||getComputedStyle(note).visibility==='hidden'||!score)return false;
      return {daily:chip.firstChild.textContent,score:score.textContent,note:note.innerText};
     },state);
     const snapshot=await result.jsonValue();
     await result.dispose();
     assert.ok(snapshot.note.startsWith(prefix+' · '));
     assert.equal(snapshot.daily,daily);assert.equal(snapshot.score,dailyScore);
    };
    // The first screen verifies the receipt in the background, before any tap.
    await expectState('verified');
    assert.match(await note.innerText(),/UTC/);
    const refresh=()=>p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    let numberOfRequests=0;
    const rejected=r=>{numberOfRequests++;return r.fulfill({status:503,body:''});};
    await context.route(receiptURL,rejected);
    await toggle.click();
    await p.locator('#nrRoute-today [data-hourly-noaa] li').first().waitFor();
    assert.equal(numberOfRequests,0,'first tap must reuse the verification that just finished');
    await toggle.click();
    await refresh();await expectState('unavailable');
    assert.ok(numberOfRequests>0,'closed panel must actually try the source when the page returns');
    await context.unroute(receiptURL);
    await p.evaluate(()=>dispatchEvent(new Event('online')));await expectState('verified');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    const body=JSON.stringify(fixture),sha=createHash('sha256').update(body).digest('hex');
    const bodyURL=url=>url.pathname.endsWith('/noaa/bodies/'+sha+'.json');
    const panel=p.locator('#nrRoute-today [data-hourly-noaa]');
    for(const scenario of ['closed','open','tap-on-return']){
     if(scenario==='open'){
      await toggle.click();
      await panel.locator('li').first().waitFor();
     }
     let releaseRead;
     const readGate=new Promise(resolve=>{releaseRead=resolve;});
     try{
      await context.route(bodyURL,async route=>{await readGate;await route.fallback().catch(()=>{});},{times:1});
      await Promise.all([p.waitForRequest(request=>bodyURL(new URL(request.url()))),
       p.evaluate(()=>{NRThreeDayForecast.archivedDayIntervals().catch(()=>{});})]);
      await context.route(receiptURL,r=>r.fulfill({json:{url:NOAA,body:'bodies/'+sha+'.json',sha256:sha,retrieved_at:new Date(at-9*3600e3).toISOString()}}));
      await refresh();
      await p.evaluate(()=>{
       window.resumedNoaaRead=NRThreeDayForecast.archivedDayIntervals().then(()=> 'verified',error=>error.message);
      });
      if(scenario==='tap-on-return')await toggle.click();
      // fp583: the return cancels the held read, so the current receipt is read without waiting for it.
      assert.equal(await p.evaluate(()=>Promise.race([window.resumedNoaaRead,new Promise(resolve=>setTimeout(()=>resolve('waited for the held read'),5000))])),'stale');
     }finally{releaseRead();}
     assert.equal(await p.evaluate(()=>window.resumedNoaaRead),'stale');
     await expectState('stale');
     await context.unroute(receiptURL);
     if(scenario!=='closed'){
      assert.equal(await panel.locator('li').count(),0);
      await toggle.click();
      await panel.waitFor({state:'hidden'});
      assert.equal(await toggle.getAttribute('aria-expanded'),'false');
     }
    }
    await context.route(bodyURL,r=>r.fulfill({body:'[]',contentType:'application/json'}));
    await refresh();await expectState('unavailable');
    await context.unroute(bodyURL);
    for(const [length,state] of [[3,'empty'],[4,'partial']]){
     const subset=JSON.stringify(fixture.slice(0,length)),hash=createHash('sha256').update(subset).digest('hex');
     const url='**/noaa/bodies/'+hash+'.json';
     await context.route(url,r=>r.fulfill({body:subset,contentType:'application/json'}));
     await context.route(receiptURL,r=>r.fulfill({json:{url:NOAA,body:'bodies/'+hash+'.json',sha256:hash,retrieved_at:new Date(at-3600e3).toISOString()}}));
     await refresh();await expectState(state);
     await context.unroute(receiptURL);await context.unroute(url);
    }
    await refresh();await expectState('verified');
    const timestamped=await note.innerText();assert.match(timestamped,/UTC/);
    assert.equal(await chip.evaluate(button=>{
     const observer=new MutationObserver(()=>{});
     observer.observe(button,{subtree:true,attributes:true,characterData:true,childList:true});
     for(let i=0;i<3;i++)NRThreeDayForecast.mountHourlySource(button);
     const count=observer.takeRecords().length;observer.disconnect();return count;
    }),0,'same source status must not mutate the DOM on remount');
    // NOAA's hourly receipt expires first. Keep the independent daily source inside its eight-hour window.
    await p.clock.setFixedTime(new Date(at+5*3600e3+1));await refresh();
    await expectState('stale');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    await toggle.click();
    await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-hourly-source]')?.dataset.state==='stale');
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  console.log('PASS overview hourly source: reuse on first tap, closed-panel HTTP 503, stale receipt with an earlier request in flight (open, closed and tap on return), digest mismatch, empty and partial coverage, recovery in uk/en/es/fr; unchanged daily source label.');
  console.log('PASS hourly NOAA: 8 cold first-screen touch checks, Today and Forecast Day, fresh/stale, 320x741 and 390x844, verified receipt, no scroll before tap, corruption and resume');
  if(process.env.NR3D_LIVE==='1'){
   const t=await setup(browser,base,{mode:'live'});
   await t.p.waitForFunction(selector=>document.querySelector(selector)?.textContent.includes('Отримано з NOAA'),active+panelSelector);
   assert(Number(await t.panel.getAttribute('data-valid-slots'))>0);
   console.log('PASS direct NOAA in Chromium');
   await t.context.close();
  }
  console.log('PASS 3 days Kyiv 16–18, mobile/desktop, keyboard, New York, DST, direct/fallback/missing NOAA, saved copy: live wins tie, archive loses tie, second tab, expiry, device clock, extremes');
 }finally{await browser?.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
