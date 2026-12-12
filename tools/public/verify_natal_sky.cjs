'use strict';
// «Для тебе» guard. Fixture birth 1990-06-15 14:20 Europe/Kyiv: natal Moon (Lahiri, Moshier, checked independently
// with Swiss Ephemeris) = 320.70°, sign 10 Aquarius, nakshatra 24 (Purva Bhadrapada). With Saturn in Pisces this is
// Sade Sati phase 3, Jupiter in Leo is the 7th sign (favourable), Chandrashtama only when the Moon is in Virgo.
// Without a profile the card offers a local-only form; saving it shows the lines. The score never changes.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const mime=f=>f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'application/javascript':f.endsWith('.json')?'application/json':f.endsWith('.css')?'text/css':'application/octet-stream';
const srv=http.createServer((q,s)=>{const f=decodeURIComponent(q.url.split('?')[0]).slice(1)||'classic.html';const p=path.resolve(root,f);if(!p.startsWith(root+path.sep)){s.writeHead(403);return s.end()}fs.readFile(p,(e,b)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':mime(f)});s.end(b)})});
const sky=JSON.parse(fs.readFileSync(path.join(root,'consumer_cloud/sky.json'),'utf8'));
// The fixed clock must not precede the feed's generated_at, or the page (correctly) shows a clock-skew notice and re-renders.
const feedAt=Date.parse(JSON.parse(fs.readFileSync(path.join(root,'consumer_cloud/forecast.json'),'utf8')).generated_at||0)||0;
const NOW=new Date(Math.max(Date.parse(sky.daily[0].date+'T07:00:00Z'),feedAt+3600e3));
const lunar=require('../../lunar_core_v1.js');
const civil=require('../../civil_time_v1.js');
const today=civil.dayKey(+NOW,'Europe/Kyiv');
const signAt=body=>Math.floor(lunar.bodyLongitude(+NOW,body)/30);
const current={Moon:{sign:signAt('Moon'),nakshatra:lunar.at(+NOW).nakshatra-1},Saturn:{sign:signAt('Saturn')},Jupiter:{sign:signAt('Jupiter')}};
const NATAL_SIGN=10,NATAL_NAK=24,TARA=['Janma','Sampat','Vipat','Kshema','Pratyak','Sadhana','Naidhana','Mitra','Atimitra'];
const TARA_UK=['Джанма','Сампат','Віпат','Кшема','Пратьяк','Садхана','Найдхана','Мітра','Атімітра'];
const fixture={name:'',date:'1990-06-15',time:'14:20',utcOff:4,tz:'Europe/Kyiv',profile:'general'};
// Use a synthetic, constant lunar speed to cross mansion boundaries deterministically.
async function verifyDashaSensitivity(browser){
 const page=await browser.newPage();
 try{
  await page.addScriptTag({path:path.join(root,'natal_sky_v1.js')});
  const results=await page.evaluate(()=>{
   const day=86400000,hour=3600000,width=360/27,birth=Date.UTC(2000,0,1,12);
   let longitude,known=true;
   window.NRLocale={language:'en',locale:'en-GB'};
   window.SRSkyTime={place:()=>({zone:'UTC',city:'Test'})};
   window.NRStorage={get:()=>JSON.stringify({date:'2000-01-01',tz:'UTC',time:known?'12:00':''})};
   window.PersonalDayline={birthEvidence:({mode})=>({mode,candidates:[0],rashiCandidates:[],intervals:[{start:birth}]})};
   window.SkyRhythmLunar={moonLongitude:ms=>((longitude+0.5*(ms-birth)/hour)%360+360)%360};
   function text(lon,ageDays){
    longitude=lon;
    const date=new Date(birth+ageDays*day).toISOString().slice(0,10);
    const daily=[{date,grahas:{Moon:{nakshatra:0}}}];
    return NRNatalSky.lines(date,{daily}).items.find(item=>item.more==='dasha')?.text??null;
   }
   const texts=[text(width-0.1,185),text(2*width+0.1,4200),text(359.9,3200),text(30,90),text(width-0.1,1095)];
   known=false;
   return [...texts,text(30,90)];
  });
  // Each expected shift compares the same period end, for birth one hour earlier and later.
  // Forward crossing from Ketu to Venus: (0.1*7+0.4*20)/width*365.25 - 1/24 = 238.28 days.
  for(const [i,days] of [238,236,233,82].entries())assert.match(results[i],new RegExp('\\b'+days+' days\\b'),'birth-hour sensitivity case '+i);
  assert.match(results[4],/changes the active period/i);
  assert.equal(results[5],null,'an unknown birth time cannot yield a dasha');
 }finally{await page.close();}
}
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const b=await chromium.launch();let checks=0;
try{await verifyDashaSensitivity(b);for(const entry of ['classic.html','index.html'])for(const lang of ['uk','en']){
 const c=await b.newContext({locale:lang==='uk'?'uk-UA':'en-GB',serviceWorkers:'block',hasTouch:true,viewport:{width:390,height:844},timezoneId:'Europe/Kyiv'});await c.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
 await c.addInitScript(f=>{if(!sessionStorage.getItem('nofixture'))localStorage.setItem('personalData_0',JSON.stringify(f))},fixture);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.clock.setFixedTime(NOW);
 await p.goto('http://127.0.0.1:'+srv.address().port+'/'+entry+'?channel=play#today',{waitUntil:'load',timeout:120000});
 await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-day-you] .nr-dv-you li'),null,{timeout:60000});
 // Long-period details are collapsed by design. Open the real summary before checking their visible content.
 const periods=p.locator('#nrRoute-today [data-day-you] details:has(> ul.nr-you-items)');
 await periods.locator(':scope > summary').click();
 await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-day-you] details:has(> ul.nr-you-items)')?.open);
 const dates=await p.evaluate(()=>[...document.querySelector('#nrRoute-today [data-overview="today"] select').options].map(o=>o.value));
 assert(dates.includes(today)&&sky.daily.slice(0,10).some(row=>row.date===today),'test needs a visible current date in the ephemeris');
 if(process.argv.includes('--slow-render'))await p.evaluate(()=>{const raf=requestAnimationFrame,caf=cancelAnimationFrame,jobs=new Map();let seq=0;window.requestAnimationFrame=cb=>{const id=--seq,job={};jobs.set(id,job);job.timer=setTimeout(()=>{job.frame=raf(t=>{jobs.delete(id);cb(t)})},650);return id};window.cancelAnimationFrame=id=>{const job=jobs.get(id);if(!job)return caf(id);clearTimeout(job.timer);if(job.frame!==undefined)caf(job.frame);jobs.delete(id)}});
 for(const day of sky.daily.slice(0,10)){if(!dates.includes(day.date))continue;
  // Today's card is evaluated at the fixed clock. Other dates use the daily ephemeris
  // at Kyiv local noon, independently generated by the cloud source.
  const isToday=day.date===today;
  const g=isToday?current:day.grahas,grp=((g.Moon.nakshatra-NATAL_NAK)%27+27)%27%9+1;
  const mode=isToday?(lang==='uk'?'зараз (':'now ('):(lang==='uk'?'опівдні за місцевим часом (':'at local noon (');
  const expectedTara=(lang==='uk'?TARA_UK:TARA)[grp-1];
  await p.evaluate(ds=>{const sel=document.querySelector('#nrRoute-today [data-overview="today"] select');sel.value=ds;sel.dispatchEvent(new Event('change',{bubbles:true}));},day.date);
  // Consumer refresh and rAF can rebuild this card after 350 ms. Read one atomic snapshot
  // only when the selected day's expected Tara is present; incorrect/missing output still fails.
  let handle;
  try{handle=await p.waitForFunction(({ds,tara,mode})=>{
   const sel=document.querySelector('#nrRoute-today [data-overview="today"] select');
   const y=document.querySelector('#nrRoute-today [data-day-you] .nr-dv-you'),text=y?.innerText||'';
   if(sel?.value!==ds||!y?.querySelector('li')||!text.includes(tara)||!text.includes(mode))return false;
   return {text,signals:[...y.querySelectorAll('[data-signal]')].map(el=>({name:el.querySelector('.nr-you-signal-head strong').innerText,glyph:el.querySelector('.nr-you-glyph').innerText,tone:el.querySelector('.nr-you-tone').innerText,explanation:el.querySelector('.nr-you-signal-content > p')?.innerText||'', windows:[...el.querySelectorAll('.nr-you-windows > li')].map(row=>({name:row.querySelector('span')?.innerText,time:row.querySelector('.nr-you-time')?.innerText}))})),score:document.querySelector('#nrRoute-today .nr-o-score').textContent,ref:String(fp469ConsumerForDate({ds}).consumer.score)};
  },{ds:day.date,tara:expectedTara,mode},{timeout:10000,polling:50});}
  catch(e){throw Error(entry+' '+lang+' '+day.date+' natal readiness: '+await p.locator('#nrRoute-today [data-day-you]').textContent().catch(()=>'(card missing)')+'; '+e.message);}
  const r=await handle.jsonValue();await handle.dispose();
  assert.ok(r.signals.every(x=>x.name&&x.glyph&&/^[▲▼●]/.test(x.tone)&&(x.explanation.length>15||(x.windows.length>0&&x.windows.every(row=>row.name&&/\d{1,2}:\d{2}/.test(row.time))))),'each signal must visibly carry a glyph, name, status and explanation');
  assert.ok(r.text.includes(mode),day.date+' must label the time used for this calculation');
  assert.ok(r.text.includes(expectedTara),day.date+' Tara '+expectedTara+' in '+r.text);
  if(lang==='uk')assert.ok(!r.text.includes('('+TARA[grp-1]+')'),'duplicated Latin spelling in Ukrainian');
  const chandra=((g.Moon.sign-NATAL_SIGN)%12+12)%12===7;assert.equal(/Чандраштама|Chandrashtama/.test(r.text),chandra,day.date+' Chandrashtama');
  if(g.Saturn.sign===11)assert.match(r.text,lang==='uk'?/Саде Саті[\s\S]*Фаза 3 з 3/:/Sade Sati[\s\S]*Phase 3 of 3/);
  if(g.Jupiter.sign===4)assert.match(r.text,lang==='uk'?/Юпітер у 7-му.*сприятливо/:/Jupiter in the 7th sign.*favourable/);
  if(lang==='en')assert.equal(/[А-Яа-яІіЇїЄєҐґ]/.test(r.text),false,'Ukrainian in English: '+r.text);
  if(r.ref==='null')assert.equal(r.score.trim(),'—',day.date+': no score must show the explicit empty state');else assert.equal(r.score.replace(/[^\d+\-−]/g,'').replace('−','-').replace('+',''),r.ref.replace('+',''),'score changed');checks++;}
 // A daily fallback has the timestamp of its source. It cannot predict the next transition at the live moment.
 if(entry==='index.html'&&lang==='uk'){
  const fallback=await p.evaluate(({sky,ds})=>{
   const lunar=window.SkyRhythmLunar;
   try{
    window.SkyRhythmLunar={...lunar,bodyLongitude(){throw Error('time-specific positions unavailable');}};
    const r=NRNatalSky.lines(ds,sky);
    return {text:r.items?.find(item=>item.more==='tara')?.text,source:r.snapshot};
   }finally{window.SkyRhythmLunar=lunar;}
  },{sky,ds:sky.daily[0].date});
  assert(fallback.source.includes(sky.convention.daily_positions_local_time));
  assert(fallback.text.includes(fallback.source)&&!/зараз|за місцевим часом|до кінця доби|далі/.test(fallback.text),'The daily ephemeris fallback must not claim live or local-noon positions');
 }
 // no profile → local form → lines
 await p.evaluate(()=>{sessionStorage.setItem('nofixture','1');localStorage.removeItem('personalData_0')});await p.reload({waitUntil:'commit',timeout:120000});
 await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-natal-form]'),null,{timeout:60000});
 await p.evaluate(()=>document.querySelector('#nrRoute-today .nr-dv-you-form').open=true);
 const birthZone=p.locator('#nrRoute-today [data-natal-form] input[name=tz]');
 assert.equal(await birthZone.getAttribute('placeholder'),null,'examples must stay outside editable text');
 const zoneExample=p.locator('#nrRoute-today [data-zone-example]');
 assert.equal(await zoneExample.innerText(),lang==='uk'?'Приклад: Europe/Kyiv':'Example: Europe/Kyiv');
 const zoneHelp=p.locator('#nrRoute-today [data-zone-help]');
 assert.equal(await birthZone.getAttribute('aria-describedby'),[await zoneExample.getAttribute('id'),await zoneHelp.getAttribute('id')].join(' '));
 assert.equal(await birthZone.inputValue(),'','the device time zone must never stand in for the birthplace');
 await p.fill('#nrRoute-today [data-natal-form] input[name=date]','1990-09-30');
 const saveProfile=p.locator('#nrRoute-today [data-natal-form] button[type=submit]');
 assert.ok(await saveProfile.isDisabled(),'preview works without inventing a zone');
 assert.match(await p.locator('#nrRoute-today [data-date-moon]').innerText(),lang==='uk'?/Козоріг \/ Водолій/:/Capricorn \/ Aquarius/);
 assert.ok(await birthZone.evaluate(el=>el.validity.valueMissing),'date alone must not create a zoned profile');
 assert.equal(await p.locator('#nrRoute-today [data-day-you] [data-signal]').count(),0);
 await p.fill('#nrRoute-today [data-natal-form] input[name=date]','1990-06-15');await p.fill('#nrRoute-today [data-natal-form] input[name=time]','14:20');await p.fill('#nrRoute-today [data-natal-form] input[name=tz]','Europe/Kyiv');
 assert.equal(await zoneHelp.innerText(),(lang==='uk'?'Вибраний часовий пояс':'Selected time zone')+' · Europe/Kyiv');
 assert.ok(await zoneExample.isHidden());
 assert.equal(await birthZone.getAttribute('aria-describedby'),await zoneHelp.getAttribute('id'));
 assert.ok(await saveProfile.isEnabled());
 await birthZone.fill('Unknown/Zone');
 assert.ok(await saveProfile.isDisabled());
 assert.ok(await birthZone.evaluate(el=>el.validity.customError));
 assert.ok(await zoneExample.isVisible());
 await birthZone.fill('Europe/Kyiv');
 assert.ok(await saveProfile.isEnabled());
 // The evening review appears during a background clock tick while the birth form is in use.
 const todayInKyiv=civil.dayKey(+NOW,'Europe/Kyiv');
 await p.evaluate(ds=>{const s=document.querySelector('#nrRoute-today [data-overview="today"] select');s.value=ds;s.dispatchEvent(new Event('change',{bubbles:true}));},todayInKyiv);
 await p.clock.setFixedTime(new Date(todayInKyiv+'T16:30:00Z'));
 await p.evaluate(()=>NRDayVerdict.render());
 assert.equal(await p.locator('#nrRoute-today [data-day-match]').count(),1);
 assert.deepEqual(await p.locator('#nrRoute-today [data-natal-form]').evaluate(f=>[f.elements.date.value,f.elements.time.value,f.elements.tz.value,document.activeElement===f.elements.tz]),['1990-06-15','14:20','Europe/Kyiv',true],'background evening refresh must preserve the live draft and focus');
 await p.clock.setFixedTime(NOW);
 const saveBirth=p.locator('#nrRoute-today [data-natal-form] button[type=submit]');
 if(lang==='en')await saveBirth.tap();else await saveBirth.click();
 await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-day-you] .nr-dv-you li'),null,{timeout:10000});
 // The same shared birth evidence drives all surfaces. A saved IANA zone is authoritative
 // over legacy offset metadata; a manual profile retains its explicitly entered offset.
 const birthCases=await p.evaluate(day=>{
  const original=localStorage.getItem('personalData_0');
  // Synthetic fixture: the Moon crosses a sign and a lunar mansion on this civil day.
  const base={date:'2004-05-16',time:'18:00',tz:'Europe/Kyiv',utcOff:0};
  const doc={daily:[day]};
  const check=profile=>{
   localStorage.setItem('personalData_0',JSON.stringify(profile));
   const info=NRNatalSky.lines(day.date,doc),div=document.createElement('div');div.innerHTML=NRNatalSky.html(day.date,doc);
   return {info,tara:NRNatalSky.timelineTara([1,27]).status,warnings:div.querySelectorAll('.nr-dv-you-warn').length};
  };
  try{return [
   check(base),check({...base,time:''}),check({...base,tz:'manual',utcOff:3}),
   check({...base,tz:'manual',utcOff:null}),check({...base,date:'2026-03-29',time:'03:30'})
  ];}finally{localStorage.setItem('personalData_0',original);}
 },sky.daily[0]);
 const [known,unknown,manual,noOffset,gap]=birthCases;
 assert.deepEqual([known.info.sign,known.info.nak,known.tara,known.warnings],[0,0,'available',0]);
 assert.deepEqual(manual,known);
 assert.deepEqual([unknown.info.sign,unknown.info.nak,unknown.info.items.map(item=>item.more),unknown.tara,unknown.warnings],[null,null,['muhurta'],'ambiguous',2]);
 for(const v of [noOffset,gap])assert.deepEqual([v.info.invalid,v.tara,v.warnings],[true,'unavailable',1]);
 // The real Today renderer must keep the weather scene out of the closed details after profile changes.
 await p.evaluate(()=>window.NRConsumerOverview.update());
 await p.waitForFunction(()=>{
  const scene=document.querySelector('#nrRoute-today [data-space-scene=today]');
  return !!scene?.parentElement?.matches('[data-overview=today]')&&!scene.closest('details')&&
   scene.getClientRects().length>0&&getComputedStyle(scene).visibility==='visible';
 },null,{timeout:10000});
 const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('personalData_0')||'null'));assert.equal(saved?.date,'1990-06-15');assert.equal(saved?.utcOff,4); // Kyiv 15.06.1990 = UTC+4 (Moscow summer time until 01.07.1990)
 assert.equal(errs.length,0,errs.join('|'));await c.close();}}
finally{await b.close();srv.close()}
console.log('PASS for-you transits: '+checks+' date checks (2 entries × uk/en); Tara, Chandrashtama, Sade Sati, Jupiter; local form saves and shows');})().catch(e=>{console.error(e.message);process.exit(1)});
