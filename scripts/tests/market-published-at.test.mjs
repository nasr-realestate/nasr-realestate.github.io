import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowSql, migratePublishedAt, MARKET_DB_ID, CRM_DB_ID, WORK_BRANCH,
  CONFIRMATION, MIGRATION_SQL,
} from '../market/add-published-at.mjs';

const ACCOUNT_ID = '0'.repeat(32);
const BOOKMARK = '00000001-00000002-00004e2f-0a83ea2fceebc654de0640c422be4653';
const REF = `refs/heads/${WORK_BRANCH}`;
const ENV = { GITHUB_REF: REF, CLOUDFLARE_TOKEN: 'fake-offline-token', CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID };

function fakeCloudflare({ present = false, identity = {}, noBookmark = false, counts = {}, afterAlter = () => {} } = {}) {
  const state = {
    present, writes: [], calls: [],
    total: counts.total ?? 124,
    source9: counts.source9 ?? 124,
    snapshots: counts.snapshots ?? 39,
    areas: counts.areas ?? 34,
  };
  const base = `/client/v4/accounts/${ACCOUNT_ID}/d1/database/${MARKET_DB_ID}`;
  const response = (result) => new Response(JSON.stringify({ success: true, result }), { status: 200 });
  const fetchImpl = async (url, init = {}) => {
    const pathname = new URL(url).pathname + new URL(url).search;
    assert.equal(init.headers.authorization, `Bearer ${ENV.CLOUDFLARE_TOKEN}`);
    state.calls.push({ pathname, method: init.method ?? 'GET' });
    if (pathname === '/client/v4/accounts?per_page=100') return response([{ id: ACCOUNT_ID }]);
    if (pathname === base) return response({ uuid: MARKET_DB_ID, name: 'nasr-market-db', version: 'production', ...identity });
    if (pathname === `${base}/time_travel/bookmark`) return response({ bookmark: noBookmark ? null : BOOKMARK });
    assert.equal(pathname, `${base}/query`, 'only the hard-coded market database may be queried');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers['content-type'], 'application/json');
    const { sql } = JSON.parse(init.body);
    state.calls.at(-1).sql = sql;
    assert.ok(allowSql(sql, 'apply'), `forbidden SQL: ${sql}`);
    if (sql === MIGRATION_SQL) {
      state.writes.push(sql);
      state.present = true;
      afterAlter(state);
      return response([{ success: true, results: [] }]);
    }
    const rows = sql.includes('sqlite_master') ? [{ name: 'listings' }]
      : sql.includes('pragma_table_info') ? (state.present ? [{ name: 'published_at', type: 'TEXT' }] : [])
      : sql.includes('AS total') ? [{ total: state.total, source9: state.source9, other_sources: state.total - state.source9 }]
      : sql.includes('AS snapshots') ? [{ snapshots: state.snapshots }]
      : sql.includes('AS areas') ? [{ areas: state.areas }]
      : null;
    assert.ok(rows !== null, `unexpected SQL: ${sql}`);
    return response([{ success: true, results: rows }]);
  };
  return { state, fetchImpl };
}

test('D1 identities are distinct and only the single additive SQL is writable', () => {
  assert.notEqual(MARKET_DB_ID, CRM_DB_ID);
  assert.equal(allowSql(MIGRATION_SQL, 'dry_run'), false);
  assert.equal(allowSql(MIGRATION_SQL, 'apply'), true);
  for (const sql of ['UPDATE price_snapshots SET price_verified=1', 'DELETE FROM listings',
    'ALTER TABLE listings DROP COLUMN price', `${MIGRATION_SQL}; DELETE FROM listings`,
    'SELECT COUNT(*) FROM price_snapshots -- comment']) {
    assert.equal(allowSql(sql, 'apply'), false, sql);
  }
});

test('dry run reads real schema, counts and a recovery bookmark without writing', async () => {
  const cf = fakeCloudflare();
  const result = await migratePublishedAt({ env: ENV, fetchImpl: cf.fetchImpl });
  assert.equal(result.mode, 'dry_run');
  assert.equal(result.column_present, false);
  assert.equal(result.added, false);
  assert.deepEqual(cf.state.writes, []);
  assert.ok(cf.state.calls.some((c) => c.pathname.endsWith('/time_travel/bookmark')));
  assert.equal(result.before.listings.source9, 124);
  assert.equal(result.before.snapshots.snapshots, 39);
  assert.equal(result.bookmark, BOOKMARK);
});

test('apply requires exact branch and literal confirmation before any network request', async () => {
  const cf = fakeCloudflare();
  const run = (overrides) => migratePublishedAt({ env: { ...ENV, MODE: 'apply', ...overrides }, fetchImpl: cf.fetchImpl });
  await assert.rejects(run({ GITHUB_REF: 'refs/heads/master', CONFIRM: CONFIRMATION }), /wrong_branch/);
  await assert.rejects(run({ CONFIRM: 'wrong' }), /confirmation_required/);
  await assert.rejects(run({ CONFIRM: '' }), /confirmation_required/);
  await assert.rejects(run({ MODE: 'something-else' }), /invalid_mode/);
  assert.equal(cf.state.calls.length, 0);
});

test('apply uses only market DB, records bookmark before ALTER, preserves all counts; rerun is idempotent', async () => {
  const cf = fakeCloudflare();
  const run = () => migratePublishedAt({ env: { ...ENV, MODE: 'apply', CONFIRM: CONFIRMATION }, fetchImpl: cf.fetchImpl });
  const first = await run();
  assert.equal(first.column_present, true);
  assert.equal(first.added, true);
  assert.deepEqual(first.before, first.after);
  assert.deepEqual(cf.state.writes, [MIGRATION_SQL]);
  assert.ok(cf.state.calls.findIndex((c) => c.pathname.endsWith('/time_travel/bookmark')) < cf.state.calls.findIndex((c) => c.sql === MIGRATION_SQL));
  assert.ok(cf.state.calls.every(({ pathname }) => !pathname.includes(CRM_DB_ID)));
  const second = await run();
  assert.equal(second.added, false);
  assert.equal(second.column_present, true);
  assert.deepEqual(cf.state.writes, [MIGRATION_SQL]);
});

test('identity mismatch, missing backup or unexpected production count stop before writing', async () => {
  for (const options of [
    { identity: { uuid: CRM_DB_ID } }, { identity: { version: 'legacy' } },
    { noBookmark: true }, { counts: { snapshots: 38 } }, { counts: { total: 95 } },
  ]) {
    const cf = fakeCloudflare(options);
    await assert.rejects(migratePublishedAt({ env: { ...ENV, MODE: 'apply', CONFIRM: CONFIRMATION }, fetchImpl: cf.fetchImpl }));
    assert.deepEqual(cf.state.writes, [], JSON.stringify(options));
  }
});

test('recovery marker is recorded before ALTER even if a post-check fails; no destructive auto-restore', async () => {
  const events = [];
  const cf = fakeCloudflare({ afterAlter: (state) => {
    assert.equal(events[0]?.phase, 'checkpoint');
    assert.equal(events[0]?.bookmark, BOOKMARK);
    state.snapshots++;
  } });
  await assert.rejects(migratePublishedAt({ env: { ...ENV, MODE: 'apply', CONFIRM: CONFIRMATION }, fetchImpl: cf.fetchImpl,
    log: (event) => { events.push(event); } }), /market_row_counts_changed/);
  assert.deepEqual(cf.state.writes, [MIGRATION_SQL]);
  assert.deepEqual(events.map((event) => event.phase), ['checkpoint']);
  assert.equal(cf.state.present, true); // additive DDL survives; no rollback of unrelated writes
});

test('checkpoint cannot be recorded -> fail closed without ALTER', async () => {
  const cf = fakeCloudflare();
  await assert.rejects(migratePublishedAt({ env: { ...ENV, MODE: 'apply', CONFIRM: CONFIRMATION }, fetchImpl: cf.fetchImpl,
    log: () => { throw new Error('log_unavailable'); } }), /log_unavailable/);
  assert.deepEqual(cf.state.writes, []);
});
