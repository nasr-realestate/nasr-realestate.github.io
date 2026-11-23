// إصدارات مجرّبة معًا: AGP 8.5.2 + Kotlin 1.9.24 + Gradle 8.7.
// لا تغيّر واحدة منها لوحدها — توافقها مع بعض هو اللي بيضمن أول build ينجح.
plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
