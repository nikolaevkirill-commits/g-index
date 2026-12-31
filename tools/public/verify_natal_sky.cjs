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
// The current Kyiv day uses the live instant. Compare it independently with
// Swiss Ephemeris at the same fixed clock. Other days retain the noon oracle.
const todayKey=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit'}).format(NOW);
const currentGrahas=JSON.parse(require('node:child_process').execFileSync(process.env.PYTHON||'python',['-c',`
import json,sys,swisseph as swe
swe.set_sid_mode(swe.SIDM_LAHIRI)
jd=float(sys.argv[1])/86400000+2440587.5
out={}
for name,body in [('Moon',swe.MOON),('Jupiter',swe.JUPITER),('Saturn',swe.SATURN)]:
    pos,flags=swe.calc_ut(jd,body,swe.FLG_MOSEPH|swe.FLG_SIDEREAL|swe.FLG_SPEED)
    assert flags & swe.FLG_MOSEPH
    out[name]=dict(sign=int(pos[0]/30),nakshatra=int(pos[0]*27/360))
print(json.dumps(out))
`,String(+NOW)],{encoding:'utf8'}));
console.log('Natal reference',todayKey,NOW.toISOString(),'Moon nakshatra (zero based)',currentGrahas.Moon.nakshatra);
const NATAL_SIGN=10,NATAL_NAK=24,TARA=['Janma','Sampat','Vipat','Kshema','Pratyak','Sadhana','Naidhana','Mitra','Atimitra'];
const TARA_UK=['Джанма','Сампат','Віпат','Кшема','Пратьяк','Садхана','Найдхана','Мітра','Атімітра'];
const fixture={name:'',date:'1990-06-15',time:'14:20',utcOff:4,tz:'Europe/Kyiv',profile:'general'};
// Use a synthetic, constant lunar speed to cross mansion boundaries deterministically.
async function verifyDashaSensitivity(browser){
 const page=await browser.newPage();
 try{
  await page.addScriptTag({path:path.join(root,'civil_time_v1.js')});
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
try{await require('./verify local horoscope.cjs')(b,'http://127.0.0.1:'+srv.address().port,fixture,new Date('2026-12-13T10:00:00Z'));await verifyDashaSensitivity(b);for(const entry of ['classic.html','index.html'])for(const lang of ['uk','en']){
 const c=await b.newContext({locale:lang==='uk'?'uk-UA':'en-GB',serviceWorkers:'block',viewport:{width:390,height:844},timezoneId:'Europe/Kyiv'});await c.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
 await c.addInitScript(f=>{if(!sessionStorage.getItem('nofixture'))localStorage.setItem('personalData_0',JSON.stringify(f))},fixture);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.clock.setFixedTime(NOW);
 await p.goto('http://127.0.0.1:'+srv.address().port+'/'+entry+'?channel=play#today',{waitUntil:'load',timeout:120000});
 await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-day-you] .nr-dv-you li'),null,{timeout:60000});
 assert.equal(await p.locator('#nrRoute-today [data-personal-horoscope] h2').innerText(),lang==='uk'?'Персональний гороскоп':'Personal horoscope');
 await p.locator('#nrRoute-today [data-personal-horoscope] li[data-signal=dasha]').waitFor();
 const dates=await p.evaluate(()=>[...document.querySelector('#nrRoute-today [data-overview="today"] select').options].map(o=>o.value));
 if(process.argv.includes('--slow-render'))await p.evaluate(()=>{const raf=requestAnimationFrame,caf=cancelAnimationFrame,jobs=new Map();let seq=0;window.requestAnimationFrame=cb=>{const id=--seq,job={};jobs.set(id,job);job.timer=setTimeout(()=>{job.frame=raf(t=>{jobs.delete(id);cb(t)})},650);return id};window.cancelAnimationFrame=id=>{const job=jobs.get(id);if(!job)return caf(id);clearTimeout(job.timer);if(job.frame!==undefined)caf(job.frame);jobs.delete(id)}});
 for(const day of sky.daily.slice(0,10)){if(!dates.includes(day.date))continue;
  const g=day.date===todayKey?currentGrahas:day.grahas,grp=((g.Moon.nakshatra-NATAL_NAK)%27+27)%27%9+1;
  const expectedTara=(lang==='uk'?TARA_UK:TARA)[grp-1];
  // Consecutive dates can share Tara but have different lunar signs. The
  // selector changes before the card. day_verdict_v1 replaces the summary
  // after updating the personal card, even if the card HTML stays identical.
  const previous=await p.evaluateHandle(ds=>{
   const root=document.querySelector('#nrRoute-today [data-overview="today"]');
   const summary=root.querySelector('[data-day-why] > summary');
   if(!summary)throw Error('Missing initial day verdict');
   const sel=root.querySelector('select');sel.value=ds;sel.dispatchEvent(new Event('change',{bubbles:true}));
   return summary;
  },day.date);
  let handle;
  try{handle=await p.waitForFunction(({ds,tara,previous})=>{
   if(previous.isConnected||!document.querySelector('#nrRoute-today [data-overview="today"] [data-day-why] > summary'))return false;
   const sel=document.querySelector('#nrRoute-today [data-overview="today"] select');
   const y=document.querySelector('#nrRoute-today [data-day-you] .nr-dv-you'),text=y?.innerText||'';
   if(sel?.value!==ds||!y?.querySelector('li')||!text.includes(tara))return false;
   return {text,signals:[...y.querySelectorAll('[data-signal]')].map(el=>({name:el.querySelector('.nr-you-signal-head strong').innerText,glyph:el.querySelector('.nr-you-glyph').innerText,tone:el.querySelector('.nr-you-tone').innerText,explanation:el.querySelector('.nr-you-signal-content > p').innerText})),score:document.querySelector('#nrRoute-today .nr-o-score').textContent,ref:String(fp469ConsumerForDate({ds}).consumer.score)};
  },{ds:day.date,tara:expectedTara,previous},{timeout:10000,polling:50});}
  catch(e){throw Error(entry+' '+lang+' '+day.date+' natal readiness: '+await p.locator('#nrRoute-today [data-day-you]').textContent().catch(()=>'(card missing)')+'; '+e.message);}
  finally{await previous.dispose();}
  const r=await handle.jsonValue();await handle.dispose();
  assert.ok(r.signals.every(x=>x.name&&x.glyph&&/^[▲▼●]/.test(x.tone)&&x.explanation.length>15),'each signal must visibly carry a glyph, name, status and explanation');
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
 await p.evaluate(()=>{sessionStorage.setItem('nofixture','1');localStorage.removeItem('personalData_0')});await p.reload({waitUntil:'load'});
 await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-natal-form]'),null,{timeout:60000});
 await p.evaluate(()=>document.querySelector('#nrRoute-today .nr-dv-you-form').open=true);
 await p.fill('#nrRoute-today [data-natal-form] input[name=date]','1990-06-15');await p.fill('#nrRoute-today [data-natal-form] input[name=time]','14:20');await p.fill('#nrRoute-today [data-natal-form] input[name=tz]','Europe/Kyiv');
 await p.click('#nrRoute-today [data-natal-form] button[type=submit]');
 await p.waitForFunction(()=>document.querySelector('#nrRoute-today [data-day-you] .nr-dv-you li'),null,{timeout:10000});
 // The same shared birth evidence drives all surfaces. A saved IANA zone is authoritative
 // over legacy offset metadata; a manual profile retains its explicitly entered offset.
 const birthCases=await p.evaluate(day=>{
  const original=localStorage.getItem('personalData_0');
  const base={date:'1982-11-28',time:'06:40',tz:'Europe/Kyiv',utcOff:0};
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
 assert.deepEqual([unknown.info.sign,unknown.info.nak,unknown.info.items.length,unknown.tara,unknown.warnings],[null,null,0,'ambiguous',2]);
 for(const v of [noOffset,gap])assert.deepEqual([v.info.invalid,v.tara,v.warnings],[true,'unavailable',1]);
 // The real Today renderer must keep the weather scene out of the closed details after profile changes.
 const scene=p.locator('#nrRoute-today [data-space-scene=today]');
 await scene.waitFor({state:'attached',timeout:10000});
 await p.evaluate(()=>window.NRConsumerOverview.update());
 assert.ok(await scene.evaluate(el=>el.parentElement.matches('[data-overview=today]')&&!el.closest('details')),
  entry+' '+lang+': overview redraw moved the space weather scene into closed details');
 const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('personalData_0')||'null'));assert.equal(saved?.date,'1990-06-15');assert.equal(saved?.utcOff,4); // Kyiv 15.06.1990 = UTC+4 (Moscow summer time until 01.07.1990)
 if(entry==='index.html'&&lang==='uk'){
  await p.locator('#nrRoute-today a[href^="natal.html"]').first().click();
  assert.equal(new URL(p.url()).searchParams.get('channel'),'play');
  assert.equal(await p.locator('#city').inputValue(),'');
  assert.equal(await p.locator('#zone').inputValue(),'');
  await p.locator('#date').fill(fixture.date);
  await p.locator('#calculate').click();
  await p.locator('#result h2').waitFor();
  assert.equal(await p.locator('#result ol').count(),0,'date alone must not create houses');
  await p.locator('#time').fill(fixture.time);
  await p.locator('#city').selectOption('kyiv');
  await p.locator('#calculate').click();
  assert.equal(await p.locator('#result li').count(),12);
  assert.equal(await p.locator('#result dt').count(),10);
  const moonText=await p.locator('#result .row').filter({has:p.getByText('Місяць',{exact:true})}).innerText();
  assert(moonText.includes('Водолій')&&moonText.includes('Накшатра 25'));
  const chart=p.locator('#result article');
  assert.equal(await chart.locator('.pin').count(),10);
  const first=chart.locator('li button').first();
  await first.focus();await p.keyboard.press('Enter');
  assert.equal(await first.getAttribute('aria-pressed'),'true');
  assert.equal(await chart.locator('.chosen[data-sector="1"]').count(),1);
  assert.equal(await chart.locator('.row:visible').count(),await chart.locator('.pin[data-home="1"]').count());
  await chart.locator('.reset').click();
  assert.equal(await chart.locator('dt:visible').count(),10);
  await p.fill('#date','2026-03-29');
  assert.equal(await chart.count(),0,'editing must clear previous chart');
  await p.fill('#time','03:30');await p.click('#calculate');
  assert.equal(await chart.count(),0);assert(await p.locator('#status').innerText());
  await p.fill('#date','2026-10-25');await p.click('#calculate');
  assert.equal(await chart.count(),2);
  assert.deepEqual(await chart.locator('h2').allTextContents(),['2026-10-25 00:30 UTC','2026-10-25 01:30 UTC']);
  console.log('PASS chart entry, blank birthplace, date-only limits and ten calculated positions');
 }
 assert.equal(errs.length,0,errs.join('|'));await c.close();}}
finally{await b.close();srv.close()}
console.log('PASS for-you transits: '+checks+' date checks (2 entries × uk/en); Tara, Chandrashtama, Sade Sati, Jupiter; local form saves and shows');})().catch(e=>{console.error(e.message);process.exit(1)});
