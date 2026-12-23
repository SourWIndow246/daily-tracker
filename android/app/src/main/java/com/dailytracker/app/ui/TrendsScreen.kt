@file:OptIn(ExperimentalMaterial3Api::class)

package com.dailytracker.app.ui

import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.DrawStyle
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.activity.compose.BackHandler
import androidx.compose.ui.Alignment
import androidx.compose.foundation.horizontalScroll
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.format.TextStyle
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val SPANS = listOf(7 to "7 days", 30 to "30 days", 90 to "90 days", 365 to "Year")
/** One suggestion to start with; the rest open under it. */
private const val TOP_TIPS = 1
val WORKOUTS = listOf("Walk", "Run", "Gym", "Yoga", "Cycle", "Sport", "Other")
val INTENSITIES = listOf(1 to "Light", 2 to "Moderate", 3 to "Hard")
private fun percent(n: Double) = "${Math.round(n * 100)}%"

/** The chosen period and the one before it, worked out off the main thread before anything is shown, so nothing jumps. */
private class Ready(val now: Areas, val before: Areas, val money: MoneyStudy, val heads: List<Headline>)
/** What does not depend on the chosen period. */
private class Standing(val streaks: List<Pair<Habit, Int>>, val scores: Map<DateKey, Double?>, val best: Int?, val recap: Pair<String, Int>?, val affects: Affects, val tips: List<Tip>)

@Composable
fun SpanChips(span: Int, onPick: (Int) -> Unit) = Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    SPANS.forEach { (n, label) -> FilterChip(span == n, { onPick(n) }, { Text(label) }) }
}

@Composable
fun TrendsScreen(app: DailyApp, data: Snapshot, open: (String) -> Unit) {
    val today = rememberToday()
    // Null is the overview.
    var view by rememberSaveable { mutableStateOf<Area?>(null) }
    var span by rememberSaveable { mutableIntStateOf(30) }
    var workout by rememberSaveable { mutableStateOf<String?>(null) }
    val ready by produceState<Ready?>(null, data, span, today) {
        value = withContext(Dispatchers.Default) {
            val now = Areas(data, today.plusDays(1 - span), today, today)
            val before = now.before()
            Ready(now, before, studyMoney(data, span, today), headlines(now, before))
        }
    }
    val standing by produceState<Standing?>(null, data, today) {
        value = withContext(Dispatchers.Default) {
            val year = Trends(data, today.weekStart(data.settings.weekStartsOn).plusDays(-52 * 7), today)
            val affects = affectsOf(data, today.plusDays(1 - AFFECTS_DAYS), today)
            val scores = year.days.associateWith(year::score)
            Standing(topStreaks(data, today), scores, bestWeekday(scores, today), recapMonth(data, today)?.let { it to daysLogged(data, it) }, affects, suggestions(data, today, affects.findings))
        }
    }
    val views = listOf<Area?>(null) + (ready?.heads.orEmpty().map { it.area } + listOfNotNull(view)).distinct()
    val kept = rememberSaveableStateHolder()
    BackHandler(view != null) { view = null }
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 8.dp)) {
            ScreenTitle("Trends", "How your days add up") { if (view == Area.Workouts) Button({ workout = "" }) { Label(Lines.Plus, "Log workout") } }
        }
        Segments(views.map { it?.name ?: "Overview" }, views.indexOf(view).coerceAtLeast(0), Modifier.padding(start = 16.dp, end = 16.dp, top = 10.dp), scroll = true) { view = views[it] }
        Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) { SpanChips(span) { span = it } }
        val r = ready
        val st = standing
        // Drawn once there is something to show, so that coming back finds the page where it was left.
        if (r != null && st != null) AnimatedContent(view, Modifier.weight(1f), transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "view") { v ->
            kept.SaveableStateProvider(v?.name ?: "Overview") { Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (v == null) Overview(r, st, span, open) { view = it }
                else if (v == Area.Money) MoneyStudyView(r.money, data.settings.weekStartsOn, MoneySide.Spending, st.tips.filter { it.area == v }, open)
                else {
                    AreaView(v, r.now, r.before, today) { workout = it }
                    TipsPanel("Suggestions", st.tips.filter { it.area == v }, 3, open)
                }
                Spacer(Modifier.height(16.dp))
            } }
        }
    }
    workout?.let { id ->
        val row = data.all("workouts")[id]
        FormSheet(if (row == null) "Log workout" else "Edit workout", { workout = null }) { WorkoutForm(app, row, today, it) }
    }
}

@Composable
private fun Overview(r: Ready, st: Standing, span: Int, open: (String) -> Unit, onArea: (Area) -> Unit) {
    if (st.tips.isEmpty()) Panel("Suggestions") { Muted("Nothing to suggest right now. Keep logging, and ideas from your own days will show here.") }
    else TipsPanel("Suggestions", st.tips, TOP_TIPS, open, onArea)
    Column(Modifier.padding(top = 8.dp)) {
        Above("Every part of your day")
        // Said once here instead of on every line.
        if (r.heads.any { it.note.orEmpty().endsWith(VS_PREVIOUS) }) Muted("Compared with the ${if (span == 365) "year" else "$span days"} before", Modifier.padding(start = 2.dp))
    }
    Sheaf(r.heads) { h -> GoRow(h.area.name, iconOf(h.area), h.value, h.note?.removeSuffix(VS_PREVIOUS)) { onArea(h.area) } }
    st.recap?.let { (month, n) -> RecapCard(month, "$n days logged. See how it went.", open) }
    AffectsCard(st.affects)
    Panel("Your year", side = "Each square is a day. ${if (isDarkNow()) "Brighter" else "Darker"} means a fuller day.") { DayGrid(st.scores) }
    if (st.streaks.isNotEmpty()) Panel("Longest streaks") {
        st.streaks.forEach { (h, n) ->
            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                HabitIcon(h)
                Text(h.name, Modifier.weight(1f), fontWeight = FontWeight.Medium)
                Streak(n, "${if (h.perWeek == null) " day" else " week"}${if (n == 1) "" else "s"}")
            }
        }
    }
    st.best?.let { Panel("Best day of the week") { Text("${weekdayName(it)}s have gone best for you over the last 90 days.") } }
}

/** Patterns across the last 90 days in plain words. Touch one for its numbers. */
@Composable
private fun AffectsCard(r: Affects) {
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    Panel("What affects what", side = "Patterns in your own days") {
        if (r.trackedDays < AFFECTS_NEEDED) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Not enough data yet", fontWeight = FontWeight.Medium)
            Muted("Log $AFFECTS_NEEDED days to unlock what affects what.")
            Bar(r.trackedDays.toFloat() / AFFECTS_NEEDED)
            Muted("${r.trackedDays} of $AFFECTS_NEEDED days")
        } else if (r.findings.isEmpty()) {
            Text("Nothing stands out yet", fontWeight = FontWeight.Medium)
            Muted("Your days look pretty steady. As you log more, clear patterns will show up here.")
        } else {
            r.findings.forEachIndexed { i, f ->
                if (i > 0) Hairline()
                val on = opened == f.id
                val turn by animateFloatAsState(if (on) 180f else 0f, label = "turn")
                PressRow({ opened = if (on) null else f.id }, Modifier.semantics { stateDescription = if (on) "Numbers shown" else "Numbers hidden" }) {
                    Text(f.sentence, Modifier.weight(1f).padding(vertical = 10.dp))
                    Icon(Lines.Down, null, Modifier.padding(start = 8.dp).size(17.dp).rotate(turn), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                AnimatedVisibility(on) {
                    Row(Modifier.padding(bottom = 12.dp).height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (g in listOf(f.yes, f.no)) Column(Modifier.weight(1f).fillMaxHeight().clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.surfaceVariant).padding(12.dp)) {
                            Muted(g.label)
                            Text(g.text, fontWeight = FontWeight.Medium)
                            Muted("${g.n} ${if (g.n == 1) "day" else "days"}")
                        }
                    }
                }
            }
            AnimatedVisibility(opened != null) { Muted("How this is worked out. $AFFECTS_EXPLAINED", Modifier.padding(top = 8.dp)) }
        }
    }
}

/** A year of days as squares, darker for a fuller day. Touch one to read it; the newest are on the right. */
@Composable
private fun DayGrid(scores: Map<DateKey, Double?>) {
    val days = scores.keys.toList()
    var picked by remember { mutableStateOf<DateKey?>(null) }
    val color = MaterialTheme.colorScheme.primary
    val empty = MaterialTheme.colorScheme.surfaceVariant
    val ring = MaterialTheme.colorScheme.onSurface
    val ink = MaterialTheme.typography.labelSmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val writer = rememberTextMeasurer()
    val cell = 15.dp
    val top = 20.dp
    val weeks = (days.size + 6) / 7
    val at = rememberScrollState(Int.MAX_VALUE)
    val logged = scores.count { it.value != null }
    Canvas(
        Modifier.fillMaxWidth().horizontalScroll(at).size(cell * weeks, top + cell * 7).semantics { contentDescription = "$logged of ${days.size} days have something logged" }
            .pointerInput(days) { detectTapGestures { p -> val c = cell.toPx(); val row = ((p.y - top.toPx()) / c).toInt(); if (row in 0..6) picked = days.getOrNull((p.x / c).toInt() * 7 + row) } },
    ) {
        val c = cell.toPx()
        val r = c * 0.42f
        var last = ""
        days.forEachIndexed { i, d ->
            val middle = Offset(i / 7 * c + c / 2, top.toPx() + i % 7 * c + c / 2)
            if (i % 7 == 0 && d.month != last) {
                // Not where the word would run off the end.
                if (last.isNotEmpty() && i / 7 < weeks - 2) drawText(writer, d.date().month.getDisplayName(TextStyle.SHORT, Locale.UK), Offset(i / 7 * c, 0f), ink)
                last = d.month
            }
            fun square(c: Color, alpha: Float = 1f, style: DrawStyle = Fill) = drawRoundRect(c, middle - Offset(r, r), Size(r * 2, r * 2), CornerRadius(3.dp.toPx()), style, alpha)
            square(empty)
            scores[d]?.let { square(color, 0.2f + 0.8f * it.toFloat()) }
            if (d == picked) square(ring, style = Stroke(1.5.dp.toPx()))
        }
    }
    Muted(picked?.let { d -> "${d.long()}: ${scores[d]?.let(::percent) ?: "nothing logged"}" } ?: "$logged days with something logged.", Modifier.padding(top = 10.dp))
}

@Composable
fun WorkoutForm(app: DailyApp, row: Row?, date: DateKey, sheet: SheetActions) {
    var type by rememberSaveable { mutableStateOf(row?.str("type") ?: WORKOUTS.first()) }
    var minutes by rememberSaveable { mutableStateOf("${row?.int("minutes") ?: 30}") }
    var intensity by rememberSaveable { mutableIntStateOf(row?.int("intensity") ?: 2) }
    var day by rememberSaveable { mutableStateOf(row?.str("date") ?: date) }
    var note by rememberSaveable { mutableStateOf(row?.str("note").orEmpty()) }
    var tried by rememberSaveable { mutableStateOf(false) }
    val n = minutes.toIntOrNull()?.takeIf { it in 1..1440 }
    Choices("Type", (WORKOUTS + type).distinct().map { it to it }, type) { type = it }
    Input("Minutes", minutes, 4, "Enter 1 to 1440 minutes.".takeIf { tried && n == null }, type = KeyboardType.Number) { minutes = it }
    Choices("Intensity", INTENSITIES, intensity) { intensity = it }
    DateField("Date", day, until = todayKey()) { day = it }
    Input("Note (optional)", note, 500) { note = it }
    Button({
        tried = true
        if (n != null) {
            val fields = arrayOf("type" to type, "minutes" to n, "intensity" to intensity, "date" to day, "note" to noteOf(note))
            if (row != null) app.edit { update("workouts", row.id, *fields) } else app.add("workouts", "$type, ${fmtMinutes(n)}: logged") { create("workouts", *fields) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (row == null) "Log workout" else "Save changes") }
    if (row != null) TextButton({ app.delete("workouts", row.id, "Workout deleted"); sheet.close() }, enabled = !sheet.closing) { Text("Delete", color = MaterialTheme.colorScheme.error) }
}
