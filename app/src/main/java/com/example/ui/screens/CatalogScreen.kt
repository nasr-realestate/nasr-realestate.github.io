package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.BusinessCenter
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Diamond
import androidx.compose.material.icons.filled.FilterList
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocalHospital
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SearchOff
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.AddCircleOutline
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.ArabicSearchUtils
import com.example.data.ContactInfo
import com.example.data.ExternalIntents
import com.example.data.SortOption
import androidx.compose.material.icons.filled.NotificationsActive
import com.example.ui.CatalogUiState
import com.example.ui.components.PropertyCard
import com.example.ui.components.WhatsAppButton
import com.example.ui.theme.BrandGold
import com.example.ui.theme.BrandGoldBright
import com.example.ui.theme.BrandGreen
import com.example.ui.theme.Obsidian
import com.example.ui.theme.OnBrandGold

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CatalogScreen(
    state: CatalogUiState.Success,
    onSearchChange: (String) -> Unit,
    onDealSelected: (String) -> Unit,
    onTypeSelected: (String) -> Unit,
    onSegmentSelected: (String) -> Unit,
    onApplyAdvancedFilters: (Long?, Long?, Double?, Double?, Int?, SortOption, Boolean) -> Unit,
    onResetFilters: () -> Unit,
    onPropertyClick: (String) -> Unit,
    onNavigateToValuation: () -> Unit,
    onNavigateToAdd: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    var showFilterSheet by remember { mutableStateOf(false) }
    var showPushBanner by remember { mutableStateOf(true) }

    val filter = state.filter
    val properties = state.filteredProperties

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentAlignment = Alignment.TopCenter
    ) {
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 720.dp)
                .testTag("catalog_list"),
            contentPadding = PaddingValues(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            item(key = "hero") {
                CatalogHeroBanner(
                    totalCount = properties.size,
                    inCityTotal = state.allProperties.count { it.inNasrCity },
                    includeOutOfArea = filter.includeOutOfArea,
                    onNavigateToValuation = onNavigateToValuation,
                    onNavigateToAdd = onNavigateToAdd
                )
            }

            if (showPushBanner) {
                item(key = "onesignal_banner") {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(1.dp, BrandGreen.copy(alpha = 0.35f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp)
                            .testTag("onesignal_banner")
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.NotificationsActive,
                                    contentDescription = null,
                                    tint = BrandGold,
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = "فعّل التنبيهات (OneSignal)",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = Color.White
                                )
                            }
                            Text(
                                text = "وصلك تنبيه فور نشر أي عرض أو طلب جديد في مدينة نصر.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Button(
                                    onClick = { ExternalIntents.openUrl(context, ContactInfo.NOTIFICATIONS_URL) },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = BrandGreen,
                                        contentColor = Obsidian
                                    ),
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                    modifier = Modifier.testTag("onesignal_enable_button")
                                ) {
                                    Text("فعّل التنبيهات", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                                }
                                OutlinedButton(
                                    onClick = { showPushBanner = false },
                                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.35f)),
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp)
                                ) {
                                    Text("لاحقًا", style = MaterialTheme.typography.labelMedium, color = Color.White)
                                }
                            }
                        }
                    }
                }
            }

            item(key = "search_and_chips") {
                Column(
                    modifier = Modifier.padding(horizontal = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = filter.query,
                            onValueChange = onSearchChange,
                            placeholder = {
                                Text(
                                    text = stringResource(R.string.search_placeholder),
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1
                                )
                            },
                            leadingIcon = {
                                Icon(
                                    imageVector = Icons.Filled.Search,
                                    contentDescription = stringResource(R.string.cd_search),
                                    tint = BrandGold
                                )
                            },
                            trailingIcon = {
                                if (filter.query.isNotEmpty()) {
                                    IconButton(onClick = { onSearchChange("") }) {
                                        Icon(
                                            imageVector = Icons.Filled.Close,
                                            contentDescription = stringResource(R.string.cd_clear_search)
                                        )
                                    }
                                }
                            },
                            singleLine = true,
                            shape = RoundedCornerShape(16.dp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = MaterialTheme.colorScheme.surfaceContainer,
                                unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainer,
                                focusedBorderColor = BrandGold,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline
                            ),
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                            keyboardActions = KeyboardActions(onSearch = { focusManager.clearFocus() }),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("catalog_search_input")
                        )

                        Surface(
                            onClick = { showFilterSheet = true },
                            modifier = Modifier
                                .size(54.dp)
                                .testTag("catalog_filter_button"),
                            shape = RoundedCornerShape(16.dp),
                            color = if (filter.minPrice != null || filter.maxPrice != null || filter.minArea != null || filter.maxArea != null || filter.minRooms != null || filter.sort != SortOption.NEWEST || filter.includeOutOfArea) {
                                MaterialTheme.colorScheme.primaryContainer
                            } else {
                                MaterialTheme.colorScheme.surfaceContainer
                            },
                            border = BorderStroke(
                                1.dp,
                                if (filter.hasActiveFilters) BrandGold.copy(alpha = 0.65f) else MaterialTheme.colorScheme.outline
                            )
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Filled.FilterList,
                                    contentDescription = stringResource(R.string.cd_filter),
                                    tint = BrandGoldBright
                                )
                            }
                        }
                    }

                    AnimatedVisibility(visible = state.parsedQuery.summaryChips.isNotEmpty()) {
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "فهمنا:",
                                style = MaterialTheme.typography.labelSmall,
                                color = BrandGoldBright
                            )
                            state.parsedQuery.summaryChips.forEach { chip ->
                                Surface(
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(
                                        text = chip,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = BrandGoldBright,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                            }
                        }
                    }

                    // Deal chips
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        val deals = listOf("" to "بيع وإيجار", "sale" to "للبيع", "rent" to "للإيجار")
                        deals.forEach { (key, label) ->
                            FilterChip(
                                selected = filter.deal == key,
                                onClick = { onDealSelected(key) },
                                label = { Text(label, style = MaterialTheme.typography.labelMedium) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = BrandGold,
                                    selectedLabelColor = OnBrandGold,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainer,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                ),
                                border = FilterChipDefaults.filterChipBorder(
                                    enabled = true,
                                    selected = filter.deal == key,
                                    borderColor = MaterialTheme.colorScheme.outline
                                ),
                                modifier = Modifier.testTag("deal_chip_${key.ifEmpty { "all" }}")
                            )
                        }
                    }

                    // Property type chips
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        val types = listOf(
                            Triple("", "كل الأنواع", null),
                            Triple("apartment", "شقق", Icons.Filled.Home),
                            Triple("villa", "دوبلكس/فيلا", Icons.Filled.Apartment),
                            Triple("shop", "محلات", Icons.Filled.Storefront),
                            Triple("office", "مكاتب وإداري", Icons.Filled.BusinessCenter),
                            Triple("clinic", "عيادات", Icons.Filled.LocalHospital)
                        )
                        types.forEach { (key, label, icon) ->
                            FilterChip(
                                selected = filter.propertyType == key,
                                onClick = { onTypeSelected(key) },
                                leadingIcon = icon?.let {
                                    {
                                        Icon(
                                            imageVector = it,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                },
                                label = { Text(label, style = MaterialTheme.typography.labelMedium) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                    selectedLabelColor = BrandGoldBright,
                                    selectedLeadingIconColor = BrandGoldBright,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainer,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                ),
                                border = FilterChipDefaults.filterChipBorder(
                                    enabled = true,
                                    selected = filter.propertyType == key,
                                    borderColor = MaterialTheme.colorScheme.outline,
                                    selectedBorderColor = BrandGold
                                ),
                                modifier = Modifier.testTag("type_chip_${key.ifEmpty { "all" }}")
                            )
                        }
                    }
                }
            }

            // Segments browse strip
            item(key = "segments") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "تصفّح حسب المنطقة والنوع",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                    Row(
                        modifier = Modifier
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        state.segments.forEach { seg ->
                            val selected = filter.segmentKey == seg.key
                            Surface(
                                onClick = { onSegmentSelected(seg.key) },
                                shape = RoundedCornerShape(12.dp),
                                color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
                                border = BorderStroke(
                                    1.dp,
                                    if (selected) BrandGold else MaterialTheme.colorScheme.outlineVariant
                                ),
                                modifier = Modifier.testTag("segment_${seg.key}")
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = seg.short,
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (selected) BrandGoldBright else MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = "(${seg.count})",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Results count + reset
            item(key = "results_header") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (filter.hasActiveFilters) {
                            "نتائج البحث (${properties.size})"
                        } else {
                            "أحدث العروض (${properties.size})"
                        },
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    if (filter.hasActiveFilters) {
                        TextButton(
                            onClick = onResetFilters,
                            modifier = Modifier.testTag("reset_filters_button")
                        ) {
                            Text(
                                text = stringResource(R.string.reset_filters),
                                color = BrandGoldBright,
                                style = MaterialTheme.typography.labelMedium
                            )
                        }
                    }
                }
            }

            if (properties.isEmpty()) {
                item(key = "empty") {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp),
                        shape = RoundedCornerShape(20.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.SearchOff,
                                contentDescription = null,
                                tint = BrandGold,
                                modifier = Modifier.size(44.dp)
                            )
                            Text(
                                text = stringResource(R.string.empty_catalog_title),
                                style = MaterialTheme.typography.titleLarge,
                                textAlign = TextAlign.Center
                            )
                            Text(
                                text = stringResource(R.string.empty_catalog_subtitle),
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.Center
                            )
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                OutlinedButton(onClick = onResetFilters) {
                                    Text(stringResource(R.string.reset_filters))
                                }
                                WhatsAppButton(
                                    text = "اطلبه واتساب",
                                    leadingIcon = Icons.Filled.Chat,
                                    onClick = {
                                        val msg = "السلام عليكم أ. طارق، أبحث في مدينة نصر عن: ${filter.query.ifBlank { "عقار مناسب" }}"
                                        ExternalIntents.openWhatsApp(context, msg)
                                    }
                                )
                            }
                        }
                    }
                }
            } else {
                items(items = properties, key = { it.slug }) { item ->
                    PropertyCard(
                        property = item,
                        onClick = { onPropertyClick(item.slug) },
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                }
            }
        }
    }

    if (showFilterSheet) {
        FilterSortSheet(
            initialMinPrice = filter.minPrice,
            initialMaxPrice = filter.maxPrice,
            initialMinArea = filter.minArea,
            initialMaxArea = filter.maxArea,
            initialMinRooms = filter.minRooms,
            initialSort = filter.sort,
            initialIncludeOutOfArea = filter.includeOutOfArea,
            onDismiss = { showFilterSheet = false },
            onApply = { minP, maxP, minA, maxA, minR, sort, outOfArea ->
                onApplyAdvancedFilters(minP, maxP, minA, maxA, minR, sort, outOfArea)
                showFilterSheet = false
            }
        )
    }
}

@Composable
private fun CatalogHeroBanner(
    totalCount: Int,
    inCityTotal: Int,
    includeOutOfArea: Boolean,
    onNavigateToValuation: () -> Unit,
    onNavigateToAdd: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(236.dp)
    ) {
        Image(
            painter = painterResource(R.drawable.brand_hero_banner),
            contentDescription = stringResource(R.string.cd_brand_logo),
            contentScale = ContentScale.Crop,
            alpha = 0.28f,
            modifier = Modifier.fillMaxSize()
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0.0f to Obsidian.copy(alpha = 0.72f),
                        0.55f to BrandGreen.copy(alpha = 0.14f),
                        1.0f to Obsidian
                    )
                )
        )
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Image(
                        painter = painterResource(R.drawable.brand_logo),
                        contentDescription = stringResource(R.string.cd_brand_logo),
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(10.dp))
                    )
                    Column {
                        Text(
                            text = stringResource(R.string.app_name),
                            style = MaterialTheme.typography.titleLarge,
                            color = BrandGoldBright
                        )
                        Text(
                            text = "طارق طنطاوي • منذ 2014",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.85f)
                        )
                    }
                }
                Surface(
                    color = Obsidian.copy(alpha = 0.78f),
                    shape = CircleShape,
                    border = BorderStroke(1.dp, BrandGreen.copy(alpha = 0.5f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(BrandGreen)
                        )
                        Text(
                            text = if (includeOutOfArea) "$totalCount عرض" else "$inCityTotal في مدينة نصر",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = stringResource(R.string.catalog_hero_title),
                    style = MaterialTheme.typography.headlineMedium,
                    color = Color.White
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Button(
                        onClick = onNavigateToValuation,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = BrandGold,
                            contentColor = OnBrandGold
                        ),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("hero_valuation_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Diamond,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("قيّم عقارك", style = MaterialTheme.typography.labelLarge)
                    }

                    OutlinedButton(
                        onClick = onNavigateToAdd,
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.5f)),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = Obsidian.copy(alpha = 0.6f),
                            contentColor = Color.White
                        ),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("hero_add_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.AddCircleOutline,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("اعرض عقارك", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FilterSortSheet(
    initialMinPrice: Long?,
    initialMaxPrice: Long?,
    initialMinArea: Double?,
    initialMaxArea: Double?,
    initialMinRooms: Int?,
    initialSort: SortOption,
    initialIncludeOutOfArea: Boolean,
    onDismiss: () -> Unit,
    onApply: (Long?, Long?, Double?, Double?, Int?, SortOption, Boolean) -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var minPriceText by remember { mutableStateOf(initialMinPrice?.toString().orEmpty()) }
    var maxPriceText by remember { mutableStateOf(initialMaxPrice?.toString().orEmpty()) }
    var minAreaText by remember { mutableStateOf(initialMinArea?.toInt()?.toString().orEmpty()) }
    var maxAreaText by remember { mutableStateOf(initialMaxArea?.toInt()?.toString().orEmpty()) }
    var minRooms by remember { mutableStateOf(initialMinRooms) }
    var sort by remember { mutableStateOf(initialSort) }
    var includeOutOfArea by remember { mutableStateOf(initialIncludeOutOfArea) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "الترتيب والفلاتر المتقدمة",
                style = MaterialTheme.typography.headlineSmall
            )

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("الترتيب", style = MaterialTheme.typography.titleSmall, color = BrandGoldBright)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SortOption.entries.forEach { option ->
                        FilterChip(
                            selected = sort == option,
                            onClick = { sort = option },
                            label = { Text(option.labelAr) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = BrandGold,
                                selectedLabelColor = OnBrandGold
                            )
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("السعر (ج.م)", style = MaterialTheme.typography.titleSmall, color = BrandGoldBright)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = minPriceText,
                        onValueChange = { minPriceText = it.filter { ch -> ch.isDigit() } },
                        label = { Text("من") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = maxPriceText,
                        onValueChange = { maxPriceText = it.filter { ch -> ch.isDigit() } },
                        label = { Text("إلى") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("المساحة (م²)", style = MaterialTheme.typography.titleSmall, color = BrandGoldBright)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = minAreaText,
                        onValueChange = { minAreaText = it.filter { ch -> ch.isDigit() || ch == '.' } },
                        label = { Text("من") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = maxAreaText,
                        onValueChange = { maxAreaText = it.filter { ch -> ch.isDigit() || ch == '.' } },
                        label = { Text("إلى") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("عدد الغرف (الحد الأدنى)", style = MaterialTheme.typography.titleSmall, color = BrandGoldBright)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(null to "الكل", 1 to "1+", 2 to "2+", 3 to "3+", 4 to "4+").forEach { (valInt, label) ->
                        FilterChip(
                            selected = minRooms == valInt,
                            onClick = { minRooms = valInt },
                            label = { Text(label) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                                selectedLabelColor = BrandGoldBright
                            )
                        )
                    }
                }
            }

            Surface(
                color = MaterialTheme.colorScheme.surfaceContainer,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "إظهار عروض خارج مدينة نصر",
                            style = MaterialTheme.typography.titleSmall
                        )
                        Text(
                            text = "مصر الجديدة، التجمع الخامس، الرحاب وغيرها (12 عرض)",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = includeOutOfArea,
                        onCheckedChange = { includeOutOfArea = it },
                        colors = SwitchDefaults.colors(checkedTrackColor = BrandGold)
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        minPriceText = ""
                        maxPriceText = ""
                        minAreaText = ""
                        maxAreaText = ""
                        minRooms = null
                        sort = SortOption.NEWEST
                        includeOutOfArea = false
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("إعادة تعيين")
                }
                Button(
                    onClick = {
                        onApply(
                            ArabicSearchUtils.parseLongOrNull(minPriceText),
                            ArabicSearchUtils.parseLongOrNull(maxPriceText),
                            ArabicSearchUtils.parseDoubleOrNull(minAreaText),
                            ArabicSearchUtils.parseDoubleOrNull(maxAreaText),
                            minRooms,
                            sort,
                            includeOutOfArea
                        )
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = BrandGold,
                        contentColor = OnBrandGold
                    ),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("apply_filters_button")
                ) {
                    Text("تطبيق النتائج", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
