package com.example.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import java.net.URLEncoder

object ContactInfo {
    const val TAREK_PHONE = "+201147758857"
    const val TAREK_WHATSAPP_NUMBER = "201147758857"
    const val EMAIL = "samsar.talabak@mailo.com"
    const val OFFICE_ADDRESS = "16 شارع محمد حسن الجمل - المنطقة السادسة - مدينة نصر"
    const val OFFICE_HOURS = "من 12 الضهر لحد 9 بالليل، ما عدا الجمعة"
    const val OFFICE_MAP_URL = "https://maps.app.goo.gl/jQBJvzfxA4vzo6Qe7"
    const val LOCAL_GUIDE_URL = "https://maps.app.goo.gl/8QWS1BCPBViggDfa7"
    const val FACEBOOK_URL = "https://www.facebook.com/Tarekonly"
    const val LINKEDIN_URL = "https://www.linkedin.com/company/smsar-talabk-madinat-nasr/"
    const val PINTEREST_URL = "https://www.pinterest.com/smsar_talbk"
    const val SITE_URL = "https://nasr-realestate.github.io"
    const val PRIVACY_URL = "https://nasr-realestate.github.io/privacy-policy.html"
    const val NOTIFICATIONS_URL = "https://nasr-realestate.github.io/notifications.html"
    const val ONESIGNAL_APP_ID = "4aa3aed6-b64b-4687-ac67-30232f113da6"
}

object ExternalIntents {
    fun openWhatsApp(context: Context, message: String) {
        val encoded = URLEncoder.encode(message, "UTF-8")
        val uri = Uri.parse("https://wa.me/${ContactInfo.TAREK_WHATSAPP_NUMBER}?text=$encoded")
        launchView(context, uri, "تعذّر فتح واتساب")
    }

    fun dialPhone(context: Context, phone: String = ContactInfo.TAREK_PHONE) {
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone"))
        try {
            context.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(context, "تعذّر فتح تطبيق الهاتف", Toast.LENGTH_SHORT).show()
        }
    }

    fun openUrl(context: Context, url: String) {
        launchView(context, Uri.parse(url), "تعذّر فتح الرابط")
    }

    fun sendEmail(context: Context, email: String = ContactInfo.EMAIL) {
        val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:$email"))
        try {
            context.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(context, "تعذّر فتح تطبيق البريد", Toast.LENGTH_SHORT).show()
        }
    }

    fun shareText(context: Context, title: String, text: String) {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, text)
        }
        try {
            context.startActivity(Intent.createChooser(intent, "مشاركة عبر"))
        } catch (_: Exception) {
            Toast.makeText(context, "تعذّرت المشاركة", Toast.LENGTH_SHORT).show()
        }
    }

    private fun launchView(context: Context, uri: Uri, errorMsg: String) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(context, errorMsg, Toast.LENGTH_SHORT).show()
        }
    }
}
