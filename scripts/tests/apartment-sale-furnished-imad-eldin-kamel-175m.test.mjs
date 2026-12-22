import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ID = 'apartment-sale-furnished-imad-eldin-kamel-175m';
const SOURCE = `_properties/2026-12-21-${ID}.md`;
const RENT_ID = 'apartment-rent-furnished-imad-eldin-kamel-175m';
const text = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const { data } = parseFrontMatter(text(SOURCE));

test('عرض البيع منفصل عن الإيجار، بسعر معلن كتقدير سوقي لا كتقييم رسمي', () => {
  const property = normalizeProperty(data, ID);
  assert.equal(data.id, ID);
  assert.equal(property.transaction, 'sale');
  assert.equal(data.category, 'apartments');
  assert.equal(property.priceNumeric, 5_000_000);
  assert.match(data.price, /استرشادي قابل للتفاوض/);
  assert.equal(property.areaNumeric, 175);
  assert.equal(data.floor, 'الدور الرابع');
  assert.equal(data.furnished, true);
  assert.equal(property.status, 'needs_confirmation');
  assert.equal(data.roomsNumeric, undefined);
  assert.equal(data.bathsNumeric, undefined);
  assert.equal(property.priceIsMonthly, false);
  assert.ok(fs.existsSync(path.join(ROOT, `_properties/2026-12-21-${RENT_ID}.md`)));
});

test('لإعلان البيع صوت مقيد ومجتاز لقياس بصمة المرجع', () => {
  assert.equal(data.audio_ad, true);
  const audioFile = data.audio_file?.replace(/^\//, '');
  assert.equal(audioFile, `assets/audio/properties/${ID}.mp3`);
  assert.equal(data.audio_duration, '27 ثانية');
  assert.ok(data.audio_script.length > 80);
  const audio = fs.readFileSync(path.join(ROOT, audioFile));
  const log = JSON.parse(text('_data/audio_voice_log.json'));
  const entry = log.entries.find((item) => item.audioFile === audioFile);
  assert.ok(entry, 'يجب تسجيل الصوت في سجل الإنتاج');
  assert.equal(entry.bytes, audio.length);
  assert.match(entry.sha256, /^[0-9a-f]{64}$/);
  assert.equal(entry.classification, 'compatible-with-reference');
  assert.ok(entry.speakerCosineToReference >= 0.9351);
  assert.equal(entry.voiceIdScope, 'session-local');
  assert.equal(entry.voiceIdPersistent, false);
});

test('يستخدم صورة مطبخ مختلفة كصورة رئيسية، بلا فيديو أو ملفات فيديو مولّدة', () => {
  assert.equal(data.image_file, 'apartment-rent-furnished-imad-eldin-kamel-175m-kitchen.webp');
  assert.notEqual(data.image_file, `apartment-rent-furnished-imad-eldin-kamel-175m.webp`);
  const images = [data.image_file, data.image_2, data.image_3, data.image_4];
  assert.equal(new Set(images).size, images.length);
  for (const name of images) {
    const image = fs.readFileSync(path.join(ROOT, 'assets/img/properties', name));
    assert.ok(image.length > 1000, name);
    assert.equal(image.toString('ascii', 0, 4), 'RIFF', name);
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', name);
  }
  assert.equal(Object.hasOwn(data, 'video_file'), false);
  assert.equal(Object.hasOwn(data, 'video_images'), false);
  assert.equal(fs.existsSync(path.join(ROOT, `assets/video/properties/${ID}.mp4`)), false);
});

test('يدخل فهرس شقق البيع مع بقاء فيديو العرض فارغًا', () => {
  const facets = JSON.parse(text('_data/listing_facets.json'));
  const listing = facets.listings[ID];
  assert.ok(listing);
  assert.equal(listing.deal, 'sale');
  assert.equal(listing.price, 5_000_000);
  assert.equal(listing.area, 175);
  assert.ok(listing.segments.includes('apartments-for-sale'));
  assert.equal(listing.video, undefined);
  assert.equal(listing.video_images, undefined);
  assert.equal(facets.catalog.order[0], RENT_ID);
  assert.equal(facets.catalog.order[1], ID);
  const api = JSON.parse(text(`api/properties/${ID}.json`)).property;
  assert.equal(api.transaction, 'sale');
  assert.equal(api.priceNumeric, 5_000_000);
  assert.equal(api.imageFile, data.image_file);
  assert.ok(JSON.parse(text('api/properties.json')).properties.some((item) => item.slug === ID));
  assert.match(text('sitemap.txt'), new RegExp(`/properties/${ID}/`));
});
