@file:OptIn(ExperimentalLayoutApi::class)

package com.dailytracker.nativeapp.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import com.dailytracker.nativeapp.phone.mayNotify
import java.time.DayOfWeek
import java.time.format.TextStyle
import java.util.Locale

@Composable
fun HabitForm(app: DailyApp, habit: Habit?, weekly: Boolean, wso: Int, today: DateKey, sheet: SheetActions) {
    var name by rememberSaveable { mutableStateOf(habit?.name.orEmpty()) }
    var icon by rememberSaveable { mutableStateOf(habit?.let { iconFor(it.icon, it.name) } ?: "Target") }
    var iconPicked by rememberSaveable { mutableStateOf(habit != null) }
    var color by rememberSaveable { mutableStateOf(habit?.color ?: "teal") }
    // 0 is a daily habit.
    var perWeek by rememberSaveable { mutableIntStateOf(if (habit != null) habit.perWeek ?: 0 else if (weekly) 1 else 0) }
    var rest by rememberSaveable { mutableStateOf(habit?.restDays?.toList().orEmpty()) }
    var counting by rememberSaveable { mutableStateOf(habit?.target != null) }
    var target by rememberSaveable { mutableStateOf(habit?.target?.toString().orEmpty()) }
    var unit by rememberSaveable { mutableStateOf(habit?.unit.orEmpty()) }
    var reminder by rememberSaveable { mutableStateOf(habit?.row?.str("reminderTime")) }
    val context = LocalContext.current
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (!it) app.say("Notifications are off for Daily, so this reminder stays silent.") }
    var tried by rememberSaveable { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf(false) }
    val goal = parseTarget(target)
    val dark = isDarkNow()

    Input("Name", name, 80, "Give your habit a name.".takeIf { tried && name.isBlank() }) {
        name = it
        if (!iconPicked) suggestIcon(it)?.let { i -> icon = i }
    }
    Choices("How often", listOf(false to "Every day", true to "Weekly"), perWeek > 0) { perWeek = if (it) maxOf(perWeek, 1) else 0 }
    if (perWeek > 0) Choices("Times a week", (1..7).map { it to "$it" }, perWeek) { perWeek = it }
    else Column {
        Muted("Rest days (never counted as missed)")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for (i in 0..6) {
                val d = (i + wso) % 7
                val label = DayOfWeek.of(if (d == 0) 7 else d).getDisplayName(TextStyle.SHORT, Locale.UK)
                FilterChip(d in rest, { rest = if (d in rest) rest - d else rest + d }, { Text(label) })
            }
        }
    }
    Row(Modifier.fillMaxWidth().toggleable(counting, role = Role.Switch) { counting = it }, verticalAlignment = Alignment.CenterVertically) {
        Text("Track a number, like pages or steps", Modifier.weight(1f))
        Switch(counting, null)
    }
    if (counting) {
        Input("Target", target, 9, "Enter a whole number from 2 to 1,00,000.".takeIf { tried && goal == null }, type = KeyboardType.Number) { target = it }
        Input("Unit (optional)", unit, 24, hint = "For example pages.") { unit = it }
    }
    SwitchRow("Remind me", reminder != null) { on ->
        reminder = if (on) "09:00" else null
        if (on && Build.VERSION.SDK_INT >= 33 && !context.mayNotify()) ask.launch(Manifest.permission.POST_NOTIFICATIONS)
    }
    reminder?.let { TimeField("Reminder time", it, Modifier.fillMaxWidth()) { t -> reminder = t } }
    Column {
        Muted("Icon")
        FlowRow {
            HABIT_ICONS.forEach { (id, image) ->
                IconToggleButton(icon == id, { icon = id; iconPicked = true }) { Icon(image, id) }
            }
        }
    }
    Column {
        Muted("Colour")
        FlowRow {
            HABIT_COLORS.forEach { c ->
                Box(
                    Modifier.size(48.dp).selectable(color == c, role = Role.RadioButton) { color = c }.semantics { contentDescription = c }.padding(6.dp)
                        .border(2.dp, if (color == c) MaterialTheme.colorScheme.onSurface else Color.Transparent, CircleShape)
                        .padding(5.dp).clip(CircleShape).background(categoryColor(c, dark)),
                )
            }
        }
    }
    Button({
        tried = true
        if (name.isNotBlank() && (!counting || goal != null)) {
            val input = HabitInput(name, icon, color, perWeek.takeIf { it > 0 }, rest, goal.takeIf { counting }, unit)
            val time = reminder
            app.edit { update("habits", saveHabit(habit?.id, input, today), "reminderTime" to (time ?: Unset)) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (habit == null) "Add habit" else "Save") }
    if (habit != null) Row {
        TextButton({
            app.edit { update("habits", habit.id, "archived" to !habit.archived) }
            app.say(if (habit.archived) "Habit restored" else "Habit archived") { update("habits", habit.id, "archived" to habit.archived) }
            sheet.close()
        }, enabled = !sheet.closing) { Text(if (habit.archived) "Restore" else "Archive") }
        TextButton({ deleting = true }, enabled = !sheet.closing) { Text("Delete", color = MaterialTheme.colorScheme.error) }
    }
    if (deleting && habit != null) AlertDialog(
        { deleting = false },
        title = { Text("Delete this habit?") }, text = { Text("Its history goes with it. Archive it instead to keep the history.") },
        confirmButton = { TextButton({ deleting = false; app.delete("habits", habit.id, "Habit deleted"); sheet.close() }) { Text("Delete") } },
        dismissButton = { TextButton({ deleting = false }) { Text("Keep it") } },
    )
}

@Composable
fun StatsPage(app: DailyApp, h: Habit, wso: Int, onBack: () -> Unit) {
    val today = todayKey()
    var editing by rememberSaveable { mutableStateOf(false) }
    fun percent(days: Int) = "${Math.round(h.rate(today.plusDays(1 - days), today, wso) * 100)}%"
    fun runs(n: Int) = "$n ${if (h.perWeek == null) "day" else "week"}${if (n == 1) "" else "s"}"
    val unit = h.unit?.let { " $it" }.orEmpty()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle(h.name, onBack = onBack) { TextButton({ editing = true }) { Text("Edit") } }
        Panel(null) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row {
                    Figure("Current streak", runs(h.streak(today, wso)), Modifier.weight(1f))
                    Figure("Best streak", runs(h.best(wso)), Modifier.weight(1f))
                }
                Row {
                    Figure("Last 30 days", percent(30), Modifier.weight(1f))
                    Figure("Last 12 weeks", percent(84), Modifier.weight(1f))
                }
                if (h.target != null) Row {
                    Figure("Average per day", "%.1f".format(Locale.UK, h.average(today)).removeSuffix(".0") + unit, Modifier.weight(1f))
                    Figure("Best day", h.bestDay()?.let { (_, n) -> grouped(n.toLong()) + unit } ?: "Nothing yet", Modifier.weight(1f))
                }
            }
        }
        Panel("Last 12 weeks") { Heatmap(h, today, wso) }
    }
    if (editing) FormSheet("Edit habit", { editing = false }) { HabitForm(app, h, false, wso, today, it) }
}

/** One column a week, one square a day: filled when done, part filled by count, outlined on rest days. */
@Composable
private fun Heatmap(h: Habit, today: DateKey, wso: Int) {
    val color = categoryColor(h.color, isDarkNow())
    val empty = MaterialTheme.colorScheme.surfaceVariant
    val rest = MaterialTheme.colorScheme.outline
    val first = today.weekStart(wso).plusDays(-11 * 7)
    val days = generateSequence(first) { it.plusDays(1) }.takeWhile { it <= today }.toList()
    val summary = "Done on ${days.count(h::doneOn)} of the last ${days.size} days"
    Canvas(Modifier.fillMaxWidth().aspectRatio(12f / 7f).semantics { contentDescription = summary }) {
        val cell = size.width / 12
        val box = Size(cell * 0.84f, cell * 0.84f)
        val round = CornerRadius(cell * 0.18f)
        days.forEachIndexed { i, d ->
            val at = Offset(i / 7 * cell, i % 7 * cell)
            val share = if (h.doneOn(d)) 1f else h.target?.let { h.countOn(d).toFloat() / it } ?: 0f
            if (share == 0f && h.neutral(d)) drawRoundRect(rest, at, box, round, Stroke(1.dp.toPx()))
            else {
                drawRoundRect(empty, at, box, round)
                if (share > 0f) drawRoundRect(color, at, box, round, alpha = 0.25f + 0.75f * share.coerceAtMost(1f))
            }
        }
    }
    Muted(summary, Modifier.padding(top = 10.dp))
}

@Composable
fun PausePage(app: DailyApp, data: Snapshot, onBack: () -> Unit) {
    val today = todayKey()
    val pauses = data.live("pauses").sortedByDescending { it.str("from") }
    val active = pauses.firstOrNull { pausedOn(listOf(it), today) }
    var from by rememberSaveable { mutableStateOf(today) }
    var dated by rememberSaveable { mutableStateOf(false) }
    var until by rememberSaveable { mutableStateOf<String?>(null) }
    var note by rememberSaveable { mutableStateOf("") }
    var tried by rememberSaveable { mutableStateOf(false) }
    val end = until
    val problem = if (!dated) null else if (end == null) "Choose when it ends." else if (end < from) "The end date is before the start." else null
    Column(
        Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ScreenTitle("Pause", "Plan a break without losing streaks", onBack)
        if (active != null) Panel(active.str("until")?.let { "Paused until ${it.short()}" } ?: "Paused until you resume") {
            active.str("note")?.let { Muted(it) }
            Button({ app.edit { resumePause(active, today) } }) { Text("Resume today") }
        }
        Panel("Pause habits") {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Muted("Streaks and rates skip these days. Nothing counts as missed.")
                DateField("From", from) { from = it }
                Choices("Until", listOf(false to "I resume", true to "A date"), dated) { dated = it }
                if (dated) DateField("End date", until, error = problem.takeIf { tried }) { until = it }
                Input("Note (optional)", note, 80) { note = it }
                Button({
                    tried = true
                    if (problem == null) {
                        val fields = arrayOf("from" to from, "until" to end.takeIf { dated }, "note" to noteOf(note))
                        app.edit { create("pauses", *fields) }
                        app.say("Pause added")
                        note = ""; dated = false; until = null; from = today; tried = false
                    }
                }) { Text("Start pause") }
            }
        }
        pauses.forEach { p ->
            val line = p.str("from").orEmpty().short() + (p.str("until")?.let { " to ${it.short()}" } ?: ", until you resume")
            Bar {
                Column(Modifier.weight(1f).padding(start = 16.dp)) { Text(line); p.str("note")?.let { Muted(it) } }
                IconButton({ app.delete("pauses", p.id, "Pause deleted") }) { Icon(Icons.Outlined.Delete, "Delete pause $line") }
            }
        }
    }
}
