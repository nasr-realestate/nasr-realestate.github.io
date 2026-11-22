// Tests: سلامة المستودع — لا شجرة فاضية، ولا حذف جماعي صامت
//
// الحادثة التي وُلد منها هذا الملف (2026-11-22): الكوميت 3aadcfe عنوانه «revert»
// لكنه حذف **1842 ملفًا** (الشجرة كلها) ودفن معها .github/workflows/deploy.yml،
// فلم يبقَ أي حاجز CI يقول «توقّف». GitHub Pages بنى الفرع الفارغ ونشره في
// 19:08Z، فصار الموقع المنشور فاضيًا — والصفحة الأولى منه 404.
//
// لماذا اختبار وليس انضباط بشري؟ لأن الحالة التي أنتجت الحادثة تتكرر بنيويًا:
// نسخة عمل فارغة (shallow clone بلا ملفات) + أمر git ينشئ شجرة من الفهرس الفارغ.
// لا مراجعة بشرية تكشف «صفر ملف» أمام رقم commit عادي؛ الاختبار يكشفه فورًا.
//
// الحارس هنا مقصود أن يكون صريحًا وواضح الرسالة، لأن أول من يقرأه هو من كسر
// المستودع في لحظة حرجة.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** أقل عدد ملفات متتبَّعة يُعدّ المستودع بعده «موجودًا». الأساس 1842 (2026-11-22). */
const MIN_TRACKED_FILES = 1500;

/** ملفات لا يقوم الموقع ولا بواباته بدونها. */
const REQUIRED_FILES = [
  '_config.yml',
  'Gemfile',
  'index.html',
  '404.html',
  'robots.txt',
  'manifest.json',
  '_layouts/default.html',
  '_includes/pwa.html',
  '_data/listing_facets.json',
  'package.json',
  'package-lock.json',
  'server.js',
  'sw.js',
  'AGENTS.md',
  'README.md',
  'docs/CRM_DATA_GOVERNANCE.md',
  'scripts/build-ai-artifacts.mjs',
  'scripts/check-built-site.mjs',
  'scripts/lib/ai-docs.mjs',
  '_worker/worker.js',
  '_worker/crm-worker.js',
  '_worker/wrangler.crm.toml',
  '.github/workflows/deploy.yml',
  '.github/workflows/tests.yml',
  '.github/workflows/verify-ai-layer.yml',
];

/** بوابات لا يصح أن تختفي بصمت: اختفاء أي واحدة يفتح بابًا لا نراه. */
const REQUIRED_WORKFLOWS = [
  'deploy.yml',
  'tests.yml',
  'verify-ai-layer.yml',
  'deploy-properties-sync.yml',
  'sonarcloud.yml',
];

/** لا يجوز أن ينزل عدد العقارات المنشورة تحت هذا الحد (العدد الحالي 121). */
const MIN_PROPERTIES = 100;

/** حذف أكثر من هذا العدد في كوميت واحد يحتاج إعلانًا صريحًا (ALLOW_MASS_DELETION=1). */
const MASS_DELETION_LIMIT = 200;

function git(args, options = {}) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', ...options }).trim();
}

function trackedFiles() {
  return git(['ls-files', '-z']).split('\0').filter(Boolean);
}

test('الشجرة المتتبَّعة غير فاضية ولا تحت الحد الأدنى', () => {
  const files = trackedFiles();
  assert.ok(
    files.length >= MIN_TRACKED_FILES,
    `عدد الملفات المتتبَّعة ${files.length} < ${MIN_TRACKED_FILES}. `
      + 'شجرة بهذا الحجم تعني أن كوميتًا حذف المستودع — راجع git show --stat HEAD قبل الدفع.',
  );
});

test('كل ملف جوهري موجود وغير فارغ', () => {
  const missing = [];
  const empty = [];
  for (const rel of REQUIRED_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) {
      missing.push(rel);
      continue;
    }
    if (fs.statSync(abs).isFile() && fs.statSync(abs).size === 0) empty.push(rel);
  }
  assert.deepEqual(missing, [], `ملفات جوهرية مفقودة: ${missing.join(' · ')}`);
  assert.deepEqual(empty, [], `ملفات جوهرية فارغة: ${empty.join(' · ')}`);
});

test('كل بوابة CI مطلوبة موجودة', () => {
  const dir = path.join(ROOT, '.github', 'workflows');
  assert.ok(fs.existsSync(dir), 'مجلد .github/workflows مفقود بالكامل');
  const present = new Set(fs.readdirSync(dir));
  const missing = REQUIRED_WORKFLOWS.filter((wf) => !present.has(wf));
  assert.deepEqual(missing, [], `بوابات مفقودة: ${missing.join(' · ')}`);
});

test('العقارات المنشورة لم تختفِ', () => {
  const dir = path.join(ROOT, '_properties');
  assert.ok(fs.existsSync(dir), '_properties مفقود');
  const count = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).length;
  assert.ok(count >= MIN_PROPERTIES, `عدد ملفات العقارات ${count} < ${MIN_PROPERTIES}`);
});

test('ناتج الجذر لا يخلو من الصفحة الرئيسية والملفات الآلية', () => {
  for (const rel of ['index.html', 'llms.txt', 'ai.txt', 'ai-feed.json', 'search-data.json', 'shortlist.json']) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `${rel} غير موجود في جذر المستودع`);
  }
});

test('لا حذف جماعي صامت في الكوميت الأخير', (t) => {
  let hasParent = true;
  try {
    git(['rev-parse', '--verify', 'HEAD^'], { stdio: 'pipe' });
  } catch {
    hasParent = false;
  }
  if (!hasParent) {
    // استنساخ عميق مطلوب للفحص (actions/checkout fetch-depth: 0). الحارس أعلاه
    // (عدد الملفات + الملفات الجوهرية) يبقى فعّالًا على أي عمق.
    t.skip('لا يوجد أب للكوميت الحالي (استنساخ ضحل) — الفحص يحتاج fetch-depth أكبر');
    return;
  }
  if (process.env.ALLOW_MASS_DELETION === '1') {
    t.skip('ALLOW_MASS_DELETION=1 — حذف جماعي مصرَّح به لهذا التشغيل');
    return;
  }
  const deleted = git(['diff', '--diff-filter=D', '--name-only', 'HEAD^', 'HEAD'])
    .split('\n')
    .filter(Boolean);
  assert.ok(
    deleted.length <= MASS_DELETION_LIMIT,
    `الكوميت الأخير يحذف ${deleted.length} ملفًا (الحد ${MASS_DELETION_LIMIT}). `
      + `أول المحذوفات: ${deleted.slice(0, 5).join(' · ')}. `
      + 'إن كان الحذف مقصودًا فأعد التشغيل بـ ALLOW_MASS_DELETION=1 مع توضيح السبب في وصف الكوميت.',
  );
});
