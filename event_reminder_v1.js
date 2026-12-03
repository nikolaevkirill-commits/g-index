'use strict';
// FP579: a local reminder 15 minutes before the sky moment opened from an event.
// No server: the page schedules the notification while it stays open, and re-arms after a reload.
(function(root){
 const KEY='sr_event_reminder_v1', MOMENT='skyAt', LEAD=15*60000, MAX=24*3600000, LATE=60000;
 const copy={
  set:['Нагадати за 15 хв · {t}','Remind me 15 min before · {t}','Recordar 15 min antes · {t}','Rappel 15 min avant · {t}'],
  cancel:['Скасувати нагадування на {t}','Cancel the reminder for {t}','Cancelar el recordatorio de las {t}','Annuler le rappel de {t}'],
  armed:['Нагадування о {t}. Залиште застосунок відкритим.','Reminder at {t}. Keep the app open.','Recordatorio a las {t}. Mantén la app abierta.','Rappel à {t}. Gardez l’application ouverte.'],
  unsupported:['Цей браузер не підтримує сповіщення.','This browser does not support notifications.','Este navegador no admite notificaciones.','Ce navigateur ne prend pas en charge les notifications.'],
  denied:['Сповіщення не дозволені в налаштуваннях браузера.','Notifications are blocked in browser settings.','Las notificaciones están bloqueadas en el navegador.','Les notifications sont bloquées dans le navigateur.'],
  storage:['Не вдалося зберегти нагадування.','Could not save the reminder.','No se pudo guardar el recordatorio.','Impossible d’enregistrer le rappel.'],
  cancelled:['Нагадування скасовано.','Reminder cancelled.','Recordatorio cancelado.','Rappel annulé.'],
  shown:['Сповіщення передано системі.','Notification handed to the system.','Notificación enviada al sistema.','Notification transmise au système.'],
  title:['SkyRhythm · небо','SkyRhythm · sky','SkyRhythm · cielo','SkyRhythm · ciel'],
  body:['За 15 хв: {e}','In 15 min: {e}','En 15 min: {e}','Dans 15 min : {e}'],
  generic:['подія неба о {t}','sky event at {t}','evento del cielo a las {t}','événement céleste à {t}'],
 };
 const lang=()=>Math.max(0,['uk','en','es','fr'].indexOf(root.NRLocale?.language||'uk'));
 const t=(k,v={})=>copy[k][lang()].replace(/\{(\w)\}/g,(_,x)=>v[x]??'');
 const read=()=>{try{return JSON.parse(root.localStorage.getItem(KEY));}catch(_){return null;}};
 const save=value=>{
  try{
   if(value)root.localStorage.setItem(KEY,JSON.stringify(value));
   else root.localStorage.removeItem(KEY);
   return true;
  }catch(_){return false;}
 };
 const clock=(ms,zone)=>new Intl.DateTimeFormat(root.NRLocale?.locale||'uk-UA',{timeZone:zone||'Europe/Kyiv',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
 let timer=0, host=null, state=null;
 function restoreMoment(){
  const url=new URL(root.location.href), instant=url.searchParams.get(MOMENT);
  if(url.hash!=='#panch'||!instant)return;
  const at=Date.parse(instant);
  if(!Number.isFinite(at)||new Date(at).toISOString()!==instant||!root.SRSkyTime?.selectMoment(instant))return;
  url.searchParams.delete(MOMENT);
  root.history.replaceState(root.history.state,'',url);
 }
 function destination(at){
  const query=new URLSearchParams();
  if(root.GINDEX_PLAY_CHANNEL)query.set('channel','play');
  query.set(MOMENT,new Date(at).toISOString());
  return './?'+query+'#panch';
 }
 function arm(){
  root.clearTimeout(timer);timer=0;
  const saved=read();
  if(!saved||!Number.isFinite(saved.at)||typeof saved.token!=='string')return;
  const wait=saved.at-LEAD-Date.now();
  if(wait < -LATE||wait>MAX){save(null);return;}
  if(root.Notification?.permission==='granted')timer=root.setTimeout(()=>fire(saved),Math.max(0,wait));
 }
 async function fire(saved){
  timer=0;
  if(read()?.token!==saved.token)return;
  const remaining=saved.at-LEAD-Date.now();
  if(remaining>0){arm();return;}
  if(!save(null))return;
  if(remaining< -LATE){paint();return;}
  if(root.Notification?.permission!=='granted'){say(t('denied'));paint();return;}
  const url=destination(saved.at);
  const options={body:t('body',{e:saved.label}),tag:'skyrhythm-event-'+saved.at,data:{url}};
  try{
   const registration=await root.navigator.serviceWorker?.getRegistration?.();
   if(Date.now()>saved.at-LEAD+LATE){paint();return;}
   if(registration)await registration.showNotification(t('title'),options);
   else {
    const notification=new root.Notification(t('title'),options);
    notification.onclick=()=>{notification.close();root.location.assign(url);};
   }
   say(t('shown'));
  }catch(_){say(t('denied'));}
  paint();
 }
 function say(text){const s=host?.querySelector('[data-reminder-status]');if(s)s.textContent=text;}
 async function toggle(){
  const saved=read(), selected=state;
  if(saved&&selected&&saved.at===selected.at){
   if(!save(null)){say(t('storage'));return;}
   arm();say(t('cancelled'));paint();return;
  }
  if(!('Notification' in root)){say(t('unsupported'));return;}
  let permission=root.Notification.permission;
  if(permission==='default')permission=await root.Notification.requestPermission();
  if(permission!=='granted'){say(t('denied'));return;}
  const current=state;if(!current||current.at!==selected?.at||current.at-LEAD<=Date.now()||current.at-Date.now()>=MAX)return paint();
  const last=root.SRLastSkyEvent;
  const label=last&&Date.parse(last.at)===current.at?last.label+' · '+clock(current.at,current.zone):t('generic',{t:clock(current.at,current.zone)});
  const next={at:current.at,zone:current.zone,label,token:root.crypto.randomUUID()};
  if(!save(next)){say(t('storage'));return;}
  arm();say(t('armed',{t:clock(current.at-LEAD,current.zone)}));paint();
 }
 function paint(){
  if(!host)return;
  const button=host.querySelector('button'),saved=read();
  const usable=state&&state.at-LEAD>Date.now()&&state.at-Date.now()<MAX;
  host.hidden=!usable&&!(saved&&state&&saved.at===state.at);
  if(host.hidden)return;
  const mine=saved&&saved.at===state.at;
  button.textContent=t(mine?'cancel':'set',{t:clock(mine?state.at:state.at-LEAD,state.zone)});
  button.setAttribute('aria-pressed',String(!!mine));
 }
 function mount(){
  const controls=document.querySelector('#nrRoute-panch [data-sky-live] .sr-time-controls');
  if(!controls)return null;
  if(host?.isConnected&&host.previousElementSibling===controls)return host;
  host=document.createElement('div');host.dataset.eventReminder='';host.hidden=true;
  const button=document.createElement('button');button.type='button';button.onclick=toggle;
  const status=document.createElement('small');status.dataset.reminderStatus='';status.setAttribute('role','status');
  host.append(button,status);controls.after(host);
  return host;
 }
 root.addEventListener('sr:sky-time',event=>{
  const s=event.detail;
  state=s&&s.mode==='selected'&&Number.isFinite(s.at)?{at:Math.round(s.at),zone:s.zone}:null;
  if(!mount())return;
  paint();
 });
 root.addEventListener('storage',event=>{if(event.key===KEY||event.key===null){arm();paint();}});
 root.addEventListener('pageshow',()=>{arm();paint();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){arm();paint();}});
 restoreMoment();
 arm();
 root.SREventReminder=Object.freeze({pending:read});
})(window);
