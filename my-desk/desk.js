"use strict";
/* مكتبي — ملخص اليوم. البيانات من brief.json (يولّده المشغّل يوميًا).
   «✓ إجراء» = وسم محلي على هذا الجهاز (لا يُشارك ولا يحذف البطاقة)؛
   التعاون مع الفريق عبر «📤 رسالة» (واتساب بقالب جاهز) و«➕ أدخل». */
const PIN_HASH = "de2f11b206c25f30eaff9309892f081b244a84e2fe65a9aa3b28436ebad57f00";
const UNLOCK_KEY = "mydesk_v1";
const TONES = { info:"#2563eb", good:"#16a34a", warn:"#d97706", urgent:"#dc2626" };
const REFRESH_MS = 5 * 60 * 1000;   /* جلب جديد كل 5 دقائق */
const TICK_MS = 30 * 1000;          /* فحص الظهور/الاختفاء كل 30 ثانية */
/* الحالة المشتركة عبر واتساب («واتساب هو الأساس»): زر «✓ إجراء» ينبثق داخل
   البطقة، ثم يفتح واتساب برسالة جاهزة — والمرسل تُعرف هويته من واتساب نفسه. */
const WA_ACTIONS = ["تم الرد", "تم التواصل", "جاهز للإرسال", "ملغي"];
/* قوالب واتساب حسب نوع البطاقة — جاهزة، احترافية، قصيرة، مباشرة.
   {t} = نص البطاقة؛ يُضاف رابطها تلقائيًّا إن وُجد. */
const CHIP_TEMPLATES = {
  /* عرض (بيع/إيجار): من يرى العرض يطلب التفاصيل/المعاينة */
  offer: [
    ["📎 أرسل التفاصيل", "أرسل لي التفاصيل كاملة لـ«{t}» من فضلك."],
    ["📅 أرتب معاينة", "أرغب في ترتيب معاينة لـ«{t}» — متى يناسبك؟"],
    ["✅ مهتم", "مهتم بـ«{t}» — أرجو تأكيد التوافر والسعر."],
  ],
  /* طلب (طلب عميل/بحث): صاحب العرض يشارك أو يطلب التفاصيل */
  request: [
    ["🙋 لدي عرض مناسب", "لدي عرض مناسب بخصوص: {t}"],
    ["📩 أرسل التفاصيل", "أرجو إرسال تفاصيل الطلب كاملًا: {t}"],
    ["🔄 سأتابع", "سأتابع هذا الطلب وأبلغك بالتحديث: {t}"],
  ],
};
const CAT_KIND = {
  "عرض": "offer", "بيع": "offer", "إيجار": "offer",
  "طلب": "request", "بحث": "request", "بحث عن شقة": "request",
};
/* بلا تصنيف → شرائح حالة الفريق الأربع (السلوك القديم) */
function chipSetFor(cat){
  const kind = CAT_KIND[String(cat || "").trim()];
  if (kind) return CHIP_TEMPLATES[kind];
  return WA_ACTIONS.map(a => [a, "✅ " + a + "\n{t}"]);
}
/* وجهة الإجراءات: رقم المكتب الثانوي — المخصّص لهذه الغاية وحدها (زوّدني
   به المالك2026-12-02). فتح مباشر للمحادثة بلا قائمة اختيار. */
const WA_TARGET = "201133548289";

/* ── PR5: توقيت صريح + حالة إجراء محلية (جهاز واحد — لا مشاركة) ── */
const CAIRO_TZ = "Africa/Cairo";          /* كل التواريخ تُعرض بتوقيت القاهرة صراحة */
const ACTIONS_KEY = "mydesk_actions_v1";  /* localStorage: معرّفات وُسمت محليًا (لا محتوى بطاقات) */
const PRI_LABELS = { urgent:"عاجل", high:"مرتفع", normal:"عادي" };
const OWNER_LABELS = { office:"المكتب", owner:"المالك", colleague:"زميل" };
const STATUS_LABELS = { active:"جارٍ", done:"تم" };
/* السجلات المُهيكلة فقط — لا استنتاج من نص حر أبدًا */
const STAGE_ORDER = ["new", "interested", "viewing", "offer_negotiation", "closed"];
const STAGE_LABELS = { new:"جديد", interested:"مهتم", viewing:"معاينة",
  offer_negotiation:"تفاوض عرض", closed:"مغلق" };
const RESULT_LABELS = { sold:"مباع", deferred:"مؤجل", cancelled:"ملغى" };
/* مفاتيح ممنوعة: صفقة تحمل أيًا منها لا تُعرض أبدًا (لا اسم ولا هاتف ولا CRM) */
const IDENTITY_KEYS = ["phone", "client", "clientName", "client_name",
  "crmId", "crm_id", "whatsapp", "customer"];

let BRIEF = null;
let LAST_CARDS = [];        /* آخر قائمة معروضة — لربط شرائح الإجراء ببطاقتها */

async function sha256Hex(text){
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,"0")).join("");
}
/* جدول أولياء SHA-256 (H وK): 64 عنصرًا من غربلة الأعداد — مُستخرجًا من
   الدالة الرئيسية حتى يبقى تعقيدها تحت السقف، والناتج مطابق للحرف
   (مُتحقَّق منه في الاختبارات ضد node:crypto). */
function sha256Schedule(){
  const mp = Math.pow, mw = mp(2, 32);
  const hash = [], k = [];
  const composite = {};
  let candidate = 2;
  for (let idx = 0; idx < 64; idx++){
    while (composite[candidate]) candidate++;
    for (let i = 0; i < 313; i += candidate) composite[i] = candidate;
    hash[idx] = (mp(candidate, 0.5) * mw) | 0;
    k[idx] = (mp(candidate, 1 / 3) * mw) | 0;
    candidate++;
  }
  return { hash, k, mw };
}

/* تعبئة الرسالة إلى كلمات 32-بت — مُستخرجًا كذلك للتعقيد.
   يتوقف بـnull عند حرف غير ASCII تمامًا كما في الأصل. */
function sha256Words(ascii, bitLen, mw){
  const words = [];
  ascii += "\x80";
  while (ascii.length % 64 - 56) ascii += "\x00";
  for (let i = 0; i < ascii.length; i++){
    const j = ascii.charCodeAt(i);
    if (j >> 8) return null; /* ASCII فقط */
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (bitLen / mw) | 0;
  words[words.length] = bitLen;
  return words;
}

/* بديل خالص لـSHA-256: يعمل لو غاب crypto.subtle (سياق غير آمن أو متصفح قديم)
   — نفس الناتج بالحرف. (تنفيذ معادَل أبيض/أزرق، مُتحقَّق منه ضد node:crypto.) */
function sha256Fallback(ascii){
  function rr(v, a){ return (v >>> a) | (v << (32 - a)); }
  let result = "";
  const bitLen = ascii.length * 8;
  /* المصفوفتان منفصلتان عن كل استدعاء (لا تخزين عبر الاستدعاءات) — درس النسخة
     المخزَّنة المُتلفة بالـsplice في الاستدعاء الأول موثّق في تاريخ الاختبارات. */
  const { hash, k, mw } = sha256Schedule();
  const words = sha256Words(ascii, bitLen, mw);
  if (words === null) return null;
  for (let j = 0; j < words.length;){
    const w = words.slice(j, j + 16);
    j += 16;
    const old = hash.slice();
    for (let i = 0; i < 64; i++){
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      if (i >= 16){
        w[i] = (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3))
          + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0;
      }
      const t1 = hash[7]
        + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25))
        + ((e & hash[5]) ^ (~e & hash[6]))
        + k[i]
        + w[i];
      const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.splice(0, 8, ...( [ (t1 + t2) | 0 ].concat(hash.slice(0, 7)) ));
      hash[4] = (hash[4] + t1) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
  }
  for (let i = 0; i < 8; i++){
    for (let j = 3; j >= 0; j--){
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}
/* تطبيع المدخل: أرقام عربية-هندية (٥٦٦٦) وفارسية (۵۶۶۶) وعريضة (５６６６)
   إلى لاتينية + إزالة الفراغات وعلامات الاتجاه */
function normalizePin(v){
  return String(v == null ? "" : v)
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[０-９]/g, d => String(d.charCodeAt(0) - 0xFF10))
    .replace(/[\s\u200E\u200F\uFEFF]+/g, "")
    .replace(/[^\d]/g, "");
}
async function pinHash(pin){
  const s = "mydesk:" + pin;
  if (typeof crypto !== "undefined" && crypto.subtle && crypto.subtle.digest){
    try{ return await sha256Hex(s); }
    catch(e){ /* يسقط إلى البديل */ }
  }
  return sha256Fallback(s);
}

/* ── القفل ── */
function showLock(){
  document.getElementById("lock").hidden = false;
  document.getElementById("app").hidden = true;
}
function unlockOk(){
  try{ localStorage.setItem(UNLOCK_KEY, "1"); }catch(e){}
  document.getElementById("lock").hidden = true;
  document.getElementById("app").hidden = false;
  boot();
}
function lockError(msg){
  const card = document.getElementById("lockCard");
  document.getElementById("err").textContent = msg;
  card.classList.remove("shake");
  /* قراءة التدفق مقصودة: تُلغي ثم تُعيد تشغيل حركة الاهتزاز */
  // eslint-disable-next-line sonarjs/void-use
  void card.offsetWidth;
  card.classList.add("shake");
  pinBuf = "";
  renderDots();
}
async function tryUnlock(){
  try{
    const raw = pinBuf;
    const norm = normalizePin(raw);
    if (!raw.trim()){ lockError("أدخل الرمز"); return; }
    /* يُجرَّب المدخل كما هو ثم بعد التطبيع — يغطي أي اختلاف في اللوحة */
    const candidates = Array.from(new Set([raw.trim(), norm]));
    for (const c of candidates){
      if (c && (await pinHash(c)) === PIN_HASH){ unlockOk(); return; }
    }
    if (norm.length === 0){
      lockError("استخدم أرقامًا فقط (0-9)");
    } else if (norm.length !== 4){
      lockError(`أدخل 4 أرقام (تم استلام ${norm.length})`);
    } else {
      lockError("رمز غير صحيح");
    }
  }catch(e){
    console.debug("mydesk unlock:", e); /* تفاصيل المطوّر في الكونسول فقط — رسالة lockError تكفي المستخدم */
    lockError("تعذّر فتح الرمز — أعد المحاولة");
  }
}
/* ── لوحة الأرقام داخل الصفحة: القيمة من الضغطات فقط، لا لوحة مفاتيح النظام ── */
let pinBuf = "";
function renderDots(){
  document.querySelectorAll("#dots i").forEach((el, i) => {
    el.classList.toggle("on", i < pinBuf.length);
  });
}
document.getElementById("pad").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-d]");
  if (!b) return;
  document.getElementById("err").textContent = "";
  const d = b.getAttribute("data-d");
  if (d === "del"){ pinBuf = pinBuf.slice(0, -1); renderDots(); return; }
  if (pinBuf.length >= 4) return;
  pinBuf += d;
  renderDots();
  if (pinBuf.length === 4) tryUnlock();   /* تجربة فورية مع الرابعة */
});
document.getElementById("unlockBtn").addEventListener("click", tryUnlock);

/* ── أدوات — كل العرض بتوقيت القاهرة صريحًا (لا يعتمد على منطقة الجهاز) ── */
function cairoNow(){ return new Date(Date.now()); }   /* لحظة مطلقة — المقارنات بها صحيحة في أي منطقة */
/* مفتاح يوم القاهرة (YYYY-MM-DD): حدود «اليوم» بتوقيت القاهرة لا بتوقيت الجهاز */
function dayKey(d){
  return new Intl.DateTimeFormat("en-CA", { timeZone: CAIRO_TZ,
    year:"numeric", month:"2-digit", day:"2-digit" }).format(d);
}
function fmtTime(iso){
  try{
    return new Date(iso).toLocaleTimeString("ar-EG-u-nu-latn",
      { hour:"2-digit", minute:"2-digit", timeZone: CAIRO_TZ });
  }catch(e){ return ""; }
}
function fmtDate(d){
  try{
    return d.toLocaleDateString("ar-EG-u-nu-latn",
      { weekday:"long", day:"numeric", month:"long", timeZone: CAIRO_TZ });
  }catch(e){ return ""; }
}
function visible(card, now){
  const t = now.getTime();
  if (card.due && t < new Date(card.due).getTime()) return false;      /* قبل موعده: مخفي */
  if (card.expires && t > new Date(card.expires).getTime()) return false; /* بعد وقته: اختفى */
  return true;
}

/* ── PR5: مفاتيح وبحث وفلاتر وتسلسل (دوال نقية تُختبر في Node) ── */
function cardKey(c){
  /* المعرّف أولاً؛ وبديل مشتق من المحتوى يبقى ثابتًا ما دامت البطاقة نفسها */
  if (c && c.id) return String(c.id);
  const t = c && c.text ? String(c.text) : "";
  return "k-" + (c && c.at ? c.at : "") + "-" + t.slice(0, 48);
}
function loadActions(){
  try{ return JSON.parse(localStorage.getItem(ACTIONS_KEY) || "{}") || {}; }
  catch(e){ return {}; }
}
function saveActions(map){
  try{ localStorage.setItem(ACTIONS_KEY, JSON.stringify(map)); }
  catch(e){ /* وضع خاص: نتجاهله — لا يُكتب شيء في أي مكان آخر */ }
}
/* تبديل نقي: يعيد خريطة جديدة — لا يمسّ البطاقات ولا يحذفها أبدًا */
function toggleAction(map, key){
  const out = Object.assign({}, map);
  if (out[key]) delete out[key]; else out[key] = "done";
  return out;
}
function readFilters(){
  const g = id => { const el = document.getElementById(id); return el ? el.value : ""; };
  return { q:(g("q") || "").trim(), cat:g("fCat"), pri:g("fPri"), stat:g("fStat"), day:g("fDay") };
}
function filtersActive(f){
  return !!(f && (f.q || f.cat || f.pri || f.stat || f.day));
}
function clearFilters(){
  ["q","fCat","fPri","fStat","fDay"].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = "";
  });
  const b = document.getElementById("clearF"); if (b) b.hidden = true;
}
/* فلترة نقية — مقسّمة لوحدات صغيرة تبقى كلها تحت سقف التعقيد */
function normAr(s){
  return String(s || "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه")
    .replace(/\s+/g, " ").toLowerCase();
}
function matchesQuery(c, nk, norm){
  if (!nk) return true;
  return norm(String(c.text || "") + " " + String(c.cat || "")).includes(nk);
}
function dayMatch(c, f, todayK, weekK){
  if (!f.day) return true;
  if (f.day === "none") return !c.due;
  if (!c.due) return false;
  const dk = dayKey(new Date(c.due));
  if (f.day === "today") return dk <= todayK;
  if (f.day === "week") return dk <= weekK;
  return true;
}
function cardMatches(c, f, nk, norm, todayK, weekK, actions){
  if (!matchesQuery(c, nk, norm)) return false;
  if (f.cat && String(c.cat || "") !== f.cat) return false;
  if (f.pri && String(c.priority || "normal") !== f.pri) return false;
  if (f.stat){
    const done = !!actions[cardKey(c)];
    if (f.stat === "done" && !done) return false;
    if (f.stat === "active" && done) return false;
  }
  return dayMatch(c, f, todayK, weekK);
}
function filterCards(cards, f, now, actions){
  const q = String((f && f.q) || "").trim();
  const norm = normAr;
  const nk = norm(q);
  const todayK = dayKey(now), weekK = dayKey(new Date(now.getTime() + 7 * 86400000));
  return (cards || []).filter(c => cardMatches(c, f, nk, norm, todayK, weekK, actions || {}));
}
/* تسلسل الشاشة: «الآن» (مستحق اليوم أو متأخر أو عاجل) ← إجراءات اليوم */
function sectionize(cards, now){
  const todayK = dayKey(now);
  const nowSec = [], laterSec = [];
  for (const c of cards){
    const dueK = c.due ? dayKey(new Date(c.due)) : null;
    const urgent = c.priority === "urgent" || c.tone === "urgent";
    if ((dueK && dueK <= todayK) || urgent) nowSec.push(c);
    else laterSec.push(c);
  }
  return [
    { key:"now", title:"الآن", cards:nowSec },
    { key:"today", title:"إجراءات اليوم", cards:laterSec },
  ];
}

/* ── العرض ── */
/* شرائح الحالة أعلى البطاقة — من الحقول المُهيكلة وحدها */
function metaHtml(c, done){
  const meta = [];
  if (c.priority && PRI_LABELS[c.priority])
    meta.push(`<span class="pri pri-${escapeHtml(String(c.priority))}">${PRI_LABELS[c.priority]}</span>`);
  if (done) meta.push(`<span class="pri st-done">✓ تم محليًا</span>`);
  else if (c.status && STATUS_LABELS[c.status])
    meta.push(`<span class="pri st-active">${STATUS_LABELS[c.status]}</span>`);
  if (c.owner && OWNER_LABELS[c.owner])
    meta.push(`<span class="own">مسؤول: ${OWNER_LABELS[c.owner]}</span>`);
  if (c.due) meta.push(`<span class="badge">⏰ من ${fmtTime(c.due)}</span>`);
  if (c.expires && !ARCHIVE) meta.push(`<span class="badge">ينتهي ${fmtTime(c.expires)}</span>`);
  if (c.source === "agent") meta.push(`<span class="badge">من الوكيل</span>`);
  else if (c.source === "repo") meta.push(`<span class="badge">من المستودع</span>`);
  else if (c.source === "crm") meta.push(`<span class="badge">من القاعدة</span>`);
  if (c.at) meta.push(`<span class="badge">${escapeHtml(c.at)}</span>`);
  return meta.length ? `<div class="meta">${meta.join("")}</div>` : "";
}
function cardHtml(c, i, actions){
  const tone = TONES[c.tone] || TONES.info;
  const done = !!actions[cardKey(c)];
  /* تصرف البطاقة: الرابط ثانوي · «✓ إجراء» محلي · «📤 رسالة» تعاون واتساب */
  const url = cardUrl(c);
  const row = [];
  if (url) row.push(`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">فتح ↗</a>`);
  row.push(`<button type="button" class="act-btn${done ? " is-done" : ""}" data-act="${i}" aria-pressed="${done}">${done ? "✓ تم محليًا" : "✓ إجراء"}</button>`);
  row.push(`<button type="button" class="wa-btn" data-wa="${i}">📤 رسالة</button>`);
  const pill = c.cat ? `<span class="cat-pill">${escapeHtml(c.cat)}</span>` : "";
  return `<div class="card${done ? " done" : ""}" style="--tone:${tone}" data-key="${escapeHtml(cardKey(c))}">
    <span class="dot"></span>
    <div class="txt">${pill}${escapeHtml(c.text)}
      ${metaHtml(c, done)}
      <div class="actions">${row.join("")}</div>
    </div></div>`;
}
/* الصفقات: من السجلات المُهيكلة (deals[]) وحدها — لا مرحلة تُقرأ من نص حر */
function isIsoLite(s){ return typeof s === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s); }
/* بوابة عرض تطابق قواعد desk-schema.validateDeal (دفاعًا في العرض أيضًا) —
   مقسّمة لبوابات صغيرة تبقى كلها تحت سقف التعقيد */
function dealShapeOk(d){
  if (typeof d.id !== "string" || !d.id) return false;
  if (d.stage !== undefined && !STAGE_ORDER.includes(d.stage)) return false;
  if (d.stage === "closed" && !RESULT_LABELS[d.result]) return false;
  if (d.result !== undefined && d.stage !== "closed") return false;
  return true;
}
function nextActionOk(na){
  if (!na || typeof na !== "object" || typeof na.text !== "string") return false;
  if (na.due !== undefined && !isIsoLite(na.due)) return false;
  if (na.owner !== undefined && !OWNER_LABELS[na.owner]) return false;
  return true;
}
function historyOk(h){
  if (!Array.isArray(h)) return false;
  for (const e of h)
    if (!e || typeof e !== "object" || !isIsoLite(e.at) || !STAGE_ORDER.includes(e.stage)) return false;
  return true;
}
function dealOk(d){
  if (!d || typeof d !== "object") return false;
  if (!dealShapeOk(d)) return false;
  if (d.nextAction !== undefined && !nextActionOk(d.nextAction)) return false;
  if (d.history !== undefined && !historyOk(d.history)) return false;
  for (const k of IDENTITY_KEYS) if (d[k] !== undefined) return false;
  return true;
}
/* شريط تسلسل المراحل — الترتيب ثابت في البنية لا في العرض */
function dealRailHtml(d){
  const cur = Math.max(0, STAGE_ORDER.indexOf(d.stage || "new"));
  const steps = STAGE_ORDER.map((s, i) =>
    `<span class="deal-step${i < cur ? " done" : ""}${i === cur ? " on" : ""}">${STAGE_LABELS[s]}</span>`);
  return `<div class="deal-steps" aria-label="تسلسل المراحل">${steps.join("")}</div>`;
}
function dealNextHtml(d){
  if (!d.nextAction || !d.nextAction.text) return "";
  const due = d.nextAction.due ? " · " + fmtTime(d.nextAction.due) : "";
  const own = d.nextAction.owner
    ? " · " + (OWNER_LABELS[d.nextAction.owner] || escapeHtml(String(d.nextAction.owner))) : "";
  return `<div class="deal-next">التالي: ${escapeHtml(String(d.nextAction.text))}${due}${own}</div>`;
}
function dealHistHtml(d){
  const h = Array.isArray(d.history) && d.history.length ? d.history[d.history.length - 1] : null;
  if (!h) return "";
  return `<div class="deal-hist">آخر تحديث ${fmtTime(h.at)} · ${STAGE_LABELS[h.stage] || escapeHtml(String(h.stage))}</div>`;
}
function dealsHtml(deals){
  if (!deals.length) return "";
  return `<div class="sec-head">🧭 الصفقات<span class="sec-count">${deals.length}</span></div>
    <div class="cards">${deals.map(d => {
      const res = d.result
        ? `<span class="deal-result">${RESULT_LABELS[d.result] || escapeHtml(String(d.result))}</span>` : "";
      return `<div class="card deal" style="--tone:#0f172a">
        <span class="dot"></span>
        <div class="txt">${dealRailHtml(d)}
          <div class="deal-title">${escapeHtml(String(d.title || ""))}</div>${res}
          ${dealNextHtml(d)}${dealHistHtml(d)}</div></div>`;
    }).join("")}</div>`;
}
/* خيارات «الفئة» من البيانات الحالية — مع الحفاظ على الاختيار الحالي */
function syncCatOptions(base){
  const catSel = document.getElementById("fCat");
  if (!catSel) return;
  const cats = Array.from(new Set(base.map(c => String(c.cat || "").trim()).filter(Boolean)));
  const cur = catSel.value;
  catSel.innerHTML = `<option value="">الفئة: الكل</option>` +
    cats.map(c => `<option value="${escapeHtml(c)}"${c === cur ? " selected" : ""}>${escapeHtml(c)}</option>`).join("");
  if (cur && !cats.includes(cur)) catSel.value = "";
}
/* حالة فارغة مفيدة: مفلترة ← مخرج؛ لا شيء أصلًا ← رسالة عامة */
function emptyStateHtml(f){
  if (filtersActive(f)){
    return `<div class="empty">لا نتائج مطابقة للبحث أو الفلاتر 🔎<br>
      <span style="font-size:12.5px">جرّب كلمة أقصر أو امسح الفلاتر</span><br>
      <button type="button" id="emptyReset">مسح الفلاتر</button></div>`;
  }
  return `<div class="empty">لا توجد تحديثات سارية الآن ✨<br>
    <span style="font-size:12.5px">كل بطاقة تظهر في وقتها ثم تختفي وحدها</span></div>`;
}
function render(){
  const now = cairoNow();
  document.getElementById("date").textContent = fmtDate(now);
  if (!BRIEF) return;

  const s = BRIEF.stats || {};
  const chips = [
    { lbl:"عملاءك الآن", val:s.clients,           tone:TONES.info  },
    { lbl:"عقاراتك",     val:s.properties,        tone:TONES.good  },
    { lbl:"محادثات اليوم", val:s.conversations_today, tone:"#7c3aed" },
    { lbl:"رسائل اليوم", val:s.messages_today,    tone:TONES.warn  },
  ];
  document.getElementById("stats").innerHTML = chips.map(c => `
    <div class="stat" style="--tone:${c.tone}">
      <div class="num">${(c.val === null || c.val === undefined) ? "—" : c.val}</div>
      <div class="lbl">${c.lbl}</div>
    </div>`).join("");

  const h = document.getElementById("headline");
  if (BRIEF.headline){ h.textContent = BRIEF.headline; h.hidden = false; }
  else h.hidden = true;

  const actions = loadActions();
  const base = ARCHIVE
    ? (ARCHIVE.cards || [])            /* الأرشيف: كل بطاقات اليوم كما كانت */
    : (BRIEF.cards || []).filter(c => visible(c, now));
  /* خيارات الفئة تُبنى من البيانات الحالية مع الحفاظ على الاختيار */
  syncCatOptions(base);
  const f = readFilters();
  const cards = filterCards(base, f, now, actions);
  const box = document.getElementById("cards");
  const deals = (!ARCHIVE && Array.isArray(BRIEF.deals) && BRIEF.deals.length)
    ? BRIEF.deals.filter(dealOk) : [];   /* ما لا يجتاز التحقق لا يُعرض */
  if (!cards.length && !deals.length){
    box.innerHTML = emptyStateHtml(f);
  } else {
    const idxOf = new Map(cards.map((c, i) => [c, i]));
    const secs = sectionize(cards, now).filter(x => x.cards.length);
    box.innerHTML = secs.map(x => `
      <div class="sec-head${x.key === "now" ? " now" : ""}">${x.key === "now" ? "⚡" : "📋"}
        ${x.title}<span class="sec-count">${x.cards.length}</span></div>
      <div class="cards">${x.cards.map(c => cardHtml(c, idxOf.get(c), actions)).join("")}</div>
    `).join("") + dealsHtml(deals);
  }

  LAST_CARDS = cards;
  const gen = BRIEF.generated_at ? fmtTime(BRIEF.generated_at) : "—";
  document.getElementById("foot").innerHTML =
    `<span class="live"></span> يتجدد تلقائيًا · آخر تحديث ${gen}<br>
     مساحة الفريق: عروض وطلبات ومحادثات سمسار طلبك — التفاصيل لمن يملك الرمز<br>
     تُخفي البطاقة تلقائيًا بعد انتهاء وقتها · «✓ إجراء» وسم محلي على جهازك، و«📤 رسالة» تعاون الفريق`;
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, m =>
    ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
}

/* ── مساحة الفريق: الحالة المشتركة (واتساب) + الروابط + أرشيف التقارير ── */
let ARCHIVE = null;              /* null = اليوم (brief الحيّ)؛ كائن = تقرير مؤرشف */

/* فتح واتساب برسالة الحالة جاهزة — والمرسل تُعرف هويته من واتساب نفسه،
   فلا اسم يُكتب ولا حساب يُختار ولا جدول يُفتح. */
function waSend(ci, template){
  const c = LAST_CARDS[ci];
  if (!c) return;
  let msg = String(template || "").replace(/\{t\}/g, String(c.text || "").trim());
  const url = cardUrl(c);
  if (url) msg += "\n" + url;
  window.open("https://wa.me/" + WA_TARGET + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
  toast("📤 فُتحت محادثة المكتب برسالة جاهزة — اضغط إرسال فقط.");
}
let toastTimer = null;
function toast(msg){
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
}
function cardUrl(c){
  const raw = c.link || (String(c.text || "").match(/https?:\/\/[^\s<>"']+/) || [])[0];
  if (!raw) return null;
  if (!/^https?:\/\//.test(raw)) return null;
  let out = raw;
  while (/[.,؛)]$/.test(out)) out = out.slice(0, -1);
  return out;
}
function fmtDayLabel(ds){
  const todayK = dayKey(cairoNow());
  if (ds === todayK) return "اليوم";
  /* فرق الأيام عبر مفتاحين مبنيين على مفاتيح القاهرة — بلا منتصف ليل الجهاز */
  const a = Date.parse(ds + "T00:00:00Z"), b = Date.parse(todayK + "T00:00:00Z");
  const diff = Math.round((b - a) / 86400000);
  if (diff === 1) return "أمس";
  if (diff === 2) return "أول أمس";
  try{
    return new Date(ds + "T00:00:00Z").toLocaleDateString("ar-EG-u-nu-latn",
      { weekday:"short", day:"numeric", month:"short", timeZone: CAIRO_TZ });
  }catch(e){ return ds; }
}
async function loadReportsIndex(){
  try{
    const r = await fetch("reports/index.json", { cache:"no-store" });
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    const todayK = dayKey(cairoNow());
    const days = (data.days || []).filter(ds => ds !== todayK).slice(0, 6);
    const box = document.getElementById("rpChips");
    const sec = document.getElementById("reports");
    if (!days.length){ sec.hidden = true; return; }
    sec.hidden = false;
    box.innerHTML = days.map(ds =>
      `<button type="button" class="rp-chip" data-day="${ds}">${fmtDayLabel(ds)}</button>`).join("");
  }catch(e){ /* بلا فهرس: الصفحة تعمل بلا شريط التقارير */ }
}
async function openReport(ds){
  try{
    const r = await fetch(`reports/${ds}.json`, { cache:"no-store" });
    if (!r.ok) throw new Error(r.status);
    ARCHIVE = await r.json();
    document.getElementById("archTitle").textContent = `📋 تقرير ${fmtDayLabel(ds)} — ${ds}`;
    document.getElementById("archBanner").hidden = false;
    document.getElementById("headline").hidden = true;
    document.querySelectorAll(".rp-chip").forEach(b => b.classList.toggle("on", b.dataset.day === ds));
    render();
    document.getElementById("cards").scrollIntoView({ behavior:"smooth", block:"start" });
  }catch(e){ /* تقرير مفقود — تجاهله بهدوء */ }
}
function backToToday(){
  ARCHIVE = null;
  document.getElementById("archBanner").hidden = true;
  document.querySelectorAll(".rp-chip").forEach(b => b.classList.remove("on"));
  if (BRIEF && BRIEF.headline) document.getElementById("headline").hidden = false;
  render();
}
document.getElementById("archBack").addEventListener("click", backToToday);
document.getElementById("rpChips").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-day]");
  if (b) openReport(b.getAttribute("data-day"));
});
/* تعاون الزملاء: زميل يملك عرضًا أو سمع بطلب عميل ← أرسله للمكتب بقالب جاهز */
document.getElementById("addBtn").addEventListener("click", () => {
  window.open("https://wa.me/" + WA_TARGET + "?text=" + encodeURIComponent(
    "👋 تعاون بين زملاء العقارات — أريد إدخال هذا إلى المكتب:\n(اكتب هنا عرضك أو طلب عميلك)"),
    "_blank", "noopener");
  toast("📤 فُتحت محادثة المكتب — اكتب عرضك أو طلبك وأرسل.");
});
document.getElementById("cards").addEventListener("click", (e) => {
  /* حالة فارغة مفلترة: زر مسح داخل اللوحة نفسها */
  if (e.target.closest("#emptyReset")){ clearFilters(); render(); return; }
  /* شرائح واتساب داخل البطقة (زر «📤 رسالة») — تبقى كما كانت */
  const chip = e.target.closest("button[data-msg]");
  if (chip){
    waSend(+chip.dataset.ci, chip.getAttribute("data-msg"));
    render(); /* يعيد صف البطاقة إلى أزرارها */
    return;
  }
  if (e.target.closest("button[data-close]")){ render(); return; }
  /* «✓ إجراء» = وسم محلي على هذا الجهاز — يُضاف ويُزال، البطاقة لا تُحذف أبدًا */
  const a = e.target.closest("button[data-act]");
  if (a){
    const c = LAST_CARDS[+a.dataset.act];
    if (!c) return;
    const key = cardKey(c);
    const map = toggleAction(loadActions(), key);
    saveActions(map);
    toast(map[key]
      ? "✓ حُفظ الوسم محليًا على هذا الجهاز — غير متزامن مع أجهزة أخرى."
      : "أُزيل الوسم المحلي من هذا الجهاز.");
    render();
    return;
  }
  const w = e.target.closest("button[data-wa]");
  if (w){
    const first = LAST_CARDS[+w.dataset.wa];
    if (!first) return;
    /* انبثاق شرائح حسب نوع البطاقة — قوالب جاهزة قصيرة مباشرة (اطلب/شارك/تابع) */
    const chips = chipSetFor(first.cat).map(([label, tpl]) =>
      `<button type="button" class="chip" data-ci="${+w.dataset.wa}" data-msg="${escapeHtml(tpl)}">${escapeHtml(label)}</button>`
    );
    w.parentElement.innerHTML = chips.join("") +
      `<button type="button" class="chip chip-x" data-close>✕</button>`;
  }
});
/* ── PR5: البحث والفلاتر (إعادة رسم لحظية) ── */
["q","fCat","fPri","fStat","fDay"].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("input", () => {
    const b = document.getElementById("clearF");
    if (b) b.hidden = !filtersActive(readFilters());
    render();
  });
});
document.getElementById("clearF").addEventListener("click", () => { clearFilters(); render(); });
/* تغيّر الوجهة (لصق رابط/تعديل) — يُوجَّه إذا كانت البيانات حاضرة */
window.addEventListener("hashchange", () => { if (BRIEF) routeFromHash(); });

/* ── PR8: رابط عميق #card-<id> — يمرّ بالقفل ثم يُوجَّه بعد تحميل البيانات ──
   المعرّف يُتحقق منه: [a-z0-9-] فقط وبلا سلسلة أرقام7+ — لا هاتف ولا اسم
   ولا CRM يمكن أن يدخل الرابط أبدًا. */
const CARD_HASH_RE = /^#card-([a-z0-9][a-z0-9-]{0,62})$/;
function parseCardHash(hash){
  const m = CARD_HASH_RE.exec(String(hash || ""));
  if (!m) return null;
  const id = m[1];
  if (/\d{7,}/.test(id)) return null;
  return id;
}
/* قرار التوجيه (نقي — يُختبَر بلا متصفح): أين يقود الرابط العميق فعليًا.
   archive    = بطاقة غائبة من الملخص الحيّ أو منتهية → شريط السجل (الأرشيف)
   clear_filters = البطاقة موجودة وسارية لكن فلاتر البحث تخفيها → تُمسح ثم تُعرض
   scroll     = البطاقة معروضة → لفّ ووميض    hidden     = غير معروضة رغم سريانها (حالة نادرة) → رسالة صريحة */
function planDeepLink(s){
  if (!s.inBrief || !s.visibleNow) return "archive";
  if (s.elFound) return "scroll";
  if (s.filtersOn) return "clear_filters";
  return "hidden";
}
function filtersCurrentlyOn(){
  return (typeof filtersActive === "function" && typeof readFilters === "function")
    && filtersActive(readFilters());
}
/* مسار مفهوم إلى الأرشيف: حالة مُفسَّرة + توجيه إلى شريط السجل */
function announceArchive(inBrief){
  toast(inBrief
    ? "البطاقة المطلوبة ليست سارية الآن — تصفّح السجل من شريط التقارير."
    : "لم نجد البطاقة المطلوبة — قد تكون انتهت أو تغيّرت. تصفّح السجل من شريط التقارير.");
  if (typeof document.getElementById === "function"){
    const rep = document.getElementById("reports");
    if (rep && !rep.hidden && typeof rep.scrollIntoView === "function")
      rep.scrollIntoView({ behavior:"smooth", block:"start" });
  }
}
function routeFromHash(){
  const id = parseCardHash(location.hash);
  if (!id || !BRIEF) return false;
  const c = (BRIEF.cards || []).find(x => x && String(x.id || "") === id);
  const inBrief = !!c;
  const visibleNow = inBrief && visible(c, cairoNow());
  let el = document.querySelector('.card[data-key="' + id + '"]');
  const plan = planDeepLink({ inBrief, visibleNow, elFound: !!el, filtersOn: filtersCurrentlyOn() });
  if (plan === "archive"){ announceArchive(inBrief); return true; }
  if (plan === "clear_filters"){
    /* فلاتر تخفي البطاقة: تُمسح فورًا ثم يُعاد البحث — لا صمت ولا بطاقة بديلة */
    if (typeof clearFilters === "function") clearFilters();
    if (typeof render === "function") render();
    el = document.querySelector('.card[data-key="' + id + '"]');
  }
  if (!el){ toast("البطاقة المطلوبة ليست معروضة حاليًا."); return true; }
  el.scrollIntoView({ behavior:"smooth", block:"center" });
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 2400);
  return true;
}

/* ── الجلب ── */
async function load(){
  try{
    const r = await fetch("brief.json", { cache:"no-store" });
    if (!r.ok) throw new Error(r.status);
    BRIEF = await r.json();
    render();
    routeFromHash();   /* بعد وصول البيانات — لا يتجاوز القفل أبدًا */
  }catch(e){
    console.debug("mydesk brief:", e); /* تفاصيل المطوّر في الكونسول فقط — رسالة التذييل تكفي المستخدم */
    document.getElementById("foot").innerHTML =
      `<span style="color:var(--urgent)">تعذّر جلب التحديث — أعد المحاولة</span>`;
  }
}
function boot(){
  render();
  load();
  loadReportsIndex();
  setInterval(load, REFRESH_MS);
  setInterval(render, TICK_MS);   /* يعيد الحساب: بطاقات تظهر عند موعدها وتختفي بعده */
}

/* ── إشعارات المكتبة — سماح واحد من المتصفح (OneSignal Web Push) ──
   لا تطبيق للفريق: زر داخل الصفحة ← طلب سماح المتصفح ← موافقة واحدة لكل جهاز.
   معرّف التطبيق عام (يظهر في الكود)؛ إرسال الإشعارات من المشغّل بسرّ منفصل. */
const ONESIGNAL_APP_ID = "4aa3aed6-b64b-4687-ac67-30232f113da6"; /* عام — من معالج OneSignal (يظهر في كود الصفحة) */
/* حالة الإشعارات (نقي — يُختبَر بلا متصفح): إذن المتصفح وحده لا يكفي أبدًا.
   «مفعّل ✓» = اشتراك قائم (id موجود) ومُفعَّل (optedIn) فعلاً من Web SDK.
   لا يُعرض أي معرّف اشتراك للمستخدم ولا يُسجَّل في CI. */
function notifViewState(s){
  const perm = s.permission || "default";
  if (perm === "denied")
    return { text:"الإشعارات محظورة — فعّلها من إعدادات المتصفح لهذا الموقع", showBtn:false, active:false };
  if (perm === "granted"){
    if (!s.ready)
      return { text:"جارٍ التحقق من الاشتراك…", showBtn:false, active:false };
    if (s.hasSub && s.optedIn)
      return { text:"الإشعارات مفعّل ✓", showBtn:false, active:true };
    return { text:"مسموح من المتصفح — الاشتراك غير مفعّل بعد", showBtn:true, active:false,
      btnLabel:"أكمل تفعيل الاشتراك" };
  }
  return { text:"", showBtn:true, active:false, btnLabel:"فعّل إشعارات المكتبة" };
}
function initNotif(){
  const row = document.getElementById("notif");
  if (!row || !ONESIGNAL_APP_ID) return;   /* بلا معرّف: بلا زر (يظهر بعد الضبط) */
  const btn = document.getElementById("notifBtn");
  const st = document.getElementById("notifState");
  row.hidden = false;
  let ready = false;
  /* قراءة الحالة: أصل المتصفح Notification.permission (دائم الوجود —
     مساحة OneSignal كانت تفشل صامتًا فيبقى الزر كما هو بعد السماح) */
  const readPerm = () => {
    try{ if (typeof Notification !== "undefined" && Notification.permission) return Notification.permission; }catch(e){}
    try{ if (window.OneSignal && OneSignal.Notifications && OneSignal.Notifications.permission) return OneSignal.Notifications.permission; }catch(e){}
    return "default";
  };
  const readSub = () => {
    /* قراءة وجود الاشتراك وتفعيله فقط — لا يُخزَّن أي معرّف ولا يُعرض.
       سلسلة اختيارية بلا التقاط: الغياب = اشتراك غائب (ورسم paint محميّ try) */
    const u = window.OneSignal?.User?.PushSubscription;
    return { hasSub: !!(u && u.id), optedIn: !!(u && u.optedIn) };
  };
  const paint = () => {
    try{
      const perm = readPerm();
      const sub = ready ? readSub() : { hasSub:false, optedIn:false };
      const v = notifViewState({ permission:perm, hasSub:sub.hasSub, optedIn:sub.optedIn, ready });
      st.textContent = v.text;
      btn.hidden = !v.showBtn;
      if (v.showBtn){
        btn.textContent = v.btnLabel || "فعّل إشعارات المكتبة";
        row.classList.remove("on");
      }else{
        row.classList.toggle("on", !!v.active);
      }
    }catch(e){ /* OneSignal اختياري — الصفحة تعمل كاملة بدونه */ }
  };
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async function(OneSignal){
    try{
      await OneSignal.init({ appId: ONESIGNAL_APP_ID, notifyButton:{ enable:false },
        /* صراع النطاق2026-12-06 (توثيق OneSignal: نطاق العامل يجب أن يختلف):
           sw.js يملك "/" لكل صفحات الموقع، وكان عامل OneSignal الجذري "/"
           يستبدله عند كل زيارة هنا — فينكسر إشعار النظام الآخر على نفس الجهاز.
           عامل مكتبي داخل my-desk/ بنطاق /my-desk/ فقط = لا تداخل. */
        serviceWorkerPath: "/my-desk/OneSignalSDKWorker.js",
        serviceWorkerParam: { scope: "/my-desk/" },
        /* كتم إشعارات الترحيب الإنجليزية التلقائية («Thanks for subscribing!» بلا أيقونة)
           — ظهرت مرتين عند الاشتراك2026-12-01 وربكت المالك */
        welcomeNotification:{ disable:true } });
      /* وجهة افتراضية محفوظة للعامل: أي إشعار بلا رابط يفتح المكتبة لا الجذر
         (في كود الـSW: fallback = defaultUrl ثم location.origin) */
      try{ OneSignal.Notifications.setDefaultUrl("https://nasr-realestate.github.io/my-desk/"); }catch(e){}
      ready = true;
      btn.onclick = async () => {
        btn.disabled = true;
        let wasSub = false;
        try{
          const pre = window.OneSignal && OneSignal.User && OneSignal.User.PushSubscription;
          wasSub = !!(pre && pre.id);
          if (window.OneSignal && OneSignal.Notifications && OneSignal.Notifications.requestPermission)
            await OneSignal.Notifications.requestPermission();
          else if (typeof Notification !== "undefined" && Notification.requestPermission)
            await Notification.requestPermission();
          /* السماح وحده لا يكفي: إن لم يكن اشتراك Web Push قائمًا — أكمل إنشاءه
             (ميثود Web SDK الموثقة — بلا طباعة أي معرّف) */
          try{
            const u = window.OneSignal && OneSignal.User && OneSignal.User.PushSubscription;
            if (u && !u.id && typeof u.subscribe === "function") await u.subscribe();
          }catch(e){ /* في أغلب المتصفحات يُنشأ الاشتراك تلقائيًا مع السماح */ }
          /* ترحيب واحد موجَّه (2026-12-06 بطلب المالك): فقط عند انتقال فعلي
             من «بلا اشتراك» إلى اشتراك جديد — يُعرض عبر sw.js بهوية الموقع
             وصورة المالك وكلمات عربية، بدل ترحيب OneSignal الإنجليزي الفارغ
             الذي اعترض عليه (كان يصل مرتين). رسالة واحدة لكل اشتراك جديد. */
          try{
            const post = window.OneSignal && OneSignal.User && OneSignal.User.PushSubscription;
            if (!wasSub && post && post.id){
              const reg = await navigator.serviceWorker.getRegistration("/");
              if (reg && reg.active) reg.active.postMessage({ type: "desk-welcome" });
            }
          }catch(e){ /* الترحيب اختياري — لا يكسر التفعيل */ }
        }catch(e){ /* السماح قد يُرفض — الحالة تُعاد رسمها من paint() بعد الانتظار */ }
        btn.disabled = false;
        paint();
      };
      paint();
      /* رسم لحظي عند العودة من إعدادات المتصفح (سمح/حجب ثم رجوع للصفحة) */
      document.addEventListener("visibilitychange", () => { if (!document.hidden) paint(); });
      window.addEventListener("focus", paint);
    }catch(e){
      /* رسالة حقيقية لا عامة — بها نعرف الدواء مباشرة (init يرفض عند خلل الإعداد/العامل) */
      st.textContent = "تعذّر بدء الخدمة: " + String((e && (e.message || e)) || "خطأ مجهول");
    }
  });
  setTimeout(() => {
    if (!ready) st.textContent = "ملف الإشعارات لم يُحمَّل — أعد فتح الصفحة برابط ?v=fix2";
  }, 10000);
}

/* ── البداية ── */
(function init(){
  let ok = false;
  try{ ok = localStorage.getItem(UNLOCK_KEY) === "1"; }catch(e){}
  if (ok){ document.getElementById("lock").hidden = true; document.getElementById("app").hidden = false; boot(); }
  else showLock();
  initNotif();
})();
