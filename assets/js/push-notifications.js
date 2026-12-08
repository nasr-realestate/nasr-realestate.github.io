/* ═══════════════════════════════════════════════════════════════
   تنبيهات «سمسار طلبك» — Web Push عبر OneSignal (المسار الموحّد)
   ─────────────────────────────────────────────────────────────
   2026-10-10 · VAPID/Cloudflare Worker — 2026-12-08: توحيد على OneSignal
   (طلب المالك «وحدّ على OneSignal»): نفس app_id الخاص بصفحة المكتب، فجهاز
   واحد يشترك في الإشعارات كلها من هذا الملف أو من my-desk — وعامل الخدمة
   الموحّد OneSignalSDKWorker.js يستورد سياسة كاش PWA (sw.js).

   ⚠️ القواعد المطبقة هنا:
   • لا يُطلب إذن المتصفح أبدًا تلقائيًا — فقط بعد ضغط المستخدم
     على زر «فعّل التنبيهات».
   • زر «أوقف التنبيهات» متاح دائمًا للمشتركين.
   • عند عدم الدعم (أو iPhone غير مثبَّت كتطبيق) يُعرض بديل واضح:
     واتساب + إرشادات التثبيت على الشاشة الرئيسية.
   • لا سرّ ولا مفتاح في هذا الملف — app_id عام (يظهر في كود الصفحة).
   • الآلة محمية: تُشغَّل داخل vm في الاختبارات بلا navigator — كل استدعاء
     داخل الدوال وبعد التحميل فقط.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var ONESIGNAL_APP_ID = '4aa3aed6-b64b-4687-ac67-30232f113da6'; /* عام — من معالج OneSignal */
  var WA_LINK = 'https://wa.me/201147758857';
  var PROMPT_DISMISS_KEY = 'nasrPushPrompt';
  // معرّف الاشتراك: معرّف OneSignal اللاعب بصيغة UUID — يُخزَّن محليًّا لعرضه
  // دون طلب جديد. القيم القديمة (16 hex من نظام VAPID) لا تطابق النمط فتُمسح.
  var SUB_ID_KEY = 'nasrPushSubId';
  var SUB_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var ID_EMPTY = '—';
  var MSG_COPY_OK = 'تم النسخ ✓';
  var MSG_COPY_FAILED = 'تعذر النسخ — يمكنك تحديد المعرّف بالأعلى ونسخه يدويًا.';
  var MSG_SAVE_FAILED = 'تم السماح، لكن تعذّر إكمال الاشتراك — اضغط «فعّل التنبيهات» مرة أخرى.';
  var MSG_NO_SUBSCRIPTION = 'لا يوجد اشتراك فعّال على هذا الجهاز — اضغط «فعّل التنبيهات» أولًا.';
  var COPY_LABEL = 'نسخ معرّف الاشتراك';
  var state = 'loading'; // loading | ready | subscribed | unsupported | ios-guide | denied | unavailable
  var subId = '';            // آخر معرّف معروف (من التخزين المحلي أو من OneSignal)
  var pendingCopy = null;    // عملية نسخ جارية — النقر المتكرر لا ينشئ عمليات موازية
  var copyTimer = null;
  var onesignalBoot = null;  // وعد تهيئة OneSignal — واحد لكل صفحة

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function deviceClass() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return 'mobile';
    if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'mobile' : 'tablet';
    if (/Tablet|PlayBook/.test(ua)) return 'tablet';
    return 'desktop';
  }

  function isIosSafari() {
    var ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  // iOS: Web Push يتطلب تثبيت الموقع كتطبيق (16.4+) وإطلاقه من الشاشة الرئيسية
  function isIosInstalledPwa() {
    return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  }

  function iosVersion() {
    var m = /OS (\d+)_(\d+)/.exec(navigator.userAgent || '');
    return m ? { major: parseInt(m[1], 10), minor: parseInt(m[2], 10) } : null;
  }

  function supportsWebPush() {
    return 'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window &&
      typeof navigator.serviceWorker.getRegistration === 'function';
  }

  function setText(sel, text) {
    $all(sel).forEach(function (el) { el.textContent = text; });
  }

  // ── معرّف الاشتراك: تحقق + تخزين محلي + عرض ─────────────────────────────
  function isValidSubId(id) {
    return typeof id === 'string' && SUB_ID_RE.test(id);
  }

  function readStoredId() {
    try {
      var v = localStorage.getItem(SUB_ID_KEY);
      return isValidSubId(v) ? v : '';
    } catch (e) { return ''; }
  }

  function writeStoredId(id) {
    try { localStorage.setItem(SUB_ID_KEY, id); } catch (e) { /* التخزين معطّل — لا يكسر الصفحة */ }
  }

  function clearStoredId() {
    try { localStorage.removeItem(SUB_ID_KEY); } catch (e) { /* ignore */ }
  }

  function renderSubId() {
    $all('.push-sub-id').forEach(function (el) { el.textContent = subId || ID_EMPTY; });
  }

  // رسالة قصيرة أسفل البطاقة — بنفس نمط .push-hint الموجود (بلا أنماط أو ملفات جديدة)
  function noticePanel() {
    var panels = $all('[data-push-panel]');
    for (var i = 0; i < panels.length; i += 1) {
      if (panels[i] && typeof panels[i].querySelector === 'function' && panels[i].querySelector('.push-sub-id')) return panels[i];
    }
    return panels[0] || null;
  }

  function showNotice(text, isError) {
    var panel = noticePanel();
    if (!panel) return;
    var el = typeof panel.querySelector === 'function' ? panel.querySelector('.push-notice') : null;
    if (!text) { if (el) el.textContent = ''; return; }
    if (!el) {
      el = document.createElement('p');
      el.className = 'push-hint push-notice';
      if (typeof el.setAttribute === 'function') {
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
      }
      el.style.marginTop = '10px';
      panel.appendChild(el);
    }
    el.textContent = text;
    el.style.color = isError ? '#8c1d18' : '';
  }

  // ── تهيئة OneSignal: حقن SDK + تهيئة واحدة — وعود متزامنة ──────────────
  function loadOneSignal() {
    if (onesignalBoot) return onesignalBoot;
    onesignalBoot = new Promise(function (resolve) {
      try {
        window.OneSignalDeferred = window.OneSignalDeferred || [];
        window.OneSignalDeferred.push(async function (OneSignal) {
          try {
            await OneSignal.init({
              appId: ONESIGNAL_APP_ID,
              notifyButton: { enable: false },
              autoRegister: false,
              welcomeNotification: { disable: true }
            });
            resolve(OneSignal);
          } catch (e) {
            resolve(null); // OneSignal اختياري — الصفحة تعمل كاملة بدونه
          }
        });
        if (!document.querySelector('script[data-onesignal-sdk]')) {
          var s = document.createElement('script');
          s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
          s.defer = true;
          s.setAttribute('data-onesignal-sdk', '1');
          document.head.appendChild(s);
        }
      } catch (e) {
        resolve(null);
      }
    });
    return onesignalBoot;
  }

  // معرّف اللاعب الحالي — من SDK بعد التهيئة (بلا أي خادم وسيط)
  function getSubscriptionId() {
    return loadOneSignal().then(function (OneSignal) {
      try {
        var u = OneSignal && OneSignal.User && OneSignal.User.PushSubscription;
        return (u && u.id) ? String(u.id) : '';
      } catch (e) { return ''; }
    });
  }

  // ── الحافظة: API حديث ثم بديل execCommand — والنجاح يُبلَّغ فقط بعد التحقق ──
  function legacyCopy(text) {
    var host = document.body || document.documentElement;
    var ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      if (typeof ta.setAttribute === 'function') ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      host.appendChild(ta);
      if (typeof ta.select === 'function') ta.select();
      if (typeof ta.setSelectionRange === 'function') ta.setSelectionRange(0, String(text).length);
      return typeof document.execCommand === 'function' ? document.execCommand('copy') === true : false;
    } catch (e) {
      return false;
    } finally {
      if (ta && host && typeof host.removeChild === 'function') host.removeChild(ta);
    }
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function setCopyFeedback(ok) {
    if (!ok) return;
    $all('[data-push-copy-id]').forEach(function (btn) {
      btn.textContent = MSG_COPY_OK; // لا يُعرض إلا بعد نجاح النسخ فعليًا
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(function () {
        copyTimer = null;
        $all('[data-push-copy-id]').forEach(function (b) { b.textContent = COPY_LABEL; });
      }, 2500);
    });
  }

  function setCopyBusy(busy) {
    $all('[data-push-copy-id]').forEach(function (btn) { btn.disabled = busy === true; });
  }

  function render() {
    $all('[data-push-panel]').forEach(function (panel) {
      panel.setAttribute('data-push-state', state);
    });
    $all('.push-status-text').forEach(function (el) {
      var messages = {
        loading: 'جارٍ التحقق من حالة التنبيهات…',
        ready: 'اضغط «فعّل التنبيهات» ليصلك كل عرض أو طلب جديد فور نشره.',
        subscribed: 'أنت مشترك ✓ — ستصلك تنبيهات العروض والطلبات الجديدة على هذا الجهاز.',
        unsupported: 'متصفحك لا يدعم تنبيهات الويب. يمكنك متابعة العروض عبر واتساب أو صفحة العقارات.',
        'ios-guide': 'على iPhone/iPad: افتح قائمة المشاركة ⬆︎ ثم «إضافة إلى الشاشة الرئيسية»، وبعد التثبيت افتح التطبيق وفعّل التنبيهات من داخله (يتطلب iOS 16.4 فأحدث).',
        denied: 'الإذن مرفوض حاليًا. فعّله من إعدادات الموقع في المتصفح (رمز القفل 🔒) ثم اضغط «فعّل التنبيهات».',
        unavailable: 'خدمة التنبيهات غير متاحة حاليًا — جرّب لاحقًا أو تابعنا على واتساب.'
      };
      el.textContent = messages[state] || messages.ready;
    });
    $all('[data-push-enable]').forEach(function (btn) {
      btn.disabled = state === 'loading' || state === 'subscribed' || state === 'unsupported' || state === 'ios-guide' || state === 'unavailable';
    });
    $all('[data-push-disable]').forEach(function (btn) {
      btn.disabled = state !== 'subscribed';
    });
    renderSubId();
  }

  function refresh() {
    if (!supportsWebPush()) {
      if (isIosSafari()) {
        var ver = iosVersion();
        if (ver && (ver.major < 16 || (ver.major === 16 && ver.minor < 4))) {
          state = 'unsupported';
        } else if (!isIosInstalledPwa()) {
          state = 'ios-guide';
        } else {
          state = 'unavailable';
        }
      } else {
        state = 'unsupported';
      }
      render();
      return Promise.resolve();
    }
    return getSubscriptionId().then(function (id) {
      if (id) {
        subId = id;
        writeStoredId(subId);
        state = 'subscribed';
      } else {
        if (subId) { subId = ''; clearStoredId(); }
        state = (typeof Notification !== 'undefined' && Notification.permission === 'denied')
          ? 'denied' : 'ready';
      }
      render();
    }, function () {
      state = 'unavailable';
      render();
    });
  }

  function enablePush() {
    if (!supportsWebPush()) { refresh(); return Promise.resolve(false); }
    return loadOneSignal().then(function (OneSignal) {
      if (!OneSignal) {
        state = 'unavailable';
        showNotice(MSG_SAVE_FAILED, true);
        render();
        return false;
      }
      return Promise.resolve(OneSignal.Notifications.requestPermission()).then(function () {
        return getSubscriptionId();
      }).then(function (id) {
        if (!id) {
          // الإذن منح لكن الاشتراك لم يكتمل — محاولة صريحة واحدة
          try {
            var u = OneSignal.User && OneSignal.User.PushSubscription;
            if (u && typeof u.subscribe === 'function') return Promise.resolve(u.subscribe()).then(function () { return getSubscriptionId(); });
          } catch (e) { /* fallthrough */ }
          return '';
        }
        return id;
      }).then(function (id) {
        if (id) {
          subId = id;
          writeStoredId(subId);
          state = 'subscribed';
          showNotice('', false);
          render();
          return true;
        }
        state = 'ready';
        showNotice(MSG_SAVE_FAILED, true);
        render();
        return false;
      });
    }).catch(function () {
      state = 'unavailable';
      render();
      return false;
    });
  }

  function disablePush() {
    return loadOneSignal().then(function (OneSignal) {
      subId = '';
      clearStoredId();
      try {
        var u = OneSignal && OneSignal.User && OneSignal.User.PushSubscription;
        if (u && typeof u.optOut === 'function') return Promise.resolve(u.optOut());
      } catch (e) { /* ignore */ }
      return null;
    }).then(function () {
      state = 'ready';
      showNotice('', false);
      render();
      return true;
    }, function () {
      state = 'ready';
      render();
      return false;
    });
  }

  function performCopy() {
    var known = isValidSubId(subId) ? subId : readStoredId();
    if (known) {
      // المعرّف معروف محليًا → نسخ مباشر داخل تفاعل المستخدم (بلا طلب جديد)
      subId = known;
      renderSubId();
      return copyToClipboard(known).then(function (ok) { return finishCopy(ok); });
    }
    return getSubscriptionId().then(function (id) {
      if (!id) {
        showNotice(MSG_NO_SUBSCRIPTION, true);
        render();
        return { copied: false, reason: 'no_subscription' };
      }
      subId = id;
      writeStoredId(subId);
      render();
      return copyToClipboard(id).then(function (ok) { return finishCopy(ok); });
    }).catch(function () {
      showNotice(MSG_COPY_FAILED, true);
      render();
      return { copied: false, reason: 'error' };
    });
  }

  function finishCopy(ok) {
    setCopyFeedback(ok === true);
    showNotice(ok === true ? MSG_COPY_OK : MSG_COPY_FAILED, ok !== true);
    return { copied: ok === true };
  }

  function copySubscriptionId() {
    if (pendingCopy) return pendingCopy; // النقرات المتكررة → عملية واحدة فقط
    pendingCopy = Promise.resolve().then(performCopy).then(function (out) {
      pendingCopy = null;
      setCopyBusy(false);
      return out;
    }, function () {
      pendingCopy = null;
      setCopyBusy(false);
      showNotice(MSG_COPY_FAILED, true);
      return { copied: false, reason: 'error' };
    });
    return pendingCopy;
  }

  function dismissPrompt() {
    try { localStorage.setItem(PROMPT_DISMISS_KEY, '1'); } catch (e) { /* ignore */ }
    $all('.push-banner').forEach(function (el) {
      el.classList.remove('push-banner-visible');
      el.classList.add('push-banner-hidden');
    });
  }

  function maybeShowBanner() {
    var dismissed = false;
    try { dismissed = localStorage.getItem(PROMPT_DISMISS_KEY) === '1'; } catch (e) { /* ignore */ }
    if (dismissed || state !== 'ready') return;
    $all('.push-banner').forEach(function (el) { el.classList.add('push-banner-visible'); });
  }

  function placeHomeBanner() {
    var hero = document.querySelector('body.homepage .hp-hero');
    var banner = document.querySelector('.push-banner');
    // على الهاتف CSS يجعله بطاقة داخل الصفحة؛ على الكمبيوتر يبقى عائمًا كما كان.
    if (hero && banner) hero.insertAdjacentElement('afterend', banner);
  }

  function init() {
    placeHomeBanner(); // انقل البطاقة وهي مخفية، قبل أي عرض أو طلب شبكة.
    subId = readStoredId();   // معرّف محفوظ سابقًا يظهر فورًا (بلا طلب جديد)
    $all('[data-push-enable]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        btn.disabled = true;
        enablePush().then(function () {
          $all('.push-banner').forEach(function (el) {
            el.classList.remove('push-banner-visible');
            el.classList.add('push-banner-hidden');
          });
        });
      });
    });
    $all('[data-push-disable]').forEach(function (btn) {
      btn.addEventListener('click', function (e) { e.preventDefault(); disablePush(); });
    });
    var copyBtn = $('[data-push-copy-id]');
    if (copyBtn && copyBtn.textContent) COPY_LABEL = String(copyBtn.textContent).trim() || COPY_LABEL;
    $all('[data-push-copy-id]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        if (pendingCopy) return;      // النقر المتكرر لا ينشئ عمليات/طلبات موازية
        setCopyBusy(true);
        copySubscriptionId();
      });
    });
    $all('[data-push-dismiss]').forEach(function (btn) {
      btn.addEventListener('click', function (e) { e.preventDefault(); dismissPrompt(); });
    });

    if (document.readyState === 'complete') {
      refresh().then(maybeShowBanner);
    } else {
      window.addEventListener('load', function () { refresh().then(maybeShowBanner); });
    }
  }

  window.NasrPush = {
    enable: enablePush,
    disable: disablePush,
    refresh: refresh,
    copyId: copySubscriptionId,
    getState: function () { return state; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
