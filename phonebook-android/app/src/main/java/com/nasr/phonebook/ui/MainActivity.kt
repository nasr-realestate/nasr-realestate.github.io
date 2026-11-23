package com.nasr.phonebook.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.CallLog
import android.telecom.TelecomManager
import android.view.Menu
import android.view.MenuItem
import android.widget.ArrayAdapter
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

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var repo: ContactRepository

    private var query = ""
    private var typeFilter: String? = null

    private val adapter = ContactAdapter(
        onClick = { showActions(it) },
        onLongClick = { openEditor(it.id) }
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
        val number = contact.phone.ifBlank { contact.phone2 }
        val items = ArrayList<String>()
        val actions = ArrayList<() -> Unit>()

        if (number.isNotBlank()) {
            items.add("اتصال مباشر")
            actions.add { call(number) }
            items.add("اختيار الشريحة")
            actions.add { callWithSimPicker(number) }
            items.add("واتساب")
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
            exportLauncher.launch("nasr-phonebook.csv")
            true
        }
        R.id.action_import -> {
            importLauncher.launch(arrayOf("text/csv", "text/comma-separated-values", "text/plain", "application/csv"))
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
                            listOf(c.name, c.phone, c.phone2, c.type, c.interest, c.budget, c.status, c.nextFollowUp, c.notes)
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

    private fun importFrom(uri: Uri) {
        try {
            val text = contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                ?: throw IllegalStateException("openInputStream رجع null")
            val rows = Csv.parse(text)
            var added = 0
            var skipped = 0
            rows.forEach { cols ->
                if (cols.size < 2) return@forEach
                val name = cols.getOrElse(0) { "" }.trim()
                val phone = cols.getOrElse(1) { "" }.trim()
                if (name.isBlank() || phone.isBlank()) {
                    skipped++
                    return@forEach
                }
                // لو الرقم موجود بالفعل → تجاهل بدل التكرار
                if (repo.findByPhone(phone) != null) {
                    skipped++
                    return@forEach
                }
                repo.save(
                    Contact(
                        id = 0,
                        name = name,
                        phone = phone,
                        phone2 = cols.getOrElse(2) { "" }.trim(),
                        type = cols.getOrElse(3) { "" }.trim(),
                        interest = cols.getOrElse(4) { "" }.trim(),
                        budget = cols.getOrElse(5) { "" }.trim(),
                        status = cols.getOrElse(6) { "" }.trim(),
                        nextFollowUp = cols.getOrElse(7) { "" }.trim(),
                        notes = cols.getOrElse(8) { "" }.trim(),
                        updatedAt = System.currentTimeMillis()
                    )
                )
                added++
            }
            refresh()
            MaterialAlertDialogBuilder(this)
                .setTitle("تم الاستيراد")
                .setMessage("اتضاف $added عميل.\nاتجاهل $skipped (ناقصين أو مكررين).")
                .setPositiveButton("تمام", null)
                .show()
        } catch (e: Exception) {
            Toast.makeText(this, "فشل الاستيراد: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }
}
