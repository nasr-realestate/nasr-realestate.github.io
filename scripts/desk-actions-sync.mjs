#!/usr/bin/env node
/**
 * desk-actions-sync.mjs — جسر «جدول إجراءات الفريق» إلى الموقع.
 *
 * يقرأ تصدير CSV من جدول إجراءات المكتب (القراءة العامة للجدول) ويعيد توليده
 * كملف موحّد: my-desk/actions.json — تقرؤه الصفحة نفسها (بلا أي مفاتيح في المتصفح).
 *
 * الاستدعاء:  node scripts/desk-actions-sync.mjs <in.csv> <out.json>
 *
 * قواعد الأمان (حاجز ضد التلاعب — الجدول مفتوح للفريق بالتحرير):
 *   - الأعمدة تُقرأ بأسمائها (البطاقة / الإجراء / الاسم) بغضّ النظر عن ترتيبها.
 *   - الإجراء يجب أن يكون من ALLOWED تحديدًا — غير ذلك يُتجاهَل.
 *   - نص البطاقة إلزامي وبحدّ أقصى؛ الاسم اختياري وبحدّ أقصى.
 *   - الصف الأخير لكل بطاقة يفوز (ترتيب الصفوف تصاعدي = الأحدث آخرًا).
 *   - المخرجات ثابتة تمامًا (بلا توقيت) حتى لا يكتب المشغّل إلا عند تغيير حقيقي.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const ALLOWED = ["تم الرد", "تم التواصل", "جاهز للإرسال", "ملغي"];
export const MAX_CARD = 400;
export const MAX_NAME = 80;

/* محلل CSV بسيط متوافق مع اقتباسات جوجل (حقل بين " "، فاصلة داخله، سطر جديد داخله) */
export function parseCsv(text){
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++){
    const ch = text[i];
    if (inQ){
      if (ch === '"'){
        if (text[i + 1] === '"'){ field += '"'; i++; }
        else inQ = false;
      } else field += ch;
      continue;
    }
    if (ch === '"'){ inQ = true; continue; }
    if (ch === ","){ row.push(field); field = ""; continue; }
    if (ch === "\r") continue;
    if (ch === "\n"){ row.push(field); rows.push(row); row = []; field = ""; continue; }
    field += ch;
  }
  if (field !== "" || row.length){ row.push(field); rows.push(row); }
  return rows;
}

/* صفوف → حالات مسموحة فقط (آخر صف لكل بطاقة يفوز) */
export function buildStatuses(rows){
  if (!rows.length) return [];
  const header = rows[0].map(h => String(h).trim());
  const iT = header.indexOf("البطاقة");
  const iA = header.indexOf("الإجراء");
  const iN = header.indexOf("الاسم");
  if (iT < 0 || iA < 0) return [];            /* تخطيط غير معروف — لا نكتب شيئًا */
  const byCard = new Map(), order = [];
  for (const r of rows.slice(1)){
    const card = String(r[iT] ?? "").trim();
    const action = String(r[iA] ?? "").trim();
    const name = String(r[iN] ?? "").trim().slice(0, MAX_NAME);
    if (!card || card.length > MAX_CARD) continue;
    if (!ALLOWED.includes(action)) continue;  /* أي قيمة أخرى = تلاعب أو خطأ — متجاهَل */
    if (!byCard.has(card)) order.push(card);
    byCard.set(card, { card, action, name });
  }
  return order.map(c => byCard.get(c));
}

function main(){
  const [, , inPath, outPath] = process.argv;
  if (!inPath || !outPath){
    console.error("usage: desk-actions-sync.mjs <in.csv> <out.json>");
    process.exit(2);
  }
  const rows = parseCsv(readFileSync(inPath, "utf8"));
  const statuses = buildStatuses(rows);
  const out = { allowed: ALLOWED, statuses };
  writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(`desk-actions: ${statuses.length} status row(s) → ${outPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
