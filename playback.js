// Classic worker helper. Deadlines are expressed on the document's monotonic
// timeline. Keep the lead bounded, even if a background tab resumes late.
(()=>{
 'use strict';
 let timer=0;
 self.playbackQueue=(plan,emit)=>{
  clearTimeout(timer);timer=0;
  if(!plan)return;
  const {from,end,length,step,period,origin,started,after}=plan;
  const at=i=>Math.min(end,Math.round(from+i*step*length/period));
  const elapsed=()=>performance.timeOrigin-origin+performance.now()-started;
  let cursor=after;
  function produce(){
   // After a late timer or a resumed tab, skip passed instants but keep the current one.
   cursor=Math.max(cursor,Math.floor(elapsed()/step)-1);
   const times=[];
   // The exact endpoint is already part of the urgent priming batch.
   while(times.length<6){
    const instant=at(++cursor);
    if(instant>=end)break;
    times.push(instant);
   }
   if(times.length)emit(times);
   if(at(cursor+1)<end){
    // At steady state this keeps six to twelve samples available. Yield
    // between chunks so a new selection can cancel even a late producer.
    timer=setTimeout(produce,Math.max(0,(cursor-6)*step-elapsed()));
   }
  }
  produce();
 };
})();
