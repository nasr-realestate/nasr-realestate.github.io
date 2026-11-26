// Post-deploy smoke test, run manually by the non-deployment audio verification workflow.
// Unlike the build-only gate, this fetches the public GitHub Pages origin itself.
// Default: all checks. Pass --properties-only or --requests-only to isolate
// their results without removing either class of checks from the workflow.
//
// ⚠️ 2026-11-23 — طلب الجراج انتهى أيضًا في 2026-10-18؛ يُشتق الآن وضع
//    الطلبات المرجعية من `_requests` بدل افتراض استمرارها، ولا يُعد خطأ الشبكة 404.
//
// ⚠️ 2026-10-16 — الطلب `shop-rent-request-beauty-center-nasr-city` انتهى أجله
//    (date: 2026-10-09) فحذفه الالتزام المجدول d0ff0fd («قاعدة السبعة أيام»)، وبذلك
//    اختفت صفحته من الموقع المنشور. كان هذا الملف يقرأ ملف الطلب في أول سطر فيسقط
//    بـ ENOENT عند أي تشغيل يدوي بعد الحذف. صار الآن يميّز حالتين ولا يفترض واحدة:
//      • حيّ: صفحة الطلب موجودة ⇒ كل التحققات كما كانت بالضبط (مشغّل + نص + 17 ثانية).
//      • منتهٍ: ملف الطلب محذوف ⇒ يتأكد أن الصفحة **لم تعد تُنشر**، ويبقي فحص الأصل
//        الصوتي المنشور (200 + audio/mpeg أو audio/mp3 + SHA-256 + Range) لأنه ما زال رابطًا عامًا.
//    لا يُخفَّف أي تحقق قائم في الحالتين.
//
// ⚠️ 2026-10-18 — إصلاح عطل قائم: هذا الفحص كان يحمل بصمة SHA-256 وتسمية مدة
//    مكتوبتين يدويًا لإعلان `apartment-sale-hassan-hassanein-heikal-200m`. بعد
//    إعادة توليد ذلك الملف (تقرير _diag/audio-fix-hassan-hassanein-heikal-2026-10-17.md)
//    صارت القيمتان قديمتين (7d738755… و«28 ثانية» بدل 1b2289c9… و«29 ثانية»)،
//    فكان أي تشغيل يدوي بعد النشر يفشل حتمًا. صار الفحص الآن يقرأ البصمة من
//    `_data/audio_voice_log.json` وتسمية المدة من front matter العقار نفسه —
//    مصدر واحد للحقيقة فلا يتقادم مرة أخرى. وأُضيف إليه أول إعلان مُنتَج عبر
//    مسار الإنتاج الموحّد.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grab } from './audio-check-utils.mjs';

const origin = 'https://nasr-realestate.github.io';
const slug = 'shop-rent-request-beauty-center-nasr-city';
const sourcePath = '_requests/2026-10-09-shop-rent-request-beauty-center-nasr-city.md';
const audioUrl = `/assets/audio/requests/${slug}.mp3`;
const expectedHash = '7d2de3cbe4b1496bafba873266907913be1af3dd45660a82b14a110d5cf4fa5b';
const fashionRequestSource = '_requests/2026-11-23-shop-rent-womens-fashion-abbas-elakkad-60-80m.md';
const fashionRequestSlug = 'request-shop-rent-womens-fashion-abbas-elakkad-60-80m-2026-11-23';
// Both were once live but expire with the seven-day cleanup. Derive their
// expected live/retired status from the collection, as the build gate does.
const comparisonRequests = [
  'garage-rent-request-40-buses-ismail-qabbani',
  'apartment-rent-request-art-studio-large-reception-nasr-city',
];

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** سجل الإنتاج — مصدر البصمات والأحجام (انظر scripts/audio/verify-voice-identity.mjs) */
const PRODUCTION_LOG = JSON.parse(await readFile('_data/audio_voice_log.json', 'utf8'));

/** الإعلانات التي يُتحقق منها على الإنتاج بعد كل نشر. */
/** المرجع الصوتي الذي اختاره المالك — يُقرأ من المواصفة المركزية ولا يُكتب يدويًا. */
const SPEC_REFERENCE_SLUG = JSON.parse(await readFile('_data/voice_identity.json', 'utf8')).reference.slug;

const PRODUCTION_AUDIO_SLUGS = [
  'ibrahim-nawar-180m-furnished',               // شقة إبراهيم نوار: الصوت والفيديو الجديدان
  'apartment-rent-furnished-mostafa-nahas-33k', // الإعلان المؤجل إلى يناير 2027
  'apartment-sale-hassan-hassanein-heikal-200m', // أُعيد توليده 2026-10-17
  'golden-square-garden-156m',                   // أول إعلان عبر مسار الإنتاج الموحّد 2026-10-18
];

/** ملف الطلب نفسه موجود في المستودع؟ (غيابه = انتهى الأجل، لا خطأ في الفحص) */
const source = await readFile(sourcePath, 'utf8').catch((error) => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
const script = source ? grab(source.split(/^---\s*$/m)[1], 'audio_script') : null;

async function get(pagePath, options, fetchImpl = fetch) {
  const response = await fetchImpl(origin + pagePath, { redirect: 'error', ...options });
  assert.ok(response.ok, `${pagePath}: HTTP ${response.status}`);
  return response;
}

/** The absence of a page must be an actual 404/410, not a network error. */
export async function isGone(pagePath, fetchImpl = fetch) {
  const response = await fetchImpl(origin + pagePath, { redirect: 'follow' });
  return response.status === 404 || response.status === 410;
}

/** Current request slugs are derived from the collection rather than a stale list. */
export async function requestSlugs(directory = '_requests') {
  const names = (await readdir(directory)).filter((name) => name.endsWith('.md'));
  const slugs = new Set();
  for (const name of names) {
    const front = (await readFile(path.join(directory, name), 'utf8')).split(/^---\s*$/m)[1];
    assert.ok(front, `${name}: front matter missing`);
    const requestSlug = grab(front, 'slug');
    assert.ok(!slugs.has(requestSlug), `${requestSlug}: duplicate slug`);
    slugs.add(requestSlug);
  }
  return slugs;
}

/** An active comparison request remains player-free; an expired one is gone. */
export async function checkComparisonRequest(requestSlug, active, fetchImpl = fetch) {
  const pagePath = `/requests/${requestSlug}/`;
  if (active) {
    const page = await get(pagePath, undefined, fetchImpl);
    assert.equal(page.status, 200, `${pagePath}: expected a live request`);
    assert.ok(!(await page.text()).includes('id="rqAudioBox"'), `${requestSlug}: unexpected player`);
  } else {
    assert.ok(await isGone(pagePath, fetchImpl), `${requestSlug}: expired request must not stay published`);
  }
}

async function checkPages() {
  const path = `/requests/${slug}/`;
  if (script) {
    const response = await get(path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes(`<audio id="rqAudio" preload="none" src="${audioUrl}"></audio>`), `${path}: no player`);
    assert.ok(html.includes(script), `${path}: script not rendered`);
    assert.ok(html.includes('17 ثانية'), `${path}: duration missing`);
  } else {
    assert.ok(await isGone(path), `${path}: an expired request must not stay published`);
  }
  const active = await requestSlugs();
  for (const other of comparisonRequests) {
    await checkComparisonRequest(other, active.has(other));
  }
  console.log(
    script
      ? 'Production: request player + script + 17s; comparison requests match their current source status.'
      : `Production: ${path} not published (expired request); comparison requests match their current source status.`,
  );
}

async function checkAudio() {
  const response = await get(audioUrl);
  assert.equal(response.status, 200);
  const contentType = response.headers.get('content-type') ?? '';
  assert.match(contentType, /^audio\/(?:mpeg|mp3)(?:\s*;|$)/i, `MP3 MIME: ${contentType || '<none>'}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(sha(bytes), expectedHash, 'production MP3 hash differs from committed asset');
  const range = await get(audioUrl, { headers: { Range: 'bytes=0-1023' } });
  assert.equal(range.status, 206, 'production Range request');
  assert.equal(range.headers.get('content-range'), `bytes 0-1023/${bytes.length}`);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(0, 1024));
  console.log(`Production: ${audioUrl} HTTP 200 ${contentType}, Range 206, SHA-256 ${expectedHash}.`);
}

/**
 * Verify that the approved correction is live, while the previously published
 * MP3 remains byte-for-byte available at its original URL. After the seven-day
 * request cleanup, only the page disappears; neither version is overwritten.
 */
export async function checkFashionRequestAudio(fetchImpl = fetch) {
  const revision = PRODUCTION_LOG.entries.find((e) => e.propertySource === fashionRequestSource && e.supersedesAudioFile);
  assert.ok(revision, `${fashionRequestSlug}: corrected audio is not registered`);
  const original = PRODUCTION_LOG.entries.find((e) => e.audioFile === revision.supersedesAudioFile);
  assert.ok(original && original.sha256 === revision.supersedesSha256, `${fashionRequestSlug}: original fingerprint changed`);
  const pagePath = `/requests/${fashionRequestSlug}/`;
  const activeSource = await readFile(fashionRequestSource, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (activeSource) {
    const front = activeSource.split(/^---\s*$/m)[1];
    assert.ok(front, `${fashionRequestSlug}: missing front matter`);
    const revisionUrl = `/${revision.audioFile}`;
    assert.equal(grab(front, 'audio_file'), revisionUrl);
    assert.equal(grab(front, 'audio_script'), revision.script);
    assert.equal(grab(front, 'audio_duration'), revision.durationLabel);
    const page = await get(pagePath, undefined, fetchImpl);
    const html = await page.text();
    assert.ok(html.includes(`<audio id="rqAudio" preload="none" src="${revisionUrl}"></audio>`), `${pagePath}: approved correction not in player`);
    assert.ok(html.includes(revision.script) && html.includes(revision.durationLabel), `${pagePath}: corrected script/duration missing`);
  } else {
    assert.ok(await isGone(pagePath, fetchImpl), `${pagePath}: expired request remains online`);
  }

  for (const entry of [original, revision]) {
    const url = `/${entry.audioFile}`;
    const response = await get(url, undefined, fetchImpl);
    const contentType = response.headers.get('content-type') ?? '';
    assert.match(contentType, /^audio\/(?:mpeg|mp3)(?:\s*;|$)/i, `${url}: MIME=${contentType || '<none>'}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(sha(bytes), entry.sha256, `${url}: production checksum differs from the registered version`);
    assert.equal(bytes.length, entry.bytes, `${url}: production byte length differs from the registered version`);
    const range = await get(url, { headers: { Range: 'bytes=0-1023' } }, fetchImpl);
    assert.equal(range.status, 206, `${url}: range status`);
    assert.equal(range.headers.get('content-range'), `bytes 0-1023/${bytes.length}`, `${url}: content-range`);
    assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(0, 1024), `${url}: range bytes`);
    console.log(`Production: ${url} HTTP 200 ${contentType}, Range 206, SHA-256 ${entry.sha256}.`);
  }
}

/**
 * فحص إعلان عقاري منشور على الإنتاج: الصفحة + المشغّل + النص + المدة + الأصل الصوتي.
 * البصمة والحجم يُقرآن من سجل الإنتاج، وتسمية المدة من front matter العقار نفسه —
 * لا قيم مكتوبة يدويًا تتقادم.
 */
export async function checkPropertyAudio(slug, fetchImpl = fetch) {
  const entry = PRODUCTION_LOG.entries.find((e) => e.slug === slug);
  assert.ok(entry, `${slug}: لا سطر له في _data/audio_voice_log.json`);
  assert.ok(entry.propertySource, `${slug}: السطر لا يحدد ملف العقار`);
  const source = await readFile(entry.propertySource, 'utf8');
  const front = source.split(/^---\s*$/m)[1];
  const script = grab(front, 'audio_script');
  const label = grab(front, 'audio_duration');
  assert.ok(script && script.length > 80, `${slug}: audio_script ناقص`);
  assert.match(label, /^\d+ ثانية$/, `${slug}: تسمية مدة غير صالحة`);

  const pagePath = `/properties/${slug}/`;
  const audioPath = `/assets/audio/properties/${slug}.mp3`;
  assert.equal(grab(front, 'audio_file'), audioPath, `${slug}: audio_file يجب أن يعكس الـslug`);

  const page = await get(pagePath, undefined, fetchImpl);
  const html = await page.text();
  assert.ok(html.includes(`<audio id="ppAudio" preload="none" src="${audioPath}"></audio>`), `${pagePath}: المشغّل مفقود`);
  assert.ok(html.includes(script), `${pagePath}: نص الإعلان غير ظاهر`);
  assert.ok(html.includes(label), `${pagePath}: تسمية المدة ${label} غير ظاهرة`);
  if (/^hide_price_negotiation_faq:\s*true\s*$/m.test(front)) {
    assert.ok(!html.includes('<summary>هل السعر قابل للتفاوض؟</summary>'), `${pagePath}: ظهر سؤال تفاوض مستبعد`);
  }
  if (/^hide_commission_faq:\s*true\s*$/m.test(front)) {
    assert.ok(!html.includes('<summary>ما هي عمولة سمسار طلبك؟</summary>'), `${pagePath}: ظهر سؤال عمولة مستبعد`);
  }
  if (slug === 'apartment-rent-furnished-mostafa-nahas-33k') {
    assert.ok(html.includes('1 يناير 2027') && html.includes('نهاية ديسمبر 2026'), `${pagePath}: موعد الإتاحة غير ظاهر`);
    const imagePath = `/assets/img/properties/${grab(front, 'image_file')}`;
    assert.ok(html.includes(imagePath), `${pagePath}: الصورة المختارة غير مرتبطة بالصفحة`);
    const image = await get(imagePath, undefined, fetchImpl);
    assert.match(image.headers.get('content-type') ?? '', /^image\/webp/, `${imagePath}: MIME`);
    const imageBytes = Buffer.from(await image.arrayBuffer());
    assert.equal(sha(imageBytes), sha(await readFile(`.${imagePath}`)), `${imagePath}: الصورة المنشورة لا تطابق الأصل`);
    console.log(`Production: ${imagePath} HTTP 200 image/webp and SHA-256 match.`);
  }

  const response = await get(audioPath, undefined, fetchImpl);
  const contentType = response.headers.get('content-type') ?? '';
  // Match verify-deployment.mjs: both are common MP3 media types. SHA, ID3,
  // content length and byte-range checks below still validate the actual file.
  assert.match(contentType, /^audio\/(?:mpeg|mp3)(?:\s*;|$)/i, `${audioPath}: MIME=${contentType || '<none>'}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(sha(bytes), entry.sha256, `${audioPath}: بصمة الإنتاج ≠ الأصل الملتزم في المستودع`);
  assert.equal(bytes.length, entry.bytes, `${audioPath}: حجم الإنتاج ≠ الحجم الملتزم`);
  assert.equal(bytes.subarray(0, 3).toString(), 'ID3', `${audioPath}: ليس MP3 موسومًا`);
  assert.equal(bytes[3], 3, `${audioPath}: يجب أن يكون ID3v2.3`);

  const range = await get(audioPath, { headers: { Range: 'bytes=0-1023' } }, fetchImpl);
  assert.equal(range.status, 206, `${audioPath}: طلب Range`);
  assert.equal(range.headers.get('content-range'), `bytes 0-1023/${bytes.length}`, `${audioPath}: content-range`);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(0, 1024), `${audioPath}: محتوى Range`);
  console.log(`Production: ${pagePath} + ${audioPath} HTTP 200, ${contentType}, Range 206, SHA-256 ${entry.sha256.slice(0, 16)}… (${label}).`);
  // Expose the successful individual property in check-run annotations too;
  // runner logs may not be downloadable from the review environment.
  if (process.env.GITHUB_ACTIONS === 'true') console.log(`::notice title=Live property audio verified::${slug} (${contentType})`);
}

/** تأكيد ملف الفيديو الحي بالصورة والصوت وبصمة المصدر وروابط عرضه، عبر GET فقط. */
export async function checkPropertyVideo(videoSlug, fetchImpl = fetch) {
  assert.match(videoSlug, /^[a-z0-9-]+$/, 'video slug غير صالح');
  const videoPath = `/assets/video/preview/${videoSlug}.mp4`;
  const original = await readFile(`.${videoPath}`);
  const fingerprint = sha(original);
  const cacheBusted = `${videoPath}?v=${fingerprint.slice(0, 8)}`;

  for (const pagePath of ['/luxury-gallery.html', '/video-preview.html']) {
    const page = await get(pagePath, undefined, fetchImpl);
    assert.ok((await page.text()).includes(cacheBusted), `${pagePath}: الفيديو أو بصمة الكاش غير ظاهرين`);
  }

  const response = await get(videoPath, undefined, fetchImpl);
  const contentType = response.headers.get('content-type') ?? '';
  assert.match(contentType, /^video\/mp4(?:\s*;|$)/i, `${videoPath}: MIME=${contentType || '<none>'}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(sha(bytes), fingerprint, `${videoPath}: بصمة الفيديو المنشور لا تطابق الملف الأصلي`);
  assert.ok(bytes.includes(Buffer.from('avc1')), `${videoPath}: مسار الصورة غير موجود`);
  assert.ok(bytes.includes(Buffer.from('mp4a')), `${videoPath}: مسار الصوت غير موجود`);

  const range = await get(videoPath, { headers: { Range: 'bytes=0-1023' } }, fetchImpl);
  assert.equal(range.status, 206, `${videoPath}: طلب Range`);
  assert.equal(range.headers.get('content-range'), `bytes 0-1023/${bytes.length}`, `${videoPath}: content-range`);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(0, 1024), `${videoPath}: محتوى Range`);
  console.log(`Production: ${videoPath} HTTP 200 ${contentType}, Range 206, SHA-256 ${fingerprint.slice(0, 16)}…`);
  if (process.env.GITHUB_ACTIONS === 'true') console.log(`::notice title=Live property video verified::${videoSlug} (${contentType})`);
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] ?? 'all';
  assert.ok(args.length <= 1 && ['all', '--properties-only', '--requests-only'].includes(mode), `Unknown smoke-test mode: ${args.join(' ')}`);
  if (mode !== '--properties-only') {
    await checkPages();
    await checkAudio();
    await checkFashionRequestAudio();
  }
  if (mode !== '--requests-only') {
    for (const productionSlug of PRODUCTION_AUDIO_SLUGS) await checkPropertyAudio(productionSlug);
    await checkPropertyVideo('ibrahim-nawar-180m-furnished');
    // المرجع الذي اختاره المالك: يُتحقق من صفحته وأصله الصوتي كاملًا لا من وجود المشغّل فقط.
    await checkPropertyAudio(SPEC_REFERENCE_SLUG);
    const property = await get(`/properties/${SPEC_REFERENCE_SLUG}/`);
    assert.ok((await property.text()).includes('id="ppAudioBox"'), 'old property player missing in production');
    console.log('Production: existing property player still present.');
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    await main();
  } catch (error) {
    if (process.env.GITHUB_ACTIONS === 'true') {
      const message = String(error?.message ?? error).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
      console.error(`::error title=Live audio check failed::${message}`);
    }
    console.error(error);
    process.exitCode = 1;
  }
}
