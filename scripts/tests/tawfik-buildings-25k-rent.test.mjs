// Tests: شقة مفروشة للإيجار بعمارات التوفيق — أمام عمارة الوزراء (2026-11-21)
//
// السياق: المالك أرسل تفاصيل الإعلان مكتوبة + صورة واحدة، وطلب النشر فورًا
// على «قالب وطريقة نشر الموقع».
//
// هذا الملف يثبّت الحد الفاصل الذي رسّخه المالك في #255/#256:
//   كل ما يُنشر يجب أن يكون مما قاله المالك حرفيًا، وما لم يُقل يبقى غائبًا.
// ما لم يُقل هنا: المساحة، التشطيب، الأسانسير، عدد الأدوار، سند الملكية.
//
// يغطي:
//   • البيانات الحقيقية (25,000 · غرفتان · حمام · الدور الأول فوق الأرضي · بحري)
//   • غياب المساحة المُختلقة (areaNumeric: 0 → يُصنَّف «بيانات ناقصة» لا يُكتب في D1)
//   • قالب الموقع المعياري (القسم 3 × 3، 6 بنود، تنبيه واحد)
//   • الصوت مُقيَّد فوق حد الهوية ومُقاس بـ cos >= 0.9351
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLUG = 'apartment-rent-tawfik-buildings-25k';
const FILE = `_properties/2026-11-21-${SLUG}.md`;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));

const { data, content } = parseFrontMatter(read(FILE));

test('tawfik 25k: كل رقم منشور هو ما قاله المالك، والمساحة غائبة لا مُختلقة', () => {
  assert.equal(data.slug, SLUG);
  assert.equal(data.id, 'tawfik-buildings-25k');
  assert.equal(data.category, 'apartments-rent');
  assert.equal(data.layout, 'property_page');
  assert.equal(data.priceNumeric, 25_000);
  assert.equal(data.priceIsMonthly, undefined);
  assert.match(String(data.price), /25,000/);
  assert.equal(data.roomsNumeric, 2);
  assert.equal(data.bathsNumeric, 1);
  assert.match(String(data.floor), /الأول فوق الأرضي/);
  assert.match(String(data.rooms), /غرفتان|2 غرف/);
  assert.equal(data.furnished, true);

  // ★ الحد الفاصل: المساحة لم تُذكر في إعلان المالك — لا تُخترع ولا تُقدَّر.
  assert.equal(data.areaNumeric, 0, 'areaNumeric يجب أن يبقى 0 — المساحة غير معلنة');
  assert.match(String(data.area), /يحدد|تُحدد|عند المعاينة/);
  assert.doesNotMatch(content, /\d+\s*متر مربع/, 'لا مساحة مُختلقة في متن الصفحة');

  // ما لم يُقل لا يُكتب
  assert.equal(data.finish, undefined, 'التشطيب لم يُذكر — لا يُخترع');
  assert.equal(data.year_built, undefined);
  assert.equal(data.lat, undefined);
  assert.equal(data.lng, undefined);
});

test('tawfik 25k: الصورة الواحدة المعلنة فقط — لا صور مُستعارة', () => {
  assert.equal(data.image_file, 'tawfik-buildings-rent-25k.webp');
  assert.equal(data.image, '/assets/img/properties/og/tawfik-buildings-rent-25k.jpg');
  for (const key of ['image_2', 'image_3', 'image_4', 'image_5']) {
    assert.equal(data[key], undefined, `${key}: لا تُضاف صورة لم يرسلها المالك`);
  }
  assert.doesNotMatch(content, /بقية صور|فور وصولها/, 'لا وعد بصور قادمة');
});

test('tawfik 25k: يتبع قالب العروض المنشور بلا إضافات مُختلقة', () => {
  for (const cls of [
    'property-detail-wrapper', 'property-main-hero', 'main-stats-card', 'stat-box',
    'detail-section', 'detail-title', 'detail-text', 'technical-specs', 'spec-item',
    'features-columns', 'features-list', 'final-payment-alert',
  ]) {
    assert.match(content, new RegExp(`class="[^"]*\\b${cls}\\b`), `كتلة القالب مفقودة: ${cls}`);
  }
  for (const foreign of ['property-description-section', 'highlight-box', 'specs-grid', 'features-section', 'property-summary']) {
    assert.doesNotMatch(content, new RegExp(`\\b${foreign}\\b`), `كتلة غير معيارية: ${foreign}`);
  }
  assert.equal([...content.matchAll(/<div class="spec-item">/g)].length, 6, 'عدد spec-item');
  assert.equal([...content.matchAll(/<li>/g)].length, 6, 'عدد عناصر features-list');
  assert.equal([...content.matchAll(/class="final-payment-alert/g)].length, 1, 'تنبيه نهائي واحد');
  // كل الأيقونات المستخدمة موجودة في الخط الفرعي (perf-assets يفحص هذا كذلك)
  const subset = read('assets/css/fa-subset.css');
  for (const icon of new Set([...content.matchAll(/fa-[a-z0-9-]+/g)].map((m) => m[0]))) {
    assert.ok(subset.includes(`.${icon}`), `أيقونة غير مدعومة في fa-subset.css: ${icon}`);
  }
});

test('tawfik 25k: نسخ الصور موجودة بأبعاد المعالجة القياسية', () => {
  const dims = read('_data/image_dims.yml');
  assert.match(dims, /"tawfik-buildings-rent-25k":\s*\{w:\s*1024,\s*h:\s*768\}/);
  for (const rel of [
    'assets/img/properties/tawfik-buildings-rent-25k.webp',
    'assets/img/properties/tawfik-buildings-rent-25k-800w.webp',
    'assets/img/properties/cards/tawfik-buildings-rent-25k.webp',
    'assets/img/properties/og/tawfik-buildings-rent-25k.jpg',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `نسخة مفقودة: ${rel}`);
  }
  // OG هي صيغة معاينة واتساب (≈1.91:1) وبسقف الحجم نفسه الذي يفرضه بقية الموقع
  const og = fs.statSync(path.join(ROOT, 'assets/img/properties/og/tawfik-buildings-rent-25k.jpg'));
  assert.ok(og.size <= 80 * 1024, `OG أثقل من السقف: ${og.size}`);
});

test('tawfik 25k: النموذج الموحّد يصنّفها إيجار شقة داخل مدينة نصر بلا مساحة', () => {
  const norm = normalizeProperty(data, SLUG);
  assert.equal(norm.transaction, 'rent');
  assert.equal(norm.propertyType, 'apartment');
  assert.equal(norm.priceIsMonthly, true);
  assert.equal(norm.priceNumeric, 25_000);
  assert.equal(norm.areaNumeric, null);
  assert.equal(norm.roomsNumeric, 2);
  assert.equal(norm.bathsNumeric, 1);
  assert.equal(norm.furnished, 'furnished');
  // تاريخ النشر ليس تاريخ تحقق
  assert.equal(norm.availability_status, 'needs_confirmation');
  assert.equal(norm.last_confirmed_at, null);

  const facets = json('_data/listing_facets.json');
  const facet = facets.listings[SLUG];
  assert.ok(facet, 'العرض مدرج في _data/listing_facets.json');
  assert.equal(facet.in_area, true);
  assert.equal(facet.deal, 'rent');
  assert.equal(facet.type, 'apartment');
  assert.equal(facet.price, 25_000);
  assert.equal(facet.area, null);
  assert.equal(facet.card_image, `/assets/img/properties/cards/tawfik-buildings-rent-25k.webp`);
  assert.ok(facets.catalog.order.includes(SLUG), 'العرض داخل ترتيب المعرض');
});

test('tawfik 25k: طبقة الذكاء تعلن السعر والفرش بلا مساحة مُختلقة', () => {
  const feed = json('ai-feed.json');
  const item = feed.properties.find((p) => p.slug === SLUG);
  assert.ok(item, 'العرض في ai-feed.json');
  assert.equal(item.priceNumeric, 25_000);
  assert.equal(item.areaNumeric, null);
  assert.equal(item.roomsNumeric, 2);
  assert.equal(item.bathsNumeric, 1);
  assert.equal(item.transaction, 'rent');
  assert.match(item.description, /عمارات التوفيق/);
  assert.match(item.description, /عمارة الوزراء/);
  assert.match(item.description, /25,000/);
  assert.doesNotMatch(item.description, /\d+\s*متر/, 'لا مساحة في الوصف');

  const doc = json(`api/properties/${SLUG}.json`);
  assert.equal(doc.property.priceNumeric, 25_000);
  assert.equal(doc.property.bathsNumeric, 1);

  const shortlist = json('shortlist.json');
  // الفهرس يستخدم slug في حقل id (نفس نمط mostafa-nahas-main-25k المنشور)
  const row = shortlist.properties.find((p) => p.id === SLUG);
  assert.ok(row, 'العرض في فهرس الترشيح');
  assert.equal(row.p, 25_000);
  assert.equal(row.r, 2);
  assert.equal(row.b, 1);
  assert.equal(row.tx, 'rent');
  assert.equal(row.f, 1, 'مفروشة — العلم f مرفوع');
  // بلا مساحة معلنة: حقل a غائب لا صفرًا
  assert.equal(row.a, undefined, 'لا مساحة في فهرس الترشيح — غياب لا صفر');
});

test('tawfik 25k: الإعلان الصوتي فوق حد الهوية ومُقيَّد في السجل', () => {
  const spec = json('_data/voice_identity.json');
  const log = json('_data/audio_voice_log.json');
  const entry = log.entries.find((e) => e.slug === SLUG);
  assert.ok(entry, 'الملف الصوتي مُقيَّد في _data/audio_voice_log.json');
  assert.equal(entry.origin, 'produced-under-spec');
  assert.equal(entry.script, data.audio_script);
  assert.equal(entry.audioFile, `assets/audio/properties/${SLUG}.mp3`);
  assert.equal(data.audio_file, `/assets/audio/properties/${SLUG}.mp3`);
  assert.equal(entry.durationLabel, data.audio_duration);
  assert.ok(entry.durationSeconds <= spec.encoding.maxDurationSeconds);
  assert.ok(entry.durationSeconds >= spec.encoding.targetDurationSeconds.min);
  assert.ok(
    entry.speakerCosineToReference >= spec.identityBand.thresholds.identicalVoice,
    `cos=${entry.speakerCosineToReference} تحت حد الهوية`,
  );
  assert.equal(entry.classification, 'compatible-with-reference');

  // النص الصوتي: عامية مصرية، أرقام بالحروف، دعوة واتساب، بلا أسانسير أو مساحة مُختلقة
  assert.doesNotMatch(data.audio_script, /\d/, 'لا أرقام رقمية في النص');
  assert.doesNotMatch(data.audio_script, /أسانسير|متر مربع/, 'لا أسانسير ولا مساحة لم تُقل');
  for (const spoken of ['خمسة وعشرين ألف', 'اتنين غرف', 'بحري', 'المونوريل', 'الأفضلية لأسرة']) {
    assert.ok(data.audio_script.includes(spoken), `مفقود في النص: ${spoken}`);
  }
  assert.ok(data.audio_script.includes('واتساب سمسار طلبك'), 'دعوة واتساب مفقودة');

  const mp3 = path.join(ROOT, 'assets/audio/properties', `${SLUG}.mp3`);
  assert.ok(fs.existsSync(mp3), 'ملف الصوت موجود');
  assert.equal(fs.statSync(mp3).size, entry.bytes);
});
