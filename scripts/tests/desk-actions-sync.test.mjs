import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseCsv, buildStatuses, ALLOWED } from "../desk-actions-sync.mjs";

const read = p => readFileSync(p, "utf8");

test("parseCsv handles BOM, quotes, embedded commas and escaped quotes", () => {
  const rows = parseCsv('\uFEFFالبطاقة,الإجراء,الاسم\n"نص, فيه فاصلة","تم الرد","""سهم"""\n');
  assert.deepEqual(rows[0], ["البطاقة", "الإجراء", "الاسم"]);
  assert.deepEqual(rows[1], ["نص, فيه فاصلة", "تم الرد", '"سهم"']);
});

test("buildStatuses: whitelist enforced, last row wins, name optional", () => {
  const rows = [
    ["البطاقة", "الإجراء", "الاسم"],
    ["بطاقة أ", "تم الرد", "أحمد"],
    ["بطاقة أ", "قيمةخاطئة", "x"],   // ليس من القائمة — متجاهَل (حاجز تلاعب)
    ["بطاقة أ", "ملغي", ""],          // الأحدث يفوز؛ الاسم اختياري
    ["", "تم الرد", "مفقودة"],         // بلا بطاقة — متجاهَل
    ["بطاقة ب", "جاهز للإرسال", "سارة"],
  ];
  const st = buildStatuses(rows);
  assert.equal(st.length, 2);
  assert.deepEqual(st[0], { card: "بطاقة أ", action: "ملغي", name: "" });
  assert.deepEqual(st[1], { card: "بطاقة ب", action: "جاهز للإرسال", name: "سارة" });
});

test("buildStatuses: unknown layout or empty input yields nothing", () => {
  assert.deepEqual(buildStatuses([["a", "b"], ["x", "y"]]), []);
  assert.deepEqual(buildStatuses([]), []);
});

test("CLI writes deterministic actions.json — no timestamp churn", () => {
  const dir = mkdtempSync(join(tmpdir(), "desk-act-"));
  try {
    const csv = join(dir, "in.csv"), out = join(dir, "out.json");
    writeFileSync(csv, "البطاقة,الإجراء,الاسم\nبطاقة,تم الرد,أحمد\n");
    execFileSync(process.execPath, ["scripts/desk-actions-sync.mjs", csv, out]);
    const a = JSON.parse(read(out));
    execFileSync(process.execPath, ["scripts/desk-actions-sync.mjs", csv, out]);
    const b = JSON.parse(read(out));
    assert.deepEqual(a, b, "same input must produce identical bytes");
    assert.deepEqual(a.allowed, ALLOWED);
    assert.equal(a.statuses.length, 1);
    assert.ok(!("updated_at" in a), "no timestamp — otherwise every run would commit");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("workflow: */5 cron, public CSV, commit-on-change, no skip-ci, no secrets", () => {
  const wf = read(".github/workflows/desk-actions-sync.yml");
  assert.match(wf, /cron: "\*\/5 \* \* \* \*"/, "must run every 5 minutes");
  assert.match(wf, /workflow_dispatch/, "manual run must exist for first-time verification");
  assert.match(wf, /export\?format=csv&gid=1628113016/, "public CSV of the actions sheet");
  assert.match(wf, /node scripts\/desk-actions-sync\.mjs/, "normalize step missing");
  assert.match(wf, /git add my-desk\/actions\.json/, "commit must touch actions.json only");
  assert.ok(!/\[skip ci\]/.test(wf), "no skip-ci — deploy must run on status change");
  assert.ok(!/secrets\./.test(wf), "no secrets — the sheet is public-read by design");
});

test("repo: initial actions.json matches the pipeline contract", () => {
  const j = JSON.parse(read("my-desk/actions.json"));
  assert.deepEqual(j.allowed, ALLOWED);
  assert.ok(Array.isArray(j.statuses));
  assert.ok(!("updated_at" in j), "committed file must stay diff-stable");
});
