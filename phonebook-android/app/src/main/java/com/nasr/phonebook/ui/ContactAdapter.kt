package com.nasr.phonebook.ui

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.nasr.phonebook.R
import com.nasr.phonebook.data.Contact
import com.nasr.phonebook.databinding.ItemContactBinding
import com.nasr.phonebook.util.Phone

class ContactAdapter(
    private val onClick: (Contact) -> Unit,
    private val onLongClick: (Contact) -> Unit
) : ListAdapter<Contact, ContactAdapter.VH>(DIFF) {

    companion object {
        private val DIFF = object : DiffUtil.ItemCallback<Contact>() {
            override fun areItemsTheSame(old: Contact, new: Contact) = old.id == new.id
            override fun areContentsTheSame(old: Contact, new: Contact) = old == new
        }
    }

    inner class VH(val binding: ItemContactBinding) : RecyclerView.ViewHolder(binding.root)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val binding = ItemContactBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return VH(binding)
    }

    override fun onBindViewHolder(holder: VH, position: Int) {
        val item = getItem(position)
        val b = holder.binding

        b.contactName.text = item.name.ifBlank { "بدون اسم" }
        b.contactPhone.text = Phone.display(item.phone).ifBlank { "—" }

        val parts = ArrayList<String>()
        if (item.type.isNotBlank()) parts.add(item.type)
        if (item.interest.isNotBlank()) parts.add(item.interest)
        if (item.budget.isNotBlank()) parts.add(item.budget)
        if (item.nextFollowUp.isNotBlank()) parts.add("متابعة: " + item.nextFollowUp)
        b.contactMeta.text = if (parts.isEmpty()) "لا توجد تفاصيل" else parts.joinToString(" · ")
        b.contactNotes.text = item.notes
        b.contactNotes.visibility = if (item.notes.isBlank()) android.view.View.GONE else android.view.View.VISIBLE

        // تمييز اللي مستني متابعة
        val follow = item.nextFollowUp.isNotBlank()
        b.root.setStrokeColor(
            b.root.context.getColor(
                if (follow) R.color.accent else R.color.outline
            )
        )
        b.root.strokeWidth = if (follow) b.root.context.resources.getDimensionPixelSize(R.dimen.stroke_follow)
        else b.root.context.resources.getDimensionPixelSize(R.dimen.stroke_normal)

        b.root.setOnClickListener { onClick(item) }
        b.root.setOnLongClickListener { onLongClick(item); true }
    }
}
