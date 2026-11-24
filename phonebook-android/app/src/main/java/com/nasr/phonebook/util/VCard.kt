package com.nasr.phonebook.util

import java.io.ByteArrayOutputStream
import java.io.Reader
import java.nio.charset.Charset
import java.util.Locale

/**
 * قراءة بطاقات vCard من ملف يختاره المستخدم. لا تستخدم جهات اتصال النظام ولا الشبكة.
 * يحتفظ التطبيق بالنص الأصلي لكل بطاقة، ويعرض الحقول التي يعرفها فقط.
 */
object VCard {
    private const val MAX_CARDS = 20_000

    data class Entry(
        val raw: String,
        val name: String,
        val phones: List<String>,
        val organization: String,
        val notes: String,
        val photoBase64: String?
    )

    /** Parse first; do not write anything to the database until all cards are valid. */
    fun parse(reader: Reader): List<Entry> {
        val result = ArrayList<Entry>()
        var card: MutableList<String>? = null
        reader.buffered().forEachLine { inputLine ->
            val line = inputLine.removePrefix("\uFEFF")
            when {
                line.equals("BEGIN:VCARD", ignoreCase = true) -> {
                    require(card == null) { "ملف VCF تالف: بداية بطاقة قبل نهاية البطاقة السابقة" }
                    card = mutableListOf(line)
                }
                line.equals("END:VCARD", ignoreCase = true) -> {
                    val lines = requireNotNull(card) { "ملف VCF تالف: نهاية بطاقة بدون بداية" }
                    lines.add(line)
                    result.add(parseCard(lines))
                    require(result.size <= MAX_CARDS) { "الملف يحتوي على بطاقات أكثر من الحد المسموح" }
                    card = null
                }
                card != null -> card!!.add(line)
                line.isNotBlank() -> throw IllegalArgumentException("الملف لا يبدو كدفتر VCF صالح")
            }
        }
        require(card == null) { "ملف VCF غير مكتمل: بطاقة بدون نهاية" }
        require(result.isNotEmpty()) { "لم نعثر على أي بطاقة في الملف" }
        return result
    }

    private fun parseCard(lines: List<String>): Entry {
        var formattedName = ""
        var structuredName = ""
        val phones = ArrayList<String>()
        val organizations = LinkedHashSet<String>()
        val notes = ArrayList<String>()
        var photo: String? = null

        for (line in unfold(lines.subList(1, lines.size - 1))) {
            val colon = separator(line)
            if (colon < 0) continue // Original remains in raw, even for an unknown line.
            val head = line.substring(0, colon)
            val key = head.substringBefore(';').substringAfterLast('.').uppercase(Locale.ROOT)
            val value = decodeValue(head, line.substring(colon + 1))
            when (key) {
                "FN" -> if (formattedName.isBlank()) formattedName = unescape(value).trim()
                "N" -> if (structuredName.isBlank()) structuredName = formatName(value)
                "TEL" -> {
                    val number = unescape(value).trim().let {
                        if (it.startsWith("tel:", ignoreCase = true)) it.substring(4) else it
                    }
                    // Do not discard repeated numbers or cards: the user can review duplicates.
                    if (number.isNotBlank()) phones.add(number)
                }
                "ORG" -> {
                    val text = structuredText(value)
                    if (text.isNotBlank()) organizations.add(text)
                }
                "TITLE", "ROLE" -> addNote(notes, "الوظيفة", unescape(value))
                "CATEGORIES" -> addNote(notes, "المجموعات", unescape(value))
                "NOTE" -> if (unescape(value).isNotBlank()) notes.add(unescape(value).trim())
                "EMAIL" -> addNote(notes, "البريد", unescape(value))
                "ADR" -> addNote(notes, "العنوان", structuredText(value))
                "URL" -> addNote(notes, "الموقع", unescape(value))
                "BDAY" -> addNote(notes, "الميلاد", unescape(value))
                "PHOTO" -> if (photo == null) photo = inlinePhoto(value)
            }
        }
        return Entry(
            raw = lines.joinToString("\r\n", postfix = "\r\n"),
            name = formattedName.ifBlank { structuredName }.ifBlank { "بدون اسم" },
            phones = phones,
            organization = organizations.joinToString(" / "),
            notes = notes.joinToString("\n"),
            photoBase64 = photo
        )
    }

    private fun addNote(notes: MutableList<String>, label: String, rawValue: String) {
        val value = rawValue.trim()
        if (value.isNotBlank()) notes.add("$label: $value")
    }

    /** RFC folded lines, vCard 2.1 quoted-printable soft breaks and legacy base64 lines. */
    private fun unfold(lines: List<String>): List<String> {
        val output = ArrayList<String>()
        var current: StringBuilder? = null
        for (line in lines) {
            val previous = current
            val previousColon = previous?.indexOf(':') ?: -1
            val previousHead = if (previous != null && previousColon >= 0) previous.substring(0, previousColon) else ""
            val quotedPrintable = previousHead.contains("QUOTED-PRINTABLE", ignoreCase = true)
            val softBreak = previous != null && quotedPrintable && previous.endsWith("=")
            val isFolded = line.startsWith(' ') || line.startsWith('\t')
            val base64Continuation = previous != null &&
                previousHead.substringBefore(';').substringAfterLast('.').equals("PHOTO", ignoreCase = true) &&
                (previousHead.contains("BASE64", ignoreCase = true) ||
                    previousHead.contains("ENCODING=B", ignoreCase = true)) &&
                line.isNotBlank() && line.all { it.isLetterOrDigit() || it == '+' || it == '/' || it == '=' }
            when {
                softBreak -> {
                    previous!!.setLength(previous.length - 1)
                    previous.append(if (isFolded) line.substring(1) else line)
                }
                previous != null && isFolded -> previous.append(line.substring(1))
                base64Continuation -> previous!!.append(line)
                else -> {
                    if (previous != null) output.add(previous.toString())
                    current = StringBuilder(line)
                }
            }
        }
        current?.let { output.add(it.toString()) }
        return output
    }

    /** A parameter may itself contain ':' in a quoted value. */
    private fun separator(line: String): Int {
        var quoted = false
        line.forEachIndexed { index, ch ->
            if (ch == '"') quoted = !quoted
            if (ch == ':' && !quoted) return index
        }
        return -1
    }

    private fun decodeValue(head: String, value: String): String {
        if (!head.contains("QUOTED-PRINTABLE", ignoreCase = true)) return value
        val charsetName = head.split(';').firstOrNull { it.startsWith("CHARSET=", ignoreCase = true) }
            ?.substringAfter('=')?.trim('"').orEmpty()
        val charset = try {
            if (charsetName.isBlank()) Charsets.UTF_8 else Charset.forName(charsetName)
        } catch (_: Exception) {
            Charsets.UTF_8
        }
        val bytes = ByteArrayOutputStream()
        var i = 0
        var plainStart = 0
        while (i + 2 < value.length) {
            val high = Character.digit(value[i + 1], 16)
            val low = Character.digit(value[i + 2], 16)
            if (value[i] == '=' && high >= 0 && low >= 0) {
                if (plainStart < i) bytes.write(value.substring(plainStart, i).toByteArray(charset))
                bytes.write(high * 16 + low)
                i += 3
                plainStart = i
            } else {
                i++
            }
        }
        if (plainStart < value.length) bytes.write(value.substring(plainStart).toByteArray(charset))
        return String(bytes.toByteArray(), charset)
    }

    private fun unescape(value: String): String {
        val out = StringBuilder()
        var i = 0
        while (i < value.length) {
            if (value[i] == '\\' && i + 1 < value.length) {
                when (val next = value[i + 1]) {
                    'n', 'N' -> out.append('\n')
                    '\\', ',', ';' -> out.append(next)
                    else -> { out.append('\\'); out.append(next) }
                }
                i += 2
            } else {
                out.append(value[i++])
            }
        }
        return out.toString()
    }

    private fun splitStructured(value: String): List<String> {
        val parts = ArrayList<String>()
        val part = StringBuilder()
        var escaped = false
        for (ch in value) {
            if (ch == ';' && !escaped) {
                parts.add(unescape(part.toString()).trim())
                part.setLength(0)
            } else {
                part.append(ch)
            }
            escaped = if (ch == '\\') !escaped else false
        }
        parts.add(unescape(part.toString()).trim())
        return parts
    }

    private fun structuredText(value: String): String =
        splitStructured(value).filter { it.isNotBlank() }.joinToString(" / ")

    private fun formatName(value: String): String {
        val parts = splitStructured(value)
        return listOf(3, 1, 2, 0, 4).mapNotNull { parts.getOrNull(it) }
            .filter { it.isNotBlank() }.joinToString(" ")
    }

    private fun inlinePhoto(value: String): String? {
        val encoded = if (value.startsWith("data:", ignoreCase = true)) {
            if (!value.substringBefore(',').contains(";base64", ignoreCase = true)) return null
            value.substringAfter(',', "")
        } else value
        if (encoded.isBlank() || encoded.startsWith("http", ignoreCase = true)) return null
        return encoded.trim()
    }
}
