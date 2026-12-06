/* ═══════════════════════════════════════════════════════════════
   Service Worker — «سمسار طلبك» (وكيل طارق طنطاوي)
   ─────────────────────────────────────────────────────────────
   الغرض: جعل الموقع PWA قابلة للتثبيت فعلياً (manifest لوحده لا يكفي).
   النطاق: "/" — الملف في روت المستودع، لذلك يتحكم في كل الموقع.

   ⚠️ قواعد السلامة المطبقة هنا:
   • لا كاش لأي طلب غير GET، ولا لأي أصل خارجي (الخطوط / الـ Worker / Firebase).
   • لا كاش للمسارات الحساسة: /upload-images و /api ... إلخ.
   • لا كاش للوسائط الصوتية/المرئية (‏14MB صوت + 5MB فيديو) — المتصفح يكفي.
   • لا نحفظ إلا الاستجابات الناجحة (200, basic) بلا cache-control: no-store.
   • الاستراتيجية: Network-First للصفحات، Stale-While-Revalidate للأصول.
   • سقف ثابت لعدد المدخلات (LRU تقريبي) فلا تتضخم مساحة التخزين بلا حد.
   ═══════════════════════════════════════════════════════════════ */

// ═══ 2026-11-22 — إعادة بناء سياسة الكاش ═══════════════════════════════
// ما كان معطوبًا قبل هذا التاريخ:
//   1) كل استجابة 200 من نفس الأصل تُحفظ **بلا سقف ولا انتهاء**؛ زائر يتصفّح
//      عشرات الوحدات يملأ حصة التخزين (أصل الموقع 64MB، منها 14MB صوت و5MB
//      فيديو) وكل cache.put فاشل كان يُبتلع بصمت.
//   2) اسم الكاش `smsar-v4` يدوي: يُنسى رفعه بعد النشر، فتُخدَم قشرة قديمة.
//      الآن الاسم مشتق من /.well-known/deploy-info.json (SHA النشر) تلقائيًا.
//   3) activate كان يمسح **كل** كاشات الأصل (حتى غير الخاصة بالموقع).
//   4) فحص NEVER_CACHE كان `indexOf(p)===0` فيمسح /apiary لو وُجد، ولا يمنع
//      الوسائط الثقيلة أصلًا.
//   5) قائمة المسارات المحظورة لا تشمل /assets/audio و/assets/video.
// ═══════════════════════════════════════════════════════════════════════

const CACHE_PREFIX = 'smsar-';
// احتياطي حين لا يوجد ختم نشر (نشر الفرع legacy لا يولّد deploy-info.json).
// ⚠️ ارفعه عند أي تغيير في قائمة PRECACHE_URLS فقط؛ تغييرات المحتوى العادية
//    تُلتقط تلقائيًا عبر Network-First وبصمة النشر حين تتوفر.
const DEFAULT_CACHE_NAME = 'smsar-shell-v5';
let CACHE_NAME = DEFAULT_CACHE_NAME;

const OFFLINE_URL = '/agent.html';
const DEPLOY_INFO_URL = '/.well-known/deploy-info.json';

// سقف مدخلات الكاش — يمنع التضخم على حساب مساحة المستخدم.
const MAX_CACHE_ENTRIES = 80;

const PRECACHE_URLS = [
  '/',
  '/agent.html',
  // الأنماط صارت ملفًا لكل نوع صفحة (scripts/build-css.mjs)؛ نُبقي الملف
  // القديم في القائمة لأنه ما زال احتياط الصفحات غير المسجّلة.
  '/assets/css/style.min.css',
  '/assets/css/route-home.min.css',
  '/assets/css/route-agent.min.css',
  '/assets/css/route-property.min.css',
  '/assets/css/fa-subset.css',
  '/assets/img/logo.webp',
  '/manifest.json',
];

// مسارات/امتدادات لا تُخزَّن أبدًا (بيانات مستخدم، رفع صور، API، وسائط ثقيلة)
const NEVER_CACHE_PREFIXES = ['/upload-images', '/api'];
const NEVER_CACHE_EXTENSION = /\.(mp3|mp4|webm|wav|ogg|oga|m4a|aac|flac|zip|vcf|pdf)$/i;

/** مقارنة بحدود المسار: /api و/api/... فقط، لا /apiary. */
function startsWithSegment(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isNeverCached(url) {
  if (NEVER_CACHE_PREFIXES.some((prefix) => startsWithSegment(url.pathname, prefix))) return true;
  return NEVER_CACHE_EXTENSION.test(url.pathname);
}

function isNavigationRequest(request, url) {
  if (request.mode === 'navigate' || request.destination === 'document') return true;
  if (url.pathname === '/' || url.pathname.endsWith('/')) return true;
  return url.pathname.endsWith('.html');
}

/** لا نحفظ إلا استجابة سليمة من نفس الأصل وقابلة للتخزين. */
function isCacheableResponse(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  const cacheControl = String(response.headers.get('cache-control') || '');
  if (/no-store|no-cache|private/i.test(cacheControl)) return false;
  return true;
}

/** تقليم تقريبي LRU: أقدم المدخلات تُحذف أولًا (cache.keys بترتيب الإدراج). */
async function trimCache(cache) {
  const keys = await cache.keys();
  const overflow = keys.length - MAX_CACHE_ENTRIES;
  if (overflow <= 0) return 0;
  let removed = 0;
  for (const key of keys.slice(0, overflow)) {
    if (await cache.delete(key)) removed += 1;
  }
  return removed;
}

async function putInCache(request, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response);
    await trimCache(cache);
  } catch (_) {
    // حصة ممتلئة أو طلب غير قابل للتخزين — لا نكسر الاستجابة أبدًا.
  }
}

/** اسم الكاش = بصمة النشر إن توفرت، وإلا الاحتياطي الثابت. */
async function resolveCacheName() {
  try {
    const res = await fetch(DEPLOY_INFO_URL, { cache: 'no-store' });
    if (res && res.ok) {
      const info = await res.json();
      const stamp = String(info.sha || info.run_id || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 12);
      if (stamp) return `${CACHE_PREFIX}${stamp}`;
    }
  } catch (_) {
    // لا ختم نشر (بناء الفرع legacy) — نكمل بالاحتياطي
  }
  return DEFAULT_CACHE_NAME;
}

// ─── التثبيت: تجهيز الكاش بالقشرة الأساسية ───
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    CACHE_NAME = await resolveCacheName();
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(
      PRECACHE_URLS.map((url) =>
        // كل ملف على حدة — فشل ملف واحد لا يُسقط التثبيت كله
        cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
      )
    );
    await trimCache(cache);
    await self.skipWaiting();
  })());
});

// ─── التنشيط: مسح كاشات الموقع القديمة فقط + السيطرة على الصفحات المفتوحة ───
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        // كاشاتنا نحن فقط — لا نمسح كاش تطبيق آخر على نفس الأصل
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

// ═══════════════════════════════════════════════════════════════
// إشعارات Web Push (VAPID) — 2026-10-10
// ───────────────────────────────────────────────────────────────
// ⚠️ قواعد السلامة:
// • هذا هو Service Worker الوحيد بنطاق "/" — لا يُسجَّل غيره.
// • معالجات الإشعارات مستقلة عن الكاش ولا تغيّره إطلاقًا.
// • رابط الضغط على الإشعار يُقيَّد بالموقع الرسمي فقط (ضد أي إساءة).
// ═══════════════════════════════════════════════════════════════
const PUSH_SITE_ORIGIN = 'https://nasr-realestate.github.io';

// روابط الإشعارات: نفس الأصل فقط — أي رابط آخر يُعاد توجيهه للرئيسية
function safeNotificationUrl(raw) {
  try {
    const u = new URL(String(raw || ''), PUSH_SITE_ORIGIN + '/');
    if (u.origin === PUSH_SITE_ORIGIN && u.pathname.charAt(0) === '/' && u.pathname.charAt(1) !== '/') {
      return u.href;
    }
  } catch (_) { /* ignore */ }
  return PUSH_SITE_ORIGIN + '/';
}

/** decodeURIComponent يرمي على نص مثل "%E0%A4%A" — لا نكسر الضغط بسببه. */
function decodeSafe(value) {
  try {
    return decodeURIComponent(String(value || ''));
  } catch (_) {
    return String(value || '');
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    try { data = { body: event.data ? event.data.text() : '' }; } catch (__) { /* ignore */ }
  }
  const title = (typeof data.title === 'string' && data.title.trim())
    ? data.title.trim().slice(0, 140) : 'سمسار طلبك';
  const body = (typeof data.body === 'string') ? data.body.trim().slice(0, 180) : '';
  const options = {
    body: body,
    icon: '/assets/img/logo.webp',
    badge: '/assets/img/icon-192.png',
    lang: 'ar',
    dir: 'rtl',
    data: { url: safeNotificationUrl(data.url) },
  };
  if (typeof data.tag === 'string' && data.tag) options.tag = data.tag.slice(0, 64);
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = safeNotificationUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (decodeSafe(client.url) === decodeSafe(targetUrl) && 'focus' in client) {
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});

/* ── ترحيب الاشتراك — إشعار واحد موجَّه (2026-12-06) ──
   بطلب المالك: عند السماح بالإشعارات كان يصل ترحيب OneSignal الإنجليزي
   «Thanks for subscribing!» مرتين بشارة رمادية بلا هوية — اعترض عليه.
   الآن: صفحة مكتبي ترسل { type: "desk-welcome" } هنا بعد إنشاء اشتراك
   جديد فعليًا فقط (بلا شرط استقبال في other systems) — هوية واضحة بصورة
   المالك وكلمات معبرة/عربية ورابط يفتح المكتبة. رسالة واحدة لكل اشتراك. */
self.addEventListener('message', (event) => {
  const d = (event && event.data) || {};
  if (d.type !== 'desk-welcome') return;
  event.waitUntil(self.registration.showNotification(
    'تم تفعيل إشعارات المكتبة ✓',
    {
      body: 'ستصلك أخبار المكتب وعروضه وطلباته فور نشرها — اضغط لفتح المكتبة.',
      icon: '/assets/img/team/tareq-256.png',
      badge: '/assets/img/icon-192.png',
      lang: 'ar',
      dir: 'rtl',
      data: { url: 'https://nasr-realestate.github.io/my-desk/' },
    }
  ));
});

// ═══════════════════════════════════════════════════════════════
//  الجلب — Network-First للصفحات، Stale-While-Revalidate للأصول
// ═══════════════════════════════════════════════════════════════
async function networkFirst(request, url) {
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      await putInCache(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (isNavigationRequest(request, url)) {
      const offline = await caches.match(OFFLINE_URL);
      if (offline) return offline;
    }
    throw err;
  }
}

async function staleWhileRevalidate(request) {
  const cached = await caches.match(request);
  const network = fetch(request).then(async (response) => {
    if (isCacheableResponse(response)) {
      await putInCache(request, response.clone());
    }
    return response;
  });
  // مع كاش موجود: نرد فورًا ونحدّث في الخلفية دون كسر الطلب لو فشل التحديث
  if (cached) {
    network.catch(() => {});
    return cached;
  }
  return network;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // لا نتعامل إلا مع GET
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // نفس الأصل فقط (الخطوط/الـ Cloudflare Worker/Firebase تُترك للمتصفح)
  if (url.origin !== self.location.origin) return;

  // ممنوع كاش للرفع أو الـ API أو الوسائط أو طلبات النطاقات (Range)
  if (isNeverCached(url)) return;
  if (request.headers.has('range') || request.headers.has('authorization')) return;

  if (isNavigationRequest(request, url)) {
    event.respondWith(networkFirst(request, url));
    return;
  }
  event.respondWith(staleWhileRevalidate(request));
});
