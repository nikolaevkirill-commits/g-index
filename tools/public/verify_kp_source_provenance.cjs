'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const fixedTime = new Date('2026-11-08T13:24:00Z');
const site = 'https://services.swpc.noaa.gov';
const finalPath = '/products/noaa-planetary-k-index.json';
const minutePath = '/json/planetary_k_index_1m.json';
const live = process.argv.includes('--live');

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
  if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
  fs.readFile(file, (error, bytes) => {
    if (error) return response.writeHead(404).end();
    const types = { '.js': 'application/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css' };
    response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(bytes);
  });
});

function sampleRows() {
  return [2, 7, 3, 4, 1].map((kp, index) => ({
    time_tag: new Date(fixedTime.getTime() - (5 - index) * 60000).toISOString().slice(0, -1),
    estimated_kp: kp,
    kp: 8
  }));
}

async function check(browser, origin, entry, scenario) {
  const context = await browser.newContext({ locale: 'uk-UA', timezoneId: 'Europe/Kyiv', serviceWorkers: 'block',
    viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    const requests = [];
    let minuteRequests = 0;
    page.on('response', response => {
      if (response.url().startsWith(site) && [finalPath, minutePath].includes(new URL(response.url()).pathname)) {
        requests.push({ url: response.url(), status: response.status() });
      }
    });
    await page.addInitScript(() => {
      localStorage.setItem('gindex_locale_v1', 'uk');
      localStorage.setItem('gindex_local_context_v1', JSON.stringify({ lat: 50.45, lon: 30.52, zone: 'Europe/Kyiv',
        saved_at: new Date().toISOString() }));
    });
    if (!live) await page.clock.setFixedTime(fixedTime);
    await context.route(/^https?:/, route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (live && url.origin === site) return route.continue();
      if (scenario === 'gfz' && url.hostname === 'kp.gfz.de') {
        return route.fulfill({ json: { datetime: ['2026-11-08T12:00:00Z'], Kp: [4.33], status: ['nowcast'] } });
      }
      if (url.origin === site && url.pathname === minutePath) {
        minuteRequests++;
        if (minuteRequests === 2 && scenario === 'retry') return route.fulfill({ json: sampleRows() });
        if (minuteRequests === 2 && scenario === 'invalid') return route.fulfill({ json: sampleRows().slice(0, 1) });
      }
      return route.abort();
    });
    await page.goto(origin + '/' + entry + '?channel=play#panch', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__lastRefreshCycle, null, { polling: 100, timeout: 45000 });
    await page.waitForSelector('[data-sky-live][data-state=ready]', { timeout: 25000 });
    await page.waitForSelector('.nr-sl-aurora', { timeout: 10000 });
    const observed = await page.evaluate(() => {
      const sky = document.querySelector('.nr-sl-aurora');
      const authority = currentKpAuthority();
      const date = NRCivilTime.dayKey(Date.now(), 'Europe/Kyiv');
      const picked = NRSkyLive.selectKp(authority, NRConsumerOverview.snapshot(date));
      return { authority, picked, kind: sky?.dataset.kpKind, text: sky?.textContent,
        score: document.querySelector('[data-overview=today] .nr-o-score')?.textContent };
    });
    if (!live) {
      if (scenario === 'gfz') {
        assert.equal(observed.authority.kp, 4.33);
        assert.equal(observed.authority.provider, 'gfz');
        assert.equal(observed.kind, 'gfz');
        assert.match(observed.text, /GFZ/);
        assert.doesNotMatch(observed.text, /Спостереження Kp NOAA/);
        await page.evaluate(() => { location.hash = '#today'; });
        const signal = page.locator('[data-overview=today] [data-p0-signals]>button').first();
        await signal.waitFor({ state: 'visible' });
        assert.match(await signal.getAttribute('aria-label'), /Оцінка Kp GFZ/);
        assert.doesNotMatch(await signal.getAttribute('aria-label'), /NOAA/);
        if (entry === 'classic.html') {
          const detail = await page.locator('[data-overview=today] [data-aurora] summary').textContent();
          assert.match(detail, /4,33 · Оцінка Kp GFZ/);
        }
      } else if (scenario === 'retry') {
        assert.equal(minuteRequests, 2);
        assert.equal(observed.authority.kp, 3);
        assert.equal(observed.authority.provisional, true);
        assert.equal(observed.kind, 'provisional');
        assert.match(observed.text, /Попередня оцінка Kp NOAA/);
      } else {
        assert.equal(minuteRequests, 2);
        assert.equal(observed.authority.usable, false);
        assert(!['observed', 'provisional'].includes(observed.kind));
      }
      assert.equal(observed.score, '0');
    }
    if (live) {
      assert(requests.some(r => r.status === 200), 'browser must receive actual NOAA HTTPS bytes');
      assert.equal(observed.authority.provider, 'noaa');
      assert.equal(observed.kind, observed.picked.kind);
      assert(['observed', 'provisional'].includes(observed.kind));
      assert.doesNotMatch(observed.text, /сяйво малоймовірне|ймовірність сяйва: \d/i);
    }
    console.log(JSON.stringify({ entry, scenario, minuteRequests, requests, ...observed }));
  } finally { await context.close(); }
}

// Consecutive completed bins from SWPC /products/noaa-planetary-k-index.json, 24 Dec 2026.
// A separate context keeps the production parser and currentKpAuthority intact throughout.
async function checkNoaaStorm(browser, origin, entry, auto = false) {
  const context = await browser.newContext({ locale: 'uk-UA', timezoneId: 'Europe/Kyiv',
    serviceWorkers: 'block', viewport: { width: 390, height: 850 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    if (auto) await page.clock.install({ time: new Date('2026-12-24T05:55:00Z') });
    else await page.clock.setFixedTime(new Date('2026-12-24T07:24:00Z'));
    let initial = auto;
    let navigations = 0;
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
    const bins = [
      { time_tag: '2026-12-24T00:00:00', Kp: 4.33, a_running: 32, station_count: 8 },
      { time_tag: '2026-12-24T03:00:00', Kp: 5.67, a_running: 67, station_count: 8 }
    ];
    let served = 0;
    await context.route(/^https?:/, route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.origin === site && url.pathname === finalPath) {
        served++;
        return route.fulfill({ json: initial ? bins.slice(0, 1) : bins });
      }
      return route.abort();
    });
    await page.goto(origin + '/' + entry + '#today', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__lastRefreshCycle, null, { timeout: 45000 });
    assert(served > 0, 'Expected the SWPC observation request');
    if (auto) {
      await page.evaluate(() => {
        window.visibilityEvents = [];
        document.addEventListener('visibilitychange', () => window.visibilityEvents.push(document.visibilityState));
      });
      const before = await page.evaluate(() => ({
        kp: currentKpAuthority().kp, interval: document.querySelector('#selInterval').value,
        visible: document.visibilityState, start: performance.timeOrigin
      }));
      assert.equal(before.kp, 4.33);
      assert.equal(before.visible, 'visible');
      assert.equal(before.interval, '10');
      assert.equal(await page.locator('[data-overview=today] [data-weather-brief][data-active=true]').count(), 0);
      const requests = served, loads = navigations;
      initial = false;
      // Advance browser timers only. No reload, direct refresh or call to render.
      await page.clock.fastForward(600000);
      await page.waitForFunction(() => window.__lastRefreshCycle?.reason === 'auto', null, { timeout: 25000 });
      assert(served > requests);
      await page.clock.fastForward(60000);
      assert.deepEqual(await page.evaluate(() => window.visibilityEvents), []);
      assert.equal(navigations, loads);
      assert.equal(await page.evaluate(() => performance.timeOrigin), before.start);
    }
    const actual = await page.evaluate(() => {
      const { usable, provider, provisional, kp, expiresAt } = currentKpAuthority();
      return { usable, provider, provisional, kp, expiresAt };
    });
    assert.deepEqual(actual, { usable: true, provider: 'noaa', provisional: false, kp: 5.67,
      expiresAt: Date.parse('2026-12-24T09:00:00Z') });
    const brief = page.locator('[data-overview=today] [data-weather-brief]');
    await page.locator('[data-overview=today] .nr-o-hero [data-weather-brief][data-signal=kp][data-active=true]').waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await brief.count(), 1);
    assert.equal(await brief.getAttribute('data-g'), '');
    assert.equal(await brief.getAttribute('data-g-forecast'), '');
    assert.equal(await brief.getAttribute('aria-live'), 'polite');
    assert(await brief.evaluate(b => !b.closest('[inert]')));
    const warning = (await brief.locator(':scope > :not(.sr-g-scale)').allInnerTexts()).join(' ');
    assert.match(warning, /Kp на рівні геомагнітної бурі/);
    assert.match(warning, /Спостереження NOAA.*Kp 5,67.*03:00 UTC/s);
    assert.doesNotMatch(warning, /GFZ|Попередня оцінка|G[1-5]/);
    console.log('SWPC observation through production parser to visible warning passed', entry);
  } finally { await context.close(); }
}

async function checkStorm(browser, origin, entry) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 850 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.clock.setFixedTime(fixedTime);
    await context.route(/^https?:/, route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.hostname === 'kp.gfz.de') return route.fulfill({ json: {
        datetime: ['2026-11-08T12:00:00Z'], Kp: [5.67], status: ['nowcast']
      } });
      return route.abort();
    });
    await page.goto(origin + '/' + entry + '#today', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__lastRefreshCycle, null, { timeout: 45000 });
    const brief = page.locator('[data-overview=today] [data-weather-brief]');
    await brief.waitFor({ state: 'attached' });
    assert.equal(await page.evaluate(() => currentKpAuthority().provider), 'gfz');
    await page.evaluate(() => NRConsumerOverview.update());
    const checkActive = async (pattern) => {
      assert.equal(await brief.count(), 1);
      assert.equal(await brief.getAttribute('data-signal'), 'kp');
      assert.equal(await brief.getAttribute('data-g'), '');
      assert.equal(await brief.getAttribute('aria-live'), 'polite');
      assert.match(await brief.textContent(), pattern);
      // The separate NOAA scale legend always lists G0–G5. Check the actual warning and level.
      assert.doesNotMatch((await brief.locator(':scope > :not(.sr-g-scale)').allTextContents()).join(' '), /G[1-5]/);
      assert.equal(await brief.getAttribute('data-g-forecast'), '');
      assert(await brief.evaluate(b => !!b.closest('.nr-o-hero') && !b.closest('[inert]') && b.getBoundingClientRect().height > 0 && getComputedStyle(b).visibility === 'visible'));
    };
    await checkActive(/GFZ.*5[,.]67.*12:00 UTC/);
    await brief.focus();
    assert(await brief.evaluate(b => document.activeElement === b));
    const read = async (overrides, language = 'uk') => page.evaluate(({ overrides, language }) => {
      window.currentKpAuthority = () => ({ usable: true, provider: 'noaa', provisional: false, kp: 7,
        expiresAt: Date.now() + 3600000, ...overrides });
      if (NRLocale.language !== language) NRLocale.set(language);
      else NRConsumerOverview.update();
    }, { overrides, language });
    for (const [lang, pattern] of Object.entries({ uk: /Спостереження NOAA/, en: /NOAA observation/, es: /Observación de NOAA/, fr: /Observation de la NOAA/ })) {
      await read({}, lang);
      await checkActive(pattern);
      assert.match(await brief.textContent(), /Kp 7.*08:24 UTC/);
    }
    await read({ provisional: true, kp: 9, expiresAt: fixedTime.getTime() + 60000 });
    await checkActive(/Попередня оцінка NOAA.*Kp 9.*12:55 UTC/);
    await page.clock.setFixedTime(new Date(fixedTime.getTime() + 61000));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.equal(await brief.getAttribute('data-active'), 'false');
    for (const data of [{ kp: 4.99 }, { kp: 10 }, { kp: null }, { provider: 'forecast' }, { usable: false },
      { expiresAt: fixedTime.getTime() - 1 }, { expiresAt: fixedTime.getTime() + 7 * 3600000 }]) {
      await read(data);
      assert.equal(await brief.getAttribute('data-active'), 'false');
    }
    await read({});
    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    assert.equal(await brief.getAttribute('data-active'), 'false');
    console.log('Storm overview passed: GFZ, NOAA, provisional, four locales, invalid, stale, offline');
  } finally { await context.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    if (process.argv.includes('--timer')) return await checkNoaaStorm(browser, origin, 'index.html', true);
    if (process.argv.includes('--storm')) {
      await checkNoaaStorm(browser, origin, 'index.html', true);
      for (const entry of ['classic.html','design-b17.html','index.html']) {
        console.log('Storm test', entry);
        await checkNoaaStorm(browser, origin, entry);
        await checkStorm(browser, origin, entry);
      }
      return;
    }
    for (const entry of ['index.html', 'classic.html']) {
      for (const scenario of (live ? ['live'] : ['gfz', 'retry', 'invalid'])) {
        await check(browser, origin, entry, scenario);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => server.close());
