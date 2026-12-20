import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONSTITUTION = 'MASTER_AGENT_CONSTITUTION.md';
const ENTRYPOINT = 'AGENTS.md';
const RUNBOOK = 'docs/PROACTIVE_INTAKE_RUNBOOK.md';

function read(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
}

test('AGENTS.md is present and points to the constitution and proactive runbook', () => {
  const agents = read(ENTRYPOINT);
  assert.match(agents, /\]\(\.\/MASTER_AGENT_CONSTITUTION\.md\)/,
    'AGENTS.md must link to the constitution');
  assert.match(agents, /\]\(\.\/docs\/PROACTIVE_INTAKE_RUNBOOK\.md\)/,
    'AGENTS.md must link to the proactive intake runbook');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, CONSTITUTION)), 'constitution target is missing');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, RUNBOOK)), 'proactive runbook target is missing');
});

test('constitution records the owner-directed merge and keeps authority gated until merge', () => {
  const constitution = read(CONSTITUTION);
  assert.match(constitution, /وجّه المالك بدمج الإصدار 1\.4/,
    'constitution must record the owner instruction to merge version 1.4');
  assert.match(constitution, /لا تسري قراراته أو صلاحياته الجديدة إلا بعد اكتمال الدمج/,
    'new authority must remain inactive until the merge completes');
});

test('I21 dependency is included, and tool use remains gated on its target-branch test', () => {
  const constitution = read(CONSTITUTION);
  assert.match(constitution, /I21[\s\S]*?origin\/master/,
    'I21 must be scoped to the branch where the dependency gap was recorded');
  assert.match(constitution, /scripts\/tests\/intake-triage-constitution\.test\.mjs/,
    'the verification command must be documented');
  assert.match(constitution, /في الفرع الذي تعمل عليه/,
    'the test must be run in the actual target branch');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, '_worker/crm-chat-intel.js')),
    'the intake tool runtime helper must be included');
});

test('constitution records the Pages exclusion without claiming a live deployment', () => {
  const constitution = read(CONSTITUTION);
  const config = read('_config.yml');
  assert.match(config, /^\s*-\s*MASTER_AGENT_CONSTITUTION\.md\s*$/m,
    'the current Jekyll configuration must exclude the constitution');
  assert.match(constitution, /scripts\/tests\/internal-docs-not-published\.test\.mjs/,
    'the publication guard must be documented');
  assert.match(constitution, /لا يثبت حالة نشر حيّ/,
    'a local build setting must not be represented as proof of a live deployment');
});
