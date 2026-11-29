// Load/execute the live-sky renderer only when the Sky route is opened.
// The service worker may precache these small scripts; GPU resources are created only in Sky.
(function(){
'use strict';
const liveScript='sky_live_v1.js?v=fp569r-cosmos';
let loading=false,prepared=false;
function prepare(){
 if(prepared||loading||window.NRSkyLive||navigator.connection?.saveData)return;
 const hint=document.createElement('link');
 hint.rel='preload';hint.as='script';hint.href=liveScript;hint.fetchPriority='low';
 prepared=true;document.head.append(hint);
}
window.addEventListener('sr:prepare-live-sky',prepare);
function load(){
 if(document.hidden||location.hash.split('?')[0]!=='#panch'||loading||window.NRSkyLive)return;
 loading=true;const s=document.createElement('script');s.src=liveScript;s.defer=true;
 s.onerror=()=>{loading=false;s.remove();};document.head.append(s);
 const gl=document.createElement('script');gl.src='moon_gl_v1.js?v=fp569n-integrated';gl.defer=true;gl.onload=()=>window.NRSkyLive?.render();document.head.append(gl);
}
window.addEventListener('hashchange',load);window.addEventListener('sr:sky-time',load);document.addEventListener('visibilitychange',load);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load);else load();
})();
