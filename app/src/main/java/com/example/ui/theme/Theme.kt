package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp

private val SemsarDarkColorScheme = darkColorScheme(
    primary = BrandGreen,
    onPrimary = BrandOnPrimary,
    primaryContainer = BrandGreenContainer,
    onPrimaryContainer = BrandGreenSoft,
    secondary = BrandGreenAction,
    onSecondary = BrandWhite,
    secondaryContainer = BrandPanelRaised,
    onSecondaryContainer = BrandGreenSoft,
    tertiary = BrandBlue,
    onTertiary = BrandWhite,
    tertiaryContainer = InfoContainerDark,
    onTertiaryContainer = BrandBlue,
    background = BrandInk,
    onBackground = BrandWhite,
    surface = BrandSurface1,
    onSurface = BrandWhite,
    surfaceVariant = BrandPanelRaised,
    onSurfaceVariant = BrandMuted,
    surfaceContainerLowest = BrandInk,
    surfaceContainerLow = BrandPanel,
    surfaceContainer = BrandSurface2,
    surfaceContainerHigh = BrandFeatureCard,
    surfaceContainerHighest = BrandPanelRaised,
    outline = BrandBorderNeutral,
    outlineVariant = BrandSubtleBorder,
    error = ErrorRed,
    onError = BrandInk,
    errorContainer = ErrorContainerDark,
    onErrorContainer = ErrorRed
)

val SemsarShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

@Composable
fun SemsarTalabakTheme(
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = SemsarDarkColorScheme,
        typography = SemsarTypography,
        shapes = SemsarShapes,
        content = content
    )
}
