// FP565 «Небо зараз над вами»: Moon with computed phase and bright-limb orientation, Sun/Moon/planets
// altitude-azimuth for the saved place, aurora possibility from NOAA G-scale and the day's Kp.
// All visual positions share one astronomy-engine instant. The clock does not feed the score.
(function(){
'use strict';
if(typeof window!=='undefined'&&window.NRSkyLive)return;
const BODIES=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
// Geomagnetic north (dipole) pole, IGRF-14 epoch 2025: 80.8°N, 72.8°W (WDC Kyoto, poles table).
const POLE={lat:80.8,lon:-72.8};
// NOAA Space Weather Scales (G2–G5): "aurora has been seen as low as about … (typically N° geomagnetic lat.)".
// G1 (Kp 5) gives no latitude ("high latitudes"), so it is not mapped to a number here.
const NOAA_G=[[9,40],[8,45],[7,50],[6,55]];
const lang=()=>{const l=window.NRLocale?.language||'uk';return ['uk','en','es','fr'].includes(l)?l:'en'};
const tr=s=>STR.find(r=>r[0]===s)?.[li()]||window.NRLocale?.text(s)||s;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI;
// Use exactly the same ephemeris for buffered frames and direct selection.
if(typeof window==='undefined'){
 importScripts('./astronomy-engine-2.1.19.min.js');
 // Without the helper, ordinary batches still work and the page refills directly.
 try{importScripts('./playback.js');}catch{}
 self.onmessage=({data:{id,loc,times,urgent,plan,cancel}})=>{
  if(plan||cancel)self.playbackQueue?.(plan,chunk=>self.postMessage({id,frames:chunk.map(at=>compute(new Date(at),loc))}));
  if(!times)return;
  // A later sample must not hold up the first one on a slow CPU.
  if(urgent&&times.length)self.postMessage({id,frames:[compute(new Date(times.shift()),loc)]});
  if(times.length)self.postMessage({id,frames:times.map(at=>compute(new Date(at),loc))});
 };
 return;
}
const sourceURL=document.currentScript?.src;
let ephemeris,id=0,bufferPlace='',failed=false;
const frames=new Map(),frameTimes=[];
// Sun playback, dome interpolation and exact rasterisation all ask for
// the next instant. Keep one sorted index per observer generation.
function afterFrame(at){
 let lo=0,hi=frameTimes.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(frameTimes[mid]<=at)lo=mid+1;else hi=mid;
 }
 return lo;
}
function observerKey(loc){return [loc?.lat,loc?.lon,loc?.elevation].join('|');}
function clearFrames(){id++;frames.clear();frameTimes.length=0;bufferPlace='';}
function warmSky(){
 if(ephemeris||failed||!window.Worker||!sourceURL)return;
 try{
  ephemeris=new Worker(sourceURL);
  ephemeris.onmessage=({data})=>{
   if(data.id!==id)return;
   for(const frame of data.frames){
    const at=+frame.time;
    if(Number.isFinite(at)&&!frames.has(at))frameTimes.splice(afterFrame(at),0,at);
    frames.set(at,frame);
   }
   if(data.frames.length)window.dispatchEvent(new Event('sr:sky-buffer'));
  };
  ephemeris.onerror=ephemeris.onmessageerror=()=>{
   failed=true;ephemeris?.terminate();ephemeris=null;clearFrames();
  };
 }catch{failed=true;}
}
let stepLimit=Infinity;
function stream(loc,plan){
 if(!ephemeris||bufferPlace!==observerKey(loc))return null;
 const worker=ephemeris,token=id;
 worker.postMessage({id:token,loc,plan});
 return ()=>{
  // Invalidate replies in flight once. Always stop this worker's producer.
  if(worker===ephemeris&&token===id)id++;
  try{worker.postMessage({cancel:true});}catch{}
 };
}
function prepare(loc,times,reset,spacing){
 if(reset)stepLimit=spacing>0?Math.ceil(spacing):Infinity;
 if(reset){clearFrames();bufferPlace=observerKey(loc);}
 if(!ephemeris||bufferPlace!==observerKey(loc))return;
 try{ephemeris.postMessage({id,loc,times,urgent:reset});}catch{clearFrames();}
}
// Read ahead only within the current observer generation. Workers can return
// irregular batches, so choose by time rather than insertion order.
function nextFrame(loc,at){
 if(!Number.isFinite(at)||!frames.size||bufferPlace!==observerKey(loc))return null;
 const next=frameTimes[afterFrame(at)]??Infinity;
 // The terminal frame is primed out of sequence. Do not occupy the
 // raster worker with midnight while waiting for the adjacent sample.
 return next===Infinity||next-at>stepLimit?null:{...frames.get(next),loc,at:next};
}
function frameFor(s){
 const saved=bufferPlace===observerKey(s.loc)&&frames.get(s.at);
 if(saved)return {...saved,loc:s.loc};
 if(last&&+last.time===s.at&&observerKey(last.loc)===observerKey(s.loc))return {...last,loc:s.loc};
 return compute(new Date(s.at),s.loc);
}
const NAMES={Sun:['Сонце','Sun','Sol','Soleil'],Moon:['Місяць','Moon','Luna','Lune'],Mercury:['Меркурій','Mercury','Mercurio','Mercure'],
 Venus:['Венера','Venus','Venus','Vénus'],Mars:['Марс','Mars','Marte','Mars'],Jupiter:['Юпітер','Jupiter','Júpiter','Jupiter'],Saturn:['Сатурн','Saturn','Saturno','Saturne']};
const COMPASS={uk:['Пн','ПнС','С','ПдС','Пд','ПдЗ','З','ПнЗ'],en:['N','NE','E','SE','S','SW','W','NW'],es:['N','NE','E','SE','S','SO','O','NO'],fr:['N','NE','E','SE','S','SO','O','NO']};
const li=()=>['uk','en','es','fr'].indexOf(lang());
const name=b=>NAMES[b][li()];
const compass=az=>COMPASS[lang()][Math.round(((az%360)+360)%360/45)%8];
const moonPercent=n=>n+(lang()==='en'?'%':' %');
const moonLight=n=>tr('Освітлено {pct} диска Місяця').replace('{pct}',moonPercent(n));
const STR=[
 ['Освітлено {pct} диска Місяця','Moon: {pct} illuminated','Luna iluminada al {pct}','Lune éclairée à {pct}'],
 ['Верх зображення спрямований до зеніту.','The top of the image points towards the zenith.','La parte superior de la imagen apunta al cenit.','Le haut de l’image pointe vers le zénith.'],
 ['Натисніть «Місце» й виберіть місто, щоб побачити, які світила над горизонтом.','Choose a city under “Place” to see which objects are above the horizon.','Elige una ciudad en «Lugar» para ver qué astros están sobre el horizonte.','Choisissez une ville dans « Lieu » pour voir quels astres sont au-dessus de l’horizon.'],
 ['Північ позначено з обох боків карти. Лінія показує горизонт.','North appears on both sides of the map. The line marks the horizon.','El norte aparece a ambos lados del mapa. La línea marca el horizonte.','Le nord figure des deux côtés de la carte. La ligne indique l’horizon.'],
 ['Розрахунок враховує заломлення світла в атмосфері за стандартних умов. Місцеву погоду й рельєф не враховано.','The calculation uses standard atmospheric refraction. It excludes local weather and terrain.','El cálculo tiene en cuenta la refracción atmosférica estándar. No incluye las condiciones meteorológicas locales ni el relieve.','Le calcul tient compte de la réfraction atmosphérique standard. Il exclut la météo locale et le relief.'],
 ['Небо зараз над вами','The sky above you now','El cielo sobre usted ahora','Le ciel au-dessus de vous maintenant'],
 ['над горизонтом','above the horizon','sobre el horizonte','au-dessus de l’horizon'],
 ['під горизонтом','below the horizon','bajo el horizonte','sous l’horizon'],
 ['Освітлено','Illuminated','Iluminada','Éclairée'],
 ['росте','waxing','creciente','croissante'],
 ['спадає','waning','menguante','décroissante'],
 ['Орієнтація: зеніт угорі, як на вашому небі.','Orientation: zenith up, as in your sky.','Orientación: cénit arriba, como en su cielo.','Orientation : zénith en haut, comme dans votre ciel.'],
 ['Орієнтація: північ угорі (місце не задано).','Orientation: north up (no location set).','Orientación: norte arriba (sin ubicación).','Orientation : nord en haut (lieu non défini).'],
 ['Вкажіть місце в «Місце», щоб побачити, що над горизонтом. Координати іншого міста не підставляються.','Set your location in “Place” to see what is above the horizon. Another city’s coordinates are not substituted.','Indique su ubicación en «Lugar» para ver qué hay sobre el horizonte. No se sustituyen coordenadas de otra ciudad.','Indiquez votre lieu dans « Lieu » pour voir ce qui est au-dessus de l’horizon. Les coordonnées d’une autre ville ne sont pas substituées.'],
 ['Сяйво','Aurora','Aurora','Aurore'],
 ['Ваша геомагнітна широта','Your geomagnetic latitude','Su latitud geomagnética','Votre latitude géomagnétique'],
 ['За шкалою NOAA при такому Kp сяйво бачили до','On the NOAA scale, at this Kp aurora has been seen as low as','Según la escala NOAA, con este Kp la aurora se ha visto hasta','Selon l’échelle NOAA, à ce Kp l’aurore a été vue jusqu’à'],
 ['Даних Kp немає — оцінки сяйва немає.','No Kp data — no aurora estimate.','Sin datos de Kp — sin estimación de aurora.','Pas de données Kp — pas d’estimation d’aurore.'],
 ['27-денний орієнтир NOAA не прогнозує конкретну бурю, тому межу сяйва з нього не оцінюємо.','The NOAA 27-day outlook does not forecast a specific storm, so no aurora extent is derived from it.','La perspectiva de 27 días de NOAA no pronostica una tormenta concreta; no se estima de ella el límite de la aurora.','La tendance NOAA à 27 jours ne prévoit pas de tempête précise : aucune limite d’aurore n’en est déduite.'],
 ['Це межа «бачили до», а не ймовірність; хмари й засвітка не враховані.','This is a “seen as low as” limit, not a probability; clouds and light pollution are not included.','Es un límite «se ha visto hasta», no una probabilidad; no incluye nubes ni contaminación lumínica.','C’est une limite « vue jusqu’à », pas une probabilité ; nuages et pollution lumineuse non pris en compte.'],
 ['Розрахунок','Calculation','Cálculo','Calcul'],
 ['прогноз Kp на добу','daily Kp forecast','pronóstico diario de Kp','prévision Kp journalière'],
];
STR.push(
 ['Орієнтир, не локальний прогноз','Reference, not a local forecast','Referencia, no un pronóstico local','Repère, pas une prévision locale'],
 ['Для цього Kp шкала не задає числової межі широти.','For this Kp the scale gives no numeric latitude limit.','Para este Kp la escala no da un límite numérico de latitud.','Pour ce Kp, l’échelle ne donne pas de limite numérique de latitude.'],
 ['Ймовірність побачити сяйво тут не розрахована.','The probability of seeing aurora here is not calculated.','No se calcula la probabilidad de ver auroras aquí.','La probabilité de voir une aurore ici n’est pas calculée.'],
 ['За денного світла сяйва не видно.','Aurora is not visible in daylight.','La aurora no es visible a la luz del día.','L’aurore n’est pas visible à la lumière du jour.'],
 ['Широта — наближення диполя IGRF-14, епоха 2025.','Latitude uses the IGRF-14 dipole approximation, epoch 2025.','Latitud aproximada con el dipolo IGRF-14, época 2025.','Latitude approchée par le dipôle IGRF-14, époque 2025.'],
 ['Спостереження Kp NOAA','Observed NOAA Kp','Kp observado NOAA','Kp observé NOAA'],
 ['Оцінка Kp GFZ','GFZ nowcast Kp','Kp estimado de GFZ','Kp estimé par GFZ'],
 ['Попередня оцінка Kp NOAA','Provisional NOAA Kp estimate','Estimación provisional de Kp NOAA','Estimation provisoire Kp NOAA'],
 ['Максимум за київську добу · прогноз NOAA, 3 дні','Maximum over the Kyiv day · NOAA 3-day forecast','Máximo del día de Kyiv · pronóstico NOAA de 3 días','Maximum sur la journée de Kyiv · prévision NOAA à 3 jours'],
 ['Орієнтир на добу UTC · NOAA, 27 днів','UTC-day outlook · NOAA, 27 days','Perspectiva del día UTC · NOAA, 27 días','Tendance du jour UTC · NOAA, 27 jours'],
 ['Хмари й засвітка тут не враховані.','Clouds and light pollution are not included here.','No se incluyen nubes ni contaminación lumínica.','Nuages et pollution lumineuse non inclus.'],
 ['Джерела','Sources','Fuentes','Sources'],
 ['Північ на обох краях; лінія — горизонт.','North at both edges; the line is the horizon.','Norte en ambos extremos; la línea es el horizonte.','Nord aux deux extrémités ; la ligne est l’horizon.'],
 ['Розрахунок неба недоступний.','Sky calculation unavailable.','Cálculo del cielo no disponible.','Calcul du ciel indisponible.'],
 ['Звичайна атмосферна рефракція; погода й рельєф не враховані.','Standard atmospheric refraction; weather and terrain are not included.','Refracción atmosférica estándar; no incluye tiempo ni relieve.','Réfraction atmosphérique standard ; météo et relief non inclus.']
);
function geomagLat(lat,lon){
 const s=Math.sin(rad(lat))*Math.sin(rad(POLE.lat))+Math.cos(rad(lat))*Math.cos(rad(POLE.lat))*Math.cos(rad(lon-POLE.lon));
 return deg(Math.asin(Math.max(-1,Math.min(1,s))));
}
function auroraFor(mlat,kp){
 if(!Number.isFinite(kp)||kp<0||kp>9)return {state:'no_kp'};
 if(!Number.isFinite(mlat)||Math.abs(mlat)>90)return {state:'no_location'};
 const row=NOAA_G.find(([k])=>kp>=k);
 return row?{state:'historical_extent',kp,limit:row[1]}:{state:'no_numeric_limit',kp};
}
// Position angle of the Moon's bright limb (Meeus, Astronomical Algorithms, eq. 48.5), degrees from north via east.
function brightLimb(sun,moon){
 const a0=rad(sun.ra*15),d0=rad(sun.dec),a=rad(moon.ra*15),d=rad(moon.dec);
 return (deg(Math.atan2(Math.cos(d0)*Math.sin(a0-a),Math.sin(d0)*Math.cos(d)-Math.cos(d0)*Math.sin(d)*Math.cos(a0-a)))+360)%360;
}
function parallactic(time,obs,eq){
 const H=rad(((Astronomy.SiderealTime(time)*15+obs.longitude-eq.ra*15)%360+360)%360),phi=rad(obs.latitude),d=rad(eq.dec);
 return deg(Math.atan2(Math.sin(H),Math.tan(phi)*Math.cos(d)-Math.sin(d)*Math.cos(H)));
}
function compute(now,loc){
 const time=Astronomy.MakeTime(now),obs=loc?new Astronomy.Observer(loc.lat,loc.lon,Number.isFinite(loc.elevation)?loc.elevation:0):null;
 const eq={},hz={};
 for(const b of BODIES){eq[b]=loc?Astronomy.Equator(b,time,obs,true,true):Astronomy.EquatorFromVector(Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(time),Astronomy.GeoVector(b,time,true)));if(loc)hz[b]=Astronomy.Horizon(time,obs,eq[b].ra,eq[b].dec,'normal');}
 const ill=Astronomy.Illumination('Moon',time),chi=brightLimb(eq.Sun,eq.Moon);
 const q=loc?parallactic(time,obs,eq.Moon):0;
 const phase=Astronomy.MoonPhase(time); // 0 new, 90 first quarter, 180 full, 270 last quarter
 return {time:now,loc,hz,fraction:ill.phase_fraction,phaseAngle:ill.phase_angle,phase,chi,q,limb:(chi-q+360)%360,waxing:phase<180};
}
// Lit region: bright half toward +x, terminator ellipse with rx = r·|1−2k|; then rotated to the limb angle.
function moonSvg(size){
 const r=size/2-4;
 return `<svg class="nr-sl-moon" viewBox="${-size/2} ${-size/2} ${size} ${size}" width="${size}" height="${size}" role="img">
<defs><radialGradient id="nrSlLit" cx="35%" cy="35%" r="75%"><stop offset="0" stop-color="#fffbea"/><stop offset=".6" stop-color="#e9e3cf"/><stop offset="1" stop-color="#a9a28c"/></radialGradient>
<radialGradient id="nrSlDark" cx="40%" cy="40%" r="70%"><stop offset="0" stop-color="#2b3247"/><stop offset="1" stop-color="#0d1120"/></radialGradient></defs>
<circle r="${r}" fill="url(#nrSlDark)"/><g><path fill="url(#nrSlLit)"/></g>
<circle r="${r}" fill="none" stroke="rgba(214,222,255,.42)" stroke-width="1.5"/></svg>`;
}
// Sky strip: azimuth 0–360 (N→E→S→W→N) left→right, altitude −90…90 bottom→top. Dots placed from computed values.
const BODY_RADIUS={Sun:8,Moon:6,Mercury:3.5,Venus:4.5,Mars:4.5,Jupiter:6,Saturn:5};
function bodySymbol(body){
 const radius=BODY_RADIUS[body];
 const rings=body==='Saturn'?'<ellipse rx="9" ry="3" transform="rotate(-22)" class="nr-sl-ring"/>':'';
 const bands=body==='Jupiter'?'<path d="M-4 -2h8 M-5 1h10" class="nr-sl-bands"/>':'';
 return '<circle r="'+(radius+5)+'" class="nr-sl-halo"/><circle r="'+radius+'" class="nr-sl-disc"/>'+rings+bands;
}
function skySvg(){
 const W=360,H=180;
 let s=`<svg class="nr-sl-sky" viewBox="0 0 ${W} ${H+16}" role="img" aria-label="${esc(observingCopy[li()].map)}"><rect width="360" height="90" class="nr-sl-air"/><rect y="90" width="360" height="90" class="nr-sl-ground"/><line x1="0" x2="360" y1="90" y2="90" class="nr-sl-horizon"/>`;
 for(let i=0;i<8;i++)s+=`<text x="${i*45+(i?0:6)}" y="192" class="nr-sl-tick">${esc(COMPASS[lang()][i])}</text>`;
 s+=`<text x="354" y="192" text-anchor="end" class="nr-sl-tick">${esc(COMPASS[lang()][0])}</text>`;
 for(const b of BODIES)s+=`<g class="nr-sl-body is-${b.toLowerCase()}" data-body="${b}"><line x1="0" y1="0" stroke="currentColor" stroke-opacity=".4"/>${bodySymbol(b)}<text>${esc(name(b))}</text></g>`;
 return s+'</svg>';
}
const wrapFrames=new WeakMap(),flatMaps=new WeakMap();
function flatNodes(chart){
 let nodes=flatMaps.get(chart);
 if(!nodes){
  const bodies=new Map();
  for(const dot of chart.querySelectorAll('.nr-sl-body')){
   bodies.set(dot.dataset.body,{dot,line:dot.querySelector('line'),text:dot.querySelector('text')});
  }
  nodes={bodies,order:[],air:chart.querySelector('.nr-sl-air')};
  flatMaps.set(chart,nodes);
 }
 return nodes;
}
function lightFlat(chart,light){
 const air=flatNodes(chart).air;
 // Both palettes read this variable on the leaf rectangle only.
 if(air&&air.style.getPropertyValue('--sky-light')!==light)air.style.setProperty('--sky-light',light);
}
function setSvg(node,key,value){
 const v=String(value);
 if(node.getAttribute(key)!==v)node.setAttribute(key,v);
}
// Resolve all label collisions from the same sample before mutating the SVG.
// Each chart retains one drawing record per body, independent of the clock metadata.
function fitsFlat(order,rank,y,left,right){
 if(y<15||y>175)return false;
 for(let i=0;i<rank;i++){
  const p=order[i];
  if(p.up&&left<p.right&&right>p.left&&Math.abs(p.labelYPos-y)<19)return false;
 }
 for(let i=0;i<order.length;i++){
  const p=order[i];
  if(left<p.x+p.r&&right>p.x-p.r&&y-14<p.y+p.r&&y+4>p.y-p.r)return false;
 }
 return true;
}
function projectFlat(nodes,c){
 const W=360,H=180,order=nodes.order,locale=li();
 // Reuse the seven drawing records. Start in body order on each sample
 // so equal azimuths never inherit a previous frame's label priority.
 order.length=0;
 for(const b of BODIES){
  const h=c.hz[b];if(!h)continue;
  const part=nodes.bodies.get(b);
  part.body=b;part.x=h.azimuth;part.y=90-h.altitude;part.up=h.altitude>0;
  part.r=(b==='Saturn'?9:BODY_RADIUS[b])+1;
  let j=order.length;
  while(j&&order[j-1].x>part.x){order[j]=order[j-1];j--;}
  order[j]=part;
 }
 for(let rank=0;rank<order.length;rank++){
  const part=order[rank],b=part.body,px=part.x,py=part.y,width=NAMES[b][locale].length*7.6+10;
  let gap=BODY_RADIUS[b]+6,right=px+gap+width>W,left=right?px-gap-width:px+gap;
  // Include the ascent and descent of 12px labels, also near the top of the chart.
  const preferredY=Math.max(15,Math.min(H-5,py+3));
  let labelY=preferredY;
  if(part.up){
   // If the entire column is occupied, try the other side and then a longer leader.
   search:for(let extra=0;extra<W;extra+=24){
    for(let side=0;side<2;side++){
     const end=side?!right:right;
     const distance=BODY_RADIUS[b]+6+extra,edge=end?px-distance-width:px+distance;
     if(edge<0||edge+width>W)continue;
     for(let i=0;i<=H;i+=3){
      if(fitsFlat(order,rank,preferredY-i,edge,edge+width))labelY=preferredY-i;
      else if(i&&fitsFlat(order,rank,preferredY+i,edge,edge+width))labelY=preferredY+i;
      else continue;
      gap=distance;right=end;left=edge;break search;
     }
    }
   }
   part.left=left;part.right=left+width;part.labelYPos=labelY;
  }
  part.dx=right?-gap:gap;part.dy=labelY-py;
 }
}
function updateSky(chart,c,motionOnly=false){
 const nodes=flatNodes(chart),dome=chart.hasAttribute('data-dome-active');
 if(!motionOnly){
  const at=c.time.toISOString();
  // Even at the same time, the dome observer must see location changes.
  if(dome||chart.dataset.at!==at)chart.dataset.at=at;
 }
 if(dome&&host.dataset.clockMode==='playing')return;
 if(!dome)projectFlat(nodes,c);
 for(const [b,part] of nodes.bodies){
  const h=c.hz[b];if(!h)continue;
  const {dot,line,text}=part;
  // Publish the numeric coordinates together with data-at. Intermediate
  // motion has its own position, including for crossings at north.
  const az=h.azimuth.toFixed(3);
  if(!motionOnly){
   const alt=h.altitude.toFixed(3);
   if(dot.dataset.alt!==alt)dot.dataset.alt=alt;
   if(dot.dataset.az!==az)dot.dataset.az=az;
   if(dome)part.previousAz=Number(az);
  }
  if(dome)continue;
  const {x,y,dx,dy}=part;
  const wrap=part.previousAz!==undefined&&Math.abs(part.previousAz-x)>180;
  part.previousAz=Number(az);
  if(wrap)dot.style.transition='none';
  const transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
  if(part.transform!==transform){dot.style.transform=transform;part.transform=transform;}
  const below=h.altitude<=0;
  if(part.below!==below){dot.classList.toggle('is-below',below);part.below=below;}
  // Hidden leaders and labels have no visual work between clock updates.
  // Always reconcile on rise, seek, pause, stop and return from 3D.
  if(!below||!motionOnly){
   if(part.labelX!==dx){
    setSvg(line,'x2',dx);setSvg(text,'x',dx);setSvg(text,'text-anchor',dx<0?'end':'start');
    part.labelX=dx;
   }
   if(part.labelY!==dy){
    setSvg(line,'y2',dy-3);setSvg(text,'y',dy);
    part.labelY=dy;
   }
  }
  if(wrap){
   // Paint the north crossing without interpolating across the entire map.
   // Avoid a synchronous layout for each planet. The latest crossing owns cleanup.
   cancelAnimationFrame(wrapFrames.get(dot));
   wrapFrames.set(dot,requestAnimationFrame(()=>{
    wrapFrames.set(dot,requestAnimationFrame(()=>{
     dot.style.removeProperty('transition');wrapFrames.delete(dot);
    }));
   }));
  }
 }
}
function selectKp(live,snapshot,now=Date.now(),online=navigator.onLine){
 if(!online)return {kp:null,kind:'missing'};
 const valid=k=>Number.isFinite(k)&&k>=0&&k<=9;
 const observed=window.SRP0Layout?.currentSignal(live,now,online);
 if(valid(observed?.kp)&&Number.isFinite(observed.observedAt)&&observed.observedAt<=now+300000)
  return {kp:observed.kp,kind:observed.provider==='gfz'?'gfz':observed.provisional?'provisional':'observed',stamp:observed.observedAt};
 const c=snapshot?.calculation,stamp=Date.parse(c?.generated_at),state=snapshot?.formula?.state||snapshot?.display?.state;
 if(state!=='fresh'||!valid(c?.kp_daily_max)||!Number.isFinite(stamp)||stamp>now+300000||now-stamp>7200000)return {kp:null,kind:'missing'};
 const kind=c.kp_source==='NOAA_3day_slots'?'forecast3':c.kp_source==='NOAA_27day_outlook'?'outlook27':null;
 return kind?{kp:c.kp_daily_max,kind,stamp}:{kp:null,kind:'missing'};
}
function kpToday(){
 const ds=window.NRCivilTime?.dayKey?.(Date.now(),'Europe/Kyiv');
 return selectKp(window.currentKpAuthority?.(),ds&&window.NRConsumerOverview?.snapshot?.(ds));
}
function auroraHtml(c){
 if(!c.loc)return '';
 const mlat=geomagLat(c.loc.lat,c.loc.lon),k=kpToday(),a=auroraFor(mlat,k.kp);
 const nf=new Intl.NumberFormat(window.NRLocale?.locale||'uk-UA',{maximumFractionDigits:2});
 const labels={observed:'Спостереження Kp NOAA',provisional:'Попередня оцінка Kp NOAA',gfz:'Оцінка Kp GFZ',forecast3:'Максимум за київську добу · прогноз NOAA, 3 дні',outlook27:'Орієнтир на добу UTC · NOAA, 27 днів'};
 // FP569d: a 27-day outlook value is a background expectation, not a storm forecast — no aurora extent from it.
 const body=(a.state==='no_kp'?tr('Даних Kp немає — оцінки сяйва немає.'):k.kind==='outlook27'?tr('27-денний орієнтир NOAA не прогнозує конкретну бурю, тому межу сяйва з нього не оцінюємо.'):a.limit?tr('За шкалою NOAA при такому Kp сяйво бачили до')+' ~'+a.limit+'°.':tr('Для цього Kp шкала не задає числової межі широти.'))+' '+tr('Ваша геомагнітна широта')+': ≈ '+nf.format(mlat)+'°.';
 const stamp=Number.isFinite(k.stamp)?(['forecast3','outlook27'].includes(k.kind)?tr('Розрахунок')+': ':'')+new Intl.DateTimeFormat(window.NRLocale?.locale||'uk-UA',{timeZone:'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(k.stamp))+' UTC':'';
 // FP569l: one plain sentence first (NOAA scale vs your geomagnetic latitude); the technical lines follow.
 const li=Math.max(0,['uk','en','es','fr'].indexOf(window.NRLocale?.language||'uk'));
 const lead=a.state==='no_kp'?['Сяйво: даних про бурю зараз немає.','Aurora: no storm data right now.','Aurora: sin datos de tormenta ahora.','Aurore : pas de données d’orage pour l’instant.'][li]
  :k.kind==='outlook27'?['Сяйво: є лише далекий орієнтир — оцінки немає.','Aurora: only a long-range outlook — no estimate.','Aurora: solo hay una perspectiva lejana; sin estimación.','Aurore : seulement une tendance lointaine ; pas d’estimation.'][li]
  :a.limit&&Math.abs(mlat)>=a.limit?['Сяйво: за такої бурі його бачили й на вашій широті — навіть за ясного неба видимість залежить від місцевих умов.','Aurora: storms like this were seen at your latitude — visibility depends on local conditions even under clear skies.','Aurora: con tormentas así se ha visto en su latitud; la visibilidad depende de las condiciones locales.','Aurore : vue à votre latitude lors de tels orages ; la visibilité dépend des conditions locales.'][li]
  :a.limit?['Сяйво: історична межа для цього Kp лежить ближче до геомагнітних полюсів.','Aurora: the historical boundary for this Kp is closer to the geomagnetic poles.','Aurora: el límite histórico para este Kp está más cerca de los polos geomagnéticos.','Aurore : la limite historique pour ce Kp est plus proche des pôles géomagnétiques.'][li]
  :['Сяйво: для цього Kp історична шкала NOAA не вказує межу широти.','Aurora: the NOAA historical scale gives no latitude boundary for this Kp.','Aurora: la escala histórica de NOAA no da un límite de latitud para este Kp.','Aurore : l’échelle historique de la NOAA ne donne aucune limite de latitude pour ce Kp.'][li];
 return `<div class="nr-sl-aurora" data-aurora="${a.state}" data-mlat="${mlat.toFixed(2)}" data-kp-kind="${k.kind}"><p class="nr-sl-aurora-lead"><b>${esc(lead)}</b></p><b>${esc(tr('Сяйво'))} · ${esc(tr('Орієнтир, не локальний прогноз'))}</b><p>${esc(body)}</p>${k.kp!==null?`<p>Kp ${esc(nf.format(k.kp))} · ${esc(tr(labels[k.kind]))} · ${esc(stamp)}</p>`:''}<p>${esc(tr('Ймовірність побачити сяйво тут не розрахована.'))} ${c.hz.Sun?.altitude>0?esc(tr('За денного світла сяйва не видно.')):''}</p><small>${esc(tr('Хмари й засвітка тут не враховані.'))} ${esc(tr('Широта — наближення диполя IGRF-14, епоха 2025.'))}</small></div>`;
}
const plainSky=[
 {up:'Над горизонтом',none:'Усі вибрані світила зараз під горизонтом.',details:'Висота й азимут у градусах',note:'Положення над горизонтом саме по собі не гарантує видимості.',darkMoon:'Близько до молодика'},
 {up:'Above the horizon',none:'None of these bodies are above the horizon at this time.',details:'Altitude and azimuth in degrees',note:'A position above the horizon does not guarantee visibility.',darkMoon:'Nearly new Moon'},
 {up:'Sobre el horizonte',none:'Ninguno de estos astros está sobre el horizonte a esta hora.',details:'Altura y acimut en grados',note:'Una posición sobre el horizonte no garantiza la visibilidad.',darkMoon:'Luna casi nueva'},
 {up:'Au-dessus de l’horizon',none:'Aucun de ces astres n’est au-dessus de l’horizon à cette heure.',details:'Hauteur et azimut en degrés',note:'Une position au-dessus de l’horizon ne garantit pas la visibilité.',darkMoon:'Lune presque nouvelle'}
];
const DIRECTIONS=[
 ['північ','північний схід','схід','південний схід','південь','південний захід','захід','північний захід'],
 ['north','north-east','east','south-east','south','south-west','west','north-west'],
 ['norte','noreste','este','sureste','sur','suroeste','oeste','noroeste'],
 ['nord','nord-est','est','sud-est','sud','sud-ouest','ouest','nord-ouest']
];
const observingCopy=[
 {look:'Куди дивитися',sunCare:'Не дивіться прямо на Сонце.',low:'низько',high:'високо',map:'Карта горизонту',shadow:'Місяць під горизонтом'},
 {look:'Where to look',sunCare:'Do not look directly at the Sun.',low:'low',high:'high',map:'Horizon map',shadow:'Moon below the horizon'},
 {look:'Dónde mirar',sunCare:'No mires directamente al Sol.',low:'bajo',high:'alto',map:'Mapa del horizonte',shadow:'Luna bajo el horizonte'},
 {look:'Où regarder',sunCare:'Ne regardez pas directement le Soleil.',low:'bas',high:'haut',map:'Carte de l’horizon',shadow:'Lune sous l’horizon'}
];
const direction=az=>DIRECTIONS[li()][Math.round(az/45+8)%8];
const summaryContent=new WeakMap(),horizonKeys=new WeakMap();
// Keep fixed DOM slots, including text nodes. An object crossing the horizon
// changes visibility and accessible names without inserting any descendants.
function prepareRanks(list){
 while(list.childElementCount<BODIES.length){
  const row=document.createElement('li');
  for(const tag of ['strong','span']){
   const label=document.createElement(tag);
   label.append(document.createTextNode(''));
   row.append(label);
  }
  list.append(row);
 }
}
function horizonSummary(c,summary){
 const words=plainSky[li()],guide=observingCopy[li()];
 const up=BODIES.filter(body=>c.hz[body].altitude>0).sort((a,b)=>c.hz[b].altitude-c.hz[a].altitude);
 // Reconcile the visible list by body. A direction change must not rebuild the entire summary.
 const list=summary?.querySelector('.nr-sl-above');
 if(list&&up.length){
  // Rows have no interactive children. Update each altitude rank in place, including its identity.
  // Compare what is actually displayed, including rank, language and direction.
  // Compare discrete visual bins before formatting translated labels.
  let key=lang();
  for(const body of up){
   const {azimuth,altitude}=c.hz[body];
   key+=body+Math.round(azimuth/45+8)%8+(altitude<15?'L':altitude>=45?'H':'M');
  }
  if(horizonKeys.get(list)===key)return null;
  horizonKeys.set(list,key);
  if(list.childElementCount<BODIES.length)prepareRanks(list);
  for(let i=up.length;i<list.childElementCount;i++){
   const row=list.children[i];
   if(!row.hasAttribute("data-look-body"))continue;
   delete row.dataset.lookBody;
   writeText(row.firstElementChild,'');writeText(row.lastElementChild,'');
  }
  for(const [rank,body] of up.entries()){
   const row=list.children[rank];
   if(row.dataset.lookBody!==body)row.dataset.lookBody=body;
   writeText(row.firstElementChild,name(body));
   writeText(row.lastElementChild,description(body));
  }
  writeText(summary.firstElementChild,words.up+' · '+guide.look);
  writeText(summary.lastElementChild,words.note+(up.includes('Sun')?' '+guide.sunCare:''));
  summaryContent.delete(summary);
  return null;
 }
 function description(body){
  const {azimuth,altitude}=c.hz[body];
  const height=altitude<15?guide.low:altitude>=45?guide.high:'';
  return [direction(azimuth),height].filter(Boolean).join(' · ');
 }
 const rows=up.map(body=>{
  return '<li data-look-body="'+body+'"><strong>'+esc(name(body))+'</strong><span>'+esc(description(body))+'</span></li>';
 }).join('');
 const above=rows?'<ul class="nr-sl-above">'+rows+'</ul>':'<p class="nr-sl-none">'+esc(words.none)+'</p>';
 const safety=up.includes('Sun')?' '+guide.sunCare:'';
 return '<h3 class="nr-sl-horizon-summary">'+esc(words.up+' · '+guide.look)+'</h3>'+above+'<p class="nr-sl-chart-note">'+esc(words.note+safety)+'</p>';
}
function sunCard(){
 return '<div class="nr-sl-suncard"><b>'+esc(name('Sun'))+'</b><div class="sr-sun-track"><svg class="nr-sl-sun-height" viewBox="0 0 90 96" role="img">'+
  '<path d="M7 48h76"/></svg><svg data-sun-symbol aria-hidden="true" viewBox="0 -48 90 96"><circle class="nr-sl-sun-halo" cx="45" r="16"/>'+
  '<circle class="nr-sl-sun-dot" cx="45" r="7"/></svg></div><small></small></div>';
}
function writeText(el,value){
 if(el.textContent===value)return;
 if(el.firstChild?.nodeType===Node.TEXT_NODE&&el.childNodes.length===1)el.firstChild.data=value;
 else el.textContent=value;
}
let sunElements,solarRun;
function solarShift(alt){
 const y=(48-alt*.39).toFixed(3);
 return 'translate3d(0,'+((y-48)*100/96)+'%,0)';
}
function cancelRun(){
 if(!solarRun)return;
 // Restore the latest exact base values before releasing compositor ownership.
 if(solarRun.baseSun!=null)solarRun.target.style.transform=solarRun.baseSun;
 if(solarRun.baseLight!=null)solarRun.overlay.style.opacity=solarRun.baseLight;
 solarRun.sun.cancel();solarRun.light?.cancel();solarRun=null;
}
// Interpolate only visual transforms between exact worker samples. The
// overview and position list stay on the shared clock.
function extendRun(sample=last){
 const symbol=sunElements?.symbol,clock=window.SRSkyTime;
 if(!sample?.loc||!active()||!symbol?.isConnected||!symbol.animate||!clock?.playbackTime||
    host.dataset.clockMode!=='playing'||!host.classList.contains('nr-sl-motion')||
    inView.get(frameNodes.top)===false){cancelRun();return;}
 const at=+sample.time;
 if(solarRun&&solarRun.until>at&&solarRun.target===symbol)return;
 cancelRun();
 const begin=clock.playbackTime(at);
 if(!Number.isFinite(begin))return;
 // Walk the sorted index once. This synchronous read never publishes or copies dome frames.
 if(bufferPlace!==observerKey(sample.loc))return;
 let until=at,ms=0;
 const first=afterFrame(at),limit=Math.min(first+8,frameTimes.length);
 const points=[[0,sample.hz.Sun.altitude]];
 for(let i=first;i<limit;i++){
  const next=frameTimes[i];
  if(next-until>stepLimit)break;
  const t=clock.playbackTime(next);
  if(!Number.isFinite(t)||t<=begin+ms)break;
  ms=t-begin;until=next;points.push([ms,frames.get(next).hz.Sun.altitude]);
 }
 if(!ms||begin+ms<=performance.now())return;
 const timing={duration:ms,fill:'both',easing:'linear'};
 const sun=symbol.animate(points.map(([t,h])=>({offset:t/ms,transform:solarShift(h)})),timing);
 sun.startTime=begin;
 solarRun={sun,until,target:symbol,overlay:frameNodes.overlay};
 const tones=points.map(([t,h])=>({offset:t/ms,opacity:clock.light(h).toFixed(3)}));
 if(tones.some(v=>v.opacity!==tones[0].opacity)){
  solarRun.light=frameNodes.overlay.animate(tones,timing);
  solarRun.light.startTime=begin;
 }
}
window.addEventListener('sr:sky-buffer',()=>{if(host?.dataset.clockMode==='playing')extendRun();});
function updateSun(card,c,instant){
 if(sunElements?.card!==card)sunElements={card,svg:card.querySelector('svg'),symbol:card.querySelector('[data-sun-symbol]'),labelNode:card.querySelector('small')};
 const {svg,symbol,labelNode}=sunElements;
 const {altitude,azimuth}=c.hz.Sun,up=altitude>0;
 const label=tr(up?'над горизонтом':'під горизонтом')+(up?' · '+direction(azimuth):'');
 const alt=altitude.toFixed(3);
 if(card.dataset.sunAlt!==alt)card.dataset.sunAlt=alt;
 if(card.dataset.sunUp!==String(up))card.dataset.sunUp=String(up);
 if(card.dataset.at!==instant)card.dataset.at=instant;

 if(svg.getAttribute('aria-label')!==label)svg.setAttribute('aria-label',label);
 if(solarRun?.target===symbol)solarRun.baseSun=solarShift(altitude);
 else symbol.style.transform=solarShift(altitude);
 writeText(labelNode,label);
}
function listHtml(c){
 if(!c.loc)return '<p class="nr-sl-noloc">'+esc(tr('Натисніть «Місце» й виберіть місто, щоб побачити, які світила над горизонтом.'))+'</p>';
 return '<ul class="nr-sl-list">'+BODIES.map(b=>'<li data-body="'+b+'"><b>'+esc(name(b))+'</b><span></span></li>').join('')+'</ul>';
}
let numberLocale,numberFormat;
function updateRow(item,c){
 const locale=window.NRLocale?.locale||'uk-UA';
 if(numberLocale!==locale){numberFormat=new Intl.NumberFormat(locale,{maximumFractionDigits:2});numberLocale=locale;}
 const h=c.hz[item.dataset.body],up=h.altitude>0;
 const visibility=up?'is-up':'is-down';
 if(item.className!==visibility)item.className=visibility;
 // One stable text node per body. The compass and horizon labels
 // are preserved for screen readers and update with the same sample.
 writeText(item.lastElementChild,` ${numberFormat.format(h.altitude)}° · ${compass(h.azimuth)} ${numberFormat.format(h.azimuth)}° — ${tr(up?'над горизонтом':'під горизонтом')}`);
}
function updateList(list,c,lazy=false){
 for(const item of list.children)if(canPaint(item,lazy))updateRow(item,c);
}
const STYLE=`.nr-sl{margin:14px 0;padding:18px;overflow:hidden}.nr-sl a{color:inherit}.nr-sl-aurora p{margin:.35rem 0}.nr-sl-chart-note{font-size:.8rem;opacity:.8}.nr-sl h2{margin:0 0 8px}

#nrRoute-panch>.nr-sl{display:flex;flex-direction:column;gap:12px}
.nr-sl-header{order:-4;gap:12px;align-items:flex-start}
.nr-sl-header h2{font-size:clamp(1.32rem,3.5vw,1.85rem);line-height:1.16;margin:0 0 4px}
.nr-sl-header [data-sky-place-label]{color:#c0cfe5;line-height:1.35}
.nr-sl>[data-live-content]{display:contents}
#nrRoute-panch .nr-sl>.sr-time-controls{order:-2;margin:0;padding:10px 12px;border-color:#506880;background:#101d31}
.nr-sl>.nr-sl-summary{order:-1;margin:0}
.nr-sl-top{order:-3;display:grid;grid-template-columns:minmax(0,1fr);align-items:end;min-height:clamp(174px,32vw,235px);position:relative;isolation:isolate;overflow:hidden;border:1px solid #566e87;border-radius:17px;background:#122338 url('SkyRhythm horizon.webp') center 84%/cover no-repeat}
.nr-sl-top::before,.nr-sl-light{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none}
.nr-sl-top::before{background:linear-gradient(180deg,#09152719 12%,#091527a8 60%,#070e19ee 100%)}
.nr-sl-light{background:linear-gradient(180deg,#426a8a75,transparent 72%);opacity:0}
.nr-sl-lights{min-width:0;padding:8px 10px 12px;overflow-wrap:anywhere}
.nr-sl .nr-sl-lights :is(.nr-sl-suncard,.nr-sl-moonbox){border:0;background:transparent;align-self:end;color:#f4f7fc;padding:2px 4px}
.nr-sl .nr-sl-lights .nr-sl-moonbox :is(canvas,svg){width:clamp(78px,19vw,114px)!important;height:auto!important;aspect-ratio:1}
.nr-sl .nr-sl-lights small{color:#dbe6f3}
@media(prefers-contrast:more){.nr-sl-top::before{background:#091527bb}}
@media(forced-colors:active){.nr-sl-top{background:Canvas}.nr-sl-top::before,.nr-sl-light{display:none}.nr-sl .nr-sl-lights :is(.nr-sl-suncard,.nr-sl-moonbox),.nr-sl .nr-sl-lights small{color:CanvasText}}
@media(prefers-reduced-motion:no-preference){.nr-sl-motion:is([data-clock-mode=playing],[data-clock-mode=selected]) .nr-sl-light{will-change:opacity}}
.nr-sl-map{min-width:0}.nr-sl-map .nr-sl-chart-note{margin:4px 0 0}
body.sr-live-sky-ready .wow-header-moon{display:none!important}
.nr-sl-lights{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:8px}
.nr-sl-lights:has(.nr-sl-moonbox:only-child){grid-template-columns:1fr}
.nr-sl-suncard,.nr-sl .nr-sl-moonbox{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;border:1px solid #526c95;border-radius:14px;background:#101e36;padding:6px;text-align:center;font-size:.85rem}
.nr-sl-suncard b,.nr-sl-moonbox>span{font-weight:650}
.nr-sl-suncard small,.nr-sl-moonbox small{max-width:100%;font-size:.73rem;line-height:1.25;color:#c9d5ed}
.sr-sun-track{position:relative;width:62px;height:65px}
.sr-sun-track [data-sun-symbol]{position:absolute;inset:0;width:100%;height:100%;overflow:visible;will-change:transform}
.nr-sl-sun-height{display:block;width:62px;height:65px;overflow:visible;contain:layout size;transform:translateZ(0)}
.nr-sl-sun-height path{stroke:#99b0d2;stroke-dasharray:3 2}
.nr-sl-sun-halo{fill:#ffb640;opacity:.3}.nr-sl-sun-dot{fill:#ffda7c;stroke:#fff1bd}
.nr-sl-suncard[data-sun-up=false] .nr-sl-sun-halo{display:none}
.nr-sl-suncard[data-sun-up=false] .nr-sl-sun-dot{fill:#1d2d49;stroke:#ffda7c}
.nr-sl .nr-sl-moonbox :is(canvas,svg){width:76px!important;height:76px!important;max-width:100%}
.nr-sl .nr-sl-moonbox canvas[hidden]{display:none!important}
.nr-sl .nr-sl-positions-title,.nr-sl .nr-sl-summary h3{margin:0;font-size:1rem;line-height:1.3}
.nr-sl-list li{overflow-wrap:anywhere;contain:layout style;font-variant-numeric:tabular-nums}.nr-sl-list{list-style:none;margin:12px 0 0;padding:0;font-size:.92rem;line-height:1.55}
@media(min-width:670px){.nr-sl-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:10px}}.nr-sl-list .is-down{opacity:.6}
.nr-sl-sky{width:100%;max-width:640px;height:auto;margin:10px auto 0;display:block}.nr-sl-air{fill:rgba(60,90,150,.18)}.nr-sl-ground{fill:rgba(0,0,0,.35)}.nr-sl-horizon{stroke:rgba(255,255,255,.4)}
.nr-sl-tick{fill:currentColor;font-size:11px;opacity:.85}.nr-sl-body{--planet:#cfd8ff}.nr-sl-body .nr-sl-disc{fill:var(--planet);stroke:#edf3ff;stroke-width:.75}
.nr-sl-body .nr-sl-halo{fill:var(--planet);opacity:.21}
.nr-sl-body.is-sun{--planet:#ffd36b}.nr-sl-body.is-moon{--planet:#f3efe0}
.nr-sl-body.is-below .nr-sl-halo{opacity:0}.nr-sl-body.is-below .nr-sl-disc{fill:#172541;stroke:var(--planet)}
.nr-sl-ring{fill:none;stroke:#f4dfa0;stroke-width:1.2}.nr-sl-bands{fill:none;stroke:#9d5536;stroke-width:1.1}
.nr-sl-body text{fill:currentColor;font-size:12px}.nr-sl-body.is-below{opacity:.45}.nr-sl-body.is-below :is(text,line,.nr-sl-ring,.nr-sl-bands){display:none}
.nr-sl.nr-sl-motion[data-clock-mode=playing] .nr-sl-body{transition:transform 72ms linear}
.nr-sl .nr-sl-air{fill:rgb(29 91 154 / calc(.16 + .58 * var(--sky-light,0)))}
.nr-sl .nr-sl-moonbox{background:radial-gradient(ellipse at 50% 28%,#344267,#111a32 72%)}
.nr-sl .nr-sl-moonbox small{max-width:min(100%,16rem);min-block-size:2.5em}
@media(max-width:400px){.nr-sl .nr-sl-moonbox small{min-block-size:3.75em}}
.nr-sl-body.is-mercury{--planet:#bfc6d3}.nr-sl-body.is-venus{--planet:#ffd1a5}.nr-sl-body.is-mars{--planet:#ff8d70}.nr-sl-body.is-jupiter{--planet:#ffbf86}.nr-sl-body.is-saturn{--planet:#ead98d}
@media (prefers-reduced-motion:reduce){.nr-sl-body{transition:none!important}}
.nr-sl-aurora{margin:.6rem 0 0;font-size:.92rem}.nr-sl-aurora span,.nr-sl-aurora small{display:block;opacity:.85;font-size:.82rem}
.nr-sl-positions{margin-top:12px}
.nr-sl .nr-sl-positions>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;box-sizing:border-box;padding:10px 12px;border:1px solid #526c95;border-radius:12px;background:#172540;cursor:pointer;font-weight:600}
.nr-sl .nr-sl-positions>summary::-webkit-details-marker{display:none}
.nr-sl .nr-sl-positions>summary::after{content:"";flex:none;width:8px;height:8px;margin-inline-end:3px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg)}
.nr-sl .nr-sl-positions[open]>summary::after{transform:rotate(225deg)}
.nr-sl .nr-sl-positions>summary:focus-visible{outline:2px solid #86d9ff;outline-offset:2px}
.nr-sl-summary{margin:0 0 10px;padding:9px 10px;border:1px solid #526c95;border-radius:14px;background:#172540}
.nr-sl-summary .nr-sl-chart-note,.nr-sl-summary .nr-sl-none{margin:5px 0 0;color:#e1e9fa;opacity:1;line-height:1.35}
.nr-sl:is([data-clock-mode=playing],[data-clock-mode=selected]) .nr-sl-summary{will-change:transform}
.nr-sl-above{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(85px,1fr));gap:4px;margin:5px 0 0;padding:0}
.nr-sl-above li:not([data-look-body]){display:none!important}
.nr-sl-above li{contain:layout paint;overflow-wrap:anywhere;min-width:0;padding:3px 5px;background:#101d35;border-radius:6px;line-height:1.25}
.nr-sl-above strong{display:block;font-size:.86rem}.nr-sl-above span{display:block;color:#cfddf3;font-size:.76rem;min-block-size:2.5em}
@media(max-width:400px){.nr-sl{padding:12px}.nr-sl .sr-time-controls{padding:6px 10px}.nr-sl .sr-time-controls button{padding-inline:7px}.nr-sl .nr-sl-sky{margin-top:4px}}
.nr-sl-foot{margin:.5rem 0 0;font-size:.78rem;opacity:.8}.nr-sl-noloc{margin:0;font-size:.92rem}`;
let host=null,retry=null,last=null,moonCanvas=null,updateControls;
let footObserver,footVisible=true;
function watchFoot(foot){
 footObserver?.disconnect();footVisible=true;
 if(!window.IntersectionObserver)return;
 footObserver=new IntersectionObserver(entries=>{
  const entry=entries.at(-1);
  if(entry.target!==foot||!foot.isConnected)return;
  const refresh=!footVisible&&entry.isIntersecting;
  footVisible=entry.isIntersecting;
  if(refresh&&active())render({visibleOnly:true});
 });
 footObserver.observe(foot);
}
// Opening the drawer must not force us to position all SVG labels when the
// map is offscreen. Keep the overview live and catch up on entry or seek.
let positionsObserver,rowsObserver;
const inView=new WeakMap(),deferred=new WeakSet();
function canPaint(node,moving){
 if(moving&&inView.get(node)===false&&!node.contains(document.activeElement)){
  deferred.add(node);return false;
 }
 deferred.delete(node);return true;
}
function watchPositions(content,summary){
 positionsObserver?.disconnect();rowsObserver?.disconnect();
 if(!window.IntersectionObserver)return;
 positionsObserver=new IntersectionObserver(entries=>{
  let refresh=false;
  for(const {target,isIntersecting} of entries){
   if(!target.isConnected||target!==summary&&!content.contains(target))continue;
   if(isIntersecting&&deferred.has(target))refresh=true;
   inView.set(target,isIntersecting);
  }
  if(inView.get(frameNodes?.top)===false)cancelRun();
  if(refresh&&active())render({visibleOnly:true});
 },{rootMargin:'64px'});
 positionsObserver.observe(summary);
 for(const element of content.querySelectorAll('.nr-sl-top,.nr-sl-chart'))positionsObserver.observe(element);
 // Rows need no map prefetch margin. Catch up from the last exact snapshot.
 rowsObserver=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!target.isConnected||!content.contains(target))continue;
   inView.set(target,isIntersecting);
   if(isIntersecting&&deferred.has(target)&&last?.hz?.[target.dataset.body]&&active()){
    updateRow(target,last);
    deferred.delete(target);
   }
  }
 });
 for(const item of content.querySelectorAll('.nr-sl-list>li'))rowsObserver.observe(item);
}
let moonNodes;
function drawMoon(c,stopping=false,instant=c.time.toISOString()){
 if(!moonNodes?.svg.isConnected){
  const box=host?.querySelector('.nr-sl-moonbox'),svg=box?.querySelector('.nr-sl-moon');if(!svg)return;
  moonNodes={box,svg,group:svg.querySelector('g'),path:svg.querySelector('path')};
 }
 const {box,svg}=moonNodes;
 if(svg.dataset.at!==instant)svg.dataset.at=instant;
 const size=152,r=size/2-4,k=c.fraction,rx=Math.abs(1-2*k)*r,sweep=k>0.5?1:0,th=rad(c.limb);
 // The label changes only with the rounded percentage or the language.
 const pct=Math.round(k*100),labelKey=lang()+'|'+pct;
 if(moonNodes.labelKey!==labelKey){moonNodes.label=moonLight(pct);moonNodes.labelKey=labelKey;}
 const label=moonNodes.label;
 if(svg.getAttribute('aria-label')!==label)svg.setAttribute('aria-label',label);
 const fraction=k.toFixed(6),limb=c.limb.toFixed(3),radius=rx.toFixed(3);
 if(svg.dataset.fraction!==fraction)svg.dataset.fraction=fraction;
 if(svg.dataset.limb!==limb)svg.dataset.limb=limb;
 if(svg.dataset.rx!==radius)svg.dataset.rx=radius;
 const showSvg=()=>{
 setSvg(moonNodes.group,'transform','rotate('+deg(Math.atan2(-Math.cos(th),-Math.sin(th))).toFixed(2)+')');
 setSvg(moonNodes.path,'d',`M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${rx.toFixed(2)} ${r} 0 0 ${sweep} 0 ${-r}Z`);
 if(svg.style.display)svg.style.display='';if(moonCanvas&&!moonCanvas.hidden)moonCanvas.hidden=true;};
 if(!window.NRMoonGL||navigator.connection?.saveData||dataReduced.matches){showSvg();return;}
 if(!moonCanvas){moonCanvas=document.createElement('canvas');moonCanvas.className='nr-sl-moon-gl';moonCanvas.setAttribute('role','img');}
 if(moonCanvas.parentElement!==box)svg.after(moonCanvas);
 if(moonCanvas.getAttribute('aria-label')!==label)moonCanvas.setAttribute('aria-label',label);
 const ok=NRMoonGL.draw(moonCanvas,{phaseAngle:c.phaseAngle,limb:c.limb,size:152,playing:host.dataset.clockMode==='playing',onStopError:stopping?()=>{if(last===c&&active())showSvg();}:null});
 if(ok){if(moonCanvas.dataset.at!==instant)moonCanvas.dataset.at=instant;if(svg.style.display!=='none')svg.style.display='none';if(moonCanvas.hidden)moonCanvas.hidden=false;}else showSvg();
}
const reduced=matchMedia('(prefers-reduced-motion:reduce)'),dataReduced=matchMedia('(prefers-reduced-data:reduce)');
function active(){return !document.hidden&&location.hash.split('?')[0]==='#panch';}
function motion(){
 const on=active()&&document.documentElement.classList.contains('sr-sky-motion')&&!document.documentElement.classList.contains('nr-design-motion-off')&&!reduced.matches&&!dataReduced.matches&&!navigator.connection?.saveData;
 if(!on)cancelRun();
 if(host){host.classList.toggle('nr-sl-motion',on);if(!on)for(const a of host.getAnimations({subtree:true}))a.cancel();}
 return on;
}
function mount(){
 if(host?.isConnected)return true;
 const route=document.getElementById('nrRoute-panch'),scene=route?.querySelector(':scope > [data-sky]');
 if(!route||!scene||typeof window.Astronomy==='undefined')return false;
 if(!document.getElementById('nrSkyLiveStyle')){const s=document.createElement('style');s.id='nrSkyLiveStyle';s.textContent=STYLE;document.head.append(s);}
 host=document.createElement('section');host.className='nr-card nr-sl';host.dataset.skyLive='';host.setAttribute('translate','no');// The weather module may have mounted before this lazy script.
 const weather=route.querySelector(':scope > [data-space-scene=sky]');
 (weather&&weather.compareDocumentPosition(scene)&Node.DOCUMENT_POSITION_FOLLOWING?weather:scene).before(host);
 const heading=document.createElement('h2');heading.id='nrSkyLiveHeading';host.setAttribute('aria-labelledby',heading.id);
 const header=document.createElement('div');header.className='sr-dl-head nr-sl-header';
 const placeButton=document.createElement('button');placeButton.type='button';placeButton.dataset.livePlace='';
 placeButton.onclick=()=>window.SRDayLineView?.openPlace(placeButton);
 const title=document.createElement('div'),placeLabel=document.createElement('small');
 placeLabel.dataset.skyPlaceLabel='';
 title.append(heading,placeLabel);header.append(title,placeButton);host.append(header);
 const guide=document.createElement('div');guide.className='nr-sl-summary';host.append(guide);
 updateControls=SRSkyTime.controls(host);motion();warmSky();
 return true;
}
let ovationModule, ovationLoad;
function showOvation(s,c){
 const panel=host.querySelector('[data-local-ovation]');
 const hide=s.mode!=='now'||!c.loc;
 if(panel.hidden!==hide)panel.hidden=hide;
 if(panel.hidden)return;
 if(ovationModule){
  ovationModule.updatePanel(panel,c.loc,s.zone,lang(),dataReduced.matches||navigator.connection?.saveData,sync);
 }else if(!ovationLoad){
  ovationLoad=import('./sky_ovation_v1.js?v=1').then(module=>{
   ovationModule=module;
   sync();
  }).catch(()=>{
   panel.textContent=['Дані OVATION недоступні.','OVATION data unavailable.','Datos de OVATION no disponibles.','Données OVATION indisponibles.'][li()];
   ovationLoad=null;
  });
 }
}
let newMoonDay,newMoonAt,newMoonLabelKey,newMoonLabel;
function nearNewMoon(c,zone){
 if(c.fraction>=.02)return '';
 const day=Math.floor(+c.time/864e5);
 if(day!==newMoonDay){
  const from=new Date((day-1.5)*864e5);
  newMoonAt=Astronomy.SearchMoonPhase(0,from,4)?.date;newMoonDay=day;
 }
 if(!newMoonAt||Math.abs(newMoonAt-c.time)>=1.5*864e5)return '';
 const locale=window.NRLocale?.locale||'uk-UA',key=[+newMoonAt,zone,locale,lang()].join('|');
 if(key!==newMoonLabelKey){
  const time=new Intl.DateTimeFormat(locale,{timeZone:zone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(newMoonAt);
  newMoonLabel=['Молодик','New Moon','Luna nueva','Nouvelle Lune'][li()]+' · '+time;newMoonLabelKey=key;
 }
 return newMoonLabel;
}
function markSkyReady(ready){
 const classes=document.body.classList;
 if(classes.contains('sr-live-sky-ready')!==ready)classes.toggle('sr-live-sky-ready',ready);
}
let clockContext,frameNodes;
function render(state){
 if(!active()||!window.SRSkyTime)return;
 if(!mount()){clearTimeout(retry);retry=setTimeout(render,250);return;}
 const s=state?.detail?.at!==undefined?state.detail:SRSkyTime.snapshot();
 if(s.mode!=='playing')cancelRun();
 if(s.resuming&&last&&+last.time===s.at&&host.dataset.clockMode==='selected'&&host.dataset.state==='ready'&&frameNodes?.overlay?.isConnected&&
    clockContext===[lang(),s.zone,observerKey(s.loc),s.loc?.example,s.loc&&SRSkyTime.cityLabel(s.loc)].join('|')&&Object.values(frameNodes).every(n=>!n||n.isConnected)){
  host.dataset.clockMode='playing';
  updateControls(s);extendRun();
  return;
 }
 let c;try{c=frameFor(s);}catch(e){if(host.dataset.state!=='error')host.dataset.state='error';markSkyReady(false);return;}
 const context=[lang(),s.zone,observerKey(c.loc),c.loc?.example,c.loc&&SRSkyTime.cityLabel(c.loc)].join('|');
 // The final selected instant still needs dynamic content but not a second
 // pass over unchanged navigation, source links and observer settings.
 const moving=(s.mode==='playing'||(s.playbackStop&&host.dataset.clockMode==='playing'))&&clockContext===context&&host.dataset.state==='ready'&&frameNodes?.overlay?.isConnected&&host.dataset.clockMode!=='now';
 const same=moving&&s.resuming&&frameNodes&&Object.values(frameNodes).every(node=>!node||node.isConnected)&&last&&+last.time===s.at;
 clockContext=context;
 last=c;
 if(host.dataset.state!=='ready')host.dataset.state='ready';
 markSkyReady(true);
 const instant=c.time.toISOString();
 if(host.dataset.time!==instant)host.dataset.time=instant;
 if(host.dataset.clockMode!==s.mode)host.dataset.clockMode=s.mode;
 updateControls(s);
 if(same)return;
 if(!moving){
 const heading=s.mode==='now'?tr('Небо зараз'):['Небо у вибраний час','Sky at the selected time','Cielo a la hora elegida','Ciel à l’heure choisie'][li()];
 writeText(host.querySelector('h2'),c.loc?.example?['Небо над Києвом','Sky above Kyiv','Cielo sobre Kyiv','Ciel au-dessus de Kyiv'][li()]:heading);
 const placeLabel=host.querySelector('[data-sky-place-label]');
 const city=c.loc?.example?['Київ · типове місце','Kyiv · default location','Kyiv · lugar predeterminado','Kyiv · lieu par défaut'][li()]
  :SRSkyTime.cityLabel(c.loc)||['Ваше місце','Your location','Tu ubicación','Votre emplacement'][li()];
 if(placeLabel.textContent!==city)placeLabel.textContent=city;
 writeText(host.querySelector('[data-live-place]'),['Місце','Place','Lugar','Lieu'][li()]);
 }
 const light=SRSkyTime.light(c.hz.Sun?.altitude??-18).toFixed(3);
 const zone=s.zone;
 const summary=moving&&frameNodes?.summary?.isConnected?frameNodes.summary:host.querySelector('.nr-sl-summary');
 const partial=moving||state?.visibleOnly===true;
 const nextSummary=canPaint(summary,partial)?(c.loc?horizonSummary(c,summary):''):null;
 if(nextSummary!==null&&summaryContent.get(summary)!==nextSummary){
  summary.innerHTML=nextSummary;
  const ranks=summary.querySelector('.nr-sl-above');if(ranks)prepareRanks(ranks);
  summaryContent.set(summary,nextSummary);
 }
 // Stable interactive links live outside the refreshed numeric content. Dot identity survives every tick.
 const reuse=moving&&frameNodes?.summary===summary&&Object.values(frameNodes).every(n=>!n||n.isConnected);
 let content=reuse?frameNodes.content:host.querySelector('[data-live-content]');
 if(!reuse){
 if(!content){content=document.createElement('div');content.dataset.liveContent='';host.append(content);const links=document.createElement('p');links.className='nr-sl-sources';links.innerHTML='<span></span>: <a href="https://www.spaceweather.gov/noaa-scales-explanation" target="_blank" rel="noopener noreferrer">NOAA G</a> · <a href="https://www.spaceweather.gov/products/aurora-30-minute-forecast" target="_blank" rel="noopener noreferrer">OVATION</a> · <a href="https://wdc.kugi.kyoto-u.ac.jp/poles/polesexp.html" target="_blank" rel="noopener noreferrer">IGRF-14</a>';host.append(links);}
 let ovation=reuse?frameNodes.ovation:host.querySelector('[data-local-ovation]');
 if(!ovation){
  ovation=document.createElement('section');ovation.dataset.localOvation='';ovation.className='nr-sl-aurora';
  ovation.setAttribute('aria-live','polite');content.after(ovation);
 }
 if(!moving){showOvation(s,c);writeText(host.querySelector('.nr-sl-sources span'),tr('Джерела'));}
 const sig=[lang(),Boolean(c.loc),Boolean(c.loc?.example)].join(':');
 if(content.dataset.sig!==sig){
  // A locale or location change rebuilds the map, but the clock is shared.
  const dockedClock=content.querySelector('.nr-sl-chart > .sr-time-controls');
  if(dockedClock)summary.after(dockedClock);
  const horizonWasOpen=content.querySelector('.nr-sl-positions')?.open??true;
 content.innerHTML=`
 <div class="nr-sl-top"><span aria-hidden="true" class="nr-sl-light"></span>
  <div class="nr-sl-lights">${c.loc?sunCard():''}
   <div class="nr-sl-moonbox">
    ${moonSvg(152)}<span></span>
    <small></small>
   </div>
  </div>
 </div>${c.loc?`
 ${c.loc.example?`<p class="nr-sl-chart-note" data-sky-example>${esc(['Зараз показано небо над Києвом. Щоб вибрати своє місто, натисніть «Місце».','Default place: Kyiv. Choose your city in “Place”.','Lugar predeterminado: Kyiv. Elige tu ciudad en «Lugar».','Lieu par défaut : Kyiv. Choisissez votre ville dans « Lieu ».'][li()])}</p>`:''}
 <details class="nr-sl-positions"><summary>${esc(observingCopy[li()].map)}</summary>
  <div class="nr-sl-map">
   <div class="nr-sl-chart">${skySvg()}</div><p class="nr-sl-chart-note">${esc(tr('Північ позначено з обох боків карти. Лінія показує горизонт.'))}</p></div>
  <h3 class="nr-sl-positions-title">${esc(plainSky[li()].details)}</h3>
  ${listHtml(c)}
 </details>`:listHtml(c)}
 <div data-aurora-content></div>
 <p class="nr-sl-foot"></p>`;
  content.dataset.sig=sig;
  watchFoot(content.querySelector('.nr-sl-foot'));
  watchPositions(content,summary);
  content.querySelector('.nr-sl-positions')?.addEventListener('toggle',e=>{
   if(e.currentTarget.open)render();
  });
  const details=content.querySelector('.nr-sl-positions');if(horizonWasOpen&&details)details.open=true;
  const credit=window.SRP0Layout?.cosmosCredit?.();if(credit)content.querySelector('.nr-sl-chart')?.after(credit);
 }
 if(!frameNodes||frameNodes.content!==content||Object.values(frameNodes).some(node=>node&&!node.isConnected)){
  const find=selector=>content.querySelector(selector);
  frameNodes={content,summary,ovation,top:find('.nr-sl-top'),chart:find('.nr-sl-chart'),list:find('.nr-sl-list'),overlay:find('.nr-sl-light'),sun:find('.nr-sl-suncard'),details:find('.nr-sl-positions'),
   sky:find('.nr-sl-sky'),moon:find('.nr-sl-moonbox>span'),note:find('.nr-sl-moonbox>small'),aurora:find('[data-aurora-content]'),foot:find('.nr-sl-foot')};
 }
 }
 // Keep the animated opacity on its own layer, outside the inherited style tree.
 const paintTop=canPaint(frameNodes.top,partial&&!s.playbackStop),overlay=frameNodes.overlay;
 if(paintTop){
  if(solarRun?.light&&solarRun.overlay===overlay)solarRun.baseLight=light;
  else if(+overlay.style.opacity!==+light)overlay.style.opacity=light;
 }
 if(c.loc){
  if(paintTop)updateSun(frameNodes.sun,c,instant);
  const details=frameNodes.details;
  if(details.open||!frameNodes.sky?.dataset.at||(!state?.visibleOnly&&!state?.detail?.playbackStop&&s.mode!=='playing')){
   const {list,chart}=frameNodes;
   // A stop still paints the exact Sun and Moon above, but keeps offscreen
   // positions deferred until the observer reports their return.
   const lazy=partial&&!s.playbackStop&&!!frameNodes.sky.dataset.at;
   if(canPaint(chart,lazy)){
    if(!frameNodes.sky.hasAttribute('data-dome-active'))lightFlat(frameNodes.sky,light);
    updateSky(frameNodes.sky,c);
   }
   // At rest even rows outside the viewport are reachable by the
   // accessibility cursor without triggering an intersection callback.
   if(list)updateList(list,c,lazy&&!s.playbackStop);
  }
 }
 if(paintTop){
 const pct=Math.round(c.fraction*100);
 // FP569k: near a new Moon say when it is (computed), instead of only «<1 %».
 let nmText='';try{nmText=nearNewMoon(c,zone);}catch(_){}
 const moonLabel=nmText?nmText+' · '+moonPercent(pct===0?'<1':pct):c.fraction>0&&pct===0?plainSky[li()].darkMoon+' · '+moonPercent('<1'):moonLight(pct);
 writeText(frameNodes.moon,moonLabel+' · '+tr(c.waxing?'росте':'спадає'));
 writeText(frameNodes.note,c.hz.Moon?.altitude<=0?observingCopy[li()].shadow:tr('Верх зображення спрямований до зеніту.'));
 }
 if(!moving){
 const aurora=frameNodes.aurora,forecast=s.mode==='now'?auroraHtml(c):'';
 if(aurora.dataset.html!==forecast){aurora.innerHTML=forecast;aurora.dataset.html=forecast;}
 }
 if(footVisible||(s.mode!=='playing'&&!s.playbackStop)){
  const foot=frameNodes.foot;
  let stamp=foot.querySelector('time');
  if(!stamp||foot.dataset.clockContext!==context){
   stamp=document.createElement('time');
   foot.replaceChildren(document.createTextNode(tr('Розрахунок')+': astronomy-engine 2.1.19 · '),stamp,document.createTextNode(' '+zone+(c.loc?' · '+c.loc.lat.toFixed(2)+', '+c.loc.lon.toFixed(2):'')+'. '+tr('Розрахунок враховує заломлення світла в атмосфері за стандартних умов. Місцеву погоду й рельєф не враховано.')));
   foot.dataset.clockContext=context;
  }
  SRSkyTime.clockText(stamp,SRSkyTime.timeText(s.at,zone));
 }
 if(paintTop)drawMoon(c,s.playbackStop,instant);
 if(s.mode==='playing'&&paintTop)extendRun();
}
// Intermediate worker samples drive the visible motion only. Keep last and
// the dome's data-at pair on the published clock until the next full render.
function renderMotion({detail:s}){
 if(!active()||s?.mode!=='playing'||host?.dataset.clockMode!=='playing'||
    !last||!frameNodes?.overlay?.isConnected||bufferPlace!==observerKey(s.loc)||
    observerKey(last?.loc)!==bufferPlace||s.at<=+last.time)return;
 const {top,details,chart,sky,overlay}=frameNodes;
 const paintTop=inView.get(top)!==false;
 const flat=details?.open&&sky?.isConnected&&!sky.hasAttribute('data-dome-active')&&inView.get(chart)!==false;
 if(!paintTop&&!flat)return;
 const c=frames.get(s.at);
 if(!c)return;
 const light=SRSkyTime.light(c.hz.Sun?.altitude??-18).toFixed(3);
 if(paintTop){
  // Roll the trajectory forward even if it ends between two full renders.
  extendRun(c);
  if(!solarRun&&c.loc&&sunElements?.symbol?.isConnected) sunElements.symbol.style.transform=solarShift(c.hz.Sun.altitude);
  if(!solarRun?.light&&+overlay.style.opacity!==+light)overlay.style.opacity=light;
  drawMoon(c);
 }
 if(flat){
  lightFlat(sky,light);
  updateSky(sky,c,true);
 }
}
window.addEventListener('sr:sky-motion-sample',renderMotion);
function sync(){
 clearTimeout(retry);
 // Mount initializes motion for new scenes. Existing scenes still need route changes.
 if(host?.isConnected)motion();
 if(active())render();else if(document.body)markSkyReady(false);
}
function refreshMoon(){
 if(active()&&last&&host?.isConnected&&host.dataset.state==='ready')drawMoon(last);
}
window.NRSkyLive={restoreFlat(chart){
 if(last&&frameNodes?.sky===chart&&chart.isConnected){
  lightFlat(chart,SRSkyTime.light(last.hz.Sun?.altitude??-18).toFixed(3));
  updateSky(chart,last);
 }
},prepare,stream,nextFrame,buffering:(loc,at)=>!!ephemeris&&bufferPlace===observerKey(loc)&&!frames.has(at),prepared:(loc,at)=>bufferPlace===observerKey(loc)&&frames.has(at),clearFrames,render,refreshMoon,compute,geomagLat,auroraFor,brightLimb,selectKp,POLE,NOAA_G,snapshot:()=>last,active};
// Internal navigation uses pushState, which does not emit hashchange.
 // Wait until the shell has activated the route before sizing the scene.
let skyOpenPending=false;
window.addEventListener('sr:sky-open',()=>{
 if(skyOpenPending)return;
 skyOpenPending=true;
 queueMicrotask(()=>{skyOpenPending=false;if(active())sync();});
});
window.addEventListener('sr:sky-time',render);window.addEventListener('nr:locale',sync);document.addEventListener('nr:location',sync);
// The overview refresh cannot change selected ephemerides. Only the
// live aurora panel consumes it; preserve the animation and the GPU state.
document.addEventListener('nr:overview-rendered',refreshAurora);
// A NOAA retry may settle after the first scene. Update only the current
// aurora block, keeping the selected instant and the GPU scene intact.
window.addEventListener('sr:kp-settled',refreshAurora);
function refreshAurora(){
 if(!active()||!last||host?.dataset.clockMode!=='now')return;
 const block=host.querySelector('[data-aurora-content]');
 if(block){
  const forecast=auroraHtml(last);
  if(block.dataset.html!==forecast){block.innerHTML=forecast;block.dataset.html=forecast;}
 }
}
document.addEventListener('nr:moon-gl',e=>{if(e.target!==moonCanvas)return;if(e.detail?.state==='lost'){moonCanvas.hidden=true;const svg=host?.querySelector('.nr-sl-moon');if(svg)svg.style.display='';}else render();});
document.addEventListener('visibilitychange',sync);window.addEventListener('hashchange',sync);
window.addEventListener('online',render);window.addEventListener('offline',render);
reduced.addEventListener('change',motion);dataReduced.addEventListener('change',()=>{motion();render();});navigator.connection?.addEventListener('change',()=>{motion();render();});
new MutationObserver(motion).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
sync();
})();
