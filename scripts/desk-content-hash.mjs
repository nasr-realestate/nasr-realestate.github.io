#!/usr/bin/env node
/**
 * desk-content-hash — تجزئة محتوى brief.json لكشف «التغيير الجوهري» (مانوس PR8).
 *
 * القاعدة (معروضة للمالك للمراجعة في وصف PR8):
 *   داخل المقارنة (محتوى عمل فعلي): كل شيء — cards (نص، due، at، cat، tone،
 *     priority، status، owner، id)، deals، stats، metrics، headline، features، schema.
 *   خارج المقارنة (طوابع إدارية مشتقة من وقت التشغيل وحده):
 *     - generated_at  : يُعاد كتابته في كل تشغيل دون أي محتوى جديد (سبب
 *                       «إشعار كل ليلة بلا سبب» — قياس مانوس).
 *     - expires       : صلاحية تُشتق تلقائيًا «نهاية غد بتوقيت القاهرة» وتتجدد
 *                       مع كل تشغيل — تغييرها يُخفي/يظهر بطاقة في العرض الحيّ
 *                       (سلوك الصفحة) ولا يعني عملًا جديدًا. due (موعد حقيقي)
 *                       يبقى داخل المقارنة.
 *
 * الاستعمال:
 *   node scripts/desk-content-hash.mjs my-desk/brief.json   → سطر sha256 واحد
 *
 * الاستيراد الاختباري: import { contentHash, contentPart } from "./desk-content-hash.mjs"
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TOP_ADMIN = ["generated_at"];
const CARD_ADMIN = ["expires"];

export function contentPart(brief){
  if (!brief || typeof brief !== "object") return null;
  const out = {};
  for (const k of Object.keys(brief).sort()){
    if (TOP_ADMIN.includes(k)) continue;
    if (k === "cards" && Array.isArray(brief.cards)){
      out.cards = brief.cards.map(c => {
        if (!c || typeof c !== "object") return c;
        const cc = {};
        for (const ck of Object.keys(c).sort()){
          if (!CARD_ADMIN.includes(ck)) cc[ck] = c[ck];
        }
        return cc;
      });
    } else {
      out[k] = brief[k];
    }
  }
  return out;
}

export function contentHash(brief){
  return createHash("sha256").update(JSON.stringify(contentPart(brief))).digest("hex");
}

/* تشغيل مباشر فقط — الاستيراد في الاختبارات لا ينفّذ الطباعة */
if (process.argv[1] && process.argv[1].endsWith("desk-content-hash.mjs")){
  const p = process.argv[2];
  if (!p){
    console.error("usage: desk-content-hash.mjs <brief.json>");
    process.exit(2);
  }
  try{
    console.log(contentHash(JSON.parse(readFileSync(p, "utf8"))));
  }catch(e){
    console.error(String((e && e.message) || e));
    process.exit(1);
  }
}
