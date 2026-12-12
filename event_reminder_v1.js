'use strict';
// FP579: a local reminder 15 minutes before the sky moment opened from an event.
// No server: the page schedules the notification while it stays open, and re-arms after a reload.
(function(root){
 const KEY='sr_event_reminder_v1', MOMENT='skyAt', LEAD=15*60000, MAX=24*3600000, LATE=60000;
 const copy={
  androidRequired:['Відкрийте Android-модуль SkyRhythm і поверніться в «Небо».','Open the SkyRhythm Android companion, then return to Sky.','Abre el módulo de Android de SkyRhythm y vuelve al Cielo.','Ouvrez le module Android SkyRhythm, puis revenez au Ciel.'],
  android:['Системне нагадування Android','Android system reminder','Recordatorio del sistema Android','Rappel système Android'],
  skyEvent:['Подія неба','Sky event','Evento del cielo','Événement céleste'],
  set:['Нагадати за 15 хв · {t}','Remind me 15 min before · {t}','Recordar 15 min antes · {t}','Rappel 15 min avant · {t}'],
  replace:['Замінити нагадування о {old} на {t}','Replace the {old} reminder with {t}','Cambiar el recordatorio de las {old} a las {t}','Remplacer le rappel de {old} par {t}'],
  changed:['Нагадування змінилося. Перевірте час і повторіть дію.','The reminder changed. Check the time and try again.','El recordatorio cambió. Comprueba la hora e inténtalo de nuevo.','Le rappel a changé. Vérifiez l’heure et réessayez.'],
  confirmAfterGrant:['Дозвіл надано. Щоб підтвердити нагадування о {t}, натисніть кнопку ще раз.','Permission granted. Press the button again to confirm the reminder for {t}.','Permiso concedido. Pulsa de nuevo el botón para confirmar el recordatorio de las {t}.','Autorisation accordée. Appuyez de nouveau sur le bouton pour confirmer le rappel de {t}.'],
  missed:['Нагадування о {t} пропущено.','The {t} reminder was missed.','Se perdió el recordatorio de las {t}.','Le rappel de {t} a été manqué.'],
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
 const t=(k,v={})=>copy[k][lang()].replace(/\{(\w+)\}/g,(_,x)=>v[x]??'');
 let memoryOnly;
 const record=()=>{if(memoryOnly!==undefined)return memoryOnly;try{return JSON.parse(root.localStorage.getItem(KEY));}catch(_){return null;}};
 const read=()=>{const saved=record();return saved?.status==='missed'?null:saved;};
 const mirror=value=>{
  try{
   if(value)root.localStorage.setItem(KEY,JSON.stringify(value));
   else root.localStorage.removeItem(KEY);
   memoryOnly=undefined;
  }catch(_){memoryOnly=value;}
 };
 // IndexedDB serializes read/write transactions on this store across all tabs. A
 // localStorage read followed by setItem does not provide a compare-and-set operation.
 let opening;
 function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
   const request=root.indexedDB.open('sr-event-reminders',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('reminders');
   request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
   request.onerror=()=>reject(request.error);
  }).catch(error=>{opening=null;throw error;});
  return opening;
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function transaction(db,mode,readCurrent){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('reminders',mode),store=tx.objectStore('reminders'),request=store.get(KEY);
   let result;
   request.onsuccess=()=>{result=readCurrent(request.result,store);};
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(tx.error||new Error('Reminder transaction aborted'));
  });
 }
 // Read the latest committed value while the read lock is held. A late callback
 // must not restore an older mirror. Undefined means a pre-upgrade localStorage slot.
 async function refreshMirror(){
  const db=await database();
  await transaction(db,'readonly',value=>{
   if(value!==undefined&&!same(record(),value))mirror(value);
  });
 }
 async function change(expected,next){
  try{
   const db=await database();
   const applied=await transaction(db,'readwrite',(value,store)=>{
    const current=value===undefined?record():value;
    if(!same(current,expected))return false;
    store.put(next,KEY);
    return true;
   });
   await refreshMirror();
   if(!applied)say(t('changed'));
   return applied;
  }catch(_){say(t('storage'));return false;}
 }
 const clock=(ms,zone)=>new Intl.DateTimeFormat(root.NRLocale?.locale||'uk-UA',{timeZone:zone||'Europe/Kyiv',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
 const androidKey='sr_android_reminders_enabled_v1';
 const publicAndroid=root.location.origin==='https://nikolaevkirill-commits.github.io'&&
  root.location.pathname.startsWith('/g-index/')&&!root.GINDEX_PLAY_CHANNEL;
 const localAndroid=root.location.hostname==='127.0.0.1'&&root.location.port==='52679';
 const androidDevice=/Android/i.test(root.navigator.userAgent);
 function androidEnabled(){
  if(!androidDevice)return false;
  if(localAndroid)return true;
  if(!publicAndroid)return false;
  try{return root.localStorage.getItem(androidKey)==='1';}catch(_){return false;}
 }
 function registerAndroid(){
  if(!publicAndroid||!androidDevice)return;
  const url=new URL(root.location.href);
  if(url.searchParams.get('androidReminder')!=='1')return;
  try{
   root.localStorage.setItem(androidKey,'1');
   url.searchParams.delete('androidReminder');
   root.history.replaceState(root.history.state,'',url);
  }catch(_){}
 }
 let timer=0, host=null, state=null, restoring=false, announcedMiss=null, lastStatus='', controlsObserver=null;
 let permissionReview=null;
 function restoreMoment(){
  const url=new URL(root.location.href), instant=url.searchParams.get(MOMENT);
  if(url.hash!=='#panch'||!instant)return;
  const at=Date.parse(instant);
  if(restoring||!Number.isFinite(at)||new Date(at).toISOString()!==instant||!root.SRSkyTime?.selectMoment)return;
  restoring=true;
  try{
   if(root.SRSkyTime.selectMoment(instant)){
    url.searchParams.delete(MOMENT);
    root.history.replaceState(root.history.state,'',url);
   }
  }finally{restoring=false;}
 }
 function nativeDestination(){
  const event=root.SRLastSkyEvent;
  const label=event&&Date.parse(event.at)===state.at&&samePlace(event.loc,state.loc)?event.label:t('skyEvent');
  const params=new URLSearchParams({at:String(state.at),title:label,origin:publicAndroid?'public':'local'});
  const fallback=new URL(destination(state.at),root.location.href);
  fallback.searchParams.set('androidReminderHelp','1');
  return 'intent://set/?'+params+'#Intent;scheme=skyrhythm-reminder;package=com.neborythm.reminders;S.browser_fallback_url='+
   encodeURIComponent(fallback.href)+';end';
 }
 function destination(at){
  const query=new URLSearchParams();
  if(root.GINDEX_PLAY_CHANNEL)query.set('channel','play');
  query.set(MOMENT,new Date(at).toISOString());
  return './?'+query+'#panch';
 }
 async function markMissed(saved){
  await change(saved,{status:'missed',at:saved.at,zone:saved.zone});
  paint();
 }
 function arm(){
  root.clearTimeout(timer);timer=0;
  const saved=read();
  if(!saved||!Number.isFinite(saved.at)||typeof saved.token!=='string')return;
  const wait=saved.at-LEAD-Date.now();
  if(wait < -LATE){markMissed(saved);return;}
  if(wait>MAX){void change(saved,null);return;}
  if(root.Notification?.permission==='granted')timer=root.setTimeout(()=>fire(saved),Math.max(0,wait));
 }
 async function fire(saved){
  timer=0;
  if(read()?.token!==saved.token)return;
  const remaining=saved.at-LEAD-Date.now();
  if(remaining>0){arm();return;}
  if(remaining< -LATE||root.Notification?.permission!=='granted'){markMissed(saved);paint();return;}
  const url=destination(saved.at);
  const options={body:t('body',{e:saved.label}),tag:'skyrhythm-event-'+saved.at,data:{url}};
  try{
   const registration=await root.navigator.serviceWorker?.getRegistration?.();
   if(read()?.token!==saved.token)return;
   if(Date.now()>saved.at-LEAD+LATE||root.Notification?.permission!=='granted'){markMissed(saved);paint();return;}
   if(!await change(saved,null))return;
   if(registration)await registration.showNotification(t('title'),options);
   else {
    const notification=new root.Notification(t('title'),options);
    notification.onclick=()=>{notification.close();root.location.assign(url);};
   }
   say(t('shown'));
  }catch(_){
   if(read()?.token===saved.token)markMissed(saved);
   else if(!record())await change(null,{status:'missed',at:saved.at,zone:saved.zone});
   say(t('denied'));
  }
  paint();
 }
 function say(text){permissionReview=null;lastStatus=text;paint();}
 function samePlace(a,b){return a?.lat===b?.lat&&a?.lon===b?.lon&&a?.zone===b?.zone;}
 let displayed=null;
 async function toggle(event){
  const intent=event.currentTarget.reminderIntent||displayed;
  event.currentTarget.reminderIntent=null;
  if(!intent||intent.at!==state?.at){say(t('changed'));return;}
  const expected=intent.record,saved=expected?.status==='missed'?null:expected,selected=state;
  if(saved&&selected&&saved.at===selected.at){
   if(!await change(expected,null))return;
   arm();say(t('cancelled'));paint();return;
  }
  if(!('Notification' in root)){say(t('unsupported'));return;}
  let permission=root.Notification.permission;
  if(permission==='default'){
   try{permission=await root.Notification.requestPermission();}catch(_){say(t('denied'));return;}
   if(permission!=='granted'){say(t('denied'));return;}
   // The permission prompt may outlive a change in another tab. Its return must never
   // write a reminder, even when this renderer still sees the old localStorage value.
   permissionReview={token:saved?.token,at:selected?.at};
   lastStatus='';paint();return;
  }
  if(permission!=='granted'){say(t('denied'));return;}
  const current=state;if(!current||current.at!==selected?.at||current.at-LEAD<=Date.now()||current.at-Date.now()>=MAX)return paint();
  const last=root.SRLastSkyEvent;
  const label=last&&Date.parse(last.at)===current.at&&samePlace(last.loc,current.loc)?last.label+' · '+clock(current.at,current.zone):t('generic',{t:clock(current.at,current.zone)});
  const next={at:current.at,zone:current.zone,label,token:root.crypto.randomUUID()};
  if(!await change(expected,next))return;
  arm();say(t('armed',{t:clock(current.at-LEAD,current.zone)}));paint();
 }
 function paint(){
  const saved=record(), missed=saved?.status==='missed'&&Number.isFinite(saved.at);
  const missedText=missed?t('missed',{t:clock(saved.at-LEAD,saved.zone)}):'';
  if(missed&&!document.hidden&&!document.querySelector('#nrRoute-panch.active')&&
    typeof root.showToast==='function'&&announcedMiss!==saved.at){
   announcedMiss=saved.at;root.showToast(missedText);
  }
  if(!host)return;
  const button=host.querySelector('button'), status=host.querySelector('[data-reminder-status]');
  const native=host.querySelector('[data-android-reminder]');
  const pending=missed?null:saved;
  const usable=state&&state.at-LEAD>Date.now()&&state.at-Date.now()<MAX;
  const mine=!!(pending&&state&&pending.at===state.at);
  host.hidden=!usable&&!mine&&!missed;
  button.hidden=!usable&&!mine;
  if(native){
   native.hidden=!usable;
   if(usable){native.textContent=t('android');native.href=nativeDestination();}
   else native.removeAttribute('href');
  }
  let message=missedText||lastStatus;
  if(!missedText&&permissionReview&&state){
   message=permissionReview.token===pending?.token&&permissionReview.at===state.at
    ?t('confirmAfterGrant',{t:clock(state.at-LEAD,state.zone)}):t('changed');
  }
  if(status.textContent!==message)status.textContent=message;
  if(button.hidden)return;
  displayed={record:saved,at:state.at};
  const target=clock(mine?state.at:state.at-LEAD,state.zone);
  button.textContent=mine?t('cancel',{t:target}):pending?
   t('replace',{t:target,old:clock(pending.at-LEAD,pending.zone)}):t('set',{t:target});
  button.setAttribute('aria-pressed',String(mine));
 }
 function mount(){
  const controls=document.querySelector('#nrRoute-panch [data-sky-live] .sr-time-controls');
  if(!controls)return null;
  if(host?.isConnected&&host.previousElementSibling===controls)return host;
  host=document.createElement('div');host.dataset.eventReminder='';host.hidden=true;
  const button=document.createElement('button');button.type='button';button.onclick=toggle;
  // Keep the intent shown when the gesture starts, even if a storage event
  // repaints the button between pointerdown/keydown and click.
  button.onpointerdown=()=>{button.reminderIntent=displayed;};
  button.onpointercancel=button.onblur=()=>{button.reminderIntent=null;};
  button.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')button.reminderIntent=displayed;};
  const status=document.createElement('small');status.dataset.reminderStatus='';status.setAttribute('role','status');
  host.append(button,status);
  if(androidEnabled()){
   const native=document.createElement('a');
   native.dataset.androidReminder='';
   native.hidden=true;
   host.append(native);
  }
  controls.after(host);
  return host;
 }
 function prepareControls(){
  if(mount()){
   controlsObserver?.disconnect();controlsObserver=null;
  }else if(state&&!controlsObserver&&document.body){
   controlsObserver=new MutationObserver(()=>{
    if(!mount())return;
    controlsObserver.disconnect();controlsObserver=null;paint();
   });
   controlsObserver.observe(document.body,{childList:true,subtree:true});
  }
 }
 root.addEventListener('sr:sky-time',event=>{
  const s=event.detail;
  state=s&&s.mode==='selected'&&Number.isFinite(s.at)?{at:Math.round(s.at),zone:s.zone,loc:s.loc}:null;
  prepareControls();
  restoreMoment();
  paint();
 });
 root.addEventListener('storage',event=>{if(event.key===KEY||event.key===null){arm();paint();}});
 const refreshCommitted=()=>refreshMirror().then(()=>{arm();paint();}).catch(()=>{});
 const resume=()=>{prepareControls();restoreMoment();arm();paint();refreshCommitted();};
 root.addEventListener('pageshow',resume);
 root.addEventListener('hashchange',restoreMoment);
 document.addEventListener('DOMContentLoaded',resume,{once:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume();});
 registerAndroid();
 if(new URL(root.location.href).searchParams.get('androidReminderHelp')==='1')lastStatus=t('androidRequired');
 restoreMoment();
 arm();
 refreshCommitted();
 root.SREventReminder=Object.freeze({pending:read});
})(window);
