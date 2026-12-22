package com.dailytracker.nativeapp.ui

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import com.dailytracker.nativeapp.logic.Sky
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/** One flower in the garden: a habit of the day. */
class Flower(val id: String, val color: Color, val open: Boolean)

private class Star(val x: Float, val y: Float, val size: Float, val phase: Float)
private val STARS = Random(7).let { r -> List(34) { Star(r.nextFloat(), r.nextFloat() * 0.6f, 0.6f + r.nextFloat(), r.nextFloat() * 6f) } }

private fun mix(night: Long, day: Long, glow: Long, sky: Sky) = lerp(lerp(Color(night), Color(day), sky.light), Color(glow), sky.glow.coerceAtMost(1f) * 0.85f)

/** Hills under the real time's sky, with a flower for each habit that opens when it is done. */
@Composable
fun Garden(sky: Sky, flowers: List<Flower>, modifier: Modifier) {
    val time = gentleClock()
    val growth = flowers.map { f ->
        key(f.id) {
            val g by animateFloatAsState(if (f.open) 1f else 0f, spring(dampingRatio = 0.5f, stiffness = Spring.StiffnessVeryLow), label = "flower")
            g
        }
    }
    val said = if (flowers.isEmpty()) "" else "${flowers.count { it.open }} of ${flowers.size} habits in bloom"
    Canvas(modifier.clearAndSetSemantics { contentDescription = said }) {
        val t = time.value
        val w = size.width
        val h = size.height
        drawRect(Brush.verticalGradient(listOf(mix(0xFF17184A, 0xFF7DB9E4, 0xFF8E86C8, sky), mix(0xFF3A3478, 0xFFBFE0EE, 0xFFF2A98F, sky), mix(0xFF6A5796, 0xFFE9F3EC, 0xFFFFD0A0, sky)), endY = h * 0.8f))
        val dark = 1f - sky.light
        if (dark > 0.05f) STARS.forEach { s ->
            drawCircle(Color.White, s.size * density, Offset(s.x * w, s.y * h), alpha = dark * (0.45f + 0.4f * sin(t * 0.9f + s.phase)))
        }
        // Low across the sky, so it never passes behind the greeting.
        fun body(across: Float, color: Color, r: Float, halo: Float) {
            val at = Offset(w * (0.08f + 0.84f * across), h * (0.70f - 0.16f * sin(PI * across).toFloat()))
            drawCircle(Brush.radialGradient(listOf(color.copy(alpha = halo), Color.Transparent), at, r * 5), r * 5, at)
            drawCircle(color, r, at)
        }
        sky.moon?.let { body(it, Color(0xFFF4F1E4), h * 0.075f, 0.28f * dark) }
        sky.sun?.let { body(it, Color(0xFFFFE08A), h * 0.09f, 0.5f) }
        for (i in 0..1) {
            val x = ((0.2f + i * 0.5f + t * 0.004f * (i + 1)) % 1.3f - 0.15f) * w
            cloud(Offset(x, h * (0.46f + 0.08f * i)), h * 0.05f, Color.White.copy(alpha = 0.10f + 0.5f * sky.light))
        }
        hill(0.66f, 0.05f, 1.3f, 0.4f, mix(0xFF4A3F7E, 0xFFA9CDB6, 0xFFC9A0A8, sky))
        hill(0.75f, 0.04f, 1.8f, 2.1f, mix(0xFF2F2F63, 0xFF86B896, 0xFF9C8FA0, sky))
        hill(0.85f, 0.025f, 1.2f, 3.6f, mix(0xFF1D2A46, 0xFF5E9C78, 0xFF6F8578, sky))
        flowers.forEachIndexed { i, f ->
            val x = w * (i + 0.5f) / flowers.size
            val ground = h * (0.86f + 0.025f * sin(x / w * 2 * PI * 1.2 + 3.6).toFloat()) + h * 0.05f
            flower(Offset(x, ground), h * 0.33f, growth[i], f.color, i % 3, sin(t * 0.8f + i) * 2.5f, sky.light)
        }
    }
}

private fun DrawScope.hill(top: Float, rise: Float, waves: Float, shift: Float, color: Color) {
    val path = Path().apply {
        moveTo(0f, size.height)
        for (i in 0..24) { val x = i / 24f; lineTo(x * size.width, size.height * (top + rise * sin(x * 2 * PI * waves + shift).toFloat())) }
        lineTo(size.width, size.height)
        close()
    }
    drawPath(path, color)
}

private fun DrawScope.cloud(at: Offset, r: Float, color: Color) {
    // One shape, so see-through circles do not show where they overlap.
    val path = Path()
    for ((x, y, big) in listOf(Triple(0f, 0f, 1f), Triple(1.2f, -0.35f, 1.35f), Triple(2.5f, 0f, 1f))) path.addOval(Rect(at + Offset(r * x, r * y), r * big))
    drawPath(path, color)
}

/** A sprout when closed, a full flower when open. `growth` may spring a little past 1. */
private fun DrawScope.flower(foot: Offset, tall: Float, growth: Float, color: Color, kind: Int, lean: Float, light: Float) {
    val g = growth.coerceAtLeast(0f)
    val height = tall * (0.34f + 0.66f * g)
    val green = lerp(Color(0xFF4E9B7E), Color(0xFF3F8F5B), light)
    rotate(lean, foot) {
        val head = foot - Offset(0f, height)
        drawLine(green, foot, head, 2.2f * density, StrokeCap.Round)
        for (side in listOf(-1f, 1f)) rotate(side * 48f, foot - Offset(0f, height * 0.35f)) {
            drawOval(green, foot - Offset(tall * 0.035f, height * 0.35f + tall * 0.2f), Size(tall * 0.07f, tall * 0.2f))
        }
        if (g < 0.05f) { drawCircle(lerp(green, color, 0.35f), tall * 0.045f, head); return@rotate }
        val r = tall * 0.17f * g
        drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.45f * (1 - light * 0.6f)), Color.Transparent), head, r * 3), r * 3, head)
        when (kind) {
            0 -> {
                for (i in 0..5) { val a = i * PI / 3; drawCircle(color, r * 0.62f, head + Offset((cos(a) * r * 0.75f).toFloat(), (sin(a) * r * 0.75f).toFloat())) }
                drawCircle(Color(0xFFFFE7A3), r * 0.45f, head)
            }
            1 -> {
                for (side in listOf(-24f, 24f, 0f)) rotate(side, head + Offset(0f, r)) {
                    drawOval(lerp(color, Color.White, if (side == 0f) 0.22f else 0f), head - Offset(r * 0.5f, r * 1.1f), Size(r, r * 2.1f))
                }
            }
            else -> for (i in 0..5) drawCircle(lerp(color, Color.White, i * 0.06f), r * (0.5f - i * 0.05f), head + Offset(if (i % 2 == 0) -r * 0.28f else r * 0.28f, r * (0.7f - i * 0.42f)))
        }
    }
}
