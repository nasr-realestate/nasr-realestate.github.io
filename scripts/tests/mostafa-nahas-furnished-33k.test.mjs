// Regression coverage for the furnished Mustafa al-Nahhas rental.
// The owner's request withholds the apartment's area and the building number;
// those details must not be copied into this public repository or its outputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { app } from '../../server.js';
import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';
import { parseFrames, frameText } from '../audio/id3.mjs';

const ROOT = new URL('../../', import.meta.url);
const SLUG = 'apartment-rent-furnished-mostafa-nahas-33k';
const SOURCE = `_properties/2026-11-23-${SLUG}.md`;
const IMAGE = 'mostafa-nahas-furnished-33k';
const read = (rel) => fs.readFileSync(new URL(rel, ROOT), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const { data, content } = parseFrontMatter(read(SOURCE));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

test('البيانات المعلنة دقيقة وتستثني المساحة ورقم العمارة', () => {
  assert.equal(data.slug, SLUG);
  assert.equal(data.location, 'شارع مصطفى النحاس - أمام مستشفى النور للعيون - مدينة نصر');
  assert.equal(data.category, 'apartments-rent');
  assert.equal(data.priceNumeric, 33_000);
  assert.match(data.price, /33,000.*شهري/);
  assert.equal(data.roomsNumeric, 3);
  assert.equal(data.bathsNumeric, 3);
  assert.equal(data.furnished, true);
  assert.equal(data.floor, 'الدور السابع (2 أسانسير)');
  assert.equal(data.finish, 'أرضيات بورسلين');
  assert.equal(data.status, 'scheduled');
  assert.equal(data.available_from, '2027-01-01');
  assert.equal(data.hide_price_negotiation_faq, true, 'لا يوحي العرض بتفاوض غير مؤكد');
  assert.equal(data.hide_commission_faq, true, 'لا يضيف العرض رسومًا أو عمولة غير مذكورة');
  assert.match(data.title, /يناير 2027/); // يظهر موعد الإتاحة حتى في بطاقات المعرض
  assert.match(data.description, /1 يناير 2027.*بعقد سنة/);
  assert.match(data.description, /غير شامل الاستهلاك الشخصي/);
  for (const field of ['area', 'areaNumeric', 'lat', 'lng', 'map_precision']) {
    assert.equal(data[field], undefined, `${field}: لا تُنشر بيانات محجوبة أو دقة عنوان غير مؤكدة`);
  }
  for (const fact of ['بحري وغير مجروحة', '3 حمامات', 'مكيفة بالكامل', 'أرضيات بورسلين', '2 أسانسير وجراج', 'نهاية ديسمبر 2026', '1 يناير 2027', 'يمكن الاتفاق من الآن', 'الأفضلية لأسرة']) {
    assert.ok(content.includes(fact), `معلومة العرض ناقصة: ${fact}`);
  }
  assert.doesNotMatch(read(SOURCE), /(?:مساحة|المساحة|متر مربع|رقم العمارة|01[0125]\d{8})/);
  assert.doesNotMatch(read(SOURCE), /تشطيب مناسب|سوبر لوكس|جراج خاص|قابل للتفاوض/);
  const normalized = normalizeProperty(data, SLUG);
  assert.equal(normalized.areaNumeric, null);
  assert.equal(normalized.transaction, 'rent');
  assert.equal(normalized.furnished, 'furnished');
  assert.equal(normalized.availability_status, 'needs_confirmation');
});

test('الفهارس العامة وواجهة الوحدة لا تستنتج مساحة محجوبة', () => {
  const facets = json('_data/listing_facets.json');
  const facet = facets.listings[SLUG];
  assert.ok(facet && facet.in_area);
  assert.equal(facet.area, null);
  assert.equal(facet.price, 33_000);
  assert.equal(facet.rooms, 3);
  assert.equal(facet.baths, 3);
  assert.ok(facet.segments.includes('apartments-for-rent'));
  assert.ok(facet.segments.includes('mostafa-el-nahas'));
  assert.ok(facets.catalog.order.includes(SLUG));
  assert.equal(facet.card_image, `/assets/img/properties/cards/${IMAGE}.webp`);

  const feed = json('ai-feed.json');
  const property = feed.properties.find((p) => p.slug === SLUG);
  assert.ok(property);
  assert.equal(property.area, '');
  assert.equal(property.areaNumeric, null);
  assert.equal(property.roomsNumeric, 3);
  assert.equal(property.bathsNumeric, 3);
  assert.equal(property.priceNumeric, 33_000);
  assert.match(property.description, /1 يناير 2027/);
  assert.equal(property.source_sha256, sha256(fs.readFileSync(new URL(SOURCE, ROOT))));

  const detail = json(`api/properties/${SLUG}.json`).property;
  assert.equal(detail.areaNumeric, null);
  assert.equal(detail.area, '');
  assert.equal(detail.status, 'scheduled');
  assert.equal(detail.finish, 'أرضيات بورسلين');
  assert.match(detail.description, /1 يناير 2027/);
  const row = json('shortlist.json').properties.find((p) => p.id === SLUG);
  assert.ok(row);
  assert.equal(row.a, undefined);
  assert.equal(row.p, 33_000);
  assert.equal(row.r, 3);
  assert.equal(row.b, 3);
  assert.equal(row.f, 1);
  const search = json('search-data.json').properties.find((p) => p.id === SLUG);
  assert.ok(search);
  assert.equal(search.a, null);
  assert.match(search.t, /يناير 2027/);
  assert.doesNotMatch(read(`api/properties/${SLUG}.md`), /المساحة|متر مربع/);
});

test('صورة الغرفة المختارة وحدها أصل العرض وصورها التقنية موجودة', () => {
  assert.equal(data.image_file, `${IMAGE}.webp`);
  assert.equal(data.image, `/assets/img/properties/og/${IMAGE}.jpg`);
  for (const key of ['image_2', 'image_3', 'image_4', 'image_5']) assert.equal(data[key], undefined);
  const main = fs.readFileSync(new URL(`assets/img/properties/${IMAGE}.webp`, ROOT));
  assert.equal(sha256(main), 'eb07ca0f637107cf297be3c2dc98f2904691a6d858f50f7e66fc74c1c154a1af');
  for (const rel of [
    `assets/img/properties/${IMAGE}-800w.webp`,
    `assets/img/properties/cards/${IMAGE}.webp`,
    `assets/img/properties/og/${IMAGE}.jpg`,
  ]) assert.ok(fs.statSync(new URL(rel, ROOT)).size > 1000, rel);
  assert.ok(fs.statSync(new URL(`assets/img/properties/og/${IMAGE}.jpg`, ROOT)).size <= 80 * 1024);
  assert.match(read('_data/image_dims.yml'), /"mostafa-nahas-furnished-33k":\s*\{w:\s*1024,\s*h:\s*768\}/);
});

test('الصوت المختار مقيد بنتيجة المراجعة الفعلية دون ادعاء التطابق التلقائي', () => {
  const spec = json('_data/voice_identity.json');
  const entry = json('_data/audio_voice_log.json').entries.find((e) => e.slug === SLUG);
  assert.ok(entry);
  assert.equal(entry.origin, 'produced-under-spec');
  assert.equal(entry.approval, 'owner-in-session');
  assert.match(entry.approvalReason, /اختار صاحب المكتب الصوت من معاينة الجلسة/);
  assert.equal(entry.classification, 'possible-deviation-review');
  assert.equal(entry.ownerOverride, false);
  assert.ok(entry.speakerCosineToReference >= spec.identityBand.thresholds.borderlineNeedsOwnerApproval);
  assert.ok(entry.speakerCosineToReference < spec.identityBand.thresholds.identicalVoice);
  assert.equal(entry.durationLabel, data.audio_duration);
  assert.equal(data.audio_duration, '28 ثانية');
  assert.equal(entry.script, data.audio_script);
  assert.doesNotMatch(entry.script, /\d|مساحة|متر مربع/);
  const audio = fs.readFileSync(new URL(entry.audioFile, ROOT));
  assert.equal(audio.length, entry.bytes);
  assert.equal(sha256(audio), entry.sha256);
  const title = frameText(parseFrames(audio), 'TIT2');
  assert.match(title, /مصطفى النحاس/);
  assert.doesNotMatch(title, /معاينة|مساحة|متر مربع/);
});

test('معاينة الصفحة: Schema ورسالة واتساب بلا مساحة مع صورة وصوت وتاريخ الإتاحة', async () => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const response = await fetch(`${base}/properties/${SLUG}/`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /1 يناير 2027/);
    assert.match(html, /غير شامل الاستهلاك الشخصي/);
    assert.match(html, /الأفضلية لأسرة/);
    assert.doesNotMatch(html, /<summary>هل السعر قابل للتفاوض؟<\/summary>/, 'لا سؤال عام يوحي بتفاوض لم يؤكده المالك');
    assert.doesNotMatch(html, /<summary>ما هي عمولة سمسار طلبك؟<\/summary>/, 'لا سؤال عمولة عام ضمن هذا العرض');
    assert.doesNotMatch(html, /عمولة الإيجار تُتفق/, 'لا تُضاف شروط عمولة للإعلان');
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const listing = schemas.find((s) => s['@type'] === 'RealEstateListing');
    assert.ok(listing);
    assert.equal(listing.floorSize, undefined);
    assert.equal(listing.numberOfRooms, 3);
    assert.equal(listing.numberOfBathroomsTotal, 3);
    assert.equal(listing.offers.price, '33000');
    assert.equal(listing.offers.businessFunction, 'https://schema.org/ForRent');
    assert.match(listing.description, /1 يناير 2027/);
    assert.equal(listing.address.streetAddress, data.location);
    assert.doesNotMatch(JSON.stringify(listing), /المساحة|متر مربع/);

    const primary = html.match(/<a[^>]+id="ppWaBtn"[^>]*>/)?.[0];
    assert.ok(primary);
    const href = primary.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    const message = new URL(href).searchParams.get('text');
    assert.match(message, /3 غرف/);
    assert.doesNotMatch(message, /المساحة|متر مربع|رقم العمارة/);
    const gallery = html.match(/<img[^>]+id="ppMainImage"[^>]*>/)?.[0];
    assert.ok(gallery?.includes(`/${IMAGE}.webp`));
    assert.match(gallery, /width="1024" height="768"/);
    assert.match(html, new RegExp(`/og/${IMAGE}\\.jpg`));
    assert.ok(html.includes(data.audio_file));
    const audio = await fetch(base + data.audio_file, { headers: { range: 'bytes=0-0' } });
    assert.equal(audio.status, 206);
    assert.match(audio.headers.get('content-type'), /^audio\/mpeg/);
    assert.doesNotMatch(read('_layouts/landing.html'), /العروض المتاحة الآن/);

    // The new commission opt-out is per-listing; other pages keep existing FAQs.
    const control = await fetch(`${base}/properties/apartment-rent-tawfik-buildings-25k/`);
    assert.equal(control.status, 200);
    const controlHtml = await control.text();
    assert.match(controlHtml, /<summary>هل السعر قابل للتفاوض؟<\/summary>/);
    assert.match(controlHtml, /<summary>ما هي عمولة سمسار طلبك؟<\/summary>/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
