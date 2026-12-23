(()=>{'use strict';
const key='nr_design_motion_v1',reduce=matchMedia('(prefers-reduced-motion:reduce)');let off=false;try{off=localStorage.getItem(key)==='off'}catch{}
const labels={uk:['Вимкнути рух','Увімкнути рух','Рух вимкнено в системі','Вибір не збережено; діє до закриття сторінки.'],en:['Pause motion','Enable motion','Motion disabled by system','Preference not saved; applies until this page closes.'],es:['Pausar animación','Activar animación','Animación desactivada por el sistema','Preferencia no guardada; se aplica hasta cerrar esta página.'],fr:['Arrêter les animations','Activer les animations','Animations désactivées par le système','Préférence non enregistrée ; valable jusqu’à la fermeture de cette page.']};
let saveFailed=false;
function sync(){document.documentElement.classList.toggle('nr-design-motion-off',off||reduce.matches);const t=labels[window.NRLocale?.language||'uk'];document.querySelectorAll('[data-design-motion]').forEach(b=>{const text=reduce.matches?t[2]:t[off?1:0];if(b.textContent!==text)b.textContent=text;b.disabled=reduce.matches;b.removeAttribute('aria-pressed')});document.querySelectorAll('[data-design-motion-status]').forEach(e=>{const text=saveFailed?t[3]:'';if(e.textContent!==text)e.textContent=text})}
function mount(){
document.querySelectorAll('.nr-o-weather-top,.nr-o-panch-preview').forEach(e=>{if(e.querySelector('.nr-design-decoration'))return;const art=document.createElement('div');art.className='nr-design-decoration '+(e.matches('.nr-o-weather-top')?'nr-design-field':'nr-design-wheel');art.setAttribute('aria-hidden','true');e.prepend(art)});
const host=document.querySelector('#nrRoute-more');if(host&&!host.querySelector('[data-design-motion]')){const box=document.createElement('div');box.className='nr-design-settings';box.setAttribute('translate','no');const button=document.createElement('button');button.type='button';button.className='nr-btn secondary';button.dataset.designMotion='';button.onclick=()=>{off=!off;try{localStorage.setItem(key,off?'off':'on');saveFailed=false}catch{saveFailed=true}sync()};const status=document.createElement('p');status.dataset.designMotionStatus='';status.setAttribute('role','status');box.append(button,status);/* Claude 13.11: not the first thing on «Ще»; sits with the other motion settings. */const ms=host.querySelector('[data-motion-settings]');if(ms)ms.after(box);else host.append(box)}sync()}
const nav=document.getElementById('mobileNav');if(nav){
 const measure=()=>document.documentElement.style.setProperty('--nr-nav-height',nav.getBoundingClientRect().height+'px');
 new ResizeObserver(measure).observe(nav);measure();
 function reveal(r,n,viewportBottom,header,headerRect){
  const bottom=n.height>0&&n.top>0?n.top:viewportBottom;
  if(r.bottom>bottom-16)window.scrollBy({top:r.bottom-bottom+24,behavior:'instant'});
  else{
   const top=headerRect&&r.top<headerRect.bottom+8&&['sticky','fixed'].includes(getComputedStyle(header).position)?Math.max(0,headerRect.bottom):0;
   if(r.top<top+8)window.scrollBy({top:r.top-top-16,behavior:'instant'});
  }
 }
 // The final clock tick changes both the controls and the surrounding panels.
 // Observe their layout together after rendering, without reading scrollY or
 // measuring dirty geometry in the focus event or the following animation frame.
 let transferring=null,transferSource=null;
 window.srFocusClockNoScroll=(button,source=null)=>{
  transferring=button;transferSource=source;
  try{button.focus({preventScroll:true});}finally{transferring=null;transferSource=null;}
 };
 function ownsFocus(el){
  const doc=el.ownerDocument;
  return doc.activeElement===el&&(doc===document||document.activeElement===doc.defaultView?.frameElement);
 }
 function watchClock(button,source){
  const frame=button.ownerDocument===document?null:button.ownerDocument.defaultView?.frameElement;
  const header=document.querySelector('body>header');
  let observer,timer,cancelled=false;
  function cancel(){
   cancelled=true;observer?.disconnect();clearTimeout(timer);
   window.removeEventListener('scroll',cancel);
   button.removeEventListener('blur',cancel);
  }
  function sample(){
   observer=new IntersectionObserver(entries=>{
    observer.disconnect();
    if(cancelled||!ownsFocus(button)||!button.isConnected)return cancel();
    // An automatic Play → Now handoff from an entirely offscreen Play keeps the view.
    const offset=frame?entries.find(e=>e.target===frame)?.boundingClientRect.top:0;
    if(offset==null)return cancel();
    const relative=r=>r&&({top:r.top+offset,bottom:r.bottom+offset,height:r.height,width:r.width});
    const from=source&&entries.find(entry=>entry.target===source),b=relative(from?.boundingClientRect),v=from?.rootBounds;
    if(b&&v&&b.width>0&&b.height>0&&(b.bottom<=v.top||b.top>=v.bottom))return cancel();
    const rect=node=>entries.find(entry=>entry.target===node)?.boundingClientRect;
    const r=relative(rect(button)),n=rect(nav);
    if(r?.height&&n)reveal(r,n,entries[0].rootBounds?.bottom??window.innerHeight,header,rect(header));
    if(!timer)timer=setTimeout(sample,200);
    else cancel();
   });
   if(frame)observer.observe(frame);observer.observe(button);observer.observe(nav);if(source?.isConnected)observer.observe(source);
   if(header)observer.observe(header);
  }
  window.addEventListener('scroll',cancel,{passive:true});
  button.addEventListener('blur',cancel);
  sample();
 }
 document.addEventListener('focusin',onFocus);
 window.addEventListener('sr:scene-document',e=>e.detail.addEventListener('focusin',onFocus));
 function onFocus(e){
  const target=e.target;
  if(nav.contains(target))return;
  if(target===transferring&&window.IntersectionObserver)return watchClock(target,transferSource);
  const y0=window.scrollY;
  const ensure=()=>{
   if(!ownsFocus(target)||!target.isConnected||Math.abs(window.scrollY-y0)>2)return;
   const h=document.querySelector('body>header');
   const offset=target.ownerDocument===document?0:target.ownerDocument.defaultView.frameElement.getBoundingClientRect().top;
   const r=target.getBoundingClientRect();
   reveal({top:r.top+offset,bottom:r.bottom+offset},nav.getBoundingClientRect(),window.innerHeight,h,h?.getBoundingClientRect());
  };
  requestAnimationFrame(ensure);setTimeout(ensure,200);
 }
}
let queued=false;const observer=new MutationObserver(records=>{if(!records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('.nr-o-weather-top,.nr-o-panch-preview,#nrRoute-more,[data-motion-settings]')||n.querySelector('.nr-o-weather-top,.nr-o-panch-preview,#nrRoute-more,[data-motion-settings]')||r.target.matches?.('.nr-o-weather-top,.nr-o-panch-preview,#nrRoute-more')&&!n.matches('.nr-design-decoration,.nr-design-settings')))))return;if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;mount()})}});observer.observe(document.body,{childList:true,subtree:true});mount();reduce.addEventListener('change',sync);window.addEventListener('nr:locale',sync);document.addEventListener('visibilitychange',()=>document.documentElement.classList.toggle('nr-design-background',document.hidden));window.addEventListener('pagehide',()=>observer.disconnect());window.addEventListener('pageshow',()=>{observer.observe(document.body,{childList:true,subtree:true});mount();document.documentElement.classList.toggle('nr-design-background',document.hidden)});
})();
