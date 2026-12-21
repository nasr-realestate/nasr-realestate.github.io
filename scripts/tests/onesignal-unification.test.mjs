// Tests: توحيد الإشعارات على OneSignal — 2026-12-08 (طلب المالك «وحدّ على OneSignal»)
// المساران السابقان: المكتب = OneSignal · العروض/الطلبات = Cloudflare Worker (VAPID).
// بعد التوحيد: كلاهما OneSignal بنفس app_id — عامل خدمة واحد + قوائم مشتركة،
// ومسار VAPID مُتقاعد بلا نداءات متبقية في الكود.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('push-notify.mjs يرسل عبر OneSignal REST بحماية كاملة', () => {
  const src = read('.github/scripts/push-notify.mjs');
  assert.match(src, /onesignal\.com\/api\/v1\/notifications/, 'الإرسال مباشرة إلى OneSignal');
  assert.match(src, /ONESIGNAL_REST_KEY/, 'المفتاح من سرّ المستودع (لا في الملف)');
  assert.match(src, /idempotency_key/, 'idempotency_key في الحمولة (UUIDv5 — RFC9562)');
  assert.match(src, /web_push_topic/, 'topic العروض (الأحدث يستبدل الأقدم)');
  assert.match(src, /PII guard/, 'حارس PII قبل الكتابة');
  assert.match(src, /409/, 'سياسة409 = تكرار مقبول = نجاح');
  assert.ok(!/workers\.dev/.test(src), 'لا نداء على الـWorker المتقاعد');
  assert.ok(!/PUSH_SEND_TOKEN|Bearer \$/.test(src), 'لا سرّ تقطير قديم (HMAC) متبقٍّ');
});

test('send-notification.yml يمرّر سر OneSignal ويلغي مسار الـWorker', () => {
  const wf = read('.github/workflows/send-notification.yml');
  assert.match(wf, /ONESIGNAL_REST_KEY:\s*\$\{\{\s*secrets\.ONESIGNAL_REST_KEY\s*\}\}/, 'السرّ يُمرَّر للخطوة');
  assert.ok(!/PUSH_SEND_SECRET|ARENA_CLOUDFLARE.*push/i.test(wf), 'خطوة HMAC القديمة محذوفة');
  assert.ok(!/\btarget\b/.test(wf), 'إدخال target (معرّف جهاز VAPID) محذوف');
  assert.match(wf, /push-notify\.mjs/, 'نفس السكربت (الاسم لا يتغيّر)');
});

test('push-notifications.js الموحّد: OneSignal بلا أي أثر للـWorker', () => {
  const js = read('assets/js/push-notifications.js');
  assert.match(js, /4aa3aed6-b64b-4687-ac67-30232f113da6/, 'نفس app_id الخاص بالمكتب — اشتراك واحد للجهاز');
  assert.match(js, /OneSignalSDK\.page\.js/, 'حقن SDK OneSignal عند الحاجة');
  assert.match(js, /function dismissPrompt\(\)/, 'منطق إخفاء البانر يبقى كما هو');
  assert.match(js, /el\.classList\.remove\('push-banner-visible'\)/, 'أنماط البانر المُختبَرة تبقى مطابقة');
  assert.ok(!/workers\.dev/.test(js), 'لا API_BASE للـWorker المتقاعد');
  assert.ok(!/urlBase64ToUint8Array|applicationServerKey/.test(js), 'لا اشتراك VAPID قديم');
});

test('العامل الموحّد + الواجهة العامة محميّان بعقد واحد', () => {
  const osWorker = read('OneSignalSDKWorker.js');
  assert.match(osWorker, /OneSignalSDK\.sw\.js/, 'استيراد عامل OneSignal الرسمي');
  assert.match(osWorker, /importScripts\("\/sw\.js"\)|importScripts\('\/sw\.js'\)/, 'استيراد كاش PWA — عامل واحد');
  const inc = read('_includes/push-notifications.html');
  assert.match(inc, /push-notifications\.js\?v=20261208-onesignal/, 'مقبض الكاش محدَّث بعد التوحيد');
  const pwa = read('_includes/pwa.html');
  assert.match(pwa, /\.register\('\{\{ "\/OneSignalSDKWorker\.js" \| relative_url \}\}'/,
    'PWA and OneSignal must register the same root worker, not competing workers at the same scope');
  assert.ok(existsSync(new URL('../../sw.js', import.meta.url)), 'sw.js remains the cache worker imported by the unified root worker');
});
