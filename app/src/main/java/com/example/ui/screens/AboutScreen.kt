package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.MilitaryTech
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.ContactInfo
import com.example.data.ExternalIntents
import com.example.ui.components.WhatsAppButton
import com.example.ui.theme.BrandGold
import com.example.ui.theme.BrandGoldBright
import com.example.ui.theme.BrandGreen
import com.example.ui.theme.Obsidian

private data class TeamMember(
    val name: String,
    val role: String,
    val bio: String,
    val photoUrl: String,
    val featured: Boolean = false
)

@Composable
fun AboutScreen(
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current

    val team = listOf(
        TeamMember(
            name = "أ/ طارق طنطاوي",
            role = "المؤسس والرؤية الاستراتيجية",
            bio = "خبير متخصص في العقارات الفاخرة، الشقق المفروشة، وإدارة المحافظ الاستثمارية العقارية بمدينة نصر.",
            photoUrl = "${ContactInfo.SITE_URL}/assets/img/team/tareq.webp",
            featured = true
        ),
        TeamMember(
            name = "أ/ وليد فيصل",
            role = "خبير البيع المباشر",
            bio = "متخصص في التفاوض وإتمام الصفقات السكنية الكبرى بالمنطقة الأولى والسادسة والمربع الذهبي بين عباس العقاد ومكرم عبيد.",
            photoUrl = "${ContactInfo.SITE_URL}/assets/img/team/walid.webp"
        ),
        TeamMember(
            name = "أ/ اميره يحي",
            role = "مسؤولة التسويق والإيجارات",
            bio = "خبيرة في تسويق المقرات الإدارية والمحلات التجارية واستقطاب التوكيلات العالمية.",
            photoUrl = "${ContactInfo.SITE_URL}/assets/img/team/alaa.webp"
        )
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
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Hero card
            Surface(
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.45f)),
                color = MaterialTheme.colorScheme.surfaceContainer,
                modifier = Modifier.fillMaxWidth()
            ) {
                Box(modifier = Modifier.fillMaxWidth()) {
                    Image(
                        painter = painterResource(R.drawable.brand_hero_banner),
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        alpha = 0.22f,
                        modifier = Modifier.matchParentSize()
                    )
                    Box(
                        modifier = Modifier
                            .matchParentSize()
                            .background(
                                Brush.verticalGradient(
                                    listOf(Obsidian.copy(alpha = 0.55f), BrandGreen.copy(alpha = 0.12f), Obsidian.copy(alpha = 0.94f))
                                )
                            )
                    )
                    Column(
                        modifier = Modifier.padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Image(
                            painter = painterResource(R.drawable.brand_logo),
                            contentDescription = stringResource(R.string.cd_brand_logo),
                            modifier = Modifier
                                .size(76.dp)
                                .clip(RoundedCornerShape(16.dp))
                        )
                        Surface(
                            color = MaterialTheme.colorScheme.primaryContainer,
                            shape = CircleShape
                        ) {
                            Text(
                                text = "خبراء عقارات مدينة نصر منذ 2014",
                                style = MaterialTheme.typography.labelMedium,
                                color = BrandGoldBright,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
                            )
                        }
                        Text(
                            text = stringResource(R.string.about_title),
                            style = MaterialTheme.typography.headlineSmall,
                            textAlign = TextAlign.Center
                        )
                        Text(
                            text = "أكثر من مجرد وسيط عقاري — نحن شركاء رحلتك نحو عقار الأحلام. خبرة ممتدة لأكثر من عقد، وشفافية مطلقة، ونتائج موثقة.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }

            // Stats 2x2 grid
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatCard(
                        icon = Icons.Filled.CalendarMonth,
                        value = "2014",
                        label = "سنة التأسيس",
                        onClick = { ExternalIntents.openUrl(context, ContactInfo.OFFICE_MAP_URL) },
                        modifier = Modifier.weight(1f)
                    )
                    StatCard(
                        icon = Icons.Filled.MilitaryTech,
                        value = "Level 7",
                        label = "Google Local Guide",
                        onClick = { ExternalIntents.openUrl(context, ContactInfo.LOCAL_GUIDE_URL) },
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatCard(
                        icon = Icons.Filled.Visibility,
                        value = "17M+",
                        label = "مشاهدة على Google",
                        onClick = { ExternalIntents.openUrl(context, ContactInfo.LOCAL_GUIDE_URL) },
                        modifier = Modifier.weight(1f)
                    )
                    StatCard(
                        icon = Icons.Filled.Star,
                        value = "4.7",
                        label = "من 102 مراجعة",
                        onClick = { ExternalIntents.openUrl(context, ContactInfo.OFFICE_MAP_URL) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            // Mission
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
                        text = "رسالتنا وقيمنا",
                        style = MaterialTheme.typography.titleMedium,
                        color = BrandGoldBright
                    )
                    Text(
                        text = "نسعى لتقديم تجربة عقارية فريدة وآمنة، مبنية على الشفافية المطلقة وسرعة الإنجاز. نهدف لأن نكون \"الجسر الآمن\" الذي تعبرون به نحو عقار أحلامكم — سواء كان سكنًا راقيًا أو استثمارًا تجاريًا ناجحًا.",
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }

            // Team
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Filled.Groups, contentDescription = null, tint = BrandGoldBright)
                    Text(
                        text = "نخبة الخبراء في خدمتك",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                team.forEach { member ->
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        shape = RoundedCornerShape(16.dp),
                        border = BorderStroke(
                            1.dp,
                            if (member.featured) BrandGold.copy(alpha = 0.55f) else MaterialTheme.colorScheme.outlineVariant
                        ),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            AsyncImage(
                                model = member.photoUrl,
                                contentDescription = member.name,
                                placeholder = painterResource(R.drawable.brand_logo),
                                error = painterResource(R.drawable.brand_logo),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(62.dp)
                                    .clip(CircleShape)
                                    .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                            )
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Text(
                                    text = member.name,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = if (member.featured) BrandGoldBright else MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = member.role,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = BrandGold
                                )
                                Text(
                                    text = member.bio,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }

            // Office & contact card
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainer,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = "المكتب والتواصل المباشر",
                        style = MaterialTheme.typography.titleMedium,
                        color = BrandGoldBright
                    )

                    ContactRow(Icons.Filled.LocationOn, ContactInfo.OFFICE_ADDRESS)
                    ContactRow(Icons.Filled.Schedule, ContactInfo.OFFICE_HOURS)
                    ContactRow(Icons.Filled.Email, ContactInfo.EMAIL)

                    WhatsAppButton(
                        text = "تواصل عبر واتساب مع أ. طارق",
                        leadingIcon = Icons.Filled.Chat,
                        onClick = {
                            ExternalIntents.openWhatsApp(
                                context,
                                "السلام عليكم أ. طارق، وصلت إليك من تطبيق سمسار طلبك وأرغب في استشارة عقارية."
                            )
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("about_whatsapp_button")
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { ExternalIntents.dialPhone(context) },
                            border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.6f)),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Filled.Phone, contentDescription = null, tint = BrandGoldBright, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(6.dp))
                            Text("اتصال", color = BrandGoldBright)
                        }
                        OutlinedButton(
                            onClick = { ExternalIntents.openUrl(context, ContactInfo.OFFICE_MAP_URL) },
                            border = BorderStroke(1.dp, BrandGold.copy(alpha = 0.6f)),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Filled.Map, contentDescription = null, tint = BrandGoldBright, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(6.dp))
                            Text("خرائط جوجل", color = BrandGoldBright)
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { ExternalIntents.sendEmail(context) },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Filled.Email, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(6.dp))
                            Text("إيميل")
                        }
                        OutlinedButton(
                            onClick = { ExternalIntents.openUrl(context, ContactInfo.SITE_URL) },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = BrandGreen)
                        ) {
                            Icon(Icons.Filled.Language, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(6.dp))
                            Text("الموقع الرسمي")
                        }
                    }
                }
            }

            // Existing OneSignal Notifications Card (no Firebase)
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainer,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, BrandGreen.copy(alpha = 0.35f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            Icons.Filled.NotificationsActive,
                            contentDescription = null,
                            tint = BrandGoldBright
                        )
                        Text(
                            text = "تنبيهات العروض والطلبات (OneSignal)",
                            style = MaterialTheme.typography.titleMedium,
                            color = BrandGoldBright
                        )
                    }
                    Text(
                        text = "يستخدم الموقع والتطبيق خدمة OneSignal الحالية فقط (بدون Firebase). نخزّن رمز اشتراك تقني فقط ويمكنك التفعيل أو الإلغاء في أي وقت.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = "OneSignal App ID: ${ContactInfo.ONESIGNAL_APP_ID}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedButton(
                        onClick = { ExternalIntents.openUrl(context, ContactInfo.NOTIFICATIONS_URL) },
                        border = BorderStroke(1.dp, BrandGreen.copy(alpha = 0.7f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("about_onesignal_button")
                    ) {
                        Icon(Icons.Filled.NotificationsActive, contentDescription = null, tint = BrandGreen, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.size(6.dp))
                        Text("إدارة تنبيهات OneSignal", color = BrandGreen)
                    }
                }
            }

            // Rights notice
            Text(
                text = stringResource(R.string.copyright_notice),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp)
            )
            Spacer(modifier = Modifier.height(12.dp))
        }
    }
}

@Composable
private fun StatCard(
    icon: ImageVector,
    value: String,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        onClick = onClick,
        color = MaterialTheme.colorScheme.surfaceContainer,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(icon, contentDescription = null, tint = BrandGoldBright, modifier = Modifier.size(22.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                color = Color.White,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
private fun ContactRow(
    icon: ImageVector,
    text: String
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Icon(icon, contentDescription = null, tint = BrandGold, modifier = Modifier.size(18.dp))
        Text(
            text = text,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}
