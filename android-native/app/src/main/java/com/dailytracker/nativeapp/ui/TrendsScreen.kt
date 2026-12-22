@file:OptIn(ExperimentalMaterial3Api::class)

package com.dailytracker.nativeapp.ui

import androidx.compose.animation.AnimatedContent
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import java.time.DayOfWeek
import java.time.format.TextStyle
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private enum class View { Overview, Mood, Sleep, Water, Habits, Money, Workouts, Weight }
private val SPANS = listOf(7 to "7 days", 30 to "30 days", 90 to "90 days", 365 to "Year")
private const val ENOUGH = 3
val WORKOUTS = listOf("Walk", "Run", "Gym", "Yoga", "Cycle", "Sport", "Other")
val INTENSITIES = listOf(1 to "Light", 2 to "Moderate", 3 to "Hard")
private fun one(n: Double) = "%.1f".format(Locale.ROOT, n)
private fun percent(n: Double) = "${Math.round(n * 100)}%"

/** Both periods, worked out off the main thread before anything is shown, so nothing jumps. */
private class Ready(val now: Trends, val before: Trends, val streaks: List<Pair<Habit, Int>>, val scores: Map<DateKey, Double?>, val best: Int?) {
    val review = now.review()
    val habits = now.habits to before.habits
}

@Composable
fun TrendsScreen(app: DailyApp, data: Snapshot) {
    val today = todayKey()
    var view by rememberSaveable { mutableStateOf(View.Overview) }
    var span by rememberSaveable { mutableIntStateOf(30) }
    var workout by rememberSaveable { mutableStateOf<String?>(null) }
    val ready by produceState<Ready?>(null, data, span, today) {
        value = withContext(Dispatchers.Default) {
            val now = Trends(data, today.plusDays(1 - span), today)
            val year = Trends(data, today.weekStart(data.settings.weekStartsOn).plusDays(-17 * 7), today)
            Ready(now, now.before(), topStreaks(data, today), year.days.associateWith(year::score), now.bestWeekday())
        }
    }
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp)) {
            ScreenTitle("Trends", "How your days add up") { if (view == View.Workouts) Button({ workout = "" }) { Text("Log workout") } }
        }
        ScrollableTabRow(view.ordinal, containerColor = Color.Transparent, edgePadding = 16.dp) {
            View.entries.forEach { v -> Tab(view == v, { view = v }, text = { Text(v.name) }) }
        }
        Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SPANS.forEach { (n, label) -> FilterChip(span == n, { span = n }, { Text(label) }) }
        }
        val r = ready
        AnimatedContent(view, Modifier.weight(1f), transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "view") { v ->
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (r != null) when (v) {
                    View.Overview -> Overview(r, data)
                    View.Mood -> MoodView(r.now)
                    View.Sleep -> SleepView(r.now, data.settings)
                    View.Water -> WaterView(r.now, data, today)
                    View.Habits -> HabitsView(r)
                    View.Money -> MoneyView(r)
                    View.Workouts -> WorkoutsView(r.now, data.settings) { workout = it }
                    View.Weight -> if (data.live("weightLogs").isEmpty()) Empty("No weight logged yet", "Log it from + or Me, Weight.") else Panel("Weight") { key(span) { WeightTrend(data, span) } }
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }
    workout?.let { id ->
        val row = data.all("workouts")[id]
        FormSheet(if (row == null) "Log workout" else "Edit workout", { workout = null }) { WorkoutForm(app, row, today, it) }
    }
}

@Composable
private fun Compared(label: String, now: Double?, before: Double?, show: (Double) -> String, modifier: Modifier, diff: (Double) -> String = show) = Column(modifier) {
    Figure(label, now?.let(show) ?: "–")
    Muted(change(now, before, diff) ?: if (now == null) "No data yet" else "")
}

@Composable
private fun Overview(r: Ready, data: Snapshot) {
    val now = r.now
    val was = r.before
    Panel(null) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row {
                Compared("Average mood", now.mood, was.mood, { "${one(it)} / 5" }, Modifier.weight(1f), ::one)
                Compared("Average sleep", now.sleep, was.sleep, { "${one(it)} h" }, Modifier.weight(1f))
            }
            Row {
                Compared("Habits done", r.habits.first, r.habits.second, ::percent, Modifier.weight(1f)) { "${Math.round(it * 100)} pts" }
                Compared("Workouts", now.workouts.toDouble(), was.workouts.toDouble(), { "${it.toInt()}" }, Modifier.weight(1f))
            }
            Compared("Spent", now.spent.toDouble(), was.spent.toDouble(), { money(Math.round(it)) }, Modifier)
        }
    }
    Panel("In short") { r.review.forEach { Text(it, Modifier.padding(vertical = 3.dp)) } }
    Panel("Your days") { DayGrid(r.scores) }
    if (r.streaks.isNotEmpty()) Panel("Longest streaks") {
        r.streaks.forEach { (h, n) ->
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                Text(h.name, Modifier.weight(1f))
                Muted("$n ${if (h.perWeek == null) "day" else "week"}${if (n == 1) "" else "s"}")
            }
        }
    }
    r.best?.let { Panel("Best day of the week") { Text("${DayOfWeek.of(if (it == 0) 7 else it).getDisplayName(TextStyle.FULL, Locale.UK)}s go best for you in this period.") } }
}

/** Eighteen weeks of days, darker for a fuller day. Touch one to read it. */
@Composable
private fun DayGrid(scores: Map<DateKey, Double?>) {
    val days = scores.keys.toList()
    var picked by remember { mutableStateOf<DateKey?>(null) }
    val color = MaterialTheme.colorScheme.primary
    val empty = MaterialTheme.colorScheme.surfaceVariant
    Muted(picked?.let { d -> "${d.long()}: ${scores[d]?.let(::percent) ?: "nothing logged"}" } ?: "Darker means a fuller day. Touch one to read it.", Modifier.padding(bottom = 8.dp))
    Canvas(
        Modifier.fillMaxWidth().aspectRatio(18f / 7f).semantics { contentDescription = "${scores.count { it.value != null }} of ${days.size} days have something logged" }
            .pointerInput(days) { detectTapGestures { p -> val cell = size.width / 18f; picked = days.getOrNull((p.x / cell).toInt() * 7 + (p.y / cell).toInt()) } },
    ) {
        val cell = size.width / 18
        val box = Size(cell * 0.86f, cell * 0.86f)
        days.forEachIndexed { i, d ->
            val at = Offset(i / 7 * cell, i % 7 * cell)
            drawRoundRect(empty, at, box, CornerRadius(cell * 0.2f))
            scores[d]?.let { drawRoundRect(color, at, box, CornerRadius(cell * 0.2f), alpha = 0.15f + 0.85f * it.toFloat()) }
        }
    }
}

@Composable
private fun Graph(title: String, points: List<Point>, color: String, show: (Double) -> String, bars: Boolean = false, range: ClosedFloatingPointRange<Double>? = null, goal: Double? = null) = Panel(title) {
    if (points.size < ENOUGH) Muted("Log ${ENOUGH - points.size} more ${if (ENOUGH - points.size == 1) "day" else "days"} to see your trend.")
    else key(points.first().date) { Chart(points, categoryColor(color, isDarkNow()), "$title, ${points.size} days, average ${show(points.map { it.value }.average())}", show, bars, range, goal = goal) }
}

@Composable
private fun MoodView(t: Trends) {
    if (t.moods.isEmpty()) return Empty("No mood logged yet", "A quick check-in on Today each day shows what lifts you up.")
    Panel(null) { Row { Figure("Average", "${one(t.mood ?: 0.0)} / 5", Modifier.weight(1f)); Figure("Days logged", "${t.moods.size}", Modifier.weight(1f)) } }
    Graph("Mood over time", t.moods.map { Point(it.str("date").orEmpty(), it.num("mood") ?: 0.0) }, "teal", { if (it % 1 == 0.0) MOODS[it.toInt() - 1] else one(it) }, range = 1.0..5.0)
    Panel("What shifts your mood") {
        val impacts = tagImpacts(t.moods)
        if (impacts.isEmpty()) Muted("Use a tag on at least 3 days and it will show here how it relates to your mood.")
        impacts.forEach { Text(it.text, Modifier.padding(vertical = 3.dp)) }
    }
}

@Composable
private fun SleepView(t: Trends, s: Settings) {
    if (t.sleepByDay.isEmpty()) return Empty("No sleep logged yet", "Log last night on Today and your nights will add up here.")
    Panel(null) { Row { Figure("Average, naps included", "${one(t.sleep ?: 0.0)} h", Modifier.weight(1f)); Figure("Short of goal", "${one(t.sleepByDay.sumOf { maxOf(0.0, s.sleepGoalHours - it.second) })} h", Modifier.weight(1f)) } }
    Graph("Hours slept", t.sleepByDay.map { Point(it.first, it.second) }, "indigo", { fmtMinutes(Math.round(it * 60).toInt()) }, bars = true, goal = s.sleepGoalHours)
}

@Composable
private fun WaterView(t: Trends, data: Snapshot, today: DateKey) {
    if (t.waters.isEmpty()) return Empty("No water logged yet", "Tap + on the water card and your days will add up here.")
    val streak = waterStreak(data.live("waterLogs"), data.settings.waterGoal, today)
    Panel(null) { Row { Figure("Average", "${one(t.waters.mapNotNull { it.num("glasses") }.average())} glasses", Modifier.weight(1f)); Figure("Goal streak", "$streak ${if (streak == 1) "day" else "days"}", Modifier.weight(1f)) } }
    Graph("Glasses a day", t.waters.map { Point(it.str("date").orEmpty(), it.num("glasses") ?: 0.0) }, "sky", { "${Math.round(it)} glasses" }, bars = true, goal = data.settings.waterGoal.toDouble())
}

@Composable
private fun HabitsView(r: Ready) {
    val points = r.now.days.mapNotNull { d -> r.now.habitShare(d)?.let { Point(d, it * 100) } }
    if (points.isEmpty()) return Empty("No daily habits yet", "Add one under Habits and your progress will show here.")
    Panel(null) { Compared("Habits done", r.habits.first, r.habits.second, ::percent, Modifier) { "${Math.round(it * 100)} pts" } }
    Graph("Done each day", points, "teal", { "${Math.round(it)}%" }, bars = true, range = 0.0..100.0)
}

@Composable
private fun MoneyView(r: Ready) {
    if (r.now.spendByDay.isEmpty()) return Empty("Nothing spent in this period", "Expenses you log will add up here.")
    Panel(null) { Compared("Spent", r.now.spent.toDouble(), r.before.spent.toDouble(), { money(Math.round(it)) }, Modifier) }
    Graph("Spent each day", r.now.spendByDay.map { Point(it.first, it.second / 100.0) }, "amber", { money(Math.round(it * 100)) }, bars = true)
}

@Composable
private fun WorkoutsView(t: Trends, s: Settings, onOpen: (String) -> Unit) {
    if (t.workoutRows.isEmpty()) return Empty("No workouts yet", "Log a walk, a run or a session at the gym to see your weekly minutes.", "Log a workout") { onOpen("") }
    Panel(null) { Row { Figure("Total", fmtMinutes(t.workoutRows.sumOf { it.int("minutes") ?: 0 }), Modifier.weight(1f)); Figure("Workouts", "${t.workouts}", Modifier.weight(1f)) } }
    val weeks = workoutWeeks(t.workoutRows, s.weekStartsOn)
    if (weeks.size > 1) Panel("Minutes per week") { Chart(weeks.map { Point(it.key, it.value.toDouble()) }, categoryColor("orange", isDarkNow()), "Workout minutes over ${weeks.size} weeks", { "${it.toInt()} min that week" }, bars = true) }
    Panel("History") {
        t.workoutRows.sortedWith(compareByDescending<Row> { it.str("date") }.thenByDescending { it.long("createdAt") }).take(30).forEach { w ->
            PressRow({ onOpen(w.id) }) {
                Column(Modifier.weight(1f)) {
                    Text("${w.str("type")}, ${w.int("minutes")} min")
                    Muted(listOfNotNull(w.str("date")?.long(), INTENSITIES.firstOrNull { it.first == w.int("intensity") }?.second, w.str("note")).joinToString(" · "))
                }
            }
        }
    }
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
            app.edit { if (row == null) create("workouts", *fields) else update("workouts", row.id, *fields) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (row == null) "Log workout" else "Save changes") }
    if (row != null) TextButton({ app.delete("workouts", row.id, "Workout deleted"); sheet.close() }, enabled = !sheet.closing) { Text("Delete", color = MaterialTheme.colorScheme.error) }
}
