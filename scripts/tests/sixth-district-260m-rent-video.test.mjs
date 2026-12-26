import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLUG = 'apartment-rent-sixth-district-260m';
const SOURCE = '_properties/2026-11-30-apartment-rent-sixth-district-260m.md';
const VIDEO = `assets/video/properties/${SLUG}.mp4`;
const PHOTOS = [
  'sixth-district-260m.webp',
  'sixth-district-260m-kitchen.webp',
  'sixth-district-260m-living.webp',
  'sixth-district-260m-lounge.webp',
  'sixth-district-260m-bathroom.webp',
];
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const bytes = (rel) => fs.readFileSync(path.join(ROOT, rel));
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const { data } = parseFrontMatter(read(SOURCE));

test('المنطقة السادسة 260م: الإعلان نخبة والإتاحة غير مؤكدة حتى توثيقها', () => {
  assert.equal(data.slug, SLUG);
  assert.equal(data.elite, true);
  assert.equal(data.status, 'needs_confirmation');
  assert.equal(data.availability_confirmed_at, undefined);

  const property = normalizeProperty(data, SLUG);
  assert.equal(property.transaction, 'rent');
  assert.equal(property.priceNumeric, 30_000);
  assert.equal(property.priceIsMonthly, true);
  assert.equal(property.status, 'needs_confirmation');
  assert.equal(property.availability_status, 'needs_confirmation');
  assert.equal(property.last_confirmed_at, null);

  const api = json(`api/properties/${SLUG}.json`).property;
  assert.equal(api.status, 'needs_confirmation');
  assert.equal(api.availability_status, 'needs_confirmation');
  assert.equal(api.last_confirmed_at, null);

  const publicText = [data.title, data.location, data.description, data.audio_script,
    data.video_contact_text, data.video_title_text].join(' ');
  assert.doesNotMatch(publicText, /(?:\+?20\s*)?01[0125]\d{8}/,
    'لا تنشر أرقام تواصل شخصية');
});

test('المنطقة السادسة 260م: خمس لقطات صحيحة بالترتيب، مع إفصاح الصور القديمة', () => {
  assert.deepEqual(['image_file', 'image_2', 'image_3', 'image_4', 'image_5']
    .map((key) => data[key]), PHOTOS);
  assert.equal(data.image_6, undefined);
  assert.deepEqual(data.video_images.split(',').map((name) => name.trim()), PHOTOS);
  assert.match(data.image_note, /الصور الخمس التُقطت قبل تجديد/);
  assert.equal(data.video_disclaimer, 'تنويه: الصور قبل التجديد');
  assert.equal(data.video_price_text, '30,000 ج.م شهريًا');
  assert.equal(data.video_price_note, 'مفروش · ستة أشهر أو سنة');
  assert.equal(data.video_title_text, 'إيجار قانون جديد · المنطقة السادسة · مدينة نصر');
  assert.equal(data.video_contact_text, 'للتواصل، افتح صفحة العقار');

  const renderer = read('scripts/audio/make-listing-video.py');
  assert.match(renderer, /video_disclaimer/);
  assert.match(renderer, /video_contact_text/);
  assert.match(renderer, /video_price_text/);
  assert.match(renderer, /video_title_text/);
});

test('المنطقة السادسة 260م: فيديو MP4 مضمّن في بيانات النخبة والمعرض', () => {
  const video = bytes(VIDEO);
  assert.ok(video.length > 800_000 && video.length < 2_500_000);
  assert.equal(video.toString('ascii', 4, 8), 'ftyp');
  assert.ok(video.includes(Buffer.from('avc1')), 'مسار الفيديو H.264 موجود');
  assert.ok(video.includes(Buffer.from('mp4a')), 'مسار صوت الإعلان AAC موجود');

  const facets = json('_data/listing_facets.json');
  const listing = facets.listings[SLUG];
  assert.equal(listing.elite, true);
  assert.deepEqual(listing.video_images, PHOTOS);
  const videoUrl = `/assets/video/properties/${SLUG}.mp4?v=${hash(video).slice(0, 8)}`;
  assert.equal(listing.video, videoUrl);
  const gallery = read('luxury-gallery.html');
  assert.ok(gallery.includes(videoUrl));
  assert.ok(gallery.includes(`/properties/${SLUG}/`));
  const schemaText = gallery.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(schemaText, 'بيانات معرض النخبة المنظمة موجودة');
  const schema = JSON.parse(schemaText);
  const item = schema.itemListElement.find((entry) => entry.item.url.endsWith(`/properties/${SLUG}/`));
  assert.ok(item, 'العقار مدرج في Schema.org');
  assert.equal(item.item.offers.availability, undefined,
    'لا يُعلَن InStock قبل توثيق تأكيد المالك');
});
