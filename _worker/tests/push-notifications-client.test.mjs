// Web Push — واجهة العميل (assets/js/push-notifications.js) تحت node:vm
//   2026-12-08 — توحيد على OneSignal (طلب المالك «وحدّ على OneSignal»):
//     العقد不再是 /push/subscribe للـWorker — بل SDK OneSignal بنفس app_id
//     الخاص بالمكتب: تهيئة عبر OneSignalDeferred + معرّف اللاعب من
//     User.PushSubscription.id. لا شبكة أصلًا: أي fetch = خطأ الاختبار.
//   • السيناريوهات: معرّف محفوظ + معرّف الـSDK · معرّف قديم يُمسح · حالات
//     الإذن · نجاح/فشل التفعيل · نجاح/فشل النسخ · منع الطلبات المكررة ·
//     منع النجاح الزائف · الإلغاء يمسح المعرّف.
//   • لا إشعارات حقيقية: Notification و OneSignal وهميان وقابلان للتحكم.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const SRC = new URL("../../assets/js/push-notifications.js", import.meta.url);
const scriptSrc = fs.readFileSync(SRC, "utf8");
const SUB_ID_KEY = "nasrPushSubId";
const VALID_ID = "01234567-89ab-cdef-0123-456789abcdef"; // صيغة معرّف اللاعب UUID
const MSG_COPY_OK = "تم النسخ ✓";
const MSG_COPY_FAILED = "تعذر النسخ — يمكنك تحديد المعرّف بالأعلى ونسخه يدويًا.";
const MSG_SAVE_FAILED = "تم السماح، لكن تعذّر إكمال الاشتراك — اضغط «فعّل التنبيهات» مرة أخرى.";
const MSG_NO_SUBSCRIPTION = "لا يوجد اشتراك فعّال على هذا الجهاز — اضغط «فعّل التنبيهات» أولًا.";
const SUBSCRIBED_TEXT = "أنت مشترك ✓";

// ───────── DOM مصغّر (بلا jsdom) يدعم المحدّدات البسيطة المستخدمة في السكربت ─────────
function matchesSimple(el, sel) {
  const re = /([a-zA-Z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/g;
  let m;
  let any = false;
  while ((m = re.exec(String(sel)))) {
    any = true;
    if (m[1] && el.tagName.toLowerCase() !== m[1].toLowerCase()) return false;
    if (m[2] && !el._classes.has(m[2])) return false;
    if (m[3]) {
      if (el.getAttribute(m[3]) === null) return false;
      if (m[4] !== undefined && el.getAttribute(m[3]) !== m[4]) return false;
    }
  }
  return any;
}

class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parent = null;
    this._classes = new Set();
    this.attrs = {};
    this.style = {};
    this.listeners = {};
    this.textContent = "";
    this.value = "";
    this.disabled = false;
    this.logs = [];
    const self = this;
    this.classList = {
      add: (...c) => c.forEach((x) => self._classes.add(x)),
      remove: (...c) => c.forEach((x) => self._classes.delete(x)),
      contains: (c) => self._classes.has(c),
    };
  }
  get className() { return [...this._classes].join(" "); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === "class") this.className = v; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, ev = {}) { (this.listeners[type] || []).forEach((fn) => fn({ preventDefault() {}, ...ev })); }
  appendChild(c) { if (c.parent) c.parent.removeChild(c); c.parent = this; this.children.push(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; }
  querySelectorAll(sel) {
    const groups = String(sel).split(",").map((s) => s.trim()).filter(Boolean);
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (groups.some((g) => matchesSimple(c, g))) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  select() { this.logs.push("select"); }
  setSelectionRange(a, b) { this.logs.push(`range:${a}-${b}`); }
}

function makeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _map: m,
  };
}

// ───────── صفحة /notifications.html كما هي في المستودع (نفس البنية والمحدّدات) ─────────
function buildCard() {
  const card = new El("section");
  card.className = "push-card";
  card.setAttribute("data-push-panel", "");
  card.setAttribute("data-push-state", "loading");
  const status = new El("p");
  status.className = "push-status-text";
  const actions = new El("div");
  actions.className = "push-actions";
  const enable = new El("button"); enable.setAttribute("data-push-enable", "");
  const disable = new El("button"); disable.setAttribute("data-push-disable", "");
  const copy = new El("button"); copy.setAttribute("data-push-copy-id", ""); copy.textContent = "نسخ معرّف الاشتراك";
  actions.children = [enable, disable, copy];
  [enable, disable, copy].forEach((b) => { b.parent = actions; });
  const hint = new El("p");
  hint.className = "push-hint";
  const subId = new El("span");
  subId.className = "push-sub-id";
  subId.textContent = "—";
  hint.children = [subId]; subId.parent = hint;
  card.children = [status, actions, hint];
  card.children.forEach((c) => { c.parent = card; });
  return { card, status, enable, disable, copy, subId };
}

// ───────── OneSignal وهمي: نفس الأسطح التي يستخدمها السكربت فعليًّا ─────────
function makeFakeOneSignal(osState) {
  const subscription = {
    get id() { return osState.id || null; },
    subscribe: async () => {
      if (osState.subscribeError) throw new Error("subscribe failed");
      if (osState.idAfterEnable !== undefined) osState.id = osState.idAfterEnable;
      return {};
    },
    optOut: async () => { osState.id = null; },
    optIn: async () => {},
  };
  return {
    init: async (opts) => {
      if (osState.initError) throw new Error("init failed");
      osState.initOpts = opts;
    },
    Notifications: {
      requestPermission: async () => { osState.permission = "granted"; return true; },
    },
    User: { PushSubscription: subscription },
  };
}

// ───────── تشغيل السكربت الحقيقي في سياق معزول ─────────
function bootPage(opts = {}) {
  const {
    osId = null,            // معرّف اللاعب الحالي عند التهيئة
    idAfterEnable,          // ما يظهر بعد subscribe() عند التفعيل
    storage = {},
    permission = "default",
    clipboard = null,       // { writeText } أو null (بلا clipboard API)
    execCommand = null,     // نتيجة document.execCommand('copy') أو null (غير مدعوم)
    readyState = "complete",
    initError = false,      // تهيئة SDK ترمي خطأ
    subscribeError = false,
  } = opts;

  const osState = { id: osId, idAfterEnable, permission, initError, subscribeError, initOpts: null };
  const fakeOS = makeFakeOneSignal(osState);

  const dom = buildCard();
  const body = new El("body");
  body.appendChild(dom.card);
  const head = new El("head");
  const timers = [];
  const logged = [];
  const injected = [];

  const navigator = {
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
    platform: "X11",
    maxTouchPoints: 0,
    onLine: true,
    serviceWorker: {
      getRegistration: async () => ({ scope: "https://nasr-realestate.github.io/" }),
      ready: Promise.resolve({ scope: "https://nasr-realestate.github.io/" }),
    },
  };
  if (clipboard) navigator.clipboard = clipboard;

  const Notification = { permission, requestPermission: async () => permission };
  const doc = {
    readyState,
    body,
    head,
    documentElement: new El("html"),
    createElement: (tag) => { const el = new El(tag); if (String(tag).toLowerCase() === "script") injected.push(el); return el; },
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelector(sel) || head.querySelector(sel),
    addEventListener() {},
    execCommand: execCommand === null ? undefined : () => execCommand,
  };
  const win = {
    document: doc,
    navigator,
    Notification,
    PushManager: function PushManager() {},
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    OneSignalDeferred: [],
  };
  const localStorage = makeStorage(storage);

  // أي شبكة = خطأ الاختبار: العميل الموحّد لا يُجري أي fetch أصلًا
  const fetchImpl = async (input) => { throw new Error(`unexpected fetch: ${input}`); };

  const ctx = vm.createContext({
    window: win, document: doc, navigator, Notification, localStorage,
    fetch: fetchImpl, atob, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {}, console: { log: (...a) => logged.push(a.join(" ")), warn: (...a) => logged.push(a.join(" ")), error: (...a) => logged.push(a.join(" ")) },
    URL, URLSearchParams, Promise,
  });
  vm.runInContext(scriptSrc, ctx, { filename: "assets/js/push-notifications.js" });

  // استنزاف طابور OneSignalDeferred بـSDK وهمي (كما يفعل SDK الحقيقي عند التحميل)
  let drained = Promise.resolve();
  const drain = () => {
    const queue = [...win.OneSignalDeferred];
    win.OneSignalDeferred.length = 0;
    drained = Promise.all(queue.map((fn) => fn(fakeOS))).catch(() => {});
    return drained;
  };
  drain();

  return {
    ...dom, body, head, localStorage, timers, logged, injected, win, ctx, osState,
    api: win.NasrPush,
    drain,
    settled: async () => { await drained; await new Promise((r) => setImmediate(r)); },
    notice: () => dom.card.querySelector(".push-notice"),
    noticeText: () => (dom.card.querySelector(".push-notice") || {}).textContent || "",
    statusText: () => dom.status.textContent,
    idText: () => dom.subId.textContent,
    stored: () => localStorage.getItem(SUB_ID_KEY),
    fetchCalls: 0, // دائمًا0 — أي fetch يرمي أعلاه
    tick: () => new Promise((r) => setImmediate(r)),
  };
}

// ──1) معرّف محفوظ + معرّف الـSDK → عرض فوري بلا أي شبكة ─────────────────
test("client: a stored id plus a live SDK id shows the id with no network request", async () => {
  const page = bootPage({ storage: { [SUB_ID_KEY]: VALID_ID }, osId: VALID_ID });
  await page.settled();
  assert.equal(page.idText(), VALID_ID, "المعرّف يظهر فورًا");
  assert.equal(page.stored(), VALID_ID, "يبقى في التخزين");
  assert.ok(page.statusText().includes(SUBSCRIBED_TEXT), "الحالة مشترك");
  assert.equal(page.api.getState(), "subscribed");
});

// ──2) لا معرّف محفوظ + معرّف من الـSDK → يُحفظ ويُعرض ─────────────────
test("client: a live SDK id without a stored id is saved and displayed", async () => {
  const page = bootPage({ osId: VALID_ID });
  await page.settled();
  assert.equal(page.idText(), VALID_ID);
  assert.equal(page.stored(), VALID_ID, "يُحفظ بعد التحقق من الـSDK");
  assert.equal(page.api.getState(), "subscribed");
});

// ──3) معرّف قديم بلا اشتراك فعلي → لا يُعرض اشتراكًا ويُمسح المفتاح ─────────────────
test("client: a stale stored id with no live SDK id is not shown as subscribed and clears the key", async () => {
  const page = bootPage({ storage: { [SUB_ID_KEY]: VALID_ID }, osId: null });
  await page.settled();
  assert.notEqual(page.api.getState(), "subscribed", "لا اشتراك بلا معرّف فعلي");
  assert.equal(page.stored(), null, "المفتاح القديم يُمسح");
  assert.equal(page.idText(), "—", "لا يُعرض معرّف ميت");
});

// ──4) إذن مرفوض بلا اشتراك → denied لا subscribed ─────────────────
test("client: denied permission with no subscription shows the denied state", async () => {
  const page = bootPage({ permission: "denied", osId: null });
  await page.settled();
  assert.equal(page.api.getState(), "denied");
  assert.ok(!page.statusText().includes(SUBSCRIBED_TEXT), "ليست مشتركًا");
});

// ──5) فشل تهيئة SDK → الصفحة لا تنهار والتفعيل يفشل برسالة صريحة ─────────────────
test("client: a failed SDK init degrades safely and enable reports failure", async () => {
  const page = bootPage({ initError: true });
  await page.settled();
  const ok = await page.api.enable();
  await page.settled();
  assert.equal(ok, false, "التفعيل يفشل بلا نجاح زائف");
  assert.equal(page.noticeText(), MSG_SAVE_FAILED, "رسالة فشل واضحة");
  assert.equal(page.stored(), null, "لا يُخزَّن شيء");
});

// ──6) النسخ عبر clipboard API — النجاح يُبلَّغ بعد النسخ فقط ─────────────────
test("client: copy succeeds through the clipboard API and only then reports success", async () => {
  const writes = [];
  const page = bootPage({
    storage: { [SUB_ID_KEY]: VALID_ID },
    osId: VALID_ID,
    clipboard: { writeText: async (t) => { writes.push(t); } },
  });
  await page.settled();
  await page.api.copyId();
  assert.deepEqual(writes, [VALID_ID], "نُسخ المعرّف");
  assert.equal(page.noticeText(), MSG_COPY_OK);
});

// ──7) فشل clipboard → سقوط إلى textarea + execCommand ─────────────────
test("client: copy falls back to a temporary textarea + execCommand when the clipboard API fails", async () => {
  const page = bootPage({
    storage: { [SUB_ID_KEY]: VALID_ID },
    osId: VALID_ID,
    clipboard: { writeText: async () => { throw new Error("denied"); } },
    execCommand: true,
  });
  await page.settled();
  await page.api.copyId();
  assert.equal(page.noticeText(), MSG_COPY_OK, "المسار البديل نجح");
});

// ──8) لا clipboard ولا execCommand → فشل مُبلَّغ لا صمت ─────────────────
test("client: without any clipboard support the button reports failure instead of staying silent", async () => {
  const page = bootPage({ storage: { [SUB_ID_KEY]: VALID_ID }, osId: VALID_ID, execCommand: null });
  await page.settled();
  await page.api.copyId();
  assert.equal(page.noticeText(), MSG_COPY_FAILED);
  assert.notEqual(page.noticeText(), MSG_COPY_OK, "لا نجاح زائف");
});

// ──9) نسخ بلا اشتراك → رسالة صريحة ─────────────────
test("client: copying with no subscription says so instead of failing silently", async () => {
  const page = bootPage({ osId: null, clipboard: { writeText: async () => {} } });
  await page.settled();
  await page.api.copyId();
  assert.equal(page.noticeText(), MSG_NO_SUBSCRIPTION);
});

// ──10) نقرات نسخ متكررة → عملية واحدة فقط ─────────────────
test("client: repeated copy clicks share one in-flight operation", async () => {
  let writes = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  const page = bootPage({
    storage: { [SUB_ID_KEY]: VALID_ID },
    osId: VALID_ID,
    clipboard: { writeText: async () => { writes += 1; await gate; } },
  });
  await page.settled();
  const a = page.api.copyId();
  const b = page.api.copyId(); // النقر المتكرر لا ينشئ عملية موازية
  release();
  await Promise.all([a, b]);
  await page.tick();
  assert.equal(writes, 1, "عملية نسخ واحدة فقط");
});

// ──11) التفعيل: يُظهر ويُخزِّن المعرّف بعد تأكيد الـSDK فقط ─────────────────
test("client: enablePush saves and displays the id only after the SDK confirms it", async () => {
  const page = bootPage({ idAfterEnable: VALID_ID, clipboard: null });
  await page.settled();
  assert.notEqual(page.api.getState(), "subscribed", "قبل التفعيل لا اشتراك");
  const ok = await page.api.enable();
  await page.settled();
  assert.equal(ok, true);
  assert.equal(page.stored(), VALID_ID, "بُخزِّن بعد التأكيد فقط");
  assert.equal(page.idText(), VALID_ID);
  assert.equal(page.api.getState(), "subscribed");
});

// ──12) التفعيل بلا معرّف من الـSDK → فشل بلا نجاح زائف ─────────────────
test("client: enablePush does not claim a subscription when the SDK returns no id", async () => {
  const page = bootPage({ idAfterEnable: null });
  await page.settled();
  const ok = await page.api.enable();
  await page.settled();
  assert.equal(ok, false, "لا نجاح بلا معرّف");
  assert.equal(page.stored(), null, "لا يُخزَّن شيء");
  assert.equal(page.noticeText(), MSG_SAVE_FAILED);
  assert.notEqual(page.api.getState(), "subscribed");
});

// ──13) لا أسرار/نقاط نهاية في وحدة التحكم ─────────────────
test("client: subscription endpoints and keys are never written to the console", async () => {
  const page = bootPage({ storage: { [SUB_ID_KEY]: VALID_ID }, osId: VALID_ID });
  await page.settled();
  await page.api.copyId();
  const all = page.logged.join("\n");
  assert.ok(!all.includes("push.example"), "لا endpoint في السجل");
  assert.ok(!all.includes("BP256dh"), "لا مفتاح في السجل");
  assert.ok(!all.includes(VALID_ID), "لا معرّف في السجل");
});

// ──14) الإلغاء يمسح المعرّف المخزَّن والمعروض ─────────────────
test("client: unsubscribing clears the stored id and the displayed value", async () => {
  const page = bootPage({ storage: { [SUB_ID_KEY]: VALID_ID }, osId: VALID_ID });
  await page.settled();
  assert.equal(page.api.getState(), "subscribed");
  await page.api.disable();
  await page.settled();
  assert.equal(page.stored(), null, "المفتاح ممسوح");
  assert.equal(page.idText(), "—", "العرض فارغ");
  assert.equal(page.api.getState(), "ready");
});

// ──15) البانر يختفي بعد نقرة تفعيل ناجحة ─────────────────
test("client: banner hides after a successful enable click", async () => {
  const page = bootPage({ idAfterEnable: VALID_ID });
  await page.settled();
  const banner = new El("div");
  banner.className = "push-banner";
  page.body.appendChild(banner);
  banner.classList.add("push-banner-visible");
  page.enable.dispatch("click"); // نقرة المستخدم الحقيقية على الزر
  await page.settled();
  assert.ok(!banner.classList.contains("push-banner-visible"), "البانر يختفي بعد التفعيل");
  assert.ok(banner.classList.contains("push-banner-hidden"));
  assert.equal(page.stored(), VALID_ID, "الاشتراك كُمّل وحُفظ");
});
