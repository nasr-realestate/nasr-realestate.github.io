package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Diamond
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.ArabicSearchUtils
import com.example.data.ConfidenceLevel
import com.example.data.ExternalIntents
import com.example.data.ValuationInput
import com.example.data.ValuationResult
import com.example.ui.components.WhatsAppButton
import com.example.ui.theme.BrandGold
import com.example.ui.theme.BrandGoldBright
import com.example.ui.theme.BrandGreen
import com.example.ui.theme.OnBrandGold
import com.example.ui.theme.WarningAmber
import com.example.ui.theme.WarningContainerDark

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ValuationScreen(
    availableZones: List<String>,
    input: ValuationInput,
    result: ValuationResult?,
    onUpdateInput: ((ValuationInput) -> ValuationInput) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    var areaText by remember { mutableStateOf(input.areaSqm?.toInt()?.toString().orEmpty()) }
    var zoneExpanded by remember { mutableStateOf(false) }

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
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Surface(
                    color = MaterialTheme.colorScheme.primaryContainer,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.5f))
                ) {
                    Icon(
                        imageVector = Icons.Filled.Diamond,
                        contentDescription = null,
                        tint = BrandGoldBright,
                        modifier = Modifier
                            .padding(12.dp)
                            .size(26.dp)
                    )
                }
                Column {
                    Text(
                        text = stringResource(R.string.valuation_title),
                        style = MaterialTheme.typography.headlineSmall
                    )
                    Text(
                        text = stringResource(R.string.valuation_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            // Inputs Card
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainer,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("نوع المعاملة", style = MaterialTheme.typography.titleSmall, color = BrandGoldBright)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("sale" to "للبيع", "rent" to "للإيجار").forEach { (key, label) ->
                                FilterChip(
                                    selected = input.transaction == key,
                                    onClick = { onUpdateInput { it.copy(transaction = key) } },
                                    label = { Text(label) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = BrandGold,
                                        selectedLabelColor = OnBrandGold
                                    ),
                                    modifier = Modifier.testTag("val_deal_$key")
                                )
                            }
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("نوع العقار", style = MaterialTheme.typography.titleSmall, color = BrandGoldBright)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf(
                                "apartment" to "شقة",
                                "villa" to "دوبلكس/فيلا",
                                "shop" to "محل",
                                "office" to "مكتب/إداري"
                            ).forEach { (key, label) ->
                                FilterChip(
                                    selected = input.propertyType == key,
                                    onClick = { onUpdateInput { it.copy(propertyType = key) } },
                                    label = { Text(label) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                        selectedLabelColor = BrandGoldBright
                                    ),
                                    border = FilterChipDefaults.filterChipBorder(
                                        enabled = true,
                                        selected = input.propertyType == key,
                                        selectedBorderColor = BrandGold
                                    ),
                                    modifier = Modifier.testTag("val_type_$key")
                                )
                            }
                        }
                    }

                    if (input.transaction == "rent") {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("حالة التأثيث", style = MaterialTheme.typography.titleSmall, color = BrandGoldBright)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf(
                                    "all" to "الكل",
                                    "furnished" to "مفروش",
                                    "unfurnished" to "غير مفروش"
                                ).forEach { (key, label) ->
                                    FilterChip(
                                        selected = input.rentCondition == key,
                                        onClick = { onUpdateInput { it.copy(rentCondition = key) } },
                                        label = { Text(label) }
                                    )
                                }
                            }
                        }
                    }

                    // Zone dropdown
                    ExposedDropdownMenuBox(
                        expanded = zoneExpanded,
                        onExpandedChange = { zoneExpanded = !zoneExpanded }
                    ) {
                        OutlinedTextField(
                            value = input.zone,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("المنطقة داخل مدينة نصر") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = zoneExpanded) },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = BrandGold,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                                .testTag("val_zone_dropdown")
                        )
                        ExposedDropdownMenu(
                            expanded = zoneExpanded,
                            onDismissRequest = { zoneExpanded = false }
                        ) {
                            availableZones.forEach { zone ->
                                DropdownMenuItem(
                                    text = { Text(zone) },
                                    onClick = {
                                        onUpdateInput { it.copy(zone = zone) }
                                        zoneExpanded = false
                                    }
                                )
                            }
                        }
                    }

                    if (input.transaction == "sale") {
                        OutlinedTextField(
                            value = areaText,
                            onValueChange = { raw ->
                                val filtered = raw.filter { it.isDigit() || it == '.' }
                                areaText = filtered
                                onUpdateInput { it.copy(areaSqm = ArabicSearchUtils.parseDoubleOrNull(filtered)) }
                            },
                            label = { Text("مساحة العقار بالمتر المربع (اختياري لحساب الإجمالي)") },
                            placeholder = { Text("مثال: 180") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = BrandGold,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("val_area_input")
                        )
                    }
                }
            }

            // Result Card
            if (result != null) {
                ValuationResultCard(result = result, input = input)
            } else {
                Surface(
                    color = MaterialTheme.colorScheme.surfaceContainer,
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            Icons.Filled.Info,
                            contentDescription = null,
                            tint = BrandGold,
                            modifier = Modifier.size(32.dp)
                        )
                        Text(
                            text = "لا توجد عينة كافية لهذا الاختيار حاليًا",
                            style = MaterialTheme.typography.titleMedium
                        )
                        Text(
                            text = "وفق قواعد التقييم لا نخترع أرقامًا — تواصل مع أ. طارق للحصول على تقييم واقعي مباشر.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            WhatsAppButton(
                text = "اطلب تقييم دقيق من أ. طارق عبر واتساب",
                leadingIcon = Icons.Filled.Chat,
                onClick = {
                    val dealAr = if (input.transaction == "rent") "إيجار" else "بيع"
                    val areaPart = input.areaSqm?.let { "، المساحة ${it.toInt()} م²" }.orEmpty()
                    val msg = "السلام عليكم أ. طارق، أرغب في تقييم دقيق لعقار ($dealAr) في ${input.zone}$areaPart."
                    ExternalIntents.openWhatsApp(context, msg)
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("val_whatsapp_button")
            )

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun ValuationResultCard(
    result: ValuationResult,
    input: ValuationInput
) {
    val unitSuffix = if (result.metricIsPerSqm) " / م²" else " شهريًا"
    val confidenceColor = when (result.confidence) {
        ConfidenceLevel.HIGH -> BrandGreen
        ConfidenceLevel.MEDIUM -> BrandGoldBright
        ConfidenceLevel.LOW -> WarningAmber
    }

    Surface(
        color = MaterialTheme.colorScheme.surfaceContainer,
        shape = RoundedCornerShape(22.dp),
        border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.55f)),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("val_result_card")
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = if (result.metricIsPerSqm) "الوسيط السعري للمتر" else "وسيط الإيجار الشهري",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = "${ArabicSearchUtils.formatEgp(result.median)}$unitSuffix",
                        style = MaterialTheme.typography.headlineMedium,
                        color = BrandGoldBright
                    )
                }

                Surface(
                    color = confidenceColor.copy(alpha = 0.16f),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, confidenceColor.copy(alpha = 0.5f))
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "ثقة ${result.confidence.labelAr}",
                            style = MaterialTheme.typography.labelSmall,
                            color = confidenceColor,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "${result.sampleCount} عرض",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            if (result.fallbackUsed && result.fallbackReason != null) {
                Surface(
                    color = WarningContainerDark,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, WarningAmber.copy(alpha = 0.45f))
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            Icons.Filled.Warning,
                            contentDescription = null,
                            tint = WarningAmber,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = result.fallbackReason,
                            style = MaterialTheme.typography.bodySmall,
                            color = WarningAmber
                        )
                    }
                }
            }

            // Total estimate when user enters area for sale
            if (result.estimatedTotalMedian != null && input.areaSqm != null) {
                Surface(
                    color = MaterialTheme.colorScheme.primaryContainer,
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "التقدير الإجمالي لمساحة ${input.areaSqm.toInt()} م²",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                        Text(
                            text = ArabicSearchUtils.formatEgp(result.estimatedTotalMedian),
                            style = MaterialTheme.typography.headlineSmall,
                            color = BrandGoldBright
                        )
                        if (result.estimatedTotalP25 != null && result.estimatedTotalP75 != null) {
                            Text(
                                text = "النطاق الأساسي (P25–P75): ${ArabicSearchUtils.formatCompactEgp(result.estimatedTotalP25)} إلى ${ArabicSearchUtils.formatCompactEgp(result.estimatedTotalP75)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }

            // P25 - P75 visual range gauge
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "النطاق الربعي الأساسي (P25 → P75)",
                    style = MaterialTheme.typography.titleSmall
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(5.dp))
                        .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                ) {
                    val span = (result.max - result.min).coerceAtLeast(1L).toFloat()
                    val startFrac = ((result.p25 - result.min) / span).coerceIn(0f, 0.9f)
                    val endFrac = ((result.p75 - result.min) / span).coerceIn(startFrac + 0.08f, 1f)
                    Row(modifier = Modifier.fillMaxSize()) {
                        if (startFrac > 0f) Spacer(modifier = Modifier.weight(startFrac))
                        Box(
                            modifier = Modifier
                                .weight((endFrac - startFrac).coerceAtLeast(0.05f))
                                .height(10.dp)
                                .clip(RoundedCornerShape(5.dp))
                                .background(
                                    Brush.horizontalGradient(listOf(BrandGold, BrandGoldBright))
                                )
                        )
                        if (endFrac < 1f) Spacer(modifier = Modifier.weight(1f - endFrac))
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "P25: ${ArabicSearchUtils.formatEgp(result.p25)}",
                        style = MaterialTheme.typography.labelMedium,
                        color = BrandGoldBright
                    )
                    Text(
                        text = "P75: ${ArabicSearchUtils.formatEgp(result.p75)}",
                        style = MaterialTheme.typography.labelMedium,
                        color = BrandGoldBright
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "أدنى عينة مرصودة: ${ArabicSearchUtils.formatEgp(result.min)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = "أعلى عينة: ${ArabicSearchUtils.formatEgp(result.max)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            Surface(
                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                shape = RoundedCornerShape(10.dp)
            ) {
                Text(
                    text = "ملاحظة: الأسعار المعروضة هي أسعار طلب فعلية من بيانات السوق داخل «${result.effectiveZone}»، وليست أسعار إتمام نهائية. الدور، الواجهة، التشطيب، وموقف التسجيل تؤثر على السعر النهائي.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(10.dp)
                )
            }
        }
    }
}
