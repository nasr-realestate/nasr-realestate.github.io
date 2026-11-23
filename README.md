# 🏙️ سمسار طلبك | Samsar Talabak

**بوابتك العقارية الأولى ، مبنية بأحدث التقنيات لضمان تجربة مستخدم فائقة السرعة وأرشفة قوية.**
*The Premier Real Estate Gateway in Nasr City, built with modern tech for a blazing-fast UX and powerful SEO.*

---

| 🌐 **رابط الموقع** | 🖼️ **معرض الصور** | 📞 **تواصل معنا** |
| :---: | :---: | :---: |
| [nasr-realestate.github.io](https://nasr-realestate.github.io) | [Luxury Gallery](https://nasr-realestate.github.io/luxury-gallery.html) | [Contact Us](https://nasr-realestate.github.io/contact-us.html) |

---

## ✨ الميزات الرئيسية (Key Features)

*   **🚀 أداء فائق:** تحميل الصفحات في أجزاء من الثانية بفضل تقنية **Jekyll** لتوليد المواقع الثابتة.
*   **📈 مُحسّن لمحركات البحث (SEO-Ready):**
    *   توليد تلقائي لخريطة الموقع (`sitemap.xml`) مع كل تحديث.
    *   هيكلة بيانات باستخدام Markdown لسهولة الفهرسة.
    *   روابط URL صديقة لمحركات البحث باللغة العربية.
*   **📱 تصميم متجاوب (Responsive Design):** تجربة تصفح ممتازة على جميع الأجهزة، من الهواتف المحمولة إلى الشاشات الكبيرة.
*   **🎨 هوية بصرية فاخرة:** تصميم يعتمد على "الهوية الذهبية والداكنة" ليعكس جودة العقارات المعروضة.
*   **✍️ إدارة محتوى بسيطة:** إضافة عقار جديد لا يتطلب سوى إنشاء ملف نصي بسيط، مما يسهل التحديثات اليومية.

---

## 🛠️ التقنيات المستخدمة (Tech Stack)

| الفئة | التقنية | الوصف |
| :--- | :--- | :--- |
| **المحرك الأساسي** | Jekyll 3.10 (عبر `github-pages ~> 231`) | لتوليد موقع ثابت فائق السرعة. النسخة مثبَّتة في `Gemfile` — لا تكتب 4.x لأن Pages لا يشغّلها. |
| **الاستضافة** | GitHub Pages | استضافة مجانية، موثوقة، ومتكاملة مع Jekyll. |
| **لغات الواجهة** | HTML5, CSS3, Liquid | بناء وتصميم القوالب بشكل ديناميكي. |
| **إدارة البيانات** | Markdown Collections | بديل سريع وفعال لقواعد البيانات التقليدية. |
| **تحسين SEO** | `jekyll-seo-tag`, `jekyll-sitemap` | إضافات لإنشاء الوسوم الوصفية وخريطة الموقع تلقائياً. |

---

## 🚀 التشغيل محليًا (للمطوّر الجديد)

المتطلبات: **Node 22**، **Ruby 3.1** مع Bundler، و**Python 3.11** (لاختبارات الصوت والنص العربي فقط).

```bash
# 1) معاينة الموقع بنفس منطق النشر (Express + Liquid، بلا كتابة ملفات)
npm ci
npm run dev                 # http://localhost:3000

# 2) بناء الموقع كما يبنيه Pages بالحرف
bundle install
bundle exec jekyll build    # الناتج في _site/

# 3) الحزمة الحاجزة — نفس ما يشغّله CI (1,301 اختبارًا — قياس محلي 2026-11-22 بعد npm ci)
npm test

# 4) فحوص اختيارية عند تعديل الأنماط/الخطوط/الصور أو طبقة الذكاء
npm run css:check
npm run fonts:check
npm run build:ai:check
node scripts/check-built-site.mjs _site
```

| ما يعمل ماذا | المسار |
| :--- | :--- |
| الموقع المنشور (Jekyll + Liquid) | `_layouts/` · `_includes/` · `*.html` · `_config.yml` |
| بيانات العقارات والطلبات | `_properties/` · `_requests/` · `_data/` |
| طبقة الذكاء الاصطناعي (`llms.txt` · `api/**` · `mcp.json`) | `scripts/build-ai-artifacts.mjs` + `scripts/lib/ai-docs.mjs` |
| خادم المعاينة المحلي | `server.js` (يطابق بناء Pages، ولا يخدم ملفات المصدر) |
| Cloudflare Workers (الوكيل · CRM · المزامنة · التقييم · MCP) | `_worker/` — راجع `_worker/README.md` |
| بوابات النشر والاختبار | `.github/workflows/deploy.yml` · `tests.yml` · `verify-ai-layer.yml` |
| وثائق الحوكمة الداخلية (لا تُنشر) | `docs/` (فهرسها `docs/README.md`) · `MASTER_AGENT_CONSTITUTION.md` · `AGENTS.md` |

> **قبل أي Pull Request:** `npm test` يجب أن يمرّ بالكامل، و`scripts/tests/repository-integrity.test.mjs`
> يرفض أي كوميت يفرّغ المستودع أو يحذف أكثر من 200 ملف بلا إعلان صريح.

---

## 🌐 زيارة الموقع

الموقع منشور للزوار على [nasr-realestate.github.io](https://nasr-realestate.github.io).
الكود المصدري متاح الاطلاع في هذا المستودع، لكنه **ليس مشروعًا مفتوح المصدر**؛
ولا يمنح الاطلاع إذنًا بإعادة استخدام الكود أو إعادة نشر العمل.

## ⚖️ الملكية الفكرية وحقوق النشر

نلتزم بحماية الملكية الفكرية وحقوق أصحابها الأصليين، ونلزم جميع المستخدمين
والمساهمين باحترامها.

- الأعمال الأصلية المملوكة لصاحب المشروع: **جميع الحقوق محفوظة** وفق [`LICENSE`](./LICENSE).
- المسموح: تصفح الموقع، والفهرسة، والربط إلى الصفحات، والاقتباس المحدود مع ذكر المصدر والرابط الأصلي.
- يتطلب إذنًا كتابيًا: إعادة استخدام الكود، أو إعادة النشر، أو الاستغلال التجاري، أو نشر أعمال مشتقة.
- لا يشمل الإذن المعلن تدريب نماذج الذكاء الاصطناعي على الكود أو المحتوى.
- المكونات الخارجية والمواد المرخّصة تظل تحت تراخيص أصحابها: [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
- سياسة الحقوق المنشورة للزوار: [الملكية الفكرية وحقوق النشر](https://nasr-realestate.github.io/intellectual-property.html).

إتاحة المستودع للعامة لا تلغي شروط منصة GitHub أو تمنح ترخيصًا مفتوح المصدر.
وهذا التوثيق ليس شهادة تسجيل رسمية، ولا يثبت ملكية العقارات أو حقوق وسائط الغير.

---
**© 2026 Samsar Talabak | Tarek Tantawy. All rights reserved in original works owned by the project owner.**
