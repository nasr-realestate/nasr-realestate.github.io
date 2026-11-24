package com.nasr.phonebook.util

import java.io.StringReader
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VCardTest {
    private fun parse(text: String) = VCard.parse(StringReader(text.trimIndent()))

    @Test fun `reads multiple cards including one without a phone`() {
        val cards = parse(
            """
            BEGIN:VCARD
            VERSION:3.0
            FN:جهة تجريبية
            TEL;TYPE=CELL:12345
            TEL;TYPE=HOME:67890
            TEL:55555
            NOTE:سطر أول\nسطر ثانٍ\, مثال
            END:VCARD
            BEGIN:VCARD
            VERSION:3.0
            FN:بدون رقم للتجربة
            END:VCARD
            """
        )
        assertEquals(2, cards.size)
        assertEquals("جهة تجريبية", cards[0].name)
        assertEquals(listOf("12345", "67890", "55555"), cards[0].phones)
        assertEquals("سطر أول\nسطر ثانٍ, مثال", cards[0].notes)
        assertTrue(cards[1].phones.isEmpty())
    }

    @Test fun `quoted printable utf8 and soft breaks before ORG after a folded photo`() {
        val cards = parse(
            """
            BEGIN:VCARD
            VERSION:2.1
            FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=D9=85=D9=83=
            =D8=AA=D8=A8
            PHOTO;TYPE=JPEG;ENCODING=BASE64:QUJD
             REVG
            ORG;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=D9=85=D9=83=
             =D8=AA=D8=A8
            TITLE:تجربة
            END:VCARD
            """
        )
        assertEquals("مكتب", cards[0].name)
        assertEquals("مكتب", cards[0].organization)
        assertEquals("QUJDREVG", cards[0].photoBase64)
        assertEquals("الوظيفة: تجربة", cards[0].notes)
        assertTrue(cards[0].raw.contains("PHOTO;TYPE=JPEG"))
    }

    @Test fun `accepts legacy unindented photo and data uri`() {
        val cards = parse(
            """
            BEGIN:VCARD
            VERSION:2.1
            FN:One
            PHOTO;ENCODING=BASE64;JPEG:QUJD
            REVG

            END:VCARD
            BEGIN:VCARD
            VERSION:4.0
            FN:Two
            PHOTO;VALUE=uri:data:image/jpeg;base64,QUJDRA==
            END:VCARD
            BEGIN:VCARD
            VERSION:3.0
            FN:Three
            PHOTO;VALUE=uri:https://example.test/photo.jpg
            END:VCARD
            """
        )
        assertEquals("QUJDREVG", cards[0].photoBase64)
        assertEquals("QUJDRA==", cards[1].photoBase64)
        assertNull(cards[2].photoBase64)
    }

    @Test fun `preserves duplicated cards and unknown fields`() {
        val one = "BEGIN:VCARD\nVERSION:3.0\nFN:Test\nTEL:12345\nX-CUSTOM:retained\nEND:VCARD\n"
        val cards = VCard.parse(StringReader(one + one))
        assertEquals(2, cards.size)
        assertTrue(cards[0].raw.contains("X-CUSTOM:retained"))
    }

    @Test fun `uses structured name, organization, and escaped values`() {
        val cards = parse(
            """
            BEGIN:VCARD
            VERSION:3.0
            N:Family;First;Middle;Dr.;Jr.
            TEL;TYPE=cell:tel:12345
            ORG:Example\; Inc;Unit
            EMAIL:test@example.invalid
            CATEGORIES:Group A\, Group B
            END:VCARD
            """
        )
        assertEquals("Dr. First Middle Family Jr.", cards[0].name)
        assertEquals("Example; Inc / Unit", cards[0].organization)
        assertEquals(listOf("12345"), cards[0].phones)
        assertTrue(cards[0].notes.contains("البريد: test@example.invalid"))
        assertTrue(cards[0].notes.contains("المجموعات: Group A, Group B"))
    }

    @Test fun `utf8 bom, whitespace before cards and grouped properties`() {
        val cards = VCard.parse(StringReader("\uFEFF\nBEGIN:VCARD\nitem1.FN:Example\nitem2.TEL:12345\nEND:VCARD\n"))
        assertEquals("Example", cards[0].name)
        assertEquals(listOf("12345"), cards[0].phones)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects unfinished card instead of partially importing`() {
        parse("""
            BEGIN:VCARD
            FN:One
            END:VCARD
            BEGIN:VCARD
            FN:Two
        """)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `rejects an unrelated file`() {
        parse("not a vcard")
    }
}
