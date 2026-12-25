// مُنتِج brief.json النقي (تقرير مانوس PR3،2026-12-04) — بلا I/O.
// الفصل: desk-digest.mjs يقرأ الملفات ويمرّر الإدخالات المفلترة، وهذا الوحدة
// تبني البطاقات (معرّفات ثابتة + أولوية مشتقة) والصفقات المنظمة والمؤشرات
// وترتيب «الآن» — ثم يمرّ digest الناتج على validateBrief قبل الكتابة.
// الاختبار: scripts/tests/desk-brief-build.test.mjs (بيانات اصطناعية).
import { createHash } from "node:crypto";
import { PRIORITIES, OWNERS, isIso, validateBrief, validateDeal } from "./desk-schema.mjs";

const TONES = new Set(["info", "good", "warn", "urgent"]);
const PRANK = { urgent: 0, high: 1, normal: 2 };
const DAY_MS = 24 * 3600 * 1000;

/** معرّف ثابت: id صريح من السجل إن وُجد، وإلا تجزئة محتوى (لا تتأثر بإدراج أسطر). */
export function stableId(entry) {
  if (typeof entry.id === "string" && entry.id.trim()) return entry.id.trim().slice(0, 80);
  const h = createHash("sha256")
    .update([entry.at, entry.cat || "", entry.text || ""].join("\u0000"))
    .digest("hex").slice(0, 8);
  return `a-${entry.at}-${h}`;
}

/** نهاية يوم القاهرة لليوم `atDate` (00:00 القاهرة =22:00 UTC في اليوم السابق). */
export function endOfTomorrowCairo(atDate) {
  const [y, m, d] = String(atDate).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 22, 0, 0) + DAY_MS).toISOString();
}

/** الأولوية: صريحة صالحة ← وإلا مشتقة (متأخر ⇒ urgent، ثم النبرة). */
export function priorityOf(entry, nowMs) {
  if (PRIORITIES.includes(entry.priority)) return entry.priority;
  if (entry.due && isIso(entry.due) && Date.parse(entry.due) < nowMs) return "urgent";
  if (entry.tone === "urgent") return "urgent";
  if (entry.tone === "warn") return "high";
  return "normal";
}

/* حقول اختيارية للصفحة الشخصية (إعادة تصميم offer2026-12-08): عنوان قصير +
   حقائق منظمة — تمرير فقط مع تنظيف، والبيانات القديمة بلا عنوان تبقى كما هي.
   مُفصولة في دالة مستقلة تجنبًا لتجاوز سقف التعقيد المعرفي (SonarJS). */
function passExtras(entry, card) {
  const title = String(entry.title == null ? "" : entry.title).trim();
  if (title) card.title = title.slice(0, 140);
  if (!Array.isArray(entry.facts)) return;
  const facts = entry.facts
    .filter(f => f && typeof f === "object" &&
      String(f.label == null ? "" : f.label).trim() &&
      String(f.value == null ? "" : f.value).trim())
    .slice(0, 6)
    .map(f => ({
      label: String(f.label).trim().slice(0, 80),
      value: String(f.value).trim().slice(0, 160),
    }));
  if (facts.length) card.facts = facts;
}

function buildCard(entry, nowMs, seen) {
  const tone = TONES.has(entry.tone) ? entry.tone : "info";
  const expires = entry.expires ? String(entry.expires) : endOfTomorrowCairo(entry.at);
  if (Date.parse(expires) <= nowMs) return null; /* منتهية — خارج الحيّ */
  let id = stableId(entry);
  const dup = seen.get(id) || 0;
  seen.set(id, dup + 1);
  if (dup) id = `${id}-${dup + 1}`; /* نسخ متطابقة — لاحق لا أول */
  const card = {
    id, tone, text: String(entry.text).trim(),
    source: "agent", at: entry.at, expires,
    priority: priorityOf(entry, nowMs),
  };
  if (entry.due !== undefined) {
    if (isIso(entry.due)) card.due = String(entry.due);
    else console.warn(`desk-brief-build: due غير ISO تم إهماله (${id})`);
  }
  if (OWNERS.includes(entry.owner)) card.owner = entry.owner;
  if (entry.status === "active" || entry.status === "done") card.status = entry.status;
  if (entry.public === true) card.public = true; /* وسم النشر العام (I23/I20) — غيابه يعني داخلي */
  if (entry.link && /^https?:\/\//.test(String(entry.link))) card.link = String(entry.link);
  const cat = String(entry.cat || "").trim();
  if (cat && cat.toLowerCase() !== "private") card.cat = cat.slice(0, 40);
  passExtras(entry, card);
  return card;
}

/** إدخال يحمل stage = صفقة منظمة؛ قيم غير صالحة تُرفض (تحذير) لا تُقوَّم صامتًا. */
function buildDeal(entry) {
  const deal = { id: stableId(entry), stage: entry.stage };
  if (entry.result !== undefined) deal.result = entry.result;
  const title = entry.title ?? entry.text;
  if (title) deal.title = String(title).slice(0, 300);
  if (entry.expectedValue !== undefined) deal.expectedValue = entry.expectedValue;
  if (entry.createdAt !== undefined) deal.createdAt = entry.createdAt;
  if (entry.lastContact !== undefined) deal.lastContact = entry.lastContact;
  if (entry.nextAction !== undefined) deal.nextAction = entry.nextAction;
  if (entry.history !== undefined) deal.history = entry.history;
  const errs = validateDeal(deal);
  if (errs.length) {
    console.warn(`desk-brief-build: صفقة مرفوضة (${deal.id}) — ${errs.join(" · ")}`);
    return null;
  }
  return deal;
}

/** مؤشرات العمل — من البيانات المنظمة فقط (لا استنتاج من نص حر). */
export function metricsFor(cards, deals, day, nowMs) {
  const open = deals.filter(d => d.stage !== "closed");
  const inWeek = c => c.due && Date.parse(c.due) >= nowMs && Date.parse(c.due) <= nowMs + 7 * DAY_MS;
  return {
    offers_today: cards.filter(c => c.cat === "عرض" && c.at === day).length,
    requests_today: cards.filter(c => c.cat === "طلب" && c.at === day).length,
    followups_due_week: cards.filter(inWeek).length,
    deals_open: open.length,
    deals_value: open.reduce((s, d) => s + (typeof d.expectedValue === "number" ? d.expectedValue : 0), 0),
    owner_decisions_today: cards.filter(c =>
      c.owner === "owner" && c.due && String(c.due).slice(0, 10) === day).length,
  };
}

/** ترتيب «الآن»: الاستحقاق (الأقرب أولًا، بلا استحقاق = أخيرًا) ← الأولوية ← الأحدث. */
export function sortNow(cards) {
  return cards.map((c, i) => ({ c, i }))
    .sort((a, b) => {
      /* الأحدث أولًا دائمًا (قرار المالك2026-12-06: «الاحدث اولا دائما») —
         تاريخ النشر يسبق الاستحقاق والأولوية؛ وداخل اليوم نفسه: الأولوية
         ثم الأقرب استحقاقًا ثم ترتيب الإدراج (الثبات). */
      const at = Date.parse(a.c.at || 0);
      const bt = Date.parse(b.c.at || 0);
      if (at !== bt) return bt - at;
      const ap = PRANK[a.c.priority] ?? 3;
      const bp = PRANK[b.c.priority] ?? 3;
      if (ap !== bp) return ap - bp;
      const ad = a.c.due ? Date.parse(a.c.due) : Infinity;
      const bd = b.c.due ? Date.parse(b.c.due) : Infinity;
      if (ad !== bd) return ad - bd;
      return a.i - b.i;
    })
    .map(o => o.c);
}

/**
 * بناء brief كامل من إدخالات مفلترة (خاص/تالف مُستبعد في digest).
 * حقول إضافية: priority على كل بطاقة · due/owner/status عند صلاحيتها ·
 * deals[] عند وجود إدخالات منظمة · metrics محسوبة · cards مرتّبة بترتيب «الآن».
 */
export function buildBrief({ entries, stats, headline, day, nowISO, propsNew = 0, contactsNew = 0 }) {
  const nowMs = Date.parse(nowISO);
  const cards = [];
  const deals = [];
  const seen = new Map();
  for (const entry of entries) {
    if (entry && entry.stage !== undefined) {
      const deal = buildDeal(entry);
      if (deal) deals.push(deal);
      continue;
    }
    if (!entry || typeof entry.text !== "string" || !entry.at) continue;
    const card = buildCard(entry, nowMs, seen);
    if (card) cards.push(card);
  }
  /* بطاقات المؤشرات تُدرَج أولًا في الترتيب (تعادل ⇒ تسبق بالترتيب الأصلي) */
  if (contactsNew > 0) {
    cards.unshift({
      id: "r-contacts-new", tone: "good", source: "crm", at: day,
      text: `+${contactsNew} عميل جديد اليوم`,
      expires: endOfTomorrowCairo(day), priority: "normal",
    });
  }
  if (propsNew > 0) {
    cards.unshift({
      id: "r-props-new", tone: "info", source: "repo", at: day,
      text: `وصلت ${propsNew} عقار جديد اليوم إلى المستودع`,
      expires: endOfTomorrowCairo(day), priority: "normal",
    });
  }
  const sorted = sortNow(cards);
  const brief = {
    schema: 1,
    generated_at: nowISO,
    day,
    stats,
    headline,
    cards: sorted,
    metrics: metricsFor(sorted, deals, day, nowMs),
  };
  if (deals.length) brief.deals = deals;
  const errs = validateBrief(brief);
  if (errs.length) throw new Error(`brief غير صالح بعد البناء: ${errs.join(" · ")}`);
  return brief;
}
