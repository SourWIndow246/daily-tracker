@file:OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.id
import com.dailytracker.app.core.int
import com.dailytracker.app.core.long
import com.dailytracker.app.core.str
import com.dailytracker.app.logic.Day
import com.dailytracker.app.logic.DayHabit
import com.dailytracker.app.logic.ENERGIES
import com.dailytracker.app.logic.Habit
import com.dailytracker.app.logic.HabitInput
import com.dailytracker.app.logic.iconFor
import com.dailytracker.app.logic.addWater
import com.dailytracker.app.logic.MOODS
import com.dailytracker.app.logic.MOOD_TAGS
import com.dailytracker.app.logic.noteOf
import com.dailytracker.app.logic.tags
import com.dailytracker.app.logic.saveHabit
import com.dailytracker.app.logic.suggestIcon
import com.dailytracker.app.logic.tapHabit
import kotlinx.coroutines.delay

@Composable
fun MoodCard(app: DailyApp, day: Day) = Panel("How are you today?") {
    val view = LocalView.current
    // Nothing is saved until both are picked: a half answer is not a mood log.
    var mood by remember(day.date, day.mood) { mutableStateOf(day.mood?.int("mood")) }
    val energy = day.mood?.int("energy")
    val tags = day.mood?.tags.orEmpty()
    var more by rememberSaveable(day.date) { mutableStateOf(tags.isNotEmpty() || day.mood?.str("note") != null) }
    fun save(m: Int, e: Int) = app.edit {
        val had = live("moodLogs").any { it.str("date") == day.date }
        if (had) upsertForDate("moodLogs", day.date, "mood" to m, "energy" to e)
        else upsertForDate("moodLogs", day.date, "mood" to m, "energy" to e, "tags" to emptyList<String>())
    }
    WeatherPicker("Mood", MOODS, mood) { view.tick(); mood = it; if (energy != null) save(it, energy) }
    AnimatedVisibility(mood != null) {
        Column(Modifier.padding(top = 12.dp)) {
            MarkSlider("Energy", ENERGIES, energy) { e -> view.tick(true); mood?.let { save(it, e) } }
            if (energy == null) Muted("Set your energy to save.", Modifier.padding(top = 6.dp))
            else TextButton({ more = !more }) { Text(if (more) "Hide tags and note" else "Add tags or a note") }
            AnimatedVisibility(more && energy != null) { MoodExtras(app, day, tags) }
        }
    }
}

@Composable
fun HabitsCard(app: DailyApp, day: Day) = Panel("Habits", side = if (day.habitsDue > 0) "${day.habitsDone} of ${day.habitsDue}" else null) {
    if (day.paused) Muted("Paused: nothing is due today.")
    else if (day.habits.isEmpty()) {
        Muted(if (day.allHabits.isEmpty()) "No habits yet. Add one here, or import your backup from Me." else "Nothing due.")
        if (day.allHabits.isEmpty()) AddLine("Add a daily habit", 80) { name ->
            app.edit { saveHabit(null, HabitInput(name, suggestIcon(name) ?: "Target", "teal", null, emptyList(), null, ""), day.date) }
        }
    }
    val all = day.habitsDue > 0 && day.habitsDone == day.habitsDue
    var before by remember(day.date) { mutableStateOf(all) }
    // Finishing the last one, not merely opening a finished day.
    LaunchedEffect(all) { if (all && !before) app.cheers.value++; before = all }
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
        HabitIcon(h.habit, h.done, Modifier.size(28.dp))
        Column(Modifier.weight(1f).padding(start = 14.dp)) {
            Text(h.habit.name, style = MaterialTheme.typography.bodyLarge)
            val unit = if (h.habit.perWeek == null) "day" else "week"
            val line = listOfNotNull(
                target?.let { "${h.count} / $it ${h.habit.unit.orEmpty()}".trim() },
                "Rest day".takeIf { h.resting },
                h.streak.takeIf { it > 0 }?.let { "$it $unit streak" },
            )
            if (line.isNotEmpty()) Muted(line.joinToString(" · "))
            if (target == null) WeekDots(h.week, color, Modifier.padding(top = 5.dp))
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
    fun change(by: Int) {
        view.tick(by > 0 && day.glasses + by == day.waterGoal)
        app.edit { addWater(day.date, by) }
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        WaterGlass(day.glasses, day.waterGoal, Modifier.size(78.dp, 98.dp))
        Column(Modifier.weight(1f).padding(start = 18.dp)) {
            Text("Water", style = MaterialTheme.typography.titleMedium)
            Row(verticalAlignment = Alignment.Bottom) {
                AnimatedContent(day.glasses, transitionSpec = {
                    val up = if (targetState > initialState) 1 else -1
                    slideInVertically { it * up } togetherWith slideOutVertically { -it * up }
                }, label = "glasses") { Text("$it", style = MaterialTheme.typography.displaySmall) }
                Muted(" of ${day.waterGoal} glasses", Modifier.padding(bottom = 6.dp))
            }
            Row(Modifier.padding(top = 6.dp)) {
                FilledTonalIconButton({ change(-1) }, enabled = day.glasses > 0) { Icon(Icons.Outlined.Remove, "Remove a glass") }
                Spacer(Modifier.width(8.dp))
                FilledTonalIconButton({ change(1) }) { Icon(Icons.Outlined.Add, "Add a glass") }
            }
        }
    }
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

/** The habit's thin line icon, quiet until it is done and then in the habit's own colour. */
@Composable
fun HabitIcon(habit: Habit, done: Boolean, modifier: Modifier = Modifier) {
    val color = categoryColor(habit.color, isDarkNow())
    val ink by animateColorAsState(if (done) color else MaterialTheme.colorScheme.onSurfaceVariant, tween(260), label = "icon")
    Icon(HABIT_ICONS.getValue(iconFor(habit.icon, habit.name)), null, modifier, tint = ink)
}

/** The last seven days as dots; today is the last one. */
@Composable
fun WeekDots(week: List<Boolean>, color: Color, modifier: Modifier = Modifier) = Row(modifier.clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
    val off = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.16f)
    week.forEachIndexed { i, on ->
        val shown by animateColorAsState(if (on) color else off, label = "dot")
        Box(Modifier.size(if (i == week.lastIndex) 9.dp else 7.dp).clip(CircleShape).background(shown))
    }
}

/** Tags and a note for the day's mood. Trends uses the tags to show what lifts it. */
@Composable
private fun MoodExtras(app: DailyApp, day: Day, tags: List<String>) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    fun change(vararg f: Pair<String, Any?>) = app.edit { live("moodLogs").firstOrNull { it.str("date") == day.date }?.let { update("moodLogs", it.id, *f) } }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        (MOOD_TAGS + day.knownTags + tags).distinct().forEach { t -> FilterChip(t in tags, { change("tags" to if (t in tags) tags - t else tags + t) }, { Text(t) }) }
    }
    AddLine("Add a tag", 24) { t -> t.lowercase().let { if (it !in tags) change("tags" to tags + it) } }
    var note by remember(day.date) { mutableStateOf(day.mood?.str("note").orEmpty()) }
    LaunchedEffect(note) { if (note != day.mood?.str("note").orEmpty()) { delay(500); change("note" to noteOf(note)) } }
    OutlinedTextField(note, { note = it.take(5000) }, Modifier.fillMaxWidth(), label = { Text("Note (optional)") }, keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences))
}
