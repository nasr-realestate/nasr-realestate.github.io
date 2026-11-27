#!/usr/bin/env node
/**
 * تحضير مراجعة شقق البيع في «المنطقة السادسة» من عروض الموقع فقط.
 * لا يتصل بالشبكة، لا يحسب سعر متر/وسيط، لا يتواصل مع أحد، ولا يكتب إلى D1.
 *
 * node scripts/crm/valuation-sixth-zone-pilot.mjs --as-of=2026-11-23
 * node scripts/crm/valuation-sixth-zone-pilot.mjs --as-of=2026-11-23 --format=csv
 *
 * JSON: مجاميع بلا أسعار أو روابط أفراد. CSV: قائمة روابط منشورة وحقول مراجعة
 * فارغة فقط، لا تُملأ فيها بيانات أشخاص أو أدلة خاصة داخل المستودع.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProperties, stripTashkeel } from '../lib/properties.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AREA = 'المنطقة السادسة';
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ORIGIN = 'https://nasr-realestate.github.io';
const SAFE_SLUG = /^[a-z0-9][a-z0-9-]*$/;

function dayUtc(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    ? time : null;
}

function normalizeZone(value) {
  return stripTashkeel(value ?? '').replace(/\s+/g, ' ').trim();
}

function publicationBuckets(properties, reference) {
  const counts = { within_30_days: 0, from_31_to_90_days: 0, older_than_90_days: 0, missing_or_future: 0 };
  for (const p of properties) {
    const published = dayUtc(p.datePosted);
    if (published === null || published > reference) counts.missing_or_future++;
    else if (reference - published <= 30 * MS_PER_DAY) counts.within_30_days++;
    else if (reference - published <= 90 * MS_PER_DAY) counts.from_31_to_90_days++;
    else counts.older_than_90_days++;
  }
  return counts;
}

function publicLink(slug) {
  // Front matter is not trusted as a URL. An unsafe/absent slug gets no link.
  return typeof slug === 'string' && SAFE_SLUG.test(slug) ? `${ORIGIN}/properties/${slug}/` : '';
}

/**
 * @param {Array} properties loadProperties() output (or matching test fixtures)
 * @param {object} facets _data/listing_facets.json; scope must be explicitly true
 * @param {{asOf:string}} options fixed reference date, never the server's clock
 */
export function prepareSixthZoneSalePilot(properties, facets, { asOf } = {}) {
  const reference = dayUtc(asOf);
  if (reference === null) throw new Error('--as-of must be a real UTC date, YYYY-MM-DD');
  if (!Array.isArray(properties) || !facets?.listings || typeof facets.listings !== 'object') {
    throw new Error('properties and listing facets are required');
  }
  const inside = properties.filter((p) => facets.listings[p.slug]?.in_area === true);
  const saleApartments = inside.filter((p) => p.transaction === 'sale' && p.propertyType === 'apartment');
  const exactZone = (p) => normalizeZone(p.zone) === normalizeZone(AREA);
  const tagged = (p) => {
    const segments = facets.listings[p.slug]?.segments;
    return Array.isArray(segments) && segments.includes('sixth-district');
  };
  const inTitle = (p) => normalizeZone(p.title).includes(normalizeZone(AREA));

  // zone مشتقة من location؛ هذا مجرد «فوج أولي». الوسم وحده أو ذكر المنطقة
  // في العنوان وحده لا يثبت حدود الحي، لذلك يُنقل إلى طابور تعليق النطاق.
  const core = saleApartments.filter(exactZone);
  const boundary = saleApartments.filter((p) => !exactZone(p) && (tagged(p) || inTitle(p)));
  const compareByDate = (a, b) => (b.datePosted ?? '').localeCompare(a.datePosted ?? '') || a.slug.localeCompare(b.slug);
  core.sort(compareByDate);
  boundary.sort(compareByDate);

  // فحص slug تقني فقط، وليس فحصًا لتكرار الوحدة نفسها بأسماء/صور أخرى.
  const slugCounts = new Map();
  for (const p of properties) slugCounts.set(p.slug, (slugCounts.get(p.slug) ?? 0) + 1);
  const reviewRows = [...core.map((p) => [p, 'location_zone']), ...boundary.map((p) => [
    p, inTitle(p) ? 'title_location_conflict' : 'sixth_district_tag_only',
  ])].map(([p, signal], index) => ({
    review_id: `SZ-${String(index + 1).padStart(3, '0')}`,
    source_signal_not_verified: signal,
    public_listing_url: publicLink(p.slug),
    publication_date_not_confirmation: dayUtc(p.datePosted) === null ? '' : p.datePosted,
    file_status_unverified: ['available', 'scheduled', 'sold', 'reserved', 'unavailable'].includes(p.status)
      ? p.status : 'other_or_missing',
    duplicate_slug_warning: slugCounts.get(p.slug) > 1 ? 'duplicate_slug' : '',
    manual_zone_decision: '',
    manual_distinct_unit_decision: '',
  }));

  const availabilityDates = core.map((p) => dayUtc(p.last_confirmed_at)).filter((d) => d !== null);
  const numeric = (value) => Number.isFinite(value) && value > 0;
  const zoneAll = properties.filter(exactZone);
  const zoneInside = inside.filter(exactZone);
  return {
    report: {
      kind: 'sixth_zone_sale_apartment_preparation',
      reference_date: asOf,
      source: '_properties/*.md + _data/listing_facets.json',
      area: AREA,
      transaction: 'sale',
      property_type: 'apartment',
      inputs_read_only: true,
      no_owner_contact: true,
      no_database_write: true,
      counts: {
        property_files_scanned: properties.length,
        exact_zone_all_types: zoneAll.length,
        exact_zone_in_city_scope: zoneInside.length,
        exact_zone_scope_not_confirmed: zoneAll.length - zoneInside.length,
        other_deals_or_types_excluded: zoneInside.length - core.length,
        core_sale_apartments_in_scope: core.length,
        boundary_sale_apartments_pending_zone_review: boundary.length,
        boundary_tag_only: boundary.filter((p) => !inTitle(p)).length,
        boundary_title_location_conflict: boundary.filter(inTitle).length,
        core_marked_available_in_file: core.filter((p) => p.status === 'available').length,
        core_with_positive_file_asking_price: core.filter((p) => numeric(p.priceNumeric)).length,
        core_with_positive_file_area: core.filter((p) => numeric(p.areaNumeric)).length,
        core_availability_confirmation_date_recorded: availabilityDates.length,
        core_availability_confirmation_within_30_days: availabilityDates.filter((d) => d <= reference && reference - d <= 30 * MS_PER_DAY).length,
        duplicate_slug_rows_to_review: reviewRows.filter((r) => r.duplicate_slug_warning).length,
        review_queue_rows: reviewRows.length,
      },
      core_publication_dates_not_price_confirmation: publicationBuckets(core, reference),
      eligible_for_valuation_from_this_preparation: 0,
      ready_for_live_price_import: false,
      blockers: [
        'Publication and available status do not confirm current asking price or availability.',
        'No source-backed price confirmation, permission for aggregate use or independent-unit check has been recorded by this preparation.',
        'Boundary candidates need manual zone verification; a tag or conflicting title is not enough.',
        'Cash/instalment, furniture inclusion and net/gross area require manual confirmation.',
      ],
    },
    reviewRows,
  };
}

/** Public-only queue: never populate private contact or evidence in the repository. */
export function renderSixthZoneReviewCsv(reviewRows) {
  const columns = [
    'review_id', 'source_signal_not_verified', 'public_listing_url',
    'publication_date_not_confirmation', 'file_status_unverified',
    'duplicate_slug_warning',
    'manual_zone_decision', 'manual_distinct_unit_decision',
  ];
  const safeCell = (value) => {
    const text = String(value ?? '');
    // CSV formula injection guard for spreadsheet viewers, including test fixtures.
    const printable = /^[\s\uFEFF]*[=+@\-]/.test(text) ? `'${text}` : text;
    return `"${printable.replace(/"/g, '""')}"`;
  };
  return '\ufeff' + [columns.join(','), ...reviewRows.map((row) => columns.map((col) => safeCell(row[col])).join(','))].join('\n') + '\n';
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const asOf = args.find((arg) => arg.startsWith('--as-of='))?.slice('--as-of='.length);
  const format = args.find((arg) => arg.startsWith('--format='))?.slice('--format='.length) ?? 'json';
  if (!asOf || !['json', 'csv'].includes(format) || args.some((arg) => !arg.startsWith('--as-of=') && !arg.startsWith('--format='))) {
    console.error('Usage: --as-of=YYYY-MM-DD [--format=json|csv] (no price import or owner contact)');
    process.exitCode = 2;
  } else {
    try {
      const properties = loadProperties(path.join(ROOT, '_properties'));
      const facets = JSON.parse(fs.readFileSync(path.join(ROOT, '_data', 'listing_facets.json'), 'utf8'));
      const { report, reviewRows } = prepareSixthZoneSalePilot(properties, facets, { asOf });
      process.stdout.write(format === 'csv' ? renderSixthZoneReviewCsv(reviewRows) : JSON.stringify(report, null, 2) + '\n');
    } catch (error) {
      console.error(String(error?.message || error));
      process.exitCode = 1;
    }
  }
}
