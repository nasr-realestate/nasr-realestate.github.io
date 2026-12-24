// PR9 (مانوس) — امتداد الحصانة: ما يفحصه هذا الحارس وما لا يفحصه (صراحة):
// ✔ مغطّى: my-desk/brief.json · أرشيف my-desk/reports/*.json · agent-log.jsonl ·
//   نص الإشعار داخل الـworkflow (مُشتق من headline + cards[].text المُهيكلة) ·
//   مسارات git add المنشورة · fixtures الاختبار · رمز الدخول الفعلي (يُشتق
//   داخليًا دون طباعته أبدًا) في كل ملفات الاختبار.
// ✖ لا يغطيه (معروف ومقصود): تاريخ git · صفحات _properties و_data وملفات
//   الصوت/الصور · سجلات CI المؤقتة قبل النشر · نصوص NOTIFY اليدوية التي
//   يكتبها المالك بنفسه في workflow_dispatch (بلا مراجعة آلية — بقراره) ·
//   معرّفات UUID داخل ملفات البنية (Cloudflare account في الـworkflow) وضوابط
//   الاختبار المُعلَنة — لذلك يُفحص UUID على ملفات البيانات فقط.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";

const read = p => readFileSync(p, "utf8");

// معلن علنًا للتعاون بين زملاء العقارات — يُزال قبل الفحص (قرار المالك)
const OFFICE = ["201133548289", "01133548289"];
const stripOffice = t => OFFICE.reduce((s, x) => s.split(x).join(""), t);

const PHONE_PATTERNS = [
  { re: /(^|[^0-9])01[0-2][0-9]{8}([^0-9]|$)/, what: "local mobile" },
  { re: /\+?201[0125][0-9]{8}/, what: "intl mobile" },
];
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const dataFiles = [
  "my-desk/brief.json",
  ...readdirSync("my-desk/reports").filter(f => f.endsWith(".json"))
    .map(f => `my-desk/reports/${f}`),
  "my-desk/agent-log.jsonl",
  "scripts/tests/fixtures/desk-brief-old.json",
  "scripts/tests/fixtures/desk-brief-new.json",
];
function walkMarkdown(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = `${dir}/${name}`;
    if (statSync(full).isDirectory()) walkMarkdown(full, out);
    else if (name.endsWith(".md")) out.push(full);
  }
  return out;
}

const docFilesForPinScan = [
  "my-desk/README.md",
  "AGENTS.md",
  "MASTER_AGENT_CONSTITUTION.md",
  "README.md",
  ...walkMarkdown("docs"),
].filter(f => {
  try { return statSync(f).isFile(); } catch { return false; }
});
const allFiles = [...dataFiles, ".github/workflows/desk-digest.yml",
  ...readdirSync("scripts/tests").filter(f => f.endsWith(".mjs")).map(f => `scripts/tests/${f}`),
  ...docFilesForPinScan];

test("privacy scope: brief + reports + agent-log + fixtures contain no forbidden data", () => {
  for (const f of dataFiles){
    const t = stripOffice(read(f));
    for (const { re, what } of PHONE_PATTERNS){
      assert.ok(!re.test(t), `${f}: forbidden ${what} found`);
    }
    assert.ok(!UUID_RE.test(t), `${f}: forbidden uuid/crm-id found`);
  }
});

test("privacy scope: notification text is structured-only and git publishes allowlisted paths", () => {
  const wf = read(".github/workflows/desk-digest.yml");
  const wfT = stripOffice(wf);
  for (const { re, what } of PHONE_PATTERNS){
    assert.ok(!re.test(wfT), `workflow: forbidden ${what} in notification pipeline`);
  }
  // جسم الإشعار = مقتطف البطاقة المتغيّرة وحدها (لا نصوص ثلاث بطاقات ولا حقول اتصال)
  assert.match(wf, /\.headline \/\/ "تحديث جديد في المكتبة"/, "body must fall back to headline field");
  assert.match(wf, /\.snippet \/\/ empty/, "body must come from the target-card snippet only");
  assert.ok(!wf.includes('.cards[]? | "• " + .text'),
    "joining three full card texts into the body is no longer allowed");
  assert.ok(!/\$\{[^}]*phone[^}]*\}/i.test(wf), "no phone interpolation into message");
  // ما يُنشر من الـCI = brief.json + reports/ فقط (مصادقة على مخرجات CI)
  const adds = wf.split("\n").map(l => l.trim()).filter(l => l.startsWith("git add "));
  assert.ok(adds.length >= 1, "git add missing");
  for (const l of adds){
    const args = l.slice("git add ".length);
    assert.ok(args === "my-desk/brief.json my-desk/reports/",
      `CI may only publish allowlisted paths, got: ${args}`);
  }
});

test("privacy scope: the real PIN never appears in any test file or Markdown doc (derived, never printed)", () => {
  const deskSrc = read("my-desk/desk.js");
  const hash = (deskSrc.match(/PIN_HASH\s*=\s*"([0-9a-f]{64})"/) || [])[1];
  assert.ok(hash, "PIN_HASH missing from desk.js");
  // اشتق الرمز داخليًا (آليته: sha256("mydesk:" +4 أرقام)) دون طباعته أبدًا
  let real = "";
  for (let i = 0; i < 10000 && !real; i++){
    const cand = String(i).padStart(4, "0");
    if (createHash("sha256").update("mydesk:" + cand).digest("hex") === hash) real = cand;
  }
  assert.ok(real,
    "PIN mechanism changed — update this guard (expected sha256('mydesk:'+4 digits))");
  const re = new RegExp(`(^|[^0-9])${real}([^0-9]|$)`);
  for (const f of allFiles){
    const src = read(f);
    assert.ok(!re.test(src), `${f} must not contain the real PIN digits`);
    assert.ok(!src.includes(hash), `${f} must not contain the PIN digest`);
  }
});
