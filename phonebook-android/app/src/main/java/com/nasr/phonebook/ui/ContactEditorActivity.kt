package com.nasr.phonebook.ui

import android.app.DatePickerDialog
import android.os.Bundle
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.nasr.phonebook.data.Contact
import com.nasr.phonebook.data.ContactRepository
import com.nasr.phonebook.databinding.ActivityContactEditorBinding
import com.nasr.phonebook.util.Phone
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class ContactEditorActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_ID = "extra_id"
    }

    private lateinit var binding: ActivityContactEditorBinding
    private lateinit var repo: ContactRepository

    private var editingId = 0L
    private var existing: Contact? = null
    private var followUpDate = ""

    private val types = listOf("", "مشتري", "بائع", "مستأجر", "ملاك", "مكتب", "أخرى")
    private val statuses = listOf("", "جديد", "متابعة", "تم", "مؤرشف")

    private val displayFormat = SimpleDateFormat("yyyy-MM-dd", Locale.US)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityContactEditorBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        binding.toolbar.setNavigationOnClickListener { finish() }

        repo = ContactRepository(this)
        editingId = intent.getLongExtra(EXTRA_ID, 0L)

        setupSpinner(binding.spinnerType, types)
        setupSpinner(binding.spinnerStatus, statuses)

        existing = if (editingId > 0L) repo.byId(editingId) else null
        existing?.let { fill(it) }

        binding.buttonFollowup.setOnClickListener { pickDate() }
        binding.buttonClearFollowup.setOnClickListener {
            followUpDate = ""
            renderFollowUp()
        }

        binding.buttonSave.setOnClickListener { save() }
    }

    private fun setupSpinner(
        spinner: android.widget.Spinner,
        values: List<String>
    ) {
        val labels = values.map { if (it.isBlank()) "—" else it }
        val adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, labels)
        spinner.adapter = adapter
        spinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) = Unit
            override fun onNothingSelected(parent: AdapterView<*>?) = Unit
        }
    }

    private fun fill(c: Contact) {
        binding.editName.setText(c.name)
        binding.editPhone.setText(c.phone)
        binding.editPhone2.setText(c.phone2)
        binding.editExtraPhones.setText(c.extraPhones.joinToString("\n"))
        binding.editOrganization.setText(c.organization)
        binding.editInterest.setText(c.interest)
        binding.editBudget.setText(c.budget)
        binding.editNotes.setText(c.notes)
        followUpDate = c.nextFollowUp
        renderFollowUp()

        val ti = types.indexOf(c.type).let { if (it < 0) 0 else it }
        binding.spinnerType.setSelection(ti)
        val si = statuses.indexOf(c.status).let { if (it < 0) 0 else it }
        binding.spinnerStatus.setSelection(si)
    }

    private fun renderFollowUp() {
        binding.buttonFollowup.text = if (followUpDate.isBlank()) {
            getString(com.nasr.phonebook.R.string.followup_empty)
        } else {
            "متابعة: $followUpDate"
        }
    }

    private fun pickDate() {
        val cal = Calendar.getInstance()
        if (followUpDate.isNotBlank()) {
            try {
                cal.time = displayFormat.parse(followUpDate) ?: Date()
            } catch (_: Exception) {
            }
        }
        DatePickerDialog(
            this,
            { _, year, month, day ->
                followUpDate = String.format(Locale.US, "%04d-%02d-%02d", year, month + 1, day)
                renderFollowUp()
            },
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH),
            cal.get(Calendar.DAY_OF_MONTH)
        ).show()
    }

    private fun buildContact(): Contact = Contact(
        id = editingId,
        name = binding.editName.text?.toString().orEmpty(),
        phone = binding.editPhone.text?.toString().orEmpty(),
        phone2 = binding.editPhone2.text?.toString().orEmpty(),
        type = types.getOrNull(binding.spinnerType.selectedItemPosition) ?: "",
        interest = binding.editInterest.text?.toString().orEmpty(),
        budget = binding.editBudget.text?.toString().orEmpty(),
        status = statuses.getOrNull(binding.spinnerStatus.selectedItemPosition) ?: "",
        nextFollowUp = followUpDate,
        notes = binding.editNotes.text?.toString().orEmpty(),
        updatedAt = System.currentTimeMillis(),
        organization = binding.editOrganization.text?.toString().orEmpty(),
        extraPhones = binding.editExtraPhones.text?.toString().orEmpty().lines()
            .map { it.trim() }.filter { it.isNotEmpty() }
    )

    private fun save() {
        val contact = buildContact()

        if (contact.name.isBlank()) {
            binding.editName.error = "الاسم مطلوب"
            return
        }
        if (contact.phone.isNotBlank() && Phone.toE164(contact.phone).length < 8) {
            binding.editPhone.error = "الرقم شكله غير صحيح"
            return
        }

        val duplicate = contact.phone.takeIf { it.isNotBlank() }?.let { repo.findByPhone(it) }
        if (duplicate != null && duplicate.id != contact.id) {
            MaterialAlertDialogBuilder(this)
                .setTitle("الرقم ده موجود قبل كده")
                .setMessage("الرقم مسجل باسم «${duplicate.name.ifBlank { "بدون اسم" }}».\nتحب تكمل وتسجل نسخة تانية؟")
                .setPositiveButton("احفظ برضه") { _, _ -> persist(contact) }
                .setNeutralButton("افتح القديم") { _, _ ->
                    finish()
                    startActivity(
                        android.content.Intent(this, ContactEditorActivity::class.java)
                            .putExtra(EXTRA_ID, duplicate.id)
                    )
                }
                .setNegativeButton("إلغاء", null)
                .show()
            return
        }

        persist(contact)
    }

    private fun persist(contact: Contact) {
        repo.save(contact)
        Toast.makeText(this, if (contact.id == 0L) "اتضاف العميل" else "اتحفظ التعديل", Toast.LENGTH_SHORT).show()
        finish()
    }
}
