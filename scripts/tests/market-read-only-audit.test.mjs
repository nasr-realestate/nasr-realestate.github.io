import test from 'node:test';
import assert from 'node:assert/strict';
import { allowAuditSql, classifyFiles, reconcile, auditMarket } from '../market/audit-read-only.mjs';
import { MARKET_DB_ID } from '../market/add-published-at.mjs';

const SOURCE = classifyFiles();
const CLOCK = { database_time: '2026-11-28T20:00:00Z' };
const HEALTH = { worker_version: 'v1.2.0', write_ready: true, last_run: { started_at: '2026-11-28 19:17:43', status: 'success' } };
const SNAPSHOTS = { total: 39, recent: 0, newest: '2026-10-01 00:00:56' };
const validRows = [...SOURCE.valid].map(([external_id, published_at]) => ({ external_id, published_at }));
const invalidId = [...SOURCE.invalid][0];
const outsideId = [...SOURCE.outOfScope][0];
const legacyRows = [
  { external_id: invalidId, published_at: null },
  { external_id: outsideId, published_at: null },
  ...Array.from({ length: 22 }, (_, i) => ({ external_id: `legacy-only-${i}`, published_at: null })),
];
const ROWS = [...validRows, ...legacyRows];

test('classifier counts are derived from real published files, not hard-coded D1 eligibility', () => {
  assert.equal(SOURCE.valid.size, 100);
  assert.equal(SOURCE.invalid.size, 13);
  assert.equal(SOURCE.outOfScope.size, 12);
  assert.equal(SOURCE.valid.get('moez-eldawla-92m'), '2026-11-28T19:15:55Z');
  assert.equal(SOURCE.valid.has('clinic-sale-anwar-elmofty-146m'), false);
  assert.equal(SOURCE.valid.has('mostafa-nahas-furnished-33k'), false);
});

test('only exact SELECTs, never any write or SQL sequence, pass the audit allowlist', () => {
  for (const sql of ["UPDATE price_snapshots SET price_verified=1", "DELETE FROM listings", "SELECT 1; DELETE FROM listings", "SELECT 1"])
    assert.equal(allowAuditSql(sql), false);
  assert.equal(allowAuditSql("SELECT external_id, published_at FROM listings WHERE source_id = 9"), true);
});

test('reconciliation distinguishes 24 historical rows from missing eligible listings; prices stay on hold', () => {
  const report = reconcile({ source: SOURCE, rows: ROWS, snapshots: SNAPSHOTS, health: HEALTH, clock: CLOCK });
  assert.deepEqual(report.issues, []);
  assert.equal(report.eligible_files, 100);
  assert.equal(report.legacy_rows_without_eligible_source.total, 24);
  assert.deepEqual(report.legacy_rows_without_eligible_source.invalid, [invalidId]);
  assert.deepEqual(report.legacy_rows_without_eligible_source.out_of_scope, [outsideId]);
  assert.equal(report.legacy_rows_without_eligible_source.not_in_current_files.length, 22);
  assert.deepEqual(report.eligible_missing, []);
  assert.equal(report.price_snapshots.recent, 0);
});

test('flags wrong dates, excluded rows receiving dates, missing eligible rows, price snapshot changes and stale cron', () => {
  const rows = ROWS.filter((r) => r.external_id !== 'moez-eldawla-92m').map((r) =>
    r.external_id === invalidId ? { ...r, published_at: '2026-11-28' } :
      r.external_id === 'ibrahim-nawar-180m-furnished' ? { ...r, published_at: '2026-11-23' } : r);
  const report = reconcile({ source: SOURCE, rows, snapshots: { ...SNAPSHOTS, total: 40, recent: 1 },
    health: { ...HEALTH, last_run: { status: 'error', started_at: '2026-11-28 10:00:00' } }, clock: CLOCK });
  assert.deepEqual(report.eligible_missing, ['moez-eldawla-92m']);
  assert.deepEqual(report.eligible_wrong_dates, ['ibrahim-nawar-180m-furnished']);
  assert.deepEqual(report.excluded_with_dates, [invalidId]);
  assert.ok(report.issues.includes('price_snapshots_changed_since_owner_hold'));
  assert.ok(report.issues.includes('hourly_sync_stale_or_failed'));
});

test('audit uses only SELECTs on the pinned market DB; refuses a schema without published_at', async () => {
  const used = [];
  let hasColumn = true;
  const base = `/client/v4/accounts/${'a'.repeat(32)}/d1/database/${MARKET_DB_ID}`;
  const ok = (result) => new Response(JSON.stringify({ success: true, result }), { status: 200 });
  const fetchImpl = async (url, init = {}) => {
    used.push({ url, init });
    if (url.endsWith('/health')) return new Response(JSON.stringify(HEALTH), { status: 200 });
    const pathname = new URL(url).pathname;
    if (pathname === base) return ok({ uuid: MARKET_DB_ID, name: 'nasr-market-db', version: 'production' });
    assert.equal(pathname, `${base}/query`);
    const { sql } = JSON.parse(init.body);
    assert.equal(allowAuditSql(sql), true);
    if (sql.includes('pragma_table_info')) return ok([{ success: true, results: hasColumn ? [{ name: 'published_at', type: 'TEXT' }] : [] }]);
    if (sql.includes('FROM listings')) return ok([{ success: true, results: ROWS }]);
    if (sql.includes('FROM price_snapshots')) return ok([{ success: true, results: [SNAPSHOTS] }]);
    if (sql.includes('strftime')) return ok([{ success: true, results: [CLOCK] }]);
    throw new Error('unlisted query');
  };
  const env = { CLOUDFLARE_TOKEN: 'offline', CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32) };
  const result = await auditMarket({ fetchImpl, env });
  assert.deepEqual(result.issues, []);
  assert.ok(used.every(({ url }) => !url.includes('760079c6-85f9-4a30-aa19-9a66f95d421a')));
  assert.ok(used.filter(({ init }) => init.body).every(({ init }) => JSON.parse(init.body).sql.startsWith('SELECT')));
  hasColumn = false;
  await assert.rejects(auditMarket({ fetchImpl, env }), /market_migration_missing/);
});
