/* SkyRhythm · «Для тебе»: транзити від натального Місяця (Чандра-лагна). Дані народження — лише на пристрої
   (той самий слот personalData_N, що й у старому особистому розрахунку). Позиції дня — з consumer_cloud/sky.json
   (12:00 за Києвом). Традиційні значення, не перевірено; на бал не впливає. Без часу народження знак Місяця
   може бути неоднозначним — тоді це сказано прямо. */
(()=>{'use strict';
let longOpen=false;
const I=['uk','en','es','fr'],L=()=>{const l=window.NRLocale?.language||'uk';return I.includes(l)?l:'en'},ix=()=>I.indexOf(L());
const T={
 you:['Для тебе:','For you:','Para ti:','Pour vous :'],
 chandra:['Місяць у 8-му знаку від твого натального — традиційно день обережності','The Moon is in the 8th sign from your natal Moon — traditionally a day for caution','La Luna está en el 8.º signo desde tu Luna natal; tradicionalmente, día de cautela','La Lune est dans le 8e signe depuis votre Lune natale — traditionnellement un jour de prudence'],
 tara:['Тара Бала','Tara Bala','Tara Bala','Tara Bala'],
 nowAt:['зараз ({t}, {c})','now ({t}, {c})','ahora ({t}, {c})','maintenant ({t}, {c})'],
 dailySnapshot:['добовий знімок','daily snapshot','instantánea diaria','relevé quotidien'],
 noonAt:['опівдні за місцевим часом ({c})','at local noon ({c})','a mediodía local ({c})','à midi heure locale ({c})'],
 until:['до {t}, далі {s} {n} · {l}','until {t}, then {s} {n} · {l}','hasta las {t}, luego {s} {n} · {l}','jusqu’à {t}, puis {s} {n} · {l}'],
 noChange:['до кінця доби без змін','no change until the end of the day','sin cambios hasta el final del día','sans changement jusqu’à la fin de la journée'],
 sade:['Фаза {p} з 3: Сатурн у {h}-му знаку від натального Місяця','Phase {p} of 3: Saturn in the {h} sign from your natal Moon','Fase {p} de 3: Saturno en el signo {h} desde tu Luna natal','Phase {p} sur 3 : Saturne dans le signe {h} depuis votre Lune natale'],
 dhaiya:['Сатурн у {h}-му знаку від натального Місяця','Saturn in the {h} sign from your natal Moon','Saturno en el signo {h} desde tu Luna natal','Saturne dans le signe {h} depuis votre Lune natale'],
 jup:['Юпітер у {h}-му знаку від натального Місяця','Jupiter in the {h} sign from your natal Moon','Júpiter en el signo {h} desde tu Luna natal','Jupiter dans le signe {h} depuis votre Lune natale'],
 chandrabala:['Місяць дня у {h}-му знаку від натального','The Moon of the day is in the {h} sign from your natal Moon','La Luna del día está en el signo {h} desde tu Luna natal','La Lune du jour est dans le {h} signe depuis votre Lune natale'],
 dasha:['Махадаша {m} до {d1}; антардаша {a} до {d2}','Mahadasha of {m} until {d1}; antardasha of {a} until {d2}','Mahadasha de {m} hasta {d1}; antardasha de {a} hasta {d2}','Mahadasha de {m} jusqu’au {d1} ; antardasha de {a} jusqu’au {d2}'],
 dashaShift:[' Якщо час народження змінити на годину в кожен бік, найбільший розрахований зсув цих дат становить близько {n}.',' Moving the birth time one hour earlier or later shifts these dates by up to about {n} across the two calculations.',' Al repetir el cálculo con una hora de adelanto y otra de retraso, el mayor cambio de estas fechas es de unos {n}.',' En recalculant avec une heure de naissance avancée puis retardée d’une heure, le plus grand écart entre ces dates et les dates initiales est d’environ {n}.'],
 dashaChange:[' Якщо час народження змістити на годину, поточний період або підперіод може змінитися.',' Moving the birth time by one hour changes the active period or subperiod in at least one calculation.',' Al desplazar la hora de nacimiento una hora, el período o subperíodo activo cambia en al menos uno de los cálculos.',' Un décalage d’une heure de l’heure de naissance change la période ou la sous-période en cours dans au moins un des calculs.'],
 groupDay:['Сьогодні','Today','Hoy','Aujourd’hui'],
 groupLong:['Довгі періоди','Long periods','Periodos largos','Périodes longues'],
 sumCaution:['Обережність','Caution','Precaución','Prudence'],
 sumGood:['Сприятливо','Favourable','Favorable','Favorable'],
 sumNone:['Особливих сигналів на сьогодні немає.','No notable signals for today.','Hoy no hay señales destacadas.','Pas de signal notable aujourd’hui.'],
 nowPill:['зараз','now','ahora','maintenant'],
 period:[' Увесь період: {a} — {b}.',' Whole period: {a} – {b}.',' Periodo completo: {a} – {b}.',' Période entière : {a} – {b}.'],
 ingress:[' Перехід у наступний знак: {d}.',' Moves to the next sign: {d}.',' Pasa al signo siguiente: {d}.',' Passe au signe suivant : {d}.'],
 muhurta:['Абхіджит {a} · Раху калам {r} · Ямаганда {y}','Abhijit {a} · Rahu kalam {r} · Yamaganda {y}','Abhijit {a} · Rahu kalam {r} · Yamaganda {y}','Abhijit {a} · Rahu kalam {r} · Yamaganda {y}'],
 muhurtaWed:[' У середу традиція Абхіджит не застосовує.',' On Wednesdays tradition does not use Abhijit.',' Los miércoles la tradición no usa Abhijit.',' Le mercredi, la tradition n’utilise pas Abhijit.'],
 muhurtaNow:[' Зараз: {w}.',' Now: {w}.',' Ahora: {w}.',' Maintenant : {w}.'],
 jup_good:[' — сприятливо за традицією',' — favourable by tradition',' — favorable según la tradición',' — favorable selon la tradition'],
 jup_info:['. За цим правилом позиція довідкова.','. This position is shown for reference under this rule.','. Esta posición se muestra como referencia según esta regla.','. Cette position est donnée à titre indicatif selon cette règle.'],
 note:['традиція, не перевірено','tradition, not validated','tradición, no validado','tradition, non validé'],
 uncertainSign:['Знак Місяця неоднозначний для можливого часу народження. Сигнали, що залежать від знака, приховані.','The Moon sign is ambiguous for the possible birth time. Signals that depend on the sign are hidden.','El signo lunar es ambiguo para la posible hora de nacimiento. Se ocultan las señales que dependen del signo.','Le signe lunaire est ambigu pour l’heure de naissance possible. Les signaux qui en dépendent sont masqués.'],
 uncertainNak:['Накшатра народження неоднозначна для можливого часу. Тара Балу не показуємо.','The birth nakshatra is ambiguous for the possible birth time. Tara Bala is hidden.','La nakshatra natal es ambigua para la posible hora. No se muestra Tara Bala.','La nakshatra de naissance est ambiguë pour l’heure possible. Tara Bala est masquée.'],
 invalid:['Не вдалося визначити Місяць при народженні. Перевір дату, час і часовий пояс у профілі.','The birth Moon could not be determined. Check the date, time and time zone in your profile.','No se pudo determinar la Luna natal. Comprueba la fecha, la hora y la zona horaria del perfil.','La Lune natale n’a pas pu être déterminée. Vérifiez la date, l’heure et le fuseau du profil.'],
 add:['Дані профілю зберігаються лише на цьому пристрої.','Your profile stays on this device.','Tu perfil se guarda solo en este dispositivo.','Votre profil reste sur cet appareil.'],
 addBtn:['Додати дату народження','Add birth date','Añadir fecha de nacimiento','Ajouter la date de naissance'],
 date:['Дата народження','Birth date','Fecha de nacimiento','Date de naissance'],time:['Час (необов’язково)','Time (optional)','Hora (opcional)','Heure (facultatif)'],
 zone:['Часовий пояс місця народження','Time zone of birthplace','Zona horaria del lugar de nacimiento','Fuseau horaire du lieu de naissance'],
 dateMoon:['Місяць за датою народження (Лахірі)','Birth Moon by date (Lahiri)','Luna natal por fecha (Lahiri)','Lune natale selon la date (Lahiri)'],
 zoneExample:['Приклад: Europe/Kyiv','Example: Europe/Kyiv','Ejemplo: Europe/Kyiv','Exemple : Europe/Kyiv'],
 zoneHelp:['За самою датою можна переглянути можливі знаки Місяця. Для збереження профілю вкажіть часовий пояс місця народження.','A date alone gives you the possible Moon signs. To save a profile, enter the time zone of the birthplace.','Con solo la fecha puedes ver los posibles signos lunares. Para guardar el perfil, indica la zona horaria del lugar de nacimiento.','La date seule suffit pour voir les signes lunaires possibles. Pour enregistrer le profil, indiquez le fuseau horaire du lieu de naissance.'],
 zoneSelected:['Вибраний часовий пояс','Selected time zone','Zona horaria elegida','Fuseau horaire sélectionné'],
 zoneInvalid:['Не вдалося розпізнати часовий пояс. Перевірте назву.','Time zone not recognised. Check its name.','Zona horaria desconocida. Comprueba el nombre.','Fuseau horaire inconnu. Vérifiez son nom.'],
 save:['Зберегти на пристрої','Save on this device','Guardar en el dispositivo','Enregistrer sur l’appareil'],
 none:['Особливих транзитів від твого Місяця сьогодні немає.','No notable transits from your Moon today.','Hoy no hay tránsitos destacados desde tu Luna.','Pas de transit notable depuis votre Lune aujourd’hui.']
};
const P={
 basis:['Відлік від Місяця на момент народження. Це трактування Джйотіш без впливу на бал дня.','Counted from the Moon at birth. This Jyotish interpretation does not change the day score.','Se cuenta desde la Luna al nacer. Esta interpretación jyotish no cambia la puntuación del día.','Le point de départ est la Lune à la naissance. Cette lecture du jyotish ne change pas la note du jour.'],
 moon:['Твій знак Місяця','Your Moon sign','Tu signo lunar','Ton signe lunaire'],
 lunar:['Поточний Місяць','Current Moon','Luna actual','Lune actuelle'],
 saturn:['Цикл Сатурна','Saturn cycle','Ciclo de Saturno','Cycle de Saturne'],
 jupiter:['Положення Юпітера','Jupiter placement','Posición de Júpiter','Position de Jupiter'],
 tara:['Порівнюємо сьогоднішню ділянку Місяця з тією, де він був під час народження.','This compares the Moon’s sector for this day with its sector at birth.','Se compara el sector lunar del día con el del nacimiento.','On compare le secteur lunaire du jour à celui de la naissance.'],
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
 try{if(typeof getSlotData==='function'&&typeof _activeSlot!=='undefined'){const d=getSlotData(_activeSlot);if(d?.date)return d}}catch{}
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
 return {zone,city:city||zone,lat:Number.isFinite(loc?.lat)?loc.lat:50.4501,lon:Number.isFinite(loc?.lon)?loc.lon:30.5234};
}
function offsetMs(at,zone){const f=new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(at));const v=k=>Number(f.find(x=>x.type===k).value);return Date.UTC(v('year'),v('month')-1,v('day'),v('hour')%24,v('minute'),v('second'))-Math.floor(at/1000)*1000;}
function localAt(ds,hour,zone){const [y,mo,d]=ds.split('-').map(Number),guess=Date.UTC(y,mo-1,d,hour);return guess-offsetMs(guess-offsetMs(guess,zone),zone);}
function moment(ds){
 const pl=place(),now=Date.now();let todayKyiv='';try{todayKyiv=NRCivilTime.dayKey(now,'Europe/Kyiv')}catch{}
 const localToday=new Intl.DateTimeFormat('en-CA',{timeZone:pl.zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 // The date selector follows the Kyiv forecast day; location controls the clock and local noon.
 const today=ds===todayKyiv;
 const dayKey=today?localToday:ds;
 const clock=new Intl.DateTimeFormat(window.NRLocale?.locale||'uk-UA',{timeZone:pl.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 return {today,at:today?now:localAt(ds,12,pl.zone),dayEnd:localAt(dayKey,24,pl.zone),city:pl.city,clock:x=>clock.format(x)};
}
function grahasAt(at){
 const L=window.SkyRhythmLunar;if(!L?.bodyLongitude||!L?.at)return null;
 try{const moon=L.bodyLongitude(at,'Moon'),sat=L.bodyLongitude(at,'Saturn'),jup=L.bodyLongitude(at,'Jupiter');
  return {Moon:{sign:Math.floor(moon/30)%12,nakshatra:L.at(at).nakshatra-1},Saturn:{sign:Math.floor(sat/30)%12},Jupiter:{sign:Math.floor(jup/30)%12}};}catch{return null}
}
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
// Next sidereal sign change of a slow body: 2-day steps, then bisection to one hour.
function nextSignChange(body,at,maxDays){const Lc=window.SkyRhythmLunar;if(!Lc?.bodyLongitude)return null;
 const sign=t0=>Math.floor(Lc.bodyLongitude(t0,body)/30)%12,s0=sign(at),step=2*864e5;let a=at;
 for(let i=0;i<maxDays/2;i++){const b=a+step;if(sign(b)!==s0){let lo=a,hi=b;while(hi-lo>36e5){const mid=(lo+hi)/2;if(sign(mid)===s0)lo=mid;else hi=mid}return hi}a=b}
 return null;}
// Whole Saturn period (Sade Sati: houses 12, 1, 2; Dhaiya: house 4 or 8) including retrograde returns.
// 4-day scan over ±12 years, boundaries refined to one hour; cached per natal sign and day.
const runCache=new Map();
function saturnRun(natalSign,at,houses){const Lc=window.SkyRhythmLunar;if(!Lc?.bodyLongitude)return null;
 const key=natalSign+'|'+houses.join(',')+'|'+Math.floor(at/864e5);if(runCache.has(key))return runCache.get(key);
 const inRun=t0=>houses.includes(house(natalSign,Math.floor(Lc.bodyLongitude(t0,'Saturn')/30)%12)),step=4*864e5,span=12*365.25*864e5;
 if(!inRun(at)){runCache.set(key,null);return null}
 const edge=(a,b)=>{let lo=a,hi=b;const va=inRun(a);while(hi-lo>36e5){const mid=(lo+hi)/2;if(inRun(mid)===va)lo=mid;else hi=mid}return hi};
 // Sample every 4 days; a gap shorter than 400 days (retrograde exit and return) does not end the period.
 const GAP=Math.ceil(400/4),n=Math.ceil(span/step),v=[];for(let i=-n;i<=n;i++)v.push(inRun(at+i*step));
 const c=n;let lo=c,hi=c;
 for(let i=c;i>0;){if(v[i-1]){i--;lo=i;continue}let j=i-1;while(j>=0&&!v[j])j--;if(j<0||i-1-j>=GAP)break;i=j;lo=j}
 for(let i=c;i<v.length-1;){if(v[i+1]){i++;hi=i;continue}let j=i+1;while(j<v.length&&!v[j])j++;if(j>=v.length||j-i-1>=GAP)break;i=j;hi=j}
 const tAt=i=>at+(i-c)*step,start=lo>0?edge(tAt(lo-1),tAt(lo)):null,end=hi<v.length-1?edge(tAt(hi),tAt(hi+1)):null;
 const r={start,end};runCache.set(key,r);return r;}
// Muhurta windows of the local solar day: Abhijit (8th of 15), Rahu kalam and Yamaganda (eighths by weekday).
const RAHU_PART=[8,2,7,5,6,4,3],YAMA_PART=[5,4,3,2,1,7,6];
function dayWindows(ds){const A=window.Astronomy,pl=place();if(!A?.SearchRiseSet||!A?.Observer)return null;
 try{const obs=new A.Observer(pl.lat,pl.lon,0),start=localAt(ds,0,pl.zone);
  const rise=A.SearchRiseSet('Sun',obs,1,new Date(start),1)?.date?.getTime();if(!Number.isFinite(rise))return null;
  const set=A.SearchRiseSet('Sun',obs,-1,new Date(rise+1),1)?.date?.getTime();if(!Number.isFinite(set))return null;
  const D=set-rise,wd=new Date(ds+'T12:00:00Z').getUTCDay(),part=k=>({start:rise+D/8*(k-1),end:rise+D/8*k});
  return {rise,set,wd,abhijit:{start:rise+D*7/15,end:rise+D*8/15},rahu:part(RAHU_PART[wd]),yama:part(YAMA_PART[wd])};}catch{return null}}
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
  items.push({k:relation.tone,body:'lunar',symbol:'☾',more:'tara',group:'day',text});
 }
 if(n.certain){
  if(house(n.sign,g.Moon.sign)===8)items.push({k:'caution',body:'lunar',symbol:'☾',more:'chandra',group:'day',text:t('chandra')});
  const hs=house(n.sign,g.Saturn.sign);
  const dfmt=new Intl.DateTimeFormat(window.NRLocale?.locale||'uk-UA',{day:'numeric',month:'long',year:'numeric',timeZone:place().zone}),ing=body=>{if(!atMoment)return '';const x=nextSignChange(body,m.at,body==='Saturn'?1200:500);return x?t('ingress').replace('{d}',dfmt.format(x)).replace(/\.\.$/,'.'):''};const per=hh=>{if(!atMoment)return '';const x=saturnRun(n.sign,m.at,hh);return x&&x.start&&x.end?t('period').replace('{a}',dfmt.format(x.start)).replace('{b}',dfmt.format(x.end)).replace(/\.\.$/,'.'):''};
  if([12,1,2].includes(hs))items.push({k:'caution',body:'saturn',symbol:'♄',more:'sade',group:'long',text:t('sade').replace('{p}',hs===12?1:hs===1?2:3).replace('{h}',ord(hs))+'.'+per([12,1,2])+ing('Saturn')});
  else if([4,8].includes(hs))items.push({k:'caution',body:'saturn',symbol:'♄',more:'dhaiya',group:'long',text:t('dhaiya').replace('{h}',ord(hs))+'.'+per([hs])+ing('Saturn')});
  const hm=house(n.sign,g.Moon.sign);
  if(hm!==8)items.push({k:[1,3,6,7,10,11].includes(hm)?'good':'info',body:'lunar',symbol:'☾',more:'chandrabala',group:'day',text:t('chandrabala').replace('{h}',ord(hm))+([1,3,6,7,10,11].includes(hm)?t('jup_good'):t('jup_info'))});
  const hj=house(n.sign,g.Jupiter.sign);items.push({k:[2,5,7,9,11].includes(hj)?'good':'info',body:'jupiter',symbol:'♃',more:'jup',group:'long',text:t('jup').replace('{h}',ord(hj))+([2,5,7,9,11].includes(hj)?t('jup_good')+'.':t('jup_info'))+ing('Jupiter')});
 }
 {const w=dayWindows(m.today?new Intl.DateTimeFormat('en-CA',{timeZone:place().zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(m.at):ds);if(w){
  const span=x=>m.clock(x.start)+'–'+m.clock(x.end),inW=x=>m.today&&m.at>=x.start&&m.at<x.end,wed=w.wd===3;
  const names=ix()===0?['Абхіджит','Раху калам','Ямаганда']:['Abhijit','Rahu kalam','Yamaganda'];
  const rows=[{name:names[0],x:w.abhijit,k:wed?'info':'good'},{name:names[1],x:w.rahu,k:'caution'},{name:names[2],x:w.yama,k:'caution'}].sort((a,b)=>a.x.start-b.x.start).map(r=>({name:r.name,span:span(r.x),k:r.k,now:inW(r.x)}));
  items.push({k:rows.some(r=>r.now&&r.k==='caution')?'caution':rows.some(r=>r.now&&r.k==='good')?'good':'info',body:'solar',symbol:'☀',more:'muhurta',group:'day',rows,text:wed?t('muhurtaWed').trim():''});}}
 if(n.nakCertain&&Number.isFinite(n.birthAt)){const ds2=dasha(n.birthAt,m.at);if(ds2){
  const fmt=new Intl.DateTimeFormat(window.NRLocale?.locale||'uk-UA',{day:'numeric',month:'long',year:'numeric',timeZone:place().zone}),lord=DASHA_LORD[ix()];
  items.push({k:'info',body:'lunar',symbol:'◷',more:'dasha',group:'long',text:t('dasha').replace('{m}',lord[ds2.maha]).replace('{d1}',fmt.format(ds2.mahaEnd)).replace('{a}',lord[ds2.antar]).replace('{d2}',fmt.format(ds2.antarEnd)).replace(/\.?$/,'.')+dashaSensitivity(n.birthAt,m.at,ds2)});}}
 return {missing:false,items,snapshot,...n};
}
// FP569l (owner: «розписати, і не тільки червоне чи зелене, а й знак»): plain «що це означає» for each line,
// a shape next to the colour (▲ сприятливо · ▼ обережно · ● довідка) and a Moon-sign medallion.
const MORE={
 chandra:['Чандраштама: приблизно раз на 27 днів Місяць 2–3 дні проходить 8-й знак від вашого натального Місяця. Традиція радить у ці дні не починати важливого й не сперечатися.','Chandrashtama: about once every 27 days the Moon spends 2–3 days in the 8th sign from your natal Moon. Tradition advises not to start important things.','Chandrashtama: cada ~27 días la Luna pasa 2–3 días en el 8.º signo desde tu Luna natal. La tradición aconseja no empezar cosas importantes.','Chandrashtama : environ tous les 27 jours, la Lune passe 2–3 jours dans le 8e signe depuis votre Lune natale. La tradition déconseille de commencer l’important.'],
 tara:['Тара Бала: «зірку дня» (накшатру, де зараз Місяць) рахують від вашої зірки народження. 9 видів ідуть по колу: Віпат, Пратьяк, Найдхана і сама Джанма — обережні, решта — сприятливі. Змінюється приблизно щодня.','Tara Bala: the day’s star (the Moon’s nakshatra) is counted from your birth star. Nine kinds repeat: Vipat, Pratyak, Naidhana and Janma itself are cautious, the rest favourable. Changes about daily.','Tara Bala: la estrella del día se cuenta desde tu estrella natal. Nueve tipos se repiten; Vipat, Pratyak, Naidhana y Janma son de cautela.','Tara Bala : l’étoile du jour est comptée depuis votre étoile natale. Neuf types se répètent ; Vipat, Pratyak, Naidhana et Janma appellent à la prudence.'],
 sade:['Саде Саті — близько 7,5 року, поки Сатурн проходить знак перед вашим натальним Місяцем, сам знак і знак після нього (3 фази по ~2,5 року). У традиції — час навантаження й перевірки на міцність, а не прогноз конкретних подій.','Sade Sati: about 7.5 years while Saturn passes the sign before your natal Moon, that sign and the next (three ~2.5-year phases). In the tradition a time of load and testing, not a forecast of events.','Sade Sati: unos 7,5 años mientras Saturno pasa por el signo anterior a tu Luna natal, ese signo y el siguiente. Época de carga, no una predicción de hechos.','Sade Sati : environ 7,5 ans pendant que Saturne traverse le signe précédant votre Lune natale, ce signe et le suivant. Période d’effort, pas une prédiction.'],
 dhaiya:['Дхайя — близько 2,5 року, коли Сатурн у 4-му або 8-му знаку від вашого натального Місяця. У традиції — період зайвих турбот удома чи у справах.','Dhaiya: about 2.5 years with Saturn in the 4th or 8th sign from your natal Moon; traditionally extra worries at home or work.','Dhaiya: unos 2,5 años con Saturno en el 4.º u 8.º signo desde tu Luna natal.','Dhaiya : environ 2,5 ans avec Saturne dans le 4e ou 8e signe depuis votre Lune natale.'],
 chandrabala:['Чандрабала: Місяць дня рахують від знака вашого натального Місяця. Сприятливими традиція вважає 1-й, 3-й, 6-й, 7-й, 10-й і 11-й знаки, 8-й знак — це Чандраштама (окремий рядок). Місяць переходить у наступний знак приблизно кожні 2,5 доби.','Chandra Bala: the Moon of the day is counted from the sign of your natal Moon. Tradition treats the 1st, 3rd, 6th, 7th, 10th and 11th signs as favourable; the 8th is Chandrashtama (a separate line). The Moon moves to the next sign about every 2.5 days.','Chandra Bala: la Luna del día se cuenta desde el signo de tu Luna natal. La tradición considera favorables los signos 1.º, 3.º, 6.º, 7.º, 10.º y 11.º; el 8.º es Chandrashtama (línea aparte). La Luna cambia de signo cada 2,5 días aproximadamente.','Chandra Bala : la Lune du jour se compte depuis le signe de votre Lune natale. La tradition juge favorables les 1er, 3e, 6e, 7e, 10e et 11e signes ; le 8e est Chandrashtama (ligne à part). La Lune change de signe environ tous les 2,5 jours.'],
 muhurta:['Вікна дня рахують від сходу до заходу Сонця у вибраному місці. Абхіджит — 8-ма з 15 денних мухурт, біля місцевого полудня; традиція вважає її сприятливою для початку справ, окрім середи. Раху калам і Ямаганда — по одній восьмій світлового дня, порядок залежить від дня тижня; у ці проміжки традиція радить не починати нового.','Day windows are counted from sunrise to sunset at the chosen place. Abhijit is the 8th of 15 daytime muhurtas, around local noon; tradition treats it as good for starting things, except on Wednesday. Rahu kalam and Yamaganda are one eighth of daylight each, ordered by weekday; tradition advises not to start new things in them.','Las ventanas del día se cuentan del amanecer al ocaso en el lugar elegido. Abhijit es el 8.º de 15 muhurtas diurnos, cerca del mediodía local; la tradición lo considera bueno para empezar, salvo el miércoles. Rahu kalam y Yamaganda duran un octavo de la luz del día, según el día de la semana; la tradición aconseja no empezar nada nuevo en ellos.','Les fenêtres du jour se comptent du lever au coucher du Soleil au lieu choisi. Abhijit est le 8e des 15 muhurtas diurnes, vers midi local ; la tradition le juge propice pour commencer, sauf le mercredi. Rahu kalam et Yamaganda durent chacun un huitième du jour, selon le jour de la semaine ; la tradition conseille de ne rien commencer pendant ces périodes.'],
 dasha:['Вімшоттарі даша — цикл на 120 років із 9 періодів: Кету 7, Венера 20, Сонце 6, Місяць 10, Марс 7, Раху 18, Юпітер 16, Сатурн 19, Меркурій 17 років. Перший період задає накшатра натального Місяця, а його залишок — частка накшатри, яку Місяць ще не пройшов у мить народження. Кожен період ділиться на ті самі 9 підперіодів (антардаш) пропорційно їхнім рокам. Рік — 365,25 доби, аянамша Лахірі.','Vimshottari dasha is a 120-year cycle of 9 periods: Ketu 7, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17 years. The nakshatra of the natal Moon sets the first period, and its remainder is the share of that nakshatra the Moon had not yet crossed at birth. Each period splits into the same 9 sub-periods (antardashas) in proportion to their years. A year is 365.25 days; Lahiri ayanamsha.','Vimshottari dasha es un ciclo de 120 años con 9 periodos: Ketu 7, Venus 20, Sol 6, Luna 10, Marte 7, Rahu 18, Júpiter 16, Saturno 19, Mercurio 17 años. La nakshatra de la Luna natal fija el primer periodo y su resto es la parte de esa nakshatra que la Luna aún no había recorrido al nacer. Cada periodo se divide en los mismos 9 subperiodos (antardashas) según sus años. Año de 365,25 días; ayanamsha Lahiri.','Le Vimshottari dasha est un cycle de 120 ans en 9 périodes : Ketu 7, Vénus 20, Soleil 6, Lune 10, Mars 7, Rahu 18, Jupiter 16, Saturne 19, Mercure 17 ans. La nakshatra de la Lune natale fixe la première période, et son reste est la part de cette nakshatra que la Lune n’avait pas encore parcourue à la naissance. Chaque période se divise en 9 sous-périodes (antardashas) proportionnelles à leurs années. Année de 365,25 jours ; ayanamsha Lahiri.'],
 jup:['Юпітер проходить один знак приблизно за рік. Положення у 2-му, 5-му, 7-му, 9-му чи 11-му знаку від вашого Місяця традиція вважає сприятливим (гроші, діти й творчість, партнерство, навчання, здобутки).','Jupiter spends about a year in each sign. The 2nd, 5th, 7th, 9th or 11th sign from your Moon is traditionally favourable (money, creativity, partnership, learning, gains).','Júpiter pasa un año por signo. Los signos 2, 5, 7, 9 y 11 desde tu Luna se consideran favorables.','Jupiter passe environ un an par signe. Les signes 2, 5, 7, 9 et 11 depuis votre Lune sont jugés favorables.']};
const MORE_LABEL=['Як це визначають','How it is determined','Cómo se determina','Comment le détermine-t-on'];
const SHAPE={good:'▲',caution:'▼',info:'●'};
const NAK_UK=['Ашвіні','Бгарані','Кріттіка','Рогіні','Мрігашіра','Ардра','Пунарвасу','Пуш’я','Ашлеша','Магха','Пурва Пхалгуні','Уттара Пхалгуні','Хаста','Чітра','Сваті','Вішакха','Анурадха','Джйештха','Мула','Пурва Ашадха','Уттара Ашадха','Шравана','Дганіштха','Шатабгіша','Пурва Бгадрапада','Уттара Бгадрапада','Реваті'];
const NAK_EN=['Ashwini','Bharani','Krittika','Rohini','Mrigashira','Ardra','Punarvasu','Pushya','Ashlesha','Magha','Purva Phalguni','Uttara Phalguni','Hasta','Chitra','Swati','Vishakha','Anuradha','Jyeshtha','Mula','Purva Ashadha','Uttara Ashadha','Shravana','Dhanishta','Shatabhisha','Purva Bhadrapada','Uttara Bhadrapada','Revati'];
const NAK_LABEL=['Зірка народження (накшатра)','Birth star (nakshatra)','Estrella natal (nakshatra)','Étoile de naissance (nakshatra)'];
const SIGNAL_TITLE={
 chandra:['Чандраштама','Chandrashtama','Chandrashtama','Chandrashtama'],
 tara:T.tara,
 sade:['Саде Саті','Sade Sati','Sade Sati','Sade Sati'],
 dhaiya:['Дхайя','Dhaiya','Dhaiya','Dhaiya'],
 jup:P.jupiter,
 chandrabala:['Чандрабала','Chandra Bala','Chandra Bala','Chandra Bala'],
 dasha:['Вімшоттарі даша','Vimshottari dasha','Vimshottari dasha','Vimshottari dasha'],
 muhurta:['Вікна дня','Day windows','Ventanas del día','Fenêtres du jour']
};
const SIGNAL_CONTEXT={
 sade:['Тривалий цикл Сатурна: ця фаза не змінюється щодня.','A long Saturn cycle: this phase does not change every day.','Un ciclo largo de Saturno: esta fase no cambia cada día.','Un cycle long de Saturne : cette phase ne change pas chaque jour.'],
 dhaiya:['У традиції цей період пов’язують із додатковими турботами вдома чи у справах.','Tradition associates this period with extra responsibilities at home or work.','La tradición asocia este período con más responsabilidades en casa o en el trabajo.','La tradition associe cette période à davantage de responsabilités à la maison ou au travail.']
};
const MOON_SIGN_NOTE=['Знак, де був Місяць у мить народження. У Джйотіш від нього рахують особисті переходи — як від «точки відліку».','The sign the Moon was in at birth. In Jyotish personal transits are counted from it.','El signo de la Luna al nacer; en Jyotish los tránsitos personales se cuentan desde él.','Le signe de la Lune à la naissance ; en Jyotish, les transits personnels sont comptés depuis lui.'];
function html(ds,sky){
 const r=lines(ds,sky);
 if(r.missing){return `<div class="nr-dv-you is-empty"><p>${esc(t('add'))}</p><details class="nr-dv-you-form"><summary>${esc(t('addBtn'))}</summary><form data-natal-form><label>${esc(t('date'))}<input type="date" name="date" min="1900-01-01" max="2100-12-31" required></label><label>${esc(t('time'))}<input type="time" name="time"></label><label>${esc(t('zone'))}<input type="text" name="tz" aria-describedby="nr-natal-zone-example nr-natal-zone-help" required autocomplete="off"></label><small id="nr-natal-zone-example" data-zone-example>${esc(t('zoneExample'))}</small><p id="nr-natal-zone-help" data-zone-help aria-live="polite">${esc(t('zoneHelp'))}</p><output data-date-moon aria-live="polite"></output><button type="submit" disabled>${esc(t('save'))}</button></form></details></div>`}
 if(r.invalid)return `<div class="nr-dv-you"><p><b>${esc(t('you'))}</b></p><p class="nr-dv-you-warn">${esc(t('invalid'))}</p></div>`;
 if(r.unavailable)return '';
 const sign=Z[ix()][r.sign];
 const nakName=Number.isInteger(r.nak)?(ix()===0?NAK_UK:NAK_EN)[r.nak]:'';
 const badge=r.certain&&sign?`<div class="nr-you-sign"><span class="nr-you-medal" aria-hidden="true">${signGlyph[r.sign]}&#xFE0E;</span><div><p>${esc(p('moon'))} · <strong>${esc(sign)}</strong></p>${nakName?`<p class="nr-you-nak">${esc(NAK_LABEL[ix()])}: <strong>${esc(nakName)}</strong></p>`:''}<small>${esc(MOON_SIGN_NOTE[ix()])}</small></div></div>`:'';
 const nakOnly=!sign&&nakName?'<p class="nr-you-nak">'+esc(NAK_LABEL[ix()])+': <strong>'+esc(nakName)+'</strong></p>':'';
 const limits=[...(!r.certain?['uncertainSign']:[]),...(!r.nakCertain?['uncertainNak']:[])].map(k=>'<p class="nr-dv-you-warn">'+esc(t(k))+'</p>').join('');
 const card=item=>`<li class="is-${item.k}" data-signal="${item.more}"><span class="nr-you-glyph" aria-hidden="true">${item.symbol}</span><div class="nr-you-signal-content"><div class="nr-you-signal-head"><strong>${esc(SIGNAL_TITLE[item.more][ix()])}</strong><small class="nr-you-tone"><span aria-hidden="true">${SHAPE[item.k]||'●'}</span> ${esc(p(item.k))}</small></div>${item.rows?'<ul class="nr-you-windows">'+item.rows.map(w=>`<li class="is-${w.k}${w.now?' is-now':''}"><span>${SHAPE[w.k]||'●'} ${esc(w.name)}</span> <span class="nr-you-time">${esc(w.span)}</span>${w.now?`<b class="nr-you-now">${esc(t('nowPill'))}</b>`:''}</li>`).join('')+'</ul>':''}${item.text?`<p>${esc(item.text)}</p>`:''}${SIGNAL_CONTEXT[item.more]?'<p class="nr-you-context">'+esc(SIGNAL_CONTEXT[item.more][ix()])+'</p>':''}${MORE[item.more]?`<details class="nr-you-more"><summary>${esc(MORE_LABEL[ix()])}</summary><p>${esc(MORE[item.more][ix()])}</p></details>`:''}</div></li>`;
 const ORDER={tara:0,chandra:1,chandrabala:2,muhurta:3,sade:4,dhaiya:4,jup:5,dasha:6},sorted=[...r.items].sort((a,b)=>(ORDER[a.more]??9)-(ORDER[b.more]??9));
 const day=sorted.filter(i=>i.group==='day'),long=sorted.filter(i=>i.group!=='day');
 const pick=k=>day.flatMap(i=>i.rows?i.rows.filter(w=>w.now&&w.k===k).map(w=>w.name):i.k===k?[SIGNAL_TITLE[i.more][ix()]]:[]);
 const cau=pick('caution'),good=pick('good');
 const summary=day.length?`<p class="nr-you-summary">${cau.length||good.length?[cau.length?`<span class="is-caution">${SHAPE.caution} ${esc(t('sumCaution'))}: ${esc(cau.join(', '))}</span>`:'',good.length?`<span class="is-good">${SHAPE.good} ${esc(t('sumGood'))}: ${esc(good.join(', '))}</span>`:''].filter(Boolean).join(' '):esc(t('sumNone'))}</p>`:'';
 const rows=(day.length?`<li class="nr-you-group">${esc(t('groupDay'))}</li>`+day.map(card).join(''):'')+(long.length?`<li class="nr-you-group nr-you-group-long"><details${longOpen?' open':''}><summary><span>${esc(t('groupLong'))}</span> <small>${long.map(i=>(SHAPE[i.k]||'●')+' '+esc(SIGNAL_TITLE[i.more][ix()])).join(' · ')}</small></summary><ul class="nr-you-items">${long.map(card).join('')}</ul></details></li>`:'');
 return `<div class="nr-dv-you"><p><b>${esc(t('you'))}</b> <small>(${esc(t('note'))})</small></p>${badge}${nakOnly}<p class="nr-you-basis">${esc(p('basis'))}${r.snapshot&&!r.nakCertain?' '+esc(r.snapshot):''}</p>${summary}${rows?'<ul class="nr-you-items">'+rows+'</ul>':''}${limits}</div>`;
}
// Keep «Довгі періоди» open or closed across re-renders of the block.
document.addEventListener('toggle',e=>{if(e.target?.matches?.('.nr-you-group-long details'))longOpen=e.target.open;},true);
document.addEventListener('input',e=>{
 const f=e.target.closest?.('[data-natal-form]');
 if(!f)return;
 const zoneField=f.elements.tz,zone=zoneField.value.trim();
 let recognised=false;
 if(zone){
  try{new Intl.DateTimeFormat('en',{timeZone:zone});recognised=true;}catch{}
 }
 const help=f.querySelector('[data-zone-help]');
 const example=f.querySelector('[data-zone-example]');
 example.hidden=recognised;
 zoneField.setAttribute('aria-describedby',recognised?help.id:example.id+' '+help.id);
 const status=recognised?t('zoneSelected')+' · '+zone:t(zone?'zoneInvalid':'zoneHelp');
 if(help.textContent!==status)help.textContent=status;
 zoneField.setCustomValidity(zone&&!recognised?t('zoneInvalid'):'');
 f.querySelector('button[type=submit]').disabled=!recognised||!f.elements.date.validity.valid;
 if(e.target.name==='time')return;
 const out=f.querySelector('[data-date-moon]');
 out.textContent='';
 const date=f.elements.date.value;
 if(!f.elements.date.validity.valid||zone||!window.PersonalDayline)return;
 // The three overlapping civil days cover all possible instants from UTC+14 through UTC-12.
 const spans=[14,0,-12].map(offsetHours=>window.PersonalDayline.birthEvidence({date,offsetHours,mode:'unknown'}));
 if(spans.some(span=>!span.rashiCandidates?.length))return;
 const signs=[...new Set(spans.flatMap(span=>span.rashiCandidates))];
 out.textContent=t('dateMoon')+' · '+signs.map(i=>Z[ix()][i]).join(' / ');
});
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
window.NRNatalSky={lines,html,timelineTara};
for(const e of ['nr:location','sr:place-changed'])window.addEventListener(e,()=>window.dispatchEvent(new Event('nr:natal-tick')));
setInterval(()=>{if(!document.hidden)window.dispatchEvent(new Event('nr:natal-tick'));},5*60000);
})();
