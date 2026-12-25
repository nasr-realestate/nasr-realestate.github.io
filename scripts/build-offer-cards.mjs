#!/usr/bin/env node
/**
 * build-offer-cards — مصدر بيانات «عرض» العام المستقل (قرار I23، تعديل D-10 بتاريخ 2026-12-25).
 *
 * يقرأ my-desk/agent-log.jsonl (مرجع بطاقات المكتب) ولا يأخذ إلا الإدخالات الموسومة
 * صراحةً `"public": true`، ويحوّلها بقائمة بيضاء مغلقة إلى الحقول السبعة التي
 * تستخدمها offer.html فعليًا فقط: id · cat · title · text · facts (بحد أقصى 3) ·
 * link (https فقط) · expires (إلزامي).
 *
 * أي حقل داخلي آخر (tone/source/priority/at/due/owner/status…) لا يمرّ.
 * نمط خصوصية (هاتف مصري/١٠+ أرقام متتالية/بريد) في بطاقة عامة يُوقف التوليد
 * ولا يُنشر مقنّعًا. المخرج ملتزم في assets/data/offer-cards.json ولا يحتوي
 * على generated_at (توليد حتمي قابل لفحص --check)، وصفحة offer.html تجلب
 * هذا الملف وحده — وmy-desk/ يبقى مستبعدًا من بناء Pages كما هو.
 *
 * الاستعمال:
 *   node scripts/build-offer-cards.mjs          # كتابة المخرج العام
 *   node scripts/build-offer-cards.mjs --check  # فشل لو المخرج غائب أو غير متزامن
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const OFFER_ID_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const CATS = new Set(["عرض", "طلب", "فرصة"]);
const PRIVACY_PATTERNS = [
  /\b01\d{9}\b/,
  /\d{10,}/,
  /[^\s@]{1,64}@[^\s@]{1,253}\.[A-Za-z]{2,10}/,
];
const LIMITS = { title: 200, text: 1000, factLabel: 60, factValue: 120 };

function str(value) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

export function buildPublicCards(entries, nowMs = Date.now()) {
  if (!Array.isArray(entries)) throw new Error("offer cards: entries must be an array");
  const seen = new Set();
  const out = [];
  for (const entry of entries) {
    if (!entry || entry.public !== true) continue; // اختيار صريح فقط — لا نشر تلقائي
    const id = str(entry.id).trim();
    if (!OFFER_ID_RE.test(id)) throw new Error(`offer card "${id || "?"}": invalid id`);
    if (seen.has(id)) throw new Error(`offer card "${id}": duplicate id`);
    seen.add(id);
    const expires = str(entry.expires).trim();
    const expiryMs = Date.parse(expires);
    if (!expires || !Number.isFinite(expiryMs)) {
      throw new Error(`offer card "${id}": valid expires is required`);
    }
    if (expiryMs <= nowMs) continue; // منتهية: لا تُولَّد أصلًا
    const text = str(entry.text).trim();
    if (!text) throw new Error(`offer card "${id}": text is required`);
    const title = str(entry.title).trim();
    if (title.length > LIMITS.title || text.length > LIMITS.text) {
      throw new Error(`offer card "${id}": title/text exceeds public length limit`);
    }
    if (entry.facts != null && !Array.isArray(entry.facts)) {
      throw new Error(`offer card "${id}": facts must be an array`);
    }
    const facts = (Array.isArray(entry.facts) ? entry.facts : [])
      .filter((f) => f && str(f.label).trim() && str(f.value).trim())
      .slice(0, 3)
      .map((f) => ({ label: str(f.label).trim(), value: str(f.value).trim() }));
    if (facts.some((f) => f.label.length > LIMITS.factLabel || f.value.length > LIMITS.factValue)) {
      throw new Error(`offer card "${id}": fact exceeds public length limit`);
    }
    const link = typeof entry.link === "string" && /^https:\/\//.test(entry.link) ? entry.link : "";
    const card = {
      id,
      cat: CATS.has(entry.cat) ? entry.cat : "فرصة",
      title,
      text,
      facts,
      link,
      expires,
    };
    if (PRIVACY_PATTERNS.some((re) => re.test(JSON.stringify(card)))) {
      throw new Error(`offer card "${id}": privacy pattern refused — not published`);
    }
    out.push(card);
  }
  return out;
}

export function serializePublicCards(cards) {
  return `${JSON.stringify({ cards }, null, 2)}\n`;
}

export function readAgentLog(filePath) {
  const raw = readFileSync(filePath, "utf8");
  const entries = [];
  raw.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    try {
      entries.push(JSON.parse(line));
    } catch {
      throw new Error(`agent-log line ${i + 1}: invalid JSON`);
    }
  });
  return entries;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const input = join(root, "my-desk", "agent-log.jsonl");
  const output = join(root, "assets", "data", "offer-cards.json");
  const cards = buildPublicCards(readAgentLog(input));
  const serialized = serializePublicCards(cards);
  if (process.argv.includes("--check")) {
    if (!existsSync(output)) throw new Error("assets/data/offer-cards.json missing — regenerate it");
    if (readFileSync(output, "utf8") !== serialized) {
      throw new Error("assets/data/offer-cards.json out of sync — regenerate: node scripts/build-offer-cards.mjs");
    }
    console.log(`offer-cards check ok — ${cards.length} public card(s)`);
    return;
  }
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, serialized, "utf8");
  console.log(`offer-cards wrote assets/data/offer-cards.json — ${cards.length} public card(s)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`build-offer-cards: ${error.message}`);
    process.exitCode = 1;
  }
}
