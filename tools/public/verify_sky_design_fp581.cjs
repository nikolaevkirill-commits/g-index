'use strict';
// FP581: «Живе небо» backdrop follows the Sun at the displayed moment; the 3D dome in «Небо» shows the
// opened event, turns with buttons and keys, names only visible stars, and passes axe-core at 320 px / 200 %.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const playwright=require('playwright');

const root=path.resolve(__dirname,'../..');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json',
 '.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'};
const server=http.createServer((request,response)=>{
 const rel=decodeURIComponent(new URL(request.url,'http://local').pathname).slice(1)||'index.html';
 const full=path.resolve(root,rel);
 if(!full.startsWith(root+path.sep))return response.writeHead(403).end();
 fs.readFile(full,(error,body)=>error?response.writeHead(404).end():
  response.writeHead(200,{'content-type':mime[path.extname(full)]||'application/octet-stream'}).end(body));
});
const axePath=(()=>{try{return require.resolve('axe-core/axe.min.js');}catch(_){return null;}})();
async function open(browser,base,iso,{width=390,height=844,appearance='live'}={}){
 const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:process.env.SR_SKY_BROWSER!=='firefox',locale:'uk-UA',
  timezoneId:'Europe/Kyiv',serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'dark'});
 await context.addInitScript(appearance=>{
  localStorage.setItem('gidx_onboard_done_v2','1');localStorage.setItem('srPrivacyNoticeDismissed','1');
  localStorage.setItem('gindex_local_context_v1',JSON.stringify({cityId:'kyiv',lat:50.4501,lon:30.5234,zone:'Europe/Kyiv'}));
  localStorage.setItem('srAppearanceV1',appearance);
 },appearance);
 await context.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
 const p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.clock.setFixedTime(new Date(iso));
 await p.goto(base+'/'+(process.env.SR_SKY_ENTRY||'index.html')+'?channel=play#today',{waitUntil:'load'});
 await p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden]) button[data-at]').first().waitFor({timeout:25000});
 return {p,context,errors};
}
const live=p=>p.evaluate(()=>({phase:document.documentElement.dataset.srLivePhase,stars:+getComputedStyle(document.documentElement).getPropertyValue('--sr-live-stars'),
 background:getComputedStyle(document.body).backgroundImage,top:getComputedStyle(document.documentElement).getPropertyValue('--sr-live-top').trim(),layer:!!document.querySelector('.sr-live-stars:not([hidden])')}));
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await playwright[process.env.SR_SKY_BROWSER||'chromium'].launch(),base='http://127.0.0.1:'+server.address().port;
 try{
  const seen={};
  for(const [label,iso,phase] of [['day','2026-11-16T09:30:00Z','day'],['dusk','2026-11-16T14:40:00Z','civil'],['night','2026-11-16T19:30:00Z','night']]){
   const {p,context,errors}=await open(browser,base,iso);
   try{
    await p.waitForFunction(()=>Boolean(document.documentElement.dataset.srLivePhase));
    assert.equal(await p.evaluate(()=>Boolean(window.SRSkyDome)),false,'dome is deferred outside Sky');
    const v=await live(p);
    assert.equal(v.phase,phase,label);assert(v.layer,'star layer present');
    seen[label]=v;
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  assert.equal(seen.day.stars,0,'no stars by day');assert.equal(seen.night.stars,1,'full stars at night');
  assert.notEqual(seen.day.top,seen.night.top,'day and night colours differ');
  assert.notEqual(seen.day.background,seen.night.background,'the computed page background follows the palette');
  {
   const {p,context,errors}=await open(browser,base,'2026-11-16T19:30:00Z',{appearance:'glass'});
   try{
    await p.evaluate(()=>{location.hash='#more';});
    const settings=p.locator('#nrRoute-more.active [data-motion-settings]');
    await settings.getByText('Живе небо',{exact:true}).click();
    await p.waitForFunction(()=>document.documentElement.dataset.srLivePhase==='night');
    assert.equal(await p.evaluate(()=>localStorage.getItem('srAppearanceV1')),'live');
    if(process.env.SR_SKY_PROOF){
     await settings.scrollIntoViewIfNeeded();
     await p.screenshot({path:path.join(process.env.SR_SKY_PROOF,'Живе небо.png'),animations:'disabled'});
    }
    await settings.getByText('Рідке скло',{exact:true}).click();
    await p.waitForFunction(()=>!document.querySelector('.sr-live-stars:not([hidden])'));
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   // Scrubbing time in Sky repaints the backdrop: choose a night moment from day.
   const {p,context,errors}=await open(browser,base,'2026-11-16T09:30:00Z');
   try{
    await p.evaluate(()=>window.SRSkyTime.selectMoment('2026-11-16T19:30:00.000Z'));
    await p.waitForFunction(()=>document.documentElement.dataset.srLivePhase==='night');
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  {
   // Dome: the opened planet event is in front and named; buttons and keys turn the view.
   const {p,context,errors}=await open(browser,base,'2026-11-16T14:20:00Z');
   try{
    const event=p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden]) button[data-at]').first();
    const requestedTime=await event.getAttribute('data-at');
    await event.tap();
    const dome=p.locator('#nrRoute-panch.active [data-sky-dome] canvas');await dome.waitFor({timeout:20000});
    await p.waitForFunction(()=>document.querySelector('[data-sky-dome] canvas')?.dataset.objects);
    const objects=JSON.parse(await dome.getAttribute('data-objects')),w=await dome.evaluate(c=>c.clientWidth);
    const saturn=objects.find(o=>o.id==='Saturn');
    assert(saturn&&Math.abs(saturn.x-w/2)<4,'the event body is centred');
    // A pixel at the Saturn position is bright.
    const px=await dome.evaluate((c,{x,y})=>{const d=Math.min(2,devicePixelRatio||1),g=c.getContext('2d').getImageData(Math.round(x*d),Math.round(y*d),1,1).data;return g[0]+g[1]+g[2];},saturn);
    assert(px>300,'Saturn is drawn');
    assert.match(await p.locator('[data-dome-text]').innerText(),/Сатурн — [^,]+, [0-9]+°/);
    assert.equal(await dome.getAttribute('aria-describedby'),'sr-dome-text');
    assert.equal(await p.getByRole('button',{name:'Повернути праворуч',exact:true}).count(),1);
    const eventTime=await p.locator('#nrRoute-panch [data-sky-live]').getAttribute('data-time');
    assert.equal(eventTime,requestedTime);
    assert.equal(eventTime,await p.evaluate(()=>new Date(SRSkyTime.snapshot().at).toISOString()));
    const h0=+await dome.getAttribute('data-heading');
    await p.locator('[data-dome=right]').click();
    assert.equal(+await dome.getAttribute('data-heading'),(h0+45)%360);
    await dome.focus();await p.keyboard.press('ArrowLeft');
    assert.equal(+await dome.getAttribute('data-heading'),(h0+30)%360);
    await p.locator('[data-dome=event]').click();
    assert.equal(+await dome.getAttribute('data-heading'),h0);
    await dome.scrollIntoViewIfNeeded();
    const box=await dome.boundingBox();
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2-box.width/4,box.y+box.height/2,{steps:4});await p.mouse.up();
    assert.notEqual(+await dome.getAttribute('data-heading'),h0,'drag turns the view');
    // Midday: the same stars are above the horizon but are not named.
    await p.evaluate(()=>window.SRSkyTime.selectMoment('2026-11-16T09:30:00.000Z'));
    await p.waitForFunction(()=>document.documentElement.dataset.srLivePhase==='day');
    assert(!(await dome.getAttribute('data-objects')).includes('Vega'));
    assert.doesNotMatch(await p.locator('[data-dome-text]').innerText(),/Vega|Arcturus|Altair/,'no named stars in daylight');
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  for(const [width,scale] of [[320,2],[340,2],[375,2],[320,1],[340,1],[375,1]]){
   const {p,context,errors}=await open(browser,base,'2026-11-16T14:20:00Z',{width,height:741});
   try{
    if(scale===2)await p.evaluate(()=>document.documentElement.style.fontSize='32px');
    const event=p.locator('#nrRoute-today.active .sr-p0-sky-preview:not([hidden]) button[data-at]').first();
    const eventTime=await event.getAttribute('data-at');
    await event.tap();
    const dome=p.locator('#nrRoute-panch.active [data-sky-dome]');
    await dome.locator('canvas[data-objects]').waitFor({timeout:20000});
    assert.equal(await p.locator('[data-sky-live]').getAttribute('data-time'),eventTime);
    const layout=await dome.evaluate(el=>{
     const box=el.getBoundingClientRect();
     const buttons=Array.from(el.querySelectorAll('.sr-dome-controls button')).map(b=>b.getBoundingClientRect().toJSON());
     const textSize=parseFloat(getComputedStyle(el.querySelector('[data-dome-text]')).fontSize);
     const rootSize=parseFloat(getComputedStyle(document.documentElement).fontSize);
     return {width:box.width,viewport:innerWidth,textSize,rootSize,buttons,overflow:Array.from(el.querySelectorAll('button, p, small')).filter(node=>node.scrollWidth>node.clientWidth+1).map(node=>node.textContent)};
    });
    assert(layout.width<=layout.viewport && layout.buttons.length>=3);
    assert.deepEqual(layout.overflow,[]);
    assert(layout.textSize>=layout.rootSize*.8,'dome description '+layout.textSize+'px / root '+layout.rootSize+'px');
    for(const button of layout.buttons)assert(button.height>=44&&button.width>=44&&button.x>=0&&button.right<=layout.viewport);
    assert.equal(new Set(layout.buttons.slice(0,3).map(b=>b.top)).size,1,'three controls in one row');
    assert.deepEqual(errors,[]);
    if(axePath && width===320&&scale===2){
     await p.addScriptTag({path:axePath});
     const violations=await dome.evaluate(async el=>(await axe.run(el,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>v.id));
     assert.deepEqual(violations,[],'axe on the dome');
     console.log('PASS axe dome 320 px / 200%');
    }
    if(process.env.SR_SKY_PROOF&&width===340&&scale===1)
     await dome.screenshot({path:path.join(process.env.SR_SKY_PROOF,'Купол 340.png'),animations:'disabled'});
    if(process.env.SR_SKY_PROOF&&width===320&&scale===2)
     await dome.screenshot({path:path.join(process.env.SR_SKY_PROOF,'Купол 320 збільшений текст.png'),animations:'disabled'});
    console.log('PASS '+width+' px / '+(scale*100)+'% text');
   }finally{await context.close();}
  }
  console.log('PASS fp581: backdrop day/dusk/night and time change; event time, heading, pixels, button, keyboard and drag; narrow layouts');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
