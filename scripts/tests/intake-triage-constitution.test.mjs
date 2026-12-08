// حرس دستور التشغيل المحدَّث (الإصدار 1.3) + محرّك التأهيل الرباعي ومضاهاة آخر دفتر هاتف (.vcf / .vcf.gz).
// يختبر:
//   1) توثيق المسارات الأربعة واستخلاص ومضاهاة العملاء في MASTER_AGENT_CONSTITUTION.md و AGENTS.md،
//   2) عمل المسارات الأربعة + خارج النطاق فعليًا في scripts/crm/intake-triage.mjs،
//   3) استخلاص العملاء ومضاهاتهم بآخر دفتر هاتف (.vcf و .vcf.gz) مع احترام عدم الدمج بالاسم وحده وحجب الهواتف.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

import { validateCard } from '../desk-schema.mjs';
import { parseVcfContacts } from '../crm/build-whatsapp-import.mjs';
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

test('دستور التشغيل و AGENTS.md ينصّان صراحةً على المسارات الأربعة واستخلاص ومضاهاة آخر دفتر هاتف', () => {
  const constitution = readRepo('MASTER_AGENT_CONSTITUTION.md');
  const agents = readRepo('AGENTS.md');

  assert.match(constitution, /\*\*الإصدار:\*\*\s*1\.3/, 'يجب تحديث إصدار الدستور إلى 1.3');
  assert.match(constitution, /8\.5\.1 مصفوفة التأهيل الرباعية/, 'مصفوفة التأهيل الرباعية مفقودة من الدستور');
  assert.match(constitution, /`site_listing`/, 'مسار عرض الموقع مفقود');
  assert.match(constitution, /`desk_card_only`/, 'مسار البطاقة فقط مفقود');
  assert.match(constitution, /`listing_and_card`/, 'مسار العرض والبطاقة مفقود');
  assert.match(constitution, /`site_request_and_card`/, 'مسار الطلب والبطاقة مفقود');
  assert.match(constitution, /8\.5\.2 الاستخلاص الدائم للعملاء الجدد والمضاهاة بآخر دفتر هاتف/,
    'قاعدة استخلاص العملاء ومضاهاة آخر دفتر هاتف مفقودة من الدستور');
  assert.match(constitution, /\|\s*11\s*\|\s*تأهيل الرسائل الخام ومضاهاة دفتر الهاتف/,
    'القرار الدائم #11 مفقود من جدول §15');
  assert.match(constitution, /scripts\/crm\/intake-triage\.mjs/,
    'الدستور يجب أن يحيل إلى أداة التأهيل والمضاهاة الموحدة');

  assert.match(agents, /scripts\/crm\/intake-triage\.mjs/, 'AGENTS.md يجب أن يحيل إلى intake-triage.mjs');
  assert.match(agents, /عرض على الموقع الحي/, 'AGENTS.md يجب أن يذكر عرض الموقع الحي');
  assert.match(agents, /بطاقة فقط/, 'AGENTS.md يجب أن يذكر بطاقة فقط');
  assert.match(agents, /آخر دفتر هاتف جهات اتصال/, 'AGENTS.md يجب أن يذكر مضاهاة آخر دفتر هاتف');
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
