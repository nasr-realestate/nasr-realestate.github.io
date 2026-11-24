package com.nasr.phonebook.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CsvTest {
    @Test fun `round trips fields with commas quotes and newlines`() {
        val input = listOf("اختبار", "123", "", "", "", "", "", "", "سطر\nآخر، \"مثال\"", "مؤسسة", "456\n789")
        val text = Csv.line(Csv.HEADER) + "\r\n" + Csv.line(input) + "\r\n"
        assertEquals(listOf(input), Csv.parse(text))
    }

    @Test fun `accepts original nine column backups and UTF8 BOM`() {
        val row = listOf("Test", "123", "", "", "", "", "", "", "note")
        val csv = "\uFEFF" + Csv.line(Csv.HEADER.take(9)) + "\n" + Csv.line(row) + "\n"
        assertEquals(listOf(row), Csv.parse(csv))
    }

    @Test fun `preserves duplicate rows and rows without numbers`() {
        val row = listOf("Test", "", "", "", "", "", "", "", "notes")
        val csv = Csv.line(Csv.HEADER.take(9)) + "\n" + Csv.line(row) + "\n" + Csv.line(row)
        assertEquals(2, Csv.parse(csv).size)
        assertTrue(Csv.parse(csv).all { it[1].isEmpty() })
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects unrelated CSV instead of misplacing columns`() {
        Csv.parse("Name,Given Name,Phone\nExample,Test,123\n")
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects incomplete quoted content`() {
        Csv.parse(Csv.line(Csv.HEADER) + "\n\"unterminated")
    }
}
