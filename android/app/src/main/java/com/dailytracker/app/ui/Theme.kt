package com.dailytracker.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailytracker.app.R
import com.dailytracker.app.core.Settings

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

// Android skips a font setting equal to the one it applied last, even for another font, and then draws the wrong
// weight. An axis neither font has, different for each, keeps their settings apart.
@OptIn(ExperimentalTextApi::class)
private fun family(file: Int, mark: Float) = FontFamily(
    listOf(400, 500, 600, 700).map { Font(file, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it), FontVariation.Setting("mark", mark))) },
)

/** Fraunces for titles and big numbers, Inter Tight for everything else, as in the web app. */
val Display = family(R.font.fraunces, 1f)
private val Plain = family(R.font.inter_tight, 2f)

private fun display(size: Int, line: Int) = TextStyle(fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = size.sp, lineHeight = line.sp)
private fun plain(size: Int, line: Int, weight: Int = 400) = TextStyle(fontFamily = Plain, fontWeight = FontWeight(weight), fontSize = size.sp, lineHeight = line.sp)
private val type = Typography(
    displaySmall = display(34, 40), headlineLarge = display(30, 36), headlineMedium = display(28, 34), headlineSmall = display(23, 28),
    titleLarge = display(20, 26), titleMedium = display(18, 24), titleSmall = plain(14, 20, 600),
    bodyLarge = plain(16, 23), bodyMedium = plain(14, 20), bodySmall = plain(13, 18),
    labelLarge = plain(14, 20, 500), labelMedium = plain(13, 18, 500), labelSmall = plain(12, 16),
)

@Composable
fun DailyTheme(settings: Settings, content: @Composable () -> Unit) {
    val dark = isDark(settings)
    val accent = categoryColor(settings.accent, dark)
    val colors = if (dark) darkColorScheme(
        primary = accent, onPrimary = Color(0xFF0B1210), primaryContainer = accent, onPrimaryContainer = Color(0xFF0B1210),
        secondaryContainer = Color(0xFF252A2F), onSecondaryContainer = Color(0xFFECE8E1),
        background = Color(0xFF14171A), onBackground = Color(0xFFECE8E1), surface = Color(0xFF1C2024), onSurface = Color(0xFFECE8E1),
        surfaceVariant = Color(0xFF252A2F), onSurfaceVariant = Color(0xFFA4A9A3),
        surfaceContainerLowest = Color(0xFF14171A), surfaceContainerLow = Color(0xFF1C2024), surfaceContainer = Color(0xFF1C2024),
        surfaceContainerHigh = Color(0xFF1C2024), surfaceContainerHighest = Color(0xFF252A2F),
        inverseSurface = Color(0xFFECE8E1), inverseOnSurface = Color(0xFF1F2321), inversePrimary = categoryColor(settings.accent, false),
        outline = Color(0xFF7B848C), outlineVariant = Color(0xFF2F353B), error = Color(0xFFF87171), onError = Color(0xFF0B1210),
    ) else lightColorScheme(
        primary = accent, onPrimary = Color.White, primaryContainer = accent, onPrimaryContainer = Color.White,
        secondaryContainer = Color(0xFFF3EEE6), onSecondaryContainer = Color(0xFF1F2321),
        background = Color(0xFFFAF7F2), onBackground = Color(0xFF1F2321), surface = Color.White, onSurface = Color(0xFF1F2321),
        surfaceVariant = Color(0xFFF3EEE6), onSurfaceVariant = Color(0xFF5A605B),
        surfaceContainerLowest = Color.White, surfaceContainerLow = Color.White, surfaceContainer = Color.White,
        surfaceContainerHigh = Color.White, surfaceContainerHighest = Color(0xFFF3EEE6),
        inverseSurface = Color(0xFF1F2321), inverseOnSurface = Color(0xFFFAF7F2), inversePrimary = categoryColor(settings.accent, true),
        outline = Color(0xFF8A8378), outlineVariant = Color(0xFFE3DCD0), error = Color(0xFFB91C1C),
    )
    MaterialTheme(
        colorScheme = colors,
        typography = type,
        shapes = Shapes(extraSmall = RoundedCornerShape(12.dp), small = RoundedCornerShape(8.dp), medium = RoundedCornerShape(12.dp), large = RoundedCornerShape(16.dp), extraLarge = RoundedCornerShape(20.dp)),
        content = { CompositionLocalProvider(LocalContentColor provides colors.onBackground, LocalTextStyle provides type.bodyLarge, content = content) },
    )
}

@Composable
fun isDarkNow() = MaterialTheme.colorScheme.background.luminance() < 0.5f

/** The amber of streaks and warnings. */
@Composable
fun warm() = if (isDarkNow()) Color(0xFFFCD34D) else Color(0xFF92400E)
