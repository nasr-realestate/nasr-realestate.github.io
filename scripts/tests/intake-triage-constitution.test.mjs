// حرس دستور التشغيل النافذ (الإصدار 1.5 المعتمد بقرار D-09، مع حفظ ضمانات 1.4 وأرشفة 1.4 متقاعدة) + محرّك التأهيل الخماسي ومضاهاة آخر دفتر هاتف (.vcf / .vcf.gz).
// يختبر:
//   1) توثيق المسارات الخمسة المنفذة وفصل الأربعة المستهدفة غير المنفذة (D-06) واستخلاص ومضاهاة العملاء في MASTER_AGENT_CONSTITUTION.md و AGENTS.md،
//   2) عمل المسارات الأربعة + خارج النطاق فعليًا في scripts/crm/intake-triage.mjs،
//   3) استخلاص العملاء ومضاهاتهم بآخر دفتر هاتف (.vcf و .vcf.gz) مع احترام عدم الدمج بالاسم وحده وحجب الهواتف،
//   4) تطبيق قاعدة D-03 محليًا في _worker/crm-chat-intel.js دون مساس ببيانات D1 الحية.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

import { validateCard } from '../desk-schema.mjs';
import { parseVcfContacts } from '../crm/build-whatsapp-import.mjs';
import { upsertConversationAndAnalyze } from '../../_worker/crm-chat-intel.js';
import {
  ELIGIBILITY_TRACKS,
  pickLatestVcf,
  readVcfFile,
  extractContactsFromRaw,
  matchAgainstLatestPhonebook,
  qualifyIntake,
  triageRawMessage,
} from '../crm/intake-triage.mjs';

const REPO_ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const readRepo = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

test('دستور التشغيل النافذ (1.5) و AGENTS.md ينصّان صراحةً على المسارات المنفذة واستخلاص ومضاهاة آخر دفتر هاتف', () => {
  const constitution = readRepo('MASTER_AGENT_CONSTITUTION.md');
  const agents = readRepo('AGENTS.md');

  assert.match(constitution, /\*\*الإصدار:\*\*\s*1\.5/, 'يجب أن يكون الدستور النافذ بالإصدار 1.5');
  assert.match(constitution, /سارٍ ونافذ/, 'يجب أن يعلن الدستور 1.5 سريانه ونفاذه');
  assert.match(constitution, /التصنيفات الخمسة المنفذة فعليًا حاليًا/, 'قسم المسارات الخمسة المنفذة مفقود من §9');
  assert.match(constitution, /`site_listing`/, 'مسار عرض الموقع مفقود');
  assert.match(constitution, /`desk_card_only`/, 'مسار البطاقة فقط مفقود');
  assert.match(constitution, /`listing_and_card`/, 'مسار العرض والبطاقة مفقود');
  assert.match(constitution, /`site_request_and_card`/, 'مسار الطلب والبطاقة مفقود');
  assert.match(constitution, /`out_of_scope`/, 'مسار خارج النطاق مفقود');
  assert.match(constitution, /6\.2\.1 استخلاص العملاء ومضاهاتهم بآخر دفتر هاتف/,
    'قاعدة استخلاص العملاء ومضاهاة آخر دفتر هاتف مفقودة من §6.2.1');
  assert.match(constitution, /\|\s*11\s*\|\s*تأهيل الرسائل الخام ومضاهاة دفتر الهاتف/,
    'القرار الدائم #11 مفقود من جدول §15.1');
  assert.match(constitution, /scripts\/crm\/intake-triage\.mjs/,
    'الدستور يجب أن يحيل إلى أداة التأهيل والمضاهاة الموحدة');

  assert.match(agents, /scripts\/crm\/intake-triage\.mjs/, 'AGENTS.md يجب أن يحيل إلى intake-triage.mjs');
  assert.match(agents, /عرض على الموقع الحي/, 'AGENTS.md يجب أن يذكر عرض الموقع الحي');
  assert.match(agents, /بطاقة فقط/, 'AGENTS.md يجب أن يذكر بطاقة فقط');
  assert.match(agents, /آخر دفتر هاتف جهات اتصال/, 'AGENTS.md يجب أن يذكر مضاهاة آخر دفتر هاتف');
});

test('الدستور 1.5 نافذ في الجذر ويحفظ ضمانات 1.4 ويؤرشف 1.4 بحالة متقاعدة دون تفعيل خارجي تلقائي', () => {
  const activeConstitution = readRepo('MASTER_AGENT_CONSTITUTION.md');
  const archiveV14 = readRepo('docs/MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md');
  const runbook = readRepo('docs/PROACTIVE_INTAKE_RUNBOOK.md');

  assert.ok(activeConstitution.includes('**الإصدار:** 1.5'),
    'دستور 1.5 هو المرجع التشغيلي النافذ');
  assert.ok(activeConstitution.includes('سارٍ ونافذ'),
    'دستور 1.5 يعلن سريانه ونفاذه محليًا');
  assert.ok(activeConstitution.includes('تسري القرارات والتفويضات الدائمة أدناه ضمن حدودها المقررة في **§15**'),
    'التفويض الدائم مقيد بحدود §15 وبوابات الأمان');
  assert.ok(archiveV14.includes('حالة الوثيقة: متقاعدة') && archiveV14.includes('**الإصدار:** 1.4'),
    'دستور 1.4 مؤرشف بحالة متقاعدة');
  assert.ok(runbook.includes('الدستور التشغيلي 1.5 النافذ (قرار `D-09`)'),
    'دليل الاستقبال متوافق مع الدستور 1.5 النافذ');
});

test('qualifyIntake يصنّف الرسائل الخام بدقة في المسارات الأربعة + خارج النطاق ويحجب الهواتف في مسودة البطاقة', () => {
  assert.deepEqual(ELIGIBILITY_TRACKS, [
    'site_listing',
    'desk_card_only',
    'listing_and_card',
    'site_request_and_card',
    'out_of_scope',
  ]);

  // 1) عرض مكتمل الحقول + صور حقيقية => عرض على الموقع الحي + بطاقة (listing_and_card)
  const fullOfferText = 'شقة للبيع في مكرم عبيد مدينة نصر 180م الدور الرابع تشطيب سوبر لوكس مطلوب 5.5 مليون تواصل 01000001122';
  const both = qualifyIntake(fullOfferText, { hasPhotos: true, at: '2026-11-30' });
  assert.equal(both.track, 'listing_and_card');
  assert.deepEqual(both.missingForSite, []);
  assert.ok(both.draftCard, 'مسودة البطاقة مطلوبة');
  assert.deepEqual(validateCard(both.draftCard), [], 'مسودة البطاقة يجب أن تطابق عقد brief.json');
  assert.doesNotMatch(both.draftCard.text, /01000001122/, 'رقم الهاتف يجب أن يُحجب من نص البطاقة');

  // 2) نفس العرض المكتمل بالصور مع cardNeeded: false => عرض على الموقع الحي فقط (site_listing)
  const listingOnly = qualifyIntake(fullOfferText, { hasPhotos: true, cardNeeded: false, at: '2026-11-30' });
  assert.equal(listingOnly.track, 'site_listing');
  assert.equal(listingOnly.draftCard, null);

  // 3) عرض داخل مدينة نصر بلا صور بعد => بطاقة فقط (desk_card_only) مع تحديد نقص الصور
  const cardOnlyOffer = qualifyIntake(fullOfferText, { hasPhotos: false, at: '2026-11-30' });
  assert.equal(cardOnlyOffer.track, 'desk_card_only');
  assert.ok(cardOnlyOffer.missingForSite.includes('photos'));
  assert.ok(cardOnlyOffer.draftCard);

  // 4) طلب عميل مكتمل المحددات داخل مدينة نصر => طلب على الموقع الحي + بطاقة (site_request_and_card)
  const fullRequest = qualifyIntake(
    'مطلوب مكتب إداري 250م للإيجار في أول عباس العقاد مدينة نصر بميزانية 30 ألف شهري',
    { at: '2026-11-30' },
  );
  assert.equal(fullRequest.track, 'site_request_and_card');
  assert.equal(fullRequest.kind, 'request');
  assert.equal(fullRequest.dealMode, 'إيجار');
  assert.deepEqual(fullRequest.missingForSite, []);
  assert.equal(fullRequest.draftCard.cat, 'طلب');

  // 5) طلب خارج النطاق الجغرافي (التجمع الخامس فقط) => out_of_scope بلا بطاقة عامة
  const outScope = qualifyIntake('مطلوب شقة 160م في التجمع الخامس بميزانية 4 مليون', { at: '2026-11-30' });
  assert.equal(outScope.track, 'out_of_scope');
  assert.equal(outScope.draftCard, null);
});

test('استخلاص العملاء ومضاهاتهم بآخر دفتر هاتف (.vcf و .vcf.gz): موجود بالرقم، عميل جديد بـ vCard 3.0، لا دمج بالاسم وحده، واستبعاد رقم المكتب', () => {
  const sampleVcf = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:🟢 أحمد فوزي عميل',
    'TEL;TYPE=CELL:+201011112222',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:محمود سامي',
    'TEL;TYPE=CELL:+201233334444',
    'END:VCARD',
    '',
  ].join('\r\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'intake-triage-test-'));
  try {
    const olderPath = path.join(tmpDir, 'vcards_20261101_100000.vcf');
    const latestGzPath = path.join(tmpDir, 'Diwan-2026-11-16.vcf.gz');
    fs.writeFileSync(olderPath, 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:قديم\r\nTEL:+201099998888\r\nEND:VCARD\r\n');
    fs.writeFileSync(latestGzPath, zlib.gzipSync(Buffer.from(sampleVcf, 'utf8')));

    // pickLatestVcf يلتقط أحدث دفتر مضغوط (.vcf.gz) ويقرأه بسلاسة
    const picked = pickLatestVcf(tmpDir);
    assert.equal(picked, latestGzPath);
    assert.match(readVcfFile(picked), /أحمد فوزي/);

    // محادثة تجمع: عميل موجود برقمه (باسم مختلف قليلًا) + عميل جديد برقمه بالعربية + مرسل المكتب (يُستبعد)
    const rawChat = [
      '[30/11/2026, 2:15 PM] أ. أحمد فوزي: معروض شقة للبيع في الطيران مدينة نصر 150م الدور الثالث تشطيب سوبر لوكس 4.2 مليون',
      '[30/11/2026, 2:16 PM] طارق طنطاوي: أهلا بحضرتك ابعت الصور على 01133548289',
      '[30/11/2026, 2:17 PM] أ. أحمد فوزي: رقمي 01011112222 ورقم شريكي الجديد ٠١٥٥٥٥٥٦٦٦٦',
    ].join('\n');

    const result = triageRawMessage({
      rawText: rawChat,
      hasPhotos: true,
      vcfPath: tmpDir,
      at: '2026-11-30',
    });

    assert.equal(result.qualification.track, 'listing_and_card');
    assert.equal(result.contacts.phonebookStatus, 'matched');
    assert.equal(result.contacts.phonebookSource, 'Diwan-2026-11-16.vcf.gz');
    assert.equal(result.contacts.matchedExisting.length, 1, 'الرقم الموجود في الدفتر يُربط ببطاقته');
    assert.equal(result.contacts.matchedExisting[0].matchedName, '🟢 أحمد فوزي عميل');
    assert.deepEqual(result.contacts.matchedExisting[0].marks, ['🟢']);
    assert.ok(result.contacts.matchedExisting[0].aliasNote, 'يسجل اختلاف الاسم كملاحظة دون طمس اسم الدفتر');

    assert.equal(result.contacts.newContacts.length, 1, 'الرقم الجديد يُستخلص كعميل جديد ولا يدخل رقم المكتب');
    assert.equal(result.contacts.newContacts[0].phone, '201555556666');
    const reparsed = parseVcfContacts(result.contacts.newContactsVcard3, 'generated');
    assert.equal(reparsed.length, 1);
    assert.equal(reparsed[0].phones[0].e164, '201555556666');

    // حالة اسم مطابق بلا رقم هاتف => مراجعة صريحة (ambiguous_review) ولا دمج بالاسم وحده أبدًا
    const nameOnly = extractContactsFromRaw('[30/11/2026, 3:00 PM] محمود سامي: عايز شقة في مكرم عبيد');
    const nameMatch = matchAgainstLatestPhonebook(nameOnly, { vcfText: sampleVcf, vcfSourceRef: 'sample.vcf' });
    assert.equal(nameMatch.matchedExisting.length, 0, 'يُحظر الدمج الآلي بالاسم وحده');
    assert.equal(nameMatch.ambiguousReview.length, 1);
    assert.equal(nameMatch.ambiguousReview[0].reason, 'name_only_no_phone_never_auto_merge');
    assert.deepEqual(nameMatch.ambiguousReview[0].candidateNames, ['محمود سامي']);

    // حالة غياب دفتر الهاتف => إفصاح صريح (unavailable) دون ادّعاء مضاهاة
    const noBook = matchAgainstLatestPhonebook(nameOnly, { vcfText: null });
    assert.equal(noBook.phonebookStatus, 'unavailable');
    assert.equal(noBook.pendingContacts.length, 1);

    // CLI: يكتب خارج المستودع بنجاح، ويرفض الكتابة داخل شجرة المستودع
    const outPath = path.join(tmpDir, 'triage-out.json');
    const cliStdout = execFileSync(process.execPath, [
      path.join(REPO_ROOT, 'scripts/crm/intake-triage.mjs'),
      '--text', 'مطلوب شقة 170م في مصطفى النحاس مدينة نصر ميزانية 4 مليون 01555556666',
      '--vcf', tmpDir,
      '--out', outPath,
    ], { encoding: 'utf8' });
    const summary = JSON.parse(cliStdout);
    assert.equal(summary.track, 'site_request_and_card');
    assert.equal(summary.newContactsCount, 1);
    assert.ok(fs.existsSync(outPath));

    assert.throws(() => {
      execFileSync(process.execPath, [
        path.join(REPO_ROOT, 'scripts/crm/intake-triage.mjs'),
        '--text', 'مطلوب شقة في مدينة نصر',
        '--out', path.join(REPO_ROOT, 'inside-repo-forbidden.json'),
      ], { encoding: 'utf8', stdio: 'pipe' });
    }, /refusing-to-write-inside-repository/, 'الكتابة داخل شجرة المستودع ممنوعة بحارس الخصوصية');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('طلب بصيغة دارجة (حسن المامون او مكرم) بلا نوع تعاقد وميزانية → بطاقة فقط + حجب @handle', () => {
  const raw = '[٨/١٢، ٤:٥٢ م] @sample_peer_handle: محتاج شقة لمكتب هندسى لحد ١٠٠ متر حسن المامون او مكرم تشطيب كويس';
  const res = qualifyIntake(raw, { at: '2026-12-09' });
  assert.equal(res.signals.inNasrCity, true);
  assert.equal(res.kind, 'request');
  assert.equal(res.track, 'desk_card_only');
  assert.deepEqual(res.missingForSite, ['deal_mode', 'budget']);
  assert.ok(!res.draftCard.text.includes('@sample_peer_handle'), 'يجب حجب معرف @handle من مسودة البطاقة');
});

test('D-06: الدستور 1.5 النافذ يفصل التصنيفات الخمسة المنفذة عن الأربعة المستهدفة غير المنفذة دون تغيير كود التأهيل أو ادعاء نشر D1 الحي', () => {
  const activeConstitution = readRepo('MASTER_AGENT_CONSTITUTION.md');
  const archiveV14 = readRepo('docs/MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md');

  // 1) الكود التشغيلي لم يتغير: التصنيفات الخمسة فقط هي المنفذة فعليًا في intake-triage.mjs
  assert.deepEqual(ELIGIBILITY_TRACKS, [
    'site_listing',
    'desk_card_only',
    'listing_and_card',
    'site_request_and_card',
    'out_of_scope',
  ], 'الكود التشغيلي يجب أن يظل مقتصرًا على المسارات الخمسة المنفذة دون تعديل');
  const targetOnlyLabels = ['needs_clarification', 'follow_up_required', 'duplicate_update', 'rejected'];
  for (const label of targetOnlyLabels) {
    assert.ok(!ELIGIBILITY_TRACKS.includes(label),
      `التصنيف المستهدف غير المنفذ موجود في الكود التشغيلي: ${label}`);
  }

  // 2) دستور 1.5 نافذ ومرجعيته سليمة، وأرشيف 1.4 محفوظ متقاعدًا، واعتماديات الأداة موجودة فعلًا في الشجرة الحالية
  assert.ok(activeConstitution.includes('**الإصدار:** 1.5'),
    'دستور 1.5 هو الدستور النافذ');
  assert.ok(activeConstitution.includes('ولا المالك نفسه عبر المحادثة'),
    'بوابات الأمان الست محفوظة في الدستور 1.5');
  assert.ok(archiveV14.includes('8.5.1 مصفوفة التأهيل الرباعية'),
    'النص التاريخي في أرشيف 1.4 يجب أن يبقى محفوظًا دون مساس');
  const triageSrc = readRepo('scripts/crm/intake-triage.mjs');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'scripts/crm/intake-triage.mjs')),
    'أداة intake-triage.mjs موجودة في الشجرة الحالية');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, '_worker/crm-chat-intel.js')),
    'وحدة المساعدة _worker/crm-chat-intel.js موجودة في الشجرة الحالية');
  assert.ok(!triageSrc.includes('raw_retained=true'),
    'أداة التأهيل المحلية لا تخزن النص الخام ولا تطبّق وسم raw_retained=true تشغيليًا');
  assert.ok(triageSrc.includes('raw_retained: false'),
    'أداة التأهيل المحلية يجب أن تصرّح صراحةً بعدم الاحتفاظ بالنص الخام افتراضيًا');

  // 3) الدستور 1.5 يفصل بوضوح في §9 بين الخمسة المنفذة والأربعة المستهدفة غير المنفذة
  const sec9Start = activeConstitution.indexOf('# 9. التأهيل والمسارات التجارية');
  const sec9End = activeConstitution.indexOf('# 10. العملاء والمتابعة', sec9Start);
  assert.ok(sec9Start >= 0 && sec9End > sec9Start, 'قسم §9 مفقود من الدستور 1.5');
  const sec9 = activeConstitution.slice(sec9Start, sec9End);

  assert.ok(sec9.includes('التصنيفات الخمسة المنفذة فعليًا حاليًا'),
    'يجب وصف التصنيفات الخمسة بوضوح باعتبارها التنفيذ الفعلي');
  for (const track of ['`site_listing`', '`desk_card_only`', '`listing_and_card`', '`site_request_and_card`', '`out_of_scope`']) {
    assert.ok(sec9.includes(track), `المسار المنفذ مفقود من §9 في الدستور 1.5: ${track}`);
  }

  assert.ok(sec9.includes('تصميم مستهدف غير منفذ'),
    'يجب وصف التصنيفات الأربعة بوضوح باعتبارها تصميمًا مستهدفًا غير منفذ');
  for (const label of targetOnlyLabels) {
    assert.ok(sec9.includes(`\`${label}\``), `التصنيف المستهدف غير المنفذ مفقود من §9: ${label}`);
  }
  assert.ok(sec9.includes('ولا يجوز وصفها بأنها قدرات قائمة'),
    'يجب النص صراحةً على منع وصف التصنيفات الأربعة بأنها قدرات قائمة');
  assert.ok(sec9.includes('_worker/crm-chat-intel.js') &&
    sec9.includes('scripts/tests/intake-triage-constitution.test.mjs') &&
    sec9.includes('`_worker/wrangler.crm.toml` فغائب في هذا الفرع'),
  'يجب أن يعكس §9 بدقة وجود الأداة ووحدتها واختبارها في الشجرة الحالية وغياب wrangler.crm.toml دون وصف مسار موجود بأنه غير موجود');
});

function createMemoryCrmDb() {
  const conversations = new Map();
  const messages = [];
  const insights = new Map();
  const alerts = new Map();
  const contacts = new Map();

  return {
    _conversations: conversations,
    _messages: messages,
    _insights: insights,
    _contacts: contacts,
    prepare(sql) {
      const norm = sql.replace(/\s+/g, ' ').trim().toLowerCase();
      let bound = [];
      return {
        bind(...args) { bound = args; return this; },
        async first() {
          if (norm.includes('from crm_conversations where conversation_uid = ?')) {
            return conversations.get(bound[0]) || null;
          }
          if (norm.includes('from crm_contacts where phone_normalized = ?')) {
            for (const c of contacts.values()) if (c.phone_normalized === bound[0]) return c;
            return null;
          }
          if (norm.includes('from crm_contacts where id = ?')) {
            return contacts.get(bound[0]) || null;
          }
          if (norm.includes('from crm_opportunities where id = ?')) {
            return null;
          }
          if (norm.includes('from crm_conversation_insights')) {
            return insights.get(bound[0]) || null;
          }
          return null;
        },
        async all() {
          if (norm.includes('from crm_conversation_messages where conversation_id = ?')) {
            return { results: messages.filter(m => m.conversation_id === bound[0]) };
          }
          return { results: [] };
        },
        async run() {
          if (norm.startsWith('insert into crm_contacts(')) {
            const [id, name, phone] = bound;
            contacts.set(id, { id, name, phone_normalized: phone });
            return { meta: { changes: 1 } };
          }
          if (norm.startsWith('insert into crm_conversations(')) {
            const [id, uid, contactId, oppId, sourceType, sourceRef, chatTitle, peerSender, matchStatus, matchMethod, reviewReason, rawText, rawSha256, messageCount, firstAt, lastAt, parseWarnings, analyzedAt, ruleVer, createdAt, updatedAt] = bound;
            conversations.set(uid, {
              id, conversation_uid: uid, contact_id: contactId, opportunity_id: oppId,
              source_type: sourceType, source_ref: sourceRef, chat_title: chatTitle,
              peer_sender_name: peerSender, match_status: matchStatus, match_method: matchMethod,
              review_reason: reviewReason, raw_text: rawText, raw_sha256: rawSha256,
              message_count: messageCount, first_message_at: firstAt, last_message_at: lastAt,
              parse_warnings_json: parseWarnings, analyzed_at: analyzedAt,
              analyzed_rule_version: ruleVer, created_at: createdAt, updated_at: updatedAt,
            });
            return { meta: { changes: 1 } };
          }
          if (norm.startsWith('update crm_conversations set')) {
            const [contactId, oppId, sourceRef, chatTitle, peerSender, matchStatus, matchMethod, reviewReason, rawText, rawSha256, messageCount, firstAt, lastAt, parseWarnings, analyzedAt, ruleVer, updatedAt, id] = bound;
            for (const [uid, row] of conversations.entries()) {
              if (row.id === id) {
                Object.assign(row, {
                  contact_id: contactId, opportunity_id: oppId, source_ref: sourceRef || row.source_ref,
                  chat_title: chatTitle, peer_sender_name: peerSender, match_status: matchStatus,
                  match_method: matchMethod || row.match_method, review_reason: reviewReason,
                  raw_text: rawText, raw_sha256: rawSha256, message_count: messageCount,
                  first_message_at: firstAt, last_message_at: lastAt, parse_warnings_json: parseWarnings,
                  analyzed_at: analyzedAt, analyzed_rule_version: ruleVer, updated_at: updatedAt,
                });
                conversations.set(uid, row);
              }
            }
            return { meta: { changes: 1 } };
          }
          if (norm.startsWith('insert or ignore into crm_conversation_messages(')) {
            messages.push({ conversation_id: bound[1], message_uid: bound[2], body_text: bound[8] });
            return { meta: { changes: 1 } };
          }
          if (norm.startsWith('insert into crm_conversation_insights(')) {
            insights.set(bound[1], { conversation_id: bound[1], confidence: bound[14], rule_version: bound[17] });
            return { meta: { changes: 1 } };
          }
          if (norm.startsWith('insert into crm_smart_alerts(')) {
            const key = `${bound[1]}:${bound[5]}`;
            if (!alerts.has(key)) { alerts.set(key, bound); return { meta: { changes: 1 } }; }
            return { meta: { changes: 0 } };
          }
          return { meta: { changes: 0 } };
        },
      };
    },
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

test('D-03: upsertConversationAndAnalyze لا يخزّن النص الخام تلقائيًا (بما في ذلك unmatched_review) ويشترط سببًا مكتوبًا للاستثناء raw_retained=true', async () => {
  const db = createMemoryCrmDb();
  const sampleChat = '01/12/2026, 10:00 ص - أحمد: مساء الخير\n01/12/2026, 10:05 ص - طارق: أهلاً بحضرتك، تحت أمرك';

  // 1) unmatched_review بالوضع الافتراضي => لا يُخزَّن النص الخام كاملًا، لكن يُحفظ سجل منظم وبصمة SHA-256
  const unmatchedRes = await upsertConversationAndAnalyze(db, {
    conversationUid: 'wa:unmatched:1',
    matchStatus: 'unmatched_review',
    reviewReason: 'لا يوجد رقم مطابق في الدفتر',
    rawText: sampleChat,
    now: new Date('2026-12-24T10:00:00Z'),
  });
  assert.equal(unmatchedRes.raw_retained, false);
  assert.equal(unmatchedRes.raw_retain_reason, null);
  const unmatchedRow = db._conversations.get('wa:unmatched:1');
  assert.equal(unmatchedRow.raw_text, '', 'unmatched_review must not store full raw text automatically');
  assert.ok(unmatchedRow.raw_sha256 && unmatchedRow.raw_sha256.length === 64, 'dedup sha256 must still be stored');
  assert.equal(unmatchedRow.match_status, 'unmatched_review');
  assert.ok(unmatchedRes.insight, 'structured insight must still be extracted');

  // 2) طلب استثناء rawRetained=true بلا سبب مكتوب => يُرفض الاحتفاظ الخام
  const noReasonRes = await upsertConversationAndAnalyze(db, {
    conversationUid: 'wa:exception:missing-reason',
    rawText: sampleChat,
    rawRetained: true,
    rawRetainReason: '   ',
    now: new Date('2026-12-24T10:05:00Z'),
  });
  assert.equal(noReasonRes.raw_retained, false);
  assert.equal(db._conversations.get('wa:exception:missing-reason').raw_text, '');

  // 3) استثناء صريح rawRetained=true مع سبب مكتوب => يُخزَّن النص الخام ويُوسَم السبب صراحةً
  const withReasonRes = await upsertConversationAndAnalyze(db, {
    conversationUid: 'wa:exception:valid',
    rawText: sampleChat,
    rawRetained: true,
    rawRetainReason: 'التحقق من طلب متنازع عليه بطلب المالك',
    now: new Date('2026-12-24T10:10:00Z'),
  });
  assert.equal(withReasonRes.raw_retained, true);
  assert.equal(withReasonRes.raw_retain_reason, 'التحقق من طلب متنازع عليه بطلب المالك');
  const validRow = db._conversations.get('wa:exception:valid');
  assert.equal(validRow.raw_text, sampleChat);
  assert.match(validRow.review_reason, /\[raw_retained=true\]/);
  assert.match(validRow.review_reason, /التحقق من طلب متنازع عليه بطلب المالك/);
});
