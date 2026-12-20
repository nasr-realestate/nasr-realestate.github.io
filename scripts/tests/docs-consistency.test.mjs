// Tests: اتساق المراجع الملزمة مع مصادر التكوين الموجودة + تأريخ أعداد الاختبارات (2026-11-22).
// 2026-11-30: origin/master لا يحمل تكوين Worker حاليًا؛ تخطّي مطابقة قاعدة البيانات عند غيابه
// بدل إعادة إحياء تكوين قديم أو الادعاء بوجود قاعدة/Worker حي.
//
// لماذا هذا الملف (فجوتا E-7 وE-8 من جرد 2026-11-22):
//   التكوين `_worker/wrangler.crm.toml` هو مصدر حقيقة اسم قاعدة الاختبار، لكن `test-db-constants`
//   يحرس الـworkflows والسكربتات فقط — الوثائق بقيت خارج أي حارس، فبقي فيها اسم القاعدة
//   المتقاعدة `nasr-crm-test-db` بعد التحويل إلى `-v2`، ومنها أمر كتابة صريح في A5_RUNBOOK
//   كان سيكتب في قاعدة مهجورة لو نُفّذ حرفيًا. وكذلك أعداد الاختبارات تُكتب بلا تاريخ قياس
//   فتتعفن (قيس: 834 و1256 و1132 في ثلاث وثائق مقابل 1287 حينها).
//
// ما يفرضه هذا الحارس:
//   1) أي مرجع ملزم (ملفات الجذر، `_worker/*.md` بمستواها الأول، وملفات `docs/` المسندة
//      «سارية» أو «مطبقة») لا يذكر القاعدة المتقاعدة إلا موسومة «متقاعدة/retired» في سطرها نفسه.
//      الملفات «مرجعية فقط/متقاعدة/معلقة» تُستثنى بالكامل: هي سجلات تاريخية مؤرخة بحكم تصنيفها.
//   2) أي سطر في النطاق يذكر عدد اختبارات (3 خانات فأكثر، أو كسرًا مثل 775/775) يجب أن يحمل
//      تاريخ قياسه YYYY-MM-DD — العدد لقطة مؤرخة لا حقيقة دائمة، والحقيقة الحية هي `npm test` نفسه.
//   3) وثيقة الحوكمة تحمل اسم القاعدة الحية ومعرّفها كما في التكوين بالحرف.
//   4) نطاق الحارس غير فارغ فعليًا: حارس يمسح لا شيء = لا حارس.
//
// التشغيل:
//   node --test scripts/tests/docs-consistency.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

/** اسم القاعدة المتقاعدة كما يُكتب خطأً؛ الاستثناءات نفسها التي في `test-db-constants`. */
const RETIRED_DB = /nasr-crm-test-db(?!-v2|-backup-|-not-verified)/;
/** وسم التقاعد المقبول في سطر الذكر (عربي أو إنجليزي — ملفات _worker إنجليزية). */
const RETIRED_MARK = /متقاعد|retired/i;
/** تصنيف الحالة الذي يجعل ملف docs/ مرجعًا ملزمًا. */
const BINDING_STATUS = /^\s*(>\s*)?حالة الوثيقة:\s*(سارية|مطبقة)/;
const ANY_STATUS = /^\s*(>\s*)?حالة الوثيقة:/;
/** تاريخ قياس بصيغة ISO مختصرة. */
const MEASUREMENT_DATE = /20\d{2}-\d{2}-\d{2}/;
/** ذكر عدد اختبارات: 3 خانات فأكثر ملاصقة لـ«اختبار/ناجح/tests»، أو كسر X/Y من 3 خانات
 *  في سياق اختباري صريح. الكسور بلا سياق (أكواد HTTP مثل 404/410، سنوات قانون 151/2020،
 *  أعداد فروع مثل 228/222) وأرقام الهجرات ذات الأصفار البادئة (0012/0013) مستثناة عمدًا. */
const KEYWORD_COUNT = /[1-9]\d{2,3}\s*(اختبار|ناجح|tests\b)/i;
const FRACTION_COUNT = /[1-9]\d{2,3}\s*\/\s*[1-9]\d{2,3}/;
const FRACTION_CONTEXT = /pass|ناجح|اختبار|test/i;
const citesTestCount = (line) =>
  KEYWORD_COUNT.test(line) || (FRACTION_COUNT.test(line) && FRACTION_CONTEXT.test(line));

function walkMarkdown(dir, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(p, found);
    else if (entry.name.endsWith('.md')) found.push(p);
  }
  return found;
}

/** ملفات النطاق الملزم: الجذر كله، و_worker/*.md بمستواها الأول، وdocs/ الملزم فقط بتصنيفه. */
function bindingFiles() {
  const candidates = [];
  for (const name of readdirSync(ROOT)) {
    if (name.endsWith('.md')) candidates.push(path.join(ROOT, name));
  }
  for (const name of readdirSync(path.join(ROOT, '_worker'))) {
    if (name.endsWith('.md')) candidates.push(path.join(ROOT, '_worker', name));
  }
  for (const p of walkMarkdown(path.join(ROOT, 'docs'))) candidates.push(p);

  return candidates
    .map((abs) => {
      const rel = path.relative(ROOT, abs).split(path.sep).join('/');
      const text = readFileSync(abs, 'utf8');
      let binding = true;
      if (rel.startsWith('docs/')) {
        const statusLine = text.split('\n').slice(0, 12).find((l) => ANY_STATUS.test(l));
        binding = statusLine !== undefined && BINDING_STATUS.test(statusLine);
      }
      return { rel, text, binding };
    })
    .filter((f) => f.binding);
}

test('لا مرجع ملزم يذكر القاعدة المتقاعدة nasr-crm-test-db بلا وسم في سطره (E-7)', () => {
  const offenders = [];
  for (const f of bindingFiles()) {
    f.text.split('\n').forEach((line, i) => {
      if (RETIRED_DB.test(line) && !RETIRED_MARK.test(line)) offenders.push(`${f.rel}:${i + 1}`);
    });
  }
  assert.deepEqual(
    offenders,
    [],
    'سطور تذكر القاعدة المتقاعدة بلا وسم «متقاعدة/retired» — حدّثها إلى nasr-crm-test-db-v2 '
      + '(المصدر: _worker/wrangler.crm.toml) أو وسِمها متقاعدة في سطرها: '
      + offenders.join(' · '),
  );
});

test('كل عدد اختبارات في مرجع ملزم يحمل تاريخ قياسه (E-8)', () => {
  const offenders = [];
  for (const f of bindingFiles()) {
    f.text.split('\n').forEach((line, i) => {
      if (citesTestCount(line) && !MEASUREMENT_DATE.test(line)) offenders.push(`${f.rel}:${i + 1}`);
    });
  }
  assert.deepEqual(
    offenders,
    [],
    'سطور تذكر أعداد اختبارات بلا تاريخ قياس YYYY-MM-DD — العدد لقطة مؤرخة لا حقيقة دائمة '
      + '(الحقيقة الحية هي تشغيل npm test نفسه): '
      + offenders.join(' · '),
  );
});

test('وثيقة الحوكمة تطابق تكوين Worker إن وُجد؛ غيابه لا يثبت نشرًا حيًا (E-7)', (t) => {
  const configPath = path.join(ROOT, '_worker', 'wrangler.crm.toml');
  if (!existsSync(configPath)) {
    t.skip('لا يوجد تكوين Worker في هذه الشجرة؛ لا يمكن استنتاج اسم قاعدة حية أو معرّفها.');
    return;
  }
  const config = read('_worker/wrangler.crm.toml');
  const name = /database_name\s*=\s*"([^"]+)"/.exec(config)?.[1];
  const uuid = /database_id\s*=\s*"([^"]+)"/.exec(config)?.[1];
  assert.ok(name, 'التكوين لا يسمّي قاعدته');
  assert.ok(uuid, 'التكوين لا يعطّل معرّف قاعدته');

  const gov = read('docs/CRM_DATA_GOVERNANCE.md');
  assert.ok(gov.includes(name), `وثيقة الحوكمة لا تذكر الاسم الحي ${name}`);
  assert.ok(gov.includes(uuid), `وثيقة الحوكمة لا تذكر المعرّف الحي ${uuid}`);
});

test('نطاق الحارس غير فارغ فعليًا (حارس يمسح لا شيء = لا حارس)', () => {
  const n = bindingFiles().length;
  assert.ok(
    n >= 20,
    `نطاق الحارس ${n} ملفًا فقط — يُفترض ≥ 20 (جذر المستودع + _worker/*.md + docs/ الملزمة)؛ `
      + 'خلل في بناء النطاق يجعل الحارس صامتًا بلا حماية',
  );
});
