// اختبار المُنتِج النقي (مانوس PR3): معرّفات ثابتة، أولوية مشتقة، صفقات
// مرفوضة عند الخلل، مؤشرات، ترتيب «الآن» — ببيانات اصطناعية فقط.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  stableId, priorityOf, sortNow, metricsFor, buildBrief, endOfTomorrowCairo,
} from "../desk-brief-build.mjs";
import { validateBrief } from "../desk-schema.mjs";

const NOW = "2026-12-04T12:00:00.000Z";
const NOW_MS = Date.parse(NOW);
const BASE = { schema: 1, generated_at: NOW, day: "2026-12-04", stats: {}, headline: "اختبار" };
const entry = over => ({ at: "2026-12-04", tone: "info", text: "بطاقة اصطناعية", ...over });

test("stable ids survive line insertion (content hash, not line number)", () => {
  const e = entry({ cat: "عرض" });
  const first = stableId(e);
  const withPrepend = [entry({ text: "سطر أُضيف قبلها" }), e];
  const built = buildBrief({ entries: withPrepend, ...BASE, nowISO: NOW });
  const original = built.cards.find(c => c.text === e.text);
  assert.equal(original.id, first, "id must not shift when another entry is inserted before");
  assert.match(first, /^a-2026-12-04-[0-9a-f]{8}$/, "content-hash id format");
  // id صريح من السجل يُفضَّل
  assert.equal(stableId(entry({ id: "my-fixed-id" })), "my-fixed-id");
  // نسختان متطابقتان تتحمّلان بلا تصادم
  const dup = buildBrief({ entries: [e, { ...e }], ...BASE, nowISO: NOW });
  assert.equal(new Set(dup.cards.map(c => c.id)).size, 2, "identical entries get distinct ids");
});

test("priority: explicit kept, overdue due wins, tone derives the rest", () => {
  assert.equal(priorityOf(entry({ priority: "high" }), NOW_MS), "high");
  assert.equal(priorityOf(entry({ due: "2026-12-04T08:00:00+02:00" }), NOW_MS), "urgent", "overdue → urgent");
  assert.equal(priorityOf(entry({ due: "2026-12-05T08:00:00+02:00" }), NOW_MS), "normal", "future due stays derived from tone");
  assert.equal(priorityOf(entry({ tone: "urgent" }), NOW_MS), "urgent");
  assert.equal(priorityOf(entry({ tone: "warn" }), NOW_MS), "high");
  assert.equal(priorityOf(entry({}), NOW_MS), "normal");
  // قيمة صريحة خاطئة لا تُمرَّر — تُشتق بدل كسر العقد
  assert.equal(priorityOf(entry({ priority: "asap" }), NOW_MS), "normal");
});

test("card emission: valid pass-through, invalid due omitted, expired skipped", () => {
  const brief = buildBrief({
    entries: [
      entry({ text: "صريحة", priority: "urgent", owner: "owner", due: "2026-12-05T10:00:00+02:00", status: "active" }),
      entry({ text: "due خاطئ", due: "الجمعة" }),
      entry({ text: "منتهية", expires: "2026-12-01T00:00:00.000Z" }),
      entry({ text: "مالك خاطئ", owner: "boss" }),
    ],
    ...BASE, nowISO: NOW,
  });
  const [a, b, c] = brief.cards;
  assert.equal(a.priority, "urgent");
  assert.equal(a.owner, "owner");
  assert.equal(a.due, "2026-12-05T10:00:00+02:00");
  assert.equal(a.status, "active");
  assert.ok(!("due" in b), "invalid due must be omitted, not passed through");
  assert.ok(!("owner" in c), "invalid owner must be omitted");
  assert.ok(!brief.cards.some(x => x.text === "منتهية"), "expired card must not appear");
});

test("structured stage entries become deals; invalid deals are rejected loudly", () => {
  const brief = buildBrief({
    entries: [
      entry({ text: "بطاقة عادية" }),
      { id: "deal-1", stage: "viewing", text: "صفقة تجريبية", expectedValue: 3000000,
        createdAt: "2026-12-02", nextAction: { text: "تأكيد الموعد", owner: "office" } },
      { id: "deal-bad", stage: "closed", text: "مغلقة بلا نتيجة" }, // closed يتطلب result
      { id: "deal-stage-bad", stage: "bogus", text: "مرحلة مجهولة" },
    ],
    ...BASE, nowISO: NOW,
  });
  assert.equal(brief.deals.length, 1, "only the valid deal survives");
  assert.equal(brief.deals[0].stage, "viewing");
  assert.ok(!brief.cards.some(c => c.text === "صفقة تجريبية"), "deals never double as cards");
});

test("metrics count only organized data", () => {
  const brief = buildBrief({
    entries: [
      entry({ text: "عرض اليوم1", cat: "عرض" }),
      entry({ text: "عرض اليوم2", cat: "عرض" }),
      entry({ text: "طلب اليوم", cat: "طلب" }),
      entry({ text: "متابعة قريبة", due: "2026-12-06T10:00:00+02:00", owner: "owner" }),
      { id: "d1", stage: "interested", expectedValue: 2000000 },
      { id: "d2", stage: "closed", result: "sold", expectedValue: 999999 },
    ],
    ...BASE, nowISO: NOW,
  });
  const m = brief.metrics;
  assert.equal(m.offers_today, 2);
  assert.equal(m.requests_today, 1);
  assert.equal(m.followups_due_week, 1);
  assert.equal(m.deals_open, 1);
  assert.equal(m.deals_value, 2000000, "closed deals leave the open value");
  assert.equal(m.owner_decisions_today, 0, "due tomorrow is not today's decision");
});

/* قرار المالك2026-12-06: «الاحدث اولا دائما» — تاريخ النشر يسبق كل شيء
   (كان: due أولًا ثم الأولوية — وبقيت الأقدم فوق الأحدث في الصفحة). */
test("now-ordering: newest publish date first (owner), then priority, then due — stable", () => {
  const cards = [
    { id: "x", priority: "normal", at: "2026-12-04", text: "بلا استحقاق" },
    { id: "y", priority: "normal", at: "2026-12-04", due: "2026-12-06T10:00:00+02:00", text: "استحقاق بعيد" },
    { id: "z", priority: "urgent", at: "2026-12-03", text: "عاجلة بلا استحقاق" },
    { id: "w", priority: "high", at: "2026-12-04", due: "2026-12-05T10:00:00+02:00", text: "استحقاق أقرب" },
  ];
  /* at DESC: كلا x,y,w في04/12 (الأقدم z في03/12 يسقط للأسفل مهما عُجِّل)؛
     داخل04/12: w=high أولًا، ثم y (له استحقاق) قبل x (بلا). */
  assert.deepEqual(sortNow(cards).map(c => c.id), ["w", "y", "x", "z"]);
  const tie = [{ id: "a", priority: "normal", at: "2026-12-04", text: "أ" },
               { id: "b", priority: "normal", at: "2026-12-04", text: "ب" }];
  assert.deepEqual(sortNow(tie).map(c => c.id), ["a", "b"], "ties keep insertion order");
});

test("buildBrief output satisfies the schema contract; deterministic for same input", () => {
  const args = { entries: [entry({ cat: "عرض", due: "2026-12-05T09:00:00+02:00" })], ...BASE, nowISO: NOW };
  const one = buildBrief(args);
  const two = buildBrief(args);
  assert.deepEqual(validateBrief(one), []);
  assert.deepEqual(one, two, "same input → identical output (pure builder)");
  assert.ok(Array.isArray(one.metrics) === false && typeof one.metrics === "object");
});

test("end-of-tomorrow lands at Cairo midnight (22:00 UTC of same date)", () => {
  assert.equal(endOfTomorrowCairo("2026-12-04"), "2026-12-05T22:00:00.000Z");
});

test("optional title/facts pass source → card; absent or broken stays absent", () => {
  const full = entry({
    cat: "عرض", title: "عنوان قصير",
    facts: [{ label: "المنطقة", value: "مدينة نصر" }, { label: "السعر", value: "2.7 مليون" }],
  });
  const withExtras = buildBrief({ entries: [full], ...BASE, nowISO: NOW });
  assert.equal(withExtras.cards[0].title, "عنوان قصير", "title must pass through");
  assert.deepEqual(withExtras.cards[0].facts,
    [{ label: "المنطقة", value: "مدينة نصر" }, { label: "السعر", value: "2.7 مليون" }],
    "facts must pass through");
  assert.deepEqual(validateBrief(withExtras), []);
  /* بلا حقول → بلا حقول (البيانات القديمة كما هي) */
  const plain = buildBrief({ entries: [entry({ cat: "عرض" })], ...BASE, nowISO: NOW });
  assert.equal(plain.cards[0].title, undefined, "legacy card must stay title-less");
  assert.equal(plain.cards[0].facts, undefined, "legacy card must stay fact-less");
/* حقائق ناقصة تُفلتر ولا تُمرَّر ناقصة */
  const broken = buildBrief({
    entries: [entry({ facts: [{ label: "ناقصة القيمة" }, { value: "بلا عنوان" }] })],
    ...BASE, nowISO: NOW,
  });
  assert.equal(broken.cards[0].facts, undefined, "incomplete facts must be dropped, not passed");
});

test("public flag: passes through only when strictly true (I20)", () => {
  const pub = buildBrief({ entries: [entry({ public: true })], ...BASE, nowISO: NOW });
  assert.equal(pub.cards[0].public, true, "explicit opt-in must reach the brief card");
  const plain = buildBrief({ entries: [entry({})], ...BASE, nowISO: NOW });
  assert.equal(plain.cards[0].public, undefined, "no opt-in must stay internal (absent)");
  const truthy = buildBrief({ entries: [entry({ public: 1 })], ...BASE, nowISO: NOW });
  assert.equal(truthy.cards[0].public, undefined, "truthy non-boolean must not publish");
  assert.deepEqual(validateBrief(pub), [], "public card must stay schema-valid");
});
