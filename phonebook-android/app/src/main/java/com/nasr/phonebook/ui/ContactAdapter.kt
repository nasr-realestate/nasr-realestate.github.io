package com.nasr.phonebook.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import android.view.LayoutInflater
import android.view.View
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
    private val onLongClick: (Contact) -> Unit,
    private val photoForId: (Long) -> ByteArray?
) : ListAdapter<Contact, ContactAdapter.VH>(DIFF) {

    companion object {
        private val DIFF = object : DiffUtil.ItemCallback<Contact>() {
            override fun areItemsTheSame(old: Contact, new: Contact) = old.id == new.id
            override fun areContentsTheSame(old: Contact, new: Contact) = old == new
        }
    }

    // Small decoded previews only; raw cards and full photos are not loaded in the list.
    private val photos = object : LruCache<Long, Bitmap>(2 * 1024 * 1024) {
        override fun sizeOf(key: Long, value: Bitmap): Int = value.byteCount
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
        val numbers = (listOf(item.phone, item.phone2) + item.extraPhones).filter { it.isNotBlank() }
        b.contactPhone.text = numbers.joinToString(" · ") { Phone.display(it) }.ifBlank { "—" }

        val parts = ArrayList<String>()
        if (item.organization.isNotBlank()) parts.add(item.organization)
        if (item.type.isNotBlank()) parts.add(item.type)
        if (item.interest.isNotBlank()) parts.add(item.interest)
        if (item.budget.isNotBlank()) parts.add(item.budget)
        if (item.nextFollowUp.isNotBlank()) parts.add("متابعة: " + item.nextFollowUp)
        b.contactMeta.text = if (parts.isEmpty()) "لا توجد تفاصيل" else parts.joinToString(" · ")
        b.contactNotes.text = item.notes
        b.contactNotes.visibility = if (item.notes.isBlank()) View.GONE else View.VISIBLE

        val picture = photos.get(item.id) ?: photoForId(item.id)?.let { decodePreview(it) }?.also {
            photos.put(item.id, it)
        }
        b.contactPhoto.setImageBitmap(picture)
        b.contactPhoto.visibility = if (picture == null) View.GONE else View.VISIBLE

        val follow = item.nextFollowUp.isNotBlank()
        b.root.setStrokeColor(
            b.root.context.getColor(if (follow) R.color.accent else R.color.outline)
        )
        b.root.strokeWidth = if (follow) b.root.context.resources.getDimensionPixelSize(R.dimen.stroke_follow)
        else b.root.context.resources.getDimensionPixelSize(R.dimen.stroke_normal)

        b.root.setOnClickListener { onClick(item) }
        b.root.setOnLongClickListener { onLongClick(item); true }
    }

    private fun decodePreview(bytes: ByteArray): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        var sample = 1
        while (bounds.outWidth / sample > 256 || bounds.outHeight / sample > 256) sample *= 2
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply {
            inSampleSize = sample
        })
    }
}
