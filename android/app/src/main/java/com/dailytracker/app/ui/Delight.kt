package com.dailytracker.app.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/** A glass that fills. A new glass falls in as a drop and sets the water moving, then it settles. */
@Composable
fun WaterGlass(glasses: Int, goal: Int, modifier: Modifier = Modifier) {
    val level by animateFloatAsState((glasses.toFloat() / goal).coerceIn(0f, 1f), spring(dampingRatio = 0.6f, stiffness = Spring.StiffnessVeryLow), label = "level")
    val stir = remember { Animatable(0f) }
    val drop = remember { Animatable(1f) }
    var last by remember { mutableIntStateOf(glasses) }
    LaunchedEffect(glasses) {
        val more = glasses > last
        val changed = glasses != last
        last = glasses
        if (more) { drop.snapTo(0f); drop.animateTo(1f, tween(260)) }
        if (changed) { stir.snapTo(1f); stir.animateTo(0f, tween(2600, easing = LinearEasing)) }
    }
    val rim = MaterialTheme.colorScheme.onSurface
    Canvas(modifier.clearAndSetSemantics {}) {
        val w = size.width
        val h = size.height
        val lip = h * 0.14f
        val shape = Path().apply { moveTo(w * 0.08f, lip); lineTo(w * 0.2f, h * 0.97f); quadraticTo(w * 0.21f, h, w * 0.27f, h); lineTo(w * 0.73f, h); quadraticTo(w * 0.79f, h, w * 0.8f, h * 0.97f); lineTo(w * 0.92f, lip) }
        drawPath(shape, rim, alpha = 0.06f)
        val top = h - (h - lip) * 0.92f * level
        if (level > 0.01f) clipPath(shape) {
            val high = h * 0.035f * stir.value
            fun water(shift: Float) = Path().apply {
                moveTo(0f, h)
                for (i in 0..20) { val x = i / 20f; lineTo(x * w, top + high * sin(x * 2 * PI * 1.4 + (1 - stir.value) * 26 + shift).toFloat()) }
                lineTo(w, h); close()
            }
            drawPath(water(1.6f), Color(0xFF7CC4F5), alpha = 0.45f)
            drawPath(water(0f), Brush.verticalGradient(listOf(Color(0xFF8FD3FF), Color(0xFF3B82C4)), top, h), alpha = 0.92f)
        }
        if (drop.value < 1f) drawCircle(Color(0xFF9ADBFF), w * 0.055f, Offset(w / 2, top * drop.value))
        drawPath(shape, rim, alpha = 0.45f, style = Stroke(1.6.dp.toPx(), cap = StrokeCap.Round))
        drawLine(Color.White, Offset(w * 0.2f, lip + h * 0.1f), Offset(w * 0.255f, h * 0.7f), 2.dp.toPx(), StrokeCap.Round, alpha = 0.35f)
    }
}

private val WEATHER_COLORS = listOf("violet", "sky", "slate", "amber", "teal")

/** Mood as weather, from a storm to a sparkling day. The chosen one grows and takes on its colour. */
@Composable
fun WeatherPicker(label: String, names: List<String>, value: Int?, onPick: (Int) -> Unit) = Row(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    val dark = isDarkNow()
    val c = MaterialTheme.colorScheme
    names.forEachIndexed { i, name ->
        val on = value == i + 1
        val own = categoryColor(WEATHER_COLORS[i], dark)
        val grown by animateFloatAsState(if (on) 1.16f else 1f, spring(dampingRatio = 0.45f, stiffness = 420f), label = "weather")
        val ink by animateColorAsState(if (on) own else c.onSurface, label = "ink")
        val fill by animateColorAsState(if (on) own.copy(alpha = 0.14f) else c.surface, label = "fill")
        val edge by animateColorAsState(if (on) own else c.outlineVariant, label = "edge")
        Column(Modifier.weight(1f).selectable(on, role = Role.RadioButton) { onPick(i + 1) }.semantics { contentDescription = "$label: $name" }, horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.fillMaxWidth().height(48.dp).clip(MaterialTheme.shapes.medium).background(fill).border(1.2.dp, edge, MaterialTheme.shapes.medium), contentAlignment = Alignment.Center) {
                Icon(WEATHER[i], null, Modifier.size(25.dp).graphicsLayer { scaleX = grown; scaleY = grown }, tint = ink)
            }
            Text(name, Modifier.padding(top = 5.dp), style = MaterialTheme.typography.labelSmall, color = if (on) c.onSurface else c.onSurfaceVariant)
        }
    }
}

/** A dial of fine marks with a knob. Drag or tap; it settles on one of the named steps. */
@Composable
fun MarkSlider(label: String, names: List<String>, value: Int?, onPick: (Int) -> Unit) {
    val view = LocalView.current
    val steps = names.size - 1
    var held by remember { mutableStateOf<Float?>(null) }
    val pick by rememberUpdatedState(onPick)
    val rest = ((value ?: ((names.size + 1) / 2)) - 1f) / steps
    val at by animateFloatAsState(held ?: rest, spring(dampingRatio = 0.7f, stiffness = 600f), label = "knob")
    val near = ((held ?: rest) * steps).roundToInt()
    LaunchedEffect(near) { if (held != null) view.tick() }
    val accent = MaterialTheme.colorScheme.primary
    val ink = MaterialTheme.colorScheme.onSurface
    val paper = MaterialTheme.colorScheme.surface
    Column {
        Row { Muted(label, Modifier.weight(1f)); Text(if (value == null && held == null) "Slide to set" else names[near], style = MaterialTheme.typography.titleSmall) }
        Canvas(
            Modifier.fillMaxWidth().height(52.dp)
                .semantics(mergeDescendants = true) {
                    contentDescription = label
                    stateDescription = if (value == null) "Not set" else names[value - 1]
                    progressBarRangeInfo = ProgressBarRangeInfo((value ?: 0).toFloat(), 1f..names.size.toFloat(), steps - 1)
                    setProgress { v -> pick(v.roundToInt().coerceIn(1, names.size)); true }
                }
                .pointerInput(Unit) { detectTapGestures { p -> pick((p.x / size.width * steps).roundToInt().coerceIn(0, steps) + 1) } }
                .pointerInput(Unit) {
                    detectHorizontalDragGestures(
                        onDragStart = { held = (it.x / size.width).coerceIn(0f, 1f) }, onDragCancel = { held = null },
                        onDragEnd = { held?.let { pick((it * steps).roundToInt() + 1) }; held = null },
                    ) { change, _ -> held = (change.position.x / size.width).coerceIn(0f, 1f) }
                },
        ) {
            val edge = 14.dp.toPx()
            val wide = size.width - 2 * edge
            val mid = size.height / 2
            val x = edge + wide * at
            for (i in 0..steps * 5) {
                val m = edge + wide * i / (steps * 5)
                val tall = if (i % 5 == 0) 11.dp.toPx() else 6.dp.toPx()
                drawLine(if (m <= x) accent else ink, Offset(m, mid - tall), Offset(m, mid + tall), 2.dp.toPx(), StrokeCap.Round, alpha = if (m <= x) 0.95f else 0.28f)
            }
            drawCircle(accent.copy(alpha = 0.18f), 17.dp.toPx(), Offset(x, mid))
            drawCircle(accent, 11.dp.toPx(), Offset(x, mid))
            drawCircle(paper, 4.5.dp.toPx(), Offset(x, mid))
        }
    }
}

private class Bit(val x: Float, val up: Float, val side: Float, val turn: Float, val color: Color, val size: Float)

/** A short burst from the middle of the screen. `times` counts up each time there is something to cheer. */
@Composable
fun Confetti(times: Int) {
    val fly = remember { Animatable(1f) }
    var seen by remember { mutableIntStateOf(times) }
    val bits = remember(times) {
        val colors = listOf(0xFF8EA2FF, 0xFF7FE0C3, 0xFFFFB3A1, 0xFFFFE08A, 0xFFE3A6FF).map { Color(it) }
        List(90) { Bit(Random.nextFloat() - 0.5f, 0.7f + Random.nextFloat(), Random.nextFloat() - 0.5f, Random.nextFloat() * 900 - 450, colors.random(), 5f + Random.nextFloat() * 5f) }
    }
    val move = mayMove()
    LaunchedEffect(times) { if (times != seen) { seen = times; if (move) { fly.snapTo(0f); fly.animateTo(1f, tween(1900, easing = LinearEasing)) } } }
    if (fly.value < 1f) Canvas(Modifier.fillMaxSize().clearAndSetSemantics {}) {
        val t = fly.value
        bits.forEach { b ->
            val x = size.width * (0.5f + b.x * 0.35f + b.side * t * 1.3f)
            val y = size.height * (0.62f - b.up * t * 1.15f + 1.35f * t * t)
            rotate(b.turn * t, Offset(x, y)) { drawRect(b.color, Offset(x, y), Size(b.size * density * 0.7f, b.size * density * 0.45f), alpha = (1.2f - t).coerceIn(0f, 1f)) }
        }
    }
}
