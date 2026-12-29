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
    "teal" to 0xFF56C7B6, "amber" to 0xFFF0BD5E, "rose" to 0xFFF28C9C, "sky" to 0xFF6CB8EC, "lime" to 0xFFA9CF66,
    "violet" to 0xFFB5A8EE, "slate" to 0xFF9DABBF, "orange" to 0xFFF2A469, "emerald" to 0xFF5FC99D, "cyan" to 0xFF5CC5D9,
    "indigo" to 0xFF98A1F4, "fuchsia" to 0xFFDC90E8, "pink" to 0xFFEC92BE, "red" to 0xFFF08A88, "yellow" to 0xFFE5C853,
    "stone" to 0xFFB0AAA3,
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
        secondaryContainer = accent.copy(alpha = 0.20f), onSecondaryContainer = Color(0xFFF1EFEA),
        background = Color(0xFF0D1015), onBackground = Color(0xFFF1EFEA), surface = Color.White.copy(alpha = 0.05f), onSurface = Color(0xFFF1EFEA),
        surfaceVariant = Color.White.copy(alpha = 0.09f), onSurfaceVariant = Color(0xFFA9AFB9),
        surfaceContainerLowest = Color(0xFF0D1015), surfaceContainerLow = Color(0xFF141820), surfaceContainer = Color(0xFF1A1F28),
        surfaceContainerHigh = Color(0xFF212731), surfaceContainerHighest = Color(0xFF2B323E),
        inverseSurface = Color(0xFFF1EFEA), inverseOnSurface = Color(0xFF1F2333), inversePrimary = categoryColor(accentName, false),
        outline = Color(0xFF7D8695), outlineVariant = Color.White.copy(alpha = 0.08f), error = Color(0xFFF29B93), onError = Color(0xFF0B1210),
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
fun warm() = if (isDarkNow()) Color(0xFFF0BD5E) else Color(0xFF92400E)
