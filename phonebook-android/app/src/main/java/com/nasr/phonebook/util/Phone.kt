package com.nasr.phonebook.util

/**
 * توحيد الأرقام المصرية لصيغة تصلح للاتصال وواتساب.
 * 01012345678 → +201012345678
 * +20 10 1234 5678 → +201012345678
 * 201012345678 → +201012345678
 */
object Phone {

    fun digits(raw: String): String = raw.filter { it.isDigit() }

    fun toE164(raw: String): String {
        var d = digits(raw)
        if (d.isEmpty()) return ""
        // 0020XXXXXXXXXX → 20XXXXXXXXXX
        if (d.startsWith("00")) d = d.substring(2)
        // 010XXXXXXXX → 20010XXXXXXXX
        if (d.startsWith("0")) d = "20" + d.substring(1)
        // 10XXXXXXXX (بدون صفر) → 2010XXXXXXXX
        if (d.length == 10 && d.startsWith("1")) d = "20$d"
        return "+$d"
    }

    /** واتساب بياخد الأرقام من غير علامة الـ + */
    fun toWaDigits(raw: String): String = toE164(raw).removePrefix("+")

    /** عرض الرقم بشكل مقروء في القائمة. */
    fun display(raw: String): String {
        val d = digits(raw)
        return if (d.length == 12 && d.startsWith("20")) "0" + d.substring(2)
        else raw
    }
}
