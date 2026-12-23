package com.dailytracker.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.format.TextStyle
import java.util.Locale

private enum class HabitTab(val label: String) { Daily("Daily"), Weekly("Weekly"), Quit("Bad habits") }

@Composable
fun HabitsScreen(app: DailyApp, data: Snapshot) {
    // "" is the list, "pause" the pauses, anything else the statistics of that habit.
    var page by rememberSaveable { mutableStateOf("") }
    BackHandler(page != "") { page = "" }
    val habits = remember(data) { habitsOf(data) }
    LaunchedEffect(habits) { if (page != "pause" && habits.none { it.id == page }) page = "" }
    AnimatedContent(page, label = "habits") { p ->
        val habit = habits.firstOrNull { it.id == p }
        when {
            p == "pause" -> PausePage(app, data) { page = "" }
            habit != null -> StatsPage(app, habit, data.settings.weekStartsOn) { page = "" }
            else -> HabitsHome(app, data, habits) { page = it }
        }
    }
}

@Composable
private fun HabitsHome(app: DailyApp, data: Snapshot, habits: List<Habit>, open: (String) -> Unit) {
    var today by rememberSaveable { mutableStateOf(todayKey()) }
    val wso = data.settings.weekStartsOn
    var tab by rememberSaveable { mutableStateOf(HabitTab.Daily) }
    var ordering by rememberSaveable { mutableStateOf(false) }
    var showArchived by rememberSaveable { mutableStateOf(false) }
    // Sheets: "" adds, an id edits.
    var form by rememberSaveable { mutableStateOf<String?>(null) }
    var menu by rememberSaveable { mutableStateOf<String?>(null) }
    // An earlier day chosen on the strip; null is today. Kept until the next day, never into it: ticks go to the day shown.
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { val now = todayKey(); if (now != today) { today = now; picked = null } }
    val day = picked?.takeIf { it in today.plusDays(-LOG_BACK_DAYS)..today } ?: today

    val quit = tab == HabitTab.Quit
    val table = if (quit) "badHabits" else "habits"
    val quitting = remember(data) { badHabitsOf(data) }
    val bad = quitting.filter { it.row.bool("archived") != true }
    val ofKind = habits.filter { (it.perWeek != null) == (tab == HabitTab.Weekly) }
    val good = ofKind.filter { !it.archived }
    val ids = if (quit) bad.map { it.row.id } else good.map { it.id }
    val archived = if (quit) quitting.filter { it.row.bool("archived") == true }.map { it.row } else ofKind.filter { it.archived }.map { it.row }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item("title") {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                ScreenTitle("Habits", when (tab) { HabitTab.Daily -> "Your daily habits"; HabitTab.Weekly -> "A few times a week"; HabitTab.Quit -> "Things you are leaving behind" })
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton({ open("pause") }) { Label(Lines.Pause, "Pause") }
                    Button({ form = "" }) { Label(Lines.Plus, if (quit) "Add bad habit" else "Add habit") }
                }
            }
        }
        item("tabs") {
            Segments(HabitTab.entries.map { it.label }, tab.ordinal, Modifier.padding(vertical = 6.dp)) { tab = HabitTab.entries[it]; ordering = false }
        }
        if (ids.isEmpty()) item("empty") {
            when (tab) {
                HabitTab.Daily -> Empty("No daily habits yet", "Pick one small thing you want to do every day. You can tick it off from Today.", "Add a habit") { form = "" }
                HabitTab.Weekly -> Empty("No weekly habits yet", "For things you do once or twice a week, like a long run or a call home.", "Add a weekly habit") { form = "" }
                HabitTab.Quit -> Empty("Quit something, one clean day at a time", "Add a habit you want to break. Tap to log each clean day and watch the streak grow.", "Add bad habit") { form = "" }
            }
        } else item("count") {
            if (!ordering) DayRow(today, day) { d -> picked = d.takeIf { it != today } }
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                val line = when (tab) {
                    HabitTab.Daily -> {
                        val due = good.filter { it.dueOn(day, wso) }
                        val on = if (day == today) "today" else "on ${day.short()}"
                        if (due.isEmpty()) "Nothing due $on" else "${due.count { it.doneOn(day) }} of ${due.size} done $on"
                    }
                    HabitTab.Weekly -> "${good.count { h -> h.weekProgress(day, wso).let { (n, of) -> of in 1..n } }} of ${good.size} done ${if (day.weekStart(wso) == today.weekStart(wso)) "this week" else "that week"}"
                    HabitTab.Quit -> "${bad.count { it.cleanOn(day) }} of ${bad.size} clean"
                }
                Text(line, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                if (ids.size > 1) OutlinedButton({ ordering = !ordering }) { Text(if (ordering) "Done" else "Edit order") }
            }
        }
        if (ordering) items(ids, { it }) { id ->
            val i = ids.indexOf(id)
            val name = data.all(table)[id]?.str("name").orEmpty()
            Slip(Modifier.animateItem()) {
                Text(name, Modifier.weight(1f).padding(start = 16.dp))
                IconButton({ app.edit { move(table, ids, i, -1) } }, enabled = i > 0) { Icon(Lines.Up, "Move $name up") }
                IconButton({ app.edit { move(table, ids, i, 1) } }, enabled = i < ids.lastIndex) { Icon(Lines.Down, "Move $name down") }
            }
        } else if (quit) items(bad, { it.row.id }) { h -> BadLine(app, h, day, today, Modifier.animateItem()) { form = h.row.id } }
        else items(good, { it.id }) { h -> HabitLine(app, h, day, today, wso, Modifier.animateItem(), { open(h.id) }) { menu = h.id } }

        if (archived.isNotEmpty()) {
            item("archived") { TextButton({ showArchived = !showArchived }) { Text(if (showArchived) "Hide archived" else "Archived (${archived.size})") } }
            if (showArchived) items(archived, { it.id }) { r ->
                Slip(Modifier.animateItem()) {
                    // Its history can be looked at without bringing it back. Bad habits have no page of their own.
                    Text(r.str("name").orEmpty(), Modifier.weight(1f).then(if (quit) Modifier else Modifier.clickable(onClickLabel = "Statistics") { open(r.id) }).padding(start = 16.dp, top = 18.dp, bottom = 18.dp))
                    TextButton({ app.edit { update(table, r.id, "archived" to false) } }) { Text("Restore") }
                }
            }
        }
    }
    menu?.let { id -> habits.firstOrNull { it.id == id } }?.let { h ->
        FormSheet(h.name, { menu = null }) { HabitMenu(app, h, day, it) { menu = null; form = h.id } }
    }
    form?.let { id ->
        if (quit) {
            val row = data.all("badHabits")[id]
            FormSheet(if (row == null) "Add bad habit" else "Edit bad habit", { form = null }) { BadForm(app, row, it) }
        } else {
            // As it was when the sheet opened, so deleting it does not turn the closing form into a new one.
            val habit = remember(id) { habits.firstOrNull { it.id == id } }
            FormSheet(if (habit == null) "New habit" else "Edit habit", { form = null }) { HabitForm(app, habit, tab == HabitTab.Weekly, wso, today, it) }
        }
    }
}

/** One line in a card of its own. */
@Composable
fun Slip(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) =
    Row(modifier.fillMaxWidth().rising().glass(MaterialTheme.shapes.medium).heightIn(min = 58.dp), verticalAlignment = Alignment.CenterVertically, content = content)

@Composable
private fun HabitLine(app: DailyApp, h: Habit, day: DateKey, today: DateKey, wso: Int, modifier: Modifier, onOpen: () -> Unit, onMenu: () -> Unit) {
    val view = LocalView.current
    val done = h.doneOn(day)
    val count = h.countOn(day)
    val color = categoryColor(h.color, isDarkNow())
    Slip(modifier) {
        Box(
            Modifier.toggleable(done, role = Role.Checkbox) { view.tick(!done); app.log(h) { tapHabit(h, day) } }
                .semantics { contentDescription = h.name; h.target?.let { stateDescription = "$count of $it" } }.padding(horizontal = 11.dp, vertical = 14.dp),
        ) { Tick(done, color) }
        Column(
            Modifier.weight(1f).clickable(onClickLabel = "Statistics", onClick = onOpen).heightIn(min = 58.dp).padding(vertical = 8.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(HABIT_ICONS.getValue(iconFor(h.icon, h.name)), null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(h.name, Modifier.padding(start = 7.dp), fontWeight = FontWeight.Medium)
            }
            val week = h.perWeek?.let {
                val (n, of) = h.weekProgress(day, wso)
                if (of == 0) "Paused that week" else if (n >= of) "Done for the week" else "$n of $of that week".replace("that", if (day.weekStart(wso) == today.weekStart(wso)) "this" else "that")
            }
            val line = listOfNotNull(h.target?.let { "${grouped(count.toLong())} / ${grouped(it.toLong())} ${h.unit.orEmpty()}".trim() }, week, "Rest day".takeIf { h.restsOn(day) })
            if (line.isNotEmpty()) Muted(line.joinToString(" · "))
            if (h.perWeek == null && h.target == null) WeekDots(h.lastDays(day), color, Modifier.padding(top = 6.dp))
        }
        val streak = h.streak(today, wso)
        if (streak > 0) Streak(streak, if (h.perWeek == null) "d" else "w")
        IconButton(onMenu) { Icon(Lines.Pencil, "Options for ${h.name}", Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
private fun HabitMenu(app: DailyApp, h: Habit, today: DateKey, sheet: SheetActions, onEdit: () -> Unit) {
    val target = h.target
    if (target != null) {
        var typed by rememberSaveable { mutableStateOf("${h.countOn(today)}") }
        val n = typed.toIntOrNull()?.takeIf { it in 0..1_000_000 }
        Input("Count, of $target ${h.unit.orEmpty()}".trim(), typed, 7, "Enter a whole number.".takeIf { n == null }, type = KeyboardType.Number) { typed = it }
        Button({ if (n != null) { app.log(h) { setHabitCount(h, today, n) }; sheet.close() } }, enabled = n != null && !sheet.closing) { Text("Set count") }
    }
    if (h.restsOn(today)) {
        // A planned weekday off is changed in the form, not here.
        if (today.weekday() !in h.restDays) OutlinedButton({ app.edit { setRest(h, today, false) }; sheet.close() }, enabled = !sheet.closing) { Text("Undo rest day") }
    } else if (!h.doneOn(today)) {
        OutlinedButton({ app.edit { setRest(h, today, true) }; sheet.close() }, enabled = !sheet.closing) { Text("Take a rest day") }
    }
    OutlinedButton(onEdit) { Text("Edit habit") }
}

// Quitting

@Composable
private fun DayRow(today: DateKey, selected: DateKey, onPick: (DateKey) -> Unit) =
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        for (i in LOG_BACK_DAYS downTo 0) {
            val d = today.plusDays(-i)
            val on = d == selected
            val ink = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
            Column(
                Modifier.weight(1f).clip(MaterialTheme.shapes.medium)
                    .background(if (on) MaterialTheme.colorScheme.primary else Color.Transparent)
                    .selectable(on, role = Role.Tab) { onPick(d) }.heightIn(min = 52.dp).padding(vertical = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
            ) {
                Text(d.date().dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.UK), color = ink, style = MaterialTheme.typography.labelSmall)
                Text("${d.date().dayOfMonth}", color = ink, style = MaterialTheme.typography.titleSmall)
            }
        }
    }

@Composable
private fun BadLine(app: DailyApp, h: BadHabit, day: DateKey, today: DateKey, modifier: Modifier, onEdit: () -> Unit) {
    val view = LocalView.current
    val clean = h.cleanOn(day)
    Slip(modifier) {
        Box(
            Modifier.toggleable(clean, role = Role.Checkbox) { view.tick(it); app.edit { setClean(h.row.id, day, it) } }
                .semantics { contentDescription = "${h.name}, clean day" }.padding(14.dp),
        ) { Tick(clean, categoryColor("emerald", isDarkNow())) }
        Column(
            Modifier.weight(1f).clickable(onClickLabel = "Edit", onClick = onEdit).heightIn(min = 60.dp).padding(vertical = 8.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            Text(h.name)
            h.row.str("note")?.takeIf { it.isNotBlank() }?.let { Muted(it) }
            Muted("${h.streak(today)} day streak · best ${h.best(today)} · ${h.cleanInLast30(today)} of 30 days clean")
        }
    }
}

@Composable
private fun BadForm(app: DailyApp, row: Row?, sheet: SheetActions) {
    var name by rememberSaveable { mutableStateOf(row?.str("name").orEmpty()) }
    var note by rememberSaveable { mutableStateOf(row?.str("note").orEmpty()) }
    var tried by rememberSaveable { mutableStateOf(false) }
    Input("What do you want to stop?", name, 80, "Give it a name.".takeIf { tried && name.isBlank() }) { name = it }
    Input("Note (optional)", note, 200) { note = it }
    Button({
        tried = true
        if (name.isNotBlank()) {
            val fields = arrayOf("name" to name.trim(), "note" to noteOf(note))
            app.edit {
                if (row == null) create("badHabits", *fields, "archived" to false, "order" to nextOrder(live("badHabits")))
                else update("badHabits", row.id, *fields)
            }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (row == null) "Add bad habit" else "Save") }
    if (row != null) Row {
        TextButton({
            app.edit { update("badHabits", row.id, "archived" to true) }
            app.say("Archived") { update("badHabits", row.id, "archived" to false) }
            sheet.close()
        }, enabled = !sheet.closing) { Text("Archive") }
        TextButton({ app.delete("badHabits", row.id, "Deleted"); sheet.close() }, enabled = !sheet.closing) { Text("Delete", color = MaterialTheme.colorScheme.error) }
    }
}
