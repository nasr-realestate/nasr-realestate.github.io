// Tests: Service Worker (/sw.js) — سياسة الكاش والحدود وإشعارات الدفع
//
// سبب الوجود (2026-11-22): لم يكن هناك أي اختبار حقيقي للـService Worker.
// الاختبار الوحيد كان يفحص نص الملف بتعبير نمطي (push-notifications.test.mjs)،
// فمرّت هذه العيوب:
//   • كل استجابة 200 تُحفظ بلا سقف ولا انتهاء (حصة المستخدم تُملأ بالصوت).
//   • اسم الكاش يدوي `smsar-v4` يُنسى رفعه بعد النشر.
//   • activate كان يمسح كل كاشات الأصل لا كاشات الموقع فقط.
//   • لا شيء يمنع تخزين /assets/audio أو /assets/video.
//
// هذا الملف يشغّل sw.js فعليًا داخل vm مع بدائل (caches/fetch/self) ويقيس
// السلوك: ماذا يُخزَّن، ماذا يُتجاهل، ماذا يُرد عند فشل الشبكة، وكيف يُقلَّم الكاش.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://nasr-realestate.github.io';
const abs = (pathname) => new URL(pathname, `${ORIGIN}/`).href;

class FakeResponse {
  constructor(body = '', { status = 200, type = 'basic', headers = {} } = {}) {
    this._body = String(body);
    this.status = status;
    this.ok = status >= 200 && status < 300;
    this.type = type;
    this._headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [String(k).toLowerCase(), String(v)]),
    );
    this.headers = { get: (name) => this._headers[String(name).toLowerCase()] ?? null };
  }
  clone() { return new FakeResponse(this._body, { status: this.status, type: this.type, headers: this._headers }); }
  async text() { return this._body; }
  async json() { return JSON.parse(this._body); }
}

/** بيئة تشغيل مصغّرة تحاكي Cache Storage وServiceWorkerGlobalScope. */
function createWorker({ deployInfo = null, network } = {}) {
  const stores = new Map();
  const listeners = new Map();
  const notifications = [];
  const openedWindows = [];
  const fetchedUrls = [];

  const state = { fetchImpl: null };

  const urlOf = (req) => (typeof req === 'string' ? abs(req) : req.url);

  function makeCache(name) {
    const entries = new Map();
    return {
      name,
      entries,
      async put(req, res) { entries.set(urlOf(req), res); },
      async add(req) {
        const res = await state.fetchImpl(req);
        if (!res || res.status !== 200) throw new Error('add failed');
        entries.set(urlOf(req), res);
      },
      async match(req) { return entries.get(urlOf(req)); },
      async keys() { return [...entries.keys()].map((url) => ({ url })); },
      async delete(req) { return entries.delete(urlOf(req)); },
    };
  }

  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, makeCache(name));
      return stores.get(name);
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req) {
      for (const cache of stores.values()) {
        const hit = await cache.match(req);
        if (hit) return hit;
      }
      return undefined;
    },
  };

  state.fetchImpl = async (input) => {
    const url = urlOf(input);
    fetchedUrls.push(url);
    const pathname = new URL(url).pathname;
    if (pathname === '/.well-known/deploy-info.json') {
      return deployInfo
        ? new FakeResponse(JSON.stringify(deployInfo), { headers: { 'cache-control': 'no-cache' } })
        : new FakeResponse('', { status: 404, type: 'basic', headers: {} });
    }
    if (typeof network === 'function') return network(pathname, url);
    return new FakeResponse(`body:${pathname}`);
  };

  const self = {
    location: { origin: ORIGIN },
    addEventListener(type, handler) { listeners.set(type, handler); },
    skipWaiting: async () => {},
    clients: {
      claim: async () => {},
      matchAll: async () => [],
      openWindow: async (url) => { openedWindows.push(url); return null; },
    },
    registration: {
      showNotification: async (title, options) => { notifications.push({ title, options }); },
    },
  };

  const sandbox = {
    self, caches, fetch: state.fetchImpl, URL, Request: SandboxRequest, Headers, console, decodeURIComponent,
  };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: 'sw.js' });

  async function dispatchLifecycle(type) {
    const handler = listeners.get(type);
    assert.ok(handler, `معالج ${type} مفقود من sw.js`);
    const pending = [];
    handler({ waitUntil(promise) { pending.push(promise); } });
    await Promise.all(pending);
  }

  /** يشغّل معالج fetch ويعيد الاستجابة أو undefined حين يتجاهل الـSW الطلب. */
  async function dispatchFetch(request) {
    const handler = listeners.get('fetch');
    assert.ok(handler, 'معالج fetch مفقود من sw.js');
    let responded;
    handler({ request, respondWith(promise) { responded = promise; } });
    if (responded === undefined) return undefined;
    return responded;
  }

  /** يطلب الأصل ويضمن أن الـSW تعامل معه (وإلا فشل الاختبار). */
  async function fetchThrough(request) {
    const response = await dispatchFetch(request);
    assert.ok(response !== undefined, `الـSW تجاهل الطلب: ${request.url}`);
    return response;
  }

  return {
    stores, listeners, notifications, openedWindows, fetchedUrls,
    cacheNames: () => [...stores.keys()],
    cacheFor: (name) => stores.get(name),
    install: () => dispatchLifecycle('install'),
    activate: () => dispatchLifecycle('activate'),
    dispatchFetch,
    fetchThrough,
    async dispatchClick(data) {
      const pending = [];
      listeners.get('notificationclick')({
        notification: { close() {}, data },
        waitUntil(promise) { pending.push(promise); },
      });
      await Promise.all(pending);
    },
    async dispatchPush(payload) {
      const pending = [];
      listeners.get('push')({
        data: { json: () => payload, text: () => JSON.stringify(payload) },
        waitUntil(promise) { pending.push(promise); },
      });
      await Promise.all(pending);
    },
  };
}

/**
 * المتصفح يحلّ `new Request('/')` على أصل الـService Worker، أما undici في
 * Node فيرفض الروابط النسبية (وبعض الإصدارات ترفض cache:'reload'). هذا الغلاف
 * يجعل الدلالة مطابقة للمتصفح دون تغيير ما يختبره الملف.
 */
function SandboxRequest(input, init) {
  const url = typeof input === 'string' ? new URL(input, ORIGIN).href : input;
  const safeInit = { ...(init || {}) };
  try {
    return new Request(url, safeInit);
  } catch {
    delete safeInit.cache;
    return new Request(url, safeInit);
  }
}

const pageRequest = (pathname) => ({
  method: 'GET',
  url: abs(pathname),
  headers: new Headers(),
  mode: 'navigate',
  destination: 'document',
});

const assetRequest = (pathname, { destination = 'style', headers } = {}) => ({
  method: 'GET',
  url: abs(pathname),
  headers: new Headers(headers || {}),
  mode: 'cors',
  destination,
});

test('install: كاش واحد باسم مشتق من بصمة النشر، ويُحمّل القشرة', async () => {
  const worker = createWorker({ deployInfo: { sha: 'abc123def4567890' } });
  await worker.install();

  const names = worker.cacheNames();
  assert.deepEqual(names, ['smsar-abc123def456'], `أسماء الكاش: ${names.join(',')}`);

  const entries = [...worker.cacheFor('smsar-abc123def456').entries.keys()];
  assert.ok(entries.includes(abs('/')), 'الصفحة الرئيسية يجب أن تُحمَّل مسبقًا');
  assert.ok(entries.includes(abs('/agent.html')), 'صفحة الاحتياط (offline) يجب أن تُحمَّل مسبقًا');
  assert.ok(entries.length >= 8, `عدد أصول القشرة ${entries.length}`);
});

test('install: بلا ختم نشر يستخدم الاسم الاحتياطي ولا يفشل', async () => {
  const worker = createWorker({ deployInfo: null });
  await worker.install();
  assert.deepEqual(worker.cacheNames(), ['smsar-shell-v6']);
});

test('activate: يمسح كاشات الموقع القديمة فقط ويترك كاش تطبيق آخر', async () => {
  const worker = createWorker({ deployInfo: { sha: 'feedfacecafe' } });
  await worker.install();
  // كاش قديم من نسخة سابقة + كاش لا يخص الموقع
  const foreignCache = { async put() {}, async add() {}, async match() {}, async keys() { return []; }, async delete() {} };
  worker.stores.set('smsar-old-version', foreignCache);
  worker.stores.set('some-other-app', foreignCache);

  await worker.activate();

  assert.deepEqual(worker.cacheNames().sort(), ['smsar-feedfacecafe', 'some-other-app']);
});

test('لا يُخزَّن الصوت/الفيديو ولا /api ولا طلبات Range', async () => {
  const worker = createWorker({ deployInfo: { sha: 'a1b2c3d4e5f6' } });
  await worker.install();

  const audio = await worker.dispatchFetch(assetRequest('/assets/audio/properties/x.mp3', { destination: 'audio' }));
  assert.equal(audio, undefined, 'mp3 يجب ألا يمر عبر كاش الـSW');

  const video = await worker.dispatchFetch(assetRequest('/assets/video/preview/y.mp4', { destination: 'video' }));
  assert.equal(video, undefined, 'mp4 يجب ألا يمر عبر كاش الـSW');

  const api = await worker.dispatchFetch(assetRequest('/api/properties.json', { destination: 'empty' }));
  assert.equal(api, undefined, '/api محظور');

  const ranged = await worker.dispatchFetch(assetRequest('/assets/img/logo.webp', {
    destination: 'image', headers: { range: 'bytes=0-99' },
  }));
  assert.equal(ranged, undefined, 'طلبات Range لا تُكاش (تقطيع الصوت/الفيديو)');

  const entries = [...worker.cacheFor('smsar-a1b2c3d4e5f6').entries.keys()];
  assert.equal(entries.some((u) => /\.(mp3|mp4)$/.test(u)), false, 'لا وسائط داخل الكاش');
  assert.equal(entries.some((u) => u.includes('/api/')), false, 'لا API داخل الكاش');
});

test('الصفحات Network-First: الشبكة أولًا، والكاش بديل عند الانقطاع', async () => {
  let online = true;
  const worker = createWorker({
    deployInfo: { sha: '111122223333' },
    network: (pathname) => {
      if (!online) throw new Error('offline');
      return new FakeResponse(`<html>${pathname}</html>`);
    },
  });
  await worker.install();

  const live = await worker.fetchThrough(pageRequest('/about-us.html'));
  assert.match(await live.text(), /<html>\/about-us\.html/, 'يُرد محتوى الشبكة لا الكاش');

  online = false;
  const offline = await worker.fetchThrough(pageRequest('/about-us.html'));
  assert.match(await offline.text(), /about-us/, 'الكاش يخدم الصفحة عند الانقطاع');

  // أي صفحة لم تُزار من قبل ترجع القشرة (agent.html) بدل خطأ شبكة
  const unseen = await worker.fetchThrough(pageRequest('/luxury-gallery.html'));
  assert.match(await unseen.text(), /agent\.html|body:\/agent\.html|agent/, 'سقوط للقشرة');
});

test('فهارس العروض الحية Network-First: لا تعرض النسخة المخزنة أولًا وتبقى متاحة دون اتصال', async () => {
  let version = 1;
  let online = true;
  const worker = createWorker({
    deployInfo: { sha: 'bbbbccccdddd' },
    network: (pathname) => {
      if (!online) throw new Error('offline');
      return new FakeResponse(`v${version}:${pathname}`);
    },
  });
  await worker.install();

  const paths = [
    '/assets/data/catalog.json', '/assets/data/market-data.json',
    '/ai-feed.json', '/shortlist.json', '/search-data.json', '/llms-full.txt',
  ];
  for (const p of paths) {
    const request = assetRequest(p, { destination: 'empty' });
    assert.equal(await (await worker.fetchThrough(request)).text(), `v1:${p}`, p);
    version = 2;
    assert.equal(await (await worker.fetchThrough(request)).text(), `v2:${p}`, `قديم عبر ${p}`);
    online = false;
    assert.equal(await (await worker.fetchThrough(request)).text(), `v2:${p}`, `offline ${p}`);
    online = true;
    version = 1;
  }
});

test('الأصول Stale-While-Revalidate: رد فوري من الكاش ثم تحديث في الخلفية', async () => {
  let version = 1;
  const worker = createWorker({
    deployInfo: { sha: 'aaaabbbbcccc' },
    network: (pathname) => new FakeResponse(`v${version}:${pathname}`),
  });
  await worker.install();

  const first = await worker.fetchThrough(assetRequest('/assets/css/route-home.min.css'));
  assert.equal(await first.text(), 'v1:/assets/css/route-home.min.css');

  version = 2;
  const second = await worker.fetchThrough(assetRequest('/assets/css/route-home.min.css'));
  assert.equal(await second.text(), 'v1:/assets/css/route-home.min.css', 'الرد من الكاش فورًا');

  // ننتظر انتهاء التحديث الخلفي
  await new Promise((resolve) => setTimeout(resolve, 10));
  const third = await worker.fetchThrough(assetRequest('/assets/css/route-home.min.css'));
  assert.equal(await third.text(), 'v2:/assets/css/route-home.min.css', 'الكاش تحدّث في الخلفية');
});

test('سقف الكاش: لا يتجاوز 80 مدخلًا مهما زار المستخدم', async () => {
  const worker = createWorker({ deployInfo: { sha: 'dddd00001111' } });
  await worker.install();
  const cache = worker.cacheFor('smsar-dddd00001111');
  const shellSize = cache.entries.size;

  for (let i = 0; i < 140; i += 1) {
    await worker.fetchThrough(assetRequest(`/assets/img/gen-${i}.webp`, { destination: 'image' }));
  }
  assert.ok(cache.entries.size <= 80, `حجم الكاش ${cache.entries.size} > 80`);
  assert.ok(cache.entries.size > shellSize, 'الكاش يعمل فعلًا (لا يرفض كل شيء)');
});

test('لا يُخزَّن رد بـcache-control: no-store', async () => {
  const worker = createWorker({
    deployInfo: { sha: '999988887777' },
    network: (pathname) => new FakeResponse(`secret:${pathname}`, {
      headers: { 'cache-control': 'no-store' },
    }),
  });
  await worker.install();

  const response = await worker.fetchThrough(assetRequest('/assets/data/live.json', { destination: 'empty' }));
  assert.match(await response.text(), /secret:/);
  const cached = await worker.cacheFor('smsar-999988887777').match({ url: abs('/assets/data/live.json') });
  assert.equal(cached, undefined, 'no-store يجب ألا يدخل الكاش');
});

test('إشعارات الدفع: الرابط يُقيَّد بالأصل، والرابط المشوّه لا يكسر الضغط', async () => {
  const worker = createWorker({ deployInfo: null });
  await worker.dispatchPush({ title: 'وحدة جديدة', body: 'شقة 200م', url: 'https://evil.example/phish' });
  assert.equal(worker.notifications.length, 1);
  assert.equal(worker.notifications[0].options.data.url, `${ORIGIN}/`, 'أصل خارجي يُستبدل بالرئيسية');

  await worker.dispatchPush({ title: 'x', url: '/properties/apartment-rent-tawfik-buildings-25k/' });
  assert.equal(worker.notifications[1].options.data.url, abs('/properties/apartment-rent-tawfik-buildings-25k/'));

  // الضغط على إشعار برابط داخلي يفتحه، ورابط مشوّه الترميز لا يرمي استثناءً
  await worker.dispatchClick({ url: '/properties/apartment-rent-tawfik-buildings-25k/' });
  assert.equal(worker.openedWindows.at(-1), abs('/properties/apartment-rent-tawfik-buildings-25k/'));

  await worker.dispatchClick({ url: 'https://evil.example/%E0%A4%A' });
  assert.equal(worker.openedWindows.at(-1), `${ORIGIN}/`, 'الخارجي لا يُفتح');
});
