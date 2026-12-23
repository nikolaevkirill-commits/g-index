/* One session clock for the civil-day Sun view and the local sky. No forecast inputs. */
(() => {
'use strict';
// Worker and synchronous fallback share the identical ephemeris function.
if(typeof window==='undefined'){
 importScripts('./astronomy-engine-2.1.19.min.js');
 // Without the helper, ordinary batches still work and the page refills directly.
 try{importScripts('./playback.js');}catch{}
 self.onmessage=({data:{generation,loc,batch,plan,cancel}})=>{
  if(plan||cancel)self.playbackQueue?.(plan,chunk=>self.postMessage({generation,values:chunk.map(at=>computeSkySample({at,loc}))}));
  if(!batch)return;
  // A long last-instant calculation must not hold the first sample.
  if(batch.length>1)self.postMessage({generation,values:[computeSkySample({at:batch.shift(),loc})]});
  self.postMessage({generation,values:batch.map(at=>computeSkySample({at,loc}))});
 };
 return;
}
const solarURL=document.currentScript?.src, solarFrames=new Map();
let solarWorker=null,solarGeneration=0,solarFailed=false,solarEngine;
function warmSolar(){
 if(solarWorker||solarFailed||!solarURL||!window.Worker)return;
 try{
  solarEngine={equator:Astronomy.Equator,horizon:Astronomy.Horizon,observer:Astronomy.Observer};
  solarWorker=new Worker(solarURL);
  solarWorker.onmessage=({data})=>{
   if(data.generation!==solarGeneration)return;
   for(const sample of data.values)if(Number.isFinite(sample?.sun?.alt))solarFrames.set(sample.at,sample);
  };
  solarWorker.onerror=()=>{solarFailed=true;solarWorker?.terminate();solarWorker=null;};
 }catch{solarFailed=true;}
}
function clearSolar(){solarGeneration++;solarFrames.clear();}
const KYIV={lat:50.454,lon:30.524,zone:'Europe/Kyiv',example:true};
// City centers from GeoNames. The selector runs entirely on the device.
const cities=[
 ['kyiv',['Київ','Kyiv','Kyiv','Kyiv'],50.454,30.524,'Europe/Kyiv'],
 ['barcelona',['Барселона','Barcelona','Barcelona','Barcelone'],41.38879,2.15899,'Europe/Madrid'],
 ['izium',['Ізюм','Izium','Izium','Izioum'],49.206971,37.276791,'Europe/Kyiv'],
 ['perpignan',['Перпіньян','Perpignan','Perpiñán','Perpignan'],42.69764,2.89541,'Europe/Paris'],
 ['ny',['Нью-Йорк','New York','Nueva York','New York'],40.7128,-74.006,'America/New_York'],
 ['delhi',['Делі','Delhi','Delhi','Delhi'],28.6139,77.209,'Asia/Kolkata'],
 ['tromso',['Тромсе','Tromsø','Tromsø','Tromsø'],69.6492,18.9553,'Europe/Oslo'],
['tokyo',['Токіо','Tokyo','Tokio','Tokyo'],35.6762,139.6503,'Asia/Tokyo'],
['sao-paulo',['Сан-Паулу','São Paulo','São Paulo','São Paulo'],-23.5505,-46.6333,'America/Sao_Paulo']
];
const narrowQuery=matchMedia('(max-width:600px)');
let narrowScreen=narrowQuery.matches;
narrowQuery.addEventListener('change',e=>{narrowScreen=e.matches;});
const DAY=86400000, PLAY_MS=16000, STEP_MS=72,LEAD=5;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const reducedData=matchMedia('(prefers-reduced-data: reduce)');
const html=document.documentElement;
const language=()=>['uk','en','es','fr'].indexOf(window.NRLocale?.language||'uk');
const copy={
 sun:['Сонце над горизонтом','Sun above the horizon','Sol sobre el horizonte','Soleil au-dessus de l’horizon'],
 below:['Сонце під горизонтом','Sun below the horizon','Sol bajo el horizonte','Soleil sous l’horizon'],
 title:['Шлях Сонця','Sun path','Trayectoria solar','Trajectoire solaire'],
 day:['Час доби','Time of day','Hora del día','Heure de la journée'],
 endOfDay:['Кінець доби. Оберіть раніший час.','End of day. Choose an earlier time.','Fin del día. Elige una hora anterior.','Fin de la journée. Choisissez une heure antérieure.'],
 play:['▶ Програти добу','▶ Play day','▶ Reproducir día','▶ Lire la journée'],
 pause:['Ⅱ Пауза','Ⅱ Pause','Ⅱ Pausa','Ⅱ Pause'],
 now:['Зараз','Now','Ahora','Maintenant'],
 selected:['Вибраний час','Selected time','Hora elegida','Heure choisie'],
 running:['Відтворення доби','Day playback','Reproducción del día','Lecture de la journée'],
 nowTick:['зараз','now','ahora','maintenant'],
 example:['Київ · типове місце','Kyiv · default location','Kyiv · lugar predeterminado','Kyiv · lieu par défaut'],
 open:['Небо →','Sky →','Cielo →','Ciel →'],
 nextSky:['Найближча подія на небі','Next event in the sky','Próximo evento en el cielo','Prochain événement dans le ciel'],
 evRise:['схід Сонця','sunrise','salida del Sol','lever du Soleil'],
 evSet:['захід Сонця','sunset','puesta del Sol','coucher du Soleil'],
 evNoon:['полудень','solar noon','mediodía solar','midi solaire'],
 evMoonRise:['схід Місяця','moonrise','salida de la Luna','lever de la Lune'],
 evMoonSet:['захід Місяця','moonset','puesta de la Luna','coucher de la Lune'],
 motion:['Для програвання ввімкніть анімації. Час можна обрати вручну.','Turn on motion for playback. You can still choose a time.','Activa las animaciones para reproducir. Puedes elegir la hora.','Activez les animations pour lire la journée. Vous pouvez choisir l’heure.'],
 chooseCity:['Обрати місто','Choose a city','Elegir una ciudad','Choisir une ville'],
 yourPlace:['Ваше місце','Your place','Tu ubicación','Votre lieu'],
 rise:['Схід','Sunrise','Amanecer','Lever'],
 set:['Захід','Sunset','Ocaso','Coucher'],
 noon:['Полудень','Noon','Mediodía','Midi'],
 lens:['Сонце й найближча подія','Sun and next event','Sol y próximo evento','Soleil et prochain événement'],
 upcoming:['Наступна подія','Next event','Próximo evento','Prochain événement'],
 sunriseEvent:['Схід Сонця','Sunrise','Salida del Sol','Lever du Soleil'],
 sunsetEvent:['Захід Сонця','Sunset','Puesta del Sol','Coucher du Soleil'],
 moonriseEvent:['Схід Місяця','Moonrise','Salida de la Luna','Lever de la Lune'],
 moonsetEvent:['Захід Місяця','Moonset','Puesta de la Luna','Coucher de la Lune'],
 tithiEvent:['Новий місячний день','New lunar day','Nuevo día lunar','Nouveau jour lunaire'],
 nakshatraEvent:['Накшатра Місяця','Moon’s nakshatra','Nakshatra lunar','Nakshatra lunaire'],
 unavailable:['Шлях Сонця недоступний','Sun path unavailable','Trayectoria solar no disponible','Trajectoire solaire indisponible']
};
const t=k=>copy[k][Math.max(0,language())];
let selected=null, playing=false, frame=0, rangeCache, exampleChosen=false;
let today, firstSun, chartKey, formatterKey, formatter, dateFormatter, offsetFormatter;

function place(example=false){
 const loc=window.NRLocalContext?.current?.();
 return window.NRLocalContext?.valid(loc,false)?loc:(example||exampleChosen?KYIV:null);
}
function localDay(at,zone){
 if(rangeCache?.zone===zone&&at>=rangeCache.start&&at<rangeCache.end)return rangeCache;
 const key=NRCivilTime.dayKey(at,zone);
 if(rangeCache?.date===key&&rangeCache.zone===zone)return rangeCache;
 const noon=Date.parse(key+'T12:00:00Z');
 // Find the first real instant of the date and the first of the next date.
 // Comparing civil dates also handles days with 23 or 25 hours.
 function boundary(next){
  let lo=noon-2*DAY,hi=noon+2*DAY;
  while(hi-lo>1){
   const mid=Math.floor((lo+hi)/2);
   const date=NRCivilTime.dayKey(mid,zone);
   if(next?date>key:date>=key)hi=mid;
   else lo=mid;
  }
  return hi;
 }
 rangeCache={date:key,zone,start:boundary(false),end:boundary(true)};
 return rangeCache;
}
function allowed(){
 return !document.hidden&&html.classList.contains('sr-sky-motion')&&!html.classList.contains('nr-design-motion-off')&&
  !reduced.matches&&!reducedData.matches&&!navigator.connection?.saveData;
}
function snapshot(){
 // FP569k: with no saved place every screen uses Kyiv, labelled «Київ · типове місце» (Today already did; Sky showed an empty sky).
 const loc=place(true), zone=loc.zone, at=selected??Date.now();
 return {...localDay(at,zone),at,loc,mode:playing?'playing':selected===null?'now':'selected',allowed:allowed()};
}
// The same instant appears in the slider, chart and first-screen preview.
let lastClockAt,lastClockLabel;
function timeText(at,zone){
 const locale=window.NRLocale?.locale||'uk-UA',key=locale+'|'+zone;
 if(formatterKey!==key){
  formatter=new Intl.DateTimeFormat(locale,{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  dateFormatter=new Intl.DateTimeFormat(locale,{timeZone:zone,day:'numeric',month:'short'});
  offsetFormatter=new Intl.DateTimeFormat(locale,{timeZone:zone,timeZoneName:'shortOffset'});
  formatterKey=key;lastClockAt=undefined;
 }
 if(typeof at!=='number')return formatter.format(at);
 if(at!==lastClockAt){lastClockLabel=formatter.format(at);lastClockAt=at;}
 return lastClockLabel;
}
function sun(at,loc){
 const obs=new Astronomy.Observer(loc.lat,loc.lon,loc.elevation||0);
 const time=new Date(at);
 const eq=Astronomy.Equator('Sun',time,obs,true,true);
 return Astronomy.Horizon(time,obs,eq.ra,eq.dec,'normal').altitude;
}
// Share the exact event instant between the time plot and the azimuth panorama.
const skySamples=new WeakMap();
function skySample(s){
 if(!skySamples.has(s))skySamples.set(s,computeSkySample(s));
 return skySamples.get(s);
}
function computeSkySample(s){
 const loc=s.loc,dt=new Date(s.at),obs=new Astronomy.Observer(loc.lat,loc.lon,loc.elevation||0);
 const position=body=>{
  const eq=Astronomy.Equator(body,dt,obs,true,true),h=Astronomy.Horizon(dt,obs,eq.ra,eq.dec,'normal');
  return {alt:h.altitude,az:h.azimuth};
 };
 const sample={at:s.at,sun:position('Sun'),moon:null};
 try{
  sample.moon=position('Moon');
  if(sample.moon.alt>0){
   sample.phase=Astronomy.MoonPhase(dt);
   // Project the Sun onto the lunar tangent plane in local SVG axes.
   const r=Math.PI/180,a=sample.sun.alt*r,b=sample.moon.alt*r,d=(sample.sun.az-sample.moon.az)*r;
   sample.limb=Math.atan2(Math.cos(a)*Math.sin(b)*Math.cos(d)-Math.sin(a)*Math.cos(b),Math.cos(a)*Math.sin(d))/r;
   sample.illum=Astronomy.Illumination('Moon',dt).phase_fraction;
  }
 }catch{sample.moon=null;}
 return sample;
}
function light(alt){return Math.max(0,Math.min(1,(alt+12)/27));}
// A selected instant can be held for a long time. Only prime the current
// route after scrubbing settles. A seek, resume or change of observer invalidates it.
let primeTimer,prime=null,previewMotion=null;
const movingTracks=new Map();
// Visual tracks run on the document timeline. The ephemeris grid supplies exact
// instants for labels, interactions and the terminal frame, not a frame rate.
let playback=null,deadlineTimer=0;
function playbackTime(at){
 if(!playing||!playback||!Number.isFinite(at))return null;
 return playback.started+(at-playback.from)*PLAY_MS/playback.length;
}
function animationStart(motion,start){
 const target=motion.timeline;
 if(!target||target===document.timeline)return start;
 const a=document.timeline.currentTime,b=target.currentTime;
 return Number.isFinite(a)&&Number.isFinite(b)?start+(b-a):start;
}
function startMotion(motion,s){
 const start=playbackTime(s.start);
 if(start!==null&&Number.isFinite(document.timeline.currentTime)){
  motion.startTime=animationStart(motion,start);
 }else{
  motion.currentTime=PLAY_MS*(s.at-s.start)/(s.end-s.start-1);
  motion.play();
 }
}
function schedulePrime(s){
 clearTimeout(primeTimer);prime=null;
 if(!s.allowed||s.mode!=='selected'||!s.loc||s.at>=s.end-1)return;
 primeTimer=setTimeout(()=>{
  if(playing||selected!==s.at||!allowed())return;
  const live=document.querySelector('#nrRoute-panch.active')?window.NRSkyLive:null;
  const worker=!live&&today?.closest('.nr-route.active')&&solarWorker;
  if(!live?.prepare&&!worker)return;
  const batch=[];
  for(let i=1;i<=LEAD;i++){
   batch.push(Math.min(s.end-1,Math.round(s.at+i*STEP_MS*(s.end-s.start-1)/PLAY_MS)));
   if(batch.at(-1)===s.end-1)break;
  }
  if(batch.at(-1)!==s.end-1)batch.push(s.end-1);
  const {lat,lon,elevation}=s.loc;
  try{
   if(worker)worker.postMessage({generation:solarGeneration,loc:{lat,lon,elevation},batch});
   else live.prepare(s.loc,batch,true,STEP_MS*(s.end-s.start-1)/PLAY_MS);
   prime={live,worker,generation:solarGeneration,key:primeKey(s),batch};
  }catch{prime=null;}
 },120);
}
function primeKey(s){return [s.at,s.start,s.end,s.zone,s.loc.lat,s.loc.lon,s.loc.elevation].join('|');}
// Opt-in comparison: a separate layout tree, still driven by one civil clock.
function sceneDocument(panel,route,slot){
 if(new URLSearchParams(location.search).get('sceneDocument')!=='1'||!window.ResizeObserver)return;
 const parent=document.getElementById('nrRoute-'+route);
 const frame=document.createElement('iframe');
 frame.dataset.sceneDocument=route;
 frame.style.cssText='display:block;width:100%;min-width:0;height:1px;border:0;grid-column:1/-1';
 frame.title=panel.getAttribute('aria-label')||t('title');
 if(!slot){
  slot=document.createElement('div');
  if(route==='today'){slot.className='sr-time-sun';slot.dataset.skyClock='';slot.dataset.placement='after-hero';}
  slot.style.cssText='min-width:0;padding:0;border:none;background:none;overflow:visible';
  panel.before(slot);
 }
 slot.append(frame);
 // Moving an iframe in a reordered overview can replace its blank document.
 // Reattach the same panel and handlers, preserving its active clock.
 const doc=frame.contentDocument;
 if(!doc?.body){slot.replaceWith(panel);return;}
 const shell=doc.createElement('main');
 shell.id='fp434Shell';
 const root=doc.createElement('div');
 root.id=parent.id;
 shell.append(root);doc.body.append(shell);
 const styles=new WeakMap();
 function sync(){
  doc.documentElement.className=document.documentElement.className;
  doc.documentElement.lang=document.documentElement.lang;
  doc.documentElement.style.cssText=document.documentElement.style.cssText;viewport();
  doc.body.className=document.body.className;
  root.className=parent.className;
  for(const el of document.querySelectorAll('style,link[rel=stylesheet]')){
   if(styles.has(el))continue;
   const copy=el.cloneNode(true);
   if(el.href)copy.href=el.href;
   styles.set(el,copy);doc.head.insertBefore(copy,reset);
  }
  const heading=panel.querySelector('h2')?.textContent;
  if(heading)frame.title=doc.title=heading;
 }
 const reset=doc.createElement('style');
 reset.textContent='html,body,body #fp434Shell,#fp434Shell .nr-route{height:auto!important;min-height:0!important;padding:0!important;margin:0!important;width:100%!important;max-width:none!important;background:transparent!important}html,body{overflow:hidden!important}#fp434Shell .nr-route.active{display:flow-root!important}#fp434Shell .nr-route>section{margin:0!important;width:100%!important;box-sizing:border-box}';
 function viewport(){
  doc.documentElement.style.setProperty('--scene-viewport',innerHeight*.4+'px');
 }
 doc.head.append(reset);sync();viewport();
 window.addEventListener('resize',viewport);
 root.append(panel);
 const watch=new MutationObserver(sync);
 watch.observe(parent,{attributes:true,attributeFilter:['class']});
 watch.observe(document.documentElement,{attributes:true,attributeFilter:['class','lang','style']});
 watch.observe(document.body,{attributes:true,attributeFilter:['class']});
 watch.observe(document.head,{childList:true});
 const size=new ResizeObserver(entries=>{
  const height=Math.ceil(entries[0].contentRect.height);
  if(height&&frame.style.height!==height+'px')frame.style.height=height+'px';
  const heading=panel.querySelector('h2')?.textContent;
  if(heading&&frame.title!==heading)frame.title=doc.title=heading;
 });
 size.observe(root);
 window.addEventListener('nr:locale',sync);
 let retired=false;
 function restore(){
  if(retired||frame.contentDocument===doc)return;
  if(!frame.isConnected&&slot.isConnected)return;
  retired=true;window.removeEventListener('resize',viewport);
  watch.disconnect();size.disconnect();window.removeEventListener('nr:locale',sync);
  frame.removeEventListener('load',restore);
  if(!frame.isConnected)return;
  frame.remove();
  sceneDocument(panel,route,slot);
 }
 frame.addEventListener('load',restore);
 doc.defaultView.addEventListener('pagehide',e=>{if(!e.persisted)setTimeout(restore,0);});
 window.dispatchEvent(new CustomEvent('sr:scene-document',{detail:doc}));
}
function notify(playbackStop=false,resuming=false,day=null){
 // Location changes call live() and cancel the current playback session.
 const state=day?{...day,at:selected,mode:playing?'playing':'selected',allowed:allowed()}:snapshot();
 if(resuming===true)state.resuming=true;
 if(playbackStop===true)state.playbackStop=true;
 if(state.mode!=='playing'&&!state.playbackStop){previewCache=null;clearSolar();}
 if(today?.closest('.nr-route.active'))renderToday(state);
 window.dispatchEvent(new CustomEvent('sr:sky-time',{detail:state}));
 if(!playing)schedulePrime(state);
}
function stop(){
 if(!playing)return;
 clearTimeout(deadlineTimer);deadlineTimer=0;
 try{playback?.cancelStream?.();}catch{/* the worker may already be closed */}
 cancelAnimationFrame(frame);playing=false;playback=null;sunMotion?.cancel();sunMotion=null;previewMotion?.cancel();previewMotion=null;
 for(const pair of movingTracks.values())for(const motion of pair)motion.cancel();
 movingTracks.clear();
}
function seek(value){
 stop();const s=snapshot();
 selected=Math.round(s.start+(s.end-s.start-1)*Number(value)/1000);
 notify();
}
function live(){stop();selected=null;notify();}
function selectMoment(instant){
 const at=typeof instant==='string'?Date.parse(instant):NaN;
 if(!Number.isFinite(at))return false;
 stop();selected=at;notify();
 return true;
}
function toggle(){
 if(playing){selected=playback?.motionAt??selected;stop();notify(true);window.NRSkyLive?.clearFrames?.();return;}
 if(!allowed())return;
 const s=snapshot();
 const from=s.at;
 if(from>=s.end-1)return;
 selected=from;playing=true;
 const started=performance.now();
 // The selected instant is already painted. Acknowledge the press immediately,
 // then start the linked visualisations together on the next display cycle.
 if(s.mode==='selected'){
  // Change the visible label once, in the same render pass as the clock
  // mode and track. The pressed state still acknowledges input immediately.
  writeAttribute(this,'aria-pressed','true');
  frame=requestAnimationFrame(()=>{if(playing)beginPlayback(s,started);});
 }else beginPlayback(s,started);
}
function beginPlayback(s,started){
 // matchMedia may already reflect reduced motion before its change event.
 // Do not publish a disabled button in playing mode on the deferred first frame.
 if(!allowed()){stop();notify(true);window.NRSkyLive?.clearFrames?.();return;}
 const from=s.at,length=s.end-s.start-1;
 const session=playback={started,from,length};
 // A fixed sampling grid lets the worker prepare exact instants ahead of
 // playback. Skip missed samples on slow devices without stretching the day.
 const end=s.end-1,atTick=i=>Math.min(end,Math.round(from+i*STEP_MS*length/PLAY_MS));
 const live=document.querySelector('#nrRoute-panch.active')?window.NRSkyLive:null;
 const solar=!live&&today?.closest('.nr-route.active')&&solarWorker;
 const ready=prime&&prime.live===live&&prime.worker===solar&&prime.generation===solarGeneration&&
   prime.key===primeKey(s)&&(
    // The solar worker sends the first instant separately. Keep it when
    // the rest of the same batch is still in flight. Every render checks
    // its own timestamp and computes a missing sample synchronously.
    solar?!solarFailed&&solarFrames.has(prime.batch[0]):prime.batch.every(at=>live?.prepared?.(s.loc,at))
   );
 prime=null;
 if(!ready)clearSolar();
 let cursor=0,prepared=ready?LEAD:0;
 // Submit a pair before the buffer drains. Keep a short lead even when the
 // browser skips a display cycle. Avoid re-queuing missing ticks behind it.
 const lead=LEAD;
 function fill(){
  if((!live?.prepare&&!solar)||prepared>=cursor+lead-1||atTick(prepared)===end)return;
  const batch=[];
  prepared=Math.max(prepared,cursor);
  // Publish the first few instants before the next tick, then refill ahead of the clock.
  while(prepared<cursor+lead&&atTick(prepared)<end)batch.push(atTick(++prepared));
  // The terminal sample is also used on short seeks. Compute it while
  // playing, not on the last refresh, even when scrubbing skipped priming.
  if(cursor===0&&!ready&&batch.at(-1)!==end)batch.push(end);
  // The terminal instant is normally already in the observer's exact
  // frame cache. Do not recalculate it or wake the dome worker a second
  // time. If a sample is absent, keep the original recovery request.
  else if(cursor>0&&batch.at(-1)===end&&
          (solar?solarFrames.has(end):live?.prepared?.(s.loc,end)))batch.pop();
  if(!batch.length)return;
  if(solar){
   const {lat,lon,elevation}=s.loc;
   try{solar.postMessage({generation:solarGeneration,loc:{lat,lon,elevation},batch});}catch{solarFailed=true;}
  }else live.prepare(s.loc,batch,!ready&&cursor===0,STEP_MS*length/PLAY_MS);
 }
 fill();
 // Prime first, then give the ephemeris worker the rest of this session.
 // No per-tick request from the DOM is needed to keep the queue supplied.
 if(s.loc&&atTick(prepared)<end){
  const plan={from,end,length,step:STEP_MS,period:PLAY_MS,origin:performance.timeOrigin,started,after:prepared};
  try{
   if(solar&&!solarFailed){
    const {lat,lon,elevation}=s.loc,generation=solarGeneration;
    solar.postMessage({generation,loc:{lat,lon,elevation},plan});
    session.cancelStream=()=>{
     // Invalidate replies in flight once. Always stop this worker's producer.
     if(solar===solarWorker&&generation===solarGeneration)solarGeneration++;
     try{solar.postMessage({cancel:true});}catch{}
    };
   }else if(live)session.cancelStream=live.stream?.(s.loc,plan);
  }catch{/* keep the original incremental producer */}
 }
 // The stream is primary. If either of the next two exact samples is missing
 // (worker error, helper absent, late producer), refill directly as before.
 const covered=tick=>{
  for(let i=tick+1;i<=tick+2;i++){
   const at=atTick(i);
   if(at>=end)return true;
   if(solar?!solarFrames.has(at):!live?.prepared?.(s.loc,at))return false;
  }
  return true;
 };
 let yielded=false, publishedTick=-Infinity;
 // Motion uses every buffered point on the original time grid. Text, native
 // controls and accessible labels share one published instant across panels.
 // A changed engine, an unprimed worker or a non-animated scene always
 // follows the full path. Never defer a seek, first advance or stop.
 function motionOnly(at){
  if(cursor-publishedTick>=3||!window.KeyframeEffect||!window.Animation)return false;
  const sample=solar&&!solarFailed&&solarEngine.equator===Astronomy.Equator&&
   solarEngine.horizon===Astronomy.Horizon&&solarEngine.observer===Astronomy.Observer&&solarFrames.get(at);
  if(!sample&&!live?.prepared?.(s.loc,at))return false;
  const detail={...s,mode:'playing',at,allowed:true};
  if(sample)skySamples.set(detail,sample);
  session.motionAt=at;
  window.dispatchEvent(new CustomEvent('sr:sky-motion-sample',{detail}));
  return true;
 }
 // Keep exact time independent of display refresh. WAAPI and the dome
 // worker render between samples. Wake only at a sample or the civil
 // boundary, and never replay a backlog after a slow frame or a sleep.
 const finishAt=started+(end-from)*PLAY_MS/length;
 function arm(retry=false){
  if(!playing||playback!==session)return;
  const now=performance.now();
  // At 16 s the last 72 ms grid point is just 16 ms before midnight.
  // Reserve that display cycle for the exact endpoint; compositor motion
  // continues, without an extra full DOM update colliding with the stop.
  const next=retry?now+8:started+(cursor+1)*STEP_MS;
  const due=finishAt-Math.max(now,next)<1000/60?finishAt:next;
  deadlineTimer=setTimeout(step,Math.max(0,Math.ceil(due-now)));
 }
 function step(){
  if(!playing||playback!==session)return;
  deadlineTimer=0;
  const now=performance.now();
  const elapsed=now-started, tick=Math.floor(elapsed/STEP_MS);
  const finished=now>=finishAt;
  if(tick>cursor||finished){
   if(!allowed()){stop();notify(true);live?.clearFrames?.();return;}
   const target=finished?end:atTick(tick);
   // Give a pending worker response one opportunity to arrive rather than
   // computing the same sample again on the rendering thread. The orbital
   // animations keep running. Never defer a stop, a seek or the final instant.
   if(!yielded&&target!==end&&(tick<=prepared||session.cancelStream)&&
      (solar&&!solarFailed&&!solarFrames.has(target)||live?.buffering?.(s.loc,target))){
    yielded=true;arm(true);return;
   }
   yielded=false;cursor=tick;
   if(target!==end){
    if(!session.cancelStream||!covered(tick))fill();
    if(motionOnly(target)){arm();return;}
   }
   publishedTick=tick;selected=target;session.motionAt=target;
   if(selected===end){
    // Chromium synchronously checks focusability when disabling a focused
    // button. Do this on the clean layout before cancelling animations and
    // writing the last frame. Unfocused controls still use normal update().
    const outer=document.activeElement;
    const focused=outer?.hasAttribute('data-scene-document')?outer.contentDocument.activeElement:outer;
    if(focused?.matches('.nr-route.active .sr-time-controls button[data-time-play]')){
     // Preserve the keyboard position instead of letting Chromium drop it to body.
     const nowButton=focused.closest('.sr-time-controls').querySelector('[data-time-now]');
     if(nowButton){
      if(window.srFocusClockNoScroll)window.srFocusClockNoScroll(nowButton,focused);
      else nowButton.focus({preventScroll:true});
     }
     if(!playing||selected!==end)return;
     // update() disables Play with the other terminal writes once focus has moved.
     if(focused.ownerDocument.activeElement===focused){
      focused.disabled=true;
      if(!playing||selected!==end)return; // a blur handler changed the clock
     }
    }
    // Blur can seek, switch location or start a different session. Only
    // transfer the exact raster after validating the original clock again.
    if(!playing||playback!==session||selected!==end)return;
    if(live)window.SRPresentTerminal?.(s.loc,end);
    stop();
   }
   notify(!playing,false,s);
   if(!playing)live?.clearFrames?.();
  }
  arm();
 }
 notify(false,s.mode==='selected',s);arm();
}
// Only HH:MM has a bounded layout. Leave translated event dates in flow.
function clockText(el,value){
 const compact=/^\d{2}:\d{2}$/.test(value);
 const box=el.parentElement;
 if(compact&&!box?.classList.contains('sr-clock-box')){
  const slot=document.createElement('span');
  slot.className='sr-clock-box';el.before(slot);slot.append(el);
 }else if(!compact&&box?.classList.contains('sr-clock-box'))box.replaceWith(el);
 text(el,value);
}
function text(el,value){
 const first=el.firstChild;
 if(first?.nodeType===3&&!first.nextSibling){if(first.data!==value)first.data=value;}
 else if(el.textContent===value)return;
 else el.textContent=value;
}
function writeAttribute(el,key,value){
 const next=String(value);
 if(el.getAttribute(key)!==next)el.setAttribute(key,next);
}
// Keep frequent text, native thumb and vector updates in independent layout roots.
// Never constrain the height of wrapping captions or translated button groups.
function isolateClock(){
 if(document.getElementById('sr-clock-layers'))return;
 const style=document.createElement('style');style.id='sr-clock-layers';
 style.textContent=`
 .sr-time-controls time,.sr-time-stage time,.sr-p0-sky-preview time{
  font-variant-numeric:tabular-nums;white-space:nowrap}
 .sr-clock-box{display:inline-block;position:relative;vertical-align:middle;
  inline-size:calc(4ch + .5em);block-size:1lh;font-variant-numeric:tabular-nums;white-space:nowrap}
 [data-sky-live] .sr-clock-box{inline-size:calc(4ch + .85em)}
 .sr-time-controls .sr-clock-box{font-size:20px;font-weight:700;margin-inline-start:auto}
 :is(.sr-time-controls,.sr-time-stage,.sr-p0-sky-preview,.nr-sl-foot) .sr-clock-box>time{
  display:block;position:absolute;inset:0;contain:strict;overflow:hidden;
  font:inherit;font-variant-numeric:tabular-nums;margin:0;white-space:nowrap}
 .sr-time-controls label{position:relative}
 .sr-time-controls button[data-time-play]{display:inline-grid!important;justify-items:center;align-items:center;max-width:100%;overflow-wrap:anywhere}
 .sr-time-controls button[data-time-play]>span,.sr-time-controls button[data-time-play]::before{grid-area:1/1;pointer-events:none}
 .sr-time-controls button[data-time-play]::before{content:attr(data-rest-label);visibility:hidden}
 .sr-time-controls [data-time-mode]{padding-block-start:8px}
 .sr-time-controls time,.sr-p0-sky-preview time,.sr-time-stage time{
  display:inline-block;contain:layout;isolation:isolate}
 .sr-time-controls time,.sr-p0-sky-preview time,.sr-time-stage [data-time-alt] time{
  transform:translateZ(0)}
 @media(prefers-reduced-motion:no-preference){
  .sr-sky-motion :is(.sr-time-controls,.sr-time-stage,.sr-p0-sky-preview svg){transform:translateZ(0)}
  .sr-sky-motion :is(.sr-time-glow,.sr-time-shade,.nr-sl-light){will-change:opacity}
 }
 .sr-time-controls label .sr-time-track{display:none}
 @media (forced-colors:none) and (prefers-reduced-motion:no-preference){
  .sr-time-controls input:not(:focus):not(:active){opacity:0;content-visibility:hidden}
  .sr-time-controls input:not(:focus):not(:active)+.sr-time-track{
   display:block;position:absolute;bottom:11px;left:7px;right:7px;height:4px;
   background:#70819a;border-radius:4px;pointer-events:none}
  .sr-time-track i,.sr-time-track b{position:absolute;inset:0}
  .sr-sky-motion .sr-time-controls .sr-time-track :is(i,b){will-change:transform}
  .sr-time-track i{background:#f3c879;transform-origin:left}
  .sr-time-track b::after{content:'';position:absolute;left:-7px;top:-5px;
   width:14px;height:14px;border-radius:50%;background:#f3c879}
 }
 .sr-orbit-box{display:block;position:relative;min-width:0}
 .sr-orbit-layer{display:block;position:absolute;inset:0;pointer-events:none;
  overflow:clip;overflow-clip-margin:16px;container-type:size}
 .sr-orbit-layer>svg{width:100%!important;height:100%!important;overflow:visible!important}
 .sr-orbit-box>svg{
  contain:layout size;transform:translateZ(0)}
 .sr-p0-sky-preview,.sr-time-stage,.nr-sl-summary,.sr-time-controls{contain:layout}
 `;
 document.head.append(style);
}
function controls(host){
 isolateClock();
 const el=document.createElement('div');
 el.className='sr-time-controls';
 el.innerHTML='<label><span data-time-label></span><input type="range" min="0" max="1000" step="1" value="0"><span class="sr-time-track" aria-hidden="true"><i></i><b></b></span></label><div><button type="button" data-time-play><span></span></button><button type="button" data-time-now></button><time></time></div><small data-time-mode></small><small data-time-help hidden></small>';
 // The small preview and the full slider are often several screens apart.
 // Keep every seek, focus and stop exact, including a stop outside the viewport.
 let visible=true;
 const refresh=()=>update(snapshot());
 const watcher=window.IntersectionObserver&&new IntersectionObserver(entries=>{
  if(!el.isConnected){watcher.disconnect();return;}
  const was=visible;
  visible=entries[entries.length-1].isIntersecting;
  if(!was&&visible&&playing){lastInstant=null;refresh();}
 },{rootMargin:'48px'});
 watcher?.observe(el);
 el.addEventListener('focusin',e=>{if(!visible&&playing&&e.target.matches('input'))refresh();});
 const stamp=el.querySelector('time'),mode=el.querySelector('[data-time-mode]');
 // These three leaves have their own locale-aware renderers. The general
 // translator must not reprocess them on each clock tick.
 stamp.translate=false;mode.translate=false;el.querySelector('[data-time-play] span').translate=false;
 let key='';
 const range=el.querySelector('input'),play=el.querySelector('[data-time-play]'),now=el.querySelector('[data-time-now]');
 const track=range.nextElementSibling,fill=track.firstElementChild,thumb=track.lastElementChild;
 const dayLabel=el.querySelector('[data-time-label]'),hint=el.querySelector('[data-time-help]');
 let lastInstant=null,lastStart=null,lastEnd=null,resume=null,civilLabel=null;
 range.addEventListener('input',()=>seek(range.value));play.onclick=toggle;now.onclick=live;
 host.append(el);
 // The native range remains authoritative for input and accessibility. Its
 // decorative fill and thumb share one timeline until pause, seek or stop.
 let trackEffects;
 if(window.KeyframeEffect&&window.Animation){
  try{
   const opts={duration:PLAY_MS,fill:'both',easing:'linear'};
   trackEffects=[new KeyframeEffect(fill,[{transform:'scaleX(0)'},{transform:'scaleX(1)'}],opts),
     new KeyframeEffect(thumb,[{transform:'translateX(0%)'},{transform:'translateX(100%)'}],opts)];
  }catch{}
 }
 function startTrack(s){
  if(!trackEffects||movingTracks.has(el)||!visible||!playing||s.mode!=='playing')return;
  const pair=[];
  try{
   for(const effect of trackEffects){
    const motion=new Animation(effect,document.timeline);
    pair.push(motion);
    startMotion(motion,s);
   }
   movingTracks.set(el,pair);
  }catch{for(const motion of pair)motion.cancel();trackEffects=null;}
 }
 return update;
 function update(s){
  if(!visible&&s.mode==='playing'&&el.dataset.mode==='playing'&&range.ownerDocument.activeElement!==range)return;
  startTrack(s);
  // A paused seek already rendered this exact civil instant, including DST offset.
  if(s.resuming&&resume&&resume.at===s.at&&resume.zone===s.zone&&resume.lang===language()&&s.allowed&&s.mode==='playing'&&!play.disabled){
   key=resume.key;
   text(play.firstElementChild,resume.pause);
   text(mode,resume.label);
   writeAttribute(play,'aria-pressed','true');
   writeAttribute(el,'data-mode','playing');
   resume=null;
   return;
  }
  const time=timeText(s.at,s.zone);
  // Resuming the selected instant keeps the native thumb in place.
  if(lastInstant!==s.at||lastStart!==s.start||lastEnd!==s.end||s.mode!=='playing'){
   lastInstant=s.at;
   lastStart=s.start;lastEnd=s.end;
   stamp.dateTime=new Date(s.at).toISOString();
   const value=Math.floor((s.at-s.start)/(s.end-s.start-1)*1000);
   range.value=value;
   if(!movingTracks.has(el)&&(visible||s.mode!=='playing')){
    fill.style.transform='scaleX('+value/1000+')';
    thumb.style.transform='translateX('+value/10+'%)';
   }
  }
  clockText(stamp,time);
  // The same local clock reading occurs twice when the UTC offset moves back.
  const offset=s.end-s.start===DAY?'':offsetFormatter.formatToParts(s.at).find(p=>p.type==='timeZoneName')?.value;
  writeAttribute(range,'aria-valuetext',[time,offset,s.zone].filter(Boolean).join(' · '));
  // Keep the numeric clock live. Only rebuild the static controls at a state or offset change.
  const nextKey=[s.mode,s.date,s.zone,language(),s.allowed,offset,s.at>=s.end-1].join('|');
  if(nextKey===key){
   if(resume&&s.mode==='selected')resume.at=s.at;
   return;
  }
  key=nextKey;
  text(dayLabel,t('day'));
  writeAttribute(play,'data-rest-label',t('play'));
  text(play.firstElementChild,t(s.mode==='playing'?'pause':'play'));
  const reason=!s.allowed?t('motion'):s.mode==='selected'&&s.at>=s.end-1?t('endOfDay'):'';
  if(play.disabled!==Boolean(reason))play.disabled=Boolean(reason);
  if(play.title!==reason)play.title=reason;
  writeAttribute(play,'aria-pressed',String(s.mode==='playing'));
  text(now,t('now'));writeAttribute(now,'aria-pressed',String(s.mode==='now'));

  // Human offset (UTC+2) instead of the raw IANA id; it also disambiguates repeated DST hours.
  const labelKey=[s.date,s.zone,formatterKey,offset].join('|');
  if(civilLabel?.key!==labelKey){
   const human=(offset||offsetFormatter.formatToParts(s.at).find(p=>p.type==='timeZoneName')?.value||'').replace(/^GMT/,'UTC')||s.zone;
   civilLabel={key:labelKey,date:dateFormatter.format(s.at),human};
  }
  const {date,human}=civilLabel;
  text(mode,[t(s.mode==='playing'?'running':s.mode==='selected'?'selected':'now'),date,human].filter(Boolean).join(' · '));
  resume=s.mode==='selected'&&!reason?{at:s.at,zone:s.zone,lang:language(),pause:t('pause'),
   key:['playing',s.date,s.zone,language(),s.allowed,offset,false].join('|'),
   label:[t('running'),date,human].filter(Boolean).join(' · ')}:null;

  // Reserve the exact translated height, including wrapping at large text sizes.
  if(hint.hidden)hint.hidden=false;
  const hintVisibility=reason?'visible':'hidden';
  if(hint.style.visibility!==hintVisibility)hint.style.visibility=hintVisibility;
  text(hint,reason||t('endOfDay'));
  writeAttribute(el,'data-mode',s.mode);
 };
}
let updateControls,sunMotion=null,solarPath=[];
// Both SVGs share the same viewBox and letterboxing. Translate an outer
// layer in CSS pixels so the path and labels are never part of the motion.
function separateSun(svg,selector){
 const box=document.createElement('div'),layer=document.createElement('div');
 const moving=document.createElementNS(svg.namespaceURI,'svg');
 box.className='sr-orbit-box';layer.className='sr-orbit-layer';
 layer.setAttribute('aria-hidden','true');
 moving.setAttribute('viewBox',svg.getAttribute('viewBox'));
 svg.before(box);box.append(svg,layer);layer.append(moving);
 moving.append(svg.querySelector(selector));
 return moving;
}
function shiftSun(x,y){
 const unit=' * min(100cqw / 390, 100cqh / 106)';
 return 'translate(calc('+x+unit+'),calc('+y+unit+'))';
}
// Parse the same path as the static chart once per observer and civil day.
// Playback scrubs only the presentation layer. The clock and pause use exact ephemerides.
let orbitEffect=null;
function prepareSolarPath(marker){
 orbitEffect=null;
 if(!window.KeyframeEffect||!window.Animation)return;
 try{
  const frames=solarPath.map((sample,i)=>({offset:i/(solarPath.length-1),transform:sample.transform}));
  orbitEffect=new KeyframeEffect(marker,frames,{duration:PLAY_MS,easing:'linear',fill:'both'});
 }catch{ /* Direct positioning remains available without compositing. */ }
}
function followSolarPath(marker,s){
 if(s.mode!=='playing'||sunMotion||orbitEffect?.target!==marker||s.at>=s.end-1)return;
 try{
  const motion=new Animation(orbitEffect,document.timeline);
  startMotion(motion,s);
  sunMotion=motion;
 }catch{orbitEffect=null;}
}
const X=f=>18+354*f, Y=h=>51-.48*h;
let headerVisible=true;
const headerObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 const entry=entries.at(-1);
 if(!entry||entry.target!==firstSun)return;
 headerVisible=entry.isIntersecting;
 if(headerVisible&&playing&&today?.closest('.nr-route.active'))renderToday(snapshot());
},{rootMargin:'64px'}):null;
function renderFirstSun(s,above){
 if(s.mode==='playing'&&!headerVisible&&firstSun?.isConnected&&!firstSun.hidden)return;
 const subtitle=document.getElementById('headerSub');
 if(!subtitle)return;
 if(!firstSun?.isConnected){
  firstSun=document.createElement('div');
  firstSun.className='sub';
  firstSun.dataset.sunFirstScreen='';
  firstSun.setAttribute('translate','no');
  firstSun.style.cssText='max-width:min(22rem,calc(100vw - 115px));margin-top:3px;font-size:.75rem;line-height:1.35;color:var(--nr-text,#eef3fb);overflow-wrap:anywhere';
  subtitle.after(firstSun);
  headerVisible=true;headerObserver?.disconnect();headerObserver?.observe(firstSun);
 }
 const loc=s.loc, label=placeLabel(loc);
 const status=above===null?t('unavailable'):t(above?'sun':'below');
 const text=status+' · '+label+' · '+timeText(s.at,s.zone);
 const state=above===null?'unavailable':above?'above':'below';
 if(firstSun.dataset.state!==state)firstSun.dataset.state=state;
 if(firstSun.firstChild?.nodeType===Node.TEXT_NODE){if(firstSun.firstChild.data!==text)firstSun.firstChild.data=text;}else firstSun.textContent=text;
 showFirstSun(!!today.closest('.nr-route.active'));
}
function showFirstSun(show){
 if(!firstSun)return;
 if(firstSun.hidden===show)firstSun.hidden=!show;
 const subtitle=document.getElementById('headerSub');
 if(subtitle&&subtitle.hidden!==show)subtitle.hidden=show;
}
let firstSky=null,nextSkyCache=null,largeDuringPlayback=null;
function nextSkyEvent(loc,now){
 const key=[loc.lat,loc.lon,loc.elevation].join('|');
 if(nextSkyCache?.key===key&&nextSkyCache.time<=now&&nextSkyCache.until>now)return nextSkyCache.event;
 const observer=new Astronomy.Observer(loc.lat,loc.lon,loc.elevation||0),start=new Date(now);
 const candidates=[];
 for(const [body,direction,kind] of [['Sun',1,'sunriseEvent'],['Sun',-1,'sunsetEvent'],['Moon',1,'moonriseEvent'],['Moon',-1,'moonsetEvent']]){
  const match=Astronomy.SearchRiseSet(body,observer,direction,start,1.5);
  if(match&&+match.date>now)candidates.push({at:+match.date,kind});
 }
 const noon=Astronomy.SearchHourAngle('Sun',observer,0,start)?.time;
 if(noon&&+noon.date>now)candidates.push({at:+noon.date,kind:'evNoon'});
 const lunar=window.SkyRhythmLunar;
 if(lunar?.available()){
  const state=lunar.at(now);
  for(const kind of ['tithi','nakshatra']){
   const next=lunar.nextTransition(now,kind,state[kind]);
   if(next?.utcMs>now)candidates.push({at:next.utcMs,kind:kind+'Event',sector:kind==='nakshatra'?next.to:null});
  }
 }
 const event=candidates.sort((a,b)=>a.at-b.at)[0]||null;
 nextSkyCache={key,event,time:now,until:event?.at||now+60000};
 return event;
}

let previewCache,previewVisible=true;
const previewObserver=window.IntersectionObserver?new IntersectionObserver(entries=>{
 const entry=entries.at(-1);
 previewVisible=entry.isIntersecting;
 if(previewVisible&&playing&&firstSky?.isConnected&&today?.closest('.nr-route.active'))renderToday(snapshot());
}):null;
function renderFirstSky(s,orbit,x,y){
 if((s.mode==='playing'||s.playbackStop)&&previewCache?.panel===today&&firstSky?.isConnected&&!firstSky.hidden&&
    firstSky.parentNode===previewCache.parent&&previewCache.orbit===orbit&&previewCache.loc===placeLabel(s.loc)&&
    previewCache.lang===language()&&previewCache.zone===s.zone&&previewCache.button.isConnected&&largeDuringPlayback!==null){
  const {circle,button,time}=previewCache;
  if(previewCache.title===undefined)previewCache.title=button.firstElementChild.textContent;
  const iso=new Date(s.at).toISOString(),label=timeText(s.at,s.zone);
  // Offscreen preview keeps its navigation target. Repaint on entry, pause or natural stop.
  if(!s.playbackStop&&!previewVisible&&document.activeElement!==button){button.dataset.at=iso;return;}
  if(s.mode==='playing'&&!previewMotion&&previewCache.effect?.target===circle){
   try{
    const motion=new Animation(previewCache.effect,document.timeline);
    startMotion(motion,s);previewMotion=motion;
   }catch{previewCache.effect=null;}
  }
  if(!previewMotion)circle.style.transform=shiftSun(x,y);
  button.dataset.at=iso;time.dateTime=iso;clockText(time,label);
  writeAttribute(button,'aria-label',previewCache.title+' · '+label+' · '+t('open'));
  return;
 }
 previewCache=null;
 const hero=(today.ownerDocument===document?today:today.ownerDocument.defaultView?.frameElement||today).closest('[data-overview="today"]')?.querySelector(':scope > .nr-o-hero');
 if(!hero||!narrowScreen){if(firstSky)firstSky.hidden=true;return;}
 if(!firstSky?.isConnected){
  firstSky=document.createElement('section');
  previewObserver?.disconnect();previewVisible=true;previewObserver?.observe(firstSky);
  firstSky.className='sr-p0-sky-preview';
  firstSky.dataset.placement='after-hero';
  firstSky.setAttribute('translate','no');
  firstSky.innerHTML='<button type="button" data-p0-next-sky><span></span><time></time></button><svg viewBox="0 0 390 106" role="img"><line x1="18" y1="51" x2="372" y2="51"/><path/><circle r="8"/></svg>';
  const button=firstSky.querySelector('button');
  button.onclick=()=>{
   if(button.dataset.at&&selectMoment(button.dataset.at))window.fp434Go?.('panch',true);
  };
 }
 if((s.mode!=='playing'&&!s.playbackStop)||largeDuringPlayback===null){
  const style=getComputedStyle(document.documentElement);
  largeDuringPlayback=parseFloat(style.fontSize)>=24||parseFloat(style.textSizeAdjust||style.webkitTextSizeAdjust)>=150;
 }
 const large=largeDuringPlayback;
 firstSky.toggleAttribute('data-large-text',large);
 const anchor=hero.querySelector(large?'[data-reference-title]':'.nr-o-verdict')||hero.firstElementChild;
 if(anchor&&anchor.nextElementSibling!==firstSky)anchor.after(firstSky);
 if(firstSky.hidden)firstSky.hidden=false;
 const lang=window.NRLocale?.locale||'uk-UA';
 const button=firstSky.querySelector('button'),time=button.querySelector('time');
 const event=s.mode==='now'?nextSkyEvent(s.loc,Date.now()):{at:s.at,kind:'selected'};
 const preview=firstSky.querySelector('svg');
 writeAttribute(preview,'aria-label',t('title'));
 writeAttribute(preview.querySelector('path'),'d',orbit);
 const moving=preview.querySelector('circle')?separateSun(preview,'circle'):firstSky.querySelector('.sr-orbit-layer svg');
 moving.style.transform=shiftSun(x,y);
 writeAttribute(firstSky,'aria-label',t('lens'));
 if(button.disabled!==!event)button.disabled=!event;
 if(!event){
  delete button.dataset.at;button.removeAttribute('aria-label');time.removeAttribute('datetime');clockText(time,'');
  button.firstElementChild.textContent=t('upcoming')+' · '+t('unavailable');return;
 }
 if(s.mode!=='now'&&s.at>=s.start&&s.at<s.end&&Date.now()>=s.start&&Date.now()<s.end)
  previewCache={x,y,circle:moving,parent:firstSky.parentNode,zone:s.zone,panel:today,button,time,orbit,loc:placeLabel(s.loc),lang:language()};
 if(previewCache&&orbitEffect&&s.mode==='selected'&&s.allowed){
  try{previewCache.effect=new KeyframeEffect(moving,orbitEffect.getKeyframes(),{duration:PLAY_MS,easing:'linear',fill:'both'});}catch{}
 }
 const name=event.sector&&typeof window.SkyRhythmI18n?.name==='function'?window.SkyRhythmI18n.name('nakshatra',event.sector,window.NRLocale?.language):null;
 const moment=new Date(event.at),now=Date.now();
 const newDay=now>=s.start&&now<s.end?(event.at<s.start||event.at>=s.end):NRCivilTime.dayKey(event.at,s.zone)!==NRCivilTime.dayKey(now,s.zone);
 const eventTime=newDay?new Intl.DateTimeFormat(lang,{timeZone:s.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23',month:'short',day:'numeric'}).format(moment):timeText(event.at,s.zone);
 button.dataset.at=moment.toISOString();
 time.dateTime=button.dataset.at;
 clockText(time,eventTime);
 text(button.firstElementChild,(name?t(event.kind)+' → '+name:t(event.kind))+' · '+placeLabel(s.loc));
 writeAttribute(button,'aria-label',button.firstElementChild.textContent+' · '+time.textContent+' · '+t('open'));
}

function paintNextSky(panel,s,loc){
 const button=panel.querySelector('[data-time-open]');
 // A moment chosen by the person stays authoritative: the nearest event is offered only in live mode.
 const next=s.mode==='now'?nextSkyEvent(loc,Date.now()):null;
 if(!next && !button.firstElementChild && button.textContent===t('open'))return;
 button.replaceChildren(document.createTextNode(t('open')));
 if(!next){delete button.dataset.p0NextSky;delete button.dataset.at;button.removeAttribute('aria-label');return;}
 const time=document.createElement('time');time.dateTime=new Date(next.at).toISOString();time.textContent=timeText(next.at,s.zone);
 const glyph={sunriseEvent:'☀↑',sunsetEvent:'☀↓',evNoon:'☀▲',moonriseEvent:'☾↑',moonsetEvent:'☾↓'}[next.kind]||'';
 const long=document.createElement('span');long.className='sr-time-next-long';long.textContent=' '+t(next.kind);
 const short=document.createElement('span');short.className='sr-time-next-short';short.setAttribute('aria-hidden','true');short.textContent=glyph+' ';
 const line=document.createElement('small');line.className='sr-time-next';line.append(short,time,long);
 button.append(line);
 button.toggleAttribute('data-p0-next-sky',!narrowScreen);button.dataset.at=time.dateTime;
 const city=placeLabel(loc);
 button.setAttribute('aria-label',t('open').replace(' →','')+'. '+t('nextSky')+(language()===3?' : ':': ')+time.textContent+' '+t(next.kind)+' · '+city);
}
let stageVisible=true;
const stageObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 const entry=entries.at(-1);
 if(!entry||!today?.contains(entry.target))return;
 stageVisible=entry.isIntersecting;
 if(stageVisible&&playing&&today.closest('.nr-route.active'))renderToday(snapshot());
}):null;
let plot;
// All horizontal positions on this chart represent civil time, not azimuth.
function installHorizon(panel){
 const svg=panel.querySelector('svg'),stage=svg.parentElement;
 if(matchMedia('(forced-colors: active)').matches)return;
 const ns=svg.namespaceURI;
 const group=document.createElementNS(ns,'g');
 group.setAttribute('aria-hidden','true');group.style.pointerEvents='none';
 group.innerHTML=`
 <defs>
  <linearGradient id="srAir" x2="0" y2="1">
   <stop stop-color="#07132a"/><stop offset=".44" stop-color="#101f40"/>
   <stop offset=".78" stop-color="#233958"/><stop offset="1" stop-color="#586484"/>
  </linearGradient>
  <linearGradient id="srEarth" x2="0" y2="1">
   <stop stop-color="#263955"/><stop offset=".38" stop-color="#11233e"/><stop offset="1" stop-color="#09132a"/>
  </linearGradient>
  <radialGradient id="srDawn">
   <stop stop-color="#fff0b5"/><stop offset=".23" stop-color="#ffb269" stop-opacity=".87"/>
   <stop offset=".65" stop-color="#ff846d" stop-opacity=".38"/><stop offset="1" stop-color="#df6691" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="srScatter">
   <stop stop-color="#fffef0" stop-opacity=".96"/><stop offset=".25" stop-color="#fff1ce" stop-opacity=".47"/>
   <stop offset="1" stop-color="#fff7da" stop-opacity="0"/>
  </radialGradient>
 </defs>
 <rect x="-420" y="-60" width="1230" height="130" fill="url(#srAir)"/>
 <g data-stars fill="#ecf6ff"></g>
 <ellipse data-dawn rx="165" ry="61" cy="52" fill="url(#srDawn)"/>
 <ellipse data-scatter rx="84" ry="46" fill="url(#srScatter)"/>
 <rect x="-420" y="51" width="1230" height="67" fill="url(#srEarth)"/>
 <polygon fill="#364462" opacity=".56" points="-420,51 -20,51 0,44 16,42 22,44 36,39 55,45 71,42 95,49 107,47 137,51 185,48 211,50 232,46 246,47 275,41 287,44 304,40 324,47 347,42 358,43 380,38 408,45 455,51 810,51 810,62 -420,62"/>
 <polygon fill="#162942" opacity=".83" points="-420,52 -8,44 18,50 41,49 75,57 104,54 117,55 149,52 172,56 203,57 233,53 261,56 280,52 302,54 338,46 352,48 374,45 406,51 810,52 810,65 -420,65"/>
 <polygon fill="url(#srEarth)" points="-420,53 -10,48 18,56 42,55 74,60 115,63 136,59 179,61 195,64 235,61 282,58 312,60 350,55 388,51 420,47 810,53 810,118 -420,118"/>
 <g data-lunar opacity="0" aria-hidden="true"><circle r="5" fill="#334564"/><path style="fill:#f2f5ff;stroke:none"/></g>`;
 const stars=group.querySelector('[data-stars]');
 // Stable texture, not a catalog or a set of constellation positions.
 let seed=821;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 // One path per magnitude band keeps the static star texture out of the layout tree.
 const bands=['','','',''];
 for(let i=0;i<94;i++){
  const x=(rand()*540-75).toFixed(1),y=(rand()*58-18).toFixed(1);
  const k=Math.floor(rand()**3*4);
  bands[k]+='M'+x+' '+y+'h.01';
 }
 bands.forEach((d,i)=>{
  const field=document.createElementNS(ns,'path');
  field.style.cssText='stroke:#ecf6ff;stroke-linecap:round;stroke-width:'+(0.6+i*.42)+';opacity:'+(0.43+i*.16)+';fill:none';
  field.setAttribute('d',d);stars.append(field);
 });
 svg.insertBefore(group,svg.querySelector('line'));
 stage.style.background='#09132a';stage.style.overflow='hidden';stage.style.isolation='isolate';
 for(const el of stage.querySelectorAll('.sr-time-title,[data-time-alt]')){el.style.position='relative';el.style.zIndex='1';}
 svg.querySelector('.sr-time-disc').style.fill='url(#srTimeDisc)';
 const stops=group.querySelectorAll('#srAir stop'),warm=group.querySelector('[data-dawn]'),haze=group.querySelector('[data-scatter]'),moon=group.querySelector('[data-lunar]');
 const smooth=(a,b,v)=>{const k=Math.max(0,Math.min(1,(v-a)/(b-a)));return k*k*(3-2*k)};
 const mix=(a,b,q)=>a.map((v,i)=>v+(b[i]-v)*q);
 const night=[[9,19,42],[12,25,56],[27,46,83],[60,79,112]];
 const dusk=[[9,19,42],[42,48,96],[141,97,142],[252,154,105]];
 const blue=[[9,19,42],[28,82,143],[88,163,212],[192,222,235]];
 let lastSky;
 const limbPath=moon.querySelector('path');
 panel.paintHorizon=(s,loc,alt,x,y)=>{
  const twilight=smooth(-15,0,alt),day=smooth(-1,17,alt);
  if(lastSky!==twilight+day){
   lastSky=twilight+day;
   stops.forEach((el,i)=>writeAttribute(el,'stop-color','rgb('+mix(mix(night[i],dusk[i],twilight),blue[i],day).map(Math.round).join(',')+')'));
  writeAttribute(stars,'opacity',1-smooth(-13,-3,alt));
   writeAttribute(warm,'opacity',twilight*(1-day));
   writeAttribute(haze,'opacity',smooth(-6,1,alt)*.79);
  }
  if(twilight>0&&day<1)writeAttribute(warm,'cx',x);
  if(alt>-6){writeAttribute(haze,'cx',x);writeAttribute(haze,'cy',y);}
  const {moon:body,limb,illum:lit}=skySample(s),ma=body?.alt;
  if(!(ma>0&&lit>0)){writeAttribute(moon,'opacity',0);return;}
  const rx=5*Math.abs(1-2*lit);
  writeAttribute(limbPath,'d','M0 -5A5 5 0 0 1 0 5A'+rx+' 5 0 0 '+(lit>.5?1:0)+' 0 -5Z');
  // Separate coincident glyphs horizontally, preserving exact altitude.
  const mx=Math.abs(Y(ma)-y)<20?x+(x<195?28:-28):x;
  writeAttribute(moon,'transform','translate('+mx+' '+Y(ma)+') rotate('+limb+')');
  writeAttribute(moon,'opacity',smooth(0,6,ma)*(1-.34*day)*smooth(0,.04,lit));

 };
}
function renderToday(s){
 const panel=today;
 if(plot?.panel!==panel||!plot.svg.isConnected){
  const svg=panel.querySelector('svg'),stage=panel.querySelector('.sr-time-stage');
  plot={panel,svg,marker:panel.querySelector('[data-time-sun]'),shade:stage.querySelector('.sr-time-shade'),
   glow:stage.querySelector('.sr-time-glow'),nowG:svg.querySelector('[data-time-nowtick]'),progress:svg.querySelector('[data-time-progress]'),
   caption:panel.querySelector('[data-time-alt]'),orbit:svg.querySelector('path[data-time-orbit]')};
 }
 const {svg,marker,shade,glow,nowG,progress,caption,orbit}=plot;
 const loc=s.loc, key=[s.start,s.end,s.zone,loc.lat,loc.lon,loc.elevation,language()].join('|');
 try{
  if(chartKey!==key){
   warmSolar();
   solarPath=Array.from({length:73},(_,i)=>{
    const f=i/72,at=s.start+(s.end-s.start)*f;
    const x=X(f).toFixed(2),y=Y(sun(at,loc)).toFixed(2);
    return {at,x,y,transform:shiftSun(x,y)};
   });
   const samples=solarPath.map((sample,i)=>(i?'L':'M')+sample.x+' '+sample.y).join(' ');
   for(const path of svg.querySelectorAll('path[data-time-orbit]'))path.setAttribute('d',samples);
   // FP569d: sunrise, noon and sunset are written on the picture (owner: pictures must explain themselves).
   let g=svg.querySelector('[data-time-labels]');if(!g){g=document.createElementNS('http://www.w3.org/2000/svg','g');g.dataset.timeLabels='';g.setAttribute('aria-hidden','true');svg.append(g);}
   g.textContent='';
   const obs=new Astronomy.Observer(loc.lat,loc.lon,loc.elevation||0),span=s.end-s.start,fx=at=>(at-s.start)/span;
   const find=(kind)=>{try{if(kind==='noon'){const h=Astronomy.SearchHourAngle('Sun',obs,0,new Date(s.start));return h?.time?.date}const r=Astronomy.SearchRiseSet('Sun',obs,kind==='rise'?+1:-1,new Date(s.start),span/DAY);return r?.date}catch{return null}};
   const mark=(at,word,y,anchor)=>{if(!at)return;const f=fx(+at);if(f<0||f>=1)return;const el=document.createElementNS('http://www.w3.org/2000/svg','text');el.setAttribute('x',X(f).toFixed(1));el.setAttribute('y',y);el.setAttribute('text-anchor',anchor||'middle');el.setAttribute('class','sr-time-label');el.textContent=word+' '+timeText(+at,s.zone);g.append(el);};
   const rise=find('rise'),set=find('set'),noon=find('noon');
   mark(rise,'↑ '+t('rise'),100);mark(set,'↓ '+t('set'),100);
   if(noon){const na=sun(+noon,loc);mark(noon,t('noon'),Math.max(10,Y(na)-14).toFixed(1));}
   prepareSolarPath(panel.querySelector('[data-time-sun]').ownerSVGElement);
   chartKey=key;
  }
  // A resume has already painted this exact instant, including its preview and caption.
  if(s.resuming&&renderToday.owner===panel&&renderToday.readyClock===key&&
     plot.at===s.at&&panel.dataset.clockMode==='selected'&&marker.dataset.at===new Date(s.at).toISOString()){
   writeAttribute(panel,'data-clock-mode',s.mode);
   if(stageVisible){
    followSolarPath(marker.ownerSVGElement,s);
    marker.toggleAttribute('data-motion-path',!!sunMotion);
   }
   updateControls(s);
   return;
  }
  plot.at=s.at;
  // A replacement ephemeris must take effect even for already prepared instants.
  const compatible=solarEngine&&solarEngine.equator===Astronomy.Equator&&solarEngine.horizon===Astronomy.Horizon&&solarEngine.observer===Astronomy.Observer;
  const buffered=compatible&&(s.mode==='playing'||s.playbackStop)?solarFrames.get(s.at):undefined;
  if(buffered)skySamples.set(s,buffered);
  const alt=skySample(s).sun.alt, fraction=(s.at-s.start)/(s.end-s.start), x=X(fraction), y=Y(alt);
  try{renderFirstSky(s,orbit.getAttribute('d'),x,y);}catch{if(firstSky)firstSky.hidden=true;}
  if(stageVisible||s.mode!=='playing'){
   panel.paintHorizon?.(s,loc,alt,x,y);
   const daylight=light(alt), twilight=Math.max(0,1-Math.abs(alt)/12);

   if(!sunMotion)marker.ownerSVGElement.style.transform=shiftSun(x.toFixed(2),y.toFixed(2));
   followSolarPath(marker.ownerSVGElement,s);
   if(marker.hasAttribute("data-motion-path")!==!!sunMotion)marker.toggleAttribute("data-motion-path",!!sunMotion);
   marker.dataset.alt=alt.toFixed(3);marker.dataset.at=new Date(s.at).toISOString();

   const alpha=Math.max(0,1-daylight-.75*twilight);
   if(plot.alpha!==alpha){shade.style.opacity=String(alpha);plot.alpha=alpha;}
   if(plot.twilight!==twilight){glow.style.opacity=String(twilight);plot.twilight=twilight;}
   if(twilight>0)glow.style.transform='translateX('+((100*x/390-50)/2).toFixed(3)+'%)';

   // FP569k (K1): «зараз» is a dashed tick; the played/selected time is the Sun itself. They coincide in «now» mode.
   if(nowG){const n=Date.now(),inDay=n>=s.start&&n<s.end;
    const display=s.mode==='now'||!inDay?'none':'';
    if(nowG.style.display!==display)nowG.style.display=display;
    if(inDay){
     // The real-time tick moves by 0.01 SVG units only every few seconds.
     const nx=X((n-s.start)/(s.end-s.start)).toFixed(2);
     if(plot.nowX!==nx){writeAttribute(nowG,'transform','translate('+nx+' 0)');plot.nowX=nx;}
     const minute=Math.floor(n/60000);
     if(plot.minute!==minute||plot.labelKey!==key){
      text(nowG.querySelector('text'),t('nowTick')+' '+timeText(n,s.zone));
      plot.minute=minute;plot.labelKey=key;
     }
    }}
   writeAttribute(progress,'stroke-dasharray',Math.max(0,fraction).toFixed(4)+' 1');
  }
  writeAttribute(panel,'data-sun',alt>=0?'above':'below');
  renderFirstSun(s,alt>=0);
  writeAttribute(panel,'data-clock-mode',s.mode);
  writeAttribute(svg,'aria-label',t(alt>=0?'sun':'below'));
  if(stageVisible||s.mode!=='playing'){

   text(caption,t(alt>=0?'sun':'below')+' · '+alt.toFixed(1).replace('.',language()===1?'.':',')+'°');
  }
 }catch{
  renderToday.readyClock=null;
  svg.querySelector('[data-lunar]')?.setAttribute('opacity','0');
  chartKey=null;
  for(const path of svg.querySelectorAll('path[data-time-orbit]'))path.removeAttribute('d');
  panel.querySelector('[data-time-sun]').style.visibility='hidden';
  panel.querySelector('[data-time-alt]').textContent=t('unavailable');
  if(firstSky)firstSky.hidden=true;
  renderFirstSun(s,null);
  return;
 }
 if((s.mode==='playing'||s.playbackStop)&&renderToday.readyClock===key&&renderToday.owner===panel){
  // The live event link must not override a paused or resumed instant.
  if(renderToday.liveLink){
   paintNextSky(panel,s,loc);
   renderToday.liveLink=false;
  }
  updateControls(s);
  return;
 }
 renderToday.readyClock=key;renderToday.owner=panel;renderToday.liveLink=s.mode==='now';
 panel.querySelector('[data-time-sun]').style.visibility='';
 text(panel.querySelector('h2'),t('title'));
 // FP569f (R-08): a saved place without a name is «Ваше місце», not an IANA identifier; the zone stays in the controls line.
 text(panel.querySelector('[data-time-place]'),placeLabel(loc));
 paintNextSky(panel,s,loc);
 updateControls(s);
}
function mount(){
 if(today?.isConnected||!window.Astronomy||!window.NRCivilTime)return;
 const overview=document.querySelector('#nrRoute-today [data-overview="today"]');
 if(!overview)return;
 today=document.createElement('section');today.className='sr-time-sun';today.dataset.skyClock='';today.dataset.placement='after-hero';
 today.setAttribute('translate','no');today.setAttribute('aria-labelledby','srTimeSunTitle');
 today.innerHTML='<div class="sr-time-stage"><span aria-hidden="true" class="sr-time-shade"></span><span aria-hidden="true" class="sr-time-lighting"><span class="sr-time-glow"></span></span><div class="sr-time-title"><div><h2 id="srTimeSunTitle"></h2><small data-time-place></small></div><button type="button" data-time-open></button></div><svg viewBox="0 0 390 106" role="img"><defs><clipPath id="srTimeAbove"><rect width="390" height="51"/></clipPath><radialGradient id="srTimeGlow"><stop stop-color="#fff3bd" stop-opacity=".95"/><stop offset=".38" stop-color="#ffbd56" stop-opacity=".65"/><stop offset="1" stop-color="#ff8d36" stop-opacity="0"/></radialGradient><radialGradient id="srTimeDisc" cx="34%" cy="32%"><stop stop-color="#fffdf0"/><stop offset=".64" stop-color="#ffe691"/><stop offset="1" stop-color="#ffa840"/></radialGradient></defs><line x1="18" y1="51" x2="372" y2="51"/><path data-time-orbit class="sr-time-orbit-night"/><path data-time-orbit clip-path="url(#srTimeAbove)" class="sr-time-orbit-day"/><path data-time-orbit data-time-progress pathLength="1" clip-path="url(#srTimeAbove)" class="sr-time-orbit-progress"/><g data-time-nowtick style="display:none"><line y1="-4" y2="58" class="sr-time-now-line"/><text y="-8" text-anchor="middle" class="sr-time-now-label"></text></g><g data-time-sun><circle r="28" class="sr-time-halo" fill="url(#srTimeGlow)"/><circle r="11" class="sr-time-disc"/><circle r="4" class="sr-time-night-cursor"/></g></svg><p data-time-alt></p></div>';
 try{installHorizon(today);}catch{window.NRDiagnostics?.record('horizon.setup','recoverable');}
 separateSun(today.querySelector('svg'),'[data-time-sun]');
 stageVisible=true;stageObserver?.disconnect();stageObserver?.observe(today.querySelector('.sr-time-stage'));
 today.querySelector('[data-time-open]').onclick=e=>{if(!place())exampleChosen=true;const at=e.currentTarget.dataset.at;if(at)selectMoment(at);window.fp434Go('panch',true);};
 updateControls=controls(today);
 // FP569d: verdict and score come first (owner decision 01.11); the Sun clock follows the day overview card.
 const hero=overview.querySelector(':scope > .nr-o-hero');
 const caution=overview.querySelector(':scope > .sr-expert-caution');
 if(caution||hero)(caution||hero).after(today);else overview.prepend(today);
 sceneDocument(today,'today');
 renderToday(snapshot());
}
function sync(){
 largeDuringPlayback=null;
 if(document.hidden||!['#today','#panch',''].includes(location.hash)||!allowed())stop();
 mount();
 if(!today?.closest('.nr-route.active'))showFirstSun(false);
 if(!document.hidden)notify();
}
// FP569k: live() exported so other views (Лінія дня) can return the one shared clock to «now».
// Coalesce clock ticks, including the final one. Panels always read the latest
// shared clock on paint. Hidden panels keep their dirty bit until entry.
const clockQueue=new Set();
let clockFrame=0;
function drainClock(){
 clockFrame=0;
 const job=clockQueue.values().next().value;
 if(!job)return;
 clockQueue.delete(job);
 try{job();}finally{if(clockQueue.size&&!clockFrame)clockFrame=requestAnimationFrame(drainClock);}
}
function watchPanelClock(selector,refresh){
 let panel=null,inView=false,dirty=false;
 function paint(){
  if(!dirty||document.hidden||!panel?.closest('#nrRoute-panch.active'))return;
  if(!inView&&!panel.contains(document.activeElement))return;
  dirty=false;refresh();
 }
 function schedule(){
  if(!dirty||(!inView&&!panel?.contains(document.activeElement)))return;
  clockQueue.add(paint);
  if(!clockFrame)clockFrame=requestAnimationFrame(drainClock);
 }
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.target===panel)inView=entry.isIntersecting;
  schedule();
 });
 window.addEventListener('sr:sky-time',()=>{
  const route=document.querySelector('#nrRoute-panch.active');
  if(!route)return;
  if(!panel?.isConnected){
   observer.disconnect();inView=false;panel=route.querySelector(selector);
   if(panel)observer.observe(panel);
  }
  dirty=true;schedule();
 });
 document.addEventListener('visibilitychange',schedule);
 document.addEventListener('focusin',e=>{if(panel?.contains(e.target))paint();});
}
const canvasSizes=new WeakMap();
function canvasSize(canvas){
 if(!window.ResizeObserver)return canvas.getBoundingClientRect();
 let size=canvasSizes.get(canvas);
 if(!size){
  size=canvas.getBoundingClientRect();
  canvasSizes.set(canvas,size);
  new ResizeObserver(entries=>{
   for(const {target,contentRect} of entries){
    if(contentRect.width&&contentRect.height)canvasSizes.set(target,contentRect);
   }
  }).observe(canvas);
 }
 return size;
}
window.SRSkyTime=Object.freeze({animationStart,sceneDocument,playbackTime,playbackMs:PLAY_MS,stepMs:STEP_MS,clockText,canvasSize,watchPanelClock,live,snapshot,skySample,preparedSky:s=>skySamples.get(s),place,cityLabel,placeLabel,cityPresets:()=>cities.map(([cityId,names,lat,lon,zone])=>({cityId,label:names[Math.max(0,language())],aliases:[...names,...({kyiv:['Kiev'],izium:['Izyum'],tromso:['Тромсьо']}[cityId]||[])],lat,lon,zone})),controls,light,timeText,selectMoment});
window.addEventListener('hashchange',sync);
function cityLabel(loc){
 const city=cities.find(([id])=>id===loc?.cityId);
 return city?city[1][Math.max(0,language())]:loc?.cityId==='device'?['Моє місце','My location','Mi ubicación','Ma position'][Math.max(0,language())]:loc?.label;
}
function placeLabel(loc){return loc?.example?t('example'):(cityLabel(loc)||t('yourPlace'));}
function mountCityPicker(){
 const box=document.getElementById('nrLocalContext');
 if(!box)return;
 let label=box.querySelector('[data-sky-city-picker]');
 if(!label){
  label=document.createElement('label');
  label.dataset.skyCityPicker='';
  label.style.cssText='display:grid;gap:6px;margin:12px 0';
  const select=document.createElement('select');
  select.style.cssText='width:100%;min-height:44px;font:inherit';
  label.append(document.createElement('span'),select);
  box.querySelector('[data-locate]').before(label);
  select.addEventListener('change',()=>{
   const city=cities.find(([id])=>id===select.value);
   if(!city)return;
   const [cityId,,lat,lon,zone]=city;
   window.NRLocalContext?.choose?.({cityId,lat,lon,zone});
  });
 }
 const title=t('chooseCity'),select=label.querySelector('select');
 if(label.firstChild.textContent!==title){
  label.firstChild.textContent=title;
  select.replaceChildren(new Option(title,''),...cities.map(([id,names])=>new Option(names[Math.max(0,language())],id)));
  select.options[0].disabled=true;
 }
 select.value=place()?.cityId||'';
}
function watchRoutes(){
 const observer=new MutationObserver(sync);
 for(const id of ['nrRoute-today','nrRoute-panch']){
  const route=document.getElementById(id);
  if(route)observer.observe(route,{attributes:true,attributeFilter:['class']});
  if(id==='nrRoute-panch'&&route){
   const picker=new MutationObserver(()=>{
    if(!document.querySelector('#nrLocalContext [data-sky-city-picker]'))mountCityPicker();
   });
   picker.observe(route,{childList:true,subtree:true});
   mountCityPicker();
  }
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchRoutes);else watchRoutes();
window.addEventListener('popstate',sync);
window.addEventListener('resize',()=>{largeDuringPlayback=null;});
window.addEventListener('nr:locale',()=>{sync();mountCityPicker();});
document.addEventListener('nr:overview-rendered',()=>{mount();mountCityPicker();});
document.addEventListener('visibilitychange',sync);
document.addEventListener('nr:location',()=>{exampleChosen=false;live();mountCityPicker();});
reduced.addEventListener('change',sync);reducedData.addEventListener('change',sync);
navigator.connection?.addEventListener('change',sync);
new MutationObserver(sync).observe(html,{attributes:true,attributeFilter:['class']});
setInterval(()=>{if(!document.hidden&&selected===null&&['#today','#panch',''].includes(location.hash))notify();},60000);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync);else sync();
// Claude 13.11: «На цій сторінці» — chips to the Sky route sections (the route is ~8800 px on a phone).
// Built from the visible h2 headings, so labels follow the current language and new sections appear by themselves.
(function skyToc(){
 const TITLE=['На цій сторінці','On this page','En esta página','Sur cette page'];
 const REFERENCE=['Докладніше про Панчангу','Panchanga reference','Más sobre el Panchanga','En savoir plus sur le Panchanga'];
 const short=s=>{const head=s.split('·')[0].trim();s=head.length<8?s.trim():head;return s.length>22?s.slice(0,21)+'…':s;};
 let timer=0,last='',previous=[];
 // A summary remains navigable when its details is closed. Offscreen layout
 // and observer delivery are not reliable indicators of section membership.
 function goToHeading(h){
  if(!h.isConnected)return;
  for(let d=h.closest('details');d;d=d.parentElement?.closest('details'))d.open=true;
  const target=h.closest('summary')||h;
  if(target===h&&!h.hasAttribute('tabindex'))h.tabIndex=-1;
  target.style.scrollMarginTop='72px';
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'start'});
 }
 function build(){
  const route=document.getElementById('nrRoute-panch');if(!route?.classList.contains('active'))return;
  const live=route.querySelector(':scope > [data-sky-live]'),evening=route.querySelector(':scope > [data-sky-evening]');
  const orrery=route.querySelector(':scope > [data-sky-orrery]');
  const local=route.querySelector(':scope > #srCivilPanel'),anchor=orrery||evening||live;
  if(anchor&&local&&anchor.nextElementSibling!==local&&!local.contains(document.activeElement))anchor.after(local);
  const guide=route.querySelector(':scope > #nrPanchGuide'),legacy=route.querySelector(':scope > #nrPanchLive');
  if(local&&guide&&!guide.contains(document.activeElement)&&!legacy?.contains(document.activeElement)){
   const extra=document.createElement('details');extra.className='sr-sky-reference';
   extra.append(document.createElement('summary'));guide.before(extra);extra.append(guide);
   if(legacy)extra.append(legacy);
  }
  const reference=route.querySelector('.sr-sky-reference > summary'),referenceLabel=REFERENCE[language()]||REFERENCE[0];
  if(reference&&reference.textContent!==referenceLabel)reference.textContent=referenceLabel;
  if(!route.classList.contains('active'))return;
  readHeads(route);
 }
 function readHeads(route){
  const heads=[...route.querySelectorAll('h2')].filter(h=>h.textContent.trim()&&!h.closest('.sr-sky-toc,.sr-sky-reference,[hidden],[inert],[aria-hidden=true],.sr-civil-enabled .nr-scene[data-scene=panch]'));
  const sig=heads.map(h=>h.textContent.trim()).join('|')+language();
  let nav=route.querySelector(':scope > .sr-sky-toc');
  if(heads.length<3){nav?.remove();last='';return;}
  if(nav&&sig===last&&heads.length===previous.length&&heads.every((h,i)=>h===previous[i]))return;
  last=sig;previous=heads;
  if(!nav){nav=document.createElement('nav');nav.className='sr-sky-toc';nav.setAttribute('translate','no');route.prepend(nav);}
  nav.setAttribute('aria-label',TITLE[language()]||TITLE[0]);nav.replaceChildren();
  const label=document.createElement('span');label.textContent=TITLE[language()]||TITLE[0];nav.append(label);
  heads.forEach((h,i)=>{if(!h.id)h.id='srSkySec'+i;const b=document.createElement('button');b.type='button';b.textContent=short(h.textContent.trim());
   b.setAttribute('aria-label',h.textContent.trim());
   b.onclick=()=>goToHeading(h);nav.append(b);});
 }
 // Throttle, not debounce: the live sky keeps mutating the route, a debounce would never fire.
 const soon=()=>{if(timer)return;timer=setTimeout(()=>{timer=0;build();},600);};
 const style=document.createElement('style');style.id='srSkyTocStyle';
 style.textContent='html body .sr-sky-toc{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 12px;padding:0}html body .sr-sky-toc span{width:100%;font:600 11px/1.3 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#aebbd6}html body .sr-sky-toc button{min-height:44px!important;min-width:0!important;width:auto!important;padding:4px 11px!important;border-radius:999px!important;border:1px solid rgba(242,196,107,.5)!important;background:rgba(12,20,40,.82)!important;color:#f4ead2!important;font:600 12.5px/1.2 system-ui,sans-serif!important;box-shadow:none!important;cursor:pointer;max-width:100%;overflow-wrap:anywhere}html body .sr-sky-toc button:hover{border-color:#f2c46b!important}html body .sr-sky-toc button:focus-visible{outline:3px solid #f2c46b;outline-offset:2px}';
 style.textContent+=' .nr-sky-expand>summary,.sr-sky-reference>summary{display:flex;align-items:center;gap:.65rem;min-height:44px;cursor:pointer}.nr-sky-expand>summary::before,.sr-sky-reference>summary::before{content:"+";color:#f2c46b;font-weight:700}.nr-sky-expand[open]>summary::before,.sr-sky-reference[open]>summary::before{content:"−"}.nr-sky-expand>summary:focus-visible,.sr-sky-reference>summary:focus-visible{outline:2px solid #f2c46b;outline-offset:3px}.sr-sky-reference{padding:0 14px;margin:12px 0;border:1px solid var(--nr-line);border-radius:14px}';
 style.textContent+=`
 html body .sr-sky-toc{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,136px),1fr));gap:8px}
 html body .sr-sky-toc span{grid-column:1/-1}
 html body .sr-sky-toc button[type=button]{display:flex;align-items:center;justify-content:space-between;gap:4px;text-align:start;line-height:1.3!important;border-radius:13px!important;padding:7px 9px!important;background:linear-gradient(125deg,#203454,#12203b)!important;color:#f1f6ff!important;border:1px solid #58749a!important}
 html body .sr-sky-toc button[type=button]::after{content:"";width:6px;height:6px;flex:none;border-right:2px solid #9ddfff;border-bottom:2px solid #9ddfff;transform:rotate(45deg);margin:0 3px 3px}
 html body .sr-sky-toc button[type=button]:is(:hover,:focus-visible,:active){border-color:#9ddfff!important;background:#23446b!important}
 @media(prefers-reduced-motion:no-preference){
 html:not(.nr-design-motion-off) body .sr-sky-toc button[type=button]::after{transition:transform 140ms ease-out}
 html:not(.nr-design-motion-off) body .sr-sky-toc button[type=button]:active::after{transform:translateY(3px) rotate(45deg)}
 }
 @media(max-width:700px),(max-width:900px) and (max-height:500px){
  #nrRoute-panch #panchCard,#nrRoute-panch #panchCard *{min-width:0;overflow-wrap:anywhere}
  #nrRoute-panch #panchCard :is(.flex,.pbt-row,[style*="display:flex"]){flex-wrap:wrap!important}
  #nrRoute-panch #panchCard :is(span,td,th){white-space:normal!important;max-width:100%}
  #nrRoute-panch #panchGrid table{width:100%;table-layout:fixed}
  #nrRoute-panch #panchUpcomingList>div{display:grid!important;grid-template-columns:max-content minmax(0,1fr);align-items:start!important;gap:4px 8px!important}
  #nrRoute-panch #panchUpcomingList>div>span:nth-child(n+2){grid-column:2;margin-left:0!important;text-align:start!important}
 }
 @media(forced-colors:active){html body .sr-sky-toc button[type=button]::after{border-color:ButtonText}}
 `;
 if(!document.getElementById('srSkyTocStyle'))document.head.append(style);
 // The route node is created later by the shell; watch the body (throttled) instead of a missing node.
 const start=()=>{
  function watch(){
   const route=document.getElementById('nrRoute-panch');
   if(!route)return false;
   new MutationObserver(records=>{
    if(!route.classList.contains('active'))return;
    for(const r of records){
     const parent=r.target.nodeType===1?r.target:r.target.parentElement;
     if(parent===route||parent?.closest('h2')){soon();return;}
     for(const node of [...r.addedNodes,...r.removedNodes]){
      if(node.nodeType===1&&(node.matches('h2')||node.querySelector('h2'))){soon();return;}
     }
    }
   }).observe(route,{childList:true,subtree:true,characterData:true});
   route.addEventListener('toggle',soon,true);soon();return true;
  }
  if(!watch()){const found=new MutationObserver(()=>{if(watch())found.disconnect();});found.observe(document.body,{childList:true,subtree:true});}
 };
 addEventListener('hashchange',soon);addEventListener('sr:sky-open',soon);document.addEventListener('nr:language',soon);
 document.addEventListener('focusout',e=>{if(e.target.closest?.('#nrRoute-panch'))soon();});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
})();

if(typeof window!=="undefined"){
// the Sun, Mars, Jupiter and Saturn on lanes in the classical (Chaldean) order; each at its sidereal longitude
// (Swiss Lahiri, SkyRhythmLunar), so the sign on the ring equals the sign used by the panchanga. R marks apparent
// retrograde motion. The camera is fixed so movement represents the shared sky clock.
(function(){
'use strict';
const BODIES=['Moon','Mercury','Venus','Sun','Mars','Jupiter','Saturn'];
const COLOR={Moon:'#e9e6dc',Mercury:'#b9b4a8',Venus:'#f4e3b5',Sun:'#ffd36b',Mars:'#e2775d',Jupiter:'#e8c79a',Saturn:'#d9c38a'};
const SIZE={Moon:6,Mercury:4,Venus:5.5,Sun:9,Mars:4.5,Jupiter:7.5,Saturn:6.5};
const W={
 uk:{title:'Світила навколо Землі',lead:'Де Сонце, Місяць і планети зараз: напрямок із Землі та знак, у якому кожне стоїть. Знаки сидеричні (Лахірі), як у панчанзі. R — ретроградний рух: з Землі здається, що планета йде назад.',
  names:{Moon:'Місяць',Mercury:'Меркурій',Venus:'Венера',Sun:'Сонце',Mars:'Марс',Jupiter:'Юпітер',Saturn:'Сатурн'},
  signs:['Овен','Телець','Близнюки','Рак','Лев','Діва','Терези','Скорпіон','Стрілець','Козоріг','Водолій','Риби'],retro:'ретроградний',earth:'Земля',moment:'Момент',note:'Відстані не в масштабі: кожне світило на своїй доріжці за давнім порядком від Місяця до Сатурна.',chart:'Світила навколо Землі: '},
 en:{title:'The sky around the Earth',lead:'Where the Sun, the Moon and the planets are now: the direction from the Earth and the sign each one is in. Signs are sidereal (Lahiri), as in the panchanga. R marks retrograde motion: seen from the Earth the planet appears to move backwards.',
  names:{Moon:'Moon',Mercury:'Mercury',Venus:'Venus',Sun:'Sun',Mars:'Mars',Jupiter:'Jupiter',Saturn:'Saturn'},
  signs:['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'],retro:'retrograde',earth:'Earth',moment:'Moment',note:'Distances are not to scale: each body has its own lane in the classical order from the Moon to Saturn.',chart:'Bodies around the Earth: '},
 es:{title:'El cielo alrededor de la Tierra',lead:'Dónde están ahora el Sol, la Luna y los planetas: la dirección desde la Tierra y el signo de cada uno. Los signos son siderales (Lahiri), como en el panchanga. R indica movimiento retrógrado: desde la Tierra el planeta parece retroceder.',
  names:{Moon:'Luna',Mercury:'Mercurio',Venus:'Venus',Sun:'Sol',Mars:'Marte',Jupiter:'Júpiter',Saturn:'Saturno'},
  signs:['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'],retro:'retrógrado',earth:'Tierra',moment:'Momento',note:'Las distancias no están a escala: cada astro tiene su carril en el orden clásico de la Luna a Saturno.',chart:'Astros alrededor de la Tierra: '},
 fr:{title:'Le ciel autour de la Terre',lead:'Où se trouvent maintenant le Soleil, la Lune et les planètes : la direction depuis la Terre et le signe de chacun. Les signes sont sidéraux (Lahiri), comme dans le panchanga. R indique le mouvement rétrograde : vue de la Terre, la planète semble reculer.',
  names:{Moon:'Lune',Mercury:'Mercure',Venus:'Vénus',Sun:'Soleil',Mars:'Mars',Jupiter:'Jupiter',Saturn:'Saturne'},
  signs:['Bélier','Taureau','Gémeaux','Cancer','Lion','Vierge','Balance','Scorpion','Sagittaire','Capricorne','Verseau','Poissons'],retro:'rétrograde',earth:'Terre',moment:'Moment',note:'Les distances ne sont pas à l’échelle : chaque astre a son couloir dans l’ordre classique de la Lune à Saturne.',chart:'Astres autour de la Terre : '}
};
const words=()=>W[window.NRLocale?.language]||W.uk;
const norm=x=>((x%360)+360)%360;
function state(){
 const L=window.SkyRhythmLunar,snap=window.SRSkyTime?.snapshot?.();if(!L?.bodyLongitude)return null;
 const at=snap&&snap.mode!=='now'?snap.at:Date.now(),out=[];
 for(const b of BODIES){try{const lon=norm(L.bodyLongitude(at,b));const later=norm(L.bodyLongitude(at+6*3600000,b));let d=later-lon;if(d>180)d-=360;if(d<-180)d+=360;out.push({body:b,lon,retro:b!=='Sun'&&b!=='Moon'&&d<0});}catch(_){return null;}}
 return {at,bodies:out};
}
const labelWidths=new Map();
document.fonts?.addEventListener?.('loadingdone',()=>labelWidths.clear());
function compactLabels(items,g,w,width,height){
 const pad=4,gap=5,labelHeight=17;
 g.font='600 11px system-ui';
 const labels=items.map(item=>{
  const text=w.names[item.body]+(item.retro?' R':'');
  if(!labelWidths.has(text))labelWidths.set(text,Math.ceil(g.measureText(text).width)+2*pad);
  return {item,text,width:labelWidths.get(text)};
 }).sort((a,b)=>a.item.p.y-b.item.p.y);
 const groups=[labels.slice(0,3),labels.slice(3)];
 groups.forEach((group,side)=>{
  group.sort((a,b)=>a.item.p.x-b.item.p.x);
  const total=group.reduce((sum,label)=>sum+label.width,0)+gap*(group.length-1);
  const mid=Math.ceil(group.length/2);
  const rows=total<=width-2*pad?[group]:[group.slice(0,mid),group.slice(mid)];
  rows.forEach((row,index)=>{
   // Keep the names ordered like their bodies and reserve space for neighbours.
   let right=width-pad;
   for(const label of row.slice().reverse()){
    label.left=Math.min(label.item.p.x-label.width/2,right-label.width);
    right=label.left-gap;
   }
   let left=pad;
   for(const label of row){
    label.left=Math.max(left,label.left);
    left=label.left+label.width+gap;
    label.top=side?height-pad-labelHeight-index*(labelHeight+gap):pad+index*(labelHeight+gap);
    label.edge=side?label.top:label.top+labelHeight;
   }
  });
 });
 return labels;
}
function draw(canvas,s){
 const r=window.SRSkyTime.canvasSize(canvas),dpr=Math.min(2,devicePixelRatio||1),Wd=Math.max(1,Math.round(r.width)),H=Math.max(1,Math.round(r.height));
 if(canvas.width!==Math.round(Wd*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(Wd*dpr);canvas.height=Math.round(H*dpr);}
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,Wd,H);
 const w=words(),cx=Wd/2,cy=H*0.5,R=Math.min(Wd*0.37,H*0.78),tilt=0.5;
 const proj=(deg,rad)=>{const a=(deg-90)*Math.PI/180;return {x:cx+Math.cos(a)*rad,y:cy+Math.sin(a)*rad*tilt,z:Math.sin(a)};};
 // background stars
 let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<Math.round(Wd*H/1800);i++){g.globalAlpha=.25+.5*rnd();g.fillStyle='#fff';g.fillRect(rnd()*Wd,rnd()*H,1,1);}g.globalAlpha=1;
 const items=s.bodies.map(o=>{const i=BODIES.indexOf(o.body),rad=R*(0.24+i*0.105),p=proj(o.lon,rad);return {...o,p,rad};}).sort((a,b)=>a.p.z-b.p.z);
 const compact=Wd<=360?compactLabels(items,g,w,Wd,H):null;
 if(compact){
  g.globalAlpha=.65;
  for(const {item,left,width,edge} of compact){
   g.strokeStyle=COLOR[item.body];g.lineWidth=1;g.beginPath();g.moveTo(item.p.x,item.p.y);g.lineTo(left+width/2,edge);g.stroke();
  }
  g.globalAlpha=1;
 }
 // zodiac ring: 12 sidereal signs (sign i spans i*30..i*30+30)
 const rIn=R*0.95,rOut=R*1.025,boxes=[];
 for(let i=0;i<12;i++){
  g.beginPath();for(let d=0;d<=30;d+=3){const p=proj(i*30+d,rOut);d?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);}for(let d=30;d>=0;d-=3){const p=proj(i*30+d,rIn);g.lineTo(p.x,p.y);}g.closePath();
  g.fillStyle=i%2?'rgba(91,151,173,.10)':'rgba(185,177,143,.16)';g.fill();
  g.strokeStyle='rgba(150,184,191,.25)';g.lineWidth=.7;g.stroke();
  const m=proj(i*30+15,R*1.2);
  g.fillStyle=m.z>0?'#e4edf7':'#bacbdc';g.font='500 10px system-ui';g.textAlign='center';
  const tw=g.measureText(w.signs[i]).width/2,x=Math.min(Wd-tw-2,Math.max(tw+2,m.x));
  g.fillText(w.signs[i],x,m.y+4);
  boxes.push([x-tw-3,m.y-6,x+tw+3,m.y+7]);
 }
 // lanes
 BODIES.forEach((b,i)=>{const rad=R*(0.24+i*0.105);g.beginPath();for(let d=0;d<=360;d+=4){const p=proj(d,rad);d?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);}g.strokeStyle='rgba(132,180,197,.24)';g.lineWidth=1;g.stroke();});
 // Earth
 const eg=g.createRadialGradient(cx-3,cy-3,1,cx,cy,11);eg.addColorStop(0,'#9fd3ff');eg.addColorStop(.6,'#2d6fbf');eg.addColorStop(1,'#123a6b');g.fillStyle=eg;g.beginPath();g.arc(cx,cy,10,0,Math.PI*2);g.fill();
 g.fillStyle='rgba(220,235,255,.9)';g.font='500 10px system-ui';g.textAlign='center';g.fillText(w.earth,cx,cy+24);
 // bodies, far side first
 for(const o of items){
  const {x,y,z}=o.p,size=SIZE[o.body]*(z>0?1.08:0.9);
  g.strokeStyle='rgba(255,255,255,.12)';g.beginPath();g.moveTo(cx,cy);g.lineTo(x,y);g.stroke();
  if(o.body==='Sun'){const glow=g.createRadialGradient(x,y,0,x,y,28);glow.addColorStop(0,'rgba(255,225,140,.9)');glow.addColorStop(1,'rgba(255,200,100,0)');g.fillStyle=glow;g.beginPath();g.arc(x,y,28,0,Math.PI*2);g.fill();}
  const grad=g.createRadialGradient(x-size*.35,y-size*.35,size*.2,x,y,size);grad.addColorStop(0,'#fff');grad.addColorStop(.35,COLOR[o.body]);grad.addColorStop(1,'rgba(20,24,50,.95)');
  g.fillStyle=grad;g.beginPath();g.arc(x,y,size,0,Math.PI*2);g.fill();
  if(o.body==='Saturn'){g.strokeStyle='rgba(230,210,150,.8)';g.lineWidth=1.2;g.beginPath();g.ellipse(x,y,size*1.8,size*.55,-.3,0,Math.PI*2);g.stroke();}
  o.size=size;
 }
 if(compact){
  g.font='600 11px system-ui';g.textAlign='left';
  for(const {text,left,top,width} of compact){
   g.fillStyle='#081526';g.fillRect(left,top,width,17);
   g.fillStyle='#fff';g.fillText(text,left+4,top+12);
  }
  return;
 }
 // labels: try above, below, right, left of each body; skip boxes already taken
 g.font='600 11px system-ui';g.textAlign='left';const ew=g.measureText(w.earth).width;boxes.push([cx-ew/2-2,cy+13,cx+ew/2+2,cy+27]);
 for(const o of [...items].sort((a,b)=>b.p.z-a.p.z)){
  const text=w.names[o.body]+(o.retro?' R':''),tw=g.measureText(text).width,{x,y}=o.p,s=o.size;
  const tries=[[x-tw/2,y-s-16],[x-tw/2,y+s+4],[x+s+4,y-6],[x-s-4-tw,y-6],[x-tw/2,y-s-30],[x-tw/2,y+s+18]];
  const pick=tries.find(([left,top])=>left>=3&&left+tw+3<=Wd&&top>=3&&top+16<=H&&
   !boxes.some(([x1,y1,x2,y2])=>left-3<x2&&left+tw+3>x1&&top-2<y2&&top+15>y1));
  if(!pick)continue; // The complete, accessible legend remains visible below the canvas.
  const [left,top]=pick;
  boxes.push([left-3,top-2,left+tw+3,top+15]);
  g.strokeStyle='rgba(203,221,233,.40)';g.beginPath();g.moveTo(x,y);g.lineTo(left+tw/2,top+7);g.stroke();
  g.fillStyle='#081526';g.fillRect(left-3,top-2,tw+6,17);g.fillStyle='#fff';g.fillText(text,left,top+11);
 }
}
function render(host){
 const s=state(),w=words();if(!s){host.hidden=true;return;}host.hidden=false;
 const canvas=host.querySelector('canvas'),list=host.querySelector('ul');
 const label=w.chart+s.bodies.map(o=>w.names[o.body]+' — '+w.signs[Math.floor(o.lon/30)]+(o.retro?' ('+w.retro+')':'')).join('; ');
 if(canvas.getAttribute('aria-label')!==label)canvas.setAttribute('aria-label',label);
 while(list.childElementCount>s.bodies.length)list.lastElementChild.remove();
 for(const [index,o] of s.bodies.entries()){
  let li=list.children[index];
  if(!li){
   li=document.createElement('li');
   const dot=document.createElement('span');dot.className='sr-or-dot';
   li.append(dot,document.createElement('b'),document.createTextNode(''));list.append(li);
  }
  if(li.dataset.body!==o.body){li.dataset.body=o.body;li.firstElementChild.style.background=COLOR[o.body];}
  const title=li.lastElementChild;
  if(title.textContent!==w.names[o.body])title.textContent=w.names[o.body];
  const info=' '+w.signs[Math.floor(o.lon/30)]+' '+Math.floor(o.lon%30)+'°'+(o.retro?' · R ('+w.retro+')':'');
  if(li.lastChild.data!==info)li.lastChild.data=info;
 }
 for(const [selector,value] of [['h3',w.title],['.sr-or-lead',w.lead],['.sr-or-note',w.note]]){
  const element=host.querySelector(selector);
  if(element.textContent!==value)element.textContent=value;
 }
 canvas.dataset.at=new Date(s.at).toISOString();
 if(!document.hidden&&host.closest('.nr-route.active'))draw(canvas,s);
}
function mount(){
 const route=document.getElementById('nrRoute-panch');if(!route?.classList.contains('active'))return;
 const anchor=route.querySelector(':scope > section.nr-sky');if(!anchor)return;
 const liveSection=route.querySelector(':scope > [data-sky-evening]')||route.querySelector(':scope > [data-sky-live]');
 let host=route.querySelector(':scope > [data-sky-orrery]');
 if(!host){host=document.createElement('section');host.className='nr-card sr-orrery';host.dataset.skyOrrery='';host.setAttribute('translate','no');host.setAttribute('aria-labelledby','srOrreryTitle');
  host.innerHTML='<h3 id="srOrreryTitle"></h3><p class="sr-or-lead"></p><canvas role="img"></canvas><ul class="sr-or-list"></ul><p class="sr-or-note"></p>';}
 if(liveSection && liveSection.nextElementSibling!==host)liveSection.after(host);
 else if(!host.isConnected)anchor.after(host);
 render(host);
}
let pending=0;const soon=()=>{if(pending)return;pending=requestAnimationFrame(()=>{pending=0;try{mount();}catch(_){}});};
window.SRSkyTime.watchPanelClock('[data-sky-orrery]',soon);addEventListener('hashchange',soon);document.addEventListener('nr:language',soon);(()=>{const r=()=>document.getElementById('nrRoute-panch');const o=new MutationObserver(()=>{if(r()?.classList.contains('active'))soon();});let n=0;const go=()=>{const el=r();if(el){o.observe(el,{attributes:true,attributeFilter:['class'],childList:true});soon();}else if(n++<60)setTimeout(go,250);};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go,{once:true}):go();})();addEventListener('resize',soon);
document.addEventListener('visibilitychange',soon);setInterval(()=>{if(document.querySelector('#nrRoute-panch.active'))soon();},60000);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',soon);else soon();
})();

// on first view the phase grows from the new Moon to the real phase (once, never with reduced motion).
// Orientation is the northern-hemisphere convention (waxing lit on the right); the horizon view keeps the exact angle.
(function(){
'use strict';
const T={uk:{title:'Місяць',lit:'освітлено',waxing:'росте',waning:'спадає',next:'Далі',q:['молодик','перша чверть','повня','остання чверть'],note:'Вигляд для північної півкулі: зростаючий Місяць освітлений праворуч.',noteS:'Вигляд для південної півкулі: зростаючий Місяць освітлений ліворуч.'},
 en:{title:'The Moon',lit:'lit',waxing:'waxing',waning:'waning',next:'Next',q:['new Moon','first quarter','full Moon','last quarter'],note:'Northern-hemisphere view: the waxing Moon is lit on the right.',noteS:'Southern-hemisphere view: the waxing Moon is lit on the left.'},
 es:{title:'La Luna',lit:'iluminada',waxing:'creciente',waning:'menguante',next:'Después',q:['luna nueva','cuarto creciente','luna llena','cuarto menguante'],note:'Vista del hemisferio norte: la Luna creciente se ilumina a la derecha.',noteS:'Vista del hemisferio sur: la Luna creciente se ilumina a la izquierda.'},
 fr:{title:'La Lune',lit:'éclairée',waxing:'croissante',waning:'décroissante',next:'Ensuite',q:['nouvelle lune','premier quartier','pleine lune','dernier quartier'],note:'Vue de l’hémisphère nord : la Lune croissante est éclairée à droite.',noteS:'Vue de l’hémisphère sud : la Lune croissante est éclairée à gauche.'}};
const words=()=>T[window.NRLocale?.language]||T.uk;
let intro=false,raf=0,quarterCache=null,whenFormat=null,whenKey='';
function mount(){
 const route=document.getElementById('nrRoute-panch'),A=window.Astronomy;if(!route?.classList.contains('active')||!A||!window.NRMoonGL)return;
 const anchor=route.querySelector(':scope > section.sr-mm');if(!anchor)return;
 let host=route.querySelector(':scope > [data-moon-hero]');
 if(!host){host=document.createElement('section');host.className='nr-card sr-moon-hero';host.dataset.moonHero='';host.setAttribute('translate','no');host.setAttribute('aria-labelledby','srMoonHeroTitle');
  host.innerHTML='<div class="sr-mh-art"><canvas role="img"></canvas></div><div class="sr-mh-text"><h3 id="srMoonHeroTitle"></h3><p class="sr-mh-big"></p><p class="sr-mh-next"></p><p class="sr-mh-note"></p></div>';}
 if(!host.isConnected)anchor.before(host);
 const w=words(),snap=window.SRSkyTime?.snapshot?.(),at=new Date(snap&&snap.mode!=='now'?snap.at:Date.now());
 const ill=A.Illumination('Moon',at),phase=A.MoonPhase(at),waxing=phase<180,pct=Math.round(ill.phase_fraction*100);
 // The next quarter is identical for every instant before it. Search again after it or on a seek back.
 const ms=+at;
 if(!(quarterCache&&quarterCache.engine===A&&ms>=quarterCache.from&&ms<quarterCache.until)){const found=A.SearchMoonQuarter(at);quarterCache={engine:A,from:ms,until:+found.time.date,q:found};}
 const q=quarterCache.q,zone=snap?.loc?.zone||'Europe/Kyiv',locale=window.NRLocale?.locale||'uk-UA';
 if(whenKey!==locale+'|'+zone){whenFormat=new Intl.DateTimeFormat(locale,{timeZone:zone,day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});whenKey=locale+'|'+zone;}
 const when=whenFormat.format(q.time.date);
 const put=(selector,value)=>{const el=host.querySelector(selector);if(el.textContent!==value)el.textContent=value;};
 put('h3',w.title);
 put('.sr-mh-big',pct+' % '+w.lit+' · '+(waxing?w.waxing:w.waning));
 put('.sr-mh-next',w.next+': '+w.q[q.quarter]+' · '+when);
 const south=Number(snap?.loc?.lat)<0;
 put('.sr-mh-note',south?w.noteS:w.note);
 const canvas=host.querySelector('canvas'),label=w.title+': '+pct+' % '+w.lit+', '+(waxing?w.waxing:w.waning);
 if(canvas.getAttribute('aria-label')!==label)canvas.setAttribute('aria-label',label);
 // limb = position angle of the bright limb (north through east, as in sky_live): 270° lit on the right, 90° on the left
 const limb=waxing!==south?270:90,target=ill.phase_angle;
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('nr-design-motion-off');
 cancelAnimationFrame(raf);
 const paint=pa=>window.NRMoonGL.draw(canvas,{phaseAngle:pa,limb,size:220});
 if(intro||still||!route.classList.contains('active')){paint(target);intro=intro||route.classList.contains('active');return;}
 intro=true;const t0=performance.now(),D=1600;
 const step=t=>{const k=Math.min(1,(t-t0)/D),e=1-Math.pow(1-k,3);paint(180-(180-target)*e);if(k<1)raf=requestAnimationFrame(step);};
 raf=requestAnimationFrame(step);
}
let pending=0;const soon=()=>{if(pending)return;pending=requestAnimationFrame(()=>{pending=0;try{mount();}catch(_){}});};
window.SRSkyTime.watchPanelClock('[data-moon-hero]',soon);addEventListener('hashchange',soon);document.addEventListener('nr:language',soon);(()=>{const r=()=>document.getElementById('nrRoute-panch');const o=new MutationObserver(()=>{if(r()?.classList.contains('active'))soon();});let n=0;const go=()=>{const el=r();if(el){o.observe(el,{attributes:true,attributeFilter:['class'],childList:true});soon();}else if(n++<60)setTimeout(go,250);};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go,{once:true}):go();})();
setInterval(()=>{if(document.querySelector('#nrRoute-panch.active'))soon();},60000);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',soon);else soon();
})();

(()=>{'use strict';
const D2R=Math.PI/180,SLOT=3*3600000,POLE={lat:80.8,lon:-72.8};
const T=(uk,en,es,fr)=>({uk,en,es,fr})[window.NRLocale?.language||'uk']??en;
const boundary=kp=>66.5-2*kp;
const tone=kp=>kp>=5?'storm':kp>=4?'active':kp>=3?'unsettled':'quiet';
function magLat(lat,lon){const s=Math.sin(lat*D2R)*Math.sin(POLE.lat*D2R)+Math.cos(lat*D2R)*Math.cos(POLE.lat*D2R)*Math.cos((lon-POLE.lon)*D2R);return Math.asin(Math.max(-1,Math.min(1,s)))/D2R;}
function fromPole(colat,bearing,sign){
 const p=sign*POLE.lat*D2R,d=colat*D2R,b=bearing*D2R,la=Math.asin(Math.sin(p)*Math.cos(d)+Math.cos(p)*Math.sin(d)*Math.cos(b));
 const lo=(POLE.lon+(sign<0?180:0))*D2R+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(p),Math.cos(d)-Math.sin(p)*Math.sin(la));return [la/D2R,lo/D2R];}
function sun(ms){const d=new Date(ms),doy=(ms-Date.UTC(d.getUTCFullYear(),0,1))/864e5,h=d.getUTCHours()+d.getUTCMinutes()/60;
 return {dec:-23.44*Math.cos(2*Math.PI*(doy+10)/365),lon:(12-h)*15};}
const elev=(lat,lon,s)=>Math.sin(lat*D2R)*Math.sin(s.dec*D2R)+Math.cos(lat*D2R)*Math.cos(s.dec*D2R)*Math.cos((lon-s.lon)*D2R);
let state={reading:null,error:false,at:0,sel:null},raf=0,shown=null,grown=false,introAt=0,nightCache=null,ovalCache=null;
function place(){const snap=window.SRSkyTime?.snapshot?.(),l=snap?.loc;const kyiv=T('Київ','Kyiv','Kiev','Kyiv');return l&&Number.isFinite(l.lat)?{lat:l.lat,lon:l.lon,zone:l.zone||'Europe/Kyiv',name:window.SRSkyTime?.placeLabel?.(l)||window.SRSkyTime?.cityLabel?.(l)||l.label||(Math.abs(l.lat-50.45)<.1&&Math.abs(l.lon-30.52)<.1?kyiv:T('Ваше місце','Your place','Su lugar','Votre lieu'))}:{lat:50.45,lon:30.52,zone:'Europe/Kyiv',name:T('Київ','Kyiv','Kiev','Kyiv')};}
function load(){
 const api=window.NRThreeDayForecast;if(!api?.archivedDayIntervals||Date.now()-state.at<10*60000)return;
 state.at=Date.now();api.archivedDayIntervals().then(r=>{state.reading=r;state.error=false;soon();},()=>{state.reading=null;state.error=true;soon();});
}
function rows(){const now=Date.now(),cur=Math.floor(now/SLOT)*SLOT,out=[];for(let k=-2;k<6;k++){const s=cur+k*SLOT,r=state.reading&&now-state.reading.at<=6*3600000&&now<=state.reading.validThrough?state.reading.slots.get(s):null;out.push({start:s,kp:r?r.kp:null,state:r?.state||null,now:k===0});}return out;}
function draw(canvas,kpShown,t,loc,ms){
 const g=canvas.getContext('2d'),r=window.SRSkyTime.canvasSize(canvas),dpr=Math.min(2,devicePixelRatio||1),W=Math.max(1,r.width),H=Math.max(1,r.height);
 if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);}
 g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
 const cx=W/2,cy=H/2,R=Math.min(W,H)*.46,sign=magLat(loc.lat,loc.lon)<0?-1:1;
 const EDGE=Math.min(35,sign*loc.lat-4);
 const pole=sign<0?T('Південний полюс','South Pole','Polo Sur','Pôle Sud'):T('Північний полюс','North Pole','Polo Norte','Pôle Nord');
 const P=(lat,lon)=>{const rr=(90-sign*lat)/(90-EDGE)*R,a=sign*lon*D2R;return [cx+rr*Math.sin(a),cy+rr*Math.cos(a)];};
 // stars
 for(let i=0;i<70;i++){const x=(i*97.3%W),y=(i*57.1%H),a=.25+.25*Math.sin(t*1.1+i);g.fillStyle='rgba(255,255,255,'+a+')';g.fillRect(x,y,1.2,1.2);}
 // globe
 const gl=g.createRadialGradient(cx,cy,R*.1,cx,cy,R);gl.addColorStop(0,'#3a86d6');gl.addColorStop(1,'#16508f');g.fillStyle=gl;g.beginPath();g.arc(cx,cy,R,0,7);g.fill();
 // night side from the real Sun position (cached per minute on a small grid)
 const s=sun(ms),key=[Math.floor(ms/60000),sign,EDGE].join('|');
 if(!nightCache||nightCache.key!==key){const N=140,c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d'),img=x.createImageData(N,N);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const dx=(i+.5)/N*2-1,dy=(j+.5)/N*2-1,rr=Math.hypot(dx,dy);if(rr>1)continue;const lat=sign*(90-rr*(90-EDGE)),lon=sign*Math.atan2(dx,dy)/D2R,e=elev(lat,lon,s),k=4*(j*N+i);
   const a=e< -.1?.78:e<.05?.78*(.05-e)/.15:0;img.data[k]=3;img.data[k+1]=6;img.data[k+2]=24;img.data[k+3]=Math.round(a*255);}
  x.putImageData(img,0,0);nightCache={key,c};}
 g.drawImage(nightCache.c,cx-R,cy-R,R*2,R*2);
 // graticule
 g.strokeStyle='rgba(170,200,255,.18)';g.lineWidth=1;g.font='600 10px system-ui,sans-serif';g.fillStyle='rgba(190,210,255,.55)';g.textAlign='center';
 for(const lat of [40,50,60,70,80]){const rr=(90-lat)/(90-EDGE)*R;g.beginPath();g.arc(cx,cy,rr,0,7);g.stroke();if(lat<=60)g.fillText((sign*lat)+'°',cx,cy-rr-3);}
 for(let lon=0;lon<360;lon+=30){const [x,y]=P(sign*EDGE,lon);g.beginPath();g.moveTo(cx,cy);g.lineTo(x,y);g.stroke();}
 g.strokeStyle='rgba(170,200,255,.45)';g.beginPath();g.arc(cx,cy,R,0,7);g.stroke();
 // aurora oval
 if(kpShown!==null){
  const B=boundary(kpShown),kq=Math.max(0,kpShown),width=4+kq*.9,power=.35+kq/9*.65;
  g.save();g.beginPath();g.arc(cx,cy,R,0,7);g.clip();g.globalCompositeOperation='lighter';
  // Geometry and solar shading persist until the map or the oval changes.
  const ovalKey=[key,W,H,dpr,kpShown].join('|');
  if(ovalCache?.key!==ovalKey||ovalCache.g!==g){
   const rays=[];
   for(let b=0;b<360;b+=2){
    const [la,lo]=fromPole(90-B-width/2,b,sign),[x,y]=P(la,lo),night=Math.max(0,Math.min(1,.5-elev(la,lo,s)*2.5));
    const [la2,lo2]=fromPole(90-B,b,sign),[x2,y2]=P(la2,lo2),[la3,lo3]=fromPole(90-B-width,b,sign),[x3,y3]=P(la3,lo3);
    const cg=g.createLinearGradient(x2,y2,x3,y3);
    cg.addColorStop(0,'rgb(90,255,160)');cg.addColorStop(.55,'rgba(120,255,190,.6)');cg.addColorStop(1,'rgba(200,90,255,.35)');
    const path=new Path2D();path.moveTo(x2,y2);path.lineTo(x3,y3);
    rays.push({phase:b*D2R,base:power*(.25+.75*night),path,cg,dot:b%6===0,x,y});
   }
   ovalCache={key:ovalKey,g,rays};
  }
  g.lineWidth=Math.max(2,R*.035);g.lineCap='round';g.fillStyle='rgba(160,255,200,.5)';
  for(const ray of ovalCache.rays){
   g.globalAlpha=ray.base*(.55+.45*Math.sin(ray.phase*7-t*1.7)*Math.sin(ray.phase*3+t*.9));
   g.strokeStyle=ray.cg;g.stroke(ray.path);
   if(ray.dot){g.beginPath();g.arc(ray.x,ray.y,Math.max(1.5,R*.012),0,7);g.fill();}
  }
  g.restore();
 }
 // your magnetic latitude and place
 const ml=Math.abs(magLat(loc.lat,loc.lon));g.setLineDash([4,4]);g.strokeStyle='rgba(255,220,140,.5)';g.beginPath();
 for(let b=0;b<=360;b+=4){const [la,lo]=fromPole(90-ml,b,sign),[x,y]=P(la,lo);b?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();g.setLineDash([]);
 const [px,py]=P(loc.lat,loc.lon),pulse=(t*.8)%1;
 g.strokeStyle='rgba(255,220,140,'+(1-pulse)+')';g.lineWidth=2;g.beginPath();g.arc(px,py,4+pulse*12,0,7);g.stroke();
 g.fillStyle='#ffdc8c';g.beginPath();g.arc(px,py,4,0,7);g.fill();
 g.font='700 12px system-ui,sans-serif';g.textAlign=px>cx?'right':'left';g.fillStyle='#fff3d6';g.fillText(loc.name,px+(px>cx?-9:9),py-8);
 g.textAlign='center';g.fillStyle='rgba(230,240,255,.85)';g.font='700 11px system-ui,sans-serif';g.fillText(pole,cx,cy+15);g.beginPath();g.arc(cx,cy,2.5,0,7);g.fill();
}
function mount(){
 const route=document.getElementById('nrRoute-panch'),sky=route?.querySelector(':scope > section.nr-sky'),anchor=route?.querySelector(':scope > [data-moon-hero]')||sky;
 if(!route||!sky||!route.classList.contains('active'))return;
 load();
 let host=route.querySelector(':scope > [data-kp-pulse]');
 if(!host){host=document.createElement('section');host.className='nr-card sr-pulse';host.dataset.kpPulse='';host.setAttribute('translate','no');host.setAttribute('aria-labelledby','srPulseTitle');
  host.innerHTML='<h3 id="srPulseTitle"></h3><p class="sr-pu-big" aria-live="polite"></p><div class="sr-pu-art"><canvas role="img"></canvas></div><p class="sr-pu-line"></p><p class="sr-pu-verdict"></p><p class="sr-pu-hint"></p><ol class="sr-pu-bars"></ol><p class="sr-pu-note"></p>';
  host.addEventListener('click',e=>{const b=e.target.closest('button[data-slot]');if(!b)return;state.sel=Number(b.dataset.slot);introAt=performance.now();soon();});}
 if(!host.isConnected)anchor.after(host);
 const loc=place(),list=rows(),locale=window.NRLocale?.locale||'uk-UA',num=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
 const clock=new Intl.DateTimeFormat(locale,{timeZone:loc.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 if(state.sel!==null&&!list.some(x=>x.start===state.sel))state.sel=null;
 const cur=list.find(x=>x.now),pick=list.find(x=>x.start===state.sel)||cur,kp=pick?.kp??null;
 const STATE={observed:T('спостереження','observed','observado','observé'),estimated:T('попередня оцінка','estimate','estimación','estimation'),predicted:T('прогноз','forecast','pronóstico','prévision')};
 const WORD={quiet:T('спокійно','quiet','tranquilo','calme'),unsettled:T('неспокійно','unsettled','inestable','instable'),active:T('збурено','active','activo','actif'),storm:T('магнітна буря','geomagnetic storm','tormenta geomagnética','tempête géomagnétique')};
 host.dataset.tone=kp===null?'none':tone(kp);
 host.querySelector('h3').textContent=T('Пульс магнітосфери','Magnetosphere pulse','Pulso de la magnetosfera','Pouls de la magnétosphère');
 const span=pick?clock.format(pick.start)+'–'+clock.format(pick.start+SLOT):'';
 host.querySelector('.sr-pu-big').textContent=kp===null?T('Даних NOAA Kp недостатньо','Not enough NOAA Kp data','Datos Kp de NOAA insuficientes','Données Kp NOAA insuffisantes'):
  (pick.now?T('Зараз','Now','Ahora','Maintenant'):span)+' · Kp '+num.format(kp)+' · '+WORD[tone(kp)]+' ('+STATE[pick.state]+')';
 const ml0=magLat(loc.lat,loc.lon),south=ml0<0,ml=Math.abs(ml0),B=kp===null?null:boundary(kp);
 host.querySelector('.sr-pu-line').textContent=B===null?'':T('Межа сяйва ≈ ','Aurora edge ≈ ','Borde de la aurora ≈ ','Limite de l’aurore ≈ ')+Math.round(B)+T('° магн. широти · ','° magnetic latitude · ','° de latitud magnética · ','° de latitude magnétique · ')+(loc.name||'')+' ≈ '+Math.round(ml)+'°'+(south?T(' (південна)',' (south)',' (sur)',' (sud)'):'');
 host.querySelector('.sr-pu-verdict').textContent=B===null?'':ml>=B?T('Сяйво може бути над головою — якщо ніч і ясно.','Aurora may be overhead if it is dark and clear.','La aurora podría verse en lo alto si es de noche y está despejado.','L’aurore pourrait être au-dessus de vous s’il fait nuit et clair.'):
  ml>=B-7?(south?T('Можливе низько над південним горизонтом — якщо ніч і ясно.','Possible low on the southern horizon if dark and clear.','Posible baja sobre el horizonte sur si es de noche y está despejado.','Possible bas sur l’horizon sud s’il fait nuit et clair.'):T('Можливе низько над північним горизонтом — якщо ніч і ясно.','Possible low on the northern horizon if dark and clear.','Posible baja sobre el horizonte norte si es de noche y está despejado.','Possible bas sur l’horizon nord s’il fait nuit et clair.')):
  T('Тут сяйво малоймовірне: до межі ще ','Aurora is unlikely here: the edge is still ','Aquí la aurora es improbable: el borde está a ','Aurore peu probable ici : la limite est encore à ')+Math.round(B-ml)+(south?T('° на південь (південне сяйво).','° to the south (aurora australis).','° al sur (aurora austral).','° au sud (aurore australe).'):T('° на північ.','° to the north.','° al norte.','° au nord.'));
 host.querySelector('.sr-pu-hint').textContent=T('Натисніть стовпчик, щоб побачити овал сяйва в цей проміжок.','Tap a bar to see the aurora oval for that interval.','Toque una barra para ver el óvalo de la aurora en ese intervalo.','Touchez une barre pour voir l’ovale de l’aurore à ce moment.');
 const ol=host.querySelector('.sr-pu-bars'),sig=JSON.stringify([list,loc.zone,locale]);
 if(ol.dataset.sig!==sig){ol.dataset.sig=sig;ol.replaceChildren(...list.map((x,i)=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.dataset.slot=String(x.start);
  b.dataset.tone=x.kp===null?'none':tone(x.kp);if(x.state)b.dataset.state=x.state;b.setAttribute('aria-pressed',String(x.start===(pick?.start)));b.style.setProperty('--h',x.kp===null?'4%':Math.max(6,x.kp/9*100)+'%');b.style.setProperty('--i',String(i));
  b.setAttribute('aria-label',clock.format(x.start)+'–'+clock.format(x.start+SLOT)+': '+(x.kp===null?T('немає даних','no data','sin datos','pas de données'):'Kp '+num.format(x.kp)+', '+STATE[x.state]));
  b.innerHTML='<span class="sr-pu-col"><i></i></span><b>'+(x.kp===null?'—':num.format(x.kp))+'</b><small>'+(x.now?T('зараз','now','ahora','maint.'):clock.format(x.start))+'</small>';li.append(b);return li;}));}
 host.querySelector('.sr-pu-note').textContent=T('Kp — NOAA SWPC, по 3 години; суцільний стовпчик — спостереження, прозорий — прогноз. Карта ілюстративна: межа овалу за орієнтовним правилом 66,5° − 2·Kp, полюс у дипольному наближенні; нічний бік — за положенням Сонця.','Kp from NOAA SWPC in 3-hour intervals; solid bars are observations, translucent ones forecasts. The map is illustrative: oval edge by the rough rule 66.5° − 2·Kp, dipole pole; night side from the Sun position.','Kp de NOAA SWPC cada 3 horas; barras sólidas: observaciones, translúcidas: pronósticos. Mapa ilustrativo: borde del óvalo según la regla aproximada 66,5° − 2·Kp, polo dipolar; lado nocturno según la posición del Sol.','Kp de la NOAA SWPC par intervalles de 3 h ; barres pleines : observations, translucides : prévisions. Carte illustrative : limite de l’ovale selon la règle approchée 66,5° − 2·Kp, pôle dipolaire ; côté nuit selon la position du Soleil.');
 for(const b of ol.querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.slot)===pick.start));
 const canvas=host.querySelector('canvas');canvas.setAttribute('aria-label',host.querySelector('.sr-pu-big').textContent+'. '+host.querySelector('.sr-pu-line').textContent);
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('nr-design-motion-off');
 const mapTime=pick.now?Date.now():pick.start+SLOT/2;
 const target=kp;if(!introAt)introAt=performance.now();
 cancelAnimationFrame(raf);
 if(!host.srSeen){host.srSeen=true;host.srVisible=false;new IntersectionObserver(e=>{host.srVisible=e.at(-1).isIntersecting;if(host.srVisible)soon();}).observe(canvas);}
 let lastPaint=0;
 const frame=now=>{raf=0;if(!host.isConnected||!route.classList.contains('active')||document.hidden||!host.srVisible)return;
  if(now-lastPaint<45){raf=requestAnimationFrame(frame);return;}lastPaint=now;
  const k=still?1:Math.min(1,(now-introAt)/1400),e=1-Math.pow(1-k,3),from=shown??target,show=target===null?null:from+(target-from)*e;
  draw(canvas,show,still?0:now/1000,loc,mapTime);
  if(k>=1)shown=target;
  if(!still)raf=requestAnimationFrame(frame);};
 if(!grown&&target!==null&&!still){shown=-6;grown=true;introAt=performance.now();}
 raf=requestAnimationFrame(frame);
}
let pending=0;const soon=()=>{if(pending)return;pending=requestAnimationFrame(()=>{pending=0;try{mount();}catch(e){console.warn('Kp pulse:',e);}});};
document.addEventListener('nr:location',soon);addEventListener('hashchange',soon);document.addEventListener('nr:language',soon);(()=>{const r=()=>document.getElementById('nrRoute-panch');const o=new MutationObserver(()=>{if(r()?.classList.contains('active'))soon();});let n=0;const go=()=>{const el=r();if(el){o.observe(el,{attributes:true,attributeFilter:['class'],childList:true});soon();}else if(n++<60)setTimeout(go,250);};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go,{once:true}):go();})();document.addEventListener('visibilitychange',soon);
setInterval(()=>{if(document.querySelector('#nrRoute-panch.active'))soon();},60000);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',soon);else soon();
})();

}
