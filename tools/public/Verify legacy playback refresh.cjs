'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
for(const file of ['core_runtime_v1.js','preview-v4/core_runtime_v1.js']){
 const src=fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8');
 const start=src.indexOf('function createLegacyPlaybackRefresh('),end=src.indexOf('var legacyPlaybackRefresh;',start);
 assert(start>=0&&end>start);
 const handlers=new Map(),timers=new Map(),paints=[];
 const events={addEventListener(name,fn){handlers.set(name,fn);}};
 const nodes={older:{closest:()=>true},visible:{closest:()=>null}};
 const doc={...events,hidden:false,getElementById:id=>nodes[id]};
 const loc={hash:'#panch'};let next=0,receipt=0,shared=0;
 const context={window:events,document:doc,location:loc,setTimeout:fn=>(timers.set(++next,fn),next),clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(src.slice(start,end),context);
 // Loading must not block a forced pre-shell flush or duplicate a receipt.
 for(const early of [false,true]){
  doc.readyState='loading';
  let calls=0;
  context.createLegacyPlaybackRefresh(()=>calls++);
  handlers.get('gindex:consumer-ready')();
  handlers.get('gindex:consumer-ready')();
  assert.equal(timers.size,0);
  if(early)handlers.get('beforeprint')();
  assert.equal(calls,early?1:0);
  doc.readyState='interactive';
  handlers.get('DOMContentLoaded')();
  assert.equal(timers.size,early?0:1);
  for(const fn of timers.values())fn();
  timers.clear();
  assert.equal(calls,1);
  handlers.clear();
 }
 const paint=id=>{if(!queue.defer(id,()=>paint(id)))paints.push(id+':'+shared);};
 const queue=context.createLegacyPlaybackRefresh(()=>{shared=receipt;paint('older');paint('visible');});
 const emit=(name,detail)=>handlers.get(name)({detail});
 const commit=()=>{receipt++;emit('gindex:consumer-ready');};
 const tick=()=>{const jobs=[...timers.values()];timers.clear();jobs.forEach(job=>job());};
 const play=()=>emit('sr:sky-time',{mode:'playing'});
 const pause=()=>emit('sr:sky-time',{mode:'selected'});
 play();commit();tick();commit();tick();assert.equal(shared,2);assert.deepEqual(paints,['visible:1','visible:2']);
 pause();pause();assert.deepEqual(paints,['visible:1','visible:2','older:2']);
 play();commit();tick();commit();handlers.get('toggle')({target:{open:true,matches:()=>true}});tick();
 assert.equal(shared,4);assert.deepEqual(paints.slice(-3),['visible:3','older:4','visible:4']);
 play();commit();tick();loc.hash='#forecast';emit('hashchange');assert.equal(paints.at(-1),'older:5');
 loc.hash='#today';play();commit();tick();doc.hidden=true;emit('visibilitychange');assert.equal(paints.at(-1),'older:6');
 doc.hidden=false;play();commit();tick();emit('sr:sky-time',{mode:'now'});assert.equal(paints.at(-1),'older:7');
 let drawn=0;
 const group=context.createLegacyPlaybackRefresh(()=>{
   const draw=()=>{drawn++;};
   if(!group.defer('older',draw,['peer']))draw();
 });
 nodes.peer=nodes.older;
 play();commit();tick();commit();tick();assert.equal(drawn,0);
 handlers.get('toggle')({target:{open:true,matches:()=>false,contains:node=>node===nodes.peer}});
 assert.equal(drawn,1);
 commit();tick();nodes.peer=nodes.visible;commit();tick();assert.equal(drawn,2);
 pause();assert.equal(drawn,2);
 // Exercise the real state commit and deferred paint, including superseded receipts.
 const from=src.indexOf('function renderPanchanga(dateUTC){');
 const to=src.indexOf('\n}',from);
 assert(from>=0&&to>from);
 const cards=[],chips=[];
 Object.assign(context,{computePanchangaState:date=>({ctx:{date},pclOnly:date}),todayKyivStr:()=>'2026-11-01',
   _userLat:50,_userLon:30,renderPanchangaCard:state=>cards.push(state.ctx.date),
   renderHeroAstroLayer:()=>chips.push(context._lastPanchCtx.date)});
 vm.runInNewContext(src.slice(from,to+2),context);
 nodes.panchCard=nodes.older;
 context.legacyPlaybackRefresh=context.createLegacyPlaybackRefresh(()=>context.renderPanchanga(receipt));
 play();commit();tick();commit();tick();
 assert.equal(context._lastPanchCtx.pclTotal,receipt);
 assert.deepEqual(chips,[receipt-1,receipt]);
 assert.deepEqual(cards,[]);
 pause();assert.deepEqual(cards,[receipt]);
 nodes.panchCard=nodes.visible;play();commit();tick();
 assert.deepEqual(cards,[receipt-1,receipt]);pause();
 // Browser queue: show pause before hidden work, drain incrementally,
 // flush on demand, cancel old callbacks on restart and keep latest receipt.
 const frames=[];events.requestAnimationFrame=fn=>frames.push(fn);
 let latest=0;const seen=[];
 const browserQueue=context.createLegacyPlaybackRefresh(()=>{
   const value=++latest;
   for(const id of ['older','peer']){
     const draw=()=>seen.push(id+value);
     if(!browserQueue.defer(id,draw))draw();
   }
 });
 nodes.peer=nodes.older;
 const frame=()=>{for(const fn of frames.splice(0))fn();};
 play();commit();tick();pause();assert.deepEqual(seen,[]);
 frame();tick();assert.deepEqual(seen,[]);
 frame();tick();assert.deepEqual(seen,['older1']);
 frame();tick();assert.deepEqual(seen,['older1','peer1']);
 play();commit();tick();pause();frame();play();frame();tick();assert.equal(seen.length,2);
 commit();tick();pause();frame();
 handlers.get('toggle')({target:{open:true,matches:()=>true}});
 frame();tick();assert.deepEqual(seen,['older1','peer1','older3','peer3']);
 assert(src.includes("legacyPlaybackRefresh?.defer('twentysevenContent',draw27dTable)"));
 assert(src.includes("window.scrollAndHighlight27d = function(ds){\n  legacyPlaybackRefresh?.flush();")||src.includes("window.scrollAndHighlight27d = function(ds){\r\n  legacyPlaybackRefresh?.flush();"));
}
console.log('PASS legacy playback: current state, visible/hidden painting, receipts, pause/end, opening details, navigation, background and restart.');
