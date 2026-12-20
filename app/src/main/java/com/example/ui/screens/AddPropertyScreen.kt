package com.example.ui.screens

import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.AddPhotoAlternate
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Diamond
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.ArabicSearchUtils
import com.example.data.ContactInfo
import com.example.data.ExternalIntents
import com.example.ui.components.WhatsAppButton
import com.example.ui.theme.BrandGold
import com.example.ui.theme.BrandGoldBright
import com.example.ui.theme.BrandGreen
import com.example.ui.theme.OnBrandGold
import com.example.ui.theme.WarningAmber
import com.example.ui.theme.WarningContainerDark

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AddPropertyScreen(
    onNavigateToValuation: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current

    var step by remember { mutableIntStateOf(1) }
    var transaction by remember { mutableStateOf("sale") } // sale | rent
    var propertyType by remember { mutableStateOf("شقة") }
    var location by remember { mutableStateOf("") }
    var area by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    var rooms by remember { mutableStateOf("3") }
    var baths by remember { mutableStateOf("2") }
    var floor by remember { mutableStateOf("ثالث") }
    var finishing by remember { mutableStateOf("ألترا سوبر لوكس") }
    var furnishedStatus by remember { mutableStateOf("مفروش") }
    var furnitureQuality by remember { mutableStateOf("فاخر") }
    var contractDuration by remember { mutableStateOf("سنة") }
    var businessActivity by remember { mutableStateOf("") }
    var shopFrontage by remember { mutableStateOf("ناصية") }
    var officesCount by remember { mutableStateOf("2") }
    var warehouseUsage by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }
    var ownerName by remember { mutableStateOf("") }
    var ownerPhone by remember { mutableStateOf("") }
    var privacyAccepted by remember { mutableStateOf(false) }
    var selectedPhotos by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var consentError by remember { mutableStateOf(false) }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickMultipleVisualMedia(maxItems = 5)
    ) { uris ->
        if (uris.isNotEmpty()) {
            selectedPhotos = uris.take(5)
        }
    }

    val isResidential = propertyType in listOf("شقة", "فيلا", "دوبلكس", "روف")
    val isCommercial = propertyType in listOf("محل تجاري", "مكتب إداري", "مخزن")
    val priceNumeric = ArabicSearchUtils.parseLongOrNull(price) ?: 0L
    val showMinPriceWarning = priceNumeric > 0L && (
        (transaction == "sale" && priceNumeric < 4_000_000L) ||
            (transaction == "rent" && priceNumeric < 15_000L)
        )

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentAlignment = Alignment.TopCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 720.dp)
                .statusBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = stringResource(R.string.add_title),
                    style = MaterialTheme.typography.headlineSmall
                )
                Text(
                    text = stringResource(R.string.add_subtitle),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            // Valuation quick banner
            Surface(
                onClick = onNavigateToValuation,
                color = MaterialTheme.colorScheme.primaryContainer,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.55f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(Icons.Filled.Diamond, contentDescription = null, tint = BrandGoldBright)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "قيّم عقارك أولًا",
                            style = MaterialTheme.typography.titleSmall,
                            color = BrandGoldBright
                        )
                        Text(
                            text = "اعرف السعر العادل لعقارك في دقيقة قبل العرض",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Icon(
                        Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = null,
                        tint = BrandGoldBright
                    )
                }
            }

            // Step indicator
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                listOf(1 to "النوع والموقع", 2 to "التفاصيل", 3 to "التواصل").forEach { (num, label) ->
                    val active = step == num
                    val done = step > num
                    Surface(
                        color = when {
                            active -> BrandGold
                            done -> BrandGreen.copy(alpha = 0.2f)
                            else -> MaterialTheme.colorScheme.surfaceContainer
                        },
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(
                            1.dp,
                            when {
                                active -> BrandGold
                                done -> BrandGreen
                                else -> MaterialTheme.colorScheme.outlineVariant
                            }
                        ),
                        modifier = Modifier.weight(1f)
                    ) {
                        Row(
                            modifier = Modifier.padding(vertical = 10.dp, horizontal = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            if (done) {
                                Icon(
                                    Icons.Filled.Check,
                                    contentDescription = null,
                                    tint = BrandGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                            } else {
                                Text(
                                    text = "$num",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (active) OnBrandGold else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Spacer(modifier = Modifier.width(5.dp))
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelSmall,
                                color = when {
                                    active -> OnBrandGold
                                    done -> BrandGreen
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                },
                                maxLines = 1
                            )
                        }
                    }
                }
            }

            // Wizard card
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainer,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    when (step) {
                        1 -> {
                            Text("1. نوع المعاملة والعقار", style = MaterialTheme.typography.titleMedium, color = BrandGoldBright)
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                listOf("sale" to "للبيع", "rent" to "للإيجار").forEach { (key, label) ->
                                    FilterChip(
                                        selected = transaction == key,
                                        onClick = { transaction = key },
                                        label = { Text(label) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = BrandGold,
                                            selectedLabelColor = OnBrandGold
                                        ),
                                        modifier = Modifier.testTag("add_deal_$key")
                                    )
                                }
                            }

                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                listOf("شقة", "فيلا", "دوبلكس", "روف", "محل تجاري", "مكتب إداري", "مخزن").forEach { type ->
                                    FilterChip(
                                        selected = propertyType == type,
                                        onClick = { propertyType = type },
                                        label = { Text(type) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                            selectedLabelColor = BrandGoldBright
                                        )
                                    )
                                }
                            }

                            Surface(
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Text(
                                    text = "الحد الأدنى المعتاد للبيع: 4 مليون ج.م | للإيجار: 15,000 ج.م شهريًا",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = BrandGoldBright,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }

                            OutlinedTextField(
                                value = location,
                                onValueChange = { location = it },
                                label = { Text("المنطقة والشارع") },
                                placeholder = { Text("مثال: مدينة نصر – شارع مكرم عبيد") },
                                singleLine = true,
                                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = BrandGold),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("add_location_input")
                            )

                            Button(
                                onClick = {
                                    if (location.isBlank()) {
                                        Toast.makeText(context, "من فضلك أدخل المنطقة والشارع", Toast.LENGTH_SHORT).show()
                                    } else {
                                        step = 2
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = BrandGold, contentColor = OnBrandGold),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("add_next_step_1")
                            ) {
                                Text("التالي", fontWeight = FontWeight.Bold)
                                Spacer(modifier = Modifier.width(6.dp))
                                Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(18.dp))
                            }
                        }

                        2 -> {
                            Text("2. تفاصيل العقار", style = MaterialTheme.typography.titleMedium, color = BrandGoldBright)
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedTextField(
                                    value = area,
                                    onValueChange = { area = it.filter { ch -> ch.isDigit() || ch == '.' } },
                                    label = { Text("المساحة (م²)") },
                                    placeholder = { Text("180") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f).testTag("add_area_input")
                                )
                                OutlinedTextField(
                                    value = price,
                                    onValueChange = { price = it.filter { ch -> ch.isDigit() } },
                                    label = { Text(if (transaction == "rent") "الإيجار الشهري" else "السعر المطلوب") },
                                    placeholder = { Text(if (transaction == "rent") "25000" else "4000000") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f).testTag("add_price_input")
                                )
                            }

                            AnimatedVisibility(visible = showMinPriceWarning) {
                                Surface(
                                    color = WarningContainerDark,
                                    shape = RoundedCornerShape(12.dp),
                                    border = BorderStroke(1.dp, WarningAmber.copy(alpha = 0.5f))
                                ) {
                                    Row(
                                        modifier = Modifier.padding(10.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(Icons.Filled.Warning, contentDescription = null, tint = WarningAmber, modifier = Modifier.size(18.dp))
                                        Text(
                                            text = "السعر المدخل أقل من الحد الأدنى المعتاد لدينا. يمكنك الإرسال وسنوافيك بالرأي.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = WarningAmber
                                        )
                                    }
                                }
                            }

                            if (isResidential) {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("عدد الغرف", style = MaterialTheme.typography.labelMedium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        listOf("1", "2", "3", "4", "5+").forEach { r ->
                                            FilterChip(selected = rooms == r, onClick = { rooms = r }, label = { Text(r) })
                                        }
                                    }
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("عدد الحمامات", style = MaterialTheme.typography.labelMedium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        listOf("1", "2", "3", "4+").forEach { b ->
                                            FilterChip(selected = baths == b, onClick = { baths = b }, label = { Text(b) })
                                        }
                                    }
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("الدور", style = MaterialTheme.typography.labelMedium)
                                    Row(
                                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        listOf("أرضي", "أول", "ثاني", "ثالث", "رابع", "خامس+").forEach { f ->
                                            FilterChip(selected = floor == f, onClick = { floor = f }, label = { Text(f) })
                                        }
                                    }
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("حالة التشطيب", style = MaterialTheme.typography.labelMedium)
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        listOf("ألترا سوبر لوكس", "سوبر لوكس", "نصف تشطيب", "طوب أحمر").forEach { fn ->
                                            FilterChip(selected = finishing == fn, onClick = { finishing = fn }, label = { Text(fn) })
                                        }
                                    }
                                }
                            }

                            if (transaction == "rent") {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("حالة التسليم", style = MaterialTheme.typography.labelMedium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        listOf("مفروش", "فاضي (قانون جديد)").forEach { s ->
                                            FilterChip(selected = furnishedStatus == s, onClick = { furnishedStatus = s }, label = { Text(s) })
                                        }
                                    }
                                }
                                if (furnishedStatus == "مفروش") {
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("مستوى الأثاث", style = MaterialTheme.typography.labelMedium)
                                        Row(
                                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            listOf("فاخر", "جيد جداً", "جيد", "اقتصادي").forEach { q ->
                                                FilterChip(selected = furnitureQuality == q, onClick = { furnitureQuality = q }, label = { Text(q) })
                                            }
                                        }
                                    }
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("مدة العقد المطلوبة", style = MaterialTheme.typography.labelMedium)
                                    Row(
                                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        listOf("سنة", "سنتين", "3 سنين", "4 سنين", "5 سنين").forEach { d ->
                                            FilterChip(selected = contractDuration == d, onClick = { contractDuration = d }, label = { Text(d) })
                                        }
                                    }
                                }
                            }

                            if (isCommercial) {
                                OutlinedTextField(
                                    value = businessActivity,
                                    onValueChange = { businessActivity = it },
                                    label = { Text("النشاط الحالي (إن وجد)") },
                                    placeholder = { Text("مثال: مطعم، صيدلية، شركة محاماة") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                            if (propertyType == "محل تجاري") {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    listOf("ناصية", "واجهة واحدة").forEach { fr ->
                                        FilterChip(selected = shopFrontage == fr, onClick = { shopFrontage = fr }, label = { Text(fr) })
                                    }
                                }
                            }
                            if (propertyType == "مكتب إداري") {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("عدد المكاتب", style = MaterialTheme.typography.labelMedium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        listOf("1", "2", "3", "4", "5+").forEach { c ->
                                            FilterChip(selected = officesCount == c, onClick = { officesCount = c }, label = { Text(c) })
                                        }
                                    }
                                }
                            }
                            if (propertyType == "مخزن") {
                                OutlinedTextField(
                                    value = warehouseUsage,
                                    onValueChange = { warehouseUsage = it },
                                    label = { Text("مناسب لتخزين إيه؟") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }

                            OutlinedTextField(
                                value = notes,
                                onValueChange = { notes = it },
                                label = { Text("ملاحظات إضافية (اختياري)") },
                                placeholder = { Text("أسانسير، واجهة بحرية، موقف قانوني...") },
                                modifier = Modifier.fillMaxWidth()
                            )

                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedButton(
                                    onClick = { step = 1 },
                                    modifier = Modifier.weight(1f).height(48.dp)
                                ) {
                                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("سابق")
                                }
                                Button(
                                    onClick = {
                                        if (area.isBlank() || price.isBlank()) {
                                            Toast.makeText(context, "من فضلك أدخل المساحة والسعر", Toast.LENGTH_SHORT).show()
                                        } else {
                                            step = 3
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = BrandGold, contentColor = OnBrandGold),
                                    modifier = Modifier.weight(1f).height(48.dp).testTag("add_next_step_2")
                                ) {
                                    Text("التالي", fontWeight = FontWeight.Bold)
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(18.dp))
                                }
                            }
                        }

                        3 -> {
                            Text("3. بيانات التواصل والصور", style = MaterialTheme.typography.titleMedium, color = BrandGoldBright)
                            Text(
                                text = "بياناتك محمية بالكامل وتصل مباشرة إلى أ. طارق طنطاوي.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            OutlinedTextField(
                                value = ownerName,
                                onValueChange = { ownerName = it },
                                label = { Text("اسم المالك") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth().testTag("add_owner_name")
                            )

                            OutlinedTextField(
                                value = ownerPhone,
                                onValueChange = { raw ->
                                    ownerPhone = raw.filter { it.isDigit() }.take(11)
                                },
                                label = { Text("رقم الواتساب (11 رقم يبدأ بـ 01)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                modifier = Modifier.fillMaxWidth().testTag("add_owner_phone")
                            )

                            Surface(
                                onClick = {
                                    photoPicker.launch(
                                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                    )
                                },
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.4f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Icon(Icons.Filled.AddPhotoAlternate, contentDescription = null, tint = BrandGoldBright)
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("صور العقار (اختياري — حتى 5 صور)", style = MaterialTheme.typography.titleSmall)
                                        Text(
                                            text = if (selectedPhotos.isEmpty()) "اضغط لاختيار الصور من جهازك" else "تم اختيار ${selectedPhotos.size} صورة (تُرفق يدويًا في واتساب)",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }

                            if (selectedPhotos.isNotEmpty()) {
                                Row(
                                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    selectedPhotos.forEach { uri ->
                                        Box(modifier = Modifier.size(72.dp)) {
                                            AsyncImage(
                                                model = uri,
                                                contentDescription = null,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(10.dp))
                                            )
                                            IconButton(
                                                onClick = { selectedPhotos = selectedPhotos - uri },
                                                modifier = Modifier.align(Alignment.TopEnd)
                                            ) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(20.dp)
                                                        .background(MaterialTheme.colorScheme.background.copy(alpha = 0.8f), CircleShape),
                                                    contentAlignment = Alignment.Center
                                                ) {
                                                    Icon(Icons.Filled.Close, contentDescription = "حذف الصورة", modifier = Modifier.size(13.dp))
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.clickable {
                                    privacyAccepted = !privacyAccepted
                                    consentError = false
                                }
                            ) {
                                Checkbox(
                                    checked = privacyAccepted,
                                    onCheckedChange = {
                                        privacyAccepted = it
                                        consentError = false
                                    },
                                    colors = CheckboxDefaults.colors(checkedColor = BrandGold),
                                    modifier = Modifier.testTag("add_privacy_checkbox")
                                )
                                Text(
                                    text = "أوافق على إرسال بياناتي إلى سمسار طلبك لأغراض التقييم والتواصل العقاري وفق سياسة الخصوصية.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }

                            TextButton(onClick = { ExternalIntents.openUrl(context, ContactInfo.PRIVACY_URL) }) {
                                Text("قراءة سياسة الخصوصية", color = BrandGoldBright)
                            }

                            if (consentError) {
                                Text(
                                    text = "يجب الموافقة على سياسة الخصوصية قبل الإرسال.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error
                                )
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedButton(
                                    onClick = { step = 2 },
                                    modifier = Modifier.height(50.dp)
                                ) {
                                    Text("سابق")
                                }
                                WhatsAppButton(
                                    text = "إرسال للواتساب مباشرة",
                                    leadingIcon = Icons.Filled.Chat,
                                    onClick = {
                                        if (ownerName.isBlank() || ownerPhone.length != 11 || !ownerPhone.startsWith("01")) {
                                            Toast.makeText(context, "تأكّد من الاسم ورقم الواتساب (11 رقم يبدأ بـ 01)", Toast.LENGTH_SHORT).show()
                                            return@WhatsAppButton
                                        }
                                        if (!privacyAccepted) {
                                            consentError = true
                                            return@WhatsAppButton
                                        }
                                        val msg = buildListingWhatsAppMessage(
                                            transaction = transaction,
                                            propertyType = propertyType,
                                            location = location,
                                            area = area,
                                            price = price,
                                            isResidential = isResidential,
                                            rooms = rooms,
                                            baths = baths,
                                            floor = floor,
                                            finishing = finishing,
                                            furnishedStatus = furnishedStatus,
                                            furnitureQuality = furnitureQuality,
                                            contractDuration = contractDuration,
                                            businessActivity = businessActivity,
                                            shopFrontage = shopFrontage,
                                            officesCount = officesCount,
                                            warehouseUsage = warehouseUsage,
                                            notes = notes,
                                            ownerName = ownerName,
                                            ownerPhone = ownerPhone,
                                            photosCount = selectedPhotos.size
                                        )
                                        ExternalIntents.openWhatsApp(context, msg)
                                    },
                                    modifier = Modifier.weight(1f).testTag("add_submit_whatsapp")
                                )
                            }
                        }
                    }
                }
            }

            // Security badge
            Surface(
                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.6f),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Filled.Security, contentDescription = null, tint = BrandGreen, modifier = Modifier.size(18.dp))
                    Text(
                        text = "بياناتك آمنة ولا تظهر للعلن. نتواصل معك خلال 24 ساعة.",
                        style = MaterialTheme.typography.bodySmall,
                        color = BrandGreen
                    )
                }
            }

            // FAQ Accordion from add-your-property.html
            OwnerFaqSection()

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun OwnerFaqSection() {
    val faqs = listOf(
        "عندي شقة أو محل أو مقر إداري في مدينة نصر وعايز أعرف سعر السوق قبل العرض؛ كيف يتم التسعير؟" to
            "يمكنك البدء بتقدير استرشادي فوري عبر أداة التقييم داخل التطبيق من أسعار الطلب المسجلة، وعند إرسال بيانات العقار يراجع المكتب موقع الشارع وصافي المساحة والدور والأسانسير والواجهة وموقف التسجيل لتحديد سعر واقعي.",
        "كيف أعرض شقتي للبيع أو للإيجار وما عمولة المكتب؟" to
            "املأ بيانات الوحدة في النموذج أعلاه ليصل العرض مباشرة إلى أ. طارق طنطاوي للمراجعة وترتيب المعاينات مع عملاء مفلترين مسبقًا. عمولة البيع 1.5% من قيمة البيع تُدفع بعد إتمام الصفقة فقط دون أي رسوم مبدئية، وعمولة الإيجار تُتفق حسب المدة ونوع الوحدة.",
        "هل يسوّق المكتب المقرات الإدارية والمحلات التجارية والعيادات المجهزة؟" to
            "نعم، نسوّق الشقق والفيلات والدوبلكس والروف، إضافة إلى المقرات الإدارية المرخصة والمكاتب الهندسية والعيادات والمحلات التجارية والمخازن داخل أحياء وشوارع مدينة نصر.",
        "ماذا لو كانت الشقة بعقد ابتدائي أو توكيل أو عليها استفسار تصالح؟" to
            "نوضّح الموقف القانوني الصريح للوحدة منذ البداية (شهر عقاري أو تسلسل ملكية وتوكيلات، حصة في الأرض، موقف التصالح، والعدادات الرسمية) لتسويقها بشفافية للمشتري المناسب."
    )

    var expandedIndex by remember { mutableIntStateOf(-1) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = "أسئلة شائعة من مُلّاك العقارات",
            style = MaterialTheme.typography.titleMedium,
            color = BrandGoldBright
        )
        faqs.forEachIndexed { idx, (q, a) ->
            val open = expandedIndex == idx
            Surface(
                onClick = { expandedIndex = if (open) -1 else idx },
                color = MaterialTheme.colorScheme.surfaceContainer,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = q,
                            style = MaterialTheme.typography.titleSmall,
                            modifier = Modifier.weight(1f)
                        )
                        Icon(
                            imageVector = if (open) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                            contentDescription = null,
                            tint = BrandGoldBright
                        )
                    }
                    AnimatedVisibility(visible = open) {
                        Text(
                            text = a,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 8.dp)
                        )
                    }
                }
            }
        }
    }
}

private fun buildListingWhatsAppMessage(
    transaction: String,
    propertyType: String,
    location: String,
    area: String,
    price: String,
    isResidential: Boolean,
    rooms: String,
    baths: String,
    floor: String,
    finishing: String,
    furnishedStatus: String,
    furnitureQuality: String,
    contractDuration: String,
    businessActivity: String,
    shopFrontage: String,
    officesCount: String,
    warehouseUsage: String,
    notes: String,
    ownerName: String,
    ownerPhone: String,
    photosCount: Int
): String = buildString {
    val dealLabel = if (transaction == "rent") "للإيجار" else "للبيع"
    val formattedPrice = ArabicSearchUtils.parseLongOrNull(price)?.let { ArabicSearchUtils.formatEgp(it) } ?: price
    append("السلام عليكم أ. طارق، أرغب في عرض عقار $dealLabel عبر تطبيق سمسار طلبك:\n")
    append("• النوع: $propertyType\n")
    append("• الموقع: $location\n")
    append("• المساحة: $area م²\n")
    append("• السعر المطلوب: $formattedPrice${if (transaction == "rent") " شهريًا" else ""}\n")
    if (isResidential) {
        append("• الغرف: $rooms | الحمامات: $baths | الدور: $floor\n")
        append("• التشطيب: $finishing\n")
    }
    if (transaction == "rent") {
        append("• التسليم: $furnishedStatus")
        if (furnishedStatus == "مفروش") append(" ($furnitureQuality)")
        append(" | مدة العقد: $contractDuration\n")
    }
    if (businessActivity.isNotBlank()) append("• النشاط: $businessActivity\n")
    if (propertyType == "محل تجاري") append("• الواجهة: $shopFrontage\n")
    if (propertyType == "مكتب إداري") append("• عدد المكاتب: $officesCount\n")
    if (propertyType == "مخزن" && warehouseUsage.isNotBlank()) append("• نوع التخزين: $warehouseUsage\n")
    if (notes.isNotBlank()) append("• ملاحظات: $notes\n")
    if (photosCount > 0) append("• الصور: اخترت $photosCount صورة (سأرسلها هنا)\n")
    append("• الاسم: $ownerName\n")
    append("• الواتساب: $ownerPhone")
}
