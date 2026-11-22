// Tests: بنية ملفات الحالة — التسليم الجلسي والقرارات والتقدم والمشكلات (الوحدة 1، المرحلة 1).
//
// لماذا هذا الملف: غياب التسليم بين الجلسات (فجوة I3) هو ما جعل كل جلسة تعيد اكتشاف
// المشروع وتضيع الفجوات العرضية. هذا الحارس يمنع عودة المشكلة: أي مدخل تسليم ناقص
// الحقول، أو سجل قرارات بلا نموذج التغطية (الفعل+المورد+البيئة)، يُسقط البناء قبل
// أن يضلل وكيلًا لاحقًا.
//
// التشغيل:
//   node --test scripts/tests/handoff-structure.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

/** الحقول الإلزامية في كل مدخل تسجيل جلسة (قالب ملحق ج من المخطط). */
const HANDOFF_REQUIRED_FIELDS = [
  "الحالة عند البدء",
  "ما أُنجز",
  "ما بقي",
  "قرارات مفتوحة",
  "الخطوة التالية الدقيقة",
  "أدلة",
];

function handoffEntries() {
  return read("docs/os/SESSION_HANDOFF.md").split(/^## جلسة /m).slice(1);
}

test("ملف التسليم الجلسي موجود وبه مدخل جلسة واحد على الأقل", () => {
  const entries = handoffEntries();
  assert.ok(entries.length >= 1, "docs/os/SESSION_HANDOFF.md بلا مداخل — آخر مدخل هو نقطة الاستئناف");
});

test("كل مدخل تسليم يكتمل بالحقول الإلزامية الستة", () => {
  const entries = handoffEntries();
  assert.ok(entries.length >= 1, "لا مداخل");
  entries.forEach((entry, i) => {
    for (const field of HANDOFF_REQUIRED_FIELDS) {
      assert.ok(entry.includes(field), `مدخل الجلسة #${i + 1} ينقصه حقل «${field}»`);
    }
  });
});

test("سجل القرارات يحوي جدولي القرارات والموافقات ونموذج التغطية والقرارين المؤسسين", () => {
  const text = read("docs/os/DECISIONS.md");
  assert.match(text, /قرارات مشروع نظام التشغيل/, "قسم قرارات المشروع مفقود");
  assert.match(text, /سجل الموافقات التشغيلية/, "قسم سجل الموافقات مفقود");
  assert.match(text, /الفعل المعتمد/, "عمود «الفعل المعتمد» مفقود — جوهر نموذج التغطية (الفعل+المورد+البيئة)");
  assert.match(text, /append-only/, "قاعدة append-only مفقودة");
  assert.ok(text.includes("D4"), "القرار المؤسس D4 (اعتماد المخطط) مفقود");
  assert.ok(text.includes("D5"), "القرار المؤسس D5 (مصير PR #263) مفقود");
});

test("PROGRESS يعرض مراحل المخطط الست ونقطة الاستئناف", () => {
  const text = read("docs/os/PROGRESS.md");
  assert.match(text, /نقطة الاستئناف/, "قسم نقطة الاستئناف مفقود — أول ما يقرأه الوكيل التالي");
  for (const label of ["المرحلة 1", "المرحلة 2", "المرحلة 3", "المرحلة 4", "المرحلة 5", "المرحلة 6"]) {
    assert.ok(text.includes(label), `PROGRESS ينقصه ${label}`);
  }
});

test("ISSUES يسجل الفجوات الاثنتي عشرة الأساسية بمالك ومرحلة", () => {
  const text = read("docs/os/ISSUES.md");
  assert.match(text, /الوحدة المالكة/, "عمود الوحدة المالكة مفقود — لا فجوة بلا مالك");
  assert.match(text, /المرحلة/, "عمود المرحلة مفقود");
  for (let i = 1; i <= 12; i += 1) {
    assert.ok(text.includes(`I${i}`), `ISSUES ينقصه البند I${i}`);
  }
});
