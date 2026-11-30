# دليل تشغيل الموصلات — CONNECTORS RUNBOOK

حالة الوثيقة: سارية — إجراءات تشغيلية مُتحقَّق منها بالتجربة (لا افتراضات).
الإصدار: 1.0 · التاريخ: 2026-11-30

> **الدور:** هذا الملف هو «كيف نفعل» لكل موصّل: Cloudflare · GitHub والنشر ·
> Google Drive/Docs/Gmail. هو يُقرأ بعد [`AGENTS.md`](../AGENTS.md) و
> [`MASTER_AGENT_CONSTITUTION.md`](../MASTER_AGENT_CONSTITUTION.md) عند **أي مهمة
> اتصال** (§0 من AGENTS.md).
>
> **الحدود:** القواعد والحوكمة تبقى في مواضعها — بيانات CRM وDrive في
> [`CRM_DATA_GOVERNANCE.md`](./CRM_DATA_GOVERNANCE.md) (المصدر المرجعي الواحد)،
> وسلوكيات العمل في الدستور §9–§10. هذا المرجع يوثّق **الآلية المُتحقَّق منها
> عمليًا** ويُصحَّح بأي قياس جديد مع تأريخه.

---

## 0. القواعد العامة فوق كل موصّل

1. **القيم (أسرار) لا تُطلب في المحادثة، ولا تُطبع، ولا تُحفظ في Git.**
2. **أسرار GitHub لا تُقرأ إطلاقًا** — لا عبر الواجهة ولا عبر API: القيمة تُعرف
   لحظة إنشائها فقط (مقيس: `GET .../actions/secrets` ⇒ 403 بلا صلاحيات أسرار).
3. **نمط الاختبار الآمن:** أنشئ أثرًا خاصًا بك (اسم يبدأ `ARENA-TEST-`) ثم احذفه؛
   **لا تمس بيانات حقيقية أبدًا** لاختبار اتصال.
4. **كل ادعاء اتصال يُؤيَّد بدليل:** run ID أو HTTP status أو معرّف ملف — لا
   «يبدو أنها تعمل».
5. عند الفشل ميّز: صلاحية ≠ شبكة ≠ خدمة ≠ كود (دستور §10).

---

## 1. Cloudflare — الكتابة والتحديث تتم عبر GitHub Actions فقط

### 1.1 الحقيقة البيئية (مقيس 2026-11-30)

| القياس | النتيجة |
| :--- | :--- |
| `curl https://api.cloudflare.com` من بيئة العمل | **HTTP=000** — `SSL_ERROR_SYSCALL` ⇒ المحجوب جزئيًا/كليًا |
| قيمة توكن في متغيّرات البيئة | **لا شيء** |
| `wrangler` CLI | غير مثبّت |
| ⇒ **الطريق الوحيد للكتابة** | تشغيل مسارات GitHub Actions التي تحمل السرّ |

### 1.2 السرّ المرجعي (حالة 2026-11-30)

- **`CLOUDFLARE_DEPLOY_TOKEN`** — المرجع الوحيد النشط. مُتحقَّق منه حيًّا في
  2026-11-30: كل بوابات الفحص HTTP 200 (حساب، 10 قواعد D1، 5 عمال، workers.dev،
  التوكن `active`).
- **`ARENA_CLOUDFLARE_TOKEN`** — **حُذف من أسرار المستودع في 2026-11-28** (ظنّ
  المالك أنه سبب فشل قديم؛ السبب الحقيقي كان فرق بيانات — انظر I17). حُوّل عنه
  **24 مرجعًا في 21 ملفًا** عبر PR #294 (2026-11-30) بوضع `CLOUDFLARE_DEPLOY_TOKEN`
  أولًا والاسم القديم كاحتياط في السلسلة.
- **لم يُمس:** `deploy-properties-sync.yml` و`deploy-mcp-gateway.yml` — سلسلتهما
  من 7 أسماء لا تزال تحلّ لسرّ قائم (عمليتا نشرهما نجحتا بعد الحذف).
- **القيم لا تُستعاد:** حذف سرّ من GitHub لا يُعكس؛ أي تدوير توكن = إنشاء توكن
  جديد على Cloudflare ثم تحديث القيمة في GitHub يدويًا من لوحة المالك.

### 1.3 ماذا تُكتب بهذه الصلاحية (مُتحقَّق)

| العملية | الحالة | الدليل (2026-11-30) |
| :--- | :--- | :--- |
| **DML** (INSERT/UPDATE/DELETE على D1) | ✅ مُثبت | write-proof `46463439236`: `d1=ok:insert-delete-proven`، `cleanup=verified-absent` |
| **DDL** (CREATE/ALTER/DROP TABLE) | ✅ **يعمل** | أُثبت 2026-11-30: write-proof `46517128946` = `ddl=ok:created+dropped` — الرفض السابق `SQLITE_AUTH` كان بسبب بادئة `_cf_` **المحجوزة** في اسم جدول الاختبار نفسه لا الصلاحيات (مصفوفة `46514808334`: neutral=ok / _cf_=blocked على نفس القاعدة) |
| نشر Workers/KV/الإشعارات | ✅ يعمل | `deploy-properties-sync` `46420158003` و`Push Notifications Setup` `46463811155` ناجحة |

### 1.4 مسارات الكتابة/التحديث/النشر المعتمدة

| الغرض | المسار | الطريقة |
| :--- | :--- | :--- |
| فحص اتصال (قراءة فقط) | `crm-cloudflare-readonly-preflight.yml` | `gh workflow run ... --ref master` — البوابة الحالية: `DEPLOY-PREFLIGHT-MIRROR all-gates-ok` |
| تشخيص فرق النسخة (قراءة فقط) | `crm-d1-backup-diff-diagnose.yml` | `gh workflow run ... --ref master` — ينشر أسماء الجداول المختلفة عبر annotation؛ نتائجه تُقرأ من `check-runs/{id}/annotations` |
| إثبات كتابة آمن | `crm-cloudflare-write-proof.yml` | يتطلب العبارة اليدوية `PROVE-CLOUDFLARE-WRITE`؛ قاعدة اختبار فقط؛ تنظيف ذاتي (الحراسة الخمس في `cf-workflow-secret-safety.test.mjs`) |
| تحديث بيانات / هجرات / تشخيص | مسارات `crm-*` | `gh workflow run <name> --ref master` + راقب `gh run watch` |
| نشر العمال | `deploy-properties-sync.yml` · `deploy-mcp-gateway.yml` · `crm-worker-deploy-only.yml` · `push-notify-setup.yml` | بالدمج إلى `master` (أو dispatch الصريح) |
| التحقق بعد النشر | `gh run list --branch master` | سجّل run ID ونتيجته (دستور §10) |

### 1.5 ممنوع (محرّس آليًا حيث أمكن)

- لا تطبع التوكن ولا تكتبه في ملف أو artifact أو **اسم فحص** (`::add-mask::` قبل
  أول نداء؛ لا `set -x`).
- لا تُشغّل مسارًا يحمل التوكن بـ `push`/`pull_request`/`schedule` — dispatch
  يدوي فقط.
- لا تعطّل حارسًا لأنه كشف مشكلة؛ لا تغيّر توكن إنتاجي لمجرد نجاح اختبار.

---

## 2. GitHub — المستودع والدمج والنشر

- **المصادقة:** `gh` مسجّل باسم `nasr-realestate` (مقيس 2026-11-30). صلاحياته
  **لا تشمل إدارة/قراءة الأسرار** (`403`) — لا تحاول `gh secret list` ولا تعدّ
  القيمة من هنا.
- **الفروع:** اعمل على فرع الجلسة `arena/*` فقط؛ لا تدفع إلى `master` مباشرة؛
  الدمج عبر PR: `gh pr create` ثم `gh pr merge <n> --merge`.
- **نشر الموقع:** الدمج إلى `master` يشغّل `Deploy Jekyll with Plugins` +
  اختبارات العمال + SonarCloud — راقبها دائمًا بعد الدمج (`gh run list --branch
  master`) وسجّل النتيجة.
- **قبل أي PR:** `npm ci --no-audit --no-fund --ignore-scripts` ثم `npm test`
  (أخضر كاملًا) — إلزامي (AGENTS.md §3).
- **الأسرار في GitHub:** تُدار من واجهة المالك: Settings → Secrets and variables →
  Actions. لا تُنشأ من المحادثة ولا تُقرأ منها.

---

## 3. Google Drive · Docs · Gmail (موصلات Arena)

- **التحقق الدوري:** `validate_credential` لكل موصّل (مقيس 2026-11-30: الثلاثة
  ناجحة). حساب Gmail: `footcai.555@gmail.com`.
- **نمط اختبار الكتابة/الحذف الآمن** (مُنمذَج حيًّا في جلسة 2026-11-30):

| الموصّل | الخطوات (على أثرك أنت فقط) |
| :--- | :--- |
| Drive | `create_file` باسم يبدأ `ARENA-TEST-` → `trash_file` → `delete_file` (حذف نهائي) — يثبت الإنشاء والحذف دون لمس أي ملف قائم |
| Docs | `create_document` → `append_text` → `get_document_text` للتحقق من القراءة |
| Gmail | `create_draft` → `delete_draft` — **لا تُرسل بريد حقيقي لاختبار الاتصال أبدًا** |

- **القراءة الآمنة:** `list_files`/`search_files`، `get_profile`، `list_messages`
  بفلتر محدّد — بلا أثر.
- **بيانات العملاء والسجلات:** قبل أي لمسة اقرأ
  [`CRM_DATA_GOVERNANCE.md`](./CRM_DATA_GOVERNANCE.md) أولًا بلا استثناء
  (AGENTS.md §1). سجل العملاء يبقى في Drive خاصًا ولا يُحفظ في Git.
- إن كان الموصّل غير متاح في الجلسة، **افصح بذلك صراحةً ولا تدّعِ المراجعة**.

---

## 4. خريطة «أريد أن…» السريعة

| الطلب | ما تفعله |
| :--- | :--- |
| أريد التحقق من كلود | `gh workflow run crm-cloudflare-readonly-preflight.yml --ref master` ثم `gh run watch` |
| أريد كتابة/تحديث بيانات في D1 | مسار `crm-*` المناسب (تأكد أنه مسار الاختبار إن كنت تجرب) — DML مُثبت، DDL مُثبت أيضًا (2026-11-30) |
| أريد نشر تغيير موقع | فرع → `npm test` أخضر → PR → دمج → راقب `Deploy Jekyll with Plugins` |
| أريد نشر عامل/تحديث كلود | عدّل `_worker` على الفرع → PR → دمج (مسارات `deploy-*`) → راقب run النشر |
| أريد كتابة/حذف ملف في Drive أو Docs أو Gmail | نمط الاختبار الآمن أعلاه؛ بيانات حقيقية = حوكمة CRM أولًا |
| أريد قيمة سرّ | **لا يمكن** — أنشئ/حدّث من واجهة المالك فقط (لا تُسأل القيمة في المحادثة) |

---

## 5. مشكلات مفتوحة مرتبطة (مقيسة — التفاصيل في [`os/ISSUES.md`](./os/ISSUES.md))

- **I17 — `backup-data-differs-from-source`:** النسخة الاحتياطية المُوثّقة لقاعدة
  CRM تختلف عن مصدر D1. فشل قبل حذف السرّ (run `44191655876` في 2026-11-18) وبعده
  (`46463047020` و`46463838087` في 2026-11-30) — **ليس بسبب السرّ**.
  **مُشخَّصة ثم مُصلَحة وأُغلقت 2026-11-30** (run `46475695576`): schema=eq؛
  8 جداول تشغيلية فقط مختلفة ⇒ النسخة قِدَم. العلاج (خيار أ بتفويض المالك):
  حد D1 هو `CF 7406` (10/10) كان يمنع الإنتاج — تحرير خانتين (حذف نسختين
  قديمتين؛ إحداهما كانت REF_BACKUP فأُعيد تثبيتها في PR #307) ثم نسخة جديدة
  `nasr-crm-test-db-backup-20261130` عبر `crm-phase2-backup.yml` وفحص digest=100%
  ثلاثي؛ **run `46488030561` أخضر: `backup-and-stable-source-match-local-restore-passed`** —
  التفاصيل في [`os/ISSUES.md`](./os/ISSUES.md) (I17).
- **I18 — DDL (أُغلقت 2026-11-30):** الرفض `SQLITE_AUTH` كان بسبب بادئة `_cf_`
  المحجوزة في اسم جدول الاختبار نفسه لا الصلاحيات — مصفوفة `46514808334`
  (neutral=ok / _cf_=blocked على نفس القاعدة) ثم write-proof `46517128946`
  = `ddl=ok:created+dropped` بعد تصحيح الاسم (PRs #309–#310) — التفاصيل في
  [`os/ISSUES.md`](./os/ISSUES.md) (I18).

---

## 6. سجل القياسات (append-only بالتأريخ)

| التاريخ | القياس |
| :--- | :--- |
| 2026-11-30 | `validate_credential` Drive/Docs/Gmail = ناجح للثلاثة |
| 2026-11-30 | فحص من master `46463838087` = `DEPLOY-PREFLIGHT-MIRROR all-gates-ok` + كل المخزونات HTTP 200 |
| 2026-11-30 | write-proof `46463439236` = `write-proven` (DML) + `cleanup=verified-absent`؛ DDL = محظور (اسم اختبار معيب ببادئة `_cf_` المحجوزة) — ثم مصفوفة `46514808334` أثبتت السبب، وwrite-proof `46517128946` = `ddl=ok:created+dropped` |
| 2026-11-30 | `curl api.cloudflare.com` = HTTP=000 (محجوب من البيئة) |
| 2026-11-30 | API أسرار GitHub = 403 (لا صلاحيات قراءة/إدارة أسرار) |
| 2026-11-30 | PR #294: تحويل 24 مرجعًا في 21 ملفًا إلى `CLOUDFLARE_DEPLOY_TOKEN` أولًا؛ مسارات master بعد الدمج: Agent-Worker ✓ · Push-Notify ✓ · SonarCloud ✓ · sealed-ingest ✓ |
