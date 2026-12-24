#!/usr/bin/env node
/**
 * تأهيل الرسائل الخام والطلبات الجديدة + استخلاص العملاء ومضاهاتهم بآخر دفتر هاتف (.vcf).
 *
 * ينفّذ عقد الدستور التشغيلي (MASTER_AGENT_CONSTITUTION.md §9 و§6.2.1 و§15-11، حفظًا لضمانات 1.4 §8.5 و§15-11 وAGENTS.md §3):
 *   1) كل رسالة خام أو طلب جديد داخل النطاق المعتمد يُؤهَّل لأحد أربعة مسارات:
 *      - `site_listing`          : عرض على الموقع الحي (_properties/)
 *      - `desk_card_only`        : بطاقة موجز فقط (my-desk/)
 *      - `listing_and_card`      : عرض على الموقع الحي + بطاقة موجز معًا
 *      - `site_request_and_card` : طلب على الموقع الحي (_requests/) + بطاقة موجز معًا
 *      (أو `out_of_scope` عند ثبوت منطقة خارج مدينة نصر دون ذكر مدينة نصر).
 *   2) في جميع الحالات، تُستخلص دائمًا جهات الاتصال من الرسالة الخام وتُضاهى بآخر
 *      ملف دفتر هاتف (.vcf) متاح: المطابقة بالرقم المطبَّع أولًا، ولا دمج بالاسم وحده،
 *      وأي عميل جديد يُجهَّز ببطاقة vCard 3.0 نظيفة خارج شجرة المستودع.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import {
  cleanBidiControls,
  toAsciiDigits,
  normalizeInternationalPhone,
  toCairoDayKey,
} from '../../_worker/crm-chat-intel.js';
import { validateCard } from '../desk-schema.mjs';
import { normalizeArabicName } from './build-whatsapp-import.mjs';
import { assertOutDirOutsideRepo, buildPruneReport, cleanName, toVcard3 } from './prune-phonebook.mjs';
import { segmentsOf } from './segments.mjs';

export const ELIGIBILITY_TRACKS = Object.freeze([
  'site_listing',
  'desk_card_only',
  'listing_and_card',
  'site_request_and_card',
  'out_of_scope',
]);

export const TRACK_LABELS_AR = Object.freeze({
  site_listing: 'عرض على الموقع الحي فقط (_properties/)',
  desk_card_only: 'بطاقة موجز فقط (my-desk/)',
  listing_and_card: 'عرض على الموقع الحي + بطاقة موجز (_properties/ + my-desk/)',
  site_request_and_card: 'طلب على الموقع الحي + بطاقة موجز (_requests/ + my-desk/)',
  out_of_scope: 'خارج النطاق الجغرافي المعتمد (رد قياسي + توثيق جهة الاتصال فقط)',
});

export const DEFAULT_OFFICE_PHONES = Object.freeze([
  '201133548289',
  '201147758857',
]);

const OFFICE_SENDER_NAMES = new Set([
  'طارق',
  'طارق طنطاوي',
  'سمسار طلبك',
  'مكتب سمسار طلبك',
]);

const NASR_CITY_TERMS = [
  'مدينة نصر', 'مدينه نصر', 'مكرم عبيد', 'شارع مكرم', 'او مكرم', 'أو مكرم',
  'عباس العقاد', 'مصطفى النحاس', 'مصطفي النحاس',
  'حسن مأمون', 'حسن مامون', 'حسن المأمون', 'حسن المامون',
  'الطيران', 'النزهة', 'زهراء مدينة نصر', 'امتداد رمسيس',
  'رابعة', 'السفارات', 'الوفاء والأمل', 'التوفيق', 'قريش', 'حسين هيكل', 'البطراوي',
  'خضر التوني', 'يوسف عباس', 'ذاكر حسين', 'أبو داود الظاهري', 'ابو داود',
  'عبد الله بن طاهر', 'عبدالله بن طاهر', 'النادي الأهلي',
  'الحي الأول', 'الحي الثاني', 'الحي الثالث', 'الحي الرابع', 'الحي الخامس',
  'الحي السادس', 'الحي السابع', 'الحي الثامن', 'الحي العاشر',
  'المنطقة الأولى', 'المنطقة السادسة', 'المنطقة الثامنة', 'المنطقة التاسعة', 'المنطقة العاشرة',
];

const OUT_OF_SCOPE_TERMS = [
  'التجمع الأول', 'التجمع الثالث', 'التجمع الخامس', 'القاهرة الجديدة',
  'الشيخ زايد', '6 أكتوبر', 'أكتوبر', 'المعادي', 'مدينتي', 'الشروق',
  'العبور', 'العاصمة الإدارية', 'الرحاب', 'المقطم', 'الدقي', 'المهندسين', 'حلوان', 'الهرم', 'فيصل',
];

const REQUEST_CUES = [
  'عايز', 'عاوز', 'محتاج', 'أبحث عن', 'ابحث عن', 'بندور على', 'بدور على',
  'طلب شراء', 'طلب إيجار', 'طلب ايجار', 'طلب شقة', 'طلب مكتب', 'طلب محل', 'طلب عيادة', 'طلب فيلا',
  'مطلوب شقة', 'مطلوب شقه', 'مطلوب مكتب', 'مطلوب محل', 'مطلوب عيادة', 'مطلوب فيلا',
  'مطلوب دوبلكس', 'مطلوب مقر', 'مطلوب عقار', 'مطلوب للشراء', 'مطلوب للإيجار', 'مطلوب للايجار',
];

const STRONG_OFFER_CUES = [
  'معروض', 'لدينا شقة', 'لدينا مكتب', 'لدينا محل', 'عندي شقة', 'عندي مكتب', 'عندي محل',
  'متاح شقة', 'متاح مكتب', 'متاح محل', 'متاح عيادة', 'متاح فيلا', 'متاح وحدة',
  'عرض بيع', 'عرض إيجار', 'عرض ايجار', 'عرض شقة', 'عرض مكتب', 'عرض محل',
];

const DEAL_OFFER_WORDS = ['للبيع', 'للإيجار', 'للايجار'];

const RENT_CUES = ['إيجار', 'ايجار', 'شهري', 'شهريا', 'شهريًّا', 'مفروش', 'قانون جديد'];
const SALE_CUES = ['للبيع', 'تمليك', 'شراء', 'للشراء', 'كاش', 'تقسيط', 'تسهيلات', 'مليون'];

const FINISH_TERMS = [
  'تشطيب', 'سوبر لوكس', 'الترا لوكس', 'لوكس', 'نصف تشطيب',
  'طوب أحمر', 'على الطوب', 'مفروش', 'بدون فرش',
];

const FURNISHED_TERMS = ['مفروش', 'مفروشة', 'بدون فرش', 'فاضي', 'فاضية', 'غير مفروش'];

const FLOOR_TERMS = [
  'الدور', 'دور أرضي', 'دور ارضي', 'دور أول', 'دور اول', 'دور ثاني', 'دور تاني',
  'دور ثالث', 'دور تالت', 'دور رابع', 'دور خامس', 'دور سادس', 'دور سابع',
  'دور ثامن', 'دور تاسع', 'دور عاشر', 'دور أخير', 'دور اخير', 'أرضي بحديقة',
];

const PROPERTY_TYPE_GROUPS = [
  ['شقة', ['شقة', 'شقه', 'شقق']],
  ['مكتب إداري', ['مكتب', 'إداري', 'اداري', 'مقر إداري']],
  ['محل تجاري', ['محل', 'تجاري', 'معرض']],
  ['عيادة', ['عيادة', 'عياده', 'مركز طبي']],
  ['فيلا / دوبلكس', ['فيلا', 'دوبلكس', 'تاون هاوس', 'توين هاوس']],
  ['أرض / عقار كامل', ['قطعة أرض', 'عمارة كاملة', 'عقار كامل']],
];

const PRICE_WORDS = ['مليون', 'ألف', 'الف', 'جنيه', 'ج.م'];
const AREA_RE = /\b\d{2,4}\s*(?:م2|م²|متر|م(?=\s|[،,.]|$))/i;
const COMPACT_STAMP_RE = /(\d{8})[_-]?(\d{6})/;
const ISO_STAMP_RE = /(\d{4})[-_](\d{2})[-_](\d{2})/;

function includesAny(haystack, terms) {
  const lower = haystack.toLowerCase();
  return terms.some((t) => lower.includes(t.toLowerCase()));
}

function isOfficeSender(name) {
  return OFFICE_SENDER_NAMES.has(cleanName(name).toLowerCase());
}

/** استخراج طابع رقمي قابل للمقارنة من اسم ملف .vcf لتمييز أحدث دفتر هاتف. */
function stampRankFromName(fileName) {
  const base = path.basename(String(fileName || ''));
  const compact = COMPACT_STAMP_RE.exec(base);
  if (compact) return `${compact[1]}${compact[2]}`;
  const iso = ISO_STAMP_RE.exec(base);
  if (iso) return `${iso[1]}${iso[2]}${iso[3]}000000`;
  return '';
}

function isVcfFilename(fileName) {
  const lower = String(fileName || '').toLowerCase();
  return lower.endsWith('.vcf') || lower.endsWith('.vcf.gz');
}

/** قراءة محتوى ملف دفتر هاتف سواء كان .vcf نصيًّا أو .vcf.gz مضغوطًا. */
export function readVcfFile(filePath) {
  const raw = fs.readFileSync(filePath);
  if (String(filePath).toLowerCase().endsWith('.vcf.gz')) {
    return zlib.gunzipSync(raw).toString('utf8');
  }
  return raw.toString('utf8');
}

/** اختيار أحدث ملف .vcf أو .vcf.gz من ملف مفرد أو مجلد يحتوي عدة تصديرات جهات اتصال. */
export function pickLatestVcf(dirOrPath) {
  if (!dirOrPath || !fs.existsSync(dirOrPath)) return null;
  const stat = fs.statSync(dirOrPath);
  if (stat.isFile()) return isVcfFilename(dirOrPath) ? dirOrPath : null;
  if (!stat.isDirectory()) return null;
  const entries = fs.readdirSync(dirOrPath)
    .filter(isVcfFilename)
    .map((name) => {
      const full = path.join(dirOrPath, name);
      const st = fs.statSync(full);
      return { full, name, rank: stampRankFromName(name), mtimeMs: st.mtimeMs };
    });
  if (entries.length === 0) return null;
  entries.sort((a, b) => (
    b.rank.localeCompare(a.rank)
    || (b.mtimeMs - a.mtimeMs)
    || b.name.localeCompare(a.name)
  ));
  return entries[0].full;
}

function detectPropertyType(text) {
  for (const [label, terms] of PROPERTY_TYPE_GROUPS) {
    if (includesAny(text, terms)) return label;
  }
  return null;
}

function detectPrice(asciiText) {
  const hasDigit = /\d/.test(asciiText);
  if (!hasDigit) return false;
  if (includesAny(asciiText, PRICE_WORDS)) return true;
  return /\b\d{5,9}\b/.test(asciiText);
}

/** قراءة مرسل سطر واتساب بصورة خطية آمنة بلا regex متداخل. */
function parseWhatsappLineSender(rawLine) {
  const line = cleanBidiControls(String(rawLine || '')).trim();
  if (!line) return '';
  let rest = line;
  if (rest.startsWith('[')) {
    const closeIdx = rest.indexOf(']');
    if (closeIdx < 0 || closeIdx > 40) return '';
    rest = rest.slice(closeIdx + 1).trim();
  } else {
    const dashIdx = rest.indexOf(' - ');
    if (dashIdx < 4 || dashIdx > 36 || !/\d/.test(rest.slice(0, dashIdx))) return '';
    rest = rest.slice(dashIdx + 3).trim();
  }
  const colonIdx = rest.indexOf(': ');
  if (colonIdx < 2 || colonIdx > 60) return '';
  return cleanName(rest.slice(0, colonIdx));
}

function extractSendersFromTranscript(lines) {
  const senders = [];
  for (const rawLine of lines) {
    const sender = parseWhatsappLineSender(rawLine);
    if (!sender || isOfficeSender(sender)) continue;
    if (!senders.includes(sender)) senders.push(sender);
  }
  return senders;
}

function stripExt(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.zip')) return name.slice(0, -4);
  return name;
}

function extractTitlePeer(chatTitle) {
  const clean = stripExt(cleanName(chatTitle));
  if (!clean) return '';
  const prefixes = ['دردشة في واتساب مع ', 'whatsapp chat with '];
  let candidate = clean;
  for (const prefix of prefixes) {
    if (clean.toLowerCase().startsWith(prefix)) {
      candidate = cleanName(clean.slice(prefix.length));
      break;
    }
  }
  return isOfficeSender(candidate) ? '' : candidate;
}

const PHONE_SPAN_CHARS = new Set(['+', ' ', '-', '.', '(', ')']);
function isPhoneSpanChar(ch) {
  return (ch >= '0' && ch <= '9') || PHONE_SPAN_CHARS.has(ch);
}

/** مسح خطي O(N) لاستخراج المقاطع الهاتفية وتطبيعها دوليًّا دون أي backtracking. */
function scanPhoneCandidates(asciiText) {
  const spans = [];
  let start = -1;
  for (let i = 0; i <= asciiText.length; i += 1) {
    const ch = i < asciiText.length ? asciiText[i] : '';
    if (isPhoneSpanChar(ch)) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      spans.push(asciiText.slice(start, i));
      start = -1;
    }
  }
  return spans;
}

function extractNormalizedPhones(text, officeSet) {
  const ascii = toAsciiDigits(cleanBidiControls(String(text || '')));
  const found = [];
  for (const rawSpan of scanPhoneCandidates(ascii)) {
    const digits = rawSpan.replaceAll(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    const norm = normalizeInternationalPhone(rawSpan.trim());
    if (!norm || officeSet.has(norm) || found.includes(norm)) continue;
    found.push(norm);
  }
  return found;
}

function splitNamesAndPhoneLabels(names, officeSet) {
  const phonesFromNames = [];
  const humanNames = [];
  for (const n of names) {
    const ascii = toAsciiDigits(n);
    const digits = ascii.replaceAll(/\D/g, '');
    const asPhone = digits.length >= 10 ? normalizeInternationalPhone(ascii) : null;
    if (asPhone && digits.length >= n.replaceAll(/\s+/g, '').length - 3) {
      if (!officeSet.has(asPhone) && !phonesFromNames.includes(asPhone)) phonesFromNames.push(asPhone);
    } else {
      humanNames.push(n);
    }
  }
  return { phonesFromNames, humanNames };
}

/** استخلاص جهات الاتصال المحتملة من نص الرسالة الخام وعنوان المحادثة وتلميح المرسل. */
export function extractContactsFromRaw(rawText, {
  chatTitle = '',
  senderHint = '',
  officePhones = DEFAULT_OFFICE_PHONES,
} = {}) {
  const officeSet = new Set(officePhones.map((p) => normalizeInternationalPhone(p) || String(p)));
  const senders = extractSendersFromTranscript(String(rawText || '').split(/\r?\n/));
  const titlePeer = extractTitlePeer(chatTitle);
  const hint = cleanName(senderHint);
  const uniqueNames = [...new Set([hint, ...senders, titlePeer].filter(Boolean))]
    .filter((n) => !isOfficeSender(n));

  const { phonesFromNames, humanNames } = splitNamesAndPhoneLabels(uniqueNames, officeSet);
  const bodyPhones = extractNormalizedPhones(`${chatTitle}\n${senderHint}\n${rawText}`, officeSet);
  const allPhones = [...new Set([...phonesFromNames, ...bodyPhones])];
  const roleHint = detectRoleHint(rawText);

  if (allPhones.length === 0) {
    return humanNames.map((name) => ({ name, phone: null, roleHint }));
  }
  const primaryName = humanNames[0] || '';
  const contacts = allPhones.map((phone, idx) => ({
    name: idx === 0 ? primaryName : (humanNames[idx] || primaryName),
    phone,
    roleHint,
  }));
  for (const extraName of humanNames.slice(allPhones.length)) {
    contacts.push({ name: extraName, phone: null, roleHint });
  }
  return contacts;
}

function detectRoleHint(text) {
  const s = String(text || '');
  const isRent = includesAny(s, RENT_CUES);
  const reqCue = includesAny(s, REQUEST_CUES);
  const strongOff = includesAny(s, STRONG_OFFER_CUES);
  if (reqCue && !strongOff) return isRent ? 'مستأجر محتمل' : 'مشترٍ محتمل';
  if (strongOff || includesAny(s, DEAL_OFFER_WORDS)) {
    return isRent ? 'مالك مؤجر / وسيط عرض' : 'بائع / وسيط عرض';
  }
  return 'طرف تواصل عقاري';
}

function buildPhonebookIndex(vcfText, vcfSourceRef) {
  const report = buildPruneReport({
    vcfTexts: [{ name: vcfSourceRef, text: vcfText }],
    keep: 'all',
  });
  const byPhone = new Map();
  const byNormName = new Map();
  for (const person of report.current) {
    for (const ph of person.phones) byPhone.set(ph, person);
    const key = normalizeArabicName(person.fn);
    if (key) {
      const list = byNormName.get(key) || [];
      list.push(person);
      byNormName.set(key, list);
    }
  }
  return { peopleCount: report.stats.people, byPhone, byNormName };
}

function buildNewPersonRecord(item, fallbackIndex) {
  const labelName = item.name || `عميل جديد ${fallbackIndex}`;
  const seg = segmentsOf(labelName);
  return {
    fn: labelName,
    phones: item.phone ? [item.phone] : [],
    marks: seg.codes,
    orgs: [],
    marked: seg.inScope,
    segment: seg.primary || null,
  };
}

function matchSingleExtracted(item, idx, index) {
  if (item.phone && index.byPhone.has(item.phone)) {
    const existing = index.byPhone.get(item.phone);
    const nameDiffers = Boolean(item.name)
      && normalizeArabicName(item.name) !== normalizeArabicName(existing.fn);
    return {
      status: 'matched_existing',
      phone: item.phone,
      extractedName: item.name || null,
      matchedName: existing.fn,
      marks: existing.marks,
      roleHint: item.roleHint,
      aliasNote: nameDiffers ? `الاسم الوارد «${item.name}» يختلف عن الاسم المحفوظ «${existing.fn}»` : null,
    };
  }
  if (item.phone) {
    const person = buildNewPersonRecord(item, idx + 1);
    return {
      status: 'new_contact',
      phone: item.phone,
      extractedName: person.fn,
      roleHint: item.roleHint,
      vcard3: toVcard3([person]),
    };
  }
  const key = normalizeArabicName(item.name);
  const sameName = key ? (index.byNormName.get(key) || []) : [];
  return {
    status: 'ambiguous_review',
    phone: null,
    extractedName: item.name,
    roleHint: item.roleHint,
    reason: sameName.length > 0 ? 'name_only_no_phone_never_auto_merge' : 'unnumbered_sender_needs_phone',
    candidateNames: sameName.map((p) => p.fn),
  };
}

/** مضاهاة العملاء المستخلصين مع آخر ملف دفتر هاتف (.vcf) متاح. */
export function matchAgainstLatestPhonebook(extracted, {
  vcfText = null,
  vcfSourceRef = 'latest.vcf',
} = {}) {
  if (typeof vcfText !== 'string' || !vcfText.trim()) {
    return {
      phonebookStatus: 'unavailable',
      phonebookSource: null,
      phonebookPeopleCount: 0,
      matchedExisting: [],
      newContacts: [],
      ambiguousReview: [],
      pendingContacts: extracted.map((c) => ({ ...c, status: 'pending_phonebook' })),
      newContactsVcard3: '',
    };
  }
  const index = buildPhonebookIndex(vcfText, vcfSourceRef);
  const outcomes = extracted.map((item, idx) => matchSingleExtracted(item, idx, index));
  const newPeople = outcomes
    .filter((o) => o.status === 'new_contact')
    .map((o, i) => buildNewPersonRecord({ name: o.extractedName, phone: o.phone }, i + 1));

  return {
    phonebookStatus: 'matched',
    phonebookSource: path.basename(String(vcfSourceRef)),
    phonebookPeopleCount: index.peopleCount,
    matchedExisting: outcomes.filter((o) => o.status === 'matched_existing'),
    newContacts: outcomes.filter((o) => o.status === 'new_contact'),
    ambiguousReview: outcomes.filter((o) => o.status === 'ambiguous_review'),
    pendingContacts: [],
    newContactsVcard3: toVcard3(newPeople),
  };
}

function maskTokenIfSecret(token) {
  if (token.startsWith('@') && token.length > 2) return '[معرف محجوب]';
  if (token.includes('@') && token.includes('.')) return '[بريد محجوب]';
  const digits = token.replaceAll(/\D/g, '');
  if (digits.length >= 10 && digits.length <= 15) return '[رقم محجوب]';
  return token;
}

function maskPhoneSpan(span) {
  const digits = span.replaceAll(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15 ? ' [رقم محجوب] ' : span;
}

function replacePhoneSpans(ascii) {
  const parts = [];
  let i = 0;
  while (i < ascii.length) {
    const spanMode = isPhoneSpanChar(ascii[i]);
    let j = i + 1;
    while (j < ascii.length && isPhoneSpanChar(ascii[j]) === spanMode) j += 1;
    const chunk = ascii.slice(i, j);
    parts.push(spanMode ? maskPhoneSpan(chunk) : chunk);
    i = j;
  }
  return parts.join('');
}

/** حجب أي أرقام هاتفية أو بريد قبل تكوين مسودة بطاقة المكتب العامة (خطي O(N)). */
export function maskForPublicCard(text) {
  const ascii = toAsciiDigits(cleanBidiControls(String(text || '')));
  return replacePhoneSpans(ascii)
    .split(/\s+/)
    .filter(Boolean)
    .map(maskTokenIfSecret)
    .join(' ')
    .trim();
}

function resolveIntakeKind(isRequest, isOffer) {
  if (isRequest) return 'request';
  if (isOffer) return 'offer';
  return 'note';
}

function collectSignals(rawText, hasPhotos) {
  const text = cleanBidiControls(String(rawText || ''));
  const ascii = toAsciiDigits(text);
  const inNasrCity = includesAny(text, NASR_CITY_TERMS);
  const mentionsOut = includesAny(text, OUT_OF_SCOPE_TERMS);
  const reqCue = includesAny(text, REQUEST_CUES);
  const strongOff = includesAny(text, STRONG_OFFER_CUES);
  const isRequest = reqCue && !strongOff;
  const propertyType = detectPropertyType(text);
  const hasPrice = detectPrice(ascii);
  const offCue = strongOff || (!isRequest && includesAny(text, DEAL_OFFER_WORDS));
  const isOffer = offCue || (!isRequest && Boolean(propertyType && hasPrice));
  const isRent = includesAny(text, RENT_CUES);
  const isSale = includesAny(text, SALE_CUES);
  let dealMode = null;
  if (isRent) dealMode = 'إيجار';
  else if (isSale || isOffer) dealMode = 'بيع';
  return {
    inNasrCity,
    outOfScopeOnly: mentionsOut && !inNasrCity,
    kind: resolveIntakeKind(isRequest, isOffer),
    dealMode,
    hasExplicitDealMode: isRent || isSale,
    propertyType,
    hasArea: AREA_RE.test(ascii),
    hasPrice,
    hasFloor: includesAny(ascii, FLOOR_TERMS),
    hasFinish: includesAny(text, FINISH_TERMS),
    hasFurnishing: includesAny(text, FURNISHED_TERMS),
    hasPhotos: Boolean(hasPhotos),
  };
}

function missingListingFields(sig) {
  const checks = [
    [!sig.propertyType, 'property_type'],
    [!sig.inNasrCity, 'location_nasr_city'],
    [!sig.hasArea, 'area'],
    [!sig.hasFloor, 'floor'],
    [!sig.hasFinish, 'finishing'],
    [!sig.hasPrice, 'price'],
    [sig.dealMode === 'إيجار' && !sig.hasFurnishing, 'furnishing'],
    [!sig.hasPhotos, 'photos'],
  ];
  return checks.filter(([cond]) => cond).map(([, field]) => field);
}

function missingRequestFields(sig) {
  const checks = [
    [!sig.propertyType, 'property_type'],
    [!sig.inNasrCity, 'location_nasr_city'],
    [!sig.hasExplicitDealMode, 'deal_mode'],
    [!sig.hasPrice, 'budget'],
  ];
  return checks.filter(([cond]) => cond).map(([, field]) => field);
}

function chooseTrack(sig, { cardNeeded, siteRequestAllowed }) {
  if (sig.outOfScopeOnly) {
    return { track: 'out_of_scope', missingForSite: ['out_of_nasr_city_scope'] };
  }
  if (sig.kind === 'offer') {
    const missing = missingListingFields(sig);
    if (missing.length === 0) {
      return {
        track: cardNeeded === false ? 'site_listing' : 'listing_and_card',
        missingForSite: [],
      };
    }
    return { track: 'desk_card_only', missingForSite: missing };
  }
  if (sig.kind === 'request') {
    const missing = missingRequestFields(sig);
    if (missing.length === 0 && siteRequestAllowed !== false) {
      return { track: 'site_request_and_card', missingForSite: [] };
    }
    return { track: 'desk_card_only', missingForSite: missing };
  }
  return { track: 'desk_card_only', missingForSite: ['not_a_structured_listing_or_request'] };
}

function resolveCardCategory(kind) {
  if (kind === 'request') return 'طلب';
  if (kind === 'offer') return 'عرض';
  return 'متابعة';
}

function buildDraftDeskCard(rawText, sig, { id, at, link }) {
  const safeText = maskForPublicCard(rawText).slice(0, 320);
  if (!safeText) return null;
  const card = {
    id: String(id || `draft-${at}`),
    at,
    tone: 'info',
    cat: resolveCardCategory(sig.kind),
    text: safeText,
    ...(typeof link === 'string' && link.startsWith('https://') ? { link } : {}),
  };
  const errors = validateCard(card);
  return errors.length === 0 ? card : null;
}

/** تأهيل الرسالة الخام أو الطلب الجديد لأحد المسارات الخمسة المنفذة (الأربعة داخل النطاق + خارج النطاق) وفق دستور 1.5 §15-11 (حفظًا لـ1.4 §15-11) وD-06. */
export function qualifyIntake(rawText, {
  hasPhotos = false,
  cardNeeded = true,
  siteRequestAllowed = true,
  id = '',
  at = toCairoDayKey(new Date()),
  link = '',
} = {}) {
  const signals = collectSignals(rawText, hasPhotos);
  const { track, missingForSite } = chooseTrack(signals, { cardNeeded, siteRequestAllowed });
  const includesCard = track === 'desk_card_only'
    || track === 'listing_and_card'
    || track === 'site_request_and_card';
  const draftCard = includesCard
    ? buildDraftDeskCard(rawText, signals, { id: id || `a-${at}-draft001`, at, link })
    : null;

  return {
    track,
    trackLabelAr: TRACK_LABELS_AR[track],
    kind: signals.kind,
    dealMode: signals.dealMode,
    signals,
    missingForSite,
    draftCard,
  };
}

/** نقطة الدخول الموحّدة: تأهيل رباعي + استخلاص ومضاهاة العملاء بآخر دفتر هاتف (.vcf). */
export function triageRawMessage({
  rawText = '',
  chatTitle = '',
  senderHint = '',
  hasPhotos = false,
  cardNeeded = true,
  siteRequestAllowed = true,
  vcfPath = '',
  vcfText = null,
  vcfSourceRef = '',
  officePhones = DEFAULT_OFFICE_PHONES,
  at = toCairoDayKey(new Date()),
} = {}) {
  let resolvedVcfText = vcfText;
  let resolvedVcfRef = vcfSourceRef || 'inline.vcf';
  if (resolvedVcfText === null && vcfPath) {
    const latest = pickLatestVcf(vcfPath);
    if (latest) {
      resolvedVcfText = readVcfFile(latest);
      resolvedVcfRef = latest;
    }
  }
  const qualification = qualifyIntake(rawText, { hasPhotos, cardNeeded, siteRequestAllowed, at });
  const extracted = extractContactsFromRaw(rawText, { chatTitle, senderHint, officePhones });
  const contacts = matchAgainstLatestPhonebook(extracted, {
    vcfText: resolvedVcfText,
    vcfSourceRef: resolvedVcfRef,
  });
  return {
    qualification,
    contacts,
    raw_retained: false,
    raw_text_stored: false,
  };
}

const CLI_STRING_FLAGS = {
  '--text': 'text',
  '--file': 'file',
  '--title': 'title',
  '--sender': 'sender',
  '--vcf': 'vcf',
  '--out': 'out',
};

function parseCliArgs(argv) {
  const opts = {
    text: '',
    file: '',
    title: '',
    sender: '',
    images: 0,
    noCard: false,
    vcf: '',
    out: '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const strKey = CLI_STRING_FLAGS[arg];
    if (strKey) opts[strKey] = String(argv[++i] || '');
    else if (arg === '--images') opts.images = Number(argv[++i] || 0);
    else if (arg === '--no-card') opts.noCard = true;
    else throw new Error(`unknown-arg:${arg}`);
  }
  return opts;
}

function runCli() {
  const opts = parseCliArgs(process.argv.slice(2));
  const rawText = opts.file ? fs.readFileSync(opts.file, 'utf8') : opts.text;
  if (!rawText.trim()) {
    throw new Error('Pass --text "<message>" or --file <path> [--vcf <vcf-file-or-dir>] [--images N] [--out <outside-repo.json>]');
  }
  const result = triageRawMessage({
    rawText,
    chatTitle: opts.title,
    senderHint: opts.sender,
    hasPhotos: opts.images > 0,
    cardNeeded: !opts.noCard,
    vcfPath: opts.vcf,
  });
  if (opts.out) {
    assertOutDirOutsideRepo(path.dirname(path.resolve(opts.out)));
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(opts.out, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  }
  process.stdout.write(`${JSON.stringify({
    track: result.qualification.track,
    trackLabelAr: result.qualification.trackLabelAr,
    kind: result.qualification.kind,
    missingForSite: result.qualification.missingForSite,
    phonebookStatus: result.contacts.phonebookStatus,
    phonebookSource: result.contacts.phonebookSource,
    matchedExistingCount: result.contacts.matchedExisting.length,
    newContactsCount: result.contacts.newContacts.length,
    ambiguousReviewCount: result.contacts.ambiguousReview.length,
    pendingContactsCount: result.contacts.pendingContacts.length,
    wroteFullResultTo: opts.out ? path.resolve(opts.out) : null,
  }, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli();
}
