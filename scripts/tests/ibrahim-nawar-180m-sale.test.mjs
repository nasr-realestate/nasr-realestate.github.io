// حارس إعلان شقة إبراهيم نوار: تفاصيل المالك المنشورة والصور والفهرسة داخل مدينة نصر.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadProperties } from '../lib/properties.mjs';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { verifyFile, SPEC } from '../audio/produce-audio-ad.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLUG = 'ibrahim-nawar-180m-furnished';
const SOURCE = '_properties/2026-11-23-apartment-sale-ibrahim-nawar-180m.md';
const photoNames = [
  'Ibrahim-Nawar-Balcony-180m.webp',
  'Ibrahim-Nawar-Living-180m.webp',
  'Ibrahim-Nawar-Twin-Bedroom-180m.webp',
  'Ibrahim-Nawar-Kitchen-180m.webp',
  'Ibrahim-Nawar-Bathroom-180m.webp',
  'Ibrahim-Nawar-Building-180m.webp',
];
const videoScenes = photoNames.slice(0, 5);
const rejectedPhoto = 'Ibrahim-Nawar-Bedroom-180m.webp'; // الصورة ذات التلفزيون والسرير ليست من الشقة

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('إبراهيم نوار: السعر والمواصفات والفرش دون ادعاء قانوني أو خصوصية المالك', () => {
  const unit = loadProperties(path.join(ROOT, '_properties')).find((p) => p.slug === SLUG);
  assert.ok(unit);
  assert.equal(unit.source_path, SOURCE);
  assert.equal(unit.transaction, 'sale');
  assert.equal(unit.propertyType, 'apartment');
  assert.equal(unit.priceNumeric, 8_850_000);
  assert.equal(unit.areaNumeric, 180);
  assert.equal(unit.roomsNumeric, 3);
  assert.equal(unit.bathsNumeric, 3);
  assert.equal(unit.furnished, 'furnished');
  assert.equal(unit.availability_status, 'needs_confirmation');
  const source = read(SOURCE);
  assert.match(source, /الدور الثامن/);
  assert.match(source, /2 أسانسير/);
  assert.match(source, /الاستلام فوري/);
  assert.doesNotMatch(source, /ريسبشن|شهر عقاري|قابل للتفاوض|عمولة/);
});

test('إبراهيم نوار: الصور المنشورة والفهارس تشير إلى نفس العرض داخل النطاق', () => {
  const src = read(SOURCE);
  for (const [index, name] of photoNames.entries()) {
    const field = index === 0 ? 'image_file' : `image_${index + 1}`;
    assert.ok(src.includes(`${field}: "${name}"`), `الصورة غير مرتبطة بحقل ${field}`);
    for (const relative of [
      `assets/img/properties/${name}`,
      `assets/img/properties/${name.replace('.webp', '-800w.webp')}`,
      `assets/img/properties/cards/${name}`,
    ]) {
      assert.ok(fs.existsSync(path.join(ROOT, relative)), relative);
    }
  }
  assert.equal(new Set(photoNames.map((name) =>
    createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'assets/img/properties', name))).digest('hex'))).size,
  6, 'صور الشقة والعمارة الست مختلفة، ولا تُحسب نسخ cards/800w كمشاهد جديدة');
  assert.ok(!src.includes(rejectedPhoto), 'صورة التلفزيون والسرير ليست للشقة ولا يجوز ربطها بالإعلان');
  for (const relative of [
    `assets/img/properties/${rejectedPhoto}`,
    `assets/img/properties/${rejectedPhoto.replace('.webp', '-800w.webp')}`,
    `assets/img/properties/cards/${rejectedPhoto}`,
  ]) assert.ok(!fs.existsSync(path.join(ROOT, relative)), `الصورة الخاطئة لا تزال موجودة: ${relative}`);
  assert.ok(!read('_data/image_dims.yml').includes(rejectedPhoto.replace('.webp', '')));
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/img/properties/og/Ibrahim-Nawar-Balcony-180m.jpg')));
  assert.ok(read('_layouts/property_page.html').includes('page.image_6'), 'الصورة السادسة لا تظهر في صفحة العرض');

  const facets = JSON.parse(read('_data/listing_facets.json'));
  assert.equal(facets.listings[SLUG].in_area, true);
  assert.equal(facets.listings[SLUG].furnished, 'furnished');
  assert.ok(facets.catalog.order.includes(SLUG));
  const feed = JSON.parse(read('ai-feed.json'));
  const entry = feed.properties.find((p) => p.slug === SLUG);
  assert.equal(entry.source_path, SOURCE);
  assert.equal(entry.priceNumeric, 8_850_000);
  assert.equal(entry.scope, 'city');
  assert.equal(entry.furnished, 'furnished');
  const publicEntry = JSON.parse(read(`api/properties/${SLUG}.json`));
  assert.equal(publicEntry.property.url, entry.url);
  assert.equal(publicEntry.property.audioFile, `/assets/audio/properties/${SLUG}.mp3`);
});

test('إبراهيم نوار: الإعلان الصوتي موثّق ومدته سليمة وسعره الأصلي دون تبديل', () => {
  const source = read(SOURCE);
  assert.match(source, /^audio_ad: true$/m);
  assert.match(source, new RegExp(`^audio_file: "/assets/audio/properties/${SLUG}\\.mp3"$`, 'm'));
  assert.match(source, /^audio_duration: "27 ثانية"$/m);
  assert.match(source, /السعر تمانية مليون وتمانمية وخمسين ألف جنيه/);
  const mp3 = `assets/audio/properties/${SLUG}.mp3`;
  const script = parseFrontMatter(source).data.audio_script;
  const check = verifyFile(path.join(ROOT, mp3), script);
  assert.deepEqual(check.problems, []);
  assert.ok(check.durationSeconds >= 18 && check.durationSeconds < 30);
  const record = JSON.parse(read('_data/audio_voice_log.json')).entries.find((e) => e.slug === SLUG);
  assert.equal(record.audioFile, mp3);
  assert.equal(record.sha256, check.sha256);
  assert.ok(record.speakerCosineToReference >= SPEC.identityBand.thresholds.identicalVoice);
  assert.equal(record.classification, 'compatible-with-reference');
  assert.equal(record.approval, 'owner-in-session', 'المالك وافق بعد سماع البديل قبل استبدال الصوت المنشور');
  assert.equal(record.replacesPublishedFile, true, 'استبدال ملف منشور يجب أن يحمل أثرًا صريحًا');
  assert.equal(record.originalSha256BeforeReplacement,
    '4c91f99df6e9b9c1d021e66e7593f7c6f5a0ed33fb107e9c56be6f125ac50574');
  assert.match(record.voiceId, /voice-02.*voice-03/, 'قاعدة الصوت وعينة الإصلاح موثقتان دون ادعاء صوت واحد');
});

test('إبراهيم نوار: خمس لقطات للشقة في الفيديو + الواجهة باقية في صفحة العرض', () => {
  const data = parseFrontMatter(read(SOURCE)).data;
  assert.deepEqual(data.video_images.split(',').map((name) => name.trim()), videoScenes);
  assert.equal(videoScenes.length, 5);
  assert.equal(data.image_6, photoNames[5], 'واجهة العمارة تبقى الصورة السادسة في الصفحة، لا في الفيديو');
  assert.ok(!videoScenes.includes(data.image_6), 'واجهة العمارة لا تحلّ محلّ صور الشقة الخمس');
  assert.equal(data.image_4, 'Ibrahim-Nawar-Kitchen-180m.webp', 'صورة المطبخ الجديدة تحل محل الصورة الخاطئة');
  assert.ok(!videoScenes.includes(rejectedPhoto));
  assert.deepEqual(JSON.parse(read('_data/listing_facets.json')).listings[SLUG].video_images, videoScenes);
  for (const name of videoScenes) {
    assert.ok(photoNames.includes(name), `لقطة ليست من صور الوحدة: ${name}`);
  }
  assert.equal(data.priceNumeric, 8_850_000);
  const script = read('scripts/audio/make-listing-video.py');
  assert.match(script, /select_scenes\(L\)/);
  assert.match(script, /xfade=transition=fade/);
});

test('إبراهيم نوار: الفيديو بصوت وصورة حقيقيين ومربوط بمعرض النخبة وصفحة الفيديو', () => {
  const mp4 = fs.readFileSync(path.join(ROOT, 'assets/video/preview', `${SLUG}.mp4`));
  assert.ok(mp4.length > 100_000, 'فيديو شبه فارغ');
  assert.equal(mp4.subarray(4, 8).toString('ascii'), 'ftyp');
  assert.ok(mp4.includes(Buffer.from('avc1')), 'مسار الصورة غير موجود');
  assert.ok(mp4.includes(Buffer.from('mp4a')), 'مسار الصوت غير موجود');
  const fingerprint = createHash('sha256').update(mp4).digest('hex').slice(0, 8);
  const videoUrl = `/assets/video/preview/${SLUG}.mp4?v=${fingerprint}`;
  assert.ok(read('luxury-gallery.html').includes(videoUrl), 'فيديو معرض النخبة غير مرتبط');
  assert.ok(read('video-preview.html').includes(videoUrl), 'بطاقة صفحة الفيديو غير مرتبطة');
  assert.ok(read('video-preview.html').includes(`'/properties/${SLUG}/'`));
});

test('إبراهيم نوار: بطاقة الفيديو تعرض الخمس لقطات ولا تكتفي بملصق البلكونة', () => {
  const page = read('video-preview.html');
  assert.ok(page.includes(`<div class="vp-card" id="vp-${SLUG}">`), 'رابط مباشر لبطاقة الفيديو مفقود');
  const card = page.split(/<div class="vp-card" id="vp-[a-z0-9-]+">/)
    .find((section) => section.includes(`/assets/video/preview/${SLUG}.mp4`));
  assert.ok(card, 'فيديو الشقة لا يظهر في صفحة الفيديو');
  assert.match(card, /<video controls preload="none" playsinline/);
  assert.ok(card.includes(`poster="{{ '/assets/img/properties/${videoScenes[1].replace('.webp', '-800w.webp')}'`), 'صورة المعاينة يجب أن تكون من الشقة بنسخة ملائمة للهاتف');
  assert.match(card, /<div class="vp-scenes"/);
  assert.ok(card.indexOf('class="vp-scenes"') < card.indexOf('<video'), 'الصور الخمس ينبغي أن تظهر قبل المشغّل على الهاتف');
  assert.match(card, /٥ لقطات للشقة في الفيديو/);
  const thumbnailNames = [...card.matchAll(/<img src="\{\{ '\/assets\/img\/properties\/(Ibrahim-Nawar-[a-zA-Z-]+-180m)-192w\.webp'/g)]
    .map((m) => `${m[1]}.webp`);
  assert.deepEqual(thumbnailNames, videoScenes, 'الصور المصغّرة الصغيرة يجب أن تطابق ترتيب لقطات الفيديو');
  assert.ok(!card.includes(rejectedPhoto.replace('.webp', '')));
  assert.match(read('assets/css/route-videopreview.min.css'), /vp-scene-strip/);
});
