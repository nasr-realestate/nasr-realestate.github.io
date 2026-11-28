import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync('.github/workflows/market-listings-published-at.yml', 'utf8');
const monitor = readFileSync('.github/workflows/market-read-only-monitor.yml', 'utf8');
const deploy = readFileSync('.github/workflows/deploy-properties-sync.yml', 'utf8');

test('market column migration is manual, branch-pinned, confirmed and never touches CRM migrations', () => {
  assert.match(migration, /workflow_dispatch:/);
  assert.doesNotMatch(migration, /^  (?:push|schedule):/m);
  assert.match(migration, /github\.ref == 'refs\/heads\/arena\/4b88024f-nasr-realestate-github-io'/);
  assert.match(migration, /contents: read/);
  assert.match(migration, /MODE: dry_run/);
  assert.match(migration, /MODE: apply/);
  assert.match(migration, /CONFIRM: \$\{\{ inputs\.confirm \}\}/);
  assert.ok(migration.indexOf('Offline SQL guard') < migration.indexOf('Check schema') && migration.indexOf('Check schema') < migration.indexOf('Apply only'));
  assert.doesNotMatch(migration, /wrangler d1 migrations apply|_worker\/migrations\/00/);
  assert.doesNotMatch(migration, /api\.github\.com\/repos\/.*(?:PUT|POST)/);
});

test('deployment stops BEFORE wrangler deploy if the market column is absent; reads scoped verification counts', () => {
  assert.ok(deploy.indexOf('Require migrated market schema') < deploy.indexOf('Require publication source files to be live on Pages') &&
    deploy.indexOf('Require publication source files to be live on Pages') < deploy.indexOf('npx wrangler deploy --config _worker/wrangler.sync.toml'));
  assert.match(deploy, /market listings\.published_at missing; apply the approved manual migration first\. Worker NOT deployed/);
  assert.match(deploy, /source_sha256/);
  assert.match(deploy, /published_at_column/);
  assert.match(deploy, /in_scope_published/);
  assert.match(deploy, /excluded_out_of_scope_no_date/);
  assert.match(deploy, /excluded_invalid_no_date/);
  assert.match(deploy, /branches: \["master"\]/);
});

test('daily valuation and listing monitor runs with read permissions and no database writes', () => {
  assert.match(monitor, /cron: '37 4 \* \* \*'/);
  assert.match(monitor, /contents: read/);
  assert.match(monitor, /audit-read-only\.mjs/);
  assert.match(monitor, /persist-credentials: false/);
  assert.doesNotMatch(monitor, /\b(?:ALTER|UPDATE|DELETE|INSERT|wrangler d1 execute|wrangler deploy|git push)\b/i);
});
