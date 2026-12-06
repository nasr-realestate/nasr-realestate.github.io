// حرس الصفحة الشخصية (طلب المالك2026-12-06):
// «أريد هذا الرابط شخصيًا أكثر… رسالة من صديق بصورتي… ألوان زاهية… بطاقة
// تشرح المزيد… أزرار بنصوصها… واتساب… لا بحث ولا فلاتر ولا هراء مكتوب».
// وحدات نقيّة: قراءة ملفات فقط — بلا متصفح وبلا شبكة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync("offer.html", "utf8");
const wf = readFileSync(".github/workflows/desk-digest.yml", "utf8");
const nt = readFileSync("scripts/desk-notify-target.mjs", "utf8");
const cfg = readFileSync("_config.yml", "utf8");
const { notifyTitle } = await import("../desk-notify-target.mjs");

/* ──1. الهوية: صورته وكلمة دافئة ── */
test("offer: owner photo + personal sender header, Arabic RTL light page", () => {
  assert.match(page, /assets\/img\/team\/tareq-256\.png/, "owner photo missing");
  assert.match(page, /رسالة من مكتبك/, "personal sender line missing");
  assert.match(page, /<html lang="ar" dir="rtl">/, "must be Arabic RTL");
  assert.match(page, /theme-color/, "modern mobile chrome expected");
});

/* ──2. البيانات: بطاقة من brief.json عبر ?c= مع بديل آخر رسالة ── */
test("offer: card comes from brief.json by ?c= with latest fallback", () => {
  assert.match(page, /my-desk\/brief\.json/, "must load the card source");
  assert.match(page, /URLSearchParams/, "must read the ?c= id param");
  assert.match(page, /cards\[0\]/, "missing id/expired → latest card, never blank");
  assert.match(page, /ID_RE\.test\(want\)/, "id must be validated before use");
});

/* ──3. الأزرار: نص مكتوب داخل الزر + واتساب المكتب ── */
test("offer: every action button carries its label inside; office WhatsApp wired", () => {
  assert.match(page, /201133548289/, "office WhatsApp number missing");
  assert.match(page, /wa\.me\//, "WhatsApp deep link missing");
  assert.match(page, /تواصل عـبر واتساب|واتساب/, "WhatsApp button label missing");
  assert.match(page, /عرض التفاصيل كاملة/, "expand-details button label missing");
  assert.match(page, /كل البطاقات في المكتبة|البطاقات في المكتبة/, "library button label missing");
  /* كل زر = نص واضح داخله — لا أيقونة مبهمة وحدها */
  assert.ok(!/<button[^>]*>\s*<\/button>/.test(page), "empty-label button found");
});

/* ──4. ما طلبه أن يُنسى: لا بحث ولا فلاتر ── */
test("offer: no search box, no filters, no dense prose chrome", () => {
  assert.ok(!/<input/i.test(page), "search/input controls are forbidden here");
  assert.ok(!/<select/i.test(page), "filter selects are forbidden here");
  /* يُشطّ التعليقات (واجهة مطوّر لا تُعرض) وسطر الوعد المسموح في التذييل */
  const visible = page
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/تصلك فقط الفرص[^<]*/, "");
  assert.ok(!/فلاتر|بحث/.test(visible),
    "filter/search wording must not appear in visible content");
});

/* ──5. الاتساق: الـworkflow والسكربت يوجّهان للصفحة نفسها ── */
test("notification destination: workflow and target script agree on offer.html", () => {
  assert.match(wf, /base_url="https:\/\/nasr-realestate\.github\.io\/offer\.html"/,
    "workflow must land notifications on the personal page");
  assert.match(wf, /\?c=\$\{card_id\}/, "workflow must pass the validated card id");
  assert.match(nt, /OFFER_BASE = "https:\/\/nasr-realestate\.github\.io\/offer\.html"/,
    "target script must build offer.html links");
  assert.ok(!nt.includes("#card-"), "old desk-hash deep links must be gone from the notify script");
  assert.ok(!nt.includes("my-desk/#"), "desk deep links must be gone from the notify script");
});

/* ──6. خارج sitemap وفهرسة — حارس فشل البناء (قياس PR #380) ── */
test("offer: static tool page stays out of sitemap and search index", () => {
  assert.match(page, /<meta name="robots" content="noindex/,
    "offer.html must declare noindex (static tool page)");
  assert.match(cfg, /path: "offer\.html"\n    values:\n      sitemap: false/,
    "_config.yml must exclude offer.html from sitemap — otherwise it enters " +
    "without canonical and the built-site integrity check fails");
});

/* ──7. عنوان صديقي: إيموجي الفرصة + تصنيف صادق ── */
test("notification title: friendly emoji lead, honest category, no quotes", () => {
  assert.equal(notifyTitle(null), "📌 جديد من المكتب");
  assert.match(notifyTitle({ cat: "طلب" }), /^🎯 طلب/);
  assert.match(notifyTitle({ cat: "عرض" }), /^🏠 عرض/);
  assert.match(notifyTitle({ cat: "عرض", priority: "urgent" }), /^🚨 عاجل/);
  const t = notifyTitle({ cat: 'عرض"Injected' });
  assert.ok(!t.includes('"'), "quotes must not leak into the title");
});
