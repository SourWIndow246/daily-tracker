package com.dailytracker.app.ui

import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.view.Surface
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.launch

/** The old app's ease-out. */
val EaseOut = CubicBezierEasing(0.16f, 1f, 0.3f, 1f)

/**
 * One choice out of a few, side by side (src/ui/Scale.tsx). Nothing is filled until one is chosen;
 * then the fill slides between them. Shows `icons`, or numbers without them; `names` are read out.
 */
@Composable
fun Scale(label: String, names: List<String>, value: Int?, modifier: Modifier = Modifier, icons: List<ImageVector>? = null, onPick: (Int) -> Unit) {
    val c = MaterialTheme.colorScheme
    val at = remember { Animatable(((value ?: 1) - 1).toFloat()) }
    var was by remember { mutableStateOf(value) }
    LaunchedEffect(value) {
        val to = (value ?: return@LaunchedEffect run { was = null }) - 1f
        // The first choice appears in place; later ones slide.
        if (was == null) at.snapTo(to) else at.animateTo(to, spring(dampingRatio = 0.8f, stiffness = 460f))
        was = value
    }
    val filled by animateFloatAsState(if (value == null) 0f else 1f, tween(150), label = "filled")
    val gap = 8.dp
    Row(
        modifier.fillMaxWidth().drawBehind {
            val each = (size.width - gap.toPx() * (names.size - 1)) / names.size
            val round = CornerRadius(12.dp.toPx())
            val line = 1.dp.toPx()
            fun left(i: Float) = i * (each + gap.toPx())
            names.indices.forEach { i ->
                drawRoundRect(c.surface, Offset(left(i.toFloat()), 0f), Size(each, size.height), round)
                drawRoundRect(c.outline, Offset(left(i.toFloat()) + line / 2, line / 2), Size(each - line, size.height - line), round, alpha = 0.6f, style = Stroke(line))
            }
            if (filled > 0f) drawRoundRect(c.primary, Offset(left(at.value), 0f), Size(each, size.height), round, alpha = filled)
        }.selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(gap),
    ) {
        names.forEachIndexed { i, name ->
            val on = value == i + 1
            val ink by animateColorAsState(if (on) c.onPrimary else c.onSurface, tween(150), label = "ink")
            Box(
                Modifier.weight(1f).height(46.dp).clip(MaterialTheme.shapes.medium).selectable(on, role = Role.RadioButton) { onPick(i + 1) }.semantics { contentDescription = "$label: $name" },
                contentAlignment = Alignment.Center,
            ) {
                if (icons != null) Icon(icons[i], null, Modifier.size(24.dp), tint = ink)
                else Text("${i + 1}", Modifier.clearAndSetSemantics {}, color = ink, fontWeight = FontWeight.Medium)
            }
        }
    }
}

private fun noise(n: Int) = (sin(n * 12.9898) * 43758.5453).let { it - kotlin.math.floor(it) }.toFloat()

/** A ring of dots that flies out once from the middle (src/ui/Burst.tsx). `done` runs from 0 to 1. */
@Composable
fun Burst(done: () -> Float, colors: List<Color>, from: Dp, to: Dp, modifier: Modifier = Modifier, count: Int = 12) = Canvas(modifier.clearAndSetSemantics {}) {
    val t = done()
    if (t <= 0f || t >= 1f) return@Canvas
    for (i in 0 until count) {
        val angle = i * 2 * PI / count + (noise(i + 1) - 0.5) * 16 * PI / 180
        val far = (from.toPx() + noise(i + 101) * (to - from).toPx()) * t
        drawCircle(colors[i % colors.size], 3.dp.toPx() * (1f - 0.6f * t), center + Offset((cos(angle) * far).toFloat(), (sin(angle) * far).toFloat()), alpha = 1f - t)
    }
}

/** A number whose digits roll over to the new ones, like a counter. Words, and very large text, simply change. */
@Composable
fun Rolling(text: String, modifier: Modifier = Modifier, color: Color = LocalContentColor.current, style: TextStyle = LocalTextStyle.current) {
    if (text.length > 14 || text.none(Char::isDigit) || LocalDensity.current.fontScale > 1.3f || !mayMove()) return Text(text, modifier, color = color, style = style)
    Row(modifier.clearAndSetSemantics { this.text = AnnotatedString(text) }) {
        text.forEachIndexed { i, now ->
            // Counted from the end, so the units stay the units when a number grows longer.
            key(text.length - i) {
                AnimatedContent(now, transitionSpec = {
                    val way = if (targetState > initialState) 1 else -1
                    val roll = spring<IntOffset>(dampingRatio = 0.75f, stiffness = 260f)
                    (slideInVertically(roll) { it * way } + fadeIn(tween(120))) togetherWith (slideOutVertically(roll) { -it * way } + fadeOut(tween(160)))
                }, label = "digit") { Text("$it", color = color, style = style) }
            }
        }
    }
}

/** Which way is down, as the slope the water in the glass takes: 0 when the phone is upright. Listens only while in front. */
@Composable
private fun slope(): State<Float> {
    val lies = remember { Animatable(0f) }
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val view = LocalView.current
    if (mayMove() && LocalFront.current) LaunchedEffect(owner) {
        val sensors = context.getSystemService(SensorManager::class.java) ?: return@LaunchedEffect
        val sensor = sensors.getDefaultSensor(Sensor.TYPE_GRAVITY) ?: sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return@LaunchedEffect
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val ear = object : SensorEventListener {
                override fun onSensorChanged(e: SensorEvent) {
                    val to = if (view.display?.rotation == Surface.ROTATION_0) (e.values[0] / 9.81f * 0.75f).coerceIn(-0.45f, 0.45f) else 0f
                    // It swings past and settles, as water does. A steady hand moves nothing.
                    if (abs(to - lies.targetValue) > 0.025f) launch { lies.animateTo(to, spring(dampingRatio = 0.28f, stiffness = 70f)) }
                }
                override fun onAccuracyChanged(s: Sensor?, accuracy: Int) = Unit
            }
            sensors.registerListener(ear, sensor, SensorManager.SENSOR_DELAY_UI)
            try { awaitCancellation() } finally { sensors.unregisterListener(ear) }
        }
    }
    return lies.asState()
}

/** A glass that fills. A new glass falls in as a drop, splashes and sets the water moving; tilting the phone tips it. */
@Composable
fun WaterGlass(glasses: Int, goal: Int, modifier: Modifier = Modifier) {
    val level by animateFloatAsState((glasses.toFloat() / goal).coerceIn(0f, 1f), spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessVeryLow), label = "level")
    val stir = remember { Animatable(0f) }
    val drop = remember { Animatable(1f) }
    val splash = remember { Animatable(1f) }
    val tip by slope()
    var last by remember { mutableIntStateOf(glasses) }
    LaunchedEffect(glasses) {
        val more = glasses > last
        val changed = glasses != last
        last = glasses
        if (more) { drop.snapTo(0f); drop.animateTo(1f, tween(240, easing = FastOutLinearInEasing)); launch { splash.snapTo(0f); splash.animateTo(1f, tween(620, easing = LinearEasing)) } }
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
            val high = h * 0.045f * stir.value
            // Little water cannot lean far.
            val lean = tip * w * (level * 2f).coerceAtMost(1f)
            fun water(shift: Float) = Path().apply {
                moveTo(0f, h)
                for (i in 0..20) { val x = i / 20f; lineTo(x * w, top + lean * (x - 0.5f) + high * sin(x * 2 * PI * 1.4 + (1 - stir.value) * 26 + shift).toFloat()) }
                lineTo(w, h); close()
            }
            drawPath(water(1.6f), Color(0xFF7CC4F5), alpha = 0.45f)
            drawPath(water(0f), Brush.verticalGradient(listOf(Color(0xFF8FD3FF), Color(0xFF3B82C4)), top, h), alpha = 0.92f)
        }
        if (drop.value < 1f) drawOval(Color(0xFF9ADBFF), Offset(w * 0.45f, top * drop.value - w * 0.08f), Size(w * 0.1f, w * 0.15f))
        if (splash.value < 1f) for (i in 0..6) {
            val t = splash.value
            val side = (i - 3) / 3f
            drawCircle(Color(0xFF7CC4F5), w * 0.032f * (1f - 0.5f * t), Offset(w / 2 + side * w * 0.42f * t, top - h * (0.34f + 0.12f * (i % 3)) * 4 * t * (1 - t) * 0.8f), alpha = 1f - t)
        }
        drawPath(shape, rim, alpha = 0.45f, style = Stroke(1.6.dp.toPx(), cap = StrokeCap.Round))
        drawLine(Color.White, Offset(w * 0.2f, lip + h * 0.1f), Offset(w * 0.255f, h * 0.7f), 2.dp.toPx(), StrokeCap.Round, alpha = 0.35f)
    }
}

internal val WEATHER_COLORS = listOf("violet", "sky", "slate", "amber", "teal")

/** Mood as weather, from a storm to a sparkling day. The chosen one grows, takes on its colour and does what its weather does. */
@Composable
fun WeatherPicker(label: String, names: List<String>, value: Int?, onPick: (Int) -> Unit) = Row(Modifier.fillMaxWidth().selectableGroup()) {
    val dark = isDarkNow()
    names.forEachIndexed { i, name ->
        val on = value == i + 1
        val color = categoryColor(WEATHER_COLORS[i], dark)
        val grown by animateFloatAsState(if (on) 1.3f else if (value == null) 1f else 0.92f, spring(dampingRatio = 0.45f, stiffness = 380f), label = "weather")
        val ink by animateColorAsState(if (on) color else MaterialTheme.colorScheme.onSurfaceVariant, label = "ink")
        val play = remember { Animatable(1f) }
        var was by remember { mutableStateOf(on) }
        LaunchedEffect(on) { val now = on && !was; was = on; if (now) { play.snapTo(0f); play.animateTo(1f, tween(760, easing = LinearEasing)) } }
        Column(
            Modifier.weight(1f).clip(MaterialTheme.shapes.medium).selectable(on, role = Role.RadioButton) { onPick(i + 1) }.padding(vertical = 8.dp).semantics { contentDescription = "$label: $name" },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(WEATHER[i], null, Modifier.size(32.dp).graphicsLayer {
                    scaleX = grown; scaleY = grown
                    val t = play.value
                    val fades = 1f - t
                    if (t < 1f) when (i) {
                        0 -> { translationX = sin(t * 9 * PI).toFloat() * 4.dp.toPx() * fades; rotationZ = sin(t * 7 * PI).toFloat() * 9 * fades }
                        1 -> translationY = abs(sin(t * 3 * PI)).toFloat() * 7.dp.toPx() * fades
                        2 -> translationX = sin(t * 2 * PI).toFloat() * 9.dp.toPx() * fades
                        3 -> rotationZ = EaseOut.transform(t) * 180f
                        else -> { rotationZ = sin(t * 4 * PI).toFloat() * 22 * fades; scaleX = grown * (1f + 0.25f * sin(t * PI).toFloat()); scaleY = scaleX }
                    }
                }, tint = ink)
                Burst({ play.value }, listOf(color), 20.dp, 40.dp, Modifier.size(32.dp), count = 10)
            }
            Text(name, Modifier.padding(top = 10.dp).clearAndSetSemantics {}, style = MaterialTheme.typography.labelSmall, color = if (on) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** A dial of fine marks with a glowing knob. Drag or tap; it settles on one of the named steps. */
@Composable
fun MarkSlider(label: String, names: List<String>, value: Int?, onPick: (Int) -> Unit) {
    val view = LocalView.current
    val steps = names.size - 1
    var held by remember { mutableStateOf<Float?>(null) }
    val pick by rememberUpdatedState(onPick)
    val rest = ((value ?: ((names.size + 1) / 2)) - 1f) / steps
    val at by animateFloatAsState(held ?: rest, spring(dampingRatio = 0.6f, stiffness = 520f), label = "knob")
    val big by animateFloatAsState(if (held != null) 1.35f else 1f, spring(dampingRatio = 0.5f, stiffness = 500f), label = "big")
    val near = ((held ?: rest) * steps).roundToInt()
    LaunchedEffect(near) { if (held != null) view.tick() }
    val accent = MaterialTheme.colorScheme.primary
    val ink = MaterialTheme.colorScheme.onSurface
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
                    ) { change, _ -> change.consume(); held = (change.position.x / size.width).coerceIn(0f, 1f) }
                },
        ) {
            val edge = 14.dp.toPx()
            val wide = size.width - 2 * edge
            val mid = size.height / 2
            val x = edge + wide * at
            for (i in 0..steps * 5) {
                val m = edge + wide * i / (steps * 5)
                // The marks rise around the knob as it passes.
                val close = (1f - abs(m - x) / 34.dp.toPx()).coerceIn(0f, 1f)
                val tall = (if (i % 5 == 0) 10.dp.toPx() else 5.dp.toPx()) + 7.dp.toPx() * close * close
                drawLine(if (m <= x) accent else ink, Offset(m, mid - tall), Offset(m, mid + tall), 2.dp.toPx(), StrokeCap.Round, alpha = if (m <= x) 0.95f else 0.28f)
            }
            drawCircle(Brush.radialGradient(listOf(accent.copy(alpha = 0.55f), Color.Transparent), Offset(x, mid), 26.dp.toPx() * big), 26.dp.toPx() * big, Offset(x, mid))
            drawCircle(Color.White, 11.dp.toPx() * big, Offset(x, mid))
            drawCircle(accent, 11.dp.toPx() * big, Offset(x, mid), style = Stroke(1.5.dp.toPx()), alpha = 0.6f)
        }
    }
}

private class Bit(val x: Float, val up: Float, val side: Float, val turn: Float, val color: Color, val size: Float, val round: Boolean)

/** A burst out of the island. `times` counts up each time there is something to cheer. */
@Composable
fun Confetti(times: Int) {
    val fly = remember { Animatable(1f) }
    var seen by remember { mutableIntStateOf(times) }
    val bits = remember(times) {
        val colors = listOf(0xFF8EA2FF, 0xFF7FE0C3, 0xFFFFB3A1, 0xFFFFE08A, 0xFFE3A6FF).map { Color(it) }
        List(110) { Bit(Random.nextFloat() - 0.5f, 0.75f + Random.nextFloat(), Random.nextFloat() - 0.5f, Random.nextFloat() * 1100 - 550, colors.random(), 5f + Random.nextFloat() * 6f, it % 4 == 0) }
    }
    val move = mayMove()
    LaunchedEffect(times) { if (times != seen) { seen = times; if (move) { fly.snapTo(0f); fly.animateTo(1f, tween(2300, easing = LinearEasing)) } } }
    if (fly.value < 1f) Canvas(Modifier.fillMaxSize().clearAndSetSemantics {}) {
        val t = fly.value
        // Out fast, then the air holds it and it flutters down.
        val out = 1f - (1f - t) * (1f - t) * (1f - t)
        bits.forEach { b ->
            val x = size.width * (0.5f + b.x * 0.12f + b.side * out * 1.35f + 0.02f * sin(t * 14 + b.turn))
            val y = size.height * (0.93f - b.up * out * 0.72f + 0.75f * t * t)
            val seenNow = ((1f - t) * 3.5f).coerceIn(0f, 1f)
            if (b.round) drawCircle(b.color, b.size * density * 0.3f, Offset(x, y), alpha = seenNow)
            // Its width comes and goes as it tumbles.
            else rotate(b.turn * t, Offset(x, y)) { val wide = b.size * density * 0.8f * abs(kotlin.math.cos(t * 11 + b.turn)); drawRect(b.color, Offset(x - wide / 2, y), Size(wide, b.size * density * 0.5f), alpha = seenNow) }
        }
    }
}
