package com.nasr.phonebook.util

/** App-generated CSV. Import is strict about column order and preserves quoted newlines. */
object Csv {

    val HEADER = listOf(
        "name", "phone", "phone2", "type", "interest", "budget",
        "status", "next_followup", "notes", "organization", "extra_phones"
    )
    private val originalHeader = HEADER.take(9)

    fun escape(value: String): String {
        val needsQuote = value.contains(',') || value.contains('"') ||
            value.contains('\n') || value.contains('\r')
        val escaped = value.replace("\"", "\"\"")
        return if (needsQuote) "\"$escaped\"" else escaped
    }

    fun line(values: List<String>): String = values.joinToString(",") { escape(it) }

    /** Original nine-column exports and newer extended exports are supported. */
    fun parse(text: String): List<List<String>> {
        val rows = ArrayList<List<String>>()
        var fields = ArrayList<String>()
        val field = StringBuilder()
        var quoted = false
        var i = if (text.startsWith('\uFEFF')) 1 else 0

        fun endField() {
            fields.add(field.toString())
            field.setLength(0)
        }
        fun endRow() {
            endField()
            if (fields.any { it.isNotBlank() }) rows.add(fields)
            fields = ArrayList()
        }

        while (i < text.length) {
            when (val ch = text[i]) {
                '"' -> {
                    if (quoted && i + 1 < text.length && text[i + 1] == '"') {
                        field.append('"')
                        i++
                    } else if (quoted) {
                        quoted = false
                    } else if (field.isEmpty()) {
                        quoted = true
                    } else {
                        throw IllegalArgumentException("ملف CSV يحتوي على علامة اقتباس غير صحيحة")
                    }
                }
                ',' -> if (quoted) field.append(ch) else endField()
                '\r', '\n' -> if (quoted) {
                    field.append(ch)
                } else {
                    endRow()
                    if (ch == '\r' && i + 1 < text.length && text[i + 1] == '\n') i++
                }
                else -> field.append(ch)
            }
            i++
        }
        require(!quoted) { "ملف CSV غير مكتمل: نص بين علامتي اقتباس لم يُغلق" }
        if (field.isNotEmpty() || fields.isNotEmpty()) endRow()
        require(rows.isNotEmpty()) { "ملف CSV فارغ" }
        val headers = rows.first().map { it.trim().lowercase() }
        require(headers.take(originalHeader.size) == originalHeader) {
            "اختر ملف CSV مُصدّرًا من التطبيق؛ ترتيب أعمدة هذا الملف غير مدعوم"
        }
        rows.drop(1).forEach { row ->
            require(row.size >= originalHeader.size) { "ملف CSV يحتوي على صف غير مكتمل؛ لم يتم الاستيراد" }
        }
        return rows.drop(1)
    }
}
