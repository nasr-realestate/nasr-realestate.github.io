// حارس المصدر العام المستقل لصفحة offer.html (قرار I23 وتعديل D-10، 2026-12-25):
// قائمة بيضاء مغلقة من الحقول السبعة، اختيار صريح public:true فقط، انتهاء إلزامي،
// رفض خصوصية fail-closed، وتزامن المخرج الملتزم — وmy-desk/ لا يُنشر أبدًا.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildPublicCards, readAgentLog, serializePublicCards } from "../build-offer-cards.mjs";

const NOW = Date.parse("2026-12-25T00:00:00Z");
const FUTURE = "2027-01-01T00:00:00Z";

test("public source: opt-in only + closed whitelist drops every internal field", () => {
  const cards = buildPublicCards([
    {
      id: "synthetic-card", public: true, cat: "عرض", title: "عنوان اصطناعي", text: "نص اصطناعي",
      tone: "urgent", source: "internal-only", priority: "high", at: "2026-12-24",
      due: "2026-12-26", owner: "owner", status: "active",
      facts: [{ label: "المساحة", value: "100م" }],
      link: "https://example.com/listing", expires: FUTURE,
    },
    { id: "not-opted", cat: "عرض", title: "x", text: "y", expires: FUTURE },
    { id: "opted-out", public: false, cat: "طلب", title: "x", text: "y", expires: FUTURE },
  ], NOW);
  assert.equal(cards.length, 1);
  assert.deepEqual(Object.keys(cards[0]), ["id", "cat", "title", "text", "facts", "link", "expires"]);
  const serialized = serializePublicCards(cards);
  for (const leaked of ["internal-only", "urgent", "priority", "owner", '"tone"', '"due"']) {
    assert.ok(!serialized.includes(leaked), `internal data leaked: ${leaked}`);
  }
});

test("public source: expiry is required, expired cards are not generated", () => {
  assert.deepEqual(buildPublicCards([
    { id: "expired-one", public: true, text: "y", expires: "2026-01-01T00:00:00Z" },
  ], NOW), []);
  assert.throws(() => buildPublicCards([{ id: "no-expiry", public: true, text: "y" }], NOW), /expires/);
  assert.throws(() => buildPublicCards([{ id: "bad-expiry", public: true, text: "y", expires: "قريبًا" }], NOW), /expires/);
});

test("public source: facts capped at 3, non-https link dropped, unknown cat normalized", () => {
  const [card] = buildPublicCards([{
    id: "facts-card", public: true, cat: "تصنيف-غريب", text: "نص",
    facts: [
      { label: "أ", value: "1" }, { label: "", value: "2" },
      { label: "ب", value: "2" }, { label: "ج", value: "3" }, { label: "د", value: "4" },
    ],
    link: "/relative/path", expires: FUTURE,
  }], NOW);
  assert.equal(card.cat, "فرصة");
  assert.equal(card.facts.length, 3);
  assert.equal(card.link, "");
});

test("public source: invalid id / duplicate / empty text / bad facts are refused", () => {
  assert.throws(() => buildPublicCards([{ id: "Bad_ID", public: true, text: "y", expires: FUTURE }], NOW), /invalid id/);
  assert.throws(() => buildPublicCards([
    { id: "dup", public: true, text: "y", expires: FUTURE },
    { id: "dup", public: true, text: "z", expires: FUTURE },
  ], NOW), /duplicate/);
  assert.throws(() => buildPublicCards([{ id: "empty-text", public: true, text: "  ", expires: FUTURE }], NOW), /text is required/);
  assert.throws(() => buildPublicCards([{ id: "bad-facts", public: true, text: "y", facts: "لا", expires: FUTURE }], NOW), /facts must be an array/);
});

test("public source: phone / email / long-digit patterns refuse generation (fail-closed)", () => {
  for (const text of ["كلمني 01012345678", "راسلني على a@b.com", "مرجع 12345678901"]) {
    assert.throws(
      () => buildPublicCards([{ id: "privacy-card", public: true, text, expires: FUTURE }], NOW),
      /privacy pattern refused/,
    );
  }
});

test("public source: committed output is in sync with agent-log", () => {
  const expected = serializePublicCards(buildPublicCards(readAgentLog("my-desk/agent-log.jsonl")));
  const actual = readFileSync("assets/data/offer-cards.json", "utf8");
  assert.equal(actual, expected, "regenerate: node scripts/build-offer-cards.mjs");
  assert.deepEqual(Object.keys(JSON.parse(actual)), ["cards"]);
});

test("offer page: loads only the independent public source, never my-desk", () => {
  const page = readFileSync("offer.html", "utf8");
  assert.match(page, /assets\/data\/offer-cards\.json/);
  assert.doesNotMatch(page, /my-desk\//);
  assert.doesNotMatch(page, /brief\.json/);
});

test("workflows: deploy and candidate both gate on the public source check", () => {
  for (const wf of [".github/workflows/deploy.yml", ".github/workflows/candidate-site-build.yml"]) {
    assert.match(readFileSync(wf, "utf8"), /node scripts\/build-offer-cards\.mjs --check/, wf);
  }
});
