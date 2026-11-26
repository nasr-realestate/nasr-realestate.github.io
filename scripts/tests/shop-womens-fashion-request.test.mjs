import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadProperty, verifyFile } from '../audio/produce-audio-ad.mjs';

const slug = 'request-shop-rent-womens-fashion-abbas-elakkad-60-80m-2026-11-23';
const source = '_requests/2026-11-23-shop-rent-womens-fashion-abbas-elakkad-60-80m.md';
const log = JSON.parse(fs.readFileSync('_data/audio_voice_log.json', 'utf8'));
const entry = log.entries.find((e) => e.slug === slug);
// The seven-day cleanup removes request pages, not their registered MP3 archives.
const request = fs.existsSync(source) ? loadProperty(source)
  : { rel: source, slug, data: entry?.publishedRequest };

test('fashion shop request states priorities and a conditional budget, not an available listing', () => {
  assert.ok(request.data, 'keep an archival snapshot after the seven-day cleanup');
  const d = request.data;
  assert.equal(d.date, '2026-11-23');
  assert.equal(d.layout, 'request_page');
  assert.equal(d.property_type, 'shop');
  assert.equal(d.area_min, 60);
  assert.match(d.title, /60–80م/);
  assert.equal(d.budget_num, 130000);
  assert.match(d.budget, /حتى 130,000.*للموقع المناسب/);
  const text = [d.description, ...(d.requirements || [])].join('\n');
  assert.match(text, /أرضي/);
  assert.match(text, /العبايات وفساتين السهرة/);
  assert.match(text, /واجهة واضحة وحركة مشاة/);
  for (const street of ['عباس العقاد الرئيسي', 'حسنين هيكل', 'البطراوي', 'جنينة مول', 'مكرم عبيد', 'مصطفى النحاس']) {
    assert.ok(text.includes(street), `missing ${street}`);
  }
  assert.ok(text.indexOf('عباس العقاد الرئيسي') < text.indexOf('حسنين هيكل'), 'Abbas El Akkad has priority');
  assert.match(text, /اللوكيشن/);
  assert.match(text, /العمولة/);
  assert.match(text, /إذا كان الموقع يستحق/);
  assert.doesNotMatch(text, /180\s*(?:م|متر)|99[،,]?000/, 'do not promote the unverified 180m / 99k lead');
  if (fs.existsSync(source)) {
    const body = fs.readFileSync(source, 'utf8');
    assert.match(body, /طلب بحث عن محل.*ليس إعلانًا عن محل متاح/);
    assert.match(body, /توافر المحل قبل ترتيب أي معاينة/);
    assert.doesNotMatch(body, /\d{11,13}/, 'do not expose private client contact information');
  }
});

test('fashion shop request audio is registered, measured and follows the original reference band', () => {
  assert.ok(entry, 'audio production log entry');
  assert.equal(entry.propertySource, source);
  assert.equal(entry.audioFile, `assets/audio/requests/${slug}.mp3`);
  assert.equal(request.data.audio_ad, true);
  assert.equal(request.data.audio_file, `/${entry.audioFile}`);
  assert.equal(entry.voiceId, 'voice-05');
  assert.equal(entry.voiceIdPersistent, false);
  assert.equal(entry.auditionRounds, 2);
  assert.equal(entry.approval, 'measured-pass');
  assert.equal(entry.ownerOverride, false);
  assert.equal(entry.classification, 'compatible-with-reference');
  assert.ok(entry.speakerCosineToReference >= entry.sameVoiceBandP5);
  assert.equal(entry.retiresWithRequest, true);
  const check = verifyFile(entry.audioFile, request.data.audio_script);
  assert.deepEqual(check.problems, []);
  assert.equal(check.sha256, entry.sha256);
  assert.equal(request.data.audio_duration, `${Math.ceil(check.durationSeconds)} ثانية`);
  assert.ok(check.durationSeconds <= 29, 'new audio stays in the target duration band');
});
