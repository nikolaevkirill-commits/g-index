const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
const server=http.createServer((q,r)=>{const f=path.resolve(root,'.'+new URL(q.url,'http://localhost').pathname);if(!f.startsWith(root+path.sep)){r.writeHead(403);return r.end()}fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});r.end(e?'':d)})});
function luminance(c){const a=c.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return a[0]*.2126+a[1]*.7152+a[2]*.0722}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
// NASA GSFC, global date of greatest eclipse; solar and lunar decade catalogs:
// https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html
// https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html
const globalEclipses = {
  annular: ['2027-02-06','2028-01-26','2030-06-01'],
  total_solar: ['2027-08-02','2028-07-22','2030-11-25'],
  partial_solar: ['2029-01-14','2029-06-12','2029-07-11','2029-12-05'],
  total_lunar: ['2028-12-31','2029-06-26','2029-12-20'],
  partial_lunar: ['2028-01-12','2028-07-06','2030-06-15'],
  penumbral: ['2027-02-20','2027-07-18','2027-08-17','2030-12-09']
};
async function verifyEclipseCatalog(page, entry) {
  const facts = await page.evaluate(async () => {
    const events = [];
    for(let y=2027;y<=2030;y++) events.push(..._nasaEclipseCatalog(y));
    const modelRows = [];
    for(let y=2025;y<=2030;y++) modelRows.push(...modelEclipseCatalog(y));
    const historical = ['2025-03-13','2025-09-08'].map(day => {
      const date = new Date(day+'T12:00:00Z');
      const next = nearestCatalogEclipse(date);
      const model = computeMiFromEclipses(date);
      return [next.ds, model.Mi, model.mTip.includes('історична позначка')];
    });
    const futureInputs = [];
    for(let year=2027;year<=2030;year++){
      await ensureEclipsesForYear(year);
      futureInputs.push(...eclipsesByYear.get(year));
    }
    const probes = ['2027-12-26','2027-02-20','2028-12-31','2029-01-01','2030-11-25'].map(ds=>{
      const date = new Date(ds+'T12:00:00Z');
      return computeMiFromEclipses(date).Mi;
    });
    return {events, historical, futureInputs, probes, modelRows:modelRows.sort(), physical2025: Array.from(_nasaEclipseCatalog(2025).keys()).sort()};
  });
  const expected = Object.entries(globalEclipses).flatMap(([type,days])=>days.map(day=>[day,type]));
  assert.deepEqual(facts.events.sort(), expected.sort(), entry+' global dates and types');
  assert.deepEqual(facts.futureInputs.sort(), expected, entry+' calendar calculation consumes the physical catalog from 2027');
  assert.deepEqual(facts.probes,[0,-1,-4,-3,-4],entry+' phantom date, penumbral, New Year window and total solar event');
  assert.deepEqual(facts.physical2025,['2025-03-14','2025-03-29','2025-09-07','2025-09-21']);
  // Frozen serialized date/type rows for the entire ee3784d calculation horizon.
  const digest = require('node:crypto').createHash('sha256').update(JSON.stringify(facts.modelRows)).digest('hex');
  assert.equal(digest,'b7db29496bcf0142fece49927b2da7ac16b0d1e490e6481a78a000e5711f304c',entry+' legacy eclipse calculation inputs');
  assert.deepEqual(facts.historical,[['2025-03-14',-2,true],['2025-09-21',-4,true]]);
  for(const [day,description] of [['2027-12-26','Затемнення немає'],['2027-02-20','Напівтіньове місячне затемнення'],['2031-01-01','Немає даних каталогу']]){
    await page.clock.setFixedTime(new Date(day+'T12:00:00Z'));
    const rows = await page.evaluate(()=>{
      renderProvenance();
      return Array.from(document.querySelectorAll('#provenanceContent .prov-row'),row=>row.textContent);
    });
    assert.ok(rows.some(row=>row.includes('Затемнення на Землі') && row.includes(description) && row.includes(day+' UTC · NASA')),entry+' physical provenance '+day);
    assert.ok(rows.some(row=>row.includes('Затемнення у формулі (Mᵢ)')),entry+' formula component has its own source');
  }
  const labels = {
    uk:['Напівтіньове місячне затемнення','20 лютого','Видимість у вашому місті'],
    en:['Penumbral lunar eclipse','February','Visibility in your city'],
    es:['Eclipse lunar penumbral','febrero','La visibilidad en tu ciudad'],
    fr:['Éclipse lunaire par la pénombre','février','La visibilité dans votre ville']
  };
  for(const [lang,[name,month,scope]] of Object.entries(labels)){
    const shown = await page.evaluate(lang=>{
      window.NRLocale.set(lang);
      renderAstronomyEvents(new Date('2027-02-20T11:00:00Z'));
      const tile=document.getElementById('eclipseEventTile');
      return {main:tile.querySelector('#eclipseEventMain').textContent,
        note:tile.querySelector('#eclipseEventSub').textContent,
        source:tile.querySelector('#eclipseEventSub a')?.href};
    },lang);
    assert.ok(shown.main.includes(name) && shown.main.includes(month),entry+' '+lang+' type and date');
    assert.ok(shown.note.includes('UTC') && shown.note.includes(scope),entry+' '+lang+' global visibility');
    assert.ok(!shown.note.includes('Mᵢ'),entry+' physical event is independent of formula inputs');
    assert.equal(shown.source,'https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html');
  }
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(),results=[];
try{for(const entry of ['index.html','classic.html'])for(const width of [320,390,1280]){
 const c=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',locale:'uk-UA',reducedMotion:'reduce'}),p=await c.newPage();
 if(width===320)await p.clock.setFixedTime(new Date('2026-11-10T14:30:00Z'));
 await p.goto('http://127.0.0.1:'+server.address().port+'/'+entry+'?channel=play#calendar');
 await p.waitForFunction(()=>document.querySelectorAll('.nr-o-topic-days [data-day]').length>1);
 const ds=await p.locator('.nr-o-topic-days [data-day]').nth(1).getAttribute('data-day');
 const card=p.locator('.nr-o-topic-days [data-day="'+ds+'"]');await card.click();
 await p.waitForFunction(ds=>document.querySelector('.nr-o-topic-days [data-day="'+ds+'"]')?.getAttribute('aria-pressed')==='true',ds);
 const colors=await card.evaluate(e=>{const s=getComputedStyle(e);return {text:s.color,value:getComputedStyle(e.querySelector('strong,.sr-p0-value')||e).color,background:s.backgroundColor,gradient:s.backgroundImage}});
 const backgrounds=colors.gradient==='none'?[colors.background]:colors.gradient.match(/rgba?\([^)]+\)/g);assert(backgrounds?.length,'Cannot evaluate selected card background');
 const ratio=Math.min(...backgrounds.flatMap(bg=>[contrast(colors.text,bg),contrast(colors.value,bg)]));assert(ratio>=4.5,entry+' '+width+' selected date contrast '+ratio.toFixed(2)+' <4.5');
 results.push({entry,width,ratio,colors});if(process.env.NR_SELECTION_EVIDENCE)await card.screenshot({path:path.join(process.env.NR_SELECTION_EVIDENCE,entry.replace('.html','')+'-selected-'+width+'.png')});
 if(width===320){
  const selected=p.locator('[data-overview=calendar] .nr-o-hero select');
  await selected.selectOption('2026-11-13');
  const label=p.locator('[data-overview=calendar] .nr-o-hero .nr-o-label');
  await p.waitForFunction(()=>document.querySelector('[data-overview=calendar] .nr-o-hero .nr-o-label')?.textContent.includes('Нейтральна оцінка'));
  await p.evaluate(()=>document.fonts.ready);
  const lines=await label.evaluate(el=>{
   const range=document.createRange();
   const node=el.firstChild;
   const start=node.textContent.indexOf('Нейтральна');
   range.setStart(node,start);range.setEnd(node,start+'Нейтральна'.length);
   return range.getClientRects().length;
  });
  const fits=await selected.evaluate(el=>{
   const style=getComputedStyle(el);
   const canvas=document.createElement('canvas').getContext('2d');
   canvas.font=style.font;
   const text=el.selectedOptions[0].text;
   const available=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-18;
   return canvas.measureText(text).width<=available;
  });
  assert.ok(fits,entry+' 320 px: the selected date fits beside the native arrow');
  assert.equal(lines,1,entry+' 320 px: “Нейтральна” fits on one line');
 }
 await c.close();}
 for(const entry of ['index.html','classic.html','design-b17.html']){
  const web=await browser.newPage({locale:'uk-UA',serviceWorkers:'block',timezoneId:'Europe/Kyiv'});
  try{
   await web.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
   await web.goto('http://127.0.0.1:'+server.address().port+'/'+entry+'#more');
   const archive=web.locator('#nrRoute-expert details.nr-research-gate');
   await web.locator('button[onclick*="fp434Go(\'expert\'"]:visible').first().click();
   if (entry !== 'design-b17.html') await archive.locator(':scope > summary').click();
   await web.locator('#eclipseEventTile').waitFor({state:'visible'});
   await verifyEclipseCatalog(web,entry);
  }finally{await web.close();}
 }
 console.log('PASS eclipse catalog: 20 global events, 2 historical markers, 3 entry pages, 4 languages');
 console.log(JSON.stringify(results));console.log('PASS selected calendar cards: 2 entries × mobile/desktop, text and score contrast >=4.5; neutral label wraps between words at 320 px');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});

