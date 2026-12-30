'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const type={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
 const f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));
 if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{const b=await fs.readFile(f);res.writeHead(200,{'Content-Type':type[path.extname(f)]||'application/octet-stream'}).end(b);}
 catch{res.writeHead(404).end();}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results=[];
 const start=new Date('2026-11-07T15:29:00Z');
 try{
  for(const [entry,width,height] of [['index.html',390,844],['classic.html',390,844],['index.html',1280,900]]){
   const ctx=await browser.newContext({viewport:{width,height},locale:'uk-UA',timezoneId:'Europe/Kyiv',serviceWorkers:'block',reducedMotion:'no-preference'});
   await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
   await ctx.addInitScript(()=>{
    localStorage.setItem('gidx_onboard_done_v2','1');
    localStorage.setItem('srPrivacyNoticeDismissed','1');
    localStorage.setItem('gindex_local_context_v1',JSON.stringify({lat:50.4501,lon:30.5234,zone:'Europe/Kyiv',label:'Київ',saved_at:new Date().toISOString()}));
   });
   const p=await ctx.newPage(), errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.clock.setFixedTime(start);
   await p.goto(base+'/'+entry+'?channel=play#today',{waitUntil:'domcontentloaded'});
   const today=p.locator('[data-sky-clock]'), sun=today.locator('[data-time-sun]');
   await sun.waitFor();
   await p.waitForFunction(()=>!!document.querySelector('#nrRoute-today .nr-o-hero .nr-dv-tone'),null,{timeout:30000});
   const visible=await sun.evaluate(el=>{
    const r=el.getBoundingClientRect(),nav=document.getElementById('mobileNav');
    const limit=nav?.checkVisibility()?nav.getBoundingClientRect().top:innerHeight,card=el.closest('[data-sky-clock]'),tone=document.querySelector('#nrRoute-today .nr-o-hero .nr-dv-tone');
    // FP569d: the day verdict opens Today; the Sun clock is the next block after the overview card.
    return {top:r.top,bottom:r.bottom,limit,verdictAboveFold:!!tone&&tone.getBoundingClientRect().bottom<=limit,afterHero:!!card.previousElementSibling?.matches('.nr-o-hero,.sr-expert-caution')};
   });
   assert(visible.verdictAboveFold&&visible.afterHero,JSON.stringify(visible));
   const summary=p.locator('[data-sun-first-screen]');
   await summary.waitFor();
   assert.equal(await summary.getAttribute('data-state'),'below');
   assert.match(await summary.innerText(),/Сонце під горизонтом.*Київ.*17:29/);

   assert.equal(await p.evaluate(()=>Boolean(window.NRMoonGL)),false);
   const input=(host,value)=>host.locator('.sr-time-controls input').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
   await input(today,475);
   const reference=await sun.evaluate(el=>({at:el.dataset.at,alt:+el.dataset.alt,transform:el.style.transform}));
   assert(reference.alt>0);
   assert.equal(await summary.getAttribute('data-state'),'above');
   assert.match(await summary.innerText(),/Сонце над горизонтом.*Київ/);
   assert(await summary.evaluate(el=>{
    const nav=document.getElementById('mobileNav');
    const bottom=nav?.checkVisibility()?nav.getBoundingClientRect().top:innerHeight;
    const box=el.getBoundingClientRect();
    return box.top>=0&&box.bottom<=bottom&&el.scrollWidth<=el.clientWidth;
   }),'local Sun summary remains on the first screen');

   await today.locator('[data-time-open]').click({noWaitAfter:true});
   const sky=p.locator('[data-sky-live]');
   await sky.waitFor();
   if(entry==='index.html'){
    const evening=p.locator('#nrRoute-panch [data-sky-evening]');
    await evening.waitFor();
    assert.equal(await evening.evaluate(el=>el.previousElementSibling?.hasAttribute('data-sky-live')),true,'the selected-time sky opens before the evening card');
   }
   const savedAt=await sky.getAttribute('data-time');
   assert.equal(savedAt,reference.at);
   assert.equal(+(await sky.locator('.nr-sl-body[data-body=Sun]').getAttribute('data-alt')),reference.alt);
   const canvas=sky.locator('canvas.nr-sl-moon-gl');
   await canvas.waitFor();
   await canvas.evaluate(el=>window.__clockCanvas=el);
   const stamp=()=>sky.evaluate(el=>{
    const s=NRSkyLive.snapshot(), c=el.querySelector('canvas'), g=[...el.querySelectorAll('.nr-sl-body')];
    const sun=el.querySelector('.nr-sl-suncard'),map=el.querySelector('.nr-sl-sky'),guide=el.querySelector('.nr-sl-summary');
    return {at:s.time.toISOString(),phase:s.phaseAngle,limb:s.limb,canvasPhase:+c.dataset.phaseAngle,canvasLimb:+c.dataset.limb,
     frameTimes:[el.dataset.time,sun.dataset.at,c.dataset.at,map.dataset.at,el.querySelector('.sr-time-controls time').dateTime],
     sunAlt:+sun.dataset.sunAlt,sunMapAlt:+map.querySelector('[data-body=Sun]').dataset.alt,
     guideFirst:guide.nextElementSibling?.classList.contains('sr-time-controls'),
     listed:[...guide.querySelectorAll('[data-look-body]')].map(x=>x.dataset.lookBody).sort(),
     expected:Object.keys(s.hz).filter(body=>s.hz[body].altitude>0).sort(),
     sameCanvas:c===window.__clockCanvas,values:g.map(x=>[x.dataset.body,+x.dataset.alt,+x.dataset.az,x.style.transform])};
   });
   const a=await stamp();
   await input(sky,880);
   const b=await stamp();
   for(const r of [a,b]){
    assert(r.sameCanvas);assert(Math.abs(r.phase-r.canvasPhase)<.0001);assert(Math.abs(r.limb-r.canvasLimb)<.0001);
    assert.equal(r.values.length,7);
    assert.ok(r.frameTimes.every(t=>t===r.at),'Sun, Moon, map and visible clock use the same instant');
    assert.equal(r.sunAlt,r.sunMapAlt);
    assert.ok(r.guideFirst);
    assert.deepEqual(r.listed,r.expected);
   }
   assert.notEqual(a.at,b.at);assert.notEqual(a.limb,b.limb);
   for(const [i,g] of a.values.entries())assert.notDeepEqual(g.slice(1),b.values[i].slice(1));
   const fixture=JSON.parse(await fs.readFile(path.join(root,'consumer_cloud/sky.json'),'utf8'));
   const timed=fixture.intervals.find(x=>x.exact&&x.reading?.intensity>=1)?.exact||
    fixture.events.find(x=>x.at&&x.reading?.intensity>=1)?.at;
   assert(timed,'fixture has a timed event');
   await p.waitForFunction(()=>window.NRSkyScene?.state()==='ready');
   await p.locator('.nr-sky-expand > summary').click();
   await p.evaluate(day=>{
    NRSkyScene.select(day);
    const more=document.querySelector('.nr-sky-more');
    if(more)more.open=true;
   },timed.kyiv_date);
   const eventLink=p.locator('[data-sky-event-at]:visible').first();
   await eventLink.waitFor();
   const eventAt=await eventLink.getAttribute('data-sky-event-at');
   await eventLink.click();
   const instant=new Date(eventAt).toISOString();
   assert.equal(await sky.getAttribute('data-time'),instant);
   assert(await p.locator('#nrSkyLiveHeading').evaluate(el=>document.activeElement===el));
   await p.evaluate(()=>fp434Go('today',false));
   assert.equal(await sun.getAttribute('data-at'),instant);
   await today.locator('[data-time-now]').click();
   assert.equal(await sun.getAttribute('data-at'),start.toISOString());
   const play=today.locator('[data-time-play]');
   assert.equal(await today.getByRole('button',{name:'Відтворити з 17:29 до кінця доби',exact:true}).count(),1);
   assert.equal(await play.innerText(),'▶ Відтворити');
   // Settle scrolling and actionability before starting the short remainder
   // of the day. A late click on Replay must never count as a pause.
   await play.scrollIntoViewIfNeeded();
   await play.click({trial:true});
   const firstFrame=await play.evaluate(el=>{
    el.click();
    return SRSkyTime.snapshot();
   });
   assert.equal(firstFrame.mode,'playing');
   assert.equal(await today.getByRole('button',{name:'Пауза',exact:true}).count(),1);
   assert.equal(firstFrame.at,+start,'play from Now starts at the current instant');
   await p.waitForFunction(at=>SRSkyTime.snapshot().at>at,+start);
   const moving=await sun.getAttribute('data-at');
   const pause=today.getByRole('button',{name:'Пауза',exact:true});
   await pause.click();
   const pauseState=await p.evaluate(()=>SRSkyTime.snapshot());
   assert.equal(pauseState.mode,'selected','Pause selects the displayed moment');
   assert(pauseState.at>+start&&pauseState.at<pauseState.end-1,'Paused before the automatic end');
   const paused=await sun.getAttribute('data-at');
   assert.equal(paused,new Date(pauseState.at).toISOString());
   await p.waitForTimeout(160);
   assert.equal(await sun.getAttribute('data-at'),paused);
   assert.match(await today.locator('[data-time-mode]').textContent(),/^Вибраний час/);
   assert.doesNotMatch(await today.locator('[data-time-alt]').textContent(),/Вибраний час/);
   assert.notEqual(moving,start.toISOString());
   const boundary=await play.evaluate(el=>{
    const s=SRSkyTime.snapshot();
    const startAt=at=>{
     SRSkyTime.selectMoment(new Date(at).toISOString());
     const label=el.getAttribute('aria-label');
     el.click();
     const first=SRSkyTime.snapshot().at;
     el.click();
     return {first,label};
    };
    const nearEnd=startAt(s.end-500);
    const replay=startAt(s.end-1);
    SRSkyTime.selectMoment(new Date(s.at).toISOString());
    return {nearEnd,replay,expectedNearEnd:s.end-500,dayStart:s.start};
   });
   assert.equal(boundary.nearEnd.label,'Відтворити з 23:59 до кінця доби');
   assert.equal(boundary.replay.label,'З початку');
   assert.equal(boundary.nearEnd.first,boundary.expectedNearEnd,'near midnight playback does not wrap');
   assert.equal(boundary.replay.first,boundary.dayStart,'replay at the end restarts that same day');
   await play.click();
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.waitForFunction(()=>document.querySelector('[data-sky-clock] [data-time-play]').disabled);
   assert.equal(await today.locator('.sr-time-controls').getAttribute('data-mode'),'selected');
   await input(today,500);
   assert.notEqual(await sun.getAttribute('data-at'),paused);
   await today.locator('[data-time-now]').click();
   const lengths=[];
   for(const date of ['2026-03-29','2026-10-25']){
    await p.clock.setFixedTime(new Date(date+'T10:00:00Z'));
    lengths.push(await p.evaluate(()=>{const s=SRSkyTime.snapshot();return (s.end-s.start)/3600000;}));
   }
   assert.deepEqual(lengths,[23,25]);
   const clockRange=today.locator('.sr-time-controls input');
   await input(today,141);
   const first=await clockRange.getAttribute('aria-valuetext');
   await input(today,181);
   const second=await clockRange.getAttribute('aria-valuetext');
   assert.equal(first.split(' · ')[0],second.split(' · ')[0],'local wall time repeats');
   assert.notEqual(first.split(' · ')[1],second.split(' · ')[1],'UTC offsets disambiguate the repeated hour');
   assert.deepEqual(errors,[]);
   results.push({entry,width,visible,reference,a,b,lengths,errors});
   await ctx.close();
  }
  const c=await browser.newContext({viewport:{width:320,height:694},locale:'uk-UA',timezoneId:'Europe/Kyiv',serviceWorkers:'block'});
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  await c.addInitScript(()=>{
   localStorage.setItem('gidx_onboard_done_v2','1');
   localStorage.setItem('srPrivacyNoticeDismissed','1');
  });
  const p=await c.newPage();
  await p.clock.setFixedTime(start);
  await p.goto(base+'/index.html?channel=play#panch',{waitUntil:'domcontentloaded'});
  // FP569k policy: with no saved place Sky shows Kyiv, labelled as the default place (not an empty card).
  await p.locator('[data-sky-live] [data-sky-example]').waitFor();
  assert.ok(await p.locator('[data-sky-live] .nr-sl-body').count()>=7);
  await p.evaluate(()=>fp434Go('today',false));
  const compactSun=p.locator('[data-sky-clock] [data-time-sun]');
  await compactSun.waitFor();
  await p.waitForFunction(()=>!!document.querySelector('#nrRoute-today .nr-o-hero .nr-dv-tone')&&!!document.querySelector('#nrRoute-today .nr-o-hero .nr-o-verdict'),null,{timeout:30000});
  // FP569d (owner decision 01.11): verdict and score open Today; the Sun clock follows the overview card.
  await p.evaluate(()=>document.fonts.ready);
  await p.waitForFunction(()=>['ready','error'].includes(window.__srConsumerLoadState),null,{timeout:30000});
  // Wait for the asynchronously mounted share action before measuring the fold.
  await p.locator('[data-sky-clock] [data-share-card] button').waitFor();
  const preview=p.locator('#nrRoute-today .sr-p0-sky-preview');
  await preview.locator('[data-p0-next-sky][data-at]').waitFor();
  const first=await preview.evaluate(el=>{
   const nav=document.getElementById('mobileNav').getBoundingClientRect().top,svg=el.querySelector('svg'),card=document.querySelector('#nrRoute-today [data-sky-clock]');
   return {verdict:document.querySelector('#nrRoute-today .nr-o-hero .nr-dv-tone')?.getBoundingClientRect().bottom<nav,score:document.querySelector('#nrRoute-today .nr-o-hero .nr-o-verdict')?.getBoundingClientRect().bottom<nav,
    sharedPath:svg.querySelector('path').getAttribute('d')===card.querySelector('path[data-time-orbit]').getAttribute('d'),
    plotBottom:svg.getBoundingClientRect().bottom,nav};
  });
  assert(first.verdict&&first.score,'verdict and score must fit on a 320×694 first viewport');
  assert(first.sharedPath,'first-screen and detailed solar curves must match');
  const clearance=Math.min(p.viewportSize().height,first.nav)-first.plotBottom;
  assert(clearance>=16,'solar plot must clear the bottom navigation by at least 16 CSS pixels: '+JSON.stringify(first));
  console.log('PASS compact solar plot: bottom '+first.plotBottom+', navigation '+first.nav+', clearance '+clearance+' CSS px');
  const localSun=p.locator('[data-sun-first-screen]');
  await localSun.waitFor();
  assert.match(await localSun.innerText(),/Сонце під горизонтом.*Київ · типове місце/);
  assert.equal(await p.locator('#headerSub').isVisible(),false);

  const next=preview.locator('[data-p0-next-sky]');
  const eventName=await next.innerText();
  await p.evaluate(async()=>{const image=new Image();image.src='./SkyRhythm horizon.webp';await image.decode();});
  const eventTime=await next.getAttribute('data-at');
  assert.equal(await next.locator('time').getAttribute('datetime'),eventTime);
  await next.click();
  await p.waitForFunction(at=>location.hash==='#panch'&&SRSkyTime.snapshot().at===Date.parse(at),eventTime);
  await p.evaluate(()=>fp434Go('today',false));
  // Check native history separately from the programmatic return above.
  await next.focus();
  await next.press('Enter');
  await p.waitForFunction(at=>location.hash==='#panch'&&document.querySelector('[data-sky-live]')?.dataset.time===at,eventTime);
  await p.goBack({waitUntil:'commit'});
  await p.waitForFunction(()=>location.hash==='#today'&&document.activeElement?.matches('[data-p0-next-sky]'));
  assert.equal(await next.innerText(),eventName);
  assert.equal(await next.getAttribute('data-at'),eventTime);
  const chosen=new Date(Date.parse(eventTime)-3600000).toISOString();
  await p.evaluate(at=>SRSkyTime.selectMoment(at),chosen);
  await p.waitForFunction(at=>document.querySelector('#nrRoute-today .sr-p0-sky-preview time')?.dateTime===at,chosen);
  await next.click();
  await p.waitForFunction(at=>location.hash==='#panch'&&SRSkyTime.snapshot().at===Date.parse(at),chosen);
  await p.evaluate(()=>fp434Go('today',false));
  await p.locator('[data-sky-clock] [data-time-open]').click({noWaitAfter:true});
  await p.locator('[data-sky-live] .nr-sl-body[data-body=Sun]').waitFor();
  assert.match(await p.locator('#nrSkyLiveHeading').textContent(),/Києвом/);
  // A touch on WebKit can focus the main landmark instead of the button.
  // Keep the same touch point through Play, Pause and the delayed focus check.
  await p.evaluate(()=>document.fonts.ready);
  const bar=p.locator('[data-sky-live] .sr-time-controls');
  await bar.evaluate(el=>{
   const range=el.querySelector('input');
   range.value='130';range.dispatchEvent(new Event('input',{bubbles:true}));
   el.scrollIntoView({block:'center',behavior:'instant'});
  });
  await p.waitForTimeout(700);
  const geometry=()=>bar.evaluate(el=>{
   const rect=selector=>{const {x,y,width,height}=el.querySelector(selector).getBoundingClientRect();return [x,y,width,height]};
   return [scrollY,...rect('[data-time-play]'),...rect('[data-time-now]'),...rect('input')];
  });
  const initial=await geometry(),x=initial[1]+25,y=initial[2]+initial[4]/2;
  await p.mouse.click(x,y);
  await p.waitForFunction(()=>SRSkyTime.snapshot().mode==='playing');
  assert.ok(await p.evaluate(()=>{
   const main=document.querySelector('main#mainContent');
   main.focus({preventScroll:true});
   return document.activeElement===main;
  }),'The WebKit landmark focus scenario was not exercised');
  await p.waitForTimeout(450);
  assert.deepEqual(await geometry(),initial,'Playback controls moved under a stationary pointer');
  await p.mouse.click(x,y);
  await p.waitForFunction(()=>SRSkyTime.snapshot().mode==='selected');
  const pausedAt=await p.evaluate(()=>SRSkyTime.snapshot().at);
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(()=>SRSkyTime.snapshot().at),pausedAt);
  assert.deepEqual(await geometry(),initial,'Pause changed the control layout');
  await c.close();
  // The sky heading is lazy. The old route handler focused the secondary
  // section at 120 ms and the browser followed it several screens down.
  const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    locale:'uk-UA',timezoneId:'Europe/Kyiv',serviceWorkers:'block'});
  try{
   await phone.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
   await phone.addInitScript(()=>{
    localStorage.setItem('gidx_onboard_done_v2','1');
    localStorage.setItem('srPrivacyNoticeDismissed','1');
   });
   const page=await phone.newPage();
   await page.clock.setFixedTime(start);
   let delayed=false;
   await page.route('**/sky_live_v1.js*',async r=>{
    await new Promise(resolve=>setTimeout(resolve,750));
    delayed=true;await r.continue();
   });
   await page.goto(base+'/index.html?channel=play#today',{waitUntil:'domcontentloaded'});
   await page.locator('[data-sky-clock] [data-time-open]').waitFor();
   await page.locator('#mnavPanch').tap();
   await page.waitForFunction(()=>document.activeElement?.id==='nrSkyLiveHeading');
   await page.waitForTimeout(400);
   assert.ok(delayed);
   assert.ok(await page.evaluate(()=>{
    const heading=document.querySelector('#nrSkyLiveHeading');
    const box=heading.getBoundingClientRect();
    return location.hash==='#panch'&&heading===document.activeElement&&box.top>=0&&
      box.bottom<=document.querySelector('#mobileNav').getBoundingClientRect().top;
   }),'First entry must keep the live sky heading visible above the bottom bar');
  }finally{await phone.close()}
  await require('./Verify polar map.cjs')(browser,base);
  assert.equal(results.length,3);
  console.log('PASS first viewport ×3, shared clock round trip ×3, Sun equality, seven bodies, WebGL identity and phase, playback/pause, reduced-motion scrubbing, Kyiv 23/25 h, explicit default');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
