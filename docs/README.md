# docs/ — فهرس وثائق التشغيل والحوكمة

حالة الوثيقة: سارية — فهرس الوثائق الداخلية وسياساتها.
الإصدار: 1.4 · التاريخ: 2026-12-24

هذا المجلد يجمع وثائق تشغيل وحوكمة وتقارير. وجود الملف هنا لا يجعله خاصًا: المستودع عام، وكل محتوى Git متاح للعامة. كما لا يثبت المسار وحده ما إذا كانت الوثيقة تُقدَّم عبر الموقع أو التطبيق؛ افحص إعداد النشر والتعبئة الحاليين قبل الادعاء بأنها مستبعدة.

في الشجرة الحالية (`2026-12-24`) يستبعد `_config.yml` مجلد `docs/` و`AGENTS.md` و`MASTER_AGENT_CONSTITUTION.md` ومجلد `my-desk/` من بناء Jekyll لـPages، ويعطّل تحويل ملفات Markdown الداخلية إلى صفحات. يحرس ذلك الاختبار [`scripts/tests/internal-docs-not-published.test.mjs`](../scripts/tests/internal-docs-not-published.test.mjs)، لكنه يثبت إعداد البناء فقط، لا تشغيل Pages الحي ولا محتويات APK ولا خصوصية مستودع Git العام أو تاريخه (`D-07`).

> **سياق تاريخي:** في بنية سابقة كُشفت وثيقة داخلية على Pages بسبب إعداد النشر. هذه الحادثة سببٌ لعدم وضع بيانات حساسة في Git، وليست إثباتًا بأن طريقة النشر نفسها ما زالت قائمة أو أُصلحت.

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

- **تقارير الجرد والتدقيق والتشخيص:** توضع هنا بتصنيف «مرجعية فقط» إذا لزم حفظها في Git؛ مسار الملف ليس حاجز خصوصية، فلا تحفظ بيانات شخصية أو محادثات أو أسرارًا في `docs/` أو الجذر أو أي موضع متتبع.
- **تقارير جلسات بناء نظام التشغيل:** مدخلها في `os/SESSION_HANDOFF.md` — أضف مدخلًا مستقلًا ولا تستبدل تاريخًا سابقًا. لا تنشئ سجلًا موازيًا دون قرار مالك موثق.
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
| [`CRM_DATA_GOVERNANCE.md`](CRM_DATA_GOVERNANCE.md) | سياسة حوكمة بيانات CRM ومجلد Drive — متوافقة مع `D-03` (عدم تخزين النص الخام تلقائيًا) وتوثق المسارات التاريخية الغائبة (`2026-12-24`) | سارية |
| [`MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md`](MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md) | أرشيف دستور 1.4 — استُبدل بدستور 1.5 النافذ في الجذر (`2026-12-24`، قرار `D-09`) | متقاعدة |
| [`CUSTOMER_SERVICE_RUNBOOK.md`](CUSTOMER_SERVICE_RUNBOOK.md) | اللهجة وحدود الأسعار وقواعد الرد ومصفوفة التصعيد (متوافق مع الدستور 1.5 §15-8) | سارية |
| [`LISTING_PUBLISH_RUNBOOK.md`](LISTING_PUBLISH_RUNBOOK.md) | دورة نشر الإعلان العقاري الملزمة — متوافقة مع `§15-3` (نقل حرفي لـ`1.4 §15-3`، `D-01`) وبوابة `deploy.yml` اليدوية؛ تشغيل Pages مؤجل بقرار `D-10` (`2026-12-24`) | سارية |
| [`PROACTIVE_INTAKE_RUNBOOK.md`](PROACTIVE_INTAKE_RUNBOOK.md) | تصنيف الرسائل الخام، رادار بداية الجلسة، الخيوط المفتوحة، وحدود التجهيز والاعتماد — متوافق مع الدستور 1.5 النافذ (`D-09`) دون صلاحيات خارجية تلقائية | سارية |
| [`CONNECTORS_RUNBOOK.md`](CONNECTORS_RUNBOOK.md) | مرجع إجراءات سابق للموصلات؛ تحقق من إتاحتها وصلاحيتها في الجلسة الحالية | سارية كمرجع، لا كإثبات اتصال |
| [`ROSTER_WEEKLY_RUNBOOK.md`](ROSTER_WEEKLY_RUNBOOK.md) | تقرير الفرق الأسبوعي في دفتر الاتصال | سارية |
| [`CRM_A5_GO_LIVE_RUNBOOK.md`](CRM_A5_GO_LIVE_RUNBOOK.md) | تجهيز A5 للتشغيل الفعلي والفحوص العشرة لـ`live-a5-verify.mjs` | سارية |
| [`CRM_A5_L2_RESULT_LEDGER.md`](CRM_A5_L2_RESULT_LEDGER.md) | دفتر نتائج L2 — إثبات لحظة تسليم 2026-11-03 | مرجعية فقط |
| [`ARENA_EXISTING_CONSTITUTIONS_AUDIT.md`](ARENA_EXISTING_CONSTITUTIONS_AUDIT.md) | جرد الدساتير والتعليمات (قياس 2026-11-22) — نُقل بقرار D5 | مرجعية فقط |

> `AGENTS.md` و`MASTER_AGENT_CONSTITUTION.md` (الإصدار 1.5 النافذ، `2026-12-24`، قرار `D-09`) نقطتا دخول للمشروع في الجذر ويجب فتحهما صراحةً عند بدء جلسة عمل؛ والإصدار `1.4` مؤرشف بحالة `متقاعدة` في `MASTER_AGENT_CONSTITUTION_1_4_ARCHIVE.md`. يستبعدهما إعداد Jekyll المضاف مع `docs/` و`my-desk/`؛ لا يثبت ذلك نشر Pages حيًا أو استبعادهما من حزمة APK.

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

1. ضع الوثيقة في هذا المجلد باسم واضح واربطها من الفهرس إذا كانت مرجعًا للوكلاء.
2. **أضف سطر `حالة الوثيقة:` بقيمة مناسبة من التصنيف الخماسي** إذا كانت الوثيقة التشغيلية تتبعه.
3. لا تضع بيانات شخصية أو أسرارًا أو سجلات عملاء في الوثيقة؛ Git عام مهما كان مسار الملف.
4. لا تفترض أن `exclude` أو غياب front matter يحجب الملف عن الموقع أو التطبيق. افحص آلية التعبئة الحالية واختبرها.
5. شغّل حراس الوثائق ذات الصلة من `package.json`، لكن لاحظ أن `internal-docs-not-published.test.mjs` ما زال مبنيًا على `_config.yml` وJekyll في النسخة التي روجعت؛ لا تعتبره إثباتًا لتعبئة Android أو نشر Pages.
