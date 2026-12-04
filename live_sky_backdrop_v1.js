'use strict';
// FP581: «Живе небо» — the app background follows the real sky of the chosen place.
// The colour comes from the Sun's altitude at the displayed moment (now, or the moment chosen in Sky):
// day, golden hour, civil, nautical and astronomical twilight, night. Stars fade in only when it is dark.
// No photo is downloaded, so this backdrop also suits data-saving mode.
(function(root){
 const STOPS=[ // [sun altitude°, top, middle, bottom, glow rgba]
  [-90,[5,10,24],[10,22,48],[5,10,24],[0,0,0,0]],
  [-18,[7,14,32],[11,24,52],[5,10,24],[0,0,0,0]],
  [-12,[12,26,58],[16,30,66],[6,12,28],[70,90,150,.10]],
  [-6,[26,44,92],[70,52,96],[12,16,38],[255,138,92,.22]],
  [0,[38,66,124],[118,78,104],[22,22,48],[255,160,96,.32]],
  [8,[34,84,150],[64,92,140],[18,34,70],[255,196,120,.24]],
  [25,[30,92,168],[23,64,120],[13,36,72],[255,236,190,.14]],
  [90,[28,96,176],[22,66,124],[13,36,72],[255,246,220,.12]]
 ];
 const mix=(a,b,k)=>a.map((v,i)=>i===3?+(v+(b[i]-v)*k).toFixed(3):Math.round(v+(b[i]-v)*k));
 const css=c=>c.length===4?`rgba(${c[0]},${c[1]},${c[2]},${c[3]})`:`rgb(${c[0]},${c[1]},${c[2]})`;
 function palette(altitude){
  const h=Math.max(-90,Math.min(90,altitude));
  let i=0;while(i<STOPS.length-2&&h>STOPS[i+1][0])i++;
  const [h0,...a]=STOPS[i],[h1,...b]=STOPS[i+1],k=(h-h0)/(h1-h0);
  return {top:mix(a[0],b[0],k),middle:mix(a[1],b[1],k),bottom:mix(a[2],b[2],k),glow:mix(a[3],b[3],k)};
 }
 function phase(altitude){
  return altitude>=6?'day':altitude>=0?'golden':altitude>=-6?'civil':altitude>=-12?'nautical':altitude>=-18?'astronomical':'night';
 }
 let stars=null,timer=0,last='';
 function ensureStars(){
  if(stars?.isConnected)return;
  stars=document.createElement('div');stars.className='sr-live-stars';stars.setAttribute('aria-hidden','true');
  document.body.prepend(stars);
 }
 function paint(){
  const html=document.documentElement;
  if(document.hidden||html.dataset.srAppearance!=='live'||!root.Astronomy||!root.SRSkyTime?.snapshot){if(stars)stars.hidden=true;delete html.dataset.srLivePhase;last='';return;}
  const snap=root.SRSkyTime.snapshot(),loc=snap.loc,at=new Date(snap.at);
  const observer=new root.Astronomy.Observer(loc.lat,loc.lon,loc.elevation||0);
  const eq=root.Astronomy.Equator('Sun',at,observer,true,true),hz=root.Astronomy.Horizon(at,observer,eq.ra,eq.dec,'normal');
  const key=phase(hz.altitude)+'|'+Math.round(hz.altitude*4)+'|'+Math.round(hz.azimuth);
  ensureStars();stars.hidden=false;
  if(key===last)return;last=key;
  const p=palette(hz.altitude),az=((hz.azimuth%360)+360)%360;
  // Facing south: east on the left, west on the right; the glow sinks with the Sun.
  const x=Math.max(8,Math.min(92,(az-90)/180*84+8)),y=Math.max(-12,Math.min(96,70-hz.altitude*2.2));
  const s=html.style;
  s.setProperty('--sr-live-top',css(p.top));s.setProperty('--sr-live-middle',css(p.middle));s.setProperty('--sr-live-bottom',css(p.bottom));
  s.setProperty('--sr-live-glow',css(p.glow));s.setProperty('--sr-live-glow-x',x.toFixed(1)+'%');s.setProperty('--sr-live-glow-y',y.toFixed(1)+'%');
  s.setProperty('--sr-live-stars',Math.max(0,Math.min(1,(-hz.altitude-4)/12)).toFixed(2));
  html.dataset.srLivePhase=phase(hz.altitude);
 }
 function refresh(){
  root.clearTimeout(timer);
  paint();
  if(!document.hidden&&document.documentElement.dataset.srAppearance==='live')timer=root.setTimeout(refresh,60000);
 }
 root.addEventListener('sr:sky-time',paint);
 new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['data-sr-appearance']});
 document.addEventListener('visibilitychange',refresh);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh,{once:true});else refresh();
 root.SRLiveSky=Object.freeze({palette,phase,paint});
})(window);
