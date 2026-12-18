/* SkyRhythm · «Мій поріг Kp» (FP569f). Власний поріг, як в UAV Forecast: попередження в застосунку, коли
   спостережений Kp NOAA або 3-денний прогноз NOAA досягає порогу. Без push і без сервера; 27-денний орієнтир
   не враховується (не прогноз бурі). На бал не впливає. Налаштування лише в цьому браузері. */
(()=>{'use strict';
const I=['uk','en','es','fr'],L=()=>{const l=window.NRLocale?.language||'uk';return I.includes(l)?l:'en'},ix=()=>I.indexOf(L());
const KEY='sr_kp_threshold_v1',SEEN='sr_kp_threshold_seen_v1',LEVELS=[4,5,6,7,8];
const T={
 label:['позначка NOAA G1','NOAA label G1','etiqueta G1 de NOAA','mention G1 de la NOAA'],
 dual:['Два рівні NOAA','Two NOAA levels','Dos niveles NOAA','Deux niveaux NOAA'],
 hint:['Попередній сигнал — прогноз Kp 4,67 з позначкою G1 і Kp від 4 у сусідньому тригодинному інтервалі. Основне попередження — Kp від 5. Показуємо найсильніший сигнал за найближчі 72 години.','Watch for Kp 4.67 marked G1 with Kp 4 or higher in an adjacent 3-hour interval. Alert at Kp 5 or above. The strongest signal within 72 hours is shown.','Aviso previo para Kp 4,67 con G1 y Kp de 4 o más en un intervalo contiguo de 3 horas. Alerta desde Kp 5. Se muestra la señal más intensa en 72 horas.','Vigilance pour Kp 4,67 avec G1 et Kp de 4 ou plus sur un créneau voisin de 3 heures. Alerte dès Kp 5. Le signal le plus fort sur 72 heures est affiché.'],
 horizon:['прогноз NOAA на найближчі 72 години. Час збурення може змінитися','NOAA forecast for the next 72 hours. Timing may change','previsión de NOAA para las próximas 72 horas. El momento puede variar','prévision de la NOAA pour les 72 prochaines heures. L’horaire peut changer'],
 watch:['Можливе збурення','Possible disturbance','Posible perturbación','Perturbation possible'],
 storm:['Прогноз магнітної бурі','Geomagnetic storm forecast','Previsión de tormenta geomagnética','Prévision de tempête géomagnétique'],
 actual:['Зафіксовано магнітну бурю','Geomagnetic storm observed','Tormenta geomagnética observada','Tempête géomagnétique observée'],
 title:['Мій поріг Kp','My Kp threshold','Mi umbral de Kp','Mon seuil Kp'],
 desc:['Покажемо попередження вгорі «Сьогодні», коли Kp NOAA за спостереженням або 3-денним прогнозом досягне вашого порогу. 27-денний орієнтир не враховується. Попередження видно лише в застосунку на цьому пристрої. На бал не впливає.','We show a warning at the top of Today when NOAA Kp (observed or 3-day forecast) reaches your threshold. The 27-day outlook is not used. No push; the setting stays on this device. Does not affect the score.','Mostraremos un aviso arriba en Hoy cuando el Kp de NOAA (observado o previsto a 3 días) alcance tu umbral. No se usa la perspectiva de 27 días. Sin push; el ajuste queda en este dispositivo. No afecta la puntuación.','Un avertissement s’affiche en haut d’Aujourd’hui lorsque le Kp NOAA (observé ou prévu à 3 jours) atteint votre seuil. La tendance à 27 jours n’est pas utilisée. Sans push ; réglage local. Sans effet sur le score.'],
 off:['Вимкнено','Off','Desactivado','Désactivé'],
 g:['буря G','storm G','tormenta G','tempête G'],
 hit:['Ваш поріг Kp','Your Kp threshold','Tu umbral de Kp','Votre seuil Kp'],
 obs:['спостереження NOAA','NOAA observation','observación NOAA','observation NOAA'],
 fc:['прогноз NOAA на','NOAA forecast for','pronóstico NOAA para','prévision NOAA pour'],
 dismiss:['Зрозуміло','Got it','Entendido','Compris'],
 saved:['Збережено.','Saved.','Guardado.','Enregistré.'],
 nodata:['Зараз немає свіжих даних Kp — перевірка поза мережею не виконується.','No fresh Kp data now — nothing is checked offline.','No hay datos de Kp recientes; sin conexión no se comprueba.','Pas de données Kp récentes ; rien n’est vérifié hors ligne.']
};
const t=k=>T[k][ix()];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=v=>new Intl.NumberFormat(window.NRLocale?.locale||'uk-UA',{maximumFractionDigits:2}).format(v);
function getPref(){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');return v&&(LEVELS.includes(v.kp)||v.kp==='dual')?v:null}catch{return null}}
function setPref(kp){try{if(getPref()?.kp!==kp)sessionStorage.removeItem(SEEN);if(kp)localStorage.setItem(KEY,JSON.stringify({kp,saved_at:new Date().toISOString()}));else localStorage.removeItem(KEY)}catch{}}
const hour=3600000,slot=3*hour,freshFor=2*hour;
const url='https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json';
let forecast=null,pendingFetch=false,nextFetch=0;
const fresh=(at,now)=>Number.isFinite(at)&&at<=now&&now-at<=freshFor;
function forecastRows(raw,at){
 if(!Array.isArray(raw))return [];
 const found=new Map(),conflicts=new Set();
 for(const row of raw){
  if(!/^\d{4}-\d{2}-\d{2}T(?:00|03|06|09|12|15|18|21):00:00Z?$/.test(row?.time_tag||''))continue;
  const tag=row.time_tag.endsWith('Z')?row.time_tag:row.time_tag+'Z',start=Date.parse(tag);
  if(!Number.isFinite(start)||new Date(start).toISOString().replace('.000','')!==tag||start+slot<=at||start>at+72*hour)continue;
  if(found.has(start)){conflicts.add(start);continue;}
  found.set(start,row);
 }
 return [...found].filter(([start,row])=>!conflicts.has(start)&&row.observed==='predicted'&&Number.isFinite(row.kp)&&row.kp>=0&&row.kp<=9)
  .map(([start,row])=>({kind:'fc',kp:row.kp,start,watch:row.noaa_scale==='G1'&&Math.abs(row.kp-14/3)<0.005}));
}
async function loadForecast(){
 const now=Date.now();
 if(!getPref()||pendingFetch||navigator.onLine===false||now<nextFetch)return;
 pendingFetch=true;nextFetch=now+60000;
 try{
  const signal=AbortSignal.timeout(8000),opts={cache:'no-store',signal};
  const res=await fetch('./consumer_cloud/noaa/receipts/cloud.json',opts);
  if(!res.ok)return;
  const receipt=await res.json(),at=Date.parse(receipt.retrieved_at),hash=receipt.sha256;
  if(receipt.url!==url||!fresh(at,Date.now())||!/^[a-f0-9]{64}$/.test(hash)||receipt.body!=='bodies/'+hash+'.json')return;
  if(forecast?.hash===hash){forecast.at=at;return;}
  const body=await fetch('./consumer_cloud/noaa/'+receipt.body,opts);
  if(!body.ok)return;
  const bytes=await body.arrayBuffer();
  if(bytes.byteLength>200000)return;
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==hash)return;
  const rows=forecastRows(JSON.parse(new TextDecoder().decode(bytes)),at);
  forecast={hash,at,rows};
 }catch{}
 finally{pendingFetch=false;}
}
function check(threshold,now=Date.now()){
 if(navigator.onLine===false)return [];
 const dual=threshold==='dual',limit=dual?5:threshold;
 const hits=[];
 const observed=window.currentKpAuthority?.(now);
 if(observed?.provider==='noaa'&&!observed.provisional&&observed.usable&&Number.isFinite(observed.expiresAt)&&observed.expiresAt>=now&&Number.isFinite(observed.kp)&&observed.kp<=9&&observed.kp>=limit)
  hits.push({kind:'obs',kp:observed.kp,start:observed.expiresAt-6*hour});
 if(fresh(forecast?.at,now)){
  const eligible=forecast.rows.filter(hit=>hit.start+slot>now&&hit.start<=now+72*hour);
  const support=dual?new Set(eligible.filter(hit=>hit.kp>=4).map(hit=>hit.start)):null;
  for(const hit of eligible){
   if(hit.kp>=limit||(dual&&hit.watch&&(support.has(hit.start-slot)||support.has(hit.start+slot))))hits.push(hit);
  }
 }
 return hits.sort((a,b)=>b.kp-a.kp||a.start-b.start);
}
function slotText(start){
 const zone=NRCivilTime.localZone();
 const fmt=new Intl.DateTimeFormat(window.NRLocale?.locale||'uk-UA',{timeZone:zone,dateStyle:'short',timeStyle:'short'});
 return fmt.formatRange(start,start+slot)+' · '+zone;
}
function gLevel(kp){return globalThis.NRThreeDayForecast.noaaG(kp)}
function bannerHtml(pref,hit){const g=gLevel(hit.kp);
 const level=pref.kp==='dual'?(hit.kind==='obs'?'actual':hit.watch?'watch':'storm'):null;
 const title=level?t(level):t('hit')+' '+pref.kp;
 const what=hit.kind==='obs'?t('obs'):level?t('horizon'):t('fc')+' '+slotText(hit.start);
 return `<div class="sr-kpt-alert" role="${level==='watch'?'status':'alert'}" data-kp-level="${level||'personal'}" data-kp-threshold-alert data-kp-hit="${hit.kp}" data-kp-kind="${hit.kind}" data-kp-slot="${new Date(hit.start).toISOString()}"><p><b>${esc(title)}:</b> Kp ${esc(nf(hit.kp))}${g?` (${esc(level==='watch'?t('label'):level?'G'+g:t('g')+g)})`:''} — ${esc(what.replace(/\.$/,''))}.</p><button type="button" data-kp-threshold-dismiss>${esc(t('dismiss'))}</button></div>`}
const windCopy=[
 ['Сонячний вітер і магнітне поле','Немає свіжої пари вимірів NOAA.','Сильний сигнал','Умови для збурення','Сигналу немає','Середні за 20 хв','Дослідний індикатор. Сам по собі не підтверджує бурі.','км/с','нТл'],
 ['Solar wind and magnetic field','No fresh paired NOAA data.','Strong signal','Disturbance possible','No marked signal','20 min averages','Experimental indicator. It cannot confirm a storm on its own.','km/s','nT'],
 ['Viento solar y campo magnético','No hay mediciones simultáneas recientes de NOAA.','Señal fuerte','Posible perturbación','Sin señal destacada','Medias de 20 min','Indicador experimental. Por sí solo no confirma una tormenta.','km/s','nT'],
 ['Vent solaire et champ magnétique','Aucune mesure simultanée récente de la NOAA.','Signal fort','Perturbation possible','Aucun signal marqué','Moyennes sur 20 min','Indicateur expérimental. Il ne confirme pas à lui seul une tempête.','km/s','nT']
];
// Experimental wind context only. Never feed the Kp resolver, alert or score.
const windStep=12*60000;
const windEpoch=now=>Math.floor(now/windStep)*windStep;
function windWindow(bins){
 // Most recent complete 4 minute mean comes first, with 4 minutes for delivery.
 const seq=[];
 for(const row of bins.slice(0,15)){
  if(!row)break;
  seq.push(row);
 }
 if(seq.length<5)return null;
 const avg=rows=>[0,1,2].map(k=>rows.reduce((s,row)=>s+row[k],0)/rows.length);
 const [v,b,z]=avg(seq.slice(0,5));
 // Ballistic estimate for unshifted L1 observations only. 1,500,000 km / 60.
 const arriving=seq.filter(([speed],i)=>25000/speed-6-4*i>=-12);
 if(arriving.length<3)return null;
 const [va,ba,za]=avg(arriving);
 let south=0;
 for(const row of seq){if(row[2]>=0)break;south+=4}
 const strong=v>=500&&z<=-10;
 const flag=va>=625||va*(3*ba-za)>=12750||(south>=20&&v*z<=-2500);
 return {v,b,z,south,lag:25000/v,level:strong?2:flag?1:0};
}
function pairedWind(mag,wind,now){
 const epoch=windEpoch(now),end=epoch-4*60000;
 function index(rows){
  const map=new Map();
  for(const r of rows){
   if(!r||r.active!==true||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z?$/.test(r.time_tag))continue;
   const tag=r.time_tag.replace(/Z?$/,'Z'),at=Date.parse(tag);
   if(!(at>=end-hour&&at<end)||new Date(at).toISOString().replace('.000','')!==tag)continue;
   map.set(at,map.has(at)?null:r);
  }
  return map;
 }
 const m=index(mag),w=index(wind),bins=[];
 let source=null;
 for(let i=0;i<15;i++){
  const values=[0,0,0];
  for(let j=1;j<=4;j++){
   const at=end-(i*4+j)*60000,a=m.get(at),p=w.get(at);
   if(!a||!p||typeof a.source!=='string'||!a.source.trim()||a.source!==p.source||a.overall_quality!==0||p.overall_quality!==0||
      !(Number.isFinite(a.sample_size)&&a.sample_size>0&&Number.isFinite(p.proton_sample_size)&&p.proton_sample_size>0)||
      a.manual_mode===true||p.manual_mode===true||source&&source!==a.source)return finish();
   const v=p.proton_speed,b=a.bt,z=a.bz_gsm;
   if(![v,b,z].every(Number.isFinite)||v<100||v>2500||b<=0||b>=200||Math.abs(z)>b+.2)return finish();
   source=a.source;
   values[0]+=v/4;values[1]+=b/4;values[2]+=z/4;
  }
  bins.push(values);
 }
 return finish();
 function finish(){
  const result=windWindow(bins);
  return result?{...result,end,epoch,source,n:bins.length*4}:null;
 }
}

let solar=null,loadingWind=false,nextWind=0;
function showWind(){
 const c=windCopy[ix()],a=solar,now=Date.now();
 const valid=a&&navigator.onLine!==false&&a.epoch===windEpoch(now);
 const label=valid?c[4-a.level]:c[1];
 const values=valid?[Math.round(a.v)+'\u00a0'+c[7],'B '+nf(a.b)+'\u00a0' +c[8],'Bz (GSM) '+nf(a.z)+'\u00a0' +c[8]].join(' · '):'';
 for(const el of document.querySelectorAll('[data-wind-context],#solarWindBadge')){
  const full=el.hasAttribute('data-wind-context');
  const lines=[c[0],label];
  if(valid){
   lines.push(values);
   if(full){
    const [south,flight,unit]=[
     ['Bz на південь','Від L1 до Землі близько','хв'],
     ['Southward Bz','L1 to Earth in about','min'],
     ['Bz hacia el sur','De L1 a la Tierra en unos','min'],
     ['Bz vers le sud','De L1 à la Terre en environ','min']
    ][ix()];
    const utc=ms=>new Date(ms).toISOString().slice(11,16);
    lines.push(c[5]+' · '+utc(a.end-1200000)+'–'+utc(a.end)+' UTC · NOAA '+a.source,
     south+' · '+(a.south===a.n?'≥ ':'')+a.south+' '+unit,
     flight+' '+Math.round(a.lag)+' '+unit,c[6]);
   }
  }
  const text=lines.join('\n');
  if(text!==el.textContent){el.style.whiteSpace='pre-line';el.textContent=text}
  if(!full)el.style.display=valid?'block':'none';
 }
}
async function refreshWind(){
 showWind();
 const now=Date.now(),epoch=windEpoch(now);
 if(document.hidden||navigator.onLine===false||loadingWind||now<nextWind||solar?.epoch===epoch)return;
 loadingWind=true;nextWind=Math.min(epoch+windStep,now+180000);
 try{
  const signal=AbortSignal.timeout(15000);
  const get=async kind=>{
   const res=await fetch('https://services.swpc.noaa.gov/json/rtsw/rtsw_'+kind+'_1m.json',{cache:'no-store',redirect:'error',signal});
   if(!res.ok)throw Error('NOAA');
   const rows=await res.json();if(!Array.isArray(rows)||rows.length>12000)throw Error('RTSW');
   return rows;
  };
  const [m,w]=await Promise.all([get('mag'),get('wind')]);
  solar=pairedWind(m,w,Date.now());
 }catch{solar=null}
 finally{loadingWind=false;showWind()}
}
setTimeout(refreshWind,3500);
setInterval(refreshWind,60000);
window.addEventListener('online',()=>{nextWind=0;refreshWind()});
window.addEventListener('offline',showWind);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshWind()});

function settingsHtml(pref){
 const dual=pref?.kp==='dual';
 const opts=[0,...LEVELS].map(v=>`<option value="${v}"${(pref?.kp||0)===v?' selected':''}>${v?('Kp ≥ '+v+(gLevel(v)?' · '+t('g')+gLevel(v):'')):esc(t('off'))}</option>`).join('');
 return `<section class="nr-card sr-kpt" data-kp-threshold-settings data-lang="${L()}" aria-labelledby="srKptTitle"><h2 id="srKptTitle">${esc(t('title'))}</h2><p>${esc(t('desc'))}</p><select data-kp-threshold-select aria-labelledby="srKptTitle">${opts}<option value="dual"${dual?' selected':''}>${esc(t('dual'))}</option></select><small data-dual-help${dual?'':' hidden'}>${esc(t('hint'))}</small><small role="status" data-kp-threshold-status></small><p data-wind-context style="margin-top:14px"></p></section>`}
const STYLE=`.sr-kpt{margin:16px 0;padding:18px}.sr-kpt h2{margin:0 0 8px}.sr-kpt p{margin:0 0 12px;line-height:1.5}
.sr-kpt select{min-height:44px;min-width:200px;padding:0 12px;border-radius:12px;font:inherit}
.sr-kpt small{display:block;margin-top:6px;opacity:.75}
.sr-kpt-alert{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px;margin:0 0 14px;padding:12px 16px;border-radius:16px;border:1px solid #C49BFF;background:rgba(196,155,255,.14);color:inherit}
.sr-kpt [hidden]{display:none}
.sr-kpt-alert[data-kp-level=watch]{border-color:#efbb5f;background:rgba(239,187,95,.12)}
.sr-kpt-alert:is([data-kp-level=storm],[data-kp-level=actual]){border-color:#fb8264;background:rgba(251,130,100,.14)}
.sr-kpt-alert p{margin:0;flex:1 1 220px;line-height:1.45}.sr-kpt-alert button{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid currentColor;background:transparent;color:inherit;font-weight:600;cursor:pointer}
.sr-kpt-alert button:focus-visible,.sr-kpt select:focus-visible{outline:3px solid #D9B777;outline-offset:2px}`;
function seenKey(hit){return [hit.kind,hit.start,hit.kp].join('|')}
function dismissed(hit){try{return JSON.parse(sessionStorage.getItem(SEEN)||'[]').includes(seenKey(hit))}catch{return false}}
function render(){
 if(!document.getElementById('srKptStyle')){const s=document.createElement('style');s.id='srKptStyle';s.textContent=STYLE;document.head.append(s)}
 const pref=getPref();
 const more=document.querySelector('#nrRoute-more');
 const existing=more?.querySelector('[data-kp-threshold-select]');
 if(existing&&existing.value!==String(pref?.kp||0)){
  existing.value=String(pref?.kp||0);
  existing.parentNode.querySelector('[data-dual-help]').hidden=existing.value!=='dual';
 }
 const old=more?.querySelector('[data-kp-threshold-settings]');if(old&&old.dataset.lang!==L())old.remove();
 if(more&&!more.querySelector('[data-kp-threshold-settings]')){const anchor=more.querySelector(':scope > .nr-route-head')||more.firstElementChild;const tmp=document.createElement('div');tmp.innerHTML=settingsHtml(pref);anchor?anchor.after(tmp.firstElementChild):more.prepend(tmp.firstElementChild)}
 showWind();
 const today=document.querySelector('#nrRoute-today'),ov=today?.querySelector(':scope > .nr-overview');
 const cur=today?.querySelector(':scope > [data-kp-threshold-alert]');
 const hit=pref?check(pref.kp)[0]:null;
 if(!hit||dismissed(hit)){cur?.remove();return}
 const h=bannerHtml(pref,hit);if(cur&&cur.outerHTML===h&&cur.nextElementSibling===ov)return;
 const tmp=document.createElement('div');tmp.innerHTML=h;const el=tmp.firstElementChild;cur?.remove();if(ov)ov.before(el);else today?.prepend(el);
}
document.addEventListener('change',e=>{const s=e.target.closest?.('[data-kp-threshold-select]');if(!s)return;setPref(s.value==='dual'?'dual':+s.value||0);
 s.parentNode.querySelector('[data-dual-help]').hidden=s.value!=='dual';
 const st=s.closest('[data-kp-threshold-settings]')?.querySelector('[data-kp-threshold-status]');if(st)st.textContent=t('saved')+(s.value!=='0'&&!check(0).length?' '+t('nodata'):'');render();soon()});
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-kp-threshold-dismiss]');if(!b)return;const pref=getPref(),hit=pref&&check(pref.kp)[0];if(hit)try{const raw=JSON.parse(sessionStorage.getItem(SEEN)||'[]'),seen=Array.isArray(raw)?raw:[];sessionStorage.setItem(SEEN,JSON.stringify([...seen,seenKey(hit)].slice(-48)))}catch{};b.closest('[data-kp-threshold-alert]')?.remove()});
let pending=false;const soon=()=>{if(pending)return;pending=true;setTimeout(()=>{pending=false;loadForecast().then(render).catch(err=>console.warn('kp_threshold',err))},250)};
for(const ev of ['sr:consumer-load','gindex:consumer-ready','nr:consumer-feed','nr:locale','online','offline','hashchange','storage'])window.addEventListener(ev,soon);
document.addEventListener('nr:location',soon);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)soon();});
setInterval(()=>{if(!document.hidden)soon();},60000);
function watch(){const r=document.getElementById('nrRoute-today');if(!r){setTimeout(watch,400);return}new MutationObserver(soon).observe(r,{childList:true});soon()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
window.SRKpThreshold=Object.freeze({check,getPref,setPref,render});
})();
