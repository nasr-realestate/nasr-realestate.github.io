package com.nasr.phonebook.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.CallLog
import android.provider.Settings
import android.view.View
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.LinearLayoutManager
import com.nasr.phonebook.R
import com.nasr.phonebook.databinding.ActivityCallLogBinding
import com.nasr.phonebook.util.Phone

/** سجل مكالمات الجهاز — للعميل اللي بيتصل بيه كتير ويراود الشغل. */
class CallLogActivity : AppCompatActivity() {

    private lateinit var binding: ActivityCallLogBinding
    private val adapter = CallLogAdapter { number ->
        startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${Phone.toE164(number)}")))
    }

    private val requestLog =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) load() else explainAndOfferSettings()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityCallLogBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        binding.toolbar.setNavigationOnClickListener { finish() }

        binding.recycler.layoutManager = LinearLayoutManager(this)
        binding.recycler.adapter = adapter

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CALL_LOG) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            load()
        } else {
            requestLog.launch(Manifest.permission.READ_CALL_LOG)
        }
    }

    private fun load() {
        binding.permissionBox.visibility = View.GONE
        binding.recycler.visibility = View.VISIBLE

        val items = ArrayList<CallLogItem>()
        try {
            contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                arrayOf(
                    CallLog.Calls.NUMBER,
                    CallLog.Calls.CACHED_NAME,
                    CallLog.Calls.TYPE,
                    CallLog.Calls.DATE,
                    CallLog.Calls.DURATION
                ),
                null,
                null,
                "${CallLog.Calls.DATE} DESC"
            )?.use { c ->
                while (c.moveToNext() && items.size < 300) {
                    items.add(
                        CallLogItem(
                            number = c.getString(0) ?: "",
                            name = c.getString(1) ?: "",
                            type = c.getInt(2),
                            date = c.getLong(3),
                            durationSeconds = c.getLong(4)
                        )
                    )
                }
            }
        } catch (e: Exception) {
            Toast.makeText(this, "تعذّر قراءة السجل: ${e.message}", Toast.LENGTH_LONG).show()
        }

        adapter.submitList(items)
        binding.emptyLog.visibility = if (items.isEmpty()) View.VISIBLE else View.GONE
    }

    private fun explainAndOfferSettings() {
        binding.permissionBox.visibility = View.VISIBLE
        binding.recycler.visibility = View.GONE
        binding.emptyLog.visibility = View.GONE
        binding.buttonOpenSettings.setOnClickListener {
            try {
                startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                        .setData(Uri.fromParts("package", packageName, null))
                )
            } catch (e: Exception) {
                Toast.makeText(this, "افتح إعدادات التطبيق يدويًا", Toast.LENGTH_SHORT).show()
            }
        }
    }
}
