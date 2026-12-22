/* SkyRhythm design-v4 · «Сьогодні»: бал → трактування → Сонце → космічна погода → лінія дня → тиждень → три складові → небо зараз → дії → персональні інструменти → деталі. Лише порядок і оформлення; дані й бал не змінюються.
   Інші модулі переставляють свої блоки під час рендеру, тому порядок відновлюється після кожної зміни
   складу секції (до відмальовування, без мерехтіння). */
(()=>{'use strict';
function fade(a,b,v){const u=Math.max(0,Math.min(1,(v-a)/(b-a)));return u*u*(3-2*u);}
const skyBands=[
 [-16,[5,10,28],[13,22,56],[26,37,82]],
 [-7,[10,16,48],[34,40,92],[87,69,131]],
 [0,[22,30,74],[97,75,139],[238,140,102]],
 [7,[31,58,120],[90,111,174],[227,167,122]],
 [19,[23,58,122],[61,111,179],[134,179,223]]
];
// The same versioned script serves as a classic worker. No blob URL or extra shell asset.
if(typeof document==='undefined'){
 importScripts('../astronomy-engine-2.1.19.min.js');
 const surface=new OffscreenCanvas(1,1);
 self.onmessage=({data})=>{
  const state=heroSkyState(data.snap,data.level,self.Astronomy,data.sample);
  if(!state){self.postMessage(null);return;}
  drawHeroSky(surface,state,data.t,data.size);
  const bitmap=surface.transferToImageBitmap();
  self.postMessage({image:bitmap,animate:state.sun.alt<-6||state.level>0},[bitmap]);
 };
 return;
}
const scriptURL=document.currentScript?.src;
let warmPainter,painter,painting,queued,lastMotion,motionClock,failed=false,epoch=0,stopAt=null;
function stopPainting(){epoch++;queued=null;lastMotion=null;}
function background(job){
 if(failed||!scriptURL||!window.Worker||!window.OffscreenCanvas)return false;
 if(painting){queued=job;return true;}
 const fallback=()=>{
  failed=true;painter?.terminate();painter=null;
  const retry=queued||painting||job;
  queued=painting=null;
  if(retry.epoch===epoch)syncHeroSkySoon(retry.root);
 };
 try{
  if(!painter){
   painter=warmPainter||new Worker(scriptURL);warmPainter=null;
   painter.onerror=painter.onmessageerror=fallback;
   painter.onmessage=({data})=>{
    const image=data?.image;
    if(!image){fallback();return;}
    const current=painting;
    try{
     const {root,canvas}=current;
     if(current.epoch===epoch&&canvas.isConnected&&heroActive(root)&&HERO_SKY.visible){
      if(canvas.width!==image.width)canvas.width=image.width;
      if(canvas.height!==image.height)canvas.height=image.height;
      if(canvas.srBitmap)canvas.srBitmap.transferFromImageBitmap(image);
      else{
       const g=canvas.getContext('2d');
       g.save();g.resetTransform();g.globalCompositeOperation='copy';g.drawImage(image,0,0);g.restore();
      }
      if(canvas.hidden)canvas.hidden=false;
      if(current.stopped&&!current.ambient)canvas.dispatchEvent(new CustomEvent('sr:sky-painted',{bubbles:true,detail:{at:current.payload.snap.at}}));
      // Continue night-time twinkling after the exact terminal bitmap is displayed.
      if(current.stopped&&data.animate&&!queued){
       const advance=t=>{
        if(current.epoch!==epoch||!HERO_SKY.visible||!canvas.isConnected||!heroActive(root)||heroMotionReduced())return;
        if(t-current.payload.t<66){HERO_SKY.raf=requestAnimationFrame(advance);return;}
        background({...current,ambient:true,payload:{...current.payload,t}});
       };
       HERO_SKY.raf=requestAnimationFrame(advance);
      }
     }
    }catch{fallback();return;}finally{image.close();}
    painting=null;
    const next=queued;queued=null;
    if(next&&next.epoch===epoch)background(next);
   };
  }
  painting=job;painter.postMessage(job.payload);return true;
 }catch{fallback();return false;}
}
const ORDER=[':scope > .nr-o-hero',':scope > .sr-expert-caution',':scope > [data-space-scene=today][data-tone=storm]:is([data-level="3"],[data-level="4"],[data-level="5"])',':scope > .sr-time-sun',':scope > [data-space-scene=today]:not([data-tone=storm]:is([data-level="3"],[data-level="4"],[data-level="5"]))',':scope > .sr-dayline',':scope > [data-week-strip]',':scope > [data-p0-signals]',':scope > [data-today-more]',':scope > .nr-o-weather-brief','[data-sky-now]',':scope > .nr-o-journey',':scope > [data-day-you]',':scope > [data-p0-details]'];
// FP573: G3–G5 keep the full space-weather card above the Sun clock (NOAA scale: satellite navigation and HF radio
// problems start at G3). Watch and G1–G2 get one line inside the day card; the full card follows the Sun clock.
const ALERT_MORE={uk:'Детально ↓',en:'Details ↓',es:'Detalles ↓',fr:'Détails ↓'};
const heroMotionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
function heroMotionReduced(){
 const html=document.documentElement;
 return heroMotionQuery.matches||html.dataset.motion==='off'||html.classList.contains('nr-design-motion-off');
}
let heroSkyPending=0;
function heroActive(root){return !document.hidden&&!!root.closest('.nr-route.active');}
function syncHeroSkySoon(root,clock){
 if(!heroActive(root)){motionClock=null;stopPainting();cancelAnimationFrame(heroSkyPending);heroSkyPending=0;cancelAnimationFrame(HERO_SKY.raf);return;}
 if(heroSkyPending)return;
 const scheduled=epoch;
 heroSkyPending=requestAnimationFrame(()=>{heroSkyPending=0;try{syncHeroSky(root,scheduled===epoch?clock:undefined);}catch(_){}});}
function syncAlert(root){
 const hero=root.querySelector(':scope > .nr-o-hero'),scene=root.querySelector(':scope > [data-space-scene=today]');
 let alert=hero?.querySelector(':scope > [data-space-alert]');
 // The day card may already warn about the storm («Уважно: буря за прогнозом NOAA G1»); one mention is enough.
 const warned=!!hero&&/NOAA\s*G[1-5]/.test([...hero.children].filter(e=>!e.matches('[data-space-alert],canvas')).map(e=>e.textContent).join(' '));
 const tone=scene?.dataset.tone,compact=!warned&&!!(hero&&scene&&(tone==='watch'||tone==='storm')&&!scene.matches('[data-tone=storm]:is([data-level="3"],[data-level="4"],[data-level="5"])'));
 if(!compact){alert?.remove();return;}
 const title=scene.querySelector('h3')?.textContent||'',forecast=scene.querySelector('.sr-space-forecast')?.textContent||'';
 const key=[tone,title,forecast,window.NRLocale?.language||'uk'].join('|');
 if(alert?.dataset.key===key)return;
 if(!alert){alert=document.createElement('div');alert.dataset.spaceAlert='';alert.className='sr-space-alert';alert.setAttribute('role','status');hero.append(alert);}
 alert.dataset.key=key;alert.dataset.tone=tone;
 // One sentence: the forecast line already names the level and the date; the card title stays for screen readers.
 const line=document.createElement('span');line.textContent=forecast||title;alert.setAttribute('aria-label',title+'. '+forecast);
 const more=document.createElement('button');more.type='button';more.textContent=ALERT_MORE[window.NRLocale?.language]||ALERT_MORE.uk;
 more.addEventListener('click',()=>{const card=root.querySelector(':scope > [data-space-scene=today]');if(!card)return;card.scrollIntoView({block:'start',behavior:'instant'});const h=card.querySelector('h3');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}});
 alert.replaceChildren(line,more);
}
// FP573: «Живе небо» — the day card shows the real sky of the shown moment and place: colour from the Sun altitude,
// Sun and Moon at their azimuth/altitude (view to the south, east on the left), the Moon in its real phase, stars
// after civil dusk and an aurora band only when NOAA forecasts a storm. Decorative: aria-hidden, no layout change.
const HERO_SKY={raf:0,timer:0,hero:null,visible:true,observer:null};
function watchHero(hero,root){
 if(HERO_SKY.hero===hero)return;
 HERO_SKY.observer?.disconnect();HERO_SKY.hero=hero;HERO_SKY.visible=true;
 if(!window.IntersectionObserver)return;
 HERO_SKY.observer=new IntersectionObserver(entries=>{const entry=entries.at(-1);
  if(entry.target!==HERO_SKY.hero)return;
  HERO_SKY.visible=entry.isIntersecting;
  if(HERO_SKY.visible)syncHeroSkySoon(root);
  else cancelAnimationFrame(HERO_SKY.raf);
 });
 HERO_SKY.observer.observe(hero);
}
function heroSkyState(snap,level,A,sample){
 if(!A||!snap?.loc)return null;
 const at=new Date(snap.mode==='now'?Date.now():snap.at),loc=snap.loc,obs=new A.Observer(loc.lat,loc.lon,loc.elevation||0);
 const pos=body=>{const eq=A.Equator(body,at,obs,true,true),h=A.Horizon(at,obs,eq.ra,eq.dec,'normal');return {alt:h.altitude,az:h.azimuth};};
 // The shared clock has already computed these topocentric positions.
 // Keep the independent path for a missed sample or a standalone view.
 // At night only the decorative stars need the extra horizon conversion.
 const backgroundStars=()=>[[2.2945,59.1498],[10.1268,56.5373],[14.1772,60.7167],[21.454,60.2353],[28.5989,63.6701]].map(([ra,dec])=>A.Horizon(at,obs,ra/15,dec,'normal'));
 if(sample?.at===snap.at&&sample.moon){
  return {...sample,limb:(sample.limb||0)*Math.PI/180,level,stars:sample.sun.alt<-3?backgroundStars():[]};
 }
 let sun,moon,phase,illum;
 try{sun=pos('Sun');moon=pos('Moon');phase=A.MoonPhase(at);illum=A.Illumination('Moon',at).phase_fraction;}catch(_){return null;}
 const r=Math.PI/180,a=sun.alt*r,b=moon.alt*r,d=(sun.az-moon.az)*r;
 const limb=Math.atan2(Math.cos(a)*Math.sin(b)*Math.cos(d)-Math.sin(a)*Math.cos(b),Math.cos(a)*Math.sin(d));
 // Cassiopeia W, J2000 (SIMBAD), decorative resolution.
 const stars=sun.alt<-3?backgroundStars():[];
 return {at:+at,sun,moon,phase,illum,level,limb,stars};
}
function skyColours(alt){
 let i=1;while(i<skyBands.length-1&&alt>skyBands[i][0])i++;
 const a=skyBands[i-1],b=skyBands[i],v=fade(a[0],b[0],alt);
 return [1,2,3].map(n=>'rgb('+a[n].map((p,j)=>Math.round(p+(b[n][j]-p)*v)).join(',')+')');
}
function drawHeroSky(canvas,state,t,size){
 const r=size||window.SRSkyTime?.canvasSize?.(canvas)||canvas.getBoundingClientRect(),dpr=size?.dpr||Math.min(2,window.devicePixelRatio||1),W=Math.max(1,Math.round(r.width)),H=Math.max(1,Math.round(r.height));
 if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);}
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
 const band=Math.min(H,300),horizon=band*0.88,c=skyColours(state.sun.alt);
 const sky=g.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,c[0]);sky.addColorStop(.6,c[1]);sky.addColorStop(1,c[2]);
 g.fillStyle=sky;g.fillRect(0,0,W,horizon);
 g.fillStyle='rgba(10,15,36,1)';
 const dark=1-fade(-14,-3,state.sun.alt);
 if(dark){ // deterministic stars
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let i=0;i<Math.round(W*band/1500);i++){const x=rnd()*W,y=rnd()*horizon*.95,s=rnd()*1.6+.6,tw=t?(.6+.4*Math.sin(t/900+i)):.85;g.globalAlpha=Math.min(1,dark*tw*(.5+.5*x/W));g.fillStyle='#fff';g.beginPath();g.arc(x,y,s/2,0,Math.PI*2);g.fill();}
  g.globalAlpha=dark;g.strokeStyle='#aacfff55';g.lineWidth=.8;g.fillStyle='#e2f3ff';g.beginPath();
  let prev;
  for(const h of state.stars){
   if(h.altitude<=0){prev=null;continue;}
   const x=W*h.azimuth/360,y=horizon*(1-.78*h.altitude/90);
   if(prev==null||Math.abs(x-prev)>W/2)g.moveTo(x,y);else g.lineTo(x,y);
   g.fillRect(x-1,y-1,2,2);prev=x;
  }
  g.stroke();g.globalAlpha=1;
 }
 if(state.level>0){ // aurora only on a NOAA storm forecast; stronger storms reach lower
  const amp=Math.min(1,.35+state.level*.13);
  for(let k=0;k<3;k++){
   const band=g.createLinearGradient(0,0,0,horizon*.75);band.addColorStop(0,'rgba(120,255,190,0)');band.addColorStop(.55,'rgba(110,240,170,'+(.1+.12*dark)*amp+')');band.addColorStop(1,'rgba(160,90,255,0)');
   g.fillStyle=band;g.beginPath();g.moveTo(0,horizon*.2);
   for(let x=0;x<=W;x+=8){const y=horizon*(.28+.12*k)+Math.sin(x/(70+k*25)+(t||0)/2400+k)*14;g.lineTo(x,y);}
   g.lineTo(W,0);g.lineTo(0,0);g.closePath();g.fill();
  }
 }
 // Keep the entire azimuth circle in the eastern-to-western strip, including polar days.
 const place=p=>({x:W*(.54+p.az/360*.42),y:horizon-Math.max(0,p.alt)/90*horizon*.78});
 const sun=place(state.sun),warmth=fade(-14,0,state.sun.alt)*(1-fade(0,18,state.sun.alt));
 if(warmth>0){
  const glow=g.createRadialGradient(sun.x,horizon,0,sun.x,horizon,W*.45);
  glow.addColorStop(0,'rgba(255,211,147,'+.74*warmth+')');glow.addColorStop(.5,'rgba(244,131,108,'+.31*warmth+')');glow.addColorStop(1,'rgba(244,131,108,0)');
  g.fillStyle=glow;g.fillRect(0,0,W,horizon);
 }
 if(state.sun.alt>=0){
  const glow=g.createRadialGradient(sun.x,sun.y,0,sun.x,sun.y,55);
  glow.addColorStop(0,'#fffef1');glow.addColorStop(.14,'#fff1bc');glow.addColorStop(.18,'rgba(255,226,160,.76)');glow.addColorStop(.4,'rgba(255,210,120,.26)');glow.addColorStop(1,'rgba(255,190,110,0)');
  g.fillStyle=glow;g.fillRect(sun.x-55,sun.y-55,110,110);
 }
 const moon=state.moon?.alt>0&&state.illum>0?place(state.moon):null;
 if(moon){const R=11;g.save();g.globalAlpha=(.42+.58*dark)*fade(0,.04,state.illum);g.translate(moon.x,moon.y);g.rotate(state.limb);
  g.fillStyle='rgba(40,48,80,.9)';g.beginPath();g.arc(0,0,R,0,Math.PI*2);g.fill();
  // The lit limb faces the Sun in the local tangent plane.
  const k=1-2*state.illum;
  g.fillStyle='#f3eedb';g.beginPath();g.arc(0,0,R,-Math.PI/2,Math.PI/2,false);g.ellipse(0,0,Math.abs(k)*R,R,0,Math.PI/2,-Math.PI/2,k>0);g.fill();
  const halo=g.createRadialGradient(0,0,R,0,0,R*2.6);halo.addColorStop(0,'rgba(240,236,210,'+(.18*state.illum+.05)+')');halo.addColorStop(1,'rgba(240,236,210,0)');g.fillStyle=halo;g.beginPath();g.arc(0,0,R*2.6,0,Math.PI*2);g.fill();
  g.restore();}
 // ground and readability scrim (text sits on the left)
 // a low hill line, then fade into the card colour below the sky band
 g.fillStyle='#0a0f24';g.beginPath();g.moveTo(0,horizon);for(let x=0;x<=W;x+=12)g.lineTo(x,horizon-4-3*Math.sin(x/37)-2*Math.sin(x/11));g.lineTo(W,band);g.lineTo(0,band);g.closePath();g.fill();
 const ground=g.createLinearGradient(0,horizon,0,Math.min(H,band+60));ground.addColorStop(0,'rgba(10,15,36,1)');ground.addColorStop(1,'rgba(10,15,36,0)');g.fillStyle=ground;g.fillRect(0,horizon,W,Math.min(H,band+60)-horizon);
 const scrim=g.createLinearGradient(0,0,W,0);scrim.addColorStop(0,'rgba(6,10,28,.78)');scrim.addColorStop(.45,'rgba(6,10,28,.5)');scrim.addColorStop(1,'rgba(6,10,28,.08)');g.fillStyle=scrim;g.fillRect(0,0,W,band);
}
function syncHeroSky(root,clock){
 cancelAnimationFrame(HERO_SKY.raf);
 if(!heroActive(root))return;
 const known=HERO_SKY.hero;
 const hero=clock&&known?.parentNode===root?known:root.querySelector(':scope > .nr-o-hero');if(!hero)return;
 watchHero(hero,root);
 if(!HERO_SKY.visible)return;
 let canvas=HERO_SKY.canvas;
 if(!canvas||canvas.parentNode!==hero)canvas=hero.querySelector(':scope > canvas.sr-hero-sky');
 if(!canvas){canvas=document.createElement('canvas');canvas.className='sr-hero-sky';
 // The sky occupies 300 CSS pixels plus a 60px fade. Keep the transparent
 // remainder out of bitmap transfers, even on tall or enlarged cards.
 canvas.style.maxHeight='360px';canvas.style.bottom='auto';
 canvas.setAttribute('aria-hidden','true');hero.append(canvas);hero.dataset.heroSky='';} // appended: p0_layout keeps the title block first (moving it would drop focus)
 HERO_SKY.canvas=canvas;
 if(canvas.srBitmap===undefined){
  canvas.srBitmap=null;
  try{
   if(window.OffscreenCanvas&&OffscreenCanvas.prototype.transferToImageBitmap){
    const surface=new OffscreenCanvas(1,1);
    if(surface.getContext('2d')){
     canvas.srBitmap=canvas.getContext('bitmaprenderer');
     if(canvas.srBitmap)canvas.srSurface=surface;
    }
   }
  }catch{}
 }
 // The controls' snapshot can lag the latest motion-only tick during a layout refresh.
 const snap=clock||motionClock||window.SRSkyTime?.snapshot?.();
 const level=Number(root.querySelector('[data-space-scene=today]')?.dataset.level)||0;
 const stopped=snap?.mode==='selected'&&snap.at===stopAt;
 if(snap?.mode==='selected'&&!stopped&&!painter&&!warmPainter&&scriptURL&&!failed&&!heroMotionReduced()&&window.Worker&&window.OffscreenCanvas){
  try{
   const w=warmPainter=new Worker(scriptURL);
   w.onerror=()=>{if(warmPainter===w){warmPainter=null;w.terminate();failed=true;}};
  }catch{failed=true;}
 }
 stopAt=null;
 const moving=snap?.mode==='playing';
 const sample=moving||stopped?window.SRSkyTime?.preparedSky?.(snap):undefined;
 if((moving||stopped)&&snap.loc&&!heroMotionReduced()&&!failed){
  const {width,height}=window.SRSkyTime.canvasSize?.(canvas)||canvas.getBoundingClientRect();
  const size={width,height,dpr:Math.min(2,window.devicePixelRatio||1)};
  const {at,mode,loc}=snap;
  // A layout refresh can follow a clock tick in the same frame.
  if(moving&&!clock&&lastMotion?.canvas===canvas&&lastMotion.at===at&&lastMotion.level===level&&
     lastMotion.width===width&&lastMotion.height===height&&lastMotion.dpr===size.dpr&&
     lastMotion.lat===loc.lat&&lastMotion.lon===loc.lon&&lastMotion.elevation===loc.elevation)return;
  if(width&&height&&background({epoch,root,canvas,stopped,payload:{snap:{at,mode,loc},sample,level,size,t:performance.now()}})){
   if(moving)lastMotion={canvas,at,level,width,height,dpr:size.dpr,lat:loc.lat,lon:loc.lon,elevation:loc.elevation};
   return;
  }
 }
 // A seek, stop or end must win over every outstanding worker frame.
 stopPainting();
 const state=heroSkyState(snap,level,window.Astronomy,sample);if(!state){canvas.hidden=true;return;}
 if(canvas.hidden)canvas.hidden=false;
 const reduce=heroMotionReduced();
 const animate=!reduce&&(state.sun.alt<-6||state.level>0);
 // During playback the clock also drives twinkling and aurora in the fallback.
 let last=-Infinity;
 const frame=t=>{if(!canvas.isConnected||!heroActive(root))return;if(!animate||t-last>=66){last=t;
   if(canvas.srBitmap){
    const rect=window.SRSkyTime?.canvasSize?.(canvas)||canvas.getBoundingClientRect();
    const surface=canvas.srSurface;
    drawHeroSky(surface,state,animate?t:0,{width:rect.width,height:rect.height,dpr:Math.min(2,devicePixelRatio||1)});
    if(canvas.width!==surface.width)canvas.width=surface.width;
    if(canvas.height!==surface.height)canvas.height=surface.height;
    canvas.srBitmap.transferFromImageBitmap(surface.transferToImageBitmap());
   }else drawHeroSky(canvas,state,animate?t:0);}if(animate&&!moving)HERO_SKY.raf=requestAnimationFrame(frame);};
 frame(animate?performance.now():0);
}
// FP573: Today keeps the day card, Sun, space weather, day line, week and signals open. NOAA warnings, the planet
// card and the compare tools repeat other routes, so they fold behind «Ще про день» (kept in the DOM and in order;
// folded = zero height and inert, so links, tests and screen readers do not reach hidden controls).
const MORE_SEL=[':scope > .nr-o-weather-brief',':scope > [data-sky-now]',':scope > .nr-o-journey'];
const MORE_COPY={uk:['Ще про день','попередження NOAA, небо дня, порівняння','Згорнути'],en:['More about the day','NOAA warnings, sky of the day, compare','Collapse'],es:['Más sobre el día','avisos de NOAA, cielo del día, comparar','Contraer'],fr:['Plus sur la journée','alertes NOAA, ciel du jour, comparer','Réduire']};
function moreOpen(){try{return localStorage.getItem('srTodayMore')==='1';}catch(_){return false;}}
function syncMore(root){
 const items=MORE_SEL.map(s=>root.querySelector(s)).filter(Boolean);
 let button=root.querySelector(':scope > [data-today-more]');
 if(!items.length){button?.remove();return;}
 if(!button){button=document.createElement('button');button.type='button';button.dataset.todayMore='';button.className='sr-today-more';
  button.addEventListener('click',()=>{const open=button.getAttribute('aria-expanded')!=='true';try{localStorage.setItem('srTodayMore',open?'1':'0');}catch(_){}syncMore(root);if(open)items[0]?.focus?.({preventScroll:true});});
  items[0].before(button);}
 const open=moreOpen(),c=MORE_COPY[window.NRLocale?.language]||MORE_COPY.uk;
 button.setAttribute('aria-expanded',String(open));
 const label=open?c[2]:c[0];
 if(button.dataset.label!==label+c[1]){button.dataset.label=label+c[1];button.replaceChildren(Object.assign(document.createElement('b'),{textContent:label}),Object.assign(document.createElement('small'),{textContent:open?'':c[1]}));}
 for(const el of items){el.classList.toggle('sr-folded',!open);if(open)el.removeAttribute('inert');else el.setAttribute('inert','');}
}
// FP573: the score ring sweeps in once per page load (CSS, number unchanged); later re-renders stay still.
let scoreIntro=false;
function syncScoreIntro(root){
 if(scoreIntro||!root.querySelector(':scope > .nr-o-hero .nr-o-score[data-ring=value]'))return;
 scoreIntro=true;root.classList.add('sr-score-intro');setTimeout(()=>root.classList.remove('sr-score-intro'),1800);
}
function arrange(root){
 syncAlert(root);
 syncScoreIntro(root);
 syncMore(root);
 syncHeroSkySoon(root);
 const els=ORDER.map(s=>root.querySelector(s)).filter(Boolean);if(els.length<2)return false;
 let moved=false,prev=els[0];
 for(const el of els.slice(1)){
  if(prev.nextElementSibling!==el){
   // Keep the focused hourly panel connected while late sections arrive.
   if(el.parentNode===root&&prev.parentNode===root&&typeof root.moveBefore==='function'){
    root.moveBefore(el,prev.nextSibling);
   }else{
    const focused=el.contains(document.activeElement)?document.activeElement:null;
    prev.after(el);
    if(focused&&document.activeElement!==focused)focused.focus({preventScroll:true});
   }
   moved=true;
  }
  prev=el;
 }
 return moved;
}
let observed=null,observer,routeObserver,alertObserver,clockEvents;
function watch(){
 const root=document.querySelector('#nrRoute-today [data-overview="today"]');if(!root){setTimeout(watch,250);return}
 if(observed===root){arrange(root);return}
 observer?.disconnect();routeObserver?.disconnect();alertObserver?.disconnect();clockEvents?.abort();clockEvents=new AbortController();
 observed=root;root.dataset.appToday='';
 arrange(root);
 observer=new MutationObserver(()=>arrange(root));observer.observe(root,{childList:true});
 clearInterval(HERO_SKY.timer);HERO_SKY.timer=setInterval(()=>syncHeroSkySoon(root),60000);
 const refresh=event=>{
  // Route changes already release the painter. Ignore ticks from the other screen.
  const clock=event?.type==='sr:sky-time'||event?.type==='sr:sky-motion-sample';
  if(clock&&!heroActive(root)){motionClock=null;return;}
  if(clock)motionClock=event.detail?.mode==='playing'?event.detail:null;
  // Worker messages can arrive before the next rAF. Invalidate synchronously.
  if(event?.detail?.resuming){
   // Already painted for this exact selected instant. Discard queued older bitmaps.
   stopPainting();cancelAnimationFrame(HERO_SKY.raf);return;
  }
  stopAt=event?.detail?.playbackStop?event.detail.at:null;
  if(!clock||event.detail?.mode!=='playing')stopPainting();
  // Send the selected instant before the browser paints the stop controls.
  // The worker and the canvas size cache are already warm during playback.
  if((stopAt!==null||event?.detail?.mode==='playing')&&HERO_SKY.visible&&heroActive(root)){
   cancelAnimationFrame(heroSkyPending);heroSkyPending=0;
   if(failed||(!painter&&!warmPainter)){
    cancelAnimationFrame(HERO_SKY.raf);
    syncHeroSkySoon(root,event.detail);return;
   }
   try{syncHeroSky(root,event.detail);return;}catch(_){stopAt=event.detail.playbackStop?event.detail.at:null;}
  }
  syncHeroSkySoon(root);
 };
 routeObserver=new MutationObserver(refresh);
 routeObserver.observe(root.closest('.nr-route'),{attributes:true,attributeFilter:['class']});
 for(const ev of ['sr:sky-time','sr:sky-motion-sample','resize','hashchange'])window.addEventListener(ev,refresh,{signal:clockEvents.signal});
 document.addEventListener('visibilitychange',refresh,{signal:clockEvents.signal});
 // The space card updates its tone in place or by replacement; the hero may re-render its children.
 alertObserver=new MutationObserver(records=>{
  if(records.some(({target})=>target!==root&&target.closest?.('.nr-o-hero,[data-space-scene=today]')))syncAlert(root);
 });alertObserver.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['data-tone','data-level']});
}
window.NRAppToday={arrange:()=>{const r=document.querySelector('#nrRoute-today [data-overview="today"]');return r?arrange(r):false},order:ORDER};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
window.addEventListener('sr:consumer-load',watch);
})();
