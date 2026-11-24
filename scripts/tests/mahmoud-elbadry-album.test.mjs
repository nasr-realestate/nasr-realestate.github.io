// حارس ألبوم محمود البدري: المالك أكد أربع صور بعينها + الرئيسية المنشورة = خمس صور.
// بصمات JPEG الأصلية (ملفات intake محلية غير منشورة)، بترتيب إرسالها:
// 01 ركن الجلوس/البلكونة bfc2df7b428fe5a0419b69cc149c712595954df4806826f8d9a8c3e24e310f8a
// 02 ركن الجلوس/زاوية أقرب d8727b53489c56d24651dbef794e4ed06c8d7cb748eaa891ebe5726bd0d80c38
// 03 غرفة النوم b98f70f6743a2ec4d3bd0240192466de3df1c64b8284ad3d0799ca7e666e3ec9
// 04 الريسبشن/زاوية أخرى 4eea335b3eeac58b555562474f5fcc3c187f8fe7e23c0d85018d358838b340fa
// ثبتنا بصمات الـWebP الموافق بعد مشاهدة الصور، ليفشل الفحص عند استبدال أي لقطة
// أو استعارة صورة من عقار آخر أو تحويل نسخة مصغّرة إلى «صورة خامسة».
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

import { parseFrontMatter } from '../lib/front-matter.mjs';
import { app } from '../../server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLUG = 'apartment-sale-mahmoud-elbadry-8th-district-380m';
const SOURCE = '_properties/2026-11-08-apartment-sale-mahmoud-elbadry-8th-district-380m.md';
const IMG_DIR = 'assets/img/properties';
const VIDEO = `assets/video/preview/${SLUG}.mp4`;
const SITE_URL = `https://nasr-realestate.github.io/properties/${SLUG}/`;
const PHOTOS = [
  { name: 'mahmoud-elbadry-8th-district-380m.webp', w: 960, h: 1280,
    sha: 'bdea11d9d3b0fdb579e595bafe0ae1057a4c137b1311b4cf0c7a665f351c65d0' },
  { name: 'mahmoud-elbadry-lounge-seating-380m.webp', w: 960, h: 1280,
    sha: 'c540a988deb18220585ca004177abfdbcc6b71fd09bbf5c3e1f92a5650bf0b92' },
  { name: 'mahmoud-elbadry-bedroom-380m.webp', w: 960, h: 1280,
    sha: 'ab4b5ec74e9e27b3f5141ecf476eb6dd8f610affe94f7f8c2f25bc95c2b33ad3' },
  { name: 'mahmoud-elbadry-lounge-balcony-380m.webp', w: 1280, h: 960,
    sha: '77265efb667a391e6633a5a52fcf966d26c072ae23c523279c08c1af134f1f95' },
  { name: 'mahmoud-elbadry-reception-wide-380m.webp', w: 960, h: 1280,
    sha: 'f890aea6be208081431fc760b79e6371e2522245eccb420f5efa9817964326dd' },
];
const photoNames = PHOTOS.map((photo) => photo.name);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const bytes = (rel) => fs.readFileSync(path.join(ROOT, rel));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const variant = (name, suffix) => name.replace(/\.webp$/, `-${suffix}w.webp`);

function webpInfo(rel) {
  const buf = bytes(rel);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', rel);
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', rel);
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff, size: buf.length };
  if (chunk === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3), size: buf.length };
  throw new Error(`${rel}: WebP غير متوقع (${chunk})`);
}

test('محمود البدري: السعر ١٣ مليون ورابط المشاركة والرئيسية وOG والصوت لم تتغير', () => {
  const data = parseFrontMatter(read(SOURCE)).data;
  assert.equal(data.slug, SLUG);
  assert.equal(data.priceNumeric, 13_000_000);
  assert.equal(data.price, '13,000,000 ج.م');
  assert.equal(data.image_file, photoNames[0]);
  assert.equal(data.image, '/assets/img/properties/og/mahmoud-elbadry-8th-district-380m.jpg');
  assert.equal(data.audio_file, `/assets/audio/properties/${SLUG}.mp3`);
  assert.equal(sha256(bytes(data.image.slice(1))),
    '0b9bd0ac32992303196a66e16d748d1a9b9451cc75857dded93f27510c1e900e');
  assert.equal(sha256(bytes(data.audio_file.slice(1))),
    '4bef37db6f17fd1cc3a577ca63e277059cb2d74bf3019fff9c7e111493549fc1');
  const feed = JSON.parse(read('ai-feed.json')).properties.find((p) => p.slug === SLUG);
  assert.equal(feed.url, SITE_URL);
  assert.equal(feed.priceNumeric, 13_000_000);
  assert.equal(feed.source_sha256, sha256(bytes(SOURCE)));
});

test('محمود البدري: خمس لقطات معتمدة ومميزة — ليست صور شقة أخرى ولا نسخًا مكرّرة', () => {
  const data = parseFrontMatter(read(SOURCE)).data;
  assert.deepEqual(['image_file', 'image_2', 'image_3', 'image_4', 'image_5'].map((key) => data[key]), photoNames);
  assert.equal(data.image_6, undefined, 'العدد خمسة بالضبط، لا صورة واجهة من عقار آخر');
  assert.deepEqual(data.video_images.split(',').map((s) => s.trim()), photoNames);
  assert.deepEqual(JSON.parse(read('_data/listing_facets.json')).listings[SLUG].video_images, photoNames);
  assert.equal(new Set(photoNames).size, 5);

  const hashes = new Set();
  for (const { name, w, h, sha } of PHOTOS) {
    const raw = webpInfo(`${IMG_DIR}/${name}`);
    assert.deepEqual({ w: raw.w, h: raw.h }, { w, h }, `الصورة مختلفة الأبعاد أو مقصوصة: ${name}`);
    const actual = sha256(bytes(`${IMG_DIR}/${name}`));
    assert.equal(actual, sha, `صورة ${name} استُبدلت دون مراجعة صور المالك`);
    hashes.add(actual);
    assert.ok(read('_data/image_dims.yml').includes(`"${name.slice(0, -5)}": {w: ${w}, h: ${h}}`));
  }
  assert.equal(hashes.size, 5, 'اللقطات الخمس مختلفة في المحتوى لا الاسم فقط');

  // حتى لو أعطيت صورة من عقار آخر اسمًا جديدًا، لا تمرّ مطابقة بصمتها.
  for (const file of fs.readdirSync(path.join(ROOT, '_properties')).filter((x) => x.endsWith('.md'))) {
    if (file === path.basename(SOURCE)) continue;
    const other = parseFrontMatter(read(`_properties/${file}`)).data;
    for (const key of ['image_file', 'image_2', 'image_3', 'image_4', 'image_5', 'image_6']) {
      const name = other[key];
      if (!name) continue;
      assert.ok(!photoNames.slice(1).includes(name), `${file} يعيد استعمال صورة محمود البدري: ${name}`);
      const rel = `${IMG_DIR}/${name}`;
      if (fs.existsSync(path.join(ROOT, rel))) {
        assert.ok(!hashes.has(sha256(bytes(rel))), `${file} يعيد استعمال إحدى اللقطات نفسها: ${name}`);
      }
    }
  }
});

test('محمود البدري: 192px للمعرض وشريط الفيديو، 800px للتبديل، والفيديو عند الطلب فقط', () => {
  let thumbnailBytes = 0;
  for (const { name, w } of PHOTOS) {
    const small = webpInfo(`${IMG_DIR}/${variant(name, 192)}`);
    const wide = webpInfo(`${IMG_DIR}/${variant(name, 800)}`);
    assert.equal(small.w, 192);
    assert.equal(wide.w, Math.min(w, 800));
    assert.ok(small.size < 12 * 1024, `${name}: المصغّرة أثقل من المطلوب`);
    assert.ok(wide.size < 160 * 1024, `${name}: نسخة عرض الهاتف أثقل من المطلوب`);
    thumbnailBytes += small.size;
  }
  assert.ok(thumbnailBytes < 45 * 1024, `مجموع المصغّرات الخمس: ${thumbnailBytes}`);
  assert.match(read('scripts/images/build-image-variants.mjs'), /galleryThumbnailNames\(\)/);
  assert.match(read('scripts/audio/make-listing-video.py'), /np\.count_nonzero\(fingerprint != old\) < 8/);
  assert.match(read('scripts/audio/make-listing-video.py'), /frame\.thumbnail\(\(W, H\), Image\.LANCZOS\)/,
    'الصورة الأفقية تُعرض كاملة في الفيديو بدلاً من قصّ أكثر من نصفها');

  // هذا الملف فُحص بصريًا في 5 أزمنة، وAAC فيه يطابق صوت الفيديو السابق بايتًا ببايت
  // (بصمة مسار AAC القديم والجديد: a6c7da6b2849b028a563ce7d45213153df5a876158486deb4d7f84f44c729ee3).
  const video = bytes(VIDEO);
  assert.ok(video.length > 1_000_000 && video.length < 2_500_000);
  assert.equal(video.toString('ascii', 4, 8), 'ftyp');
  assert.ok(video.includes(Buffer.from('avc1')) && video.includes(Buffer.from('mp4a')));
  assert.equal(sha256(video), '45a0a3502ab7c972367c99c736492db6394ceae89306a8f7726c85ab1ea54f56');
  const videoUrl = `/assets/video/preview/${SLUG}.mp4?v=${sha256(video).slice(0, 8)}`;
  assert.ok(read('luxury-gallery.html').includes(videoUrl));
  assert.ok(read('luxury-gallery.html').includes(`href="/properties/${SLUG}/"`));

  const card = read('video-preview.html').split(`<div class="vp-card" id="vp-${SLUG}">`)[1]
    .split('<div class="vp-card"')[0];
  assert.ok(card.includes(videoUrl));
  assert.match(card, /<video controls preload="none" playsinline/);
  assert.ok(card.includes(`poster="{{ '/assets/img/properties/${variant(photoNames[1], 800)}'`));
  assert.match(card, /٥ لقطات للشقة في الفيديو/);
  assert.deepEqual([...card.matchAll(/<img src="\{\{ '\/assets\/img\/properties\/([^']+-192w\.webp)'/g)]
    .map((m) => m[1].replace('-192w.webp', '.webp')), photoNames);
  assert.ok(card.includes(`'/properties/${SLUG}/'`), 'المشاركة الأساسية لصفحة العقار نفسها');
});

test('التبديل في المعرض يحدّث الصورة وsrcset وفتح التكبير ونسبة الأبعاد', () => {
  const source = read('_layouts/property_page.html');
  const fn = source.slice(source.indexOf('  function ppSwitchImage(thumbEl) {'), source.indexOf('  function ppOpenLightbox('));
  assert.match(fn, /main\.dataset\.full = full/);
  const gallery = { style: {} };
  const main = {
    src: `/${IMG_DIR}/${photoNames[0]}`, srcset: 'old', dataset: { full: 'old' }, width: 960, height: 1280,
    closest: () => gallery, removeAttribute(name) { delete this[name]; },
  };
  const thumbs = PHOTOS.map(({ name, w, h }) => ({
    dataset: { full: `/${IMG_DIR}/${name}`, wide: `/${IMG_DIR}/${variant(name, 800)}`,
      width: String(w), height: String(h) },
    classList: { add() {}, remove() {} },
    setAttribute(name, value) { this[name] = value; },
  }));
  const document = { getElementById: () => main, querySelectorAll: () => thumbs };
  const switchImage = runInNewContext(`${fn}\nppSwitchImage`, { document });
  switchImage(thumbs[3]); // أفقي: البلكونة ظاهرة كاملة بلا قص
  assert.equal(main.src, `/${IMG_DIR}/${photoNames[3]}`);
  assert.equal(main.dataset.full, main.src);
  assert.equal(main.srcset, `/${IMG_DIR}/${variant(photoNames[3], 800)} 800w, /${IMG_DIR}/${photoNames[3]} 1280w`);
  assert.equal(gallery.style.aspectRatio, '1280 / 960');
  assert.equal(thumbs[3]['aria-pressed'], 'true');
  switchImage(thumbs[0]);
  assert.equal(main.src, `/${IMG_DIR}/${photoNames[0]}`);
  assert.equal(main.dataset.full, main.src);
  assert.equal(gallery.style.aspectRatio, '960 / 1280');
  assert.equal(thumbs[3]['aria-pressed'], 'false');
});

// افحص HTML الناتج من LiquidJS، لا القالب الخام وحده: نفس مسارات صفحة العقار العامة.
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
test.after(() => new Promise((resolve) => server.close(resolve)));
const BASE = `http://127.0.0.1:${server.address().port}`;

test('صفحة العرض المباشرة: ٥ مصغّرات صحيحة برابطها وأبعادها وشارة النخبة وOG الأصلي', async () => {
  const res = await fetch(`${BASE}/properties/${SLUG}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  const section = html.split('<section class="pp-gallery">')[1].split('</section>')[0];
  const buttons = [...section.matchAll(/<button type="button" class="pp-thumb(?: active)?"[\s\S]*?<\/button>/g)].map((m) => m[0]);
  assert.equal(buttons.length, 5);
  for (const [{ name, w, h }, button] of PHOTOS.map((p, i) => [p, buttons[i]])) {
    assert.ok(button.includes(`data-full="/${IMG_DIR}/${name}"`), `صورة غير متوقعة: ${name}`);
    assert.ok(button.includes(`src="/${IMG_DIR}/${variant(name, 192)}"`), `مصغّرة خاطئة: ${name}`);
    assert.ok(button.includes(`data-wide="/${IMG_DIR}/${variant(name, 800)}"`));
    assert.ok(button.includes(`data-width="${w}" data-height="${h}"`));
    assert.ok(button.includes('loading="lazy"'));
  }
  assert.ok(section.includes('class="elite-badge"'), 'شارة عرض النخبة داخل المعرض');
  assert.ok(html.includes('/assets/img/properties/og/mahmoud-elbadry-8th-district-380m.jpg'));
  assert.ok(html.includes('13,000,000 ج.م'));
  for (const { name } of PHOTOS) {
    const thumb = await fetch(`${BASE}/${IMG_DIR}/${variant(name, 192)}`, { method: 'HEAD' });
    assert.equal(thumb.status, 200, `مصغّرة غير منشورة: ${name}`);
  }
});
