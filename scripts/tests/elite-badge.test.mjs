// شارة النخبة موحّدة في الصفحة العادية والرئيسية ونتائج البحث والمعرض السينمائي.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildListingFacets, ELITE_MIN_PRICE, isEliteListing } from '../lib/listing-facets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const facets = buildListingFacets(ROOT);
const eliteSlugs = Object.entries(facets.listings).filter(([, f]) => f.elite === true).map(([slug]) => slug);

test('شرط النخبة واحد: شقق للبيع داخل مدينة نصر مع صورة، ابتداءً من ٨ ملايين فقط', () => {
  assert.equal(ELITE_MIN_PRICE, 8_000_000);
  const ibrahim = facets.listings['ibrahim-nawar-180m-furnished'];
  assert.equal(ibrahim.price, 8_850_000);
  assert.equal(ibrahim.elite, true);
  assert.ok(!facets.listings['ibrahim-nawara-175m'].elite, 'شقة ١٧٥م بسعر ٥ ملايين ليست نخبة');
  const base = { ...ibrahim, price: ELITE_MIN_PRICE };
  assert.equal(isEliteListing(base), true);
  for (const sample of [
    { ...base, price: ELITE_MIN_PRICE - 1 },
    { ...base, in_area: false },
    { ...base, deal: 'rent' },
    { ...base, type: 'shop' },
    { ...base, image: null },
  ]) assert.equal(isEliteListing(sample), false);
  for (const [slug, f] of Object.entries(facets.listings)) {
    assert.equal(f.elite === true, isEliteListing(f), `شارة غير متسقة: ${slug}`);
  }
});

test('كل شقق المعرض وحدها موسومة في العروض العادية — لا اختلاف بين القائمتين', () => {
  const block = read('luxury-gallery.html').split('const properties = [')[1].split('        ];')[0];
  const gallerySlugs = [...block.matchAll(/url:\s*"\/properties\/([^/"]+)\//g)].map((m) => m[1]);
  assert.deepEqual(new Set(eliteSlugs), new Set(gallerySlugs));
  assert.equal(eliteSlugs.length, 9);
  assert.match(read('scripts/build-luxury-gallery.mjs'), /u\.elite === true/);
  assert.match(read('assets/data/catalog.json'), /"e":\{\{ _f\.elite \| default: false \| jsonify \}\}/);
});

test('نفس الشارة والتنسيق في الرئيسية والكتالوج ونتائج البحث والصفحة والمعرض والفيديو', () => {
  const badge = read('_includes/elite-badge.html').trim();
  assert.equal(badge, '<span class="elite-badge"><i class="fas fa-crown" aria-hidden="true"></i> عرض النخبة</span>');
  for (const file of ['index.html', '_includes/property-card.html', '_layouts/property_page.html']) {
    assert.match(read(file), /if (?:_f|f|pf)\.elite %\}\{% include elite-badge\.html %\}/, file);
  }
  for (const file of ['assets/js/catalog.js', 'luxury-gallery.html', 'scripts/build-video-preview.mjs']) {
    assert.ok(read(file).includes(badge), `${file}: شارة مختلفة عن القالب`);
  }
  const css = read('assets/css/style.css');
  for (const scope of ['page-properties', 'homepage', 'layout-property_page', 'page-luxury', 'page-video-preview']) {
    assert.ok(css.includes(`body.${scope} .elite-badge`), `${scope}: تنسيق الشارة مفقود`);
  }
});
