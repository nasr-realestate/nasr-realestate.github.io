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
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/, "noindex missing");
  assert.match(html, /brief\.json/, "page must fetch brief.json");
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
    assert.match(html, /reports\/index\.json/, "page must fetch the reports index");
    assert.match(html, /data-act=/, "per-card action button missing");
    // الرابط يُبنى بالتركيب ("wa.me/" + WA_TARGET + "?text=") — نحرس البنية لا النص الحرفي
    assert.match(html, /WA_TARGET = "201133548289"/, "office WhatsApp number must stay pinned");
    assert.match(html, /wa\.me\/" \+ WA_TARGET \+ "\?text=/,
      "action must build the office WhatsApp URL");
    assert.match(html, /WA_ACTIONS/, "inline action chips missing");
    // قوالب حسب نوع البطاقة (عرض → طلب تفاصيل؛ طلب → عرض مناسب) + شارة التصنيف
    assert.match(html, /CHIP_TEMPLATES/, "type-aware WhatsApp templates missing");
    assert.match(html, /أرسل لي التفاصيل كاملة/, "offer template missing");
    assert.match(html, /لدي عرض مناسب/, "request template missing");
    assert.match(html, /cat-pill/, "category badge missing");
    // عطل2026-12-02: الشرائح تحمل data-msg والمحدِّس بحث عن data-chip → نقر ميّت
    assert.match(html, /closest\("button\[data-msg\]"\)/,
      "chip click selector must match the chip attribute (data-msg)");
    // صورة المالك أعلى المكتب: شاشة القفل + الشريط (طلب2026-12-02)
    assert.match(html, /team\/tareq-160\.webp/, "owner photo must top the desk page");
    assert.ok(!/<div class="logo">🏠<\/div>/.test(html), "house emoji must be replaced by the owner photo");
    // شريط تعاون الزملاء: مدخل دائم لإدخال عرض/طلب إلى المكتب
    assert.match(html, /id="addBtn"/, "cooperation submit bar missing");
    assert.match(html, /تعاون بين زملاء العقارات/, "cooperation template missing");
    // هوية الإشعار = صورة المالك لا شعار الموقع (طلب2026-12-02)
    // PNG256 لا webp: توثيق OneSignal يهمل أيقونة ويب غير PNG/JPG/GIF (شكوى2026-12-03)
    const wf = read(".github/workflows/desk-digest.yml");
    assert.match(wf, /tareq-256\.png/, "push notification avatar must be owner photo (PNG256)");
    // بلا صورة كبيرة: طلب2026-12-04 «صغيره دائريه كأي اشعار عادي» — الأيقونة الصغيرة فقط
    assert.doesNotMatch(wf, /chrome_web_image/,
      "large photo (chrome_web_image) must stay removed — owner wants only small circular icon");
    assert.match(wf, /icon:\$img, chrome_web_icon:\$img/,
      "small circular icon fields missing from push payload");
    assert.match(html, /apple-touch-icon/, "iOS notification icon (apple-touch-icon) missing");
    // إشعار الترحيب الإنجليزي («Thanks for subscribing!» بلا أيقونة) ممنوع — شكوى المالك
    //2026-12-03 «لا أريد إشعار ترحيب… ودعنا ننتهي»؛ مكتوم في الكود منذ12-01 ويجب أن يبقى
    assert.match(html, /welcomeNotification\s*:\s*\{\s*disable\s*:\s*true\s*\}/,
      "welcome notification must stay muted (owner rule: no welcome push)");
    // قناة التنبيه المتفق عليه مع المالك (فرصة/عرض/حدث مهم)
    assert.match(wf, /notify:/, "custom notify input missing");
    assert.match(wf, /inputs\.notify != null && inputs\.notify != ''/,
      "notify step gate missing");
    // رؤية الأجهزة المستقبِلة: السجلات تصل EOF من بيئة العمل (blob.core.windows.net
    // خارج المضيفات) — فردّ الإشعار يظهر كملاحظة، واللائحة خطوة مستقلة بلا إرسال.
    assert.match(wf, /::notice::OneSignal id=/,
      "push response must surface as a readable annotation (recipients count)");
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
    // سجل الإشعارات (قراءة فقط): يكشف ما سجّله النظام عن كل اختبار — بلا إرسال
    assert.match(wf, /notifications\?app_id=\$app_id/,
      "notification history (view-only) missing");
    assert.match(wf, /has\("recipients"\)/,
      "create-response must distinguish absent recipients from real 0");
    // حد GitHub ~10 ملاحظات notice لكل خطوة: السجل يجب أن يكون خطوة مستقلة
    // وإلا يُقتطع قسم الأجهزة (قياس2026-12-04: 12 ملاحظة فقط خرجت بالخطوة الواحدة)
    assert.ok((wf.match(/inputs\.devices == true/g) || []).length >= 2,
      "notification history must be its own step (10-annotation cap per step)");
    assert.match(html, /id="toast"/, "guidance toast missing");
    assert.ok(!html.includes("docs.google.com"),
      "sheet flow must stay gone (owner: واتساب هو الأساس)");
    assert.match(html, /archBanner/, "archive banner (report view) missing");
  } finally {
    writeFileSync(logPath, origLog);
    writeFileSync(briefPath, origBrief);
    if (origReport !== null) writeFileSync(reportPath, origReport);
    else { try { unlinkSync(reportPath); } catch {} }
    if (origIndex !== null) writeFileSync(indexPath, origIndex);
  }
});
