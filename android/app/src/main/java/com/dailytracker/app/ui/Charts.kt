package com.dailytracker.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.semantics.Role
import com.dailytracker.app.core.plusDays
import com.dailytracker.app.logic.zoomed
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import com.dailytracker.app.core.DateKey
import com.dailytracker.app.logic.daysBetween

class Point(val date: DateKey, val value: Double)

private const val EDGE = 10

/**
 * Values by day, drawn left to right once. Touch or drag to read one. Gaps in the days show as
 * gaps in the spacing, never as zeros. Two fingers zoom in, down to a week; then a drag moves along
 * and two taps show everything again. `smooth` draws a second, stronger line over the first.
 */
@Composable
fun Chart(
    points: List<Point>, color: Color, summary: String, show: (Double) -> String,
    bars: Boolean = false, range: ClosedFloatingPointRange<Double>? = null, smooth: List<Double>? = null, goal: Double? = null,
) {
    if (points.isEmpty()) return
    var picked by remember(points) { mutableStateOf<Int?>(null) }
    val drawn = remember { Animatable(0f) }
    LaunchedEffect(Unit) { drawn.animateTo(1f, tween(500)) }
    val line = MaterialTheme.colorScheme.outlineVariant
    val ink = MaterialTheme.colorScheme.onSurfaceVariant
    val text = rememberTextMeasurer()
    val style = MaterialTheme.typography.labelSmall.copy(color = ink)
    val first = points.first().date
    val days = maxOf(1, daysBetween(first, points.last().date))
    val offsets = remember(points) { points.map { daysBetween(first, it.date) } }
    val whole = 0f..days.toFloat()
    var view by remember(first, days) { mutableStateOf(whole) }
    val close = view != whole
    // Zoomed in, the height follows what is in sight, so small changes can be seen.
    val inSight = if (!close) points else points.filterIndexed { i, _ -> offsets[i] + 1f >= view.start && offsets[i] - 1f <= view.endInclusive }.ifEmpty { points }
    val all = inSight.map { it.value } + listOfNotNull(goal.takeIf { !close || bars })
    val low = range?.start ?: if (bars) 0.0 else all.min()
    val high = range?.endInclusive ?: all.max()
    val pad = if (range != null || bars) 0.0 else maxOf((high - low) * 0.1, 0.5)
    val bottom by animateFloatAsState((low - pad).toFloat(), tween(180), label = "bottom")
    val top by animateFloatAsState((high + pad).toFloat(), tween(180), label = "top")
    val span = (top - bottom).takeIf { it > 0 } ?: 1f

    Column {
        val at = picked?.let(points::getOrNull)
        Row(Modifier.padding(bottom = 6.dp).heightIn(min = 28.dp), verticalAlignment = Alignment.CenterVertically) {
            Muted(if (at == null) "Touch to read a day, pinch to zoom" else "${at.date.long()}: ${show(at.value)}", Modifier.weight(1f))
            if (close) Text("Show all", Modifier.clip(MaterialTheme.shapes.small).clickable(role = Role.Button) { view = whole }.padding(horizontal = 8.dp, vertical = 4.dp), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
        }
        Canvas(
            Modifier.fillMaxWidth().height(170.dp).clipToBounds().semantics { contentDescription = summary }
                .pointerInput(points) {
                    val edge = EDGE.dp.toPx()
                    fun dayAt(x: Float) = view.start + (x - edge) / (size.width - 2 * edge) * (view.endInclusive - view.start)
                    fun days(px: Float) = px / (size.width - 2 * edge) * (view.endInclusive - view.start)
                    fun pick(x: Float) { val day = dayAt(x); picked = offsets.indices.minByOrNull { abs(offsets[it] - day) } }
                    coroutineScope {
                        launch { detectTapGestures(onDoubleTap = { view = whole }) { pick(it.x) } }
                        launch { detectHorizontalDragGestures { change, by -> if (view == whole) pick(change.position.x) else { change.consume(); view = zoomed(view, whole, view.start, 1f, -days(by)) } } }
                        awaitEachGesture {
                            awaitFirstDown(requireUnconsumed = false)
                            do {
                                // Before the page under it can take the two fingers for a scroll.
                                val e = awaitPointerEvent(PointerEventPass.Initial)
                                if (e.changes.count { it.pressed } > 1) {
                                    picked = null
                                    view = zoomed(view, whole, dayAt(e.calculateCentroid(useCurrent = false).x), e.calculateZoom(), -days(e.calculatePan().x))
                                    e.changes.forEach { it.consume() }
                                }
                            } while (e.changes.any { it.pressed })
                        }
                    }
                },
        ) {
            val edge = EDGE.dp.toPx()
            val foot = 18.dp.toPx()
            val tall = size.height - foot
            fun x(i: Int) = if (points.size == 1) size.width / 2 else edge + (offsets[i] - view.start) / (view.endInclusive - view.start) * (size.width - 2 * edge)
            fun y(v: Double) = (tall - (v - bottom) / span * (tall - 6.dp.toPx())).toFloat()
            for (part in 0..2) (tall * part / 2).let { drawLine(line, Offset(0f, it), Offset(size.width, it), 1.dp.toPx()) }
            goal?.let { drawLine(ink, Offset(0f, y(it)), Offset(size.width, y(it)), 1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 10f))) }
            clipRect(right = size.width * drawn.value) {
                if (bars) {
                    val wide = ((size.width - 2 * edge) / (view.endInclusive - view.start + 1) * 0.7f).coerceIn(2.dp.toPx(), 26.dp.toPx())
                    points.forEachIndexed { i, p ->
                        val top = y(p.value)
                        drawRoundRect(Brush.verticalGradient(listOf(color, color.copy(alpha = 0.35f)), top, tall), Offset(x(i) - wide / 2, top), Size(wide, tall - top), CornerRadius(wide * 0.4f), alpha = if (picked == null || picked == i) 1f else 0.45f)
                    }
                } else {
                    fun path(values: List<Double>) = Path().apply { values.forEachIndexed { i, v -> if (i == 0) moveTo(x(i), y(v)) else lineTo(x(i), y(v)) } }
                    val round = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                    drawPath(path(points.map { it.value }), color, alpha = if (smooth == null) 1f else 0.3f, style = round)
                    smooth?.let { drawPath(path(it), color, style = round) }
                    if (inSight.size <= 40) points.forEachIndexed { i, p -> drawCircle(color, 3.dp.toPx(), Offset(x(i), y(p.value)), alpha = if (smooth == null) 1f else 0.5f) }
                }
            }
            picked?.takeIf { it < points.size }?.let { i ->
                drawLine(ink, Offset(x(i), 0f), Offset(x(i), tall), 1.dp.toPx())
                if (!bars) drawCircle(color, 5.dp.toPx(), Offset(x(i), y(points[i].value)))
            }
            val a = text.measure(first.plusDays(view.start.roundToInt()).short(), style)
            drawText(a, topLeft = Offset(0f, size.height - a.size.height))
            if (points.size > 1) text.measure(first.plusDays(view.endInclusive.roundToInt()).short(), style).let { drawText(it, topLeft = Offset(size.width - it.size.width, size.height - it.size.height)) }
        }
    }
}
