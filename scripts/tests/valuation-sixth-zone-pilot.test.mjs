import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  prepareSixthZoneSalePilot, renderSixthZoneReviewCsv,
} from '../crm/valuation-sixth-zone-pilot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AS_OF = '2026-11-23';
const candidate = (slug, changes = {}) => ({
  slug, title: 'شقة بيع', zone: 'المنطقة السادسة', transaction: 'sale', propertyType: 'apartment',
  status: 'available', datePosted: AS_OF, last_confirmed_at: null, priceNumeric: 3_000_000,
  areaNumeric: 150, ...changes,
});
const facetsFor = (slugs, extras = {}) => ({ listings: Object.fromEntries(slugs.map((slug) => [
  slug, { in_area: true, ...extras[slug] },
])) });

test('النطاق يفشل مغلقًا: شقق البيع بالمنطقة السادسة فقط، لا الإيجار/محل/الحي السادس/خارج المدينة', () => {
  const rows = [
    candidate('core'),
    candidate('rent', { transaction: 'rent' }),
    candidate('shop', { propertyType: 'shop' }),
    candidate('sixth-district', { zone: 'الحي السادس' }),
    candidate('outside'),
    candidate('unknown-scope'),
  ];
  const facets = facetsFor(rows.map((p) => p.slug));
  facets.listings.outside.in_area = false;
  delete facets.listings['unknown-scope'];
  const { report, reviewRows } = prepareSixthZoneSalePilot(rows, facets, { asOf: AS_OF });
  assert.equal(report.counts.exact_zone_all_types, 5);
  assert.equal(report.counts.exact_zone_in_city_scope, 3);
  assert.equal(report.counts.other_deals_or_types_excluded, 2);
  assert.equal(report.counts.core_sale_apartments_in_scope, 1);
  assert.equal(report.counts.boundary_sale_apartments_pending_zone_review, 0);
  assert.deepEqual(reviewRows.map((row) => row.public_listing_url), ['https://nasr-realestate.github.io/properties/core/']);
  assert.equal(report.ready_for_live_price_import, false);
});

test('العنوان/وسم الفهرس المختلفان ينتقلان إلى طابور مراجعة لا إلى العينات المؤهلة', () => {
  const rows = [
    candidate('core', { datePosted: '2026-10-01' }),
    candidate('tag', { title: 'شقة المربع الذهبي', zone: 'شارع طرابلس', datePosted: '2026-11-15' }),
    candidate('conflict', { title: 'شقة (المنطقة السادسة)', zone: 'مصطفى النحاس', datePosted: '2025-12-01' }),
    candidate('ignore', { zone: 'مصطفى النحاس' }),
  ];
  const facets = facetsFor(rows.map((p) => p.slug), { tag: { segments: ['sixth-district'] } });
  const { report, reviewRows } = prepareSixthZoneSalePilot(rows, facets, { asOf: AS_OF });
  assert.equal(report.counts.core_sale_apartments_in_scope, 1);
  assert.equal(report.counts.boundary_sale_apartments_pending_zone_review, 2);
  assert.equal(report.counts.boundary_tag_only, 1);
  assert.equal(report.counts.boundary_title_location_conflict, 1);
  assert.deepEqual(reviewRows.map((r) => r.source_signal_not_verified), [
    'location_zone', 'sixth_district_tag_only', 'title_location_conflict',
  ]);
  assert.equal(report.eligible_for_valuation_from_this_preparation, 0);
  assert.equal(report.ready_for_live_price_import, false);
  assert.ok(reviewRows.every((r) => r.manual_zone_decision === '' && r.manual_distinct_unit_decision === ''));
});

test('تاريخ النشر وحالة available وحتى تأكيد التوافر وحده لا يثبت تأكيد السعر/الحق في استخدامه', () => {
  const rows = [
    candidate('today', { last_confirmed_at: AS_OF }),
    candidate('border', { datePosted: '2026-08-25', last_confirmed_at: '2026-10-24' }),
    candidate('old', { datePosted: '2026-08-24', last_confirmed_at: '2026-10-23' }),
    candidate('future', { datePosted: '2026-11-24', last_confirmed_at: '2026-11-24' }),
    candidate('invalid', { datePosted: '2026-02-30', last_confirmed_at: '2026-02-30' }),
  ];
  const { report, reviewRows } = prepareSixthZoneSalePilot(rows, facetsFor(rows.map((p) => p.slug)), { asOf: AS_OF });
  assert.deepEqual(report.core_publication_dates_not_price_confirmation, {
    within_30_days: 1, from_31_to_90_days: 1, older_than_90_days: 1, missing_or_future: 2,
  });
  assert.equal(report.counts.core_availability_confirmation_date_recorded, 4);
  assert.equal(report.counts.core_availability_confirmation_within_30_days, 2);
  assert.equal(report.counts.review_queue_rows, 5); // لا نُخفي الشواذ؛ تُراجع يدويًا.
  assert.equal(report.eligible_for_valuation_from_this_preparation, 0);
  assert.equal(report.ready_for_live_price_import, false);
  assert.ok(reviewRows.every((r) => !Object.hasOwn(r, 'priceNumeric')));
});

test('تكرار slug لا يثبت تفرد وحدة، والرابط غير الآمن لا يُنشأ، وCSV يَحمي من صيغ الجداول', () => {
  const rows = [
    candidate('same'), candidate('same'),
    candidate('../unsafe', { status: '=HYPERLINK("bad")' }),
  ];
  const { report, reviewRows } = prepareSixthZoneSalePilot(rows, facetsFor(['same', '../unsafe']), { asOf: AS_OF });
  assert.equal(report.counts.duplicate_slug_rows_to_review, 2);
  assert.equal(reviewRows.find((r) => r.public_listing_url === '')?.file_status_unverified, 'other_or_missing');
  const csv = renderSixthZoneReviewCsv([...reviewRows, {
    ...reviewRows[0], file_status_unverified: '  =HYPERLINK("bad")',
  }]);
  assert.ok(csv.startsWith('\ufeffreview_id,'));
  assert.match(csv, /"'  =HYPERLINK\(""bad""\)"/);
  assert.doesNotMatch(csv, /\.\.\/unsafe|3_000_000|3000000|phone|priceNumeric/i);
});

test('التشغيل الفعلي للفهرس (قراءة فقط) يُظهر 5 أساسية + 3 معلقة بلا سعر أو D1', () => {
  const invoke = (format) => spawnSync(process.execPath, [
    'scripts/crm/valuation-sixth-zone-pilot.mjs', `--as-of=${AS_OF}`, `--format=${format}`,
  ], { cwd: ROOT, encoding: 'utf8', timeout: 10000 });
  const json = invoke('json');
  assert.equal(json.status, 0, json.stderr);
  const report = JSON.parse(json.stdout);
  assert.equal(report.counts.property_files_scanned, fs.readdirSync(path.join(ROOT, '_properties')).filter((f) => f.endsWith('.md')).length); // عدد الملفات الفعلي، والعينة ثابتة ضمن فحوص المناطق التالية.
  assert.equal(report.counts.core_sale_apartments_in_scope, 5);
  assert.equal(report.counts.boundary_sale_apartments_pending_zone_review, 3);
  assert.equal(report.counts.boundary_tag_only, 2);
  assert.equal(report.counts.boundary_title_location_conflict, 1);
  assert.equal(report.counts.core_availability_confirmation_date_recorded, 0);
  assert.equal(report.ready_for_live_price_import, false);
  assert.doesNotMatch(json.stdout, /\/properties\/|median_price_m2|INSERT INTO/i);
  const csv = invoke('csv');
  assert.equal(csv.status, 0, csv.stderr);
  assert.equal(csv.stdout.trim().split('\n').length, 9); // رأس + 8 روابط عامة
  for (const slug of ['apartment-sale-lusaka-6th-district-160m', 'hassan-maamoun-175m-lux',
    'apartment-sale-golden-square-243m', 'apartment-sale-abdul-halim-abdullah-195m']) {
    assert.match(csv.stdout, new RegExp(`/properties/${slug}/`));
  }
  assert.doesNotMatch(csv.stdout, /priceNumeric|asking_price|amount|6000000/i);
});

test('التاريخ المرجعي إلزامي وصحيح؛ لا تاريخ آلي يحوّل النشر إلى تحقق', () => {
  assert.throws(() => prepareSixthZoneSalePilot([], facetsFor([]), {}), /as-of/);
  assert.throws(() => prepareSixthZoneSalePilot([], facetsFor([]), { asOf: '2026-02-30' }), /as-of/);
  assert.throws(() => prepareSixthZoneSalePilot([], null, { asOf: AS_OF }), /facets/);
  const cli = spawnSync(process.execPath, ['scripts/crm/valuation-sixth-zone-pilot.mjs'], {
    cwd: ROOT, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(cli.status, 2);
  assert.doesNotMatch(cli.stdout, /\w/);
});
