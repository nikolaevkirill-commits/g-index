'use strict';
const assert = require('node:assert/strict');
const {periodsFor, signAt, boundaryLabel} = require('../../saturnperiods.js');

function testRetrogradeGap(){
  const houses=[12,1,2];
  const periods=periodsFor(10,Date.UTC(2026,11,13),houses);
  const reference=['2020-01-24T04:26:47Z','2027-06-02T23:58:15Z','2027-10-20T01:42:14Z','2028-02-23T13:54:14Z'];
  assert.equal(periods.length,2);
  for(const [i,edge] of periods.flatMap(p=>[p.start,p.end]).entries()){
    assert(Math.abs(edge-Date.parse(reference[i]))<=1000,'independently bracketed Swiss boundary '+i);
  }
  const end=periods[0].end;
  assert.equal(signAt(end-1),11);
  assert.equal(signAt(end),0);
  assert.deepEqual(periodsFor(10,end,houses),[]);
  assert.deepEqual(periodsFor(10,end+100*86400000,houses),[]);
  assert.deepEqual(periodsFor(10,periods[1].start,houses),periods);
  assert.equal(signAt(Date.UTC(2113,0,1)),null);
  assert.deepEqual(periodsFor(10,NaN,houses),[]);
  const localDay=zone=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,day:'2-digit'}).format(end);
  assert.equal(localDay('UTC'),'02');
  assert.equal(localDay('Europe/Kyiv'),'03');
  const disputed=Date.parse('1995-06-02T04:59:30Z');
  const dayFormat=zone=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,dateStyle:'long'});
  assert.match(boundaryLabel(disputed,dayFormat('America/Bogota'),'DE440s'),/^1 June 1995 \(DE440s 2 June 1995\)$/);
  assert.equal(boundaryLabel(disputed,dayFormat('UTC'),'DE440s'),'2 June 1995');
}

module.exports=async function verifyLocalHoroscope(browser,base,profile,now){
  testRetrogradeGap();
  const languages=[['uk-UA','Місцеві вікна дня'],['en-GB','Local daylight windows'],
    ['es-ES','Intervalos solares locales'],['fr-FR','Intervalles solaires locaux']];
  for(const [locale,title] of languages){
    const context=await browser.newContext({locale,timezoneId:'Europe/Madrid',viewport:{width:320,height:741},serviceWorkers:'block'});
    try{
      await context.addInitScript(p=>localStorage.setItem('personalData_0',JSON.stringify(p)),profile);
      await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
      const page=await context.newPage();
      const workers=[];
      page.on('worker',w=>workers.push(w.url()));
      await page.clock.setFixedTime(now);
      await page.goto(base+'/index.html?channel=play#today');
      const panel=page.locator('#nrRoute-today [data-local-windows]');
      await panel.getByRole('heading',{name:title,exact:true}).waitFor();
      assert.equal(await panel.getAttribute('data-local-windows'),'unknown','default sky example is not a birthplace or viewing location');
      await page.evaluate(()=>{
        const real=window.NRLocalContext;
        window.NRLocalContext={...real,current:()=>({zone:'Europe/Madrid',cityId:'barcelona'})};
        window.dispatchEvent(new Event('nr:natal-tick'));
        window.__restoreLocal=()=>{window.NRLocalContext=real;};
      });
      await page.waitForFunction(()=>document.querySelector('#nrRoute-today [data-local-windows]')?.dataset.localWindows==='unknown');
      assert.equal(await panel.locator('li').count(),0);
      await page.evaluate(()=>{
        window.__restoreLocal();
        window.NRLocalContext.choose({cityId:'barcelona',lat:41.387,lon:2.169,zone:'Europe/Madrid'});
        window.dispatchEvent(new Event('nr:natal-tick'));
      });
      await panel.getByText(/Europe\/Madrid/).waitFor();
      assert.equal(await panel.locator('li').count(),3);
      const details=page.locator('#nrRoute-today details[data-saturn-periods]').first();
      assert(!workers.some(url=>new URL(url).pathname.endsWith('/saturnperiods.js')),'rendering Today must not start the long Saturn scan');
      await details.locator('summary').click();
      await page.waitForFunction(()=>/2020.+2027.+\/.+2027.+2028/.test(document.querySelector('#nrRoute-today details[data-saturn-periods] [role=status]')?.textContent));
      if(locale==='uk-UA'){
        await page.evaluate(()=>{
          const real=window.NRLocalContext;
          window.NRLocalContext={...real,current:()=>({zone:'UTC',lat:51.48,lon:0,cityId:'greenwich'})};
          window.dispatchEvent(new Event('nr:natal-tick'));
        });
        const utc=page.locator('#nrRoute-today details[data-saturn-periods*="|UTC|"]').first();
        await utc.locator('summary').click();
        await utc.getByRole('status').getByText(/2 червня 2027/).waitFor();
        await page.evaluate(()=>window.__restoreLocal());
      }
      assert(workers.some(url=>new URL(url).pathname.endsWith('/saturnperiods.js')),'use a dedicated worker');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow at 320px');
      await page.evaluate(()=>{
        window.NRLocalContext.choose({cityId:'tromso',lat:69.65,lon:18.96,zone:'Europe/Oslo'});
        window.dispatchEvent(new Event('nr:natal-tick'));
      });
      await page.waitForFunction(()=>document.querySelector('#nrRoute-today [data-local-windows]')?.dataset.localWindows==='polar');
      assert.equal(await panel.locator('li').count(),0);
    }finally{await context.close();}
  }
  console.log('PASS local windows and lazy Saturn intervals: 4 languages at 320px, Barcelona, missing place, Tromso, 100-day gap');
};
