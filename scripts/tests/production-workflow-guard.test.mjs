import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import yaml from 'js-yaml';

const workflow = yaml.load(fs.readFileSync('.github/workflows/deploy.yml', 'utf8'));

test('production deploy is manual only and checks master, reviewed SHA and approval', () => {
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.equal(workflow.permissions.contents, 'read');
  assert.deepEqual(Object.keys(workflow.permissions), ['contents']);
  assert.equal(workflow.on.workflow_dispatch.inputs.reviewed_sha.required, true);
  assert.equal(workflow.on.workflow_dispatch.inputs.approval.required, true);
  const guard = workflow.jobs.build.steps[0].run;
  assert.match(guard, /\$GITHUB_REF.*refs\/heads\/master/);
  assert.match(guard, /\$REVIEWED_SHA.*\$GITHUB_SHA/);
  assert.match(guard, /\$APPROVAL.*REVIEWED_AND_APPROVED/);
  const check = (ref, reviewedSha, currentSha, approval) => spawnSync('bash', ['-c', guard], {
    env: { ...process.env, GITHUB_REF: ref, REVIEWED_SHA: reviewedSha, GITHUB_SHA: currentSha, APPROVAL: approval },
  }).status;
  assert.equal(check('refs/heads/master', 'abc', 'abc', 'REVIEWED_AND_APPROVED'), 0);
  assert.notEqual(check('refs/heads/other', 'abc', 'abc', 'REVIEWED_AND_APPROVED'), 0);
  assert.notEqual(check('refs/heads/master', 'wrong', 'abc', 'REVIEWED_AND_APPROVED'), 0);
  assert.notEqual(check('refs/heads/master', 'abc', 'abc', ''), 0);
  assert.equal(workflow.jobs.deploy.needs, 'build');
  assert.equal(workflow.jobs.deploy.environment.name, 'github-pages');
  assert.equal(workflow.jobs.deploy.permissions.pages, 'write');
  assert.equal(workflow.jobs.deploy.permissions['id-token'], 'write');
  assert.ok(workflow.jobs.build.steps.some((step) => (step.run || '').includes('node scripts/check-built-site.mjs _site')));
});

test('Pages package preserves .well-known and rejects internal files and symlinks', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-package-test-'));
  try {
    const site = path.join(tmp, 'site');
    const out = path.join(tmp, 'artifact.tar');
    fs.mkdirSync(path.join(site, '.well-known'), { recursive: true });
    fs.writeFileSync(path.join(site, '.well-known', 'mcp.json'), '{}');
    fs.writeFileSync(path.join(site, '.well-known', 'deploy-info.json'), '{"sha":"test"}');
    fs.writeFileSync(path.join(site, 'index.html'), 'ok');
    // Force tar output beyond a pipe buffer: a grep -q consumer could close
    // early and make tar receive SIGPIPE under pipefail despite a valid entry.
    const assets = path.join(site, 'assets');
    fs.mkdirSync(assets);
    for (let i = 0; i < 500; i += 1) {
      fs.writeFileSync(path.join(assets, `asset-${String(i).padStart(4, '0')}-${'x'.repeat(150)}.txt`), 'x');
    }
    execFileSync('bash', ['scripts/package-pages-artifact.sh', site, out]);
    const files = execFileSync('tar', ['-tf', out], { encoding: 'utf8' });
    assert.match(files, /\.\/\.well-known\/mcp\.json/);
    assert.match(files, /\.\/\.well-known\/deploy-info\.json/);
    fs.mkdirSync(path.join(site, 'docs'));
    assert.notEqual(spawnSync('bash', ['scripts/package-pages-artifact.sh', site, out]).status, 0);
    fs.rmdirSync(path.join(site, 'docs'));
    fs.writeFileSync(path.join(site, '.unexpected'), 'must not publish');
    assert.notEqual(spawnSync('bash', ['scripts/package-pages-artifact.sh', site, out]).status, 0);
    fs.unlinkSync(path.join(site, '.unexpected'));
    fs.symlinkSync('index.html', path.join(site, 'link'));
    assert.notEqual(spawnSync('bash', ['scripts/package-pages-artifact.sh', site, out]).status, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
