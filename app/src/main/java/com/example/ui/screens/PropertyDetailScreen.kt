package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Bathtub
import androidx.compose.material.icons.filled.Bed
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.FormatPaint
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.SquareFoot
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Weekend
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedIconButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.example.R
import com.example.data.ArabicSearchUtils
import com.example.data.ExternalIntents
import com.example.data.PropertyItem
import com.example.ui.AudioPlayerController
import com.example.ui.components.PropertyBadge
import com.example.ui.components.PropertyCard
import com.example.ui.components.WhatsAppButton
import com.example.ui.theme.BrandGold
import com.example.ui.theme.BrandGoldBright
import com.example.ui.theme.BrandGreen
import com.example.ui.theme.EliteBadgeBg
import com.example.ui.theme.EliteBadgeBorder
import com.example.ui.theme.EliteBadgeText
import com.example.ui.theme.Obsidian
import com.example.ui.theme.OnBrandGold

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PropertyDetailScreen(
    property: PropertyItem,
    relatedProperties: List<PropertyItem>,
    audioController: AudioPlayerController,
    onBack: () -> Unit,
    onOpenProperty: (String) -> Unit
) {
    val context = LocalContext.current
    val audioState by audioController.state.collectAsStateWithLifecycle()
    val isThisAudioActive = audioState.activeUrl == property.audioUrl && property.audioUrl.isNotBlank()

    DisposableEffect(property.slug) {
        onDispose {
            audioController.pause()
        }
    }

    val whatsappMessage = buildString {
        append("السلام عليكم أ. طارق، مهتم بهذا العقار من تطبيق سمسار طلبك:\n")
        append(property.title)
        append("\nالسعر: ")
        append(property.price)
        if (property.url.isNotBlank()) {
            append("\nالرابط: ")
            append(property.url)
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                tonalElevation = 6.dp,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedIconButton(
                        onClick = { ExternalIntents.dialPhone(context) },
                        modifier = Modifier
                            .size(50.dp)
                            .testTag("detail_call_button"),
                        border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.7f)),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Phone,
                            contentDescription = stringResource(R.string.cd_call),
                            tint = BrandGoldBright
                        )
                    }

                    WhatsAppButton(
                        text = stringResource(R.string.whatsapp_cta_property),
                        leadingIcon = Icons.Filled.Chat,
                        onClick = { ExternalIntents.openWhatsApp(context, whatsappMessage) },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("detail_whatsapp_button")
                    )
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(bottom = innerPadding.calculateBottomPadding())
                .verticalScroll(rememberScrollState())
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(16f / 11f)
                    .background(MaterialTheme.colorScheme.surfaceContainerHigh)
            ) {
                AsyncImage(
                    model = property.imageUrl.ifBlank { property.cardImageUrl },
                    contentDescription = property.title,
                    placeholder = painterResource(R.drawable.placeholder_property),
                    error = painterResource(R.drawable.placeholder_property),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                0.0f to Obsidian.copy(alpha = 0.65f),
                                0.45f to Color.Transparent,
                                1.0f to Obsidian
                            )
                        )
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    FilledIconButton(
                        onClick = onBack,
                        colors = IconButtonDefaults.filledIconButtonColors(
                            containerColor = Obsidian.copy(alpha = 0.72f),
                            contentColor = Color.White
                        ),
                        modifier = Modifier.testTag("detail_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = stringResource(R.string.cd_back)
                        )
                    }

                    FilledIconButton(
                        onClick = {
                            val shareText = "${property.title}\n${property.price}\n${property.url}"
                            ExternalIntents.shareText(context, property.title, shareText)
                        },
                        colors = IconButtonDefaults.filledIconButtonColors(
                            containerColor = Obsidian.copy(alpha = 0.72f),
                            contentColor = BrandGoldBright
                        ),
                        modifier = Modifier.testTag("detail_share_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Share,
                            contentDescription = stringResource(R.string.cd_share)
                        )
                    }
                }

                Row(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    PropertyBadge(property = property)
                    if (property.elite) {
                        Surface(
                            color = EliteBadgeBg,
                            border = BorderStroke(2.dp, EliteBadgeBorder),
                            shape = RoundedCornerShape(999.dp)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    Icons.Filled.Star,
                                    contentDescription = stringResource(R.string.cd_elite_badge),
                                    tint = EliteBadgeText,
                                    modifier = Modifier.size(13.dp)
                                )
                                Text(
                                    "عرض نخبة",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = EliteBadgeText,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                        }
                    }
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = property.title,
                        style = MaterialTheme.typography.headlineSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            Icons.Filled.LocationOn,
                            contentDescription = null,
                            tint = BrandGold,
                            modifier = Modifier.size(17.dp)
                        )
                        Text(
                            text = property.location,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = property.price,
                            style = MaterialTheme.typography.headlineMedium,
                            color = BrandGoldBright
                        )
                        property.pricePerSqm?.takeIf { property.transaction == "sale" }?.let { perM ->
                            Surface(
                                color = MaterialTheme.colorScheme.primaryContainer,
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text(
                                    text = "${ArabicSearchUtils.formatEgp(perM)} / م²",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = BrandGoldBright,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }

                    if (property.lastConfirmedAt.isNotBlank()) {
                        Surface(
                            color = MaterialTheme.colorScheme.secondaryContainer,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, BrandGreen.copy(alpha = 0.4f))
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    Icons.Filled.Verified,
                                    contentDescription = null,
                                    tint = BrandGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = "تم تأكيد الإتاحة بتاريخ ${property.lastConfirmedAt}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = BrandGreen
                                )
                            }
                        }
                    }
                }

                // Audio Ad Player
                if (property.audioUrl.isNotBlank()) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        shape = RoundedCornerShape(18.dp),
                        border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.45f)),
                        modifier = Modifier.testTag("detail_audio_card")
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                FilledIconButton(
                                    onClick = { audioController.togglePlay(property.audioUrl) },
                                    colors = IconButtonDefaults.filledIconButtonColors(
                                        containerColor = BrandGold,
                                        contentColor = OnBrandGold
                                    ),
                                    modifier = Modifier
                                        .size(48.dp)
                                        .testTag("detail_audio_play_button")
                                ) {
                                    when {
                                        isThisAudioActive && audioState.isPreparing -> CircularProgressIndicator(
                                            modifier = Modifier.size(22.dp),
                                            color = OnBrandGold,
                                            strokeWidth = 2.5.dp
                                        )
                                        isThisAudioActive && audioState.isPlaying -> Icon(
                                            Icons.Filled.Pause,
                                            contentDescription = stringResource(R.string.cd_pause_audio)
                                        )
                                        else -> Icon(
                                            Icons.Filled.PlayArrow,
                                            contentDescription = stringResource(R.string.cd_play_audio)
                                        )
                                    }
                                }

                                Column(modifier = Modifier.weight(1f)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            Icons.Filled.GraphicEq,
                                            contentDescription = null,
                                            tint = BrandGoldBright,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Text(
                                            text = stringResource(R.string.audio_section_title),
                                            style = MaterialTheme.typography.titleMedium,
                                            color = BrandGoldBright
                                        )
                                    }
                                    Text(
                                        text = stringResource(R.string.audio_section_subtitle),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }

                            if (isThisAudioActive && audioState.durationMs > 0) {
                                Column {
                                    Slider(
                                        value = audioState.positionMs.toFloat(),
                                        onValueChange = { audioController.seekTo(it.toInt()) },
                                        valueRange = 0f..audioState.durationMs.toFloat(),
                                        colors = SliderDefaults.colors(
                                            thumbColor = BrandGoldBright,
                                            activeTrackColor = BrandGold,
                                            inactiveTrackColor = MaterialTheme.colorScheme.outline
                                        )
                                    )
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = formatDuration(audioState.positionMs),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Text(
                                            text = formatDuration(audioState.durationMs),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }

                            if (isThisAudioActive && audioState.error != null) {
                                Text(
                                    text = audioState.error.orEmpty(),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error
                                )
                            }
                        }
                    }
                }

                // Specs Grid
                Surface(
                    color = MaterialTheme.colorScheme.surfaceContainer,
                    shape = RoundedCornerShape(18.dp),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = "مواصفات العقار",
                            style = MaterialTheme.typography.titleMedium,
                            color = BrandGoldBright
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            property.areaDisplayAr?.let {
                                SpecBox(Icons.Filled.SquareFoot, "المساحة", it)
                            }
                            property.roomsNumeric?.let {
                                SpecBox(Icons.Filled.Bed, "الغرف", "$it غرف")
                            }
                            property.bathsNumeric?.let {
                                SpecBox(Icons.Filled.Bathtub, "الحمامات", "$it حمام")
                            }
                            property.floor.takeIf { it.isNotBlank() }?.let {
                                SpecBox(Icons.Filled.Layers, "الدور", it)
                            }
                            property.finish.takeIf { it.isNotBlank() }?.let {
                                SpecBox(Icons.Filled.FormatPaint, "التشطيب", it)
                            }
                            property.furnishedLabelAr?.let {
                                SpecBox(Icons.Filled.Weekend, "التأثيث", it)
                            }
                            property.zone.takeIf { it.isNotBlank() }?.let {
                                SpecBox(Icons.Filled.LocationOn, "المنطقة", it)
                            }
                            property.datePosted.takeIf { it.isNotBlank() }?.let {
                                SpecBox(Icons.Filled.CalendarToday, "تاريخ النشر", it)
                            }
                        }
                    }
                }

                // Description
                if (property.description.isNotBlank()) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        shape = RoundedCornerShape(18.dp),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "التفاصيل والوصف",
                                style = MaterialTheme.typography.titleMedium,
                                color = BrandGoldBright
                            )
                            Text(
                                text = property.description,
                                style = MaterialTheme.typography.bodyLarge,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }

                // Related
                if (relatedProperties.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = stringResource(R.string.related_properties),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            relatedProperties.forEach { related ->
                                PropertyCard(
                                    property = related,
                                    onClick = { onOpenProperty(related.slug) },
                                    modifier = Modifier.width(280.dp)
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun SpecBox(
    icon: ImageVector,
    label: String,
    value: String
) {
    Surface(
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        shape = RoundedCornerShape(12.dp)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(30.dp)
                    .background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    icon,
                    contentDescription = null,
                    tint = BrandGoldBright,
                    modifier = Modifier.size(16.dp)
                )
            }
            Column {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = value,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }
    }
}

private fun formatDuration(ms: Int): String {
    val totalSec = (ms / 1000).coerceAtLeast(0)
    val mins = totalSec / 60
    val secs = totalSec % 60
    return "%d:%02d".format(mins, secs)
}
