// Load/execute the live-sky renderer only when the Sky route is opened.
// The service worker may precache these small scripts; GPU resources are created only in Sky.
(function(){
'use strict';
if(typeof document==='undefined')return;
let loading=false;
function load(){
 if(document.hidden||location.hash.split('?')[0]!=='#panch'||loading||window.NRSkyLive)return;
 loading=true;const s=document.createElement('script');s.src='sky_live_v1.js?v=fp569r-cosmos';s.defer=true;
 s.onerror=()=>{loading=false;s.remove();};document.head.append(s);
 const gl=document.createElement('script');gl.src='moon_gl_v1.js?v=fp569n-integrated';gl.defer=true;gl.onload=()=>window.NRSkyLive?.refreshMoon?.();document.head.append(gl);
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
 const labelWidths=new Map();
 // Gradients are defined in body-local coordinates, so one object per
 // context, colour and radius paints identical pixels at every position.
 const glows=new WeakMap();
 function glowFor(ctx,color,r){
  let cache=glows.get(ctx);
  if(!cache)glows.set(ctx,cache=new Map());
  let glow=cache.get(color+r);
  if(!glow){
   glow=ctx.createRadialGradient(0,0,0,0,0,4*r);
   glow.addColorStop(0,color+'a0');glow.addColorStop(1,color+'00');
   cache.set(color+r,glow);
  }
  return glow;
 }
 function labelHalf(ctx,name){
  let half=labelWidths.get(name);
  if(half===undefined){
   half=ctx.measureText(name).width/2+4;
   if(labelWidths.size>=96)labelWidths.clear();
   labelWidths.set(name,half);
  }
  return half;
 }
 function makeGrid(){
  const rows=[];
  for(let k=-75;k<=75;k+=15){
   if(!k)continue;
   const row=[],b=k*rad;
   for(let j=0;j<=360;j+=3){
    const a=j*rad;
    row.push(Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b));
   }
   rows.push({vertices:new Float64Array(row),latitude:k,
    // Chord to a vertex six longitude steps away, with a rounding margin.
    radius:2*Math.cos(b)*Math.sin(9*rad)+1e-9});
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
  // The corner ray bounds the visible cone. Include a whole grid
  // segment and the stroke margin so edge-crossing lines survive.
  const cone=Math.atan2(Math.hypot(w/2+2,h/2+2),f)/rad+3;
  // Reject whole arcs against the four viewport side planes. The centre
  // dot product plus the chord radius times the plane normal length
  // bounds every vertex. Both endpoints stay in the path traversal.
  const halfX=w/2+1,halfY=h/2+1,nx=Math.hypot(f,halfX),ny=Math.hypot(f,halfY);
  for(const {vertices:row,latitude,radius} of grid){
   if(Math.abs(latitude-pitch)>cone)continue;
   let prev=false,pen=false,side=0,px,py,skipTo=0;
   for(let j=0;j<row.length;j+=3){
    if(j<skipTo){j=skipTo;prev=pen=false;}
    if(j%36===0&&j+36<row.length){
     const mid=j+18;
     const n=row[mid+1]*cosYaw+row[mid]*sinYaw,z=c*n+s*row[mid+2];
     const x=row[mid]*cosYaw-row[mid+1]*sinYaw,y=s*n-c*row[mid+2];
     if(z+radius<.02||Math.abs(x)*f-z*halfX>radius*nx||
        Math.abs(y)*f-z*halfY>radius*ny)skipTo=j+36;
    }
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
   ctx.fillStyle=glowFor(ctx,color,r);ctx.fillRect(-4*r,-4*r,8*r,8*r);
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
   const name=body.label,half=typeof document==='undefined'?labelHalf(ctx,name):ctx.measureText(name).width/2+4;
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
  let layer=null,queue=[],generation=0,raf=0,seq=0,origin=0;
  // Cache the trigonometric terms only inside the interpolation worker.
  // Preserve multiplication order and leave exact raster inputs untouched.
  function prepareAngles(frame){
   frame.angles=frame.points.map(p=>{
    const a=p.az*rad,u=p.alt*rad;
    return {east:Math.sin(a),north:Math.cos(a),horizontal:Math.cos(u),up:Math.sin(u)};
   });
  }
  function mix(out,a,b,t){
   const l=(1-t)*a.horizontal,r=t*b.horizontal;
   const x=l*a.east+r*b.east,y=l*a.north+r*b.north;
   out.az=wrap(Math.atan2(x,y)/rad);
   out.alt=Math.atan2((1-t)*a.up+t*b.up,Math.hypot(x,y))/rad;
  }

  // A dedicated rendering context owns the interpolated layer. Absolute
  // timestamps avoid phase drift even when the main thread misses a tick.
  function sample(){
   raf=0;
   const now=performance.timeOrigin+performance.now()-origin;
   const i=queue.findIndex(frame=>frame.stamp>now);
   if(i<0){
    // Stop at the final available ephemeris, never extrapolate.
    // Hold the last visible sample until its exact replacement is ready.
    self.postMessage({generation,empty:true,until:queue.at(-1)?.stamp});return;
   }
   raf=self.requestAnimationFrame(sample);
   if(i===0)return;
   const from=queue[i-1],to=queue[i],t=(now-from.stamp)/(to.stamp-from.stamp);
   // Scratch positions stay private to this interval in the motion worker.
   // Never mutate the ephemeris or reuse a posted history record.
   const points=from.scratch??=from.points.map(p=>({...p}));
   for(let j=0;j<points.length;j++)mix(points[j],from.angles[j],to.angles[j],t);
   const target=points.find(p=>p.body===from.selected);
   const yaw=target?.az??from.yaw,pitch=target?.alt??from.pitch;
   paint(layer,{...from,yaw,pitch,points,fraction:from.fraction+t*(to.fraction-from.fraction)});
   const sun=points.find(p=>p.body==='Sun');
   self.postMessage({generation,frame:{from:from.at,to:to.at,t,yaw,pitch,az:sun?.az,alt:sun?.alt,
    painted:performance.timeOrigin+performance.now()-origin,seq:++seq}});
  }
  self.onmessage=({data})=>{
   if(data.layer){
    layer=data.layer.getContext('2d');
    if(!layer||!self.requestAnimationFrame)throw Error('No worker canvas animation');
    return;
   }
   if(data.queue){
    for(const frame of data.queue)prepareAngles(frame);
    // FIFO updates extend the previous trajectory. Retain the shared
    // endpoint when the next packet contains no current sample.
    if(data.extend&&generation===data.generation){
     queue=queue.filter(frame=>frame.stamp>=data.start).concat(data.queue);
    }else queue=data.queue;
    generation=data.generation;origin=data.origin;
    if(!queue.length){
     if(raf)self.cancelAnimationFrame(raf);
     raf=0;
    }else if(!raf)raf=self.requestAnimationFrame(sample);
    return;
   }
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
 // The source credit can sit between the flat chart and its caption.
 const note=chart.parentElement?.querySelector(':scope > p.nr-sl-chart-note'),bar=document.createElement('div'),mode=document.createElement('button');
 const select=document.createElement('select'),out=document.createElement('div'),help=document.createElement('p');
 const points=[...svg.querySelectorAll('.nr-sl-body')],directions=[...svg.querySelectorAll('.nr-sl-tick')];
 const locale=window.NRLocale?.language||document.documentElement.lang.split('-')[0]||'uk';
 const words=labels[locale]||labels.uk;
 const number=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 const copy=note?.matches('.nr-sl-chart-note')?note:null;
 bar.dataset.dome='';bar.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0';
 mode.type='button';mode.style.cssText='min-width:64px;min-height:44px';mode.textContent='3D';mode.setAttribute('aria-label','3D · '+words[0]);
 select.style.cssText='flex:1 1 10.5em;min-width:0;max-width:100%;min-height:44px;border:1px solid #6f91b6;border-radius:12px;background:#101e37;color:#effaff;padding:5px 10px;font:inherit;font-size:max(1em,16px)';
 select.setAttribute('aria-label',words[1]);select.add(new Option(words[5],''));
 for(const p of points)select.add(new Option(p.querySelector('text').textContent,p.dataset.body));
 const controls=document.createElement('style');
 controls.textContent=`
.nr-sl-chart [data-dome] button{flex:0 0 auto;box-sizing:border-box;padding:6px 14px;border:1px solid #87bcde;border-radius:12px;background:#142b47;color:#e7f6ff;font:inherit;font-weight:700;font-variant-numeric:tabular-nums}
.nr-sl-chart [data-dome] button[aria-pressed=true]{background:#99defd;border-color:#99defd;color:#09233e}
.nr-sl-chart [data-dome] select{box-sizing:border-box;color-scheme:dark}
.nr-sl-chart [data-dome] button:focus-visible,.nr-sl-chart [data-dome] select:focus-visible,.nr-sl-chart canvas[role=img]:focus-visible{outline:3px solid #ffcd77;outline-offset:2px}
@media(forced-colors:active){.nr-sl-chart [data-dome] button[aria-pressed=true]{border:3px double ButtonText}}`;
 select.hidden=true;bar.append(mode,select,controls);chart.prepend(bar);
 canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',words[0]+'. '+words[4]);
 canvas.style.cssText='display:block;position:relative;z-index:1;width:100%;height:clamp(240px,40vh,390px);touch-action:none;border-radius:14px;will-change:transform;cursor:grab';
 out.style.cssText='margin-top:8px;font:inherit;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;line-height:1.45';help.className='nr-sl-chart-note';help.textContent=words[4];
 for(const el of [mode,select,out,help])el.style.setProperty('font-size','max(1em,1rem,16px)','important');
 let yaw=180,pitch=18,active=false,visible=true,raf=0,drag=null;
 const request=()=>{if(!chart.isConnected)return;if(!raf&&active&&visible&&panel.open&&!document.hidden)raf=requestAnimationFrame(draw);};
 let boxWidth=0,boxHeight=0,worker=null,pending=null,dirty=false,timer=0,failed=false;
 const cardinals=directions.map(n=>n.textContent);
 const names=points.map(n=>n.querySelector('text').textContent);
 // The speculative raster lane normally holds one image. The last interval
 // can be shorter than a display cycle, so retain its endpoint separately.
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const stage=document.createElement('div');
 stage.style.cssText='position:relative;isolation:isolate;contain:layout style';
 stage.append(canvas);
 let tailMs=null,tailLocation=null,tailDpr=0,animation=null,overlay=null,generation=0,running=false,unavailable=false,queuedUntil=-Infinity;
 let held=null;
 // The worker layer sits under the base canvas. An exact base raster covers it
 // in the same commit, so releasing a frozen layer needs no DOM or layer change.
 function releaseHeld(){
  // Fallback stacking keeps the worker layer above the base: detach it as before.
  if(onTop)held?.remove();
  held=null;
 }
 function coversBase(){
  const sample=canvas.srDomeMotion;
  if(!running||!sample||!overlay?.isConnected||tailDpr!==Math.min(devicePixelRatio||1,2))return false;
  const now=performance.now();
  return now<queuedUntil&&now-sample.painted<=2*(window.SRSkyTime?.stepMs||72);
 }
 function stopMotion(presenting=false){
  if(!running)return;
  running=false;queuedUntil=-Infinity;canvas.srDomeMotion=null;
  // Freeze the overlay. Removing it now could expose a base from seconds ago.
  if(overlay?.isConnected)held=overlay;
  try{animation?.postMessage({generation:++generation,queue:[]});}catch{unavailable=true;animation?.terminate();}
  if(active&&visible&&panel.open&&!document.hidden){if(held&&presenting!==true)request();}
  else releaseHeld();
 }
 // A page returning to the foreground repaints a cleared base at the held instant.
 function wake(){
  if(document.hidden||running||!active)return;
  // A pending result may have been discarded while hidden. Revalidate even
  // an opaque base: its timestamp or viewpoint may no longer be current.
  if(!baseOpaque&&!onTop)shown=null;
  request();
 }
 function closeMotion(){
  stopMotion();animation?.terminate();animation=null;
  // Keep a frozen layer under a cleared base until an exact raster covers it.
  const layer=overlay;overlay=null;
  if(layer&&!onTop){
   if(baseOpaque)layer.remove();else{retired?.remove();retired=layer;shown=null;request();}}
 }
 function warmMotion(){
  if(unavailable||animation||!source||!window.Worker||!canvas.transferControlToOffscreen)return;
  try{
   const w=animation=new Worker(source);
   overlay=document.createElement('canvas');
   overlay.dataset.domeOverlay='';overlay.setAttribute('aria-hidden','true');
   overlay.style.cssText='position:absolute;z-index:0;top:0;left:0;width:100%;pointer-events:none;border-radius:14px;will-change:transform';
   if(onTop)overlay.style.zIndex='2';
   overlay.style.height=canvas.style.height;
   const layer=overlay.transferControlToOffscreen();
   w.onerror=e=>{if(animation===w){e.preventDefault();unavailable=true;closeMotion();}};
   w.onmessageerror=()=>{if(animation===w){unavailable=true;closeMotion();}};
   w.onmessage=({data})=>{
    if(w!==animation||generation!==data.generation||!running)return;
    if(data.empty){
     // Keep the final layer until exact handoff.
     if(data.until===queuedUntil&&tailMs===endMs&&
        window.SRSkyTime?.playbackTime?.(endMs)===queuedUntil)return;
     if(data.until===queuedUntil)stopMotion();
     return;
    }
    if(!overlay.isConnected)stage.append(overlay);
    // Reveal the worker layer by clearing an opaque base above it.
    if(overlay.style.opacity)overlay.style.opacity='';
    if(baseOpaque)clearBase();
    if(held===overlay)held=null;
    canvas.srDomeMotion=data.frame;
    const history=canvas.srDomeFrames;
    history.push(data.frame);
    if(history.length>360)history.shift();
   };
   w.postMessage({layer},[layer]);
  }catch{unavailable=true;closeMotion();}
 }
 function animate(){
  if(unavailable||!animation||!active||!visible||drag||document.hidden||!panel.open||!canvas.isConnected||
     !boxWidth||!boxHeight||reduced.matches){stopMotion();return;}
  const live=window.NRSkyLive,clock=window.SRSkyTime,state=live?.snapshot();
  if(!state?.loc||!state.hz||!Number.isFinite(clock?.playbackTime?.(+state.time))){stopMotion();return;}
  const d=Math.min(devicePixelRatio||1,2),current=+state.time;
  const start=clock.playbackTime(current);
  const extend=running&&tailMs>=current&&tailDpr===d&&
    clock.playbackTime(tailMs)===queuedUntil&&state.loc.lat===tailLocation.lat&&
    state.loc.lon===tailLocation.lon&&state.loc.elevation===tailLocation.elevation;
  let item=extend?live.nextFrame(state.loc,tailMs):state;
  if(!item)return;
  const frames=[];
  // Cover a main-thread stall with every exact sample already buffered, up to
  // 12 per extension. The first packet stays at 6 to bound work before frame one.
  while(item?.hz&&frames.length<(extend?12:6)){
   const ms=+item.time,stamp=clock.playbackTime(ms);
   if(!Number.isFinite(stamp)||(frames.length&&stamp<=frames.at(-1).stamp))break;
   const frame=geometry(item,item.time.toISOString(),boxWidth,boxHeight,d);
   frames.push({...frame,stamp});
   item=live.nextFrame?.(state.loc,ms);
  }
  if(frames.length<(extend?1:2)||frames.at(-1).stamp<=performance.now())return;
  tailMs=Date.parse(frames.at(-1).at);tailLocation=state.loc;tailDpr=d;
  if(!extend){
   // A replacement trajectory starts a new generation. A queued empty or
   // frame from the previous clock origin cannot retire the new trajectory.
   if(!running)canvas.srDomeFrames=[];
   running=true;generation++;canvas.srDomeMotion=null;
  }
  queuedUntil=frames.at(-1).stamp;
  try{animation.postMessage({generation,extend,start,queue:frames,origin:performance.timeOrigin});}
  catch{unavailable=true;closeMotion();}
 }
 let endMs=null,terminal=null,early=null,settleTimer=0;
 function dropTerminal(){
  terminal?.image.close();terminal=null;
 }
 function onClock({detail}){
  if(settleTimer){clearTimeout(settleTimer);settleTimer=0;}
  const expected=early;early=null;
  if(expected){
   if(detail?.playbackStop&&detail.at===endMs&&expected.at===svg.dataset.at&&
      active&&visible&&!document.hidden&&panel.open&&canvas.isConnected&&
      same(expected,geometry(window.NRSkyLive?.snapshot(),expected.at,boxWidth,boxHeight,Math.min(devicePixelRatio||1,2)))){
    stopMotion(true);
    try{
     display(expected);
     if(canvas.dataset.at===expected.at&&!held&&svg.dataset.at===expected.at){
      observer.takeRecords();
      if(raf){cancelAnimationFrame(raf);raf=0;}
      return;
     }
    }catch{shown=null;}
    request();
   }else request();
  }
  if(detail?.mode==='playing'&&detail.allowed!==false){
   endMs=detail.end-1;scheduleAhead();
  }else{
   // With no early bitmap, flush owns the redraw of the frozen layer.
   // Consume only the old data-at notification before reading its latest value.
   stopMotion(!expected);
   if(held&&!expected){
    if(worker&&boxWidth&&boxHeight&&!document.hidden)observer.takeRecords();
    flush();
   }
   if(worker&&detail?.mode==='selected'&&visible&&panel.open&&!document.hidden){
    const at=detail.at;
    settleTimer=setTimeout(()=>{
     settleTimer=0;
     if(running||document.hidden||Date.parse(svg.dataset.at)!==at||
        +window.NRSkyLive?.snapshot()?.time!==at)return;
     if(raf)cancelAnimationFrame(raf);
     draw(true);
    },16);
   }
   if(detail?.at!==endMs){endMs=null;dropTerminal();}
  }
 }
 let shown=null,spare=null,baking=null,ready=null,disabled=false,expiry=0,baseOpaque=false,onTop=false,retired=null;
 function drop(){
  ready?.image.close();ready=null;
 }
 let ahead=null,scheduled=false;
 function scheduleAhead(){
  if(scheduled||!active||!visible||document.hidden||!panel.open||drag||(!animation&&!worker))return;
  scheduled=true;
  if(!ahead){
   ahead=new MessageChannel();
   ahead.port1.onmessage=()=>{
    scheduled=false;
    if(!chart.isConnected){off();return;}
    animate();prepare();
   };
  }
  ahead.port2.postMessage(null);
 }
 function stopAhead(){
  clearTimeout(expiry);drop();dropTerminal();endMs=null;spare?.terminate();spare=null;baking=null;
 }
 function noAhead(){
  const waiting=baking?.at===svg.dataset.at;
  disabled=true;stopAhead();
  if(waiting)request();
 }
 const bodyIds=points.map(dot=>dot.dataset.body),coordinates=new WeakMap(),projected=new WeakMap();
 function geometry(state,at,w,h,d){
  const selected=select.value,positions=state?.time?.toISOString()===at?state.hz:null;
  const cached=positions&&projected.get(positions);
  if(cached&&cached.at===at&&cached.w===w&&cached.h===h&&cached.d===d&&
     cached.selected===selected&&cached.fraction===state.fraction&&
     (selected||cached.yaw===yaw&&cached.pitch===pitch))return cached;
  let bodies=positions&&coordinates.get(positions);
  if(!bodies){
   let complete=true;
   bodies=bodyIds.map((body,i)=>{
    const h=positions?.[body];
    if(!h)complete=false;
    return {body,az:h?.azimuth??+points[i].dataset.az,alt:h?.altitude??+points[i].dataset.alt,label:names[i]};
   });
   if(complete)coordinates.set(positions,bodies);
  }
  const target=bodies.find(p=>p.body===selected);
  const frame={at,w,h,d,yaw:target?.az??yaw,pitch:target?.alt??pitch,selected,points:bodies,directions:cardinals,fraction:state?.fraction};
  if(positions&&coordinates.has(positions))projected.set(positions,frame);
  return frame;
 }
 function same(a,b){
  return a===b||a.at===b.at&&a.selected===b.selected&&a.yaw===b.yaw&&a.pitch===b.pitch&&
   a.w===b.w&&a.h===b.h&&a.d===b.d&&a.fraction===b.fraction&&
   a.points.every((p,i)=>p.az===b.points[i].az&&p.alt===b.points[i].alt);
 }
 function prepare(){
  if(!chart.isConnected){off();return;}
  if(!worker||disabled||baking||!boxWidth||!boxHeight||drag||!active||!visible||
     !panel.open||document.hidden||!canvas.isConnected)return;
  const live=window.NRSkyLive,state=live?.snapshot();
  if(!state?.loc||state.time.toISOString()!==svg.dataset.at)return;
  const covered=coversBase()&&Number.isFinite(endMs);
  if(covered&&terminal&&terminal.ms===endMs)return;
  const next=live.nextFrame?.(state.loc,covered?endMs-1:+state.time);
  if(!next?.hz||+next.time<=+state.time||(covered&&+next.time!==endMs))return;
  const d=Math.min(devicePixelRatio||1,2);
  let future=geometry(next,next.time.toISOString(),boxWidth,boxHeight,d);
  let finalFrame=+next.time===endMs;
  if(ready&&same(future,ready.frame)){
   if(finalFrame||!Number.isFinite(endMs)||!Number.isFinite(window.SRSkyTime?.playbackTime?.(endMs)))return;
   const last=live.nextFrame(state.loc,endMs-1);
   if(!last?.hz||+last.time!==endMs)return;
   future=geometry(last,last.time.toISOString(),boxWidth,boxHeight,d);
   finalFrame=true;
  }
  if(finalFrame&&terminal&&same(future,terminal.frame))return;
  if(pending&&same(future,pending))return;
  if(finalFrame)dropTerminal();else drop();
  try{
   if(!spare){
    const w=spare=new Worker(source);
    w.onerror=e=>{if(w===spare){e.preventDefault();noAhead();}};
    w.onmessageerror=()=>{if(w===spare)noAhead();};
    w.onmessage=({data})=>{
     if(w!==spare||!baking){data?.close?.();return;}
     clearTimeout(expiry);
     const frame=baking;baking=null;
     if(!active||!panel.open||!canvas.isConnected||frame.at<svg.dataset.at||shown&&same(shown,frame)){
      data.close();scheduleAhead();return;
     }
     if(endMs!==null&&Date.parse(frame.at)===endMs){
      terminal={frame,image:data,ms:endMs};
      // Prepare the caption together with the exact endpoint bitmap.
      stopLabel={yaw:frame.yaw,pitch:frame.pitch,value:formatLabel(frame.yaw,frame.pitch)};
     }
     else{drop();ready={frame,image:data};}
     if(frame.at===svg.dataset.at)flush();
     else if(ready?.frame===frame&&!terminal&&endMs!==null)scheduleAhead();
    };
   }
   baking=future;spare.postMessage(future);expiry=setTimeout(noAhead,2500);
  }catch{noAhead();}
 }
 function blit(data){
  if(canvas.width!==data.width)canvas.width=data.width;
  if(canvas.height!==data.height)canvas.height=data.height;
  if(bitmap)bitmap.transferFromImageBitmap(data);
  else{ctx.resetTransform();ctx.drawImage(data,0,0);}
  baseOpaque=true;
 }
 // Expose the worker layer under the base without changing the DOM.
 function clearBase(){
  if(onTop)return;
  let cleared=false;
  if(bitmap){
   // A null bitmap resets the output to transparent black at the canvas size.
   try{bitmap.transferFromImageBitmap(null);cleared=true;}catch{}
   if(!cleared){
    try{
     const blank=new OffscreenCanvas(canvas.width||1,canvas.height||1);
     blank.getContext('2d');
     bitmap.transferFromImageBitmap(blank.transferToImageBitmap());cleared=true;
    }catch{}
   }
  }else{ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);cleared=true;}
  if(cleared){baseOpaque=false;shown=null;return;}
  // No transparent base on this engine: keep the worker layer above it, as before.
  onTop=true;if(overlay)overlay.style.zIndex='2';
 }
 function present(frame,data){
  blit(data);display(frame);
 }
 function presentTerminal(loc,at){
  if(!terminal||at!==endMs||!active||!visible||drag||document.hidden||
     !panel.open||!canvas.isConnected||!boxWidth||!boxHeight)return false;
  try{
   const last=window.NRSkyLive?.nextFrame?.(loc,at-1);
   if(!last?.hz||+last.time!==at||!bodyIds.every(id=>last.hz[id]))return false;
   const frame=geometry(last,last.time.toISOString(),boxWidth,boxHeight,Math.min(devicePixelRatio||1,2));
   if(!same(frame,terminal.frame))return false;
   blit(terminal.image);shown=null;early=frame;
   queueMicrotask(()=>{if(early===frame){early=null;request();}});
   dropTerminal();drop();return true;
  }catch{fallback();return false;}
 }
 function reset(){
  canvas.srDomeMotion=null;
  stopAhead();shown=null;early=null;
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
     if(active&&panel.open&&visible&&boxWidth&&boxHeight&&canvas.isConnected&&frame.at===svg.dataset.at&&!coversBase()){
      if((!shown||!same(shown,frame))&&same(frame,geometry(window.NRSkyLive?.snapshot(),svg.dataset.at,
         boxWidth,boxHeight,Math.min(devicePixelRatio||1,2))))present(frame,data);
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
 function draw(forceLocal=false){
  raf=0;dirty=false;
  if(!active||!panel.open||!canvas.isConnected||!visible||document.hidden)return;
  // Do not synchronously lay out the page after mounting the stage.
  // ResizeObserver supplies the first nonzero dimensions before painting.
  const w=boxWidth,h=boxHeight,d=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return;
  const state=window.NRSkyLive?.snapshot(),at=svg.dataset.at;
  if(running&&state?.hz&&+state.time!==endMs&&state.time.toISOString()===at&&coversBase()){
   const selected=select.value,target=state.hz[selected];
   if(!selected||Number.isFinite(target?.azimuth)&&Number.isFinite(target.altitude)){
    if(selected){yaw=target.azimuth;pitch=target.altitude;}
    updateLabel({yaw,pitch});scheduleAhead();return;
   }
  }
  const frame=geometry(state,at,w,h,d);
  yaw=frame.yaw;pitch=frame.pitch;
  if(coversBase()&&Date.parse(frame.at)!==endMs){
   updateLabel(frame);scheduleAhead();return;
  }
  if(running&&canvas.srDomeMotion)stopMotion();
  if(shown&&same(shown,frame)){if(held)display(frame);return;}
  if(terminal&&same(terminal.frame,frame)){
   try{present(frame,terminal.image);dropTerminal();drop();return;}
   catch{failed=true;reset();}
  }
  if(forceLocal!==true&&baking&&same(baking,frame)&&Date.parse(frame.at)!==endMs)return;
  if(ready&&same(ready.frame,frame)){
   try{present(frame,ready.image);drop();scheduleAhead();return;}
   catch{failed=true;reset();}
  }
  if(ready&&ready.frame.at<=frame.at)drop();
  if(forceLocal===true){localPaint(frame);return;}
  if(pending){dirty=!same(pending,frame);scheduleAhead();return;}
  if(worker){
   try{
    pending=frame;worker.postMessage(frame);
    timer=setTimeout(fallback,2500);scheduleAhead();return;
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
  baseOpaque=true;
  display(frame);
 }
 function display(frame){
  if(settleTimer){clearTimeout(settleTimer);settleTimer=0;}
  shown=frame;
  if(canvas.dataset.at!==frame.at)canvas.dataset.at=frame.at;
  releaseHeld();if(retired&&baseOpaque){retired.remove();retired=null;}updateLabel(frame);
  // Hide the worker layer in the same commit as the exact opaque base, so no
  // motion pixel shows under the base's antialiased rounded edge.
  if(overlay&&baseOpaque&&!running&&!onTop&&overlay.style.opacity!=='0')overlay.style.opacity='0';
 }
 let labelYaw,labelPitch,labelValue,stopLabel;
 function formatLabel(yaw,pitch){
  return words[2]+' '+number.format((Math.round(yaw*10)%3600)/10)+'° · '+words[3]+' '+number.format(pitch)+'°';
 }
 function updateLabel({yaw,pitch}){
  if(yaw===labelYaw&&pitch===labelPitch&&out.firstChild?.data===labelValue)return;
  const val=stopLabel&&Object.is(yaw,stopLabel.yaw)&&Object.is(pitch,stopLabel.pitch)?stopLabel.value:formatLabel(yaw,pitch);
  labelYaw=yaw;labelPitch=pitch;labelValue=val;
  if(out.firstChild?.nodeType===3){if(out.firstChild.data!==val)out.firstChild.data=val;}
  else out.textContent=val;
 }
 function turn(x,y){
  stopMotion();dropTerminal();
  select.value='';yaw=wrap(yaw+x);pitch=limit(pitch+y);request();
 }
 function release(){drag=null;canvas.style.cursor='grab';}
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  stopMotion();canvas.setPointerCapture(e.pointerId);drag=e;canvas.style.cursor='grabbing';
 };
 canvas.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.pointerId)return;
  const k=80/Math.max(1,boxWidth||canvas.clientWidth);
  turn((drag.clientX-e.clientX)*k,(e.clientY-drag.clientY)*k);drag=e;
 };
 canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=release;
 canvas.onkeydown=e=>{
  const v={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,5],ArrowDown:[0,-5]}[e.key];
  if(v){e.preventDefault();turn(...v);}
 };
 select.onchange=()=>{stopMotion();dropTerminal();request();};
 const observer=new MutationObserver(flush),size=new ResizeObserver(entries=>{
  const rect=entries.at(-1)?.contentRect;
  if(!active||!rect)return;
  const width=Math.round(rect.width),height=Math.round(rect.height);
  if(width===boxWidth&&height===boxHeight)return;
  stopMotion();dropTerminal();boxWidth=width;boxHeight=height;
  if(width&&height)flush();
 }),view=new IntersectionObserver(rows=>{visible=rows.at(-1).isIntersecting;if(!visible)stopMotion();request();});
 // Keep one shared clock. Return it before the details become inaccessible.
 const host=panel.closest('[data-sky-live]');
 const dockClock=()=>{
  const clock=host?.querySelector('.sr-time-controls');
  if(!clock||!host.contains(chart))return;
  if(active&&panel.open){
   if(clock.parentElement===host)stage.after(clock);
  }else if(clock.parentElement===chart)host.querySelector(':scope > .nr-sl-summary')?.after(clock);
 };
 function off(){
  panel.removeEventListener('toggle',dockClock);
  active=false;dockClock();
  clearTimeout(settleTimer);settleTimer=0;
  if(window.SRPresentTerminal===presentTerminal)delete window.SRPresentTerminal;
  window.removeEventListener('resize',dropTerminal);
  window.removeEventListener('sr:sky-buffer',scheduleAhead);
  ahead?.port1.close();ahead?.port2.close();ahead=null;scheduled=false;
  document.removeEventListener('visibilitychange',stopMotion);document.removeEventListener('visibilitychange',wake);
  panel.removeEventListener('toggle',stopMotion);
  closeMotion();releaseHeld();retired?.remove();retired=null;
  window.removeEventListener('sr:sky-motion-sample',scheduleAhead);
  window.removeEventListener('sr:sky-time',onClock);reduced.removeEventListener('change',stopMotion);
  reset();
  observer.disconnect();size.disconnect();boxWidth=boxHeight=0;view.disconnect();cancelAnimationFrame(raf);raf=0;release();
  svg.removeAttribute('data-dome-active');
  window.NRSkyLive?.restoreFlat?.(svg);
  stage.remove();out.remove();help.remove();svg.style.display='';if(copy)copy.style.display='';
  select.hidden=true;mode.textContent='3D';mode.setAttribute('aria-label','3D · '+words[0]);mode.setAttribute('aria-pressed','false');
 }
 mode.setAttribute('aria-pressed','false');
 // Prevent WebKit scrolling main before mouseup.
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
  window.addEventListener('sr:sky-buffer',scheduleAhead);
  window.SRPresentTerminal=presentTerminal;
  window.addEventListener('resize',dropTerminal);
  document.addEventListener('visibilitychange',stopMotion);document.addEventListener('visibilitychange',wake);
  panel.addEventListener('toggle',stopMotion);
  window.addEventListener('sr:sky-motion-sample',scheduleAhead);
  window.addEventListener('sr:sky-time',onClock);reduced.addEventListener('change',stopMotion);
  openWorker();warmMotion();stage.append(out);chart.append(stage,help);dockClock();panel.addEventListener('toggle',dockClock);size.observe(canvas);view.observe(canvas);
  if(!select.value){
   const first=points.find(p=>+p.dataset.alt>0);
   if(first)select.value=first.dataset.body;
  }
  observer.observe(svg,{attributes:true,attributeFilter:['data-at']});request();
 };
 dispose=()=>{off();bar.remove();};
},true);
})();
