(()=>{function update(hero){const score=hero.querySelector('.nr-o-score');if(!score||!hero.querySelector('.nr-o-verdict'))return;const raw=score.textContent.trim().replace('−','-'),value=/^[+-]?[0-3]$/.test(raw)?Number(raw):null;let scale=hero.querySelector('.nr-design-scale');if(!scale){scale=document.createElement('div');scale.className='nr-design-scale';scale.setAttribute('aria-hidden','true');const labels=document.createElement('div');labels.className='nr-design-scale-labels';labels.setAttribute('aria-hidden','true');labels.textContent='−3                 0                 +3';hero.querySelector('.nr-o-verdict').after(scale,labels)}for(let n=-3;n<=3;n++){let cell=scale.children[n+3];if(!cell){cell=document.createElement('span');cell.textContent=n>0?'+'+n:String(n).replace('-','−');scale.append(cell)}cell.classList.toggle('selected',value!==null&&n===value)}}
const watched=new Map(),parents=new Set(),dirty=new Set();
const selector='.nr-o-score,.nr-o-verdict,.nr-design-scale';
const parentObserver=new MutationObserver(watch);
let pending=false;
function schedule(hero){
 dirty.add(hero);
 if(pending)return;
 pending=true;
 requestAnimationFrame(()=>{
  pending=false;
  for(const node of dirty)if(node.isConnected)update(node);
  dirty.clear();
 });
}
function changed(records){
 for(const r of records){
  const target=r.target.nodeType===1?r.target:r.target.parentElement;
  const hero=target?.closest('.nr-o-hero');
  if(hero){
   if(target.closest('.nr-o-score,.nr-design-scale')||
      [...r.addedNodes,...r.removedNodes].some(node=>node.nodeType===1&&(node.matches(selector)||node.querySelector(selector))))schedule(hero);
   continue;
  }
  for(const node of r.addedNodes){
   if(node.nodeType!==1)continue;
   if(node.matches('.nr-o-hero'))schedule(node);
   else node.querySelectorAll('.nr-o-hero').forEach(schedule);
  }
 }
}
function watch(){
 for(const route of ['today','forecast','calendar']){
  const host=document.getElementById('nrRoute-'+route),previous=watched.get(route);
  if(previous?.host===host)continue;
  previous?.observer.disconnect();
  if(!host){watched.delete(route);continue;}
  if(host.parentElement&&!parents.has(host.parentElement)){
   parents.add(host.parentElement);
   parentObserver.observe(host.parentElement,{childList:true});
  }
  const observer=new MutationObserver(changed);
  observer.observe(host,{subtree:true,childList:true,characterData:true});
  watched.set(route,{host,observer});
  host.querySelectorAll('.nr-o-hero').forEach(update);
 }
}
document.addEventListener('nr:overview-rendered',watch);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch,{once:true});
watch();
})();
