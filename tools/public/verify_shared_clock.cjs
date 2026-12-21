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
   const reference=await sun.evaluate(el=>{
    const orbit=el.closest('.sr-orbit-box').querySelector('svg');
    const state=SRSkyTime.snapshot(),alt=+el.dataset.alt;
    const expected=new DOMPoint(18+354*(state.at-state.start)/(state.end-state.start),51-.48*alt).matrixTransform(orbit.getScreenCTM());
    const actual=new DOMPoint(0,0).matrixTransform(el.getScreenCTM());
    return {at:el.dataset.at,alt,transform:el.ownerSVGElement.style.transform,error:Math.hypot(actual.x-expected.x,actual.y-expected.y)};
   });
   assert(reference.transform && reference.error<.5,'Solar marker stays on the static orbit');
   const clock=host=>!!host.querySelector('.sr-time-controls time') && Array.from(host.querySelectorAll('.sr-time-controls time')).every(el=>
    el.firstChild?.nodeType===Node.TEXT_NODE && el.innerText===SRSkyTime.timeText(SRSkyTime.snapshot().at,SRSkyTime.snapshot().zone));
   assert(await today.evaluate(clock),'Current time is readable text');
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
   assert(await sky.evaluate(el=>{
    const axis=el.querySelector('.nr-sl-sun-height'),symbol=el.querySelector('[data-sun-symbol]');
    const alt=NRSkyLive.snapshot().hz.Sun.altitude;
    const expected=new DOMPoint(45,48-alt*.39).matrixTransform(axis.getScreenCTM());
    const center=new DOMPoint(45,0).matrixTransform(symbol.getScreenCTM());
    return axis.getBoundingClientRect().width>0&&Math.hypot(center.x-expected.x,center.y-expected.y)<.5;
   }),'Sun marker is at the computed altitude');
   const stamp=()=>sky.evaluate(el=>{
    const s=NRSkyLive.snapshot(), c=el.querySelector('canvas'), g=[...el.querySelectorAll('.nr-sl-body')];
    const sun=el.querySelector('.nr-sl-suncard'),map=el.querySelector('.nr-sl-sky'),guide=el.querySelector('.nr-sl-summary');
    const symbol=sun.querySelector('.nr-sl-sun-dot');
    // Map the actual circle into the stationary horizon, not its moving overlay.
    const axis=sun.querySelector('.nr-sl-sun-height');
    const local=axis.getScreenCTM().inverse().multiply(symbol.getScreenCTM());
    const point=new DOMPoint(symbol.cx.baseVal.value,symbol.cy.baseVal.value).matrixTransform(local);
    return {sunX:point.x,sunY:point.y,at:s.time.toISOString(),phase:s.phaseAngle,limb:s.limb,canvasPhase:+c.dataset.phaseAngle,canvasLimb:+c.dataset.limb,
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
    assert.ok(Math.abs(r.sunX-45)<.01 && Math.abs(r.sunY-(48-.39*r.sunAlt))<.01,
     'The rendered Sun stays at the computed altitude in SVG coordinates');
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
   const playback=await play.evaluate(button=>new Promise((resolve,reject)=>{
    const deadline=setTimeout(()=>{
     window.removeEventListener('sr:sky-time',sample);
     const s=SRSkyTime.snapshot();
     reject(Error('Playback stalled '+JSON.stringify({page:location.pathname,width:innerWidth,first,at:s.at,mode:s.mode,allowed:s.allowed,disabled:button.disabled,visible:document.visibilityState,connected:button.isConnected})));
    },8000);
    let first=null;
    function sample(event){
     if(event.detail.mode!=='playing')return;
     if(first===null){first=event.detail.at;return;}
     if(event.detail.at<=first)return;
     window.removeEventListener('sr:sky-time',sample);
     const stamp=button.closest('.sr-time-controls').querySelector('time');
     const expected=SRSkyTime.timeText(event.detail.at,event.detail.zone);
     const plain=stamp.firstChild?.nodeType===Node.TEXT_NODE;
     const readable=stamp.textContent===expected&&plain&&stamp.innerText===expected;
     clearTimeout(deadline);button.click();
     if(!readable||stamp.firstChild?.nodeType!==Node.TEXT_NODE||stamp.innerText!==expected){
      reject(Error('Clock reading changed during playback or pause'));return;
     }
     resolve({first,moving:event.detail.at,mode:window.SRSkyTime.snapshot().mode});
    }
    window.addEventListener('sr:sky-time',sample);button.click();
   }));
   assert.equal(playback.first,+start,'Play starts at the instant shown in Now mode');
   assert.equal(playback.mode,'selected');
   assert.equal(await today.locator('[data-time-open]').getAttribute('data-at'),null,
    'After pausing from Now the Sky link must not override the selected time with the next event');
   const moving=new Date(playback.moving).toISOString();
   const paused=await sun.getAttribute('data-at');
   await p.waitForTimeout(160);
   assert.equal(await sun.getAttribute('data-at'),paused);
   const selectedLabel=await today.locator('[data-time-mode]').textContent();
   const mode=selectedLabel.split(' · ')[0];
   assert.ok(mode.length>0);
   assert(!(await today.locator('[data-time-alt]').textContent()).includes(mode),'the picture must not duplicate the selected mode label');
   assert.notEqual(moving,start.toISOString());
   await today.locator('[data-time-open]').click({noWaitAfter:true});
   await p.waitForFunction(iso=>document.querySelector('#nrRoute-panch.active [data-sky-live]')?.dataset.time===iso,paused);
   assert.equal(await p.evaluate(()=>NRSkyLive.snapshot().time.toISOString()),paused);
   if(entry==='index.html'&&width===390){
    const details=sky.locator('details.nr-sl-positions');
    await details.evaluate(el=>{el.open=true;el.closest('[data-sky-live]').querySelector('.nr-sl-top').scrollIntoView({behavior:'instant',block:'start'});});
    await p.waitForFunction(()=>document.querySelector('.nr-sl-list').getBoundingClientRect().top>=innerHeight);
    const skyPlay=sky.locator('[data-time-play]');
    await skyPlay.evaluate(btn=>btn.click());
    await p.waitForFunction(at=>SRSkyTime.snapshot().at>Date.parse(at),paused);
    await skyPlay.evaluate(btn=>btn.click());
    const exact=await details.evaluate(el=>{
     const c=NRSkyLive.snapshot(),num=new Intl.NumberFormat(NRLocale.locale,{maximumFractionDigits:2});
     return [...el.querySelectorAll('.nr-sl-list li')].filter(row=>{
      const h=c.hz[row.dataset.body];
      return row.textContent.includes(num.format(h.altitude)+'°')&&row.textContent.includes(num.format(h.azimuth)+'°');
     }).length;
    });
    assert.equal(exact,7,'All accessible rows must match the paused sky before scrolling');
    await details.evaluate(el=>{el.open=false;});
    await p.evaluate(at=>SRSkyTime.selectMoment(at),paused);
   }
   await p.evaluate(()=>fp434Go('today',false));
   assert.equal(await sun.getAttribute('data-at'),paused);
   // A transient ephemeris failure must not hide the marker for the rest of playback.
   // Isolate recovery from the time already consumed by the preceding playback.
   await input(today,0);
   assert.equal(await play.isEnabled(),true);
   await play.focus();
   const recovered=await play.evaluate(button=>new Promise((resolve,reject)=>{
    const original=Astronomy.Equator, marker=document.querySelector('[data-time-sun]');
    let n=0,injected=false,hidden=false;
    const cleanup=()=>{
     clearTimeout(timer);Astronomy.Equator=original;
     window.removeEventListener('sr:sky-time',tick);
     if(SRSkyTime.snapshot().mode==='playing')button.click();
    };
    function tick({detail}){
     if(detail.mode!=='playing')return;
     if(++n===2){
      // Other views may still compute the previous instant. Inject only
      // into the next selected clock sample, not a background calculation.
      Astronomy.Equator=function(...args){
       const current=SRSkyTime.snapshot().at;
       if(args[0]==='Sun'&&current!==detail.at&&+args[1]===current){
        Astronomy.Equator=original;injected=true;throw Error('single missing sample');
       }
       return original.apply(this,args);
      };
      const {lat,lon,elevation}=detail.loc;
      Astronomy.Equator('Sun',new Date(detail.at),new Astronomy.Observer(lat,lon,elevation||0),true,true);
      if(injected){cleanup();reject(Error('The previous sample consumed the injected failure'));return;}
     }
     if(n===3)hidden=injected&&marker.style.visibility==='hidden';
     if(n===4){
      const visible=marker.style.visibility!=='hidden';
      cleanup();resolve({injected,hidden,visible});
     }
    }
    const timer=setTimeout(()=>{cleanup();reject(Error('no recovery tick '+location.pathname+' '+innerWidth+' ticks='+n+' disabled='+button.disabled+' visible='+document.visibilityState+' connected='+button.isConnected+' state='+SRSkyTime.snapshot().mode));},8000);
    window.addEventListener('sr:sky-time',tick);button.click();
   }));
   assert.deepEqual(recovered,{injected:true,hidden:true,visible:true},'Sun recovers on the next successful sample before pause');
   await play.click();
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.waitForFunction(()=>document.querySelector('[data-sky-clock] [data-time-play]').disabled);
   assert.equal(await today.locator('.sr-time-controls').getAttribute('data-mode'),'selected');
   await input(today,500);
   assert.notEqual(await sun.getAttribute('data-at'),paused);
   await today.locator('[data-time-now]').click();
   await p.emulateMedia({reducedMotion:'no-preference'});
   await p.waitForFunction(()=>!document.querySelector('[data-sky-clock] [data-time-play]').disabled);
   await input(today,1000);
   assert(await today.locator('.sr-time-controls time').evaluate(el=>{
    const state=SRSkyTime.snapshot(),reading=SRSkyTime.timeText(state.at,state.zone);
    return el.textContent===reading&&el.dateTime===new Date(state.at).toISOString()&&
      el.firstChild?.nodeType===Node.TEXT_NODE&&el.innerText===reading;
   }),'Last clock frame matches the selected instant');
   const endAt=await sun.getAttribute('data-at');
   assert(await play.isDisabled(),'playback stops at the end of the local day');
   await play.evaluate(button=>button.click());
   assert.equal(await sun.getAttribute('data-at'),endAt);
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
   if(entry==='index.html'&&width===390){
    // Exercise the real worker at every hour, including moonrise and daylight Moon.
    await p.evaluate(async()=>{
     const worker=new Worker(new URL('./preview-v4/app_today_v1.js',location.href));
     try{
      for(let hour=0;hour<24;hour++){
       const at=Date.UTC(2026,11,14,hour);
       await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('hero bitmap timeout '+hour)),8000);
        worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message+' at '+hour));};
        worker.onmessage=({data})=>{
         clearTimeout(timer);
         const image=data?.image;
         const ok=image?.width===320&&image?.height===200;
         image?.close();
         if(ok)resolve();else reject(Error('missing hero bitmap '+hour));
        };
        worker.postMessage({snap:{at,mode:'playing',loc:{lat:50.45,lon:30.52}},size:{width:320,height:200,dpr:1},level:0,t:hour*72});
       });
      }
     }finally{worker.terminate();}
     if(document.getElementById('__errOverlay')?.textContent)throw Error('in-page error during clock test');
    });
   }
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
  const eventTime=await next.getAttribute('data-at');
  assert.equal(await next.locator('time').getAttribute('datetime'),eventTime);
  await next.click();
  await p.waitForFunction(at=>location.hash==='#panch'&&SRSkyTime.snapshot().at===Date.parse(at),eventTime);
  await p.evaluate(()=>fp434Go('today',false));
  const chosen=new Date(Date.parse(eventTime)-3600000).toISOString();
  await p.evaluate(at=>SRSkyTime.selectMoment(at),chosen);
  await p.waitForFunction(at=>document.querySelector('#nrRoute-today .sr-p0-sky-preview time')?.dateTime===at,chosen);
  await next.click();
  await p.waitForFunction(at=>location.hash==='#panch'&&SRSkyTime.snapshot().at===Date.parse(at),chosen);
  await p.evaluate(()=>fp434Go('today',false));
  await p.locator('[data-sky-clock] [data-time-open]').click({noWaitAfter:true});
  const horizon=p.locator('[data-sky-live] .nr-sl-positions');
  assert.equal(await horizon.evaluate(el=>el.open),false);
  await horizon.locator('summary').click();
  await p.locator('[data-sky-live] .nr-sl-body[data-body=Sun]').waitFor();
  assert.match(await p.locator('#nrSkyLiveHeading').textContent(),/Києвом/);
  await c.close();
  await require('./Verify polar map.cjs')(browser,base);
  assert.equal(results.length,3);
  console.log('PASS first viewport ×3, shared clock round trip ×3, Sun equality, seven bodies, WebGL identity and phase, playback/pause, reduced-motion scrubbing, Kyiv 23/25 h, explicit default');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
