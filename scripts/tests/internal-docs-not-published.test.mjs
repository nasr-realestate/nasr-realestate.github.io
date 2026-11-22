// Tests: الوثائق الداخلية (CRM + runbooks) في docs/ ولا تُنشر على Pages — وتبقى محفوظة في Git
//
// سبب وجود الاختبار (مقيس، لا مستنتج): ملفات الجذر بلا front matter لا تولّد «صفحة» عند
// Jekyll لأن `optional_front_matter` معطّل هنا، لكنها تظل **ملفات ساكنة تُنسخ حرفيًا** إلى
// `_site`. النتيجة المقاسة في 2026-11-03: `https://nasr-realestate.github.io/CRM_PHASE4_REVIEW_SECURITY.md`
// كان يرجع 200 بكامل نصّه — أي أن تقارير المراجعة الأمنية وخطط الترحيل ودليل التشغيل كانت
// عامة. لا بيانات عملاء فيها، لكنها تصف الحواجز وأسماء قواعد الاختبار ومسارات CI وأرقامه.
//
// 2026-11-22 — لم يعد الاستبعاد سطرًا لكل ملف: نُقلت الوثائق الـ19 (16 `CRM_*.md` و3
// runbooks) إلى `docs/`، واستُبعد المجلد كله بسطر واحد في `_config.yml` (كان 18 سطرًا).
// والحراسة هنا على القاعدة الجديدة:
//   • لا وثيقة داخلية جديدة تعود إلى الجذر (تعود تلقائيًا إلى النشر العام).
//   • `docs` مستبعد فعلًا، فلا يُنشر شيء منه.
//   • لا إحالة في الطبقة المنشورة إلى وثيقة داخلية (لتصير 404).
//   • كل رابط نسبي بين ملفات Markdown يحلّ إلى ملف موجود (كشف النقل الناقص).
//   • الإصلاح استبعادٌ لا حذف: الوثائق ماثلة وبلا front matter.
//
// التشغيل:
//   node --test scripts/tests/internal-docs-not-published.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..");
const CONFIG = fs.readFileSync(path.join(REPO_ROOT, "_config.yml"), "utf8");
const DOCS_DIR = path.join(REPO_ROOT, "docs");

/** اسم وثيقة داخلية: كل `CRM_*.md` وكل `*_RUNBOOK.md`. */
const INTERNAL_DOC = /^(CRM_.*\.md|.*_RUNBOOK\.md)$/;

/** الحد الأدنى لعدد الوثائق الداخلية: 16 CRM + 3 runbooks. */
const MIN_INTERNAL_DOCS = 19;

/** طبقة تُنشر فعلًا — أي إحالة منها إلى وثيقة داخلية تصير رابطًا معطوبًا. */
const PUBLISHED_ENTRIES = [
  "_includes", "_layouts", "api",
  "llms.txt", "ai.txt", "llms-full.txt", "mcp.json",
  "AGENT_DISCOVERY.md", "THIRD_PARTY_NOTICES.md",
];
const INTERNAL_REF = /docs\/(CRM_[A-Za-z0-9_]+|CUSTOMER_SERVICE_RUNBOOK|LISTING_PUBLISH_RUNBOOK|ROSTER_WEEKLY_RUNBOOK)\.md|(CRM_(PHASE|A5)[A-Za-z0-9_]*\.md)/;

/** قائمة الإدخالات تحت مفتاح أعلى المستوى في _config.yml (قارئ مبسّط بلا حزم، كما في publish-config). */
function listEntries(key) {
  const lines = CONFIG.split(/\r?\n/);
  const start = lines.findIndex(line => new RegExp(`^${key}:[ \\t]*(#.*)?$`).test(line));
  assert.ok(start >= 0, `${key} مفقود من _config.yml`);
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^[A-Za-z_][\w-]*:/.test(line)) break;
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item) out.push(item[1].trim().replace(/^['"]|['"]$/g, ""));
  }
  return out;
}

function internalDocs() {
  assert.ok(fs.existsSync(DOCS_DIR), "docs/ مفقود — أُنشئ في 2026-11-22 لضم الوثائق الداخلية");
  return fs.readdirSync(DOCS_DIR)
    .filter(name => INTERNAL_DOC.test(name) && fs.statSync(path.join(DOCS_DIR, name)).isFile())
    .sort();
}

test("لا وثيقة داخلية في جذر المستودع: مكانها docs/ وحدها", () => {
  const stray = fs.readdirSync(REPO_ROOT)
    .filter(name => INTERNAL_DOC.test(name) && fs.statSync(path.join(REPO_ROOT, name)).isFile());
  assert.deepEqual(stray, [], `وثائق داخلية عادت إلى الجذر (ستُنشر علنًا): ${stray.join(" · ")}`);
});

test("docs/ يحتفظ بكل الوثائق الداخلية ولا يختزل القائمة", () => {
  const docs = internalDocs();
  assert.ok(docs.length >= MIN_INTERNAL_DOCS, `متوقع ${MIN_INTERNAL_DOCS} وثيقة على الأقل، والعدد ${docs.length}`);
  assert.ok(docs.includes("CRM_DATA_GOVERNANCE.md"), "وثيقة الحوكمة مفقودة من docs/");
});

test("مجرد استبعاد docs/ يكفي: المستند كله خارج build، وكل سطر .md في exclude موجود فعلًا", () => {
  const excluded = listEntries("exclude");
  assert.ok(excluded.includes("docs"), "`docs` ليست في exclude ⇒ Jekyll سينشر الوثائق الداخلية كلها");
  for (const doc of ["AGENTS.md", "README.md", "MASTER_AGENT_CONSTITUTION.md"]) {
    assert.ok(excluded.includes(doc), `${doc} لم يعد مستبعدًا`);
  }
  // أسطر ميتة: استبعاد ملف غير موجود يوهم بأن هناك حماية قائمة (كان `CSS-UNIFICATION-REPORT.md`).
  const dead = excluded.filter(entry => entry.endsWith(".md") && !fs.existsSync(path.join(REPO_ROOT, entry)));
  assert.deepEqual(dead, [], `إدخالات exclude لملفات غير موجودة: ${dead.join(" · ")}`);
});

test("الاستبعاد لا يترك رابطًا معطوبًا: لا إحالة عامة إلى وثائق داخلية في الطبقة المنشورة", () => {
  const stray = [];
  for (const entry of PUBLISHED_ENTRIES) {
    const full = path.join(REPO_ROOT, entry);
    if (!fs.existsSync(full)) continue;
    const stack = [full];
    while (stack.length) {
      const current = stack.pop();
      const stat = fs.statSync(current);
      if (stat.isDirectory()) {
        for (const child of fs.readdirSync(current)) stack.push(path.join(current, child));
        continue;
      }
      if (!/\.(html|md|txt|json|js|yml)$/.test(current)) continue;
      if (INTERNAL_REF.test(fs.readFileSync(current, "utf8"))) stray.push(path.relative(REPO_ROOT, current));
    }
  }
  assert.deepEqual(stray, [], `إحالات إلى وثائق داخلية ستصبح 404: ${stray.join(" · ")}`);
});

test("كل رابط نسبي بين ملفات Markdown يحلّ إلى ملف موجود (روابط AGENTS.md وdocs/ بعد النقل)", () => {
  const files = [
    ...fs.readdirSync(REPO_ROOT).filter(name => name.endsWith(".md")),
    ...fs.readdirSync(DOCS_DIR).filter(name => name.endsWith(".md")).map(name => `docs/${name}`),
  ];
  const broken = [];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    for (const match of text.matchAll(/\]\((\.[^)\s]*)\)/g)) {
      const target = match[1].split("#")[0];
      if (!target || target.endsWith("/")) continue;
      const resolved = path.resolve(REPO_ROOT, path.dirname(rel), target);
      if (!fs.existsSync(resolved)) broken.push(`${rel} → ${match[1]}`);
    }
  }
  assert.deepEqual(broken, [], `روابط مكسورة بعد النقل: ${broken.join(" · ")}`);
});

test("الإصلاح استبعادٌ لا حذف: الوثائق ماثلة وبلا front matter", () => {
  for (const doc of internalDocs()) {
    const text = fs.readFileSync(path.join(DOCS_DIR, doc), "utf8");
    assert.ok(!text.startsWith("---"), `${doc} يبدأ بـfront matter فيتحوّل إلى «صفحة» بدل ملف ساكن`);
    assert.ok(text.length > 400, `${doc} قصيرة بدرجة تجعلها غير مفيدة كأرشيف`);
  }
});
