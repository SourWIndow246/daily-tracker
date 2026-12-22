package com.dailytracker.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.inset
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.dailytracker.app.logic.Habit
import com.dailytracker.app.logic.MILESTONES
import com.dailytracker.app.logic.medalFor
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

private val GOLD = listOf(Color(0xFFFFE7A3), Color(0xFFE8AA3C), Color(0xFFC57F1C))
private val RIM = Color(0xFFB87316)
private val LIGHT = Color(0xFFFFF1C4)
private val ENGRAVED = Color(0xFF6B3D00)

/** A gold coin turned `turn` radians around its upright axis, with its edge showing as it turns. */
private fun DrawScope.coin(turn: Float, number: TextLayoutResult) {
    val r = size.minDimension * 0.42f
    val across = cos(turn)
    val wide = maxOf(abs(across), 0.02f) * r
    val edge = r * 0.16f * sin(turn)
    val mid = center
    val far = Offset(mid.x + edge / 2, mid.y)
    val near = Offset(mid.x - edge / 2, mid.y)
    fun face(at: Offset, brush: Brush) = drawOval(brush, Offset(at.x - wide, at.y - r), Size(wide * 2, r * 2))
    val rim = Brush.verticalGradient(listOf(Color(0xFFE2A544), RIM, Color(0xFF8C5510)), mid.y - r, mid.y + r)
    face(far, rim)
    drawRect(rim, Offset(minOf(far.x, near.x), mid.y - r), Size(abs(edge), r * 2))
    // The light sweeps over the face as it turns.
    val sweep = near.x + r * (sin(turn * 1f) - 0.35f)
    face(near, Brush.linearGradient(GOLD, Offset(sweep - r * 0.6f, mid.y - r), Offset(sweep + r, mid.y + r)))
    val inner = 0.84f
    drawOval(LIGHT, Offset(near.x - wide * inner, near.y - r * inner), Size(wide * 2 * inner, r * 2 * inner), alpha = 0.85f, style = Stroke(r * 0.05f))
    withTransform({ translate(near.x, near.y); scale(maxOf(abs(across), 0.02f), 1f, Offset.Zero) }) {
        drawText(number, LIGHT.copy(alpha = 0.7f), Offset(-number.size.width / 2f, -number.size.height / 2f + r * 0.03f))
        drawText(number, ENGRAVED, Offset(-number.size.width / 2f, -number.size.height / 2f))
    }
}

@Composable
private fun engraving(days: Int, across: Dp): TextLayoutResult {
    val size = with(androidx.compose.ui.platform.LocalDensity.current) { (across * if (days > 99) 0.27f else 0.34f).toSp() }
    return rememberTextMeasurer().measure("$days", TextStyle(fontFamily = Display, fontWeight = FontWeight.Bold, fontSize = size))
}

/** What was just reached. A new one each time, so reaching the same number twice shows twice. */
class Medal(val days: Int)

/** A coin drops in, turns once and a half, rests a moment and fades. It never takes a touch. */
@Composable
fun MedalDrop(medal: Medal?, onDone: () -> Unit) {
    if (medal == null) return
    val time = remember(medal) { Animatable(0f) }
    val move = mayMove()
    LaunchedEffect(medal) { time.animateTo(2.3f, tween(2300, easing = LinearEasing)); onDone() }
    val number = engraving(medal.days, 190.dp)
    Box(Modifier.fillMaxSize().clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
        Canvas(
            Modifier.offset(y = (-70).dp).size(300.dp).graphicsLayer {
                val t = time.value
                val fall = settle(t / 0.6f)
                alpha = minOf(t / 0.15f, (2.3f - t) / 0.3f).coerceIn(0f, 1f)
                if (move) { translationY = -(1f - fall) * 160.dp.toPx(); scaleX = 0.8f + 0.2f * fall; scaleY = scaleX }
            },
        ) {
            val glow = settle(time.value / 0.9f)
            drawCircle(Brush.radialGradient(listOf(Color(0xFFFFD36B).copy(alpha = 0.45f * glow), Color.Transparent), radius = size.minDimension / 2), size.minDimension / 2)
            inset(55.dp.toPx()) { coin(if (move) (1f - settle(time.value)) * 3f * PI.toFloat() else 0f, number) }
        }
    }
}

private fun settle(t: Float) = 1f - (1f - t.coerceIn(0f, 1f)).let { it * it * it }

/** The medals a habit has earned, and those still to come as empty rings. */
@Composable
fun MedalRow(h: Habit, best: Int) {
    val unit = if (h.perWeek == null) "day" else "week"
    val has = medalFor(best) ?: 0
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
        MILESTONES.filter { it >= 30 }.forEach { n ->
            val left = n - best
            Column(
                Modifier.semantics(mergeDescendants = true) { contentDescription = if (n <= has) "$n-$unit medal, earned" else "$n-$unit medal" },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                val number = engraving(n, 76.dp)
                val line = MaterialTheme.colorScheme.outline
                val fill = MaterialTheme.colorScheme.surfaceVariant
                Canvas(Modifier.size(76.dp)) {
                    if (n <= has) coin(0f, number)
                    else {
                        val r = size.minDimension * 0.42f
                        drawCircle(fill, r)
                        drawCircle(line, r, alpha = 0.6f, style = Stroke(1.5.dp.toPx(), pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(10f, 9f))))
                        drawText(number, line, Offset(center.x - number.size.width / 2f, center.y - number.size.height / 2f))
                    }
                }
                Muted(if (n <= has) "Earned" else "$left to go")
            }
        }
    }
}
