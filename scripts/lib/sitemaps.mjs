/**
 * ═══════════════════════════════════════════════════════════════════════
 *  scripts/lib/sitemaps.mjs — منظومة خرائط المواقع متعددة القنوات
 * ───────────────────────────────────────────────────────────────────────
 *  لماذا وُجدت هذه الوحدة إلى جانب jekyll-sitemap؟
 *   1) المسار التاريخي /sitemap.xml سبق أن فهرسه Google في بداية إطلاق الموقع
 *      كصفحة HTML (قبل عزل القالب الافتراضي)، وعند إعادة تقديم نفس المسار على
 *      النطاق المشترك *.github.io خلف Fastly CDN يعلق مُعالج XML في حالة
 *      «تعذّر الجلب» (Couldn't fetch).
 *   2) إضافة jekyll-feed الافتراضية تقرأ _posts فقط، فتخرج /feed.xml فارغة من
 *      عروض _properties (0 عقارات).
 *
 *  الحل الجذري الآلي: توليد حتمي في كل بناء (بلا طوابع وقت تشغيل متغيرة) لخمسة
 *  ملفات رسمية مدعومة في Google Search Console من مصادر الحقيقة الموحّدة:
 *    • /sitemap.txt              ← خريطة نصية قياسية (text/plain) تتجاوز معالج XML
 *    • /sitemap-index.xml        ← فهرس خرائط XML على مسار عذري غير محروق
 *    • /sitemaps/pages.xml       ← الصفحات العامة وأدلة الأحياء المفهرسة فقط
 *    • /sitemaps/properties.xml  ← عروض عقارات مدينة نصر المفهرسة فقط (in_area)
 *    • /sitemaps/rss.xml         ← خلاصة RSS 2.0 لجميع عروض مدينة نصر المفهرسة
 * ═══════════════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseFrontMatter } from './front-matter.mjs';

export const SITEMAP_SITE = 'https://nasr-realestate.github.io';

const IGNORED_TOP_DIRS = new Set([
  'docs', 'node_modules', 'phonebook-android', 'scripts', 'vendor', 'sitemaps', 'api',
]);

const CONFIG_SITEMAP_FALSE_PREFIXES = [
  'og-generator.html',
  'assets/tools',
  'crm.html',
  'guide-imdad-tamween.html',
  'opportunities.html',
  'my-desk/index.html',
  'google1201055475d84276.html',
  'offer.html',
  'tools/contact-labels',
];

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function isoDateOnly(raw, fallback = '2026-01-01') {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(raw ?? '').trim());
  return match ? match[1] : fallback;
}

function toRfc822Utc(isoDate) {
  const clean = isoDateOnly(isoDate);
  const parsed = new Date(`${clean}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? 'Thu, 01 Jan 2026 12:00:00 GMT' : parsed.toUTCString();
}

function isExcludedByConfig(relPath) {
  return CONFIG_SITEMAP_FALSE_PREFIXES.some(
    (prefix) => relPath === prefix || relPath.startsWith(`${prefix}/`),
  );
}

function walkHtmlFiles(rootDir, relDir = '', acc = []) {
  const current = relDir ? path.join(rootDir, relDir) : rootDir;
  const entries = fs.readdirSync(current, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (!relDir && IGNORED_TOP_DIRS.has(entry.name)) continue;
    if (isExcludedByConfig(relPath)) continue;
    if (entry.isDirectory()) walkHtmlFiles(rootDir, relPath, acc);
    else if (entry.name.endsWith('.html')) acc.push(relPath);
  }
  return acc;
}

function hasFrontMatterHeader(raw) {
  return raw.startsWith('---\n') || raw.startsWith('---\r\n');
}

function htmlPageRoute(relPath, data, hasFrontMatter) {
  if (!hasFrontMatter) return `/${relPath}`;
  if (data.permalink) return String(data.permalink).trim();
  if (relPath === 'index.html') return '/';
  if (relPath.endsWith('/index.html')) return `/${relPath.slice(0, -'index.html'.length)}`;
  return `/${relPath.slice(0, -'.html'.length)}/`;
}

function isNoindexHtml(raw, data) {
  if (String(data.sitemap) === 'false' || String(data.published) === 'false') return true;
  if (/noindex/i.test(String(data.robots ?? ''))) return true;
  const metaMatch = /<meta\s+name=["']robots["']\s+content=["']([^"']+)["']/i.exec(raw);
  return Boolean(metaMatch && /noindex/i.test(metaMatch[1]));
}

function pageSortRank(route) {
  if (route === '/') return '00:/';
  if (route === '/properties/') return '01:/properties/';
  if (route.startsWith('/properties/page/')) {
    const num = Number.parseInt(route.slice('/properties/page/'.length), 10) || 999;
    return `02:${String(num).padStart(4, '0')}`;
  }
  if (route.startsWith('/properties/')) return `03:${route}`;
  return `04:${route}`;
}

export function collectIndexablePageRoutes(rootDir) {
  const routes = [];
  for (const relPath of walkHtmlFiles(rootDir)) {
    const raw = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    const hasFm = hasFrontMatterHeader(raw);
    const { data } = hasFm ? parseFrontMatter(raw) : { data: {} };
    if (isNoindexHtml(raw, data)) continue;
    routes.push(htmlPageRoute(relPath, data, hasFm));
  }
  const reqDir = path.join(rootDir, '_requests');
  if (fs.existsSync(reqDir)) {
    const reqFiles = fs.readdirSync(reqDir).filter((f) => f.endsWith('.md'));
    reqFiles.sort((a, b) => a.localeCompare(b));
    for (const file of reqFiles) {
      const { data } = parseFrontMatter(fs.readFileSync(path.join(reqDir, file), 'utf8'));
      if (String(data.sitemap) === 'false' || String(data.published) === 'false') continue;
      const slug = String(data.slug || file.slice(0, -3)).trim();
      if (slug) routes.push(`/requests/${slug}/`);
    }
  }
  const unique = [...new Set(routes)];
  unique.sort((a, b) => pageSortRank(a).localeCompare(pageSortRank(b)));
  return unique;
}

export function collectCityProperties(properties, facetsData) {
  const listings = facetsData?.listings ?? {};
  const outSet = new Set(facetsData?.out_of_area_slugs ?? []);
  const order = Array.isArray(facetsData?.catalog?.order) ? facetsData.catalog.order : [];
  const orderIndex = new Map(order.map((slug, idx) => [slug, idx]));

  const inCity = properties.filter((prop) => {
    if (!prop?.slug || outSet.has(prop.slug)) return false;
    if (prop.in_nasr_city === false || prop.scope === 'archive') return false;
    const facet = listings[prop.slug];
    return !(facet && facet.in_area === false);
  });

  inCity.sort((a, b) => {
    const ia = orderIndex.has(a.slug) ? orderIndex.get(a.slug) : Number.MAX_SAFE_INTEGER;
    const ib = orderIndex.has(b.slug) ? orderIndex.get(b.slug) : Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return a.slug.localeCompare(b.slug);
  });
  return inCity;
}

export function renderUrlsetXml(entries) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) lines.push(`    <lastmod>${escapeXml(isoDateOnly(entry.lastmod))}</lastmod>`);
    lines.push('  </url>');
  }
  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

export function renderSitemapIndexXml(submaps) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const sub of submaps) {
    lines.push('  <sitemap>');
    lines.push(`    <loc>${escapeXml(sub.loc)}</loc>`);
    if (sub.lastmod) lines.push(`    <lastmod>${escapeXml(isoDateOnly(sub.lastmod))}</lastmod>`);
    lines.push('  </sitemap>');
  }
  lines.push('</sitemapindex>');
  return `${lines.join('\n')}\n`;
}

export function renderPropertiesRssXml(cityProps, latestDate, site = SITEMAP_SITE) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>سمسار طلبك — عروض عقارات مدينة نصر للبيع والإيجار</title>',
    `    <link>${escapeXml(`${site}/properties/`)}</link>`,
    '    <description>أحدث الشقق والفيلات والمحلات والمكاتب والعيادات المعروضة للبيع والإيجار داخل مدينة نصر، القاهرة.</description>',
    '    <language>ar-eg</language>',
    `    <lastBuildDate>${escapeXml(toRfc822Utc(latestDate))}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(`${site}/sitemaps/rss.xml`)}" rel="self" type="application/rss+xml"/>`,
  ];
  for (const prop of cityProps) {
    const url = `${site}/properties/${prop.slug}/`;
    const summary = String(prop.meta_description || prop.description || prop.title || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);
    lines.push('    <item>');
    lines.push(`      <title>${escapeXml(prop.title)}</title>`);
    lines.push(`      <link>${escapeXml(url)}</link>`);
    lines.push(`      <guid isPermaLink="true">${escapeXml(url)}</guid>`);
    lines.push(`      <pubDate>${escapeXml(toRfc822Utc(prop.date || latestDate))}</pubDate>`);
    if (summary) lines.push(`      <description>${escapeXml(summary)}</description>`);
    lines.push('    </item>');
  }
  lines.push('  </channel>');
  lines.push('</rss>');
  return `${lines.join('\n')}\n`;
}

export function buildSitemapSuite({ rootDir, properties, facetsData, site = SITEMAP_SITE }) {
  const pageRoutes = collectIndexablePageRoutes(rootDir);
  const cityProps = collectCityProperties(properties, facetsData);

  const propDates = cityProps.map((p) => isoDateOnly(p.last_modified_at || p.date, '')).filter(Boolean);
  propDates.sort((a, b) => a.localeCompare(b));
  const latestDate = propDates.at(-1) || '2026-01-01';

  const pageEntries = pageRoutes.map((route) => ({
    loc: `${site}${route}`,
    lastmod: latestDate,
  }));
  const propertyEntries = cityProps.map((prop) => ({
    loc: `${site}/properties/${prop.slug}/`,
    lastmod: isoDateOnly(prop.last_modified_at || prop.date, latestDate),
  }));

  const allUrls = [
    ...pageEntries.map((e) => e.loc),
    ...propertyEntries.map((e) => e.loc),
  ];

  return {
    latestDate,
    counts: {
      pages: pageEntries.length,
      properties: propertyEntries.length,
      total: allUrls.length,
    },
    files: {
      'sitemap.txt': `${allUrls.join('\n')}\n`,
      'sitemap-index.xml': renderSitemapIndexXml([
        { loc: `${site}/sitemaps/pages.xml`, lastmod: latestDate },
        { loc: `${site}/sitemaps/properties.xml`, lastmod: latestDate },
      ]),
      'sitemaps/pages.xml': renderUrlsetXml(pageEntries),
      'sitemaps/properties.xml': renderUrlsetXml(propertyEntries),
      'sitemaps/rss.xml': renderPropertiesRssXml(cityProps, latestDate, site),
    },
  };
}
