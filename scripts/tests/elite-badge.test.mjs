// شارة النخبة موحّدة في الصفحة العادية والرئيسية ونتائج البحث والمعرض السينمائي.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';
import { buildListingFacets, ELITE_MIN_PRICE, isEliteListing } from '../lib/listing-facets.mjs';
import { buildPage, MAX_SLIDES, selectLuxury } from '../build-luxury-gallery.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const facets = buildListingFacets(ROOT);
const eliteSlugs = Object.entries(facets.listings).filter(([, f]) => f.elite === true).map(([slug]) => slug);

test('قاعدة النخبة: بيع الشقق من ٨ ملايين، والإيجار يحتاج وسمًا صريحًا', () => {
  assert.equal(ELITE_MIN_PRICE, 8_000_000);
  const ibrahim = facets.listings['ibrahim-nawar-180m-furnished'];
  assert.equal(ibrahim.price, 8_850_000);
  assert.equal(ibrahim.elite, true);
  assert.ok(!facets.listings['ibrahim-nawara-175m'].elite, 'شقة ١٧٥م بسعر ٥ ملايين ليست نخبة');
  const saleBase = { ...ibrahim, price: ELITE_MIN_PRICE };
  assert.equal(isEliteListing(saleBase), true);
  for (const sample of [
    { ...saleBase, price: ELITE_MIN_PRICE - 1 },
    { ...saleBase, in_area: false },
    { ...saleBase, deal: 'rent', elite: false },
    { ...saleBase, type: 'shop' },
    { ...saleBase, image: null },
  ]) assert.equal(isEliteListing(sample), false);

  const rental = {
    in_area: true, deal: 'rent', type: 'apartment', price: 35_000,
    image: '/assets/img/properties/rent-260m.webp',
  };
  assert.equal(isEliteListing(rental), false, 'إيجار عادي لا يصبح نخبة بالسعر أو المساحة وحدهما');
  assert.equal(isEliteListing({ ...rental, elite: true }), true, 'الوسم الصريح يفتح مسار الإيجار');
  for (const sample of [
    { ...rental, elite: true, in_area: false },
    { ...rental, elite: true, type: 'shop' },
    { ...rental, elite: true, image: null },
    { ...rental, elite: true, price: 0 },
  ]) assert.equal(isEliteListing(sample), false);

  for (const [slug, f] of Object.entries(facets.listings)) {
    assert.equal(f.elite === true, isEliteListing(f), `شارة غير متسقة: ${slug}`);
  }
});

test('معرض النخبة لا يضم إلا عروضًا موسومة نخبة ويُحترم سقف الشرائح', () => {
  const block = read('luxury-gallery.html').split('const properties = [')[1].split('        ];')[0];
  const gallerySlugs = [...block.matchAll(/url:\s*"\/properties\/([^/"]+)\//g)].map((m) => m[1]);
  assert.ok(gallerySlugs.every((slug) => eliteSlugs.includes(slug)));
  assert.equal(gallerySlugs.length, Math.min(eliteSlugs.length, MAX_SLIDES));
  assert.match(read('scripts/build-luxury-gallery.mjs'), /u\.elite === true/);
  assert.match(read('scripts/build-luxury-gallery.mjs'), /u\.deal === 'rent'/);
  assert.match(read('assets/data/catalog.json'), /"e":\{\{ _f\.elite \| default: false \| jsonify \}\}/);
});

test('الإيجار الموسوم نخبة يظهر أولًا، وتوضح بيانات المعرض أن السعر شهري', () => {
  const sales = Array.from({ length: 12 }, (_, i) => {
    const slug = `elite-sale-${i + 1}`;
    return {
      id: slug, slug, elite: true, in_area: true, deal: 'sale', type: 'apartment',
      price: 10_000_000 - i * 100_000, area: 220,
      image: `/assets/img/properties/${slug}.webp`,
    };
  });
  const rentals = [
    {
      id: 'elite-rent-260m', slug: 'elite-rent-260m', elite: true, in_area: true,
      deal: 'rent', type: 'apartment', price: 35_000, area: 260,
      image: '/assets/img/properties/elite-rent-260m.webp',
    },
    {
      id: 'ordinary-rent', slug: 'ordinary-rent', elite: false, in_area: true,
      deal: 'rent', type: 'apartment', price: 80_000, area: 280,
      image: '/assets/img/properties/ordinary-rent.webp',
    },
    {
      id: 'out-of-area-rent', slug: 'out-of-area-rent', elite: true, in_area: false,
      deal: 'rent', type: 'apartment', price: 90_000, area: 300,
      image: '/assets/img/properties/out-of-area-rent.webp',
    },
  ];
  const listings = [...rentals, ...sales];
  const facetsFixture = {
    catalog: { order: ['elite-rent-260m', ...sales.map((p) => p.slug), 'ordinary-rent', 'out-of-area-rent'] },
    listings: Object.fromEntries(listings.map((p) => [p.slug, p])),
  };
  const propertiesFixture = {
    properties: listings.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.slug === 'elite-rent-260m' ? 'شقة 260م للإيجار في المنطقة السادسة، مدينة نصر' : `شقة ${p.slug}`,
      price: p.deal === 'rent' ? `${p.price.toLocaleString('en-US')} ج.م شهريًا` : `${p.price.toLocaleString('en-US')} ج.م`,
    })),
  };
  const items = selectLuxury(facetsFixture, propertiesFixture);
  assert.equal(items.length, MAX_SLIDES);
  assert.equal(items[0].deal, 'rent', 'الإيجار المعتمد يظهر أولًا');
  assert.equal(items[0].priceNumeric, 35_000, 'لا يُطبّق حد ٨ ملايين على الإيجار');
  assert.match(items[0].desc, /إيجار شهري/);
  assert.ok(items.every((p) => !p.url.includes('ordinary-rent') && !p.url.includes('out-of-area-rent')));
  assert.equal(items.filter((p) => p.deal === 'sale').length, MAX_SLIDES - 1);

  const generated = buildPage(read('luxury-gallery.html'), items);
  assert.match(generated, /deal: "rent"/);
  assert.match(generated, /"@type": "UnitPriceSpecification"/);
  assert.match(generated, /"unitText": "month"/);
  assert.match(generated, /إيجار شهري/);
  assert.match(generated, /شقق النخبة للبيع والإيجار/);
});

test('listing_facets يقبل وسم elite صريحًا لإيجار الشقق فقط', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nasr-elite-rent-'));
  try {
    fs.mkdirSync(path.join(tempRoot, '_data'), { recursive: true });
    fs.mkdirSync(path.join(tempRoot, '_properties'), { recursive: true });
    fs.mkdirSync(path.join(tempRoot, 'assets', 'img', 'properties'), { recursive: true });
    fs.writeFileSync(path.join(tempRoot, '_data', 'landing_segments.json'), JSON.stringify({ segments: [] }));
    const slugs = ['elite-rent-source', 'ordinary-rent-source'];
    fs.writeFileSync(path.join(tempRoot, '_data', 'listing_publication_order.json'), JSON.stringify({ order: slugs }));

    for (const slug of slugs) {
      const image = `${slug}.webp`;
      fs.writeFileSync(path.join(tempRoot, 'assets', 'img', 'properties', image), 'test-image');
      const lines = [
        '---',
        'layout: property_page',
        'title: "شقة 260م للإيجار في المنطقة السادسة بمدينة نصر"',
        'location: "المنطقة السادسة - مدينة نصر"',
        'price: "35,000 ج.م شهريًا"',
        'priceNumeric: 35000',
        'category: apartments-rent',
        `id: "${slug}"`,
        `slug: "${slug}"`,
        `image_file: "${image}"`,
        'areaNumeric: 260',
      ];
      if (slug === 'elite-rent-source') lines.push('elite: true');
      lines.push('---', '');
      fs.writeFileSync(path.join(tempRoot, '_properties', `${slug}.md`), lines.join('\n'), 'utf8');
    }

    const built = buildListingFacets(tempRoot);
    assert.equal(built.listings['elite-rent-source'].elite, true);
    assert.equal(built.listings['ordinary-rent-source'].elite, undefined);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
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
  for (const scope of ['page-properties', 'homepage', 'layout-property_page', 'page-luxury', 'page-video-preview', 'page-pgimages', 'page-agent']) {
    assert.ok(css.includes(`body.${scope} .elite-badge`), `${scope}: تنسيق الشارة مفقود`);
  }
});

test('كل سطح بصري يوسم شقق النخبة من التصنيف المعتمد فقط: الصور والمساعد والمشابهة والتقييم', async () => {
  const badge = read('_includes/elite-badge.html').trim();
  const photo = read('property-images.html');
  const agent = read('agent.html');
  const valuation = read('tools/valuation.html');
  const related = read('_layouts/property_page.html');
  const css = read('assets/css/style.css');

  // Jekyll يولّد عضوية معرض الصور من listing_facets نفسه، لا من نص السعر في ai-feed.
  const fragment = photo.slice(photo.indexOf('{%- assign _elite_slugs'), photo.indexOf('const ELITE_BADGE_MARKUP'));
  const rendered = await new Liquid({ strictFilters: true }).parseAndRender(fragment, {
    site: { data: { listing_facets: facets } },
  });
  const match = rendered.match(/const ELITE_SLUGS = new Set\((\[[^\]]*\])\)/);
  assert.ok(match, 'معرض الصور لم يولّد قائمة النخبة');
  assert.deepEqual(new Set(JSON.parse(match[1])), new Set(eliteSlugs));
  assert.match(photo, /ELITE_SLUGS\.has\(p\.slug\) \? ELITE_BADGE_MARKUP/);
  assert.ok(photo.includes(badge));

  // معرض المساعد يقرأ e من catalog.json ويتحقق من النطاق بنفس الخريطة.
  assert.match(agent, /new Map\(rows\.map\(/);
  assert.match(agent, /p\.in_nasr_city !== false && scope\.has\(p\.slug\)/);
  assert.match(agent, /elite: scope\.get\(p\.slug\) === true/);
  assert.match(agent, /prop\.elite === true \? GALLERY_ELITE_BADGE/);
  assert.ok(agent.includes(badge));

  // البطاقات المقترحة في صفحة العقار، والمشابهة في أداة التقييم المستقلة.
  assert.match(related, /if rel_f\.elite %\}\{% include elite-badge\.html %\}/);
  assert.match(valuation, /row\.e === true/);
  assert.match(valuation, /elite: eliteSlugs\.has\(p\.slug\)/);
  assert.match(valuation, /p\.elite === true\) media\.insertAdjacentHTML\('beforeend', ELITE_BADGE_MARKUP\)/);
  assert.ok(valuation.includes(badge));
  for (const selector of [
    'body.page-pgimages .pg-card-img > .elite-badge',
    'body.page-agent .gallery-card > .elite-badge',
    'body.layout-property_page .pp-related-card > .elite-badge',
  ]) assert.ok(css.includes(selector), `موضع شارة جديد بلا تنسيق: ${selector}`);
  assert.match(valuation, /\.similar-media > \.elite-badge/);
});
