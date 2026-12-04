(function(){
'use strict';
const key='gidx_onboard_done_v2';let dismissed=false;
function show(force=false){
 const host=document.querySelector('[data-overview="today"]');if(!host)return false;
 let seen=false;try{seen=localStorage.getItem(key)==='1'}catch(e){window.NRDiagnostics?.record('onboard.storage','recoverable')}
 if(!force&&(seen||dismissed))return true;
 if(document.getElementById('nrWelcome'))return true;
 const card=document.createElement('section');card.id='nrWelcome';card.setAttribute('aria-labelledby','nrWelcomeTitle');card.className='nr-welcome';
 card.innerHTML='<h2 id="nrWelcomeTitle">Як читати SkyRhythm</h2><p>Оцінка −3…+3 поєднує Kp NOAA та складові традиційного календаря. Її точність щодо подій не підтверджена.</p><p>Перевіряйте дату й стан джерел. Доба моделі та час плану — за Києвом. «Чому така оцінка» показує внески; «План і щоденник» зберігає ваш власний план і підсумок.</p><button type="button">Зрозуміло</button>';
 card.querySelector('button').onclick=()=>{dismissed=true;try{localStorage.setItem(key,'1')}catch(e){window.NRDiagnostics?.record('onboard.storage','recoverable')}card.remove()};
 host.querySelector('.nr-o-reasons').after(card);return true;
}
window.onboardFinish=()=>document.querySelector('#nrWelcome button')?.click();window.onboardNext=()=>show(true);window.obSelectProfile=()=>{};
function mount(){const force=new URLSearchParams(location.search).get('onboard')==='1';if(show(force))return;const observer=new MutationObserver(()=>{if(show(force))observer.disconnect()});observer.observe(document.body,{childList:true,subtree:true});setTimeout(()=>observer.disconnect(),15000)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();

(function () {
  'use strict';
  const bar = document.getElementById('pwaInstallBar');
  if (!bar) return;

  const dismissalKey = 'sr.install.dismissed';
  const reminderDelay = 30 * 24 * 60 * 60 * 1000;
  const labels = {
    uk: ['Встановити SkyRhythm як застосунок', 'Встановити', 'Закрити пропозицію встановлення'],
    en: ['Install SkyRhythm as an app', 'Install', 'Dismiss installation offer'],
    es: ['Instalar SkyRhythm como aplicación', 'Instalar', 'Cerrar la oferta de instalación'],
    fr: ['Installer SkyRhythm comme application', 'Installer', 'Fermer la proposition d’installation']
  };
  let dismissedAt = 0;
  try { dismissedAt = Number(localStorage.getItem(dismissalKey)) || 0; } catch {}
  const nav = document.getElementById('mobileNav');
  function position() {
    // The navigation can wrap when system text is enlarged. Its border box
    // already includes the safe-area inset when visible.
    bar.style.bottom = nav?.offsetHeight ? nav.offsetHeight + 'px' : 'env(safe-area-inset-bottom, 0px)';
  }
  const observer = nav && new ResizeObserver(position);
  function translate() {
    const [title, action, close] = labels[window.NRLocale?.language] || labels.uk;
    bar.querySelector('[data-install-title]').textContent = title;
    bar.querySelector('[data-install-action]').textContent = action;
    bar.querySelector('[data-install-close]').setAttribute('aria-label', close);
  }
  function show() {
    if (Date.now() - dismissedAt < reminderDelay || matchMedia('(display-mode: standalone)').matches) return;
    translate();
    position();
    observer?.observe(nav);
    bar.style.display = 'flex';
  }
  function dismiss() {
    bar.style.display = 'none';
    observer?.disconnect();
    dismissedAt = Date.now();
    try { localStorage.setItem(dismissalKey, String(dismissedAt)); } catch {}
  }
  window.SRInstallBanner = { show, dismiss };
  window.addEventListener('nr:locale', translate);
  document.addEventListener('DOMContentLoaded', translate, {once: true});
  // Chromium may offer installation while the document is still being parsed.
  if (typeof _deferredInstall !== 'undefined' && _deferredInstall) show();
})();
