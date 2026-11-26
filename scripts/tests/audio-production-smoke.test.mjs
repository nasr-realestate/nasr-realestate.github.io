// The manual production smoke test must follow current request lifecycles and
// must really inspect the selected listing's live page, photo and MP3 bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { grab } from '../../_diag/audio-check-utils.mjs';
import { checkComparisonRequest, checkFashionRequestAudio, checkPropertyAudio, checkPropertyVideo, isGone, requestSlugs } from '../../_diag/check-audio-production.mjs';

const SLUG = 'apartment-rent-furnished-mostafa-nahas-33k';
const source = await readFile(`_properties/2026-11-23-${SLUG}.md`, 'utf8');
const front = source.split(/^---\s*$/m)[1];
const audioPath = grab(front, 'audio_file');
const imagePath = `/assets/img/properties/${grab(front, 'image_file')}`;
const audio = await readFile(`.${audioPath}`);
const image = await readFile(`.${imagePath}`);
const html = `<html><audio id="ppAudio" preload="none" src="${audioPath}"></audio>
${grab(front, 'audio_script')} ${grab(front, 'audio_duration')}
${imagePath} نهاية ديسمبر 2026 1 يناير 2027</html>`;

function listingFetch({ page = html, audioBytes = audio, imageBytes = image, rangeBytes = audio.subarray(0, 1024), audioMime = 'audio/mpeg' } = {}) {
  return async (url, options = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === `/properties/${SLUG}/`) return new Response(page, { status: 200 });
    if (pathname === imagePath) return new Response(imageBytes, { status: 200, headers: { 'content-type': 'image/webp' } });
    if (pathname === audioPath && options.headers?.Range) {
      return new Response(rangeBytes, { status: 206, headers: { 'content-range': `bytes 0-1023/${audioBytes.length}` } });
    }
    if (pathname === audioPath) return new Response(audioBytes, { status: 200, headers: { 'content-type': audioMime } });
    throw new Error(`unexpected URL: ${url}`);
  };
}

test('live property smoke accepts only a consistent page, image, and ranged MP3', async () => {
  await checkPropertyAudio(SLUG, listingFetch());
  await checkPropertyAudio(SLUG, listingFetch({ audioMime: 'audio/mp3' }));
  await assert.rejects(checkPropertyAudio(SLUG, listingFetch({ audioMime: 'text/html' })), /MIME=text\/html/);
  await assert.rejects(checkPropertyAudio(SLUG, listingFetch({ page: html.replace(imagePath, '') })), /الصورة المختارة/);
  await assert.rejects(checkPropertyAudio(SLUG, listingFetch({ page: html + '<summary>هل السعر قابل للتفاوض؟</summary>' })), /تفاوض/);
  await assert.rejects(checkPropertyAudio(SLUG, listingFetch({ page: html + '<summary>ما هي عمولة سمسار طلبك؟</summary>' })), /عمولة/);
  await assert.rejects(checkPropertyAudio(SLUG, listingFetch({ imageBytes: Buffer.from('wrong image') })), /الصورة المنشورة/);
  await assert.rejects(checkPropertyAudio(SLUG, listingFetch({ audioBytes: Buffer.from('wrong audio') })), /بصمة الإنتاج/);
  await assert.rejects(checkPropertyAudio(SLUG, listingFetch({ rangeBytes: Buffer.alloc(1024) })), /محتوى Range/);
});

test('live fashion request uses only the approved revision and preserves both MP3 URLs', async () => {
  const log = JSON.parse(await readFile('_data/audio_voice_log.json', 'utf8'));
  const revision = log.entries.find((e) => e.slug === 'request-shop-rent-womens-fashion-abbas-elakkad-60-80m-2026-11-23-v2');
  const original = log.entries.find((e) => e.audioFile === revision.supersedesAudioFile);
  const revisedUrl = `/${revision.audioFile}`;
  const originalUrl = `/${original.audioFile}`;
  const source = await readFile(revision.propertySource, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  const requestUrl = `/requests/${revision.publishedRequest.slug}/`;
  const html = `<audio id="rqAudio" preload="none" src="${revisedUrl}"></audio>${revision.script} ${revision.durationLabel}`;
  const originalBytes = await readFile(`.${originalUrl}`);
  const revisedBytes = await readFile(`.${revisedUrl}`);

  const liveFetch = ({ page = html, pageStatus = source ? 200 : 404, old = originalBytes,
    corrected = revisedBytes, mime = 'audio/mpeg', range = revisedBytes.subarray(0, 1024) } = {}) => async (url, opts = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === requestUrl) return new Response(pageStatus === 200 ? page : null, { status: pageStatus });
    if (pathname === originalUrl || pathname === revisedUrl) {
      const bytes = pathname === originalUrl ? old : corrected;
      if (opts.headers?.Range) {
        const body = pathname === originalUrl ? bytes.subarray(0, 1024) : range;
        return new Response(body, { status: 206, headers: { 'content-range': `bytes 0-1023/${bytes.length}` } });
      }
      return new Response(bytes, { status: 200, headers: { 'content-type': pathname === originalUrl ? 'audio/mpeg' : mime } });
    }
    throw new Error(`unexpected URL: ${url}`);
  };

  await checkFashionRequestAudio(liveFetch());
  await assert.rejects(checkFashionRequestAudio(liveFetch({ corrected: Buffer.from('wrong revision') })), /production checksum/);
  await assert.rejects(checkFashionRequestAudio(liveFetch({ old: Buffer.from('wrong original') })), /production checksum/);
  await assert.rejects(checkFashionRequestAudio(liveFetch({ mime: 'text/html' })), /MIME=text\/html/);
  await assert.rejects(checkFashionRequestAudio(liveFetch({ range: Buffer.alloc(1024) })), /range bytes/);
  if (source) {
    await assert.rejects(checkFashionRequestAudio(liveFetch({ page: html.replace(revisedUrl, originalUrl) })), /approved correction not in player/);
  } else {
    await assert.rejects(checkFashionRequestAudio(liveFetch({ pageStatus: 200 })), /expired request remains online/);
  }
});

test('property video smoke checks both listing links, full MP4 checksum, audio and video tracks, and Range', async () => {
  const videoSlug = 'ibrahim-nawar-180m-furnished';
  const videoPath = `/assets/video/preview/${videoSlug}.mp4`;
  const bytes = await readFile(`.${videoPath}`);
  const fingerprint = createHash('sha256').update(bytes).digest('hex');
  const videoLink = `${videoPath}?v=${fingerprint.slice(0, 8)}`;
  const page = `<a href="${videoLink}">شاهد الفيديو</a>`;
  const videoFetch = ({ listing = page, preview = page, mime = 'video/mp4', body = bytes, range = bytes.subarray(0, 1024) } = {}) => async (url, options = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === '/luxury-gallery.html') return new Response(listing);
    if (pathname === '/video-preview.html') return new Response(preview);
    if (pathname === videoPath && options.headers?.Range) {
      return new Response(range, { status: 206, headers: { 'content-range': `bytes 0-1023/${body.length}` } });
    }
    if (pathname === videoPath) return new Response(body, { headers: { 'content-type': mime } });
    throw new Error(`unexpected URL: ${url}`);
  };
  await checkPropertyVideo(videoSlug, videoFetch());
  await assert.rejects(checkPropertyVideo(videoSlug, videoFetch({ listing: '' })), /الفيديو أو بصمة الكاش/);
  await assert.rejects(checkPropertyVideo(videoSlug, videoFetch({ preview: '' })), /الفيديو أو بصمة الكاش/);
  await assert.rejects(checkPropertyVideo(videoSlug, videoFetch({ mime: 'text/html' })), /MIME=text\/html/);
  await assert.rejects(checkPropertyVideo(videoSlug, videoFetch({ body: Buffer.from('wrong video') })), /بصمة الفيديو/);
  await assert.rejects(checkPropertyVideo(videoSlug, videoFetch({ range: Buffer.alloc(1024) })), /محتوى Range/);
});

test('only an actual 404 or 410 proves an expired request is gone', async () => {
  const response = (status) => async (_url, options) => {
    assert.equal(options.redirect, 'follow');
    return new Response(null, { status });
  };
  assert.equal(await isGone('/requests/missing/', response(404)), true);
  assert.equal(await isGone('/requests/missing/', response(410)), true);
  assert.equal(await isGone('/requests/missing/', response(200)), false);
  assert.equal(await isGone('/requests/missing/', response(302)), false);
  await assert.rejects(isGone('/requests/missing/', async () => { throw new Error('offline'); }), /offline/);
});

test('comparison request expectations track whether the source remains live', async () => {
  const page = (status, body = '') => async () => new Response(body, { status });
  await checkComparisonRequest('garage', false, page(404));
  await checkComparisonRequest('garage', true, page(200, '<p>request</p>'));
  await assert.rejects(checkComparisonRequest('garage', true, page(404)), /HTTP 404/);
  await assert.rejects(checkComparisonRequest('garage', false, page(200)), /expired request/);
  await assert.rejects(checkComparisonRequest('garage', true, page(200, '<div id="rqAudioBox">')), /unexpected player/);
  await assert.rejects(checkComparisonRequest('garage', false, async () => { throw new Error('network failed'); }), /network failed/);
});

test('request collection reader ignores non-markdown and rejects duplicate slugs', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'live-request-smoke-'));
  try {
    await writeFile(path.join(directory, '.gitkeep'), 'ignored');
    await writeFile(path.join(directory, 'one.md'), '---\nslug: "garage"\n---\nFirst request');
    assert.deepEqual(await requestSlugs(directory), new Set(['garage']));
    await writeFile(path.join(directory, 'two.md'), '---\nslug: "garage"\n---\nDuplicate request');
    await assert.rejects(requestSlugs(directory), /duplicate slug/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
