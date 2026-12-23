import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW = '.github/workflows/cloudflare-token-readonly-probe.yml';
const source = fs.readFileSync(path.join(ROOT, WORKFLOW), 'utf8');
const document = yaml.load(source);

function workflowStep() {
  const start = source.indexOf('        run: |\n');
  assert.notEqual(start, -1, 'the probe must have one inline shell step');
  const bodyStart = start + '        run: |\n'.length;
  const followingStep = source.indexOf('\n      - name:', bodyStart);
  const end = followingStep === -1 ? source.length : followingStep;
  return source.slice(bodyStart, end)
    .split('\n')
    .map((line) => line.startsWith('          ') ? line.slice(10) : line)
    .join('\n');
}

const script = workflowStep();

test(`${WORKFLOW}: valid YAML has manual dispatch and requires a non-secret 32-character account ID`, () => {
  assert.deepEqual(Object.keys(document.on), ['workflow_dispatch']);
  assert.deepEqual(Object.keys(document.on.workflow_dispatch.inputs), ['account_id']);
  assert.equal(document.on.workflow_dispatch.inputs.account_id.required, true);
  assert.equal(document.on.workflow_dispatch.inputs.account_id.type, 'string');
  assert.match(document.on.workflow_dispatch.inputs.account_id.description, /32 hexadecimal characters; not a secret/);
  assert.match(script, /if \[\[ ! "\$ACCOUNT_ID" =~ \^\[\[:xdigit:\]\]\{32\}\$ \]\]; then/);
});

test(`${WORKFLOW}: the token is bound from the intended secret and masked before any request`, () => {
  assert.equal(
    document.jobs.probe.steps[0].env.CLOUDFLARE_API_TOKEN,
    '${{ secrets.CLOUDFLARE_DEPLOY_TOKEN_CANDIDATE }}',
  );
  assert.match(script, /^set \+x$/m);
  const maskAt = script.indexOf('::add-mask::');
  const requestAt = script.indexOf('code="$(curl');
  assert.notEqual(maskAt, -1, 'mask the secret before it can appear in runner logs');
  assert.notEqual(requestAt, -1, 'the probe must make API requests');
  assert.ok(maskAt < requestAt, 'mask must be registered before the first curl');
  assert.match(script, /unset CLOUDFLARE_API_TOKEN/);
});

test(`${WORKFLOW}: only the two intended GET inventory endpoints are probed`, () => {
  assert.match(script, /--request GET/);
  const probes = [...script.matchAll(/^probe_get '([^']+)' '([^']+)' /gm)]
    .map(([, label, endpoint]) => [label, endpoint]);
  assert.deepEqual(probes, [
    ['D1 database inventory', 'd1/database?per_page=1'],
    ['Workers Scripts inventory', 'workers/scripts?per_page=1'],
  ]);
  assert.doesNotMatch(script, /--request\s+(POST|PUT|PATCH|DELETE)|--data(?:-raw|-binary)?\b|-X\s+(POST|PUT|PATCH|DELETE)/i);
  assert.doesNotMatch(script, /\/query\b|\/deployments\b|wrangler\s+deploy/i);
});

test(`${WORKFLOW}: API bodies and resource details are never printed`, () => {
  assert.match(script, /--output "\$output"/);
  assert.match(script, /jq -e '\.success == true' "\$output" >\/dev\/null/);
  assert.match(script, /response body withheld/);
  assert.match(script, /Resource details were not logged/);
  assert.doesNotMatch(script, /cat\s+"?\$output|jq\s+[^\n]*"\$output"\s*$/);
  assert.match(script, /trap 'rm -rf "\$tmp_dir"' EXIT/);
});

test(`${WORKFLOW}: workflow and job have no extra GitHub permissions`, () => {
  assert.deepEqual(document.permissions, {});
  assert.deepEqual(document.jobs.probe.permissions, {});
});
