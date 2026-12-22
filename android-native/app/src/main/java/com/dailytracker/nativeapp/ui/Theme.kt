package com.dailytracker.nativeapp.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailytracker.nativeapp.core.Settings

// The web app's tokens (src/styles/tokens.css).
private val LIGHT = mapOf(
    "teal" to 0xFF0F766E, "amber" to 0xFFB45309, "rose" to 0xFFBE123C, "sky" to 0xFF0369A1, "lime" to 0xFF4D7C0F,
    "violet" to 0xFF6D5BB0, "slate" to 0xFF475569, "orange" to 0xFFC2410C, "emerald" to 0xFF047857, "cyan" to 0xFF0E7490,
    "indigo" to 0xFF4338CA, "fuchsia" to 0xFFA21CAF, "pink" to 0xFFBE185D, "red" to 0xFFDC2626, "yellow" to 0xFFA16207,
    "stone" to 0xFF78716C,
)
private val DARK = mapOf(
    "teal" to 0xFF2DD4BF, "amber" to 0xFFFBBF24, "rose" to 0xFFFB7185, "sky" to 0xFF38BDF8, "lime" to 0xFFA3E635,
    "violet" to 0xFFB4A7F0, "slate" to 0xFF94A3B8, "orange" to 0xFFFB923C, "emerald" to 0xFF34D399, "cyan" to 0xFF22D3EE,
    "indigo" to 0xFF818CF8, "fuchsia" to 0xFFE879F9, "pink" to 0xFFF472B6, "red" to 0xFFF87171, "yellow" to 0xFFFACC15,
    "stone" to 0xFFA8A29E,
)

@Composable
fun isDark(s: Settings) = when (s.theme) { "dark" -> true; "light" -> false; else -> isSystemInDarkTheme() }

/** Colours offered for a habit, in the web app's order. */
val HABIT_COLORS: List<String> = LIGHT.keys.toList()

fun categoryColor(name: String, dark: Boolean): Color =
    (if (dark) DARK else LIGHT).let { Color(it[name] ?: it.getValue("teal")) }

private val serif = TextStyle(fontFamily = FontFamily.Serif, fontWeight = FontWeight.SemiBold)
private val type = Typography(
    headlineMedium = serif.copy(fontSize = 26.sp, lineHeight = 32.sp),
    titleLarge = serif.copy(fontSize = 20.sp, lineHeight = 26.sp),
    titleMedium = serif.copy(fontSize = 17.sp, lineHeight = 24.sp),
)

@Composable
fun DailyTheme(settings: Settings, content: @Composable () -> Unit) {
    val dark = isDark(settings)
    val accent = categoryColor(settings.accent, dark)
    val colors = if (dark) darkColorScheme(
        primary = accent, onPrimary = Color(0xFF0B1210), primaryContainer = accent, onPrimaryContainer = Color(0xFF0B1210),
        secondaryContainer = accent.copy(alpha = 0.22f), onSecondaryContainer = Color(0xFFECE8E1),
        background = Color(0xFF151A2A), onBackground = Color(0xFFF0EEF6),
        surface = Color.White.copy(alpha = 0.08f), onSurface = Color(0xFFF0EEF6),
        surfaceVariant = Color.White.copy(alpha = 0.13f), onSurfaceVariant = Color(0xFFB4B9CC),
        surfaceContainer = Color(0xFF20253A), surfaceContainerLow = Color(0xFF1E2337),
        surfaceContainerHigh = Color(0xFF252B42), surfaceContainerHighest = Color(0xFF2D3450),
        outline = Color(0xFF8990AB), outlineVariant = Color.White.copy(alpha = 0.14f), error = Color(0xFFFF9C92),
    ) else lightColorScheme(
        primary = accent, onPrimary = Color.White, primaryContainer = accent, onPrimaryContainer = Color.White,
        secondaryContainer = accent.copy(alpha = 0.14f), onSecondaryContainer = Color(0xFF1F2321),
        background = Color(0xFFF6F3F4), onBackground = Color(0xFF1F2333),
        surface = Color.White.copy(alpha = 0.72f), onSurface = Color(0xFF1F2333),
        surfaceVariant = Color(0x1F3A4668), onSurfaceVariant = Color(0xFF555C70),
        surfaceContainer = Color(0xFFFBF9FC), surfaceContainerLow = Color(0xFFFCFAFC),
        surfaceContainerHigh = Color.White, surfaceContainerHighest = Color(0xFFEDEAF2),
        outline = Color(0xFF7E8497), outlineVariant = Color(0x243A4668), error = Color(0xFFB3261E),
    )
    MaterialTheme(
        colorScheme = colors,
        typography = type,
        shapes = Shapes(small = RoundedCornerShape(10.dp), medium = RoundedCornerShape(18.dp), large = RoundedCornerShape(26.dp)),
        content = { CompositionLocalProvider(LocalContentColor provides colors.onBackground, content = content) },
    )
}
