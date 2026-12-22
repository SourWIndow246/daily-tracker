package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitHorizontalTouchSlopOrCancellation
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailytracker.app.core.DateKey
import com.dailytracker.app.core.date
import com.dailytracker.app.logic.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val WEEKDAY = DateTimeFormatter.ofPattern("EEEE", Locale.UK)
private val DAY_MONTH = DateTimeFormatter.ofPattern("d MMMM", Locale.UK)
private fun paint(c: Int) = Color(c or 0xFF000000.toInt())

/**
 * The day in large type over a landscape that follows the clock and the weather. Drag across it to
 * see the sky at any other time; it springs back to now when let go. A tap wakes the sun or moon,
 * and at night sends a shooting star.
 */
@Composable
fun Island(date: DateKey, isToday: Boolean, weather: Weather?, place: String, offer: Boolean, flowers: List<Flower>, onWeather: () -> Unit, onDismiss: () -> Unit) {
    val now = minutesNow().toFloat()
    val latest by rememberUpdatedState(now)
    val view = LocalView.current
    val scope = rememberCoroutineScope()
    val moves = mayMove()
    val dark = isDarkNow()
    var preview by remember { mutableStateOf<Float?>(null) }
    var held by remember { mutableStateOf(false) }
    var back by remember { mutableStateOf<Job?>(null) }
    var pull by remember { mutableFloatStateOf(0f) }
    val lean by animateFloatAsState(pull, tween(180, easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)), label = "lean")
    val shown = preview ?: now
    val kind = weather?.kind ?: "clear"
    val sky = remember(shown.toInt(), kind) { skyAt(shown.toInt().toFloat()).under(kind) }
    val star = remember { Animatable(1f) }
    var starAt by remember { mutableIntStateOf(0) }
    val birds = remember { Animatable(1f) }
    val woken = remember { Animatable(1f) }
    val slide = remember { Animatable(0f) }

    // When the day changes, the land moves a little the way you went.
    var before by remember { mutableStateOf(date) }
    LaunchedEffect(date) { if (date != before) { val way = if (date > before) 1 else -1; before = date; if (moves) { slide.snapTo(10f * way); slide.animateTo(0f, tween(260, easing = CubicBezierEasing(0.16f, 1f, 0.3f, 1f))) } } }

    suspend fun shoot() { starAt++; star.snapTo(0f); star.animateTo(1f, tween(620, easing = CubicBezierEasing(0.3f, 0.6f, 0.5f, 1f))) }
    val clear = kind == "clear" || kind == "partly-cloudy"
    if (moves && !held) {
        if (sky.stars > 0.9f) LaunchedEffect(Unit) { while (true) { delay(Random.nextLong(15_000, 40_000)); shoot() } }
        if (sky.phase == Phase.day && clear) LaunchedEffect(Unit) { while (true) { delay(Random.nextLong(25_000, 80_000)); birds.snapTo(0f); birds.animateTo(1f, tween(9_000, easing = LinearEasing)) } }
    }

    fun show(minute: Float) {
        if (partOfDay(minute) != partOfDay(preview ?: latest)) view.tick()
        preview = minute
    }
    fun letGo() {
        held = false
        pull = 0f
        val from = preview ?: return
        if (!moves) { preview = null; return }
        back = scope.launch {
            animate(from, from + shortWay(from, latest), animationSpec = spring(dampingRatio = 0.95f, stiffness = 60f, visibilityThreshold = 0.5f)) { v, _ -> preview = wrapMinute(v) }
            preview = null
        }
    }
    val wake = {
        view.tick()
        scope.launch { woken.snapTo(0f); woken.animateTo(1f, tween(600, easing = LinearEasing)) }
        if (moves && sky.stars > 0.5f) scope.launch { shoot() }
    }

    val shape = RoundedCornerShape(20.dp)
    val scrim = paint(sky.scrim)
    Box(
        Modifier.fillMaxWidth().shadow(8.dp, shape, ambientColor = if (dark) Color.Black else Color(0xFF6B5236), spotColor = if (dark) Color.Black else Color(0xFF6B5236)).clip(shape)
            .background(Brush.verticalGradient(listOf(paint(sky.top), paint(sky.bottom))))
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    var over = 0f
                    val drag = awaitHorizontalTouchSlopOrCancellation(down.id) { change, by -> change.consume(); over = by }
                    if (drag == null) {
                        // Let go without moving: a tap. A finger that went up or down is scrolling the page.
                        if (currentEvent.changes.any { it.id == down.id && it.changedToUp() }) wake()
                        return@awaitEachGesture
                    }
                    back?.cancel()
                    val from = preview ?: latest
                    held = true
                    var gone = over
                    try {
                        horizontalDrag(drag.id) { change ->
                            gone += change.position.x - change.previousPosition.x
                            change.consume()
                            show(draggedTo(from, gone, size.width.toFloat()))
                            pull = (gone / (size.width / 2f)).coerceIn(-1f, 1f)
                        }
                    } finally { letGo() }
                }
            },
    ) {
        val picture = Modifier.matchParentSize().semantics {
            contentDescription = "Sky preview"
            stateDescription = "${clockText(shown)}, ${PHASE_WORDS.getValue(sky.phase)}"
            progressBarRangeInfo = ProgressBarRangeInfo(shown, 0f..1439f)
            setProgress { back?.cancel(); preview = it; letGo(); true }
            onClick("Wake the sky") { wake(); true }
        }
        Landscape(sky, shown, kind, held, { lean }, { slide.value }, woken, star, { starAt }, birds, flowers, picture)
        Box(Modifier.matchParentSize().background(Brush.horizontalGradient(0f to scrim, 0.5f to scrim.copy(alpha = 0.97f), 0.96f to scrim.copy(alpha = 0f))))
        if (dark) Box(Modifier.matchParentSize().background(Color(0x4D0A0E10)))
        Crossfade(date, Modifier.fillMaxWidth(0.78f), tween(160), label = "day") { d ->
            Column(Modifier.heightIn(min = 168.dp).padding(16.dp), verticalArrangement = Arrangement.SpaceBetween) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(d.date().format(WEEKDAY), color = paint(sky.muted), style = MaterialTheme.typography.labelLarge)
                    if (!isToday && d == date) Text("Past day", Modifier.clip(CircleShape).background(Color.White.copy(alpha = 0.16f)).padding(horizontal = 8.dp, vertical = 2.dp), color = paint(sky.text), style = MaterialTheme.typography.labelSmall)
                }
                Column {
                    Text(d.date().format(DAY_MONTH), Modifier.semantics { heading() }, color = paint(sky.text), style = MaterialTheme.typography.displaySmall.copy(fontSize = 36.sp, lineHeight = 38.sp, fontWeight = FontWeight.Medium, letterSpacing = (-0.6).sp), maxLines = 1, softWrap = false)
                    Text("${d.date().year}", Modifier.padding(top = 2.dp), color = paint(sky.muted), style = MaterialTheme.typography.labelLarge)
                }
            }
        }
        val chip = Modifier.align(Alignment.TopEnd).padding(12.dp)
        val ink = paint(sky.text)
        AnimatedVisibility(held, chip, fadeIn(tween(140)), fadeOut(tween(90))) {
            Text(clockText(shown), Modifier.clip(CircleShape).background(scrim.copy(alpha = 0.9f)).padding(horizontal = 11.dp, vertical = 5.dp), color = ink, style = MaterialTheme.typography.labelMedium)
        }
        AnimatedVisibility(!held && weather != null, chip, fadeIn(tween(150)), fadeOut(tween(150))) {
            weather?.let { w ->
                Column(
                    Modifier.widthIn(max = 170.dp).clip(RoundedCornerShape(14.dp)).background(scrim.copy(alpha = 0.9f)).clickable(onClickLabel = "Weather settings", onClick = onWeather).padding(horizontal = 11.dp, vertical = 7.dp)
                        .clearAndSetSemantics { contentDescription = "${w.line}, feels like ${Math.round(w.feelsC)}°, $place" },
                    horizontalAlignment = Alignment.End,
                ) {
                    Text(w.line, color = ink, style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold))
                    Text(place.substringBefore(','), color = ink, style = MaterialTheme.typography.labelSmall)
                }
            }
        }
        AnimatedVisibility(!held && weather == null && offer, chip, fadeIn(tween(150)), fadeOut(tween(150))) {
            Row(Modifier.clip(RoundedCornerShape(14.dp)).background(scrim.copy(alpha = 0.9f)), verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.clickable(role = Role.Button, onClick = onWeather).heightIn(min = 40.dp).padding(start = 12.dp, end = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    Icon(Lines.CloudSun, null, Modifier.size(17.dp), tint = ink)
                    Text("Show weather", color = ink, style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold))
                }
                Box(Modifier.size(40.dp).clickable(role = Role.Button, onClick = onDismiss), contentAlignment = Alignment.Center) { Icon(Lines.Close, "Do not offer weather", Modifier.size(14.dp), tint = ink) }
            }
        }
        Box(Modifier.matchParentSize().border(1.dp, Color.White.copy(alpha = if (dark) 0.10f else 0.16f), shape))
    }
}

/** A habit of the day: a bud by the hill that opens when it is done. */
class Flower(val id: String, val color: Color, val open: Boolean)

private val PHASE_WORDS = mapOf(Phase.dawn to "dawn", Phase.day to "daytime", Phase.dusk to "dusk", Phase.night to "night")

// The artwork, on the web app's 600 by 240 canvas (SkyScene.tsx and WeatherLayers.tsx).

private fun path(d: String): Path = PathParser().parsePathString(d).toPath()

private fun pines(base: Float, vararg trees: Pair<Int, Int>) = Path().apply {
    for ((x, tall) in trees) {
        val h = tall.toFloat()
        addRect(androidx.compose.ui.geometry.Rect(x - 1.4f, base - h * 0.12f, x + 1.4f, base))
        for (i in 0..2) {
            val top = base - h + i * h * 0.26f
            val half = h * 0.24f * (0.58f + 0.21f * i)
            moveTo(x.toFloat(), top); lineTo(x + half, top + h * 0.44f); lineTo(x - half, top + h * 0.44f); close()
        }
    }
}

private object Art {
    val ridges = listOf(
        path("M-20 140H0L70 112L120 132L190 92L260 136L330 108L400 138L470 98L540 132L600 112H620V240H-20Z"),
        path("M-20 150H0C70 128 120 118 190 138S310 112 380 132S520 108 600 126H620V240H-20Z"),
        path("M-20 178H0C80 154 150 150 230 168S360 146 440 160S560 150 600 158H620V240H-20Z"),
        path("M-20 206H0C90 190 170 188 260 200S420 182 500 194S580 190 600 192H620V240H-20Z"),
    )
    val near = pines(212f, 318 to 52, 338 to 40, 366 to 58, 390 to 44, 428 to 50, 452 to 38, 486 to 56, 512 to 42, 548 to 54, 572 to 40, 590 to 48)
    val far = pines(176f, 262 to 26, 276 to 20, 404 to 22, 470 to 24, 530 to 20)
    val stars = listOf(
        listOf(344f, 76f, .9f), listOf(434f, 70f, .9f), listOf(464f, 56f, .8f), listOf(592f, 12f, 1f),
        listOf(350f, 24f, 1.3f), listOf(418f, 14f, 1f), listOf(476f, 40f, 1.2f), listOf(548f, 20f, 1.4f), listOf(584f, 58f, 1f),
        listOf(380f, 56f, 1f), listOf(446f, 24f, 1.5f), listOf(512f, 66f, 1f), listOf(566f, 40f, 1.1f),
        listOf(330f, 48f, 1f), listOf(402f, 34f, 1.1f), listOf(494f, 12f, 1f), listOf(536f, 52f, 1.3f),
    )
    val flies = listOf(listOf(334f, 188f, 0f, 6.5f), listOf(404f, 176f, 2.2f, 8f), listOf(470f, 190f, 4.1f, 7f), listOf(540f, 180f, 1.3f, 9f), listOf(574f, 170f, 5.2f, 7.5f))
    val shots = listOf(470f to 22f, 540f to 40f, 420f to 16f)
    val clouds = mapOf(
        "partly-cloudy" to listOf(listOf(320f, 46f, 1.3f), listOf(430f, 80f, 1.1f), listOf(520f, 44f, 1.4f)),
        "cloudy" to listOf(listOf(290f, 36f, 1.7f), listOf(380f, 64f, 1.6f), listOf(470f, 30f, 1.8f), listOf(540f, 74f, 1.5f), listOf(330f, 98f, 1.4f), listOf(500f, 104f, 1.6f)),
        "drizzle" to listOf(listOf(300f, 30f, 1.8f), listOf(400f, 58f, 1.7f), listOf(490f, 26f, 1.9f), listOf(550f, 70f, 1.5f), listOf(340f, 92f, 1.5f)),
        "rain" to listOf(listOf(290f, 26f, 1.9f), listOf(390f, 52f, 1.8f), listOf(480f, 20f, 2f), listOf(550f, 64f, 1.6f), listOf(330f, 86f, 1.6f), listOf(510f, 92f, 1.7f)),
        "snow" to listOf(listOf(300f, 34f, 1.7f), listOf(400f, 60f, 1.6f), listOf(490f, 28f, 1.8f), listOf(550f, 70f, 1.4f)),
        "thunder" to listOf(listOf(280f, 20f, 2.1f), listOf(380f, 46f, 2f), listOf(470f, 14f, 2.2f), listOf(550f, 56f, 1.8f), listOf(320f, 78f, 1.8f), listOf(500f, 84f, 1.9f)),
    )

    class Drop(val x: Float, val at: Float, val takes: Float, val size: Float)
    private fun drops(n: Int, seed: Int, quick: Float, slow: Float) = Random(seed).let { r -> List(n) { Drop(300 + r.nextFloat() * 310, r.nextFloat(), quick + r.nextFloat() * (slow - quick), 0.8f + r.nextFloat() * 0.9f) } }
    val rain = drops(24, 11, 0.7f, 1.05f)
    val drizzle = drops(14, 29, 1.5f, 2.3f)
    val snow = drops(20, 47, 7f, 11.5f)
    val storm = drops(28, 83, 0.55f, 0.85f)
}

@Composable
private fun Landscape(
    sky: Sky, minute: Float, kind: String, held: Boolean, lean: () -> Float, slide: () -> Float,
    woken: Animatable<Float, *>, star: Animatable<Float, *>, starAt: () -> Int, birds: Animatable<Float, *>, flowers: List<Flower>, modifier: Modifier,
) {
    val open = flowers.map { f -> key(f.id) { animateFloatAsState(if (f.open) 1f else 0f, spring(dampingRatio = 0.5f, stiffness = 50f), label = "flower") } }
    val glow = if (kind == "clear" || kind == "partly-cloudy") fireflies(minute) else 0f
    val falling = kind == "rain" || kind == "drizzle" || kind == "snow" || kind == "thunder"
    // Quick only while something quick is moving: drifting clouds need very few pictures.
    val time = gentleClock(if (falling || glow > 0.02f) 33 else if (sky.stars > 0.05f) 80 else 200)
    val body = bodyAt(minute)
    Canvas(modifier) {
        val t = time.value
        val k = maxOf(size.height / 240f, size.width / 600f)
        val nudge = slide().dp.toPx()
        withTransform({ translate(size.width - 600 * k + nudge, size.height - 240 * k); scale(k, k, Offset.Zero) }) {
            Art.stars.forEachIndexed { i, (x, y, r) ->
                val twinkle = if (i < 4) 0.8f else 0.725f + 0.275f * sin(2 * PI * (t + i % 3 * 1.8) / 5.5).toFloat()
                if (sky.stars > 0.02f) drawCircle(Color.White, r, Offset(x, y), alpha = sky.stars * twinkle)
            }
            if (star.value < 1f) Art.shots[starAt() % 3].let { (x, y) ->
                val s = star.value
                val at = Offset(x - 95 * s, y + 42 * s)
                val seen = if (s < 0.15f) s / 0.15f else 1 - (s - 0.15f) / 0.85f
                drawLine(Color.White, at, at + Offset(18f, -8f), 1.2f, StrokeCap.Round, alpha = 0.8f * seen)
                drawCircle(Color.White, 1.7f, at, alpha = seen)
            }
            sunOrMoon(sky, body, seenThrough(kind), woken.value)
            val drift = sin(2 * PI * t / 280).toFloat()
            fun puff(x: Float, y: Float, s: Float) {
                val c = paint(sky.cloud)
                val a = sky.clouds.coerceAtMost(1f)
                drawRoundRect(c, Offset(x, y), Size(64 * s, 9 * s), CornerRadius(4.5f * s), alpha = a)
                drawRoundRect(c, Offset(x + 12 * s, y - 7 * s), Size(34 * s, 11 * s), CornerRadius(5.5f * s), alpha = a)
            }
            puff(352f - 22 * drift, 60f, 1f)
            puff(478f + 18 * drift, 90f, 0.82f)
            Art.clouds[kind]?.forEachIndexed { i, (x, y, s) -> puff(x + (if (i % 2 == 0) -22 else 18) * sin(2 * PI * (t + i * 31) / 280).toFloat(), y, s) }
            if (birds.value < 1f) for (i in 0..1) {
                val b = birds.value
                val x = 640 - 420 * b + 24 * i
                val y = 66 - 9f * i + 8 * sin(b * 6)
                val flap = 3.5f * (0.4f + 0.6f * ((1 + sin(b * 170 + i)) / 2))
                val seen = 0.85f * minOf(1f, b * 10, (1 - b) * 8)
                drawPath(Path().apply { moveTo(x - 5, y); quadraticTo(x - 2.5f, y - flap, x, y); quadraticTo(x + 2.5f, y - flap, x + 5, y) }, paint(sky.tree), seen, Stroke(1.1f, cap = StrokeCap.Round))
            }
            val off = lean()
            fun layer(by: Float, draw: DrawScope.() -> Unit) = translate(left = off * by * 1.6f, block = draw)
            layer(1.5f) { drawPath(Art.ridges[0], paint(sky.ridges[0])) }
            layer(3f) { drawPath(Art.far, paint(sky.tree), 0.55f); drawPath(Art.ridges[1], paint(sky.ridges[1])) }
            layer(5f) { drawPath(Art.ridges[2], paint(sky.ridges[2])); drawPath(Art.near, paint(sky.tree)) }
            if (glow > 0.02f) Art.flies.forEach { (x, y, wait, takes) ->
                val p = (1 - kotlin.math.cos(2 * PI * (t + wait) / takes)).toFloat() / 2
                drawCircle(Color(0xFFFFE9A3), 1.6f, Offset(x + 5 * p, y - 7 * p), alpha = glow * (0.1f + 0.9f * p))
            }
            if (kind == "fog") listOf(Triple(104f, 30f, 0.42f), Triple(140f, 34f, 0.5f), Triple(172f, 30f, 0.38f)).forEachIndexed { i, (y, tall, a) ->
                drawRoundRect(paint(sky.cloud), Offset(-60 + 20 * drift * (if (i == 1) 1 else -1), y), Size(720f, tall), CornerRadius(tall / 2), alpha = a)
            }
            layer(7f) { drawPath(Art.ridges[3], paint(sky.ridges[3])) }
            layer(7f) { flowers.forEachIndexed { i, f -> flower(588f - i * 27f, 232f - i % 3 * 7f, open[i].value, f.color, sky) } }
            if (falling) weatherFalls(kind, t)
        }
    }
}

private fun DrawScope.sunOrMoon(sky: Sky, body: Body, seen: Float, woken: Float) {
    val at = Offset(body.x * 600, body.y * 240)
    val color = paint(sky.body)
    val halo = paint(sky.halo)
    val swell = if (body.sun && woken < 1f) 1 + 0.2f * sin(PI * woken).toFloat() else 1f
    val r = (if (body.sun) 54 else 44) * swell
    drawCircle(Brush.radialGradient(0f to halo.copy(alpha = 0.7f), 0.45f to halo.copy(alpha = 0.22f), 1f to halo.copy(alpha = 0f), center = at, radius = r), r, at, alpha = seen)
    if (body.sun) { drawCircle(color, 14 * swell, at, alpha = seen); return }
    rotate(if (woken < 1f) -11 * sin(woken * 3 * PI).toFloat() * (1 - woken) else 0f, at) {
        drawCircle(color, 13f, at, alpha = seen)
        val mark = Color(0xFFC9C8B4)
        drawCircle(mark, 2.6f, at + Offset(-4f, -3f), alpha = 0.55f * seen)
        drawCircle(mark, 1.8f, at + Offset(4f, 4f), alpha = 0.5f * seen)
        drawCircle(mark, 1.3f, at + Offset(3f, -6f), alpha = 0.45f * seen)
    }
}

private fun DrawScope.weatherFalls(kind: String, t: Float) {
    if (kind == "snow") {
        Art.snow.forEach { d -> val p = (t / d.takes + d.at) % 1; drawCircle(Color.White, d.size + 0.5f, Offset(d.x + 10 * sin(2 * PI * p).toFloat() - 8 * p, -4 + 260 * p), alpha = 0.9f) }
        return
    }
    val (list, long, thick) = when (kind) { "drizzle" -> Triple(Art.drizzle, 7f, 0.9f); "thunder" -> Triple(Art.storm, 15f, 1.2f); else -> Triple(Art.rain, 13f, 1.1f) }
    list.forEach { d -> val p = (t / d.takes + d.at) % 1; val at = Offset(d.x - 60 * p, -long + 270 * p); drawLine(Color(0xFFD6E6F5), at, at + Offset(-long * 0.22f, long), thick, StrokeCap.Round, alpha = if (kind == "drizzle") 0.5f else 0.6f) }
    // One soft flash about every 13 seconds, never a quick flicker.
    val p = t % 13 / 13
    if (kind == "thunder" && p > 0.86f && p < 0.94f) drawRect(Color(0xFFE6EDFF), Offset(-600f, -200f), Size(1400f, 700f), alpha = 0.3f * (if (p < 0.88f) (p - 0.86f) / 0.02f else (0.94f - p) / 0.06f))
}

private fun DrawScope.flower(x: Float, foot: Float, open: Float, color: Color, sky: Sky) {
    val stem = lerp(paint(sky.tree), Color(0xFF7FB08A), 0.45f)
    val head = Offset(x, foot - 13 - 7 * open)
    drawLine(stem, Offset(x, foot), head, 1.5f, StrokeCap.Round)
    val leaf = foot - 6
    drawLine(stem, Offset(x, leaf), Offset(x + 4, leaf - 3.5f), 1.5f, StrokeCap.Round)
    if (open < 0.05f) { drawCircle(lerp(stem, color, 0.5f), 2.2f, head); return }
    for (i in 0..4) { val a = i * 2 * PI / 5 - PI / 2; drawCircle(color, 3.1f * open, head + Offset((kotlin.math.cos(a) * 3.4 * open).toFloat(), (sin(a) * 3.4 * open).toFloat())) }
    drawCircle(Color(0xFFFFF1C2), 1.9f * open, head)
}
