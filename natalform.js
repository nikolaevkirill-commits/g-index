(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const languages = ['uk','en','es','fr'];
  const params=new URLSearchParams(location.search);
  const requested = params.get('lang') || navigator.languages?.[0] || navigator.language || 'uk';
  const lang = languages.includes(requested.slice(0,2)) ? requested.slice(0,2) : 'en';
  const index = languages.indexOf(lang);
  const words = {
    back:['← Сьогодні','← Today','← Hoy','← Aujourd’hui'],
    title:['Натальна карта','Birth chart','Carta natal','Thème natal'],
    intro:['Уведіть дату народження. Для домів потрібні також місце та місцевий час народження.','Enter your date of birth. Houses also require a birthplace and a local birth time.','Introduce la fecha de nacimiento. Las casas también requieren el lugar y la hora local.','Indiquez la date de naissance. Les maisons nécessitent aussi le lieu et l’heure locale.'],
    dateLabel:['Дата народження','Date of birth','Fecha de nacimiento','Date de naissance'],
    timeLabel:['Місцевий час, якщо відомий','Local time, if known','Hora local, si se conoce','Heure locale, si connue'],
    cityLabel:['Місце народження','Birthplace','Lugar de nacimiento','Lieu de naissance'],
    customLabel:['Власне місце','Custom location','Otro lugar','Autre lieu'],
    zoneLabel:['Часовий пояс','Time zone','Zona horaria','Fuseau horaire'],
    latLabel:['Широта','Latitude','Latitud','Latitude'],lonLabel:['Довгота','Longitude','Longitud','Longitude'],
    calculate:['Побудувати карту','Show chart','Mostrar carta','Afficher le thème'],
    privacy:['Застосунок обчислює карту на вашому пристрої.','The app calculates the chart on your device.','La aplicación calcula la carta en tu dispositivo.','L’application calcule le thème sur votre appareil.'],
    unknown:['Місце невідоме','Place unknown','Lugar desconocido','Lieu inconnu'],
    moon:['Можливі знаки Місяця','Possible Moon signs','Posibles signos lunares','Signes lunaires possibles'],
    needs:['Для точних положень потрібні місцевий час і часовий пояс народження.','Exact positions require the local birth time and time zone.','Las posiciones exactas requieren la hora local y la zona horaria de nacimiento.','Les positions exactes nécessitent l’heure locale et le fuseau horaire de naissance.'],
    noHouses:['Для лагни й домів потрібні координати, де можна визначити висхідний знак.','The ascendant and houses need coordinates with a defined rising point.','El ascendente y las casas requieren coordenadas donde se pueda definir el punto ascendente.','L’ascendant et les maisons nécessitent des coordonnées où le point levant est défini.'],
    missingTime:['Такого місцевого часу не було через переведення годинника.','This local time did not exist at the clock change.','Esta hora local no existió debido al cambio de hora.','Cette heure locale n’a pas existé lors du changement d’heure.'],
    repeat:['Цей місцевий час повторився. Нижче обидві карти з часом UTC.','This local time occurred twice. Both charts are labelled with UTC times.','Esta hora local se repitió. Las dos cartas indican la hora UTC.','Cette heure locale s’est répétée. Les deux thèmes indiquent l’heure UTC.'],
    invalid:['Перевірте дату, часовий пояс і координати.','Check the date, time zone and coordinates.','Comprueba la fecha, la zona horaria y las coordenadas.','Vérifiez la date, le fuseau horaire et les coordonnées.'],
    house:['Дім','House','Casa','Maison'], positions:['Положення на момент народження','Positions at birth','Posiciones al nacer','Positions à la naissance'],
    convention:['Сидеричний зодіак · Лахірі · цілі знаки','Sidereal zodiac · Lahiri · whole signs','Zodiaco sidéreo · Lahiri · signos enteros','Zodiaque sidéral · Lahiri · signes entiers'],
    mansion:['Накшатра','Nakshatra','Nakshatra','Nakshatra'], pada:['пада','pada','pada','pada']
  };
  const signs=[
    'Овен Телець Близнята Рак Лев Діва Терези Скорпіон Стрілець Козоріг Водолій Риби',
    'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces',
    'Aries Tauro Géminis Cáncer Leo Virgo Libra Escorpio Sagitario Capricornio Acuario Piscis',
    'Bélier Taureau Gémeaux Cancer Lion Vierge Balance Scorpion Sagittaire Capricorne Verseau Poissons'
  ][index].split(' ');
  const labels={Asc:['Лагна','Ascendant','Ascendente','Ascendant'],Sun:['Сонце','Sun','Sol','Soleil'],Moon:['Місяць','Moon','Luna','Lune'],Mars:['Марс','Mars','Marte','Mars'],Mercury:['Меркурій','Mercury','Mercurio','Mercure'],Jupiter:['Юпітер','Jupiter','Júpiter','Jupiter'],Venus:['Венера','Venus','Venus','Vénus'],Saturn:['Сатурн','Saturn','Saturno','Saturne'],Rahu:['Раху (середній вузол)','Rahu (mean node)','Rahu (nodo medio)','Rahu (nœud moyen)'],Ketu:['Кету','Ketu','Ketu','Ketu']};
  const cities = {
    kyiv:{names:['Київ','Kyiv','Kyiv','Kyiv'],lat:50.45,lon:30.52,zone:'Europe/Kyiv'},
    barcelona:{names:['Барселона','Barcelona','Barcelona','Barcelone'],lat:41.387,lon:2.169,zone:'Europe/Madrid'}
  };
  const w = key => words[key][index];
  const tag = (name,text) => {const n=document.createElement(name);n.textContent=text;return n;};
  document.documentElement.lang=lang;
  document.title=w('title')+' · SkyRhythm';
  if(params.get('channel')==='play')byId('back').href='./?channel=play#today';
  for(const key of Object.keys(words))if(byId(key))byId(key).textContent=w(key);
  byId('city').add(new Option(w('unknown'),''));
  for(const [key,city] of Object.entries(cities))byId('city').add(new Option(city.names[index],key));
  byId('city').add(new Option(w('customLabel'),'custom'));
  const degrees=new Intl.NumberFormat(lang,{minimumFractionDigits:2,maximumFractionDigits:2});
  const output=byId('result');
  function drawChart(instant,place,offset) {
    const points=SkyRhythmBirthChart.chart(instant,place);
    const asc=points.find(p=>p.body==='Asc');
    output.append(tag('h2',new Date(instant).toISOString().slice(0,16).replace('T',' ')+' UTC'+offset));
    if(asc){
      const houses=tag('ol','');
      for(let h=1;h<=12;h++){
        const cell=tag('li',w('house')+' '+h);
        const names=points.filter(p=>p.house===h).map(p=>labels[p.body][index]);
        cell.append(tag('b',signs[(asc.sign+h-1)%12]),tag('small',names.join(' · ')||'—'));
        houses.append(cell);
      }
      output.append(houses);
    } else output.append(tag('p',w('noHouses')));
    output.append(tag('h3',w('positions')));
    const list=tag('dl','');
    for(const point of points){
      const row=tag('div','');row.className='row';
      const value=tag('dd',signs[point.sign]+' '+degrees.format(point.degree)+'°'+(point.house?' · '+w('house')+' '+point.house:''));
      value.append(tag('small',w('mansion')+' '+(point.nakshatra+1)+' · '+w('pada')+' '+point.pada));
      row.append(tag('dt',labels[point.body][index]),value);list.append(row);
    }
    output.append(list);
  }
  let savedZone='', previous, edited=false;
  const intro=byId('intro');
  const profileKey=()=> 'personalData_'+(/^#profile-([12])$/.exec(location.hash)?.[1]||'0');
  function restore(){
    let raw=null;
    try{raw=localStorage.getItem(profileKey());}catch{}
    const signature=profileKey()+':'+raw;
    if(signature===previous)return;
    previous=signature;
    if(edited)return;
    byId('birth').reset();clearResult();savedZone='';
    byId('custom').hidden=byId('custom').disabled=true;
    byId('city').options[0].text=w('unknown');
    intro.textContent=w('intro');
    let d;
    try{d=JSON.parse(raw);}catch{return;}
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d?.date||''))return;
    byId('date').value=d.date;
    if(!byId('date').value||!byId('date').validity.valid){byId('date').value='';return;}
    byId('time').value=typeof d.time==='string'?d.time:'';
    const zone=typeof d.tz==='string'?d.tz.trim():'';
    if(zone&&zone!=='manual'){
      try{new Intl.DateTimeFormat('en',{timeZone:zone});savedZone=zone;}catch{}
    }
    if(savedZone)byId('city').options[0].text=w('unknown')+' · '+savedZone;
    intro.textContent=['Дані зі збереженого профілю на цьому пристрої.','Saved profile on this device.','Perfil guardado en este dispositivo.','Profil enregistré sur cet appareil.'][index];
    byId('birth').requestSubmit();
  }
  byId('birth').addEventListener('input',()=>{edited=true;});
  function clearResult(){output.replaceChildren();byId('status').textContent='';}
  byId('birth').addEventListener('input',clearResult);
  byId('city').addEventListener('change',()=>{byId('custom').hidden=byId('city').value!=='custom';byId('custom').disabled=byId('custom').hidden;clearResult();});
  byId('custom').disabled=true;
  byId('birth').addEventListener('submit',event=>{
    event.preventDefault();clearResult();
    const date=byId('date').value,time=byId('time').value,city=byId('city').value;
    const custom=city==='custom',zone=custom?byId('zone').value.trim():(city?cities[city]?.zone:savedZone||undefined);
    let place=cities[city]||null;
    try{
      if(zone)new Intl.DateTimeFormat('en',{timeZone:zone});
      if(custom && (byId('lat').value!==''||byId('lon').value!=='')){
        if(byId('lat').value===''||byId('lon').value==='')throw Error('partial coordinates');
        place={lat:byId('lat').valueAsNumber,lon:byId('lon').valueAsNumber};
      }
      if(!time||!zone){
        const s=SkyRhythmBirthChart.possibleMoonSigns(date,zone);
        output.append(tag('h2',w('moon')),tag('p',s.map(i=>signs[i]).join(' · ')),tag('p',w('needs')));
        const heading=output.querySelector('h2');heading.tabIndex=-1;if(edited)heading.focus();return;
      }
      const instants=PersonalDayline.wallInstants(date,time,zone);
      if(!instants.length){byId('status').textContent=w('missingTime');return;}
      byId('status').textContent=instants.length>1?w('repeat'):'';
      output.append(tag('p',w('convention')));
      for(const instant of instants){
        const delta=Math.round((Date.parse(date+'T'+time+'Z')-Number(instant))/60000);
        const n=Math.abs(delta);
        const label=' · '+time+' (UTC'+(delta<0?'−':'+')+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')+')';
        drawChart(instant,place,label);
      }
    }catch{clearResult();byId('status').textContent=w('invalid');}
  });
  window.addEventListener('pageshow',restore);
  window.addEventListener('storage',restore);
  window.addEventListener('hashchange',()=>{edited=false;restore();});
  restore();
})();
