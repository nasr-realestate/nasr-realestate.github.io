package com.nasr.phonebook.data

import android.content.ContentValues
import android.content.Context
import android.database.Cursor

/**
 * كل التعامل مع قاعدة البيانات في مكان واحد.
 * الاستدعاءات متزامنة عمدًا — قاعدة محلية صغيرة، والكمية محدودة.
 * لو الكبيرة بقت آلاف السجلات، انقلها إلى coroutine بعدين.
 */
class ContactRepository(context: Context) {

    private val db = DbHelper(context).writableDatabase

    private val projection = arrayOf(
        "_id", "name", "phone", "phone2", "type", "interest", "budget",
        "status", "next_followup", "notes", "updated_at"
    )

    /** قائمة العملاء مع بحث نصي وفلتر نوع، مرتبة بموعد المتابعة ثم الاسم. */
    fun list(search: String? = null, type: String? = null): List<Contact> {
        val where = StringBuilder()
        val args = ArrayList<String>()

        val q = search?.trim().orEmpty()
        if (q.isNotEmpty()) {
            where.append("(name LIKE ? OR phone LIKE ? OR phone2 LIKE ? OR interest LIKE ? OR notes LIKE ?)")
            val like = "%$q%"
            repeat(5) { args.add(like) }
        }

        val t = type?.trim().orEmpty()
        if (t.isNotEmpty()) {
            if (where.isNotEmpty()) where.append(" AND ")
            where.append("type = ?")
            args.add(t)
        }

        val selection = if (where.isEmpty()) null else where.toString()
        val selectionArgs = if (args.isEmpty()) null else args.toTypedArray()
        val orderBy =
            "CASE WHEN next_followup IS NULL OR next_followup = '' THEN 1 ELSE 0 END, " +
                "next_followup ASC, name COLLATE NOCASE ASC"

        return db.query(DbHelper.TABLE, projection, selection, selectionArgs, null, null, orderBy).use { c ->
            val out = ArrayList<Contact>(c.count)
            while (c.moveToNext()) out.add(c.toContact())
            out
        }
    }

    fun byId(id: Long): Contact? =
        db.query(DbHelper.TABLE, projection, "_id = ?", arrayOf(id.toString()), null, null, null).use { c ->
            if (c.moveToFirst()) c.toContact() else null
        }

    /**
     * البحث عن عميل برقم تليفون — بآخر 8 أرقام، عشان يتطابق
     * سواء الرقم متسجل بـ 010 أو +20 أو بمسافات.
     */
    fun findByPhone(rawNumber: String): Contact? {
        val digits = rawNumber.filter { it.isDigit() }
        if (digits.length < 8) return null
        val tail = digits.takeLast(8)
        val like = "%$tail%"
        return db.query(
            DbHelper.TABLE,
            projection,
            "REPLACE(REPLACE(REPLACE(phone,' ',''),'-',''),'+','') LIKE ? " +
                "OR REPLACE(REPLACE(REPLACE(phone2,' ',''),'-',''),'+','') LIKE ?",
            arrayOf(like, like),
            null, null, "_id ASC"
        ).use { c -> if (c.moveToFirst()) c.toContact() else null }
    }

    fun save(contact: Contact): Long {
        val values = contact.toValues()
        return if (contact.id == 0L) {
            values.put("created_at", System.currentTimeMillis())
            db.insert(DbHelper.TABLE, null, values)
        } else {
            db.update(DbHelper.TABLE, values, "_id = ?", arrayOf(contact.id.toString()))
            contact.id
        }
    }

    fun delete(id: Long): Int =
        db.delete(DbHelper.TABLE, "_id = ?", arrayOf(id.toString()))

    fun count(): Int =
        db.rawQuery("SELECT COUNT(*) FROM ${DbHelper.TABLE}", null).use { c ->
            if (c.moveToFirst()) c.getInt(0) else 0
        }

    private fun Contact.toValues(): ContentValues = ContentValues().apply {
        put("name", name.trim())
        put("phone", phone.trim())
        put("phone2", phone2.trim())
        put("type", type.trim())
        put("interest", interest.trim())
        put("budget", budget.trim())
        put("status", status.trim())
        put("next_followup", nextFollowUp.trim())
        put("notes", notes.trim())
        put("updated_at", System.currentTimeMillis())
    }

    private fun Cursor.toContact(): Contact = Contact(
        id = getLong(getColumnIndexOrThrow("_id")),
        name = getString(getColumnIndexOrThrow("name")) ?: "",
        phone = getString(getColumnIndexOrThrow("phone")) ?: "",
        phone2 = getString(getColumnIndexOrThrow("phone2")) ?: "",
        type = getString(getColumnIndexOrThrow("type")) ?: "",
        interest = getString(getColumnIndexOrThrow("interest")) ?: "",
        budget = getString(getColumnIndexOrThrow("budget")) ?: "",
        status = getString(getColumnIndexOrThrow("status")) ?: "",
        nextFollowUp = getString(getColumnIndexOrThrow("next_followup")) ?: "",
        notes = getString(getColumnIndexOrThrow("notes")) ?: "",
        updatedAt = getLong(getColumnIndexOrThrow("updated_at"))
    )
}
