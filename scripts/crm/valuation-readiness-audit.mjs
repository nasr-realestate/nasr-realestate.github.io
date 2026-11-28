#!/usr/bin/env node
/**
 * فحص أهلية عروض الموقع لإسناد تقييم محلي — قراءة ملفات فقط، لا اتصال بـ D1.
 *
 * لا يُنشئ أسعارًا ولا SQL ولا يضع تاريخ تشغيله في observed_at. يعرض أثر
 * مولّد المرشحات الحالي كتشخيص فقط؛ كل عينة تحتاج إثبات توافر وسعر ومصدر.
 *
 * node scripts/crm/valuation-readiness-audit.mjs --as-of=YYYY-MM-DD
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProperties } from '../lib/properties.mjs';
import { buildCandidates, KNOWN_AREAS } from './price-snapshot-candidates.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PREVIEW_SENTINEL_DATE = '2000-01-01';

function dayUtc(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : null;
}

function withinDays(date, reference, days) {
  const when = dayUtc(date);
  return when !== null && when <= reference && reference - when <= days * MS_PER_DAY;
}

function increment(map, key) {
  map[key] = (map[key] ?? 0) + 1;
}

/**
 * @param {Array} properties loadProperties() output (or matching test fixtures)
 * @param {object} facets _data/listing_facets.json; a missing in_area flag is NOT in scope
 * @param {{asOf: string, maxConfirmationAgeDays?: number}} opts explicit reference date
 */
export function auditValuationReadiness(properties, facets, { asOf, maxConfirmationAgeDays = 30 } = {}) {
  const reference = dayUtc(asOf);
  if (reference === null) throw new Error('--as-of must be a real UTC date, YYYY-MM-DD');
  if (!Number.isInteger(maxConfirmationAgeDays) || maxConfirmationAgeDays < 1 || maxConfirmationAgeDays > 365) {
    throw new Error('maxConfirmationAgeDays must be an integer from 1 to 365');
  }
  if (!Array.isArray(properties) || !facets?.listings || typeof facets.listings !== 'object') {
    throw new Error('properties and listing facets are required');
  }

  // عدم وجود علم النطاق لا يساوي «داخل مدينة نصر»؛ نرفضه حتى يراجَع.
  const scopeOf = (slug) => facets.listings[slug]?.in_area;
  const inside = properties.filter((p) => scopeOf(p.slug) === true);
  const statusCounts = {};
  const publicationYearCounts = {};
  for (const p of inside) {
    increment(statusCounts, p.status || '(missing)');
    increment(publicationYearCounts, p.datePosted?.slice(0, 4) || '(missing)');
  }

  const confirmedAny = inside.filter((p) => dayUtc(p.last_confirmed_at) !== null);
  const confirmedRecent = confirmedAny.filter((p) => withinDays(p.last_confirmed_at, reference, maxConfirmationAgeDays));
  const dated = inside.filter((p) => dayUtc(p.datePosted) !== null);
  const numeric = (p) => Number.isFinite(p) && p > 0;

  // «محاكاة» المولّد القديم فقط. التاريخ سنة 2000 كحاجز إضافي ضد
  // إساءة فهم observed_at الناتج. لا تُحفظ الصفوف ولا تُخرَج أسعارها.
  const preview = buildCandidates(properties, {
    today: PREVIEW_SENTINEL_DATE,
    inArea: (slug) => scopeOf(slug) === true,
  });
  return {
    kind: 'first_party_readiness_audit',
    read_only: true,
    reference_date: asOf,
    max_confirmation_age_days: maxConfirmationAgeDays,
    source: '_properties/*.md + _data/listing_facets.json',
    totals: {
      properties: properties.length,
      in_area: inside.length,
      out_of_area: properties.filter((p) => scopeOf(p.slug) === false).length,
      scope_missing: properties.filter((p) => scopeOf(p.slug) !== true && scopeOf(p.slug) !== false).length,
    },
    first_party: {
      statuses_in_area: statusCounts,
      published_years_in_area: publicationYearCounts,
      published_last_30_days: dated.filter((p) => withinDays(p.datePosted, reference, 30)).length,
      published_older_than_90_days: dated.filter((p) => dayUtc(p.datePosted) < reference - 90 * MS_PER_DAY).length,
      with_recorded_availability_confirmation: confirmedAny.length,
      with_recent_availability_confirmation: confirmedRecent.length,
      with_parsed_positive_price: inside.filter((p) => numeric(p.priceNumeric)).length,
      with_parsed_positive_area: inside.filter((p) => numeric(p.areaNumeric)).length,
    },
    generator_preview_only: {
      using_default_area_map_entries: KNOWN_AREAS.length,
      listing_rows_used_by_existing_generator: preview.report.listings_used,
      groups_formed: preview.report.groups_total,
      groups_with_at_least_3_rows: preview.rows.length,
      groups_with_at_least_10_rows: preview.rows.filter((r) => r.sample_count >= 10).length,
      preview_groups: preview.rows.map((r) => ({
        area_id: r.area_id,
        property_type: r.property_type,
        transaction_type: r.transaction_type,
        count: r.sample_count,
      })),
      warning: 'No preview group establishes availability or price freshness; --today in the existing generator is not a listing observation date.',
    },
    ready_for_live_price_import: false,
    blockers: [
      'No evidence of current asking-price verification is recorded in the source files.',
      'Date of publication does not prove listing availability or price freshness.',
      'Area mapping must be checked against the live D1 areas table before any generated snapshot.',
      'Duplicates, ownership and final transaction prices require separate review.',
    ],
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const asOf = process.argv.find((arg) => arg.startsWith('--as-of='))?.slice('--as-of='.length);
  if (!asOf) {
    console.error('Required: --as-of=YYYY-MM-DD (explicit date; never infer freshness from server time)');
    process.exitCode = 2;
  } else {
    try {
      const properties = loadProperties(path.join(ROOT, '_properties'));
      const facets = JSON.parse(fs.readFileSync(path.join(ROOT, '_data', 'listing_facets.json'), 'utf8'));
      console.log(JSON.stringify(auditValuationReadiness(properties, facets, { asOf }), null, 2));
    } catch (error) {
      console.error(String(error?.message || error));
      process.exitCode = 1;
    }
  }
}
