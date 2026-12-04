// Load/execute the live-sky renderer only when the Sky route is opened.
// The service worker may precache these small scripts; GPU resources are created only in Sky.
(function(){
'use strict';
const liveScript='sky_live_v1.js?v=fp581-dome';
let loading=false,moonQueued=false,domeQueued=false;
function script(src,priority,onload,onerror){
 const s=document.createElement('script');
 s.src=src;s.async=true;s.fetchPriority=priority;s.onload=onload;s.onerror=()=>{s.remove();onerror?.();};
 document.head.append(s);
}
function requestSky(priority){
 if(loading||window.NRSkyLive)return;
 loading=true;script(liveScript,priority,null,()=>{loading=false;});
}
function prepare(){
 if(!navigator.connection?.saveData)requestSky('low');
}
function load(){
 if(document.hidden||location.hash.split('?')[0]!=='#panch')return;
 requestSky('high');
 if(!domeQueued){
  domeQueued=true;
  script('sky_dome_v1.js?v=fp581-dome','low',()=>window.NRSkyLive?.render(),()=>{domeQueued=false;});
 }
 if(moonQueued||window.NRMoonGL||navigator.connection?.saveData)return;
 moonQueued=true;
 // Render the astronomical chart and SVG moon before starting the optional GPU enhancement.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(document.hidden||location.hash.split('?')[0]!=='#panch'){moonQueued=false;return;}
  script('moon_gl_v1.js?v=fp569n-integrated','low',()=>window.NRSkyLive?.render(),()=>{moonQueued=false;});
 }));
}
window.addEventListener('sr:prepare-live-sky',prepare);
window.addEventListener('hashchange',load);window.addEventListener('sr:sky-time',load);document.addEventListener('visibilitychange',load);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load);else load();
})();
