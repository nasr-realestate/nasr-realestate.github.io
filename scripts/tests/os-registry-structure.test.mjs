// Tests: بنية طبقة نظام التشغيل docs/os/ وتصنيف حالة الوثائق — الوحدة 0 (المرحلة 1 من المخطط).
//
// لماذا هذا الملف: «الوحدة مكتملة» و«الوثيقة سارية» كانتا وصفين لغويين بلا فحص،
// وغياب طبقة الحالة هو ما سمح للفجوات العرضية (مراجع متقاعدة، فقدان التسليم بين
// الجلسات، وثائق بلا تصنيف) أن تعيش بلا مالك. هذا الحارس يجعل غيابها مستحيلًا:
//   • ملفات docs/os/ الأساسية موجودة.
//   • كل ملف Markdown في docs/** يحمل سطر «حالة الوثيقة:» بقيمة من التصنيف الخماسي.
//   • ملفات docs/os/ تحمل إصدارًا وتاريخًا ولا تبدأ بـfront matter.
//
// التشغيل:
//   node --test scripts/tests/os-registry-structure.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..");
const DOCS_DIR = path.join(REPO_ROOT, "docs");
const OS_DIR = path.join(DOCS_DIR, "os");

/** سطر الحالة: يبدأ به (مباشرة أو داخل blockquote) وتتبعه إحدى القيم الخمس حصرًا. */
const STATUS_LINE = /^\s*(>\s*)?حالة الوثيقة:\s*(سارية|مطبقة|معلقة|متقاعدة|مرجعية فقط)/;

const REQUIRED_OS_FILES = [
  "ARENA_OPERATING_SYSTEM_BLUEPRINT.md",
  "UNIT_0_PROJECT.md",
  "UNIT_1_IDENTITY.md",
  "PROGRESS.md",
  "DECISIONS.md",
  "ISSUES.md",
  "SESSION_HANDOFF.md",
  "CAPABILITY_REGISTRY.md",
];

function listMarkdown(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) out.push(...listMarkdown(full));
    else if (name.endsWith(".md")) out.push(full);
  }
  return out;
}

test("طبقة نظام التشغيل docs/os/ موجودة بملفاتها الأساسية", () => {
  assert.ok(fs.existsSync(OS_DIR), "docs/os/ غير موجود — طبقة الحالة أساس الوحدتين 0 و1");
  for (const name of REQUIRED_OS_FILES) {
    assert.ok(fs.existsSync(path.join(OS_DIR, name)), `docs/os/${name} مفقود`);
  }
});

test("كل ملف Markdown في docs/ يحمل سطر حالة صحيحًا من التصنيف الخماسي", () => {
  const missing = listMarkdown(DOCS_DIR)
    .filter((file) => !fs.readFileSync(file, "utf8").split(/\r?\n/).some((line) => STATUS_LINE.test(line)))
    .map((file) => path.relative(REPO_ROOT, file));
  assert.deepEqual(missing, [], `ملفات بلا «حالة الوثيقة:» صحيحة: ${missing.join(" · ")}`);
});

test("لا قيمة حالة خارج التصنيف الخماسي المعتمد", () => {
  const bad = [];
  for (const file of listMarkdown(DOCS_DIR)) {
    const rel = path.relative(REPO_ROOT, file);
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      if (!/^\s*(>\s*)?حالة الوثيقة:/.test(line)) continue;
      if (!STATUS_LINE.test(line)) bad.push(`${rel} → «${line.trim()}»`);
    }
  }
  assert.deepEqual(bad, [], `قيم حالة خارج التصنيف: ${bad.join(" · ")}`);
});

test("ملفات docs/os/ تحمل إصدارًا وتاريخًا ولا تبدأ بـfront matter", () => {
  for (const file of listMarkdown(OS_DIR)) {
    const text = fs.readFileSync(file, "utf8");
    const rel = path.relative(REPO_ROOT, file);
    assert.ok(!text.startsWith("---"), `${rel} يبدأ بـfront matter — هذه أرشيف لا صفحات`);
    assert.match(text, /الإصدار:/, `${rel} بلا سطر «الإصدار:»`);
    assert.match(text, /التاريخ:/, `${rel} بلا سطر «التاريخ:»`);
    assert.ok(
      text.split(/\r?\n/).some((line) => STATUS_LINE.test(line)),
      `${rel} بلا سطر حالة صحيح`,
    );
  }
});

test("أي وحدة مستقبلية (UNIT_2..UNIT_8) إن أُضيفت فلها ترويسة كاملة قبل الدمج", () => {
  for (const name of fs.readdirSync(OS_DIR)) {
    if (!/^UNIT_[2-8]_/.test(name)) continue;
    const text = fs.readFileSync(path.join(OS_DIR, name), "utf8");
    assert.match(text, /الإصدار:/, `docs/os/${name} بلا إصدار`);
    assert.match(text, /التاريخ:/, `docs/os/${name} بلا تاريخ`);
    assert.ok(
      text.split(/\r?\n/).some((line) => STATUS_LINE.test(line)),
      `docs/os/${name} بلا حالة وثيقة`,
    );
  }
});
