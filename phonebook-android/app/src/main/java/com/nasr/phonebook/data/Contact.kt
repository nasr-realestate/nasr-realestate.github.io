package com.nasr.phonebook.data

/**
 * سجل عميل واحد في الدفتر.
 * كل الحقول نصية عمدًا: الميزانية والمنطقة بيتكتبوا زي ما العميل بيقولهم،
 * من غير إجبار المستخدم على صيغة معينة.
 */
data class Contact(
    val id: Long = 0,
    val name: String,
    val phone: String,
    val phone2: String,
    val type: String,
    val interest: String,
    val budget: String,
    val status: String,
    val nextFollowUp: String,
    val notes: String,
    val updatedAt: Long,
    val organization: String = "",
    val extraPhones: List<String> = emptyList()
) {
    companion object {
        fun empty(): Contact = Contact(
            id = 0,
            name = "",
            phone = "",
            phone2 = "",
            type = "",
            interest = "",
            budget = "",
            status = "",
            nextFollowUp = "",
            notes = "",
            updatedAt = 0L
        )
    }
}
