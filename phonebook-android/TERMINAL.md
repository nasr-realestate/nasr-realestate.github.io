# البناء من الترمنال — خطوة بخطوة

الملف ده للي عايز يبني وي install من غير ما يفتح واجهة Android Studio.

---

## قبل ما تبدأ: اتأكد من 3 حاجات

افتح الترمنال ونفّذ:

```bash
java -version
```

لازم يطلع **17** أو أحدث (مثال: `openjdk version "17.0.9"`).
لو طلع 11 أو 1.8 → ثبّت JDK 17، أو استخدم الـ JDK اللي جوه Android Studio:

| النظام | المسار |
|---|---|
| Windows | `C:\Program Files\Android\Android Studio\jbr` |
| macOS | `/Applications/Android Studio.app/Contents/jbr/Contents/Home` |
| Linux | `<مجلد Android Studio>/jbr` |

```bash
echo $ANDROID_HOME
```

لو طلع مسار فيه `Sdk` → تمام. لو فاضي → اعمل `local.properties` (الخطوة 1).

```bash
adb version
```

لو مش موجود → استخدم المسار الكامل:
`<SDK>/platform-tools/adb` (ويندوز: `<SDK>\platform-tools\adb.exe`).

---

## الخطوة 1 — ملف `local.properties`

من جوه مجلد `phonebook-android`:

**Windows (PowerShell):**
```powershell
notepad local.properties
```
واكتب فيه سطر واحد (عدّل اسم المستخدم):
```
sdk.dir=C:/Users/YOUR_USER/AppData/Local/Android/Sdk
```

**macOS / Linux:**
```bash
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties   # macOS
echo "sdk.dir=$HOME/Android/Sdk"          > local.properties   # Linux
```

> الملف ده **مش متتبَّع في Git** عمدًا — مسار الجهاز مختلف من جهاز لتاني.

---

## الخطوة 2 — البناء

من جوه مجلد `phonebook-android`:

**macOS / Linux:**
```bash
chmod +x gradlew
./gradlew assembleDebug
```

**Windows:**
```bat
gradlew.bat assembleDebug
```

أول تشغيل هيحمّل Gradle 8.7 (حوالي 130 ميجا) وبعدين مكتبات المشروع (حوالي 300 ميجا).
الوقت المتوقع: **5–15 دقيقة**. لو وقف، شوف «حل المشاكل» تحت.

النتيجة:
```
app/build/outputs/apk/debug/app-debug.apk
```

---

## الخطوة 3 — فعّل تصحيح USB على الموبايل

1. الإعدادات → **حول الهاتف** → دوس على **رقم الإصدار** 7 مرات.
2. ارجع → **خيارات المطور** → فعّل **تصحيح USB**.
3. وصل الموبايل بالـ USB، وعلى شاشة الموبايل دوس **«السماح»** لطلب التصحيح.

اتأكد إن الجهاز ظهر:

```bash
adb devices
```

لازم يطلع سطر زي:
```
List of devices attached
XXXXXXXX	device
```

لو مكتوب `unauthorized` → ارجع للموبايل ودوس «السماح».
لو مفيش سطر خالص → جرّب كابل تاني أو منفذ USB تاني.

---

## الخطوة 4 — التثبيت

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

لو طلع `Success` → التطبيق على الموبايل باسم **«دفتر عملاء نصر»**.

بعدين افتحه من درج التطبيقات، وأذن له بالاتصال أول ما يطلب.

---

## أوامر مفيدة بعد كده

| الغرض | الأمر |
|---|---|
| بناء وتثبيت في خطوة واحدة | `./gradlew installDebug` |
| إلغاء تثبيت | `adb uninstall com.nasr.phonebook` |
| شوف اللوج | `adb logcat --pid=$(adb shell pidof com.nasr.phonebook)` |
| مسح بيانات التطبيق | `adb shell pm clear com.nasr.phonebook` |

> `installDebug` بيحتاج الموبايل متوصل ومتأذن — بيبني ويثبت على طول.
> **تنبيه:** إلغاء التثبيت أو مسح البيانات يمسح العملاء من الجهاز. صدّر نسخة CSV احتياطية أولًا.

---

## حل المشاكل

### `SDK location not found`
مفيش `local.properties` أو `ANDROID_HOME`. → الخطوة 1.

### `Unsupported class file major version 65` (أو أي رقم)
الـ JDK المستخدم مش 17. حدّده صريحًا:

**macOS / Linux:**
```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
./gradlew assembleDebug
```

**Windows (PowerShell):**
```powershell
$env:JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat assembleDebug
```

### `Could not resolve com.android.tools.build:gradle:8.5.2`
النت مش شغال، أو Firewall/بروكسي بيمنع `dl.google.com` و `repo.maven.apache.org`.
جرّب تفتح `https://dl.google.com` في المتصفح للتأكد.

### `FAILURE: Build failed with an exception` وفيه `compileDebugKotlin`
**ده اللي محتاج أفعله أنا.** انسخ أول 30 سطر من الخطأ وابعتهم، وأنا أصلّح الكود وأرفع التحديث على نفس الفرع.

### `adb: command not found`
استخدم المسار الكامل، أو ضيفه للـ PATH:

**Windows (PowerShell):**
```powershell
$env:PATH += ";$env:LOCALAPPDATA\Android\Sdk\platform-tools"
```

**macOS / Linux:**
```bash
export PATH="$PATH:$HOME/Android/Sdk/platform-tools"   # Linux
export PATH="$PATH:$HOME/Library/Android/sdk/platform-tools"  # macOS
```

### الموبايل مش ظاهر في `adb devices`
- جرّب **كابل بيانات** مش كابل شحن فقط.
- بدّل منفذ USB (الأفضل اللي في الجهاز نفسه مش هاب).
- ويندوز: ثبّت درايفر الشركة (Samsung/Xiaomi/Huawei…).
- `adb kill-server` ثم `adb start-server`.

### التطبيق اتثبت بس مفيش بيانات
ده طبيعي — الدفتر فاضي. دوس **+** وابدأ.

---

## لو مفيش Android Studio خالص

محتاج الـ SDK بس، مش البرنامج كله:

1. نزّل **Android Studio** على أي حال (أسهل طريقة توصّل للـ SDK)، أو
2. نزّل **Command line tools only** من [developer.android.com/studio](https://developer.android.com/studio) ونفّذ:
   ```bash
   sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"
   ```
   وحدّد `ANDROID_HOME`.

---

## ملاحظة عن `gradlew`

المشروع بيحتوي على Gradle Wrapper الرسمي: بيحمّل Gradle 8.7 أول مرة،
وبيتحقق من بصمة ملف التحميل قبل تشغيله، وبعدها يستخدم النسخة المحمّلة.
