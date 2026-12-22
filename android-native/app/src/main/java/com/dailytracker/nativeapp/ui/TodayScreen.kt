package com.dailytracker.nativeapp.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.CircularProgressIndicator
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
import com.dailytracker.nativeapp.logic.Day
import com.dailytracker.nativeapp.logic.greeting
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.Dispatchers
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
fun TodayScreen(app: DailyApp, data: Snapshot) {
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
            if (day != null) DayCards(app, day)
        }
    }
}

@Composable
private fun Header(day: Day?, name: String, date: DateKey, isToday: Boolean) {
    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Muted(if (isToday) date.date().format(FULL) else "Past day")
            Text(
                if (isToday) greeting(LocalTime.now().hour, name) else date.date().format(FULL),
                Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium,
            )
            Muted(day?.progressLine ?: " ")
        }
        val progress by animateFloatAsState(day?.progress ?: 0f, tween(500), label = "progress")
        val percent = "${Math.round((day?.progress ?: 0f) * 100)}%"
        Box(Modifier.size(60.dp).clearAndSetSemantics { contentDescription = "$percent of the day done" }, contentAlignment = Alignment.Center) {
            CircularProgressIndicator({ progress }, Modifier.size(60.dp), strokeWidth = 6.dp, trackColor = MaterialTheme.colorScheme.surfaceVariant)
            Text(percent, style = MaterialTheme.typography.labelMedium)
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
                    .background(if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.background)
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

@Composable
private fun DayCards(app: DailyApp, day: Day) {
    LazyColumn(
        Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (day.shows("health-mood")) item("mood") { MoodCard(app, day) }
        if (day.shows("habits")) item("habits") { HabitsCard(app, day) }
        if (day.shows("tasks-today")) item("tasks") { TasksCard(app, day) }
        if (day.shows("health-water")) item("water") { WaterCard(app, day) }
        if (day.shows("health-sleep")) item("sleep") { SleepCard(app, day) }
        if (day.shows("journal-today")) item("journal") { JournalCard(app, day) }
    }
}
