#!/usr/bin/env node
/**
 * Add only listings.published_at to the market database (never CRM or price_snapshots).
 * Explicit owner approval: this session's market-listings-published-at decision.
 * A nullable column preserves every existing row; the hourly sync Worker fills it later.
 * No client-provided SQL, no D1 export (public Actions artifacts must not contain data).
 * Fail closed if the exact database identity or a Time Travel restore bookmark is unavailable.
 */

import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MARKET_DB_ID = 'ace5c9a2-c6b1-47b3-adf1-77e84ac50abf';
export const MARKET_DB_NAME = 'nasr-market-db';
export const CRM_DB_ID = '760079c6-85f9-4a30-aa19-9a66f95d421a';
export const WORK_BRANCH = 'arena/4b88024f-nasr-realestate-github-io';
export const CONFIRMATION = 'ADD-LISTINGS-PUBLISHED-AT';
export const MIGRATION_SQL = 'ALTER TABLE listings ADD COLUMN published_at TEXT';
const API = 'https://api.cloudflare.com/client/v4';
const BOOKMARK_RE = /^[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{32}$/i;

const CHECKS = Object.freeze({
  table: "SELECT name FROM sqlite_master WHERE type='table' AND name='listings'",
  column: "SELECT name, type FROM pragma_table_info('listings') WHERE name='published_at'",
  listings: 'SELECT COUNT(*) AS total, SUM(CASE WHEN source_id=9 THEN 1 ELSE 0 END) AS source9, SUM(CASE WHEN source_id<>9 OR source_id IS NULL THEN 1 ELSE 0 END) AS other_sources FROM listings',
  snapshots: 'SELECT COUNT(*) AS snapshots FROM price_snapshots',
  areas: 'SELECT COUNT(*) AS areas FROM areas',
});

/** These statements are hard-coded above; this guard also catches accidental future edits. */
export function allowSql(sql, mode) {
  if (typeof sql !== 'string' || sql.includes(';') || /--|\/\*/.test(sql)) return false;
  if (Object.values(CHECKS).includes(sql)) return true;
  return mode === 'apply' && sql === MIGRATION_SQL;
}

function assertMarketCounts(before) {
  if (!Number.isSafeInteger(before.listings?.total) || before.listings.total < 100 ||
      !Number.isSafeInteger(before.listings?.source9) || before.listings.source9 < 90 ||
      !Number.isSafeInteger(before.listings?.other_sources) ||
      before.listings.total !== before.listings.source9 + before.listings.other_sources ||
      !Number.isSafeInteger(before.snapshots?.snapshots) || before.snapshots.snapshots < 39 ||
      !Number.isSafeInteger(before.areas?.areas) || before.areas.areas < 34) {
    throw new Error('unexpected_market_counts');
  }
}

function validateEnvironment(env) {
  const mode = env.MODE || 'dry_run';
  if (!['dry_run', 'apply'].includes(mode)) throw new Error('invalid_mode');
  if (MARKET_DB_ID === CRM_DB_ID) throw new Error('market_db_matches_crm_db');
  if (env.GITHUB_REF !== `refs/heads/${WORK_BRANCH}`) throw new Error('wrong_branch');
  if (mode === 'apply' && env.CONFIRM !== CONFIRMATION) throw new Error('confirmation_required');
  if (!env.CLOUDFLARE_TOKEN) throw new Error('cloudflare_token_missing');
  return mode;
}

async function resolveAccountId(env, request) {
  let account = env.CLOUDFLARE_ACCOUNT_ID || '';
  if (account && !/^[0-9a-f]{32}$/i.test(account)) throw new Error('invalid_account_id');
  if (!account) {
    const accounts = await request('/accounts?per_page=100');
    if (!Array.isArray(accounts) || accounts.length !== 1 || !/^[0-9a-f]{32}$/i.test(accounts[0]?.id || '')) {
      throw new Error('ambiguous_cloudflare_account');
    }
    account = accounts[0].id;
  }
  return account;
}

export async function migratePublishedAt({ fetchImpl = globalThis.fetch, env = process.env, log = () => {} } = {}) {
  const mode = validateEnvironment(env);
  const request = async (endpoint, init = {}) => {
    const response = await fetchImpl(`${API}${endpoint}`, {
      ...init,
      headers: {
        authorization: `Bearer ${env.CLOUDFLARE_TOKEN}`,
        ...(init.body ? { 'content-type': 'application/json' } : {}),
      },
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`cloudflare_http_${response.status}`);
    const data = await response.json();
    if (data.success !== true) throw new Error('cloudflare_operation_failed');
    return data.result;
  };

  const account = await resolveAccountId(env, request);
  const base = `/accounts/${account}/d1/database/${MARKET_DB_ID}`;
  const identity = await request(base);
  if (identity?.uuid !== MARKET_DB_ID || identity?.name !== MARKET_DB_NAME || identity?.version !== 'production') {
    throw new Error('market_db_identity_mismatch');
  }
  const query = async (sql) => {
    if (!allowSql(sql, mode)) throw new Error('sql_not_allowed');
    const result = await request(`${base}/query`, { method: 'POST', body: JSON.stringify({ sql }) });
    if (!Array.isArray(result) || result[0]?.success === false || !Array.isArray(result[0]?.results)) {
      throw new Error('d1_query_invalid_result');
    }
    return result[0].results;
  };
  const table = await query(CHECKS.table);
  if (table.length !== 1 || table[0].name !== 'listings') throw new Error('listings_missing');
  const columnBefore = await query(CHECKS.column);
  if (columnBefore.length > 1 || (columnBefore.length === 1 && columnBefore[0]?.type !== 'TEXT')) {
    throw new Error('unexpected_published_at_column');
  }
  const before = {
    listings: (await query(CHECKS.listings))[0],
    snapshots: (await query(CHECKS.snapshots))[0],
    areas: (await query(CHECKS.areas))[0],
  };
  assertMarketCounts(before);
  // Cloudflare D1 Time Travel is its automatic backup. Capture a point-in-time
  // recovery marker before ALTER; never auto-restore (would rewind unrelated writes).
  const bookmarkTime = new Date().toISOString();
  const backup = await request(`${base}/time_travel/bookmark`);
  if (!BOOKMARK_RE.test(backup?.bookmark || '')) throw new Error('restore_bookmark_unavailable');
  // Persist this pointer *before* executing ALTER: even if a post-check fails,
  // the operator can inspect the recovery point. A log failure blocks writing.
  log({ phase: 'checkpoint', mode, counts: before, bookmark: backup.bookmark, bookmark_time: bookmarkTime });

  let added = false;
  if (mode === 'apply' && columnBefore.length === 0) {
    await query(MIGRATION_SQL);
    added = true;
  }
  const columnAfter = await query(CHECKS.column);
  const after = {
    listings: (await query(CHECKS.listings))[0],
    snapshots: (await query(CHECKS.snapshots))[0],
    areas: (await query(CHECKS.areas))[0],
  };
  const expectedColumnCount = mode === 'apply' || columnBefore.length === 1 ? 1 : 0;
  if (columnAfter.length !== expectedColumnCount ||
      (expectedColumnCount === 1 && columnAfter[0]?.type !== 'TEXT')) {
    throw new Error('published_at_schema_not_verified');
  }
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('market_row_counts_changed');
  const result = { mode, added, column_present: Boolean(columnAfter.length), before, after, bookmark: backup.bookmark, bookmark_time: bookmarkTime };
  log({ phase: 'verified', mode, added, column_present: result.column_present, counts: after });
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  migratePublishedAt({ log: ({ phase, mode, added, column_present, counts, bookmark, bookmark_time }) => {
    if (phase === 'checkpoint') {
      // No database data is exported. This pointer must survive a failure AFTER ALTER.
      console.log(JSON.stringify({ phase, mode, bookmark_time, bookmark, counts }));
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        `## Market D1 recovery checkpoint\n\nMode: ${mode}; pre-write counts: ${counts.listings.total} listings, ${counts.snapshots.snapshots} price_snapshots, ${counts.areas.areas} areas.\n`
        + `Time Travel bookmark at ${bookmark_time}: \`${bookmark}\`. Valid only within plan retention (7/30 days).\n`
        + `No restore is executed: a full restore would overwrite later writes and requires separate approval.\n`);
      return;
    }
    console.log(JSON.stringify({ phase, mode, added, column_present, counts }));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `\nMigration result: ${mode}; column present: ${column_present}; added: ${added}. `
      + `Verified counts: ${counts.listings.total} listings, ${counts.snapshots.snapshots} price_snapshots, ${counts.areas.areas} areas.\n`);
  } }).catch((error) => {
    console.error(`market migration stopped: ${error.message}`);
    process.exitCode = 1;
  });
}
