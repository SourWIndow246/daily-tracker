@file:OptIn(ExperimentalMaterial3Api::class)

package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.DateKey
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.date
import com.dailytracker.app.core.plusDays
import com.dailytracker.app.core.str
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.*
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

private const val DAYS_BACK = 90
private const val DAYS_AHEAD = 3
private val WEEKDAY = DateTimeFormatter.ofPattern("EEE", Locale.UK)
private val FULL = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.UK)

/** Worked out off the main thread; keeps showing the last answer until the next is ready. */
@Composable
private fun dayOf(data: Snapshot, date: DateKey): Day? =
    produceState<Day?>(null, data, date) { value = withContext(Dispatchers.Default) { Day(data, date) } }.value

@Composable
fun TodayScreen(app: DailyApp, data: Snapshot, open: (String) -> Unit) {
    var today by rememberSaveable { mutableStateOf(todayKey()) }
    var date by rememberSaveable { mutableStateOf(today) }
    var checklist by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val list = rememberLazyListState()
    val view = LocalView.current
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        // A new day since the app was last open: start on it.
        val now = todayKey()
        if (now != today) { today = now; date = now }
    }
    // The forecast is looked at now and then while Today is open; it asks only when one is due.
    LaunchedEffect(Unit) { while (true) { app.weather.refresh(app.ready().settings.weatherLocation); delay(5 * 60_000) } }
    val day = dayOf(data, date)
    val latest by rememberUpdatedState(day)
    var party by remember { mutableStateOf(false) }
    val full = (day?.progress ?: 0f) >= 1f
    LaunchedEffect(day?.date, full, today) {
        if (day != null && day.date == today && app.dayMoment.seen(today, full)) {
            view.tick(true)
            app.say("Day complete. Nicely done.")
            party = true
        }
    }
    val offered by produceState<String?>(null, data, today) { value = withContext(Dispatchers.Default) { recapOffer(data, today) } }
    val weather by app.weather.now.collectAsStateWithLifecycle()
    val offer by app.weather.offer.collectAsStateWithLifecycle()
    val shift = remember { Animatable(0f) }

    BoxWithConstraints(Modifier.fillMaxSize().imePadding()) {
        val wide = constraints.maxWidth.toFloat()
        val earliest = today.plusDays(-DAYS_BACK)
        // The old day leaves the way you swipe, the new one comes in from the other side.
        fun go(to: DateKey) {
            if (to == date || to > today || to < earliest) return
            val way = if (to > date) -1 else 1
            view.tick()
            scope.launch {
                shift.animateTo(way * wide * 0.4f, tween(120, easing = FastOutLinearInEasing))
                date = to
                withTimeoutOrNull(500) { snapshotFlow { latest?.date }.first { it == to } }
                shift.snapTo(-way * wide * 0.25f)
                shift.animateTo(0f, spring(dampingRatio = 0.9f, stiffness = 380f))
            }
        }
        val threshold = with(androidx.compose.ui.platform.LocalDensity.current) { 56.dp.toPx() }
        val drag = rememberDraggableState { by -> scope.launch { shift.snapTo(shift.value + by * if (date == today && shift.value + by < 0) 0.15f else 0.75f) } }
        val cards = day?.let { d -> d.cards.filter { d.has(it) } }.orEmpty()
        LazyColumn(
            Modifier.fillMaxSize().draggable(drag, Orientation.Horizontal, onDragStopped = { speed ->
                val way = if (shift.value > threshold || (speed > 1200 && shift.value > 0)) -1 else if (shift.value < -threshold || (speed < -1200 && shift.value < 0)) 1 else 0
                val to = date.plusDays(way)
                if (way != 0 && to in earliest..today) go(to) else scope.launch { shift.animateTo(0f, spring(dampingRatio = 0.85f, stiffness = 460f)) }
            }),
            list, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item("island") {
                Island(date, date == today, weather, data.settings.weatherLocation?.str("name").orEmpty(), offer && data.settings.weatherLocation == null, { open("Weather") }) { app.weather.dismiss() }
            }
            item("greeting") { Greeting(day, data.settings.name, date, date == today, party, { party = false }) { checklist = true } }
            item("days") { DayStrip(date, today, ::go) }
            if (date == today && offered != null) item("recap") { RecapCard(offered!!, "Last month in a few slides", open) }
            items(cards, { it }) { card ->
                Box(Modifier.animateItem().arriving(app, cards.indexOf(card)).graphicsLayer { translationX = shift.value; alpha = 1f - (abs(shift.value) / (wide * 0.4f)).coerceIn(0f, 1f) }) {
                    // Everything half typed belongs to its own day.
                    if (day != null) key(day.date) { DayCard(app, data, day, card, open) }
                }
            }
            item("edit") {
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    TextButton({ open("Cards") }) {
                        Icon(Lines.Sliders, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("Edit Today", Modifier.padding(start = 8.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
        if (checklist && day != null) FormSheet("Today's checklist", { checklist = false }) { sheet ->
            Muted(day.progressLine)
            Column {
                day.parts.forEach { p ->
                    PressRow({ sheet.close(); scope.launch { list.animateScrollToItem((if (offered != null && date == today) 4 else 3) + cards.indexOf(p.card).coerceAtLeast(0)) } }) {
                        Tick(p.done >= 1, MaterialTheme.colorScheme.primary)
                        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                            Text(p.label, fontWeight = FontWeight.Medium)
                            Muted(if (p.done >= 1) "Done" else if (p.done > 0) "${Math.round(p.done * 100)}% done" else "To do")
                        }
                        Arrow()
                    }
                }
            }
        }
    }
}

@Composable
private fun Greeting(day: Day?, name: String, date: DateKey, isToday: Boolean, celebrate: Boolean, onCelebrated: () -> Unit, onRing: () -> Unit) = Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
    // The last thing for today was done. When the ring is off screen then, it plays as soon as it is back.
    val party = remember { Animatable(1f) }
    val move = mayMove()
    LaunchedEffect(celebrate) {
        if (!celebrate) return@LaunchedEffect
        if (move) { party.snapTo(0f); party.animateTo(1f, tween(900, easing = LinearEasing)) }
        onCelebrated()
    }
    val rise = { ((party.value - 0.5f) / 0.28f).coerceIn(0f, 1f) }
    Column(Modifier.weight(1f).padding(end = 12.dp).graphicsLayer { if (party.value < 1f) { translationY = (1f - rise()) * 4.dp.toPx(); alpha = 0.4f + 0.6f * rise() } }) {
        Text(greeting(LocalTime.now().hour, name), Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall)
        Muted(if (isToday) day?.progressLine ?: " " else "${date.date().format(FULL)} (past day)")
    }
    val percent = "${Math.round((day?.progress ?: 0f) * 100)}%"
    Box(contentAlignment = Alignment.Center) {
    Box(
        Modifier.graphicsLayer { scaleX = 1f + 0.1f * kotlin.math.sin((party.value / 0.5f).coerceIn(0f, 1f) * Math.PI).toFloat(); scaleY = scaleX }.size(66.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onRing).clearAndSetSemantics { contentDescription = "$percent of the day done. Show checklist"; onClick { onRing(); true } },
        contentAlignment = Alignment.Center,
    ) {
        val accent = MaterialTheme.colorScheme.primary
        val track = MaterialTheme.colorScheme.outlineVariant
        val shares = day?.parts.orEmpty().map { p -> key(p.card) { animateFloatAsState(p.done.toFloat(), spring(dampingRatio = 0.8f, stiffness = 120f), label = "part").value } }
        Canvas(Modifier.fillMaxSize()) {
            val thick = 6.5.dp.toPx()
            drawCircle(accent.copy(alpha = 0.10f), size.minDimension / 2 - thick)
            val n = maxOf(1, shares.size)
            val gap = if (n > 1) 15f else 0f
            val slot = 360f / n
            val box = Size(size.width - thick, size.height - thick)
            for (i in 0 until n) {
                val from = -90 + i * slot + gap / 2
                val stroke = Stroke(thick, cap = if (n > 1) StrokeCap.Round else StrokeCap.Butt)
                drawArc(track, from, slot - gap, false, Offset(thick / 2, thick / 2), box, style = stroke)
                shares.getOrNull(i)?.takeIf { it > 0.01f }?.let { drawArc(accent, from, (slot - gap) * it.coerceAtMost(1f), false, Offset(thick / 2, thick / 2), box, style = stroke) }
            }
        }
        Text(percent, style = MaterialTheme.typography.titleMedium.copy(fontSize = 14.sp))
        // A shine across the ring.
        if (party.value < 1f) Canvas(Modifier.matchParentSize()) {
            val t = ((party.value - 0.22f) / 0.55f).coerceIn(0f, 1f)
            val x = size.width * (2.4f * t - 1.2f)
            drawRect(Brush.linearGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.7f), Color.Transparent), Offset(x, 0f), Offset(x + size.width, size.height * 0.25f)), alpha = kotlin.math.sin(t * Math.PI).toFloat())
        }
    }
        Burst({ ((party.value - 0.1f) / 0.6f).coerceIn(0f, 1f) }, listOf(MaterialTheme.colorScheme.primary, categoryColor("emerald", isDarkNow())), 34.dp, 54.dp, Modifier.size(66.dp))
    }
}

/** The days around the chosen one, which sits in the middle. Those to come are shown but cannot be opened. */
@Composable
private fun DayStrip(selected: DateKey, today: DateKey, onPick: (DateKey) -> Unit) = BoxWithConstraints(Modifier.fillMaxWidth()) {
    val each = maxWidth / 7
    val eachPx = constraints.maxWidth / 7
    val first = today.plusDays(-DAYS_BACK)
    val at = daysBetween(first, selected)
    val state = rememberLazyListState(initialFirstVisibleItemIndex = maxOf(0, at - 3))
    val scope = rememberCoroutineScope()
    LaunchedEffect(at) { state.animateScrollToItem(maxOf(0, at - 3)) }
    LazyRow(Modifier.fillMaxWidth(), state) {
        items(DAYS_BACK + DAYS_AHEAD + 1, key = { first.plusDays(it) }) { i ->
            val key = first.plusDays(i)
            val on = key == selected
            val later = key > today
            val c = MaterialTheme.colorScheme
            val lit by animateFloatAsState(if (on) 1f else 0f, spring(dampingRatio = 0.7f, stiffness = 420f), label = "day")
            Column(
                Modifier.width(each).padding(horizontal = 4.dp).clip(MaterialTheme.shapes.medium).selectable(on, enabled = !later, role = Role.Tab) { onPick(key) }.heightIn(min = 50.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Box(Modifier.matchParentSize().graphicsLayer { alpha = lit.coerceIn(0f, 1f); scaleX = 0.8f + 0.2f * lit; scaleY = scaleX }.clip(MaterialTheme.shapes.medium).background(c.primary))
                    Column(Modifier.fillMaxWidth().padding(vertical = 6.dp).alpha(if (later) 0.45f else 1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(key.date().format(WEEKDAY), color = if (on) c.onPrimary else c.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                        Text("${key.date().dayOfMonth}", color = if (on) c.onPrimary else if (key == today) c.primary else c.onSurface, style = MaterialTheme.typography.titleSmall)
                    }
                }
            }
        }
    }
    // Shown once today is out of sight or another day is open.
    val away by remember(selected, today) { derivedStateOf { selected != today || (state.firstVisibleItemIndex * eachPx + state.firstVisibleItemScrollOffset) < (DAYS_BACK - 6) * eachPx } }
    AnimatedVisibility(away, Modifier.align(Alignment.CenterEnd), fadeIn(), fadeOut()) {
        Text(
            "Today", Modifier.paper(CircleShape, 3.dp).clickable(role = Role.Button) { if (selected == today) scope.launch { state.animateScrollToItem(DAYS_BACK - 3) } else onPick(today) }.padding(horizontal = 14.dp, vertical = 11.dp),
            color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium,
        )
    }
}

/** Cards rise in one after another, once, when the app opens. */
@Composable
private fun Modifier.arriving(app: DailyApp, index: Int): Modifier {
    val shown = remember { Animatable(if (app.arrived) 1f else 0f) }
    LaunchedEffect(Unit) { if (shown.value < 1f) { delay(45L * index); shown.animateTo(1f, spring(dampingRatio = 1f, stiffness = 260f)) }; delay(900); app.arrived = true }
    return graphicsLayer { alpha = shown.value.coerceIn(0f, 1f); translationY = (1f - shown.value) * 14.dp.toPx() }
}

/** Cards with nothing to say for the day are left out. */
private fun Day.has(card: String) = when (card) {
    "meds-today" -> hasDoses
    "steps-today" -> steps != null
    "cycle-today" -> cycle != null
    else -> true
}

@Composable
private fun LinkCard(title: String, line: String, icon: androidx.compose.ui.graphics.vector.ImageVector, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().paper().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 13.dp),
    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(13.dp),
) {
    Icon(icon, null, Modifier.size(21.dp), tint = MaterialTheme.colorScheme.primary)
    Column(Modifier.weight(1f)) { Muted(title); Text(line, style = MaterialTheme.typography.titleMedium) }
    Arrow()
}

@Composable
private fun StepsCard(day: Day) = Panel(null) {
    val steps = day.steps ?: 0
    Row(verticalAlignment = Alignment.Bottom) {
        Column(Modifier.weight(1f)) { Muted("Steps"); Text(grouped(steps.toLong()), style = MaterialTheme.typography.headlineSmall) }
        Muted(if (steps >= day.stepsGoal) "Goal reached" else "${grouped((day.stepsGoal - steps).toLong())} to go")
    }
    val p by animateFloatAsState((steps.toFloat() / day.stepsGoal).coerceAtMost(1f), tween(500), label = "steps")
    Bar(p, modifier = Modifier.padding(top = 10.dp))
}

@Composable
private fun DayCard(app: DailyApp, data: Snapshot, day: Day, card: String, open: (String) -> Unit) {
    when (card) {
        "health-mood" -> MoodCard(app, day)
        "habits" -> HabitsCard(app, day, data.settings.habitsCollapsed, open)
        "health-water" -> WaterCard(app, day)
        "tasks-today" -> TasksCard(app, day, open)
        "meds-today" -> dosesFor(data, day.date, todayKey(), minutesNow()).let { d -> Panel("Medicines", side = "${d.count { it.taken }} of ${d.size} taken") { DoseList(app, d, day.date) } }
        "steps-today" -> StepsCard(day)
        "health-sleep" -> SleepCard(app, day)
        "weight-today" -> LinkCard("Weight", day.weighIn?.let { weightText(it.kg, day.weightUnit) } ?: "Not logged yet", Lines.Scale) { open("Weight") }
        "cycle-today" -> LinkCard("Cycle", day.cycle?.let { c -> c.phrase?.let { "Day ${c.day} · $it" } } ?: "Log your period to see predictions", Lines.Calendar) { open("Cycle") }
        "money-spend-today" -> LinkCard("Spent", money(day.spent), Lines.Wallet) { open("Money") }
        "journal-today" -> JournalCard(app, day)
    }
}
