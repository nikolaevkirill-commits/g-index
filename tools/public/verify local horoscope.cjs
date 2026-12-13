'use strict';
const assert = require('node:assert/strict');
const saturnPeriods = require('../../saturnperiods.js');

function testRetrogradeGap(){
  const day=86400000,origin=Date.UTC(2020,0,1,12);
  const longitude=time=>{
    const offset=(time-origin)/day;
    return (offset>=-30&&offset<0)||(offset>=100&&offset<130)?2:92;
  };
  const periods=saturnPeriods(longitude,0,origin-5*day,[1]);
  assert.equal(periods.length,2);
  const edges=periods.flatMap(p=>[p.start,p.end]);
  for(const [i,offset] of [-30,0,100,130].entries())assert(Math.abs(edges[i]-origin-offset*day)<=60000);
  assert.deepEqual(saturnPeriods(longitude,0,origin+50*day,[1]),[]);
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
      assert(!workers.some(url=>url.endsWith('/saturnperiods.js')),'rendering Today must not start the long Saturn scan');
      await details.locator('summary').click();
      await page.waitForFunction(()=>/2020.+2027.+\/.+2027.+2028/.test(document.querySelector('#nrRoute-today details[data-saturn-periods] [role=status]')?.textContent));
      assert(workers.some(url=>url.endsWith('/saturnperiods.js')),'use a dedicated worker');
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
