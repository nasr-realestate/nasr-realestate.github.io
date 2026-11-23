package com.nasr.phonebook.util

/**
 * تصدير واستيراد CSV.
 * الصف الأول أسماء الأعمدة، وكل حقل بيتحط بين علامات تنصيص لو فيه فاصلة أو علامة تنصيص أو سطر جديد.
 */
object Csv {

    val HEADER = listOf(
        "name", "phone", "phone2", "type", "interest", "budget",
        "status", "next_followup", "notes"
    )

    fun escape(value: String): String {
        val needsQuote = value.contains(',') || value.contains('"') ||
            value.contains('\n') || value.contains('\r')
        val escaped = value.replace("\"", "\"\"")
        return if (needsQuote) "\"$escaped\"" else escaped
    }

    fun line(values: List<String>): String = values.joinToString(",") { escape(it) }

    /**
     * تقسيم سطر CSV مع احترام علامات التنصيص.
     * بسيط وكافٍ لبيانات متولدة من نفس التطبيق.
     */
    fun parseLine(line: String): List<String> {
        val out = ArrayList<String>()
        val sb = StringBuilder()
        var inQuotes = false
        var i = 0
        while (i < line.length) {
            val ch = line[i]
            when {
                ch == '"' && inQuotes && i + 1 < line.length && line[i + 1] == '"' -> {
                    sb.append('"'); i++
                }
                ch == '"' -> inQuotes = !inQuotes
                ch == ',' && !inQuotes -> {
                    out.add(sb.toString()); sb.setLength(0)
                }
                else -> sb.append(ch)
            }
            i++
        }
        out.add(sb.toString())
        return out
    }

    fun parse(text: String): List<List<String>> =
        text.lines()
            .filter { it.isNotBlank() }
            .drop(1) // الصف الأول عناوين
            .map { parseLine(it) }
}
