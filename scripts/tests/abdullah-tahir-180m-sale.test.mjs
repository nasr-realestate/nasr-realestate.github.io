// Guard for the single-photo, audio-advertised sale listing published from the
// owner's photo and WhatsApp confirmation (2026-12-07): عبد الله بن طاهر 180م.
// Mirrors scripts/tests/moez-eldawla-92m-sale.test.mjs — honest-data rules:
// no invented rooms/baths/floor, owner-confirmed availability, unified audio pipeline.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { loadProperties } from '../lib/properties.mjs';
import { verifyFile, SPEC } from '../audio/produce-audio-ad.mjs';
import { decide } from '../properties-sync-deploy-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const slug = 'apartment-sale-abdullah-tahir-180m';
const id = 'abdullah-tahir-180m';
const source = `_properties/2026-12-07-${slug}.md`;
const image = `${id}.webp`;
const audio = `assets/audio/properties/${slug}.mp3`;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel));
const text = (rel) => read(rel).toString('utf8');
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const data = parseFrontMatter(text(source)).data;
const facets = JSON.parse(text('_data/listing_facets.json'));

test('شقة عبد الله بن طاهر: مساحة وسعر وتأكيد توافر من المالكة — بلا غرف أو دور مُختلق', () => {
  const row = loadProperties(path.join(ROOT, '_properties')).find((p) => p.slug === slug);
  assert.ok(row);
  assert.equal(data.category, 'apartments');
  assert.equal(data.id, id);
  assert.equal(row.propertyType, 'apartment');
  assert.equal(row.transaction, 'sale');
  assert.equal(row.priceNumeric, 5_500_000);
  assert.equal(row.areaNumeric, 180);
  assert.equal(data.status, 'available');
  assert.match(String(data.availability_confirmed_at), /^2026-12-07/);
  assert.equal(row.availability_status, 'confirmed_on_date');
  assert.equal(row.last_confirmed_at, '2026-12-07');
  // التفاصيل غير المعروفة لا تُخترَع
  assert.equal(data.rooms, undefined);
  assert.equal(data.roomsNumeric, undefined);
  assert.equal(data.bathrooms, undefined);
  assert.equal(data.bathsNumeric, undefined);
  assert.equal(data.floor, undefined);
  assert.equal(row.furnished, null);
  assert.match(data.location, /عبد الله بن طاهر.*مكرم عبيد/);
  assert.match(text(source), /بناء سنة 2000/);
  assert.match(text(source), /أكدت\s*<strong>المالكة بتاريخ 7 ديسمبر 2026/);
  assert.match(text(source), /لم ترد تفاصيل مؤكدة/);
  assert.match(text(source), /لا تُظهر الواجهة الخارجية/);
  assert.equal(facets.listings[slug].in_area, true);
  assert.equal(facets.listings[slug].type, 'apartment');
  assert.equal(facets.listings[slug].rooms, null);
  assert.equal(facets.listings[slug].baths, null);
  assert.equal(facets.listings[slug].furnished, null);
});

test('صورة واحدة من داخل الشقة ومشتقاتها فقط؛ بلا واجهة أو فيديو', () => {
  assert.equal(data.image_file, image);
  for (let i = 2; i <= 6; i++) assert.equal(data[`image_${i}`], undefined);
  for (const rel of [
    `assets/img/properties/${image}`,
    `assets/img/properties/${id}-800w.webp`,
    `assets/img/properties/cards/${image}`,
  ]) {
    const bytes = read(rel);
    assert.ok(bytes.length > 1000, rel);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  assert.match(text('_data/image_dims.yml'), new RegExp(`"${id}": \\{w: 960, h: 1280\\}`));
  assert.equal(data.image, `/assets/img/properties/og/${id}.jpg`);
  const og = read(data.image.slice(1));
  assert.ok(og.length > 1000);
  assert.equal(og[0], 0xff);
  assert.equal(og[1], 0xd8);
  assert.equal(data.video_images, undefined);
  assert.equal(data.video_file, undefined);
  assert.equal(facets.listings[slug].video, undefined);
  assert.ok(!fs.existsSync(path.join(ROOT, `assets/video/properties/${slug}.mp4`)));
  assert.ok(!fs.existsSync(path.join(ROOT, `assets/video/preview/${slug}.mp4`)));
});

test('الإعلان الصوتي: نص مطابق للمواصفة، ومقيد بموافقة المالك في الجلسة دون ادعاء استنساخ', () => {
  assert.equal(data.audio_ad, true);
  assert.equal(data.audio_file, `/${audio}`);
  assert.equal(data.audio_duration, '25 ثانية');
  assert.match(data.audio_script, /مية وتمانين متر/);
  assert.match(data.audio_script, /السعر خمسة مليون وخمسمية ألف جنيه/);
  assert.match(data.audio_script, /الشقة متاحة من المالكة/);
  assert.match(data.audio_script, /واتساب سمسار طلبك/);
  // عقد نطق المالك2026-12-07: مَكْرَم (الميم مفتوحة لا مُكرَم) · عِبيد (العين مكسورة لا عُبِيد)
  assert.match(data.audio_script, /مَكْرَم عِبيد/);
  assert.doesNotMatch(data.audio_script, /عُبِيد|مُكْرَم|مُكرَم/);
  const check = verifyFile(path.join(ROOT, audio), data.audio_script);
  assert.deepEqual(check.problems, []);
  assert.ok(check.durationSeconds >= 18 && check.durationSeconds < 29);
  const entry = JSON.parse(text('_data/audio_voice_log.json')).entries.find((e) => e.slug === slug);
  assert.ok(entry);
  assert.equal(entry.audioFile, audio);
  assert.equal(entry.sha256, check.sha256);
  assert.equal(entry.script, data.audio_script);
  /* إعادة التوليد بأمر المالك بعد سماعه خطأ النطق (2026-12-07):
     «لا تضم الميم هي مفتوحة» (مَكْرَم) و«العين في عبيد مكسورة وليس مضمومة» (عِبيد). */
  assert.equal(entry.replacesPublishedFile, true);
  assert.equal(entry.originalSha256BeforeReplacement,
    '02b6c1fab26104739e65efd91672830f32f9866f9c0f87b4ae459eae6e511a07');
  assert.match(entry.approvalReason, /أمر المالك صراحةً في جلسة 2026-12-07/);
  assert.match(entry.approvalReason, /العين في عبيد مكسورة وليس مضمومة/);
  assert.equal(entry.ownerOverride, false);
  // cos=0.9507 ≥ حد «نفس الصوت»0.9351 — نشر تلقائي بلا استثناء
  assert.equal(entry.classification, 'compatible-with-reference');
  assert.equal(entry.approval, 'measured-pass');
  assert.ok(entry.speakerCosineToReference >= SPEC.identityBand.thresholds.identicalVoice);
  assert.match(entry.note, /not a clone of the owner voice/);
});

test('الفهرسة والنشر: ترتيب النشر أولاً، وai-feed بتوافر مؤكّد، ومزامنة D1 لا تُشغَّل', () => {
  const feed = JSON.parse(text('ai-feed.json'));
  const record = feed.properties.find((p) => p.slug === slug);
  assert.ok(record);
  assert.equal(feed.total_count, fs.readdirSync(path.join(ROOT, '_properties')).filter((f) => f.endsWith('.md')).length);
  assert.equal(record.source_path, source);
  assert.equal(record.source_sha256, hash(read(source)));
  assert.equal(record.priceNumeric, 5_500_000);
  assert.equal(record.areaNumeric, 180);
  assert.equal(record.roomsNumeric, null);
  assert.equal(record.bathsNumeric, null);
  assert.equal(record.availability_status, 'confirmed_on_date');
  assert.equal(record.scope, 'city');
  const api = JSON.parse(text(`api/properties/${slug}.json`)).property;
  assert.equal(api.audioFile, `/${audio}`);
  assert.equal(api.status, 'available');
  assert.equal(api.roomsNumeric, null);
  assert.equal(api.bathsNumeric, null);
  // قاعدة «العرض الجديد يُسبَّق»: عرضه مُثبَّت في الترتيب المراجع — ومركز الرأس
  // (الأحدث أولًا) تُختبر في listing-facets و catalog-search لأن الأحدث يتغيّر
  // مع كل نشر (2026-12-07: سبقه TBK98م).
  assert.ok(facets.catalog.order.indexOf(slug) > -1);

  const wfPath = '.github/workflows/deploy-properties-sync.yml';
  const afterWorkflow = text(wfPath);
  assert.match(afterWorkflow, /IN_SCOPE_IDS: "[^"\n]*,abdullah-tahir-180m(?:,[^"\n]*)?"/);
  const beforeWorkflow = afterWorkflow.replace(',abdullah-tahir-180m', '');
  assert.notEqual(beforeWorkflow, afterWorkflow);
  assert.equal(decide({
    event: 'push', files: [wfPath, source], beforeWorkflow, afterWorkflow,
  }), 'skip', 'تصنيف الوحدة لا يسمح بتشغيل مزامنة D1 الإنتاجية');
});
