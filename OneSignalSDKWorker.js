/* عامل الخدمة الموحّد — «سمسار طلبك» (2026-12-08 · توحيد الإشعارات على OneSignal)
   ─────────────────────────────────────────────────────────────
   السطر الرسمي من توثيق OneSignal v16 (كان OneSignalSDKWorker.js قديمًا = 404
   ففشل تقييم العامل بـ"ServiceWorker script evaluation failed" — قياس2026-12-01).
   السطر الثاني = سياسة كاش PWA (sw.js): عامل واحد بنطاق "/" يحلّ تعارض
   التسجيل القديم — pwa.html كان يسجّل /sw.js وOneSignal يسجّل هذا الملف، وكلاهما
   بنفس النطاق فكان الأحدث يُسقط الآخر (قياس2026-12-08). معالجات push و
   notificationclick تعود لعامل OneSignal المستورد أولًا؛ sw.js يقتصر على الكاش.
   ملاحظة: الاستيراد النسبي يعمل من أي صفحة (المسار من الجذر). */
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
importScripts("/sw.js");
