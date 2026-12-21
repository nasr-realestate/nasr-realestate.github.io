// Site-only deployment contract: a candidate build is non-publishing, and
// production requires a manually dispatched, exact-SHA review.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WF = path.join(ROOT, '.github', 'workflows');
const read = (name) => fs.readFileSync(path.join(WF, name), 'utf8');
const workflowFiles = () => fs.readdirSync(WF).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml')).sort();

test('ناشر Pages وحيد، والبناء المرشح لا ينشر', () => {
  const publishers = workflowFiles().filter((file) => /deploy-pages@|upload-pages-artifact@/.test(read(file)));
  assert.deepEqual(publishers, ['deploy.yml']);
  const candidate = read('candidate-site-build.yml');
  assert.match(candidate, /pull_request:/);
  assert.doesNotMatch(candidate, /deploy-pages@|upload-pages-artifact@/);
});

test('النشر الإنتاجي يدوي فقط ويتطلب مراجعة SHA والموافقة الصريحة', () => {
  const s = read('deploy.yml');
  const on = s.match(/^on:\n([\s\S]*?)^permissions:/m)?.[1];
  assert.ok(on, 'قسم on مفقود');
  assert.match(on, /workflow_dispatch:/);
  assert.doesNotMatch(on, /^\s*(push|pull_request):/m, 'لا نشر آلي عند الدفع أو فتح PR');
  assert.match(on, /reviewed_sha:/);
  assert.match(on, /approval:/);
  assert.match(s, /test "\$GITHUB_REF" = 'refs\/heads\/master'/);
  assert.match(s, /test "\$REVIEWED_SHA" = "\$GITHUB_SHA"/);
  assert.match(s, /test "\$APPROVAL" = 'REVIEWED_AND_APPROVED'/);
});

test('النشر يحزم بناء الموقع المتحقق منه وينشر الحزمة نفسها فقط', () => {
  const s = read('deploy.yml');
  assert.match(s, /node scripts\/check-built-site\.mjs _site/);
  assert.match(s, /scripts\/build-ai-artifacts\.mjs --out=_site/);
  assert.match(s, /_site\/\.well-known\/deploy-info\.json/);
  assert.match(s, /scripts\/package-pages-artifact\.sh _site/);
  assert.match(s, /actions\/upload-artifact@v4/);
  assert.match(s, /actions\/deploy-pages@v4/);
  assert.match(s, /needs: build/);
  assert.doesNotMatch(s, /^\s{2}verify:/m, 'لا نفترض وظيفة تحقق غير موجودة في التصميم الحالي');
  assert.match(s, /group: pages-production[\s\S]*?cancel-in-progress: false/);
});

test('قفل npm مستخدم في بناء المرشح فقط، ولا تُنفّذ أوامر npm في النشر الإنتاجي', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'package-lock.json')));
  const deploy = read('deploy.yml').split('\n').filter((line) => !line.trimStart().startsWith('#')).join('\n');
  assert.doesNotMatch(deploy, /npm (ci|install)/);
  const candidate = read('candidate-site-build.yml');
  assert.match(candidate, /npm ci --ignore-scripts/);
});
