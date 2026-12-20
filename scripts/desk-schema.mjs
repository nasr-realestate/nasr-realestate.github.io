// عقد brief.json — إضافة فقط (تقرير مانوس PR2،2026-12-04).
// القاعدة: schema يبقى1 ما لم يُكسر القارئ القديم؛ الحقول الجديدة اختيارية
// والقديمة لا تتغيّر. المُدقّق نقي (لا قراءة ملفات ولا كتابة) — يستدعيه
// desk-digest.mjs قبل إخراج المخرجات (PR3)، وتختبره scripts/tests/desk-schema.test.mjs.
// البنية: فحوص جدولية عبر مساعدات صغيرة — تعقيد معرفي موزَّع (سقف SonarJS).
export const TONES = ["info", "good", "warn", "urgent"];
export const PRIORITIES = ["urgent", "high", "normal"];
export const STATUSES = ["active", "done"];
export const OWNERS = ["office", "owner", "colleague"];
export const DEAL_STAGES = ["new", "interested", "viewing", "offer_negotiation", "closed"];
export const DEAL_RESULTS = ["sold", "deferred", "cancelled"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;
const HTTPS_RE = /^https:\/\/\S+$/;

const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = v => typeof v === "number" && Number.isFinite(v);

/** ISO-8601 مبسّط: تاريخ + (اختياري) T وقت بنفس الصيغة — بلا ومضان عميق. */
export function isIso(v) {
  const s = String(v);
  const i = s.indexOf("T");
  if (i < 0) return DATE_RE.test(s);
  if (s.indexOf("T", i + 1) >= 0) return false;
  return DATE_RE.test(s.slice(0, i)) && TIME_RE.test(s.slice(i + 1));
}

/** مساعدات فحص جدولية — كل واحدة تعقيدها الصغير، والرسائل موحّدة. */
function needStr(obj, key, path, errs) {
  if (typeof obj[key] !== "string" || !obj[key].trim()) errs.push(`${path}: ${key} نص مطلوب`);
}
function optStr(obj, key, path, errs) {
  if (obj[key] !== undefined && typeof obj[key] !== "string") errs.push(`${path}: ${key} نص`);
}
function optOneOf(obj, key, allowed, path, errs) {
  if (obj[key] !== undefined && !allowed.includes(obj[key])) {
    errs.push(`${path}: ${key} خارج ${allowed.join("|")}`);
  }
}
function optIso(obj, key, path, errs) {
  if (obj[key] !== undefined && !isIso(obj[key])) errs.push(`${path}: ${key} ليس ISO-8601`);
}
function optDate(obj, key, path, errs) {
  if (obj[key] !== undefined && !DATE_RE.test(String(obj[key]))) errs.push(`${path}: ${key} ليس YYYY-MM-DD`);
}
function optNum(obj, key, path, errs) {
  if (obj[key] !== undefined && !isNum(obj[key])) errs.push(`${path}: ${key} رقم`);
}

/* حقول بطاقة اختيارية جديدة (إعادة تصميم offer2026-12-08): عنوان قصير +
   حقائق منظمة — اختيارية تمامًا والبيانات القديمة تبقى صالحة كما هي. */
function validateFacts(card, path, errs) {
  if (card.facts === undefined) return;
  if (!Array.isArray(card.facts)) { errs.push(`${path}: facts مصفوفة`); return; }
  card.facts.forEach((f, i) => {
    const p = `${path}.facts[${i}]`;
    if (!isObj(f)) { errs.push(`${p}: كائن`); return; }
    needStr(f, "label", p, errs);
    needStr(f, "value", p, errs);
    if (typeof f.label === "string" && f.label.length > 80) errs.push(`${p}: label أطول من 80`);
    if (typeof f.value === "string" && f.value.length > 160) errs.push(`${p}: value أطول من 160`);
  });
}

/** بطاقة واحدة → مصفوفة أخطاء (فارغة = صالحة). */
export function validateCard(card, path = "card") {
  if (!isObj(card)) return [`${path}: ليست كائنًا`];
  const errs = [];
  needStr(card, "id", path, errs);
  optOneOf(card, "tone", TONES, path, errs);
  needStr(card, "text", path, errs);
  optDate(card, "at", path, errs);
  optIso(card, "expires", path, errs);
  optIso(card, "due", path, errs);
  optOneOf(card, "priority", PRIORITIES, path, errs);
  optOneOf(card, "status", STATUSES, path, errs);
  optOneOf(card, "owner", OWNERS, path, errs);
  optStr(card, "cat", path, errs);
  optStr(card, "title", path, errs);
  if (card.title !== undefined && typeof card.title === "string" && card.title.length > 140) {
    errs.push(`${path}: title أطول من 140`);
  }
  validateFacts(card, path, errs);
  if (card.link !== undefined && !HTTPS_RE.test(String(card.link))) {
    errs.push(`${path}: link يجب أن يكون https://`);
  }
  return errs;
}

/** صفقة واحدة → مصفوفة أخطاء. */
export function validateDeal(deal, path = "deal") {
  if (!isObj(deal)) return [`${path}: ليست كائنًا`];
  const errs = [];
  needStr(deal, "id", path, errs);
  optOneOf(deal, "stage", DEAL_STAGES, path, errs);
  if (deal.stage === "closed" && !DEAL_RESULTS.includes(deal.result)) {
    errs.push(`${path}: stage=closed يتطلب result ∈ ${DEAL_RESULTS.join("|")}`);
  }
  if (deal.result !== undefined && deal.stage !== "closed") {
    errs.push(`${path}: result لا يظهر إلا مع stage=closed`);
  }
  optNum(deal, "expectedValue", path, errs);
  optDate(deal, "createdAt", path, errs);
  optIso(deal, "lastContact", path, errs);
  optStr(deal, "title", path, errs);
  if (deal.nextAction !== undefined) {
    const na = deal.nextAction;
    const p = `${path}.nextAction`;
    if (!isObj(na)) errs.push(`${p}: كائن`);
    else {
      needStr(na, "text", p, errs);
      optIso(na, "due", p, errs);
      optOneOf(na, "owner", OWNERS, p, errs);
    }
  }
  if (deal.history !== undefined) {
    if (!Array.isArray(deal.history)) errs.push(`${path}: history مصفوفة`);
    else deal.history.forEach((h, i) => {
      if (!isObj(h) || !isIso(h.at) || !DEAL_STAGES.includes(h.stage)) {
        errs.push(`${path}.history[${i}]: {at ISO, stage ∈ المراحل}`);
      }
    });
  }
  return errs;
}

function validateStats(stats, key, path, errs) {
  if (stats === undefined) return;
  if (!isObj(stats)) { errs.push(`${path}: ${key} كائن`); return; }
  for (const [k, v] of Object.entries(stats)) {
    if (!isNum(v)) errs.push(`${path}.${key}.${k} رقم مطلوب`);
  }
}

/** مستند brief كامل → مصفوفة أخطاء (فارغة = صالح). القارئ القديم مدعوم. */
export function validateBrief(doc) {
  if (!isObj(doc)) return ["brief: ليس كائنًا"];
  const errs = [];
  if (doc.schema !== 1) errs.push("brief: schema يجب أن يبقى1 (لا يُرفع إلا بتكسر القارئ القديم)");
  optIso(doc, "generated_at", "brief", errs);
  optDate(doc, "day", "brief", errs);
  optStr(doc, "headline", "brief", errs);
  validateStats(doc.stats, "stats", "brief", errs);
  if (!Array.isArray(doc.cards)) errs.push("brief: cards مصفوفة مطلوبة");
  else doc.cards.forEach((c, i) => errs.push(...validateCard(c, `cards[${i}]`)));
  if (doc.deals !== undefined) {
    if (!Array.isArray(doc.deals)) errs.push("brief: deals مصفوفة");
    else doc.deals.forEach((d, i) => errs.push(...validateDeal(d, `deals[${i}]`)));
  }
  validateStats(doc.metrics, "metrics", "brief", errs);
  if (doc.features !== undefined && !Array.isArray(doc.features)) errs.push("brief: features مصفوفة");
  return errs;
}
