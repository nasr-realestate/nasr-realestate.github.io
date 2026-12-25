// حرس الصفحة الشخصية — إعادة تصميم2026-12-08 (بانتظار موافقة المالك على المعاينة):
// رسالة من طارق (صورته + اسمه وعلامته) لا واجهة نظام · بطاقة واحدة حول الفرصة ·
// بلا تقسيم نص حر عند الشرطات · افتتاحيات لا تدّعي اختيارًا يدويًّا ·
// واتساب ثانوي برسالة مرتبطة بالبطاقة · انتهاء صريح بدل عرض بديل بصمت.
// وحدات نقيّة: قراءة ملفات فقط — بلا متصفح وبلا شبكة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync("offer.html", "utf8");
const wf = readFileSync(".github/workflows/desk-digest.yml", "utf8");
const nt = readFileSync("scripts/desk-notify-target.mjs", "utf8");
const cfg = readFileSync("_config.yml", "utf8");
const brief = JSON.parse(readFileSync("my-desk/brief.json", "utf8"));
const { notifyTitle } = await import("../desk-notify-target.mjs");
const { validateBrief, validateCard } = await import("../desk-schema.mjs");
const { buildBrief } = await import("../desk-brief-build.mjs");

/* ──1. الهوية: صورته + اسمه وعلامته — بلا عبارات نظام أو وصف مكتب عام ── */
test("offer: owner photo + personal identity, no system chrome", () => {
  assert.match(page, /assets\/img\/team\/tareq-256\.png/, "owner photo missing");
  assert.match(page, /طارق طنطاوي/, "owner name line missing");
  assert.match(page, /سمسار طلبك/, "site identity line missing");
  assert.match(page, /<html lang="ar" dir="rtl">/, "must be Arabic RTL");
  assert.match(page, /theme-color/, "modern mobile chrome expected");
  assert.ok(!page.includes("رسالة من مكتبك"), "old office-system header must be gone");
  assert.ok(!page.includes("فرص وطلبات حقيقية"), "office description must be gone");
  assert.ok(!page.includes("بلا فلاتر ولا بحث"), "generic system promise must be gone");
});

/* ──2. المصدر والصفحة: brief عبر ?c=؛ بلا معامل = الأحدث؛ تالف/مفقود/منتهي = صراحة ── */
test("offer: deep link by ?c=, latest only when param absent, explicit ended state", () => {
  assert.match(page, /assets\/data\/offer-cards\.json/, "must load the independent public card source (I23)");
  assert.doesNotMatch(page, /my-desk\//, "public page must never reference internal my-desk");
  assert.match(page, /URLSearchParams/, "must read the ?c= id param");
  assert.match(page, /ID_RE\.test/, "id must be validated before use");
  assert.match(page, /انتهت هذه البطاقة أو لم تعد متاحة/, "ended-state message missing");
  assert.match(page, /العودة إلى الصفحة الرئيسية/, "ended state must offer a clear path back");
  assert.doesNotMatch(page, /افتح أحدث البطاقة/, "ended state must not imply an unsupported latest-card order");
  const boot = page.slice(page.indexOf("function boot"));
  assert.match(boot, /if\s*\(!hasParam\)/,
    "latest-card fallback must be gated on an absent param — never a silent substitute");
  assert.match(boot, /renderEnded\(\)/, "ended state must be reachable from boot");
  assert.match(boot, /isExpired\(card\)/, "expired card must route to the ended state");
});

/* ──3. طلب صريح: لا تقسيم النص الحر عند الشرطات لتخمين العنوان أو التفاصيل ── */
test("offer: free text is never split at dashes to guess title or details", () => {
  assert.ok(!page.includes("—–-]"), "dash-splitting char class must not exist");
  assert.ok(!/\.split\(/.test(page), "no text splitting anywhere in the page");
});

/* ──4. الخطوة التالية: زر رئيسي مناسب للمحتوى + واتساب ثانوي برسالة مرتبطة ── */
test("offer: one content-suited primary step; WhatsApp secondary and card-linked", () => {
  assert.match(page, /site\.contact\.whatsapp_url\s*\|\s*jsonify/,
    "WhatsApp URL must come from the public site settings");
  assert.doesNotMatch(page, /201133548289/, "WhatsApp number must not be hard-coded");
  assert.match(page, /url\.searchParams\.set\("text"/,
    "WhatsApp message must be encoded as a URL parameter");
  assert.match(page, /عايز أعرف أكتر عن/, "WhatsApp message must identify THIS card naturally");
  assert.match(page, /location\.href/, "the card link must ride along in the message");
  assert.match(page, /شوف تفاصيل العرض/, "content-suited primary label for offers missing");
  assert.match(page, /شوف تفاصيل الطلب/, "content-suited primary label for requests missing");
  assert.match(page, /اسألني عنها/, "natural secondary WhatsApp ask label missing");
  assert.match(page, /كل العروض والطلبات في الصفحة الرئيسية/, "home link missing");
  /* كل زر = نص واضح داخله — لا أيقونة مبهمة وحدها */
  assert.ok(!/<button[^>]*>\s*<\/button>/.test(page), "empty-label button found");
  /* زر الطيّ أُزيل: النص يظهر كاملًا مباشرة — أخفّ للهاتف */
  assert.ok(!page.includes("عرض التفاصيل كاملة"), "expand toggle is gone — body is always visible");
});

/* ──5. ما طلبه أن يُنسى: لا بحث ولا فلاتر ── */
test("offer: no search box, no filters, no dense prose chrome", () => {
  assert.ok(!/<input/i.test(page), "search/input controls are forbidden here");
  assert.ok(!/<select/i.test(page), "filter selects are forbidden here");
  const visible = page
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  assert.ok(!/فلاتر|بحث/.test(visible),
    "filter/search wording must not appear in visible content");
});

/* ──6. الاتساق: الـworkflow والسكربت يوجّهان للصفحة نفسها ── */
test("notification destination: workflow and target script agree on offer.html", () => {
  assert.match(wf, /url="https:\/\/nasr-realestate\.github\.io\/offer\.html"/,
    "workflow must land notifications on the personal page");
  /* I20 (2026-12-25): الوجهة من الحمولة وحدها — الرابط العميق للبطاقة العامة
     فقط، ولا بناء ?c= في الـworkflow نفسه */
  assert.match(wf, /announce_url=\$\(printf '%s' "\$target" \| jq -r '\.url \/\/ empty'\)/,
    "workflow must take the click url from the payload itself (I20)");
  assert.match(nt, /OFFER_BASE = "https:\/\/nasr-realestate\.github\.io\/offer\.html"/,
    "target script must build offer.html links");
  assert.ok(!nt.includes("#card-"), "old desk-hash deep links must be gone from the notify script");
  assert.ok(!nt.includes("my-desk/#"), "desk deep links must be gone from the notify script");
});

/* ──7. خارج sitemap وفهرسة — حارس فشل البناء (قياس PR #380) ── */
test("offer: static tool page stays out of sitemap and search index", () => {
  assert.match(page, /<meta name="robots" content="noindex/,
    "offer.html must declare noindex (static tool page)");
  assert.match(cfg, /path: "offer\.html"\n    values:\n      sitemap: false/,
    "_config.yml must exclude offer.html from sitemap — otherwise it enters " +
    "without canonical and the built-site integrity check fails");
});

/* ──8. عنوان صديقي للإشعار: إيموجي + تصنيف صادق ── */
test("notification title: friendly emoji lead, honest category, no quotes", () => {
  assert.equal(notifyTitle(null), "📌 جديد من المكتب");
  assert.match(notifyTitle({ cat: "طلب" }), /^🎯 طلب/);
  assert.match(notifyTitle({ cat: "عرض" }), /^🏠 عرض/);
  assert.match(notifyTitle({ cat: "عرض", priority: "urgent" }), /^🚨 عاجل/);
  const t = notifyTitle({ cat: 'عرض"Injected' });
  assert.ok(!t.includes('"'), "quotes must not leak into the title");
});

/* ──9. افتتاحيات متنوعة — بلا ادّعاء اختيار يدوي ولا تخصيص غير موجود ── */
test("offer: varied openings, never implying a manual pick", () => {
  assert.match(page, /جايتك بتحديث يستاهل وقتك/, "opening templates missing");
  assert.match(page, /openingFor/, "deterministic per-card opening selector missing");
  assert.ok(!/(اخترت|اختاري|انتقينا|مختارة لك|بعناية لك)/.test(page),
    "no manual-curation claim allowed (selection is automatic)");
});

/* ──10. الخصوصية والتواريخ: إخفاء الهواتف والبريد وعدم عرض تاريخ غير مؤكد ── */
test("offer: masks contact details and does not invent date or chronological labels", () => {
  assert.match(page, /\\d\{10,\}/, "phone masking rule missing");
  assert.match(page, /function isExpired\(card\)/, "expired cards must remain unavailable");
  assert.doesNotMatch(page, /function whyNow|ساري حتى|card\.due/,
    "the message page must not display unsupported due/expiry dates");
});

/* ──11. المصدر + المولّد + الصفحة معًا: القديم يمرّ والحقول الجديدة اختيارية ── */
test("source + generator + page: legacy brief passes; optional title/facts end-to-end", () => {
  assert.deepEqual(validateBrief(brief), [], "live brief.json must satisfy the contract");
  /* The current card may already use the newer optional fields. Simulate the
     legacy contract by removing them from copies rather than requiring live
     production data to remain legacy-shaped forever. */
  const legacyBrief = {
    ...brief,
    cards: brief.cards.map(({ title: _title, facts: _facts, ...card }) => card),
  };
  assert.deepEqual(validateBrief(legacyBrief), [],
    "briefs without the optional title/facts fields must remain valid");
  const built = buildBrief({
    entries: [{
      at: "2026-12-08", tone: "info", cat: "عرض", text: "نص تجريبي للبطاقة",
      title: "عنوان قصير للفرصة",
      facts: [{ label: "المساحة", value: "98م²" }, { label: "السعر", value: "2.7 مليون" }],
    }],
    stats: {}, headline: "اختبار", day: "2026-12-08", nowISO: "2026-12-08T12:00:00.000Z",
  });
  assert.equal(built.cards[0].title, "عنوان قصير للفرصة", "generator must pass title through");
  assert.equal(built.cards[0].facts.length, 2, "generator must pass facts through");
  assert.deepEqual(validateBrief(built), [], "extended card must still validate");
  /* رفض القيم الخاطئة في العقد */
  assert.ok(validateCard({ id: "x", text: "t", facts: "لا" })
    .some(e => e.includes("facts")), "facts must be an array");
  assert.ok(validateCard({ id: "x", text: "t", facts: [{ label: "x" }] })
    .some(e => e.includes("value")), "fact without value must be rejected");
  /* الصفحة تقرأ الحقول الجديدة وتسقط للافتتاحية عند غيابها */
  assert.match(page, /card\.title/, "page must read the optional title");
  assert.match(page, /card\.facts/, "page must read the optional facts");
  assert.match(page, /openingFor/, "legacy path must lead with a varied opening");
});
