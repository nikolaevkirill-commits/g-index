'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

async function main() {
  const index = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  const worker = await fs.readFile(path.join(root, 'sw.js'), 'utf8');
  const natal = await fs.readFile(path.join(root, 'natal_sky_v1.js'), 'utf8');
  const feed = JSON.parse(await fs.readFile(path.join(root, 'consumer_cloud/forecast.json'), 'utf8'));
  const publishedAt = Date.parse(feed.generated_at);
  const refreshedAt = new Date(publishedAt + 60000).toISOString();
  const updatedFeed = structuredClone(feed);
  updatedFeed.generated_at = refreshedAt;
  for (const row of Object.values(updatedFeed.days)) {
    const formula = row.channels?.source_formula;
    if (formula?.generated_at) formula.generated_at = refreshedAt;
  }
  let refreshFeed = false;
  let next = false;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const file = path.resolve(root, '.' + (decodeURIComponent(url.pathname) || '/') +
      (url.pathname.endsWith('/') ? 'index.html' : ''));
    const ext = path.extname(file);
    if (!file.startsWith(root + path.sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      let body;
      switch (path.basename(file)) {
        case 'index.html':
          body = index.replace('<head>', '<head><meta name="test-release" content="' + (next ? 'new' : 'old') + '">');
          break;
        case 'sw.js':
          body = next ? worker : worker.replace(/const CACHE_VERSION = '[^']+'/, "const CACHE_VERSION = 'play-return-test-old'");
          break;
        case 'natal_sky_v1.js':
          body = next ? natal : natal.replace(/window\.NRNatalSky=\{lines,html:withBirthChart,/, 'window.NRNatalSky={lines,html,');
          assert(next || body !== natal);
          break;
        case 'forecast.json':
          body = JSON.stringify(refreshFeed ? updatedFeed : feed);
          break;
        default:
          body = await fs.readFile(file);
      }
      response.writeHead(200, {'content-type':types[ext] || 'application/octet-stream', 'cache-control':'no-store'}).end(body);
    } catch (error) {
      const missing = error.code === 'ENOENT';
      if (!missing) console.error(error.message);
      response.writeHead(missing ? 404 : 500).end();
    }
  });
  const browser = await chromium.launch();
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const ctx = await browser.newContext({locale:'uk-UA', timezoneId:'Europe/Kyiv', viewport:{width:390,height:844}});
    await ctx.route(url => url.origin !== origin, route => route.abort());
    const page = await ctx.newPage();
    await page.clock.install({time:new Date(publishedAt + 3600000)});
    await page.goto(origin + '/?channel=play#today');
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout:90000});
    // Start on a page that was already controlled when opened.
    await page.reload();
    const today = page.locator('#nrRoute-today');
    await today.locator('[data-day-you]').first().waitFor();
    const link = today.locator('a[href^="natal.html"]');
    assert.equal(await link.count(), 0);
    const draftToggle = today.locator('details.nr-dv-you-form > summary');
    const draft = today.locator('[data-natal-form] input[name=date]');
    await draftToggle.click();
    await draft.fill('2000-01-15');
    await draftToggle.click();
    assert.equal(await draft.inputValue(), '2000-01-15');
    assert(Number.isFinite(publishedAt));
    const key=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(publishedAt+3600000);
    const row=feed.days[key]?.channels?.source_formula;
    const missing=row?.available===false&&row.status==='missing_kp';
    if(missing)assert.equal(row.value,null);
    const checkFeed=async expected=>{
      await page.waitForFunction(({stamp,absent}) =>
        window.__nrConsumerDeliveryAt===stamp&&window.__nrConsumerGeneratedAt===(absent?null:stamp),
        {stamp:expected,absent:missing},{timeout:30000});
    };
    await checkFeed(feed.generated_at);
    assert.notEqual(feed.generated_at,refreshedAt);
    await page.evaluate(() => {
      window.testOriginalDocument = true;
      document.activeElement?.blur();
    });
    const resume = () => page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {configurable:true, value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const firstStamp=await page.evaluate(()=>window.__nrFormulaFeedStamp);
    refreshFeed = true;
    await resume();
    await checkFeed(refreshedAt);
    await page.waitForFunction(prev=>window.__nrFormulaFeedStamp>prev, firstStamp, {timeout:30000});
    assert.equal(await page.evaluate(() => window.testOriginalDocument), true, 'a feed refresh must stay in the same document');
    next = true;
    await resume();
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting,
      null, {polling:200, timeout:90000});
    assert.equal(await draft.inputValue(), '2000-01-15', 'a collapsed, unfocused draft must survive both refreshes');
    assert.equal(await page.locator('meta[name=test-release]').getAttribute('content'), 'old');
    await draftToggle.click();
    await draft.fill('');
    await draftToggle.click();
    await page.evaluate(() => document.activeElement?.blur());
    await resume();
    try {
      await link.first().waitFor({timeout:25000});
    } catch (error) {
      console.error(await page.evaluate(async () => ({
        documentRelease: document.querySelector('meta[name=test-release]')?.content,
        hidden: document.hidden,
        route: document.querySelector('.nr-route.active')?.id,
        online: navigator.onLine,
        fieldFocused: document.activeElement?.tagName,
        waiting: (await navigator.serviceWorker.getRegistration())?.waiting?.state,
        sent: window.__nrUpdateTicket?.sent,
        resumeAllowed: window.__nrUpdateTicket?.canAutoReload?.(),
        openDialogIds: [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')]
          .filter(element => element.getClientRects().length).map(element => element.id)
      })));
      throw error;
    }
    assert.equal(await page.locator('meta[name=test-release]').getAttribute('content'), 'new');
    assert.equal(await page.evaluate(() => window.testOriginalDocument), undefined);
    assert.equal(new URL(page.url()).searchParams.get('channel'), 'play');
    assert.equal(new URL(page.url()).hash, '#today');
    await checkFeed(refreshedAt);
    await page.waitForFunction(()=>window.__nrFormulaFeedStamp>0,null,{timeout:30000});
    await link.first().click();
    assert.equal(new URL(page.url()).pathname, '/natal.html');
    await page.locator('#date').waitFor();
    console.log('PASS: Play resume refreshed the feed in place and adopted the new shell after the editable field closed');
  } finally {
    await browser.close();
    server.close();
    server.closeAllConnections();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
