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

/** Surfaces are see-through and meant to lie on a `Backdrop`; sheets, menus and dialogs take the solid containers. */
@Composable
fun DailyTheme(settings: Settings, content: @Composable () -> Unit) = DailyTheme(isDark(settings), settings.accent, content)

@Composable
fun DailyTheme(dark: Boolean, accentName: String, content: @Composable () -> Unit) {
    val accent = categoryColor(accentName, dark)
    val colors = if (dark) darkColorScheme(
        primary = accent, onPrimary = Color(0xFF0B1210), primaryContainer = accent, onPrimaryContainer = Color(0xFF0B1210),
        secondaryContainer = accent.copy(alpha = 0.22f), onSecondaryContainer = Color(0xFFF0EEF6),
        background = Color(0xFF151A2A), onBackground = Color(0xFFF0EEF6), surface = Color.White.copy(alpha = 0.08f), onSurface = Color(0xFFF0EEF6),
        surfaceVariant = Color.White.copy(alpha = 0.13f), onSurfaceVariant = Color(0xFFB4B9CC),
        surfaceContainerLowest = Color(0xFF151A2A), surfaceContainerLow = Color(0xFF1E2337), surfaceContainer = Color(0xFF20253A),
        surfaceContainerHigh = Color(0xFF252B42), surfaceContainerHighest = Color(0xFF2D3450),
        inverseSurface = Color(0xFFF0EEF6), inverseOnSurface = Color(0xFF1F2333), inversePrimary = categoryColor(accentName, false),
        outline = Color(0xFF8990AB), outlineVariant = Color.White.copy(alpha = 0.14f), error = Color(0xFFFF9C92), onError = Color(0xFF0B1210),
    ) else lightColorScheme(
        primary = accent, onPrimary = Color.White, primaryContainer = accent, onPrimaryContainer = Color.White,
        secondaryContainer = accent.copy(alpha = 0.14f), onSecondaryContainer = Color(0xFF1F2333),
        background = Color(0xFFF6F3F4), onBackground = Color(0xFF1F2333), surface = Color.White.copy(alpha = 0.72f), onSurface = Color(0xFF1F2333),
        surfaceVariant = Color(0x1F3A4668), onSurfaceVariant = Color(0xFF555C70),
        surfaceContainerLowest = Color.White, surfaceContainerLow = Color(0xFFFCFAFC), surfaceContainer = Color(0xFFFBF9FC),
        surfaceContainerHigh = Color.White, surfaceContainerHighest = Color(0xFFEDEAF2),
        inverseSurface = Color(0xFF1F2333), inverseOnSurface = Color(0xFFF6F3F4), inversePrimary = categoryColor(accentName, true),
        outline = Color(0xFF7E8497), outlineVariant = Color(0x243A4668), error = Color(0xFFB3261E),
    )
    MaterialTheme(
        colorScheme = colors,
        typography = type,
        shapes = Shapes(extraSmall = RoundedCornerShape(12.dp), small = RoundedCornerShape(10.dp), medium = RoundedCornerShape(16.dp), large = RoundedCornerShape(26.dp), extraLarge = RoundedCornerShape(28.dp)),
        content = { CompositionLocalProvider(LocalContentColor provides colors.onBackground, LocalTextStyle provides type.bodyLarge, content = content) },
    )
}

@Composable
fun isDarkNow() = MaterialTheme.colorScheme.background.luminance() < 0.5f

/** The amber of streaks and warnings. */
@Composable
fun warm() = if (isDarkNow()) Color(0xFFFCD34D) else Color(0xFF92400E)
