// The pinned Pages SEO plugin emits property="twitter:image/title"; the
// renderer must normalize them in-place, not append duplicate social tags.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const include = read('_includes/seo-twitter-name.html');

for (const layout of ['app', 'default']) {
  test(`${layout}: يُدرج SEO مرة واحدة من القالب المشترك`, () => {
    const source = read(`_layouts/${layout}.html`);
    assert.equal((source.match(/{%\s*include seo-twitter-name\.html\s*%}/g) || []).length, 1);
    assert.doesNotMatch(source, /{%\s*seo\s*%}/);
  });
}

for (const version of ['legacy', 'name']) {
  test(`seo-twitter-name: ${version} → صورة/عنوان Twitter واحدان مع بقاء OG`, async () => {
    const metaAttribute = version === 'legacy' ? 'property' : 'name';
    const liquid = new Liquid();
    liquid.registerTag('seo', {
      render: () => [
        '<meta property="og:image" content="https://site.test/card.jpg">',
        `<meta ${metaAttribute}="twitter:image" content="https://site.test/card.jpg">`,
        `<meta ${metaAttribute}="twitter:title" content="عنوان الصفحة">`,
        '<meta name="description" content="وصف الصفحة">',
      ].join('\n'),
    });
    const html = await liquid.parseAndRender(include, {});
    assert.equal((html.match(/<meta name="twitter:image"/g) || []).length, 1);
    assert.equal((html.match(/<meta name="twitter:title"/g) || []).length, 1);
    assert.doesNotMatch(html, /<meta property="twitter:(?:image|title)"/);
    assert.equal((html.match(/<meta property="og:image"/g) || []).length, 1);
    assert.equal((html.match(/<meta name="description"/g) || []).length, 1);
  });
}
