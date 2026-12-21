// Regression guard for the owner-submitted seventh-district apartment listing.
// Missing block number, finish, and current availability are not inferred.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SLUG = 'apartment-sale-seventh-district-nabawi-el-mohandes-110m';
const ID = 'seventh-district-nabawi-el-mohandes-110m';
const SOURCE = `_properties/2026-12-21-${SLUG}.md`;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel));
const text = (rel) => read(rel).toString('utf8');
const { data, content } = parseFrontMatter(text(SOURCE));

 test('بيانات العرض المنشورة تطابق النص المرسل ولا تضيف مواصفات غير مذكورة', () => {
  assert.equal(data.slug, SLUG);
  assert.equal(data.id, ID);
  assert.equal(data.category, 'apartments');
  assert.equal(data.location, 'الحي السابع — شارع النبوي المهندس أمام قطاع ناصر، مدينة نصر');
  assert.equal(data.priceNumeric, 2_500_000);
  assert.equal(data.areaNumeric, 110);
  assert.equal(data.roomsNumeric, 3);
  assert.equal(data.bathsNumeric, 1);
  assert.equal(data.floor, 'الدور الخامس والأخير');
  assert.equal(data.status, 'needs_confirmation');
  assert.equal(data.availability_confirmed_at, undefined);
  assert.equal(data.finish, undefined);
  assert.equal(data.image_2, undefined);
  assert.match(content, /رقم البلوك لم يرد ضمن بيانات العرض/);
  assert.doesNotMatch(`${data.title} ${data.description} ${content}`, /مصعد|أسانسير|سوبر لوكس|تشطيب|مسجل|قابل للتفاوض|واجه[هة]/);
  const normalized = normalizeProperty(data, SLUG);
  assert.equal(normalized.transaction, 'sale');
  assert.equal(normalized.propertyType, 'apartment');
  assert.equal(normalized.priceNumeric, 2_500_000);
  assert.equal(normalized.areaNumeric, 110);
  assert.equal(normalized.availability_status, 'needs_confirmation');
});

test('الصورة المرفقة هي الصورة الوحيدة وتوجد مشتقات العرض اللازمة', () => {
  assert.equal(data.image_file, `${ID}.webp`);
  assert.equal(data.image, `/assets/img/properties/og/${ID}.jpg`);
  const webps = [
    `assets/img/properties/${ID}.webp`,
    `assets/img/properties/${ID}-800w.webp`,
    `assets/img/properties/${ID}-192w.webp`,
    `assets/img/properties/cards/${ID}.webp`,
  ];
  for (const rel of webps) {
    const bytes = read(rel);
    assert.ok(bytes.length > 1_000, rel);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', rel);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', rel);
  }
  const og = read(`assets/img/properties/og/${ID}.jpg`);
  assert.deepEqual([...og.subarray(0, 3)], [0xff, 0xd8, 0xff]);
  assert.match(text('_data/image_dims.yml'), new RegExp(`"${ID}": \\{w: 1600, h: 1200\\}`));
});

test('الفهارس والـAPI تعرض السعر والمواصفات نفسها مع توافر غير مؤكد', () => {
  const facets = JSON.parse(text('_data/listing_facets.json'));
  assert.equal(facets.catalog.order[1], SLUG);
  assert.equal(facets.listings[SLUG].price, 2_500_000);
  assert.equal(facets.listings[SLUG].area, 110);
  assert.equal(facets.listings[SLUG].rooms, 3);
  assert.equal(facets.listings[SLUG].baths, 1);
  assert.equal(facets.listings[SLUG].in_area, true);
  assert.equal(facets.listings[SLUG].card_image, `/assets/img/properties/cards/${ID}.webp`);
  const feed = JSON.parse(text('ai-feed.json'));
  const item = feed.properties.find((property) => property.slug === SLUG);
  assert.ok(item);
  assert.equal(item.availability_status, 'needs_confirmation');
  assert.equal(item.priceNumeric, 2_500_000);
  assert.equal(item.areaNumeric, 110);
  const api = JSON.parse(text(`api/properties/${SLUG}.json`)).property;
  assert.equal(api.priceNumeric, 2_500_000);
  assert.equal(api.areaNumeric, 110);
  assert.equal(api.availability_status, 'needs_confirmation');
  assert.equal(api.imageFile, `${ID}.webp`);
});
