/* عامل OneSignal لنطاق مكتبي فقط (/my-desk/) — إصلاح صراع النطاق2026-12-06.
   sw.js يملك النطاق "/" لكل صفحات الموقع (pwa.html)، وكان عامل OneSignal
   الافتراضي بالمسار الجذري "/" يستبدله عند كل زيارة لمكتبي — فيتعطّل عرض
   إشعار النظام الآخر على نفس الجهاز (توثيق OneSignal: نطاق عامله يجب أن
   يختلف عن أي عامل آخر). الملف هنا (داخل my-desk/) ⇒ أقصى نطاق = /my-desk/
   فلا تداخل أبدًا، ويُسجَّل عبر serviceWorkerPath + serviceWorkerParam في desk.js. */
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
