import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadProperty, verifyFile, audioFileFor, checkScript } from '../audio/produce-audio-ad.mjs';

const slug = 'request-shop-rent-womens-fashion-abbas-elakkad-60-80m-2026-11-23';
const source = '_requests/2026-11-23-shop-rent-womens-fashion-abbas-elakkad-60-80m.md';
const log = JSON.parse(fs.readFileSync('_data/audio_voice_log.json', 'utf8'));
const entry = log.entries.find((e) => e.slug === `${slug}-v2`);
const original = log.entries.find((e) => e.slug === slug);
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

test('approved pronunciation uses a new MP3 without changing the original public asset', () => {
  assert.ok(entry && original, 'keep both versions in the production log');
  assert.equal(entry.propertySource, source);
  assert.equal(entry.audioFile, `assets/audio/requests/${slug}-v2.mp3`);
  assert.equal(request.data.audio_ad, true);
  assert.equal(request.data.audio_file, `/${entry.audioFile}`);
  assert.equal(audioFileFor(request), entry.audioFile);
  assert.equal(entry.voiceId, 'voice-05');
  assert.equal(entry.voiceIdPersistent, false);
  assert.equal(entry.approval, 'owner-in-session');
  assert.match(entry.approvalReason, /هيكل وعبيد/);
  assert.equal(entry.ownerOverride, false);
  assert.equal(entry.replacesPublishedFile, false);
  assert.equal(entry.classification, 'compatible-with-reference');
  assert.ok(entry.speakerCosineToReference >= entry.sameVoiceBandP5);
  assert.equal(entry.retiresWithRequest, true);
  assert.equal(entry.supersedesAudioFile, original.audioFile);
  assert.equal(entry.supersedesSha256, original.sha256);
  assert.match(request.data.audio_script, /شارع حسنين هيكل/);
  assert.match(request.data.audio_script, /مكرم عُبِيد/);
  assert.match(request.data.audio_script, /ابعت صورة واضحة للواجهة/);
  assert.doesNotMatch(request.data.audio_script, /ابعت صوره/);
  assert.deepEqual(checkScript(request.data.audio_script, request).errors, []);
  assert.ok(checkScript(request.data.audio_script, { rel: '_properties/x.md' }).errors.length > 0,
    'the landlord-only CTA must not be used for properties');
  const check = verifyFile(entry.audioFile, request.data.audio_script);
  assert.deepEqual(check.problems, []);
  assert.equal(check.sha256, entry.sha256);
  assert.equal(request.data.audio_duration, `${Math.ceil(check.durationSeconds)} ثانية`);
  assert.ok(check.durationSeconds <= 29, 'new audio stays in the target duration band');

  assert.equal(original.audioFile, `assets/audio/requests/${slug}.mp3`);
  assert.equal(original.sha256, 'f385a55c3d918d4442e17f39e0e30c455ecb680c668ad70d4c570f7bbce33dcc');
  assert.equal(original.linkedToPublishedPage, false);
  assert.equal(original.supersededBy, entry.audioFile);
  const preserved = verifyFile(original.audioFile, original.script);
  assert.deepEqual(preserved.problems, []);
  assert.equal(preserved.sha256, original.sha256);
});

test('a request cannot redirect its audio outside its own numbered revisions', () => {
  for (const audio_file of [
    `/assets/audio/requests/${slug}-v1.mp3`,
    `/assets/audio/requests/${slug}-v2.mp3/../wrong.mp3`,
    '/assets/audio/properties/other.mp3',
  ]) {
    const changed = { ...request, data: { ...request.data, audio_file } };
    assert.equal(audioFileFor(changed), `assets/audio/requests/${slug}.mp3`);
  }
});
