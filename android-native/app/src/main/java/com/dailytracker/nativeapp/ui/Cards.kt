@file:OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)

package com.dailytracker.nativeapp.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.id
import com.dailytracker.nativeapp.core.int
import com.dailytracker.nativeapp.core.long
import com.dailytracker.nativeapp.core.num
import com.dailytracker.nativeapp.core.rowOf
import com.dailytracker.nativeapp.core.str
import com.dailytracker.nativeapp.logic.Day
import com.dailytracker.nativeapp.logic.DayHabit
import com.dailytracker.nativeapp.logic.ENERGIES
import com.dailytracker.nativeapp.logic.MOODS
import com.dailytracker.nativeapp.logic.tapHabit
import kotlinx.coroutines.delay

@Composable
fun MoodCard(app: DailyApp, day: Day) = Panel("How are you today?") {
    val view = LocalView.current
    // Nothing is saved until both are picked: a half answer is not a mood log.
    var mood by remember(day.date, day.mood) { mutableStateOf(day.mood?.int("mood")) }
    val energy = day.mood?.int("energy")
    fun save(m: Int, e: Int) = app.edit {
        val had = live("moodLogs").any { it.str("date") == day.date }
        if (had) upsertForDate("moodLogs", day.date, "mood" to m, "energy" to e)
        else upsertForDate("moodLogs", day.date, "mood" to m, "energy" to e, "tags" to emptyList<String>())
    }
    FivePicker("Mood", MOODS, mood) { view.tick(); mood = it; if (energy != null) save(it, energy) }
    AnimatedVisibility(mood != null) {
        Column(Modifier.padding(top = 12.dp)) {
            FivePicker("Energy", ENERGIES, energy) { e -> view.tick(true); mood?.let { save(it, e) } }
            if (energy == null) Muted("Pick your energy to save.", Modifier.padding(top = 6.dp))
        }
    }
}

@Composable
fun HabitsCard(app: DailyApp, day: Day) = Panel("Habits", side = if (day.habitsDue > 0) "${day.habitsDone} of ${day.habitsDue}" else null) {
    if (day.paused) Muted("Paused: nothing is due today.")
    else if (day.habits.isEmpty()) {
        Muted(if (day.allHabits.isEmpty()) "No habits yet. Add one here, or import your backup from Me." else "Nothing due.")
        if (day.allHabits.isEmpty()) AddLine("Add a daily habit", 80) { name ->
            app.edit {
                create(
                    "habits", "name" to name, "icon" to "Repeat", "color" to "teal", "schedule" to rowOf("kind" to "daily"),
                    "archived" to false, "order" to (live("habits").maxOfOrNull { it.num("order") ?: 0.0 } ?: -1.0) + 1,
                )
            }
        }
    }
    day.habits.forEach { HabitLine(app, day, it) }
}

@Composable
private fun HabitLine(app: DailyApp, day: Day, h: DayHabit) {
    val view = LocalView.current
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val color = categoryColor(h.habit.color, dark)
    val target = h.habit.target
    val state = if (h.done) "Done" else if (h.resting) "Rest day" else if (target != null) "${h.count} of $target" else "Not done"
    Row(
        Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium)
            .combinedClickable(
                role = Role.Checkbox,
                onLongClickLabel = if (target != null) "Take a step back" else null,
                onLongClick = if (target != null) ({ view.tick(); app.edit { tapHabit(h.habit, day.date, back = true) } }) else null,
            ) { view.tick(success = !h.done); app.edit { tapHabit(h.habit, day.date) } }
            .semantics { stateDescription = state }
            .heightIn(min = 56.dp).padding(vertical = 6.dp).alpha(if (h.resting) 0.6f else 1f),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(h.habit.name, style = MaterialTheme.typography.bodyLarge)
            val unit = if (h.habit.perWeek == null) "day" else "week"
            val line = listOfNotNull(
                target?.let { "${h.count} / $it ${h.habit.unit.orEmpty()}".trim() },
                "Rest day".takeIf { h.resting },
                h.streak.takeIf { it > 0 }?.let { "$it $unit streak" },
            )
            if (line.isNotEmpty()) Muted(line.joinToString(" · "))
            if (target != null) {
                val p by animateFloatAsState((h.count.toFloat() / target).coerceIn(0f, 1f), label = "count")
                LinearProgressIndicator({ p }, Modifier.fillMaxWidth(0.8f).padding(top = 4.dp), color = color, trackColor = MaterialTheme.colorScheme.surfaceVariant, drawStopIndicator = {})
            }
        }
        Spacer(Modifier.width(12.dp))
        Tick(h.done, color)
    }
}

@Composable
fun TasksCard(app: DailyApp, day: Day) = Panel("Tasks", side = "${day.tasks.count { it.long("doneAt") == null }} to do") {
    val view = LocalView.current
    day.tasks.forEach { t ->
        val done = t.long("doneAt") != null
        val late = !done && t.str("dueDate").orEmpty() < day.date
        Row(
            Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium)
                .toggleable(done, role = Role.Checkbox) { on ->
                    view.tick(on)
                    app.edit { update("tasks", t.id, "doneAt" to if (on) now else null) }
                }.heightIn(min = 52.dp).padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Tick(done, MaterialTheme.colorScheme.primary)
            Column(Modifier.padding(start = 12.dp)) {
                Text(
                    t.str("title").orEmpty(), textDecoration = if (done) TextDecoration.LineThrough else null,
                    color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
                if (late) Text("Late", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
    AddLine("Add a task for this day", 200) { title ->
        app.edit { create("tasks", "title" to title, "dueDate" to day.date, "priority" to 2, "doneAt" to null) }
    }
}

/** A text field that adds what was typed and clears itself. */
@Composable
private fun AddLine(label: String, max: Int, onAdd: (String) -> Unit) {
    var text by rememberSaveable { mutableStateOf("") }
    fun add() { val v = text.trim(); if (v.isNotEmpty()) { text = ""; onAdd(v) } }
    OutlinedTextField(
        text, { text = it.take(max) }, Modifier.fillMaxWidth().padding(top = 8.dp), label = { Text(label) }, singleLine = true,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { add() }),
        trailingIcon = { IconButton(::add, enabled = text.isNotBlank()) { Icon(Icons.Outlined.Add, "Add") } },
    )
}

@Composable
fun WaterCard(app: DailyApp, day: Day) = Panel(null) {
    val view = LocalView.current
    // Reads the saved count, so quick taps build on each other.
    fun change(by: Int) {
        view.tick(by > 0 && day.glasses + by == day.waterGoal)
        app.edit {
            val now = live("waterLogs").firstOrNull { it.str("date") == day.date }?.int("glasses") ?: 0
            if (now + by >= 0) upsertForDate("waterLogs", day.date, "glasses" to now + by)
        }
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text("Water", style = MaterialTheme.typography.titleMedium)
            Row {
                AnimatedContent(day.glasses, transitionSpec = {
                    val up = if (targetState > initialState) 1 else -1
                    slideInVertically { it * up } togetherWith slideOutVertically { -it * up }
                }, label = "glasses") { Text("$it", style = MaterialTheme.typography.bodyMedium) }
                Muted(" of ${day.waterGoal} glasses")
            }
        }
        FilledTonalIconButton({ change(-1) }, enabled = day.glasses > 0) { Icon(Icons.Outlined.Remove, "Remove a glass") }
        Spacer(Modifier.width(4.dp))
        FilledTonalIconButton({ change(1) }) { Icon(Icons.Outlined.Add, "Add a glass") }
    }
    val p by animateFloatAsState((day.glasses.toFloat() / day.waterGoal).coerceIn(0f, 1f), label = "water")
    LinearProgressIndicator({ p }, Modifier.fillMaxWidth().padding(top = 10.dp).height(6.dp), trackColor = MaterialTheme.colorScheme.surfaceVariant, drawStopIndicator = {})
}

/** Saves shortly after typing stops, and at once when leaving the day or the app. */
@Composable
fun JournalCard(app: DailyApp, day: Day) = Panel("Journal") {
    var draft by remember(day.date) { mutableStateOf<String?>(null) }
    var focused by remember { mutableStateOf(false) }
    val saved by rememberUpdatedState(day.journal)
    fun save() {
        val text = draft ?: return
        if (text != saved) app.edit { upsertForDate("journal", day.date, "body" to text) }
    }
    LaunchedEffect(draft) { if (draft != null) { delay(500); save() } }
    // Once saved and left alone, follow the stored text again so edits from other devices show.
    LaunchedEffect(draft, day.journal, focused) { if (!focused && draft == day.journal) draft = null }
    DisposableEffect(day.date) { onDispose { save() } }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { save() }
    OutlinedTextField(
        draft ?: day.journal, { draft = it.take(200_000) },
        Modifier.fillMaxWidth().onFocusChanged { focused = it.isFocused }, minLines = 3,
        placeholder = { Text("Write a line, or a page.") },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
    )
}
