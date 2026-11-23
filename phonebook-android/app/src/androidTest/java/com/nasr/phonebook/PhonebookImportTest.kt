package com.nasr.phonebook

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.graphics.Bitmap
import android.util.Base64
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.nasr.phonebook.data.ContactRepository
import com.nasr.phonebook.data.DbHelper
import com.nasr.phonebook.ui.MainActivity
import com.nasr.phonebook.util.VCard
import java.io.ByteArrayOutputStream
import java.io.StringReader
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Device-side tests use entirely synthetic cards, never a real contact file. */
@RunWith(AndroidJUnit4::class)
class PhonebookImportTest {
    private lateinit var context: Context

    @Before fun setUp() {
        context = InstrumentationRegistry.getInstrumentation().targetContext
        context.deleteDatabase(DbHelper.DB_NAME)
    }

    @After fun tearDown() {
        context.deleteDatabase(DbHelper.DB_NAME)
    }

    @Test fun migratesVersionOneWithoutLosingExistingFields() {
        val path = context.getDatabasePath(DbHelper.DB_NAME)
        path.parentFile?.mkdirs()
        SQLiteDatabase.openOrCreateDatabase(path, null).use { old ->
            old.execSQL(
                """CREATE TABLE contacts (
                   _id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
                   phone TEXT NOT NULL DEFAULT '', phone2 TEXT NOT NULL DEFAULT '',
                   type TEXT NOT NULL DEFAULT '', interest TEXT NOT NULL DEFAULT '',
                   budget TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '',
                   next_followup TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
                   created_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0
                )""".trimIndent()
            )
            old.execSQL("INSERT INTO contacts(name, phone, notes) VALUES('Synthetic', '12345', 'kept')")
            old.version = 1
        }
        val helper = DbHelper(context)
        val db = helper.writableDatabase
        db.rawQuery("SELECT name, phone, notes, organization, extra_phones, source_vcard FROM contacts", null).use { c ->
            assertTrue(c.moveToFirst())
            assertEquals("Synthetic", c.getString(0))
            assertEquals("12345", c.getString(1))
            assertEquals("kept", c.getString(2))
            assertEquals("", c.getString(3))
            assertEquals("[]", c.getString(4))
            assertEquals("", c.getString(5))
        }
        helper.close()
    }

    @Test fun importsThousandsWithoutDroppingDuplicatesAndRetainsPhotosAndOriginalFields() {
        val bitmap = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)
        val imageBytes = ByteArrayOutputStream().apply { bitmap.compress(Bitmap.CompressFormat.PNG, 100, this) }.toByteArray()
        val image = Base64.encodeToString(imageBytes, Base64.NO_WRAP)
        val card = "BEGIN:VCARD\nVERSION:3.0\nFN:Synthetic\nTEL:12345\nTEL:67890\nTEL:55555\n" +
            "PHOTO;ENCODING=b;TYPE=PNG:$image\nORG:Example\nNOTE:Test\\nsecond line\nX-EXTRA:retained\nEND:VCARD\n"
        val entries = VCard.parse(StringReader(card.repeat(2370)))
        val repo = ContactRepository(context)
        val result = repo.importVCards(entries)
        assertEquals(2370, result.added)
        assertEquals(2370, result.photosSaved)
        assertEquals(0, result.photosUnavailable)
        assertEquals(2370, repo.count())
        val contact = repo.list().first()
        assertEquals(listOf("55555"), contact.extraPhones)
        assertEquals("Example", contact.organization)
        assertEquals("Test\nsecond line", contact.notes)
        assertNotNull(repo.photoForId(contact.id))

        repo.save(contact.copy(name = "Edited"))
        assertNotNull(repo.photoForId(contact.id))
        val helper = DbHelper(context)
        helper.readableDatabase.rawQuery(
            "SELECT source_vcard FROM contacts WHERE _id = ?", arrayOf(contact.id.toString())
        ).use { c ->
            assertTrue(c.moveToFirst())
            assertTrue(c.getString(0).contains("X-EXTRA:retained"))
        }
        helper.close()
        repo.close()
    }

    @Test fun databaseFailureRollsBackTheWholeImport() {
        val helper = DbHelper(context)
        helper.writableDatabase.execSQL(
            "CREATE TRIGGER fail_test BEFORE INSERT ON contacts WHEN NEW.name = 'FAIL' " +
                "BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END"
        )
        val one = VCard.Entry("BEGIN:VCARD\nEND:VCARD\n", "OK", listOf("12345"), "", "", null)
        val repo = ContactRepository(context)
        try {
            repo.importVCards(listOf(one, one.copy(name = "FAIL")))
            throw AssertionError("Expected a SQLite error")
        } catch (_: android.database.sqlite.SQLiteException) {
            assertEquals(0, repo.count())
        } finally {
            repo.close()
            helper.close()
        }
    }

    @Test fun launchesTheMainScreen() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity -> assertNotNull(activity.window.decorView) }
        }
    }
}
