import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { auditValuationReadiness } from '../crm/valuation-readiness-audit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AS_OF = '2026-11-23';
const listing = (slug, changes = {}) => ({
  slug,
  datePosted: AS_OF,
  last_confirmed_at: null,
  status: 'available',
  zone: 'المنطقة السادسة',
  propertyType: 'apartment',
  transaction: 'sale',
  priceNumeric: 3_000_000,
  areaNumeric: 150,
  furnished: null,
  ...changes,
});
const facets = (...slugs) => ({ listings: Object.fromEntries(slugs.map((slug) => [slug, { in_area: true }])) });

test('تاريخ النشر، الحالة available، وثلاثة أسعار لا تثبت توافرًا أو سعرًا راهنًا', () => {
  const input = [listing('a'), listing('b'), listing('c')];
  const report = auditValuationReadiness(input, facets('a', 'b', 'c'), { asOf: AS_OF });
  assert.equal(report.first_party.published_last_30_days, 3);
  assert.equal(report.first_party.with_recorded_availability_confirmation, 0);
  assert.equal(report.first_party.with_recent_availability_confirmation, 0);
  assert.equal(report.generator_preview_only.groups_with_at_least_3_rows, 1);
  assert.equal(report.generator_preview_only.preview_groups[0].count, 3);
  assert.equal(report.ready_for_live_price_import, false);
  assert.equal(report.read_only, true);
  assert.doesNotMatch(JSON.stringify(report), /median_price_m2|p25_price_m2|price_verified|INSERT INTO/i);
});

test('نطاق مدينة نصر يفشل مغلقًا لو غاب العلم؛ ويستبعد false الصريح', () => {
  const input = [listing('inside'), listing('outside'), listing('missing')];
  const f = facets('inside');
  f.listings.outside = { in_area: false };
  const report = auditValuationReadiness(input, f, { asOf: AS_OF });
  assert.deepEqual(report.totals, { properties: 3, in_area: 1, out_of_area: 1, scope_missing: 1 });
  assert.equal(report.generator_preview_only.listing_rows_used_by_existing_generator, 1);
});

test('التأكيد له تاريخ صريح ضمن مهلة محددة؛ لا يُعدّ التاريخ المستقبلي حديثًا', () => {
  const input = [
    listing('recent', { last_confirmed_at: '2026-11-22' }),
    listing('border', { last_confirmed_at: '2026-10-24' }),
    listing('old', { last_confirmed_at: '2026-10-23' }),
    listing('future', { last_confirmed_at: '2026-11-24' }),
    listing('invalid', { last_confirmed_at: '2026-02-30' }),
  ];
  const report = auditValuationReadiness(input, facets(...input.map((p) => p.slug)), { asOf: AS_OF });
  assert.equal(report.first_party.with_recorded_availability_confirmation, 4);
  assert.equal(report.first_party.with_recent_availability_confirmation, 2);
});

test('تاريخ المرجع إلزامي وصحيح، والتقرير لا يكتب قاعدة البيانات', () => {
  assert.throws(() => auditValuationReadiness([], facets(), {}), /as-of/);
  assert.throws(() => auditValuationReadiness([], facets(), { asOf: '2026-02-30' }), /as-of/);
  assert.throws(() => auditValuationReadiness([], facets(), { asOf: AS_OF, maxConfirmationAgeDays: 0 }), /maxConfirmationAgeDays/);
  const cli = spawnSync(process.execPath, ['scripts/crm/valuation-readiness-audit.mjs', '--as-of=' + AS_OF], {
    cwd: ROOT, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(cli.status, 0, cli.stderr);
  const report = JSON.parse(cli.stdout);
  assert.equal(report.read_only, true);
  assert.equal(report.ready_for_live_price_import, false);
  assert.equal(report.reference_date, AS_OF);
  assert.ok(report.totals.properties > 0);
});
