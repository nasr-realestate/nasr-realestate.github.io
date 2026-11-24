// حارس إعلان شقة إبراهيم نوار: تفاصيل المالك المنشورة والصور والفهرسة داخل مدينة نصر.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProperties } from '../lib/properties.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLUG = 'ibrahim-nawar-180m-furnished';
const SOURCE = '_properties/2026-11-23-apartment-sale-ibrahim-nawar-180m.md';
const photoNames = [
  'Ibrahim-Nawar-Balcony-180m.webp',
  'Ibrahim-Nawar-Building-180m.webp',
  'Ibrahim-Nawar-Bedroom-180m.webp',
];

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('إبراهيم نوار: السعر والمواصفات والفرش دون ادعاء قانوني أو خصوصية المالك', () => {
  const unit = loadProperties(path.join(ROOT, '_properties')).find((p) => p.slug === SLUG);
  assert.ok(unit);
  assert.equal(unit.source_path, SOURCE);
  assert.equal(unit.transaction, 'sale');
  assert.equal(unit.propertyType, 'apartment');
  assert.equal(unit.priceNumeric, 8_850_000);
  assert.equal(unit.areaNumeric, 180);
  assert.equal(unit.roomsNumeric, 3);
  assert.equal(unit.bathsNumeric, 3);
  assert.equal(unit.furnished, 'furnished');
  assert.equal(unit.availability_status, 'needs_confirmation');
  const source = read(SOURCE);
  assert.match(source, /الدور الثامن/);
  assert.match(source, /2 أسانسير/);
  assert.match(source, /الاستلام فوري/);
  assert.doesNotMatch(source, /ريسبشن|شهر عقاري|قابل للتفاوض|عمولة/);
});

test('إبراهيم نوار: الصور المنشورة والفهارس تشير إلى نفس العرض داخل النطاق', () => {
  const src = read(SOURCE);
  for (const [index, name] of photoNames.entries()) {
    const field = index === 0 ? 'image_file' : `image_${index + 1}`;
    assert.ok(src.includes(`${field}: "${name}"`), `الصورة غير مرتبطة بحقل ${field}`);
    for (const relative of [
      `assets/img/properties/${name}`,
      `assets/img/properties/${name.replace('.webp', '-800w.webp')}`,
      `assets/img/properties/cards/${name}`,
    ]) {
      assert.ok(fs.existsSync(path.join(ROOT, relative)), relative);
    }
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/img/properties/og/Ibrahim-Nawar-Balcony-180m.jpg')));

  const facets = JSON.parse(read('_data/listing_facets.json'));
  assert.equal(facets.listings[SLUG].in_area, true);
  assert.equal(facets.listings[SLUG].furnished, 'furnished');
  assert.ok(facets.catalog.order.includes(SLUG));
  const feed = JSON.parse(read('ai-feed.json'));
  const entry = feed.properties.find((p) => p.slug === SLUG);
  assert.equal(entry.source_path, SOURCE);
  assert.equal(entry.priceNumeric, 8_850_000);
  assert.equal(entry.scope, 'city');
  assert.equal(entry.furnished, 'furnished');
  const publicEntry = JSON.parse(read(`api/properties/${SLUG}.json`));
  assert.equal(publicEntry.property.url, entry.url);
});
