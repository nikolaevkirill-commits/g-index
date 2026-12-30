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
    intro:['Уведіть дату народження. Для домів потрібні також місце та місцевий час народження.','Enter your date of birth. Houses also require a birthplace and a local birth time.','Introduce la fecha de nacimiento. Las casas también requieren el lugar y la hora local.','Indiquez la date de naissance. Les maisons nécessitent aussi le lieu et l’heure locale.'],
    dateLabel:['Дата народження','Date of birth','Fecha de nacimiento','Date de naissance'],
    timeLabel:['Місцевий час, якщо відомий','Local time, if known','Hora local, si se conoce','Heure locale, si connue'],
    cityLabel:['Місце народження','Birthplace','Lugar de nacimiento','Lieu de naissance'],
    customLabel:['Власне місце','Custom location','Otro lugar','Autre lieu'],
    zoneLabel:['Часовий пояс','Time zone','Zona horaria','Fuseau horaire'],
    latLabel:['Широта','Latitude','Latitud','Latitude'],lonLabel:['Довгота','Longitude','Longitud','Longitude'],
    calculate:['Побудувати карту','Show chart','Mostrar carta','Afficher le thème'],
    privacy:['Застосунок обчислює карту на вашому пристрої.','The app calculates the chart on your device.','La aplicación calcula la carta en tu dispositivo.','L’application calcule le thème sur votre appareil.'],
    unknown:['Місце невідоме','Place unknown','No lo sé','Lieu inconnu'],
    moon:['Можливі знаки Місяця','Possible Moon signs','Posibles signos lunares','Signes lunaires possibles'],
    needsTime:['Укажіть місцевий час народження, щоб визначити точні положення світил і планет.','Enter the local birth time for exact positions.','Indica la hora local de nacimiento para obtener posiciones exactas.','Indiquez l’heure locale de naissance pour obtenir les positions exactes.'],
    needsZone:['Виберіть місто або вкажіть часовий пояс місця народження.','Select a city or enter the time zone of the birthplace.','Selecciona una ciudad o indica la zona horaria del lugar de nacimiento.','Choisissez une ville ou indiquez le fuseau horaire du lieu de naissance.'],
    needs:['Для точних положень потрібні місцевий час і часовий пояс народження.','Exact positions require the local birth time and time zone.','Las posiciones exactas requieren la hora local y la zona horaria de nacimiento.','Les positions exactes nécessitent l’heure locale et le fuseau horaire de naissance.'],
    noHouses:['Для лагни й домів потрібні координати, де можна визначити висхідний знак.','The ascendant and houses need coordinates with a defined rising point.','El ascendente y las casas requieren coordenadas donde se pueda definir el punto ascendente.','L’ascendant et les maisons nécessitent des coordonnées où le point levant est défini.'],
    missingTime:['Такого місцевого часу не було через переведення годинника.','This local time did not exist at the clock change.','Esta hora local no existió debido al cambio de hora.','Cette heure locale n’a pas existé lors du changement d’heure.'],
    repeat:['Цей місцевий час повторився. Нижче обидві карти з часом UTC.','This local time occurred twice. Both charts are labelled with UTC times.','Esta hora local se repitió. Las dos cartas indican la hora UTC.','Cette heure locale s’est répétée. Les deux thèmes indiquent l’heure UTC.'],
    invalid:['Перевірте дату, часовий пояс і координати.','Check the date, time zone and coordinates.','Comprueba la fecha, la zona horaria y las coordenadas.','Vérifiez la date, le fuseau horaire et les coordonnées.'],
    allHouses:['Усі доми','All houses','Todas las casas','Toutes les maisons'],
    emptyHouse:['У цьому домі немає об’єктів із карти.','No chart objects in this house.','No hay objetos en esta casa.','Aucun objet dans cette maison.'],
    chooseHouse:['Виберіть дім, щоб переглянути положення об’єктів у ньому.','Choose a house to see its contents.','Elige una casa para ver su contenido.','Choisissez une maison pour voir son contenu.'],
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
  // Sign contours are drawn here to avoid platform-specific emoji.
  const glyphs=[
    'M12 22C12 12 10 2 5 3S1 13 6 11M12 22C12 12 14 2 19 3S23 13 18 11',
    'M3 2Q12 16 21 2M12 9a6.5 6.5 0 1 0 .01 0',
    'M4 3Q12 6 20 3M4 21Q12 18 20 21M8 5V19M16 5V19',
    'M2 11C3 3 15 2 21 6M5 8a3 3 0 1 0 .01 0M22 13C21 21 9 22 3 18M19 10a3 3 0 1 0 .01 0',
    'M6 13a4 4 0 1 0 .01 0M9 14C-1 0 21-3 18 9S17 24 22 18',
    'M2 4Q5 3 5 8V17M5 8Q9-1 10 8V17M10 8Q14-1 15 8V17Q16 22 22 22M15 11C22-1 24 17 13 21',
    'M2 20H22M2 15H9A6 6 0 1 1 15 15H22',
    'M2 4Q5 3 5 8V17M5 8Q9-1 10 8V17M10 8Q14-1 15 8V16Q15 21 22 18M18 16L22 18L20 22',
    'M3 21L21 3M12 3H21V12M5 10L14 19',
    'M2 6Q5 2 7 9L9 16Q12-5 14 10T21 13T11 22',
    'M2 10L7 6L9 10L14 6L16 10L22 6M2 18L7 14L9 18L14 14L16 18L22 14',
    'M5 2Q15 12 5 22M19 2Q9 12 19 22M3 12H21'
  ];
  function svgNode(parent,name,attrs){
    const el=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    parent.append(el);return el;
  }
  function icon(parent,sign,x=0,y=0){
    return svgNode(parent,'path',{d:glyphs[sign],transform:'translate('+x+' '+y+')',class:'zodiac'});
  }
  function wheel(host,asc,points,choose){
    const svg=svgNode(host,'svg',{viewBox:'-174 -174 348 348','aria-hidden':true,class:'wheel'});
    const pos=(d,r)=>[-Math.cos(d*Math.PI/180)*r,Math.sin(d*Math.PI/180)*r];
    const xy=(d,r)=>pos(d,r).join(' ');
    for(const r of [170,162,128,80,51])svgNode(svg,'circle',{r,class:'ring'});
    for(let d=0;d<360;d+=5)svgNode(svg,'path',{d:'M'+xy(d,162)+'L'+xy(d,d%15?166:170),class:'ring'});
    for(let h=1;h<=12;h++){
      const mid=(h-1)*30,a=mid-15,b=mid+15;
      const g=svgNode(svg,'g',{'data-sector':h});
      svgNode(g,'path',{class:'slice',d:'M'+xy(a,51)+'L'+xy(a,162)+'A162 162 0 0 0 '+xy(b,162)+'L'+xy(b,51)+'A51 51 0 0 1 '+xy(a,51)});
      const [x,y]=pos(mid,145),[tx,ty]=pos(mid,65);
      icon(g,(asc.sign+h-1)%12,x-12,y-12);
      svgNode(g,'text',{x:tx,y:ty+5,'text-anchor':'middle'}).textContent=h;
      g.addEventListener('click',()=>choose(h));
    }
    // Only radius varies to separate close points. Angle retains the exact longitude.
    const used=[];
    for(const point of points){
      const angle=point.longitude-asc.sign*30-15;
      const options=[104,115,93,122,86].map(r=>pos(angle,r));
      const gap=([x,y])=>Math.min(...used.map(([a,b])=>Math.hypot(x-a,y-b)));
      const [cx,cy]=options.sort((a,b)=>gap(b)-gap(a))[0];
      used.push([cx,cy]);
      svgNode(svg,'circle',{cx,cy,r:4,class:'pin','data-home':point.house});
    }
    svgNode(svg,'path',{d:'M0 -34Q3 -3 30 0Q3 3 0 34Q-3 3 -30 0Q-3 -3 0 -34',class:'star'});
    svgNode(svg,'text',{x:0,y:1,'text-anchor':'middle','dominant-baseline':'middle',class:'selection'});
    return svg;
  }
  function drawChart(instant,place) {
    const points=SkyRhythmBirthChart.chart(instant,place);
    const asc=points.find(p=>p.body==='Asc');
    const card=tag('article',''),heading=tag('h2',new Date(instant).toISOString().slice(0,16).replace('T',' ')+' UTC');
    card.append(heading,tag('p',w('convention')));
    output.append(card);
    const list=tag('dl',''),empty=tag('p',w('emptyHouse'));
    empty.hidden=true;
    if(asc){
      const layout=tag('div',''),houses=tag('ol',''),reset=tag('button',w('allHouses'));
      layout.className='chart-layout';reset.type='button';reset.className='reset';
      let selected=0;
      function choose(h){
        selected=selected===h?0:h;
        chart.querySelector('.star').style.display=selected?'none':'';
        chart.querySelector('.selection').textContent=selected?w('house')+' '+selected:'';
        for(const button of houses.querySelectorAll('button'))button.setAttribute('aria-pressed',String(+button.dataset.home===selected));
        for(const part of chart.querySelectorAll('[data-sector],[data-home]'))part.classList.toggle('chosen',+(part.dataset.sector||part.dataset.home)===selected);
        for(const row of list.children)row.hidden=!!selected&&+row.dataset.home!==selected;
        reset.setAttribute('aria-pressed',String(!selected));
        empty.hidden=!!list.querySelector('.row:not([hidden])');
      }
      const chart=wheel(layout,asc,points,choose);
      for(let h=1;h<=12;h++){
        const cell=tag('li',''),button=tag('button','');
        button.type='button';button.dataset.home=h;button.setAttribute('aria-pressed','false');
        button.append(tag('small',w('house')+' '+h),tag('b',signs[(asc.sign+h-1)%12]));
        button.onclick=()=>choose(h);cell.append(button);houses.append(cell);
      }
      layout.append(houses);reset.onclick=()=>choose(0);reset.setAttribute('aria-pressed','true');
      card.append(tag('p',w('chooseHouse')),layout,reset);
    }else card.append(tag('p',w('noHouses')));
    card.append(tag('h3',w('positions')),empty,list);
    list.setAttribute('aria-live','polite');empty.setAttribute('role','status');
    for(const point of points){
      const row=tag('div','');row.className='row';row.dataset.home=point.house||'';
      const value=tag('dd',signs[point.sign]+' '+degrees.format(point.degree)+'°'+(point.house?' · '+w('house')+' '+point.house:''));
      value.append(tag('small',w('mansion')+' '+(point.nakshatra+1)+' · '+w('pada')+' '+point.pada));
      row.append(tag('dt',labels[point.body][index]),value);list.append(row);
    }
  }
  function clearResult(){output.replaceChildren();byId('status').textContent='';}
  byId('birth').addEventListener('input',clearResult);
  byId('city').addEventListener('change',()=>{byId('custom').hidden=byId('city').value!=='custom';byId('custom').disabled=byId('custom').hidden;clearResult();});
  byId('custom').disabled=true;
  byId('birth').addEventListener('submit',event=>{
    event.preventDefault();clearResult();
    const date=byId('date').value,time=byId('time').value,city=byId('city').value;
    const custom=city==='custom',zone=custom?byId('zone').value.trim():cities[city]?.zone;
    let place=cities[city]||null;
    try{
      if(zone)new Intl.DateTimeFormat('en',{timeZone:zone});
      if(custom && (byId('lat').value!==''||byId('lon').value!=='')){
        if(byId('lat').value===''||byId('lon').value==='')throw Error('partial coordinates');
        place={lat:byId('lat').valueAsNumber,lon:byId('lon').valueAsNumber};
      }
      if(!time||!zone){
        const s=SkyRhythmBirthChart.possibleMoonSigns(date,zone);
        const options=tag('div','');options.className='possible';
        for(const i of s){
          const item=tag('b','');
          icon(svgNode(item,'svg',{viewBox:'0 0 24 24','aria-hidden':true}),i);
          item.append(signs[i]);options.append(item);
        }
        output.append(tag('h2',w('moon')),options,tag('p',w(zone?'needsTime':time?'needsZone':'needs')));
        const heading=output.querySelector('h2');heading.tabIndex=-1;heading.focus();return;
      }
      const instants=PersonalDayline.wallInstants(date,time,zone);
      if(!instants.length){byId('status').textContent=w('missingTime');return;}
      byId('status').textContent=instants.length>1?w('repeat'):'';
      for(const instant of instants)drawChart(instant,place);
      const target=byId('status').textContent?byId('status'):output.querySelector('h2');
      target.tabIndex=-1;target.focus();
    }catch{clearResult();byId('status').textContent=w('invalid');}
  });
})();
