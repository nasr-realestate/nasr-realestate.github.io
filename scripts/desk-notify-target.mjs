#!/usr/bin/env node
/**
 * desk-notify-target — يحدّد «البطاقة المتغيّرة فعليًا» ويبني حمولة إشعار المكتبة
 * من مصدر واحد (أمر عمليات مانوس 2026-12-05: إصلاح المسار من المصدر إلى البطاقة).
 *
 * قاعدة الاختيار (موثّقة — لا يُفترض أن الأولى هي الجديدة):
 *   المرشّحون = بطاقة جديدة (id غير موجودة قبل التشغيل) أو بطاقة عُدّل محتواها
 *   (أي حقل عمل من: text, tone, cat, priority, status, due, link, owner).
 *   expires وحدها طابع إدارة (تتجدد كل تشغيل) — تُتجاهل كما في بوابة التغيير PR8.
 *   الترتيب: الأولوية (urgent > high > كل ما عداهما) ثم الاستحقاق الأقرب
 *   (expires الأصغر أولًا؛ بلا expires في النهاية) ثم الأحدث at.
 *   بلا مرشّح → {card:null} ⇒ رابط المكتب العام (لا معرّف عشوائي أبدًا).
 *
 * الخصوصية (قبل بناء الحمولة): أي هيئة/بريد في نص البطاقة تُمحى من المقتطف
 * (دفاعًا عن شاشة القفل — القاعدة الأصلية تمنعها من الأصل).
 *
 * الاستعمال (سطر JSON واحد):
 *   node scripts/desk-notify-target.mjs <old-brief.json> <new-brief.json>
 *   node scripts/desk-notify-target.mjs --classify-create   ← يقرأ JSON الاستجابة من stdin
 * الاستيراد الاختباري:
 *   import { pickTargetCard, buildSnippet, notifyTitle, deepLink,
 *            parseCreateResponse, maskPrivate } from "./desk-notify-target.mjs"
 */

const DESK_BASE = "https://nasr-realestate.github.io/my-desk/";
/* الوجهة الشخصية (طلب المالك2026-12-06): ضغطة الإشعار تفتح صفحة رسالة
   عصرية خفيفة (صورة + بطاقة + أزرار بنصوصها) — لا مكتبي بفلاتره وبحثه.
   offer.html تقرأ البطاقة من المصدر العام المستقل assets/data/offer-cards.json
   عبر ?c=<id> (وبدون معرّف = آخرها) — القراران I23+I20 (2026-12-25): لا تُنشر my-desk/،
   والبطاقات الداخلية غير الموسومة "public": true لا تظهر في offer.html — لذلك
   إشعارها لا يحمل رابطًا عميقًا ?c= أبدًا ويهبط على الصفحة العامة بلا معرّف،
   والرابط العميق محفوظ للبطاقات العامة الموسومة فقط (isPublicCard). */
const OFFER_BASE = "https://nasr-realestate.github.io/offer.html";

/* حمايا شاشة القفل: أي تسلسل10+ رقم (موبالي مصري/دولي) + بريد — تُمحى ولا
   تُطبع. نماذج خطية بلا تراجع متعدد (SonarJS barrier S5852): التسلسل يُراقَب
   عبر replace + فحص طول، لا عبر تكرار مُتغيّر داخل النمط. */
function maskPrivate(text){
  let out = String(text == null ? "" : text);
  out = out.replace(/\d+/g, m => (m.length >= 10 ? "…" : m));
  out = out.replace(/[^@\s]{1,64}@[^@\s]{1,253}\.[A-Za-z]{2,10}/g, "…");
  return out;
}

/** مقتطف قصير من البطاقة نفسها (لا نصوص ثلاث بطاقات ولا عنوان عام): */
function buildSnippet(text, max = 140){
  const clean = maskPrivate(text).replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  const raw = sp > 40 ? cut.slice(0, sp) : cut;
  /* إزالة ما قبل الكلمة الأخيرة من نهاية القصّ فقط — بلا نمط مربوط بالبداية
     (كان /^…+/ يعيد الكلمة الأولى وحدها — أصل البلاغ I19): كل الكلمات
     تبقى حتى حد القصّ وتنتهي بعلامة حذف. */
  let end = raw.length;
  while (end > 0 && "،,-–— \t".includes(raw[end - 1])) end--;
  return raw.slice(0, end) + "…";
}

/* إيموجي التصنيف — «كلمات تعنى الفرصة» بطلب المالك2026-12-06 (رسالة من
   صديق لا عنوان نظام): طلب 🎯 · عرض 🏠 · تنبيه ⚠️ · فرصة ✨ · عاجل 🚨. */
const CAT_EMOJI = { "طلب": "🎯", "عرض": "🏠", "تنبيه": "⚠️", "فرصة": "✨" };

/** عنوان قصير صديقي من تصنيف/أولوية البطاقة — بلا اختراع ولا وعود: */
function notifyTitle(card){
  if (!card) return "📌 جديد من المكتب";
  const cat = String(card.cat || "").replace(/[\n\r"]/g, "").trim();
  const pri = String(card.priority || card.tone || "").trim();
  const emo = pri === "urgent" ? "🚨" : (CAT_EMOJI[cat] || "✨");
  const head = pri === "urgent"
    ? ("عاجل" + (cat ? " · " + cat : ""))
    : (cat || "فرصة جديدة");
  return (emo + " " + head).slice(0, 80);
}

/** رابط عميق متحقق من المعرّف فقط — وإلا الصفحة العامة (آخر رسالة): */
function deepLink(id){
  const s = String(id || "");
  const ok = /^[a-z0-9][a-z0-9-]{0,62}$/.test(s) && !/\d{7,}/.test(s);
  return ok ? OFFER_BASE + "?c=" + s : OFFER_BASE;
}

const GENERAL_URL = OFFER_BASE;

/* بطاقة عامة فقط تستحق رابطًا عميقًا — وسم صارم true كما في build-offer-cards
   (I20): غياب الوسم أو أي قيمة غير true تعني داخليًا ⇒ بلا ?c= أبدًا. */
function isPublicCard(card){
  return !!(card && card.public === true);
}

/* حقول المحتوى التي تعني «عملًا جديدًا» (مطابقة لبوابة التغيير PR8 داخل المقارنة) */
const CONTENT_FIELDS = ["text", "tone", "cat", "priority", "status", "due", "link", "owner"];
const PRIORITY_RANK = { urgent: 3, high: 2 };

function cardChanged(a, b){
  if (!a || !b) return true;
  return CONTENT_FIELDS.some(f => String(a[f] == null ? "" : a[f]) !== String(b[f] == null ? "" : b[f]));
}

function expiryMs(c){
  const t = Date.parse(String((c && c.expires) || ""));
  return Number.isFinite(t) ? t : Infinity;
}

function rank(c){
  return PRIORITY_RANK[String((c && c.priority) || "").trim().toLowerCase()] || 1;
}

/**
 * يُرجع {card, reason} — card=null يعني «لا بطاقة متغيّرة ⇒ وجهة عامة».
 * reason: "target" | "no_change" | "no_cards"
 */
function pickTargetCard(oldBrief, newBrief){
  const oldCards = Array.isArray(oldBrief && oldBrief.cards) ? oldBrief.cards : [];
  const newCards = Array.isArray(newBrief && newBrief.cards) ? newBrief.cards : [];
  if (!newCards.length) return { card: null, reason: "no_cards" };
  const oldById = new Map(oldCards.filter(c => c && c.id).map(c => [String(c.id), c]));
  const candidates = newCards.filter(c => c && c.id && (!oldById.has(String(c.id)) || cardChanged(oldById.get(String(c.id)), c)));
  if (!candidates.length) return { card: null, reason: "no_change" };
  candidates.sort((a, b) =>
    (rank(b) - rank(a)) ||
    (expiryMs(a) - expiryMs(b)) ||
    (String(b.at || "").localeCompare(String(a.at || "")))
  );
  return { card: candidates[0], reason: "target" };
}

function strList(v){
  if (Array.isArray(v)) return v.map(String);
  if (v) return [String(v)];
  return [];
}

/** تحليل استجابة POST create — «أُنشئت» ≠ «وصلت» ≠ «نُقرت»: */
function parseCreateResponse(obj){
  const o = obj && typeof obj === "object" ? obj : {};
  const errors = strList(o.errors);
  const warnings = strList(o.warnings);
  if (errors.length) return { result: "rejected_with_errors", id: o.id ? String(o.id) : "", errors, warnings };
  if (o.id && Number(o.recipients) === 0) return { result: "rejected_no_valid_subscriptions", id: String(o.id), errors: [], warnings };
  if (!o.id) return { result: "no_id", id: "", errors: [], warnings };
  return { result: "created", id: String(o.id), errors: [], warnings };
}

function buildPayload(oldBrief, newBrief){
  const { card, reason } = pickTargetCard(oldBrief, newBrief);
  if (!card){
    return { result: reason, id: "", title: notifyTitle(null),
      snippet: maskPrivate(String((newBrief && newBrief.headline) || "تحديث جديد في المكتبة")).slice(0, 140),
      url: GENERAL_URL };
  }
  const id = String(card.id);
  return { result: "target", id, title: notifyTitle(card),
    snippet: buildSnippet(card.text),
    url: isPublicCard(card) ? deepLink(id) : GENERAL_URL };
}

/* اختيار بطاقة بمعرّفها صراحة — «إرسال الإشعار من البطاقة نفسها» بعد
   استقرارها على الصفحة (طلب المالك2026-12-07: الإشعار لا يسبق بطاقته). */
function pickCardById(brief, id){
  const cards = Array.isArray(brief && brief.cards) ? brief.cards : [];
  return cards.find(c => c && String(c.id) === String(id)) || null;
}
function buildPayloadForCard(brief, id){
  const card = pickCardById(brief, id);
  if (!card) return null;
  const cid = String(card.id);
  return { result: "target", id: cid, title: notifyTitle(card),
    snippet: buildSnippet(card.text),
    url: isPublicCard(card) ? deepLink(cid) : GENERAL_URL };
}

/* ── CLI ── */
import { pathToFileURL } from "node:url";
import { resolve as resolvePath } from "node:path";
const isMain = !!(process.argv[1] && import.meta.url === pathToFileURL(resolvePath(process.argv[1])).href);
if (isMain && process.argv[2] === "--classify-create"){
  let raw = "";
  process.stdin.on("data", d => { raw += d; });
  process.stdin.on("end", () => {
    let obj = {};
    try { obj = JSON.parse(raw); } catch (e) { obj = {}; }
    const r = parseCreateResponse(obj);
    process.stdout.write([r.result, r.id, (r.errors || []).join(","), (r.warnings || []).join(",")].join("\t"));
  });
} else if (isMain && process.argv[2] === "--card"){
  const fs = await import("node:fs");
  const readJson = p => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return null; } };
  const brief = readJson(process.argv[4]);
  if (!brief){ console.error("brief unreadable: " + process.argv[4]); process.exit(1); }
  const payload = buildPayloadForCard(brief, process.argv[3]);
  if (!payload){ console.error("card not found: " + process.argv[3]); process.exit(1); }
  process.stdout.write(JSON.stringify(payload) + "\n");
} else if (isMain){
  const fs = await import("node:fs");
  const readJson = p => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return null; } };
  const oldP = process.argv[2], newP = process.argv[3];
  const newBrief = readJson(newP);
  if (!newBrief){ console.error("new brief unreadable: " + newP); process.exit(1); }
  /* ملف سابق مفقود (أول تشغيل): يُعامَل كلا سابق — بلا تغيير بطاقات */
  const oldBrief = (oldP && oldP !== newP) ? (readJson(oldP) || newBrief) : newBrief;
  process.stdout.write(JSON.stringify(buildPayload(oldBrief, newBrief)) + "\n");
}

export { DESK_BASE, GENERAL_URL, maskPrivate, buildSnippet, notifyTitle, deepLink,
  pickTargetCard, cardChanged, parseCreateResponse, buildPayload,
  pickCardById, buildPayloadForCard, isPublicCard };
