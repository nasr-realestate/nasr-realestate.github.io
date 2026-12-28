// Tests: بيانات الواجهة المشتقة (_data/listing_facets.json) ونطاق مدينة نصر — 2026-10-20
//
// node --test scripts/tests/listing-facets.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildListingFacets, renderListingFacets, validatedCatalogOrder, locationMatches, landingPageStubs, landingDescription } from '../lib/listing-facets.mjs';
import { parseFrontMatter } from '../lib/front-matter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const facets = buildListingFacets(ROOT);
const segmentsConfig = JSON.parse(fs.readFileSync(path.join(ROOT, '_data/landing_segments.json'), 'utf8'));

function propertyFiles() {
  return fs.readdirSync(path.join(ROOT, '_properties')).filter((f) => f.endsWith('.md')).map((file) => {
    const { data } = parseFrontMatter(fs.readFileSync(path.join(ROOT, '_properties', file), 'utf8'));
    return { file, data, slug: String(data.slug || '').trim() || file.replace(/\.md$/, '') };
  });
}

test('_data/listing_facets.json المحفوظ مطابق للمصدر (شغّل build-listing-facets بعد أي تعديل)', () => {
  const committed = fs.readFileSync(path.join(ROOT, '_data/listing_facets.json'), 'utf8');
  assert.equal(committed, renderListingFacets(ROOT),
    'الملف قديم — نفّذ: node scripts/build-listing-facets.mjs');
});

test('آخر العروض المنشورة أولًا؛ الترتيب المراجع لا يتبع تواريخ المصدر المتعادلة', () => {
  const reviewed = JSON.parse(fs.readFileSync(path.join(ROOT, '_data/listing_publication_order.json'), 'utf8'));
  assert.deepEqual(facets.catalog.order, reviewed.order);
  assert.match(facets.catalog.version, /^[0-9a-f]{12}$/, 'نسخة بحث مشتقة من ترتيب ومحتوى العرض');
  assert.match(fs.readFileSync(path.join(ROOT, '.github/workflows/deploy.yml'), 'utf8'),
    /node scripts\/build-listing-facets\.mjs --check/, 'لا تنشر Pages قائمة ناقصة أو قديمة');
  const recent = [
    'apartment-sale-abbas-elakkad-300m',
    'apartment-sale-hassan-elmaamoun-171m',
    'apartment-rent-furnished-makram-ebid-30k',
    'apartment-rent-al-wahaa-125m',
    'apartment-rent-furnished-imad-eldin-kamel-175m',
    'apartment-sale-furnished-imad-eldin-kamel-175m',
    'apartment-sale-seventh-district-nabawi-el-mohandes-110m',
    'apartment-sale-ninth-district-mostafa-nahas-170m',
    'apartment-rent-sixth-district-260m',
    'apartment-sale-lusaka-ahmed-fakhry-230m',
    'apartment-sale-tbk-hassan-maamoun-98m',
    'apartment-sale-abdullah-tahir-180m',
    'shop-sale-ramses-extension-75m',
    'shop-sale-ramo-nasr-city-136m',
    'ahmed-fakhry-120m-rent',
    'apartment-sale-safarat-100m',
    'apartment-sale-moez-eldawla-92m',
    'clinic-sale-anwar-elmofty-146m',
    'ibrahim-nawar-180m-furnished',
  ];
  assert.deepEqual(facets.catalog.order.slice(0, recent.length), recent);
  assert.equal(facets.listings['shop-sale-ramo-nasr-city-136m'].date, '2026-12-02',
    'تاريخ وحدة النشر الجديدة يميّزها عن اليوم المتعادل');
  /* أُدرج عرض البيع للشقة الجديدة بعد إعلان إيجارها، فتزاح المجموعة الأقدم خانة
     واحدة؛ تبقى عروض اليوم المتعادل مرتبة وفق سجل النشر المراجع. */
  assert.ok(recent.slice(15).every((slug) => facets.listings[slug].date === '2026-11-23'),
    'تاريخ اليوم المتعادل لا يصلح لإثبات ترتيب النشر');
});

test('بوابة ترتيب النشر تغلق على العرض الجديد أو المكرر أو خارج النطاق؛ لا فرز بتاريخ زائف', () => {
  const listings = {
    new: { in_area: true, date: '2020-01-01' },
    old: { in_area: true, date: '2099-12-31' },
    out: { in_area: false, date: '2100-01-01' },
  };
  assert.deepEqual(validatedCatalogOrder(['new', 'old'], listings), ['new', 'old']);
  assert.throws(() => validatedCatalogOrder(['old'], listings), /add new in-area listing.*new/);
  assert.throws(() => validatedCatalogOrder(['new', 'old', 'new'], listings), /duplicate slug new/);
  assert.throws(() => validatedCatalogOrder(['new', 'out', 'old'], listings), /unknown or out-of-area slug out/);
  assert.throws(() => validatedCatalogOrder(['new', 'missing', 'old'], listings), /unknown or out-of-area slug missing/);
  assert.throws(() => validatedCatalogOrder(null, listings), /order must be an array of slugs/);
});

test('كل عقار له سجل واحد، والإجماليات متسقة', () => {
  const files = propertyFiles();
  assert.equal(Object.keys(facets.listings).length, files.length);
  for (const { slug } of files) assert.ok(facets.listings[slug], `سجل مفقود: ${slug}`);
  assert.equal(facets.totals.in_area + facets.totals.out_of_area, files.length);
});

test('التصنيف الجغرافي في الموقع مستقل عن مزامنة D1 الغائبة', () => {
  const listings = Object.values(facets.listings);
  assert.ok(listings.some((listing) => listing.in_area === false), 'يجب أن تبقى الوحدات خارج المدينة معلّمة');
  for (const listing of listings) {
    assert.equal(typeof listing.in_area, 'boolean', `${listing.slug}: تصنيف جغرافي مفقود`);
    if (!listing.in_area) {
      assert.deepEqual(listing.segments, [], `${listing.slug}: وحدة خارج مدينة نصر دخلت شريحة عامة`);
    }
  }
});

test('مطابقة العبارات: حروف الجر الملتصقة نعم، والكلمات المشابهة لا', () => {
  assert.equal(locationMatches('شارع حلمي - موازي لمصطفى النحاس', ['مصطفى النحاس']), true);
  assert.equal(locationMatches('الرابط بين حسن المأمون ومصطفي النحاس', ['مصطفى النحاس']), true);
  assert.equal(locationMatches('خلف مصر للطيران - قرب جامع بلال', ['شارع الطيران', 'الطيران الرئيسي', 'من الطيران']), false);
  assert.equal(locationMatches('شارع خضر التوني - متفرع من الطيران', ['من الطيران']), true);
});

test('صفحات الهبوط لا تضم إلا عقارات داخل مدينة نصر ومطابقة فعلًا للنوع/المعاملة/المنطقة', () => {
  const byKey = Object.fromEntries(segmentsConfig.segments.map((s) => [s.key, s]));
  const locations = Object.fromEntries(propertyFiles().map(({ slug, data }) => [slug, data.location || '']));
  for (const [slug, l] of Object.entries(facets.listings)) {
    if (!l.in_area) assert.deepEqual(l.segments, [], `${slug}: خارج النطاق ولا يجوز أن يدخل صفحة هبوط`);
    for (const key of l.segments) {
      const seg = byKey[key];
      if (seg.deal) assert.equal(l.deal, seg.deal, `${slug} في ${key}`);
      if (seg.types) assert.ok(seg.types.includes(l.type), `${slug} (${l.type}) في ${key}`);
      if (seg.match) assert.ok(locationMatches(locations[slug], seg.match), `${slug} في ${key}`);
    }
  }
  for (const seg of segmentsConfig.segments) {
    const stats = facets.segments[seg.key];
    const members = Object.values(facets.listings).filter((l) => l.segments.includes(seg.key)).length;
    assert.equal(stats.count, members, seg.key);
    assert.equal(stats.indexable, members >= facets.min_listings_for_index, seg.key);
  }
});

test('الأرقام: لا قيمة صفرية أو مساحة غير معقولة تدخل الفلاتر', () => {
  for (const [slug, l] of Object.entries(facets.listings)) {
    for (const k of ['price', 'area', 'rooms', 'baths']) {
      assert.ok(l[k] === null || (typeof l[k] === 'number' && l[k] > 0), `${slug}.${k}=${l[k]}`);
    }
    assert.ok(l.area === null || l.area >= 15, `${slug}: مساحة ${l.area}`);
    assert.ok(['sale', 'rent'].includes(l.deal), slug);
  }
});

test('صورة البطاقة: موجودة على القرص دائمًا (لا 404 ثم onerror)', () => {
  for (const [slug, l] of Object.entries(facets.listings)) {
    if (l.card_image === null) continue;
    assert.ok(fs.existsSync(path.join(ROOT, l.card_image)), `${slug}: ${l.card_image}`);
  }
});

test('عقارات مشابهة: حتمية، داخل مدينة نصر، نفس المعاملة، ليست العقار نفسه، وبصور موجودة', () => {
  const again = buildListingFacets(ROOT);
  for (const [slug, l] of Object.entries(facets.listings)) {
    assert.deepEqual(l.related, again.listings[slug].related, `${slug}: غير حتمي`);
    if (l.type === 'clinic') assert.deepEqual(l.related, [], `${slug}: لا شقق سكنية بديلًا عن عيادة`);
    else assert.ok(l.related.length > 0 && l.related.length <= 3, slug);
    for (const r of l.related) {
      const o = facets.listings[r];
      assert.notEqual(r, slug);
      assert.equal(o.in_area, true, `${slug} → ${r} خارج النطاق`);
      assert.equal(o.deal, l.deal, `${slug} → ${r} معاملة مختلفة`);
      assert.equal(o.type === 'clinic', l.type === 'clinic', `${slug} → ${r}: لا تخلط العيادة بالسكن`);
      assert.ok(o.card_image, `${slug} → ${r} بلا صورة بطاقة`);
    }
    const sameTypeAvailable = facets.catalog.order.some((s) => s !== slug && facets.listings[s].deal === l.deal && facets.listings[s].type === l.type);
    if (sameTypeAvailable) assert.equal(facets.listings[l.related[0]].type, l.type, `${slug}: الأول يجب أن يكون من نفس النوع`);
  }
});

test('القوالب: لا اختيار عشوائي ولا قوائم من site.properties الخام في الواجهات العامة', () => {
  const pp = fs.readFileSync(path.join(ROOT, '_layouts/property_page.html'), 'utf8');
  assert.doesNotMatch(pp.replace(/{%-?\s*comment[\s\S]*?endcomment\s*-?%}/g, ''), /\|\s*sample:/);
  assert.match(pp, /listing_facets\.listings\[page\.slug\]\.related/);
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(home, /for slug in site\.data\.listing_facets\.catalog\.order limit: 6/);
  assert.doesNotMatch(home, /site\.properties \| sort: 'date' \| reverse/);
  assert.match(fs.readFileSync(path.join(ROOT, 'property-images.html'), 'utf8'),
    /new Set\(\{\{ site\.data\.listing_facets\.catalog\.order \| jsonify \}\}\)/);
  // agent.html تُختبر سكربتاته خامًا (بلا Liquid) في _worker/tests — فالنطاق يُجلب من catalog.json وقت التشغيل.
  const agent = fs.readFileSync(path.join(ROOT, 'agent.html'), 'utf8');
  assert.match(agent, /assets\/data\/catalog\.json/);
  assert.doesNotMatch(agent, /!scope \|\| scope\.has\(p\.slug\)/);
  assert.match(agent, /if \(!scope\) throw/);
  assert.match(agent, /p\.in_nasr_city !== false && scope\.has\(p\.slug\)/);
});

test('صفحات الهبوط: ملف مولّد لكل شريحة، رابطه = path، بلا تصادم مع روابط العقارات، وفهرسة حسب الحد', () => {
  const stubs = landingPageStubs(facets, segmentsConfig.segments);
  const slugs = new Set(Object.keys(facets.listings));
  const paths = new Set();
  for (const seg of segmentsConfig.segments) {
    const file = `properties/${seg.key}.html`;
    assert.ok(stubs.has(file), file);
    assert.equal(fs.readFileSync(path.join(ROOT, file), 'utf8'), stubs.get(file), `${file} قديم — شغّل build-listing-facets`);
    const { data } = parseFrontMatter(stubs.get(file));
    assert.equal(data.permalink, seg.path);
    assert.equal(seg.path, `/properties/${seg.key}/`);
    assert.ok(!slugs.has(seg.key) && seg.key !== 'page', `${seg.key} يتصادم مع رابط عقار`);
    assert.ok(!paths.has(seg.path)); paths.add(seg.path);
    assert.doesNotMatch(String(data.title), /\|/, 'jekyll-seo-tag يشوّه «|»');
    const st = facets.segments[seg.key];
    assert.equal(st.indexable, st.count >= segmentsConfig.min_listings_for_index);
    if (st.indexable) {
      assert.ok(!('sitemap' in data) && !('robots' in data), `${seg.key} مفهرسة`);
    } else {
      assert.equal(String(data.sitemap), 'false');
      assert.match(String(data.robots), /noindex/);
    }
    // الوصف والحقائق من الأرقام الفعلية
    assert.match(String(data.description), new RegExp(`^${st.count} `));
  }
  // العناوين والأوصاف غير مكررة
  const titles = [...stubs.values()].map((c) => parseFrontMatter(c).data.title);
  const descs = [...stubs.values()].map((c) => parseFrontMatter(c).data.description);
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(new Set(descs).size, descs.length);
});

test('صفحة هبوط تحت حد الفهرسة تُولَّد noindex وخارج sitemap تلقائيًا، والوصف لا يخترع أرقامًا', () => {
  const seg = { key: 'x-area', kind: 'area', name: 'عقارات س', short: 'س', path: '/properties/x-area/', match: ['س'] };
  const st = { count: 3, indexable: false, sale: 3, rent: 0, by_type: { apartment: 3 }, sale_price: { min: 1850000, max: 1850000 }, rent_price: null, area: { min: 120, max: 120 } };
  const fake = { segments: { 'x-area': st } };
  const { data } = parseFrontMatter(landingPageStubs(fake, [seg]).get('properties/x-area.html'));
  assert.equal(String(data.sitemap), 'false');
  assert.match(String(data.robots), /noindex/);
  const d = landingDescription(seg, st);
  assert.match(d, /^3 عروض في س، مدينة نصر\./);
  assert.match(d, /1\.85 مليون/);           // لا تقريب يغيّر السعر المعلن
  assert.doesNotMatch(d, /إيجار|للإيجار/);  // لا معلومة غير موجودة
});

test('الرئيسية والمعرض يربطان صفحات الهبوط بعدد الشريحة نفسه (لا عدّادات بقواعد مختلفة)', () => {
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(home, /area_\d+_count/);
  assert.match(home, /site\.data\.landing_segments\.segments/);
  assert.match(fs.readFileSync(path.join(ROOT, '_includes/catalog-body.html'), 'utf8'), /include browse-segments\.html/);
  assert.match(fs.readFileSync(path.join(ROOT, '_layouts/landing.html'), 'utf8'), /include browse-segments\.html/);
});
