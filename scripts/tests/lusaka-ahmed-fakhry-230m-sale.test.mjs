// Regression guard for the owner-confirmed Lusaka 230m sale listing, its selected voice,
// five real images, generated catalog records and on-demand five-scene video.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { loadProperties } from '../lib/properties.mjs';
import { verifyFile } from '../audio/produce-audio-ad.mjs';
import { decide } from '../properties-sync-deploy-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const slug = 'apartment-sale-lusaka-ahmed-fakhry-230m';
const id = 'lusaka-ahmed-fakhry-230m';
const source = `_properties/2026-11-30-${slug}.md`;
const audio = `assets/audio/properties/${slug}.mp3`;
const video = `assets/video/preview/${slug}.mp4`;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel));
const text = (rel) => read(rel).toString('utf8');
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const { data } = parseFrontMatter(text(source));
const properties = loadProperties(path.join(ROOT, '_properties'));
const row = properties.find((p) => p.slug === slug);
const facets = JSON.parse(text('_data/listing_facets.json'));

 test('شقة لوساكا: حقائق السعر والمواصفات والموقف القانوني كما وردت، بلا تأكيد توافر غير موثق', () => {
  assert.ok(row);
  assert.equal(data.id, id);
  assert.equal(data.category, 'apartments');
  assert.equal(row.transaction, 'sale');
  assert.equal(row.propertyType, 'apartment');
  assert.equal(data.priceNumeric, 8_000_000);
  assert.equal(data.areaNumeric, 230);
  assert.equal(data.roomsNumeric, 3);
  assert.equal(data.bathsNumeric, 2);
  assert.equal(data.floor, 'الدور الرابع — بحري');
  assert.equal(data.finish, 'لوكس');
  assert.match(data.location, /شارع لوساكا.*أحمد فخري.*مدينة نصر/);
  assert.match(data.extra_details, /ريسبشن 5 قطع/);
  assert.match(data.extra_details, /أسانسيران/);
  assert.match(data.extra_details, /المبنى من التسعينات/);
  assert.match(data.extra_details, /مسجلة شهر عقاري وصحة توقيع/);
  assert.equal(data.status, 'available');
  assert.equal(row.availability_status, 'needs_confirmation');
  assert.equal(row.last_confirmed_at, null);
  assert.equal(data.description, data.meta_description);
  assert.equal(facets.listings[slug].in_area, true);
  assert.equal(facets.listings[slug].elite, true);
});

test('الصور الخمس المعتمدة لها مشتقات الموقع والفيديو والملصق، وصورة OG حقيقية', () => {
  const names = [data.image_file, data.image_2, data.image_3, data.image_4, data.image_5];
  assert.equal(names.length, 5);
  assert.equal(new Set(names).size, 5);
  assert.deepEqual(data.video_images.split(','), names);
  for (const name of names) {
    for (const rel of [
      `assets/img/properties/${name}`,
      `assets/img/properties/${name.replace('.webp', '-800w.webp')}`,
      `assets/img/properties/${name.replace('.webp', '-192w.webp')}`,
      `assets/img/properties/cards/${name}`,
    ]) {
      const bytes = read(rel);
      assert.ok(bytes.length > 1000, rel);
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', rel);
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', rel);
    }
  }
  assert.equal(data.image, `/assets/img/properties/og/${id}.jpg`);
  const og = read(data.image.slice(1));
  assert.ok(og.length > 1000);
  assert.deepEqual([...og.subarray(0, 3)], [0xff, 0xd8, 0xff]);
});

test('إعلان voice-04 مطابق للمواصفة ومقيد ببصمة الصوت وموافقة الاختيار داخل الجلسة', () => {
  assert.equal(data.audio_ad, true);
  assert.equal(data.audio_file, `/${audio}`);
  assert.equal(data.audio_duration, '26 ثانية');
  assert.match(data.audio_script, /السعر تمانية مليون جنيه قابل للتفاوض/);
  assert.match(data.audio_script, /واتساب سمسار طلبك/);
  const check = verifyFile(path.join(ROOT, audio), data.audio_script);
  assert.deepEqual(check.problems, []);
  assert.equal(check.durationSeconds, 25.224);
  const entry = JSON.parse(text('_data/audio_voice_log.json')).entries.find((e) => e.slug === slug);
  assert.ok(entry);
  assert.equal(entry.sha256, check.sha256);
  assert.equal(entry.voiceId, 'voice-04');
  assert.equal(entry.approval, 'owner-in-session');
  assert.equal(entry.classification, 'possible-deviation-review');
  assert.equal(entry.speakerCosineToReference, 0.9278);
  assert.equal(entry.voiceIdPersistent, false);
});

test('الكتالوج المشتق ينشر العرض أولًا، والصوت والفيديو والصور متطابقة في المراجع', () => {
  const feed = JSON.parse(text('ai-feed.json'));
  const item = feed.properties.find((p) => p.slug === slug);
  assert.ok(item);
  assert.equal(feed.total_count, properties.length);
  assert.equal(item.source_path, source);
  assert.equal(item.source_sha256, hash(read(source)));
  assert.equal(item.availability_status, 'needs_confirmation');
  assert.equal(item.scope, 'city');
  const api = JSON.parse(text(`api/properties/${slug}.json`)).property;
  assert.equal(api.audioFile, `/${audio}`);
  assert.equal(api.priceNumeric, 8_000_000);
  assert.equal(api.areaNumeric, 230);
  assert.equal(facets.catalog.order[0], 'apartment-rent-sixth-district-260m');
  assert.equal(facets.catalog.order[1], slug);
  assert.deepEqual(facets.listings[slug].video_images, data.video_images.split(','));
  assert.match(facets.listings[slug].video, /^\/assets\/video\/preview\/.*\?v=[a-f0-9]{8}$/);
  const videoBytes = read(video);
  assert.ok(videoBytes.length > 100_000);
  assert.equal(videoBytes.toString('ascii', 4, 8), 'ftyp');
  assert.match(text('video-preview.html'), new RegExp(`vp-${slug}`));
  assert.match(text('luxury-gallery.html'), new RegExp(`/properties/${slug}/`));

  const workflowPath = '.github/workflows/deploy-properties-sync.yml';
  const afterWorkflow = text(workflowPath);
  const inScope = afterWorkflow.match(/IN_SCOPE_IDS: "([^"]+)"/)?.[1].split(',') || [];
  assert.ok(inScope.includes(id));
  const beforeWorkflow = afterWorkflow.replace(',lusaka-ahmed-fakhry-230m', '');
  assert.notEqual(beforeWorkflow, afterWorkflow);
  assert.equal(decide({ event: 'push', files: [workflowPath, source], beforeWorkflow, afterWorkflow }), 'skip',
    'تغيير التصنيف لا يشغّل مزامنة D1 إنتاجية من فرع المراجعة');
});
