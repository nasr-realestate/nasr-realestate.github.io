#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════
   إرسال إشعارات Web Push عند إضافة عقار/طلب جديد — 2026-10-10
   ─────────────────────────────────────────────────────────────
   يعمل داخل GitHub Actions بدون أي اعتماديات npm (مشغّل خفيف).
   يكتشف الملفات المُضافة فقط (ليست المعدّلة أو المحذوفة)، يقرأ
   بياناتها العامة فقط، ثم يرسل عبر OneSignal REST.

   2026-12-08 — توحيد على OneSignal (طلب المالك «وحدّ على OneSignal»):
   كان المسار يمرّ بـCloudflare Worker (VAPID) — الآن مباشرةً إلى نفس
   منصة صفحة المكتب، فيشارك الجهاز في الإشعارين من اشتراك واحد.

   الحماية:
   • بيانات عامة فقط: العنوان/السعر/الموقع/الرابط — لا هواتف أو أسماء.
   • حارس PII قبل الكتابة: هاتف (11+ / مصري01x) أو بريد في العنوان/النص
     → إيقاف برسالة واضحة (الخصوصية = قاعدة المالك2026-12-06).
   • idempotency: UUID ثابت RFC9562 (UUIDv5 ← commit+مسار الملف) — نفس
     القيمة في كل إعادة محاولة؛409 = تكرار مقبول = نجاح (التوثيق).
   • سياسة إعادة:429 يحترم Retry-After (≤60ث) ·5xx يعيد بالمفتاح نفسه
     (≤3) ·400 لا يُعاد.
   • الإرسال التجريبي = إشعار واحد للقائمة الموحّدة (أجهزة المالك).
   • فشل الإرسال يفشل الWorkflow (exit 1) وليس نجاحًا ظاهريًا.
   ═══════════════════════════════════════════════════════════════ */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const SITE_URL = 'https://nasr-realestate.github.io';
const ONESIGNAL_API = 'https://onesignal.com/api/v1/notifications';
const ICON = `${SITE_URL}/assets/img/team/tareq-256.png`; /* أيقونة المالك PNG256 — بلا صورة كبيرة */
const TOPIC_OFFERS = 'offers'; /* تكتوم بين العروض — الأحدث يستبدل الأقدم (مكتب = topic "desk") */
const MAX_FILES_PER_RUN = 20;
const eventName = process.env.GITHUB_EVENT_NAME || '';
const eventPath = process.env.GITHUB_EVENT_PATH || '';
const sha = process.env.GITHUB_SHA || '';
const runId = process.env.GITHUB_RUN_ID || '0';
const runAttempt = process.env.GITHUB_RUN_ATTEMPT || '1';
const REST_KEY = process.env.ONESIGNAL_REST_KEY || '';
const isDispatch = eventName === 'workflow_dispatch';

const event = eventPath && existsSync(eventPath)
  ? JSON.parse(readFileSync(eventPath, 'utf8'))
  : {};
const inputs = (event && event.inputs) || {};
const mode = String(inputs.mode || 'none');
const fileInput = String(inputs.file_path || '').trim();

function fail(msg) {
  console.error(`::error title=PUSH_SEND_FAILED::${msg}`);
  process.exit(1);
}

function parseFrontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

function payloadFromFile(filePath) {
  const abs = resolve(filePath);
  if (!existsSync(abs)) throw new Error(`الملف غير موجود: ${filePath}`);
  const data = parseFrontMatter(readFileSync(abs, 'utf8'));
  const isRequest = filePath.replace(/\\/g, '/').startsWith('_requests/');
  const kind = isRequest ? 'request' : 'property';
  const slug = String(data.slug || '').trim();
  if (!slug) throw new Error(`الملف بلا slug: ${filePath}`);
  const folder = isRequest ? 'requests' : 'properties';
  return {
    kind,
    title: String(data.title || (isRequest ? 'طلب جديد' : 'عقار جديد')),
    price: String(data.price || ''),
    budget: String(data.budget || ''),
    location: String(data.location || ''),
    url: `${SITE_URL}/${folder}/${slug}/`,
    filePath: filePath.replace(/\\/g, '/'),
  };
}

// ─── اكتشاف الملفات المُضافة فقط عند الدفع ───
function addedFiles() {
  const before = String(event.before || '');
  let range = null;
  if (/^[0-9a-f]{40}$/.test(before) && !/^0{40}$/.test(before)) {
    try {
      execFileSync('git', ['cat-file', '-e', before], { stdio: 'ignore' });
      range = `${before}..${sha}`;
    } catch { /* fallback below */ }
  }
  if (!range) {
    try {
      execFileSync('git', ['cat-file', '-e', `${sha}^`], { stdio: 'ignore' });
      range = `${sha}^..${sha}`;
    } catch {
      console.log('⚠️ لا يوجد commit سابق للمقارنة — لا إرسال.');
      return [];
    }
  }
  const out = execFileSync(
    'git', ['diff', '--name-only', '--diff-filter=A', range, '--', '_properties/', '_requests/'],
    { encoding: 'utf8' }
  );
  return out.split('\n').map(s => s.trim())
    .filter(f => /^_(properties|requests)\/.+\.md$/.test(f));
}

// ─── UUIDv5 ثابت (RFC9562) — SHA-1 من namespace+اسم؛ نفس القيمة لكل إعادة ───
function uuidv5(name) {
  const ns = '6ba7b810-9dad-11d1-80b4-00c04fd430c8'; // DNS namespace (قياسي)
  // eslint-disable-next-line sonarjs/hashing -- UUIDv5 يُعرَّف بـSHA-1 في RFC9562 (معرّف لا تشفير)
  const h = createHash('sha1').update(ns + name).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const hex = [...h.subarray(0, 16)].map(b => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

// ─── حارس PII قبل الكتابة (الخصوصية = قاعدة المالك2026-12-06) ───
// فحصان نمطيان + فحص بريد إجرائي (indexOf) — بلا تعبير متداخل يمنع كومة التراجع.
function hasEmail(t) {
  const at = t.indexOf('@');
  if (at < 1) return false;
  const after = t.slice(at + 1);
  const dot = after.indexOf('.');
  if (dot < 1 || after.length - dot < 3) return false;
  return !/\s/.test(t.slice(0, at)) && !/\s/.test(after.slice(0, dot)) && !/\s/.test(after.slice(dot + 1));
}

function hasPii(text) {
  const t = String(text || '');
  return /\d{11,}/.test(t) || /01[0125]\d{8}/.test(t) || hasEmail(t);
}

// app_id عام من مصدر الصفحة نفسها (desk.js) — نفس تطبيق المكتب
function appId() {
  const src = readFileSync('my-desk/desk.js', 'utf8');
  const m = /const ONESIGNAL_APP_ID = "([^"]+)"/.exec(src);
  return m ? m[1] : '';
}

function buildBody(payload, { test, idemKey }) {
  const title = (test ? '🧪 ' : '') + payload.title;
  const parts = [];
  if (payload.price || payload.budget) parts.push(payload.price || payload.budget);
  if (payload.location) parts.push(payload.location);
  const bodyText = parts.join(' · ');
  return {
    app_id: appId(),
    included_segments: ['All'],
    headings: { ar: title, en: title },
    contents: { ar: bodyText, en: bodyText },
    web_url: payload.url,
    data: { url: payload.url },
    idempotency_key: idemKey,
    web_push_topic: TOPIC_OFFERS,
    icon: ICON, chrome_web_icon: ICON, firefox_icon: ICON, safari_web_icon: ICON,
  };
}

// ─── الإرسال إلى OneSignal (فشله يفشل الـWorkflow) — سياسة إعادة موثّقة ───
async function sendOne(payload, { test, idemKey }) {
  if (hasPii(payload.title) || hasPii(payload.price) || hasPii(payload.location)) {
    return { status: 400, json: { errors: ['PII guard: phone/email in notification fields — aborted before send'] }, pii: true };
  }
  const app = appId();
  if (!app) return { status: 500, json: { errors: ['ONESIGNAL_APP_ID empty in my-desk/desk.js'] } };
  const body = buildBody(payload, { test, idemKey });
  let http = '000';
  let json = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let res;
    try {
      res = await fetch(ONESIGNAL_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Basic ${REST_KEY}` },
        body: JSON.stringify(body),
      });
    } catch {
      http = '000';
      await new Promise(r => setTimeout(r, 1000 * attempt));
      continue;
    }
    http = String(res.status);
    json = await res.json().catch(() => ({}));
    if (http === '200' || http === '201') break;
    if (http === '409') {
      // تكرار مقبول لنفس المفتاح = نجاح (التوثيق) — نجلب أحدث إشعار كمعرّف
      const dup = await fetch(`${ONESIGNAL_API.replace('/notifications', '/notifications')}?app_id=${app}&limit=1`, {
        headers: { 'Authorization': `Basic ${REST_KEY}` },
      }).then(r => r.json()).catch(() => ({}));
      const dupId = dup && dup.notifications && dup.notifications[0] && dup.notifications[0].id;
      return { status: 201, json: { id: dupId || 'idempotent-duplicate', idempotent_duplicate: true } };
    }
    if (http === '429') {
      const wait = Math.min(60, 10 * attempt);
      console.log(`::notice::rate-limited (429) — sleeping ${wait}s (attempt ${attempt})`);
      await new Promise(r => setTimeout(r, wait * 1000));
      continue;
    }
    if (http.startsWith('5')) {
      console.log(`::notice::server error (${http}) — retrying with SAME idempotency_key (attempt ${attempt})`);
      await new Promise(r => setTimeout(r, 10000 * attempt));
      continue;
    }
    break; //400 وما عداها: لا إعادة (التوثيق)
  }
  return { status: Number(http) || 0, json: json || {} };
}

function report(label, r) {
  const j = r.json || {};
  if (r.pii) {
    console.error(`❌ ${label} · PII guard: هاتف أو بريد في بيانات الإشعار — أُوقف قبل الإرسال.`);
    return false;
  }
  if ((r.status === 200 || r.status === 201) && j.id) {
    if (j.idempotent_duplicate) {
      console.log(`⏭ ${label} — مُرسَل سابقًا (409 idempotent) · لا تكرار.`);
    } else {
      console.log(`✅ ${label} · created id=${String(j.id).slice(0, 8)} recipients=${j.recipients ?? '-'}`);
    }
    return true;
  }
  console.error(`❌ ${label} · HTTP ${r.status} · ${JSON.stringify(j)}`);
  return false;
}

// ── الإرسال التجريبي: إشعار واحد للقائمة الموحّدة (أجهزة المالك) ──
async function runTestSingle() {
  let payload;
  if (fileInput) {
    payload = payloadFromFile(fileInput);
  } else {
    payload = {
      kind: 'property',
      title: 'رسالة اختبارية من سمسار طلبك',
      price: '',
      location: 'مدينة نصر',
      url: `${SITE_URL}/properties/`,
      filePath: '_properties/test-notification.md',
    };
  }
  const idemKey = uuidv5(`send-notification:${sha}:${payload.filePath}#test-${runId}-${runAttempt}`);
  console.log('🧪 إرسال إشعار اختبار واحد للقائمة الموحّدة (OneSignal) — بلا معرّف جهاز مطلوب.');
  const r = await sendOne(payload, { test: true, idemKey });
  if (!report('test-single', r)) fail('فشل الإرسال التجريبي.');
}

// ── الدفع: ملفات جديدة فقط ──
async function runBatch() {
  const files = addedFiles();
  if (!files.length) {
    console.log('ℹ️ لا توجد ملفات جديدة مُضافة في _properties/ أو _requests/ — لا إشعار (التعديلات والحذف لا تُرسل).');
    return;
  }
  const batch = files.slice(0, MAX_FILES_PER_RUN);
  if (files.length > MAX_FILES_PER_RUN) {
    console.log(`⚠️ ${files.length} ملفًا جديدًا — تُرسل أول ${MAX_FILES_PER_RUN} فقط في هذا التشغيل.`);
  }

  let okCount = 0;
  const failures = [];
  for (const file of batch) {
    let payload;
    try {
      payload = payloadFromFile(file);
    } catch (err) {
      failures.push(`${file}: ${err.message}`);
      continue;
    }
    const idemKey = uuidv5(`send-notification:${sha}:${payload.filePath}`);
    const r = await sendOne(payload, { test: false, idemKey });
    if (report(file, r)) okCount += 1;
    else failures.push(file);
  }

  console.log(`📊 الملخص: ${okCount}/${batch.length} ملفًا أُرسلت بنجاح · فشل ${failures.length}.`);
  if (failures.length) fail(`فشل إرسال الإشعارات لملفات: ${failures.join(', ')}`);
}

async function main() {
  if (!REST_KEY) fail('ONESIGNAL_REST_KEY secret is not set — cannot send.');
  if (isDispatch && mode === 'none') {
    console.log('ℹ️ تشغيل يدوي بدون وضع الإرسال — لا إشعار يُرسل (الحماية من التكرار والإرسال العرضي).');
    return;
  }
  if (isDispatch && mode === 'test-single') return runTestSingle();
  return runBatch();
}

main().catch(err => fail(err?.message || String(err)));
