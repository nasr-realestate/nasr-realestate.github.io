importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBZxGDQ-N-Sue4GdoAmCfoUjeRkmAbdCZU",
  authDomain: "simsartalabak.firebaseapp.com",
  projectId: "simsartalabak",
  storageBucket: "simsartalabak.firebasestorage.app",
  messagingSenderId: "733807203688",
  appId: "1:733807203688:web:a0582925001409994e32dd"
});

// ═══════════════════════════════════════════════════════════════
//  2026-11-22 — تقييد روابط الإشعارات بنفس منطق /sw.js
//  ─────────────────────────────────────────────────────────────
//  ما كان معطوبًا: notificationclick يفتح `payload.data.url` كما هو (أي أصل،
//  بما في ذلك javascript: في بعض المتصفحات)، ويستدعي decodeURIComponent على
//  رابط قد يكون مشوّه الترميز فيرمي ويُفشل الضغط بالكامل. وصفحة الدفع تسجّل
//  الـSW هذا بنطاق خاص، لكن بياناته تأتي من الخادم نفسه — والحاجز يجب أن
//  يكون في الطرفين، كما هو الحال في sw.js.
// ═══════════════════════════════════════════════════════════════
const PUSH_SITE_ORIGIN = 'https://nasr-realestate.github.io';

/** نفس الأصل فقط، ومسار يبدأ بـ«/» لا بـ«//» — وإلا فالصفحة الرئيسية. */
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

const messaging = firebase.messaging();

// ✅ يقرأ من data فقط — الـ SW يتحكم في كل شيء ويعمل في الخلفية بنجاح
messaging.onBackgroundMessage((payload) => {
  console.log("Received background message: ", payload);
  if (payload.data) {
    self.registration.showNotification(payload.data.title || "تنبيه جديد", {
      body: payload.data.body || "اضغط للتفاصيل",
      icon: 'https://nasr-realestate.github.io/assets/img/logo.webp',
      data: { url: safeNotificationUrl(payload.data.url) }
    });
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = safeNotificationUrl(event.notification && event.notification.data
    ? event.notification.data.url
    : '');

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (decodeSafe(client.url) === decodeSafe(targetUrl) && 'focus' in client)
            return client.focus();
        }
        return clients.openWindow(targetUrl);
      })
  );
});
