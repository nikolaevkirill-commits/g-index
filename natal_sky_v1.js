/* SkyRhythm · «Для тебе»: транзити від натального Місяця (Чандра-лагна). Дані народження — лише на пристрої
   (той самий слот personalData_N, що й у старому особистому розрахунку). Позиції дня — з consumer_cloud/sky.json
   (12:00 за Києвом). Традиційні значення, не перевірено; на бал не впливає. Без часу народження знак Місяця
   може бути неоднозначним — тоді це сказано прямо. */
(()=>{'use strict';
const I=['uk','en','es','fr'],L=()=>{const l=window.NRLocale?.language||'uk';return I.includes(l)?l:'en'},ix=()=>I.indexOf(L());
const T={
 dasha:['Махадаша {m} до {d1}; антардаша {a} до {d2}','Mahadasha of {m} until {d1}; antardasha of {a} until {d2}','Mahadasha de {m} hasta {d1}; antardasha de {a} hasta {d2}','Mahadasha de {m} jusqu’au {d1} ; antardasha de {a} jusqu’au {d2}'],
 dashaShift:[' Якщо час народження змінити на годину в кожен бік, найбільший розрахований зсув цих дат становить близько {n}.',' Moving the birth time one hour earlier or later shifts these dates by up to about {n} across the two calculations.',' Al repetir el cálculo con una hora de adelanto y otra de retraso, el mayor cambio de estas fechas es de unos {n}.',' En recalculant avec une heure de naissance avancée puis retardée d’une heure, le plus grand écart entre ces dates et les dates initiales est d’environ {n}.'],
 dashaChange:[' Якщо час народження змістити на годину, поточний період або підперіод може змінитися.',' Moving the birth time by one hour changes the active period or subperiod in at least one calculation.',' Al desplazar la hora de nacimiento una hora, el período o subperíodo activo cambia en al menos uno de los cálculos.',' Un décalage d’une heure de l’heure de naissance change la période ou la sous-période en cours dans au moins un des calculs.'],
 you:['Для тебе:','For you:','Para ti:','Pour vous :'],
 chandra:['Місяць у восьмому знаку від натального Місяця.','The Moon is in the eighth sign counting from your birth Moon sign.','La Luna está en el octavo signo contando desde tu signo lunar natal.','La Lune se trouve dans le huitième signe à compter de votre signe lunaire natal.'],
 tara:['Тара Бала','Tara Bala','Tara Bala','Tara Bala'],
 nowAt:['зараз ({t}, {c})','now ({t}, {c})','ahora ({t}, {c})','maintenant ({t}, {c})'],
 dailySnapshot:['добовий знімок','daily snapshot','instantánea diaria','relevé quotidien'],
 noonAt:['опівдні за місцевим часом ({c})','at local noon ({c})','a mediodía local ({c})','à midi heure locale ({c})'],
 until:['до {t}, далі {s} {n} · {l}','until {t}, then {s} {n} · {l}','hasta las {t}, luego {s} {n} · {l}','jusqu’à {t}, puis {s} {n} · {l}'],
 noChange:['до кінця доби без змін','no change until the end of the day','sin cambios hasta el final del día','sans changement jusqu’à la fin de la journée'],
 sade:['Фаза {p} з 3: Сатурн у {h}-му знаку від натального Місяця','Phase {p} of 3: Saturn in the {h} sign from your natal Moon','Fase {p} de 3: Saturno en el signo {h} desde tu Luna natal','Phase {p} sur 3 : Saturne dans le signe {h} depuis votre Lune natale'],
 dhaiya:['Сатурн у {h}-му знаку від натального Місяця','Saturn in the {h} sign from your natal Moon','Saturno en el signo {h} desde tu Luna natal','Saturne dans le signe {h} depuis votre Lune natale'],
 jup:['Юпітер у {h}-му знаку від натального Місяця','Jupiter in the {h} sign from your natal Moon','Júpiter en el signo {h} desde tu Luna natal','Jupiter dans le signe {h} depuis votre Lune natale'],
 jup_good:[' — сприятливо за традицією',' — favourable by tradition',' — favorable según la tradición',' — favorable selon la tradition'],
 jup_info:['. За цим правилом положення Юпітера не має окремого тлумачення.','. This rule gives no specific reading for this position.','. Esta regla no ofrece una interpretación específica para esta posición.','. Cette règle ne donne pas d’interprétation particulière pour cette position.'],
 note:['традиція, не перевірено','tradition, not validated','tradición, no validado','tradition, non validé'],
 uncertainSign:['Залежно від часу народження Місяць міг бути в різних знаках. Тлумачення, для яких потрібен точний знак, приховано.','The Moon may have been in different signs depending on the time of birth. Readings that require a definite sign are hidden.','El signo lunar puede variar según la hora de nacimiento. Se ocultan las interpretaciones que requieren conocer el signo exacto.','Le signe lunaire peut varier selon l’heure de naissance. Les interprétations qui exigent de connaître le signe exact sont masquées.'],
 uncertainNak:['Накшатра може змінюватися залежно від часу народження. Тому Тара Балу не показуємо.','The birth nakshatra depends on the exact time of birth in this case, so Tara Bala is hidden.','En este caso, la nakshatra depende de la hora exacta de nacimiento. Por eso no se muestra Tara Bala.','Dans ce cas, le nakshatra dépend de l’heure exacte de naissance. Le Tara Bala est donc masqué.'],
 invalid:['Не вдалося визначити положення Місяця в момент народження. Перевір дату, час і часовий пояс у профілі.','We couldn’t determine the Moon’s position at birth. Check the date, time and time zone in your profile.','No se pudo calcular la posición de la Luna al nacer. Comprueba la fecha, la hora y la zona horaria de tu perfil.','Impossible de déterminer la position de la Lune à la naissance. Vérifiez la date, l’heure et le fuseau horaire dans votre profil.'],
 add:['Додай дату народження — покажемо транзити саме для тебе. Дані лишаються лише на цьому пристрої.','Add your birth date to see transits for you. The data stays on this device only.','Añade tu fecha de nacimiento para ver tus tránsitos. Los datos se quedan solo en este dispositivo.','Ajoutez votre date de naissance pour voir vos transits. Les données restent sur cet appareil.'],
 addBtn:['Додати дату народження','Add birth date','Añadir fecha de nacimiento','Ajouter la date de naissance'],
 date:['Дата народження','Birth date','Fecha de nacimiento','Date de naissance'],time:['Час (необов’язково)','Time (optional)','Hora (opcional)','Heure (facultatif)'],
 zone:['Часовий пояс місця народження','Time zone of birthplace','Zona horaria del lugar de nacimiento','Fuseau horaire du lieu de naissance'],
 save:['Зберегти на пристрої','Save on this device','Guardar en el dispositivo','Enregistrer sur l’appareil'],
 none:['Особливих транзитів від твого Місяця сьогодні немає.','No notable transits from your Moon today.','Hoy no hay tránsitos destacados desde tu Luna.','Pas de transit notable depuis votre Lune aujourd’hui.']
};
const P={
 basis:['За основу беремо положення Місяця в момент народження. Це тлумачення за традицією джйотіш не впливає на бал дня.','This Jyotish reading uses the Moon’s position at birth. It does not affect the daily score.','Esta interpretación de jyotish se basa en la posición de la Luna al nacer. No afecta a la puntuación del día.','Cette interprétation du jyotish se fonde sur la position de la Lune à la naissance. Elle ne modifie pas la note du jour.'],
 moon:['Твій знак Місяця','Your Moon sign','Tu signo lunar','Votre signe lunaire'],
 lunar:['Поточний Місяць','Current Moon','Luna actual','Lune actuelle'],
 saturn:['Цикл Сатурна','Saturn cycle','Ciclo de Saturno','Cycle de Saturne'],
 jupiter:['Положення Юпітера','Jupiter placement','Posición de Júpiter','Position de Jupiter'],
 tara:['Порівнюємо накшатру Місяця на вибраний час із накшатрою в момент народження.','We compare the Moon’s nakshatra at the selected time with its nakshatra at birth.','Comparamos la nakshatra de la Luna a la hora elegida con la de tu nacimiento.','Nous comparons le nakshatra de la Lune à l’heure choisie à celui de votre naissance.'],
 caution:['Обережність за традицією','Caution by tradition','Cautela según la tradición','Prudence selon la tradition'],
 good:['Сприятливо за традицією','Favourable by tradition','Favorable según la tradición','Favorable selon la tradition'],
 info:['Для довідки','For reference','Como referencia','À titre indicatif']
};
const Z=[
 ['Овен','Телець','Близнюки','Рак','Лев','Діва','Терези','Скорпіон','Стрілець','Козоріг','Водолій','Риби'],
 ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'],
 ['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'],
 ['Bélier','Taureau','Gémeaux','Cancer','Lion','Vierge','Balance','Scorpion','Sagittaire','Capricorne','Verseau','Poissons']
];
const signGlyph=['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
const p=k=>P[k][ix()];
const t=k=>T[k][ix()];
const ord=n=>L()==='en'?n+(n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th'):L()==='fr'?n+(n===1?'er':'e'):L()==='es'?n+'.º':String(n);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function slot(){
 try{if(typeof getSlotData==='function'&&typeof _activeSlot!=='undefined'){const d=getSlotData(_activeSlot);return d?.date?d:null}}catch{}
 try{const d=JSON.parse(window.NRStorage?.get('personalData_0','null')||'null');if(d?.date)return d}catch{}
 return null;
}
let lastBirth;
function natal(d){
 const model=window.PersonalDayline;
 if(!model)return null;
 const zone=typeof d.tz==='string'&&d.tz.trim()!=='manual'&&d.tz.trim()?d.tz.trim():undefined;
 const off=d.utcOff===null||d.utcOff===undefined||String(d.utcOff).trim()===''?NaN:Number(d.utcOff);
 if(!zone&&!Number.isFinite(off))return null;
 const key=JSON.stringify([d.date,d.time,zone??off]);
 if(lastBirth?.key===key)return lastBirth.value;
 const e=model.birthEvidence({date:d.date,time:d.time,mode:d.time?'known':'unknown',...(zone?{zone}:{offsetHours:off})});
 const value=e.candidates.length?{
  sign:e.rashiCandidates.length===1?e.rashiCandidates[0]:null,
  nak:e.candidates.length===1?e.candidates[0]:null,
  certain:e.rashiCandidates.length===1,nakCertain:e.candidates.length===1,
  birthAt:e.mode==='known'&&e.intervals?.length===1&&!e.instantAmbiguous?e.intervals[0].start:null
 }:null;
 lastBirth={key,value};return value;
}
const house=(from,to)=>((to-from)%12+12)%12+1;
const TARA=['Janma','Sampat','Vipat','Kshema','Pratyak','Sadhana','Naidhana','Mitra','Atimitra'],TARA_BAD=[1,3,5,7];
// Use Ukrainian transliteration in Ukrainian and Latin spelling in other locales.
const TARA_UK=['Джанма','Сампат','Віпат','Кшема','Пратьяк','Садхана','Найдхана','Мітра','Атімітра'];
const taraName=i=>(window.NRLocale?.language||'uk')==='uk'?TARA_UK[i]:TARA[i];
function tara(natalIndex,currentIndex){
 const group=((currentIndex-natalIndex)%9+9)%9+1;
 const tone=TARA_BAD.includes(group)?'caution':'good';
 return {name:taraName(group-1),tone,label:p(tone)};
}
function timelineTara(nakshatras){
 const saved=slot();
 if(!saved)return {status:'missing'};
 const n=natal(saved);
 if(!n)return {status:'unavailable'};
 if(!n.nakCertain)return {status:'ambiguous'};
 // The day line uses 1-based nakshatras, while the natal calculation uses 0-based indices.
 return {status:'available',byNakshatra:Object.fromEntries(nakshatras
  .filter(value=>Number.isInteger(value)&&value>=1&&value<=27)
  .map(value=>[value,tara(n.nak,value-1)]))};
}
function place(){
 const loc=window.SRSkyTime?.place?.(true)||window.SRSkyTime?.snapshot?.()?.loc||null;
 const zone=loc?.zone||'Europe/Kyiv';
 let city='';try{city=window.SRSkyTime?.placeLabel?.(loc)||window.SRSkyTime?.cityLabel?.(loc)||loc?.label||''}catch{}
 // The sky scene can display a Kyiv example. Local daylight windows need the user's selected place.
 const selected=window.NRLocalContext?.current?window.NRLocalContext.current():loc;
 const hasPlace=!selected?.example&&selected?.zone===zone&&Number.isFinite(selected?.lat)&&Math.abs(selected.lat)<=90&&Number.isFinite(selected?.lon)&&Math.abs(selected.lon)<=180;
 return {zone,city:city||zone,lat:hasPlace?selected.lat:null,lon:hasPlace?selected.lon:null};
}
function offsetMs(at,zone){const f=new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(at));const v=k=>Number(f.find(x=>x.type===k).value);return Date.UTC(v('year'),v('month')-1,v('day'),v('hour')%24,v('minute'),v('second'))-Math.floor(at/1000)*1000;}
function localAt(ds,hour,zone){const [y,mo,d]=ds.split('-').map(Number),guess=Date.UTC(y,mo-1,d,hour);return guess-offsetMs(guess-offsetMs(guess,zone),zone);}
function moment(ds){
 const pl=place(),now=Date.now(),todayKyiv=NRCivilTime.dayKey(now,'Europe/Kyiv');
 // The date selector follows the Kyiv forecast day; location controls the clock and local noon.
 const today=ds===todayKyiv;
 const dayKey=today?NRCivilTime.dayKey(now,pl.zone):ds;
 const clock=new Intl.DateTimeFormat(window.NRLocale?.locale||'uk-UA',{timeZone:pl.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 return {today,dayKey,at:today?now:localAt(ds,12,pl.zone),dayEnd:localAt(dayKey,24,pl.zone),city:pl.city,clock:x=>clock.format(x)};
}
function grahasAt(at){
 const L=window.SkyRhythmLunar;if(!L?.bodyLongitude||!L?.at)return null;
 try{const moon=L.bodyLongitude(at,'Moon'),sat=L.bodyLongitude(at,'Saturn'),jup=L.bodyLongitude(at,'Jupiter');
  return {Moon:{sign:Math.floor(moon/30)%12,nakshatra:L.at(at).nakshatra-1},Saturn:{sign:Math.floor(sat/30)%12},Jupiter:{sign:Math.floor(jup/30)%12}};}catch{return null}
}
const solarText={
 title:['Місцеві вікна дня','Local daylight windows','Intervalos solares locales','Intervalles solaires locaux'],
 unknown:['Виберіть місце з відомими координатами й часовим поясом.','Choose a location with known coordinates and a time zone.','Elige un lugar con coordenadas y zona horaria conocidas.','Choisissez un lieu dont les coordonnées et le fuseau horaire sont connus.'],
 polar:['Схід і захід Сонця в межах цієї місцевої доби не встановлено.','Sunrise and sunset could not both be established for this local date.','No se han determinado tanto la salida como la puesta del sol para esta fecha local.','Le lever et le coucher du Soleil ne sont pas tous deux établis pour cette date locale.'],
 noSolar:['Місцеві вікна поки недоступні.','Local daylight windows are currently unavailable.','Los intervalos solares locales no están disponibles.','Les intervalles solaires locaux sont indisponibles.'],
 wed:['У середу за цією традицією Абхіджит не застосовують.','In this tradition Abhijit is not used on Wednesdays.','Esta tradición no usa Abhijit los miércoles.','Dans cette tradition, Abhijit ne s’applique pas le mercredi.'],
 periods:['Орієнтовні інтервали Сатурна','Approximate Saturn intervals','Intervalos aproximados de Saturno','Intervalles approximatifs de Saturne'],
 alternative:['за DE440s','DE440s','según DE440s','selon DE440s'],
 wait:['Обчислюємо інтервали…','Calculating intervals…','Calculando los intervalos…','Calcul des intervalles…'],
 unavailable:['Межі цього періоду не встановлено.','The boundaries could not be established.','No se han establecido los límites del período.','Les limites de la période n’ont pas été établies.']
};
const swText=key=>solarText[key][ix()];
const windowCache=new Map();
function daylightCard(ds) {
 const pl=place(),m=moment(ds);
 const date=m.dayKey;
 const key=[date,pl.zone,pl.lat,pl.lon].join('|');
 let result=windowCache.get(key);
 if(!result){
  result={state:'unknown'};
  if(pl.lat!==null){
   result={state:'polar'};
   try{
    const A=window.Astronomy,observer=new A.Observer(pl.lat,pl.lon,0);
    const {start,end}=window.PersonalDayline.civilDay(date,pl.zone);
    const rise=A.SearchRiseSet('Sun',observer,1,new Date(start),1.1)?.date?.getTime();
    const set=Number.isFinite(rise)?A.SearchRiseSet('Sun',observer,-1,new Date(rise+1),1.1)?.date?.getTime():null;
    if(Number.isFinite(rise)&&Number.isFinite(set)&&rise>=start&&rise<end&&set>rise&&set<end){
     const weekday=new Date(date+'T12:00:00Z').getUTCDay(),length=set-rise;
     const eighth=k=>[rise+(k-1)*length/8,rise+k*length/8];
     result={state:'computed',weekday,rows:[
      [0,rise+7*length/15,rise+8*length/15],
      [1,...eighth([8,2,7,5,6,4,3][weekday])],
      [2,...eighth([5,4,3,2,1,7,6][weekday])]
     ].sort((a,b)=>a[1]-b[1])};
    }
   }catch{result={state:'noSolar'};}
  }
  if(windowCache.size>=16)windowCache.delete(windowCache.keys().next().value);
  if(result.state!=='noSolar')windowCache.set(key,result);
 }
 const label=esc(swText('title'));
 let content;
 if(result.state==='computed'){
  const names=ix()===0?['Абхіджит','Раху калам','Ямаганда']:['Abhijit','Rahu kalam','Yamaganda'];
  const rows=result.rows.map(([name,a,b])=>'<li>'+esc(names[name])+' · '+esc(m.clock(a))+'–'+esc(m.clock(b))+'</li>').join('');
  content='<p>'+esc(pl.city)+' · '+esc(pl.zone)+'</p><ul>'+rows+'</ul>'+(result.weekday===3?'<p>'+esc(swText('wed'))+'</p>':'');
 }else content='<p>'+esc(swText(result.state))+'</p>';
 return '<section data-local-windows="'+result.state+'"><h3>'+label+'</h3>'+content+'</section>';
}
const periodRequests=new Map();
function saturnMarkup(item,ds,natalSign){
 if(!['sade','dhaiya'].includes(item.more)||!Number.isInteger(natalSign))return '';
 const key=[ds,natalSign,item.more,place().zone,L()].join('|');
 const current=periodRequests.get(key);
 return '<details data-saturn-periods="'+esc(key)+'"'+(current?.open?' open':'')+'><summary>'+esc(swText('periods'))+'</summary><p role="status">'+esc(current?.text||swText('wait'))+'</p></details>';
}
document.addEventListener('toggle',event=>{
 const panel=event.target;
 if(!panel.matches?.('details[data-saturn-periods]'))return;
 const key=panel.dataset.saturnPeriods;
 const previous=periodRequests.get(key);
 if(previous && !(previous.retry && panel.open)){previous.open=panel.open;return;}
 if(!panel.open)return;
 const [ds,signText,kind,zone,lang]=key.split('|'),sign=Number(signText),at=moment(ds).at;
 const state={open:true,text:swText('wait')};
 periodRequests.set(key,state);
 const finish=ranges=>{
  const fmt=new Intl.DateTimeFormat(lang,{day:'numeric',month:'long',year:'numeric',timeZone:zone});
  const unavailable=solarText.unavailable[I.indexOf(lang)];
  const boundaryDate=edge=>window.SkyRhythmSaturn.boundaryLabel(edge,fmt,solarText.alternative[I.indexOf(lang)]);
  state.text=ranges.length?ranges.map(({start,end})=>boundaryDate(start)+' – '+boundaryDate(end)).join(' / '):unavailable;
  for(const node of document.querySelectorAll('details[data-saturn-periods]')){
   if(node.dataset.saturnPeriods===key)node.querySelector('[role=status]').textContent=state.text;
  }
 };
 try{
  const saturn=window.SkyRhythmSaturn?.signAt(at);
  if(!Number.isInteger(saturn)){finish([]);return;}
  const h=house(sign,saturn);
  const houses=kind==='sade'?[12,1,2]:[h];
  if((kind==='dhaiya'&&![4,8].includes(h))||!houses.includes(h)){finish([]);return;}
  const worker=new Worker(new URL('saturnperiods.js?v=20261213-verified-transits',document.baseURI));
  const stop=(data,retry=false)=>{clearTimeout(timer);worker.terminate();state.retry=retry;finish(data);};
  const timer=setTimeout(()=>stop([],true),30000);
  worker.onmessage=({data})=>stop(data);
  worker.onerror=()=>stop([],true);
  worker.postMessage({sign,at,houses});
 }catch{state.retry=true;finish([]);}
},true);
// Vimshottari dasha from the natal Moon (Lahiri, the same lunar_core as every other screen). Year = 365.25 days.
const DASHA_YEARS=[7,20,6,10,7,18,16,19,17],DASHA_LORD=[['Кету','Венери','Сонця','Місяця','Марса','Раху','Юпітера','Сатурна','Меркурія'],['Ketu','Venus','the Sun','the Moon','Mars','Rahu','Jupiter','Saturn','Mercury'],['Ketu','Venus','el Sol','la Luna','Marte','Rahu','Júpiter','Saturno','Mercurio'],['Ketu','Vénus','le Soleil','la Lune','Mars','Rahu','Jupiter','Saturne','Mercure']];
function days(n){const f={uk:{one:'добу',few:'доби',many:'діб',other:'доби'},en:{one:'day',other:'days'},es:{one:'día',other:'días'},fr:{one:'jour',other:'jours'}}[L()];return n+' '+(f[new Intl.PluralRules(L()).select(n)]||f.other);}
function dasha(birthAt,at){
 const Lc=window.SkyRhythmLunar;if(!Number.isFinite(birthAt)||!Lc?.moonLongitude||!(at>=birthAt))return null;
 const YEAR=365.25*864e5,W=360/27,lon=Lc.moonLongitude(birthAt),k=Math.floor(lon/W)%27,f=(lon-k*W)/W,first=k%9;
 let start=birthAt-f*DASHA_YEARS[first]*YEAR;
 for(let j=0;j<18;j++){const m=(first+j)%9,len=DASHA_YEARS[m]*YEAR;
  if(at<start+len){let s=start;for(let q=0;q<9;q++){const a=(m+q)%9,al=len*DASHA_YEARS[a]/120;if(at<s+al){
   return {maha:m,mahaEnd:start+len,antar:a,antarEnd:s+al};}s+=al}}
  start+=len}
 return null;
}
function dashaSensitivity(birthAt,at,current){
 const alternatives=[dasha(birthAt-3600e3,at),dasha(birthAt+3600e3,at)];
 if(alternatives.some(period=>!period))return '';
 if(alternatives.some(period=>period.maha!==current.maha||period.antar!==current.antar))return t('dashaChange');
 const shiftMs=Math.max(...alternatives.map(period=>Math.max(
  Math.abs(period.mahaEnd-current.mahaEnd),Math.abs(period.antarEnd-current.antarEnd))));
 return t('dashaShift').replace('{n}',days(Math.round(shiftMs/864e5)));
}
function lines(ds,sky){
 const d=slot();if(!d)return {missing:true};
 const n=natal(d);if(!n)return {invalid:true};
 // FP577 (owner: «перерахуй… а якщо я буду в Токіо чи Сан-Паулу?»): positions for the real moment, not 12:00 Kyiv.
 // Today → now; another day → local noon in the chosen place. Times are shown in that place's zone.
 const m=moment(ds),atMoment=grahasAt(m.at);
 const g=atMoment||sky?.daily?.find(x=>x.date===ds)?.grahas;
 const snapshot=atMoment?'':[t('dailySnapshot'),ds,sky?.convention?.daily_positions_local_time].filter(Boolean).join(' · ');
 if(!g)return {missing:false,items:[],certain:n.certain,unavailable:true};
 const items=[];
 if(n.nakCertain){
  const relation=tara(n.nak,g.Moon.nakshatra);
  let text=relation.name+' · '+(snapshot||(m.today?t('nowAt').replace('{t}',m.clock(m.at)).replace('{c}',m.city):t('noonAt').replace('{c}',m.city)));
  const L=window.SkyRhythmLunar;
  if(atMoment&&m.today&&L?.nextTransition){
   try{
    const next=L.nextTransition(m.at,'nakshatra',g.Moon.nakshatra+1);
    if(next&&next.utcMs<m.dayEnd){const r=tara(n.nak,next.to-1);text+='; '+t('until').replace('{t}',m.clock(next.utcMs)).replace('{s}',SHAPE[r.tone]).replace('{n}',r.name).replace('{l}',r.label.toLowerCase())+'.';}
    else text+='; '+t('noChange')+'.';
   }catch{}
  }else text+='.';
  text+=' '+p('tara');
  items.push({k:relation.tone,body:'lunar',symbol:'☾',more:'tara',text});
 }
 if(n.certain){
  if(house(n.sign,g.Moon.sign)===8)items.push({k:'caution',body:'lunar',symbol:'☾',more:'chandra',text:t('chandra')});
  const hs=house(n.sign,window.SkyRhythmSaturn?.signAt(m.at)??g.Saturn.sign);
  if([12,1,2].includes(hs))items.push({k:'caution',body:'saturn',symbol:'♄',more:'sade',text:t('sade').replace('{p}',hs===12?1:hs===1?2:3).replace('{h}',ord(hs))});
  else if([4,8].includes(hs))items.push({k:'caution',body:'saturn',symbol:'♄',more:'dhaiya',text:t('dhaiya').replace('{h}',ord(hs))});
  const hj=house(n.sign,g.Jupiter.sign);items.push({k:[2,5,7,9,11].includes(hj)?'good':'info',body:'jupiter',symbol:'♃',more:'jup',text:t('jup').replace('{h}',ord(hj))+([2,5,7,9,11].includes(hj)?t('jup_good'):t('jup_info'))});
 }
 if(n.nakCertain&&Number.isFinite(n.birthAt)){const ds2=dasha(n.birthAt,m.at);if(ds2){
  const fmt=new Intl.DateTimeFormat(window.NRLocale?.locale||'uk-UA',{day:'numeric',month:'long',year:'numeric',timeZone:place().zone}),lord=DASHA_LORD[ix()];
  items.push({k:'info',body:'lunar',symbol:'◷',more:'dasha',group:'long',text:t('dasha').replace('{m}',lord[ds2.maha]).replace('{d1}',fmt.format(ds2.mahaEnd)).replace('{a}',lord[ds2.antar]).replace('{d2}',fmt.format(ds2.antarEnd)).replace(/\.?$/,'.')+dashaSensitivity(n.birthAt,m.at,ds2)});}}
 return {missing:false,items,snapshot,...n};
}
// FP569l (owner: «розписати, і не тільки червоне чи зелене, а й знак»): plain «що це означає» for each line,
// a shape next to the colour (▲ сприятливо · ▼ обережно · ● довідка) and a Moon-sign medallion.
const MORE={
 dasha:['Вімшоттарі даша — цикл на 120 років із 9 періодів: Кету 7, Венера 20, Сонце 6, Місяць 10, Марс 7, Раху 18, Юпітер 16, Сатурн 19, Меркурій 17 років. Перший період задає накшатра натального Місяця, а його залишок — частка накшатри, яку Місяць ще не пройшов у мить народження. Кожен період ділиться на ті самі 9 підперіодів (антардаш) пропорційно їхнім рокам. Рік — 365,25 доби, аянамша Лахірі.','Vimshottari dasha is a 120-year cycle of 9 periods: Ketu 7, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17 years. The nakshatra of the natal Moon sets the first period, and its remainder is the share of that nakshatra the Moon had not yet crossed at birth. Each period splits into the same 9 sub-periods (antardashas) in proportion to their years. A year is 365.25 days; Lahiri ayanamsha.','Vimshottari dasha es un ciclo de 120 años con 9 periodos: Ketu 7, Venus 20, Sol 6, Luna 10, Marte 7, Rahu 18, Júpiter 16, Saturno 19, Mercurio 17 años. La nakshatra de la Luna natal fija el primer periodo y su resto es la parte de esa nakshatra que la Luna aún no había recorrido al nacer. Cada periodo se divide en los mismos 9 subperiodos (antardashas) según sus años. Año de 365,25 días; ayanamsha Lahiri.','Le Vimshottari dasha est un cycle de 120 ans en 9 périodes : Ketu 7, Vénus 20, Soleil 6, Lune 10, Mars 7, Rahu 18, Jupiter 16, Saturne 19, Mercure 17 ans. Le nakshatra de la Lune natale fixe la première période, et son reste est la part de ce nakshatra que la Lune n’avait pas encore parcourue à la naissance. Chaque période se divise en 9 sous-périodes (antardashas) proportionnelles à leurs années. Année de 365,25 jours ; ayanamsha Lahiri.'],
 chandra:['Приблизно раз на 27 днів Місяць проводить у цьому знаку 2–3 дні. За традицією джйотіш у цей час радять уникати суперечок і відкласти початок важливих справ.','About once every 27 days, the Moon spends two to three days in this sign. Jyotish tradition advises avoiding arguments and postponing major new projects during this time.','Aproximadamente cada 27 días, la Luna permanece dos o tres días en este signo. Durante ese tiempo, la tradición del jyotish aconseja evitar discusiones y aplazar el inicio de proyectos importantes.','Tous les 27 jours environ, la Lune reste deux à trois jours dans ce signe. Pendant cette période, la tradition du jyotish conseille d’éviter les disputes et de reporter le lancement de projets importants.'],
 tara:['Накшатри рахують від накшатри народження до тієї, у якій перебуває Місяць у вибраний момент. Цикл із дев’яти категорій повторюється. Для чотирьох із них (Джанма, Віпат, Пратьяк і Найдхана) традиція радить обережність. Решту вважають сприятливими. Категорія змінюється приблизно раз на добу.','Count from your birth nakshatra to the Moon’s nakshatra at the selected time. The nine categories repeat in order. In Jyotish, Janma, Vipat, Pratyak and Naidhana call for caution. The others are considered favourable. The category changes roughly once a day.','Se cuentan las nakshatras desde la de nacimiento hasta la que ocupa la Luna en el momento elegido. El ciclo de nueve categorías se repite. En jyotish, Janma, Vipat, Pratyak y Naidhana aconsejan prudencia. Las demás se consideran favorables. La categoría cambia aproximadamente una vez al día.','On compte les nakshatras depuis celui de la naissance jusqu’à celui qu’occupe la Lune au moment choisi. Le cycle de neuf catégories se répète. En jyotish, Janma, Vipat, Pratyak et Naidhana invitent à la prudence. Les autres catégories sont jugées favorables. La catégorie change environ une fois par jour.'],
 sade:['Сатурн проходить три знаки поспіль. Спершу він заходить у попередній знак, потім у твій місячний знак і нарешті в наступний. Кожна фаза триває близько 2,5 року, а весь цикл — близько 7,5 року. У джйотіш цей час пов’язують із випробуваннями. Конкретних подій за цим правилом передбачити не можна.','Saturn moves through three signs in turn: the sign before your natal Moon sign, your Moon sign itself and the one that follows. Each phase lasts about 2.5 years, for a total of about 7.5 years. Jyotish associates this period with challenges. It cannot predict specific events.','Saturno recorre tres signos seguidos: el anterior a tu signo lunar natal, tu propio signo lunar y el siguiente. Cada fase dura unos dos años y medio, en total unos siete años y medio. El jyotish asocia este periodo con desafíos. Esta regla no permite predecir sucesos concretos.','Saturne traverse trois signes successifs : celui qui précède votre signe lunaire natal, votre signe lunaire et le suivant. Chaque phase dure environ deux ans et demi, soit environ sept ans et demi au total. Le jyotish associe cette période à des épreuves. Cette règle ne permet pas de prédire des événements précis.'],
 dhaiya:['Дхайя триває близько 2,5 року, поки Сатурн проходить четвертий або восьмий знак. Відлік починають зі знака Місяця в момент народження.','Dhaiya lasts about two and a half years, while Saturn crosses the fourth or eighth sign counting from your natal Moon sign.','Dhaiya dura unos dos años y medio, mientras Saturno recorre el cuarto o el octavo signo contando desde tu signo lunar natal.','Le Dhaiya dure environ deux ans et demi, le temps que Saturne traverse le quatrième ou le huitième signe à compter de votre signe lunaire natal.'],
 jup:['Юпітер проходить один знак приблизно за рік. У джйотіш сприятливими вважають його переходи через 2-й, 5-й, 7-й, 9-й та 11-й знаки від натального Місяця. Їх пов’язують із фінансами, дітьми й творчістю, партнерством, навчанням і здобутками.','Jupiter spends about a year in each sign. The 2nd, 5th, 7th, 9th or 11th sign from your Moon is traditionally favourable (money, creativity, partnership, learning, gains).','Júpiter pasa un año por signo. Los signos 2, 5, 7, 9 y 11 desde tu Luna se consideran favorables.','Jupiter passe environ un an par signe. Les signes 2, 5, 7, 9 et 11 depuis votre Lune sont jugés favorables.']};
const MORE_LABEL={
 tara:['Як визначають Тара Балу','How Tara Bala is calculated','Cómo se calcula Tara Bala','Comment calculer le Tara Bala'],
 chandra:['Скільки триває Чандраштама','How long Chandrashtama lasts','Cuánto dura Chandrashtama','Durée du Chandrashtama'],
 sade:['Три фази Саде Саті','The three phases of Sade Sati','Las tres fases de Sade Sati','Les trois phases du Sade Sati'],
 dhaiya:['Коли настає Дхайя','When Dhaiya occurs','Cuándo se produce Dhaiya','Quand survient le Dhaiya'],
 jup:['Як тлумачать положення Юпітера','What Jupiter’s position means','Cómo se interpreta la posición de Júpiter','Interprétation de la position de Jupiter'],
 dasha:['Як обчислюють періоди й підперіоди','How periods and subperiods are calculated','Cómo se calculan los periodos y subperiodos','Calcul des périodes et des sous-périodes']
};
const SHAPE={good:'▲',caution:'▼',info:'●'};
const NAK_UK=['Ашвіні','Бгарані','Кріттіка','Рогіні','Мрігашіра','Ардра','Пунарвасу','Пуш’я','Ашлеша','Магха','Пурва Пхалгуні','Уттара Пхалгуні','Хаста','Чітра','Сваті','Вішакха','Анурадха','Джйештха','Мула','Пурва Ашадха','Уттара Ашадха','Шравана','Дганіштха','Шатабгіша','Пурва Бгадрапада','Уттара Бгадрапада','Реваті'];
const NAK_EN=['Ashwini','Bharani','Krittika','Rohini','Mrigashira','Ardra','Punarvasu','Pushya','Ashlesha','Magha','Purva Phalguni','Uttara Phalguni','Hasta','Chitra','Swati','Vishakha','Anuradha','Jyeshtha','Mula','Purva Ashadha','Uttara Ashadha','Shravana','Dhanishta','Shatabhisha','Purva Bhadrapada','Uttara Bhadrapada','Revati'];
const NAK_LABEL=['Зірка народження (накшатра)','Birth star (nakshatra)','Estrella natal (nakshatra)','Étoile de naissance (nakshatra)'];
const SIGNAL_TITLE={
 dasha:['Вімшоттарі даша','Vimshottari dasha','Vimshottari dasha','Vimshottari dasha'],
 chandra:['Чандраштама','Chandrashtama','Chandrashtama','Chandrashtama'],
 tara:T.tara,
 sade:['Саде Саті','Sade Sati','Sade Sati','Sade Sati'],
 dhaiya:['Дхайя','Dhaiya','Dhaiya','Dhaiya'],
 jup:P.jupiter
};
const SIGNAL_CONTEXT={
 sade:['Тривалий цикл Сатурна: ця фаза не змінюється щодня.','A long Saturn cycle: this phase does not change every day.','Un ciclo largo de Saturno: esta fase no cambia cada día.','Un cycle long de Saturne : cette phase ne change pas chaque jour.'],
 dhaiya:['У традиції цей період пов’язують із додатковими турботами вдома чи у справах.','Tradition associates this period with extra responsibilities at home or work.','La tradición asocia este período con más responsabilidades en casa o en el trabajo.','La tradition associe cette période à davantage de responsabilités à la maison ou au travail.']
};
const MOON_SIGN_NOTE=['Це знак, у якому був Місяць у момент народження. У джйотіш від нього відлічують знаки, якими проходять планети.','This is the sign the Moon occupied at birth. In Jyotish, it serves as the starting point for counting the signs the planets move through.','Es el signo en el que estaba la Luna cuando naciste. En jyotish se usa como punto de partida para contar los signos que recorren los planetas.','C’est le signe où se trouvait la Lune à votre naissance. En jyotish, il sert de point de départ pour compter les signes que parcourent les planètes.'];
function html(ds,sky){
 const r=lines(ds,sky);
 if(r.missing){return `<div class="nr-dv-you is-empty"><p>${esc(t('add'))}</p><details class="nr-dv-you-form"><summary>${esc(t('addBtn'))}</summary><form data-natal-form><label>${esc(t('date'))}<input type="date" name="date" required></label><label>${esc(t('time'))}<input type="time" name="time"></label><label>${esc(t('zone'))}<input type="text" name="tz" placeholder="Europe/Kyiv" required autocomplete="off"></label><button type="submit">${esc(t('save'))}</button></form></details></div>`}
 if(r.invalid)return `<div class="nr-dv-you"><p><b>${esc(t('you'))}</b></p><p class="nr-dv-you-warn">${esc(t('invalid'))}</p></div>`;
 if(r.unavailable)return '';
 const sign=Z[ix()][r.sign];
 const nakName=Number.isInteger(r.nak)?(ix()===0?NAK_UK:NAK_EN)[r.nak]:'';
 const badge=r.certain&&sign?`<div class="nr-you-sign"><span class="nr-you-medal" aria-hidden="true">${signGlyph[r.sign]}&#xFE0E;</span><div><p>${esc(p('moon'))} · <strong>${esc(sign)}</strong></p>${nakName?`<p class="nr-you-nak">${esc(NAK_LABEL[ix()])}: <strong>${esc(nakName)}</strong></p>`:''}<small>${esc(MOON_SIGN_NOTE[ix()])}</small></div></div>`:'';
 const nakOnly=!sign&&nakName?'<p class="nr-you-nak">'+esc(NAK_LABEL[ix()])+': <strong>'+esc(nakName)+'</strong></p>':'';
 const limits=[...(!r.certain?['uncertainSign']:[]),...(!r.nakCertain?['uncertainNak']:[])].map(k=>'<p class="nr-dv-you-warn">'+esc(t(k))+'</p>').join('');
 const rows=r.items.map(item=>`<li class="is-${item.k}" data-signal="${item.more}"><span class="nr-you-glyph" aria-hidden="true">${item.symbol}</span><div class="nr-you-signal-content"><div class="nr-you-signal-head"><strong>${esc(SIGNAL_TITLE[item.more][ix()])}</strong><small class="nr-you-tone"><span aria-hidden="true">${SHAPE[item.k]||'●'}</span> ${esc(p(item.k))}</small></div><p>${esc(item.text)}</p>${SIGNAL_CONTEXT[item.more]?'<p class="nr-you-context">'+esc(SIGNAL_CONTEXT[item.more][ix()])+'</p>':''}${saturnMarkup(item,ds,r.sign)}${MORE[item.more]?`<details class="nr-you-more"><summary>${esc(MORE_LABEL[item.more][ix()])}</summary><p>${esc(MORE[item.more][ix()])}</p></details>`:''}</div></li>`).join('');
 return `<div class="nr-dv-you"><p><b>${esc(t('you'))}</b> <small>(${esc(t('note'))})</small></p>${badge}${nakOnly}<p class="nr-you-basis">${esc(p('basis'))}${r.snapshot&&!r.nakCertain?' '+esc(r.snapshot):''}</p>${rows?'<ul class="nr-you-items">'+rows+'</ul>':''}${limits}</div>`;
}
document.addEventListener('input',e=>{const f=e.target.closest?.('[data-natal-form]');if(f)f.elements.tz.setCustomValidity('');});
document.addEventListener('submit',e=>{
 const f=e.target.closest?.('[data-natal-form]');if(!f)return;e.preventDefault();
 const v=Object.fromEntries(new FormData(f));if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date||''))return;
 const zoneField=f.elements.tz,zone=zoneField.value.trim();
 const evidence=window.PersonalDayline?.birthEvidence({date:v.date,time:v.time,zone,mode:v.time?'known':'unknown'});
 if(!evidence?.candidates.length){zoneField.setCustomValidity(t('invalid'));zoneField.reportValidity();return;}
 let off=null;try{off=typeof birthUtcOffsetHours==='function'?birthUtcOffsetHours(zone,v.date,v.time||'12:00'):null}catch{}
 const d={name:'',date:v.date,time:v.time||'',utcOff:Number.isFinite(off)?off:null,tz:zone,profile:'general'};
 try{if(typeof setSlotData==='function'&&typeof _activeSlot!=='undefined')setSlotData(_activeSlot,d);else window.NRStorage?.set('personalData_0',JSON.stringify(d))}catch{}
 window.dispatchEvent(new Event('nr:natal'));
});
function chartTarget(){
 const query=new URLSearchParams({lang:L()});
 if(new URLSearchParams(location.search).get('channel')==='play')query.set('channel','play');
 const profile=typeof _activeSlot==='number' && [1,2].includes(_activeSlot)?'#profile-'+_activeSlot:'';
 const label=['Натальна карта','Birth chart','Carta natal','Thème natal'][ix()];
 return {label,href:'natal.html?'+query.toString()+profile};
}
function syncChartNav(){
 const nav=document.getElementById('nrTopNav');
 if(!nav)return;
 let link=nav.querySelector('a[data-chart-shortcut]');
 if(!window.matchMedia?.('(min-width: 1100px)').matches){link?.remove();return}
 const {href,label}=chartTarget();
 if(!link){
  link=document.createElement('a');
  link.setAttribute('data-chart-shortcut','');
  link.setAttribute('translate','no');
  link.style.cssText='display:inline-flex;align-items:center;flex:none;min-height:44px;padding-inline:10px;font-weight:600;color:inherit;text-decoration:underline;text-underline-offset:4px;white-space:nowrap';
  nav.insertBefore(link,nav.querySelector('button[data-route="more"]'));
 }
 if(link.getAttribute('href')!==href)link.setAttribute('href',href);
 if(link.textContent!==label)link.textContent=label;
}
window.matchMedia?.('(min-width: 1100px)')?.addEventListener?.('change',syncChartNav);
for(const e of ['nr:locale','nr:natal','pageshow'])window.addEventListener(e,syncChartNav);
function withBirthChart(ds,sky){
 syncChartNav();
 const {href,label}=chartTarget();
 const heading=['Персональний гороскоп','Personal horoscope','Horóscopo personal','Horoscope personnel'][ix()];
 const intro=['Традиційне тлумачення джйотіш за положенням Місяця в момент народження. Для особистих періодів потрібен час народження.',
  'A traditional Jyotish reading based on your natal Moon. Birth time is needed for personal periods.',
  'Interpretación tradicional de Jyotish basada en tu Luna natal. La hora de nacimiento es necesaria para los períodos personales.',
  'Lecture traditionnelle du jyotish à partir de votre Lune natale. Les périodes personnelles nécessitent votre heure de naissance.'][ix()];
 return '<section data-personal-horoscope><h2>'+esc(heading)+'</h2><p>'+esc(intro)+'</p><p><a href="'+esc(href)+'">'+esc(label)+'</a></p>'+html(ds,sky)+daylightCard(ds)+'</section>';
}
window.NRNatalSky={lines,html:withBirthChart,timelineTara};
for(const e of ['nr:location','sr:place-changed'])window.addEventListener(e,()=>window.dispatchEvent(new Event('nr:natal-tick')));
setInterval(()=>{if(!document.hidden)window.dispatchEvent(new Event('nr:natal-tick'));},5*60000);
})();
