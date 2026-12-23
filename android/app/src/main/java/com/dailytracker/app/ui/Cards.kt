@file:OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.DateKey
import com.dailytracker.app.core.id
import com.dailytracker.app.core.int
import com.dailytracker.app.core.long
import com.dailytracker.app.core.str
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.Day
import com.dailytracker.app.logic.DayHabit
import com.dailytracker.app.logic.ENERGIES
import com.dailytracker.app.logic.Habit
import com.dailytracker.app.logic.HabitInput
import com.dailytracker.app.logic.MOODS
import com.dailytracker.app.logic.MOOD_TAGS
import com.dailytracker.app.logic.addWater
import com.dailytracker.app.logic.iconFor
import com.dailytracker.app.logic.moodQuestion
import com.dailytracker.app.logic.noteOf
import com.dailytracker.app.logic.saveHabit
import com.dailytracker.app.logic.saveMood
import com.dailytracker.app.logic.suggestIcon
import com.dailytracker.app.logic.tags
import com.dailytracker.app.logic.tapHabit
import kotlinx.coroutines.delay

@Composable
fun MoodCard(app: DailyApp, day: Day) = Panel(moodQuestion(day.date, todayKey())) {
    val view = LocalView.current
    var mood by remember(day.date, day.mood) { mutableStateOf(day.mood?.int("mood")) }
    val energy = day.mood?.int("energy")
    val tags = day.mood?.tags.orEmpty()
    var more by rememberSaveable(day.date) { mutableStateOf(tags.isNotEmpty() || day.mood?.str("note") != null) }
    // One tap is enough. The energy filled in with it is pointed out until it has been set by hand.
    var filledIn by rememberSaveable(day.date) { mutableStateOf(false) }
    fun save(m: Int, e: Int?) = app.edit { saveMood(day.date, m, e) }
    WeatherPicker("Mood", MOODS, mood) { view.tick(); mood = it; if (energy == null) filledIn = true; save(it, null) }
    AnimatedVisibility(mood != null) {
        Column(Modifier.padding(top = 12.dp)) {
            MarkSlider("Energy", ENERGIES, energy) { e -> view.tick(true); filledIn = false; mood?.let { save(it, e) } }
            if (filledIn && energy != null) Muted("Energy saved as ${ENERGIES[energy - 1]}. Slide to change.", Modifier.padding(top = 6.dp))
            if (energy != null) TextButton({ more = !more }) { Text(if (more) "Hide tags and note" else "Add tags or a note") }
            AnimatedVisibility(more && energy != null) { MoodExtras(app, day, tags) }
        }
    }
}

private const val FEW = 5

@Composable
fun HabitsCard(app: DailyApp, day: Day, collapsed: Boolean, open: (String) -> Unit) = Panel(
    "Habits", side = if (day.habitsDue > 0) "${day.habitsDone} of ${day.habitsDue} done" else if (day.habits.isNotEmpty()) "Resting today" else null,
    action = {
        if (day.habits.size > FEW) TextButton({ app.edit { setSettings(settings.with("habitsCollapsed" to !collapsed)) } }) {
            Text(if (collapsed) "Show all ${day.habits.size}" else "Show fewer", color = MaterialTheme.colorScheme.onSurfaceVariant)
            val turn by animateFloatAsState(if (collapsed) 0f else 180f, label = "turn")
            Icon(Lines.Down, null, Modifier.padding(start = 4.dp).size(16.dp).rotate(turn), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        IconButton({ open("Habits") }) { Icon(Lines.Right, "All habits", Modifier.size(19.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant) }
    },
) {
    if (day.paused) Muted("Paused: nothing is due today.")
    else if (day.habits.isEmpty()) {
        Muted(if (day.allHabits.isEmpty()) "No habits yet. Add one here, or import your backup from Me." else "Nothing due.")
        if (day.allHabits.isEmpty()) AddLine("Add a daily habit", 80) { name ->
            app.edit { saveHabit(null, HabitInput(name, suggestIcon(name) ?: "Target", "teal", null, emptyList(), null, ""), day.date) }
        }
    }
    val all = day.habitsDue > 0 && day.habitsDone >= day.habitsDue
    var before by remember(day.date) { mutableStateOf(all) }
    // Finishing the last one, not merely opening a finished day.
    LaunchedEffect(all) { if (all && !before) app.cheers.value++; before = all }
    (if (collapsed) day.habits.take(FEW) else day.habits).forEachIndexed { i, h -> if (i > 0) Hairline(); HabitLine(app, day, h) }
}

@Composable
private fun HabitLine(app: DailyApp, day: Day, h: DayHabit) {
    val view = LocalView.current
    val color = categoryColor(h.habit.color, isDarkNow())
    val target = h.habit.target
    val state = if (h.done) "Done" else if (h.resting) "Rest day" else if (target != null) "${h.count} of $target" else "Not done"
    val quiet by animateColorAsState(if (h.done || h.resting) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface, label = "name")
    Row(
        Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).sweep(h.done, color, fromEnd = true)
            .combinedClickable(
                role = Role.Checkbox,
                onLongClickLabel = if (target != null) "Take a step back" else null,
                onLongClick = if (target != null) ({ view.tick(); app.edit { tapHabit(h.habit, day.date, back = true) } }) else null,
            ) { view.tick(success = !h.done); app.log(h.habit) { tapHabit(h.habit, day.date) } }
            .semantics { stateDescription = state }
            .heightIn(min = 60.dp).padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        HabitIcon(h.habit, Modifier.padding(start = 4.dp))
        Column(Modifier.weight(1f).padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(h.habit.name, color = quiet, fontWeight = FontWeight.Medium)
            if (target != null) Muted("${h.count} of $target ${h.habit.unit.orEmpty()}".trim())
            if (h.streak > 0) Streak(h.streak, if (h.habit.perWeek == null) "d" else "w")
        }
        if (h.resting && !h.done) Row(Modifier.padding(end = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            Icon(Lines.Moon, null, Modifier.size(15.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Muted("Rest day")
        } else Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) {
            if (target != null && !h.done) {
                // The ring fills with each step.
                val p by animateFloatAsState((h.count.toFloat() / target).coerceIn(0f, 1f), label = "count")
                CircularProgressIndicator({ p }, Modifier.size(38.dp), color, 3.dp, MaterialTheme.colorScheme.outlineVariant, gapSize = 0.dp)
                Icon(Lines.Plus, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            } else Tick(h.done, color)
        }
    }
}

@Composable
fun TasksCard(app: DailyApp, day: Day, open: (String) -> Unit) = Panel(
    "Tasks", side = "${day.tasks.count { it.long("doneAt") == null }} to do",
    action = { IconButton({ open("Tasks") }) { Icon(Lines.Right, "All tasks", Modifier.size(19.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant) } },
) {
    val view = LocalView.current
    day.tasks.forEachIndexed { i, t ->
        if (i > 0) Hairline()
        val done = t.long("doneAt") != null
        val due = t.str("dueDate").orEmpty()
        val late = !done && due < day.date
        Row(
            Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).sweep(done, MaterialTheme.colorScheme.primary, fromEnd = false)
                .toggleable(done, role = Role.Checkbox) { on ->
                    view.tick(on)
                    app.edit { update("tasks", t.id, "doneAt" to if (on) now else null) }
                }.heightIn(min = 56.dp).padding(vertical = 6.dp, horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Tick(done, MaterialTheme.colorScheme.primary)
            Column(Modifier.padding(start = 12.dp)) {
                Text(
                    t.str("title").orEmpty(), textDecoration = if (done) TextDecoration.LineThrough else null, fontWeight = FontWeight.Medium,
                    color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
                val line = listOfNotNull("Late (due ${due.short()})".takeIf { late }, when (t.int("priority").takeIf { !done }) { 3 -> "High priority"; 1 -> "Low priority"; else -> null })
                if (line.isNotEmpty()) Text(line.joinToString(" · "), color = if (late) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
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
    Field(
        null, text, { text = it.take(max) }, Modifier.padding(top = 10.dp), placeholder = label,
        keys = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done), actions = KeyboardActions(onDone = { add() }),
        side = { IconButton(::add, enabled = text.isNotBlank()) { Icon(Lines.Plus, "Add", Modifier.size(20.dp)) } },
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
                Rolling("${day.glasses}", style = MaterialTheme.typography.displaySmall)
                Muted(" of ${day.waterGoal} glasses", Modifier.padding(bottom = 6.dp))
            }
            Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                RoundButton(Lines.Minus, "Remove a glass", day.glasses > 0) { change(-1) }
                RoundButton(Lines.Plus, "Add a glass") { change(1) }
            }
        }
    }
}

/** Text being typed over stored text that may also change from elsewhere. */
class Typing {
    /** What is being typed, or null while the stored text is shown. */
    var text by mutableStateOf<String?>(null)
        private set

    /** The stored text it started from, or what was last saved of it. */
    private var base: String? = null

    fun type(now: String, stored: String) {
        if (text == null) base = stored
        text = now
    }

    /** What has to be written, once. Text that was already saved is never written again: something newer may be stored by now. */
    fun toSave(): String? = text?.takeIf { it != base }?.also { base = it }

    /** The stored text changed: with nothing unsaved here, show that. */
    fun changed() { if (text == base) text = null }
}

/** Saves shortly after typing stops, and at once when leaving the day or the app. */
@Composable
fun JournalCard(app: DailyApp, date: DateKey, stored: String) = Panel("Journal") {
    val typing = remember(date) { Typing() }
    fun save() { typing.toSave()?.let { text -> app.edit { upsertForDate("journal", date, "body" to text) } } }
    LaunchedEffect(typing.text) { if (typing.text != null) { delay(500); save() } }
    LaunchedEffect(stored) { typing.changed() }
    DisposableEffect(date) { onDispose { save() } }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { save() }
    Field(null, typing.text ?: stored, { typing.type(it.take(200_000), stored) }, placeholder = "Write a line, or a page.", single = false, lines = 3)
}

/** The habit's thin line icon on a soft disc of its own colour. */
@Composable
fun HabitIcon(habit: Habit, modifier: Modifier = Modifier) {
    val color = categoryColor(habit.color, isDarkNow())
    Box(modifier.size(38.dp).clip(CircleShape).background(color.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
        Icon(HABIT_ICONS.getValue(iconFor(habit.icon, habit.name)), null, Modifier.size(21.dp), tint = color)
    }
}

/** How far along something is. */
@Composable
fun Bar(share: Float, color: Color = MaterialTheme.colorScheme.primary, modifier: Modifier = Modifier) = Box(
    modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant).clearAndSetSemantics {},
) { Box(Modifier.fillMaxHeight().fillMaxWidth(share.coerceIn(0f, 1f)).clip(CircleShape).background(color)) }

/** The last seven days as dots; today is the last one. */
@Composable
fun WeekDots(week: List<Boolean>, color: Color, modifier: Modifier = Modifier) = Row(modifier.clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
    val off = MaterialTheme.colorScheme.outlineVariant
    week.forEachIndexed { i, on ->
        val shown by animateColorAsState(if (on) color else off, label = "dot")
        Box(Modifier.size(if (i == week.lastIndex) 8.dp else 7.dp).clip(CircleShape).background(shown))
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
    val stored = day.mood?.str("note").orEmpty()
    val typing = remember(day.date) { Typing() }
    fun save() { typing.toSave()?.let { change("note" to noteOf(it)) } }
    LaunchedEffect(typing.text) { if (typing.text != null) { delay(500); save() } }
    LaunchedEffect(stored) { typing.changed() }
    DisposableEffect(day.date) { onDispose { save() } }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { save() }
    Field("Note (optional)", typing.text ?: stored, { typing.type(it.take(5000), stored) }, Modifier.padding(top = 10.dp), single = false)
}
