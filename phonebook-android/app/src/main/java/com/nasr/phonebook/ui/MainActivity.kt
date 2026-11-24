package com.nasr.phonebook.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.telecom.TelecomManager
import android.view.Menu
import android.view.MenuItem
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.nasr.phonebook.R
import com.nasr.phonebook.data.Contact
import com.nasr.phonebook.data.ContactRepository
import com.nasr.phonebook.databinding.ActivityMainBinding
import com.nasr.phonebook.util.Csv
import com.nasr.phonebook.util.Phone
import com.nasr.phonebook.util.VCard
import java.io.FilterInputStream
import java.io.InputStream
import java.io.InputStreamReader

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var repo: ContactRepository

    private var query = ""
    private var typeFilter: String? = null

    private val adapter = ContactAdapter(
        onClick = { showActions(it) },
        onLongClick = { openEditor(it.id) },
        photoForId = { repo.photoForId(it) }
    )

    private val requestCallPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val msg = if (granted) {
                "تم السماح — الضغط على «اتصال» هيبدأ المكالمة على طول"
            } else {
                "مفيش إذن اتصال مباشر — هيفتح لوحة الاتصال وتدوس أنت"
            }
            Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
        }

    private val exportLauncher =
        registerForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
            if (uri != null) exportTo(uri) else Toast.makeText(this, "أُلغي التصدير", Toast.LENGTH_SHORT).show()
        }

    private val importLauncher =
        registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            if (uri != null) importFrom(uri) else Toast.makeText(this, "أُلغي الاستيراد", Toast.LENGTH_SHORT).show()
        }

    private val importVCardLauncher =
        registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            if (uri != null) readVCard(uri) else Toast.makeText(this, "أُلغي الاستيراد", Toast.LENGTH_SHORT).show()
        }

    private val types by lazy {
        listOf("مشتري", "بائع", "مستأجر", "ملاك", "مكتب", "أخرى")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        setSupportActionBar(binding.toolbar)

        repo = ContactRepository(this)

        binding.recycler.layoutManager = LinearLayoutManager(this)
        binding.recycler.adapter = adapter

        binding.fab.setOnClickListener { openEditor(0L) }

        binding.search.setOnQueryTextListener(object :
            androidx.appcompat.widget.SearchView.OnQueryTextListener {
            override fun onQueryTextSubmit(q: String?): Boolean = true
            override fun onQueryTextChange(q: String?): Boolean {
                query = q.orEmpty()
                refresh()
                return true
            }
        })

        setupChips()
        refresh()

        // اطلب إذن الاتصال مرة واحدة في الأول — لو اترفض مفيش مشكلة، بيتحول للوحة الاتصال.
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            requestCallPermission.launch(Manifest.permission.CALL_PHONE)
        }
    }

    private fun setupChips() {
        val all = listOf<String?>(null) + types
        binding.chipGroup.removeAllViews()
        all.forEachIndexed { index, type ->
            val chip = com.google.android.material.chip.Chip(this).apply {
                text = type ?: "الكل"
                isCheckable = true
                isChecked = index == 0
                setOnClickListener {
                    typeFilter = type
                    for (i in 0 until binding.chipGroup.childCount) {
                        val c = binding.chipGroup.getChildAt(i) as? com.google.android.material.chip.Chip
                        c?.isChecked = (c === this)
                    }
                    refresh()
                }
            }
            binding.chipGroup.addView(chip)
        }
    }

    private fun refresh() {
        val list = repo.list(query.ifBlank { null }, typeFilter)
        adapter.submitList(list)
        binding.emptyState.visibility = if (list.isEmpty()) android.view.View.VISIBLE else android.view.View.GONE
        binding.emptyText.text = if (query.isBlank() && typeFilter == null) {
            "الدفتر فاضي.\nدوس على زرار + وابدأ بإضافة أول عميل."
        } else {
            "مفيش نتايج مطابقة."
        }
    }

    private fun showActions(contact: Contact) {
        val numbers = (listOf(contact.phone, contact.phone2) + contact.extraPhones)
            .filter { it.isNotBlank() }.distinct()
        val items = ArrayList<String>()
        val actions = ArrayList<() -> Unit>()

        numbers.forEach { number ->
            val suffix = if (numbers.size == 1) "" else " — ${Phone.display(number)}"
            items.add("اتصال مباشر$suffix")
            actions.add { call(number) }
            items.add("اختيار الشريحة$suffix")
            actions.add { callWithSimPicker(number) }
            items.add("واتساب$suffix")
            actions.add { openWhatsApp(number) }
        }
        items.add("تعديل")
        actions.add { openEditor(contact.id) }
        items.add("حذف")
        actions.add { confirmDelete(contact) }

        MaterialAlertDialogBuilder(this)
            .setTitle(contact.name.ifBlank { "عميل" })
            .setItems(items.toTypedArray()) { _, which -> actions[which]() }
            .setNegativeButton("إلغاء", null)
            .show()
    }

    private fun call(number: String) {
        val e164 = Phone.toE164(number)
        if (e164.isBlank()) {
            Toast.makeText(this, "الرقم غير صحيح", Toast.LENGTH_SHORT).show()
            return
        }
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE) ==
            PackageManager.PERMISSION_GRANTED
        val intent = Intent(
            if (granted) Intent.ACTION_CALL else Intent.ACTION_DIAL,
            Uri.parse("tel:$e164")
        )
        try {
            startActivity(intent)
        } catch (e: Exception) {
            Toast.makeText(this, "مفيش تطبيق اتصال على الجهاز", Toast.LENGTH_SHORT).show()
        }
    }

    /** لو فيه شريحتين، اعرضهم للمستخدم يختار. */
    private fun callWithSimPicker(number: String) {
        val accounts = try {
            val tm = getSystemService(Context.TELECOM_SERVICE) as TelecomManager
            @Suppress("DEPRECATION")
            tm.callCapablePhoneAccounts ?: emptyList()
        } catch (e: Exception) {
            emptyList()
        }

        if (accounts.size <= 1) {
            call(number)
            return
        }

        val tm = getSystemService(Context.TELECOM_SERVICE) as TelecomManager
        val labels = accounts.map { handle ->
            try {
                @Suppress("DEPRECATION")
                tm.getPhoneAccount(handle).label?.toString() ?: "شريحة"
            } catch (e: Exception) {
                "شريحة"
            }
        }.toTypedArray()

        MaterialAlertDialogBuilder(this)
            .setTitle("اختر الشريحة")
            .setItems(labels) { _, which ->
                val intent = Intent(Intent.ACTION_CALL, Uri.parse("tel:${Phone.toE164(number)}"))
                    .putExtra(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, accounts[which])
                try {
                    startActivity(intent)
                } catch (e: Exception) {
                    call(number)
                }
            }
            .setNegativeButton("إلغاء", null)
            .show()
    }

    private fun openWhatsApp(number: String) {
        val digits = Phone.toWaDigits(number)
        if (digits.isBlank()) {
            Toast.makeText(this, "الرقم غير صحيح", Toast.LENGTH_SHORT).show()
            return
        }
        val text = Uri.encode(getString(R.string.whatsapp_default_message))
        val url = "https://wa.me/$digits?text=$text"
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: Exception) {
            Toast.makeText(this, "مفيش متصفح أو واتساب على الجهاز", Toast.LENGTH_SHORT).show()
        }
    }

    private fun openEditor(id: Long) {
        startActivity(Intent(this, ContactEditorActivity::class.java).putExtra(ContactEditorActivity.EXTRA_ID, id))
    }

    private fun confirmDelete(contact: Contact) {
        MaterialAlertDialogBuilder(this)
            .setTitle("حذف العميل؟")
            .setMessage("هيتحذف «${contact.name}» نهائيًا من الدفتر.")
            .setPositiveButton("حذف") { _, _ ->
                repo.delete(contact.id)
                Toast.makeText(this, "اتحذف", Toast.LENGTH_SHORT).show()
                refresh()
            }
            .setNegativeButton("إلغاء", null)
            .show()
    }

    override fun onResume() {
        super.onResume()
        if (::repo.isInitialized) refresh()
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.menu_main, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean = when (item.itemId) {
        R.id.action_call_log -> {
            startActivity(Intent(this, CallLogActivity::class.java))
            true
        }
        R.id.action_export -> {
            MaterialAlertDialogBuilder(this)
                .setTitle("تصدير CSV")
                .setMessage(
                    "يحفظ هذا الملف الحقول الظاهرة في التطبيق، لكنه لا يشمل الصور " +
                        "أو بيانات VCF الأصلية كاملة. احتفظ بملف VCF الأصلي؛ CSV ليس نسخة كاملة منه."
                )
                .setPositiveButton("تصدير") { _, _ -> exportLauncher.launch("nasr-phonebook.csv") }
                .setNegativeButton("إلغاء", null)
                .show()
            true
        }
        R.id.action_import -> {
            MaterialAlertDialogBuilder(this)
                .setTitle("استيراد CSV")
                .setMessage("اختر ملف CSV مُصدّرًا من التطبيق. هتتضاف كل الصفوف، حتى المكررة؛ إعادة الاستيراد تضيف نسخًا جديدة.")
                .setPositiveButton("اختار ملف") { _, _ ->
                    importLauncher.launch(arrayOf("text/csv", "text/comma-separated-values", "text/plain", "application/csv"))
                }
                .setNegativeButton("إلغاء", null)
                .show()
            true
        }
        R.id.action_import_vcard -> {
            explainVCardImport()
            true
        }
        R.id.action_duplicate_scan -> {
            scanDuplicates()
            true
        }
        else -> super.onOptionsItemSelected(item)
    }

    /** بحث عن أرقام متكررة — يعرض كل مجموعة لوحدها. */
    private fun scanDuplicates() {
        val all = repo.list(null, null)
        val byTail = all.groupBy { Phone.digits(it.phone.ifBlank { it.phone2 }).takeLast(8) }
            .filter { it.key.length == 8 && it.value.size > 1 }

        if (byTail.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle("فحص التكرار")
                .setMessage("مفيش أرقام متكررة في الدفتر.")
                .setPositiveButton("تمام", null)
                .show()
            return
        }

        val report = StringBuilder()
        byTail.values.take(20).forEach { group ->
            report.append("• ").append(Phone.display(group.first().phone)).append('\n')
            group.forEach { report.append("   ").append(it.name.ifBlank { "بدون اسم" }).append('\n') }
            report.append('\n')
        }

        MaterialAlertDialogBuilder(this)
            .setTitle("أرقام متكررة (${byTail.size})")
            .setMessage(report.toString().trim())
            .setPositiveButton("تمام", null)
            .show()
    }

    private fun exportTo(uri: Uri) {
        try {
            val rows = repo.list(null, null)
            contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { w ->
                w.append(Csv.line(Csv.HEADER))
                w.newLine()
                rows.forEach { c ->
                    w.append(
                        Csv.line(
                            listOf(
                                c.name, c.phone, c.phone2, c.type, c.interest, c.budget, c.status,
                                c.nextFollowUp, c.notes, c.organization, c.extraPhones.joinToString("\n")
                            )
                        )
                    )
                    w.newLine()
                }
            } ?: throw IllegalStateException("openOutputStream رجع null")
            Toast.makeText(this, "اتصدّر ${rows.size} عميل", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            Toast.makeText(this, "فشل التصدير: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun explainVCardImport() {
        MaterialAlertDialogBuilder(this)
            .setTitle("استيراد دفتر VCF")
            .setMessage(
                "الاستيراد بيضيف البطاقات للتطبيق فقط، ولا يغيّر الملف الأصلي أو جهات اتصال الهاتف.\n\n" +
                    "هنعرض الاسم والأرقام والمؤسسة والملاحظات والصور المضمّنة المدعومة. " +
                    "باقي حقول البطاقة محفوظة محليًا بصيغتها الأصلية، لكنها قد لا تظهر هنا.\n\n" +
                    "الاستيراد مرة تانية هيضيف نسخًا مكررة. احتفظ بالملف الأصلي؛ تصدير CSV لا يشمل كل التفاصيل والصور."
            )
            .setPositiveButton("اختار ملف") { _, _ -> importVCardLauncher.launch(arrayOf("*/*")) }
            .setNegativeButton("إلغاء", null)
            .show()
    }

    private fun readVCard(uri: Uri) {
        val progress = MaterialAlertDialogBuilder(this)
            .setTitle("قراءة الدفتر")
            .setMessage("جاري قراءة الملف… سيظهر عدد البطاقات قبل الاستيراد.")
            .setCancelable(false)
            .show()
        Thread({
            try {
                val entries = contentResolver.openInputStream(uri)?.use { stream ->
                    InputStreamReader(CappedInputStream(stream, 16L * 1024 * 1024), Charsets.UTF_8).use {
                        VCard.parse(it)
                    }
                } ?: throw IllegalStateException("تعذر فتح الملف")
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        progress.dismiss()
                        previewVCard(entries)
                    }
                }
            } catch (e: Exception) {
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        progress.dismiss()
                        showVCardError(e.message ?: "تعذرت قراءة الملف")
                    }
                }
            }
        }, "vcard-read").start()
    }

    private fun previewVCard(entries: List<VCard.Entry>) {
        val noPhone = entries.count { it.phones.isEmpty() }
        val photos = entries.count { it.photoBase64 != null }
        MaterialAlertDialogBuilder(this)
            .setTitle("راجع الدفتر قبل الاستيراد")
            .setMessage(
                "عدد البطاقات: ${entries.size}\n" +
                    "بطاقات بدون رقم: $noPhone\n" +
                    "صور مضمّنة مقروءة: $photos (بعض الصيغ قد لا تظهر)\n\n" +
                    "هتتضاف كل البطاقات، حتى الأرقام المكررة، من غير حذف البيانات الحالية. " +
                    "لو استوردت الملف مرتين هتظهر نسختان."
            )
            .setPositiveButton("استيراد") { _, _ -> saveVCards(entries) }
            .setNegativeButton("إلغاء", null)
            .show()
    }

    private fun saveVCards(entries: List<VCard.Entry>) {
        val progress = MaterialAlertDialogBuilder(this)
            .setTitle("استيراد الدفتر")
            .setMessage("جاري إضافة البطاقات. من فضلك سيب التطبيق مفتوحًا.")
            .setCancelable(false)
            .show()
        Thread({
            try {
                val result = repo.importVCards(entries)
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        progress.dismiss()
                        refresh()
                        val missing = if (result.photosUnavailable > 0) {
                            "\nلم نتمكن من عرض ${result.photosUnavailable} صورة؛ الأصل ما زال في الملف."
                        } else ""
                        MaterialAlertDialogBuilder(this)
                            .setTitle("تم الاستيراد")
                            .setMessage(
                                "اتضاف ${result.added} بطاقة.\n" +
                                    "صور مضمّنة محفوظة للعرض: ${result.photosSaved}.$missing\n\n" +
                                    "الملف الأصلي لم يتغير. احتفظ به كنسخة احتياطية."
                            )
                            .setPositiveButton("تمام", null)
                            .show()
                    }
                }
            } catch (e: Exception) {
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        progress.dismiss()
                        showVCardError("فشل الاستيراد ولم تُضَف أي بطاقات. ${e.message.orEmpty()}")
                    }
                }
            }
        }, "vcard-save").start()
    }

    private fun showVCardError(message: String) {
        MaterialAlertDialogBuilder(this)
            .setTitle("تعذر استيراد VCF")
            .setMessage(message)
            .setPositiveButton("تمام", null)
            .show()
    }

    /** Refuse very large files before they can exhaust the device's memory. */
    private class CappedInputStream(input: InputStream, private val limit: Long) : FilterInputStream(input) {
        private var total = 0L

        private fun count(bytes: Int) {
            if (bytes > 0) total += bytes
            require(total <= limit) { "حجم الملف أكبر من 16 ميجابايت؛ اختر نسخة أصغر من الدفتر" }
        }

        override fun read(): Int {
            val value = super.read()
            if (value != -1) count(1)
            return value
        }

        override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
            val n = super.read(buffer, offset, length)
            count(n)
            return n
        }
    }

    private fun importFrom(uri: Uri) {
        val progress = MaterialAlertDialogBuilder(this)
            .setTitle("استيراد CSV")
            .setMessage("جاري قراءة البيانات وإضافتها…")
            .setCancelable(false)
            .show()
        Thread({
            try {
                val text = contentResolver.openInputStream(uri)?.use { stream ->
                    InputStreamReader(CappedInputStream(stream, 16L * 1024 * 1024), Charsets.UTF_8).use { it.readText() }
                } ?: throw IllegalStateException("تعذر فتح الملف")
                val contacts = Csv.parse(text).map { cols ->
                    Contact(
                        name = cols[0].trim().ifBlank { "بدون اسم" },
                        phone = cols[1].trim(),
                        phone2 = cols[2].trim(),
                        type = cols[3].trim(),
                        interest = cols[4].trim(),
                        budget = cols[5].trim(),
                        status = cols[6].trim(),
                        nextFollowUp = cols[7].trim(),
                        notes = cols[8],
                        organization = cols.getOrElse(9) { "" }.trim(),
                        extraPhones = cols.getOrElse(10) { "" }.lines().map { it.trim() }.filter { it.isNotEmpty() },
                        updatedAt = System.currentTimeMillis()
                    )
                }
                val added = repo.importContacts(contacts)
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        progress.dismiss()
                        refresh()
                        MaterialAlertDialogBuilder(this)
                            .setTitle("تم استيراد CSV")
                            .setMessage("اتضاف $added عميل، بما فيهم المكررون واللي بدون رقم.")
                            .setPositiveButton("تمام", null)
                            .show()
                    }
                }
            } catch (e: Exception) {
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        progress.dismiss()
                        MaterialAlertDialogBuilder(this)
                            .setTitle("تعذر استيراد CSV")
                            .setMessage("لم تُضَف بيانات. ${e.message.orEmpty()}")
                            .setPositiveButton("تمام", null)
                            .show()
                    }
                }
            }
        }, "csv-import").start()
    }
}
