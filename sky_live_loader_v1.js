// Load/execute the live-sky renderer only when the Sky route is opened.
// The service worker may precache these small scripts; GPU resources are created only in Sky.
(function(){
'use strict';
if(typeof document==='undefined')return;
let loading=false;
function load(){
 if(document.hidden||location.hash.split('?')[0]!=='#panch'||loading||window.NRSkyLive)return;
 loading=true;const s=document.createElement('script');s.src='sky_live_v1.js?v=solar-buffer-20261218';s.defer=true;
 s.onerror=()=>{loading=false;s.remove();};document.head.append(s);
 const gl=document.createElement('script');gl.src='moon_gl_v1.js?v=focus-20261217';gl.defer=true;gl.onload=()=>window.NRSkyLive?.refreshMoon?.();document.head.append(gl);
}
window.addEventListener('sr:sky-open',load);window.addEventListener('hashchange',load);window.addEventListener('sr:sky-time',load);document.addEventListener('visibilitychange',load);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load);else load();
})();

// An optional local horizon camera, not the 27-day transit wheel.
// Mount on the existing chart only when its disclosure is opened.
(()=>{
'use strict';
const rad=Math.PI/180,wrap=a=>(a%360+360)%360,limit=a=>Math.min(90,Math.max(-90,a));
const labels={
 uk:['Обернути небо','Напрям','Азимут','Висота','Проведіть по карті або скористайтеся стрілками. Пунктир позначає горизонт.','Вільний огляд'],
 en:['Rotate sky','Direction','Azimuth','Altitude','Drag or use the arrow keys. The dashed line marks the horizon.','Free view'],
 es:['Girar el cielo','Dirección','Acimut','Altura','Arrastra o usa las flechas. La línea discontinua marca el horizonte.','Vista libre'],
 fr:['Tourner le ciel','Direction','Azimut','Hauteur','Faites glisser ou utilisez les flèches. Les tirets marquent l’horizon.','Vue libre']
};
 // Static points on a unit sphere. Only the camera basis changes per frame.
 let grid;
 function makeGrid(){
  const rows=[];
  for(let k=-75;k<=75;k+=15){
   if(!k)continue;
   const row=[],b=k*rad;
   for(let j=0;j<=360;j+=3){
    const a=j*rad;
    row.push(Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b));
   }
   rows.push(new Float64Array(row));
  }
  return rows;
 }
 function paint(ctx,{w,h,d,yaw,pitch,points,directions,selected,fraction}){
  const canvas=ctx.canvas;
  const W=Math.round(w*d),H=Math.round(h*d);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
  ctx.setTransform(W/w,0,0,H/h,0,0);
  const target=points.find(p=>p.body===selected);
  const f=Math.max(w*.48,h*.54),s=Math.sin(pitch*rad),c=Math.cos(pitch*rad);
  // Rotate east/north/up vectors into the camera basis. Reject the rear hemisphere.
  function camera(az,alt){
   const a=(az-yaw)*rad,b=alt*rad,t=Math.cos(b),u=Math.sin(b),n=t*Math.cos(a),z=c*n+s*u;
   return [t*Math.sin(a),s*n-c*u,z];
  }
  function project(az,alt){
   const [x,y,z]=camera(az,alt);
   return z<.02?null:[w/2+f*x/z,h/2+f*y/z];
  }
  const horizon=h/2+f*Math.tan(pitch*rad),edge=Math.max(0,Math.min(h,horizon));
  const sky=ctx.createLinearGradient(0,0,0,Math.max(edge,1));
  sky.addColorStop(0,'#040b20');sky.addColorStop(.62,'#102950');sky.addColorStop(.94,'#315078');sky.addColorStop(1,'#765975');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const ground=ctx.createLinearGradient(0,edge,0,h+1);
  ground.addColorStop(0,'#15243a');ground.addColorStop(1,'#060c1a');ctx.fillStyle=ground;ctx.fillRect(0,edge,w,h-edge);
  ctx.lineWidth=.7;ctx.strokeStyle='#94c9ff42';ctx.beginPath();
  const sinYaw=Math.sin(yaw*rad),cosYaw=Math.cos(yaw*rad);
  // The two opposite meridians form a great circle. Its plane intersects
  // the image in one straight line, including when the camera points up.
  for(let k=0;k<180;k+=30){
   const angle=(k-yaw)*rad,a=Math.cos(angle),b=-s*Math.sin(angle),offset=f*c*Math.sin(angle);
   if(Math.abs(offset)>Math.abs(a)*(w/2+1)+Math.abs(b)*(h/2+1))continue;
   if(Math.abs(a)>=Math.abs(b)){
    ctx.moveTo(w/2+(offset+b*(h/2+1))/a,-1);
    ctx.lineTo(w/2+(offset-b*(h/2+1))/a,h+1);
   }else{
    ctx.moveTo(-1,h/2+(offset+a*(w/2+1))/b);
    ctx.lineTo(w+1,h/2+(offset-a*(w/2+1))/b);
   }
  }
  grid??=makeGrid();
  for(const row of grid){
   let prev=false,pen=false,side=0,px,py;
   for(let j=0;j<row.length;j+=3){
    const east=row[j],north=row[j+1],up=row[j+2];
    const n=north*cosYaw+east*sinYaw,z=c*n+s*up;
    if(z<.02){prev=pen=false;continue;}
    const x=w/2+f*(east*cosYaw-north*sinYaw)/z,y=h/2+f*(s*n-c*up)/z;
    const mask=(x<-1?1:x>w+1?2:0)|(y<-1?4:y>h+1?8:0);
    if(prev&&!(side&mask)){
     if(!pen)ctx.moveTo(px,py);
     ctx.lineTo(x,y);pen=true;
    }else pen=false;
    px=x;py=y;side=mask;prev=true;
   }
  }
  ctx.stroke();
  ctx.textAlign='center';ctx.font='600 12px system-ui';ctx.fillStyle='#c5e4ff';
  if(edge>0&&edge<h){
   ctx.setLineDash([4,4]);ctx.strokeStyle='#bcddff';ctx.beginPath();ctx.moveTo(0,edge);ctx.lineTo(w,edge);ctx.stroke();ctx.setLineDash([]);
  }
  for(let i=0;i<8;i++){
   const p=project(45*i,0);
   if(p&&p[0]>18&&p[0]<w-18&&edge<h-20&&edge>0)ctx.fillText(directions[i],p[0],edge+16);
  }
  const occupied=[],colors={Sun:'#ffce6c',Moon:'#edf4fe',Mars:'#ff987a',Jupiter:'#f3ceac',Saturn:'#ffda91',Venus:'#fff8df',Mercury:'#b4c4db'};
  for(const body of [...points].sort((a,b)=>(b===target)-(a===target))){
   const id=body.body,p=project(+body.az,+body.alt);
   if(!p)continue;
   const [x,y]=p;
   if(x<0||x>w||y<0||y>h)continue;
   const color=colors[id]||'#c4d9ff',r=id==='Sun'?9:id==='Moon'?7:4;
   ctx.save();ctx.translate(x,y);ctx.globalAlpha=+body.alt>0?1:.68;
   const glow=ctx.createRadialGradient(0,0,0,0,0,4*r);
   glow.addColorStop(0,color+'a0');glow.addColorStop(1,color+'00');ctx.fillStyle=glow;ctx.fillRect(-4*r,-4*r,8*r,8*r);
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fill();
   if(id==='Moon'){
    const sun=points.find(p=>p.body==='Sun'),k=fraction;
    if(sun&&Number.isFinite(k)){
     // Tangent toward the Sun, including when it is behind the observer.
     const [sx,sy,sz]=camera(sun.az,sun.alt);
     ctx.save();ctx.rotate(Math.atan2(sy*f-(y-h/2)*sz,sx*f-(x-w/2)*sz));
     ctx.fillStyle='#233653';ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fill();
     ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,Math.PI/2);
     ctx.ellipse(0,0,Math.abs(1-2*k)*r,r,0,Math.PI/2,-Math.PI/2,k<.5);
     ctx.fill();ctx.restore();
    }
   }
   ctx.strokeStyle=color;ctx.lineWidth=1;
   if(id==='Saturn'){ctx.beginPath();ctx.ellipse(0,0,9,2,-.4,0,Math.PI*2);ctx.stroke();}
   if(target===body){ctx.beginPath();ctx.arc(0,0,r+6,0,Math.PI*2);ctx.stroke();}
   ctx.restore();
   const name=body.label,half=ctx.measureText(name).width/2+4;
   const tx=Math.min(w-half,Math.max(half,x));
   const ty=[y-r-10,y+r+22,y-r-28,y+r+40].find(v=>v>=15&&v<h-5&&Math.abs(v-edge-16)>14&&!occupied.some(([l,b,r])=>tx+half>l&&tx-half<r&&Math.abs(v-b)<16));
   if(ty===undefined)continue;
   occupied.push([tx-half,ty,tx+half]);ctx.strokeStyle='#09132b';ctx.lineWidth=3;ctx.strokeText(name,tx,ty);ctx.fillStyle='#fff';ctx.fillText(name,tx,ty);
  }
 }
 if(typeof document==='undefined'){
  const surface=new OffscreenCanvas(1,1),context=surface.getContext('2d');
  // Interpolate directions on the unit sphere, then reproject every object
  // and grid through the same camera. Never interpolate a rendered image.
  let serial=0;
  function motion({id,from,to,start,end}){
   serial=id;
   const mix=(p,q,t)=>{
    const a=p.az*rad,b=q.az*rad,u=p.alt*rad,v=q.alt*rad;
    const l=(1-t)*Math.cos(u),r=t*Math.cos(v);
    const x=l*Math.sin(a)+r*Math.sin(b),y=l*Math.cos(a)+r*Math.cos(b);
    return {...p,az:wrap(Math.atan2(x,y)/rad),alt:Math.atan2((1-t)*Math.sin(u)+t*Math.sin(v),Math.hypot(x,y))/rad};
   };
   function sample(){
    const now=performance.timeOrigin+performance.now();
    if(serial!==id||now>=end)return;
    self.requestAnimationFrame(sample);
    if(now<=start)return;
    const t=(now-start)/(end-start),points=from.points.map((p,i)=>mix(p,to.points[i],t));
    const target=points.find(p=>p.body===from.selected);
    const yaw=target?.az??from.yaw,pitch=target?.alt??from.pitch;
    paint(context,{...from,yaw,pitch,points,fraction:from.fraction+t*(to.fraction-from.fraction)});
    const image=surface.transferToImageBitmap(),sun=points.find(p=>p.body==='Sun');
    self.postMessage({id,image,t,yaw,pitch,az:sun?.az,alt:sun?.alt},[image]);
   }
   if(self.requestAnimationFrame)sample();
  }
  self.onmessage=({data})=>{
   if(data.from){motion(data);return;}
   serial=0;
   paint(context,data);
   const bitmap=surface.transferToImageBitmap();
   self.postMessage(bitmap,[bitmap]);
  };
  return;
 }
 const source=document.currentScript?.src;
let dispose;
document.addEventListener('toggle',e=>{
 const panel=e.target;
 if(!panel.matches?.('details.nr-sl-positions')||!panel.open)return;
 const chart=panel.querySelector('.nr-sl-chart'),svg=chart?.querySelector('.nr-sl-sky');
 if(!svg||chart.querySelector('[data-dome]'))return;
 dispose?.();
 const canvas=document.createElement('canvas');
 // Let the compositor take ownership of the worker image. Retain a local
 // raster surface so a worker failure doesn't require replacing the canvas.
 let local=null,bitmap=null;
 try{
  if(window.OffscreenCanvas&&OffscreenCanvas.prototype.transferToImageBitmap){
   local=new OffscreenCanvas(1,1);
   if(local.getContext('2d'))bitmap=canvas.getContext('bitmaprenderer');
  }
 }catch{}
 const ctx=(bitmap?local:canvas).getContext('2d');
 if(!ctx||!window.ResizeObserver||!window.IntersectionObserver)return;
 const note=chart.nextElementSibling,bar=document.createElement('div'),mode=document.createElement('button');
 const select=document.createElement('select'),out=document.createElement('div'),help=document.createElement('p');
 const points=[...svg.querySelectorAll('.nr-sl-body')],directions=[...svg.querySelectorAll('.nr-sl-tick')];
 const locale=window.NRLocale?.language||document.documentElement.lang.split('-')[0]||'uk';
 const words=labels[locale]||labels.uk;
 const number=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 const copy=note?.matches('.nr-sl-chart-note')?note:null;
 bar.dataset.dome='';bar.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0';
 mode.type='button';mode.style.cssText='min-width:64px;min-height:44px';mode.textContent='3D';mode.setAttribute('aria-label','3D · '+words[0]);
 select.style.cssText='flex:1 1 9em;min-width:0;max-width:100%;min-height:44px;border:1px solid #6f91b6;border-radius:12px;background:#101e37;color:#effaff;padding:4px 10px;font:inherit';
 select.setAttribute('aria-label',words[1]);select.add(new Option(words[5],''));
 for(const p of points)select.add(new Option(p.querySelector('text').textContent,p.dataset.body));
 select.hidden=true;bar.append(mode,select);chart.prepend(bar);
 canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',words[0]+'. '+words[4]);
 canvas.style.cssText='display:block;width:100%;height:clamp(240px,40vh,390px);touch-action:none;border-radius:14px;cursor:grab';
 out.style.cssText='margin-top:8px;font:inherit;font-variant-numeric:tabular-nums';help.className='nr-sl-chart-note';help.textContent=words[4];
 let yaw=180,pitch=18,active=false,visible=true,raf=0,drag=null;
 const request=()=>{if(!chart.isConnected)return;if(!raf&&active&&visible&&panel.open&&!document.hidden)raf=requestAnimationFrame(draw);};
 let boxWidth=0,boxHeight=0,worker=null,pending=null,dirty=false,timer=0,failed=false;
 const cardinals=directions.map(n=>n.textContent);
 const names=points.map(n=>n.querySelector('text').textContent);
 // A single speculative image has its own raster lane. A miss or a drag
 // must never wait behind a future frame. State is compared again at use.
 let serial=0,tween=null;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function animate(){
  // The spare worker processes messages in order. Queue the motion as soon
  // as the endpoints are known, without a round trip via the main thread.
  const to=ready?.frame||baking,from=shown;
  if(!from||!to||!spare||drag||!active||!visible||!panel.open||document.hidden||reduced.matches||
     from.at!==svg.dataset.at||from.selected!==select.value||from.selected!==to.selected||
     from.w!==to.w||from.h!==to.h||from.d!==to.d||
     (!from.selected&&(from.pitch!==to.pitch||from.yaw!==to.yaw)))return;
  const start=window.SRSkyTime?.playbackTime?.(Date.parse(from.at));
  const end=window.SRSkyTime?.playbackTime?.(Date.parse(to.at));
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end<=performance.now()||
     (tween?.from===from&&tween.to===to&&tween.start===start))return;
  tween={id:++serial,from,to,start,end};
  try{spare.postMessage({id:serial,from,to,start:performance.timeOrigin+start,end:performance.timeOrigin+end});}
  catch{tween=null;}
 }
 function intermediate(w,data){
  const {id,image,t,yaw,pitch,az,alt}=data;
  try{
   if(w!==spare||id!==tween?.id||!active||!visible||!panel.open||drag||reduced.matches||
      !canvas.isConnected||document.hidden||shown!==tween.from||svg.dataset.at!==shown.at||
      shown.selected!==select.value||(!shown.selected&&(yaw!==shown.yaw||pitch!==shown.pitch))||
      boxWidth!==shown.w||boxHeight!==shown.h||performance.now()>=tween.end||
      window.SRSkyTime?.playbackTime?.(Date.parse(shown.at))!==tween.start)return;
   blit(image);
   canvas.srDomeMotion={from:shown.at,to:tween.to.at,t,yaw,pitch,az,alt,painted:performance.now()};
  }catch{tween=null;}finally{image.close();}
 }
 function onClock({detail}){
  if(detail?.mode==='playing'&&detail.allowed!==false){animate();return;}
  stopMotion();
 }
 function stopMotion(){
  tween=null;
  if(canvas.srDomeMotion&&active&&shown&&shown.at===svg.dataset.at){
   // Restore the exact sample on pause even if the clock's time did not change.
   const frame=shown;
   localPaint(frame);
  }
  canvas.srDomeMotion=null;
 }
 let shown=null,spare=null,baking=null,ready=null,disabled=false,expiry=0;
 function drop(){
  tween=null;
  ready?.image.close();ready=null;
 }
 function stopAhead(){
  clearTimeout(expiry);drop();spare?.terminate();spare=null;baking=null;
 }
 function noAhead(){
  const waiting=baking?.at===svg.dataset.at;
  disabled=true;stopAhead();
  if(waiting)request();
 }
 function geometry(state,at,w,h,d){
  const selected=select.value,positions=state?.time?.toISOString()===at?state.hz:null;
  const bodies=points.map(({dataset:p},i)=>{
   const h=positions?.[p.body];
   return {body:p.body,az:h?.azimuth??+p.az,alt:h?.altitude??+p.alt,label:names[i]};
  });
  const target=bodies.find(p=>p.body===selected);
  return {at,w,h,d,yaw:target?.az??yaw,pitch:target?.alt??pitch,selected,points:bodies,directions:cardinals,fraction:state?.fraction};
 }
 function same(a,b){
  return a.at===b.at&&a.selected===b.selected&&a.yaw===b.yaw&&a.pitch===b.pitch&&
   a.w===b.w&&a.h===b.h&&a.d===b.d&&a.fraction===b.fraction&&
   a.points.every((p,i)=>p.az===b.points[i].az&&p.alt===b.points[i].alt);
 }
 function prepare(){
  if(!chart.isConnected){off();return;}
  if(!worker||disabled||baking||!boxWidth||!boxHeight||drag||!active||!visible||
     !panel.open||document.hidden||!canvas.isConnected)return;
  const live=window.NRSkyLive,state=live?.snapshot();
  if(!state?.loc||state.time.toISOString()!==svg.dataset.at)return;
  const next=live.nextFrame?.(state.loc,+state.time);
  if(!next?.hz||+next.time<=+state.time)return;
  const future=geometry(next,next.time.toISOString(),boxWidth,boxHeight,Math.min(devicePixelRatio||1,2));
  if(ready&&same(future,ready.frame))return;
  if(pending&&same(future,pending))return;
  drop();
  try{
   if(!spare){
    const w=spare=new Worker(source);
    w.onerror=e=>{if(w===spare){e.preventDefault();noAhead();}};
    w.onmessageerror=()=>{if(w===spare)noAhead();};
    w.onmessage=({data})=>{
     if(data?.image){intermediate(w,data);return;}
     if(w!==spare||!baking){data?.close?.();return;}
     clearTimeout(expiry);
     const frame=baking;baking=null;
     if(!active||!panel.open||!canvas.isConnected||frame.at<svg.dataset.at){
      data.close();prepare();return;
     }
     ready={frame,image:data};
     // The clock may have advanced while the speculative job was painting.
     // Revalidate its camera and ephemeris before consuming this exact tick.
     if(frame.at===svg.dataset.at)flush();else animate();
    };
   }
   baking=future;spare.postMessage(future);animate();expiry=setTimeout(noAhead,2500);
  }catch{noAhead();}
 }
 function blit(data){
  if(canvas.width!==data.width)canvas.width=data.width;
  if(canvas.height!==data.height)canvas.height=data.height;
  if(bitmap)bitmap.transferFromImageBitmap(data);
  else{ctx.resetTransform();ctx.drawImage(data,0,0);}
 }
 function present(frame,data){
  blit(data);display(frame);
 }
 function reset(){
  canvas.srDomeMotion=null;
  stopAhead();shown=null;
  clearTimeout(timer);pending=null;dirty=false;
  worker?.terminate();worker=null;
 }
 function fallback(){
  failed=true;reset();request();
 }
 function openWorker(){
  if(failed||!source||!window.Worker||!window.OffscreenCanvas||!OffscreenCanvas.prototype.transferToImageBitmap)return;
  try{
   const w=new Worker(source);
   worker=w;
   w.onerror=e=>{if(worker===w){e.preventDefault();fallback();}};
   w.onmessageerror=()=>{if(worker===w)fallback();};
   w.onmessage=({data})=>{
    if(worker!==w||!pending){data?.close?.();return;}
    clearTimeout(timer);
    const frame=pending;pending=null;
    try{
     if(active&&panel.open&&visible&&canvas.isConnected&&frame.at===svg.dataset.at){
      if((!shown||!same(shown,frame))&&same(frame,geometry(window.NRSkyLive?.snapshot(),svg.dataset.at,
         boxWidth||frame.w,boxHeight||frame.h,Math.min(devicePixelRatio||1,2))))present(frame,data);
     }
    }catch{fallback();}finally{data.close();}
    if(dirty)flush();
   };
  }catch{fallback();}
 }
 function flush(){
  if(worker&&boxWidth&&boxHeight&&!document.hidden){
   if(raf)cancelAnimationFrame(raf);
   draw();
  }else request();
 }
 function draw(){
  raf=0;dirty=false;
  if(!active||!panel.open||!canvas.isConnected||!visible)return;
  const w=boxWidth||canvas.clientWidth,h=boxHeight||canvas.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return;
  const frame=geometry(window.NRSkyLive?.snapshot(),svg.dataset.at,w,h,d);
  yaw=frame.yaw;pitch=frame.pitch;
  if(shown&&same(shown,frame)){prepare();return;}
  // Do not duplicate in-flight work. A failed speculative worker wakes the normal path.
  if(baking&&same(baking,frame))return;
  if(ready&&same(ready.frame,frame)){
   try{present(frame,ready.image);drop();prepare();return;}
   catch{failed=true;reset();}
  }
  if(ready&&ready.frame.at<=frame.at)drop();
  if(pending){dirty=!same(pending,frame);prepare();return;}
  if(worker){
   try{
    pending=frame;worker.postMessage(frame);
    timer=setTimeout(fallback,2500);prepare();return;
   }catch{failed=true;reset();}
  }
  localPaint(frame);
 }
 function localPaint(frame){
  paint(ctx,frame);
  if(bitmap){
   if(canvas.width!==local.width)canvas.width=local.width;
   if(canvas.height!==local.height)canvas.height=local.height;
   bitmap.transferFromImageBitmap(local.transferToImageBitmap());
  }
  display(frame);
 }
 function display(frame){
  canvas.srDomeMotion=null;shown=frame;animate();
  const {at,yaw,pitch}=frame;
  const val=words[2]+' '+number.format((Math.round(yaw*10)%3600)/10)+'° · '+words[3]+' '+number.format(pitch)+'°';
  if(out.firstChild?.nodeType===3){if(out.firstChild.data!==val)out.firstChild.data=val;}
  else out.textContent=val;
  if(canvas.dataset.at!==at)canvas.dataset.at=at;
 }
 function turn(x,y){
  tween=null;
  select.value='';yaw=wrap(yaw+x);pitch=limit(pitch+y);request();
 }
 function release(){drag=null;canvas.style.cursor='grab';}
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);drag=e;canvas.style.cursor='grabbing';
 };
 canvas.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.pointerId)return;
  const k=80/Math.max(1,canvas.clientWidth);
  turn((drag.clientX-e.clientX)*k,(e.clientY-drag.clientY)*k);drag=e;
 };
 canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=release;
 canvas.onkeydown=e=>{
  const v={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,5],ArrowDown:[0,-5]}[e.key];
  if(v){e.preventDefault();turn(...v);}
 };
 select.onchange=()=>{tween=null;request();};
 // Once dimensions are known this path only posts coordinates and never reads
 // layout. Start rasterising now instead of waiting for another display cycle.
 const observer=new MutationObserver(flush),size=new ResizeObserver(entries=>{
  const rect=entries.at(-1)?.contentRect;
  if(rect){boxWidth=Math.round(rect.width);boxHeight=Math.round(rect.height);}
  request();
 }),view=new IntersectionObserver(rows=>{visible=rows.at(-1).isIntersecting;request();});
 function off(){
  window.removeEventListener('sr:sky-buffer',prepare);
  window.removeEventListener('sr:sky-time',onClock);reduced.removeEventListener('change',stopMotion);
  reset();
  observer.disconnect();size.disconnect();boxWidth=boxHeight=0;view.disconnect();cancelAnimationFrame(raf);raf=0;release();
  svg.removeAttribute('data-dome-active');
  window.NRSkyLive?.restoreFlat?.(svg);
  canvas.remove();out.remove();help.remove();svg.style.display='';if(copy)copy.style.display='';
  select.hidden=true;mode.textContent='3D';mode.setAttribute('aria-label','3D · '+words[0]);mode.setAttribute('aria-pressed','false');
 }
 mode.setAttribute('aria-pressed','false');
 // On WebKit a pointer press can focus the containing <main tabindex=-1>
 // and scroll the target away before mouseup. Keep native click and keys.
 mode.addEventListener('mousedown',e=>{
  if(e.button!==0||e.defaultPrevented)return;
  mode.focus({preventScroll:true});
  if(document.activeElement===mode)e.preventDefault();
 });
 mode.onclick=()=>{
  active=!active;
  if(!active){off();return;}
  mode.textContent='2D';mode.setAttribute('aria-label','2D · '+words[1]);mode.setAttribute('aria-pressed','true');select.hidden=false;
  svg.setAttribute('data-dome-active','');svg.style.display='none';if(copy)copy.style.display='none';
  window.addEventListener('sr:sky-buffer',prepare);
  window.addEventListener('sr:sky-time',onClock);reduced.addEventListener('change',stopMotion);
  openWorker();chart.append(canvas,out,help);size.observe(canvas);view.observe(canvas);
  if(!select.value){
   const first=points.find(p=>+p.dataset.alt>0);
   if(first)select.value=first.dataset.body;
  }
  observer.observe(svg,{attributes:true,attributeFilter:['data-at']});request();
 };
 dispose=()=>{off();bar.remove();};
},true);
})();
