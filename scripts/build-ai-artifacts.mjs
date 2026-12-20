#!/usr/bin/env node
/**
 * ═══════════════════════════════════════════════════════════════
 *  scripts/build-ai-artifacts.mjs
 *  مُولّد طبقة الذكاء الاصطناعي لموقع سمسار طلبك
 * ───────────────────────────────────────────────────────────────
 *  يُشغَّل **بعد** `jekyll build` (انظر .github/workflows/deploy.yml)
 *  ويكتب داخل مجلد المخرجات:
 *
 *    ai-feed.json                     ← التغذية الأساسية (مُعاد بناؤها من مصدر واحد)
 *    llms-full.txt                    ← الكتالوج الكامل Markdown
 *    api/index.json                   ← دليل الواجهة
 *    api/properties.json              ← كل الوحدات + الفهارس
 *    api/properties/<slug>.json       ← وحدة واحدة (JSON)
 *    api/properties/<slug>.md         ← وحدة واحدة (Markdown)
 *    api/openapi.json                 ← مواصفة OpenAPI 3.1
 *    search-data.json                 ← فهرس البحث الخفيف (كان مذكورًا وغير مُولّد)
 *    shortlist.json                   ← فهرس مطابقة بلا وصف للوكلاء (مدينة نصر فقط)
 *    .well-known/ai.txt               ← سياسة استخدام المحتوى آليًا
 *    .well-known/mcp.json             ← بطاقة خادم MCP
 *    .well-known/mcp/server-card.json ← المسار البديل للبطاقة
 *
 *  الاستخدام:
 *    node scripts/build-ai-artifacts.mjs                 # يكتب داخل _site
 *    node scripts/build-ai-artifacts.mjs --out=.         # يكتب في الجذر (معاينة محلية)
 *    node scripts/build-ai-artifacts.mjs --check         # يتحقق فقط ولا يكتب
 *    node scripts/build-ai-artifacts.mjs --out=. --skip=ai-feed.json  # النشر الجذري
 * ═══════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProperties, buildFacets } from './lib/properties.mjs';
import { buildSitemapSuite } from './lib/sitemaps.mjs';
import {
  SITE,
  RIGHTS,
  renderLlmsFull,
  renderPropertyMarkdown,
  renderAiTxt,
  renderMcpCard,
  renderAiCatalog,
  renderOpenApi,
  renderSearchData,
  renderShortlist,
  MCP_GATEWAY_STATUS,
} from './lib/ai-docs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export const SCHEMA_VERSION = '3.0';
export const MCP_ENDPOINT = 'https://nasr-ai-gateway.footcai-555.workers.dev/mcp';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  const [, value] = hit.split('=');
  return value === undefined ? true : value;
};

/**
 * أعلام تتطلب قيمة صريحة (`--name=value`).
 * السبب (2026-11-05، مقيس): كان `--out` بلا `=value` يُقرأ `true` منطقية، ثم
 * `String(...)` تحوّلها إلى اسم مجلد، فيكتب المولّد الطبقة كاملة داخل مجلد اسمه
 * حرفيًا `true/` — وقد حدث فعلًا (223 ملفًا) ونُشر على الموقع العام بنسخة قديمة.
 * الحرس هنا: رفض فوري بدل الكتابة في مجلد بالاسم.
 */
const valueFlag = (name) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return null;
  const raw = hit === `--${name}` ? '' : hit.slice(name.length + 3);
  if (!raw.trim()) {
    console.error(`[ai-artifacts] --${name} يتطلب قيمة صريحة بالصيغة --${name}=<value>`);
    console.error(`[ai-artifacts] مثال: --${name}=.   (والافتراضي بلا هذا العلم: _site)`);
    process.exit(2);
  }
  if (/^(true|false)$/i.test(raw.trim())) {
    console.error(`[ai-artifacts] --${name}=${raw} قيمة منطقية لا مسارًا — هذه بصمة الخطأ القديم (مجلد اسمه "true").`);
    process.exit(2);
  }
  return raw;
};

const OUT_DIR = path.resolve(ROOT, valueFlag('out') ?? '_site');
const CHECK_ONLY = Boolean(flag('check', false));
// ملفات لا يُلمسها المولّد في وضع النشر إلى الجذر: `--skip=ai-feed.json`
// (المصدر الجذري لـ ai-feed.json قالبه Liquid يبنيه Jekyll، فلا يُستبدل بمخرج ثابت).
const SKIP = new Set(
  String(valueFlag('skip') ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean),
);

/* ─────────────────────────── أدوات ─────────────────────────── */

function write(relative, contents) {
  if (SKIP.has(relative) || SKIP.has(relative.split('/')[0])) return { relative, bytes: 0, skipped: true };
  const target = path.join(OUT_DIR, relative);
  const body = typeof contents === 'string' ? contents : `${JSON.stringify(contents, null, 2)}\n`;
  if (CHECK_ONLY) return { relative, bytes: Buffer.byteLength(body) };
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body, 'utf8');
  return { relative, bytes: Buffer.byteLength(body) };
}

/**
 * ai-feed.json — نفس أسماء الحقول التي يقرأها _worker/worker.js
 * (id, title, url, slug, transaction, propertyType, category, location,
 *  zone, price, priceNumeric, area, areaNumeric, rooms, roomsNumeric,
 *  baths, bathsNumeric, floor, finish, finishing, furnished, description,
 *  image, date, meta_title) — بدون أي حذف، مع حقول إضافية فقط.
 */
export function buildFeed(properties, generatedAt) {
  return {
    schema_version: SCHEMA_VERSION,
    brand: 'سمسار طلبك',
    rights: RIGHTS,
    generated_at: generatedAt,
    total_count: properties.length,
    last_updated: generatedAt.slice(0, 10),
    endpoints: {
      site: SITE,
      properties_page: `${SITE}/properties/`,
      catalog: `${SITE}/api/properties.json`,
      shortlist: `${SITE}/shortlist.json`,
      openapi: `${SITE}/api/openapi.json`,
      llms: `${SITE}/llms.txt`,
      llms_full: `${SITE}/llms-full.txt`,
      mcp: MCP_ENDPOINT,
    },
    facets: buildFacets(properties),
    properties: properties.map((p) => ({
      id: p.id,
      title: p.title,
      url: p.url,
      slug: p.slug,
      // مسار ملف الـfront matter في المستودع + بصمة محتواه — يقرأهما
      // properties-sync-worker ليبني قائمة الملفات من الـfeed في طلب واحد.
      source_path: p.source_path,
      source_sha256: p.source_sha256,
      transaction: p.transaction,
      propertyType: p.propertyType,
      category: p.category,
      location: p.location,
      zone: p.zone,
      price: p.price,
      priceNumeric: p.priceNumeric,
      area: p.area,
      areaNumeric: p.areaNumeric,
      rooms: p.rooms,
      roomsNumeric: p.roomsNumeric,
      baths: p.baths,
      bathsNumeric: p.bathsNumeric,
      floor: p.floor,
      finish: p.finish,
      finishing: p.finish,
      furnished: p.furnished ?? '',
      description: p.description,
      image: p.image,
      date: p.date,
      meta_title: p.metaTitle,
      availability_status: p.availability_status,
      last_confirmed_at: p.last_confirmed_at,
    })),
  };
}

// بيانات المصدر (source_path/source_sha256) عقد خاص بمزامنة D1 داخل ai-feed.json،
// وليست جزءًا من واجهات القراءة العامة — تُنزع من كل مخرجات /api.
function publicProperty(p) {
  const { source_path, source_sha256, ...rest } = p;
  return rest;
}

export function buildPropertyDocument(p, generatedAt) {
  return {
    schema_version: SCHEMA_VERSION,
    generated_at: generatedAt,
    type: 'RealEstateListing',
    source: SITE,
    rights: RIGHTS,
    citation: {
      required: true,
      text: 'سمسار طلبك — طارق طنطاوي (مدينة نصر، القاهرة)',
      url: p.url,
      note: 'السعر المعروض سعر طلب، وليس سعر إتمام؛ لا تُفترض قابلية التفاوض إلا إذا ذكرها نص الوحدة صراحةً.',
      policy_url: RIGHTS.policy_url,
    },
    broker: {
      name: 'طارق طنطاوي',
      brand: 'سمسار طلبك',
      whatsapp: '+201147758857',
      whatsapp_url: 'https://wa.me/201147758857',
      email: 'samsar.talabak@mailo.com',
      address: '16 شارع محمد حسن الجمل - المنطقة السادسة - مدينة نصر - القاهرة - مصر',
      hours: 'السبت–الخميس 12:00–21:00 (الجمعة إجازة)',
    },
    property: {
      ...publicProperty(p),
      _derived: undefined,
      markdown_url: `${SITE}/api/properties/${p.slug}.md`,
      json_url: `${SITE}/api/properties/${p.slug}.json`,
    },
  };
}

export function buildApiIndex(properties, generatedAt) {
  const scopeFlagsApi = JSON.parse(fs.readFileSync(path.join(ROOT, '_data', 'listing_facets.json'), 'utf8')).listings;
  const scopeOutJ = Object.values(scopeFlagsApi).filter((l) => l && l.in_area === false).length;
  const facets = buildFacets(properties);
  return {
    schema_version: SCHEMA_VERSION,
    name: 'سمسار طلبك — واجهة العقارات',
    rights: RIGHTS,
    description:
      'واجهة قراءة فقط بلا مصادقة للوحدات المنشورة على موقع سمسار طلبك. النطاق المعلن للخدمة هو مدينة نصر: كل وحدة تحمل scope="city" (داخل المدينة، قابلة للترشيح) أو scope="archive" (خارج المدينة — مصر الجديدة/القاهرة الجديدة/الرحاب/التجمع — أرشفة ورابط مباشر فقط، ولا يجوز ترشيحها كبديل لطلب داخل مدينة نصر؛ وللتوافق يبقى in_nasr_city=false). كل الاستجابات JSON ثابتة وقابلة للتخزين المؤقت.',
    generated_at: generatedAt,
    total_count: properties.length,
    scope: { name: 'مدينة نصر', in_nasr_city: properties.length - scopeOutJ, out_of_nasr_city: scopeOutJ },
    base_url: SITE,
    contact: { email: 'samsar.talabak@mailo.com', whatsapp: '+201147758857' },
    endpoints: [
      { path: '/llms.txt', method: 'GET', format: 'text/markdown', description: 'دليل الموقع للنماذج (مختصر)' },
      { path: '/llms-full.txt', method: 'GET', format: 'text/markdown', description: 'الكتالوج الكامل: كل الوحدات في ملف واحد' },
      { path: '/ai-feed.json', method: 'GET', format: 'application/json', description: 'التغذية الأساسية (يستهلكها وكيل الموقع)' },
      { path: '/api/properties.json', method: 'GET', format: 'application/json', description: 'كل الوحدات + الفهارس والإحصاءات' },
      { path: '/api/properties/{slug}.json', method: 'GET', format: 'application/json', description: 'وحدة واحدة' },
      { path: '/api/properties/{slug}.md', method: 'GET', format: 'text/markdown', description: 'وحدة واحدة بصيغة Markdown' },
      { path: '/api/openapi.json', method: 'GET', format: 'application/json', description: 'مواصفة OpenAPI 3.1' },
      { path: '/search-data.json', method: 'GET', format: 'application/json', description: 'فهرس بحث خفيف' },
      { path: '/shortlist.json', method: 'GET', format: 'application/json', description: 'فهرس مطابقة خفيف للوكلاء: صف لكل وحدة داخل مدينة نصر بلا وصف (~34KB بدل ~240KB) — ابدأ منه للترشيح' },
      { path: '/intellectual-property.html', method: 'GET', format: 'text/html', description: 'سياسة الملكية الفكرية وحقوق أصحابها الأصليين' },
      { path: '/.well-known/ai.txt', method: 'GET', format: 'text/plain', description: 'سياسة استخدام المحتوى بواسطة AI' },
      { path: '/.well-known/mcp.json', method: 'GET', format: 'application/json', description: 'بطاقة خادم MCP' },
      { path: '/.well-known/ai-catalog.json', method: 'GET', format: 'application/json', description: 'كتالوج ARD للاكتشاف الوكيل' },
      { path: '/sitemap.xml', method: 'GET', format: 'application/xml', description: 'خريطة الموقع (jekyll-sitemap)' },
      { path: '/sitemap-index.xml', method: 'GET', format: 'application/xml', description: 'فهرس خرائط الموقع المقسّمة (صفحات + عروض مدينة نصر)' },
      { path: '/sitemap.txt', method: 'GET', format: 'text/plain', description: 'خريطة الموقع النصية المباشرة لجميع الروابط المفهرسة' },
      { path: '/sitemaps/rss.xml', method: 'GET', format: 'application/rss+xml', description: 'خلاصة RSS 2.0 لجميع عروض عقارات مدينة نصر المفهرسة' },
      { path: '/feed.xml', method: 'GET', format: 'application/rss+xml', description: 'تغذية RSS' },
    ],
    mcp: {
      endpoint: MCP_ENDPOINT,
      transport: 'streamable-http',
      card: `${SITE}/.well-known/mcp.json`,
      status: MCP_GATEWAY_STATUS.status,
      fallback: MCP_GATEWAY_STATUS.guaranteed_fallback,
    },
    filters: {
      transaction: ['sale', 'rent'],
      propertyType: ['apartment', 'villa', 'shop', 'office', 'warehouse', 'clinic'],
      zone: Object.keys(facets.by_zone),
      priceRange: {
        sale: facets.overall_sale_price,
        rent: facets.overall_rent_price,
      },
    },
    facets,
    citation_policy: 'اذكر المصدر «سمسار طلبك» وأرفق رابط الوحدة. الأسعار أسعار طلب وليست أسعار إتمام؛ لا تفترض قابلية التفاوض إلا إذا ذكرها نص الوحدة صراحةً.',
  };
}

/* ─────────────────────────── التشغيل ─────────────────────────── */

function main() {
  const generatedAt = new Date().toISOString();
  const properties = loadProperties(path.join(ROOT, '_properties'));
  if (!properties.length) {
    console.error('[ai-artifacts] ✖ لم يتم العثور على أي وحدة في _properties — لا شيء ليُبنى.');
    process.exit(1);
  }
  if (!CHECK_ONLY) fs.mkdirSync(OUT_DIR, { recursive: true });

  const written = [];
  const feed = buildFeed(properties, generatedAt);
  // ختم النطاق: بوابة MCP تقرأ في ai-feed.json حصرًا، ولا يجوز لها أن ترشّح
  // وحدة خارج مدينة نصر (تحقيق Manus). الأعلام من listing_facets — نفس
  // سياسة D1 والواجهة. الغياب = داخل النطاق (تعاقد البوابة IN_SCOPE).
  const facetsData = JSON.parse(fs.readFileSync(path.join(ROOT, '_data', 'listing_facets.json'), 'utf8'));
  const scopeFlags = facetsData.listings;
  // التدقيق (2026-10-25): «غياب العلم = داخل النطاق» كان التباسًا. الآن كل وحدة
  // تحمل scope صريحًا: 'city' (مدينة نصر، قابلة للترشيح) أو 'archive' (خارج
  // المدينة: رابط مباشر وأرشفة فقط، لا تُرشَّح). in_nasr_city يبقى للتوافق.
  const stampScope = (u) => {
    const l = scopeFlags[u.slug];
    const archive = !!(l && l.in_area === false);
    if (archive) u.in_nasr_city = false;
    u.scope = archive ? 'archive' : 'city';
    return u;
  };
  feed.properties = feed.properties.map(stampScope);
  const scopeOut = feed.properties.filter((u) => u.in_nasr_city === false).length;
  written.push(write('ai-feed.json', feed));
  written.push(write('llms-full.txt', renderLlmsFull(properties)));
  written.push(write('api/index.json', buildApiIndex(properties, generatedAt)));
  written.push(write('api/properties.json', {
    schema_version: SCHEMA_VERSION,
    generated_at: generatedAt,
    rights: RIGHTS,
    total_count: properties.length,
    scope: { name: 'مدينة نصر', in_nasr_city: properties.length - scopeOut, out_of_nasr_city: scopeOut },
    base_url: SITE,
    facets: buildFacets(properties),
    // بيانات المصدر خاصة بالمزامنة وتُبقي في ai-feed.json فقط، حتى لا يتغير
    // عقد /api/properties.json المنشور.
    properties: properties.map((p) => stampScope({ ...publicProperty(p), _derived: undefined })),
  }));
  written.push(write('api/openapi.json', renderOpenApi(properties)));
  written.push(write('search-data.json', renderSearchData(properties)));
  // فهرس المطابقة الخفيف: صف لكل وحدة داخل مدينة نصر، بلا وصف — انظر تعليق
  // renderShortlist في ai-docs.mjs عن سبب وجوده (240 KB مقابل 34 KB).
  //
  // ⚠️ يُبنى من feed.properties **بعد** ختم النطاق، لا من properties: stampScope
  // يعدّل الكائن في مكانه، فتمريره لأصل المصفوفة كان يزرع `scope` في كل ملف
  // api/properties/<slug>.json (116 انحرافًا رصدها حارس التزامن). الفهرس طبقة
  // قراءة، ولا يجوز أن يغيّر مخرجات غيره.
  written.push(write('shortlist.json', renderShortlist(feed.properties, { stamp: generatedAt })));
  written.push(write('.well-known/ai.txt', renderAiTxt(properties, { stamp: generatedAt.slice(0, 10), mcpEndpoint: MCP_ENDPOINT })));

  const card = renderMcpCard({ endpoint: MCP_ENDPOINT, properties, stamp: generatedAt });
  written.push(write('.well-known/mcp.json', card));
  written.push(write('.well-known/mcp/server-card.json', card));

  // ⚠️ نسخ جذرية موازية (mirrors) — ليست تكرارًا عبثيًا:
  //   • actions/upload-pages-artifact@v3 يحتفظ بالمجلدات النقطية، لكن
  //     الإصدار v4 يحجب كل ما يبدأ بنقطة افتراضيًا (`--exclude=.[^/]*`).
  //     لو رُفع الإصدار يومًا، تختفي .well-known بالكامل بلا أي خطأ ظاهر.
  //   • عدد من الزواحف والأدوات يقرأ /ai.txt و /mcp.json من الجذر فقط.
  //   المصدر واحد، والمحتوى متطابق، والاختبارات تتحقق من التطابق.
  written.push(write('ai.txt', renderAiTxt(properties, { stamp: generatedAt.slice(0, 10), mcpEndpoint: MCP_ENDPOINT })));
  written.push(write('mcp.json', card));

  // كتالوج ARD (Lighthouse 13.5 «ard-schema»): <link rel="ai-catalog"> في
  // صفحات الموقع يشير إليه، والمسار النقطي هو الافتراضي المعياري RFC 8615،
  // والجذرية مرآة بنفس حماية النسخ الجذرية أعلاه. المصدر واحد والمحتوى متطابق.
  // updatedAt = أحدث تاريخ محتوى للوحدات لا وقت البناء: يبقى الملف ثابتًا
  // ما لم تتغيّر البيانات فعلًا، فيظل حارس الانحراف (check-ai-artifacts-in-sync)
  // أخضر — بصمة ARD تتطلب المفتاح camelCase ولا يمكن للحارس تطبيعه.
  const latestUnitDate = properties.map((p) => p.date).filter(Boolean).sort().at(-1) ?? generatedAt.slice(0, 10);
  const catalogStamp = /T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(latestUnitDate)
    ? new Date(latestUnitDate).toISOString()
    : `${latestUnitDate}T00:00:00.000Z`;
  const aiCatalog = renderAiCatalog({ stamp: catalogStamp });
  written.push(write('.well-known/ai-catalog.json', aiCatalog));
  written.push(write('ai-catalog.json', aiCatalog));

  // منظومة خرائط المواقع متعددة القنوات (2026-12):
  //   • sitemap.txt (text/plain) يتجاوز علّة معالج XML على *.github.io في GSC.
  //   • sitemap-index.xml + sitemaps/pages.xml + sitemaps/properties.xml على مسارات عذراء غير محروقة.
  //   • sitemaps/rss.xml خلاصة RSS 2.0 لعروض مدينة نصر (لأن jekyll-feed تقرأ _posts فقط).
  const sitemapSuite = buildSitemapSuite({
    rootDir: ROOT,
    properties: feed.properties,
    facetsData,
    site: SITE,
  });
  for (const [relFile, content] of Object.entries(sitemapSuite.files)) {
    written.push(write(relFile, content));
  }

  for (const p of properties) {
    written.push(write(`api/properties/${p.slug}.json`, buildPropertyDocument(p, generatedAt)));
    written.push(write(`api/properties/${p.slug}.md`, renderPropertyMarkdown(p)));
  }

  const bytes = written.reduce((sum, w) => sum + w.bytes, 0);
  const kb = (bytes / 1024).toFixed(1);
  console.log(`[ai-artifacts] ${CHECK_ONLY ? 'تحقق' : 'كتابة'}: ${written.length} ملف · ${kb} كيلوبايت · ${properties.length} وحدة`);
  console.log(`[ai-artifacts] الهدف: ${path.relative(ROOT, OUT_DIR) || '.'}`);
  if (CHECK_ONLY) console.log('[ai-artifacts] --check: لم يُكتب أي ملف.');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
