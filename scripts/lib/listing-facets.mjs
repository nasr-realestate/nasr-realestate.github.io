/**
 * ═══════════════════════════════════════════════════════════════
 *  scripts/lib/listing-facets.mjs — بيانات الواجهة المشتقة لكل عقار (2026-10-20)
 * ───────────────────────────────────────────────────────────────
 *  لماذا؟ كانت الواجهة (الرئيسية، المعرض، العقارات المشابهة) تصنّف العقار
 *  داخل Liquid بقواعد نصية مختلفة في كل صفحة (`title contains "إيجار"` هنا،
 *  و`price contains "شهرياً"` هناك)، ولا تعرف شيئًا عن نطاق مدينة نصر —
 *  فظهرت 12 وحدة في مصر الجديدة والتجمع والرحاب على صفحات «عقارات مدينة نصر».
 *
 *  هذا الملف يجمع مصدرين موجودين ومُختبرين أصلًا، ولا يخترع قواعد جديدة:
 *    • التصنيف (بيع/إيجار، النوع، الأرقام): scripts/lib/properties.mjs
 *      — نفس منطق ai-feed.json و/api.
 *    • النطاق الجغرافي: detectOutOfScope() من Worker المزامنة إلى D1
 *      — نفس السياسة التي تمنع كتابة أي وحدة خارج النطاق في D1، ونفس قائمة
 *        OUT_OF_SCOPE_IDS المعتمدة في deploy-properties-sync.yml.
 *  ويضيف عضوية صفحات الهبوط من _data/landing_segments.json.
 *
 *  المخرج حتمي (بلا طوابع زمنية) حتى يُقارن في CI بالنسخة المحفوظة.
 * ═══════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { parseFrontMatter } from './front-matter.mjs';
import { normalizeProperty } from './properties.mjs';
import { __test as syncWorker } from '../../_worker/properties-sync-worker.js';

const { detectOutOfScope, normalizeArabic, containsToken } = syncWorker;

/**
 * قاعدة عضوية النخبة الموحدة للمعرض وبطاقات الموقع:
 * - البيع: شقة داخل مدينة نصر، بسعر ٨ ملايين فأكثر، ولها صورة.
 * - الإيجار: شقة داخل مدينة نصر، لها صورة، وموسومة صراحةً `elite: true` في مصدرها.
 * لا يُصنَّف إيجارٌ عاديّ نخبةً لمجرد ارتفاع إيجاره أو مساحته.
 */
export const ELITE_MIN_PRICE = 8_000_000;
export function isEliteListing(listing) {
  const common = listing.in_area === true && listing.type === 'apartment' && Boolean(listing.image);
  if (!common) return false;
  if (listing.deal === 'sale') {
    return typeof listing.price === 'number' && listing.price >= ELITE_MIN_PRICE;
  }
  return listing.deal === 'rent' && listing.elite === true &&
    typeof listing.price === 'number' && Number.isFinite(listing.price) && listing.price > 0;
}

/**
 * ترتيب نشر مُراجَع، مستقل عن date (قد يكون تاريخ استلام العرض لا تاريخ نشره).
 * لا نُدخل عرضًا جديدًا في المعرض بالتخمين: يجب تسجيله صراحةً في القائمة.
 * تقرأ الدالة نسختها المحلية فقط؛ لا Git أو GitHub API أو أي كتابة في D1.
 */
export function validatedCatalogOrder(order, listings) {
  if (!Array.isArray(order) || order.some((slug) => typeof slug !== 'string')) {
    throw new Error('listing_publication_order.json: order must be an array of slugs');
  }
  const inArea = new Set(Object.keys(listings).filter((slug) => listings[slug].in_area));
  const seen = new Set();
  for (const slug of order) {
    if (seen.has(slug)) throw new Error(`listing_publication_order.json: duplicate slug ${slug}`);
    if (!inArea.has(slug)) throw new Error(`listing_publication_order.json: unknown or out-of-area slug ${slug}`);
    seen.add(slug);
  }
  const missing = [...inArea].filter((slug) => !seen.has(slug));
  if (missing.length) {
    throw new Error(`listing_publication_order.json: add new in-area listing(s) in publication order: ${missing.join(', ')}`);
  }
  return [...order];
}

/** لقطات الفيديو من صور الإعلان المسجّلة فعلًا؛ لا مرفقات أو ملفات غير مرتبطة بالوحدة. */
function listingVideoImages(data, imgDir) {
  if (!data.video_images) return null;
  const scenes = String(data.video_images).split(',').map((name) => name.trim());
  const registered = new Set([
    data.image_file, data.image_2, data.image_3, data.image_4, data.image_5, data.image_6,
  ].filter(Boolean));
  if (scenes.length < 1 || scenes.length > 5 || new Set(scenes).size !== scenes.length ||
    scenes.some((name) => !/^[a-z0-9][a-z0-9_-]*\.webp$/i.test(name) ||
      !registered.has(name) || !fs.existsSync(path.join(imgDir, name)))) {
    throw new Error(`لقطات فيديو غير صالحة أو ليست صور الإعلان: ${data.slug}`);
  }
  return scenes;
}

/** نص النطاق — نفس الحقول التي يفحصها Worker المزامنة (buildRecord). */
export function scopeText(data, file) {
  return [data.location, data.title, data.description, data.meta_description, file]
    .filter(Boolean)
    .join(' ');
}

/**
 * مطابقة عبارة كاملة على نص الموقع بعد التطبيع العربي — بنفس containsToken
 * الذي يستعمله Worker المزامنة، فتُطابق «لمصطفى النحاس» و«ومصطفى النحاس»
 * ولا تُطابق «مصر للطيران» عند البحث عن «شارع الطيران».
 */
export function locationMatches(location, phrases = []) {
  const hay = ` ${normalizeArabic(location)} `;
  return phrases.some((p) => {
    const needle = normalizeArabic(p);
    return Boolean(needle) && containsToken(hay, needle);
  });
}

export function segmentMembers(listing, location, segments) {
  const out = [];
  if (!listing.in_area) return out; // صفحات الهبوط لمدينة نصر فقط
  for (const seg of segments) {
    if (seg.deal && seg.deal !== listing.deal) continue;
    if (Array.isArray(seg.types) && !seg.types.includes(listing.type)) continue;
    if (Array.isArray(seg.match) && !locationMatches(location, seg.match)) continue;
    out.push(seg.key);
  }
  return out;
}

const positive = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null);
/**
 * المساحة: أقل من 15م² ليست مساحة وحدة بل خطأ إدخال (مثال حقيقي: area: «4 غرف + 4
 * ريسبشن» → areaNumeric: 4). لا نصحّحها بتخمين؛ نُسقطها من الفلاتر والترتيب فقط.
 */
const plausibleArea = (n) => (positive(n) !== null && n >= 15 ? n : null);

function range(values) {
  const v = values.filter((x) => x !== null).sort((a, b) => a - b);
  return v.length ? { min: v[0], max: v[v.length - 1] } : null;
}

/** فيديو منشور مرتبط بالـslug؛ المسار الصريح للوحدات الأخرى لا يدخل صفحة «شقق بالفيديو». */
export function publishedListingVideo(root, slug, requested, hasPoster) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    if (requested) throw new Error(`slug غير صالح للفيديو: ${slug}`);
    return null;
  }
  const explicit = `/assets/video/properties/${slug}.mp4`;
  if (requested && requested !== explicit) throw new Error(`مسار فيديو غير مطابق للعقار: ${slug}`);
  if (!hasPoster) {
    if (requested) throw new Error(`الفيديو بلا صورة للعقار: ${slug}`);
    return null;
  }
  const videoPath = requested || `/assets/video/preview/${slug}.mp4`;
  const videoFile = path.join(root, videoPath.slice(1));
  if (!fs.existsSync(videoFile)) {
    if (requested) throw new Error(`ملف فيديو العرض مفقود: ${slug}`);
    return null;
  }
  const stat = fs.statSync(videoFile);
  if (!stat.isFile() || stat.size < 32) throw new Error(`ملف فيديو العرض غير صالح: ${slug}`);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(videoFile)).digest('hex').slice(0, 8);
  return `${videoPath}?v=${hash}`;
}

/**
 * @param {string} root جذر المستودع
 * @returns {{min_listings_for_index:number, totals:object, segments:object, listings:object}}
 */
export function buildListingFacets(root) {
  const config = JSON.parse(fs.readFileSync(path.join(root, '_data', 'landing_segments.json'), 'utf8'));
  const segments = config.segments || [];
  const minIndex = Number(config.min_listings_for_index) || 6;
  const perPage = Number(config.catalog_per_page) || 24;
  const dir = path.join(root, '_properties');
  const imgDir = path.join(root, 'assets', 'img', 'properties');

  const listings = {};
  const locations = {};
  // بصمة مستقرة للمصدر: تبطل كاش فهرس البحث عندما يتغير محتوى العرض أو ترتيبه.
  const sourceFingerprint = crypto.createHash('sha256');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    sourceFingerprint.update(file).update('\0').update(raw).update('\0');
    const { data } = parseFrontMatter(raw);
    const norm = normalizeProperty(data, file.replace(/\.md$/, ''));
    const reasons = detectOutOfScope(scopeText(data, file));
    if (data.elite !== undefined && data.elite !== null && typeof data.elite !== 'boolean') {
      throw new Error(`_properties/${file}: elite must be a YAML boolean`);
    }
    const imageFile = norm.imageFile;
    const original = imageFile && fs.existsSync(path.join(imgDir, imageFile));
    const card = imageFile && fs.existsSync(path.join(imgDir, 'cards', imageFile));
    // الفيديو اختياري: MP4 منشور ومطابق للـslug وصورة حقيقية؛ لا ملف من مجلد خاص.
    const video = publishedListingVideo(root, norm.slug, data.video_file, Boolean(card || original));
    const listing = {
      id: norm.id,
      in_area: reasons.length === 0,
      out_of_area_reasons: reasons,
      deal: norm.transaction,
      type: norm.propertyType,
      furnished: norm.furnished,
      price: positive(norm.priceNumeric),
      area: plausibleArea(norm.areaNumeric),
      rooms: positive(norm.roomsNumeric),
      baths: positive(norm.bathsNumeric),
      // مصدر صورة البطاقة: النسخة 4:3 إن وُجدت، وإلا الأصل (لا 404 ثم onerror)،
      // وإلا null (عنصر نائب بلا صورة وهمية).
      date: String(data.date || '').slice(0, 10),
      card_image: card ? `/assets/img/properties/cards/${imageFile}` : original ? `/assets/img/properties/${imageFile}` : null,
      image: original ? `/assets/img/properties/${imageFile}` : null,
      segments: [],
    };
    // تظل مبيعات النخبة مشتقة من حد السعر؛ الإيجار يحتاج اختيارًا صريحًا من المصدر.
    // لا نُخرج العلم إلا بعد اجتياز النوع والنطاق والصورة والسعر.
    if (isEliteListing({ ...listing, elite: data.elite === true })) listing.elite = true;
    // الفيديو ليس شارة نخبة: أي نوع عقار يمكن أن يملك فيديو بعد نشره وصورته.
    if (video) listing.video = video;
    const videoImages = listingVideoImages(data, imgDir);
    if (videoImages) listing.video_images = videoImages;
    listing.segments = segmentMembers(listing, data.location || '', segments);
    if (listings[norm.slug]) throw new Error(`slug مكرر في _properties: ${norm.slug}`);
    listings[norm.slug] = listing;
    locations[norm.slug] = data.location || '';
  }

  const all = Object.values(listings);
  const inArea = all.filter((l) => l.in_area);
  const segmentStats = {};
  for (const seg of segments) {
    const rows = inArea.filter((l) => l.segments.includes(seg.key));
    const count = (fn) => rows.filter(fn).length;
    segmentStats[seg.key] = {
      count: rows.length,
      indexable: rows.length >= minIndex,
      sale: count((l) => l.deal === 'sale'),
      rent: count((l) => l.deal === 'rent'),
      by_type: Object.fromEntries(
        [...new Set(rows.map((l) => l.type))].sort().map((t) => [t, count((l) => l.type === t)]),
      ),
      sale_price: range(rows.filter((l) => l.deal === 'sale').map((l) => l.price)),
      rent_price: range(rows.filter((l) => l.deal === 'rent').map((l) => l.price)),
      area: range(rows.map((l) => l.area)),
    };
  }

  // ترتيب النشر المُراجَع؛ نفس المصدر للرئيسية والـhero والمعرض والبحث.
  // التواريخ في front matter ليست دائمًا أوقات النشر الفعلية ولا تحسم تعادل اليوم.
  const publication = JSON.parse(fs.readFileSync(path.join(root, '_data/listing_publication_order.json'), 'utf8'));
  const catalogOrder = validatedCatalogOrder(publication.order, listings);

  // «عقارات مشابهة» حتمية (كانت `sample: 3` عشوائية في كل بناء، تشمل وحدات خارج
  // مدينة نصر، وبصور أصلية ثقيلة بلا أبعاد). المعيار: نفس المعاملة إلزامي، ثم نفس
  // النوع، ثم نفس المنطقة (صفحة هبوط مشتركة)، ثم أقرب سعر، ثم ترتيب المعرض.
  // لا نوصي بشقق على صفحة عيادة ولا بعيادة على صفحة شقة؛ عند غياب عيادة
  // مماثلة تُترك توصيات العيادة فارغة بدل اختلاق مقارنة سكنية.
  const orderIndex = new Map(catalogOrder.map((slug, i) => [slug, i]));
  const areaKeys = new Set(segments.filter((s) => Array.isArray(s.match)).map((s) => s.key));
  for (const [slug, l] of Object.entries(listings)) {
    const myAreas = l.segments.filter((k) => areaKeys.has(k));
    const myArea = myAreas.length ? myAreas : segmentMembers({ ...l, in_area: true }, locations[slug], segments).filter((k) => areaKeys.has(k));
    const priceGap = (o) => (l.price && o.price ? Math.abs(Math.log(o.price / l.price)) : Infinity);
    const compatible = (s) => listings[s].type === 'clinic' ? l.type === 'clinic' : l.type !== 'clinic';
    l.related = catalogOrder
      .filter((s) => s !== slug && listings[s].deal === l.deal && listings[s].card_image && compatible(s))
      .map((s) => ({ s, o: listings[s] }))
      .sort((a, b) => (
        (Number(b.o.type === l.type) - Number(a.o.type === l.type)) ||
        (Number(b.o.segments.some((k) => myArea.includes(k))) - Number(a.o.segments.some((k) => myArea.includes(k)))) ||
        (priceGap(a.o) - priceGap(b.o)) ||
        (orderIndex.get(a.s) - orderIndex.get(b.s))
      ))
      .slice(0, 3)
      .map((x) => x.s);
  }

  const catalogVersion = crypto.createHash('sha256')
    .update(sourceFingerprint.digest())
    .update(JSON.stringify(catalogOrder.map((slug) => listings[slug])))
    .digest('hex').slice(0, 12);

  return {
    _comment: 'مولّد آليًا — لا تعدّله يدويًا. node scripts/build-listing-facets.mjs',
    min_listings_for_index: minIndex,
    totals: {
      all: all.length,
      in_area: inArea.length,
      out_of_area: all.length - inArea.length,
      in_area_sale: inArea.filter((l) => l.deal === 'sale').length,
      in_area_rent: inArea.filter((l) => l.deal === 'rent').length,
    },
    catalog: {
      per_page: perPage,
      total_pages: Math.max(1, Math.ceil(catalogOrder.length / perPage)),
      version: catalogVersion,
      order: catalogOrder,
    },
    out_of_area_slugs: Object.keys(listings).filter((s) => !listings[s].in_area).sort(),
    segments: segmentStats,
    listings,
  };
}

export function renderListingFacets(root) {
  return `${JSON.stringify(buildListingFacets(root), null, 2)}\n`;
}

/**
 * صفحات الترقيم الثابتة /properties/page/N/ (N ≥ 2). Jekyll على GitHub Pages لا
 * يرقّم المجموعات (jekyll-paginate للتدوينات فقط ولا إضافات مخصصة)، فنولّد
 * ملفات قصيرة يعرض كل منها شريحة من catalog.order عبر _includes/catalog-body.html.
 * @returns {Map<string,string>} مسار نسبي ← محتوى
 */
export function catalogPageStubs(facets) {
  const out = new Map();
  const total = facets.catalog.total_pages;
  for (let n = 2; n <= total; n += 1) {
    out.set(`properties/page/${n}.html`, [
      '---',
      '# مولّد آليًا — node scripts/build-listing-facets.mjs (لا تعدّله يدويًا)',
      'layout: default',
      'body_class: page-properties',
      `title: "معرض عقارات مدينة نصر — صفحة ${n} من ${total}"`,
      `description: "صفحة ${n} من ${total} في معرض سمسار طلبك: شقق ومحلات ومكاتب وعيادات للبيع والإيجار داخل مدينة نصر، بالسعر والمساحة والموقع لكل عرض."`,
      `permalink: /properties/page/${n}/`,
      'image: "/assets/img/social-properties.jpg"',
      'hide_navbar: true',
      `catalog_page: ${n}`,
      '---',
      '{% include schema-catalog.html %}',
      '{% include catalog-body.html %}',
      '',
    ].join('\n'));
  }
  return out;
}

const arNum = (n) => Number(n).toLocaleString('en-US');
function fmtEGP(v) {
  if (v >= 1e6) return `${(Math.round(v / 1e4) / 100).toString()} مليون`;
  if (v >= 1e3) return `${arNum(Math.round(v / 1e3))} ألف`;
  return arNum(v);
}
const offersAr = (n) => (n === 1 ? 'عرض واحد' : n === 2 ? 'عرضان' : n <= 10 ? `${n} عروض` : `${n} عرضًا`);

/** وصف ميتا من الأرقام الفعلية فقط (لا صياغة تسويقية بلا مصدر). */
export function landingDescription(seg, st) {
  const place = seg.kind === 'area' ? `${seg.short}، مدينة نصر` : 'مدينة نصر';
  const parts = [`${offersAr(st.count)} ${seg.kind === 'area' ? 'في' : 'من'} ${seg.kind === 'area' ? place : seg.short + ' في ' + place}`];
  if (st.sale && st.rent) parts[0] += ` (${st.sale} للبيع و${st.rent} للإيجار)`;
  const bits = [];
  if (st.sale_price) bits.push(st.sale_price.min === st.sale_price.max ? `البيع ${fmtEGP(st.sale_price.min)} ج.م` : `البيع من ${fmtEGP(st.sale_price.min)} إلى ${fmtEGP(st.sale_price.max)} ج.م`);
  if (st.rent_price) bits.push(st.rent_price.min === st.rent_price.max ? `الإيجار ${fmtEGP(st.rent_price.min)} ج.م شهريًا` : `الإيجار من ${fmtEGP(st.rent_price.min)} إلى ${fmtEGP(st.rent_price.max)} ج.م شهريًا`);
  if (st.area) bits.push(st.area.min === st.area.max ? `مساحة ${st.area.min} م²` : `مساحات من ${st.area.min} إلى ${st.area.max} م²`);
  return `${parts[0]}. ${bits.join('، ')}. الأسعار كما أعلنها الملاك — تواصل مع طارق طنطاوي.`;
}

const TYPE_PLURAL = { apartment: 'شقق', villa: 'دوبلكس/فيلات', shop: 'محلات', office: 'مكاتب وإداري', clinic: 'عيادات', warehouse: 'مخازن' };
const fmtRange = (r, unit) => (r.min === r.max ? `${fmtEGP(r.min)} ${unit}` : `من ${fmtEGP(r.min)} إلى ${fmtEGP(r.max)} ${unit}`);

/** حقائق الصفحة — كلها محسوبة من العروض المنشورة الآن، لا شيء مكتوب يدويًا. */
export function landingFacts(st) {
  const facts = [['العروض المنشورة', st.sale && st.rent ? `${st.count} (${st.sale} للبيع، ${st.rent} للإيجار)` : String(st.count)]];
  if (st.sale_price) facts.push(['أسعار البيع المعلنة', fmtRange(st.sale_price, 'ج.م')]);
  if (st.rent_price) facts.push(['الإيجار الشهري المعلن', fmtRange(st.rent_price, 'ج.م')]);
  if (st.area) facts.push(['المساحات', st.area.min === st.area.max ? `${st.area.min} م²` : `من ${st.area.min} إلى ${st.area.max} م²`]);
  const types = Object.entries(st.by_type || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (types.length > 1) facts.push(['الأنواع', types.map(([t, n]) => `${TYPE_PLURAL[t] || t}: ${n}`).join(' · ')]);
  return facts;
}

export function landingIntro(seg) {
  if (seg.kind === 'area') {
    return `العروض المنشورة لدى سمسار طلبك التي يذكر عنوانها المعلن ${seg.match.join(' أو ')} داخل مدينة نصر، مرتبة من الأحدث، بالسعر والمساحة وعدد الغرف كما أعلنها المالك.`;
  }
  const what = seg.deal === 'sale' ? 'الشقق والدوبلكسات المعروضة للبيع' : seg.deal === 'rent' ? 'الشقق المعروضة للإيجار' : 'المحلات والمكاتب والعيادات والمقرات الإدارية المعروضة للبيع والإيجار';
  return `كل ${what} داخل مدينة نصر لدى سمسار طلبك في صفحة واحدة، مرتبة من الأحدث، بالسعر والمساحة${seg.deal === 'rent' || seg.deal === 'sale' ? ' وعدد الغرف' : ''} كما أعلنها المالك.`;
}

export function landingTitle(seg) {
  return seg.title || (seg.kind === 'area' ? `${seg.name} للبيع والإيجار — مدينة نصر` : `${seg.name} — عروض بالسعر والمساحة`);
}

/**
 * صفحات الهبوط properties/<key>.html — تُولَّد من _data/landing_segments.json والأرقام الحالية.
 * أقل من min_listings_for_index ← noindex + خارج sitemap تلقائيًا (لا صفحات رقيقة مفهرسة).
 */
export function landingPageStubs(facets, segments) {
  const out = new Map();
  for (const seg of segments) {
    const st = facets.segments[seg.key];
    const q = (v) => JSON.stringify(v);
    const lines = [
      '---',
      '# مولّد آليًا — node scripts/build-listing-facets.mjs (لا تعدّله يدويًا؛ عدّل _data/landing_segments.json)',
      'layout: landing',
      'body_class: page-properties page-landing',
      `title: ${q(landingTitle(seg))}`,
      `description: ${q(landingDescription(seg, st))}`,
      `permalink: ${seg.path}`,
      'image: "/assets/img/social-properties.jpg"',
      'hide_navbar: true',
      `landing_key: ${seg.key}`,
      `landing_intro: ${q(landingIntro(seg))}`,
      'landing_facts:',
      ...landingFacts(st).map(([k, v]) => `  - { label: ${q(k)}, value: ${q(v)} }`),
    ];
    if (!st.indexable) lines.push('sitemap: false', 'robots: "noindex, follow"');
    lines.push('---', '');
    out.set(`properties/${seg.key}.html`, lines.join('\n'));
  }
  return out;
}
