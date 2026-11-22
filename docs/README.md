# docs/ — الوثائق الداخلية (لا تُنشر على الموقع)

هذا المجلد يجمع وثائق التشغيل والحوكمة والتقارير التي **لا** ينبغي أن تظهر على
`https://nasr-realestate.github.io`. المجلد كله مستبعد في `_config.yml`
(`exclude: docs`)، فلا يولّد Jekyll منه صفحة ولا ينسخ منه ملفًا إلى `_site`.
الحارس الآلي: [`scripts/tests/internal-docs-not-published.test.mjs`](../scripts/tests/internal-docs-not-published.test.mjs).

> **الأصل التاريخي:** كانت هذه الملفات في جذر المستودع، ولكل واحد سطر استبعاد
> مستقل (18 سطرًا). أي وثيقة جديدة كانت تُنسى ⇒ تُنشر علنًا. في 2026-11-03 رجع
> `https://nasr-realestate.github.io/CRM_PHASE4_REVIEW_SECURITY.md` بالحالة 200
> بكامل نصّه. الآن الاستبعاد للمجلد كله بسطر واحد، وأي `CRM_*.md` أو
> `*_RUNBOOK.md` في الجذر يُسقط الاختبار.

## الحوكمة والمراجع الملزمة

| الوثيقة | ماذا تحدد |
| :--- | :--- |
| [`CRM_DATA_GOVERNANCE.md`](CRM_DATA_GOVERNANCE.md) | سياسة حوكمة بيانات CRM ومجلد Drive — المصدر المرجعي الواحد للمخطط والقواعد |
| [`CUSTOMER_SERVICE_RUNBOOK.md`](CUSTOMER_SERVICE_RUNBOOK.md) | اللهجة وحدود الأسعار وقواعد الرد ومصفوفة التصعيد |
| [`LISTING_PUBLISH_RUNBOOK.md`](LISTING_PUBLISH_RUNBOOK.md) | نشر إعلان عقاري من رسالة واحدة: عقد الصور، الصوت، طبقة الذكاء، الدمج والنشر |
| [`ROSTER_WEEKLY_RUNBOOK.md`](ROSTER_WEEKLY_RUNBOOK.md) | تقرير الفرق الأسبوعي في دفتر الاتصال (`scripts/crm/roster-weekly.mjs`) |
| [`CRM_A5_GO_LIVE_RUNBOOK.md`](CRM_A5_GO_LIVE_RUNBOOK.md) | تجهيز A5 للتشغيل الفعلي والفحوص العشرة لـ`live-a5-verify.mjs` |
| [`CRM_A5_L2_RESULT_LEDGER.md`](CRM_A5_L2_RESULT_LEDGER.md) | دفتر نتائج L2 — الدليل المقبول على ملكية السجلات الصناعية |

> `AGENTS.md` و`MASTER_AGENT_CONSTITUTION.md` يبقيان في الجذر (يقرأهما الوكلاء
> تلقائيًا) وهما مستبعدان من النشر كذلك.

## خطط الترحيل (المرحلة 2 — Drive)

| الوثيقة | الحالة |
| :--- | :--- |
| [`CRM_PHASE2_DRIVE_INTAKE_PLAN.md`](CRM_PHASE2_DRIVE_INTAKE_PLAN.md) | تصميم استقبال Drive — غير منفَّذ |
| [`CRM_PHASE2_DRIVE_MIGRATION_PLAN.md`](CRM_PHASE2_DRIVE_MIGRATION_PLAN.md) | خطة الترحيل الآمن إلى `nasr-crm-test-db` (0010 + 0011) |
| [`CRM_PHASE2_DRIVE_T1_RECONCILIATION.md`](CRM_PHASE2_DRIVE_T1_RECONCILIATION.md) | مطابقة Drive ↔ السجل من المصدرين الأصليين |
| [`CRM_PHASE2_DRIVE_T2_DESIGN.md`](CRM_PHASE2_DRIVE_T2_DESIGN.md) | تصميم عوائق T2 وإثباتات محلية |
| [`CRM_PHASE2_DRIVE_0010_D1_TEST_REPORT.md`](CRM_PHASE2_DRIVE_0010_D1_TEST_REPORT.md) | تمرين 0010 على D1 — لم يُطبَّق شيء |
| [`CRM_PHASE2_DRIVE_0011_D1_TEST_REPORT.md`](CRM_PHASE2_DRIVE_0011_D1_TEST_REPORT.md) | تمرين 0011 على D1 — لم يُطبَّق شيء |

## تقارير المرحلة الرابعة والاعتماد

| الوثيقة | ماذا تثبت |
| :--- | :--- |
| [`CRM_PHASE4_ANALYSIS_REPORT.md`](CRM_PHASE4_ANALYSIS_REPORT.md) | تحليل ملفات المصدر واستخراج السجلات ومطابقتها مع CRM (بلا استيراد) |
| [`CRM_PHASE4_REVIEW_PREPARATION.md`](CRM_PHASE4_REVIEW_PREPARATION.md) | تجهيز المراجعة البشرية: تصميم وخطة واختبارات ومخاطر |
| [`CRM_PHASE4_REVIEW_SECURITY.md`](CRM_PHASE4_REVIEW_SECURITY.md) | مراجعة SQL (0009) والتصميم الأمني |
| [`CRM_PHASE4_REVIEW_SQL_APPROVAL.md`](CRM_PHASE4_REVIEW_SQL_APPROVAL.md) | الاعتماد النهائي لهجرة 0009 (تقرير تصميم فقط) |
| [`CRM_PHASE4_REVIEW_TEST_REPORT.md`](CRM_PHASE4_REVIEW_TEST_REPORT.md) | إغلاق ملاحظات مراجعة 0009 (لا تطبيق ولا نشر) |
| [`CRM_PHASE4_REVIEW_REPORT.md`](CRM_PHASE4_REVIEW_REPORT.md) | تقرير تكميلي لاستكمال المرحلة الرابعة (قراءة فقط) |
| [`CRM_PHASE4_VCF514_PROVENANCE.md`](CRM_PHASE4_VCF514_PROVENANCE.md) | مصدر وسبب تسجيل ملف `vcards_20261101_111411.vcf` |

## إضافة وثيقة جديدة

1. ضعها هنا باسم `CRM_*.md` أو `*_RUNBOOK.md` (أو أي اسم آخر — المجلد مستبعد كله).
2. لا تضف front matter: هذه أرشيف، لا صفحات.
3. لا تُضف سطرًا في `exclude` — الحارس يفشل إن أضفت ملفًا بعينه وأغفلت آخر.
4. شغّل `node --test scripts/tests/internal-docs-not-published.test.mjs`.
