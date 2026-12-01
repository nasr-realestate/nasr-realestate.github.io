// حرس «مكتبي» (my-desk) — الصفحة + المشغّل + الدستور + robots.
// لا يفحص الأمان العام؛ يثبّت العقود التي لا يجوز كسرها:
//   الصفحة noindex وباب رمزها قائم، brief.json واحد صالح، السجل JSONL صالح،
//   المشغّل قراءة-فقط بحواجز مثبتة، والدستور والـrobots يذكران المجلد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";

const read = p => readFileSync(p, "utf8");

test("page exists, is noindex, and reads only its own brief.json", () => {
  assert.ok(existsSync("my-desk/index.html"), "my-desk/index.html missing");
  const html = read("my-desk/index.html");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/, "noindex missing");
  assert.match(html, /brief\.json/, "page must fetch brief.json");
  // لا نداءات لعناوين خارجية — الصفحة تعمل من مجلدها وحده.
  // استثناء مقصود وحيد: CDN تطبيق OneSignal (إشعارات Web Push) — لا بديل عنه
  // للنموذج الموزَّع، والصفحة تتدهور بلطف لو غاب (رسالة خطأ في صف الإشعارات).
  // (وأيضاً رابط الموقع نفسه — setDefaultUrl ليست نداءً خارجيًا)
  const ALLOWED_EXTERNAL = [
    /^https:\/\/cdn\.onesignal\.com\//,
    /^https:\/\/nasr-realestate\.github\.io\//
  ];
  const externals = (html.match(/https?:\/\/(?!www\.w3\.org)[^\s"'`]+/g) || [])
    .filter(u => !ALLOWED_EXTERNAL.some(re => re.test(u)));
  assert.equal(externals.length, 0, `external URLs in page: ${externals.join(", ")}`);
  // إشعارات المكتبة: صف الزر + معرّف التطبيق + ملف الـSW على الجذر
  assert.match(html, /const ONESIGNAL_APP_ID/, "ONESIGNAL_APP_ID constant missing");
  assert.match(html, /id="notifBtn"/, "notification enable button missing");
  assert.ok(existsSync("OneSignalSDKWorker.js"), "OneSignal service worker file missing");
  // باب الرمز: مفتاح SHA-256 بطول64 على الأقل.
  const m = html.match(/PIN_HASH\s*=\s*"([0-9a-f]{64,})"/);
  assert.ok(m, "PIN_HASH (64-hex) missing — page must stay gated");
  // حمايات الفتح الثلاث (قياس2026-12-01: «لا يفتح حتى بالـPIN»):
  // تطبيع الأرقام العربية، وبديل SHA-256 لو غاب crypto.subtle، وcatch ظاهر.
  assert.match(html, /function normalizePin/, "Arabic-Indic digit normalization missing");
  assert.match(html, /function sha256Fallback/, "pure-JS SHA-256 fallback missing");
  assert.match(html, /تعذّر فتح الرمز/, "visible crypto-failure message missing");
  // لا لوحة مفاتيح النظام أصلًا: القيمة من ضغطات لوحة الصفحة فقط
  // (قياس2026-12-01: المفتاح صحيح والكود يفتح، لكن نص لوحة الهاتف لا يصل نظيفًا)
  assert.ok(!html.includes('id="pin"'), "system-keyboard input must be gone");
  assert.match(html, /id="pad"/, "in-page numeric keypad missing");
  assert.match(html, /data-d="del"/, "keypad delete key missing");
  // لا مرجع متبقٍ للحقل المحذوف — سطر واحد كهذا يقتل السكربت عند التحميل
  assert.ok(!/getElementById\("pin"\)/.test(html), "dangling #pin reference would kill the script");
  // إخفاء حقيقي للقفل: display في قاعدة .lock{...} يتجاوز [hidden] في UA —
  // سبب «الصحيحة لا تفتح ولا رسالة» (لقطة2026-12-0118:56:4 نقاط بلا خطأ والقفل باقٍ).
  const lockBase = html.match(/\.lock\{([^}]*)\}/);
  assert.ok(lockBase, ".lock base rule missing");
  assert.ok(!/display\s*:/.test(lockBase[1]),
    "display in .lock base rule overrides [hidden] — the lock can never hide");
  assert.match(html, /\.lock:not\(\[hidden\]\)\{display:flex/,
    "lock must opt into flex only when it is visible");
  // يُجرَّب المدخل كما هو وبعد التطبيع معًا
  assert.match(html, /Array\.from\(new Set\(\[raw\.trim\(\), norm\]\)\)/, "raw+normalized candidates missing");
});

test("unlock helpers: Arabic digits normalize and fallback SHA-256 is correct", () => {
  const html = read("my-desk/index.html");
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const np = js.match(/function normalizePin[\s\S]*?\n}/);
  const fb = js.match(/function sha256Fallback[\s\S]*?\n}/);
  assert.ok(np && fb, "helpers not extractable");
  // تطبيع بدون DOM
  const normalizePin = new Function(`${np[0]}; return normalizePin;`)();
  assert.equal(normalizePin("٥٦٦٦"), "5666", "Arabic-Indic digits");
  assert.equal(normalizePin("۵۶۶۶"), "5666", "Persian digits");
  assert.equal(normalizePin(" 5 6 6 6 "), "5666", "spaces stripped");
  assert.equal(normalizePin("５６６６"), "5666", "fullwidth digits");
  assert.equal(normalizePin("\u200E5666\u200F"), "5666", "bidi marks stripped");
  assert.equal(normalizePin("abcd"), "", "non-digits removed (diagnostic path)");
  // البديل يجب أن يطابق node:crypto — بما فيها الاستدعاءات المتتالية
  // (النسخة المخزَّنة كانت تُتلف بعد أول استدعاء — قياس مُثبت).
  const fbFn = new Function(`${fb[0]}; return sha256Fallback;`)();
  for (const v of ["mydesk:5666", "abc", "", "mydesk:1111"]){
    assert.equal(fbFn(v), createHash("sha256").update(v).digest("hex"),
      `fallback mismatch for ${JSON.stringify(v)}`);
  }
  // والمفتاح المعروض يطابق تجزئة الرمز المعتمد
  const pin = html.match(/PIN_HASH\s*=\s*"([0-9a-f]{64,})"/)[1];
  assert.equal(createHash("sha256").update("mydesk:5666").digest("hex"), pin,
    "PIN_HASH must be sha256('mydesk:5666')");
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
    // لا هواتف ولا مفاتيح في السجل (الصفحة على نطاق عام).
    assert.ok(!/\d{10,}/.test(e.text), `line ${i + 1}: phone-like digits in text`);
    assert.ok(!/(ghp_|AKIA|Bearer\s)/i.test(e.text), `line ${i + 1}: secret-like text`);
  }
});

test("desk-digest.mjs is read-only over sources and writes only brief.json", () => {
  const src = read("scripts/desk-digest.mjs");
  // الكتابة الوحيدة المسموحة: writeFileSync لـbrief.json.
  const writes = src.match(/writeFileSync\([^,]+/g) || [];
  assert.equal(writes.length, 1, `unexpected write targets: ${writes.join(", ")}`);
  assert.match(writes[0], /BRIEF/, "the only write must be brief.json");
  // لا شبكة ولا استدعاءات قاعدة في السكربت.
  assert.ok(!/fetch\(|https?:\/\//.test(src), "script must not call the network");
});

test("workflow: SELECT-only barrier, masked token, commit limited to brief.json", () => {
  const wf = read(".github/workflows/desk-digest.yml");
  assert.match(wf, /read-only barrier/, "read-only barrier missing");
  assert.match(wf, /::add-mask::/, "token must be masked");
  assert.match(wf, /SELECT\*/, "barrier must allow only SELECT head");
  // أي سطر يذكر التوكن يجب أن يكون إمّا تنقيعًا (add-mask) أو تعبير ${{ }} أو تعليقًا.
  for (const line of wf.split("\n").filter(l => /CLOUDFLARE_API_TOKEN/.test(l))){
    // مسموح: تنقيع، تعبير workflow، اختبار فراغية ${VAR:-}، أو تعليق.
    assert.ok(/add-mask|\$\{\{|\$\{CLOUDFLARE_API_TOKEN|#/.test(line),
      `token echoed outside masking: ${line.trim()}`);
  }
  assert.match(wf, /git add my-desk\/brief\.json/, "commit must add brief.json only");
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
  try {
    const before = JSON.parse(origBrief);
    const probe = { at: new Date().toISOString().slice(0, 10), tone: "info",
      text: "بطاقة اختبار للآلية", expires: "2099-01-01T00:00:00.000Z" };
    writeFileSync(logPath, origLog + JSON.stringify(probe) + "\n");
    execSync("node scripts/desk-digest.mjs", { stdio: "pipe" });
    const after = JSON.parse(read(briefPath));
    assert.equal(after.schema, 1);
    assert.ok(after.stats.properties >= 100, "properties count lost");
    assert.equal(after.stats.clients, before.stats.clients, "D1-derived stats must be preserved without flags");
    assert.ok(after.cards.some(c => c.text === "بطاقة اختبار للآلية"),
      "injected agent card must survive the digest");
    assert.ok(Date.parse(after.generated_at) >= Date.parse(before.generated_at), "generated_at must move forward");
  } finally {
    writeFileSync(logPath, origLog);
    writeFileSync(briefPath, origBrief);
  }
});
