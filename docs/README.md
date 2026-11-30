# docs/ — الوثائق الداخلية (لا تُنشر على الموقع)

حالة الوثيقة: سارية — فهرس الوثائق الداخلية وسياساتها.
الإصدار: 1.1 · التاريخ: 2026-11-22

هذا المجلد يجمع وثائق التشغيل والحوكمة والتقارير التي **لا** ينبغي أن تظهر على
`https://nasr-realestate.github.io`. المجلد كله مستبعد في `_config.yml`
(`exclude: docs`)، فلا يولّد Jekyll منه صفحة ولا ينسخ منه ملفًا إلى `_site`.
الحارس الآلي: [`scripts/tests/internal-docs-not-published.test.mjs`](../scripts/tests/internal-docs-not-published.test.mjs)،
وخادم المعاينة المحلي يحجب مقطع `docs` كله (2026-11-22).

> **الأصل التاريخي:** كانت هذه الملفات في جذر المستودع، ولكل واحد سطر استبعاد
> مستقل (18 سطرًا). أي وثيقة جديدة كانت تُنسى ⇒ تُنشر علنًا. في 2026-11-03 رجع
> `https://nasr-realestate.github.io/CRM_PHASE4_REVIEW_SECURITY.md` بالحالة 200
> بكامل نصّه. الآن الاستبعاد للمجلد كله بسطر واحد، وأي `CRM_*.md` أو
> `*_RUNBOOK.md` في الجذر يُسقط الاختبار.

## تصنيف حالة الوثائق (إلزامي من 2026-11-22 — المرحلة 1 من مخطط نظام التشغيل)

كل ملف Markdown في هذا المجلد (بما فيه `os/`) يحمل سطر `حالة الوثيقة:` بإحدى القيم الخمس:

| القيمة | المعنى |
| :--- | :--- |
| سارية | مرجع ملزم نافذ الآن — يُتبع |
| مطبقة | موثقة ومنفذة في الكود/الأنظمة (تُستخدم للقدرات لا للقواعد) |
| معلقة | مسودة أو بانتظار اعتماد أو غير منفذة بعد |
| متقاعدة | استُبدلت أو تخص حالة زمنية سابقة — تُقرأ للتاريخ لا للتنفيذ |
| مرجعية فقط | قياس/تقرير/إثبات لحظة معينة — لا يمنح صلاحية ولا يثبت حالة قائمة (دستور §2) |

الحارس: [`scripts/tests/os-registry-structure.test.mjs`](../scripts/tests/os-registry-structure.test.mjs) يُسقط البناء إن خلا ملف من سطر الحالة أو خرج عن القيم الخمس. التصنيف مبدئي من المرحلة 1 ويُصحَّح بأدلة عبر PR؛ والنص الملزم يظل متن الوثيقة نفسها.

## سياسة مكان التقارير (المرحلة 1)

- **تقارير الجرد والتدقيق والتشخيص المستقبلية:** إما هنا في `docs/` بتصنيف «مرجعية فقط»، أو في `_diag/` للتشخيصات التشغيلية المؤرخة — **لا في جذر المستودع أبدًا** (ملفات الجذر تُنشر).
- **تقارير جلسات بناء نظام التشغيل:** مدخلها الوحيد هو `os/SESSION_HANDOFF.md` — لا ملف تقرير مستقل لكل جلسة إلا بقرار مالك موثق.
- سياسة الفروع (تسمية/عمر/تنظيف) تنتظر قرار المالك D6 — راجع `os/ISSUES.md` (I9).

## نظام التشغيل — `docs/os/` (المرجع: [`os/ARENA_OPERATING_SYSTEM_BLUEPRINT.md`](os/ARENA_OPERATING_SYSTEM_BLUEPRINT.md))

| الملف | دوره | الحالة |
| :--- | :--- | :--- |
| [`os/ARENA_OPERATING_SYSTEM_BLUEPRINT.md`](os/ARENA_OPERATING_SYSTEM_BLUEPRINT.md) | المخطط المعتمد لبناء نظام التشغيل (قرار D4) | سارية |
| [`os/UNIT_0_PROJECT.md`](os/UNIT_0_PROJECT.md) | منهجية البناء ودورة حياة الوحدات الـ12 | معلقة — مسودة 0.1 |
| [`os/UNIT_1_IDENTITY.md`](os/UNIT_1_IDENTITY.md) | ترتيب القراءة وخريطة المراجع والذاكرة بين الجلسات | معلقة — مسودة 0.1 |
| [`os/PROGRESS.md`](os/PROGRESS.md) | حالة المراحل والوحدات ونقطة الاستئناف | سارية |
| [`os/DECISIONS.md`](os/DECISIONS.md) | قرارات المالك وسجل الموافقات (append-only) | سارية |
| [`os/ISSUES.md`](os/ISSUES.md) | سجل الفجوات والمشكلات بمالك ومرحلة لكل بند | سارية |
| [`os/SESSION_HANDOFF.md`](os/SESSION_HANDOFF.md) | التسليم الجلسي — آخر مدخل هو نقطة الاستئناف | سارية |
| [`os/CAPABILITY_REGISTRY.md`](os/CAPABILITY_REGISTRY.md) | القدرات: موثقة/مطبقة/متاحة بدليل مؤرخ | سارية |

## الحوكمة والمراجع الملزمة

| الوثيقة | ماذا تحدد | الحالة |
| :--- | :--- | :--- |
| [`CRM_DATA_GOVERNANCE.md`](CRM_DATA_GOVERNANCE.md) | سياسة حوكمة بيانات CRM ومجلد Drive — المصدر المرجعي الواحد للمخطط والقواعد | سارية |
| [`CUSTOMER_SERVICE_RUNBOOK.md`](CUSTOMER_SERVICE_RUNBOOK.md) | اللهجة وحدود الأسعار وقواعد الرد ومصفوفة التصعيد | سارية |
| [`LISTING_PUBLISH_RUNBOOK.md`](LISTING_PUBLISH_RUNBOOK.md) | نشر إعلان عقاري من رسالة واحدة: عقد الصور، الصوت، طبقة الذكاء، الدمج والنشر | سارية |
| [`CONNECTORS_RUNBOOK.md`](CONNECTORS_RUNBOOK.md) | تشغيل الموصلات «كيف يُنفَّذ»: Cloudflare عبر Actions · GitHub والدمج والنشر · Drive/Docs/Gmail — آليات مُتحقَّق منها بالقياس | سارية |
| [`ROSTER_WEEKLY_RUNBOOK.md`](ROSTER_WEEKLY_RUNBOOK.md) | تقرير الفرق الأسبوعي في دفتر الاتصال | سارية |
| [`CRM_A5_GO_LIVE_RUNBOOK.md`](CRM_A5_GO_LIVE_RUNBOOK.md) | تجهيز A5 للتشغيل الفعلي والفحوص العشرة لـ`live-a5-verify.mjs` | سارية |
| [`CRM_A5_L2_RESULT_LEDGER.md`](CRM_A5_L2_RESULT_LEDGER.md) | دفتر نتائج L2 — إثبات لحظة تسليم 2026-11-03 | مرجعية فقط |
| [`ARENA_EXISTING_CONSTITUTIONS_AUDIT.md`](ARENA_EXISTING_CONSTITUTIONS_AUDIT.md) | جرد الدساتير والتعليمات (قياس 2026-11-22) — نُقل بقرار D5 | مرجعية فقط |

> `AGENTS.md` و`MASTER_AGENT_CONSTITUTION.md` يبقيان في الجذر (يقرأهما الوكلاء
> تلقائيًا) وهما مستبعدان من النشر كذلك.

## خطط الترحيل (المرحلة 2 — Drive)

| الوثيقة | الحالة |
| :--- | :--- |
| [`CRM_PHASE2_DRIVE_INTAKE_PLAN.md`](CRM_PHASE2_DRIVE_INTAKE_PLAN.md) | معلقة — تصميم غير منفذ |
| [`CRM_PHASE2_DRIVE_MIGRATION_PLAN.md`](CRM_PHASE2_DRIVE_MIGRATION_PLAN.md) | متقاعدة — كانت تستهدف القاعدة المتقاعدة `nasr-crm-test-db` |
| [`CRM_PHASE2_DRIVE_T1_RECONCILIATION.md`](CRM_PHASE2_DRIVE_T1_RECONCILIATION.md) | مرجعية فقط |
| [`CRM_PHASE2_DRIVE_T2_DESIGN.md`](CRM_PHASE2_DRIVE_T2_DESIGN.md) | معلقة |
| [`CRM_PHASE2_DRIVE_0010_D1_TEST_REPORT.md`](CRM_PHASE2_DRIVE_0010_D1_TEST_REPORT.md) | مرجعية فقط |
| [`CRM_PHASE2_DRIVE_0011_D1_TEST_REPORT.md`](CRM_PHASE2_DRIVE_0011_D1_TEST_REPORT.md) | مرجعية فقط |

## تقارير المرحلة الرابعة والاعتماد

| الوثيقة | الحالة |
| :--- | :--- |
| [`CRM_PHASE4_ANALYSIS_REPORT.md`](CRM_PHASE4_ANALYSIS_REPORT.md) | مرجعية فقط |
| [`CRM_PHASE4_REVIEW_PREPARATION.md`](CRM_PHASE4_REVIEW_PREPARATION.md) | مرجعية فقط |
| [`CRM_PHASE4_REVIEW_SECURITY.md`](CRM_PHASE4_REVIEW_SECURITY.md) | مرجعية فقط |
| [`CRM_PHASE4_REVIEW_SQL_APPROVAL.md`](CRM_PHASE4_REVIEW_SQL_APPROVAL.md) | مرجعية فقط |
| [`CRM_PHASE4_REVIEW_TEST_REPORT.md`](CRM_PHASE4_REVIEW_TEST_REPORT.md) | مرجعية فقط |
| [`CRM_PHASE4_REVIEW_REPORT.md`](CRM_PHASE4_REVIEW_REPORT.md) | مرجعية فقط |
| [`CRM_PHASE4_VCF514_PROVENANCE.md`](CRM_PHASE4_VCF514_PROVENANCE.md) | مرجعية فقط |

## إضافة وثيقة جديدة

1. ضعها هنا باسم `CRM_*.md` أو `*_RUNBOOK.md` (أو أي اسم آخر — المجلد مستبعد كله).
2. **أضف سطر `حالة الوثيقة:` بقيمة من التصنيف الخماسي** — وإلا أسقط الحارس البناء.
3. لا تضف front matter: هذه أرشيف، لا صفحات.
4. لا تُضف سطرًا في `exclude` — الحارس يفشل إن أضفت ملفًا بعينه وأغفلت آخر.
5. شغّل `node --test scripts/tests/internal-docs-not-published.test.mjs scripts/tests/os-registry-structure.test.mjs scripts/tests/docs-consistency.test.mjs`.
