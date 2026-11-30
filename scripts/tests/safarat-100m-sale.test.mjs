// Guard for the single-photo, audio-only listing: public facts remain attributed and private material stays out.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { loadProperties } from '../lib/properties.mjs';
import { verifyFile } from '../audio/produce-audio-ad.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const slug = 'apartment-sale-safarat-100m';
const source = `_properties/2026-11-23-${slug}.md`;
const audio = `assets/audio/properties/${slug}.mp3`;
const image = 'safarat-100m.webp';
const read = (rel) => fs.readFileSync(path.join(ROOT, rel));
const text = (rel) => read(rel).toString('utf8');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const raw = text(source);
const data = parseFrontMatter(raw).data;

test('sale listing retains supplied area/price as unconfirmed asking facts, never personal contact details', () => {
  const row = loadProperties(path.join(ROOT, '_properties')).find((p) => p.slug === slug);
  assert.ok(row);
  assert.equal(data.id, 'safarat-100m');
  assert.equal(data.date, '2026-11-23T12:30:00Z');
  assert.equal(data.category, 'apartments');
  assert.equal(row.propertyType, 'apartment');
  assert.equal(row.transaction, 'sale');
  assert.equal(row.priceNumeric, 3_800_000);
  assert.equal(row.areaNumeric, 100);
  assert.equal(row.status, 'needs_confirmation');
  assert.equal(row.availability_status, 'needs_confirmation');
  assert.equal(data.availability_confirmed_at, undefined);
  assert.equal(row.roomsNumeric, null);
  assert.equal(row.bathsNumeric, null);
  assert.match(data.location, /حي السفارات.*مدينة نصر/);
  assert.match(data.floor, /الدور الثاني.*مصعد/);
  assert.match(data.finish, /بورسلين.*البيانات المرسلة/);
  assert.match(raw, /السعر.*يُرجى|السعر.*يرجى/i);
  assert.match(raw, /التوافر.*المعاينة/);
  assert.doesNotMatch(raw, /\b(?:010|011|012|015)\d{8}\b|\+20\s*1\d{9}/);
  assert.doesNotMatch(raw, /(?:مدام|الأستاذ|أستاذة)\s+[\u0621-\u064a]{3,}/);
  assert.doesNotMatch(raw, /docs\/listing-drafts|drive\.google\.com|رقم العمارة|مصر للتعمير/);
});

test('one supplied living-room photo only, no gallery/video or other private originals', () => {
  assert.equal(data.image_file, image);
  for (let i = 2; i <= 6; i++) assert.equal(data[`image_${i}`], undefined);
  assert.equal(data.video_file, undefined);
  assert.equal(data.video_images, undefined);
  for (const rel of [
    `assets/img/properties/${image}`,
    'assets/img/properties/safarat-100m-800w.webp',
    `assets/img/properties/cards/${image}`,
  ]) {
    const bytes = read(rel);
    assert.ok(bytes.length > 1000, rel);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal(hash(read(`assets/img/properties/${image}`)),
    '6f90193dfed85d1ebcdb4a9151d7f8163396806b2ae872226ad6fb70af16ed19');
  const og = read('assets/img/properties/og/safarat-100m.jpg');
  assert.equal(data.image, '/assets/img/properties/og/safarat-100m.jpg');
  assert.equal(og.subarray(0, 2).toString('hex'), 'ffd8');
  assert.ok(og.length > 10_000);
  assert.match(text('_data/image_dims.yml'), /"safarat-100m": \{w: 1280, h: 960\}/);
  const facets = JSON.parse(text('_data/listing_facets.json'));
  assert.equal(facets.listings[slug].in_area, true);
  assert.equal(facets.listings[slug].video, undefined);
  assert.equal(facets.listings[slug].card_image, `/assets/img/properties/cards/${image}`);
});

test('new audio is independent and fully registered; source hash matches public AI outputs', () => {
  assert.equal(data.audio_ad, true);
  assert.equal(data.audio_file, `/${audio}`);
  assert.equal(data.audio_duration, '29 ثانية');
  const media = verifyFile(path.join(ROOT, audio), data.audio_script);
  assert.deepEqual(media.problems, []);
  const log = JSON.parse(text('_data/audio_voice_log.json'));
  const entry = log.entries.find((e) => e.slug === slug);
  assert.ok(entry);
  assert.equal(entry.sha256, hash(read(audio)));
  assert.equal(entry.voiceId, 'voice-13');
  assert.equal(entry.approval, 'owner-in-session');
  assert.equal(entry.classification, 'possible-deviation-review');
  assert.equal(entry.ownerOverride, false);
  const feed = JSON.parse(text('ai-feed.json'));
  const listing = feed.properties.find((p) => p.slug === slug);
  assert.ok(listing);
  assert.equal(feed.total_count, fs.readdirSync(path.join(ROOT, '_properties')).filter((f) => f.endsWith('.md')).length);
  assert.equal(listing.source_path, source);
  assert.equal(listing.source_sha256, hash(read(source)));
  assert.equal(listing.availability_status, 'needs_confirmation');
  assert.equal(listing.roomsNumeric, null);
  assert.equal(listing.bathsNumeric, null);
  const api = JSON.parse(text(`api/properties/${slug}.json`)).property;
  assert.equal(api.audioFile, `/${audio}`);
  assert.equal(api.status, 'needs_confirmation');
});
