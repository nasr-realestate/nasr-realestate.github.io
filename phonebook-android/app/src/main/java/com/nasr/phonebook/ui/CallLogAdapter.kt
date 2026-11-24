package com.nasr.phonebook.ui

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.nasr.phonebook.databinding.ItemCallLogBinding
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class CallLogItem(
    val number: String,
    val name: String,
    val type: Int,
    val date: Long,
    val durationSeconds: Long
)

class CallLogAdapter(
    private val onTap: (String) -> Unit
) : ListAdapter<CallLogItem, CallLogAdapter.VH>(DIFF) {

    companion object {
        private val DIFF = object : DiffUtil.ItemCallback<CallLogItem>() {
            override fun areItemsTheSame(old: CallLogItem, new: CallLogItem) =
                old.date == new.date && old.number == new.number
            override fun areContentsTheSame(old: CallLogItem, new: CallLogItem) = old == new
        }

        private val dayFormat = SimpleDateFormat("yyyy-MM-dd  HH:mm", Locale.getDefault())
    }

    inner class VH(val binding: ItemCallLogBinding) : RecyclerView.ViewHolder(binding.root)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val binding = ItemCallLogBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return VH(binding)
    }

    override fun onBindViewHolder(holder: VH, position: Int) {
        val item = getItem(position)
        val b = holder.binding

        b.callName.text = item.name.ifBlank { com.nasr.phonebook.util.Phone.display(item.number) }
        b.callNumber.text = com.nasr.phonebook.util.Phone.display(item.number)

        val direction = when (item.type) {
            1 -> "واردة"
            2 -> "صادرة"
            3 -> "فاتحة"
            5 -> "مرفوضة"
            else -> "—"
        }
        val duration = if (item.durationSeconds > 0) {
            val m = item.durationSeconds / 60
            val s = item.durationSeconds % 60
            " · %02d:%02d".format(m, s)
        } else ""
        b.callMeta.text = "$direction · ${dayFormat.format(Date(item.date))}$duration"

        b.root.setOnClickListener { onTap(item.number) }
    }
}
