# دفتر عملاء نصر — تطبيق أندرويد

تطبيق أندرويد محلي (مش للنشر على المتجر) لإدارة عملاء المكتب:
دفتر جهات اتصال + اتصال مباشر + واتساب + سجل مكالمات + تصدير واستيراد.

> **تنبيه:** التطبيق نفسه **لا يحتوي أي بيانات عملاء**. قاعدة البيانات على جهازك فقط،
> والمستودع ده عام — فما تحطش ملف CSV فيه.

---

## اللي التطبيق بيعمله

| الميزة | الحالة |
|---|---|
| دفتر عملاء (اسم / رقمين / نوع / الوحدة المطلوبة / الميزانية / الحالة / ملاحظات) | ✅ |
| بحث فوري بالاسم أو الرقم أو الوحدة أو الملاحظات | ✅ |
| فلتر حسب النوع (مشتري / بائع / مستأجر / ملاك / مكتب) | ✅ |
| موعد متابعة لكل عميل + ترتيب تلقائي (الأقرب أولًا) | ✅ |
| اتصال مباشر بضغطة واحدة (`ACTION_CALL`) | ✅ يحتاج إذن وقت التشغيل |
| اختيار الشريحة لو فيه SIM1 و SIM2 | ✅ |
| فتح واتساب برسالة جاهزة | ✅ |
| فحص الأرقام المكررة | ✅ |
| تصدير / استيراد CSV (نسخة احتياطية) | ✅ |
| سجل مكالمات الجهاز | ⚠️ أندرويد 10+ بيمنع الإذن يدويًا — انظر تحت |
| تسجيل المكالمات الصوتية | ❌ غير ممكن (قيود أندرويد نفسه) |

---

## المتطلبات

- **Android Studio Hedgehog (2023.1) أو أحدث** — تحميله من [developer.android.com/studio](https://developer.android.com/studio).
- **JDK 17** — Android Studio بييجي معاه. لو بيشتكي، ثبّت JDK 17 وحدّده من
  `File → Settings → Build → Gradle → Gradle JDK`.
- **إنترنت** أول مرة بس — Gradle هيحمل المكتبات من Google Maven (حوالي 300 ميجا).
- موبايل أندرويد **7.0 (API 24)** أو أحدث، مع تفعيل **خيارات المطور** و **تصحيح USB**.

---

## طريقة الفتح — الطريقة الأولى (المفضلة)

1. افتح Android Studio.
2. `File → Open` واختر مجلد **`phonebook-android`** ده بالظبط (مش المجلد اللي فوقه).
3. استنى لحد ما Gradle Sync يخلص (أول مرة ممكن ياخد 5–15 دقيقة).
4. لو ظهر سؤال عن Gradle wrapper: اختار **Use default Gradle wrapper (recommended)**.
   (المشروع فيه `gradlew` جاهز بيحمّل Gradle 8.7 لوحده — `gradle-wrapper.jar` مش موجود
   لأنه ملف ثنائي، والسكربت بيعوّضه.)
5. وصل الموبايل بالـ USB، واختاره من قايمة الأجهزة فوق.
6. دوس **▶ Run** (أو `Shift+F10`).

## طريقة الفتح — الطريقة البديلة (لو حصلت مشكلة في الـ wrapper)

1. `File → New → New Project` → **Empty Views Activity**.
   - Name: `NasrPhonebook` · Package: `com.nasr.phonebook` · Language: **Kotlin** · Min SDK: **24**.
2. بعد ما يخلص، استبدل محتوى الملفات بملفات المشروع ده بالترتيب:
   - `app/build.gradle.kts` ← محتويات نفس الملف هنا
   - `app/src/main/AndroidManifest.xml`
   - `app/src/main/java/com/nasr/phonebook/**` (انسخ المجلد كله)
   - `app/src/main/res/**` (انسخ المجلد كله ما عدا اللي مش موجود عندك)
3. `File → Sync Project with Gradle Files` ثم **▶ Run**.

---

## من غير Android Studio (ترمنال + USB)

كل الخطوات بالتفصيل في **[TERMINAL.md](TERMINAL.md)**. باختصار:

```bash
cd phonebook-android
./gradlew assembleDebug          # ويندوز: gradlew.bat assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## إخراج APK للتثبيت على الموبايل

- `Build → Build Bundle(s) / APK(s) → Build APK(s)`.
- الملف بيظهر في `app/build/outputs/apk/debug/app-debug.apk`.
- انقله على الموبايل وافتحه — لو منعك التثبيت، فعّل **«السماح من هذا المصدر»** من الإعدادات.

> **debug APK** كفاية للاستخدام الشخصي. الـ release signature مش مطلوبة إلا لو هتنشر على المتجر.

---

## الأذونات — وليه هي مطلوبة

| الإذن | ليه مطلوب | ملاحظات |
|---|---|---|
| `CALL_PHONE` | الاتصال من غير شاشة تأكيد | بيتطلب أول ما تفتح التطبيق. لو اترفض، بيتحول لشاشة الاتصال العادية. |
| `READ_PHONE_STATE` | عرض الشرائح المتاحة | اختياري — لو اترفض بيتصل بالشريحة الافتراضية. |
| `READ_CALL_LOG` | تبويب سجل المكالمات | **أندرويد 10+ بيمنحه لتطبيق الاتصال الافتراضي فقط.** التطبيق بيعرض زرار يوديك على الإعدادات تفعلّه يدويًا. |

**ليه مفيش تسجيل مكالمات؟** أندرويد منع تسجيل المكالمات خارج تطبيق الاتصال الافتراضي، وبيحظر الميكروفون وقت المكالمة. أي تطبيق بيدّعي غير كده بيستغل ثغرة بتقفل مع كل تحديث.

---

## بنية المشروع

```
phonebook-android/
├── settings.gradle.kts
├── build.gradle.kts              ← إصدارات AGP/Gradle/Kotlin
├── gradle.properties
├── gradlew / gradlew.bat          ← بيحمّل Gradle 8.7 مرة واحدة
├── gradle/wrapper/gradle-wrapper.properties
├── local.properties.example       ← انسخه لـ local.properties وحط مسار SDK
└── app/
    ├── build.gradle.kts
    └── src/main/
        ├── AndroidManifest.xml
        ├── java/com/nasr/phonebook/
        │   ├── data/       Contact · DbHelper · ContactRepository
        │   ├── ui/         MainActivity · ContactEditorActivity
        │   │               CallLogActivity · ContactAdapter · CallLogAdapter
        │   └── util/       Phone (توحيد الأرقام) · Csv
        └── res/            layouts · values · menu · mipmap
```

**مفيش Room ولا Compose عمدًا.** اختير SQLite مباشر + XML Views عشان أول build ينجح
من غير مشاكل توافق إصدارات معالج التعليقات. لو عايز تطوره بعدين، ده ترقيع سهل.

---

## حل المشاكل الشائعة

| المشكلة | الحل |
|---|---|
| `Gradle wrapper not found` | `File → Sync Project with Gradle Files`. لو استمر: `./gradlew assembleDebug` من الترمنال — فيه `gradlew` بيحمّل Gradle لوحده. |
| `Could not resolve com.android.tools.build:gradle:8.5.2` | مفيش إنترنت، أو Firewall بيمنع `dl.google.com`. |
| `Unsupported class file major version` | الـ JDK مش 17. `File → Settings → Build Tools → Gradle → Gradle JDK`. |
| `Duplicate class` بعد إضافة مكتبة | ما تضيفش مكتبات فيها `appcompat` تاني — موجودة بالفعل. |
| التطبيق بيفتح ومفيش بيانات | ده طبيعي. الدفتر فاضي — دوس **+** وابدأ. |
| واتساب مش بيفتح | واتساب مش متثبت، أو مفيش متصفح افتراضي. |

---

## التعديل على الكود

- **الرسالة الافتراضية للواتساب:** `res/values/strings.xml` → `whatsapp_default_message`.
- **أنواع العملاء والحالات:** في `ContactEditorActivity.kt` → `types` و `statuses`.
- **الألوان:** `res/values/colors.xml`.
- **الأيقونة:** استبدل ملفات `res/mipmap-*/ic_launcher.png` (5 مقاسات).

---

## حد مهم: ده مش بديل عن CRM سحابي

البيانات على جهازك فقط. لو الموبايل ضاع أو اتغسل، الدفتر بيروح معاه.
**صدّر نسخة CSV كل أسبوع** (القائمة ⋮ → تصدير) واحفظها في مكان تاني.
