// Tests: شقة 220م للبيع بشارع قورش — متفرع من حسنين هيكل (2026-11-21)
//
// السياق: العرض أرسله العميل @karimkhattab_85 بصورة واحدة وبيانات مكتوبة،
// وطلب المالك نشره فورًا. لأن البيانات أقل من المعتاد، هذا الملف يثبّت
// **الحد الفاصل**: كل رقم منشور يجب أن يكون مما قاله العميل حرفيًا، وكل
// ما لم يُقل (التشطيب، الأسانسير، سنة البناء، سند الملكية) يجب أن يبقى
// غائبًا عن الـfront matter ولا يُستنتج من نص تسويقي.
//
// يغطي:
//   • البيانات الرقمية (220 · 3 · 2 · 6,000,000 · الدور 12)
//   • قابلية التفاوض المنشورة في السعر والبيانات المنظمة
//   • «يحتاج تأكيد» باقية — تاريخ النشر ليس تاريخ تحقق
//   • نسخ الصور الأربع بأبعادها الصحيحة (لا توليد اصطناعي لصور لم تُرسل)
//   • تسجيل الصوت في السجل بمعرّف فوق حد الهوية
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseFrontMatter } from '../lib/front-matter.mjs';
import { normalizeProperty } from '../lib/properties.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLUG = 'koresh-hassanein-heikal-220m';
const FILE = `_properties/2026-11-21-apartment-sale-${SLUG}.md`;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));

const { data, content } = parseFrontMatter(read(FILE));

test('koresh 220m: كل رقم منشور هو ما قاله العميل، ولا معلومة مُختلقة', () => {
  assert.equal(data.slug, SLUG);
  assert.equal(data.id, SLUG);
  assert.equal(data.category, 'apartments');
  assert.equal(data.layout, 'property_page');
  assert.equal(data.priceNumeric, 6_000_000);
  assert.equal(data.areaNumeric, 220);
  assert.equal(data.roomsNumeric, 3);
  assert.equal(data.bathsNumeric, 2);
  assert.match(String(data.floor), /الثاني عشر/);
  assert.match(String(data.floor), /فوقه دوران|فوقيها دورين|وفوقه/);
  assert.match(String(data.bathrooms), /2 حمام/);
  // «٣ رسيبشن كبير» وصف يحتمل معنيين — لا يُنشر تفسير «3 قطع»
  assert.doesNotMatch(String(data.rooms), /3 قطع/);
  assert.doesNotMatch(content, /ريسبشن كبير 3 قطع/);
  assert.match(String(data.price), /6,000,000/);
  assert.match(String(data.price), /قابل للتفاوض/);

  // ما لم يُقل لا يُكتب
  assert.equal(data.finish, undefined, 'التشطيب لم يُذكر — لا يُخترع');
  assert.equal(data.year_built, undefined, 'سنة البناء لم تُذكر');
  assert.equal(data.furnished, undefined, 'الفرش لم يُذكر');
  assert.equal(data.lat, undefined, 'لا إحداثيات مخترعة');
  assert.equal(data.lng, undefined);
});

test('koresh 220m: الصورة الواحدة المعلنة فقط — لا صور مُستعارة في المعرض', () => {
  assert.equal(data.image_file, `${SLUG}.webp`);
  assert.equal(data.image, `/assets/img/properties/og/${SLUG}.jpg`);
  for (const key of ['image_2', 'image_3', 'image_4', 'image_5']) {
    assert.equal(data[key], undefined, `${key}: لا تُضاف صورة لم يرسلها العميل`);
  }
  // 2026-11-21 (ملاحظة المالك): لا نُعلن على الصفحة أن "بقية الصور ستأتي" —
  // هذا وعد لمطلوبه. الصورة المعلنة هي صورة الوحدة المتاحة اليوم.
  assert.doesNotMatch(content, /بقية صور|فور وصولها/, 'لا وعد بصور قادمة على صفحة عامة');
  assert.match(content, /صورة الوحدة المتاحة اليوم/);
});

test('koresh 220m: الأسانسير يُعالَج كافتراض هندسي معلن — لا كبيانات ناقصة ولا كادعاء', () => {
  // ملاحظة المالك 2026-11-21: «شقة الدور 12 بلا أسانسير» لا تُطرح كسؤال مفتوح.
  // عمارة 14 دورًا ملزمة هندسيًا وقانونيًا بأسانسير، فيُعلن الأصل ويُطلب تأكيد
  // الحالة الفعلية وخدمة الأدوار — بدل ترك القارئ يفترض العكس.
  assert.match(content, /14 دورًا/, 'عدد أدوار العمارة معلن ومشتق من «فوقه دوران» + الدور 12');
  assert.match(content, /لا تُبنى بلا أسانسير/, 'الاستنتاج الهندسي معلن كاستنتاج لا كبيانات من العميل');
  assert.match(content, /الأصل وجود أسانسير/);
  assert.match(content, /حالته الفعلية/);
  // ولا يُكتب ادعاء مجرد «بها أسانسير» كأنه منقول عن العميل
  assert.doesNotMatch(content, /[^ل]بها أسانسير[^.،]*مصداقية/, 'لا ادعاء بلا تحقق');
  // والصوت يذكره أيضًا لأنه أهم سؤال يتوقف عنده المشتري في منسوب 12
  assert.match(data.audio_script, /أربعتاشر دور فيها أسانسير/);
});

test('koresh 220m: تقدّم وصفًا تفصيليًا لموقع حسنين هيكل لا اسمًا مجردًا', () => {
  // ملاحظة المالك: «كيف لا تضيف بعد التفاصيل الوصفية هيكل وفقط»
  assert.match(content, /حسنين هيكل/, 'الشارع الرئيسي مذكور في المتن لا في العنوان فقط');
  assert.match(content, /عباس العقاد/, 'المحور موصول بمعلم معروف');
  assert.match(content, /مصطفى النحاس/);
  assert.match(content, /الشريان لا مجرد عنوان/, 'الموقع مُفسَّر لا مُسمّى');
  // المقارنة السعرية تستخدم عرضًا حقيقيًا منشورًا على نفس الشارع
  assert.match(content, /31,750/, 'سعر المتر للعرض المنشور على نفس المحور');
  assert.match(content, /حسن إبراهيم حسن/, 'العرض المقارَن مُسمّى بما يمكن للقارئ التحقق منه');
  const source = fs.readFileSync(path.join(ROOT, '_properties/2026-10-17-apartment-sale-hassan-hassanein-heikal-200m.md'), 'utf8');
  assert.match(source, /6,350,000/, 'الأساس الرقمي للمقارنة موجود فعلًا في المستودع');
  assert.match(source, /200 متر/, 'والمساحة المقارَنة موجودة فعلًا');
});

test('koresh 220m: نسخ الصور الأربع موجودة بأبعاد المعالجة القياسية', () => {
  const dims = read('_data/image_dims.yml');
  assert.match(dims, new RegExp(`"${SLUG}":\\s*\\{w:\\s*960,\\s*h:\\s*1280\\}`));

  const main = fs.statSync(path.join(ROOT, `assets/img/properties/${SLUG}.webp`));
  assert.ok(main.size > 15_000 && main.size <= 120_000, `حجم الصورة الرئيسية غير متوقع: ${main.size}`);

  for (const rel of [
    `assets/img/properties/${SLUG}-800w.webp`,
    `assets/img/properties/cards/${SLUG}.webp`,
    `assets/img/properties/og/${SLUG}.jpg`,
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `نسخة مفقودة: ${rel}`);
  }
  // 1200×630 هي الصيغة الوحيدة التي يبني منها واتساب معاينة الرابط
  const og = fs.statSync(path.join(ROOT, `assets/img/properties/og/${SLUG}.jpg`));
  assert.ok(og.size <= 80 * 1024, `OG أثقل من السقف: ${og.size}`);
});

test('koresh 220m: النموذج الموحّد يُصنّفها شقة بيع داخل مدينة نصر بالسعر نفسه', () => {
  const norm = normalizeProperty(data, SLUG);
  assert.equal(norm.transaction, 'sale');
  assert.equal(norm.propertyType, 'apartment');
  assert.equal(norm.priceIsMonthly, false);
  assert.equal(norm.priceNumeric, 6_000_000);
  assert.equal(norm.areaNumeric, 220);
  assert.equal(norm.roomsNumeric, 3);
  assert.equal(norm.bathsNumeric, 2);
  // تاريخ النشر ليس تاريخ تحقق: لا availability_confirmed_at ⇒ needs_confirmation
  assert.equal(norm.availability_status, 'needs_confirmation');
  assert.equal(norm.last_confirmed_at, null);

  const facets = json('_data/listing_facets.json');
  const facet = facets.listings[SLUG];
  assert.ok(facet, 'العرض مدرج في _data/listing_facets.json');
  assert.equal(facet.in_area, true);
  assert.equal(facet.deal, 'sale');
  assert.equal(facet.type, 'apartment');
  assert.equal(facet.price, 6_000_000);
  assert.equal(facet.card_image, `/assets/img/properties/cards/${SLUG}.webp`);
  assert.ok(facets.catalog.order.includes(SLUG), 'العرض داخل ترتيب المعرض');
});

test('koresh 220m: طبقة الذكاء تعلن 6 مليون وقابلية التفاوض دون تشطيب مُختلق', () => {
  const feed = json('ai-feed.json');
  const item = feed.properties.find((p) => p.slug === SLUG);
  assert.ok(item, 'العرض في ai-feed.json');
  assert.equal(item.priceNumeric, 6_000_000);
  assert.equal(item.areaNumeric, 220);
  assert.equal(item.roomsNumeric, 3);
  assert.equal(item.bathsNumeric, 2);
  assert.match(item.description, /قابل للتفاوض/);
  assert.match(item.description, /27,273/, 'سعر المتر المنشور مشتق من 6 مليون ÷ 220');
  assert.equal(item.image, `https://nasr-realestate.github.io/assets/img/properties/${SLUG}.webp`);

  const doc = json(`api/properties/${SLUG}.json`);
  assert.equal(doc.property.priceNumeric, 6_000_000);
  assert.equal(doc.property.areaNumeric, 220);

  const shortlist = json('shortlist.json');
  const row = shortlist.properties.find((p) => p.id === SLUG);
  assert.ok(row, 'العرض في فهرس الترشيح');
  assert.equal(row.p, 6_000_000);
  assert.equal(row.a, 220);
  assert.equal(row.r, 3);
});

test('koresh 220m: الإعلان الصوتي مُقيَّد بمعرّف فوق حد الهوية وبنص الصفحة نفسه', () => {
  const spec = json('_data/voice_identity.json');
  const log = json('_data/audio_voice_log.json');
  const entry = log.entries.find((e) => e.slug === SLUG);
  assert.ok(entry, 'الملف الصوتي مُقيَّد في _data/audio_voice_log.json');
  assert.equal(entry.origin, 'produced-under-spec');
  assert.equal(entry.script, data.audio_script);
  assert.equal(entry.audioFile, `assets/audio/properties/${SLUG}.mp3`);
  assert.equal(data.audio_file, `/assets/audio/properties/${SLUG}.mp3`);
  assert.equal(entry.durationLabel, data.audio_duration);
  assert.ok(entry.durationSeconds <= spec.encoding.maxDurationSeconds);
  assert.ok(entry.durationSeconds >= spec.encoding.targetDurationSeconds.min);
  // الصوت المنشور يجب أن يكون داخل فرقة «نفس الصوت» لا تحتها
  assert.ok(
    entry.speakerCosineToReference >= spec.identityBand.thresholds.identicalVoice,
    `cos=${entry.speakerCosineToReference} تحت حد الهوية ${spec.identityBand.thresholds.identicalVoice}`,
  );
  assert.equal(entry.classification, 'compatible-with-reference');
  assert.equal(entry.ownerOverride, false);

  // الأرقام الأساسية منطوقة بالحروف (لا أرقام رقمية في النص)
  assert.doesNotMatch(data.audio_script, /\d/, 'النص الصوتي بلا أرقام رقمية');
  for (const spoken of ['ميتين وعشرين', 'ستة مليون', 'تلات غرف', 'حمامين', 'الاتناشر']) {
    assert.ok(data.audio_script.includes(spoken), `الرقم المنطوق مفقود: ${spoken}`);
  }

  const mp3 = path.join(ROOT, 'assets/audio/properties', `${SLUG}.mp3`);
  assert.ok(fs.existsSync(mp3), 'ملف الصوت موجود في المستودع');
  assert.equal(fs.statSync(mp3).size, entry.bytes);
});
