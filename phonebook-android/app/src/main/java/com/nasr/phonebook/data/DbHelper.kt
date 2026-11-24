package com.nasr.phonebook.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * قاعدة بيانات محلية بسيطة (SQLite مباشرة، من غير Room ولا معالج تعليقات)
 * عشان أول build ينجح من أول مرة من غير مشاكل توافق إصدارات.
 */
class DbHelper(context: Context) : SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

    companion object {
        const val DB_NAME = "nasr_phonebook.db"
        const val DB_VERSION = 2
        const val TABLE = "contacts"
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE $TABLE (
                _id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                phone TEXT NOT NULL DEFAULT '',
                phone2 TEXT NOT NULL DEFAULT '',
                type TEXT NOT NULL DEFAULT '',
                interest TEXT NOT NULL DEFAULT '',
                budget TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT '',
                next_followup TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                organization TEXT NOT NULL DEFAULT '',
                extra_phones TEXT NOT NULL DEFAULT '[]',
                photo BLOB,
                source_vcard TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL DEFAULT 0,
                updated_at INTEGER NOT NULL DEFAULT 0
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX idx_contacts_phone ON $TABLE (phone)")
        db.execSQL("CREATE INDEX idx_contacts_type ON $TABLE (type)")
        db.execSQL("CREATE INDEX idx_contacts_followup ON $TABLE (next_followup)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 2) {
            // Additive migration: old contacts and edits are retained.
            db.execSQL("ALTER TABLE $TABLE ADD COLUMN organization TEXT NOT NULL DEFAULT ''")
            db.execSQL("ALTER TABLE $TABLE ADD COLUMN extra_phones TEXT NOT NULL DEFAULT '[]'")
            db.execSQL("ALTER TABLE $TABLE ADD COLUMN photo BLOB")
            db.execSQL("ALTER TABLE $TABLE ADD COLUMN source_vcard TEXT NOT NULL DEFAULT ''")
        }
    }
}
