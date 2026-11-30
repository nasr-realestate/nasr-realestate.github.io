// عرض العيادة العام: السعر المؤكد ونوع الوحدة وصورها وصوتها/فيديوها المنفصلان عن البروفة الخاصة.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { loadProperties } from '../lib/properties.mjs';
import { buildListingFacets } from '../lib/listing-facets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const slug = 'clinic-sale-anwar-elmofty-146m';
const publicVideo = `/assets/video/properties/${slug}.mp4`;
const publicAudio = `/assets/audio/properties/${slug}.mp3`;
const propertyPath = `_properties/2026-11-23-${slug}.md`;
const read = (name) => fs.readFileSync(path.join(ROOT, name));
const text = (name) => read(name).toString('utf8');
const raw = text(propertyPath);
const { data } = parseFrontMatter(raw);
const property = loadProperties(path.join(ROOT, '_properties')).find((p) => p.slug === slug);
const facets = buildListingFacets(ROOT);
const photos = [data.image_file, data.image_2, data.image_3, data.image_4, data.image_5];

test('السعر ٦٫٥ مليون، النوع عيادة لا شقة، ومواصفات المالكة مُميَّزة عن التحقق', () => {
  assert.ok(property);
  assert.equal(data.layout, 'property_page');
  assert.equal(data.category, 'clinic');
  assert.equal(property.propertyType, 'clinic');
  assert.equal(property.transaction, 'sale');
  assert.equal(property.priceNumeric, 6_500_000);
  assert.match(data.price, /6,500,000/);
  assert.equal(property.areaNumeric, 146);
  assert.equal(property.roomsNumeric, 6);
  assert.equal(property.bathsNumeric, 2);
  assert.equal(property.status, 'needs_confirmation');
  assert.equal(property.availability_status, 'needs_confirmation');
  assert.equal(data.availability_confirmed_at, undefined);
  assert.match(raw, /بحسب إفادة المالكة/);
  assert.match(raw, /لم نراجع مستندات الترخيص/);
  assert.match(raw, /تواصل مع طارق/);
  assert.doesNotMatch(raw, /شقة|6,300,000|٦[،٫.]٣|010\d{8}|011\d{8}|012\d{8}|015\d{8}/);
  assert.doesNotMatch(raw, /docs\/private-previews|deliverables\/|audio-review\/|audio-drafts\/|video-preview\.mp4/);
  assert.equal(facets.listings[slug].type, 'clinic');
  assert.equal(facets.listings[slug].in_area, true);
  assert.equal(facets.listings[slug].elite, undefined);
  assert.deepEqual(facets.listings[slug].related, [], 'لا تُعرض شقق سكنية كعقارات مشابهة للعيادة');
});

test('الصور الخمس أصلية مسجّلة من الإعلان ومشتقاتها موجودة، وصورة مشاركة عامة', () => {
  assert.equal(new Set(photos).size, 5);
  assert.equal(data.video_images, photos.join(','));
  assert.ok(photos.every((p) => /^clinic-anwar-elmofty-[a-z-]+\.webp$/.test(p)));
  for (const name of photos) {
    const stem = name.replace(/\.webp$/, '');
    for (const variant of [name, `${stem}-800w.webp`, `${stem}-192w.webp`, `cards/${name}`]) {
      const bytes = read(`assets/img/properties/${variant}`);
      assert.ok(bytes.length > 1000, variant);
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', variant);
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', variant);
    }
    assert.match(text('_data/image_dims.yml'), new RegExp(`"${stem}": \\{w: 960, h: 1280\\}`));
  }
  const ogPath = `assets/img/properties/og/${slug}.jpg`;
  assert.equal(data.image, `/${ogPath}`);
  assert.equal(read(ogPath).subarray(0, 2).toString('hex'), 'ffd8');
  assert.ok(read(ogPath).length > 10_000);
});

test('فيديو العيادة: إخراج مولّد النخبة نفسه مع MP4 عام وصوت إعلانها المعتمد', () => {
  assert.equal(data.video_file, publicVideo);
  assert.equal(data.audio_file, publicAudio);
  assert.equal(data.audio_ad, true);
  assert.equal(data.audio_duration, '27 ثانية');
  assert.match(data.audio_script, /ستة مليون وخمسمية ألف جنيه/);
  assert.match(data.audio_script, /ترخيص الاستخدام لازم يتراجعوا بالمستندات/);
  assert.ok(read(publicAudio.slice(1)).length > 80_000);
  const bytes = read(publicVideo.slice(1));
  assert.ok(bytes.length > 100_000);
  for (const marker of ['ftyp', 'moov', 'mdat', 'avc1', 'mp4a']) {
    assert.ok(bytes.includes(Buffer.from(marker)), `MP4 ينقص ${marker}`);
  }
  const mvhd = bytes.indexOf(Buffer.from('mvhd'));
  assert.ok(mvhd > 0);
  const scale = bytes.readUInt32BE(mvhd + 16);
  const seconds = bytes.readUInt32BE(mvhd + 20) / scale;
  assert.ok(seconds > 26.2 && seconds < 26.7, `فيديو النخبة لا يطابق مدة التعليق: ${seconds}`);
  // avc1 الأول في ftyp علامة دعم الترميز؛ الثاني في stsd هو مقاس الفيديو الفعلي.
  const avc1 = bytes.indexOf(Buffer.from('avc1'), 32);
  assert.ok(avc1 > 32, 'مدخل عينة الفيديو H.264 مفقود');
  assert.equal(bytes.readUInt16BE(avc1 + 28), 480, 'عرض فيديو النخبة المرجعي');
  assert.equal(bytes.readUInt16BE(avc1 + 30), 854, 'ارتفاع فيديو النخبة المرجعي');
  const videoHash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 8);
  assert.equal(facets.listings[slug].video, `${publicVideo}?v=${videoHash}`);
  assert.deepEqual(facets.listings[slug].video_images, photos);
  assert.equal(facets.listings[slug].card_image, `/assets/img/properties/cards/${photos[0]}`);
  const script = text('scripts/video/make-clinic-sale-video.py');
  assert.match(script, /scripts\/audio\/make-listing-video\.py/, 'يجب استخدام مولّد فيديوهات النخبة الفعلي');
  assert.match(script, /sha256\(audio\.read_bytes\(\)\)/, 'الصوت المعتمد لا يُستبدل بصمت');
  assert.doesNotMatch(script, /--music|docs\/private-previews\/|deliverables\/|audio-review\/|audio-drafts\//);
  const renderer = text('scripts/audio/make-listing-video.py');
  assert.match(renderer, /L\.get\('category'\) == 'clinic'[\s\S]*?يُراجع التوافر والترخيص/);
  assert.match(renderer, /t = f'عيادة \{deal\}'/, 'لا تُصنّف العيادة شقة على الشاشة');
});

test('الفهارس والبحث تظهر العيادة بفلتر مستقل ولا تنسبها إلى المكاتب أو الشقق', () => {
  const feed = JSON.parse(text('ai-feed.json'));
  const record = feed.properties.find((u) => u.slug === slug);
  assert.equal(feed.total_count, fs.readdirSync(path.join(ROOT, '_properties')).filter((f) => f.endsWith('.md')).length);
  assert.equal(record.propertyType, 'clinic');
  assert.equal(record.priceNumeric, 6_500_000);
  assert.equal(record.availability_status, 'needs_confirmation');
  const apiRecord = JSON.parse(text(`api/properties/${slug}.json`)).property;
  assert.equal(apiRecord.status, 'needs_confirmation');
  assert.equal(facets.catalog.order.includes(slug), true);
  assert.match(text('_includes/catalog-body.html'), /data-type="clinic"[^>]*>[^\n]*عيادات/);
  assert.match(text('assets/js/catalog.js'), /clinic: \['clinic'\]/);
  assert.match(text('_includes/schema-property.html'), /if page.category == 'clinic'[\s\S]*?"@type": "CommercialProperty"/);
  const layout = text('_layouts/property_page.html');
  assert.match(layout, /if page.category == 'clinic' and related_filtered.size == 0[\s\S]*?لا توجد عيادات مشابهة منشورة/);
  assert.match(layout, /if page.category == 'clinic'[^\n]*لم نراجع مستندات الملكية أو ترخيص/);
});
