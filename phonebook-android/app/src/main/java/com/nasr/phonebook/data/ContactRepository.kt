package com.nasr.phonebook.data

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.graphics.BitmapFactory
import android.util.Base64
import com.nasr.phonebook.util.VCard
import org.json.JSONArray

/** Local SQLite storage; vCard imports are committed as one transaction. */
class ContactRepository(context: Context) {

    private val db = DbHelper(context.applicationContext).writableDatabase

    private val projection = arrayOf(
        "_id", "name", "phone", "phone2", "type", "interest", "budget",
        "status", "next_followup", "notes", "updated_at", "organization", "extra_phones"
    )

    /** قائمة العملاء مع بحث نصي وفلتر نوع، مرتبة بموعد المتابعة ثم الاسم. */
    fun list(search: String? = null, type: String? = null): List<Contact> {
        val where = StringBuilder()
        val args = ArrayList<String>()

        val q = search?.trim().orEmpty()
        if (q.isNotEmpty()) {
            where.append("(name LIKE ? OR phone LIKE ? OR phone2 LIKE ? OR extra_phones LIKE ? OR organization LIKE ? OR interest LIKE ? OR notes LIKE ?)")
            val like = "%$q%"
            repeat(7) { args.add(like) }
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

    /** Lookup is only a suggestion; vCard import never drops cards on a phone match. */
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
            db.insertOrThrow(DbHelper.TABLE, null, values)
        } else {
            db.update(DbHelper.TABLE, values, "_id = ?", arrayOf(contact.id.toString()))
            contact.id
        }
    }

    /** Import a previously validated app CSV without merging equal phone numbers. */
    fun importContacts(contacts: List<Contact>): Int {
        db.beginTransaction()
        try {
            contacts.forEach { contact ->
                val values = contact.toValues().apply { put("created_at", System.currentTimeMillis()) }
                db.insertOrThrow(DbHelper.TABLE, null, values)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return contacts.size
    }

    data class VCardImportResult(val added: Int, val photosSaved: Int, val photosUnavailable: Int)

    /**
     * Insert every parsed card, including duplicates and cards without a phone.
     * If any insert fails, the complete transaction rolls back. Original vCard
     * text is stored locally for unsupported fields; no source file is modified.
     * Run this method off the main thread.
     */
    fun importVCards(entries: List<VCard.Entry>): VCardImportResult {
        require(entries.isNotEmpty())
        var photosSaved = 0
        var photosUnavailable = 0
        db.beginTransaction()
        try {
            entries.forEach { entry ->
                val contact = Contact(
                    name = entry.name,
                    phone = entry.phones.getOrElse(0) { "" },
                    phone2 = entry.phones.getOrElse(1) { "" },
                    extraPhones = entry.phones.drop(2),
                    type = "",
                    interest = "",
                    budget = "",
                    status = "",
                    nextFollowUp = "",
                    notes = entry.notes,
                    organization = entry.organization,
                    updatedAt = System.currentTimeMillis()
                )
                val values = contact.toValues().apply {
                    put("created_at", System.currentTimeMillis())
                    put("source_vcard", entry.raw)
                    entry.photoBase64?.let { encoded ->
                        val photo = decodePhoto(encoded)
                        if (photo != null) {
                            put("photo", photo)
                            photosSaved++
                        } else {
                            photosUnavailable++
                        }
                    }
                }
                db.insertOrThrow(DbHelper.TABLE, null, values)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return VCardImportResult(entries.size, photosSaved, photosUnavailable)
    }

    private fun decodePhoto(encoded: String): ByteArray? {
        // Keep unusually large or unsupported photos in source_vcard, but don't decode them.
        if (encoded.length > 1_400_000) return null
        return try {
            val bytes = Base64.decode(encoded, Base64.DEFAULT)
            if (bytes.isEmpty() || bytes.size > 1_000_000) return null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) null else bytes
        } catch (_: IllegalArgumentException) {
            null
        }
    }

    /** Photos are fetched separately, so scrolling does not load source vCards. */
    fun photoForId(id: Long): ByteArray? =
        db.query(DbHelper.TABLE, arrayOf("photo"), "_id = ?", arrayOf(id.toString()), null, null, null).use { c ->
            if (c.moveToFirst() && !c.isNull(0)) c.getBlob(0) else null
        }

    fun delete(id: Long): Int =
        db.delete(DbHelper.TABLE, "_id = ?", arrayOf(id.toString()))

    fun count(): Int =
        db.rawQuery("SELECT COUNT(*) FROM ${DbHelper.TABLE}", null).use { c ->
            if (c.moveToFirst()) c.getInt(0) else 0
        }

    fun close() = db.close()

    private fun Contact.toValues(): ContentValues = ContentValues().apply {
        put("name", name.trim())
        put("phone", phone.trim())
        put("phone2", phone2.trim())
        put("extra_phones", JSONArray(extraPhones.map { it.trim() }.filter { it.isNotEmpty() }).toString())
        put("organization", organization.trim())
        put("type", type.trim())
        put("interest", interest.trim())
        put("budget", budget.trim())
        put("status", status.trim())
        put("next_followup", nextFollowUp.trim())
        put("notes", notes.trim())
        put("updated_at", System.currentTimeMillis())
        // Never overwrite photo or source_vcard when editing visible contact fields.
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
        updatedAt = getLong(getColumnIndexOrThrow("updated_at")),
        organization = getString(getColumnIndexOrThrow("organization")) ?: "",
        extraPhones = parsePhones(getString(getColumnIndexOrThrow("extra_phones")))
    )

    private fun parsePhones(json: String?): List<String> = try {
        val array = JSONArray(json ?: "[]")
        (0 until array.length()).map { array.optString(it, "") }.filter { it.isNotBlank() }
    } catch (_: Exception) {
        emptyList()
    }
}
