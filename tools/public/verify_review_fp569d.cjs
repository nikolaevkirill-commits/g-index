'use strict';
// FP569d review guard (index.html): (1) verdict and score open Today on 320×694 and 390×844, the Sun clock follows
// the overview card and names sunrise, noon and sunset with the times Astronomy gives; (2) a 27-day outlook day never
// gets the short-term storm marker or wording, while a 3-day forecast day with Kp ≥ 5 keeps it; (3) next Drik event
// countdown and per-day .ics export.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
// Verified Kyiv rows from research_observances_v1.js, Git blob 9df69e0670fa958aaa2532766a7838983fdf824b.
// SUMMARY is the Ukrainian category name; DESCRIPTION retains the distinct original Drik event label.
const drikExports=[
 {day:'2026-12-04',category:'ekadashi',summary:'Екадаші',sourceLabel:'Utpanna Ekadashi'},
 {day:'2026-12-06',category:'pradosh',summary:'Прадош',sourceLabel:'Ravi Pradosh Vrat'},
 {day:'2026-12-07',category:'masik_shivaratri',summary:'Масік Шіваратрі',sourceLabel:'Masik Shivaratri'},
 {day:'2026-12-08',category:'amavasya',summary:'Амавасья',sourceLabel:'Margashirsha Amavasya'}
];
function verifyDownloadedEvent(calendar,expected){
 const lines=calendar.split('\r\n');
 assert(lines.every(line=>Buffer.byteLength(line,'utf8')<=75),'downloaded ICS line exceeds 75 octets');
 const unfolded=calendar.replace(/\r\n[ \t]/g,'').split('\r\n');
 assert.equal(unfolded[0],'BEGIN:VCALENDAR');
 assert.deepEqual(unfolded.slice(-2),['END:VCALENDAR','']);
 const starts=unfolded.flatMap((line,i)=>line==='BEGIN:VEVENT'?[i]:[]);
 const ends=unfolded.flatMap((line,i)=>line==='END:VEVENT'?[i]:[]);
 assert.equal(starts.length,1,'the fixture date has one verified event');
 assert.equal(ends.length,1,'the exported event must have one end');
 assert(ends[0]>starts[0],'invalid VEVENT boundaries');
 const fields=unfolded.slice(starts[0]+1,ends[0]);
 function field(key){
  const matches=fields.filter(line=>line.startsWith(key+':'));
  assert.equal(matches.length,1,'expected one '+key+' in VEVENT');
  return matches[0].slice(key.length+1);
 }
 const tomorrow=new Date(expected.day+'T12:00:00Z');
 tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
 assert.equal(field('DTSTART;VALUE=DATE'),expected.day.replace(/-/g,''),'downloaded DTSTART disagrees with verified Drik date');
 assert.equal(field('DTEND;VALUE=DATE'),tomorrow.toISOString().slice(0,10).replace(/-/g,''),'wrong exclusive DTEND');
 assert.equal(field('SUMMARY'),expected.summary,'downloaded SUMMARY disagrees with verified Drik category');
 assert.equal(field('DESCRIPTION').split('\\n')[0],expected.sourceLabel,'downloaded DESCRIPTION disagrees with original Drik label');
 assert.equal(field('UID'),'skyrhythm-'+expected.day+'-'+expected.category+'@neborhythm.local','wrong event UID');
}
const mime=f=>f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'application/javascript':f.endsWith('.json')?'application/json':f.endsWith('.css')?'text/css':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.webp')?'image/webp':f.endsWith('.woff2')?'font/woff2':'application/octet-stream';
const srv=http.createServer((q,s)=>{const f=decodeURIComponent(q.url.split('?')[0]).slice(1)||'index.html';const p=path.resolve(root,f);if(!p.startsWith(root+path.sep)){s.writeHead(403);return s.end()}fs.readFile(p,(e,b)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':mime(f)});s.end(b)})});
const feed=JSON.parse(fs.readFileSync(path.join(root,'consumer_cloud/forecast.json'),'utf8'));const now=new Date(Date.parse(feed.generated_at)+3600e3);
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const b=await chromium.launch();let n=0;
try{for(const [w,h] of [[320,694],[390,844]]){
 const c=await b.newContext({locale:'uk-UA',serviceWorkers:'block',viewport:{width:w,height:h},timezoneId:'Europe/Kyiv',reducedMotion:'reduce'});
 await c.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await c.addInitScript(()=>localStorage.setItem('gidx_onboard_done_v2','1'));
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.clock.setFixedTime(now);
 await p.goto('http://127.0.0.1:'+srv.address().port+'/index.html?channel=play#today',{waitUntil:'load',timeout:120000});
 await p.evaluate(async()=>{await fp469LoadConsumerForecast();});
 await p.locator('[data-sky-clock] .sr-time-label').first().waitFor({timeout:30000});
 // The day verdict mounts into the overview card asynchronously; measure once it is there.
 await p.waitForFunction(()=>!!document.querySelector('#nrRoute-today .nr-o-hero .nr-dv-tone')&&!!document.querySelector('#nrRoute-today .nr-o-hero .nr-o-verdict'),null,{timeout:30000});
 const r=await p.evaluate(()=>{const nav=document.getElementById('mobileNav').getBoundingClientRect().top,card=document.querySelector('[data-sky-clock]');
  const loc={lat:50.454,lon:30.524},obs=new Astronomy.Observer(loc.lat,loc.lon,0),s=SRSkyTime.snapshot(),fmt=d=>SRSkyTime.timeText(+d,s.zone);
  const rise=Astronomy.SearchRiseSet('Sun',obs,+1,new Date(s.start),1).date,set=Astronomy.SearchRiseSet('Sun',obs,-1,new Date(s.start),1).date,noon=Astronomy.SearchHourAngle('Sun',obs,0,new Date(s.start)).time.date;
  return {verdict:document.querySelector('#nrRoute-today .nr-o-hero .nr-dv-tone').getBoundingClientRect().bottom<=nav,score:document.querySelector('#nrRoute-today .nr-o-hero .nr-o-verdict').getBoundingClientRect().bottom<=nav,
   afterHero:card.previousElementSibling?.matches('.nr-o-hero,.sr-expert-caution'),
   afterActiveWeather:card.previousElementSibling?.matches('[data-space-scene=today]:is([data-tone=watch],[data-tone=storm])')&&
    card.previousElementSibling.previousElementSibling?.matches('.nr-o-hero,.sr-expert-caution'),labels:[...card.querySelectorAll('.sr-time-label')].map(e=>e.textContent),expect:[fmt(rise),fmt(set),fmt(noon)]}});
 assert(r.verdict&&r.score,'verdict and score on the first viewport '+w);assert(r.afterHero||r.afterActiveWeather,'Sun clock follows the overview or the prioritized active space-weather card');n+=2;
 assert.equal(r.labels.length,3);r.expect.forEach((t,i)=>assert(r.labels[i].endsWith(t),r.labels[i]+' vs '+t));n+=4;
 // (3) Next verified Drik event with a day countdown; per-day .ics export of verified events (RFC 5545 line ≤ 75 octets).
 await p.locator('[data-week-strip] [data-week-next]').waitFor({state:'attached'});
 const nx=await p.evaluate(()=>{const today=NRCivilTime.dayKey(Date.now(),'Europe/Kyiv');let exp=null;
  for(let i=1;i<=45&&!exp;i++){const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);const ds=d.toISOString().slice(0,10);if(SRCalendarAuthority.resolve(ds,'Europe/Kyiv').events?.length)exp=ds}
  return {shown:document.querySelector('[data-week-next]')?.dataset.weekNext||'',exp:exp||''}});
 assert.equal(nx.shown,nx.exp,'next event = first verified Drik date after today');n++;
 if(w===390){await p.evaluate(()=>fp434Go('forecast',false));await p.locator('[data-week-events]').waitFor();
  async function verifyExportWeek(fixedDate,expectedDates){
   if(fixedDate){
    await p.clock.setFixedTime(new Date(fixedDate+'T12:00:00Z'));
    await p.evaluate(()=>SRWeekAhead.render());
   }
   const week=await p.evaluate(()=>{
    const first=NRCivilTime.dayKey(Date.now(),'Europe/Kyiv');
    const sourceDates=[],verified=[];
    for(let offset=0;offset<7;offset++){
     const date=new Date(first+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+offset);
     const day=date.toISOString().slice(0,10),record=SRCalendarAuthority.resolve(day,'Europe/Kyiv');
     if(record.status==='source_verified'){verified.push(day);if(record.events.length)sourceDates.push(day);}
    }
    const buttons=[...document.querySelectorAll('[data-week-ics]')].map(b=>b.dataset.weekIcs);
    return {first,sourceDates,verified,buttons};
   });
   if(fixedDate){
    assert.equal(week.first,fixedDate);
    assert.equal(week.verified.length,7,'all seven fixture dates have verified Drik coverage');
    assert.deepEqual(week.sourceDates,expectedDates,'fixed Drik export dates');
   }
   assert.deepEqual(week.buttons,week.sourceDates,'ICS buttons must match all and only verified event dates');
   for(const day of week.buttons){
    const text=await p.evaluate(ds=>SRWeekAhead.icsFor(ds),day);
    assert.equal(typeof text,'string','verified export must produce ICS');
    assert.equal(/DTSTART;VALUE=DATE:(\d{8})/.exec(text)?.[1],day.replace(/-/g,''));
    assert(text.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75));n+=2;
   }
   n++;
  }
  await verifyExportWeek();
  await verifyExportWeek('2026-12-13',[]);
  await verifyExportWeek('2026-12-04',drikExports.map(event=>event.day));
  await p.evaluate(()=>{
   Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
   Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('test rejection','NotAllowedError')},configurable:true});
  });
  for(const expected of drikExports){
   const item=p.locator('[data-week-ics="'+expected.day+'"]');
   const [fallback]=await Promise.all([p.waitForEvent('download',{timeout:10000}),item.click()]);
   assert.equal(fallback.suggestedFilename(),'SkyRhythm-'+expected.day+'.ics');
   const calendar=await fs.promises.readFile(await fallback.path(),'utf8');
   assert.equal(calendar,await p.evaluate(ds=>SRWeekAhead.icsFor(ds),expected.day),'the downloaded bytes must match the verified day');
   verifyDownloadedEvent(calendar,expected);
   assert((await item.locator('..').locator('[data-week-ics-status]').textContent()).trim());n++;
  }
  const button=p.locator('[data-week-ics]').first();
  let downloads=0;p.on('download',()=>downloads++);
  await p.evaluate(()=>Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('test cancellation','AbortError')},configurable:true}));
  await button.click();
  await p.waitForFunction(()=>!document.querySelector('[data-week-ics]').disabled);
  assert.equal(downloads,0,'cancelling share must not download');
  await p.clock.setFixedTime(now);
  await p.evaluate(()=>SRWeekAhead.render());
  n+=3;}
 if(w===390){await p.evaluate(()=>fp434Go('panch',false));
  const disclosure=p.locator('.nr-sky-expand');
  if(!await disclosure.evaluate(e=>e.open))await disclosure.locator(':scope > summary').click();
  await p.locator('.nr-sky-day').first().waitFor();
  const d=await p.evaluate(()=>[...document.querySelectorAll('.nr-sky-day')].map(x=>{const r=fp469ConsumerForDate({ds:x.dataset.skyDay}),ch=r?.feed?.channels?.source_formula;return {ds:x.dataset.skyDay,cls:x.className,src:ch?.kp_source,kp:ch?.kp_daily_max??ch?.kp_input?.kp,state:(r?.consumer?.formula||r?.consumer)?.state}}));
  const outlookHigh=d.filter(x=>x.state==='fresh'&&x.src==='NOAA_27day_outlook'&&x.kp>=5),fcHigh=d.filter(x=>x.state==='fresh'&&x.src==='NOAA_3day_slots'&&x.kp>=5);
  for(const x of d.filter(x=>x.src==='NOAA_27day_outlook')){assert(!/\bis-g\d\b|\bis-active\b/.test(x.cls),'outlook day with storm/active class '+x.ds+' '+x.cls);n++;}
  for(const x of outlookHigh){assert(/is-outlook-g\d/.test(x.cls),x.ds+' '+x.cls);n++;
   await p.locator(`.nr-sky-day[data-sky-day="${x.ds}"]`).click();await p.waitForTimeout(200);
   const line=await p.locator('.nr-sky-date').textContent(),centre=await p.locator('.nr-sky-kp-src').getAttribute('data-kp-src');
   assert(!/бурі/.test(line)&&/орієнтир/.test(line),line);assert.equal(centre,'outlook');n+=2;}
  for(const x of fcHigh){assert(/\bis-g\d\b/.test(x.cls),x.ds+' '+x.cls);n++;}
  console.log('outlook Kp≥5 days: '+outlookHigh.length+', 3-day Kp≥5 days: '+fcHigh.length);}
 assert.deepEqual(errs,[]);n++;await c.close();}
 console.log('PASS FP569d review guard: '+n+' checks');}finally{await b.close();srv.close()}})().catch(e=>{console.error(e);process.exit(1)});
