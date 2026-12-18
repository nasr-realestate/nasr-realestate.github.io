package com.example.data

import java.text.NumberFormat
import java.util.Locale

object ArabicSearchUtils {
    private val ARABIC_DIGITS = mapOf(
        '٠' to '0', '١' to '1', '٢' to '2', '٣' to '3', '٤' to '4',
        '٥' to '5', '٦' to '6', '٧' to '7', '٨' to '8', '٩' to '9'
    )

    private val DIACRITICS_REGEX = Regex("[\\u064B-\\u065F\\u0670\\u0640]")
    private val PUNCT_REGEX = Regex("[،,؛;:\\-_–—/\\\\()\\[\\]{}.?!]")
    private val MULTISPACE_REGEX = Regex("\\s+")

    fun toEnglishDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            sb.append(ARABIC_DIGITS[ch] ?: ch)
        }
        return sb.toString()
    }

    fun normalizeArabic(input: String): String {
        var s = toEnglishDigits(input.trim().lowercase(Locale.ROOT))
        s = DIACRITICS_REGEX.replace(s, "")
        s = s.replace('أ', 'ا')
            .replace('إ', 'ا')
            .replace('آ', 'ا')
            .replace('ٱ', 'ا')
            .replace('ى', 'ي')
            .replace('ة', 'ه')
            .replace('ؤ', 'و')
            .replace('ئ', 'ي')
        s = PUNCT_REGEX.replace(s, " ")
        return MULTISPACE_REGEX.replace(s, " ").trim()
    }

    private val STOP_WORDS = setOf(
        "في", "من", "الي", "علي", "عن", "مع", "او", "و", "ال", "يكون",
        "عايز", "اريد", "مطلوب", "ابحث", "اقل", "اكثر", "تحت", "فوق", "رينج",
        "حدود", "حوالي", "تقريبا", "مليون", "الف", "الاف", "جنيه", "جم",
        "غرف", "غرفه", "اوض", "اوضه", "متر", "م"
    )

    fun parseNaturalQuery(rawQuery: String): ParsedArabicQuery {
        val norm = normalizeArabic(rawQuery)
        if (norm.isBlank()) return ParsedArabicQuery()

        var deal: String? = null
        var propType: String? = null
        var furnished: String? = null
        var minRooms: Int? = null
        var maxPrice: Long? = null
        var minPrice: Long? = null
        val chips = mutableListOf<String>()

        if (norm.contains("للايجار") || norm.contains("ايجار") || norm.contains("استيجار")) {
            deal = "rent"
            chips.add("للإيجار")
        } else if (norm.contains("للبيع") || norm.contains("بيع") || norm.contains("شراء") || norm.contains("تمليك")) {
            deal = "sale"
            chips.add("للبيع")
        }

        when {
            norm.contains("شقه") || norm.contains("شقق") -> {
                propType = "apartment"; chips.add("شقة")
            }
            norm.contains("دوبلكس") || norm.contains("فيلا") || norm.contains("فيلات") -> {
                propType = "villa"; chips.add("دوبلكس/فيلا")
            }
            norm.contains("محل") || norm.contains("تجاري") || norm.contains("صيدليه") || norm.contains("معرض") -> {
                propType = "shop"; chips.add("محل")
            }
            norm.contains("مكتب") || norm.contains("اداري") || norm.contains("مقر") -> {
                propType = "office"; chips.add("مكتب/إداري")
            }
            norm.contains("عياده") -> {
                propType = "clinic"; chips.add("عيادة")
            }
        }

        if (norm.contains("غير مفروش") || norm.contains("قانون جديد") || norm.contains("فاضي") || norm.contains("فاضيه")) {
            furnished = "unfurnished"
            chips.add("قانون جديد / غير مفروش")
        } else if (norm.contains("مفروش") || norm.contains("بالاثاث")) {
            furnished = "furnished"
            chips.add("مفروش")
        }

        val roomsMatch = Regex("(\\d+)\\s*(غرف|غرفه|اوض|اوضه)").find(norm)
        if (roomsMatch != null) {
            minRooms = roomsMatch.groupValues[1].toIntOrNull()
            if (minRooms != null) chips.add("$minRooms+ غرف")
        }

        val millionMatch = Regex("(اقل من|تحت|حدود|رينج|حوالي|فوق|اكثر من)?\\s*(\\d+(?:\\.\\d+)?)\\s*مليون").find(norm)
        if (millionMatch != null) {
            val kw = millionMatch.groupValues[1].trim()
            val num = millionMatch.groupValues[2].toDoubleOrNull()
            if (num != null) {
                val value = (num * 1_000_000L).toLong()
                when (kw) {
                    "فوق", "اكثر من" -> {
                        minPrice = value
                        chips.add("أكثر من ${formatCompactEgp(value)}")
                    }
                    "رينج", "حدود", "حوالي" -> {
                        minPrice = (value * 0.8).toLong()
                        maxPrice = (value * 1.2).toLong()
                        chips.add("حوالي ${formatCompactEgp(value)}")
                    }
                    else -> {
                        maxPrice = value
                        chips.add("حتى ${formatCompactEgp(value)}")
                    }
                }
            }
        } else {
            val thousandMatch = Regex("(اقل من|تحت|حدود|رينج|حوالي|فوق|اكثر من)?\\s*(\\d+(?:\\.\\d+)?)\\s*(الف|الاف)").find(norm)
            if (thousandMatch != null) {
                val kw = thousandMatch.groupValues[1].trim()
                val num = thousandMatch.groupValues[2].toDoubleOrNull()
                if (num != null) {
                    val value = (num * 1_000L).toLong()
                    when (kw) {
                        "فوق", "اكثر من" -> {
                            minPrice = value
                            chips.add("أكثر من ${formatEgp(value)}")
                        }
                        "رينج", "حدود", "حوالي" -> {
                            minPrice = (value * 0.8).toLong()
                            maxPrice = (value * 1.2).toLong()
                            chips.add("حوالي ${formatEgp(value)}")
                        }
                        else -> {
                            maxPrice = value
                            chips.add("حتى ${formatEgp(value)}")
                        }
                    }
                }
            }
        }

        val keywordsToStrip = setOf(
            "للايجار", "ايجار", "استيجار", "للبيع", "بيع", "شراء", "تمليك",
            "شقه", "شقق", "دوبلكس", "فيلا", "فيلات", "محل", "تجاري", "مكتب", "اداري", "عياده",
            "مفروش", "مفروشه", "غير", "قانون", "جديد", "فاضي", "فاضيه"
        )
        val tokens = norm.split(" ").filter { tok ->
            tok.length >= 2 &&
                tok !in STOP_WORDS &&
                tok !in keywordsToStrip &&
                !tok.all { it.isDigit() || it == '.' }
        }

        return ParsedArabicQuery(
            inferredDeal = deal,
            inferredType = propType,
            inferredFurnished = furnished,
            inferredMinRooms = minRooms,
            inferredMaxPrice = maxPrice,
            inferredMinPrice = minPrice,
            remainingTokens = tokens,
            summaryChips = chips
        )
    }

    fun formatEgp(value: Long): String {
        val nf = NumberFormat.getIntegerInstance(Locale.US)
        return "${nf.format(value)} ج.م"
    }

    fun formatCompactEgp(value: Long): String {
        return when {
            value >= 1_000_000L -> {
                val m = value / 1_000_000.0
                if (m % 1.0 == 0.0) "${m.toInt()} مليون ج.م"
                else String.format(Locale.US, "%.1f مليون ج.م", m)
            }
            value >= 1_000L -> "${formatEgp(value)}"
            else -> "$value ج.م"
        }
    }

    fun formatNumberInput(digitsOnly: String): String {
        val clean = toEnglishDigits(digitsOnly).filter { it.isDigit() }
        val num = clean.toLongOrNull() ?: return ""
        return NumberFormat.getIntegerInstance(Locale.US).format(num)
    }

    fun parseLongOrNull(input: String): Long? {
        val clean = toEnglishDigits(input).filter { it.isDigit() }
        return clean.toLongOrNull()
    }

    fun parseDoubleOrNull(input: String): Double? {
        val clean = toEnglishDigits(input).replace(",", "").trim()
        return clean.toDoubleOrNull()
    }
}
