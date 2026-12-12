importScripts('./runtime_diagnostics_v1.js','./civil_time_v1.js?v=fp569f-global');
// G-Index service worker. Navigations, HTML, JS and data (.json/.jsonl/.csv) are network-first with a
// cached fallback. Versioned packed scripts and other static assets are cache-first.
// Bump CACHE_VERSION whenever index.html or a cached shell asset changes.
const CACHE_VERSION = 'fp582-dasha-20261212';
const CACHE_PREFIX = 'gindex-'; // G-Index cache namespace; do not remove the prefix.
const SHELL_CACHE = `${CACHE_PREFIX}shell-${CACHE_VERSION}`;
const DATA_CACHE = `${CACHE_PREFIX}data-${CACHE_VERSION}`;
const ON_DEMAND_ASSETS = new Set(['city_directory_v1.json.gz?v=fp569q-audit','cosmos_ngc4449_v1.webp',
  'backdrop_ngc1672_v1.webp','backdrop_carina_v1.webp','backdrop_saturn_v1.webp','backdrop_paranal_v1.webp',
  'theme_panchanga.webp','theme_forecast.webp','theme_journal.webp']
  .map(asset=>new URL(asset,self.registration.scope).href));
const NETWORK_FIRST_TIMEOUT_MS = 2500;
const OPTIONAL_INSTALL_TIMEOUT_MS = 5000;
const NETWORK_BODY_TIMEOUT_MS = 15000; // FP542: upper bound for reading a response body
// Uncached images/fonts/CSS must not keep the old worker alive indefinitely
// while an update waits for its fetch events to finish. The deadline applies only
// while an update is pending (waiting/installing worker), so a slow but healthy
// network without an update is not cut off. In-flight fetches are armed on updatefound.
const inflightAssets = new Set();
function updatePending() { const r = self.registration; return !!(r && (r.waiting || r.installing)); }
function armAssetDeadline(entry) {
  clearTimeout(entry.timer); entry.armed = true;
  entry.timer = setTimeout(() => entry.controller.abort(), entry.headers ? NETWORK_BODY_TIMEOUT_MS : NETWORK_FIRST_TIMEOUT_MS);
}
try { self.registration.addEventListener('updatefound', () => { for (const e of inflightAssets) if (!e.armed) armAssetDeadline(e); }); }
catch (_e) { globalThis.NRDiagnostics?.record('catch.asset_deadline','recoverable'); }
async function fetchBoundedAsset(request) {
  const entry = { controller: new AbortController(), headers: false, armed: false, timer: 0 };
  inflightAssets.add(entry);
  try {
    if (updatePending()) armAssetDeadline(entry);
    const response = await fetch(request, { signal: entry.controller.signal });
    if (response.type === 'opaque' || response.type === 'opaqueredirect') return response;
    entry.headers = true;
    if (entry.armed || updatePending()) armAssetDeadline(entry);
    const body = await response.arrayBuffer();
    return new Response([204,205,304].includes(response.status) ? null : body,
      {status:response.status,statusText:response.statusText,headers:response.headers});
  } finally { clearTimeout(entry.timer); inflightAssets.delete(entry); }
}
let lastRequestOrder=0;
const pendingPublicReads=new Map();
const publicFeeds=new Set([
  'consumer_cloud/final_score_decisions.json',
  'consumer_cloud/forecast.json',
  'consumer_cloud/sky.json',
  'consumer_cloud/space_weather.json'
].map(path=>new URL(path,self.registration.scope).href));

function publicReadKey(req) {
  if (req.destination || !publicFeeds.has(req.url) || req.headers.has('authorization') || req.headers.has('range')) return null;
  // Only identical public reads share a network response. Explicit query variants and
  // requests with different fetch semantics keep their independent freshness checks.
  return JSON.stringify([req.url,req.cache,req.credentials,req.mode,req.redirect,req.integrity,
    req.referrer,req.referrerPolicy,[...req.headers]]);
}

// fp582: the 2.5 s header budget is a *soft* deadline. When it passes, a cached copy
// is served at once, but the physical network read keeps running (up to the hard
// deadline) and refreshes the cache when it lands. A slow mobile network can no
// longer pin the data cache to an old copy for days.
const NETWORK_HARD_TIMEOUT_MS = 30000;
const RECENT_NETWORK_COPY_MS = 10*60000;
async function readData(req,headerTimeoutMs) {
  const controller=new AbortController();
  const headerTimer=setTimeout(()=>controller.abort(),headerTimeoutMs);
  let fresh;
  try { fresh=await fetch(req,{signal:controller.signal}); }
  finally { clearTimeout(headerTimer); }
  if(!fresh.ok)throw new Error(`HTTP ${fresh.status} for ${req.url}`);
  const bodyTimer=setTimeout(()=>controller.abort(),NETWORK_BODY_TIMEOUT_MS);
  try {
    const body=await fresh.arrayBuffer();
    return {body,headers:fresh.headers,meta:{status:fresh.status,statusText:fresh.statusText},fetchedAt:Date.now()};
  } finally { clearTimeout(bodyTimer); }
}
// Highest request order already written per cache key. An older read may still
// write while no newer read has succeeded; a newer write is never overwritten.
const writtenOrder=new Map();
function writeDataCache(read,cacheKey){
  if(read.cacheWrite)return read.cacheWrite;
  read.cacheWrite=(async()=>{
    const {body,headers,meta,fetchedAt}=await read.result;
    const cache=await caches.open(DATA_CACHE);
    if((writtenOrder.get(cacheKey)||0)>read.order)return false;
    const stampedHeaders=new Headers(headers);stampedHeaders.set('x-gindex-cached-at',String(fetchedAt));
    writtenOrder.set(cacheKey,read.order);
    await cache.put(cacheKey,new Response(body,{...meta,headers:stampedHeaders}));
    return true;
  })().catch(()=>{globalThis.NRDiagnostics?.record('catch.323','recoverable');return false;});
  return read.cacheWrite;
}
function softDeadline(ms){let t;const p=new Promise(r=>{t=setTimeout(()=>r(SOFT_TIMEOUT),ms)});p.cancel=()=>clearTimeout(t);return p;}
const SOFT_TIMEOUT=Symbol('soft-timeout');
function beginDataRead(req,backgroundRefresh) {
  const key=publicReadKey(req);
  const pending=key&&pendingPublicReads.get(key);
  if(pending)return pending;
  const order=lastRequestOrder=Math.max(Date.now(),lastRequestOrder+0.001);
  const read={order,cacheWrite:null,result:readData(req,backgroundRefresh?NETWORK_HARD_TIMEOUT_MS:NETWORK_FIRST_TIMEOUT_MS).finally(()=>{
    if(key)pendingPublicReads.delete(key);
  })};
  read.result.catch(()=>{}); // a background read that nobody awaits must not surface as unhandled
  if(key)pendingPublicReads.set(key,read);
  return read;
}
async function reportDelivery(event, type, fetchedAt, requestOrder){
  try{const client=event.clientId?await self.clients.get(event.clientId):null;
    if(client)client.postMessage({type,fetchedAt,requestOrder,url:event.request.url,ageUnknown:fetchedAt===null});
  }catch(_e){ globalThis.NRDiagnostics?.record('catch.321','recoverable'); } // A delivery notification must never change the fetch result.
}
// A late network read refreshes every open page of this scope, not only the requester.
async function broadcastDelivery(type,fetchedAt,requestOrder,url){
  try{for(const client of await self.clients.matchAll({type:'window'}))
    client.postMessage({type,fetchedAt,requestOrder,url,late:true,ageUnknown:fetchedAt===null});
  }catch(_e){ globalThis.NRDiagnostics?.record('catch.321b','recoverable'); }
}
async function deliveryResponse(response,mode){
  const headers=new Headers(response.headers);headers.set('x-gindex-delivery',mode);
  return new Response(await response.clone().arrayBuffer(),{status:response.status,statusText:response.statusText,headers});
}

const SHELL_ASSETS = [
  './civil_time_v1.js?v=fp569f-global',
  './sw_update_coordination_v1.js?v=fp573-drain',
  './day_context_v1.js?v=mobile-clarity1',
  './cloud_cover_v1.js?v=fp579-cloud-optin',
  './sky_time_v1.js?v=fp579-cloud',
  './event_reminder_v1.js?v=fp579-reminders-android-https',
  './sky_live_loader_v1.js?v=fp581-dome',
  './sky_live_v1.js?v=fp581-dome',
  './sky_dome_v1.js?v=fp581-dome',
  './live_sky_backdrop_v1.js?v=fp581-live',
  './sky_ovation_v1.js?v=1',
  './moon_gl_v1.js?v=fp569n-integrated',
  './sky_evening_v1.js?v=fp569o-horizon',
  './share_card_v1.js?v=fp569r-design',
  './glossary_v1.js?v=fp577-reveal',
  './journal_stats_v1.js?v=fp569n',
  './day_summary.html',
  './day_summary_v1.js',
  './day_summary_v1.css',
  './personal_dayline.html',
  './personal_dayline.css?v=fp577-glass',
  './personal_dayline_model.js?v=fp572-natal',
  './personal_dayline_activity.js',
  './personal_dayline_factors.js',
  './personal_dayline_scene.js',
  './personal_dayline_election.js',
  './personal_dayline_snapshot.js',
  './personal_dayline_ui.js?v=fp582-birth-zone',
  './meeus_core_v1.js',
  './lunar_core_v1.js?v=fp572-lunar-display',
  './dayline_view_v1.js?v=fp573-names',
  './dayline_view_v1.css',
  './dayline_i18n_v1.js',
  './dayline_adapter_v1.js?v=fp572-lunar',
  './dayline_async_v1.js?v=fp573-offline',
  './dayline_worker_v1.js?v=fp573-offline',

  './nocturne_v1.css',
  './nocturne_v1.js',
  './festival_astronomy_adapter_v1.js',
  './festival_decision_engine_v1.js',
  './festival_decision_v1.css',
  './festival_decision_view_v1.js',
  './festival_evidence_v1.js',

  './observance_source_registry_v1.js',
  './observances_tanita_v1.js',
  './panchanga_civil_adapter.js',
  './own_calendar_v1.js','./research_observances_v1.js','./research_observances_view.js?v=fp568-review-20261107',
  './panchanga_app_bridge.js',
  './r9_shell.css',
  './panchanga_civil_view.css',
  './panchanga_civil_scene.js',
  './panchanga_civil_view.js?v=fp569f-global',
  './preview-v4/public_preview_policy.js',
  './design-v4.html',
  './classic.html',
  './preview-v4/desktop_v1.css?v=d1',
  './preview-v4/atlas_motion.css?v=v7-2',
  './preview-v4/consumer_overview_v1.js?v=fp577-fast-handoff',
  './preview-v4/core_runtime_v1.js?v=fp578-receipt-zone',
  './preview-v4/design_candidate.css?v=v7-3',
  './preview-v4/design_candidate.js',
  './preview-v4/design_scale.js',
  './preview-v4/locale_bridge_v1.js?v=fp569r-release',
  './preview-v4/locale_overview_v1.js?v=fp573-terms',
  './preview-v4/product_shell_v1.js?v=fp582-late-refresh',
  './preview-v4/design_b/integration.css?v=v7-2',
  './preview-v4/design_b/palette/palette.css?v=v7-2',
  './preview-v4/design_b/palette/palette.js',
  './preview-v4/design_b/states/states.css?v=v7-2',
  './preview-v4/design_b/states/states.js',
  './preview-v4/design_b/assets/field-lines.svg',
  './preview-v4/design_b/assets/icon-forecast.svg',
  './preview-v4/design_b/assets/icon-night.svg',
  './preview-v4/design_b/assets/icon-panchanga.svg',
  './preview-v4/design_b/assets/icon-today.svg',
  './preview-v4/design_b/assets/moon-crescent.svg',
  './preview-v4/design_b/assets/samrat-yantra.svg',
  './preview-v4/design_b/css/fonts.css?v=v7-2',
  './preview-v4/design_b/fonts/fira-sans-cyrillic-400-normal.woff2',
  './preview-v4/design_b/fonts/fira-sans-cyrillic-500-normal.woff2',
  './preview-v4/design_b/fonts/fira-sans-cyrillic-600-normal.woff2',
  './preview-v4/design_b/fonts/fira-sans-latin-400-normal.woff2',
  './preview-v4/design_b/fonts/fira-sans-latin-500-normal.woff2',
  './preview-v4/design_b/fonts/fira-sans-latin-600-normal.woff2',
  './preview-v4/design_b/fonts/literata-cyrillic-400-normal.woff2',
  './preview-v4/design_b/fonts/literata-cyrillic-600-normal.woff2',
  './preview-v4/design_b/fonts/literata-latin-400-normal.woff2',
  './preview-v4/design_b/fonts/literata-latin-600-normal.woff2',
  './preview-v4/design_b/fonts/OFL-FiraSans.txt',
  './preview-v4/design_b/fonts/OFL-Literata.txt',
  './preview-v4/design_b/scenes/locale_extra_v1.js',
  './preview-v4/design_b/scenes/scenes.css?v=v7-3',
  './preview-v4/design_b/scenes/scenes.js?v=fp569c-scenes-provenance',
  './preview-v4/sky_scene_v1.js?v=fp572-sky',
  './preview-v4/sky_scene_v1.css?v=fp569r-reaudit',
  './preview-v4/app_today_v1.js?v=fp573-compact',
  './preview-v4/app_today_v1.css?v=app1',
  './natal_sky_v1.js?v=fp582-dasha-sensitivity',
  './day_verdict_v1.js?v=fp582-preserve-birth-form',
  './space_scene_gl_v1.js?v=fp569r-noaa-locales',
  './space_scene_v1.js?v=fp582-shared-read',
  './earth_bluemarble_v1.webp?v=fp569q',
  './week_ahead_v1.js?v=fp569r-preaudit',
  './moon_month_v1.js?v=fp569h-p8',
  './kp_threshold_v1.js?v=fp569f-global',
  './day_verdict_v1.css?v=dv5',
  './shared_day_v1.js?v=sd1',

  './design-b17.html',
  './preview-b17/consumer_overview_v1.js?v=fp577-fast-handoff',
  './preview-b17/design_candidate.css',
  './preview-b17/design_candidate.js',
  './preview-b17/design_scale.js',
  './preview-b17/locale_bridge_v1.js?v=fp569r-release',
  './preview-b17/locale_overview_v1.js?v=fp573-terms',
  './preview-b17/product_shell_v1.js?v=fp582-late-refresh-c',
  './preview-b17/design_b/integration.css',
  './preview-b17/design_b/assets/field-lines.svg',
  './preview-b17/design_b/assets/icon-forecast.svg',
  './preview-b17/design_b/assets/icon-night.svg',
  './preview-b17/design_b/assets/icon-panchanga.svg',
  './preview-b17/design_b/assets/icon-today.svg',
  './preview-b17/design_b/assets/moon-crescent.svg',
  './preview-b17/design_b/assets/samrat-yantra.svg',
  './preview-b17/design_b/css/fonts.css',
  './preview-b17/design_b/fonts/fira-sans-cyrillic-400-normal.woff2',
  './preview-b17/design_b/fonts/fira-sans-cyrillic-500-normal.woff2',
  './preview-b17/design_b/fonts/fira-sans-cyrillic-600-normal.woff2',
  './preview-b17/design_b/fonts/fira-sans-latin-400-normal.woff2',
  './preview-b17/design_b/fonts/fira-sans-latin-500-normal.woff2',
  './preview-b17/design_b/fonts/fira-sans-latin-600-normal.woff2',
  './preview-b17/design_b/fonts/literata-cyrillic-400-normal.woff2',
  './preview-b17/design_b/fonts/literata-cyrillic-600-normal.woff2',
  './preview-b17/design_b/fonts/literata-latin-400-normal.woff2',
  './preview-b17/design_b/fonts/literata-latin-600-normal.woff2',
  './preview-b17/design_b/fonts/OFL-FiraSans.txt',
  './preview-b17/design_b/fonts/OFL-Literata.txt',
  './preview-b17/design_candidate.js?v=phone1',
  './preview-b17/design_b/integration.css?v=phone1',

  './index.html',
  './theme_moon.webp',
  './locale_core_v1.js?v=fp569r-release',
  './locale_overview_v1.js?v=fp573-terms',
  './locale_bridge_v1.js?v=fp569r-release',
  './panchanga_reference_check_v1.json',
  './play_channel.js',
  './runtime_diagnostics_v1.js',
  './lifecycle_refresh_v1.js',
  './presentation_runtime_v1.js',
  './product_render_queue_v1.js',
  './moon_phase_v1.js',
  './expert_start_advice_v1.js?v=1',
  './p0_layout_v1.js?v=fp581-live',
  './three_day_forecast_v1.js?v=fp578-source-refresh',
  './forecast_day_timeline_v1.js?v=fp573-day-strip',
  './p0_layout_v1.css',
  './wow_reviewed_v1.css',
  './sky_panorama_v1.webp',
  './fonts_wow/lora.woff',
  './fonts_wow/manrope.woff',
  './fonts_wow/OFL_Lora.txt',
  './fonts_wow/OFL_Manrope.txt',

  './score_semantics_v1.js',
  './consumer_authority_v1.js',
  './forecast_journal_v1.js',
  './push_client_v1.js?v=fp577-permission',
  './core_runtime_v1.js?v=fp578-receipt-zone-c',
  './mobile_navigation_v1.js',
  './product_shell_v1.js?v=fp582-late-refresh-c',
  './plan_calendar_v1.js',
  './native_reminder_v1.js',
  './native_reminder_ui_v1.js',
  './onboarding_v1.js',
  './local_telemetry_v1.js',
  './decision_journal_v1.js',
  './audit_copy_v1.js',
  './privacy_accessibility_v1.js',
  './notification_runtime_v1.js',
  './transition_runtime_v1.js',
  './transition_client_v1.js?v=fp577-permission',
  './consumer_overview_v1.js?v=fp577-fast-handoff',
  './calendar_context_v1.js',
  './consumer_overview_v1.css',
  './local_storage_v1.js',
  './privacy.html',
  './terms.html',
  './account-deletion.html',
  './manifest.json',
  './icon192.png',
  './icon512.png',
  './astronomy-engine-2.1.19.min.js',
  './engine_tag_parser.js',
  './engine_tag_aliases_v1.json',
  './SILSO_REFRESH_STATUS_v1.json',
  './future_kp.json',
  './SYSTEM_HEALTH_STATUS_v1.json',
  './panchanga_shadow_feed_v1.json',
  './data_manifest.json',
  './SOURCE_ROUTING_AUDIT_v1.json',
  './SPACE_WEATHER_CONTEXT_v1.json',
  './KP_HOURLY_ALERT_v2.json',
  './BGS_SPACE_WEATHER_v1.json',
  './INDEPENDENT_FORECAST_CONTRACT_v1.json',
  './INDEPENDENT_FORECAST_FEED_v1.json',
  './TARGET_CONTRACT_FP463.json',
  './PROSPECTIVE_PREREGISTRATION_FP463.json',
  './OUTCOME_INTAKE_FORM_v1.html'
];

// These scripts are immutable at their versioned request URLs. The build check
// verifies their gzip bodies against the public JavaScript sources.
const PACKED_SHELL_HASHES = Object.freeze({
  './sky_time_v1.js': '5501f855a633f3c4e060a095693ecc27fca2ba054ad39f49c19500787f8d2a3d',
  './preview-v4/product_shell_v1.js': 'a6d6fcb3b70eba2264d77a19ec433eff8bae57d37472119b7dfc4fe49830bda9',
  './product_shell_v1.js': '63a0ca67c36cce37c944e4234769f43c32e8cfe2e46893dbb60e3fb0c8d81581',
  './core_runtime_v1.js': 'f9e68e9ca94b7fb9bf17d64e9f7349c02a9acd32d6535c0e89fe87289e32e586',
  './locale_overview_v1.js': '5d5255667f927c83c6343185ae383cc98fafe1cdb1cf9285807d5a02bb1c76aa',
  './preview-v4/core_runtime_v1.js': '280ea267be74a090d9f6a4f1e43c22b62e1b781e5531fa80a01e54b5bd230580',
  './preview-v4/locale_overview_v1.js': '6025604a9d732ee41a857507634c6edc55332cbc5434668bc27c832562197dd7',
});
const CAN_UNPACK_SHELL = typeof DecompressionStream === 'function';
const packedShellScripts = new Map();
if (CAN_UNPACK_SHELL) {
  for (const asset of SHELL_ASSETS) {
    const path = asset.split('?')[0];
    const sha256 = PACKED_SHELL_HASHES[path];
    if (!sha256) continue;
    const original = new URL(asset, self.registration.scope);
    const archive = new URL(original);
    archive.pathname += '.gz';
    packedShellScripts.set(original.href, {url: archive.href, sha256});
  }
}

async function verifyPackedScripts(cache) {
  for (const {url, sha256} of packedShellScripts.values()) {
    const archived = await cache.match(url);
    const digest = archived && await crypto.subtle.digest('SHA-256', await archived.arrayBuffer());
    const hex = digest && Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
    if (hex !== sha256) throw new Error('Invalid packed shell script: ' + url);
  }
}

async function packedScriptResponse(req, archive) {
  const cache = await caches.open(SHELL_CACHE);
  const packed = await cache.match(archive.url);
  if (!packed?.body) return fetchBoundedAsset(req);
  const body = packed.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(body, {
    headers: {'Content-Type': 'application/javascript; charset=utf-8', 'x-gindex-delivery': 'cached'}
  });
}

self.addEventListener('install', (event) => {
  // fp312: remain waiting until the user presses the visible Update button.
  // Automatic skipWaiting + the 5-minute update probe caused surprise full-page
  // reloads (a black screen while the 1.4 MB dashboard initialized).
  event.waitUntil(
    caches.open(SHELL_CACHE)
      // Install the required app shell atomically. Decorative previews are best-effort;
      // route backdrops, research data and the spreadsheet reader are cached on first use.
      // A required failure rejects the install and leaves the previous active worker intact.
      .then(async (cache) => {
        const optional = (u) => /^\.\/preview-(?:v4|b17)\/.*\.svg(?:\?|$)/.test(u);
        const lazy = (u) => u === './design-b17.html' || u.startsWith('./preview-b17/');
        const fresh = (u) => new Request(new URL(u,self.registration.scope),{cache:'reload',priority:'low'});
        const required = SHELL_ASSETS.filter((u) => !optional(u) && !lazy(u)).map((asset) => {
          const original = new URL(asset, self.registration.scope).href;
          return fresh(packedShellScripts.get(original)?.url || original);
        });
        await cache.addAll(required);
        await verifyPackedScripts(cache);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), OPTIONAL_INSTALL_TIMEOUT_MS);
        try {
          const results = await Promise.allSettled(SHELL_ASSETS.filter((u) => optional(u) && !lazy(u)).map(async (u) => {
            const response = await fetch(fresh(u), { signal: controller.signal });
            if (!response.ok || response.status === 206) throw new Error(`HTTP ${response.status} for ${u}`);
            await cache.put(u, response);
          }));
          if (results.some((r) => r.status === 'rejected')) globalThis.NRDiagnostics?.record('sw.decoration_precache_partial', 'recoverable');
        } finally {
          clearTimeout(timer);
        }
      })
      .catch(async (error) => {globalThis.NRDiagnostics?.record('promise.catch.13','recoverable');
        // A partial/empty new cache must never be allowed to activate and
        // replace the last-known-good worker. addAll is atomic; remove the
        // empty cache and propagate the failure so this install is rejected.
        await caches.delete(SHELL_CACHE);
        throw error;
      })
  );
});

// fp359: the page's Update button posts SKIP_WAITING. Without this listener a
// newly installed worker remained in waiting forever and the blue update bar
// reappeared after every reload.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    const manifest = await shell.match('./manifest.json');
    if (!manifest) {
      throw new Error(`Refusing activation: ${SHELL_CACHE} is not populated`);
    }
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith(CACHE_PREFIX) && k !== SHELL_CACHE && k !== DATA_CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

const SITE_EXCLUDED = ["AUTO_PROSPECTIVE_STATUS_v1.json", "EXCEL_FORMULA_INTEGRITY_STATUS_v1.json", "FP463_CHANNEL_SCORECARD.json", "FP463_PROSPECTIVE_STATUS.json", "FUTURE_CALENDAR_ADVISORY_v1.json", "MODEL_QUALITY_AUDIT_v1.json", "OUTCOME_LEDGER_STATUS_v1.json", "PANCHANGA_ASTRONOMY_ENGINE_CROSSCHECK_v1.json", "SHADOW_MODEL_PROMOTION_STATUS_v1.json", "TANITA_2Y_PROMOTION_GATE_v1.json", "TANITA_MANUAL_HOLDOUT_STATUS_v1.json", "TANITA_P0_REVIEW_IMPORT_STATUS_v1.json", "TANITA_P0_REVIEW_STATUS_v1.json", "TANITA_REVIEW_PRIORITY_STATUS_v1.json","product","backup_before_fp458_shell_deploy_20260831","deploy/AUDIT_RECALC_v88_8_30.md","deploy/AUDIT_RECALC_v88_8_31.md","deploy/AUDIT_RECALC_v88_8_33.md","deploy/AUDIT_RECALC_v88_8_34.md","deploy/CANONICAL_SPEC_v1_8.md","deploy/DEPLOY_GITHUB_PAGES.md","deploy/DEPLOY_NOW (1).md","deploy/DEPLOY_NOW.md","deploy/DEPLOY_STEPS.md","deploy/DEPLOY_v68_4.md","deploy/FILE_REGISTRY.md","deploy/HANDOFF_v87_61.md","deploy/PDF49_SCORES_18_05_31_05.json","deploy/SCHEMA_v1.sql","deploy/STATE.md","deploy/UPLOAD_THESE_FILES.txt","deploy/_config.yml","deploy/_headers","deploy/add_chrono_day.py","deploy/backtest.html","deploy/build_truth_layer.py","deploy/calendar_tags_2025_2026.json","deploy/chrono_analyze.py","deploy/chrono_daily.json","deploy/chrono_panel.json","deploy/dashboard_3class.html","deploy/decision_rule_sensitivity.json","deploy/dst_archive.json","deploy/engine_v15_3_vs_pdf_merged.csv","deploy/engine_v18_8_v88_8_19.json","deploy/engine_v18_8_v88_8_28.json","deploy/engine_v18_8_v88_8_30.json","deploy/engine_v18_8_v88_8_31.json","deploy/engine_v18_8_v88_8_33.json","deploy/engine_v18_8_v88_8_34.json","deploy/excel_canonical.json","deploy/expert_overrides_v3.json","deploy/fetch_kp_v2.py","deploy/forecast_engine_v14_10_1.py","deploy/future_kp.json","deploy/g_extended_v2_coefs.json","deploy/generate_bulletin.py","deploy/generate_forecast_pdf.py","deploy/gfz_kp_archive.json","deploy/index_fp117_FIXED.html","deploy/kp_update.log","deploy/overlay_model_v1.json","deploy/panchanga_sign_priors.json","deploy/pdf48_ground_truth_v6.json","deploy/prospective_regime_tracker.py","deploy/recalc_snapshot_2026-05-11_24_v88_8_28.json","deploy/recalc_snapshot_2026-05-11_24_v88_8_30.json","deploy/run_candidate_tests.py","deploy/run_canonical_benchmark.py","deploy/run_forecast.py","deploy/score_engine_v19_preview.py","deploy/scrape_devakan_web.py","deploy/scrape_tarita_audit7.py","deploy/supabase_schema.sql","deploy/sw_fixed.js","deploy/sw_fp117_OK.js","deploy/tag_to_text.json","deploy/update_kp.bat","deploy/update_kp.py","REAL_OUTCOME_LEDGER_v1.jsonl","gt_extension_2026_07_20_to_08_02.json","TANITA_BALANCED_REVIEW_QUEUE_v1.json","tools", "tests", "src", "outputs", "node_modules", "vendor", "Gemfile", "Gemfile.lock", "EXPERT_DECISION_REGISTRY_v1.json", "EXPERT_PDF_IMPORT_STATUS_v1.json", "engine_scores.json", "expert_overrides_v3.json", "expert_calc_scores.json", "SELECTIVE_POLICY_STRONG_RAW_v2.json", "annual_2026_27.json", "daily_master.json", "bulletin_v2.json", "chrono_panel.json", "chrono_v1.csv", "AUTO_FORECAST_FEED_v1.json", "FP463_PREDICTIONS_EXPERT_PDF.jsonl", "FP463_PREDICTIONS_FROZEN_ENGINE.jsonl", "FP463_PREDICTIONS_TANITA_IMAGE.jsonl", "FP463_REAL_OUTCOMES_APPEND_ONLY.jsonl"];
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) { globalThis.NRDiagnostics?.record('catch.322','recoverable');
    return;
  }

  const isCrossOrigin = url.origin !== self.location.origin;
  let relative;try{relative=decodeURIComponent(url.pathname).split('/').filter(Boolean)}catch(e){relative=[]}
  if(!isCrossOrigin&&SITE_EXCLUDED.some(n=>('/'+relative.join('/')+'/').includes('/'+n+'/'))){event.respondWith(Promise.resolve(new Response('Not published',{status:404,headers:{'Cache-Control':'no-store'}})));return;}

  const packed = packedShellScripts.get(url.href);
  if (packed && !req.headers.has('range')) {
    event.respondWith(packedScriptResponse(req, packed));
    return;
  }

  const isHtmlOrData =
    !isCrossOrigin && (
      req.mode === 'navigate' ||
      url.pathname.endsWith('.html') ||
      url.pathname.endsWith('.json') ||
      url.pathname.endsWith('.csv') ||
      url.pathname.endsWith('.jsonl') ||
      url.pathname.endsWith('.js')
    );

  if (isCrossOrigin) {
    // Cross-origin responses are not cached: opaque bodies cannot be stamped safely.
    return;
  }

  if (isHtmlOrData) {
    const canonicalUrl = new URL(req.url);
    canonicalUrl.searchParams.delete('fresh');
    if(canonicalUrl.pathname.endsWith('/expert_overrides_v3.json')) canonicalUrl.searchParams.delete('display');
    const cacheKey = canonicalUrl.href;
    const backgroundRefresh=publicFeeds.has(cacheKey);
    const read=beginDataRead(req,backgroundRefresh),requestOrder=read.order;
    event.respondWith((async () => {
      try {
        let first;
        if(backgroundRefresh){
          const deadline=softDeadline(NETWORK_FIRST_TIMEOUT_MS);
          try { first=await Promise.race([read.result,deadline]); } finally { deadline.cancel(); }
        }else first=await read.result;
        if(first===SOFT_TIMEOUT){
          // Serve the cache now if there is one; otherwise keep waiting for the network.
          const cached=await (await caches.open(DATA_CACHE)).match(cacheKey);
          if(cached){
            event.waitUntil((async()=>{
              try{
                const {body,fetchedAt}=await read.result;
                if(!await writeDataCache(read,cacheKey))return;
                const oldBody=new Uint8Array(await cached.arrayBuffer());
                const newBody=new Uint8Array(body);
                // Reload only on a changed response. The reload may also hit the soft deadline.
                if(!read.lateNotified&&(oldBody.length!==newBody.length||newBody.some((byte,i)=>byte!==oldBody[i]))){
                  read.lateNotified=true;
                  await broadcastDelivery('SW_FRESH_DATA',fetchedAt,requestOrder,event.request.url);
                }
              }catch(_e){ globalThis.NRDiagnostics?.record('catch.323','recoverable'); }
            })());
            throw Object.assign(new Error('soft deadline: cached copy served'),{softDeadline:true});
          }
          first=await read.result;
        }
        const {body,headers,meta,fetchedAt}=first;
        event.waitUntil(writeDataCache(read,cacheKey));
        await reportDelivery(event,'SW_FRESH_DATA',fetchedAt,requestOrder);
        const deliveredHeaders=new Headers(headers);deliveredHeaders.set('x-gindex-delivery','network');
        return new Response(body,{...meta,headers:deliveredHeaders});
      } catch (e) { globalThis.NRDiagnostics?.record('catch.325','recoverable');
        const cache = await caches.open(DATA_CACHE);
        let cached = await cache.match(cacheKey);
        if (!cached) {
          const shellCache = await caches.open(SHELL_CACHE);
          cached = await shellCache.match(cacheKey);
          // Only the application's two entry paths may fall back to its shell.
          // The navigation URL (including channel/push parameters) is retained.
          const scope = new URL(self.registration.scope);
          const index = new URL('index.html', scope);
          // v7.2 NRA-35: точка входу preview теж має офлайн-запуск із будь-якими параметрами (?channel=play)
          const preview = new URL('classic.html', scope);
          const moved = new URL('design-v4.html', scope);
          const journal = new URL('day_summary.html', scope);
          if(!cached && req.mode === 'navigate' &&
             (canonicalUrl.pathname === scope.pathname || canonicalUrl.pathname === index.pathname || canonicalUrl.pathname === preview.pathname || canonicalUrl.pathname === moved.pathname || canonicalUrl.pathname === journal.pathname)) {
            const entry = canonicalUrl.pathname === scope.pathname ? index : new URL(canonicalUrl.href);
            entry.search=''; entry.hash='';
            cached = await cache.match(entry.href) || await shellCache.match(entry.href);
          }
        }
        if (cached) {
          // Tell the page exactly when fallback data was cached, when known.
          // fp582: a copy that a network read stored minutes ago is current, not an offline
          // fallback; only older copies are reported as cached.
          let mode='cached';
          try {
            const raw=cached.headers.get('x-gindex-cached-at'),stamp=raw?Number(raw):NaN;
            const fetchedAt=Number.isFinite(stamp)&&stamp>0&&stamp<=Date.now()+5*60000?stamp:null;
            if(e?.softDeadline===true&&fetchedAt!==null&&Date.now()-fetchedAt<=RECENT_NETWORK_COPY_MS)mode='recent';
            await reportDelivery(event,mode==='recent'?'SW_FRESH_DATA':'SW_STALE_DATA',fetchedAt,requestOrder);
          } catch (_e) { globalThis.NRDiagnostics?.record('catch.326','recoverable');  /* best-effort notification; never block the response */ }
          return deliveryResponse(cached,mode);
        }
        throw e;
      }
    })());
    return;
  }

  // Cache optional assets on demand. Observatory and Save-Data need no galaxy download.
  if(req.method==='GET'&&ON_DEMAND_ASSETS.has(url.href)){
    event.respondWith((async()=>{
      const cache=await caches.open(SHELL_CACHE);
      const cached=await cache.match(req);
      if(cached)return cached;
      const response=await fetchBoundedAsset(req);
      if(response.ok){
        try{await cache.put(req,response.clone());}
        catch(_e){globalThis.NRDiagnostics?.record('catch.optional_asset_cache','recoverable');}
      }
      return response;
    })());
    return;
  }
  if (req.method === 'GET' && /\/dayline_art\/(ashwini|bharani|krittika|rohini|mrigashira|ardra|punarvasu|pushya|ashlesha|magha|purvaphalguni|uttaraphalguni|hasta|chitra|swati|vishakha|anuradha|jyeshtha|mula|purvaashadha|uttaraashadha|shravana|dhanishta|water|fire|depth|nourish)-(engraving|gouache)\.webp$/.test(new URL(req.url).pathname)) {
    event.respondWith((async()=>{const cache=await caches.open(SHELL_CACHE);const saved=await cache.match(req);if(saved)return saved;const fresh=await fetchBoundedAsset(req);if(fresh.ok)await cache.put(req,fresh.clone());return fresh;})());return;
  }
  // Remaining same-origin assets (CSS, images, fonts; not JS, see isHtmlOrData): cache-first, fall back to network.
  event.respondWith(
    caches.open(SHELL_CACHE).then(cache => cache.match(req)).then((cached) => cached || fetchBoundedAsset(req))
  );
});

// fp292: real Web Push display + deterministic deep-link routing.
// Previously the Worker delivered a payload, but the Service Worker had no
// `push`/`notificationclick` listeners, so a background delivery could be
// silently discarded and a notification click could not open the relevant
// dashboard block.
importScripts('./consumer_authority_v1.js', './dayline_i18n_v1.js', './transition_runtime_v1.js', './notification_runtime_v1.js');
NRNotificationRuntime.install(self);

self.addEventListener("message",event=>{if(event.data?.type==="SR_TRANSITION_CAPABILITY")event.ports?.[0]?.postMessage({schema:SRTransitionRuntime.VERSION});});
