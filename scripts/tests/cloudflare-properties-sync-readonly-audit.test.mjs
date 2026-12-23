import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW = '.github/workflows/cloudflare-properties-sync-readonly-audit.yml';
const source = fs.readFileSync(path.join(ROOT, WORKFLOW), 'utf8');
const document = yaml.load(source);
const script = document.jobs.audit.steps[0].run;

test(`${WORKFLOW}: valid YAML is manual-only and accepts only an Account ID input`, () => {
  assert.deepEqual(Object.keys(document.on), ['workflow_dispatch']);
  assert.deepEqual(Object.keys(document.on.workflow_dispatch.inputs), ['account_id']);
  assert.equal(document.on.workflow_dispatch.inputs.account_id.required, true);
  assert.equal(document.on.workflow_dispatch.inputs.account_id.type, 'string');
  assert.match(script, /\[\[ ! "\$ACCOUNT_ID" =~ \^\[\[:xdigit:\]\]\{32\}\$ \]\]/);
});

test(`${WORKFLOW}: token is masked before requests and bound from the candidate secret`, () => {
  assert.equal(
    document.jobs.audit.steps[0].env.CLOUDFLARE_API_TOKEN,
    '${{ secrets.CLOUDFLARE_DEPLOY_TOKEN_CANDIDATE }}',
  );
  assert.match(script, /^set \+x$/m);
  const maskAt = script.indexOf('::add-mask::');
  const requestAt = script.indexOf('code="$(curl');
  assert.notEqual(maskAt, -1);
  assert.notEqual(requestAt, -1);
  assert.ok(maskAt < requestAt);
  assert.match(script, /unset CLOUDFLARE_API_TOKEN/);
});

test(`${WORKFLOW}: only the properties Worker inventory, settings, and schedules are read`, () => {
  assert.equal((script.match(/^\s*get_json '/gm) || []).length, 3);
  for (const endpoint of [
    'workers/scripts?per_page=100',
    'workers/scripts/${worker_name}/settings',
    'workers/scripts/${worker_name}/schedules',
  ]) assert.ok(script.includes(endpoint), `missing expected GET endpoint: ${endpoint}`);
  assert.match(script, /--request GET/);
  assert.doesNotMatch(script, /--request\s+(POST|PUT|PATCH|DELETE)|--data(?:-raw|-binary)?\b|-X\s+(POST|PUT|PATCH|DELETE)/i);
  assert.doesNotMatch(script, /\/query\b|\/deployments\b|wrangler\s+deploy/i);
});

test(`${WORKFLOW}: verifies expected D1 binding, manual secret presence, and hourly schedule without exposing values`, () => {
  assert.match(script, /\.type == "d1" and \.name == "DB"/);
  assert.match(script, /\.name == "SYNC_TOKEN" and \.type == "secret_text"/);
  assert.match(script, /\.cron == "17 \* \* \* \*"/);
  assert.match(script, /value withheld/);
  assert.doesNotMatch(script, /cat\s+"?\$tmp_dir|jq\s+[^\n]*\|\s*\.result\s*$/);
  assert.match(script, /trap 'rm -rf "\$tmp_dir"' EXIT/);
});

test(`${WORKFLOW}: GitHub permissions are empty and outputs contain only aggregate status`, () => {
  assert.deepEqual(document.permissions, {});
  assert.deepEqual(document.jobs.audit.permissions, {});
  assert.doesNotMatch(script, /echo ["']?\$worker_name|echo ["']?\$expected_db_id/);
});
