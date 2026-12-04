// Guard for the single-photo, audio-only sale listing sourced from the owner's photo and Nourhan's messages.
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
const slug = 'apartment-sale-moez-eldawla-92m';
const id = 'moez-eldawla-92m';
const source = `_properties/2026-11-23-${slug}.md`;
const image = `${id}.webp`;
const audio = `assets/audio/properties/${slug}.mp3`;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel));
const text = (rel) => read(rel).toString('utf8');
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const data = parseFrontMatter(text(source)).data;
const facets = JSON.parse(text('_data/listing_facets.json'));

test('شقة معز الدولة: مساحة وسعر طلب ودور ومصعد وفق المعلنة، بلا تقسيم/أثاث/توافر مُختلق', () => {
  const row = loadProperties(path.join(ROOT, '_properties')).find((p) => p.slug === slug);
  assert.ok(row);
  assert.equal(data.category, 'apartments');
  assert.equal(data.id, id);
  assert.equal(row.propertyType, 'apartment');
  assert.equal(row.transaction, 'sale');
  assert.equal(row.priceNumeric, 2_700_000);
  assert.equal(row.areaNumeric, 92);
  assert.equal(row.status, 'needs_confirmation');
  assert.equal(row.availability_status, 'needs_confirmation');
  assert.equal(data.availability_confirmed_at, undefined);
  assert.equal(data.rooms, undefined);
  assert.equal(data.roomsNumeric, undefined);
  assert.equal(data.bathrooms, undefined);
  assert.equal(data.bathsNumeric, undefined);
  assert.equal(data.furnished, undefined);
  assert.equal(row.furnished, null);
  assert.match(data.location, /معز الدولة.*مكرم عبيد/);
  assert.match(data.floor, /الدور الرابع.*أسانسير/);
  assert.match(text(source), /واجهة رئيسية على.*شارع معز الدولة/);
  assert.match(text(source), /السعر المطلوب 2,700,000 جنيه/);
  assert.match(text(source), /الأثاث في الصورة لا يعني أنه مشمول في البيع/);
  assert.match(text(source), /لا تُظهر الواجهة الخارجية/);
  assert.equal(facets.listings[slug].in_area, true);
  assert.equal(facets.listings[slug].type, 'apartment');
  assert.equal(facets.listings[slug].furnished, null);
  assert.equal(facets.listings[slug].elite, undefined);
});

test('صورة واحدة من داخل الوحدة ومشتقاتها فقط؛ لا صور واجهة أو فيديو', () => {
  // SHA-256 of the owner-supplied JPEG outside Git: ebe0eb1d3c11e94cc11448d5ffbc3ed80bd0988b3ad7d2d99669cb23e5ae4312.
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
  assert.equal(hash(read(`assets/img/properties/${image}`)),
    '10b586bfe0fcb97051e63e0647874a74c293291a6a8f8eafdb57e25cfa089dce');
  assert.match(text('_data/image_dims.yml'), /"moez-eldawla-92m": \{w: 960, h: 1280\}/);
  assert.equal(data.image, `/assets/img/properties/og/${id}.jpg`);
  assert.equal(hash(read(data.image.slice(1))),
    '5b29de10fbab71952a78c0776a69e30dfabb6a507aa1753d6893485a0e19eefd');
  assert.equal(data.video_images, undefined);
  assert.equal(data.video_file, undefined);
  assert.equal(facets.listings[slug].video, undefined);
  assert.equal(facets.listings[slug].video_images, undefined);
  assert.ok(!fs.existsSync(path.join(ROOT, `assets/video/properties/${slug}.mp4`)));
  assert.ok(!fs.existsSync(path.join(ROOT, `assets/video/preview/${slug}.mp4`)));
});

test('الإعلان الصوتي للشقة مستقل، صحيح النص والسعر، ومقيد دون ادعاء استنساخ صوت المالك', () => {
  assert.equal(data.audio_ad, true);
  assert.equal(data.audio_file, `/${audio}`);
  assert.equal(data.audio_duration, '27 ثانية');
  assert.match(data.audio_script, /اتنين وتسعين متر/);
  assert.match(data.audio_script, /السعر المطلوب اتنين مليون وسبعمية ألف جنيه/);
  assert.match(data.audio_script, /تفاصيل التقسيم والأثاث والتوافر محتاجة تأكيد/);
  assert.match(data.audio_script, /واتساب سمسار طلبك/);
  const check = verifyFile(path.join(ROOT, audio), data.audio_script);
  assert.deepEqual(check.problems, []);
  assert.ok(check.durationSeconds >= 18 && check.durationSeconds < 29);
  const entry = JSON.parse(text('_data/audio_voice_log.json')).entries.find((e) => e.slug === slug);
  assert.ok(entry);
  assert.equal(entry.audioFile, audio);
  assert.equal(entry.sha256, check.sha256);
  assert.equal(entry.script, data.audio_script);
  assert.equal(entry.approval, 'owner-in-session');
  assert.match(entry.approvalReason, /وافق المالك صراحةً على نشر عرض الشقة بالصوت المرفق/);
  assert.equal(entry.ownerOverride, false);
  assert.equal(entry.classification, 'compatible-with-reference');
  assert.ok(entry.speakerCosineToReference >= SPEC.identityBand.thresholds.identicalVoice);
  assert.match(entry.note, /not a clone of the owner voice/);
});

test('فهرسة الشقة لا تملأ غرفًا أو حمامات أو توافرًا، وتصنيف مزامنة D1 لا يُشغّلها', () => {
  const feed = JSON.parse(text('ai-feed.json'));
  const record = feed.properties.find((p) => p.slug === slug);
  assert.equal(feed.total_count, fs.readdirSync(path.join(ROOT, '_properties')).filter((f) => f.endsWith('.md')).length);
  assert.equal(record.source_path, source);
  assert.equal(record.source_sha256, hash(read(source)));
  assert.equal(record.priceNumeric, 2_700_000);
  assert.equal(record.areaNumeric, 92);
  assert.equal(record.roomsNumeric, null);
  assert.equal(record.bathsNumeric, null);
  assert.equal(record.furnished, '');
  assert.equal(record.availability_status, 'needs_confirmation');
  assert.equal(record.scope, 'city');
  const api = JSON.parse(text(`api/properties/${slug}.json`)).property;
  assert.equal(api.audioFile, `/${audio}`);
  assert.equal(api.furnished, null);
  assert.equal(api.status, 'needs_confirmation');
  assert.equal(api.roomsNumeric, null);
  assert.equal(api.bathsNumeric, null);
  assert.ok(facets.catalog.order.includes(slug));

  const wfPath = '.github/workflows/deploy-properties-sync.yml';
  const afterWorkflow = text(wfPath);
  // القائمة تُضاف إليها الوحدات الجديدة في نهايتها — الموضع ليس شرطًا (2026-12-04).
  assert.match(afterWorkflow, /IN_SCOPE_IDS: \"[^\"\n]*,moez-eldawla-92m(?:,[^\"\n]*)?\"/);
  const beforeWorkflow = afterWorkflow.replace(',moez-eldawla-92m', '');
  assert.notEqual(beforeWorkflow, afterWorkflow);
  assert.equal(decide({
    event: 'push', files: [wfPath, source], beforeWorkflow, afterWorkflow,
  }), 'skip', 'تصنيف الوحدة لا يسمح بتشغيل مزامنة D1 الإنتاجية');
});
