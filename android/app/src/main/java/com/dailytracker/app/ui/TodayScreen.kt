@file:OptIn(ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.rememberScrollableState
import androidx.compose.foundation.gestures.scrollable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.DailyApp
import com.dailytracker.app.SyncState
import com.dailytracker.app.core.DateKey
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.date
import com.dailytracker.app.core.plusDays
import com.dailytracker.app.core.str
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.*
import com.dailytracker.app.phone.mayNotify
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** A year, as far as Trends looks back: anything seen there can be opened and put right. */
private const val DAYS_BACK = 365
private const val DAYS_AHEAD = 3
private val WEEKDAY = DateTimeFormatter.ofPattern("EEE", Locale.UK)

/** Worked out off the main thread; keeps showing the last answer until the next is ready. */
@Composable
private fun dayOf(data: Snapshot, date: DateKey): Day? =
    produceState<Day?>(null, data, date) { value = withContext(Dispatchers.Default) { Day(data, date) } }.value

@Composable
fun TodayScreen(app: DailyApp, data: Snapshot, open: (String) -> Unit) {
    var today by rememberSaveable { mutableStateOf(todayKey()) }
    var checklist by rememberSaveable { mutableStateOf(false) }
    val pager = rememberPagerState(initialPage = DAYS_BACK) { DAYS_BACK + 1 }
    val fold = rememberSaveable(saver = Fold.Saver) { Fold() }
    val lists = remember { HashMap<Int, LazyListState>() }
    // A phone on its side has no height for the sky: it stays folded, with the days beside it.
    val short = LocalConfiguration.current.screenHeightDp < 480
    SideEffect { fold.shut = short }
    val scope = rememberCoroutineScope()
    val view = LocalView.current
    fun dateAt(page: Int) = today.plusDays(page - DAYS_BACK)
    fun go(page: Int) { scope.launch { pager.animateScrollToPage(page, animationSpec = spring(dampingRatio = 0.86f, stiffness = 260f)) } }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        // A new day since the app was last open: start on it.
        val now = todayKey()
        if (now != today) { today = now; scope.launch { pager.scrollToPage(DAYS_BACK) } }
    }
    // The forecast is looked at now and then while Today is open; it asks only when one is due.
    LaunchedEffect(Unit) { while (true) { app.weather.refresh(app.ready().settings.weatherLocation); delay(5 * 60_000) } }
    LaunchedEffect(Unit) { while (true) { app.updates.look(); delay(60 * 60_000) } }
    val date = dateAt(pager.currentPage)
    val day = dayOf(data, date)
    var party by remember { mutableStateOf(false) }
    val full = (day?.progress ?: 0f) >= 1f
    LaunchedEffect(day?.date, full, today) {
        if (day != null && day.date == today && app.dayMoment.seen(today, full)) {
            view.tick(true)
            app.say("Day complete. Nicely done.")
            fold.rest(0f)
            party = true
            app.cheers.value++
        }
    }
    val offered by produceState<String?>(null, data, today) { value = withContext(Dispatchers.Default) { recapOffer(data, today) } }
    val weather by app.weather.now.collectAsStateWithLifecycle()
    val offer by app.weather.offer.collectAsStateWithLifecycle()
    val sync by app.sync.collectAsStateWithLifecycle()
    val newest by app.updates.newest.collectAsStateWithLifecycle()
    val later by app.updates.later.collectAsStateWithLifecycle()
    val notices = phoneAllows { mayNotify() }
    val silent by produceState(false, data, notices) { value = !notices && withContext(Dispatchers.Default) { wantsReminders(data) } }
    fun extras(page: Int) = if (page != DAYS_BACK) emptyList() else listOfNotNull(
        "sync".takeIf { sync is SyncState.Failed }, "update".takeIf { newest != null && !later }, "notify".takeIf { silent }, "weather".takeIf { offer && data.settings.weatherLocation == null }, "recap".takeIf { offered != null },
    )

    // A page swept to is ready at its top, under the whole sky; one left half read stays folded.
    LaunchedEffect(pager.settledPage) { lists[pager.settledPage]?.let { if (it.firstVisibleItemIndex == 0 && it.firstVisibleItemScrollOffset == 0) fold.rest(0f) } }
    // The keyboard needs the room.
    val typing = WindowInsets.isImeVisible
    LaunchedEffect(typing) { if (typing) fold.rest(fold.most) }
    val opened = remember { pager.currentPage }
    val entrance = LocalEntrance.current
    val move = mayMove()

    Column(Modifier.fillMaxSize().imePadding().nestedScroll(fold)) {
        // Up and down on the sky scrolls the page under it.
        val scrolls = Modifier.scrollable(rememberScrollableState { by -> -(lists[pager.currentPage]?.dispatchRawDelta(-by) ?: 0f) }, Orientation.Vertical)
        val sky = @Composable { SkyHeader(day, data.settings.name, date, date == today, fold, weather, data.settings.weatherLocation?.str("name").orEmpty(), party, { party = false }, { open("Weather") }) { checklist = true } }
        if (short) Row(scrolls, verticalAlignment = Alignment.CenterVertically) { Box(Modifier.weight(1f)) { sky() }; Box(Modifier.weight(1f)) { DayStrip(pager, today, ::go) } }
        else Column(scrolls) { sky(); DayStrip(pager, today, ::go) }
        // The page itself follows the finger; the platform handles flings and overscroll.
        HorizontalPager(pager, Modifier.weight(1f), beyondViewportPageCount = 1, key = { dateAt(it) }, verticalAlignment = Alignment.Top) { page ->
            val list = rememberLazyListState()
            DisposableEffect(page) { lists[page] = list; onDispose { lists.remove(page) } }
            val shown = dayOf(data, dateAt(page))
            CompositionLocalProvider(LocalEntrance provides entrance.takeIf { page == opened }, LocalFront provides (pager.currentPage == page)) {
                LazyColumn(
                    // Days pass like cards in a stack: the one leaving sinks back and turns a little.
                    Modifier.fillMaxSize().graphicsLayer {
                        val off = ((pager.currentPage - page) + pager.currentPageOffsetFraction).coerceIn(-1f, 1f)
                        if (move && off != 0f) { val far = abs(off); scaleX = 1f - 0.10f * far; scaleY = scaleX; alpha = 1f - 0.5f * far; rotationY = 14f * off; cameraDistance = 16f; transformOrigin = TransformOrigin(if (off > 0) 1f else 0f, 0.35f) }
                    }.fadeEdges(top = true, bottom = true),
                    list, PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (shown == null) return@LazyColumn
                    items(extras(page), { it }) { what ->
                        when (what) {
                            "sync" -> LinkCard("Your data is safe on this phone", "Sync problem", Lines.CloudAlert) { open("Sync") }
                            "update" -> newest?.let { UpdateCard(app, it) { app.updates.putOff() } }
                            "notify" -> LinkCard("Your phone does not allow notifications", "Reminders cannot ring", Lines.Bell) { open("Reminders") }
                            "weather" -> WeatherOffer({ open("Weather") }) { app.weather.dismiss() }
                            else -> offered?.let { RecapCard(it, "Last month in a few slides", open) }
                        }
                    }
                    items(shown.cards.filter { shown.has(it) }, { it }) { card ->
                        Box(Modifier.animateItem().then(if (move) Modifier.lifting(list, card) else Modifier)) { DayCard(app, data, shown, card, open) }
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
            }
        }
    }
    LaunchedEffect(Unit) { delay(900); app.arrived = true }
    if (checklist && day != null) FormSheet("Today's checklist", { checklist = false }) { sheet ->
        Muted(day.progressLine)
        Column {
            day.parts.forEach { p ->
                PressRow({
                    sheet.close()
                    val at = extras(pager.currentPage).size + day.cards.filter { day.has(it) }.indexOf(p.card).coerceAtLeast(0)
                    scope.launch { launch { fold.rest(fold.most) }; lists[pager.currentPage]?.animateScrollToItem(at) }
                }) {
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

/** Whether what is drawn here is on the page in front, and not on the day waiting beside it. */
val LocalFront = compositionLocalOf { true }

/** A card stands up out of the foot of the page as it is scrolled in. */
private fun Modifier.lifting(list: LazyListState, key: String) = graphicsLayer {
    val page = list.layoutInfo
    val top = page.visibleItemsInfo.firstOrNull { it.key == key }?.offset ?: return@graphicsLayer
    val left = 1f - ((page.viewportEndOffset - page.afterContentPadding - top) / 110.dp.toPx()).coerceIn(0f, 1f)
    if (left == 0f) return@graphicsLayer
    val eased = left * left
    scaleX = 1f - 0.09f * eased; scaleY = scaleX
    translationY = 22.dp.toPx() * eased
    rotationX = -18f * eased
    cameraDistance = 14f
    alpha = 1f - 0.45f * eased
    transformOrigin = TransformOrigin(0.5f, 0f)
}

@Composable
private fun WeatherOffer(onOpen: () -> Unit, onDismiss: () -> Unit) = Row(Modifier.fillMaxWidth().rising().glass(MaterialTheme.shapes.medium).clickable(role = Role.Button, onClick = onOpen).padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Icon(Lines.CloudSun, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary)
    Text("Show the weather in the sky", Modifier.weight(1f).padding(vertical = 8.dp), fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyMedium)
    IconButton(onDismiss) { Icon(Lines.Close, "Do not offer weather", Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant) }
}

/**
 * The days around the chosen one, which sits in the middle. The mark behind it moves with the page, under
 * the same finger. Days to come are shown but cannot be opened.
 */
@Composable
private fun DayStrip(pager: PagerState, today: DateKey, onPick: (Int) -> Unit) = BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)) {
    val each = maxWidth / 7
    val eachPx = constraints.maxWidth / 7f
    val first = today.plusDays(-DAYS_BACK)
    val state = rememberLazyListState(initialFirstVisibleItemIndex = maxOf(0, pager.currentPage - 3))
    val scope = rememberCoroutineScope()
    val at = { pager.currentPage + pager.currentPageOffsetFraction }
    LaunchedEffect(eachPx) {
        snapshotFlow { at() }.collect { p -> if (pager.isScrollInProgress) (p - 3).coerceAtLeast(0f).let { state.scrollToItem(it.toInt(), ((it - it.toInt()) * eachPx).toInt()) } }
    }
    LaunchedEffect(pager.settledPage) { state.animateScrollToItem(maxOf(0, pager.settledPage - 3)) }
    val c = MaterialTheme.colorScheme
    LazyRow(
        Modifier.fillMaxWidth().drawBehind {
            val from = (at() - state.firstVisibleItemIndex) * eachPx - state.firstVisibleItemScrollOffset
            // Between two days it stretches towards the next.
            val way = pager.currentPageOffsetFraction
            val more = eachPx * 0.9f * abs(way) * (1f - abs(way))
            val gap = 4.dp.toPx()
            clipRect { drawRoundRect(c.primary, Offset(from + gap - more / 2, more * 0.12f), Size(eachPx - 2 * gap + more, size.height - more * 0.24f), CornerRadius(18.dp.toPx())) }
        },
        state,
    ) {
        items(DAYS_BACK + DAYS_AHEAD + 1, key = { first.plusDays(it) }) { i ->
            val key = first.plusDays(i)
            val later = key > today
            val on by remember(i) { derivedStateOf { pager.currentPage == i } }
            fun ink(rest: Color) = ColorProducer { lerp(c.onPrimary, rest, abs(at() - i).coerceIn(0f, 1f)) }
            Column(
                Modifier.width(each).padding(horizontal = 4.dp).clip(MaterialTheme.shapes.medium).selectable(on, enabled = !later, role = Role.Tab) { onPick(i) }.heightIn(min = 52.dp).padding(vertical = 6.dp).alpha(if (later) 0.45f else 1f),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
            ) {
                BasicText(key.date().format(WEEKDAY), color = ink(c.onSurfaceVariant), style = MaterialTheme.typography.labelSmall)
                BasicText("${key.date().dayOfMonth}", color = ink(if (key == today) c.primary else c.onSurface), style = MaterialTheme.typography.titleSmall)
            }
        }
    }
    // Shown once today is out of sight or another day is open.
    val away by remember(today, eachPx) { derivedStateOf { pager.currentPage != DAYS_BACK || (state.firstVisibleItemIndex * eachPx + state.firstVisibleItemScrollOffset) < (DAYS_BACK - 6) * eachPx } }
    AnimatedVisibility(away, Modifier.align(Alignment.CenterEnd), fadeIn() + scaleIn(spring(dampingRatio = 0.6f, stiffness = 500f), 0.8f), fadeOut() + scaleOut(targetScale = 0.9f)) {
        Text(
            "Today", Modifier.floating(CircleShape, 4.dp).clickable(role = Role.Button) { if (pager.currentPage == DAYS_BACK) scope.launch { state.animateScrollToItem(DAYS_BACK - 3) } else onPick(DAYS_BACK) }.padding(horizontal = 14.dp, vertical = 12.dp),
            color = c.primary, style = MaterialTheme.typography.labelMedium,
        )
    }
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
    Modifier.fillMaxWidth().rising().glass().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 13.dp),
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
        Column(Modifier.weight(1f)) { Muted("Steps"); Rolling(grouped(steps.toLong()), style = MaterialTheme.typography.headlineSmall) }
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
        "journal-today" -> JournalCard(app, day.date, day.journal)
    }
}
