#!/usr/bin/env node
/**
 * Scheduled market reconciliation. D1 SELECTs ONLY; no price or listing writes.
 * Compares eligible published files (same classifier as the Worker) against source 9,
 * separating legacy-only rows from genuinely missing eligible rows. Publication
 * dates are NOT evidence of price freshness or availability.
 */
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { __test } from '../../_worker/properties-sync-worker.js';
import { MARKET_DB_ID, MARKET_DB_NAME, CRM_DB_ID } from './add-published-at.mjs';

const API = 'https://api.cloudflare.com/client/v4';
const HEALTH = 'https://nasr-properties-sync.footcai-555.workers.dev/health';
const QUERIES = Object.freeze({
  publicationColumn: "SELECT name, type FROM pragma_table_info('listings') WHERE name='published_at'",
  listings: 'SELECT external_id, published_at FROM listings WHERE source_id = 9',
  snapshots: "SELECT COUNT(*) AS total, SUM(CASE WHEN observed_at >= date('now','-30 day') THEN 1 ELSE 0 END) AS recent, MAX(observed_at) AS newest FROM price_snapshots",
  clock: "SELECT strftime('%Y-%m-%dT%H:%M:%SZ','now') AS database_time",
});
export function allowAuditSql(sql) {
  return Object.values(QUERIES).includes(sql) && !sql.includes(';') && !/--|\/\*/.test(sql);
}

// Pure local classification. areaIndex affects only area_id matching, not validity/scope.
export function classifyFiles(directory = '_properties') {
  const valid = new Map();
  const invalid = new Set();
  const outOfScope = new Set();
  for (const name of readdirSync(directory).filter((n) => n.endsWith('.md'))) {
    const fm = __test.parseFrontMatter(readFileSync(`${directory}/${name}`, 'utf8'));
    if (!fm) throw new Error(`no_front_matter:${name}`);
    const { record, problems, outOfScope: outside } = __test.buildRecord(fm, name, []);
    if (outside) outOfScope.add(record.externalId);
    else if (problems.length) invalid.add(record.externalId);
    else {
      if (valid.has(record.externalId)) throw new Error(`duplicate_source_id:${record.externalId}`);
      valid.set(record.externalId, record.publishedAt);
    }
  }
  if (valid.size < 90 || invalid.size < 13 || outOfScope.size < 12) throw new Error('unexpected_source_classification');
  return { valid, invalid, outOfScope };
}

export function reconcile({ source, rows, snapshots, health, clock }) {
  if (!Array.isArray(rows) || rows.length < 100 || rows.length > 1000) throw new Error('unexpected_listing_rows');
  if (!Number.isSafeInteger(snapshots?.total) || !Number.isSafeInteger(snapshots?.recent)) throw new Error('unexpected_price_snapshot_counts');
  const current = new Map();
  for (const row of rows) {
    if (typeof row.external_id !== 'string' || !row.external_id || current.has(row.external_id)) {
      throw new Error('source9_duplicate_or_missing_id');
    }
    current.set(row.external_id, row.published_at);
  }
  const missingEligible = [...source.valid.keys()].filter((id) => !current.has(id));
  const wrongDates = [...source.valid].filter(([id, date]) => current.has(id) && current.get(id) !== date).map(([id]) => id);
  const legacy = [...current.keys()].filter((id) => !source.valid.has(id));
  const legacyInvalid = legacy.filter((id) => source.invalid.has(id));
  const legacyOutside = legacy.filter((id) => source.outOfScope.has(id));
  const legacyUnmatched = legacy.filter((id) => !source.invalid.has(id) && !source.outOfScope.has(id));
  const excludedWithDates = legacy.filter((id) => current.get(id) != null);
  const databaseTime = Date.parse(clock?.database_time || '');
  const lastRun = health?.last_run?.started_at?.replace(' ', 'T');
  const lastRunTime = Date.parse(lastRun && !/(?:Z|[+-]\d{2}:\d{2})$/.test(lastRun) ? `${lastRun}Z` : lastRun);
  const lastRunAgeHours = (databaseTime - lastRunTime) / 3600000;
  const issues = [];
  if (missingEligible.length) issues.push('missing_eligible_listings');
  if (wrongDates.length) issues.push('publication_date_mismatch');
  if (excludedWithDates.length) issues.push('excluded_rows_with_publication_dates');
  if (snapshots.total !== 39 || snapshots.recent !== 0) issues.push('price_snapshots_changed_since_owner_hold');
  if (health?.worker_version !== 'v1.2.0' || health?.write_ready !== true) issues.push('sync_worker_version_or_schema');
  if (health?.last_run?.status !== 'success' || !Number.isFinite(lastRunAgeHours) || lastRunAgeHours < -0.1 || lastRunAgeHours > 3) {
    issues.push('hourly_sync_stale_or_failed');
  }
  return {
    checked_at_db_utc: clock.database_time,
    eligible_files: source.valid.size,
    invalid_files: source.invalid.size,
    out_of_scope_files: source.outOfScope.size,
    source9_rows: rows.length,
    eligible_missing: missingEligible,
    eligible_wrong_dates: wrongDates,
    legacy_rows_without_eligible_source: {
      total: legacy.length,
      invalid: legacyInvalid,
      out_of_scope: legacyOutside,
      not_in_current_files: legacyUnmatched,
    },
    excluded_with_dates: excludedWithDates,
    price_snapshots: { ...snapshots, freshness: 'asking_prices_only; no independently documented recent comparables' },
    sync: { version: health?.worker_version, last_run: health?.last_run?.started_at, last_status: health?.last_run?.status, age_hours: Number(lastRunAgeHours.toFixed(2)) },
    issues,
  };
}

export async function auditMarket({ fetchImpl = globalThis.fetch, env = process.env, directory = '_properties' } = {}) {
  if (MARKET_DB_ID === CRM_DB_ID) throw new Error('market_db_matches_crm_db');
  if (!env.CLOUDFLARE_TOKEN) throw new Error('cloudflare_token_missing');
  let account = env.CLOUDFLARE_ACCOUNT_ID;
  const request = async (url, init = {}) => {
    const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`audit_http_${response.status}`);
    const data = await response.json();
    if (data.success !== true) throw new Error('audit_api_failed');
    return data.result;
  };
  const auth = { authorization: `Bearer ${env.CLOUDFLARE_TOKEN}` };
  if (!account) {
    const accounts = await request(`${API}/accounts?per_page=100`, { headers: auth });
    if (!Array.isArray(accounts) || accounts.length !== 1) throw new Error('ambiguous_cloudflare_account');
    account = accounts[0].id;
  }
  if (!/^[0-9a-f]{32}$/i.test(account)) throw new Error('invalid_account_id');
  const base = `${API}/accounts/${account}/d1/database/${MARKET_DB_ID}`;
  const identity = await request(base, { headers: auth });
  if (identity?.uuid !== MARKET_DB_ID || identity?.name !== MARKET_DB_NAME || identity?.version !== 'production') throw new Error('market_db_identity_mismatch');
  const query = async (sql) => {
    if (!allowAuditSql(sql)) throw new Error('audit_sql_not_allowed');
    const result = await request(`${base}/query`, {
      method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ sql }),
    });
    if (!Array.isArray(result) || result[0]?.success === false || !Array.isArray(result[0]?.results)) throw new Error('audit_d1_result_invalid');
    return result[0].results;
  };
  const column = await query(QUERIES.publicationColumn);
  if (column.length !== 1 || column[0]?.name !== 'published_at' || column[0]?.type !== 'TEXT') throw new Error('market_migration_missing');
  const source = classifyFiles(directory);
  const rows = await query(QUERIES.listings);
  const snapshots = (await query(QUERIES.snapshots))[0];
  const clock = (await query(QUERIES.clock))[0];
  const live = await fetchImpl(HEALTH, { signal: AbortSignal.timeout(30000) });
  if (!live.ok) throw new Error(`sync_health_http_${live.status}`);
  return reconcile({ source, rows, snapshots, clock, health: await live.json() });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  auditMarket().then((report) => {
    const markdown = `## Market D1 / publication monitoring (read only)\n\n`
      + `Database time: ${report.checked_at_db_utc}; eligible ${report.eligible_files}, invalid ${report.invalid_files}, out of scope ${report.out_of_scope_files}.\n\n`
      + `D1 source 9: ${report.source9_rows}; eligible missing: ${report.eligible_missing.length}, publication mismatches: ${report.eligible_wrong_dates.length}.\n\n`
      + `Legacy-only rows: ${report.legacy_rows_without_eligible_source.total} (invalid: ${report.legacy_rows_without_eligible_source.invalid.length}, outside: ${report.legacy_rows_without_eligible_source.out_of_scope.length}, not in current files: ${report.legacy_rows_without_eligible_source.not_in_current_files.length}). These are not proof of absent public files; never auto-delete.\n\n`
      + `Price snapshots: ${report.price_snapshots.total}; observed last 30 days: ${report.price_snapshots.recent}; newest observation: ${report.price_snapshots.newest}. No price import or recency inference from publication dates.\n\n`
      + `Hourly sync ${report.sync.version}, last run ${report.sync.last_run}, status ${report.sync.last_status}, age ${report.sync.age_hours} h.\n\n`
      + `Issues: ${report.issues.join(', ') || 'none'}.\n`;
    console.log(markdown);
    // Known excluded IDs are in public source files. Never publish unmatched
    // historical IDs to the public Actions log: they may no longer be listed.
    console.log(JSON.stringify({
      legacy_known_invalid: report.legacy_rows_without_eligible_source.invalid,
      legacy_known_outside: report.legacy_rows_without_eligible_source.out_of_scope,
      unmatched_legacy_count: report.legacy_rows_without_eligible_source.not_in_current_files.length,
      missing_eligible: report.eligible_missing,
      wrong_dates: report.eligible_wrong_dates,
    }));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
    if (report.issues.length) process.exitCode = 1; // Actions notifies on anomalies
  }).catch((error) => { console.error(`market audit failed: ${error.message}`); process.exitCode = 1; });
}
