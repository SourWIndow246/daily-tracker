package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.roundToInt

// The detailed look at each area on Trends.

/** Days a chart needs before it says anything. */
private const val ENOUGH = 3
/** Days before a line is worth smoothing. */
private const val SMOOTH_DAYS = 14

private fun one(n: Double) = "%.1f".format(Locale.ROOT, n)

fun iconOf(area: Area): ImageVector = when (area) {
    Area.Mood -> Lines.Sun; Area.Sleep -> Lines.Bed; Area.Habits -> Lines.Repeat; Area.Money -> Lines.Wallet; Area.Water -> Lines.Drops
    Area.Steps -> Lines.Pulse; Area.Workouts -> Lines.Dumbbell; Area.Weight -> Lines.Scale; Area.Focus -> Lines.Timer; Area.Tasks -> Lines.Tasks
    Area.Medicines -> Lines.Pill; Area.Journal -> Lines.Journal; Area.Cycle -> Lines.Calendar
}

fun colorOf(area: Area): String = when (area) {
    Area.Mood -> "teal"; Area.Sleep -> "indigo"; Area.Habits -> "teal"; Area.Money -> "amber"; Area.Water -> "sky"; Area.Steps -> "emerald"
    Area.Workouts -> "orange"; Area.Weight -> "violet"; Area.Focus -> "violet"; Area.Tasks -> "sky"; Area.Medicines -> "rose"; Area.Journal -> "slate"; Area.Cycle -> "pink"
}

/** Two figures side by side; an odd one keeps the left half. */
@Composable
fun Figures(vararg all: @Composable (Modifier) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
    all.toList().chunked(2).forEach { pair ->
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            pair.forEach { it(Modifier.weight(1f)) }
            if (pair.size == 1) Spacer(Modifier.weight(1f))
        }
    }
}

/** A number under its name, with a quiet line below it. */
@Composable
fun Noted(label: String, value: String, note: String?, modifier: Modifier, color: Color = MaterialTheme.colorScheme.onSurface) = Column(modifier) {
    Figure(label, value, color = color)
    note?.let { Muted(it) }
}

/** Something on the left, its number on the right. */
@Composable
fun Fact(label: String, value: String, under: String? = null, dot: Color? = null) = Row(
    Modifier.fillMaxWidth().padding(vertical = 6.dp).semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
) {
    dot?.let { Box(Modifier.size(10.dp).clip(CircleShape).background(it)) }
    Column(Modifier.weight(1f)) { Text(label); under?.let { Muted(it) } }
    Text(value, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.End)
}

/** A part of a whole: name, number, and a bar that grows in. */
@Composable
fun ShareRow(name: String, value: String, share: Float, color: Color, under: String? = null) = Column(Modifier.padding(vertical = 7.dp).semantics(mergeDescendants = true) {}) {
    var on by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { on = true }
    val grown by animateFloatAsState(if (on) share else 0f, tween(500, easing = EaseOut), label = "share")
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(name, Modifier.weight(1f).padding(end = 10.dp))
        Text(value, fontWeight = FontWeight.SemiBold)
    }
    Bar(grown, color, Modifier.padding(vertical = 6.dp))
    under?.let { Muted(it) }
}

/** Plain sentences, one under the other. */
@Composable
fun Says(title: String, lines: List<String>) { if (lines.isNotEmpty()) Panel(title) { lines.forEach { Text(it, Modifier.padding(vertical = 4.dp)) } } }

/** One suggestion is read in full. More are short lines: touching one opens its reason and the way to help, and closes the last. */
@Composable
fun TipsPanel(title: String, tips: List<Tip>, few: Int, open: (String) -> Unit, study: ((Area) -> Unit)? = null) {
    if (tips.isEmpty()) return
    var all by rememberSaveable { mutableStateOf(false) }
    var reading by rememberSaveable { mutableStateOf<String?>(tips.first().title) }
    val shown = if (all) tips else tips.take(few)
    val alone = shown.size == 1
    val more = if (tips.size == 2) "Show both" else "Show all ${tips.size}"
    Panel(title, side = "Mostly the last 30 days", action = { if (tips.size > few) TextButton({ all = !all }) { Text(if (all) "Show fewer" else more) } }) {
        shown.forEachIndexed { i, t ->
            key(t.title) {
                if (i > 0) Hairline()
                TipLine(t, alone, alone || reading == t.title, { reading = if (reading == t.title) null else t.title }, open, study)
            }
        }
        // Under one of several there is nothing yet to explain.
        if (all) Muted(TIPS_EXPLAINED, Modifier.padding(top = 10.dp)) else if (tips.size <= few) Muted(NOT_ADVICE, Modifier.padding(top = 10.dp))
    }
}

@Composable
private fun ColumnScope.TipLine(t: Tip, alone: Boolean, on: Boolean, onTouch: () -> Unit, open: (String) -> Unit, study: ((Area) -> Unit)?) {
    val turn by animateFloatAsState(if (on) 180f else 0f, label = "turn")
    val words: @Composable RowScope.() -> Unit = {
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(t.title, Modifier.weight(1f), fontWeight = FontWeight.Medium)
                if (!alone) Icon(Lines.Down, null, Modifier.padding(start = 8.dp).size(17.dp).rotate(turn), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            // The reason is a stop of its own for a screen reader, not part of the line's name.
            AnimatedVisibility(on) { Muted(t.why, Modifier.padding(top = 2.dp).semantics(mergeDescendants = true) {}) }
            AnimatedVisibility(!on && t.fact.isNotEmpty()) { Muted(t.fact) }
        }
    }
    if (alone) Row(content = words) else PressRow(onTouch, Modifier.semantics { stateDescription = if (on) "Reason shown" else "Reason hidden" }, words)
    // Advice about something logged on Today, or about focus, has no screen of its own: it leads to the numbers behind it.
    val own = t.open != "Today" && t.open != "Focus"
    if (own || study != null) AnimatedVisibility(on) {
        OutlinedButton({ if (own) open(t.open) else study?.invoke(t.area) }, Modifier.padding(top = 2.dp, bottom = if (alone) 0.dp else 10.dp)) {
            Text(if (own) "Open ${t.open}" else "See your ${t.area.name.lowercase()}")
        }
    }
}

/** The days drawn out, with the 7-day average over them once there are enough. */
@Composable
fun DaysPanel(title: String, s: Study, color: Color, show: (Double) -> String, bars: Boolean = false, range: ClosedFloatingPointRange<Double>? = null, side: String? = null) = Panel(title, side = side) {
    val left = ENOUGH - s.days.size
    if (left > 0) return@Panel Muted("Log ${plural(left, "more day", "more days")} to see your trend.")
    val smooth = remember(s) { if (s.days.size < SMOOTH_DAYS) null else movingAverage(s.days.map { DayWeight(it.first, it.second) }) }
    key(s.days.first().first, s.days.last().first) {
        Chart(s.days.map { Point(it.first, it.second) }, color, "$title, ${s.days.size} days, average ${show(s.average ?: 0.0)}", show, bars, range, smooth, s.goal)
    }
    val notes = listOfNotNull(
        "The ${if (bars) "" else "strong "}line is the 7-day average.".takeIf { smooth != null }, "The dashes mark your goal.".takeIf { s.goal != null },
        when (s.drift) { Drift.Up -> "It has been going up overall."; Drift.Down -> "It has been going down overall."; Drift.Steady -> "No clear rise or fall overall."; null -> null },
    )
    if (notes.isNotEmpty()) Muted(notes.joinToString(" "), Modifier.padding(top = 8.dp))
}

/** The average of each weekday, once most of them have come round three times. */
@Composable
fun WeekdaysPanel(s: Study, color: Color, weekStartsOn: Int, show: (Double) -> String) {
    if (s.weekdays.isEmpty()) return
    val order = (0..6).map { (it + weekStartsOn) % 7 }
    val side = listOfNotNull(s.best?.let { "highest on ${weekdayName(it)}s" }, s.worst?.let { "lowest on ${weekdayName(it)}s" }).joinToString(", ").ifEmpty { "No day stands out" }.replaceFirstChar(Char::uppercase)
    Panel("By day of the week", side = side) {
        Columns(order.map { weekdayName(it, TextStyle.SHORT) }, listOf(Series("Average", color, order.map { s.weekdays[it] ?: 0.0 })), "Average by day of the week. $side") { i ->
            "${weekdayName(order[i])}: ${s.weekdays[order[i]]?.let(show) ?: "not enough days yet"}"
        }
    }
}

/** What every area shows: its figures, its days, and its week. */
@Composable
private fun Studied(
    s: Study, was: Study, color: Color, weekStartsOn: Int, average: String, chart: String, show: (Double) -> String, diff: (Double) -> String = show,
    bars: Boolean = false, range: ClosedFloatingPointRange<Double>? = null, more: List<Triple<String, String, String?>> = emptyList(),
) {
    Panel(null) {
        val goal: Triple<String, String, String?>? = s.met?.let { Triple("Reached your goal", "$it of ${s.days.size}", "days, ${(it * 100.0 / maxOf(1, s.days.size)).roundToInt()}%") }
        val all = listOf(Triple(average, s.average?.let(show) ?: "–", change(s.average, was.average, diff))) + listOfNotNull(goal) +
            (if (s.days.size < 2) emptyList() else listOf(Triple("Highest", show(s.high!!.second), s.high.first.long()), Triple("Lowest", show(s.low!!.second), s.low.first.long()))) + more
        Figures(*all.map<Triple<String, String, String?>, @Composable (Modifier) -> Unit> { (l, v, n) -> { m -> Noted(l, v, n, m) } }.toTypedArray())
    }
    DaysPanel(chart, s, color, show, bars, range)
    WeekdaysPanel(s, color, weekStartsOn, show)
}

/** One area in full. */
@Composable
fun AreaView(area: Area, now: Areas, was: Areas, today: DateKey, onWorkout: (String) -> Unit) {
    val color = categoryColor(colorOf(area), isDarkNow())
    val set = now.s.settings
    val week = set.weekStartsOn
    when (area) {
        Area.Mood -> MoodStudy(now, was, color, week)
        Area.Sleep -> SleepStudy(now, was, color, week)
        Area.Habits -> HabitStudy(now, was, color, week, today)
        Area.Water -> {
            if (now.water.days.isEmpty()) return Empty("No water logged in this period", "Tap + on the water card and your days will add up here.")
            val streak = waterStreak(now.s.live("waterLogs"), set.waterGoal, today)
            Studied(now.water, was.water, color, week, "A day", "Glasses a day", { "${one(it).removeSuffix(".0")} glasses" }, bars = true, more = listOf(Triple("Goal streak", plural(streak, "day"), null)))
        }
        Area.Steps -> {
            if (now.steps.days.isEmpty()) return Empty("No steps in this period", "Turn on step counting under Me, Steps.")
            Studied(now.steps, was.steps, color, week, "A day", "Steps a day", { grouped(it.toLong()) }, bars = true, more = listOf(Triple("In all", grouped(now.steps.total.toLong()), null)))
        }
        Area.Workouts -> WorkoutStudy(now, color, week, onWorkout)
        Area.Weight -> WeightStudy(now, was)
        Area.Focus -> FocusStudy(now, color, week)
        Area.Tasks -> TaskStudy(now, color, week)
        Area.Medicines -> MedStudy(now, color)
        Area.Journal -> {
            val j = now.journal
            if (j.days.isEmpty()) return Empty("Nothing written in this period", "A line on Today is enough to start.")
            Panel(null) {
                Figures(
                    { Noted("Days written", "${j.days.size} of ${now.base.days.size}", "${j.days.size * 100 / now.base.days.size}%", it) }, { Noted("Words in all", grouped(j.total.toLong()), null, it) },
                    { Noted("Words a time", "${j.average!!.roundToInt()}", null, it) }, { Noted("Longest", "${j.high!!.second.toInt()} words", j.high.first.long(), it) },
                )
            }
            DaysPanel("Words a day", j, color, { "${it.toInt()} words" }, bars = true)
            WeekdaysPanel(j, color, week) { "${it.roundToInt()} words" }
        }
        Area.Cycle -> CycleStudy(now, color)
        Area.Money -> Unit
    }
}

@Composable
private fun MoodStudy(now: Areas, was: Areas, color: Color, week: Int) {
    val s = now.mood
    if (s.days.isEmpty()) return Empty("No mood logged in this period", "A quick check-in on Today each day shows what lifts you up.")
    Studied(
        s, was.mood, color, week, "Average mood", "Mood over time", { if (it % 1 == 0.0) MOODS[it.toInt() - 1] else "${one(it)} / 5" }, ::one, range = 1.0..5.0,
        more = listOfNotNull(now.energy.average?.let { Triple("Average energy", "${one(it)} / 5", change(it, was.energy.average, ::one)) }, Triple("Days logged", "${s.days.size} of ${now.base.days.size}", null)),
    )
    Panel("How often each mood") {
        MOODS.indices.reversed().forEach { i ->
            val n = s.days.count { it.second.toInt() == i + 1 }
            ShareRow(MOODS[i], plural(n, "day"), n.toFloat() / s.days.size, color)
        }
    }
    val impacts = tagImpacts(now.base.moods)
    Panel("What shifts your mood", side = "Days with a tag against days without it") {
        if (impacts.isEmpty()) Muted("Use a tag on at least 3 days and it will show here how it relates to your mood.")
        impacts.forEach { Text(it.text, Modifier.padding(vertical = 4.dp)) }
    }
}

@Composable
private fun SleepStudy(now: Areas, was: Areas, color: Color, week: Int) {
    val s = now.sleep
    if (s.days.isEmpty()) return Empty("No sleep logged in this period", "Log last night on Today and your nights will add up here.")
    val hours = { h: Double -> fmtMinutes((h * 60).roundToInt()) }
    val short = s.days.sumOf { maxOf(0.0, (s.goal ?: 0.0) - it.second) }
    Studied(
        s, was.sleep, color, week, "A night, with naps", "Hours slept", hours, bars = true,
        more = listOfNotNull(Triple("Short of goal, in all", hours(short), null), now.sleepQuality?.let { Triple("Average quality", "${one(it)} / 5", null) }),
    )
    Panel("Your rhythm") {
        now.bedtime?.let { (at, off) -> Fact("Usual bedtime", clockTime(at), if (off < 30) "Very regular, within ${fmtMinutes(off)}" else "Moves by about ${fmtMinutes(off)}") }
        now.waking?.let { (at, off) -> Fact("Usual wake time", clockTime(at), if (off < 30) "Very regular, within ${fmtMinutes(off)}" else "Moves by about ${fmtMinutes(off)}") }
        now.weekendSleep?.let { (free, work) -> Fact("Waking on weekends", hours(free), "${hours(work)} on weekdays") }
        if (now.naps.isNotEmpty()) Fact("Naps", "${now.naps.size}", "${fmtMinutes(now.naps.sumOf { it.int("minutes") ?: 0 } / now.naps.size)} each on average")
    }
}

@Composable
private fun HabitStudy(now: Areas, was: Areas, color: Color, week: Int, today: DateKey) {
    val s = now.habits
    if (now.habitRates.isEmpty() && now.clean.isEmpty()) return Empty("No habits to study yet", "Add one under Habits. Its first full day will show here.")
    if (s.days.isNotEmpty()) Studied(s, was.habits, color, week, "Done, on average", "Done each day", { "${it.roundToInt()}%" }, { "${it.roundToInt()} points" }, bars = true, range = 0.0..100.0)
    if (now.habitRates.isNotEmpty()) Panel("Each habit", side = "How often it was done when it was due") {
        now.habitRates.forEach { r ->
            val streak = r.habit.streak(today, week)
            val unit = if (r.habit.perWeek == null) "day" else "week"
            val by = r.now?.let { now -> r.before?.let { now - it } }
            ShareRow(
                r.habit.name, r.now?.let { "$it%" } ?: "–", (r.now ?: 0) / 100f, categoryColor(r.habit.color, isDarkNow()),
                listOfNotNull(if (r.now == null) "Nothing was due" else null, by?.let { if (it == 0) "Same as before" else "${if (it > 0) "Up" else "Down"} ${Math.abs(it)} points" }, if (streak > 0) "${plural(streak, unit)} in a row" else null, "best ${r.habit.best(week)}").joinToString(" · ").replaceFirstChar(Char::uppercase),
            )
        }
    }
    if (now.clean.isNotEmpty()) Panel("Bad habits", side = "Days marked clean") {
        now.clean.forEach { (b, n) -> ShareRow(b.name, "$n of ${now.base.days.size}", n.toFloat() / now.base.days.size, color, "${plural(b.streak(today), "day")} clean now · best ${b.best(today)}") }
    }
}

private const val HISTORY_STEP = 30

@Composable
private fun WorkoutStudy(now: Areas, color: Color, week: Int, onOpen: (String) -> Unit) {
    val rows = now.base.workoutRows
    if (rows.isEmpty()) return Empty("No workouts in this period", "Log a walk, a run or a session at the gym to see your weekly minutes.", "Log a workout") { onOpen("") }
    val active = rows.mapNotNull { it.str("date") }.distinct().size
    Panel(null) {
        Figures(
            { Noted("Time moving", fmtMinutes(now.workoutMinutes), null, it) }, { Noted("Workouts", "${rows.size}", null, it) },
            { Noted("Each lasts about", fmtMinutes(now.workoutMinutes / rows.size), null, it) }, { Noted("Active days", "$active of ${now.base.days.size}", null, it) },
        )
    }
    val weeks = workoutWeeks(rows, week)
    if (weeks.size > 1) Panel("Minutes per week") {
        Chart(weeks.map { Point(it.key, it.value.toDouble()) }, color, "Workout minutes over ${weeks.size} weeks", { "${it.toInt()} min that week" }, bars = true, axis = { "${it.toInt()} min" })
    }
    WeekdaysPanel(now.workouts, color, week) { "${it.roundToInt()} min" }
    Panel("By type") {
        rows.groupBy { it.str("type").orEmpty() }.map { (t, r) -> Triple(t, r.size, r.sumOf { it.int("minutes") ?: 0 }) }.sortedByDescending { it.third }
            .forEach { (t, n, m) -> ShareRow(t, fmtMinutes(m), m.toFloat() / maxOf(1, now.workoutMinutes), color, plural(n, "time")) }
    }
    Panel("By effort") {
        INTENSITIES.forEach { (k, name) -> rows.count { it.int("intensity") == k }.let { n -> ShareRow(name, plural(n, "workout"), n.toFloat() / rows.size, color) } }
    }
    Panel("History") {
        var shown by rememberSaveable { mutableIntStateOf(HISTORY_STEP) }
        rows.sortedWith(compareByDescending<Row> { it.str("date") }.thenByDescending { it.long("createdAt") }).take(shown).forEach { w ->
            PressRow({ onOpen(w.id) }) {
                Column(Modifier.weight(1f)) {
                    Text("${w.str("type")}, ${w.int("minutes")} min")
                    Muted(listOfNotNull(w.str("date")?.long(), INTENSITIES.firstOrNull { it.first == w.int("intensity") }?.second, w.str("note")).joinToString(" · "))
                }
                Arrow()
            }
        }
        if (rows.size > shown) TextButton({ shown += HISTORY_STEP }) { Text("Show more (${rows.size - shown} left)") }
    }
}

@Composable
private fun WeightStudy(now: Areas, was: Areas) {
    val s = now.weight
    if (s.days.isEmpty()) return Empty("No weight logged in this period", "Log it from + or Me, Weight.")
    val unit = now.s.settings.weightUnit
    val show = { kg: Double -> weightText(kg, unit) }
    val facts = now.weightFacts
    Panel(null) {
        Figures(
            { Noted("Latest", show(s.days.last().second), s.days.last().first.long(), it) },
            { Noted("Average", show(s.average!!), change(s.average, was.weight.average, show), it) },
            { Noted("Highest", show(s.high!!.second), s.high.first.long(), it) }, { Noted("Lowest", show(s.low!!.second), s.low.first.long(), it) },
            { Noted("Pace", facts.perWeek?.let { w -> "${weightDelta(w, unit)} a week" } ?: "–", if (facts.perWeek == null) "Needs 4 weigh-ins over 2 weeks" else null, it) },
            { m -> now.s.settings.goalWeightKg?.let { g -> Noted("Goal of ${show(g)}", facts.goalOn?.let { "Around ${it.short()}" } ?: weightDelta(s.days.last().second - g, unit), if (facts.goalOn == null) "From your latest" else "If this pace holds, ${facts.goalOn.take(4)}", m) } ?: Spacer(m) },
        )
    }
    Panel("Weight") { key(now.base.days.size) { WeightTrend(now.s, now.base.days.size) } }
}

@Composable
private fun FocusStudy(now: Areas, color: Color, week: Int) {
    if (now.focusSessions == 0) return Empty("No focus time in this period", "Start a timer from + and your sessions will add up here.")
    val total = now.focusMinutes
    Panel(null) {
        Figures(
            { Noted("Focused", fmtMinutes(total), null, it) }, { Noted("Sessions", "${now.focusSessions}", "${fmtMinutes(total / now.focusSessions)} each", it) },
            { Noted("A day, on average", fmtMinutes((now.focus.average ?: 0.0).roundToInt()), null, it) }, { m -> now.focus.high?.let { Noted("Best day", fmtMinutes(it.second.toInt()), it.first.long(), m) } },
        )
    }
    val show = { n: Double -> fmtMinutes(n.roundToInt()) }
    DaysPanel("Focus each day", now.focus, color, show, bars = true)
    Panel("When you focus") { now.focusParts.forEach { (part, n) -> ShareRow(part, fmtMinutes(n), n.toFloat() / maxOf(1, total), color) } }
    Panel("What on") { now.focusTopics.take(8).forEach { (name, n) -> ShareRow(name, fmtMinutes(n), n.toFloat() / maxOf(1, total), color) } }
    WeekdaysPanel(now.focus, color, week, show)
}

@Composable
private fun TaskStudy(now: Areas, color: Color, week: Int) {
    val t = now.taskFacts
    if (t.done == 0 && t.open == 0) return Empty("No tasks in this period", "Tasks you tick off will add up here.")
    Panel(null) {
        Figures(
            { Noted("Done", "${t.done}", null, it) }, { Noted("Done on time", if (t.dated == 0) "–" else "${t.onTime * 100 / t.dated}%", if (t.dated == 0) "None had a due date" else "${t.onTime} of ${t.dated} with a due date", it) },
            { Noted("Still open", "${t.open}", if (t.overdue > 0) "${t.overdue} late" else "None late", it) },
            { Noted("Usual wait", t.usualDays?.let { d -> if (d < 1) "Under a day" else plural(d.roundToInt(), "day") } ?: "–", "From adding to done", it) },
        )
    }
    val show = { n: Double -> "${one(n).removeSuffix(".0")} done" }
    if (now.tasks.days.isNotEmpty()) { DaysPanel("Done each day", now.tasks, color, show, bars = true); WeekdaysPanel(now.tasks, color, week, show) }
}

@Composable
private fun MedStudy(now: Areas, color: Color) {
    val share = now.medShare ?: return Empty("No doses due in this period", "Doses you tick on Today will add up here.")
    Panel(null) { Figures({ Noted("Taken", "${share.roundToInt()}%", "${now.meds.sumOf { m -> m.taken }} of ${now.meds.sumOf { m -> m.due }} doses", it) }) }
    now.meds.forEach { m ->
        Panel(m.title, side = "${m.taken} of ${m.due} doses ticked") { m.times.forEach { ShareRow(it.time, "${it.percent}%", it.percent / 100f, color) } }
    }
    Muted("This counts what you ticked. For anything about the medicine itself, ask your doctor or pharmacist.", Modifier.padding(horizontal = 4.dp))
}

@Composable
private fun CycleStudy(now: Areas, color: Color) {
    val lengths = now.cycles.map { it.second }
    if (lengths.isEmpty()) return Empty("Not enough yet", "Once two periods are logged, the length of your cycles shows here.")
    Panel(null) {
        Figures(
            { Noted("Usual cycle", now.usualCycle?.let { n -> "$n days" } ?: "–", if (now.usualCycle == null) "Needs 2 cycles" else "Over the last ${now.cyclesUsed} cycles", it) }, { Noted("From shortest to longest", "${lengths.min()} to ${lengths.max()}", "days", it) },
            { m -> now.periodDays?.let { Noted("Usual period", plural(it.roundToInt(), "day"), null, m) } },
        )
    }
    if (lengths.size > 1) Panel("Length of each cycle") {
        Columns(now.cycles.map { it.first.short() }, listOf(Series("Days", color, lengths.map { it.toDouble() })), "Cycle lengths from ${lengths.min()} to ${lengths.max()} days") { "From ${now.cycles[it].first.long()}: ${lengths[it]} days" }
    }
    if (now.symptoms.isNotEmpty()) Panel("Symptoms in this period") { now.symptoms.forEach { (name, n) -> Fact(name, plural(n, "day")) } }
    Muted(CYCLE_NOTICE, Modifier.padding(horizontal = 4.dp))
}
