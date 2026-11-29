const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const out=process.env.NR_REFLOW_EVIDENCE;
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((q,r)=>{const f=path.resolve(root,'.'+decodeURIComponent(new URL(q.url,'http://local').pathname));if(!f.startsWith(root+path.sep)){r.writeHead(403);return r.end()}fs.readFile(f,(e,data)=>{r.writeHead(e?404:200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(e?'':data)})});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(process.env.FP463_BROWSER?{executablePath:process.env.FP463_BROWSER}:{});const results=[];try{
for(const entry of ['classic.html','index.html'])for(const width of [320,390,430])for(const scale of [100,200]){
if(process.env.NR_REFLOW_CASE&&process.env.NR_REFLOW_CASE!==`${entry}:${width}:${scale}`)continue;
const context=await browser.newContext({viewport:{width,height:844},isMobile:true,serviceWorkers:'block',timezoneId:'Europe/Kyiv'});const p=await context.newPage();
await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
await p.goto('http://127.0.0.1:'+server.address().port+'/'+entry+'?channel=play#today',{waitUntil:'domcontentloaded',timeout:120000});
await p.waitForFunction(()=>{const e=document.querySelector('[data-overview="today"] .nr-o-score');return e?.checkVisibility()&&e.getBoundingClientRect().width>0;},null,{polling:50,timeout:60000});
await p.evaluate(()=>document.fonts.ready);
console.log('Reflow',entry,width,scale);
const original=await p.evaluate(()=>parseFloat(getComputedStyle(document.body).fontSize));
await p.addStyleTag({content:`html{-webkit-text-size-adjust:${scale}%!important;text-size-adjust:${scale}%!important}`});
await p.evaluate(()=>fp434Go('profile',false));assert(await p.locator('#nrSettingsLanguage').isVisible(),'Settings language must be visible');const localeBounds=await p.locator('#nrSettingsLanguage').evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width}});assert(localeBounds.width>0&&localeBounds.left>=-1&&localeBounds.right<=width+1,'Settings language must fit at text scale');await p.evaluate(()=>fp434Go('today',false));
const metrics=await p.evaluate(()=>{const nav=document.querySelector('#mobileNav'),buttons=[...nav.querySelectorAll('button')],locale=document.querySelector('#nrSettingsLanguage'),date=document.querySelector('[data-overview="today"] select');const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {font:parseFloat(getComputedStyle(document.body).fontSize),width:innerWidth,documentWidth:document.documentElement.scrollWidth,locale:rect(locale),date:rect(date),navWidth:nav.clientWidth,navScroll:nav.scrollWidth,buttons:buttons.map(rect)}});
assert(Math.abs(metrics.font-original*scale/100)<1,'Text must actually resize');
assert(metrics.documentWidth<=width+1,'Page must not overflow');
metrics.locale=localeBounds;
assert(metrics.date.left>=-1&&metrics.date.right<=width+1,'Date control must fit');
const textFits=await p.locator('#mobileNav button').evaluateAll(buttons=>buttons.every(b=>{const bounds=b.getBoundingClientRect();return [...b.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()).every(n=>{const range=document.createRange();range.selectNodeContents(n);const text=range.getBoundingClientRect();return text.left>=bounds.left-1&&text.right<=bounds.right+1})}));assert(textFits,'Navigation text escapes its button');
for(const [i,current] of metrics.buttons.entries()){
 assert(current.width>=44-1&&current.height>=44-1,'Navigation touch target is too small');
 for(const previous of metrics.buttons.slice(0,i)){
  const x=Math.min(current.right,previous.right)-Math.max(current.left,previous.left);
  const y=Math.min(current.bottom,previous.bottom)-Math.max(current.top,previous.top);
  assert(x<=1||y<=1,'Navigation buttons overlap');
 }
 if(i>0){const previous=metrics.buttons[i-1];
  assert(current.top>=previous.bottom-1||current.left>=previous.right-1,'Navigation order does not follow the visual rows');
 }
}
await p.locator('#mobileNav button').last().focus();
try{await p.waitForFunction(()=>{const r=[...document.querySelectorAll('#mobileNav button')].at(-1).getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1},{},{timeout:3000})}catch(e){console.log(await p.evaluate(()=>{const n=document.querySelector('#mobileNav'),b=[...n.querySelectorAll('button')].at(-1);return {nav:n.getBoundingClientRect().toJSON(),last:b.getBoundingClientRect().toJSON(),scroll:n.scrollLeft,scrollWidth:n.scrollWidth,focus:document.activeElement.id}}));throw e}
const reachable=await p.locator('#mobileNav button').last().evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1});assert(reachable,'Last navigation destination must remain reachable');
await p.locator('#mobileNav button').first().focus();
await p.locator('#mobileNav').evaluate(e=>e.scrollTo({left:0,behavior:'instant'}));
if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,entry.replace('.html','')+'-'+width+'-'+scale+'.png'),timeout:10000});}
results.push({entry,width,scale,metrics,lastNavigationReachable:reachable});await context.close();
}
if(out)fs.writeFileSync(path.join(out,'RESULTS.json'),JSON.stringify(results,null,2));console.log('PASS text reflow: '+results.length+' cases; actual font doubling, control bounds, navigation reachability');
}finally{await browser.close();server.closeAllConnections();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
