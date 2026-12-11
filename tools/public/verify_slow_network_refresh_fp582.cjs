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

let phase = 1;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.gz': 'application/gzip' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  let rel = decodeURIComponent(url.pathname);
  if (!rel.startsWith('/g-index/')) return response.writeHead(404).end();
  rel = rel.slice('/g-index/'.length) || 'index.html';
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

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/g-index/`;
  const browser = await browserType.launch(browserType === chromium && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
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
