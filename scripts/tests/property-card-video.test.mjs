// ظهور الفيديو تدريجيًا لملفات العقارات المنشورة فقط — بلا تحميل أو تشغيل تلقائي.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';
import { buildListingFacets, publishedListingVideo } from '../lib/listing-facets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const facets = buildListingFacets(ROOT);
const videos = fs.readdirSync(path.join(ROOT, 'assets/video/preview'))
  .filter((f) => f.endsWith('.mp4')).map((f) => f.replace(/\.mp4$/, ''));
const clinicSlug = 'clinic-sale-anwar-elmofty-146m';
const clinicVideo = `/assets/video/properties/${clinicSlug}.mp4`;
const rentSlug = 'apartment-rent-sixth-district-260m';
const rentVideo = `/assets/video/properties/${rentSlug}.mp4`;
const ninthSlug = 'apartment-sale-ninth-district-mostafa-nahas-170m';
const explicitVideos = new Map([[clinicSlug, clinicVideo], [rentSlug, rentVideo], [ninthSlug, `/assets/video/properties/${ninthSlug}.mp4`], [
  'apartment-rent-furnished-imad-eldin-kamel-175m',
  '/assets/video/properties/apartment-rent-furnished-imad-eldin-kamel-175m.mp4',
]]);
const allVideos = [...videos, ...explicitVideos.keys()];

const engine = new Liquid({ root: path.join(ROOT, '_includes'), extname: '.html',
  dynamicPartials: false, jekyllInclude: true });
engine.registerFilter('relative_url', (url) => url);

function renderCard(slug) {
  return engine.parseAndRender(read('_includes/property-card.html'), {
    site: { data: { listing_facets: facets } },
    include: { prop: { slug, url: `/properties/${slug}/`, title: 'عقار اختبار',
      price: 'السعر المطلوب', location: 'مدينة نصر' } },
  });
}

test('مصدر واحد: ملف MP4 منشور بنفس slug وصورة ملصق حقيقية، مع بصمة محتوى', () => {
  assert.equal(videos.length, 11, 'يشمل فيديو الشقة الجديدة');
  assert.ok(fs.existsSync(path.join(ROOT, clinicVideo.slice(1))), 'فيديو العيادة العام مفقود');
  const listed = Object.entries(facets.listings).filter(([, row]) => row.video)
    .map(([slug]) => slug);
  assert.deepEqual(new Set(listed), new Set(allVideos));
  for (const slug of listed) {
    const row = facets.listings[slug];
    const url = explicitVideos.get(slug) || `/assets/video/preview/${slug}.mp4`;
    const file = path.join(ROOT, url.slice(1));
    const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
    assert.equal(row.video, `${url}?v=${hash}`);
    assert.ok(row.card_image && fs.existsSync(path.join(ROOT, row.card_image.slice(1))), `${slug}: ملصق مفقود`);
  }
  for (const [slug, row] of Object.entries(facets.listings)) {
    if (!allVideos.includes(slug)) assert.equal(row.video, undefined, `${slug}: فيديو وهمي`);
  }
  assert.equal(facets.listings[clinicSlug].type, 'clinic');
  assert.equal(facets.listings[clinicSlug].elite, undefined, 'العيادة ليست شقة نخبة');
});

test('لا يقبل رابط فيديو خاصًا/عشوائيًا أو فيديو بلا صورة', () => {
  assert.throws(() => publishedListingVideo(ROOT, clinicSlug, '/docs/private-previews/clinic-hala-video-preview.mp4', true), /مسار فيديو غير مطابق/);
  assert.throws(() => publishedListingVideo(ROOT, clinicSlug, '/assets/video/properties/other.mp4', true), /مسار فيديو غير مطابق/);
  assert.throws(() => publishedListingVideo(ROOT, clinicSlug, clinicVideo, false), /بلا صورة/);
  assert.throws(() => publishedListingVideo(ROOT, 'missing-clinic', '/assets/video/properties/missing-clinic.mp4', true), /مفقود/);
  assert.equal(publishedListingVideo(ROOT, 'missing-clinic', undefined, true), null);
});

test('بطاقة Liquid: صورة ورابط مستقلان عن مشغّل اختياري، ولا تشغيل تلقائي', async () => {
  const withVideo = await renderCard(videos[0]);
  assert.match(withVideo, /<article class="pl-card" data-slug="/);
  assert.match(withVideo, /<a href="[^\"]+" class="pl-card-main">/);
  assert.match(withVideo, /<\/a>\s*<details class="property-card-video"/);
  assert.match(withVideo, /<summary>[\s\S]*?شاهد الفيديو[\s\S]*?<\/summary>/);
  assert.match(withVideo, /<video controls playsinline preload="none" poster="\/assets\/img\/properties\//);
  assert.match(withVideo, /<source src="\/assets\/video\/preview\/[a-z0-9-]+\.mp4\?v=[a-f0-9]{8}" type="video\/mp4">/);
  assert.doesNotMatch(withVideo, /autoplay/);
  const clinicCard = await renderCard(clinicSlug);
  assert.match(clinicCard, /عيادة للبيع/);
  assert.match(clinicCard, /fa-door-open/);
  assert.match(clinicCard, /<source src="\/assets\/video\/properties\/clinic-sale-anwar-elmofty-146m\.mp4\?v=[a-f0-9]{8}" type="video\/mp4">/);
  assert.doesNotMatch(clinicCard, /شقة|عرض النخبة|autoplay/);
  const rentCard = await renderCard(rentSlug);
  assert.match(rentCard, /<source src="\/assets\/video\/properties\/apartment-rent-sixth-district-260m\.mp4\?v=[a-f0-9]{8}" type="video\/mp4">/);
  assert.match(rentCard, /عرض النخبة/);
  assert.doesNotMatch(rentCard, /01147758857/);
  const withoutVideo = await renderCard('ibrahim-nawara-175m');
  assert.doesNotMatch(withoutVideo, /<details class="property-card-video"|<video/);
});

test('الرئيسية والبحث والصفحة الفردية تستخدم نفس الحقل وتحافظ على الفيديو اختياريًا', () => {
  const home = read('index.html');
  const data = read('assets/data/catalog.json');
  const js = read('assets/js/catalog.js');
  const page = read('_layouts/property_page.html');
  const videoCard = read('_includes/property-card-video.html');
  assert.match(home, /property-card-video\.html video=f\.video poster=f\.card_image/);
  assert.match(home, /<\/a>\s*\{% include property-card-video\.html/);
  assert.match(data, /"v":\{% if _f\.video and _f\.card_image %\}/);
  assert.match(js, /it\.v && it\.i/);
  assert.match(js, /preload="none" poster=/);
  assert.match(js, /<\/a>' \+ video \+ '<\/article>/);
  assert.match(page, /if pf\.video and pf\.image/);
  assert.match(page, /<video controls playsinline preload="none" poster="\{\{ pf\.image \| relative_url \}\}"/);
  assert.match(videoCard, /include\.video and include\.poster/);
  for (const text of [home, js, page, videoCard]) assert.doesNotMatch(text, /<video[^>]*autoplay/);
  assert.match(read('_includes/catalog-body.html'), /listing-card-video\.js/);
  assert.match(home, /listing-card-video\.js/);
  assert.match(read('assets/js/listing-card-video.js'), /pause\(card\)/);
});
