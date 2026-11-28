/* بطاقات الفيديو الاختيارية: لا تشغيل تلقائي، وأوقف الصوت عند إغلاق البطاقة
 * أو فتح فيديو آخر أو خروج الصفحة من المشهد. مستمع واحد يعمل أيضًا مع نتائج
 * البحث التي يعيد catalog.js رسمها بعد تحميل الصفحة. */
(function () {
  'use strict';
  function pause(details) {
    var video = details.querySelector('video');
    if (video) video.pause();
  }
  document.addEventListener('toggle', function (event) {
    var card = event.target;
    if (!card.matches || !card.matches('.property-card-video')) return;
    if (!card.open) {
      pause(card);
    } else {
      document.querySelectorAll('.property-card-video[open]').forEach(function (other) {
        if (other !== card) { pause(other); other.open = false; }
      });
    }
  }, true);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) document.querySelectorAll('.property-card-video video').forEach(function (v) { v.pause(); });
  });
}());
