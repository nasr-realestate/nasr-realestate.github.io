/*!
 * catalog-search-core.js — نواة البحث العربي لمعرض العقارات (2026-10-20)
 * ───────────────────────────────────────────────────────────────
 * دوال صافية بلا DOM ولا مكتبات (~6KB مضغوطة قبل gzip). تُستعمل في المتصفح
 * عبر window.NasrSearch، وتُختبر في Node (scripts/tests/catalog-search.test.mjs).
 *
 *  • normalize: تشكيل/تطويل، أ إ آ ٱ ← ا، ى ← ي، ة ← ه، ؤ ← و، ئ ← ي،
 *    أرقام ٠-٩ و۰-۹ ← 0-9، فواصل الآلاف (، ٬ ,) وعلامة العشري (٫).
 *  • parseQuery: يفهم «شقه للبيع»، «3 غرف»، «شقة 150 متر»، «أقل من 5 مليون»،
 *    «من 2 إلى 3 مليون»، «إيجار تحت 20 ألف»، «غرفتين»، «مليون ونص»...
 *  • حدود صارمة (2026-10-25، من التدقيق العملي): «أقل من/تحت/دون» حصرية
 *    (maxExclusive) و«أكبر من/فوق» حصرية (minExclusive)، و«حتى/لحد/بحد أقصى»
 *    شاملة. «بالضبط/تمامًا» تعني مساواة تامة (exact) لا كلمة بحث، و«شهريًا»
 *    وحدة سعر (monthly) تعني إيجارًا ولا تصفّر النتائج. كل لفظ يبقى ظاهرًا في
 *    understood بلغة المستخدم: «أقل من 20 ألف شهريًا» لا «حتى 20 ألف».
 *    والرقم بلا وحدة (مثل «عمارة 12» أو «المنطقة 10») لا يتحول إلى فلتر:
 *    يبقى نصًا، إلا لو كان واضحًا أنه سعر (≥ 20,000).
 *  • كل ما فُهم يُعاد في understood[] مع النص الأصلي (src) لعرضه كشرائح قابلة للحذف.
 */
(function (root) {
  'use strict';

  var TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

  function toWesternDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }

  // Normalized spellings (أ/إ/آ ← ا، ة ← ه، ئ ← ي، ى ← ي) for common Egyptian/MSA amounts.
  var NUM_WORDS = { 'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'اثنان': 2, 'تلات': 3, 'تلاته': 3, 'ثلاث': 3, 'ثلاثه': 3,
    'اربع': 4, 'اربعه': 4, 'خمس': 5, 'خمسه': 5, 'ست': 6, 'سته': 6, 'سبع': 7, 'سبعه': 7, 'تماني': 8, 'تمانيه': 8,
    'ثماني': 8, 'ثمانيه': 8, 'تسع': 9, 'تسعه': 9, 'عشر': 10, 'عشره': 10, 'حداشر': 11, 'اتناشر': 12, 'تلتاشر': 13,
    'اربعتاشر': 14, 'خمستاشر': 15, 'ستاشر': 16, 'سبعتاشر': 17, 'تمنتاشر': 18, 'تسعتاشر': 19, 'عشرين': 20,
    'تلاتين': 30, 'ثلاثين': 30, 'اربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'ثمانين': 80,
    'تسعين': 90, 'ميه': 100, 'مايه': 100, 'ميتين': 200, 'ميتي': 200, 'مايتين': 200, 'مايتي': 200, 'تلتميه': 300,
    'ثلاثميه': 300, 'ثلاثمايه': 300, 'ربعميه': 400, 'اربعميه': 400, 'اربعمايه': 400, 'خمسميه': 500, 'خمسمايه': 500 };
  var WORD_AMOUNT_RE = new RegExp('(^|\\s)([\\u0621-\\u064A]+)(?:\\s+(\\u0648[\\u0621-\\u064A]+))?(?:\\s+(\\u0648[\\u0621-\\u064A]+))?' +
    '(?=\\s+(?:الف|الاف|مليون|ملايين|متر|م2|م|غرف|غرفه|اوض|اوضه|حمام|حمامات)(?=\\s|$))', 'g');
  var OUT_OF_SCOPE_RE = /الرحاب|التجمع|القاهره الجديده|مدينتي|مصر الجديده|هليوبوليس|شيراتون|new cairo|rehab|fifth settlement|heliopolis/;
  var IN_SCOPE_RE = /مدينه نصر|نصر سيتي|nasr city/;

  function normalize(s) {
    var t = toWesternDigits(s).toLowerCase()
      .replace(TASHKEEL, '')
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627') // آ أ إ ٱ ← ا
      .replace(/\u0649/g, '\u064A')                     // ى ← ي
      .replace(/\u0629/g, '\u0647')                     // ة ← ه
      .replace(/\u0624/g, '\u0648')                     // ؤ ← و
      .replace(/\u0626/g, '\u064A')                     // ئ ← ي
      .replace(/\u066B/g, '.')                          // ٫ عشري
      .replace(/[\u066C\u060C]/g, ',')                  // ٬ ، فاصل
      .replace(/\u00B2/g, '2');                         // م² ← م2
    // فواصل الآلاف: 5,000,000 ← 5000000 ؛ ثم 3,5 ← 3.5
    t = t.replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
    t = t.replace(/(\d),(\d)/g, '$1.$2');
    t = t.replace(/[^\u0621-\u064A0-9a-z.\s-]+/g, ' ').replace(/(^|\s)[.-]+|[.-]+(?=\s|$)/g, ' ');
    t = t.replace(/\s+/g, ' ').trim();
    // Written amounts before a unit: «عشرين ألف» ← 20 ألف، «مئتين وخمسين متر» ← 250 متر.
    t = t.replace(WORD_AMOUNT_RE, function (raw, lead, a, b, c) {
      var sum = 0, parts = [a, b, c];
      for (var i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        var w = parts[i], v = NUM_WORDS[w];
        if (v == null && i > 0 && w.charAt(0) === '\u0648') v = NUM_WORDS[w.slice(1)];
        if (v == null) return raw;
        sum += v;
      }
      return lead + sum;
    });
    return t.trim();
  }

  // ─── المفردات (بعد التطبيع) ───────────────────────────────────
  var DEAL_WORDS = [
    // Conjunction/article forms and everyday Egyptian purchase/rent verbs («أشتري/بتشتري/تأجير»).
    [/^(?:و)?(?:(?:لل|ال|ل)?(?:بيع|تمليك|شراء)|(?:ب)?(?:ا|ت|ي|ن|ه)?شتري)$|^(?:buy|buying|sale|purchase)$/, 'sale'],
    [/^(?:و)?(?:(?:لل|ال|ل)?(?:ايجار|ايجارات|ايجاري|ايجارا|اجار|تاجير)|(?:ا|ت|ن)?ستاجر)$|^(?:rent|rental|renting|lease)$/, 'rent'],
  ];
  var TYPE_WORDS = [
    [/^(ال)?(شقه|شقق|شقتين)$|^(?:apartment|apartments|flat|flats)$/, ['apartment'], 'شقة'],
    [/^(ال)?(سكني|سكنيه)$/, ['apartment', 'villa'], 'سكني'],
    [/^(ال)?(فيلا|فيلات|فلل|فيله|دوبلكس|دوبليكس|تاون)$|^(?:villa|villas|duplex)$/, ['villa'], 'فيلا/دوبلكس'],
    [/^(ال)?(محل|محلات|صيدليه|معرض|شوروم)$|^(?:shop|shops|store)$/, ['shop'], 'محل'],
    [/^(ال)?(تجاري|تجاريه|تجارى)$/, ['shop', 'office', 'clinic', 'warehouse'], 'تجاري/إداري'],
    [/^(ال)?(مكتب|مكاتب|اداري|اداريه|مقر|مقرات)$|^(?:office|offices)$/, ['office'], 'مكتب/إداري'],
    [/^(ال)?(عياده|عيادات)$/, ['clinic'], 'عيادة'],
    [/^(ال)?(مخزن|مخازن|مستودع)$/, ['warehouse'], 'مخزن'],
  ];
  var STOPWORDS = new Set(('في ب من الي عن او و ال علي مع عايز عاوز اريد ابحث محتاج نفسي ' +
    'مدينه نصر بمدينه شارع بشارع شقه_dummy جنيه ج جم egp متر م فقط حوالي تقريبا ' +
    // Request fillers, spatial prepositions and English glue words are not mandatory title tokens.
    'بميزانيه ميزانيه ميزانيتي معايا بل لكن معا اريدها عايزها عاوزها بدور لو سمحت ' +
    'بجوار جنب بجانب خلف وراء ورا امام قدام قرب قريب بالقرب متفرع متفرعه موازي موازيه تقاطع عند ناحيه ' +
    'مطلوب رينج رنج تكون يكون تصلح يصلح مهتم مهتمه مهتمين ' +
    'i want to a an the in of for with at near looking need please nasr city sqm le').split(' '));
  STOPWORDS.delete('شقه_dummy');

  // مرادفات التهجئة والمصطلحات المفردة الدارجة في كلام العملاء (بعد التطبيع).
  var TOKEN_SYNONYMS = {
    'داوود': ['داود'],
    'داود': ['داوود'],
    'نواره': ['نوار'],
    'نوار': ['نواره'],
    'المقريفي': ['المقريف'],
    'المقريف': ['المقريفي'],
    'وهبه': ['وهبي'],
    'وهبي': ['وهبه'],
    'اسانسير': ['مصعد'],
    'مصعد': ['اسانسير'],
    'جاردن': ['حديقه'],
    'باكيه': ['جراج']
  };

  // معالم وكمبوندات مدينة نصر الدارجة في محادثات العملاء ← تطابق ذكر المعلم نفسه أولًا ثم شوارع مربعه المباشر.
  var LANDMARK_RULES = [
    { re: /\s((?:قرب\s+|بجوار\s+|خلف\s+|امام\s+)?حديقه\s+الطفل)(?=\s)/g, label: 'نطاق حديقة الطفل', direct: 'حديقه الطفل', alts: ['مكرم عبيد', 'المنطقه السادسه', 'ابراهيم نوار', 'ابراهيم نواره', 'احمد فخري', 'البطراوي'] },
    { re: /\s((?:ابراج\s+الفرسان(?:\s+\d+)?(?:\s+بجوار\s+سيتي\s+ستارز)?|سيتي\s+ستارز))(?=\s)/g, label: 'نطاق سيتي ستارز', direct: 'سيتي ستارز', alts: ['الفرسان', 'المنطقه الاولي', 'النزهه', 'رابعه الاستثماري', 'ارض الجولف', 'ابراهيم نوار'] },
    { re: /\s(جنينه\s+مول)(?=\s)/g, label: 'نطاق جنينة مول', direct: 'جنينه مول', alts: ['البطراوي', 'عباس العقاد', 'المنطقه الاولي'] },
    { re: /\s((?:ال)?سراج\s+مول)(?=\s)/g, label: 'نطاق السراج مول', direct: 'السراج', alts: ['عطيه الصوالحي', 'حلمي عبد العاطي', 'شريف سامي', 'مكرم عبيد', 'المنطقه الثامنه'] },
    { re: /\s((?:عمارات\s+)?مصر\s+للتعمير)(?=\s)/g, label: 'مصر للتعمير (حي السفارات)', direct: 'مصر للتعمير', alts: ['حي السفارات'] },
    { re: /\s((?:كمبوند\s+|عمارات\s+)?الفردوس|مساكن\s+الشروق)(?=\s)/g, label: 'نطاق النادي الأهلي', direct: 'الفردوس', alts: ['مساكن الشروق', 'النادي الاهلي', 'حسن المامون', 'حسن مامون', 'جمال الدين عفيفي'] },
    { re: /\s(النادي\s+الاهلي)(?=\s)/g, label: 'نطاق النادي الأهلي', direct: 'النادي الاهلي', alts: ['حسن المامون', 'حسن مامون', 'جمال الدين عفيفي'] },
    { re: /\s((?:شركه\s+)?انبي(?:\s+للبترول)?)(?=\s)/g, label: 'نطاق شركة إنبي', direct: 'انبي', alts: ['احمد الزمر', 'جمال الدين دويدار', 'عباس العقاد', 'المنطقه الثامنه'] },
    { re: /\s(دار\s+الدفاع\s+الجوي)(?=\s)/g, label: 'نطاق دار الدفاع الجوي', direct: 'الدفاع الجوي', alts: ['رابعه الاستثماري', 'النزهه'] },
    { re: /\s(استاد\s+القاهره(?:\s+الدوليه?)?|الاستاد)(?=\s)/g, label: 'نطاق استاد القاهرة', direct: 'استاد', alts: ['خضر التوني', 'امتداد رمسيس', 'يوسف عباس', 'الطيران'] },
    { re: /\s((?:مصطفي\s+|طارق\s+)?السلاب)(?=\s)/g, label: 'نطاق السلاب', direct: 'السلاب', alts: ['كابول', 'مكرم عبيد', 'مصطفي النحاس'] },
    { re: /\s((?:مسجد\s+)?دار\s+(?:ابن\s+)?الارقم)(?=\s)/g, label: 'نطاق دار الأرقم', direct: 'الارقم', alts: ['بشار بن برد', 'ابن برد', 'مكرم عبيد'] },
    { re: /\s(الحديقه\s+الدوليه)(?=\s)/g, label: 'نطاق الحديقة الدولية', direct: 'الحديقه الدوليه', alts: ['عباس العقاد', 'امتداد رمسيس', 'المنطقه السابعه'] }
  ];

  var WORD_NUM = { 'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'ثلاث': 3, 'ثلاثه': 3, 'تلات': 3, 'تلاته': 3,
    'اربع': 4, 'اربعه': 4, 'خمس': 5, 'خمسه': 5, 'ست': 6, 'سته': 6 };
  var ORD_F = { 1: 'الاولي', 2: 'الثانيه', 3: 'الثالثه', 4: 'الرابعه', 5: 'الخامسه', 6: 'السادسه', 7: 'السابعه', 8: 'الثامنه', 9: 'التاسعه', 10: 'العاشره', 11: 'الحاديه عشر' };
  var ORD_M = { 1: 'الاول', 2: 'الثاني', 3: 'الثالث', 4: 'الرابع', 5: 'الخامس', 6: 'السادس', 7: 'السابع', 8: 'الثامن', 9: 'التاسع', 10: 'العاشر' };

  var N = '(\\d+(?:\\.\\d+)?)';
  // وحدة المال: مليون (+ ونص/وربع) | ألف | k | جنيه
  var MONEY = '(?:\\s*(مليون|ملايين|مليار|الف|الاف|k|ك|million|millions|thousand)(?:\\s*(?:و\\s*)?(نص|نصف|ربع))?|\\s*(جنيه|ج|جم|egp))';
  // ─── حدود صارمة (2026-10-25): «أقل من/تحت/دون» و«أكبر من/فوق» حصرية،
  //     و«حتى/لحد/بحد أقصى/ميزانية» شاملة — لأن المستخدم يقصد الاثنين مختلفين.
  var EXC_MAX = '(?:اقل\\s+من|تحت|دون|less\\s+than|under|below)';
  var INC_MAX = '(?:بميزانيه|بميزانيتي|معايا|حتي|لحد|بحد\\s+اقصي|اقصاه|اقصي|ميزانيه|ميزانيتي|max|maximum|up\\s+to|لا\\s+يزيد\\s+عن|مايزيدش\\s+عن|لا\\s+تتجاوز|لا\\s+يتجاوز|ماتزيدش\\s+عن|ما\\s+تزيدش\\s+عن)';
  var EXC_MIN = '(?:اكثر\\s+من|اكبر\\s+من|اعلي\\s+من|فوق|more\\s+than|over|above)';
  var INC_MIN = '(?:لا\\s+يقل\\s+عن|علي\\s+الاقل|من\\s+اول|min|minimum|at\\s+least)';
  var MAX_W = '(?:' + EXC_MAX + '|' + INC_MAX + ')';
  var MIN_W = '(?:' + EXC_MIN + '|' + INC_MIN + ')';
  var AROUND_W = '(?:في\\s+حدود|بحدود|حدود|رينج|رنج|حوالي|تقريبا|بحوالي|about|around|approximately|approx|range)';
  // «بالضبط» تعني مساواة تامة، و«شهريًا» وحدة سعر لا كلمة بحث نصية.
  var EXACT_W = '(?:بالضبط|بالظبط|تماما|exactly)';
  var MONTHLY_W = '(?:شهريا|شهري|بالشهر|كل\\s+شهر|في\\s+الشهر|ل\\s*\\/\\s*شهر|\\/\\s*شهر|monthly)';
  var AREA_U = '\\s*(?:م2|متر\\s*مربع|مترمربع|متر|م|m2|sqm|m)(?![\\u0621-\\u064Aa-z0-9])';
  var ROOM_U = '\\s*(?:غرف|غرفه|اوض|اوضه|حجرات|حجره|اوضات)(?:\\s+نوم)?(?![\\u0621-\\u064A])';
  var BATH_U = '\\s*(?:حمام|حمامات)(?![\\u0621-\\u064A])';

  /** Is there a number with an area unit («150 متر»، «150م2»)? Token checks keep this linear. */
  function hasAreaUnitToken(str) {
    var toks = str.split(' ');
    for (var i = 0; i < toks.length; i++) {
      if (/^(?:م2|متر|م|m2|sqm|m)$/.test(toks[i]) && i > 0 && /^\d/.test(toks[i - 1])) return true;
      if (/^\d+(?:\.\d+)?(?:م2|متر|م|m2|sqm|m)$/.test(toks[i])) return true;
    }
    return false;
  }

  function moneyValue(num, unit, frac, plainUnit) {
    var v = parseFloat(num);
    if (!isFinite(v)) return null;
    var mul = 1;
    if (unit === 'مليون' || unit === 'ملايين' || unit === 'million' || unit === 'millions') mul = 1e6;
    else if (unit === 'مليار') mul = 1e9;
    else if (unit === 'الف' || unit === 'الاف' || unit === 'k' || unit === 'ك' || unit === 'thousand') mul = 1e3;
    var f = frac === 'ربع' ? 0.25 : frac ? 0.5 : 0;
    if (!unit && !plainUnit) return null;
    return Math.round((v + f) * mul);
  }

  /** قيمة مالية من نص حر: «5 مليون»، «٥٬٠٠٠٬٠٠٠»، «مليون ونص»، «20 الف»، «15000». */
  function parseAmount(text) {
    var t = normalize(text);
    if (!t) return null;
    var m = t.match(new RegExp('^' + N + MONEY + '?$'));
    if (m) {
      var unit = m[2], plain = m[4];
      if (!unit && !plain) { var v = parseFloat(m[1]); return isFinite(v) ? v : null; }
      return moneyValue(m[1], unit, m[3], plain);
    }
    m = t.match(/^(مليون|الف)(?:\s*(?:و\s*)?(نص|نصف|ربع))?$/);
    if (m) return moneyValue('1', m[1], m[2], null);
    return null;
  }

  function fmtMoney(v) {
    if (v >= 1e6) return (Math.round(v / 1e5) / 10).toString().replace(/\.0$/, '') + ' مليون';
    if (v >= 1e3) return (Math.round(v / 100) / 10).toString().replace(/\.0$/, '') + ' ألف';
    return String(v);
  }

  function rangeLabel(kind, r) {
    var f = kind === 'price' ? fmtMoney : function (v) { return v + 'م²'; };
    var label;
    if (r.exact) label = 'بالضبط ' + f(r.exact);
    else if (r.approx) label = 'حوالي ' + f(r.approx);
    else if (r.min != null && r.max != null && r.min === r.max) label = 'بالضبط ' + f(r.min);
    else if (r.min != null && r.max != null) label = 'من ' + f(r.min) + ' إلى ' + f(r.max);
    else if (r.max != null) label = (r.maxExclusive ? 'أقل من ' : 'حتى ') + f(r.max);
    else label = (r.minExclusive ? 'أكبر من ' : 'من ') + f(r.min) + (r.minExclusive ? '' : ' فأكثر');
    // السعر الشهري يُعلن وحدته صراحةً: «حتى 20 ألف شهريًا» لا «حتى 20 ألف».
    if (kind === 'price' && r.monthly) label += ' شهريًا';
    return label;
  }

  /**
   * يحلل استعلامًا حرًا إلى معايير. يعيد:
   * { text:[...], deal, types, rooms:{min,max}, baths:{min}, area:{min,max,approx}, price:{...}, understood:[{kind,label,src}] }
   */
  function parseQuery(q) {
    var src = normalize(q);
    var out = { conflicts: [], outOfScope: OUT_OF_SCOPE_RE.test(src) && !IN_SCOPE_RE.test(src), text: [], deal: null, types: null, rooms: null, baths: null, area: null, price: null, understood: [] };
    if (!src) return out;
    var s = (' ' + src + ' ').replace(/\s(?:egp|le)\s+(?=\d)/g, ' ');

    function take(re, fn) {
      s = s.replace(re, function () {
        var r = fn.apply(null, arguments);
        return r === false ? arguments[0] : ' ';
      });
    }
    function setRange(kind, r, raw) {
      if (out[kind]) return false;
      if (kind === 'price' && monthly) r.monthly = true;
      if (exact && (r.minExclusive || r.maxExclusive)) out.conflicts.push('شرط بالضبط يتعارض مع الحد الصارم؛ حدد أحدهما.');
      out[kind] = r;
      out.understood.push({ kind: kind, label: rangeLabel(kind, r), src: raw.trim() });
    }
    function around(v) { return { min: Math.round(v * 0.85), max: Math.round(v * 1.15), approx: v }; }
    function exactRange(v) { return { min: v, max: v, exact: v }; }
    /** حد من كلمة مقارنة: «أقل من/تحت/دون» و«أكبر من/فوق» حصرية، «حتى/لحد/ميزانية» شاملة. */
    function cmpRange(cmp, v) {
      if (new RegExp('^' + EXC_MAX + '$').test(cmp)) return { min: null, max: v, maxExclusive: true };
      if (new RegExp('^' + INC_MAX + '$').test(cmp)) return { min: null, max: v };
      if (new RegExp('^' + EXC_MIN + '$').test(cmp)) return { min: v, max: null, minExclusive: true };
      if (new RegExp('^' + INC_MIN + '$').test(cmp)) return { min: v, max: null };
      return exact && !hasAreaUnit ? exactRange(v) : around(v);
    }

    // ── «شهريًا» وحدة سعر لا كلمة بحث (2026-10-25): تُفهم كإيجار شهري وتُزال من
    //    نص البحث، بدل أن تصير tokenًا إلزاميًا فيعنوان الإعلان فتصفّر النتائج.
    var monthly = false;
    var mm = s.match(new RegExp('(?:^|\\s)(' + MONTHLY_W + ')(?=\\s|$)'));
    if (mm) {
      monthly = true;
      s = s.replace(new RegExp('(^|\\s)' + MONTHLY_W + '(?=\\s|$)', 'g'), ' ');
      out.understood.push({ kind: 'period', label: 'إيجار شهري', src: mm[1] });
      if (!out.deal) out.deal = 'rent';
    }

    // ── «بالضبط/تمامًا» مساواة تامة لا كلمة بحث (C09): تُزال ويُعلَّم النطاق exact.
    var hasAreaUnit = hasAreaUnitToken(s);
    var exact = false;
    if (new RegExp('(?:^|\\s)' + EXACT_W + '(?=\\s|$)').test(s)) {
      exact = true;
      s = s.replace(new RegExp('(^|\\s)' + EXACT_W + '(?=\\s|$)', 'g'), ' ');
    }

    // «مليون ونص» بلا رقم ← 1.5 مليون
    s = s.replace(/(\s)(مليون|الف)(?=\s*(?:و\s*)?(?:نص|نصف|ربع)?\s)/g, function (m0, sp, u, off, all) {
      return /\d\s*$/.test(all.slice(0, off + sp.length)) ? m0 : sp + '1 ' + u;
    });

    // ── السعر: نطاق «من X الي Y مليون» / «بين X و Y مليون»
    take(new RegExp('\\s(?:من|بين)\\s+' + N + '(?:' + MONEY + ')?\\s*(?:الي|ل|لحد|-|و)\\s*' + N + MONEY + '(?=\\s)', 'g'),
      function (raw, a, ua, fa, pa, b, ub, fb, pb) {
        var vb = moneyValue(b, ub, fb, pb);
        var va = moneyValue(a, ua || ub, fa, pa || pb);
        if (va == null || vb == null) return false;
        return setRange('price', { min: Math.min(va, vb), max: Math.max(va, vb) }, raw);
      });
    // ── السعر مع مقارنة (حصرية/شاملة كما في cmpRange)
    take(new RegExp('\\s(' + MAX_W + '|' + MIN_W + '|' + AROUND_W + ')\\s+' + N + MONEY + '(?=\\s)', 'g'),
      function (raw, cmp, a, u, f, p) {
        var v = moneyValue(a, u, f, p);
        if (v == null) return false;
        return setRange('price', cmpRange(cmp, v), raw);
      });

    // ── المساحة: نطاق ثم مقارنة ثم رقم+وحدة
    take(new RegExp('\\s(?:من|بين)\\s+' + N + '\\s*(?:م|متر)?\\s*(?:الي|ل|لحد|-|و)\\s*' + N + AREA_U, 'g'),
      function (raw, a, b) {
        return setRange('area', { min: Math.min(+a, +b), max: Math.max(+a, +b) }, raw);
      });
    take(new RegExp('\\s(' + MAX_W + '|' + MIN_W + '|' + AROUND_W + ')\\s+' + N + AREA_U, 'g'),
      function (raw, cmp, a) {
        if (!(+a >= 15 && +a <= 5000)) return false;
        return setRange('area', cmpRange(cmp, +a), raw);
      });
    take(new RegExp('\\s(?:مساحه\\s+)?' + N + AREA_U, 'g'), function (raw, a) {
      var v = +a;
      if (!(v >= 15 && v <= 5000)) return false;
      return setRange('area', exact ? exactRange(v) : around(v), raw);
    });

    // ── مقارنة برقم مالي بلا وحدة («أقل من 20000»، «حتى 20000 شهريًا»): سعر فقط لو واضح أنه مال
    //    (≥ 20,000، أو ≥ 1,000 مع «شهريًا») — «أكبر من 150» بلا وحدة لا يتحول إلى فلتر سعر.
    take(new RegExp('\\s(' + MAX_W + '|' + MIN_W + '|' + AROUND_W + ')\\s+' + N + '(?=\\s)', 'g'), function (raw, cmp, a) {
      var v = +a;
      if (!(v >= 20000 || (monthly && v >= 1000))) return false;
      return setRange('price', cmpRange(cmp, v), raw);
    });

    // ── الغرف
    take(new RegExp('\\s' + N + ROOM_U + '(\\s+(?:او\\s+اكثر|فاكثر|فما\\s+فوق|واكثر))?', 'g'), function (raw, a, more) {
      var v = Math.round(+a);
      if (!(v >= 1 && v <= 12) || out.rooms) return false;
      out.rooms = { min: v, max: null };
      out.understood.push({ kind: 'rooms', label: v + ' غرف أو أكثر', src: raw.trim() });
    });
    take(/\s(?:(غرفتين|اوضتين|حجرتين)|(?:(واحده|واحد|اتنين|اثنين|ثلاث|ثلاثه|تلات|تلاته|اربع|اربعه|خمس|خمسه|ست|سته)\s+(?:غرف|غرفه|اوض|اوضه|حجرات)|(?:غرفه|اوضه)\s+(واحده)))(?:\s+نوم)?(?=\s)/g,
      function (raw, two, word, one) {
        if (out.rooms) return false;
        var v = two ? 2 : one ? 1 : WORD_NUM[word];
        out.rooms = { min: v, max: null };
        out.understood.push({ kind: 'rooms', label: v + ' غرف أو أكثر', src: raw.trim() });
      });
    // ── الحمامات
    take(new RegExp('\\s' + N + BATH_U, 'g'), function (raw, a) {
      var v = Math.round(+a);
      if (!(v >= 1 && v <= 8) || out.baths) return false;
      out.baths = { min: v };
      out.understood.push({ kind: 'baths', label: v + '+ حمام', src: raw.trim() });
    });

    // ── رقم مالي صريح بلا مقارنة: «5 مليون»، «20 ألف»، «15000 جنيه»، أو رقم كبير ≥ 20,000
    take(new RegExp('\\s' + N + MONEY + '(?=\\s)', 'g'), function (raw, a, u, f, p) {
      var v = moneyValue(a, u, f, p);
      if (v == null) return false;
      return setRange('price', exact && !hasAreaUnit ? exactRange(v) : around(v), raw);
    });
    take(/\s(\d{5,})(?=\s)/g, function (raw, a) {
      var v = +a;
      if (v < 20000) return false;
      return setRange('price', exact && !hasAreaUnit ? exactRange(v) : around(v), raw);
    });

    // ── «المنطقه 7» ← «المنطقه السابعه» ؛ «الحي 7» ← «الحي السابع»
    s = s.replace(/\s(المنطقه|منطقه|الحي|حي)\s+(\d{1,2})(?=\s)/g, function (m0, w, d) {
      var fem = /منطقه/.test(w);
      var o = (fem ? ORD_F : ORD_M)[+d];
      return o ? ' ' + w + ' ' + o + ' ' : m0;
    });

    // ── العبارات المركّبة الدارجة في محادثات العملاء (قانون جديد، مكتب هندسي/مقر شركة، شقتين مفتوحين)
    take(/\s((?:ايجار\s+)?قانون\s+جديد|ايجار\s+جديد)(?=\s)/g, function (raw, phrase) {
      if (out.deal && out.deal !== 'rent') out.conflicts.push('اختر البيع أو الإيجار؛ الطلب يتضمن المعاملتين.');
      if (!out.deal) {
        out.deal = 'rent';
        out.understood.push({ kind: 'deal', label: 'للإيجار (قانون جديد)', src: phrase.trim() });
      }
    });
    take(/\s(مكتب\s+هندسي|مقر\s+شركه|مقر\s+اداري|مكتب\s+اداري|دور\s+اداري)(?=\s)/g, function (raw, phrase) {
      if (!out.types) {
        out.types = ['office'];
        out.understood.push({ kind: 'type', label: 'مكتب/إداري', src: phrase.trim() });
      }
    });
    take(/\s(شقتين\s+مفتوحين(?:\s+علي\s+بعض)?)(?=\s)/g, function (raw, phrase) {
      if (!out.types) {
        out.types = ['apartment', 'villa'];
        out.understood.push({ kind: 'type', label: 'شقتين/دوبلكس', src: phrase.trim() });
      }
    });

    // ── معالم وكمبوندات مدينة نصر الدارجة (تربط المعلم بنطاق شوارعه مع أولوية التطابق الحرفي)
    for (var lr = 0; lr < LANDMARK_RULES.length; lr++) {
      (function (rule) {
        take(rule.re, function (raw, phrase) {
          if (!out.landmarks) out.landmarks = [];
          out.landmarks.push({ direct: rule.direct, alts: rule.alts });
          out.understood.push({ kind: 'landmark', label: rule.label, src: phrase.trim() });
        });
      })(LANDMARK_RULES[lr]);
    }

    // ── الكلمات: معاملة/نوع/نص
    var words = s.split(/\s+/).filter(Boolean);
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var hit = false;
      for (var d = 0; d < DEAL_WORDS.length && !hit; d++) {
        if (DEAL_WORDS[d][0].test(w)) {
          hit = true;
          if (out.deal && out.deal !== DEAL_WORDS[d][1]) out.conflicts.push('اختر البيع أو الإيجار؛ الطلب يتضمن المعاملتين.');
          if (!out.deal) {
            out.deal = DEAL_WORDS[d][1];
            out.understood.push({ kind: 'deal', label: out.deal === 'sale' ? 'للبيع' : 'للإيجار', src: w });
          }
        }
      }
      for (var t = 0; t < TYPE_WORDS.length && !hit; t++) {
        if (TYPE_WORDS[t][0].test(w)) {
          hit = true;
          if (!out.types) {
            out.types = TYPE_WORDS[t][1].slice();
            out.understood.push({ kind: 'type', label: TYPE_WORDS[t][2], src: w });
          }
        }
      }
      if (hit || STOPWORDS.has(w) || w.length < 2 || /^[.-]+$/.test(w)) continue;
      out.text.push(w);
    }
    return out;
  }

  // ─── المطابقة ───────────────────────────────────────────────
  var TYPE_LABEL = { apartment: 'شقه', villa: 'فيلا دوبلكس', shop: 'محل تجاري', office: 'مكتب اداري', clinic: 'عياده', warehouse: 'مخزن' };

  /** يجهّز سجل العقار للبحث مرة واحدة (hay = عنوان + موقع + نوع + معاملة). */
  function prepare(item) {
    item._hay = ' ' + normalize([item.t, item.l, TYPE_LABEL[item.y] || '', item.d === 'rent' ? 'ايجار' : 'بيع'].join(' ')) + ' ';
    return item;
  }

  function tokenMatches(hay, tok) {
    if (hay.indexOf(tok) !== -1) return true;
    var m = tok.match(/^(?:وال|بال|لل|ال|و|ب|ل)(.{3,})$/);
    var stem = m ? m[1] : tok;
    if (m && hay.indexOf(stem) !== -1) return true;
    var syns = TOKEN_SYNONYMS[tok] || TOKEN_SYNONYMS[stem];
    if (syns) {
      for (var i = 0; i < syns.length; i++) if (hay.indexOf(syns[i]) !== -1) return true;
    }
    return false;
  }

  function landmarkRank(hay, landmarks) {
    if (!landmarks || !landmarks.length) return 2;
    var allDirect = true;
    for (var i = 0; i < landmarks.length; i++) {
      var lm = landmarks[i];
      if (hay.indexOf(lm.direct) !== -1) continue;
      allDirect = false;
      var hitAlt = false;
      for (var j = 0; j < lm.alts.length; j++) {
        if (hay.indexOf(lm.alts[j]) !== -1) { hitAlt = true; break; }
      }
      if (!hitAlt) return 0;
    }
    return allDirect ? 2 : 1;
  }

  function inRange(v, r) {
    if (!r) return true;
    if (v == null || !(v > 0)) return false; // قيمة مجهولة لا تُحسب مطابقة لفلتر رقمي
    // الحد الحصري يستبعد القيمة المساوية نفسها: «أكبر من 150م» لا يعرض 150م.
    if (r.min != null && (r.minExclusive ? v <= r.min : v < r.min)) return false;
    if (r.max != null && (r.maxExclusive ? v >= r.max : v > r.max)) return false;
    return true;
  }

  function typeMatches(item, types) {
    if (!types) return true;
    if (types.indexOf(item.y) !== -1) return true;
    // الوحدات المزدوجة المعلنة صراحةً في عنوانها كـ «تجاري وإداري» تطابق الباحث عن مقر/مكتب إداري.
    if (item.y === 'shop' && types.indexOf('office') !== -1 && /(?:^|\s)(?:و)?اداري(?:\s|$)/.test(normalize(item.t))) return true;
    return false;
  }

  /**
   * criteria: { text[], deal, types[], rooms, baths, area, price } — اتحاد ما فُهم من النص
   * وما اختاره المستخدم في الفلاتر (منطق AND).
   */
  function matches(item, c) {
    if (c.outOfScope || (c.conflicts && c.conflicts.length) || item.in_nasr_city === false || item.in_area === false) return false;
    if (!item._hay) prepare(item);
    if (c.deal && item.d !== c.deal) return false;
    if (!typeMatches(item, c.types)) return false;
    if (!inRange(item.pn, c.price)) return false;
    // «شهريًا» تعني إيجارًا: سعر شهري لا يطابق وحدة بيع أبدًا (C11a/C11b).
    if (c.price && c.price.monthly && item.d !== 'rent') return false;
    // سعر بمقياس البيع (حد أعلى ≥ مليون أو حد أدنى ≥ 200 ألف) لا يطابق إيجارًا شهريًا
    // صادف أنه «أقل من 5 مليون» حرفيًا — هذا ليس ما يقصده الباحث.
    if (c.price && !c.price.monthly && item.d === 'rent' && !c.deal &&
      ((c.price.max != null && c.price.max >= 1e6) || (c.price.min != null && c.price.min >= 2e5))) return false;
    if (!inRange(item.an, c.area)) return false;
    if (!inRange(item.rn, c.rooms)) return false;
    if (c.baths && !inRange(item.bn, c.baths)) return false;
    if (c.landmarks && c.landmarks.length && landmarkRank(item._hay, c.landmarks) === 0) return false;
    var text = c.text || [];
    for (var i = 0; i < text.length; i++) if (!tokenMatches(item._hay, text[i])) return false;
    return true;
  }

  function sortItems(items, sort) {
    var key = { 'price-asc': ['pn', 1], 'price-desc': ['pn', -1], 'area-desc': ['an', -1], 'area-asc': ['an', 1], 'rooms-desc': ['rn', -1] }[sort];
    return items.slice().sort(function (a, b) {
      if (key) {
        var va = a[key[0]] > 0 ? a[key[0]] : null, vb = b[key[0]] > 0 ? b[key[0]] : null;
        if (va !== null || vb !== null) {
          if (va === null) return 1;   // المجهول في النهاية دائمًا
          if (vb === null) return -1;
          if (va !== vb) return (va - vb) * key[1];
        }
      }
      if (typeof a.o === 'number' && typeof b.o === 'number' && a.o !== b.o) return a.o - b.o; // ترتيب المعرض (الأحدث)
      if ((b.ts || 0) !== (a.ts || 0)) return (b.ts || 0) - (a.ts || 0);
      return a.u < b.u ? -1 : a.u > b.u ? 1 : 0; // ترتيب ثابت
    });
  }

  /** دمج معايير النص مع الفلاتر: الفلتر الصريح والنص كلاهما يُطبّق. */
  function combine(parsed, ui) {
    /** تقاطع نطاقين مع الحفاظ على الحصرية: عند تساوي الحدَّين يفوز الحصري. */
    function both(a, b) {
      if (!a) return b || null;
      if (!b) return a;
      var lo = a.min, loX = a.minExclusive === true, hi = a.max, hiX = a.maxExclusive === true;
      if (b.min != null) {
        if (lo == null || b.min > lo) { lo = b.min; loX = b.minExclusive === true; }
        else if (b.min === lo) loX = loX || b.minExclusive === true;
      }
      if (b.max != null) {
        if (hi == null || b.max < hi) { hi = b.max; hiX = b.maxExclusive === true; }
        else if (b.max === hi) hiX = hiX || b.maxExclusive === true;
      }
      var r = { min: lo == null ? null : lo, max: hi == null ? null : hi };
      if (loX) r.minExclusive = true;
      if (hiX) r.maxExclusive = true;
      if (a.monthly || b.monthly) r.monthly = true;
      if (a.exact != null) r.exact = a.exact;
      else if (b.exact != null && lo != null && hi != null && lo !== hi) r.exact = b.exact;
      if (a.approx != null && lo != null && hi != null && a.exact == null) r.approx = a.approx;
      return r;
    }
    var types = parsed.types;
    if (ui.types && ui.types.length) {
      types = types ? types.filter(function (t) { return ui.types.indexOf(t) !== -1; }) : ui.types.slice();
    }
    var out = {
      text: parsed.text || [],
      outOfScope: parsed.outOfScope,
      conflicts: (parsed.conflicts || []).concat(ui.deal && parsed.deal && ui.deal !== parsed.deal ? ['تعارض بين معاملة النص والفلتر اليدوي.'] : []),
      deal: ui.deal && parsed.deal && ui.deal !== parsed.deal ? '__none__' : (ui.deal || parsed.deal || null),
      types: types,
      price: both(parsed.price, ui.price),
      area: both(parsed.area, ui.area),
      rooms: both(parsed.rooms, ui.rooms),
      baths: parsed.baths || null,
    };
    if (parsed.landmarks && parsed.landmarks.length) out.landmarks = parsed.landmarks.slice();
    return out;
  }

  function search(items, criteria, sort) {
    var mode = sort || 'newest';
    var filtered = items.filter(function (it) { return matches(it, criteria); });
    var sorted = sortItems(filtered, mode);
    if (mode === 'newest' && criteria && criteria.landmarks && criteria.landmarks.length) {
      var direct = [], nearby = [];
      for (var i = 0; i < sorted.length; i++) {
        if (landmarkRank(sorted[i]._hay, criteria.landmarks) === 2) direct.push(sorted[i]);
        else nearby.push(sorted[i]);
      }
      return direct.concat(nearby);
    }
    return sorted;
  }

  var api = {
    normalize: normalize, toWesternDigits: toWesternDigits, parseAmount: parseAmount, parseQuery: parseQuery,
    prepare: prepare, matches: matches, sortItems: sortItems, combine: combine, search: search,
    fmtMoney: fmtMoney, rangeLabel: rangeLabel, TYPE_LABEL: TYPE_LABEL,
  };
  root.NasrSearch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
