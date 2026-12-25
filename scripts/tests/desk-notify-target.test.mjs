// حرس مسار إشعار المكتبة (أمر عمليات مانوس 2026-12-05):
// البطاقة المتغيّرة فعليًا → المقتطف الآمن → الرابط العميق → التصنيف الصادق
// للإرسال — وحدات نقيّة تُختبَر بلا OneSignal وبلا متصفح وبلا شبكة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { pickTargetCard, buildSnippet, notifyTitle, deepLink, maskPrivate,
  parseCreateResponse, buildPayload, GENERAL_URL,
  pickCardById, buildPayloadForCard } from "../desk-notify-target.mjs";

const read = p => readFileSync(p, "utf8");
const wf = read(".github/workflows/desk-digest.yml");
const js = read("my-desk/desk.js");

const card = (id, over = {}) =>
  ({ id, text: "نص البطاقة الأصلي المختصر", cat: "عرض", priority: "normal",
     at: "2026-12-04", tone: "good", ...over });

/* ──1. البطاقة المتغيّرة: ليست بالضرورة الأولى ── */
test("target: new card (not first) wins — id+snippet+link come together", () => {
  const a = card("a-2026-12-01-existing");
  const b = card("a-2026-12-05-brandnew", { text: "نص بطاقة جديدة تمامًا للشراء", cat: "طلب", priority: "high" });
  const oldB = { cards: [a] }, newB = { cards: [a, b] };
  const p = buildPayload(oldB, newB);
  assert.equal(p.result, "target");
  assert.equal(p.id, "a-2026-12-05-brandnew", "must pick the NEW card even when it is not first");
  /* البطاقة b داخلية (بلا وسم public) ⇒ بلا رابط عميق ?c= — بوابة I20؛
     الرابط العميق للبطاقة العامة فقط (اختبار I20 أدناه) */
  assert.equal(p.url, GENERAL_URL, "internal target card must land on the general page");
  assert.ok(p.snippet.startsWith("نص بطاقة جديدة"), "snippet must come from the same targetCard");
  assert.equal(p.title, notifyTitle(b), "title must come from the same targetCard");
});

test("target: edited card routes to the edited one", () => {
  const a1 = card("a-2026-12-04-editme", { text: "النص القديم قبل التعديل" });
  const a2 = card("a-2026-12-04-editme", { text: "النص الجديد بعد تعديل حقيقي" });
  const p = buildPayload({ cards: [a1] }, { cards: [a2] });
  assert.equal(p.result, "target");
  assert.equal(p.id, "a-2026-12-04-editme");
  assert.ok(p.snippet.startsWith("النص الجديد"), "snippet must reflect the EDITED content");
});

test("target: priority then expiry ordering (documented rule)", () => {
  const normal = card("a-normal", { priority: "normal", expires: "2026-12-06T22:00:00.000Z" });
  const urgent = card("a-urgent", { priority: "urgent", expires: "2026-12-09T22:00:00.000Z" });
  const r1 = pickTargetCard({ cards: [] }, { cards: [normal, urgent] });
  assert.equal(r1.card.id, "a-urgent", "urgent beats a nearer expiry");
  const soon = card("a-soon", { priority: "high", expires: "2026-12-06T22:00:00.000Z" });
  const late = card("a-late", { priority: "high", expires: "2026-12-10T22:00:00.000Z" });
  const r2 = pickTargetCard({ cards: [] }, { cards: [late, soon] });
  assert.equal(r2.card.id, "a-soon", "equal priority → nearest expiry wins");
});

/* ──2. الطوابع الإدارية وحدها = بلا هدف وبلا إشعار ── */
test("target: admin-stamp-only change yields general destination, never a random id", () => {
  const a = card("a-2026-12-04-stable");
  const oldB = { cards: [a], generated_at: "2026-12-05T01:00:00.000Z" };
  const newB = { cards: [{ ...a, expires: "2026-12-06T22:00:00.000Z" }], generated_at: "2026-12-05T17:00:00.000Z" };
  const p = buildPayload(oldB, newB);
  assert.equal(p.result, "no_change", "expires/generated_at churn is not a content change (PR8 gate)");
  assert.equal(p.url, GENERAL_URL, "no card changed → general desk link");
  assert.equal(p.id, "");
  const r = pickTargetCard({ cards: [] }, { cards: [] });
  assert.equal(r.card, null);
});

/* ──2ب. الإحصاءات وحدها = بلا إشعار (طلب المالك2026-12-08 «قلّل الإشعارات المملة») ── */
test("stats-only change yields no notification target; workflow gates on it", () => {
  const a = card("a-2026-12-08-stats");
  const oldB = { cards: [a], stats: { contacts: 4 }, metrics: { offers_today: 1 } };
  const newB = {
    cards: [a], stats: { contacts: 99 }, metrics: { offers_today: 7 },
    headline: "الأرقام هي اللي اتغيرت", generated_at: "2026-12-08T17:00:00.000Z",
  };
  const p = buildPayload(oldB, newB);
  assert.equal(p.result, "no_change",
    "stats/metrics/headline churn must not produce a notification target");
  /* والمشغّل يوقف الإرسال حين لا هدف — حتى لا يمرّ إشعار عام بلا بطاقة */
  assert.match(wf, /skipped_no_card_change/,
    "workflow must skip the push when no card is new or changed");
  assert.match(wf, /target_result/,
    "workflow must gate on the picked target result before sending");
});

/* ──3. المقتطف: قصير، صادق من البطاقة، آمن لشاشة القفل ── */
test("snippet: short, word-boundary, strictly a prefix of the selected card", () => {
  const long = "كلمة ".repeat(60) + "النهاية";
  const p = buildPayload({ cards: [] }, { cards: [card("a-long", { text: long })] });
  assert.ok(p.snippet.length <= 140, `snippet too long: ${p.snippet.length}`);
  assert.ok(p.snippet.endsWith("…"));
  const body = p.snippet.slice(0, -1);
  const clean = long.replace(/\s+/g, " ").trim();
  assert.ok(clean.startsWith(body), "snippet must be a prefix of the card text (no invention)");
  assert.equal(clean[body.length], " ", "cut must land on a word boundary, never mid-word");
  /* حارس I19: لا يُعيد الكلمة الأولى وحدها — الكلمات تبقى حتى حد القصّ */
  const words = body.split(" ").filter(Boolean);
  assert.ok(words.length >= 10,
    `snippet must keep words up to the cut — got only ${words.length} word(s) (first-word trap)`);
  assert.ok(body.length >= 80, `snippet body must be substantial, got ${body.length} chars`);
});

test("snippet: phones and emails are masked before the payload is built", () => {
  const dirty = card("a-pii", { text: "اتصل على 01012345678 أو test@example.com قبل الغد" });
  const p = buildPayload({ cards: [] }, { cards: [dirty] });
  assert.ok(!p.snippet.includes("01012345678"), "phone must never reach the lock screen");
  assert.ok(!p.snippet.includes("test@example.com"), "email must never reach the lock screen");
  assert.equal(maskPrivate("رقم 01123456789 هنا"), "رقم … هنا");
});

test("title: from the target card category/priority, injection-safe", () => {
  assert.equal(notifyTitle(null), "📌 جديد من المكتب");
  assert.ok(notifyTitle(card("x", { cat: "طلب" })).includes("طلب"));
  assert.ok(notifyTitle(card("x", { cat: "عرض", priority: "urgent" })).includes("عاجل"));
  const t = notifyTitle(card("x", { cat: 'عرض"Injected' }));
  assert.ok(!t.includes('"'), "quotes must not leak into the title");
});

test("deepLink: validated id only — otherwise the general offer page", () => {
  assert.equal(deepLink("a-2026-12-05-ba1ad39a"),
    "https://nasr-realestate.github.io/offer.html?c=a-2026-12-05-ba1ad39a");
  assert.equal(deepLink("01133548289"), GENERAL_URL, "phone-like id → general");
  assert.equal(deepLink("x" + "9".repeat(10)), GENERAL_URL, "7+ digit run → general");
  assert.equal(deepLink(""), GENERAL_URL);
  /* الوجهة الشخصية بطلب المالك2026-12-06 — لا مكتبي بفلاته */
  assert.equal(GENERAL_URL, "https://nasr-realestate.github.io/offer.html");
});

test("I20: internal card never gets a deep link — public card keeps it", () => {
  const internalOld = { cards: [card("a-2026-12-01-old")] };
  const internalNew = card("a-2026-12-05-internal",
    { text: "ملاحظة داخلية للفريق فقط", cat: "إداري" });
  const p1 = buildPayload(internalOld, { cards: [internalNew] });
  assert.equal(p1.result, "target");
  assert.equal(p1.url, GENERAL_URL, "internal card must land on the general offer page");
  assert.ok(!p1.url.includes("?c="), "no deep link for a non-public card");
  const pubNew = card("a-2026-12-05-public",
    { text: "عرض عام للعملاء", cat: "عرض", public: true });
  const p2 = buildPayload(internalOld, { cards: [pubNew] });
  assert.equal(p2.url, deepLink(p2.id), "public card keeps its deep link");
  const brief = { cards: [card("a-2026-12-07-in", { text: "داخلي صريح" })] };
  const p3 = buildPayloadForCard(brief, "a-2026-12-07-in");
  assert.equal(p3.url, GENERAL_URL, "card-mode internal card must stay general too");
});

/* ──4. تصنيف استجابة الإرسال: لا نجاح صامت ── */
test("classify: id=created only; errors/no-id/recipients=0 are explicit states", () => {
  assert.equal(parseCreateResponse({ id: "n-1", recipients: 5 }).result, "created");
  assert.equal(parseCreateResponse({ id: "n-1", recipients: 0 }).result,
    "rejected_no_valid_subscriptions");
  assert.equal(parseCreateResponse({ errors: ["All included players are not subscribed"] }).result,
    "rejected_with_errors");
  assert.equal(parseCreateResponse({ id: "n-9", errors: ["bad"] }).result, "rejected_with_errors",
    "errors must win even when an id is present");
  assert.equal(parseCreateResponse({}).result, "no_id");
  assert.equal(parseCreateResponse("not-json").result, "no_id");
  const c = parseCreateResponse({ id: "n-2" });
  assert.equal(c.id, "n-2", "created must carry the id for the stats lookup");
});

/* ──5. الـworkflow: التوصيل الصادق ── */
test("workflow: target script wired end-to-end; honest results; gate kept", () => {
  assert.match(wf, /node scripts\/desk-notify-target\.mjs "\$old_brief" my-desk\/brief\.json/,
    "payload must be built by the target script from old vs new brief");
  assert.match(wf, /--classify-create/, "response must pass through the classifier");
  assert.match(wf, /cp my-desk\/brief\.json \/tmp\/brief-old\.json/, "old brief must be captured before rebuild");
  /* تحديث بقرار المالك2026-12-06 («النقر يؤدي إلى البطاقة… أنا موافق»):
     قرار #373 يبقى: التغيير الآلي يرتبط بالبطاقة المتغيّرة وحدها (target script).
     I20 (2026-12-25): الرابط يُقرأ من الحمولة وحدها — البطاقة العامة فقط
     تحمل الرابط العميق؛ الداخلية واليدوية بلا هدف تهبطان على الصفحة العامة
     التي تعرض آخر بطاقة عامة، وبلا احتياطي cards[0] — مع بقاء حارس التحقق
     من المعرّف في bash قبل قبول أي رابط عميق. */
  assert.ok(!/target=\$\(jq[^\n]*cards\[0\]/.test(wf),
    "cards[0] must still never choose the auto-change target (PR373)");
  assert.match(wf, /announce_url=\$\(printf '%s' "\$target" \| jq -r '\.url \/\/ empty'\)/,
    "click url must come from the payload itself — single source (I20)");
  assert.ok(!/cards\[0\]\.id/.test(wf),
    "no cards[0] fallback may synthesize a deep link (I20)");
  assert.match(wf, /web_url:\$url, data:\{url:\$url\}/, "web_url and data.url must share the validated url");
  assert.match(wf, /\^\[a-z0-9\]\[a-z0-9-\]\{0,62\}/, "bash guard must still validate any deep-link id");
  assert.match(wf, /url="https:\/\/nasr-realestate\.github\.io\/offer\.html"/,
    "notification must land on the personal offer page — not the filtered desk");
  assert.match(wf, /steps\.commit\.outputs\.changed == '1' && inputs\.publish == true && inputs\.approval == 'REVIEWED_AND_APPROVED'/,
    "automatic push must require reviewed publication approval");
  assert.match(wf, /inputs\.test == true/, "manual test must remain explicit");
  assert.match(wf, /reviewed_sha=\$reviewed_sha/, "deploy must target the exact generated commit SHA");
  assert.match(wf, /commit_sha=\$GITHUB_SHA/, "stable brief must use its reviewed current SHA");
  assert.match(wf, /if: inputs\.publish == true && inputs\.approval == 'REVIEWED_AND_APPROVED'/,
    "reviewed deployment must not depend on a fresh digest commit");
  assert.match(wf, /group: my-desk-digest/, "concurrency group must serialize overlapping runs");
  assert.match(wf, /result=skipped_missing_secret/, "missing secret must be an announced skip");
  assert.match(wf, /result=rejected_no_valid_subscriptions/, "no-subscription must be a visible failure");
  assert.match(wf, /result=no_id/, "missing id must be a visible failure");
  assert.match(wf, /exit 1 ;;/, "rejections must fail the step, not pass silently");
  assert.match(wf, /result=created id=/, "created must be labelled as creation only");
  assert.match(wf, /delivery_est=.*clicked=/, "post-create stats must distinguish delivery estimate vs clicks");
  assert.match(wf, /ليس إثبات عرض/, "created must not be claimed as delivered/shown");
});

test("workflow: small owner icon kept, no big image, contract documented", () => {
  assert.match(wf, /chrome_web_icon:\$img/, "chrome_web_icon must stay");
  assert.match(wf, /firefox_icon:\$img/, "firefox_icon must stay");
  assert.ok(!/large_icon|big_picture|chrome_web_image/.test(wf), "no large image field allowed");
  assert.match(wf, /tareq-256\.png/, "owner photo PNG256 must stay");
  assert.match(wf, /Safari/, "Safari icon limitation must be documented");
  assert.match(wf, /api\.onesignal\.com/, "new-endpoint migration decision must be documented");
  assert.match(wf, /Authorization: Basic \$ONESIGNAL_REST_KEY/, "Basic auth must stay with the documented path");
});

test("OneSignal AI reply (2026-12-07, «ادمج كل شيء»): idempotency, topic, PII guard, retry policy", () => {
  assert.match(wf, /idempotency_key:\$idem/, "payload must carry the deterministic idempotency_key");
  assert.match(wf, /uuid|RFC9562|UUIDv5/i, "idempotency key derivation must be documented as RFC9562 UUID");
  assert.match(wf, /409.*treated as success/s, "idempotent duplicate (409) must count as success, not error");
  assert.match(wf, /Retry-After/, "429 must honour the Retry-After header");
  assert.match(wf, /web_push_topic/, "desk notifications must share one topic (newest replaces older)");
  assert.match(wf, /PII guard/, "pre-send phone/email guard must abort before touching OneSignal");
  const statsWf = read(".github/workflows/onesignal-stats.yml");
  assert.match(statsWf, /sleep 3600/, "stats job must wait an hour (delivery numbers are registration-based)");
  assert.match(statsWf, /onesignal\.com\/api\/v1\/notifications/, "stats job must read via the OneSignal API");
  assert.match(statsWf, /_diag\/onesignal/, "mature stats must land in _diag/onesignal/");
  assert.match(statsWf, /workflow_run/, "stats job must be triggered by a completed desk-digest run");
});

test("privacy: no secrets, phones, or subscription ids in notify code/fixtures", () => {
  const region = wf.slice(wf.indexOf("OneSignal push"), wf.indexOf("List OneSignal devices"));
  assert.ok(region.length > 500, "notify region must exist");
  assert.ok(!/\b01[0125]\d{8}\b/.test(region), "no phone number in the notify step");
  assert.ok(!/Authorization: Basic [A-Za-z0-9]/.test(region), "no literal key material — env only");
  const script = read("scripts/desk-notify-target.mjs");
  assert.ok(!/\b01[0125]\d{8}\b/.test(script.replace(/01\[0125\]\\d\{8\}/g, "")),
    "no real phone in the target script (its own regex pattern excluded)");
  assert.ok(!script.includes("ONESIGNAL_REST_KEY"), "target script must not touch the secret");
});

/* ──6. واجهة الإشعارات: الإذن وحده لا يكفي ── */
test("UI: browser permission alone never shows «subscribed»", () => {
  const pick = re => { const m = js.match(re); assert.ok(m, `extract ${re}`); return m[0]; };
  const src = pick(/function notifViewState[\s\S]*?\n}/);
  const f = new Function(src + "; return notifViewState;")();
  // إذن مسموح بلا اشتراك/تفعيل — لا يُعرض «مفعّل» ولا يُخفى الزر
  for (const ready of [true, false]){
    for (const hasSub of [false, true]){
      for (const optedIn of [false, true]){
        if (ready && hasSub && optedIn) continue;
        const v = f({ permission: "granted", hasSub, optedIn, ready });
        assert.ok(!v.text.includes("مفعّل ✓"),
          `permission-only state must not claim subscribed (ready=${ready} hasSub=${hasSub} optedIn=${optedIn})`);
        assert.equal(v.active, false);
      }
    }
  }
  const on = f({ permission: "granted", hasSub: true, optedIn: true, ready: true });
  assert.equal(on.active, true);
  assert.ok(on.text.includes("مفعّل"));
  assert.ok(!("subId" in on) && !JSON.stringify(on).match(/\d{6,}/),
    "state must never carry or print a subscription id");
  const denied = f({ permission: "denied" });
  assert.equal(denied.showBtn, false);
  assert.ok(denied.text.includes("محظورة"));
  const def = f({ permission: "default" });
  assert.equal(def.showBtn, true);
  assert.ok(def.btnLabel.includes("فعّل"));
});

test("UI: readSub reports existence only — never returns the id", () => {
  const m = js.match(/const readSub = \(\) => \{[\s\S]*?\n  \}/);
  assert.ok(m, "readSub must exist");
  assert.ok(m[0].includes("hasSub: !!(u && u.id)"), "must reduce the id to a boolean");
  assert.ok(!/return\s+u\.id/.test(m[0]), "must never return the raw subscription id");
});

/* ──7. الرابط العميق: بعد القفل، مع الفلاتر، وباتجاه الأرشيف ── */
test("deep-link: plan covers archive / filters / scroll decisions", () => {
  const pick = re => { const m = js.match(re); assert.ok(m, `extract ${re}`); return m[0]; };
  const src = pick(/function planDeepLink[\s\S]*?\n}/);
  const f = new Function(src + "; return planDeepLink;")();
  assert.equal(f({ inBrief: false, visibleNow: false, elFound: false, filtersOn: false }), "archive");
  assert.equal(f({ inBrief: true, visibleNow: false, elFound: false, filtersOn: false }), "archive");
  assert.equal(f({ inBrief: true, visibleNow: true, elFound: true, filtersOn: false }), "scroll");
  assert.equal(f({ inBrief: true, visibleNow: true, elFound: false, filtersOn: true }), "clear_filters");
  assert.equal(f({ inBrief: true, visibleNow: true, elFound: false, filtersOn: false }), "hidden");
  // واجهة الأرشيف: رسالة موجّهة + لا يتجاوز القفل (load() بعد الفتح فقط — مغطى في my-desk.test)
  assert.ok(js.includes("تصفّح التقارير السابقة أسفل الصفحة"), "archive path must explain where to go");
  assert.ok(js.indexOf("routeFromHash();", js.indexOf("BRIEF = await r.json()")) > 0,
    "routing stays strictly after data arrival post-unlock");
});

/* ──8. مصدر الأيقونة والرابط العميق (بلا تخمين — من المستودع نفسه) ── */
test("icon: approved owner photo is a tracked file, not a guessed URL", () => {
  assert.match(wf, /https:\/\/nasr-realestate\.github\.io\/assets\/img\/team\/tareq-256\.png/,
    "payload icon must point at the site's own approved photo path");
  assert.ok(existsSync("assets/img/team/tareq-256.png"),
    "the icon file must exist in the repo (no guessed/remote URL)");
  assert.ok(!/chrome_web_image|large_icon|big_picture/.test(wf), "no large image field");
});

test("deep-link: hash routing runs only after unlock+load; id validated; desk root fallback", () => {
  // القفل: التوجيه داخل load() بعد فتح القفل فقط (init: unlocked → boot → load)
  const bootIdx = js.indexOf("function boot()");
  assert.ok(bootIdx > 0, "boot must exist");
  assert.ok(js.indexOf("routeFromHash();", js.indexOf("BRIEF = await r.json()")) > 0,
    "routing must run strictly after data arrival (never pre-unlock)");
  assert.ok(/if \(ok\)\{[^}]*boot\(\)/.test(js), "boot (and thus routing) only on unlocked path");
  // المعرّف يُتحقَّق ثم يُبنى الرابط من الهدف نفسه — وإلا الصفحة العامة
  assert.equal(deepLink("a-2026-12-05-ba1ad39a"),
    "https://nasr-realestate.github.io/offer.html?c=a-2026-12-05-ba1ad39a");
  assert.equal(deepLink("01133548289"), GENERAL_URL, "phone-like id must fall back to offer root");
  // مسار المكتب نفسه يحمل المعالج (parseCardHash في desk.js)
  assert.ok(js.includes("CARD_HASH_RE"), "desk must parse #card- hashes itself");
});

/* ── إرسال من البطاقة نفسها — بعد استقرارها (طلب المالك2026-12-07) ── */
test("card mode: payload built from the named card — never a neighbour", () => {
  /* البطاقة المستهدفة عامة ⇒ تحتفظ برابطها العميق (I20)؛ الداخلية بلا ?c= */
  const a = card("a-2026-12-07-ab363698",
    { text: "طلب عاجل: شقة تصلح مكتب إداري أول عباس العقاد", cat: "طلب", priority: "urgent", public: true });
  const b = card("a-2026-12-07-other");
  const brief = { cards: [b, a] };
  const p = buildPayloadForCard(brief, "a-2026-12-07-ab363698");
  assert.equal(p.result, "target");
  assert.equal(p.id, "a-2026-12-07-ab363698");
  assert.ok(p.snippet.startsWith("طلب عاجل"), "snippet must come from the NAMED card");
  assert.equal(p.title, notifyTitle(a), "title must come from the NAMED card");
  assert.equal(p.url, "https://nasr-realestate.github.io/offer.html?c=a-2026-12-07-ab363698");
  assert.equal(pickCardById(brief, "a-2026-12-07-other").id, "a-2026-12-07-other");
});

test("card mode: unknown id refuses — no fallback to a random card", () => {
  const brief = { cards: [card("a-2026-12-07-real")] };
  assert.equal(buildPayloadForCard(brief, "missing-id"), null);
  assert.equal(pickCardById(brief, "missing-id"), null);
  assert.equal(buildPayloadForCard({ cards: [] }, "a-2026-12-07-x"), null);
});

test("workflow: notify waits for the live page (owner rule 2026-12-07) and can target one card", () => {
  // دفع الـbot لا يُطلق deploy.yml (قاعدة GITHUB_TOKEN) — نشر صريح بعد الـcommit
  assert.match(wf, /gh workflow run deploy\.yml/,
    "bot brief commit must dispatch a deploy itself");
  assert.match(wf, /if: inputs\.publish == true && inputs\.approval == 'REVIEWED_AND_APPROVED'/,
    "deploy dispatch must require explicit review even when no digest commit is needed");
  assert.match(wf, /commit_sha=\$GITHUB_SHA/,
    "unchanged digest must deploy the exact current master SHA");
  // بوابة الاستقرار قبل OneSignal — «الإشعار يظهر قبل إنشاء البطاقة» ممنوع
  assert.match(wf, /live=settled after/,
    "must wait until the live brief carries the same content");
  assert.match(wf, /الإشعار مُلغى حتى لا يسبق بطاقته/,
    "timeout must cancel the send — never send before the card settles");
  /* بوابة I20: الرابط العميق للبطاقة العامة فقط — لا ?c= لبطاقة داخلية */
  assert.match(wf, /announce_url=.*public/,
    "announce_url must derive from the payload itself (internal stays general)");
  assert.doesNotMatch(wf, /offer\.html\?c=/,
    "workflow must not build a deep link itself — single source is buildPayload");
  // إرسال موجّه من البطاقة نفسها عبر card_id
  assert.match(wf, /card_id:/, "card_id dispatch input missing");
  assert.match(wf, /desk-notify-target\.mjs --card "\$CARD_ID" my-desk\/brief\.json/,
    "card_id must build the payload from the named card");
});
