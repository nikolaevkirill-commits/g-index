'use strict';
// fp582 regression: a slow network (headers after the SW's 2.5 s budget) must not pin
// the data cache to an old consumer feed. Before fp582 the SW aborted the read, served
// the week-old copy, never refreshed it, and the day score disappeared for days.
//
// Phase 1: the feed shifted one week back is installed and cached (online, fast).
// Phase 2: one week later the current feed answers only after DELAY_MS. The page must
// show the current score and a fresh formula state in the same visit, without the
// stale-data banner, and a second visit must stay fresh.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const browserType = process.env.FP582_BROWSER === 'webkit' ? webkit : chromium;

const root = path.resolve(__dirname, '../..');
const DELAY_MS = 4200;
const WEEK = 7 * 86400000;
const feedPath = path.join(root, 'consumer_cloud/forecast.json');
const fixture = fs.readFileSync(feedPath, 'utf8');
const fixtureGenerated = Date.parse(JSON.parse(fixture).generated_at);
assert(Number.isFinite(fixtureGenerated), 'forecast.json needs generated_at');
// Service worker timestamps use the real clock. Center the fresh phase on it so
// the page's five-minute future-timestamp guard remains part of the test.
const now = Date.now();
const generated = now - 3600000;
const current = shiftFeed(fixture, generated - fixtureGenerated);

// Shift every calendar date and timestamp in the feed by the same amount.
function shiftFeed(text, ms) {
  return text.replace(/\b(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?\b/g, (all, y, m, d, rest) => {
    if (!rest) {
      const t = Date.UTC(+y, +m - 1, +d) + ms;
      return new Date(t).toISOString().slice(0, 10);
    }
    const t = Date.parse(all);
    if (!Number.isFinite(t)) return all;
    const iso = new Date(t + ms).toISOString();
    if (/Z$/.test(rest)) return /\.\d+Z$/.test(rest) ? iso : iso.replace(/\.\d{3}Z$/, 'Z').replace(/(T\d{2}:\d{2})Z$/, '$1Z');
    const offset = rest.match(/[+-]\d{2}:\d{2}$/)[0];
    const sign = offset[0] === '+' ? 1 : -1, oh = +offset.slice(1, 3), om = +offset.slice(4, 6);
    const local = new Date(t + ms + sign * (oh * 60 + om) * 60000).toISOString().slice(0, 19);
    return local + offset;
  });
}
const oldFeed = shiftFeed(current, -WEEK);

const kpTransfers = new Map();

// A real HTTP transaction can stop before headers or after a partial JSON body.
function serveKpTransfer(url, response) {
  const mode = url.searchParams.get('kp-transfer-test');
  if (!mode || !url.pathname.endsWith('/future_kp.json')) return false;
  const key = url.searchParams.get('kp-transfer-id') + ':' + mode;
  const transfer = { closed: false };
  kpTransfers.set(key, transfer);
  response.once('close', () => { transfer.closed = true; });
  if (mode === 'ready') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ kp: { audit: { source: 'recovered' } } }));
    return true;
  }
  assert.ok(['headers', 'body', 'parent', 'exit'].includes(mode));
  if (mode !== 'headers') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.write('{"kp":');
  }
  return true;
}

async function verifyFutureKpTransfer(browser, base) {
  const results = [];
  for (const entry of ['index.html', 'classic.html']) {
    async function check(mode) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      try {
        await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
        const page = await context.newPage();
        const id = entry + ':' + mode;
        async function openProbe(phase) {
          await page.waitForFunction(() => typeof loadFutureKp === 'function', null, {polling:100, timeout:60000});
          if (phase !== 'ready') await page.waitForFunction(() => !!window.__lastRefreshCycle?.finishedAt, null, { polling:100, timeout: 45000 });
          await page.evaluate(async ({enabled, id}) => {
            if (window.kpTransferProbe) window.kpTransferProbe.mode = '';
            if (enabled !== 'ready') await loadFutureKp();
            if (!window.kpTransferProbe) {
              const nativeFetch = window.fetch.bind(window);
              const probe = window.kpTransferProbe = { mode: '', started: 0, headers: 0 };
              window.fetch = (input, options) => {
                const url = new URL(input instanceof Request ? input.url : input, location.href);
                if (!probe.mode || !url.pathname.endsWith('/future_kp.json')) return nativeFetch(input, options);
                // Only this first request stalls. Background retries may legitimately get a good response.
                const stage = probe.started === 0 ? probe.mode : 'ready';
                url.searchParams.set('kp-transfer-test', stage);
                url.searchParams.set('kp-transfer-id', id);
                const read = { signal: options.signal, headers: false };
                probe.requests.push(read);
                probe.started++;
                return nativeFetch(url, options).then(response => {
                  read.headers = response.ok;
                  return response;
                });
              };
            }
            Object.assign(window.kpTransferProbe, { mode: enabled, started: 0, requests: [], settled: false });
            invalidateFutureKp();
          }, { enabled: phase, id });
        }
        await page.goto(base + entry + '#today', { waitUntil: 'domcontentloaded', timeout: 90000 });
        await openProbe(mode);
        await page.evaluate(() => {
          const p = window.kpTransferProbe;
          const start = performance.now();
          if (p.mode === 'exit') {
            addEventListener('pagehide', event => {
              sessionStorage.setItem('kp-transfer-exit', JSON.stringify({
                trusted: event.isTrusted,
                transportAborted: p.requests[0].signal.aborted,
                pageAborted: window.NRLifecycle.signal.aborted
              }));
            }, { once: true });
          }
          if (p.mode === 'parent') p.parent = new AbortController();
          void loadFutureKp(p.parent?.signal).then(value => {
            p.empty = Object.keys(value).length === 0;
            p.elapsed = Math.round(performance.now() - start);
            p.settled = true;
          });
        });
        await page.waitForFunction(() => window.kpTransferProbe.started > 0, null, {polling:100});
        if (mode !== 'headers') await page.waitForFunction(() => window.kpTransferProbe.requests[0].headers, null, {polling:100});
        const result = { entry, mode, headers: await page.evaluate(() => window.kpTransferProbe.requests[0].headers) };
        if (mode === 'exit') {
          await page.goto(base + 'document-exit', { waitUntil: 'domcontentloaded' });
          Object.assign(result, await page.evaluate(() => JSON.parse(sessionStorage.getItem('kp-transfer-exit'))));
          await page.goto(base + entry + '#today', { waitUntil: 'domcontentloaded', timeout: 90000 });
          await openProbe('ready');
        } else {
          if (mode === 'parent') await page.evaluate(() => window.kpTransferProbe.parent.abort());
          const settled = await page.waitForFunction(() => window.kpTransferProbe.settled, null,
            { polling:100, timeout: mode === 'parent' ? 3000 : 13000 }).then(() => true, error => {
              if (error.name === 'TimeoutError') return false;
              throw error;
            });
          Object.assign(result, await page.evaluate(() => {
            const p = window.kpTransferProbe;
            return { settled: p.settled, elapsed: p.elapsed ?? null, empty: p.empty === true, transportAborted: p.requests[0].signal.aborted };
          }));
          result.requestReceived = kpTransfers.has(id + ':' + mode);
          if (!settled) return result;
          // Do not invalidate this cache. A failed read must release its pending operation.
          await page.evaluate(() => { window.kpTransferProbe.mode = 'ready'; });
        }
        await page.evaluate(() => {
          void loadFutureKp().then(value => { window.kpTransferProbe.recovered = value.audit?.source === 'recovered'; });
        });
        await page.waitForFunction(() => typeof window.kpTransferProbe.recovered === 'boolean', null, {polling:100, timeout:13000});
        result.recovered = await page.evaluate(() => window.kpTransferProbe.recovered);
        result.requestReceived = kpTransfers.has(id + ':' + mode);
        result.recoveryReceived = kpTransfers.has(id + ':ready');
        // Browsers can cancel an in-flight connection themselves before their trusted pagehide.
        result.closedConnection = kpTransfers.get(id + ':' + mode)?.closed === true;
        return result;
      } catch (error) { error.message = entry + ' ' + mode + ': ' + error.message; throw error; } finally { await context.close(); }
    }
    for (const pair of [['headers', 'body'], ['parent', 'exit']]) {
      const batch = await Promise.all(pair.map(check));
      results.push(...batch);
      for (const row of batch) console.log('Kp transfer proof ' + JSON.stringify(row));
    }
  }
  for (const row of results) {
    assert.equal(row.headers > 0, row.mode !== 'headers');
    assert.ok(row.requestReceived, JSON.stringify(row));
    if (row.mode === 'exit') {
      assert.ok(row.trusted && row.pageAborted && row.closedConnection, JSON.stringify(row));
    } else {
      assert.ok(row.settled && row.empty && row.transportAborted, JSON.stringify(row));
      if (row.mode !== 'parent') assert.ok(row.elapsed >= 7500 && row.elapsed <= 13000, JSON.stringify(row));
    }
    assert.ok(row.recovered && row.recoveryReceived, JSON.stringify(row));
  }
}


let phase = 1;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.gz': 'application/gzip' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  if (serveKpTransfer(url, response)) return;
  let rel = decodeURIComponent(url.pathname);
  if (!rel.startsWith('/g-index/')) return response.writeHead(404).end();
  rel = rel.slice('/g-index/'.length) || 'index.html';
  if (rel === 'document-exit') return response.writeHead(200, {'content-type':'text/html'}).end('<!doctype html><title>Navigation control</title>');
  if (rel === 'consumer_cloud/forecast.json') {
    const send = () => response.writeHead(200, { 'content-type': 'application/json' }).end(phase === 1 ? oldFeed : current);
    return phase === 1 ? send() : setTimeout(send, DELAY_MS);
  }
  const file = path.resolve(root, rel);
  if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
  fs.readFile(file, (error, body) => {
    if (error) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(body);
  });
});

// The probe counts source requests before any transport simulation, including during pagehide.
async function verifyPageLifetime(browser, base) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await context.addInitScript(() => {
      addEventListener('pageshow', event => {
        if (event.isTrusted) sessionStorage.setItem('lifecycle-native-return', String(event.persisted));
      });
      const fetchFromPage = window.fetch.bind(window);
      const probe = window.pageReadProbe = { enabled: false, calls: [], pending: [] };
      window.fetch = (input, options) => {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        const source = url.href.includes('lifecycle-probe') ? 'remote' :
          probe.enabled && url.pathname.endsWith('/future_kp.json') ? 'local' : '';
        if (source) {
          probe.calls.push(source);
          if (probe.hold) return new Promise((resolve, reject) => {
            probe.pending.push({ source, resolve, reject });
            probe.onStart?.();
          });
          return Promise.resolve(new Response(JSON.stringify({ kp: { probe: { source: 'fixture' } } })));
        }
        if (url.origin !== location.origin) return Promise.resolve(new Response('', { status: 503 }));
        return fetchFromPage(input, options);
      };
    });
    const p = await context.newPage();
    await p.goto(base + 'index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => typeof loadFutureKp === 'function' && typeof fetchTextWithCORS === 'function');
    const result = await p.evaluate(async () => {
      await loadFutureKp();
      invalidateFutureKp();
      const probe = window.pageReadProbe;
      const remote = () => fetchTextWithCORS('https://services.swpc.noaa.gov/lifecycle-probe', Boolean);
      probe.enabled = true;
      probe.hold = true;
      const oldRemote = remote().then(() => 'fulfilled', () => 'cancelled');
      const oldLocal = loadFutureKp();
      // Dismiss the real page only after both simulated transports are actually in flight.
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Both held reads must start before pagehide')), 3000);
        probe.onStart = () => {
          if (probe.pending.length < 2) return;
          clearTimeout(timer);
          delete probe.onStart;
          resolve();
        };
        probe.onStart();
      });
      const initial = probe.calls.slice();
      dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      invalidateFutureKp();
      probe.hold = false;
      const hiddenLocal = await loadFutureKp();
      const hiddenRemote = await remote().then(() => 'fulfilled', () => 'cancelled');
      const closed = probe.calls.slice();
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      for (const pending of probe.pending) {
        if (pending.source === 'local') pending.resolve(new Response(JSON.stringify({ kp: { obsolete: {} } })));
        else pending.reject(new TypeError('Obsolete connection'));
      }
      const discarded = await Promise.all([oldRemote, oldLocal]);
      const beforeNew = probe.calls.slice();
      const currentRemote = await remote();
      const currentLocal = await loadFutureKp();
      const afterNew = probe.calls.slice();
      // Hiding a live tab alone must keep its current readers usable.
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      const background = await remote();
      delete document.hidden;
      probe.enabled = false;
      return { initial, hiddenLocal, hiddenRemote, closed, discarded, beforeNew, currentRemote, currentLocal, afterNew, background };
    });
    await p.evaluate(() => {
      addEventListener('pagehide', event => {
        const probe = window.pageReadProbe;
        const count = probe.calls.length;
        probe.enabled = true;
        invalidateFutureKp();
        void fetchTextWithCORS('https://services.swpc.noaa.gov/lifecycle-probe').catch(() => {});
        void loadFutureKp();
        sessionStorage.setItem('lifecycle-native-exit', JSON.stringify({trusted:event.isTrusted, extra:probe.calls.length-count}));
      }, {once:true});
    });
    await p.goto(base + 'document-exit', {waitUntil:'load'});
    const nativeExit = await p.evaluate(() => JSON.parse(sessionStorage.getItem('lifecycle-native-exit')));
    assert.deepEqual(nativeExit, {trusted:true, extra:0}, 'native browser navigation must suppress old document reads');
    await p.goBack({waitUntil:'commit'});
    await p.waitForFunction(() => typeof fetchTextWithCORS === 'function');
    const restored = await p.evaluate(async () => ({
      source: await fetchTextWithCORS('https://services.swpc.noaa.gov/lifecycle-probe'),
      persisted: sessionStorage.getItem('lifecycle-native-return') === 'true'
    }));
    assert.ok(restored.source);
    assert.deepEqual(result.initial, ['remote', 'local']);
    assert.deepEqual(result.closed, result.initial, 'pagehide must suppress new local and fallback reads');
    assert.deepEqual(result.beforeNew, result.initial, 'old promises must not start a request after pageshow');
    assert.deepEqual(result.hiddenLocal, {});
    assert.equal(result.hiddenRemote, 'cancelled');
    assert.deepEqual(result.discarded, ['cancelled', {}]);
    assert.deepEqual(result.afterNew, ['remote', 'local', 'remote', 'local']);
    assert.ok(result.currentRemote && result.background);
    assert.equal(result.currentLocal.probe.source, 'fixture');
    console.log('PASS page lifecycle: native exit and back (persisted=' + restored.persisted + '), discarded old promises, restored generation and background reads');
  } finally { await context.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/g-index/`;
  const browser = await browserType.launch(browserType === chromium && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    await verifyPageLifetime(browser, base);
    await verifyFutureKpTransfer(browser, base);
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, locale: 'uk-UA', timezoneId: 'Europe/Kyiv', serviceWorkers: 'allow' });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.fulfill({
      status: 503,
      headers: { 'access-control-allow-origin': '*' },
      body: 'External sources are unavailable in this fixture'
    }));
    async function visit(at) {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        const fetchFromPage = window.fetch.bind(window);
        window.fetch = (resource, options) => {
          const url = new URL(resource instanceof Request ? resource.url : resource, location.href);
          if (/^https?:$/.test(url.protocol) && url.origin !== location.origin) {
            return Promise.resolve(new Response('External sources are unavailable in this fixture', { status: 503 }));
          }
          return fetchFromPage(resource, options);
        };
        window.__fp582LateForecastUpdates = 0;
        window.addEventListener('gindex:sw-data-updated', event => {
          if (event.detail?.url && new URL(event.detail.url).pathname.endsWith('/consumer_cloud/forecast.json')) window.__fp582LateForecastUpdates++;
        });
      });
      await page.clock.setFixedTime(new Date(at));
      await page.goto(base + 'index.html#today', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => window.__srConsumerLoadState === 'ready' && !!document.querySelector('[data-p0-feed-state]'), null, { timeout: 30000 });
      await page.waitForTimeout(DELAY_MS + 6000);
      const state = await page.evaluate(() => ({
        feed: document.querySelector('[data-p0-feed-state]')?.dataset.state,
        none: /Оцінки на цей день немає/.test(document.querySelector('#nrRoute-today')?.innerText || ''),
        banner: /ЗАСТАРІЛІ ДАНІ/.test(document.body.innerText),
        controlled: !!navigator.serviceWorker.controller,
        lateUpdates: window.__fp582LateForecastUpdates
      }));
      await page.close();
      return { ...state, errors };
    }
    const first = await visit(generated - WEEK + 3600000);
    await visit(generated - WEEK + 3700000);
    assert.equal(first.feed, 'fresh', 'phase 1 feed must be fresh');
    phase = 2;
    const late = await visit(generated + 3600000);
    assert(late.controlled, 'the service worker must control the page');
    assert.equal(late.none, false, 'the score must not disappear on a slow network');
    assert.equal(late.feed, 'fresh', 'a slow network must still end in a fresh formula state, got ' + late.feed);
    assert.equal(late.lateUpdates, 1, 'changed feed must trigger exactly one page refresh');
    assert.equal(late.banner, false, 'no stale-data banner once the slow read lands');
    const again = await visit(now);
    assert.equal(again.lateUpdates, 0, 'unchanged feed must not cause another refresh');
    assert.equal(again.feed, 'fresh', 'a second slow visit must stay fresh, got ' + again.feed);
    assert.deepEqual([...first.errors, ...late.errors, ...again.errors], []);
    console.log(`PASS slow network refresh: ${DELAY_MS} ms headers, week-old cache replaced in the same visit`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
