package com.dailytracker.app.ui

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** A habit of the day. */
class Flower(val id: String, val color: Color, val open: Boolean)

/** A flower for each habit along the near hill: a sprout until it is done, then it springs open. They sway while on screen. */
@Composable
fun Flowers(flowers: List<Flower>, bright: Boolean, modifier: Modifier, seen: () -> Boolean) {
    val time = gentleClock(99, seen)
    val growth = flowers.map { f -> key(f.id) { animateFloatAsState(if (f.open) 1f else 0f, spring(dampingRatio = 0.42f, stiffness = Spring.StiffnessVeryLow), label = "flower") } }
    val said = if (flowers.isEmpty()) "" else "${flowers.count { it.open }} of ${flowers.size} habits in bloom"
    Canvas(modifier.clearAndSetSemantics { if (said.isNotEmpty()) contentDescription = said }) { bed(flowers, bright, time.value) { growth[it].value } }
}

/** The flowers along the lower edge at the moment `t`, in seconds; `growth` of each is 0 for a sprout and 1 in bloom. */
internal fun DrawScope.bed(flowers: List<Flower>, bright: Boolean, t: Float, tall: Float = 58.dp.toPx(), growth: (Int) -> Float) = flowers.forEachIndexed { i, f ->
    val x = size.width * (i + 0.5f) / flowers.size
    flower(Offset(x, size.height - (9 + 4 * sin(i * 2.1f)).dp.toPx()), tall, growth(i), f.color, i % 3, sin(t * 0.8f + i) * 2.5f, bright)
}

/** `growth` may spring a little past 1. */
private fun DrawScope.flower(foot: Offset, tall: Float, growth: Float, color: Color, kind: Int, lean: Float, bright: Boolean) {
    val g = growth.coerceAtLeast(0f)
    val height = tall * (0.34f + 0.66f * g)
    val green = if (bright) Color(0xFF9BD8A8) else Color(0xFF4E9B7E)
    rotate(lean, foot) {
        val head = foot - Offset(0f, height)
        drawLine(green, foot, head, 2.dp.toPx(), StrokeCap.Round)
        for (side in listOf(-1f, 1f)) rotate(side * 48f, foot - Offset(0f, height * 0.35f)) {
            drawOval(green, foot - Offset(tall * 0.035f, height * 0.35f + tall * 0.2f), Size(tall * 0.07f, tall * 0.2f))
        }
        if (g < 0.05f) { drawCircle(lerp(green, color, 0.35f), tall * 0.045f, head); return@rotate }
        val r = tall * 0.17f * g
        drawCircle(Brush.radialGradient(listOf(color.copy(alpha = if (bright) 0.25f else 0.45f), Color.Transparent), head, r * 3), r * 3, head)
        when (kind) {
            0 -> {
                for (i in 0..5) { val a = i * PI / 3 + g * 0.6; drawCircle(color, r * 0.62f, head + Offset((cos(a) * r * 0.75f).toFloat(), (sin(a) * r * 0.75f).toFloat())) }
                drawCircle(Color(0xFFFFE7A3), r * 0.45f, head)
            }
            1 -> for (side in listOf(-24f, 24f, 0f)) rotate(side * g, head + Offset(0f, r)) {
                drawOval(lerp(color, Color.White, if (side == 0f) 0.22f else 0f), head - Offset(r * 0.5f, r * 1.1f), Size(r, r * 2.1f))
            }
            else -> for (i in 0..5) drawCircle(lerp(color, Color.White, i * 0.06f), r * (0.5f - i * 0.05f), head + Offset(if (i % 2 == 0) -r * 0.28f else r * 0.28f, r * (0.7f - i * 0.42f)))
        }
    }
}
