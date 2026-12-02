#!/usr/bin/env node
/**
 * desk-digest — يبني my-desk/brief.json لصفحة «مكتبي».
 *
 * القاعدة الدائمة: هذا السكربت **قراءة فقط** على كل المصادر
 * (المستودع + سجل مخرجات الوكيل + أرقام تمرّر إليه من Actions) و
 * لا يكتب إلا داخل my-desk/: brief.json + أرشيف reports/<يوم>.json + reports/index.json
 * (أرشيف التقارير — بطلب المالك2026-12-02 لعرض «تقرير أمس وأول أمس» ببساطة).
 *
 * نطاق المحتوى (مساحة الفريق): عروض وطلبات ومحادثات سمسار طلبك فقط.
 * أي سجل بـ cat:"private" أو بنص مهام المالك الشخصية (أيقونات/عبارات شعرية…)
 * يُستبعد هنا — لا يدخل brief ولا الأرشيف أبدًا.
 *
 * الاستعمال:
 *   node scripts/desk-digest.mjs \
 *     [--contacts N] [--contacts-new N] \
 *     [--conversations N] [--messages N]
 *   (الأرقام اختيارية؛ ما يُomit يحتفظ بقيمته السابقة من brief.json الحالي)
 *   العقارات الجديدة اليوم = الفرق بين عدّاد الأمس وعدّاد اليوم في brief.json
 *   (بلا git — تاريخ المستودع ضحل فيعمل `--since` بعنف على حدّ الضحل).
 *
 * سجل المخرجات: my-desk/agent-log.jsonl — سطر JSON واحد لكل مخرج:
 *   {"at":"2026-11-30","tone":"good","text":"…","due":"ISO?","expires":"ISO?"}
 *   - tone ∈ info|good|warn|urgent   (افتراضي: info)
 *   - expires مفقود → نهاية يوم الغد بتوقيت القاهرة (البطاقة تختفي وحدها)
 *   - due مفقود → تظهر فورًا
 * أي سطر تالف يُتخطّى ولا يُفشل التشغيل.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DESK = join(ROOT, "my-desk");
const BRIEF = join(DESK, "brief.json");
const LOG = join(DESK, "agent-log.jsonl");
const PROPS = join(ROOT, "_properties");
const TONES = new Set(["info", "good", "warn", "urgent"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REPORTS = join(DESK, "reports");
/* مهام المالك الشخصية: لا تظهر للفريق أبدًا (cat:"private" صريح أو نص صريح) */
const PRIVATE_RE = /أيقون|ايقون|عبارت?ه? شعري|شعري[هة]|بايو|prompt/i;
function isPrivateEntry(e){
  if (String(e.cat || "").toLowerCase() === "private") return true;
  return PRIVATE_RE.test(String(e.text || ""));
}
function writeJson(file, data){
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

function parseArgs(argv){
  const out = {};
  for (let i = 0; i < argv.length; i += 2){
    const key = argv[i];
    if (!key.startsWith("--")) throw new Error(`argument invalide: ${key}`);
    const val = argv[i + 1];
    if (val === undefined || val.startsWith("--")) throw new Error(`missing value for ${key}`);
    out[key.slice(2)] = val;
  }
  return out;
}
function intArg(args, name, fallback){
  if (args[name] === undefined) return fallback;
  const n = Number.parseInt(args[name], 10);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a non-negative integer`);
  return n;
}
function cairoDate(d = new Date()){
  /* تاريخ القاهرة بميلادياً */
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(d);
}
function cairoEndOfTomorrowISO(atDate){
  /* 00:00 بتوقيت القاهرة لليوم التالي بعد `atDate` */
  const [y, m, d] = atDate.split("-").map(Number);
  const base = Date.UTC(y, m - 1, d, 22, 0, 0); /* 00:00 القاهرة = 22:00 UTC يوم سابق */
  const next = new Date(base + 24 * 3600 * 1000);
  return next.toISOString();
}
function countProperties(){
  if (!existsSync(PROPS)) return null;
  return readdirSync(PROPS).filter(f => f.endsWith(".md")).length;
}
function readPrevious(){
  if (!existsSync(BRIEF)) return null;
  try{ return JSON.parse(readFileSync(BRIEF, "utf8")); }catch{ return null; }
}
function readAgentCards(nowISO){
  if (!existsSync(LOG)) return [];
  const cards = [];
  const lines = readFileSync(LOG, "utf8").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++){
    const raw = lines[i].trim();
    if (!raw) continue;
    let e;
    try{ e = JSON.parse(raw); }
    catch{ console.warn(`agent-log line ${i + 1}: not JSON — skipped`); continue; }
    if (!DATE_RE.test(String(e.at || ""))){
      console.warn(`agent-log line ${i + 1}: bad at — skipped`); continue;
    }
    const text = String(e.text || "").trim();
    if (!text || text.length > 400){
      console.warn(`agent-log line ${i + 1}: empty/long text — skipped`); continue;
    }
    if (isPrivateEntry(e)) continue; /* مهام شخصية — خارج مساحة الفريق */
    const tone = TONES.has(e.tone) ? e.tone : "info";
    const expires = e.expires
      ? String(e.expires)
      : cairoEndOfTomorrowISO(e.at);
    if (new Date(expires).getTime() <= new Date(nowISO).getTime()) continue; /* منتهية */
    const card = {
      id: `a-${e.at}-${i + 1}`,
      tone, text, source: "agent",
      at: e.at, expires,
    };
    if (e.due) card.due = String(e.due);
    if (e.link && /^https?:\/\//.test(String(e.link))) card.link = String(e.link);
    /* تصنيف البطاقة (عرض/طلب/بيع/إيجار…) — يظهر كشارة؛ cat:"private" مُستبعد أعلاه */
    const cat = String(e.cat || "").trim();
    if (cat && cat.toLowerCase() !== "private") card.cat = cat.slice(0, 40);
    cards.push(card);
  }
  return cards;
}
function headlineFor(convos, propsNew){
  const n = convos || 0;
  if (n === 0){
    return propsNew > 0
      ? `وصلت ${propsNew} عقار جديد اليوم — راجعها وقت ما تشاء`
      : "لا محادثات بعد اليوم — الصفحة تُحدَّث وحدها";
  }
  /* تصريف عربي مبسّط */
  if (n === 1) return "جريت اليوم محادثة واحدة";
  if (n === 2) return "جريت اليوم محادثتين";
  if (n >= 3 && n <= 10) return `جريت اليوم ${n} محادثات`;
  return `جريت اليوم ${n} محادثة`;
}

function main(){
  const args = parseArgs(process.argv.slice(2));
  const prev = readPrevious();
  const prevStats = (prev && prev.stats) || {};
  const now = new Date();
  const nowISO = now.toISOString();
  const day = cairoDate(now);

  const stats = {
    clients:          intArg(args, "contacts",        prevStats.clients ?? null),
    properties:       countProperties() ?? prevStats.properties ?? null,
    conversations_today: intArg(args, "conversations", prevStats.conversations_today ?? 0),
    messages_today:   intArg(args, "messages",        prevStats.messages_today ?? 0),
  };
  /* عقارات جديدة اليوم = فرق العدّاد عن آخر تشغيل — لا يعتمد على تاريخ git
     (المستودع ضحل فيعدّ حدّ الضحل كأنه إضافة اليوم — قياس فشل2026-12-01). */
  const prevProps = prevStats.properties;
  const propsNew = (prevProps !== null && prevProps !== undefined &&
                    stats.properties !== null && stats.properties > prevProps)
    ? stats.properties - prevProps : 0;

  const cards = readAgentCards(nowISO);

  const contactsNew = intArg(args, "contacts-new", 0);
  if (contactsNew > 0){
    cards.unshift({
      id: "r-contacts-new", tone: "good", source: "crm", at: day,
      text: `+${contactsNew} عميل جديد اليوم`,
      expires: cairoEndOfTomorrowISO(day),
    });
  }
  if (propsNew > 0){
    cards.unshift({
      id: "r-props-new", tone: "info", source: "repo", at: day,
      text: `وصلت ${propsNew} عقار جديد اليوم إلى المستودع`,
      expires: cairoEndOfTomorrowISO(day),
    });
  }

  const brief = {
    schema: 1,
    generated_at: nowISO,
    day,
    stats,
    headline: headlineFor(stats.conversations_today, propsNew),
    cards,
  };

  writeJson(BRIEF, brief);

  /* أرشيف التقارير: نسخة اليوم + فهرس التواريخ (الأحدث أولًا) */
  if (!existsSync(REPORTS)) mkdirSync(REPORTS, { recursive: true });
  writeJson(join(REPORTS, `${day}.json`), brief);
  let index = [];
  const indexPath = join(REPORTS, "index.json");
  if (existsSync(indexPath)){
    try{
      const parsed = JSON.parse(readFileSync(indexPath, "utf8"));
      if (Array.isArray(parsed.days)) index = parsed.days.filter(d => DATE_RE.test(String(d)));
    }catch{ /* فهرس تالف يُعاد بناؤه */ }
  }
  index = Array.from(new Set([day, ...index])).sort().reverse();
  writeJson(indexPath, { updated_at: nowISO, days: index });

  console.log(
    `desk-digest: wrote brief.json — clients=${stats.clients} properties=${stats.properties} ` +
    `conversations_today=${stats.conversations_today} cards=${cards.length} ` +
    `| report ${day} archived (${index.length} days)`
  );
}

main();
