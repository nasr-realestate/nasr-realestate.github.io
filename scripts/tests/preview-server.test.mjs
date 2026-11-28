// Tests: خادم المعاينة (server.js) — الاستجابات لا تُقطع تحت التحميل
//
// سبب الوجود (2026-10-24): وسيط ضغط gzip الذي أُضيف للمعاينة كان يحذف
// Content-Length بعد بدء ترويسات استجابة متدفقة، فيرمي استثناءً ويقطع الاتصال —
// فظهر في CI «fetch failed» أثناء زحف الروابط (اختبار preview-parity)، محليًا
// فقط عند تزامن عالٍ. هذه الاختبارات تمنع رجوع العيب.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { app, configurePreviewProxy, isBlockedPreviewPath } from '../../server.js';

const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const BASE = `http://127.0.0.1:${server.address().port}`;
test.after(() => new Promise((resolve) => server.close(resolve)));

const gz = { headers: { 'accept-encoding': 'gzip' } };

test('gzip: استجابات نصية مضغوطة، وثنائية كما هي', async () => {
  const css = await fetch(`${BASE}/assets/css/style.min.css`, gz);
  assert.equal(css.status, 200);
  assert.equal(css.headers.get('content-encoding'), 'gzip');
  const cssText = await css.text();
  assert.ok(cssText.length > 10000, 'الجسم بعد فك الضغط سليم');

  const mp3 = await fetch(`${BASE}/assets/audio/properties/10th-district-180m.mp3`, { headers: { range: 'bytes=0-99', 'accept-encoding': 'gzip' } });
  assert.equal(mp3.status, 206);
  assert.equal(mp3.headers.get('content-encoding'), null, 'طلبات Range لا تُضغط أبدًا');
  assert.match(String(mp3.headers.get('content-range')), /^bytes 0-99\//);

  const head = await fetch(`${BASE}/assets/css/style.min.css`, { method: 'HEAD', headers: { 'accept-encoding': 'gzip' } });
  assert.equal(head.status, 200);
});

test('gzip: 200 طلبًا متزامنًا على أنواع مختلفة ⇒ صفر إخفاق', async () => {
  const urls = [
    '/', '/agent.html', '/properties/', '/requests/',
    '/api/properties.json', '/api/properties/abdel-azim-ghalmi-200m-expat.md',
    '/assets/css/style.min.css', '/llms-full.txt', '/ai-feed.json', '/sw.js',
  ];
  const results = await Promise.all(
    Array.from({ length: 200 }, (_, i) => fetch(BASE + urls[i % urls.length], {
      headers: { 'accept-encoding': 'gzip' },
      signal: AbortSignal.timeout(20000),
    }).then(async (res) => {
      await res.arrayBuffer();
      return res.status === 200 ? null : `${urls[i % urls.length]} → ${res.status}`;
    }).catch((err) => `${urls[i % urls.length]} → ${err.message}`)),
  );
  const failures = results.filter(Boolean);
  assert.deepEqual(failures.slice(0, 5), [], `استجابات مقطوعة (${failures.length}/200)`);
});

test('gzip: المحتوى المضغوط يُفكّ إلى نفس البايتات', async () => {
  const plain = await (await fetch(`${BASE}/assets/css/style.min.css`, { headers: { 'accept-encoding': 'identity' } })).text();
  const zipped = await (await fetch(`${BASE}/assets/css/style.min.css`, gz)).text();
  assert.equal(zipped.length, plain.length);
  assert.equal(zipped, plain);
});

// ─────────────────────────────────────────────────────────────────────────
// حماية سطح المعاينة (2026-11-22)
// قياس قبل الإصلاح: /server.js و/package.json و/_worker/worker.js و
// /CRM_DATA_GOVERNANCE.md كلها 200، و/%2e%2e%2fsecret.html خدم ملفًا خارج
// المستودع. الاختبارات هنا تثبّت الإصلاح وتمنع رجوعه.
// ─────────────────────────────────────────────────────────────────────────
test('المعاينة لا تخدم مصدر الخادم ولا الـWorkers ولا الوثائق الداخلية', async () => {
  const blocked = [
    '/server.js',
    '/package.json',
    '/package-lock.json',
    '/eslint.config.mjs',
    '/_worker/worker.js',
    '/_worker/wrangler.crm.toml',
    '/_properties/2026-03-07-villa-rehab-gate9-model-h.md',
    '/_data/listing_facets.json',
    '/_layouts/default.html',
    '/scripts/build-ai-artifacts.mjs',
    '/docs/CRM_DATA_GOVERNANCE.md',
    '/docs/CRM_A5_GO_LIVE_RUNBOOK.md',
    '/docs/README.md',
    '/AGENTS.md',
    '/tools/contact-labels/build-vcf.py',
  ];
  const exposed = [];
  for (const url of blocked) {
    const res = await fetch(BASE + url);
    if (res.status !== 404) exposed.push(`${url} → ${res.status}`);
    await res.arrayBuffer();
  }
  assert.deepEqual(exposed, [], `مسارات داخلية ما زالت مكشوفة: ${exposed.join(' · ')}`);

  // الوثائق المنشورة فعلًا تبقى مخدومة: الحجب ليس «كل Markdown».
  for (const url of ['/AGENT_DISCOVERY.md', '/THIRD_PARTY_NOTICES.md']) {
    const res = await fetch(BASE + url);
    assert.equal(res.status, 200, `${url} وثيقة منشورة ويجب أن تُخدم في المعاينة`);
    await res.arrayBuffer();
  }
});

test('المعاينة تمنع أصول الصور الخام ومشروع الهاتف الداخلي حتى لو وُجدا على القرص', async () => {
  for (const pathname of [
    '/_media-inbox/ibrahim-nawar-180m/photo.jpg',
    '/phonebook-android/app/src/main/AndroidManifest.xml',
  ]) {
    assert.equal(isBlockedPreviewPath(pathname), true, pathname);
    const response = await fetch(BASE + pathname);
    assert.equal(response.status, 404, pathname);
    await response.arrayBuffer();
  }
});

test('المعاينة لا تكشف تسجيلات المراجعة أو تسليمات المالك أو كاش النماذج المحلي', async () => {
  for (const pathname of [
    '/audio-review/private.mp3', '/audio-drafts/private.mp3',
    '/deliverables/private.mp3', '/.cache/voice-deps/example.json',
    '/google_drive/private.ogg', '/imports/private.vcf',
  ]) {
    assert.equal(isBlockedPreviewPath(pathname), true, pathname);
    const response = await fetch(BASE + pathname);
    assert.equal(response.status, 404, pathname);
    await response.arrayBuffer();
  }
  const publicAudio = await fetch(`${BASE}/assets/audio/properties/apartment-sale-moez-eldawla-92m.mp3`);
  assert.equal(publicAudio.status, 200, 'الصوت العام للشقة يبقى قابلًا للتشغيل');
  await publicAudio.arrayBuffer();
});

test('لا path traversal: المسارات النسبية المشفّرة تُرفض', async () => {
  const attempts = [
    '/%2e%2e%2fsecret-marker.html',
    '/..%2fsecret-marker.html',
    '/%2e%2e%2f%2e%2e%2ftmp%2fsecret-marker.html',
    '/%2e%2e%2fserver.js',
    '/..%2f..%2fetc%2fpasswd',
  ];
  for (const url of attempts) {
    const res = await fetch(BASE + url, { redirect: 'manual' });
    await res.arrayBuffer();
    assert.equal(res.status, 404, `${url} يجب أن يكون 404 لا ${res.status}`);
  }
});

test('الصفحات والملفات المنشورة فعلًا ما زالت تُخدم', async () => {
  const expected = [
    '/about-us.html', '/about-us', '/sw.js', '/manifest.json', '/robots.txt',
    '/site.webmanifest', '/ai.txt', '/llms.txt', '/llms-full.txt', '/humans.txt',
    '/THIRD_PARTY_NOTICES.md',
  ];
  const broken = [];
  for (const url of expected) {
    const res = await fetch(BASE + url);
    if (res.status !== 200) broken.push(`${url} → ${res.status}`);
    await res.arrayBuffer();
  }
  assert.deepEqual(broken, [], `ملفات منشورة توقفت: ${broken.join(' · ')}`);
});

// ─────────────────────────────────────────────────────────────────────────
// بروكسي الـWorkers (2026-11-22)
// لم يكن له أي اختبار. القياس قبل الإصلاح: بلا مهلة، ويمرّر err.message
// للعميل، ويبني الهدف بلا تحقق من المسار.
// ─────────────────────────────────────────────────────────────────────────
test('proxy: يمرّر المسار والجسم إلى الـWorker الصحيح ويمنع التخزين', async () => {
  const calls = [];
  const restore = configurePreviewProxy({
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return {
        status: 201,
        headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json' : null) },
        text: async () => '{"ok":true,"id":"x1"}',
      };
    },
  });
  try {
    const res = await fetch(`${BASE}/api/proxy/agent/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'عايز شقة' }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { ok: true, id: 'x1' });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://royal-snow-ea32.footcai-555.workers.dev/chat');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.body, JSON.stringify({ message: 'عايز شقة' }));
    assert.equal(calls[0].init.headers['content-type'], 'application/json');
    assert.ok(calls[0].init.signal, 'يجب تمرير AbortSignal للمهلة');
  } finally {
    restore();
  }
});

test('proxy: جسم الـWorker لا يُعرض كصفحة تحت أصل المعاينة', async () => {
  const restore = configurePreviewProxy({
    fetchImpl: async () => ({
      status: 200,
      headers: { get: () => 'text/html; charset=utf-8' },
      text: async () => '<script>alert(document.domain)</script>',
    }),
  });
  try {
    const res = await fetch(`${BASE}/api/proxy/agent/chat`, { method: 'GET' });
    assert.match(res.headers.get('content-type'), /^application\/json/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  } finally {
    restore();
  }
});

test('proxy: فشل الـWorker يُعاد 502 بلا تفاصيل داخلية', async () => {
  const restore = configurePreviewProxy({
    fetchImpl: async () => { throw new Error('connect ECONNREFUSED 10.0.0.7:443 secret-internal'); },
  });
  try {
    const res = await fetch(`${BASE}/api/proxy/valuation/estimate`, { method: 'POST' });
    assert.equal(res.status, 502);
    const body = await res.json();
    assert.deepEqual(body, { error: 'upstream_unavailable' }, 'لا يُسرَّب err.message');
    assert.equal(JSON.stringify(body).includes('ECONNREFUSED'), false);
  } finally {
    restore();
  }
});

test('proxy: تجاوز المهلة يُعاد 504 لا انتظارًا مفتوحًا', async () => {
  const restore = configurePreviewProxy({
    timeoutMs: 20,
    fetchImpl: (url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('The operation was aborted due to timeout');
        err.name = 'TimeoutError';
        reject(err);
      });
    }),
  });
  try {
    const started = Date.now();
    const res = await fetch(`${BASE}/api/proxy/agent/chat`, { method: 'POST' });
    assert.equal(res.status, 504);
    assert.deepEqual(await res.json(), { error: 'upstream_timeout' });
    assert.ok(Date.now() - started < 2000, 'المعاملة أُغلقت بالمهلة لا بالانتظار');
  } finally {
    restore();
  }
});

test('proxy: مسار غير آمن أو أسلوب غير مسموح يُرفض قبل الوصول للـWorker', async () => {
  let called = 0;
  const restore = configurePreviewProxy({
    fetchImpl: async () => { called += 1; throw new Error('يجب ألا تُستدعى'); },
  });
  try {
    // مسار مشفّر: يرفضه الحارس صراحةً
    const encoded = await fetch(`${BASE}/api/proxy/agent/%2e%2e%2fetc`, { method: 'POST' });
    assert.equal(encoded.status, 400);
    assert.deepEqual(await encoded.json(), { error: 'invalid_path' });

    // مسار يوحّده Express قبل الحارس (`../` تُطوى) — يُرفض بالـ404 ولا يصل للـWorker
    const normalized = await fetch(`${BASE}/api/proxy/agent/%2e%2e/%2e%2e/etc`, { method: 'POST' });
    assert.ok([400, 404].includes(normalized.status), `الحالة ${normalized.status}`);

    // `//` تُطوى إلى `/` — الحارس يقرأ req.originalUrl فيرفض
    const doubleSlash = await fetch(`${BASE}/api/proxy/agent//evil.example/x`, { method: 'POST' });
    assert.equal(doubleSlash.status, 400);
    assert.deepEqual(await doubleSlash.json(), { error: 'invalid_path' });

    const tooLong = await fetch(`${BASE}/api/proxy/agent/${'a'.repeat(600)}`, { method: 'POST' });
    assert.equal(tooLong.status, 400);

    const methodNotAllowed = await fetch(`${BASE}/api/proxy/agent/chat`, { method: 'DELETE' });
    assert.equal(methodNotAllowed.status, 405);

    const preflight = await fetch(`${BASE}/api/proxy/agent/chat`, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);

    assert.equal(called, 0, 'لا يصل أي طلب مرفوض إلى الـWorker');
  } finally {
    restore();
  }
});
