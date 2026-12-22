package com.dailytracker.nativeapp.ui

import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay

/**
 * The soft light behind everything. It is still and smooth on purpose: over it, a see-through card
 * already looks like frosted glass, with no blur for the phone to work out.
 */
@Composable
fun Backdrop(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val dark = isDarkNow()
    val base = if (dark) listOf(Color(0xFF1B1D33), Color(0xFF151B2B), Color(0xFF12232A)) else listOf(Color(0xFFF1EDF7), Color(0xFFF7F3EE), Color(0xFFE6F1EF))
    val violet = if (dark) Color(0xFF5B5E9E) else Color(0xFFCFC8EE)
    val teal = if (dark) Color(0xFF3F7F80) else Color(0xFFBCE0DA)
    val strength = if (dark) 0.55f else 0.75f
    Box(modifier.fillMaxSize()) {
        // Painted once at a small size and stretched: it is all soft light, so nothing is lost, and
        // the phone only copies one picture for each frame.
        Spacer(Modifier.matchParentSize().drawWithCache {
            val small = ImageBitmap((size.width / 12).toInt().coerceAtLeast(1), (size.height / 12).toInt().coerceAtLeast(1))
            val area = Size(small.width.toFloat(), small.height.toFloat())
            CanvasDrawScope().draw(this, layoutDirection, Canvas(small), area) {
                drawRect(Brush.verticalGradient(base))
                fun light(color: Color, x: Float, y: Float) = drawRect(Brush.radialGradient(listOf(color.copy(alpha = strength), Color.Transparent), Offset(size.width * x, size.height * y), size.maxDimension * 0.55f))
                light(violet, 0.15f, 0.18f)
                light(teal, 0.95f, 0.72f)
            }
            onDrawBehind { drawImage(small, dstSize = IntSize(size.width.toInt() + 1, size.height.toInt() + 1), filterQuality = FilterQuality.Low) }
        })
        content()
    }
}

/** A frosted card: lighter at the top, with a thin bright edge that fades downwards. */
@Composable
fun Modifier.glass(shape: Shape): Modifier {
    val dark = isDarkNow()
    val fill = if (dark) listOf(Color.White.copy(alpha = 0.13f), Color.White.copy(alpha = 0.06f)) else listOf(Color.White.copy(alpha = 0.82f), Color.White.copy(alpha = 0.58f))
    val edge = if (dark) listOf(Color.White.copy(alpha = 0.30f), Color.White.copy(alpha = 0.06f)) else listOf(Color.White, Color(0x1F2A3350))
    return clip(shape).background(Brush.verticalGradient(fill)).border(1.dp, Brush.verticalGradient(edge), shape)
}

/** False when the person has turned animations off in the phone's settings. */
@Composable
fun mayMove(): Boolean {
    val context = LocalContext.current
    return remember { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
}

/** Seconds since it came on screen, about 30 times a second, and only while the app is in front. */
@Composable
fun gentleClock(): State<Float> {
    val time = remember { mutableFloatStateOf(0f) }
    val owner = LocalLifecycleOwner.current
    if (mayMove()) LaunchedEffect(owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val start = System.nanoTime() - (time.floatValue * 1e9).toLong()
            while (true) { time.floatValue = (System.nanoTime() - start) / 1e9f; delay(33) }
        }
    }
    return time
}

/** Lets a scrolling list melt away at an edge instead of being cut off. */
fun Modifier.fadeOut(top: Boolean = false, bottom: Boolean = false): Modifier = graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
    drawContent()
    fun edge(start: Float, tall: Float, shades: List<Color>) =
        drawRect(Brush.verticalGradient(shades, start, start + tall), Offset(0f, start), Size(size.width, tall), blendMode = BlendMode.DstIn)
    if (top) edge(0f, 12.dp.toPx(), listOf(Color.Transparent, Color.Black))
    if (bottom) 26.dp.toPx().let { edge(size.height - it, it, listOf(Color.Black, Color.Transparent)) }
}
