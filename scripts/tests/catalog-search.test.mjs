// Tests: نواة البحث العربي (assets/js/catalog-search-core.js) + المعرض المرقّم — 2026-10-20
//
// node --test scripts/tests/catalog-search.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { buildListingFacets, catalogPageStubs } from '../lib/listing-facets.mjs';
import { parseFrontMatter } from '../lib/front-matter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// النواة سكربت متصفح عادي (بلا import/export) — نشغّلها في سياق معزول كما يشغّلها المتصفح.
const ctx = {};
vm.createContext(ctx);
vm.runInContext(read('assets/js/catalog-search-core.js'), ctx);
const S = ctx.NasrSearch;
const plain = (x) => JSON.parse(JSON.stringify(x));

// نفس بيانات assets/data/catalog.json لكن مبنية من المصدر مباشرة (بلا Jekyll).
const facets = buildListingFacets(ROOT);
const front = {};
for (const f of fs.readdirSync(path.join(ROOT, '_properties')).filter((x) => x.endsWith('.md'))) {
  const { data } = parseFrontMatter(read(`_properties/${f}`));
  front[String(data.slug || f.replace(/\.md$/, '')).trim()] = data;
}
const ITEMS = facets.catalog.order.map((slug, o) => {
  const f = facets.listings[slug];
  const d = front[slug];
  return S.prepare({ u: `/properties/${slug}/`, t: d.title, l: d.location || 'مدينة نصر', p: d.price, d: f.deal, y: f.type,
    pn: f.price, an: f.area, rn: f.rooms, bn: f.baths, o, i: f.card_image, f: null });
});
const run = (q, ui = {}, sort) => S.search(ITEMS, S.combine(S.parseQuery(q), ui), sort);

test('التطبيع: همزات، ى/ي، ة/ه، تشكيل، تطويل، أرقام عربية وفواصل', () => {
  assert.equal(S.normalize('شَقَّة'), 'شقه');
  assert.equal(S.normalize('أإآٱ'), 'اااا');
  assert.equal(S.normalize('مصطفى'), S.normalize('مصطفي'));
  assert.equal(S.normalize('مـــدينة'), 'مدينه');
  assert.equal(S.normalize('٣ غرف'), '3 غرف');
  assert.equal(S.normalize('۴'), '4');
  assert.equal(S.normalize('٥٬٠٠٠٬٠٠٠'), '5000000');
  assert.equal(S.normalize('5,000,000'), '5000000');
  assert.equal(S.normalize('3,5 مليون'), '3.5 مليون');
  assert.equal(S.normalize('٣٫٥'), '3.5');
  assert.equal(S.normalize('150م²'), '150م2');
});

test('parseAmount: صيغ السعر الشائعة', () => {
  assert.equal(S.parseAmount('5 مليون'), 5000000);
  assert.equal(S.parseAmount('٥ مليون'), 5000000);
  assert.equal(S.parseAmount('2.5 مليون'), 2500000);
  assert.equal(S.parseAmount('مليون ونص'), 1500000);
  assert.equal(S.parseAmount('2 مليون ونص'), 2500000);
  assert.equal(S.parseAmount('20 ألف'), 20000);
  assert.equal(S.parseAmount('5,000,000'), 5000000);
  assert.equal(S.parseAmount('15000 جنيه'), 15000);
  assert.equal(S.parseAmount(''), null);
  assert.equal(S.parseAmount('كلام'), null);
});

test('parseQuery: الاستعلامات الطبيعية المطلوبة', () => {
  let p = S.parseQuery('شقه للبيع');
  assert.equal(p.deal, 'sale'); assert.deepEqual(plain(p.types), ['apartment']); assert.deepEqual(plain(p.text), []);
  p = S.parseQuery('3 غرف');
  assert.deepEqual(plain(p.rooms), { min: 3, max: null });
  p = S.parseQuery('شقة 150 متر');
  assert.equal(p.area.approx, 150); assert.ok(p.area.min < 150 && p.area.max > 150);
  p = S.parseQuery('أقل من 5 مليون');
  // 2026-10-25: «أقل من» حصرية — الحد المساوي لا يطابق
  assert.deepEqual(plain(p.price), { min: null, max: 5000000, maxExclusive: true });
  p = S.parseQuery('من 2 الى 3 مليون');
  assert.deepEqual(plain(p.price), { min: 2000000, max: 3000000 });
  p = S.parseQuery('إيجار تحت 20 ألف');
  assert.equal(p.deal, 'rent'); assert.deepEqual(plain(p.price), { min: null, max: 20000, maxExclusive: true });
  p = S.parseQuery('اكبر من 150م');
  assert.deepEqual(plain(p.area), { min: 150, max: null, minExclusive: true });
  p = S.parseQuery('حتى 150م');
  assert.deepEqual(plain(p.area), { min: null, max: 150 });
  p = S.parseQuery('غرفتين');
  assert.deepEqual(plain(p.rooms), { min: 2, max: null });
  p = S.parseQuery('3 غرف او اكثر 2 حمام');
  assert.deepEqual(plain(p.rooms), { min: 3, max: null }); assert.deepEqual(plain(p.baths), { min: 2 });
});

test('parseQuery: ليس كل رقم فلترًا', () => {
  for (const q of ['عمارة 12', 'المنطقة 10', 'برج 7 مكرم عبيد', 'شقة 150']) {
    const p = S.parseQuery(q);
    assert.equal(p.price, null, q); assert.equal(p.area, null, q); assert.equal(p.rooms, null, q);
  }
  // «المنطقة 10» يُترجم إلى الترتيب المكتوب في العناوين
  assert.deepEqual(plain(S.parseQuery('المنطقة 10').text), ['المنطقه', 'العاشره']);
  // رقم كبير بلا وحدة = سعر واضح
  assert.equal(S.parseQuery('5000000').price.approx, 5000000);
});

test('parseQuery: كل ما فُهم يظهر في understood مع نصه الأصلي', () => {
  const p = S.parseQuery('شقه للبيع 3 غرف اقل من 5 مليون');
  assert.deepEqual(plain(p.understood.map((u) => u.kind)).sort(), ['deal', 'price', 'rooms', 'type']);
  for (const u of p.understood) assert.ok(S.normalize('شقه للبيع 3 غرف اقل من 5 مليون').includes(u.src), u.src);
});

test('البحث على البيانات الحقيقية: «شقه» = «شقة»، والهمزة والياء والأرقام', () => {
  const pairs = [['شقه للبيع', 'شقة للبيع'], ['شقة ٣ غرف', 'شقه 3 غرف'], ['إيجار', 'ايجار'],
    ['مصطفى النحاس', 'مصطفي النحاس'], ['عباس العقاد', 'عباس العقّاد'], ['أقل من ٥ مليون', 'اقل من 5 مليون']];
  for (const [a, b] of pairs) {
    const ra = run(a).map((x) => x.u), rb = run(b).map((x) => x.u);
    assert.ok(ra.length > 0, a);
    assert.deepEqual(ra, rb, `${a} ≠ ${b}`);
  }
});

test('النتائج تحترم كل قيد فعلًا', () => {
  for (const it of run('شقه للبيع')) { assert.equal(it.d, 'sale'); assert.equal(it.y, 'apartment'); }
  for (const it of run('3 غرف')) assert.ok(it.rn >= 3);
  for (const it of run('اقل من 5 مليون')) { assert.ok(it.pn <= 5000000); assert.equal(it.d, 'sale', 'إيجار شهري لا يطابق سعر مليون'); }
  for (const it of run('ايجار تحت 20 الف')) { assert.equal(it.d, 'rent'); assert.ok(it.pn <= 20000); }
  for (const it of run('شقة 150 متر')) assert.ok(it.an >= 127 && it.an <= 173, String(it.an));
  for (const it of run('مكرم عبيد')) assert.ok(S.normalize(it.t + ' ' + it.l).includes('مكرم'));
  // «بعباس» = «عباس» (حرف جر ملتصق)
  assert.deepEqual(run('محل بعباس العقاد').map((x) => x.u), run('محل عباس العقاد').map((x) => x.u));
});

test('فلاتر الواجهة مع النص: AND، والتعارض يعطي صفرًا لا نتائج خاطئة', () => {
  const r = run('', { deal: 'sale', types: ['apartment'], price: { min: null, max: 5000000 }, rooms: { min: 3, max: null } });
  assert.ok(r.length > 0);
  for (const it of r) { assert.equal(it.d, 'sale'); assert.equal(it.y, 'apartment'); assert.ok(it.pn <= 5000000 && it.rn >= 3); }
  assert.equal(run('للبيع', { deal: 'rent' }).length, 0);
  assert.equal(run('', {}).length, ITEMS.length, 'بلا قيود = كل عقارات مدينة نصر');
});

test('العيادة بفلتر مستقل: ليست شقة أو مكتبًا، ويظهر إعلان أنور المفتي في البحث', () => {
  const slug = '/properties/clinic-sale-anwar-elmofty-146m/';
  assert.deepEqual(plain(S.parseQuery('عيادة للبيع').types), ['clinic']);
  assert.ok(run('عيادة للبيع').some((it) => it.u === slug));
  assert.deepEqual(run('', { types: ['clinic'] }).map((it) => it.u), [slug]);
  assert.ok(!run('', { types: ['apartment'] }).some((it) => it.u === slug));
  assert.ok(!run('', { types: ['office'] }).some((it) => it.u === slug));
  const js = read('assets/js/catalog.js');
  assert.match(js, /office: \['office'\], clinic: \['clinic'\]/);
});

// ═══ اختبار رجوع من التدقيق العملي (2026-10-25): حدود صارمة + «شهريًا» + «بالضبط» ═══
test('التدقيق ١–٢: «بالضبط» مساواة تامة و«أكبر من» حصرية', () => {
  const p = S.parseQuery('شقة 150 متر بالضبط');
  assert.deepEqual(plain(p.area), { min: 150, max: 150, exact: 150 });
  assert.deepEqual(plain(p.text), [], '«بالضبط» ليست كلمة بحث نصية');
  const exact = run('شقة 150 متر بالضبط');
  assert.ok(exact.length > 0, 'توجد وحدات 150م في البيانات');
  for (const it of exact) assert.equal(it.an, 150, it.u);

  const over = run('شقة أكبر من 150 متر');
  assert.ok(over.length > 0);
  for (const it of over) assert.ok(it.an > 150, `${it.u} = ${it.an}`);

  const around = run('شقة 150 متر');
  assert.ok(around.every((it) => it.an >= 128 && it.an <= 173), 'الرقم بلا «بالضبط» نافذة تقريب');
  assert.ok(around.some((it) => it.an !== 150), 'التقريب يوسّع النافذة فعلًا');
});

test('التدقيق ٣–٥: «شهريًا» وحدة سعر لا كلمة بحث', () => {
  for (const q of ['شقة أقل من 20000 جنيه شهرياً', 'شقة للإيجار أقل من 20 ألف جنيه شهرياً']) {
    const p = S.parseQuery(q);
    assert.equal(p.deal, 'rent', q);
    assert.equal(p.price.monthly, true, q);
    assert.equal(p.price.maxExclusive, true, q);
    assert.deepEqual(plain(p.text), [], `${q}: لا كلمات نصية متبقية`);
    const r = run(q);
    assert.ok(r.length > 0, `${q}: الإيجارات الشهرية يجب أن تُطابق`);
    for (const it of r) { assert.equal(it.d, 'rent'); assert.ok(it.pn < 20000, String(it.pn)); }
    assert.ok(!r.some((it) => it.pn === 20000), 'أقل من 20,000 تستبعد 20,000');
  }
  const inc = run('شقة للإيجار حتى 20000 جنيه شهرياً');
  assert.ok(inc.some((it) => it.pn === 20000), '«حتى» تشمل 20,000');
  assert.equal(S.parseQuery('شقة للإيجار حتى 20000 جنيه شهرياً').price.maxExclusive, undefined);
  for (const it of inc) { assert.equal(it.d, 'rent'); assert.ok(it.pn <= 20000); }
  // «شهريًا» لا تُطابق بيعًا أبدًا
  assert.ok(run('شقة 20000 جنيه شهريا').every((it) => it.d === 'rent'));
  assert.deepEqual(plain(S.parseQuery('شقة للبيع 5 مليون شهرياً').text), []);
});

test('التدقيق ٦–٧: «أقل من 5 مليون» تستبعد 5,000,000 و«حتى» تشملها', () => {
  const lt = run('شقة للبيع أقل من 5 مليون');
  assert.ok(lt.length > 0);
  for (const it of lt) { assert.equal(it.d, 'sale'); assert.ok(it.pn < 5000000, String(it.pn)); }
  const upTo = run('شقة للبيع حتى 5 مليون');
  assert.ok(upTo.some((it) => it.pn === 5000000), 'حتى = شاملة');
  assert.ok(upTo.length > lt.length);
  // القيد الصريح في الفلاتر يحافظ على الحصرية أيضًا
  const ui = run('', { price: { min: null, max: 5000000, maxExclusive: true } });
  assert.ok(ui.every((it) => !(it.d === 'sale' && it.pn === 5000000)));
});

test('التدقيق ٨–١٢: التكافؤ والنطاق والتعارض', () => {
  assert.deepEqual(run('شقة ٣ غرف').map((x) => x.u), run('شقة 3 غرف').map((x) => x.u));
  for (const it of run('شقة 3 غرف')) assert.ok(it.rn >= 3);
  const approx = S.parseQuery('شقة 200 متر تقريبًا');
  assert.equal(approx.area.approx, 200);
  assert.ok(approx.area.min < 200 && approx.area.max > 200);
  assert.equal(run('شقة للبيع', { deal: 'rent' }).length, 0);
  for (const q of ['فيلا للبيع في الرحاب', 'التجمع الخامس']) assert.equal(run(q).length, 0, q);
  // الأرقام غير الأبعاد لا تصبح فلاتر
  assert.equal(S.parseQuery('عمارة 12').area, null);
});

test('القيم المجهولة: لا تطابق فلترًا رقميًا وتُرتَّب في النهاية', () => {
  const withPrice = ITEMS.filter((x) => x.pn > 0).length;
  assert.equal(run('', { price: { min: 1, max: null } }).length, withPrice);
  const asc = run('', {}, 'price-asc');
  const firstNull = asc.findIndex((x) => !(x.pn > 0));
  if (firstNull !== -1) assert.ok(asc.slice(firstNull).every((x) => !(x.pn > 0)));
  for (let i = 1; i < (firstNull === -1 ? asc.length : firstNull); i += 1) assert.ok(asc[i - 1].pn <= asc[i].pn);
  // «الأحدث» = ترتيب المعرض الثابت في صفحات HTML
  assert.deepEqual(run('', {}, 'newest').map((x) => x.o), ITEMS.map((x) => x.o));
});

test('البحث والفلترة الافتراضية يبدآن بآخر عرض منشور من الترتيب المراجع', () => {
  const latest = facets.catalog.order[0];
  assert.equal(latest, 'apartment-rent-furnished-imad-eldin-kamel-175m');
  assert.equal(run('', {}, 'newest')[0].u, `/properties/${latest}/`);
  // استعلام «شقة» يستبعد محل البيع في الرأس — أول النتائج أحدث شقة منشورة
  assert.equal(run('شقة للايجار', {}, 'newest')[0].u, '/properties/apartment-rent-furnished-imad-eldin-kamel-175m/');
});

test('لا تسرّب خارج النطاق: بيانات البحث والمعرض لعقارات مدينة نصر فقط', () => {
  for (const slug of facets.catalog.order) assert.equal(facets.listings[slug].in_area, true, slug);
  assert.equal(facets.catalog.order.length, facets.totals.in_area);
  for (const q of ['مصر الجديده', 'التجمع', 'الرحاب', 'هليوبوليس']) assert.equal(run(q).length, 0, q);
  assert.match(read('assets/data/catalog.json'), /_facets\.catalog\.order/);
});

test('الترقيم: صفحات HTML ثابتة لكل الشرائح، وكل عقار في صفحة واحدة بالضبط', () => {
  const { per_page: per, total_pages: pages, order } = facets.catalog;
  assert.equal(pages, Math.ceil(order.length / per));
  const stubs = catalogPageStubs(facets);
  assert.equal(stubs.size, pages - 1);
  for (let n = 2; n <= pages; n += 1) {
    const file = `properties/page/${n}.html`;
    assert.equal(read(file), stubs.get(file), `${file} قديم — شغّل build-listing-facets`);
    assert.match(stubs.get(file), new RegExp(`permalink: /properties/page/${n}/`));
  }
  const extra = fs.readdirSync(path.join(ROOT, 'properties/page')).filter((f) => !stubs.has(`properties/page/${f}`));
  assert.deepEqual(extra, []);
  const body = read('_includes/catalog-body.html');
  assert.match(body, /for _slug in _facets\.catalog\.order limit: _per offset: _offset/);
  assert.match(body, /rel="prev"/); assert.match(body, /rel="next"/); assert.match(body, /aria-current="page"/);
  assert.doesNotMatch(body.replace(/{%-?\s*comment[\s\S]*?endcomment\s*-?%}/g, ''), /تحميل المزيد|load more/i);
  assert.match(read('properties.html'), /catalog_page: 1/);
});

test('بطاقة JS تطابق بطاقة Liquid (نفس الأصناف والحقول)', () => {
  const liquid = read('_includes/property-card.html');
  const js = read('assets/js/catalog.js');
  for (const cls of ['pl-card', 'pl-card-img-wrap', 'pl-card-img', 'pl-card-badge', 'pl-card-body', 'pl-card-title',
    'pl-card-specs', 'pl-card-location', 'pl-card-footer', 'pl-card-price', 'pl-card-arrow', 'img-ph']) {
    assert.ok(liquid.includes(cls), `Liquid: ${cls}`);
    assert.ok(js.includes(cls), `JS: ${cls}`);
  }
  for (const s of ['width="400" height="300"', 'loading="lazy"', 'م²', 'غرف', 'حمام', 'للإيجار', 'للبيع']) {
    assert.ok(liquid.includes(s) && js.includes(s), s);
  }
});

test('إمكانية الوصول في المعرض: تسميات، أزرار حالة، إعلان النتائج', () => {
  const body = read('_includes/catalog-body.html');
  for (const id of ['plSearch', 'plSort', 'plPmin', 'plPmax', 'plAmin', 'plAmax', 'plRooms']) {
    assert.match(body, new RegExp(`<label for="${id}"`), id);
  }
  assert.match(body, /role="search"/);
  assert.match(body, /id="plStatus" role="status" aria-live="polite"/);
  const chips = body.match(/class="pl-chip(?: active)?"[^>]*>/g) || [];
  assert.ok(chips.length >= 8);
  for (const c of chips) assert.match(c, /aria-pressed="(true|false)"/);
  assert.match(body, /type="submit"/, 'زر إرسال: Enter يعمل حتى مع عدة حقول');
});

// ═══ كلام العملاء الفعلي في السوق (2026-11-30): لهجة الطلبات، المعالم، وFAQPage ═══
test('لهجة السوق الحقيقية: «رينج»، «قانون جديد»، «مكتب هندسي»، «شقتين مفتوحين»، وتهجئة الشوارع', () => {
  const r1 = S.parseQuery('مهتمة أشتري شقة في عمارات التوفيق رينج 3 مليون');
  assert.equal(r1.deal, 'sale');
  assert.deepEqual(plain(r1.types), ['apartment']);
  assert.equal(r1.price.approx, 3000000);
  assert.ok(!r1.text.includes('رينج'), 'رينج أداة تقريب وليست كلمة إلزامية في العنوان');

  const r2 = S.parseQuery('عاوز شقة قانون جديد 3 غرف المنطقة السادسة');
  assert.equal(r2.deal, 'rent');
  assert.deepEqual(plain(r2.rooms), { min: 3, max: null });
  assert.ok(run('عاوز شقة قانون جديد المنطقة السادسة').every((it) => it.d === 'rent'));

  const r3 = run('مكتب هندسي كابول');
  assert.ok(r3.length > 0, '«مكتب هندسي كابول» يجد المقرات الإدارية في كابول');
  for (const it of r3) assert.ok(it.y === 'office' || S.normalize(it.t).includes('اداري'));

  const r4 = S.parseQuery('شقتين مفتوحين على بعض للبيع');
  assert.equal(r4.deal, 'sale');
  assert.deepEqual(plain(r4.types), ['apartment', 'villa']);

  // توحيد تهجئات شوارع مدينة نصر الدارجة
  assert.deepEqual(run('أبو داوود الظاهري').map((x) => x.u), run('أبو داود الظاهري').map((x) => x.u));
  assert.ok(run('أبو داوود الظاهري').length > 0);
  assert.deepEqual(run('إبراهيم نوارة').map((x) => x.u), run('إبراهيم نوار').map((x) => x.u));
  assert.ok(run('إبراهيم نوارة').length > 0);
});

test('المعالم والكمبوندات الدارجة تربط العميل بنطاقها وتقدّم التطابق المباشر أولًا', () => {
  // حديقة الطفل: العروض التي تذكر حديقة الطفل حرفيًا في الصدارة ثم نطاق مكرم عبيد / المنطقة السادسة
  const childPark = run('شقة بجوار حديقة الطفل');
  assert.ok(childPark.length >= 3);
  assert.match(S.normalize(childPark[0].t + ' ' + childPark[0].l), /حديقه الطفل/);

  // معالم كانت ترجع صفرًا في السابق وتملك عروضًا حقيقية في نفس المربع
  for (const q of ['مصر للتعمير', 'شقة قرب سيتي ستارز', 'أبراج الفرسان', 'كمبوند الفردوس', 'دار الدفاع الجوي', 'شركة إنبي', 'السلاب']) {
    const res = run(q);
    assert.ok(res.length > 0, `المعلم الدارج «${q}» يجب أن يرجع عروض نطاقه في مدينة نصر`);
  }
});

test('FAQPage المهيكلة وإجابات llms.txt المباشرة صالحة ومتسقة مع سياسة 1.5%', () => {
  for (const page of ['add-your-property.html', 'properties.html']) {
    const src = read(page);
    const blocks = [...src.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const faqRaw = blocks.find((b) => b.includes('"@type": "FAQPage"'));
    assert.ok(faqRaw, `${page}: يجب أن يتضمن FAQPage JSON-LD`);
    const cleaned = faqRaw
      .replace(/\{\{\s*site\.url\s*\}\}/g, 'https://nasr-realestate.github.io')
      .replace(/\{%-?[\s\S]*?-?%\}/g, '');
    const parsed = JSON.parse(cleaned);
    assert.equal(parsed['@type'], 'FAQPage');
    assert.ok(Array.isArray(parsed.mainEntity) && parsed.mainEntity.length >= 4, `${page}: أسئلة كافية`);
    for (const q of parsed.mainEntity) {
      assert.equal(q['@type'], 'Question');
      assert.ok(q.name && q.acceptedAnswer && q.acceptedAnswer.text.length > 30);
    }
  }
  const llms = read('llms.txt');
  assert.match(llms, /عندي شقة أو محل أو مقر إداري في مدينة نصر/);
  assert.match(llms, /هل يسوّق سمسار طلبك المقرات الإدارية/);
  assert.match(llms, /عمولة البيع 1\.5%/);
  assert.doesNotMatch(llms, /2\.5%/);
});
