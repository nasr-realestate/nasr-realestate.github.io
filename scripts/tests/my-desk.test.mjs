// حرس «مكتبي» (my-desk) — الصفحة + المشغّل + الدستور + robots.
// لا يفحص الأمان العام؛ يثبّت العقود التي لا يجوز كسرها:
//   الصفحة noindex وباب رمزها قائم، brief.json واحد صالح، السجل JSONL صالح،
//   المشغّل قراءة-فقط بحواجز مثبتة، والدستور والـrobots يذكران المجلد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, writeFileSync, unlinkSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";

const read = p => readFileSync(p, "utf8");

test("page exists, is noindex, and reads only its own brief.json", () => {
  assert.ok(existsSync("my-desk/index.html"), "my-desk/index.html missing");
  const html = read("my-desk/index.html");
  /* فصل الواجهة (مانوس PR4): البيانات والمنطق في ملفات محلية بجانب الصفحة */
  const js = read("my-desk/desk.js");
  const css = read("my-desk/desk.css");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/, "noindex missing");
  assert.match(js, /brief\.json/, "page must fetch brief.json");
  // لا نداءات لعناوين خارجية — الصفحة تعمل من مجلدها وحده.
  // استثناء مقصود وحيد: CDN تطبيق OneSignal (إشعارات Web Push) — لا بديل عنه
  // للنموذج الموزَّع، والصفحة تتدهور بلطف لو غاب (رسالة خطأ في صف الإشعارات).
  // (وأيضاً رابط الموقع نفسه — setDefaultUrl ليست نداءً خارجيًا)
  const ALLOWED_EXTERNAL = [
    /^https:\/\/cdn\.onesignal\.com\//,
    /^https:\/\/nasr-realestate\.github\.io\//,
    /* واتساب: وجهة زر «✓ إجراء» (رسالة جاهزة لمجموعة الفريق) — نداء فتح فقط */
    /^https:\/\/wa\.me\//
  ];
  for (const [name, text] of Object.entries({ "index.html": html, "desk.js": js, "desk.css": css })) {
    const externals = (text.match(/https?:\/\/(?!www\.w3\.org)[^\s"'`]+/g) || [])
      .filter(u => !ALLOWED_EXTERNAL.some(re => re.test(u)));
    assert.equal(externals.length, 0, `external URLs in ${name}: ${externals.join(", ")}`);
  }
  // إشعارات المكتبة: صف الزر + معرّف التطبيق + ملف الـSW على الجذر
  assert.match(js, /const ONESIGNAL_APP_ID/, "ONESIGNAL_APP_ID constant missing");
  assert.match(html, /id="notifBtn"/, "notification enable button missing");
  /* نقرة واحدة فقط — طلب المالك2026-12-06: «لم اعد اريد ابدا اكمل التسجيل
     هذه نقره واحده فقط كما كانت»: لا زر «أكمل» ثانٍ، والزر يعيد المحاولة
     داخل النقرة نفسها حتى يكتمل الاشتراك. */
  assert.ok(!js.includes("أكمل تفعيل الاشتراك"),
    "the second-step «أكمل تفعيل الاشتراك» button must stay removed (owner: one click)");
  assert.match(js, /btnLabel:"فعّل إشعارات المكتبة"/,
    "the single enable-button label must stay unchanged in every state");
  assert.match(js, /for \(let i = 0; i < 8 && !done\(\); i\+\+\)/,
    "one-click handler must retry subscribe/optIn until complete");
  assert.ok(existsSync("OneSignalSDKWorker.js"), "OneSignal service worker file missing");
  /* رجوع بسيط كما كانت تعمل — قرار المالك2026-12-06: تسجيل افتراضي بلا
     serviceWorkerPath/ServiceWorkerParam، وعامل my-desk المخصص مُزيل
     (كل تعقيد النطاق فشل على هاتفه ولم يعد مطلوبًا — الجذر يكفي كما كان). */
  assert.ok(!/serviceWorkerPath\s*:/.test(js),
    "custom serviceWorkerPath config must stay gone (owner: simple default registration)");
  assert.ok(!/serviceWorkerParam\s*:/.test(js),
    "custom serviceWorkerParam config must stay gone (owner: simple default registration)");
  assert.ok(!existsSync("my-desk/OneSignalSDKWorker.js"),
    "scoped worker file must stay removed (owner: simple default)");
  // باب الرمز: مفتاح SHA-256 بطول64 على الأقل.
  const m = js.match(/PIN_HASH\s*=\s*"([0-9a-f]{64,})"/);
  assert.ok(m, "PIN_HASH (64-hex) missing — page must stay gated");
  // حمايات الفتح الثلاث (قياس2026-12-01: «لا يفتح حتى بالـPIN»):
  // تطبيع الأرقام العربية، وبديل SHA-256 لو غاب crypto.subtle، وcatch ظاهر.
  assert.match(js, /function normalizePin/, "Arabic-Indic digit normalization missing");
  assert.match(js, /function sha256Fallback/, "pure-JS SHA-256 fallback missing");
  assert.match(js, /تعذّر فتح الرمز/, "visible crypto-failure message missing");
  // لا لوحة مفاتيح النظام أصلًا: القيمة من ضغطات لوحة الصفحة فقط
  // (قياس2026-12-01: المفتاح صحيح والكود يفتح، لكن نص لوحة الهاتف لا يصل نظيفًا)
  assert.ok(!html.includes('id="pin"'), "system-keyboard input must be gone");
  assert.match(html, /id="pad"/, "in-page numeric keypad missing");
  assert.match(html, /data-d="del"/, "keypad delete key missing");
  // لا مرجع متبقٍ للحقل المحذوف — سطر واحد كهذا يقتل السكربت عند التحميل
  assert.ok(!/getElementById\("pin"\)/.test(js), "dangling #pin reference would kill the script");
  // إخفاء حقيقي للقفل: display في قاعدة .lock{...} يتجاوز [hidden] في UA —
  // سبب «الصحيحة لا تفتح ولا رسالة» (لقطة2026-12-0118:56:4 نقاط بلا خطأ والقفل باقٍ).
  const lockBase = css.match(/\.lock\{([^}]*)\}/);
  assert.ok(lockBase, ".lock base rule missing");
  assert.ok(!/display\s*:/.test(lockBase[1]),
    "display in .lock base rule overrides [hidden] — the lock can never hide");
  assert.match(css, /\.lock:not\(\[hidden\]\)\{display:flex/,
    "lock must opt into flex only when it is visible");
  // يُجرَّب المدخل كما هو وبعد التطبيع معًا
  assert.match(js, /Array\.from\(new Set\(\[raw\.trim\(\), norm\]\)\)/, "raw+normalized candidates missing");
});

// عقد الفصل (مانوس PR4): الصفحة علامات فقط، والمنطق والنمط في ملفين محليين
// بجانبها — بلا خطوة بناء (GitHub Pages ثابت كما هو).
test("interface split: markup-only page with local desk.css and desk.js", () => {
  const html = read("my-desk/index.html");
  /* رابط CSS: نسبي + ملفه منشور فعلًا + البنية الجديدة تفرض رابطًا مُنقّطًا
     (مانوس: HTML جديد بنسخة CSS مخزّنة قديمة = اختلاط — ممنوع) */
  const cssLink = (html.match(/<link rel="stylesheet" href="(desk\.css[^"]*)">/) || [])[1];
  assert.ok(cssLink, "desk.css link missing");
  assert.equal(cssLink.split("?")[0], "desk.css",
    "CSS link must stay relative to the published page path");
  assert.ok(existsSync("my-desk/" + cssLink.split("?")[0]),
    "linked CSS file must exist in the published path");
  /* حارس النسخة بالبصمة (قاعدة موثَّقة — مطالبة مانوس5): أي تعديل على
     desk.css يغيّر البصمة → رابط قديم = فشل الاختبار بكتابة القيمة المتوقعة
     للنسخة — نسيان التحديث مستحيل. */
  const cssV = cssLink.split("?")[1] || "";
  const expectedV = createHash("sha256").update(read("my-desk/desk.css"))
    .digest("hex").slice(0, 8);
  assert.equal(cssV, "v=" + expectedV,
    `desk.css changed without bumping the link — set href="desk.css?v=${expectedV}"`);
  /* قواعد الشاشة الضيقة: الالتفاف أولًا ثم قواعد ≤410px (لا قصّ ولا تراكب) */
  const css = read("my-desk/desk.css");
  assert.match(css, /header\{[^}]*flex-wrap:wrap/,
    "header must wrap instead of overflowing on narrow screens");
  assert.match(css, /@media \(max-width:410px\)/,
    "compact rules for screens ≤410px missing");
  /* إصدار JS مثلاً CSS (?v=) — منع خلط النسخ الذي أخفى404 العامل2026-12-06 */
  assert.match(html, /<script src="desk\.js\?v=[0-9a-f]+"><\/script>/, "desk.js tag missing version");
  assert.ok(existsSync("my-desk/desk.css"), "my-desk/desk.css missing");
  assert.ok(existsSync("my-desk/desk.js"), "my-desk/desk.js missing");
  assert.ok(!/<style[\s>]/.test(html), "inline <style> must stay out of index.html");
  const inline = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
  assert.equal(inline.length, 0, "inline <script> must stay out of index.html");
  // مسارات محلية نسبية (لا تبدأ بجذر افتراضي آخر)
  assert.ok(!/(?:href|src)="\//.test(html.replace(/(?:href|src)="\/assets\//g, "")),
    "desk resources must use relative paths (site assets under /assets/ excepted)");
});

test("unlock helpers: Arabic digits normalize and fallback SHA-256 is correct", async () => {
  const js = read("my-desk/desk.js");
  const np = js.match(/function normalizePin[\s\S]*?\n}/);
  const fb = js.match(/function sha256Fallback[\s\S]*?\n}/);
  const sch = js.match(/function sha256Schedule[\s\S]*?\n}/); // مُستخرجان في فصل الواجهة (PR4)
  const wrd = js.match(/function sha256Words[\s\S]*?\n}/);
  assert.ok(np && fb && sch && wrd, "helpers not extractable");
  // تطبيع بدون DOM — بأرقام اختبار محايدة فقط (PR9: لا رمز فعلي في ملفات الاختبار)
  const normalizePin = new Function(`${np[0]}; return normalizePin;`)();
  assert.equal(normalizePin("١٢٣٤"), "1234", "Arabic-Indic digits");
  assert.equal(normalizePin("۱۲۳۴"), "1234", "Persian digits");
  assert.equal(normalizePin(" 1 2 3 4 "), "1234", "spaces stripped");
  assert.equal(normalizePin("１２３４"), "1234", "fullwidth digits");
  assert.equal(normalizePin("\u200E1234\u200F"), "1234", "bidi marks stripped");
  assert.equal(normalizePin("abcd"), "", "non-digits removed (diagnostic path)");
  // البديل يجب أن يطابق node:crypto — بما فيها الاستدعاءات المتتالية
  // (النسخة المخزَّنة كانت تُتلف بعد أول استدعاء — قياس مُثبت).
  const fbFn = new Function(`${sch[0]}; ${wrd[0]}; ${fb[0]}; return sha256Fallback;`)();
  for (const v of ["mydesk:unit-test-1", "abc", "", "mydesk:another-fixture"]){
    assert.equal(fbFn(v), createHash("sha256").update(v).digest("hex"),
      `fallback mismatch for ${JSON.stringify(v)}`);
  }
  // آلية الفتح نفسها مُختبرة على مدخل اختباري — رمز المالك لا يُلمس ولا يُكرَّر
  const ph = js.match(/async function pinHash[\s\S]*?\n}/);
  const hx = js.match(/async function sha256Hex[\s\S]*?\n}/);
  assert.ok(ph && hx, "pinHash/sha256Hex not extractable");
  const pinHash = new Function(`${hx[0]}; ${sch[0]}; ${wrd[0]}; ${fb[0]}; ${ph[0]}; return pinHash;`)();
  const derived = await pinHash("unit-test-1");
  assert.equal(derived, createHash("sha256").update("mydesk:unit-test-1").digest("hex"),
    "unlock mechanism = sha256('mydesk:' + input), proven without the real PIN");
  // المفتاح المعروض:64-hex فقط — اتساقه مع آلية pinHash مُثبت أعلاه (بلا مقارنة بالرمز الفعلي)
  const pin = js.match(/PIN_HASH\s*=\s*"([0-9a-f]{64,})"/)[1];
  assert.match(pin, /^[0-9a-f]{64}$/, "PIN_HASH must be a64-hex digest");
});

test("brief.json parses with schema 1 and sane cards", () => {
  const b = JSON.parse(read("my-desk/brief.json"));
  assert.equal(b.schema, 1);
  assert.ok(b.generated_at && b.day);
  for (const k of ["clients", "properties", "conversations_today", "messages_today"]){
    const v = b.stats[k];
    assert.ok(v === null || (Number.isInteger(v) && v >= 0), `stats.${k} invalid`);
  }
  assert.ok(typeof b.headline === "string" && b.headline.length > 0);
  assert.ok(Array.isArray(b.cards));
  const tones = new Set(["info", "good", "warn", "urgent"]);
  for (const c of b.cards){
    assert.ok(c.id && c.text, "card needs id+text");
    assert.ok(tones.has(c.tone), `bad tone: ${c.tone}`);
    assert.ok(c.expires && !Number.isNaN(Date.parse(c.expires)), `card ${c.id}: bad expires`);
  }
});

test("agent-log.jsonl: every line is valid JSON with required fields", () => {
  const lines = read("my-desk/agent-log.jsonl").split(/\r?\n/).filter(l => l.trim());
  assert.ok(lines.length >= 1, "log is empty");
  for (const [i, line] of lines.entries()){
    let e;
    try { e = JSON.parse(line); }
    catch (err) { assert.fail(`line ${i + 1}: ${err.message}`); }
    assert.match(String(e.at), /^\d{4}-\d{2}-\d{2}$/, `line ${i + 1}: bad at`);
    assert.ok(String(e.text || "").trim().length > 0, `line ${i + 1}: empty text`);
    /* حدّ المُنتِج: ما فوق400 يُبتلع صامتًا في desk-digest — البطاقة لا تظهر
       ولا يُرسل تنبيهاها أبدًا (عقد حيّ من نموذج المالك: «أريد إشعارًا =
       ارفع بطاقة» — البطاقة يجب أن تصل). الصفقات (stage) مستثناة كالمُنتِج. */
    if (e.stage === undefined)
      assert.ok(String(e.text || "").trim().length <= 400,
        `line ${i + 1}: text over400 chars would be silently dropped`);
    if (e.stage === undefined)
      assert.ok(["info","good","warn","urgent"].includes(e.tone),
        `line ${i + 1}: unknown tone silently coerced`);
    // لا هواتف ولا مفاتيح في السجل (الصفحة على نطاق عام).
    assert.ok(!/\d{10,}/.test(e.text), `line ${i + 1}: phone-like digits in text`);
    assert.ok(!/(ghp_|AKIA|Bearer\s)/i.test(e.text), `line ${i + 1}: secret-like text`);
  }
});

/* بيانات المكتب ديناميكية — عامل الموقع (sw.js) لا يخزّنها أبدًا.
   شكوى المالك2026-12-06: «التنبيه وصل ولم أجد بطاقته في صفحة البطاقات» —
   السبب: سياسة «قديم الأول» كانت تُظهر brief.json القديم على الأجهزة
   التي يسيطر عليها sw.js (وoffer.html يجلبه لعرض البطاقة عند النقر). */
test("sw.js never caches desk data — brief.json and reports always fresh", () => {
  const sw = read("sw.js");
  const m = sw.match(/const NEVER_CACHE_PREFIXES = \[[^\]]*\]/);
  assert.ok(m, "NEVER_CACHE_PREFIXES missing");
  assert.ok(m[0].includes("'/my-desk/brief.json'"),
    "brief.json must be in NEVER_CACHE (stale list hides new cards)");
  assert.ok(m[0].includes("'/my-desk/reports'"),
    "reports/ must be in NEVER_CACHE (stale archive)");
});

// حارس الخصوصية المنشَّر (تقرير مانوس2026-12-04 — PR1): بيانات المكتب كلها
// (brief + السجل + أرشيف التقارير) بلا هواتف بصيغها المنسّقة ولا معرّفات CRM.
// المستودع عام: noindex وrobots وقفل الرمز لا يمنعان التنزيل المباشر.
// الاستثناء المقصود: رقم واتساب المكتب العمومي (wa.me/201133548289) — هو نفسه
// في كل صفحات الموقع ومقصود الظهور؛ يُستبعد قبل الفحص. الأسماء لا تُفحص بالنمط
// (لا regex لأسماء) — النصوص تمرّ بمعايير النشر المعتمدة: بطاقة بلا اسم ولا هاتف.
test("privacy guard: published desk data carries no phone formats or CRM ids", () => {
  const dataFiles = [
    "my-desk/brief.json",
    "my-desk/agent-log.jsonl",
    ...readdirSync("my-desk/reports").filter(f => f.endsWith(".json"))
      .map(f => `my-desk/reports/${f}`),
  ];
  const OFFICE_WA = ["201133548289", "01133548289"]; // رقم المكتب العمومي (مسموح)
  const stripOffice = t => OFFICE_WA.reduce((s, x) => s.split(x).join(""), t);
  const FORBIDDEN = [
    { re: /(^|[^\d])01[0125]\d{8}([^\d]|$)/, what: "رقم مصري متنقل بصيغة محلية" },
    { re: /(^|[^\d])02\d{8}([^\d]|$)/, what: "رقم أرضي مصري" },
    { re: /(?:\+20|0020)1[0125]\d{8}/, what: "رقم مصري بصيغة دولية" },
    { re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, what: "معرّف CRM/UUID" },
  ];
  for (const file of dataFiles) {
    const text = stripOffice(read(file));
    for (const { re, what } of FORBIDDEN) {
      const m = text.match(re);
      assert.equal(m, null,
        `${file}: ${what}${m ? ` — «${m[0].trim()}»` : ""} — بيانات المكتب المنشورة بلا هواتف/معرّفات (المستودع عام)`);
    }
  }
  // أوزان تجريبية: الحارس يثبت أنه يصيد (لا حارس نائم) على نماذج اصطناعية.
  assert.match("اتصل 01012345678 لاحقًا", FORBIDDEN[0].re, "guard asleep: local mobile");
  assert.match("الرقم +201119876543", FORBIDDEN[2].re, "guard asleep: intl format");
  assert.match("id=123e4567-e89b-42d3-a456-426614174000", FORBIDDEN[3].re, "guard asleep: uuid");
  assert.ok(!FORBIDDEN[0].re.test("المطلوب 3000000 جنيه"),
    "price must not trigger the phone pattern");
  assert.ok(!FORBIDDEN[0].re.test(stripOffice("اتصل 201133548289 أو 01133548289")),
    "office WhatsApp must stay allowed after stripping");
});

test("desk-digest.mjs is read-only over sources and writes only inside my-desk/", () => {
  const src = read("scripts/desk-digest.mjs");
  // الكتابة المسموحة: brief.json + أرشيف reports/ فقط (توسّع مطلوب2026-12-02
  // لعرض «تقرير أمس وأول أمس» — لا كتابة خارج my-desk/ أبدًا).
  const writes = src.match(/writeFileSync\([^,]+/g) || [];
  assert.ok(writes.length >= 1 && writes.length <= 3, `unexpected write targets: ${writes.join(", ")}`);
  for (const w of writes){
    // الهدف إما BRIEF/REPORTS أو جسم الدالة المساعدة writeJson(file, …).
    assert.match(w, /BRIEF|REPORTS|^writeFileSync\(file$/, `write outside my-desk scope: ${w}`);
  }
  // الممر المسموح للملفات: writeJson(BRIEF, …) وwriteJson(join(REPORTS, …)).
  assert.match(src, /writeJson\(BRIEF, brief\)/, "brief must be written via writeJson(BRIEF, …)");
  assert.match(src, /writeJson\(join\(REPORTS/, "report archive must be written under REPORTS");
  assert.match(src, /indexPath = join\(REPORTS, "index\.json"\)/, "index must live inside my-desk/reports/");
  // لا شبكة ولا استدعاءات قاعدة في السكربت.
  assert.ok(!/fetch\(|https?:\/\//.test(src), "script must not call the network");
  // فلترة المهام الشخصية: cat:"private" أو نص المهام — ملزمة قبل أي بطاقة.
  assert.match(src, /isPrivateEntry/, "private-entry filter missing");
  assert.match(src, /PRIVATE_RE/, "private text pattern missing");
});

test("workflow: SELECT-only barrier, masked token, commit limited to brief.json", () => {
  const wf = read(".github/workflows/desk-digest.yml");
  assert.match(wf, /read-only barrier/, "read-only barrier missing");
  assert.match(wf, /CRM config absent — skipping optional CRM counts/,
    "missing CRM binding must skip optional counts rather than fail or target another database");
  assert.match(wf, /::add-mask::/, "token must be masked");
  assert.match(wf, /SELECT\*/, "barrier must allow only SELECT head");
  // أي سطر يذكر التوكن يجب أن يكون إمّا تنقيعًا (add-mask) أو تعبير ${{ }} أو تعليقًا.
  for (const line of wf.split("\n").filter(l => /CLOUDFLARE_API_TOKEN/.test(l))){
    // مسموح: تنقيع، تعبير workflow، اختبار فراغية ${VAR:-}، أو تعليق.
    assert.ok(/add-mask|\$\{\{|\$\{CLOUDFLARE_API_TOKEN|#/.test(line),
      `token echoed outside masking: ${line.trim()}`);
  }
  assert.match(wf, /git add my-desk\/brief\.json my-desk\/reports\//,
    "commit must add brief.json + reports archive only");
  // لا [skip ci] في رسالة الـcommit: النشر (deploy.yml) موقّع على push إلى master،
  // وskip-ci يتخطّاه فيتوقف تحديث الصفحة اليومي — قياس مُثبت2026-12-01.
  // (الفحص على سطر git commit فقط — ذكر العبارة في تعليق مسموح.)
  const commitLine = wf.split("\n").find(l => /git commit -m/.test(l)) || "";
  assert.ok(!/\[skip ci\]/.test(commitLine),
    "[skip ci] in the commit message would skip deploy.yml and freeze the page");
  assert.match(wf, /timeout-minutes/, "workflow needs a timeout");
});

test("constitution and robots mention my-desk", () => {
  assert.match(read("AGENTS.md"), /my-desk/, "AGENTS.md must carry the desk protocol");
  const robots = read("robots.txt");
  const dis = robots.indexOf("Disallow: /my-desk/");
  assert.ok(dis > -1, "robots.txt must disallow /my-desk/");
  const allow = robots.indexOf("Allow: /");
  assert.ok(allow > -1 && allow < dis, "Allow must precede Disallow (first-match crawlers)");
});

test("digest script runs locally and produces a valid brief", () => {
  // بطاقات السجل الحقيقي تنتي وحدها بانتقال اليوم (سقطت2026-12-0200:15 القاهرة
  // «agent cards must survive») — لذا نحقن بطاقة اختبار صالحة حتى2099
  // ونستعيد الملفين بعد الاختبار (كان التشغيل يلوّث brief.json محليًا).
  const logPath = "my-desk/agent-log.jsonl";
  const briefPath = "my-desk/brief.json";
  const origLog = read(logPath);
  const origBrief = read(briefPath);
  // يوم الملخّص = تاريخ القاهرة كما في desk-digest.mjs (cairoDate) — بـUTC يفشل
  // الاختبار يوميًا بين22:00–24:00 UTC حين يسبق تاريخ UTC تاريخ القاهرة
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const reportPath = `my-desk/reports/${day}.json`;
  const indexPath = "my-desk/reports/index.json";
  const origReport = existsSync(reportPath) ? read(reportPath) : null;
  const origIndex = existsSync(indexPath) ? read(indexPath) : null;
  try {
    const before = JSON.parse(origBrief);
    const probe = { at: day, tone: "info", cat: "طلب",
      text: "بطاقة اختبار للآلية", expires: "2099-01-01T00:00:00.000Z" };
    /* مهمة شخصية يجب أن تُستبعد: cat:"private" + نص أيقونة (طبقتان) */
    const probePrivate = { at: day, tone: "info", cat: "private",
      text: "إنشاء أيقونة جديدة للاختصار", expires: "2099-01-01T00:00:00.000Z" };
    writeFileSync(logPath, origLog + JSON.stringify(probe) + "\n" + JSON.stringify(probePrivate) + "\n");
    execSync("node scripts/desk-digest.mjs", { stdio: "pipe" });
    const after = JSON.parse(read(briefPath));
    assert.equal(after.schema, 1);
    assert.ok(after.stats.properties >= 100, "properties count lost");
    assert.equal(after.stats.clients, before.stats.clients, "D1-derived stats must be preserved without flags");
    assert.ok(after.cards.some(c => c.text === "بطاقة اختبار للآلية" && c.cat === "طلب"),
      "injected agent card must survive the digest WITH its category");
    assert.ok(!after.cards.some(c => /أيقون/.test(c.text)),
      "private task cards must never enter brief.json");
    assert.ok(Date.parse(after.generated_at) >= Date.parse(before.generated_at), "generated_at must move forward");
    // أرشيف التقارير: نسخة اليوم + فهرس التواريخ
    const rep = JSON.parse(read(reportPath));
    assert.equal(rep.day, day, "report archive must be written for the run day");
    const idx = JSON.parse(read(indexPath));
    assert.ok(Array.isArray(idx.days) && idx.days.includes(day), "reports/index.json must list the day");
    // الصفحة: شريط التقارير + زر الإجراء المشترك + الحالة + عرض الأرشيف
    const html = read("my-desk/index.html");
    const page = html + "\n" + read("my-desk/desk.js") + "\n" + read("my-desk/desk.css");
    assert.match(page, /reports\/index\.json/, "page must fetch the reports index");
    assert.match(page, /data-act=/, "per-card action button missing");
    // روابط الدخول إلى نماذج العرض والطلب هادئة؛ لا رقم واتساب ثابت في واجهة المكتب.
    assert.doesNotMatch(page, /WA_TARGET\s*=|201133548289/,
      "desk page must not pin a WhatsApp number in source");
    assert.match(html, /class="entry-links"/, "quiet entry links are missing");
    assert.match(html, /href="\.\.\/add-your-property\.html"/, "property entry link missing");
    assert.match(html, /href="\.\.\/requests\/"/, "request entry link missing");
    // إعادة تصميم2026-12-08 (موجز هادئ لا لوحة تحكم): لا قوالب شرائح ولا شارة تصنيف
    assert.match(page, /شوف التفاصيل/, "explicit card details link label missing");
    assert.match(page, /خلصت منها/, "honest local done-toggle label missing");
    assert.match(page, /رجّعها للمتابعة/, "local undo-done label missing");
    assert.doesNotMatch(page, /WA_ACTIONS|CHIP_TEMPLATES|data-wa=|data-msg|cat-pill/,
      "removed loud chips/category badges must stay gone");
    // صورة المالك أعلى المكتب: شاشة القفل + الشريط (طلب2026-12-02)
    assert.match(page, /team\/tareq-160\.webp/, "owner photo must top the desk page");
    assert.ok(!/<div class="logo">🏠<\/div>/.test(html), "house emoji must be replaced by the owner photo");
    // مداخل النماذج نصية وهادئة، وليست زرًا بارزًا أو رسالة عامة.
    assert.match(html, /class="entry-links"/, "quiet listing/request links missing");
    assert.doesNotMatch(page, /id="addBtn"|تعاون بين زملاء العقارات/,
      "old generic WhatsApp submission bar must stay removed");
    // هوية الإشعار = صورة المالك لا شعار الموقع (طلب2026-12-02)
    // PNG256 لا webp: توثيق OneSignal يهمل أيقونة ويب غير PNG/JPG/GIF (شكوى2026-12-03)
    const wf = read(".github/workflows/desk-digest.yml");
    assert.match(wf, /tareq-256\.png/, "push notification avatar must be owner photo (PNG256)");
    // بلا صورة كبيرة: طلب2026-12-04 «صغيره دائريه كأي اشعار عادي» — الأيقونة الصغيرة فقط
    assert.doesNotMatch(wf, /chrome_web_image/,
      "large photo (chrome_web_image) must stay removed — owner wants only small circular icon");
    assert.match(wf, /icon:\$img, chrome_web_icon:\$img/,
      "small circular icon fields missing from push payload");
    assert.match(page, /apple-touch-icon/, "iOS notification icon (apple-touch-icon) missing");
    // إشعار الترحيب الإنجليزي («Thanks for subscribing!» بلا أيقونة) ممنوع — شكوى المالك
    //2026-12-03 «لا أريد إشعار ترحيب… ودعنا ننتهي»؛ مكتوم في الكود منذ12-01 ويجب أن يبقى
    assert.match(page, /welcomeNotification\s*:\s*\{\s*disable\s*:\s*true\s*\}/,
      "welcome notification must stay muted (owner rule: no welcome push)");
    // قناة التنبيه المتفق عليه مع المالك (فرصة/عرض/حدث مهم)
    assert.match(wf, /notify:/, "custom notify input missing");
    assert.match(wf, /inputs\.notify != null && inputs\.notify != ''/,
      "notify step gate missing");
    // رؤية الأجهزة المستقبِلة: السجلات تصل EOF من بيئة العمل (blob.core.windows.net
    // خارج المضيفات) — فردّ الإشعار يظهر كملاحظة، واللائحة خطوة مستقلة بلا إرسال.
    assert.match(wf, /::notice::result=created id=/,
      "push response must surface as a readable annotation (creation result)");
    // المسار الصحيح GET /players?app_id= — مسار apps/{id}/players غير موجود (404 قياس2026-12-04)
    assert.match(wf, /players\?app_id=\$app_id/,
      "subscriptions listing must use GET /players?app_id=");
    assert.match(wf, /inputs\.devices == true/,
      "devices listing step gate missing");
    assert.match(wf, /inputs\.devices != true/,
      "devices-only dispatch must not push (test/notify may override)");
    // حقول الحالة البديلة: notification_types غائب من ردّ /players (قياس2026-12-04 status=unknown)
    assert.match(wf, /invalid_identifier/,
      "device listing must surface subscription state fields");
    assert.match(wf, /warnings=/,
      "push annotation must include OneSignal warnings");
    assert.match(wf, /delivery_est=/,
      "post-create stats must separate delivery estimate from creation");
    // سجل الإشعارات (قراءة فقط): يكشف ما سجّله النظام عن كل اختبار — بلا إرسال
    assert.match(wf, /notifications\?app_id=\$app_id/,
      "notification history (view-only) missing");
    assert.match(wf, /rejected_no_valid_subscriptions/,
      "create-response must distinguish real recipients=0 as an explicit failure");
    // حد GitHub ~10 ملاحظات notice لكل خطوة: السجل يجب أن يكون خطوة مستقلة
    // وإلا يُقتطع قسم الأجهزة (قياس2026-12-04: 12 ملاحظة فقط خرجت بالخطوة الواحدة)
    assert.ok((wf.match(/inputs\.devices == true/g) || []).length >= 2,
      "notification history must be its own step (10-annotation cap per step)");
    assert.match(page, /id="toast"/, "guidance toast missing");
    assert.ok(!html.includes("docs.google.com"),
      "sheet flow must stay gone (owner: واتساب هو الأساس)");
    assert.match(page, /archBanner/, "archive banner (report view) missing");
  } finally {
    writeFileSync(logPath, origLog);
    writeFileSync(briefPath, origBrief);
    if (origReport !== null) writeFileSync(reportPath, origReport);
    else { try { unlinkSync(reportPath); } catch {} }
    if (origIndex !== null) writeFileSync(indexPath, origIndex);
  }
});

/* ══ PR5: شاشة «الآن» — توقيت القاهرة صريح، فلاتر، حالة محلية ══ */
test("PR5: Africa/Cairo is explicit for times, dates and day keys", () => {
  const js = read("my-desk/desk.js");
  assert.match(js, /const CAIRO_TZ = "Africa\/Cairo"/, "CAIRO_TZ constant missing");
  const uses = js.match(/timeZone:\s*CAIRO_TZ/g) || [];
  assert.ok(uses.length >= 3, `expected ≥3 explicit timeZone:CAIRO_TZ uses, got ${uses.length}`);
  const dayKey = new Function(
    `const CAIRO_TZ = "Africa/Cairo"; ${js.match(/function dayKey[\s\S]*?\n}/)[0]}; return dayKey;`)();
  /* 23:30 UTC = 01:30 صباح القاهرة بيوم التالي — يثبت أن حدود اليوم بتوقيت القاهرة */
  assert.equal(dayKey(new Date("2026-01-01T23:30:00Z")), "2026-01-02",
    "late-UTC instant must land on Cairo's next day");
  assert.equal(dayKey(new Date("2026-01-01T21:30:00Z")), "2026-01-01",
    "23:30 Cairo stays on the same day");
  const fmtTime = new Function(
    `const CAIRO_TZ = "Africa/Cairo"; ${js.match(/function fmtTime[\s\S]*?\n}/)[0]}; return fmtTime;`)();
  assert.match(fmtTime("2026-01-01T23:30:00Z"), /01:30/,
    "time must render Cairo (01:30) not UTC (23:30)");
});

/* قرار المالك2026-12-06: «اوقات الانتهاء غير صحيحه لكل بطاقه» — كانت الشارة
   تعرض الساعة فقط (00:00 لكل بطاقة) بلا تاريخ؛ الآن تاريخ dd/MM بالقاهرة. */
test("expiry badge shows the end DATE (dd/MM Cairo), never a bare clock time", () => {
  const js = read("my-desk/desk.js");
  assert.match(js, /ينتهي \$\{fmtDay\(c\.expires\)\}/,
    "expiry badge must render fmtDay — fmtTime on expires is forbidden");
  const fmtDay = new Function(
    `const CAIRO_TZ = "Africa/Cairo"; ${js.match(/function fmtDay[\s\S]*?\n}/)[0]}; return fmtDay;`)();
  /* ar-EG يحقن علامة اتجاه RTL (U+200F) مرئية — نزّلها قبل المطابقة */
  const v = fmtDay("2026-12-08T00:00:00Z").replace(/[\u200E\u200F\u202A-\u202E]/g, "");
  assert.match(v, /^\d{2}\/\d{2}$/,
    "expiry must render dd/MM in Cairo (08/12) — not00:00");
  assert.ok(!v.includes(":"), "expiry must never be a bare clock time");
});

test("PR5: local action state — pure toggle, persisted, never deletes, clearly labeled", () => {
  const js = read("my-desk/desk.js");
  const html = read("my-desk/index.html");
  assert.match(js, /const ACTIONS_KEY = "mydesk_actions_v1"/, "storage key missing");
  assert.match(js, /localStorage\.setItem\(ACTIONS_KEY/, "actions must persist to localStorage");
  const toggleAction = new Function(`${js.match(/function toggleAction[\s\S]*?\n}/)[0]}; return toggleAction;`)();
  const base = { a:"done" };
  const on = toggleAction(base, "x");
  assert.deepEqual(on, { a:"done", x:"done" }, "toggle adds the key");
  assert.deepEqual(base, { a:"done" }, "input map untouched (pure function)");
  assert.deepEqual(toggleAction(on, "x"), { a:"done" }, "toggle removes the key");
  /* لا يُحذف من البطاقات أبدًا */
  assert.ok(!/\.cards\.(splice|pop|shift)\(/.test(js), "cards must never be deleted");
  /* الوضوح في الصفحة: محلية وغير متزامنة */
  assert.match(html, /على هذا الجهاز فقط/, "local-only label must be visible in markup");
  assert.match(html, /غير متزامنة/, "not-synced label must be visible in markup");
  /* لا كتابة إلى Git أو خادم من المتصفح */
  assert.ok(!/api\.github\.com/.test(js), "no GitHub API from the page");
  assert.ok(!/method:\s*"(POST|PUT|DELETE|PATCH)"/.test(js), "no write HTTP methods");
});

test("PR5: quiet chronological stream (no filter chips, no search box, no section counts) and structured deals", () => {
  const js = read("my-desk/desk.js");
  const html = read("my-desk/index.html");
  /* إعادة تصميم2026-12-08: موجز شخصي هادئ — بلا شرائح فلاتر ولا عدّادات ولا
     عنوان آلي؛ والوصول للتقارير السابقة رابط نصي هادئ أسفل الصفحة. */
  assert.ok(!html.includes('id="chipRow"'), "category filter chips must stay gone");
  assert.ok(!/class="fchip/.test(html), "filter chip markup must stay gone");
  assert.ok(!html.includes('id="stats"'), "dashboard stats strip must stay gone");
  assert.ok(!html.includes('id="headline"'), "generated daily headline banner must stay gone");
  assert.ok(!html.includes('id="q"'), "search box must stay gone");
  assert.ok(!html.includes('id="fCat"'), "category select must stay gone");
  assert.ok(!/<select/.test(html), "filter selects must stay gone");
  assert.match(html, /id="rpToggle"/, "quiet footer reports link missing");
  assert.match(html, /التقارير السابقة/, "footer past-reports label missing");
  assert.match(html, /id="rpList"/, "footer reports list container missing");
  const pick = re => { const m = js.match(re); assert.ok(m, `extract failed: ${re}`); return m[0]; };
  const filterCards = new Function(
    `const CAIRO_TZ = "Africa/Cairo";` +
    pick(/function cardKey[\s\S]*?\n}/) +
    pick(/function normAr[\s\S]*?\n}/) +
    pick(/function matchesQuery[\s\S]*?\n}/) +
    pick(/function dayMatch[\s\S]*?\n}/) +
    pick(/function dayKey[\s\S]*?\n}/) +
    pick(/function cardMatches[\s\S]*?\n}/) +
    pick(/function filterCards[\s\S]*?\n}/) +
    `return filterCards;`)();
  const now = new Date("2026-12-04T10:00:00Z");
  const cards = [
    { id:"c1", text:"شقة للبيع في مدينة نصر", cat:"عرض", priority:"urgent", due:"2026-12-04T12:00:00Z" },
    { id:"c2", text:"طلب شقة غرفتين", cat:"طلب", priority:"normal" },
    { id:"c3", text:"محل تجاري للإيجار", cat:"إيجار", due:"2026-12-10T10:00:00Z" },
  ];
  assert.equal(filterCards(cards, { q:"مدينة" }, now, {}).length, 1, "text search");
  assert.equal(filterCards(cards, { q:"شقة" }, now, {}).length, 2, "search across cards");
  assert.equal(filterCards(cards, { pri:"urgent" }, now, {}).length, 1, "priority filter");
  assert.equal(filterCards(cards, { cat:"طلب" }, now, {}).length, 1, "category filter");
  assert.equal(filterCards(cards, { stat:"done" }, now, { c2:"done" }).length, 1, "local status filter");
  assert.equal(filterCards(cards, { day:"today" }, now, {}).length, 1, "due today per Cairo day");
  assert.equal(filterCards(cards, { day:"none" }, now, {}).length, 1, "cards without due date");
  assert.equal(filterCards(cards, { q:"غير موجود إطلاقًا" }, now, {}).length, 0, "no match → empty");
  /* تدفّق مسطّح من الأحدث إلى الأقدم — بلا تقسيم أقسام ولا أعداد بجانب العناوين */
  assert.ok(!/function sectionize/.test(js), "sectionize must stay removed (flat stream)");
  assert.ok(!/sec-count/.test(js), "counts beside headings must stay removed");
  assert.match(js, /لا توجد بطاقات متاحة للعرض حاليًا/, "calm empty state missing");
  assert.match(js, /function loadingStateHtml/, "initial loading state missing");
  assert.match(js, /function loadErrorStateHtml/, "retryable failure state missing");
  assert.match(js, /aria-busy/, "loading state must be announced to assistive technology");
  assert.match(read("my-desk/desk.css"), /:focus-visible/, "keyboard focus indicator missing");
  assert.ok(!/مسح الفلاتر|لا نتائج مطابقة/.test(js), "filter-reset wording must stay removed");
  /* الصفقات من السجلات المُهيكلة فقط — لا استنتاج من نص حر */
  assert.match(js, /BRIEF\.deals/, "deals must come from structured records");
  assert.match(js, /const STAGE_LABELS/, "stage label map missing");
  assert.ok(!/stage\s*[:=][^;\n]*\.text/.test(js), "stage must never be parsed from free text");
  /* مداخل النماذج نصية وهادئة؛ لا زر رسالة عام داخل البطاقات. */
  assert.ok(!/data-wa=/.test(js), "generic per-card WhatsApp chip opener must stay removed");
  assert.match(html, /class="entry-links"/, "quiet entry links missing");
});

/* ══ PR6: مسار الصفقات المنظمة — من السجلات المُهيكلة المُتحقق منها فقط ══ */
test("PR6: deals render only after dealOk — sequence kept, never inferred from text", () => {
  const js = read("my-desk/desk.js");
  const pick = re => { const m = js.match(re); assert.ok(m, `extract failed: ${re}`); return m[0]; };
  /* تسلسل المراحل محفوظ كبنية */
  const order = js.match(/const STAGE_ORDER = (\[[^\]]+\])/);
  assert.ok(order, "STAGE_ORDER missing");
  assert.deepEqual(JSON.parse(order[1].replace(/'/g, "\"")),
    ["new", "interested", "viewing", "offer_negotiation", "closed"],
    "stage sequence must be preserved exactly");
  const labels = pick(/const STAGE_LABELS = \{[^}]+\}/);
  for (const s of ["new", "interested", "viewing", "offer_negotiation", "closed"])
    assert.ok(labels.includes(s + ":"), `STAGE_LABELS missing "${s}"`);
  /* بوابة dealOk — نفس قواعد desk-schema.validateDeal */
  const dealOk = new Function(
    `const STAGE_ORDER = ["new","interested","viewing","offer_negotiation","closed"];` +
    `const RESULT_LABELS = { sold:"مباع", deferred:"مؤجل", cancelled:"ملغى" };` +
    `const OWNER_LABELS = { office:"المكتب", owner:"المالك", colleague:"زميل" };` +
    pick(/const IDENTITY_KEYS = \[[^\]]+\];/) +
    pick(/function isIsoLite[\s\S]*?\n}/) +
    pick(/function dealShapeOk[\s\S]*?\n}/) +
    pick(/function nextActionOk[\s\S]*?\n}/) +
    pick(/function historyOk[\s\S]*?\n}/) +
    pick(/function dealOk[\s\S]*?\n}/) +
    `return dealOk;`)();
  const good = { id:"d1", stage:"viewing", title:"محل للاستثمار",
    nextAction:{ text:"تأكيد المعاينة", due:"2026-12-05T10:00:00+02:00", owner:"office" },
    history:[{ at:"2026-12-01T09:00:00+02:00", stage:"new" }] };
  assert.ok(dealOk(good), "valid structured deal must pass");
  assert.ok(dealOk({ id:"d2", stage:"new" }), "minimal valid deal must pass (optional fields)");
  assert.ok(!dealOk({ ...good, stage:"unknown" }), "unknown stage must be rejected");
  assert.ok(!dealOk({ id:"d3", stage:"closed" }), "closed without result must be rejected");
  assert.ok(!dealOk({ ...good, result:"sold" }), "result without stage=closed must be rejected");
  assert.ok(!dealOk({ ...good, nextAction:{ text:"x", due:"not-a-date" } }), "bad nextAction.due must be rejected");
  assert.ok(!dealOk({ ...good, nextAction:{ text:"x", owner:"boss" } }), "unknown owner must be rejected");
  assert.ok(!dealOk({ ...good, history:[{ at:"bad", stage:"new" }] }), "bad history must be rejected");
  assert.ok(!dealOk({ ...good, phone:"01000000000" }), "identity key (phone) must be rejected");
  assert.ok(!dealOk({ ...good, crm_id:"abc123" }), "identity key (crm_id) must be rejected");
  assert.ok(!dealOk({ id:123 }), "non-string id must be rejected");
  /* مصدر وحيد: من BRIEF.deals — لا تحويل بطاقات، لا كتابة، لا استنتاج من نص */
  assert.match(js, /const deals = \(!ARCHIVE && Array\.isArray\(BRIEF\.deals\)/,
    "deals must come from BRIEF.deals only");
  assert.ok(!/BRIEF\.deals\s*=/.test(js), "page must never write deals");
  assert.ok(!/stage\s*=\s*[^;\n]*\.text/.test(js), "stage must never be parsed from free text");
  assert.ok(!/cards\.map\([^)]*deal/i.test(js), "cards must never be converted into deals");
  /* الخطوة التالية والمسؤول وآخر تاريخ — من الحقول المُهيكلة فقط */
  assert.match(js, /nextAction\.owner/, "next-action owner must render");
  assert.match(js, /function dealRailHtml/, "stage rail missing");
  assert.match(js, /function dealHistHtml/, "structured history line missing");
});

/* ══ PR7: الأرشيف — الفهرس يُعاد بناؤه من ملفات القرص ولا يوم يضيع ══ */
test("PR7: reports/index.json equals the report files on disk — no day ever missing", () => {
  const files = readdirSync("my-desk/reports")
    .filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map(f => f.slice(0, 10)).sort().reverse();
  assert.ok(files.length >= 2, "expected archived report files on disk");
  const idx = JSON.parse(read("my-desk/reports/index.json"));
  assert.deepEqual(idx.days, files,
    "index days must equal disk files — the exact gap Manos found (2026-12-03 was listed in no index)");
  /* الإعادة بناء من القرص — لا دمج مع فهرس قديم */
  const src = read("scripts/desk-digest.mjs");
  assert.match(src, /readdirSync\(REPORTS\)/, "digest must scan the reports directory");
  assert.ok(!/new Set\(\[day, \.\.\.index\]\)/.test(src), "old-index merge must be gone");
  assert.match(src, /indexPath = join\(REPORTS, "index\.json"\)/, "test161 literal must stay");
  /* تعريف واضح: انتهاء الوقت إخفاء لا حذف + العلامات المحلية لا تُرحَّل */
  const page = read("my-desk/index.html") + read("my-desk/desk.js");
  assert.match(page, /إخفاء لا حذف/, "expires-is-not-deletion definition missing");
  assert.match(page, /لا تُرحَّل/, "local marks must not be claimed as migrated");
  /* الأرشيف يعرض كل بطاقة كما كانت — بلا فلتر الانتهاء */
  assert.match(read("my-desk/desk.js"), /\(ARCHIVE\.cards \|\| \[\]\)/,
    "archive must serve the full snapshot unfiltered");
});

/* ══ PR8: تغيير جوهري + روابط عميقة تمرّ بالقفل ══ */
test("PR8: content hash excludes admin stamps only — timestamp churn never notifies", async () => {
  const { contentHash } = await import("../desk-content-hash.mjs");
  const base = {
    schema: 1, generated_at: "2026-01-01T00:00:00.000Z", headline: "ح",
    stats: { clients: 1, conversations_today: 2 },
    cards: [{ id: "a-2026-01-01-abc12345", text: "شقة للبيع", expires: "2026-01-02T22:00:00.000Z" }],
  };
  /* طابع إداري فقط (generated_at) + صلاحية مشتقة تتجدد (expires) → نفس المحتوى */
  const churn = JSON.parse(JSON.stringify(base));
  churn.generated_at = "2026-01-02T09:30:00.000Z";
  churn.cards[0].expires = "2026-01-03T22:00:00.000Z";
  assert.equal(contentHash(base), contentHash(churn),
    "admin-timestamp churn must NOT change the content hash (the nightly-false-alarm fix)");
  /* تغيير محتوى عمل فعلي → تجزئة مختلفة */
  const work = JSON.parse(JSON.stringify(base));
  work.cards[0].text = "نص جديد بعد تعديل";
  assert.notEqual(contentHash(base), contentHash(work), "card text change must change hash");
  const added = JSON.parse(JSON.stringify(base));
  added.cards.push({ id: "a-2026-01-01-def67890", text: "بطاقة جديدة" });
  assert.notEqual(contentHash(base), contentHash(added), "new card must change hash");
  const due = JSON.parse(JSON.stringify(base));
  due.cards[0].due = "2026-01-05T10:00:00.000Z";
  assert.notEqual(contentHash(base), contentHash(due), "due (real deadline) must change hash");
  const stats = JSON.parse(JSON.stringify(base));
  stats.stats.clients = 9;
  assert.notEqual(contentHash(base), contentHash(stats), "stats change must change hash");
  const deal = JSON.parse(JSON.stringify(base));
  deal.deals = [{ id: "d1", stage: "new" }];
  assert.notEqual(contentHash(base), contentHash(deal), "deals change must change hash");
  assert.equal(contentHash(base), contentHash(base), "hash must be deterministic");
  /* مصدر الوكيل: السكربت يُستدعى من البوابة في الـworkflow */
  const wf = read(".github/workflows/desk-digest.yml");
  assert.match(wf, /desk-content-hash\.mjs/, "workflow must use the content hash");
  assert.match(wf, /content unchanged \(admin timestamps only\)/, "no-content → no notification gate missing");
  assert.match(wf, /steps\.digest\.outputs\.old_hash/, "old hash must be captured before rebuild");
});

test("PR8: deep links validate the id, survive the PIN screen, route after load", () => {
  const js = read("my-desk/desk.js");
  const wf = read(".github/workflows/desk-digest.yml");
  const pick = re => { const m = js.match(re); assert.ok(m, `extract failed: ${re}`); return m[0]; };
  const parseCardHash = new Function(
    pick(/const CARD_HASH_RE = .+/) +
    pick(/function parseCardHash[\s\S]*?\n}/) +
    `return parseCardHash;`)();
  assert.equal(parseCardHash("#card-a-2026-12-04-abc12345"), "a-2026-12-04-abc12345");
  assert.equal(parseCardHash("#card-01133548289"), null, "phone-like id must be rejected");
  assert.equal(parseCardHash("#card-" + "9".repeat(10)), null, "7+ digit run must be rejected");
  assert.equal(parseCardHash("#card-شقة"), null, "non-latin id must be rejected");
  assert.equal(parseCardHash("#card-has space"), null, "space must be rejected");
  assert.equal(parseCardHash("#other"), null, "foreign hash ignored");
  assert.equal(parseCardHash(""), null, "empty hash ignored");
  /* لا يتجاوز القفل: التوجيه داخل load() بعد وصول البيانات */
  const loadIdx = js.indexOf("async function load()");
  assert.ok(loadIdx > 0, "load() missing");
  assert.ok(js.indexOf("routeFromHash();", loadIdx) > loadIdx,
    "route must run inside load() — after unlock and data arrival");
  assert.match(js, /window\.addEventListener\("hashchange"/, "hashchange must re-route");
  assert.match(js, /data-key=/, "cards must carry data-key");
  assert.match(js, /لم نجد البطاقة المطلوبة/, "not-found message missing");
  assert.match(js, /ليست سارية الآن/, "expired-card message missing");
  /* الـworkflow: web_url وdata.url متسقان + id مُتحقَّق منه قبل الرابط */
  assert.match(wf, /web_url:\$url, data:\{url:\$url\}/, "web_url and data.url must share the validated url");
  assert.match(wf, /\?c=\$\{card_id\}/, "offer-page deep-link suffix missing");
  assert.match(wf, /\[0-9\]\{7,\}/, "phone-like id guard missing in workflow");
  /* مصدر app_id = desk.js (PR4 نقله — كان الإشعار يتخطّى بصمت) */
  const appLines = wf.split("\n").filter(l => l.includes("app_id=$(sed"));
  assert.ok(appLines.length >= 3, "all three app_id readers must exist");
  for (const l of appLines){
    assert.ok(l.includes("my-desk/desk.js"), `app_id must read desk.js: ${l.trim()}`);
    assert.ok(!l.includes("index.html"), `stale index.html reader: ${l.trim()}`);
  }
  /* إشعار التغيير يتطلب نشرًا معتمدًا؛ الاختبار/التنبيه اليدوي صريح، ولا إرسال من digest عادي. */
  assert.match(wf, /steps\.commit\.outputs\.changed == '1' && inputs\.publish == true && inputs\.approval == 'REVIEWED_AND_APPROVED'/,
    "automatic notification must require reviewed publication approval");
  assert.match(wf, /inputs\.test == true/, "manual test must remain explicit");
  assert.match(wf, /reviewed_sha=\$reviewed_sha/, "deploy must carry the exact generated commit SHA");
  assert.match(wf, /commit_sha=\$GITHUB_SHA/, "stable brief must remain deployable at the reviewed current SHA");
  assert.match(wf, /if: inputs\.publish == true && inputs\.approval == 'REVIEWED_AND_APPROVED'/,
    "manual reviewed publication must work when the brief has no new diff");
  assert.match(js, /welcomeNotification:\{ disable:true \}/, "welcome notification must stay muted");
  assert.match(wf, /tareq-256\.png/, "small icon must stay");
  assert.ok(!/large_icon|big_picture/.test(wf), "no large image field allowed");
});

/* ══ PR9: سلوك التوجيه العميق فعليًا (stubbed — بلا متصفح ولا شبكة) ══ */
test("PR9: deep-link routing — invalid id silent, not-found friendly, strictly after load", () => {
  const js = read("my-desk/desk.js");
  const pick = re => { const m = js.match(re); assert.ok(m, `extract: ${re}`); return m[0]; };
  const routeSrc = pick(/const CARD_HASH_RE = .+/)
    + pick(/function parseCardHash[\s\S]*?\n}/)
    + pick(/function planDeepLink[\s\S]*?\n}/)
    + pick(/function filtersCurrentlyOn[\s\S]*?\n}/)
    + pick(/function announceArchive[\s\S]*?\n}/)
    + pick(/function routeFromHash[\s\S]*?\n}/);
  const run = (hash, brief, opts = {}) => {
    const msgs = [];
    let scrolled = false;
    const el = { scrollIntoView(){ scrolled = true; }, classList:{ add(){}, remove(){} } };
    const doc = { querySelector: () => (opts.noEl ? null : el) };
    // الوسيطات تُمرَّر للفحوى مباشرة حتى يلتقط routeFromHash مخيماتها
    const f = new Function("location", "BRIEF", "toast", "visible", "cairoNow", "document", "setTimeout",
      routeSrc + "; return routeFromHash;")(
      { hash }, brief, m => msgs.push(m), opts.visible || (() => true),
      () => new Date(), doc, () => 0);
    const ret = f();
    return { ret, msgs, scrolled };
  };
  // معرّف غير صالح (هاتف) → صامت تمامًا — لا رسالة ولا توجيه
  const a = run("#card-01133548289", { cards: [{ id: "01133548289" }] });
  assert.equal(a.ret, false, "phone-like id must be ignored");
  assert.equal(a.msgs.length, 0, "invalid id must not toast anything");
  // غير موجود → رسالة لطيفة (لا خطأ ولا استثناء)
  const b = run("#card-ghost-xyz12345", { cards: [] });
  assert.equal(b.ret, true);
  assert.ok(b.msgs.some(m => m.includes("لم نجد البطاقة المطلوبة")), "friendly not-found message");
  // موجود لكنه خارج العرض (فلاتر/انتهاء) → صديق
  const c = run("#card-real-card-0001", { cards: [{ id: "real-card-0001" }] }, { noEl: true });
  assert.equal(c.ret, true);
  assert.ok(c.msgs.some(m => m.includes("ليست معروضة")), "friendly hidden message");
  // موجود ومعروض → لفّ بلا رسالة
  const d = run("#card-real-card-0001", { cards: [{ id: "real-card-0001" }] });
  assert.equal(d.ret, true);
  assert.equal(d.msgs.length, 0, "successful route must not toast");
  assert.ok(d.scrolled, "successful route must scroll to the card");
  // بعد القفل والتحميل: البيانات تسبق التوجيه داخل load() (القفل لا يُتجاوز أبدًا)
  const loadIdx = js.indexOf("async function load()");
  const briefIdx = js.indexOf("BRIEF = await r.json()", loadIdx);
  assert.ok(loadIdx > 0 && briefIdx > loadIdx, "BRIEF assignment must be inside load()");
  assert.ok(js.indexOf("routeFromHash();", briefIdx) > briefIdx,
    "route must run strictly after data arrival");
});
