import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONSTITUTION = 'MASTER_AGENT_CONSTITUTION.md';
const ARCHIVE_1_4 = 'docs/MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md';
const ENTRYPOINT = 'AGENTS.md';
const RUNBOOK = 'docs/PROACTIVE_INTAKE_RUNBOOK.md';

function read(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
}

test('AGENTS.md is present and points to the active constitution, archive, and proactive runbook', () => {
  const agents = read(ENTRYPOINT);
  assert.match(agents, /\]\(\.\/MASTER_AGENT_CONSTITUTION\.md\)/,
    'AGENTS.md must link to the active constitution');
  assert.match(agents, /\]\(\.\/docs\/PROACTIVE_INTAKE_RUNBOOK\.md\)/,
    'AGENTS.md must link to the proactive intake runbook');
  assert.match(agents, /\]\(\.\/docs\/MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE\.md\)/,
    'AGENTS.md must link to the archived 1.4 constitution');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, CONSTITUTION)), 'active constitution target is missing');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, ARCHIVE_1_4)), '1.4 archive target is missing');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, RUNBOOK)), 'proactive runbook target is missing');
});

test('active constitution is version 1.5 (owner-approved D-09) and v1.4 is cleanly archived as retired', () => {
  const constitution = read(CONSTITUTION);
  const archive = read(ARCHIVE_1_4);
  const agents = read(ENTRYPOINT);
  const index = read('docs/README.md');

  assert.ok(constitution.includes('**الإصدار:** 1.5'),
    'the active constitution in repo root must be version 1.5');
  assert.ok(constitution.includes('سارٍ ونافذ'),
    'the active constitution must declare operative status');
  assert.ok(constitution.includes('قرار `D-09`'),
    'the active constitution must record owner approval decision D-09');
  assert.ok(constitution.includes('**نهاية الدستور — الإصدار 1.5 (المعتمد والنافذ).**'),
    'the active constitution must carry the active 1.5 closing line');
  assert.ok(!fs.existsSync(path.join(REPO_ROOT, 'docs/MASTER_AGENT_CONSTITUTION_1_5_CANDIDATE.md')),
    'redundant candidate 1.5 draft must be retired once 1.5 is active in root');
  assert.ok(!fs.existsSync(path.join(REPO_ROOT, 'MASTER_AGENT_CONSTITUTION_1_5_CANDIDATE.md')),
    'no stray candidate 1.5 file may exist in repository root');
  assert.ok(!fs.existsSync(path.join(REPO_ROOT, 'docs/MASTER_AGENT_CONSTITUTION_1_5_CANDIDATE.md')),
    'no duplicate candidate 1.5 file may remain in docs/');

  assert.ok(archive.includes('حالة الوثيقة: متقاعدة'),
    'archived v1.4 must be marked retired per the 5-tier doc status taxonomy');
  assert.ok(archive.includes('**الإصدار:** 1.4'),
    'archived v1.4 must preserve original version 1.4 text');
  assert.ok(archive.length > 400, 'archived v1.4 must retain full historical text');

  assert.ok(agents.includes('الإصدار `1.5` المعتمد من المالك'),
    'AGENTS.md must identify v1.5 as the approved active constitution');
  assert.ok(agents.includes('MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md'),
    'AGENTS.md must point to the retired 1.4 archive');
  assert.ok(index.includes('[`MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md`](MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md)') &&
    index.includes('| متقاعدة |'),
  'docs index must list archived 1.4 as retired');
  assert.ok(!index.includes('MASTER_AGENT_CONSTITUTION_1_5_CANDIDATE.md'),
    'docs index must not list the removed candidate file');
});

test('I21 dependency is included, and tool use remains gated on its target-branch test', () => {
  const constitution = read(CONSTITUTION);
  assert.match(constitution, /I21/,
    'I21 must be documented accurately in the active constitution');
  assert.match(constitution, /scripts\/tests\/intake-triage-constitution\.test\.mjs/,
    'the verification command must be documented');
  assert.match(constitution, /في الفرع الذي تعمل عليه/,
    'the test must be run in the actual target branch');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, '_worker/crm-chat-intel.js')),
    'the intake tool runtime helper must be included');
});

test('constitution records the Pages exclusion without claiming a live deployment and records D-10/D-11', () => {
  const constitution = read(CONSTITUTION);
  const config = read('_config.yml');
  assert.match(config, /^\s*-\s*MASTER_AGENT_CONSTITUTION\.md\s*$/m,
    'the current Jekyll configuration must exclude the constitution');
  assert.match(constitution, /scripts\/tests\/internal-docs-not-published\.test\.mjs/,
    'the publication guard must be documented');
  assert.match(constitution, /ولا يثبت وحده سلامة النشر الحي على Pages/,
    'a local build setting must not be represented as proof of a live deployment');
  assert.ok(constitution.includes('تأجيل تشغيل `deploy.yml` للموقع العام'),
    'active constitution must record D-10 deferral of Pages deploy.yml');
  assert.ok(constitution.includes('إبقاء المستودع عامًا'),
    'active constitution must record D-11 public repo decision');
});

function listYamlEntries(configText, key) {
  const lines = configText.split(/\r?\n/);
  const start = lines.findIndex((line) => new RegExp(`^${key}:[ \\t]*(#.*)?$`).test(line));
  assert.ok(start >= 0, `${key} missing from _config.yml`);
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^[A-Za-z_][\w-]*:/.test(lines[i])) break;
    const m = /^\s*-\s+(.*)$/.exec(lines[i]);
    if (m) out.push(m[1].trim().replace(/^['"]|['"]$/g, ''));
  }
  return out;
}

test('active 1.5 and archived 1.4 internal-docs guard: no front matter, excluded from Pages config/artifact/CI', () => {
  const constitution = read(CONSTITUTION);
  const archive = read(ARCHIVE_1_4);
  const config = read('_config.yml');
  const pkgScript = read('scripts/package-pages-artifact.sh');
  const candWf = read('.github/workflows/candidate-site-build.yml');

  assert.ok(!constitution.startsWith('---'),
    'active constitution must not start with YAML front matter');
  assert.ok(!archive.startsWith('---'),
    'archived 1.4 must not start with YAML front matter');

  const excluded = listYamlEntries(config, 'exclude');
  const included = listYamlEntries(config, 'include');
  for (const entry of ['docs', 'AGENTS.md', 'MASTER_AGENT_CONSTITUTION.md', 'my-desk']) {
    assert.ok(excluded.includes(entry), `_config.yml must exclude ${entry}`);
    assert.ok(pkgScript.includes(entry), `package-pages-artifact.sh must block ${entry}`);
    assert.ok(candWf.includes(entry), `candidate-site-build.yml must block ${entry}`);
  }
  assert.ok(!included.includes('MASTER_AGENT_CONSTITUTION.md') &&
    !included.includes('MASTER_AGENT_CONSTITUTION_1_5_CANDIDATE.md') &&
    !included.includes('docs/MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md'),
  '_config.yml must not force-include constitution files into Pages');

  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'robots.txt')),
    'robots.txt must exist in tree to be referenced accurately');
  assert.ok(constitution.includes('استبعاد `my-desk/` من Pages يؤثر على جلب `offer.html`'),
    'active 1.5 must honestly document the offer.html consequence of excluding my-desk from Pages');
  assert.ok(constitution.includes('وليس حماية وصول'),
    'active 1.5 must clarify that robots.txt is not access protection');
  assert.ok(constitution.includes('لا يعالج ظهورها في مستودع GitHub العام أو في تاريخ Git'),
    'active 1.5 must clarify Pages exclusion does not address public GitHub repo or Git history');
  assert.ok(constitution.includes('app/build.gradle.kts'),
    'active 1.5 must preserve Android APK inspection requirement');
  assert.ok(constitution.includes('ولا يثبت وحده سلامة النشر الحي على Pages'),
    'active 1.5 must state that passing text tests does not prove deployment safety');
});

test('active 1.5 unifies capability maturity labels strictly to the four defined categories', () => {
  const constitution = read(CONSTITUTION);
  const definedCategories = [
    'قائم ومثبت في الشجرة',
    'منفذ جزئيًا',
    'تصميم مستهدف غير منفذ',
    'متوقف على اعتماد أو صلاحية أو تكامل خارجي',
  ];
  for (const cat of definedCategories) {
    assert.ok(constitution.includes(`- **${cat}:**`),
      `defined maturity category is missing from §0.2: ${cat}`);
  }
  assert.ok(constitution.includes('يُحظر استخدام أي فئة نضج قدرات غير معرّفة خارج هذه الفئات الأربع'),
    'active 1.5 must forbid undefined capability maturity categories');

  const sectionStart = constitution.indexOf('### لقطة نضج القدرات للمكونات ذات الصلة');
  const sectionEnd = constitution.indexOf('\n---\n', sectionStart);
  assert.ok(sectionStart >= 0 && sectionEnd > sectionStart,
    'capability maturity snapshot table section is missing');
  const tableLines = constitution.slice(sectionStart, sectionEnd)
    .split(/\r?\n/)
    .filter((line) => /^\|/.test(line));
  assert.ok(tableLines.length >= 4, 'capability maturity snapshot table must contain rows');
  const dataRows = tableLines.slice(2);
  for (const row of dataRows) {
    const cols = row.split('|').slice(1, -1).map((c) => c.trim());
    assert.equal(cols.length, 3, `unexpected column count in row: ${row}`);
    const boldMatch = /^\*\*(.+)\*\*$/.exec(cols[1]);
    assert.ok(boldMatch, `maturity cell must be a single bold defined category: ${cols[1]}`);
    assert.ok(definedCategories.includes(boldMatch[1]),
      `undefined maturity category used in table: ${boldMatch[1]}`);
  }
});

test('active 1.5 enforces D-03 raw-text and unmatched_review policy without claiming live D1/Worker changes', () => {
  const constitution = read(CONSTITUTION);
  assert.ok(constitution.includes('`raw_retained=true`'),
    'D-03 explicit raw_retained=true tag is missing');
  assert.ok(constitution.includes('دون تخزين نص المحادثة كاملًا تلقائيًا'),
    'D-03 unmatched_review structured-without-auto-raw policy is missing');
  assert.ok(constitution.includes('موعد مراجعة بشرية') &&
    constitution.includes('ليست أمر حذف تلقائي أو تخفيض آلي'),
  'D-03 90-day human review (not auto-delete/downgrade) rule is missing');
  assert.ok(constitution.includes('البيانات الموجودة حاليًا في قاعدة D1 تُترك لمسار مراجعة مستقل'),
    'D-03 D1 existing data independent-review rule is missing');
  assert.ok(constitution.includes('لا تُعدّ ترحيلًا أو نشرًا إنتاجيًا'),
    'D-03 distinction between local code alignment and unapplied live D1/Worker deployment is missing');
});

test('active 1.5 preserves v1.4 guarantees (D-01, D-02), §15-1..§15-12 verbatim against archived v1.4, D-05, D-06, and rights clarity', () => {
  const archiveV14 = read(ARCHIVE_1_4);
  const constitution = read(CONSTITUTION);
  const section15Verbatim = 'نشر إعلان محدد وفق الدليل فقط. كل ما عداه (Worker، migration، DNS، أسرار، صلاحيات، حذف) يحتاج موافقة محددة في كل مرة.';
  assert.ok(constitution.includes(section15Verbatim),
    'D-01/1.4 §15-3 exact wording must be preserved verbatim');

  function parseDecisionTable(text, headingPrefix) {
    const lines = text.split(/\r?\n/);
    const start = lines.findIndex((l) => l.startsWith(headingPrefix));
    assert.ok(start >= 0, `heading not found: ${headingPrefix}`);
    const rows = new Map();
    for (let i = start + 1; i < lines.length; i += 1) {
      if (lines[i] === '---' && rows.size > 0) break;
      const m = /^\|\s*(\d+)\s*\|\s*([^|]+)\|\s*([^|]+)\|$/.exec(lines[i]);
      if (m) rows.set(Number(m[1]), { title: m[2].trim(), body: m[3].trim() });
    }
    return rows;
  }
  const v14Decisions = parseDecisionTable(archiveV14, '# 15.');
  const active15Decisions = parseDecisionTable(constitution, '## 15.1 الحفاظ الكامل على ضمانات وقرارات دستور 1.4');
  assert.equal(v14Decisions.size, 12, 'archived v1.4 must have 12 decisions in §15');
  assert.equal(active15Decisions.size, 12, 'active 1.5 must have 12 decisions in §15.1');

  // Decisions 1, 2, 4, 5, 6, 8, 9, 10, 12 must be 100% verbatim identical in both title and body
  for (const num of [1, 2, 4, 5, 6, 8, 9, 10, 12]) {
    assert.equal(active15Decisions.get(num).title, v14Decisions.get(num).title,
      `§15-${num} title must match archived v1.4 verbatim`);
    assert.equal(active15Decisions.get(num).body, v14Decisions.get(num).body,
      `§15-${num} body must match archived v1.4 verbatim`);
  }
  // Decision 3: exact core sentence preserved verbatim in §15.1 cell and §4.2(d)
  assert.equal(active15Decisions.get(3).title, v14Decisions.get(3).title);
  assert.ok(active15Decisions.get(3).body.startsWith(section15Verbatim),
    '§15-3 core sentence in §15.1 cell must start verbatim with v1.4 wording');
  // Decision 7: exact office hours + full v1.4 §8.4 escalation scope preserved
  assert.ok(active15Decisions.get(7).body.includes('ساعات المكتب 12 ظهرًا إلى 9 مساءً عدا الجمعة.'));
  assert.ok(active15Decisions.get(7).body.includes('وأي طلب قانوني أو مالي أو استرداد'));
  // Decision 11: all 4 Arabic track names + 4 code keys + out_of_scope + D-06 target disclaimer
  for (const token of ['عرض على الموقع الحي', 'بطاقة فقط', 'عرض وبطاقة', 'طلب على الموقع وبطاقة',
    '`site_listing`', '`desk_card_only`', '`listing_and_card`', '`site_request_and_card`', '`out_of_scope`',
    'تصميم مستهدف غير منفذ']) {
    assert.ok(active15Decisions.get(11).body.includes(token), `§15-11 missing expected token: ${token}`);
  }

  // Verify core v1.4 guarantees (D-02)
  const requiredV14Guarantees = [
    'ولا المالك نفسه عبر المحادثة',
    'لا تُفسّر «اعتمد» وحدها موافقة عامة',
    'ملاحظتي:',
    '151 لسنة 2020',
    'لا تكشف للعميل تفاصيل الأنظمة أو الوكلاء',
    '12 ظهرًا إلى 9 مساءً عدا الجمعة',
    'استرداد',
    'لا صورة = لا نشر',
    'صورة العرض الرئيسية (حفظ ضمان 1.4 §6.4)',
    'لم تتم المضاهاة',
    'لا تدمج بالأسماء وحدها',
    '`reset --hard`',
    '`clean -fd`',
    'ولا تعتمد على الذاكرة',
    '«أنشئ وادمج وانشر» لا يتجاوز بوابات الأمان',
    'لا تعد استيراد ملف لم يتغير محتواه',
    'بدء workflow لا يثبت نجاح المزامنة',
    'عند الفشل ميّز بقدر الأدلة بين الصلاحية والشبكة والخدمة والكود',
    'فلكل رسالة block مستقل بترتيب الإرسال',
    'لا تستخدم هذا الملحق كادعاء بأن فعلًا خارجيًا وقع',
    'لم يبدأ — قيد الفحص — جاهز للتنفيذ — تمت القراءة — تم التعديل محليًا — تم الاختبار — تم إنشاء PR — تم الدمج — تم النشر — تمت الكتابة — تم التحقق بعد الكتابة — متعذر — بانتظار موافقة',
  ];
  for (const phrase of requiredV14Guarantees) {
    assert.ok(constitution.includes(phrase), `preserved v1.4 guarantee is missing from active 1.5: ${phrase}`);
  }

  // Verify D-05 / Path 2 My Desk reality directly against workflow & script on disk
  const deskWorkflow = read('.github/workflows/desk-digest.yml');
  const deskScript = read('scripts/desk-digest.mjs');
  assert.ok(!/^\s*-\s*cron:/m.test(deskWorkflow),
    'desk-digest.yml must NOT define an active automatic cron schedule (manual workflow_dispatch only)');
  assert.ok(!/^\s*push:/m.test(deskWorkflow),
    'desk-digest.yml must NOT define an active automatic push trigger (manual workflow_dispatch only)');
  assert.match(deskWorkflow, /^\s*workflow_dispatch:/m,
    'desk-digest.yml must keep explicit manual workflow_dispatch');
  assert.ok(deskScript.includes('my-desk/brief.json'),
    'desk-digest.mjs on disk must actually write my-desk/brief.json');
  assert.ok(constitution.includes('workflow_dispatch'),
    'active 1.5 must accurately document that desk-digest.yml is now manual workflow_dispatch only');
  assert.ok(constitution.includes('قرار `D-05` وتفويض المسار (2)'),
    'active 1.5 must accurately document D-05 and its narrow Path 2 scope');

  // Verify D-06 / Intake separation
  for (const track of ['`site_listing`', '`desk_card_only`', '`listing_and_card`', '`site_request_and_card`', '`out_of_scope`']) {
    assert.ok(constitution.includes(track), `implemented intake track missing from active 1.5: ${track}`);
  }
  for (const targetLabel of ['`needs_clarification`', '`follow_up_required`', '`duplicate_update`', '`rejected`']) {
    assert.ok(constitution.includes(targetLabel), `unimplemented target label missing from active 1.5: ${targetLabel}`);
  }
  assert.ok(constitution.includes('تُدرج هذه التصنيفات الأربعة باعتبارها **تصميمًا مستهدفًا غير منفذ**'),
    'D-06 unimplemented target design label is missing for the 4 intake labels');
  assert.ok(constitution.includes('ولا يجوز وصفها بأنها قدرات قائمة'),
    'D-06 ban on describing the 4 target labels as existing capabilities is missing');

  // Verify Project reference and rights clarity
  assert.ok(constitution.includes('ترخيص استخدام احتكاري — جميع الحقوق محفوظة') &&
    constitution.includes('وليس ترخيصًا مفتوح المصدر'),
  'active 1.5 must clarify LICENSE is proprietary and not open-source');
  assert.ok(constitution.includes('سجل توثيقي للمكونات الخارجية وتراخيصها وليس شهادة تسجيل رسمية'),
    'active 1.5 must clarify THIRD_PARTY_NOTICES.md scope without misleading ownership claims');
  assert.ok(constitution.includes('يخص تطبيق Android بـKotlin وCompose فقط'),
    'active 1.5 must clarify README.md describes the Android app rather than the full project entrypoint');
});

test('active 1.5 has zero broken relative links, distinguishes present vs absent tree paths, and has no secrets/phones/UUIDs/PIN', () => {
  const constitution = read(CONSTITUTION);

  // 1) Verify every relative Markdown link across active constitution, AGENTS.md, and docs/README.md
  for (const rel of [CONSTITUTION, ENTRYPOINT, 'docs/README.md']) {
    const text = read(rel);
    const headingAnchors = new Set(
      text.split(/\r?\n/)
        .filter((l) => /^#{1,6}\s+/.test(l))
        .map((l) => l.replace(/^#{1,6}\s+/, '').trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-')),
    );
    const brokenLinks = [];
    for (const m of text.matchAll(/\]\((\.[^)\s]*)\)/g)) {
      const rawTarget = m[1];
      const [filePart, hashPart] = rawTarget.split('#');
      if (hashPart) {
        if (!headingAnchors.has(hashPart.toLowerCase())) brokenLinks.push(`missing-anchor:${rawTarget}`);
        continue;
      }
      if (!filePart || filePart.endsWith('/')) continue;
      const resolved = path.resolve(REPO_ROOT, path.dirname(rel), filePart);
      if (!fs.existsSync(resolved)) brokenLinks.push(rawTarget);
    }
    assert.deepEqual(brokenLinks, [], `broken relative links in ${rel}: ${brokenLinks.join(', ')}`);
  }

  // 2) Paths described as existing in the tree must actually exist; absent paths must actually be absent and labeled absent
  const expectedPresent = [
    '_config.yml',
    '_properties',
    '_requests',
    'docs/CRM_A5_GO_LIVE_RUNBOOK.md',
    'docs/MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md',
    'scripts/crm/intake-triage.mjs',
    '_worker/crm-chat-intel.js',
    '.github/workflows/desk-digest.yml',
    'scripts/desk-digest.mjs',
    'app/build.gradle.kts',
    'LICENSE',
    'THIRD_PARTY_NOTICES.md',
    '_data/rights.json',
    'intellectual-property.html',
  ];
  for (const rel of expectedPresent) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, rel)),
      `expected path cited in active 1.5 does not exist in tree: ${rel}`);
    assert.ok(constitution.includes(rel) || constitution.includes(path.basename(rel)),
      `existing path must be referenced in active 1.5: ${rel}`);
  }
  const expectedAbsent = [
    '_worker/wrangler.crm.toml',
    'AGENT_DISCOVERY.md',
    'scripts/crm/intake-triage.test.mjs',
    '_worker/migrations/0008_crm_phase4_analysis.sql',
    '_worker/analysis/drive-phase4-payload.json',
    '_worker/ingest-queue',
    '_site',
  ];
  for (const rel of expectedAbsent) {
    assert.ok(!fs.existsSync(path.join(REPO_ROOT, rel)),
      `expected absent path unexpectedly exists in this tree: ${rel}`);
    assert.ok(constitution.includes(rel),
      `absent path must be explicitly listed in active 1.5: ${rel}`);
  }
  assert.ok(constitution.includes('_worker/wrangler.crm.toml` (غائب في هذا الفرع'),
    'active 1.5 must accurately report _worker/wrangler.crm.toml as absent in this branch');

  // 2ب) Cross-document consistency & D-03 local code alignment
  const listingRunbook = read('docs/LISTING_PUBLISH_RUNBOOK.md');
  const governanceDoc = read('docs/CRM_DATA_GOVERNANCE.md');
  const agentsDoc = read('AGENTS.md');
  const crmIntelSrc = read('_worker/crm-chat-intel.js');
  assert.ok(!listingRunbook.includes('**الدمج والنشر فوريان**'),
    'LISTING_PUBLISH_RUNBOOK.md must no longer contradict manual deploy.yml with immediate merge-publish claim');
  assert.ok(listingRunbook.includes('workflow_dispatch') && listingRunbook.includes('REVIEWED_AND_APPROVED'),
    'LISTING_PUBLISH_RUNBOOK.md must align with manual deploy.yml and §15-3');
  assert.ok(governanceDoc.includes('موعد مراجعة بشرية') && governanceDoc.includes('unmatched_review'),
    'CRM_DATA_GOVERNANCE.md must align with D-03 (90-day human review + unmatched_review no auto raw)');
  assert.ok(agentsDoc.includes('يدويًا فقط (`workflow_dispatch`)'),
    'AGENTS.md must reflect manual-only desk-digest.yml');
  assert.ok(crmIntelSrc.includes('effectiveRawRetained') && crmIntelSrc.includes('raw_retained:'),
    '_worker/crm-chat-intel.js must enforce D-03 raw-retention exception explicitly');

  // 3) No real UUIDs, Egyptian mobile phones, Bearer tokens, live Drive folder URLs, or real My Desk PIN digits
  for (const target of [constitution, agentsDoc, read('docs/README.md'), read(ARCHIVE_1_4)]) {
    assert.doesNotMatch(target, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
      'constitution/entrypoint docs must not contain real UUIDs');
    assert.doesNotMatch(target, /(?<![0-9a-fA-F])(?:\+?20|0)1\d{9}(?![0-9a-fA-F])/,
      'constitution/entrypoint docs must not contain Egyptian mobile phone numbers');
    assert.doesNotMatch(target, /Bearer\s+[A-Za-z0-9._-]{16,}/,
      'constitution/entrypoint docs must not contain Bearer tokens');
    assert.doesNotMatch(target, /drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]{20,}/,
      'constitution/entrypoint docs must not contain live Google Drive folder URLs');
    const deskSrc = read('my-desk/desk.js');
    const pinHash = (deskSrc.match(/PIN_HASH\s*=\s*"([0-9a-f]{64})"/) || [])[1];
    assert.ok(pinHash, 'PIN_HASH missing from my-desk/desk.js');
    assert.ok(!target.includes(pinHash), 'constitution/entrypoint docs must not contain My Desk PIN digest');
    for (let i = 0; i < 10000; i += 1) {
      const cand = String(i).padStart(4, '0');
      if (createHash('sha256').update(`mydesk:${cand}`).digest('hex') === pinHash) {
        assert.doesNotMatch(target, new RegExp(`(^|[^0-9])${cand}([^0-9]|$)`),
          'constitution/entrypoint docs must not contain the real My Desk PIN digits');
        break;
      }
    }
  }
});
