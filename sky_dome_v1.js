'use strict';
// FP581: 3D sky dome in «Небо». A perspective view from the observer: horizon and ground, compass points,
// altitude rings, the Sun, the Moon with its lit phase, the planets and the brightest stars, for the
// displayed moment. Turn it by dragging, with the buttons, with the arrow keys or, on a phone, with the compass.
// Positions come from Astronomy Engine; the same text is given to screen readers.
(function(root){
 const COPY={
  title:['Небо навколо вас · 3D','The sky around you · 3D','El cielo a tu alrededor · 3D','Le ciel autour de vous · 3D'],
  left:['Повернути ліворуч','Turn left','Girar a la izquierda','Tourner à gauche'],
  right:['Повернути праворуч','Turn right','Girar a la derecha','Tourner à droite'],
  event:['На подію','To the event','Al evento','Vers l’événement'],
  compass:['Навести телефоном','Aim with the phone','Apuntar con el teléfono','Viser avec le téléphone'],
  compassOff:['Вимкнути компас','Turn off compass','Desactivar brújula','Désactiver la boussole'],
  compassNo:['Компас недоступний на цьому пристрої.','Compass not available on this device.','La brújula no está disponible en este dispositivo.','Boussole indisponible sur cet appareil.'],
  facing:['Ви дивитеся на {d} ({a}°).','You are facing {d} ({a}°).','Miras hacia el {d} ({a}°).','Vous regardez vers le {d} ({a}°).'],
  above:['У кадрі: {l}.','In view: {l}.','En el campo visual: {l}.','Dans le champ : {l}.'],
  none:['У кадрі немає підписаних об’єктів.','No labelled objects in view.','No hay objetos etiquetados en el campo visual.','Aucun objet nommé dans le champ.'],
  note:['Перетягніть, щоб повернутися. Місяць показано схематично.','Drag to turn. The Moon is shown schematically.','Arrastra para girar. La Luna es esquemática.','Faites glisser pour tourner. La Lune est schématique.'],
  dirs:[['північ','північний схід','схід','південний схід','південь','південний захід','захід','північний захід'],['north','northeast','east','southeast','south','southwest','west','northwest'],['norte','noreste','este','sureste','sur','suroeste','oeste','noroeste'],['nord','nord-est','est','sud-est','sud','sud-ouest','ouest','nord-ouest']],
  short:[['Пн','ПнС','С','ПдС','Пд','ПдЗ','З','ПнЗ'],['N','NE','E','SE','S','SW','W','NW'],['N','NE','E','SE','S','SO','O','NO'],['N','NE','E','SE','S','SO','O','NO']],
  Sun:['Сонце','Sun','Sol','Soleil'],Moon:['Місяць','Moon','Luna','Lune'],Mercury:['Меркурій','Mercury','Mercurio','Mercure'],Venus:['Венера','Venus','Venus','Vénus'],
  Mars:['Марс','Mars','Marte','Mars'],Jupiter:['Юпітер','Jupiter','Júpiter','Jupiter'],Saturn:['Сатурн','Saturn','Saturno','Saturne']
 };
 // Brightest stars, J2000 right ascension (h) and declination (°); names are international.
 const STARS=[['Sirius',6.7525,-16.716,-1.46],['Canopus',6.3992,-52.696,-0.74],['Arcturus',14.261,19.182,-0.05],['Vega',18.6156,38.784,0.03],
  ['Capella',5.2782,45.998,0.08],['Rigel',5.2423,-8.202,0.13],['Procyon',7.655,5.225,0.34],['Betelgeuse',5.9195,7.407,0.5],
  ['Altair',19.8464,8.868,0.77],['Aldebaran',4.5987,16.509,0.86],['Spica',13.4199,-11.161,0.97],['Antares',16.4901,-26.432,1.0],
  ['Pollux',7.7553,28.026,1.14],['Fomalhaut',22.9608,-29.622,1.16],['Deneb',20.6905,45.28,1.25],['Regulus',10.1395,11.967,1.35],
  ['Castor',7.5767,31.888,1.58],['Bellatrix',5.4189,6.35,1.64],['Alnilam',5.6036,-1.202,1.69],['Polaris',2.5303,89.264,1.98]];
 const BODIES=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
 const lang=()=>Math.max(0,['uk','en','es','fr'].indexOf(root.NRLocale?.language||'uk'));
 const t=(k,v={})=>String(COPY[k][lang()]).replace(/\{(\w)\}/g,(_,x)=>v[x]??'');
 const norm=a=>((a%360)+360)%360, rad=Math.PI/180;
 const FOV=110, PITCH=22;
 let host=null, canvas=null, heading=null, last=null, compass=null, drag=null;

 function positions(snap,geometry){
  const A=root.Astronomy,loc=snap.loc,at=new Date(snap.at),o=new A.Observer(loc.lat,loc.lon,loc.elevation||0),list=[];
  for(const body of BODIES){
   const hz=geometry.hz[body];
   const item={id:body,name:t(body),az:hz.azimuth,alt:hz.altitude,kind:body==='Sun'||body==='Moon'?body:'planet'};
   if(body==='Moon')item.fraction=geometry.fraction;
   list.push(item);
  }
  const ofDate=A.Rotation_EQJ_EQD(at);
  for(const [name,ra,dec,mag] of STARS){
   const v=A.RotateVector(ofDate,A.VectorFromSphere(new A.Spherical(dec,ra*15,1),at)),s=A.EquatorFromVector(v);
   const hz=A.Horizon(at,o,s.ra,s.dec,'normal');
   list.push({id:name,name,az:hz.azimuth,alt:hz.altitude,kind:'star',mag});
  }
  return list;
 }
 // Pinhole camera at the observer looking at (heading, PITCH).
 function project(az,alt,w,h){
  const f=(w/2)/Math.tan(FOV/2*rad);
  const ca=Math.cos(alt*rad),x=ca*Math.sin((az-heading)*rad),y=Math.sin(alt*rad),z=ca*Math.cos((az-heading)*rad);
  const cp=Math.cos(PITCH*rad),sp=Math.sin(PITCH*rad),y2=y*cp-z*sp,z2=y*sp+z*cp;
  if(z2<=0.02)return null;
  return {x:w/2+f*x/z2,y:h*0.58-f*y2/z2,scale:f/z2/f};
 }
 function sky(ctx,w,h,sun){
  const p=root.SRLiveSky?.palette?.(sun.alt)||{top:[10,22,48],middle:[10,22,48],bottom:[5,10,24],glow:[0,0,0,0]};
  const c=a=>`rgb(${a[0]},${a[1]},${a[2]})`;
  const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,c(p.top));g.addColorStop(.62,c(p.middle));g.addColorStop(1,c(p.bottom));
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 }
 function draw(){
  if(!canvas||!last)return;
  const dpr=Math.min(2,root.devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
  const objs=last.objects,sun=objs.find(o=>o.id==='Sun'),dark=sun.alt<-6;
  sky(ctx,w,h,sun);
  // Ground below the horizon line.
  const pts=[];for(let a=-60;a<=60;a+=4){const p=project(heading+a,0,w,h);if(p)pts.push(p);}
  ctx.beginPath();ctx.moveTo(0,h);pts.forEach(p=>ctx.lineTo(p.x,p.y));ctx.lineTo(w,h);ctx.closePath();
  ctx.fillStyle='rgba(6,12,24,.92)';ctx.fill();
  ctx.strokeStyle='rgba(170,205,255,.55)';ctx.lineWidth=1.5;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
  // Altitude rings at 30° and 60°.
  ctx.setLineDash([4,6]);ctx.strokeStyle='rgba(170,205,255,.22)';ctx.lineWidth=1;
  for(const alt of [30,60]){ctx.beginPath();let on=false;for(let a=-60;a<=60;a+=3){const p=project(heading+a,alt,w,h);if(!p){on=false;continue;}on?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);on=true;}ctx.stroke();}
  ctx.setLineDash([]);
  // Compass points on the horizon.
  ctx.font='600 13px system-ui';ctx.textAlign='center';ctx.fillStyle='#cfe0ff';
  COPY.short[lang()].forEach((label,i)=>{const p=project(i*45,0,w,h);if(p&&p.x>-20&&p.x<w+20)ctx.fillText(label,p.x,p.y+18);});
  // Stars, planets, Moon, Sun.
  const drawn=[],labelled=[];
  for(const o of objs.filter(o=>o.alt>0&&(o.kind!=='star'||dark)).sort((a,b)=>(b.kind==='star')-(a.kind==='star'))){
   const p=project(o.az,o.alt,w,h);if(!p||p.x<0||p.x>=w||p.y<0||p.y>=h)continue;
   ctx.save();
   if(o.kind==='star'){const r=Math.max(1,2.6-o.mag*.7);ctx.globalAlpha=Math.max(0,Math.min(1,(-sun.alt-2)/10));ctx.fillStyle='#f4f7ff';ctx.beginPath();ctx.arc(p.x,p.y,r,0,7);ctx.fill();}
   else if(o.kind==='planet'){ctx.fillStyle='#ffe2a8';ctx.shadowColor='#ffcf7a';ctx.shadowBlur=10;ctx.beginPath();ctx.arc(p.x,p.y,4,0,7);ctx.fill();}
   else if(o.kind==='Sun'){const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,46);g.addColorStop(0,'rgba(255,240,200,1)');g.addColorStop(.25,'rgba(255,214,140,.85)');g.addColorStop(1,'rgba(255,190,110,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,46,0,7);ctx.fill();}
   else {const r=11,f=Math.max(0,Math.min(1,o.fraction??0.5));ctx.fillStyle='#1b2540';ctx.beginPath();ctx.arc(p.x,p.y,r,0,7);ctx.fill();
    // Lit part drawn for a waxing Moon (lit on the right, as seen from the northern hemisphere), mirrored when waning.
    ctx.translate(p.x,p.y);if(!last.waxing)ctx.scale(-1,1);
    ctx.fillStyle='#f2f0e6';ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,Math.PI/2,false);
    ctx.ellipse(0,0,Math.abs(1-2*f)*r,r,0,Math.PI/2,-Math.PI/2,f<0.5);ctx.fill();}
   ctx.restore();
   if(o.kind!=='star'||o.mag<0.6){
    ctx.font=(o.kind==='star'?'500 11px':'700 13px')+' system-ui';
    ctx.strokeStyle='#09152b';ctx.lineWidth=3;ctx.lineJoin='round';
    ctx.fillStyle=o.id===last.focus?'#7fdcff':'#eaf1ff';ctx.textAlign='left';
    const gap=o.kind==='Sun'?16:(o.kind==='Moon'?14:9),tw=ctx.measureText(o.name).width;
    const x=Math.max(4,p.x+gap+tw>w-4?p.x-gap-tw:p.x+gap),y=Math.max(14,p.y-8);
    ctx.strokeText(o.name,x,y);ctx.fillText(o.name,x,y);
    labelled.push(o);
   }
   drawn.push({id:o.id,x:Math.round(p.x),y:Math.round(p.y)});
  }
  canvas.dataset.heading=String(Math.round(heading));canvas.dataset.objects=JSON.stringify(drawn);
  const dirs=COPY.dirs[lang()],dir=a=>dirs[Math.round(norm(a)/45)%8];
  const list=labelled.sort((a,b)=>(b.id===last.focus)-(a.id===last.focus)||b.alt-a.alt)
   .slice(0,4).map(o=>o.name+' — '+dir(o.az)+', '+Math.round(o.alt)+'°').join(' · ');
  host.querySelector('[data-dome-text]').textContent=t('facing',{d:dir(heading),a:Math.round(heading)%360})+' '+(list?t('above',{l:list}):t('none'));
 }
 function turn(by){heading=norm(heading+by);draw();}
 function toEvent(){const o=last?.objects.find(x=>x.id===last.focus);if(o){heading=norm(o.az);draw();}}
 function compassToggle(button){
  if(compass){root.removeEventListener('deviceorientationabsolute',compass);root.removeEventListener('deviceorientation',compass);compass=null;button.textContent=t('compass');return;}
  const listen=()=>{compass=e=>{const a=Number.isFinite(e.webkitCompassHeading)?e.webkitCompassHeading:(e.absolute&&Number.isFinite(e.alpha)?360-e.alpha:null);if(a!==null){heading=norm(a);draw();}};
   root.addEventListener('deviceorientationabsolute',compass);root.addEventListener('deviceorientation',compass);button.textContent=t('compassOff');};
  const D=root.DeviceOrientationEvent;
  if(!D){host.querySelector('[data-dome-status]').textContent=t('compassNo');return;}
  if(typeof D.requestPermission==='function')D.requestPermission().then(r=>r==='granted'?listen():host.querySelector('[data-dome-status]').textContent=t('compassNo')).catch(()=>host.querySelector('[data-dome-status]').textContent=t('compassNo'));
  else listen();
 }
 function mount(content){
  if(host?.isConnected)return;
  host=document.createElement('section');host.className='sr-dome';host.dataset.skyDome='';
  const h=document.createElement('h3');h.id='sr-dome-heading';
  canvas=document.createElement('canvas');canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.className='sr-dome-canvas';
  canvas.setAttribute('aria-labelledby',h.id);canvas.setAttribute('aria-describedby','sr-dome-text');canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight');
  const bar=document.createElement('div');bar.className='sr-dome-controls';
  const btn=(key,fn,icon)=>{const b=document.createElement('button');b.type='button';b.dataset.dome=key;b.textContent=icon||'';b.onclick=()=>fn(b);return b;};
  bar.append(btn('left',()=>turn(-45),'←'),btn('event',toEvent),btn('right',()=>turn(45),'→'));
  if(root.DeviceOrientationEvent&&matchMedia('(pointer:coarse)').matches)bar.append(btn('compass',compassToggle));
  const text=document.createElement('p');text.id='sr-dome-text';text.dataset.domeText='';text.className='sr-dome-text';
  const note=document.createElement('small');note.dataset.domeNote='';
  const status=document.createElement('small');status.dataset.domeStatus='';status.setAttribute('role','status');
  host.append(h,canvas,bar,text,note,status);
  // Keep the Moon card as the first canvas in the existing sky section.
  content.after(host);
  canvas.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){turn(-15);e.preventDefault();}if(e.key==='ArrowRight'){turn(15);e.preventDefault();}});
  canvas.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;drag={x:e.clientX,h:heading,id:e.pointerId};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;heading=norm(drag.h-(e.clientX-drag.x)*FOV/canvas.clientWidth);draw();});
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  if('ResizeObserver' in root)new ResizeObserver(draw).observe(canvas);
 }
 function update(snap,geometry,content,focus){
  if(!geometry.loc)return;
  mount(content);
  const objects=positions(snap,geometry);
  const event=focus?focus+':'+snap.at+':'+snap.loc.lat+':'+snap.loc.lon:'';
  const aim=last===null||(event&&event!==last.event);
  last={objects,focus,event,waxing:geometry.waxing};
  if(aim){const target=objects.find(o=>o.id===focus&&o.alt>0);heading=target?norm(target.az):180;}
  host.querySelector('h3').textContent=t('title');
  host.querySelector('[data-dome-note]').textContent=t('note');
  host.querySelector('[data-dome=left]').setAttribute('aria-label',t('left'));
  host.querySelector('[data-dome=right]').setAttribute('aria-label',t('right'));
  const eventButton=host.querySelector('[data-dome=event]');
  eventButton.textContent=t('event');
  eventButton.disabled=!focus;
  const phone=host.querySelector('[data-dome=compass]');
  if(phone)phone.textContent=t(compass?'compassOff':'compass');
  draw();
 }
 root.SRSkyDome=Object.freeze({update});
})(window);
