import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { app } from '../../server.js';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';

const slug = 'apartment-sale-hassan-maamoun-220m-rented-2027';
const source = fs.readFileSync(new URL(`../../_properties/2026-10-25-${slug}.md`, import.meta.url), 'utf8');
const { data } = parseFrontMatter(source);
const imageDir = new URL('../../assets/img/properties/', import.meta.url);
const read = (relative) => fs.readFileSync(new URL(relative, import.meta.url));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const variant = (name, width) => name.replace(/\.webp$/, `-${width}w.webp`);

// صور JPEG الأربع من المالك (غير منشورة):
// 223814 غرفة:   34b9a90aa21f9ba04f8be865f32d2d707ac764d496d5a13e2a93398bf0190f18
// 223833 ريسبشن: bd3a097fc50e038a5172fd6c37739b8f08ddf73776348eb98c2130b2508b0d80
// 223858 حمام:   212b3e4d2c4f8c4e5ff76e1feaded7710f3fb3dd91121e719354f023e4671d0e
// 223925 بلكونة: a8abefcb32a4e77ed55479562c52dbf7e161a79a7fa20dd7a395a36f1a083172
// بصمات الصور الخمس المنشورة تمنع استبدال لقطة من الشقة بأخرى دون مراجعة.
const photos = [
  ['hassan-maamoun-220m.webp', '384f8119c7eb3e2aa10fcd439e07ff04965ad729b38088588bae8030c331ee99'],
  ['hassan-maamoun-220m-reception-wide.webp', 'a1c580699209b1c62c59a21d69693941e2c683a8ea2a5811b67269eacafee284'],
  ['hassan-maamoun-220m-bedroom.webp', '41685d316ccade27aed7c9e7938f2b0401e858df2ff73bb2577a85d87a3bab22'],
  ['hassan-maamoun-220m-bathroom.webp', '6e4b86026ba282051560918b672113f94125ea22e8d0b2935f94b05f335df037'],
  ['hassan-maamoun-220m-balcony-view.webp', '4e27e08c39248f0b941949a8651b01095c5c7504291b956868ad6ca3bd69aad8'],
];
const photoNames = photos.map(([name]) => name);

function webpInfo(bytes, name) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', name);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name);
  const chunk = bytes.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') return { w: bytes.readUInt16LE(26) & 0x3fff, h: bytes.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8X') return { w: 1 + bytes.readUIntLE(24, 3), h: 1 + bytes.readUIntLE(27, 3) };
  throw new Error(`${name}: unexpected WebP chunk ${chunk}`);
}

test('Hassan Maamoun: sale price and existing tenancy remain distinct, without invented specifications', () => {
  assert.equal(data.priceNumeric, 8000000);
  assert.equal(data.areaNumeric, 220);
  assert.equal(data.roomsNumeric, 3);
  assert.equal(data.bathsNumeric, 3);
  assert.equal(data.floor, 'الدور الرابع');
  assert.equal(data.furnished, false);
  assert.equal(data.occupancy, 'tenanted');
  assert.equal(data.current_rent_monthly, 23000);
  assert.equal(data.lease_end_year, 2027);
  assert.equal(data.finish, undefined);
  assert.equal(data.image_file, 'hassan-maamoun-220m.webp');
  assert.equal(data.image, '/assets/img/properties/og/hassan-maamoun-220m.jpg');
  assert.equal(data.audio_ad, true);
  assert.equal(data.audio_file, `/assets/audio/properties/${slug}.mp3`);
  assert.equal(data.audio_duration, '27 ثانية');
  assert.match(data.audio_script, /مؤجرة لحد نهاية ألفين سبعة وعشرين/);
  assert.match(data.audio_script, /بتلاتة وعشرين ألف جنيه شهريًا/);
  assert.match(source, /3 بلكونات/);
  assert.match(source, /ليست خالية للتسليم الفوري/);
  assert.match(source, /نسخة عقد الإيجار/);
  assert.doesNotMatch(source, /دقائق|مصعد|سوبر لوكس|عائد مضمون/);
});

test('Hassan Maamoun: sale classification, eight-million price and tenancy reach AI artifacts', () => {
  const property = normalizeProperty(data, slug);
  assert.equal(property.transaction, 'sale');
  assert.equal(property.priceIsMonthly, false);
  assert.equal(property.furnished, 'unfurnished');
  assert.equal(property.image, 'https://nasr-realestate.github.io/assets/img/properties/hassan-maamoun-220m.webp');
  const feed = JSON.parse(fs.readFileSync(new URL('../../ai-feed.json', import.meta.url), 'utf8'));
  const item = feed.properties.find(p => p.slug === slug);
  assert.equal(item.transaction, 'sale');
  assert.equal(item.priceNumeric, 8000000);
  assert.match(item.description, /23,000/);
  assert.match(item.description, /2027/);
  assert.equal(item.image, property.image);
});

test('Hassan Maamoun: live renderer has valid sale schema, tenancy warning, actual gallery image and one published audio player', async () => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const response = await fetch(`${base}/properties/${slug}/`);
    assert.equal(response.status, 200);
    const html = await response.text();
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const listing = schemas.find(s => s['@type'] === 'RealEstateListing');
    assert.ok(listing);
    assert.ok(listing.image[0].endsWith('/assets/img/properties/hassan-maamoun-220m.webp'));
    assert.equal(listing.offers.price, '8000000');
    assert.ok(JSON.stringify(listing).includes('https://schema.org/ForSale'));
    assert.ok(!JSON.stringify(listing).includes('https://schema.org/ForRent'));
    assert.match(html, /23,000 جنيه شهريًا/);
    assert.match(html, /نهاية 2027/);
    assert.match(html, /سيتي ستارز/);
    assert.equal((html.match(/<audio\b/g) || []).length, 1);
    const player = html.match(/<audio\b[^>]*>/)[0];
    assert.match(player, /preload="none"/);
    assert.doesNotMatch(player, /autoplay/);
    assert.ok(player.includes(data.audio_file));
    const audioResponse = await fetch(base + data.audio_file);
    assert.equal(audioResponse.status, 200);
    assert.match(audioResponse.headers.get('content-type'), /audio\/mpeg/);
    const audio = Buffer.from(await audioResponse.arrayBuffer());
    const registered = JSON.parse(fs.readFileSync(new URL('../../_data/audio_voice_log.json', import.meta.url), 'utf8')).entries.find(e => e.slug === slug);
    assert.equal(audio.length, registered.bytes);
    assert.equal(createHash('sha256').update(audio).digest('hex'), registered.sha256);
    const rangeResponse = await fetch(base + data.audio_file, { headers: { range: 'bytes=0-0' } });
    assert.equal(rangeResponse.status, 206);
    assert.equal(rangeResponse.headers.get('content-range'), `bytes 0-0/${registered.bytes}`);
    const gallery = html.match(/<img[^>]+id="ppMainImage"[^>]*>/)[0];
    assert.match(gallery, /src="[^"]*\/hassan-maamoun-220m.webp"/);
    assert.match(gallery, /width="1280" height="960"/);
    assert.match(gallery, /hassan-maamoun-220m-800w.webp 800w/);
    assert.match(html, /<meta property="og:image" content="[^"]*\/og\/hassan-maamoun-220m.jpg"/);
    const primary = html.match(/<a[^>]+id="ppWaBtn"[^>]*>/)[0];
    const href = primary.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    assert.equal(new URL(href).pathname, '/201147758857');
    const home = await (await fetch(base + '/')).text();
    assert.match(home, /class="hp-hero-visual"/);
    // الرئيسية تعرض «أحدث 6» من listing_facets.catalog.order — عند نشر عقار أحدث
    // تتزحزح الحدود ويغادر الأقدم القائمة. الفحص مشتق من الترتيب نفسه حتى لا
    // تفشل البوابة مع كل نشر مشروع، مع إبقاء تغطية كل الكروت الستة.
    const facets = JSON.parse(fs.readFileSync(new URL('../../_data/listing_facets.json', import.meta.url), 'utf8'));
    for (const s of facets.catalog.order.slice(0, 6)) {
      assert.ok(home.includes(`/properties/${s}/`), `homepage is missing ${s}`);
      const card = facets.listings[s] && facets.listings[s].card_image;
      if (card) assert.ok(home.includes(card), `homepage is missing the card image for ${s}`);
    }
    // الكتالوج مقسّم (per_page=24): المركز يتغيّر مع كل نشر جديد، فتُقرأ الصفحة
    // التي يحملها فعلًا الترتيب المراجع بدل افتراض الصفحة الأولى.
    const idx = facets.catalog.order.indexOf(slug);
    assert.ok(idx > -1, 'listing must stay in the reviewed catalog order');
    const pg = Math.floor(idx / facets.catalog.per_page) + 1;
    const catalogUrl = pg <= 1 ? '/properties/' : `/properties/page/${pg}/`;
    const catalog = await (await fetch(base + catalogUrl)).text();
    assert.ok(catalog.includes('/assets/img/properties/cards/hassan-maamoun-220m.webp'));
    for (const file of ['hassan-maamoun-220m.webp', 'hassan-maamoun-220m-800w.webp', 'cards/hassan-maamoun-220m.webp', 'og/hassan-maamoun-220m.jpg']) {
      const image = await fetch(`${base}/assets/img/properties/${file}`);
      assert.equal(image.status, 200, file);
      assert.match(image.headers.get('content-type'), /^image\//);
      assert.ok((await image.arrayBuffer()).byteLength > 1000);
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});


test('Hassan Maamoun: original owner photo is unchanged and every image variant is present', () => {
  const image = fs.readFileSync(new URL('../../assets/img/properties/hassan-maamoun-220m.webp', import.meta.url));
  assert.equal(createHash('sha256').update(image).digest('hex'), '384f8119c7eb3e2aa10fcd439e07ff04965ad729b38088588bae8030c331ee99');
  const facets = JSON.parse(fs.readFileSync(new URL('../../_data/listing_facets.json', import.meta.url), 'utf8'));
  assert.equal(facets.listings[slug].card_image, '/assets/img/properties/cards/hassan-maamoun-220m.webp');
  assert.ok(facets.catalog.order.includes(slug));
});


test('حسن المأمون: الرئيسية الأصلية + أربع صور المالك الحقيقية فقط، مع نسخ سريعة للمعرض', () => {
  assert.deepEqual(['image_file', 'image_2', 'image_3', 'image_4', 'image_5'].map((key) => data[key]), photoNames);
  assert.equal(data.image_6, undefined, 'لا تُحسب نسخ الصور أو صورة عقار آخر ضمن اللقطات الخمس');
  assert.deepEqual(data.video_images.split(',').map((name) => name.trim()), photoNames);
  assert.deepEqual(JSON.parse(read('../../_data/listing_facets.json')).listings[slug].video_images, photoNames);
  assert.equal(new Set(photoNames).size, 5);
  assert.equal(sha256(read('../../assets/img/properties/og/hassan-maamoun-220m.jpg')),
    '816629dea96ed012ebf9eeeeef072d50c8488377bfdef7ffc5817972a7666e41');
  assert.equal(sha256(read(`../../assets/audio/properties/${slug}.mp3`)),
    '8fba4e662826aa3210cff71683a5e6ebbfd4fe3d8bc3ca06ed1572069824a9fa');

  const dims = read('../../_data/image_dims.yml').toString('utf8');
  let thumbnails = 0;
  for (const [name, expectedHash] of photos) {
    const raw = fs.readFileSync(new URL(name, imageDir));
    assert.deepEqual(webpInfo(raw, name), { w: 1280, h: 960 }, name);
    assert.equal(sha256(raw), expectedHash, `${name}: لقطة المالك استُبدلت دون مراجعة`);
    for (const width of [192, 800]) {
      const file = variant(name, width);
      const asset = fs.readFileSync(new URL(file, imageDir));
      assert.deepEqual(webpInfo(asset, file), { w: width, h: width * 3 / 4 });
      assert.ok(asset.length < (width === 192 ? 12 : 160) * 1024, `${file}: نسخة ثقيلة`);
      if (width === 192) thumbnails += asset.length;
    }
    assert.deepEqual(webpInfo(fs.readFileSync(new URL(`cards/${name}`, imageDir)), `cards/${name}`), { w: 800, h: 600 });
    assert.ok(dims.includes(`"${name.slice(0, -5)}": {w: 1280, h: 960}`));
  }
  assert.ok(thumbnails < 45 * 1024, `مجموع المصغّرات الخمس: ${thumbnails}`);
});

test('حسن المأمون: الفيديو الجديد خمس لقطات مع الصوت المعتمد وإشارة واضحة للإيجار القائم', () => {
  const mp4 = read(`../../assets/video/preview/${slug}.mp4`);
  assert.equal(sha256(mp4), '1df50a6cf1de745ae932e116f5cfcd1c765502a234292e20ebe9d79166b2de02');
  assert.ok(mp4.length > 1_000_000 && mp4.length < 1_800_000);
  assert.equal(mp4.toString('ascii', 4, 8), 'ftyp');
  assert.ok(mp4.includes(Buffer.from('avc1')) && mp4.includes(Buffer.from('mp4a')),
    'يجب أن يحمل الفيديو صورة H.264 وصوت AAC');
  const mvhd = mp4.indexOf('mvhd');
  assert.ok(mvhd > 0);
  const seconds = mp4.readUInt32BE(mvhd + 20) / mp4.readUInt32BE(mvhd + 16);
  assert.ok(seconds > 26 && seconds < 27, `المدة ${seconds} ثانية لا توافق الإعلان الصوتي`);
  // لو كتم الزائر الصوت، تظهر الحالة على كل لقطة أسفل الصورة، لا في الأعلى.
  const renderer = read('../audio/make-listing-video.py').toString('utf8');
  assert.match(renderer, /L\.get\('occupancy'\) == 'tenanted'/);
  assert.match(renderer, /مؤجرة حتى نهاية \{L\['lease_end_year'\]\}/);
  assert.match(data.audio_script, /مؤجرة لحد نهاية ألفين سبعة وعشرين/);

  const link = `/assets/video/preview/${slug}.mp4?v=${sha256(mp4).slice(0, 8)}`;
  const videoPage = read('../../video-preview.html').toString('utf8');
  const card = videoPage.split(`<div class="vp-card" id="vp-${slug}">`)[1].split('<div class="vp-card"')[0];
  assert.ok(card.includes(link));
  assert.match(card, /<video controls preload="none" playsinline/);
  assert.match(card, /٥ لقطات للشقة في الفيديو/);
  assert.match(card, /مؤجرة حتى نهاية 2027 — ليست خالية للتسليم الفوري/);
  assert.ok(card.includes(`poster="{{ '/assets/img/properties/${variant(photoNames[1], 800)}'`));
  const scenes = [...card.matchAll(/<img src="\{\{ '\/assets\/img\/properties\/([^']+-192w\.webp)'/g)]
    .map((m) => m[1].replace('-192w.webp', '.webp'));
  assert.deepEqual(scenes, photoNames);
  const gallery = read('../../luxury-gallery.html').toString('utf8');
  assert.ok(gallery.includes(link));
  assert.match(gallery, /220م · مؤجرة حتى نهاية 2027/);
});

test('حسن المأمون: صفحة العرض الحية تعرض الصور الخمس كاملة والصوت والفيديو عند الطلب', async () => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(`${base}/properties/${slug}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    const section = html.split('<section class="pp-gallery">')[1].split('</section>')[0];
    const buttons = [...section.matchAll(/<button type="button" class="pp-thumb(?: active)?"[\s\S]*?<\/button>/g)]
      .map((match) => match[0]);
    assert.equal(buttons.length, 5);
    for (const [i, name] of photoNames.entries()) {
      assert.ok(buttons[i].includes(`data-full="/assets/img/properties/${name}"`), name);
      assert.ok(buttons[i].includes(`src="/assets/img/properties/${variant(name, 192)}"`), name);
      assert.ok(buttons[i].includes(`data-wide="/assets/img/properties/${variant(name, 800)}"`), name);
      assert.ok(buttons[i].includes('data-width="1280" data-height="960"'), name);
      const photo = await fetch(`${base}/assets/img/properties/${variant(name, 192)}`, { method: 'HEAD' });
      assert.equal(photo.status, 200, name);
      assert.match(photo.headers.get('content-type'), /image\/webp/);
    }
    assert.match(html, /مؤجرة بدون عفش حتى نهاية 2027/);
    assert.match(html, /ليست خالية للتسليم الفوري/);
    assert.match(section, /عرض النخبة/);
    const mp4 = await fetch(`${base}/assets/video/preview/${slug}.mp4`, { headers: { range: 'bytes=0-127' } });
    assert.equal(mp4.status, 206);
    assert.match(mp4.headers.get('content-type'), /video\/mp4/);
    assert.equal((await mp4.arrayBuffer()).byteLength, 128);
    const videoPage = await fetch(`${base}/video-preview.html`);
    assert.equal(videoPage.status, 200);
    assert.ok((await videoPage.text()).includes('مؤجرة حتى نهاية 2027 — ليست خالية للتسليم الفوري'));
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test('Hassan Maamoun: audio is registered under the unchanged standard with session-approved review-band identity', () => {
  const log = JSON.parse(fs.readFileSync(new URL('../../_data/audio_voice_log.json', import.meta.url), 'utf8'));
  const spec = JSON.parse(fs.readFileSync(new URL('../../_data/voice_identity.json', import.meta.url), 'utf8'));
  const entry = log.entries.find(e => e.slug === slug);
  assert.equal(entry.origin, 'produced-under-spec');
  assert.equal(entry.script, data.audio_script);
  assert.equal(entry.approval, 'owner-in-session');
  assert.equal(entry.ownerOverride, false);
  assert.equal(entry.voiceIdPersistent, false);
  assert.equal(entry.classification, 'possible-deviation-review');
  assert.ok(entry.speakerCosineToReference >= spec.identityBand.thresholds.borderlineNeedsOwnerApproval);
  assert.ok(entry.speakerCosineToReference < spec.identityBand.thresholds.identicalVoice);
  assert.ok(entry.durationSeconds <= spec.encoding.maxDurationSeconds);
});
