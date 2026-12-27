/* SkyRhythm design-v4 · «Сьогодні»: бал → трактування → Сонце → космічна погода → лінія дня → тиждень → три складові → небо зараз → дії → персональні інструменти → деталі. Лише порядок і оформлення; дані й бал не змінюються.
   Інші модулі переставляють свої блоки під час рендеру, тому порядок відновлюється після кожної зміни
   складу секції (до відмальовування, без мерехтіння). */
(()=>{'use strict';
const ORDER=[':scope > .nr-o-hero',':scope > .sr-expert-caution',':scope > [data-space-scene=today][data-tone=storm]:is([data-level="3"],[data-level="4"],[data-level="5"])',':scope > .sr-time-sun',':scope > [data-space-scene=today]:not([data-tone=storm]:is([data-level="3"],[data-level="4"],[data-level="5"]))',':scope > .sr-dayline',':scope > [data-week-strip]',':scope > [data-p0-signals]',':scope > [data-today-more]',':scope > .nr-o-weather-brief','[data-sky-now]',':scope > .nr-o-journey',':scope > [data-day-you]',':scope > [data-p0-details]'];
// FP573: G3–G5 keep the full space-weather card above the Sun clock (NOAA scale: satellite navigation and HF radio
// problems start at G3). Watch and G1–G2 get one line inside the day card; the full card follows the Sun clock.
const ALERT_MORE={uk:'Детально ↓',en:'Details ↓',es:'Detalles ↓',fr:'Détails ↓'};
let heroSkyPending=0,heroClock,heroRoot;
function heroActive(root){return !document.hidden&&root.isConnected&&!!root.closest('#nrRoute-today.active');}
function syncHeroSkySoon(root,clock){
 if(!heroActive(root)){
  if(root===heroRoot){heroClock=null;cancelAnimationFrame(HERO_SKY.raf);HERO_SKY.raf=0;}
  return;
 }
 if(root!==heroRoot)heroClock=null;
 heroRoot=root;
 if(clock)heroClock=clock;
 if(heroSkyPending)return;
 heroSkyPending=requestAnimationFrame(()=>{
  heroSkyPending=0;
  const snap=heroClock;heroClock=null;
  if(heroActive(heroRoot))try{syncHeroSky(heroRoot,snap);}catch(_){}
 });
}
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
const heroReduce=matchMedia('(prefers-reduced-motion: reduce)');
const HERO_SKY={raf:0,timer:0,canvas:null,visible:true,watcher:null,events:null};
function observeHero(canvas,root){
 if(HERO_SKY.canvas===canvas)return;
 HERO_SKY.watcher?.disconnect();HERO_SKY.canvas=canvas;HERO_SKY.visible=true;
 HERO_SKY.resize?.disconnect();HERO_SKY.size=null;HERO_SKY.state=null;
 // The canvas is absolutely sized in CSS. Paint its first frame at the
 // observed size, without forcing layout after insertion or changing CSS.
 if(window.ResizeObserver){
  HERO_SKY.resize=new ResizeObserver(entries=>{
   const {target,contentRect:r}=entries.at(-1);
   if(target!==HERO_SKY.canvas||!r.width||!r.height)return;
   const first=!HERO_SKY.size;
   HERO_SKY.size=r;
   if(HERO_SKY.visible&&HERO_SKY.state&&!target.hidden&&heroActive(root)&&(first||!heroSkyPending))
    drawHeroSky(target,HERO_SKY.state,HERO_SKY.time);
  });
  HERO_SKY.resize.observe(canvas);
 }
 if(!window.IntersectionObserver)return;
 HERO_SKY.watcher=new IntersectionObserver(entries=>{
  const entry=entries.at(-1);
  if(entry.target!==HERO_SKY.canvas||HERO_SKY.visible===entry.isIntersecting)return;
  HERO_SKY.visible=entry.isIntersecting;
  if(!HERO_SKY.visible){cancelAnimationFrame(HERO_SKY.raf);HERO_SKY.raf=0;}
  else syncHeroSkySoon(root);
 });
 HERO_SKY.watcher.observe(canvas);
}
function heroSkyState(snap){
 const A=window.Astronomy;if(!A||!snap?.loc)return null;
 const at=snap.at;
 let sample;
 try{sample=window.SRSkyTime.skySample(snap);}catch(_){return null;}
 const {sun,moon}=sample;if(!moon)return null;
 let {phase,illum}=sample;
 // The detailed clock only computes phase above the horizon. The hero also
 // shows the Moon up to four degrees below it during rise and set.
 if(moon.alt>=-4&&moon.az>=60&&moon.az<=300&&(!Number.isFinite(phase)||!Number.isFinite(illum))){
  try{const when=new Date(at);phase=A.MoonPhase(when);illum=A.Illumination('Moon',when).phase_fraction;}catch(_){return null;}
 }
 const scene=document.querySelector('#nrRoute-today [data-space-scene=today]');
 const level=Number(scene?.dataset.level)||0;
 return {at:+at,sun,moon,phase,illum,level};
}
function skyColours(alt){
 // night < -12°, twilight to 0°, day above; muted so text stays readable.
 if(alt<-12)return ['#050a1c','#0d1638','#1a2552'];
 if(alt<-6)return ['#0a1030','#22285c','#4a3f7a'];
 if(alt<0)return ['#141a46','#4b3f80','#c27a6a'];
 if(alt<8)return ['#1f3a78','#5a6fae','#e3a77a'];
 return ['#173a7a','#3d6fb3','#86b3df'];
}
// Only the fixed sky geometry is reusable. Solar and lunar positions,
// twilight, storm strength and twinkle are sampled anew on every paint.
let geometry;
function heroGeometry(W,band,horizon){
 if(geometry?.W===W&&geometry.band===band)return geometry;
 const hills=[],stars=[];
 for(let x=0;x<=W;x+=12)hills.push(horizon-4-3*Math.sin(x/37)-2*Math.sin(x/11));
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<Math.round(W*band/1500);i++){
  const x=rnd()*W;
  stars.push({x,y:rnd()*horizon*.95,r:(rnd()*1.6+.6)/2,alpha:.5+.5*x/W});
 }
 return geometry={W,band,hills,stars};
}
function drawHeroSky(canvas,state,t){
 HERO_SKY.time=t;
 if(HERO_SKY.resize&&!HERO_SKY.size)return;
 const r=HERO_SKY.size||window.SRSkyTime?.canvasSize?.(canvas)||canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),W=Math.max(1,Math.round(r.width)),H=Math.max(1,Math.round(r.height));
 const w=Math.floor(W*dpr),h=Math.floor(H*dpr);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
 const band=Math.min(H,300),horizon=band*0.88,c=skyColours(state.sun.alt);
 const {stars,hills}=heroGeometry(W,band,horizon);
 const sky=g.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,c[0]);sky.addColorStop(.6,c[1]);sky.addColorStop(1,c[2]);
 g.fillStyle=sky;g.fillRect(0,0,W,horizon);
 g.fillStyle='rgba(10,15,36,1)';
 const dark=state.sun.alt<-6;
 if(dark){ // deterministic stars
  g.fillStyle='#fff';
  for(let i=0;i<stars.length;i++){const {x,y,r,alpha}=stars[i],tw=t?(.6+.4*Math.sin(t/900+i)):.85;g.globalAlpha=Math.min(1,(state.sun.alt<-12?1:.6)*tw*alpha);g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
  g.globalAlpha=1;
 }
 if(state.level>0){ // aurora only on a NOAA storm forecast; stronger storms reach lower
  const amp=Math.min(1,.35+state.level*.13);
  for(let k=0;k<3;k++){
   const band=g.createLinearGradient(0,0,0,horizon*.75);band.addColorStop(0,'rgba(120,255,190,0)');band.addColorStop(.55,'rgba(110,240,170,'+(dark?.22:.1)*amp+')');band.addColorStop(1,'rgba(160,90,255,0)');
   g.fillStyle=band;g.beginPath();g.moveTo(0,horizon*.2);
   for(let x=0;x<=W;x+=8){const y=horizon*(.28+.12*k)+Math.sin(x/(70+k*25)+(t||0)/2400+k)*14;g.lineTo(x,y);}
   g.lineTo(W,0);g.lineTo(0,0);g.closePath();g.fill();
  }
 }
 const place=p=>{if(p.az<60||p.az>300||p.alt<-4)return null;return {x:W*.6+(p.az-60)/240*W*.36,y:horizon-Math.min(60,Math.max(-4,p.alt))/60*horizon*.42};};
 const sun=place(state.sun);
 if(sun){const glow=g.createRadialGradient(sun.x,sun.y,0,sun.x,sun.y,46);glow.addColorStop(0,'rgba(255,236,170,.95)');glow.addColorStop(.25,'rgba(255,210,120,.55)');glow.addColorStop(1,'rgba(255,190,110,0)');g.fillStyle=glow;g.beginPath();g.arc(sun.x,sun.y,46,0,Math.PI*2);g.fill();g.fillStyle='#fff4cf';g.beginPath();g.arc(sun.x,sun.y,8,0,Math.PI*2);g.fill();}
 const moon=place(state.moon);
 if(moon){const R=11;g.save();g.translate(moon.x,moon.y);
  g.fillStyle='rgba(40,48,80,.9)';g.beginPath();g.arc(0,0,R,0,Math.PI*2);g.fill();
  // lit part: phase 0 new, 180 full; waxing lit on the right (northern hemisphere view)
  const waxing=state.phase<180,f=state.illum,k=Math.cos(Math.PI*f);
  g.fillStyle='#f3eedb';g.beginPath();g.arc(0,0,R,-Math.PI/2,Math.PI/2,!waxing);g.ellipse(0,0,Math.abs(k)*R,R,0,Math.PI/2,-Math.PI/2,(k>0)===waxing);g.fill();
  const halo=g.createRadialGradient(0,0,R,0,0,R*2.6);halo.addColorStop(0,'rgba(240,236,210,'+(.18*f+.05)+')');halo.addColorStop(1,'rgba(240,236,210,0)');g.fillStyle=halo;g.beginPath();g.arc(0,0,R*2.6,0,Math.PI*2);g.fill();
  g.restore();}
 // ground and readability scrim (text sits on the left)
 // a low hill line, then fade into the card colour below the sky band
 g.fillStyle='#0a0f24';g.beginPath();g.moveTo(0,horizon);for(let i=0;i<hills.length;i++)g.lineTo(i*12,hills[i]);g.lineTo(W,band);g.lineTo(0,band);g.closePath();g.fill();
 const ground=g.createLinearGradient(0,horizon,0,Math.min(H,band+60));ground.addColorStop(0,'rgba(10,15,36,1)');ground.addColorStop(1,'rgba(10,15,36,0)');g.fillStyle=ground;g.fillRect(0,horizon,W,Math.min(H,band+60)-horizon);
 const scrim=g.createLinearGradient(0,0,W,0);scrim.addColorStop(0,'rgba(6,10,28,.78)');scrim.addColorStop(.45,'rgba(6,10,28,.5)');scrim.addColorStop(1,'rgba(6,10,28,.08)');g.fillStyle=scrim;g.fillRect(0,0,W,band);
}
function syncHeroSky(root,clock){
 const hero=root.querySelector(':scope > .nr-o-hero');if(!hero)return;
 let canvas=hero.querySelector(':scope > canvas.sr-hero-sky');
 if(!canvas){canvas=document.createElement('canvas');canvas.className='sr-hero-sky';canvas.setAttribute('aria-hidden','true');hero.append(canvas);hero.dataset.heroSky='';} // appended: p0_layout keeps the title block first (moving it would drop focus)
 observeHero(canvas,root);
 if(!HERO_SKY.visible&&!canvas.hidden)return;
 const snap=clock||window.SRSkyTime?.snapshot?.();
 const state=heroSkyState(snap);if(!state){canvas.hidden=true;cancelAnimationFrame(HERO_SKY.raf);HERO_SKY.raf=0;return;}
 if(canvas.hidden)canvas.hidden=false;
 const reduce=heroReduce.matches||document.documentElement.dataset.motion==='off'||document.documentElement.classList.contains('nr-design-motion-off');
 HERO_SKY.state=state;
 // During playback the shared clock supplies the samples and drives the sky.
 HERO_SKY.animate=snap.mode!=='playing'&&!reduce&&(state.sun.alt<-6||state.level>0);
 if(!HERO_SKY.animate&&HERO_SKY.raf){cancelAnimationFrame(HERO_SKY.raf);HERO_SKY.raf=0;}
 drawHeroSky(canvas,state,!reduce&&(state.sun.alt<-6||state.level>0)?performance.now():0);
 HERO_SKY.last=performance.now();
 if(HERO_SKY.animate&&!HERO_SKY.raf)HERO_SKY.raf=requestAnimationFrame(advanceHero);
}
function advanceHero(t){
 HERO_SKY.raf=0;
 const {canvas,state,animate,visible,last}=HERO_SKY;
 if(!animate||!visible||!canvas?.isConnected||!heroActive(heroRoot))return;
 if(!heroSkyPending&&t-last>=66){HERO_SKY.last=t;drawHeroSky(canvas,state,t);}
 HERO_SKY.raf=requestAnimationFrame(advanceHero);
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
 for(const el of els.slice(1)){if(prev.nextElementSibling!==el){const focused=el.contains(document.activeElement)?document.activeElement:null;prev.after(el);focused?.focus?.({preventScroll:true});moved=true}prev=el}
 return moved;
}
let observed=null,observer;
function watch(){
 const root=document.querySelector('#nrRoute-today [data-overview="today"]');if(!root){setTimeout(watch,250);return}
 if(observed===root){arrange(root);return}observer?.disconnect();observed=root;root.dataset.appToday='';
 arrange(root);
 observer=new MutationObserver(()=>arrange(root));observer.observe(root,{childList:true});
 clearInterval(HERO_SKY.timer);HERO_SKY.timer=setInterval(()=>syncHeroSkySoon(root),60000);
 HERO_SKY.events?.abort();
 HERO_SKY.events=new AbortController();
 const options={signal:HERO_SKY.events.signal};
 for(const ev of ['sr:sky-time','sr:sky-motion-sample'])window.addEventListener(ev,e=>syncHeroSkySoon(root,e.detail),options);
 for(const ev of ['resize','hashchange'])window.addEventListener(ev,()=>syncHeroSkySoon(root),options);
 document.addEventListener('visibilitychange',()=>syncHeroSkySoon(root),options);
 // The space card updates its tone in place or by replacement; the hero may re-render its children.
 new MutationObserver(records=>{
  for(const r of records){
   if(r.target===root||r.target.closest('.nr-o-hero,[data-space-scene=today]')){
    syncAlert(root);break;
   }
  }
 }).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['data-tone','data-level']});
}
window.NRAppToday={arrange:()=>{const r=document.querySelector('#nrRoute-today [data-overview="today"]');return r?arrange(r):false},order:ORDER};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
window.addEventListener('sr:consumer-load',watch);
})();
