package com.dailytracker.nativeapp.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.DateKey
import com.dailytracker.nativeapp.core.Snapshot
import com.dailytracker.nativeapp.core.date
import com.dailytracker.nativeapp.core.plusDays
import com.dailytracker.nativeapp.core.todayKey
import com.dailytracker.nativeapp.logic.*
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Today and the 90 days before it, one page each. */
private const val DAYS = 91
private val WEEKDAY = DateTimeFormatter.ofPattern("EEE", Locale.UK)
private val FULL = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.UK)

/** Worked out off the main thread; keeps showing the last answer until the next is ready. */
@Composable
private fun dayOf(data: Snapshot, date: DateKey): Day? =
    produceState<Day?>(null, data, date) { value = withContext(Dispatchers.Default) { Day(data, date) } }.value

@Composable
fun TodayScreen(app: DailyApp, data: Snapshot, open: (String) -> Unit) {
    var today by rememberSaveable { mutableStateOf(todayKey()) }
    val pager = rememberPagerState(initialPage = DAYS - 1) { DAYS }
    val scope = rememberCoroutineScope()
    fun dateAt(page: Int) = today.plusDays(page - (DAYS - 1))
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        // A new day since the app was last open: start on it.
        val now = todayKey()
        if (now != today) { today = now; scope.launch { pager.scrollToPage(DAYS - 1) } }
    }
    val date = dateAt(pager.currentPage)

    Column(Modifier.fillMaxSize().imePadding()) {
        Header(dayOf(data, date), data.settings.name, date, date == today)
        DateStrip(pager.targetPage, ::dateAt) { page -> scope.launch { pager.animateScrollToPage(page) } }
        // The page itself follows the finger; the platform handles flings and overscroll.
        HorizontalPager(pager, Modifier.weight(1f), beyondViewportPageCount = 1, key = { dateAt(it) }, verticalAlignment = Alignment.Top) { page ->
            val day = dayOf(data, dateAt(page))
            if (day != null) DayCards(app, data, day, open)
        }
    }
}

@Composable
private fun Header(day: Day?, name: String, date: DateKey, isToday: Boolean) {
    val sky = skyAt(minutesNow())
    val dark = isDarkNow()
    val flowers = day?.habits.orEmpty().filter { !it.resting }.take(9).map { Flower(it.habit.id, categoryColor(it.habit.color, dark || sky.light < 0.5f), it.done) }
    // Dark words by day, light ones by night, over a soft wash so they always read.
    val ink by animateColorAsState(if (sky.light > 0.5f) Color(0xFF1C2742) else Color.White, label = "ink")
    val wash = if (sky.light > 0.5f) Color.White else Color(0xFF14153A)
    Box(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 8.dp).height(206.dp).glass(MaterialTheme.shapes.large)) {
        // Its own layer, so its gentle movement repaints nothing around it.
        Garden(sky, flowers, Modifier.matchParentSize().graphicsLayer())
        Row(
            Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(wash.copy(alpha = 0.42f), Color.Transparent))).padding(start = 18.dp, end = 16.dp, top = 14.dp, bottom = 26.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(if (isToday) date.date().format(FULL) else "Past day", color = ink, style = MaterialTheme.typography.bodyMedium)
                Text(
                    if (isToday) greeting(LocalTime.now().hour, name) else date.date().format(FULL),
                    Modifier.semantics { heading() }, color = ink, style = MaterialTheme.typography.headlineMedium,
                )
                Text(day?.progressLine ?: " ", color = ink, style = MaterialTheme.typography.bodyMedium)
            }
            val progress by animateFloatAsState(day?.progress ?: 0f, spring(dampingRatio = 0.7f, stiffness = 60f), label = "progress")
            val percent = "${Math.round((day?.progress ?: 0f) * 100)}%"
            Box(Modifier.size(60.dp).clearAndSetSemantics { contentDescription = "$percent of the day done" }, contentAlignment = Alignment.Center) {
                CircularProgressIndicator({ progress.coerceIn(0f, 1f) }, Modifier.size(60.dp), color = ink, strokeWidth = 5.dp, trackColor = ink.copy(alpha = 0.22f))
                Text(percent, color = ink, style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
private fun DateStrip(selected: Int, dateAt: (Int) -> DateKey, onPick: (Int) -> Unit) {
    val state = rememberLazyListState(initialFirstVisibleItemIndex = maxOf(0, selected - 3))
    var first by remember { mutableIntStateOf(selected) }
    LaunchedEffect(selected) {
        if (selected == first) return@LaunchedEffect
        first = selected
        val info = state.layoutInfo
        val width = info.visibleItemsInfo.firstOrNull()?.size ?: 0
        state.animateScrollToItem(selected, -(info.viewportSize.width - width) / 2)
    }
    LazyRow(Modifier.fillMaxWidth(), state, PaddingValues(horizontal = 16.dp, vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        items(DAYS, key = dateAt) { page ->
            val day = dateAt(page).date()
            val on = page == selected
            val ink = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
            Column(
                Modifier.width(48.dp).clip(MaterialTheme.shapes.large)
                    .background(if (on) MaterialTheme.colorScheme.primary else Color.Transparent)
                    .selectable(on, role = Role.Tab) { onPick(page) }
                    .heightIn(min = 52.dp).padding(vertical = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
            ) {
                Text(day.format(WEEKDAY), color = ink, style = MaterialTheme.typography.labelSmall)
                Text("${day.dayOfMonth}", color = ink, style = MaterialTheme.typography.titleSmall)
            }
        }
    }
}

/** Cards rise in one after another, once, when the app opens. */
@Composable
private fun Modifier.arriving(app: DailyApp, index: Int): Modifier {
    val shown = remember { Animatable(if (app.arrived) 1f else 0f) }
    LaunchedEffect(Unit) { if (shown.value < 1f) { delay(60L * index); shown.animateTo(1f, spring(dampingRatio = 0.8f, stiffness = 180f)) }; delay(900); app.arrived = true }
    return graphicsLayer { alpha = shown.value.coerceIn(0f, 1f); translationY = (1f - shown.value) * 46.dp.toPx() }
}

/** Cards with nothing to say for the day are left out. */
private fun Day.has(card: String) = when (card) {
    "meds-today" -> hasDoses
    "steps-today" -> steps != null
    "cycle-today" -> cycle != null
    else -> true
}

@Composable
private fun LinkCard(title: String, line: String, onClick: () -> Unit) = Panel(null) {
    PressRow(onClick) {
        Column(Modifier.weight(1f)) { Text(title, style = MaterialTheme.typography.titleMedium); Text(line, style = MaterialTheme.typography.bodyMedium) }
        Text("Open", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
private fun StepsCard(day: Day) = Panel(null) {
    val steps = day.steps ?: 0
    Row(Modifier.fillMaxWidth()) {
        Text("Steps", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        Text(grouped(steps.toLong()))
    }
    val p by animateFloatAsState((steps.toFloat() / day.stepsGoal).coerceAtMost(1f), tween(500), label = "steps")
    LinearProgressIndicator({ p }, Modifier.fillMaxWidth().padding(vertical = 8.dp).height(6.dp), trackColor = MaterialTheme.colorScheme.surfaceVariant, drawStopIndicator = {})
    Muted(if (steps >= day.stepsGoal) "Goal reached" else "${grouped((day.stepsGoal - steps).toLong())} to go")
}

@Composable
private fun DayCards(app: DailyApp, data: Snapshot, day: Day, open: (String) -> Unit) {
    LazyColumn(
        Modifier.fillMaxSize().fadeOut(top = true, bottom = true), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        items(day.cards.filter { day.has(it) }, { it }) { card ->
            Box(Modifier.animateItem().arriving(app, day.cards.indexOf(card))) {
                when (card) {
                    "health-mood" -> MoodCard(app, day)
                    "habits" -> HabitsCard(app, day)
                    "health-water" -> WaterCard(app, day)
                    "tasks-today" -> TasksCard(app, day)
                    "meds-today" -> dosesFor(data, day.date, todayKey(), minutesNow()).let { d -> Panel("Medicines", side = "${d.count { it.taken }} of ${d.size} taken") { DoseList(app, d, day.date) } }
                    "steps-today" -> StepsCard(day)
                    "health-sleep" -> SleepCard(app, day)
                    "weight-today" -> LinkCard("Weight", day.weighIn?.let { weightText(it.kg, day.weightUnit) } ?: "Not logged yet") { open("Weight") }
                    "cycle-today" -> LinkCard("Cycle", day.cycle?.let { c -> c.phrase?.let { "Day ${c.day} · $it" } } ?: "Log your period to see predictions") { open("Cycle") }
                    "money-spend-today" -> LinkCard("Spent", money(day.spent)) { open("Money") }
                    "journal-today" -> JournalCard(app, day)
                }
            }
        }
    }
}
