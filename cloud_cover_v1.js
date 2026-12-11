'use strict';
// FP579: cloud cover next to the first-screen sky event.
// Off until the person agrees: only coordinates rounded to 0.1° (about 10 km) leave the device,
// and only to Open-Meteo. Disabled in the Google Play channel, where third-party requests stay off.
(function(root){
 const KEY='sr_cloud_optin_v1', CACHE='sr_cloud_cache_v1', HOUR=3600000, TTL=HOUR;
 const ENDPOINT='https://api.open-meteo.com/v1/forecast';
 const copy={
  offer:['Хмарність на цей час','Cloud cover at this time','Nubosidad a esa hora','Nébulosité à cette heure'],
  note:['надішле координати з точністю ~10 км на Open-Meteo','sends coordinates rounded to ~10 km to Open-Meteo','envía coordenadas redondeadas a ~10 km a Open-Meteo','envoie des coordonnées arrondies à ~10 km à Open-Meteo'],
  cover:['Хмарність','Cloud cover','Nubosidad','Nébulosité'],
  received:['отримано','retrieved','recibido','reçu'],
  clear:['ясно','clear','despejado','dégagé'],
  partly:['мінлива','partly cloudy','parcialmente nuboso','partiellement nuageux'],
  overcast:['похмуро','overcast','cubierto','couvert'],
  loading:['Хмарність · завантаження…','Cloud cover · loading…','Nubosidad · cargando…','Nébulosité · chargement…'],
  retry:['Спробувати ще раз','Try again','Reintentar','Réessayer'],
  missing:['Хмарність недоступна','Cloud cover unavailable','Nubosidad no disponible','Nébulosité indisponible'],
  beyond:['Хмарність: подія поза прогнозом','Cloud cover: event beyond the forecast','Nubosidad: evento fuera del pronóstico','Nébulosité : événement hors prévision'],
  off:['Вимкнути хмарність','Turn off cloud cover','Desactivar nubosidad','Désactiver la nébulosité'],
 };
 const lang=()=>Math.max(0,['uk','en','es','fr'].indexOf(root.NRLocale?.language||'uk'));
 const t=k=>copy[k][lang()];
 const available=()=>!root.GINDEX_PLAY_CHANNEL&&typeof root.fetch==='function';
 const read=(k,fallback)=>{try{return JSON.parse(root.localStorage.getItem(k))??fallback;}catch(_){return fallback;}};
 const write=(k,v)=>{try{root.localStorage.setItem(k,JSON.stringify(v));}catch(_){}};
 const enabled=()=>available()&&read(KEY,false)===true;
 const cell=(lat,lon)=>[Math.round(lat*10)/10,Math.round(lon*10)/10];
 const pending=new Map(), failedUntil=new Map();
 const ERROR_COOLDOWN_MS=30000;
 let generation=0;
 async function series(lat,lon){
  if(!enabled())throw Error('Cloud cover is off');
  const [la,lo]=cell(lat,lon), id=la+','+lo, now=Date.now(), cache=read(CACHE,{});
  if(!Number.isFinite(la)||!Number.isFinite(lo)||Math.abs(la)>90||Math.abs(lo)>180)throw Error('Invalid location');
  if(cache[id]&&now-cache[id].fetched_at<TTL)return cache[id];
  if(pending.has(id))return pending.get(id).job;
  for(const [key,expires] of failedUntil)if(expires<=now)failedUntil.delete(key);
  if(failedUntil.has(id))throw Error('Recent cloud request failed');
  const url=ENDPOINT+'?latitude='+la+'&longitude='+lo+'&hourly=cloud_cover&timezone=UTC&forecast_days=3';
  const controller=new AbortController(), requestedGeneration=generation;
  const timeout=root.setTimeout(()=>controller.abort(),8000);
  const job=Promise.resolve().then(async()=>{
    if(controller.signal.aborted||!enabled())throw Error('Cloud cover is off');
    const response=await root.fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const body=await response.json();
    if(requestedGeneration!==generation||controller.signal.aborted||!enabled())throw Error('Cloud request expired');
    const time=body?.hourly?.time, cover=body?.hourly?.cloud_cover;
    if(!Array.isArray(time)||!Array.isArray(cover)||time.length!==cover.length||!time.length)throw Error('Invalid cloud series');
    const entry={fetched_at:Date.now(),cell:[la,lo],hours:time.map((v,i)=>[Date.parse(v+'Z'),cover[i]])
     .filter(([at,c])=>Number.isFinite(at)&&Number.isFinite(c)&&c>=0&&c<=100)};
    if(!entry.hours.length)throw Error('Invalid cloud values');
    const next=read(CACHE,{});next[id]=entry;write(CACHE,next);return entry;
   }).catch(error=>{
    if(requestedGeneration===generation&&enabled())failedUntil.set(id,Date.now()+ERROR_COOLDOWN_MS);
    throw error;
   }).finally(()=>{
    root.clearTimeout(timeout);
    if(pending.get(id)?.controller===controller)pending.delete(id);
   });
  pending.set(id,{job,controller});return job;
 }
 function at(entry,ms){
  const hour=Math.floor(ms/HOUR)*HOUR, row=entry.hours.find(([h])=>h===hour);
  return row?{cover:Math.round(row[1]),hour:row[0]}:null;
 }
 function word(cover){return cover<=25?t('clear'):cover<=70?t('partly'):t('overcast');}
 // Keep the consent text visible before fetching any coordinates. The compact
 // disclosure opens without opting in and survives weather and locale updates.
 function layout(host){
  if(!host)return null;
  const compact=!!host.parentElement?.matches('.sr-p0-sky-preview[data-large-text]');
  let details=host.querySelector(':scope > details[data-cloud-disclosure]');
  if(!compact){
   if(details)host.replaceChildren(...details.lastElementChild.childNodes);
   return host;
  }
  if(!details){
   details=document.createElement('details');details.dataset.cloudDisclosure='';
   // A mouse press in WebKit can transfer focus to main and scroll the
   // disclosure between down and up. Keep focus on the pressed control.
   details.addEventListener('mousedown',event=>{
    const control=event.target.closest('button');
    if(event.button===0&&control){event.preventDefault();control.focus({preventScroll:true});}
   });
   const summary=document.createElement('summary'),body=document.createElement('div');
   body.append(...host.childNodes);details.append(summary,body);host.append(details);
  }
  details.firstElementChild.textContent=t('cover');
  return details.lastElementChild;
 }
 // Renders into host for the event at ms. Never throws; the event stays usable without weather.
 async function render(host,loc,ms){
  if(!host)return;
  const token=Symbol();host.cloudToken=token;
  if(!available()){host.hidden=true;host.replaceChildren();return;}
  host.hidden=false;
  const content=layout(host);
  const restoreFocus=content.contains(document.activeElement);
  if(!enabled()){
   const button=document.createElement('button');button.type='button';button.dataset.cloudOptin='';
   const note=document.createElement('small');note.textContent=t('note');
   button.append(document.createTextNode(t('offer')+' '),note);
   button.onclick=()=>{
    write(KEY,true);
    if(!enabled())return;
    render(host,loc,ms);
    host.querySelector('[data-cloud-off]')?.focus();
   };
   content.replaceChildren(button);
   if(restoreFocus)button.focus();
   return;
  }
  const line=document.createElement('span');line.dataset.cloudState='loading';line.textContent=t('loading');
  const off=document.createElement('button');off.type='button';off.dataset.cloudOff='';off.textContent=t('off');
  off.onclick=()=>{disable();render(host,loc,ms);host.querySelector('[data-cloud-optin]')?.focus();};
  content.replaceChildren(line,document.createTextNode(' '),off);
  if(restoreFocus)off.focus();
  try{
   const entry=await series(loc.lat,loc.lon);
   if(host.cloudToken!==token||!enabled())return;
   const value=at(entry,ms);
   if(!value){line.dataset.cloudState='beyond';line.textContent=t('beyond');}
   else{
    const fetched=new Intl.DateTimeFormat(root.NRLocale?.locale||'uk-UA',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:loc.zone||'Europe/Kyiv'}).format(entry.fetched_at);
    line.dataset.cloudState='ready';line.dataset.cover=String(value.cover);
    line.textContent=t('cover')+' '+value.cover+' % · '+word(value.cover)+' · Open-Meteo · '+t('received')+' '+fetched;
   }
  }catch(_){
   if(host.cloudToken!==token||!enabled())return;
   line.dataset.cloudState='missing';line.textContent=t('missing');
   const retry=document.createElement('button');retry.type='button';retry.dataset.cloudRetry='';retry.textContent=t('retry');
   retry.onclick=()=>{
    failedUntil.delete(cell(loc.lat,loc.lon).join(','));
    render(host,loc,ms);
   };
   content.append(retry);
  }
 }
 function cancelRequests(){
  generation++;
  for(const {controller} of pending.values())controller.abort();
  pending.clear();
  failedUntil.clear();
 }
 function disable(){
  cancelRequests();
  write(KEY,false);
  try{root.localStorage.removeItem(CACHE);}catch(_){}
 }
 root.addEventListener('storage',event=>{
  if((event.key===KEY&&event.newValue!=='true')||event.key===null)cancelRequests();
 });
 root.SRCloudCover=Object.freeze({render,layout,enabled,available,disable,cell,offLabel:()=>t('off')});
})(window);
