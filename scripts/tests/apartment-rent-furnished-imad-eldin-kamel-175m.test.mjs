import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';
import { verifyFile } from '../audio/produce-audio-ad.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SLUG = 'apartment-rent-furnished-imad-eldin-kamel-175m';
const SOURCE = `_properties/2026-12-21-${SLUG}.md`;
const AUDIO = `assets/audio/properties/${SLUG}.mp3`;
const VIDEO = `assets/video/properties/${SLUG}.mp4`;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel));
const text = (rel) => read(rel).toString('utf8');
const json = (rel) => JSON.parse(text(rel));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const { data } = parseFrontMatter(text(SOURCE));
const PHOTOS = [data.image_file, data.image_2, data.image_3, data.image_4];

test('الإعلان للإيجار المفروش فقط، بمعلومات المالك دون مواصفات أو سعر بيع مختلق', () => {
  const property = normalizeProperty(data, SLUG);
  assert.equal(data.category, 'apartments-rent');
  assert.equal(property.transaction, 'rent');
  assert.equal(property.priceNumeric, 25_000);
  assert.equal(property.priceIsMonthly, true);
  assert.equal(property.areaNumeric, 175);
  assert.equal(data.floor, 'الدور الرابع');
  assert.equal(data.furnished, true);
  assert.equal(property.status, 'needs_confirmation');
  assert.equal(data.roomsNumeric, undefined);
  assert.equal(data.bathsNumeric, undefined);
  assert.doesNotMatch([data.title, data.price, data.description, data.audio_script].join(' '), /6\s*مليون|6,000,000|6000000/);
});

test('الصور الأربع فريدة من المرفقات، ولها مشتقات العرض والملصق', () => {
  assert.equal(PHOTOS.length, 4);
  assert.equal(new Set(PHOTOS).size, 4);
  assert.deepEqual(data.video_images.split(','), PHOTOS);
  for (const name of PHOTOS) {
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
  const dims = text('_data/image_dims.yml');
  for (const name of PHOTOS) assert.ok(dims.includes(`"${name.slice(0, -5)}":`));
  const og = read(`assets/img/properties/og/${SLUG}.jpg`);
  assert.deepEqual([...og.subarray(0, 3)], [0xff, 0xd8, 0xff]);
});

test('التعليق الصوتي مطابق للمواصفة ومسجّل بموافقة الاختيار داخل الجلسة', () => {
  assert.equal(data.audio_ad, true);
  assert.equal(data.audio_file, `/${AUDIO}`);
  assert.equal(data.audio_duration, '24 ثانية');
  assert.match(data.audio_script, /الإيجار خمسة وعشرين ألف جنيه شهريًا/);
  const verified = verifyFile(path.join(ROOT, AUDIO), data.audio_script);
  assert.deepEqual(verified.problems, []);
  const entry = json('_data/audio_voice_log.json').entries.find((item) => item.slug === SLUG);
  assert.ok(entry);
  assert.equal(entry.sha256, verified.sha256);
  assert.equal(entry.voiceId, 'voice-08');
  assert.equal(entry.approval, 'owner-in-session');
  assert.equal(entry.classification, 'possible-deviation-review');
  assert.equal(entry.speakerCosineToReference, 0.9324);
});

test('فيديو العقار MP4 يستخدم اللقطات الأربع والصوت المعتمد ويظهر على صفحة العقار', () => {
  assert.equal(data.video_file, `/${VIDEO}`);
  const video = read(VIDEO);
  assert.ok(video.length > 800_000 && video.length < 3_000_000);
  assert.equal(video.toString('ascii', 4, 8), 'ftyp');
  assert.ok(video.includes(Buffer.from('avc1')));
  assert.ok(video.includes(Buffer.from('mp4a')));
  const facets = json('_data/listing_facets.json');
  assert.equal(facets.catalog.order[0], SLUG);
  assert.deepEqual(facets.listings[SLUG].video_images, PHOTOS);
  assert.equal(facets.listings[SLUG].video, `/${VIDEO}?v=${hash(video).slice(0, 8)}`);
  const api = json(`api/properties/${SLUG}.json`).property;
  assert.equal(api.transaction, 'rent');
  assert.equal(api.priceNumeric, 25_000);
  assert.equal(api.furnished, 'furnished');
});
