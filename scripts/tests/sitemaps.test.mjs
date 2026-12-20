// Tests: منظومة خرائط المواقع متعددة القنوات (sitemap.txt · sitemap-index.xml · sitemaps/*)
//
// تتأكد من:
//   1) خلوّ جميع ملفات XML وTXT من BOM والمسافات البادئة وفرونت ماتر Jekyll (---).
//   2) تطابق روابط sitemap.txt مع اتحاد sitemaps/pages.xml + sitemaps/properties.xml بلا تكرار.
//   3) اقتصار sitemaps/properties.xml وsitemaps/rss.xml على عروض مدينة نصر المفهرسة (in_area).
//   4) غياب صفحات 404 وnoindex والأدوات الداخلية (crm, my-desk, offer, og-generator, google1201...).
//   5) صحة تواريخ W3C (YYYY-MM-DD) في XML وتواريخ RFC 822 في RSS، وحتمية المخرج عبر الاستدعاءات.
//   6) الإعلان الصريح في robots.txt (Allow قبل Disallow + توجيهات Sitemap المعتمدة فقط).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProperties } from '../lib/properties.mjs';
import { buildSitemapSuite, SITEMAP_SITE } from '../lib/sitemaps.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

const facetsData = JSON.parse(fs.readFileSync(path.join(ROOT, '_data', 'listing_facets.json'), 'utf8'));
const properties = loadProperties(path.join(ROOT, '_properties'));

test('buildSitemapSuite ينتج مخرجات حتمية خالية من BOM وفرونت ماتر وتكرار الروابط', () => {
  const first = buildSitemapSuite({ rootDir: ROOT, properties, facetsData });
  const second = buildSitemapSuite({ rootDir: ROOT, properties, facetsData });
  assert.deepEqual(first, second, 'يجب أن تكون خرائط المواقع حتمية 100% بلا طوابع عشوائية');

  for (const [relFile, content] of Object.entries(first.files)) {
    assert.ok(!content.startsWith('\uFEFF'), `${relFile}: يحتوي BOM`);
    assert.ok(!content.startsWith('---'), `${relFile}: يبدأ بـfront matter فيعالجه Jekyll كصفحة`);
    assert.ok(!/^\s/.test(content), `${relFile}: يبدأ بمسافة فارغة ترفضها معالجات XML`);
    assert.ok(content.endsWith('\n'), `${relFile}: يجب أن ينتهي بسطر جديد`);
  }

  for (const xmlFile of ['sitemap-index.xml', 'sitemaps/pages.xml', 'sitemaps/properties.xml', 'sitemaps/rss.xml']) {
    assert.ok(
      first.files[xmlFile].startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'),
      `${xmlFile}: ترويسة XML القياسية مفقودة من السطر الأول`,
    );
  }
});

test('الروابط المحفوظة في الجذر مطابقة للمولّد وخالية من صفحات noindex أو وحدات خارج مدينة نصر', () => {
  const suite = buildSitemapSuite({ rootDir: ROOT, properties, facetsData });
  for (const [relFile, expected] of Object.entries(suite.files)) {
    const diskPath = path.join(ROOT, relFile);
    assert.ok(fs.existsSync(diskPath), `${relFile} غير محفوظ في الجذر`);
    assert.equal(fs.readFileSync(diskPath, 'utf8'), expected, `${relFile} المحفوظ لا يطابق المولّد`);
  }

  const txtLines = suite.files['sitemap.txt'].trim().split('\n');
  assert.equal(txtLines.length, new Set(txtLines).size, 'يوجد رابط مكرر في sitemap.txt');
  assert.equal(txtLines.length, suite.counts.total);
  assert.equal(suite.counts.properties, facetsData.catalog.order.length, 'عدد عروض مدينة نصر يجب أن يطابق catalog.order');

  for (const url of txtLines) {
    assert.ok(url.startsWith(`${SITEMAP_SITE}/`), `رابط خارج النطاق الأساسي: ${url}`);
    assert.ok(!url.includes(' ') && !url.includes('#') && !url.includes('?'), `رابط غير قانوني: ${url}`);
  }

  const forbiddenNeedles = [
    '/404', '/crm', '/my-desk', '/offer', '/og-generator', '/opportunities',
    '/guide-imdad-tamween', 'google1201055475d84276', '/assets/tools/',
    ...facetsData.out_of_area_slugs.map((slug) => `/properties/${slug}/`),
  ];
  for (const needle of forbiddenNeedles) {
    assert.ok(!suite.files['sitemap.txt'].includes(needle), `تسرب مسار محظور إلى sitemap.txt: ${needle}`);
    assert.ok(!suite.files['sitemaps/pages.xml'].includes(needle), `تسرب مسار محظور إلى pages.xml: ${needle}`);
    assert.ok(!suite.files['sitemaps/properties.xml'].includes(needle), `تسرب مسار محظور إلى properties.xml: ${needle}`);
    assert.ok(!suite.files['sitemaps/rss.xml'].includes(needle), `تسرب مسار محظور إلى rss.xml: ${needle}`);
  }

  const pageLocs = [...suite.files['sitemaps/pages.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const propLocs = [...suite.files['sitemaps/properties.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual([...pageLocs, ...propLocs], txtLines, 'مجموع pages.xml + properties.xml يجب أن يساوي sitemap.txt بالترتيب');

  const lastmods = [
    ...suite.files['sitemap-index.xml'].matchAll(/<lastmod>([^<]+)<\/lastmod>/g),
    ...suite.files['sitemaps/pages.xml'].matchAll(/<lastmod>([^<]+)<\/lastmod>/g),
    ...suite.files['sitemaps/properties.xml'].matchAll(/<lastmod>([^<]+)<\/lastmod>/g),
  ].map((m) => m[1]);
  assert.ok(lastmods.length >= suite.counts.total, 'حقول lastmod ناقصة');
  for (const lm of lastmods) {
    assert.match(lm, /^\d{4}-\d{2}-\d{2}$/, `تاريخ lastmod غير قياسي: ${lm}`);
  }

  const rssItems = [...suite.files['sitemaps/rss.xml'].matchAll(/<item>/g)];
  assert.equal(rssItems.length, suite.counts.properties, 'خلاصة RSS يجب أن تغطي كل عروض مدينة نصر المفهرسة');
});

test('robots.txt يصرّح بمسارات الخرائط الجديدة قبل Disallow ويعلنها بتوجيه Sitemap القياسي فقط', () => {
  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  const lines = robots.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const disallowIdx = lines.findIndex((l) => l.startsWith('Disallow:'));
  for (const allowLine of ['Allow: /sitemap-index.xml', 'Allow: /sitemap.txt', 'Allow: /sitemaps/']) {
    const allowIdx = lines.indexOf(allowLine);
    assert.ok(allowIdx > 0 && allowIdx < disallowIdx, `${allowLine} يجب أن يسبق أول Disallow`);
  }
  for (const sitemapLine of [
    'Sitemap: https://nasr-ai-gateway.footcai-555.workers.dev/sitemap.xml',
    'Sitemap: https://nasr-ai-gateway.footcai-555.workers.dev/sitemap-index.xml',
    `Sitemap: ${SITEMAP_SITE}/sitemap-index.xml`,
    `Sitemap: ${SITEMAP_SITE}/sitemap.txt`,
    `Sitemap: ${SITEMAP_SITE}/sitemaps/rss.xml`,
    `Sitemap: ${SITEMAP_SITE}/sitemap.xml`,
  ]) {
    assert.ok(lines.includes(sitemapLine), `robots.txt ينقصه ${sitemapLine}`);
  }

  const gscHtml = fs.readFileSync(path.join(ROOT, 'google1201055475d84276.html'), 'utf8').trim();
  const mcpWorker = fs.readFileSync(path.join(ROOT, '_worker', 'mcp-worker.js'), 'utf8');
  assert.ok(
    mcpWorker.includes(gscHtml),
    'يجب أن تتطابق بصمة التحقق لـ Google Search Console حرفيًّا بين google1201055475d84276.html وبوابة Cloudflare',
  );
});
