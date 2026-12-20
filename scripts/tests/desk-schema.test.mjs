// عقد brief.json (مانوس PR2): المستند القديم مقبول، الجديد مقبول،
// والقيم الخاطئة تُرفض — قبل أن يلمسها desk-digest.mjs (PR3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateBrief, validateCard, validateDeal } from "../desk-schema.mjs";

const fixture = name => JSON.parse(readFileSync(`scripts/tests/fixtures/${name}`, "utf8"));

test("old-shape fixture (schema 1 as today) passes untouched", () => {
  assert.deepEqual(validateBrief(fixture("desk-brief-old.json")), []);
});

test("new-shape fixture with every optional field passes", () => {
  assert.deepEqual(validateBrief(fixture("desk-brief-new.json")), []);
});

test("production brief.json on disk satisfies the contract", () => {
  const prod = JSON.parse(readFileSync("my-desk/brief.json", "utf8"));
  assert.deepEqual(validateBrief(prod), []);
});

test("broken values are rejected with actionable paths", () => {
  const good = fixture("desk-brief-new.json");
  const mutate = fn => { const d = structuredClone(good); fn(d); return validateBrief(d); };

  assert.ok(mutate(d => { d.schema = 2; }).some(e => e.includes("schema")),
    "schema bump must be rejected while the old reader exists");
  assert.ok(mutate(d => { d.cards[0].tone = "sparkling"; }).some(e => e.includes("cards[0]") && e.includes("tone")),
    "bad tone must be rejected");
  assert.ok(mutate(d => { d.cards[0].priority = "asap"; }).some(e => e.includes("priority")),
    "bad priority must be rejected");
  assert.ok(mutate(d => { d.cards[0].status = "archived"; }).some(e => e.includes("status")),
    "bad status must be rejected");
  assert.ok(mutate(d => { d.cards[0].due = "يوم الجمعة"; }).some(e => e.includes("due")),
    "non-ISO due must be rejected");
  assert.ok(mutate(d => { d.cards[0].link = "http://insecure.example"; }).some(e => e.includes("link")),
    "non-https link must be rejected");
  assert.ok(mutate(d => { delete d.cards[1].text; }).some(e => e.includes("cards[1]") && e.includes("text")),
    "missing text must be rejected");
  assert.ok(mutate(d => { d.deals[1].result = undefined; }).some(e => e.includes("result")),
    "closed deal without result must be rejected");
  assert.ok(mutate(d => { d.deals[0].stage = "bogus"; }).some(e => e.includes("stage")),
    "unknown stage must be rejected");
  assert.ok(mutate(d => { d.metrics.offers_today = "اثنان"; }).some(e => e.includes("metrics")),
    "non-numeric metric must be rejected");
});

test("validators are pure (no filesystem or network side effects)", () => {
  const src = readFileSync("scripts/desk-schema.mjs", "utf8");
  assert.ok(!/writeFileSync|mkdir|fetch\s*\(|https?\.request/.test(src),
    "desk-schema.mjs must stay a pure validator");
  // تغطية مباشرة للدوال الفردية أيضًا
  assert.ok(validateCard({}).length > 0, "empty card must fail");
  assert.ok(validateDeal({ id: "x", stage: "closed" }).length > 0, "closed without result must fail");
  assert.deepEqual(validateCard({ id: "c1", tone: "info", text: "مثال" }), [], "minimal valid card");
});

test("optional title and facts: well-formed accepted, broken rejected", () => {
  const base = { id: "t-1", text: "نص البطاقة", title: "عنوان قصير",
    facts: [{ label: "السعر", value: "2.7 مليون" }] };
  assert.deepEqual(validateCard(base), [], "optional fields must not break the contract");
  assert.ok(validateCard({ ...base, title: 7 }).some(e => e.includes("title")),
    "non-string title must be rejected");
  assert.ok(validateCard({ ...base, title: "ط".repeat(141) }).some(e => e.includes("title")),
    "over-long title must be rejected");
  assert.ok(validateCard({ ...base, facts: "ليست مصفوفة" }).some(e => e.includes("facts")),
    "facts must be an array");
  assert.ok(validateCard({ ...base, facts: [{ label: "x" }] }).some(e => e.includes("value")),
    "fact without value must be rejected");
  /* والبيانات القديمة بلا title/facts تبقى صالحة كما هي */
  assert.deepEqual(validateCard({ id: "old", text: "قديم" }), [], "legacy card stays valid");
});
