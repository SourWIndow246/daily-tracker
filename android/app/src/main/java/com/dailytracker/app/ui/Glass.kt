package com.dailytracker.app.ui

import android.provider.Settings
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest

/**
 * The soft light behind everything. Over it a see-through card already looks like frosted glass, with
 * no blur for the phone to work out. The two lights glide to a new place when `place` changes (0 to 1)
 * and are still the rest of the time.
 */
@Composable
fun Backdrop(modifier: Modifier = Modifier, place: Float = 0f, content: @Composable BoxScope.() -> Unit) {
    val dark = isDarkNow()
    val base = if (dark) listOf(Color(0xFF1B1D33), Color(0xFF151B2B), Color(0xFF12232A)) else listOf(Color(0xFFF1EDF7), Color(0xFFF7F3EE), Color(0xFFE6F1EF))
    val violet = if (dark) Color(0xFF5B5E9E) else Color(0xFFCFC8EE)
    val teal = if (dark) Color(0xFF3F7F80) else Color(0xFFBCE0DA)
    val strength = if (dark) 0.55f else 0.75f
    val at = animateFloatAsState(place, spring(dampingRatio = 1f, stiffness = 40f), label = "lights")
    Box(modifier.fillMaxSize()) {
        // Painted at a small size and stretched: it is all soft light, so nothing is lost, and the
        // phone only copies one picture for each frame. Two pictures take turns, so the one on
        // screen is never being painted.
        Spacer(Modifier.matchParentSize().drawWithCache {
            val small = List(2) { ImageBitmap((size.width / 12).toInt().coerceAtLeast(1), (size.height / 12).toInt().coerceAtLeast(1)) }
            val area = Size(small[0].width.toFloat(), small[0].height.toFloat())
            var turn = 0
            var painted = Float.NaN
            fun paint(p: Float) = CanvasDrawScope().draw(this, layoutDirection, Canvas(small[turn]), area) {
                drawRect(Brush.verticalGradient(base))
                fun light(color: Color, x: Float, y: Float) = drawRect(Brush.radialGradient(listOf(color.copy(alpha = strength), Color.Transparent), Offset(size.width * x, size.height * y), size.maxDimension * 0.55f))
                light(violet, 0.15f + 0.75f * p, 0.18f + 0.10f * p)
                light(teal, 0.95f - 0.85f * p, 0.72f + 0.08f * p)
            }
            onDrawBehind {
                if (at.value != painted) { turn = 1 - turn; painted = at.value; paint(painted) }
                drawImage(small[turn], dstSize = IntSize(size.width.toInt() + 1, size.height.toInt() + 1), filterQuality = FilterQuality.Low)
            }
        })
        content()
    }
}

/** A frosted card: lighter at the top, with a thin bright edge that fades downwards. */
@Composable
fun Modifier.glass(shape: Shape = MaterialTheme.shapes.large): Modifier {
    val dark = isDarkNow()
    val fill = if (dark) listOf(Color.White.copy(alpha = 0.13f), Color.White.copy(alpha = 0.06f)) else listOf(Color.White.copy(alpha = 0.82f), Color.White.copy(alpha = 0.58f))
    return clip(shape).background(Brush.verticalGradient(fill)).border(1.dp, Brush.verticalGradient(brightEdge(dark)), shape)
}

private fun brightEdge(dark: Boolean) = if (dark) listOf(Color.White.copy(alpha = 0.30f), Color.White.copy(alpha = 0.06f)) else listOf(Color.White, Color(0x1F2A3350))

/** Thicker glass for what floats over other things, so nothing under it can be read through it. */
@Composable
fun Modifier.floating(shape: Shape, lift: Dp = 10.dp): Modifier {
    val dark = isDarkNow()
    val shade = if (dark) Color.Black else Color(0xFF3B3F6B)
    val fill = if (dark) listOf(Color(0xFF2D3450), Color(0xFF242A42)) else listOf(Color.White, Color(0xFFF8F6FC))
    return shadow(lift, shape, clip = false, ambientColor = shade, spotColor = shade).clip(shape).background(Brush.verticalGradient(fill)).border(1.dp, Brush.verticalGradient(brightEdge(dark)), shape)
}

/** Lets a scrolling list melt away at an edge instead of being cut off. */
fun Modifier.fadeEdges(top: Boolean = false, bottom: Boolean = false): Modifier = graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
    drawContent()
    fun edge(start: Float, tall: Float, shades: List<Color>) =
        drawRect(Brush.verticalGradient(shades, start, start + tall), Offset(0f, start), Size(size.width, tall), blendMode = BlendMode.DstIn)
    if (top) edge(0f, 12.dp.toPx(), listOf(Color.Transparent, Color.Black))
    if (bottom) 26.dp.toPx().let { edge(size.height - it, it, listOf(Color.Black, Color.Transparent)) }
}

/** False when the person has turned animations off in the phone's settings. */
@Composable
fun mayMove(): Boolean {
    val context = LocalContext.current
    return remember { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
}

/**
 * Seconds since it came on screen, a tick every `every` milliseconds, and only while the app is in front and `going` holds.
 * All of them tick on one beat, so two that share a multiple redraw in the same picture.
 */
@Composable
fun gentleClock(every: Long, going: () -> Boolean = { true }): State<Float> {
    val time = remember { mutableFloatStateOf(0f) }
    val owner = LocalLifecycleOwner.current
    val on by rememberUpdatedState(going)
    if (mayMove()) LaunchedEffect(owner, every) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            snapshotFlow { on() }.collectLatest { go ->
                val start = System.nanoTime() - (time.floatValue * 1e9).toLong()
                while (go) { time.floatValue = (System.nanoTime() - start) / 1e9f; delay(every - System.nanoTime() / 1_000_000 % every) }
            }
        }
    }
    return time
}
