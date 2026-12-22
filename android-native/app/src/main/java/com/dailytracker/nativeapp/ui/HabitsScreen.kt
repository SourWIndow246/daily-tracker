package com.dailytracker.nativeapp.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.DirectionsBike
import androidx.compose.material.icons.automirrored.outlined.DirectionsWalk
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import java.time.format.TextStyle
import java.util.Locale

/** The icon names the web app stores, with the nearest Material icon. */
val HABIT_ICONS: Map<String, ImageVector> = linkedMapOf(
    "BookOpen" to Icons.AutoMirrored.Outlined.MenuBook, "Dumbbell" to Icons.Outlined.FitnessCenter, "Droplets" to Icons.Outlined.WaterDrop,
    "Moon" to Icons.Outlined.Bedtime, "Sun" to Icons.Outlined.WbSunny, "Apple" to Icons.Outlined.LocalGroceryStore,
    "Brain" to Icons.Outlined.Psychology, "Heart" to Icons.Outlined.FavoriteBorder, "Footprints" to Icons.AutoMirrored.Outlined.DirectionsWalk,
    "Bike" to Icons.AutoMirrored.Outlined.DirectionsBike, "Coffee" to Icons.Outlined.Coffee, "Pencil" to Icons.Outlined.Edit,
    "Music" to Icons.Outlined.MusicNote, "Leaf" to Icons.Outlined.Eco, "Languages" to Icons.Outlined.Translate, "Code" to Icons.Outlined.Code,
    "Smile" to Icons.Outlined.SentimentSatisfied, "Wind" to Icons.Outlined.Air, "Flame" to Icons.Outlined.LocalFireDepartment,
    "Utensils" to Icons.Outlined.Restaurant, "Bed" to Icons.Outlined.Bed, "Sparkles" to Icons.Outlined.AutoAwesome,
    "Target" to Icons.Outlined.TrackChanges, "Pill" to Icons.Outlined.Medication,
)

private enum class HabitTab { Daily, Weekly, Quit }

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
    val today = todayKey()
    val wso = data.settings.weekStartsOn
    var tab by rememberSaveable { mutableStateOf(HabitTab.Daily) }
    var ordering by rememberSaveable { mutableStateOf(false) }
    var showArchived by rememberSaveable { mutableStateOf(false) }
    // Sheets: "" adds, an id edits.
    var form by rememberSaveable { mutableStateOf<String?>(null) }
    var menu by rememberSaveable { mutableStateOf<String?>(null) }
    var picked by rememberSaveable { mutableStateOf(today) }
    val day = if (picked in today.plusDays(-LOG_BACK_DAYS)..today) picked else today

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
            ScreenTitle("Habits") {
                TextButton({ open("pause") }) { Text("Pause") }
                Button({ form = "" }) { Text(if (quit) "Add" else "Add habit") }
            }
        }
        item("tabs") {
            TabRow(tab.ordinal, containerColor = Color.Transparent) {
                HabitTab.entries.forEach { t -> Tab(tab == t, { tab = t; ordering = false }, text = { Text(t.name) }) }
            }
        }
        if (ids.isEmpty()) item("empty") {
            when (tab) {
                HabitTab.Daily -> Empty("No daily habits yet", "Pick one small thing you want to do every day. You can tick it off from Today.", "Add a habit") { form = "" }
                HabitTab.Weekly -> Empty("No weekly habits yet", "For things you do once or twice a week, like a long run or a call home.", "Add a weekly habit") { form = "" }
                HabitTab.Quit -> Empty("Quit something, one clean day at a time", "Add a habit you want to break. Tap to log each clean day and watch the streak grow.", "Add bad habit") { form = "" }
            }
        } else item("count") {
            if (quit && !ordering) DayRow(today, day) { picked = it }
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                val line = when (tab) {
                    HabitTab.Daily -> {
                        val due = good.filter { it.dueOn(today, wso) }
                        if (due.isEmpty()) "Nothing due today" else "${due.count { it.doneOn(today) }} of ${due.size} done today"
                    }
                    HabitTab.Weekly -> "${good.count { h -> h.weekProgress(today, wso).let { (n, of) -> of in 1..n } }} of ${good.size} done this week"
                    HabitTab.Quit -> "${bad.count { it.cleanOn(day) }} of ${bad.size} clean"
                }
                Text(line, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                if (ids.size > 1) TextButton({ ordering = !ordering }) { Text(if (ordering) "Done" else "Edit order") }
            }
        }
        if (ordering) items(ids, { it }) { id ->
            val i = ids.indexOf(id)
            val name = data.all(table)[id]?.str("name").orEmpty()
            Bar(Modifier.animateItem()) {
                Text(name, Modifier.weight(1f).padding(start = 16.dp))
                IconButton({ app.edit { move(table, ids, i, -1) } }, enabled = i > 0) { Icon(Icons.Outlined.KeyboardArrowUp, "Move $name up") }
                IconButton({ app.edit { move(table, ids, i, 1) } }, enabled = i < ids.lastIndex) { Icon(Icons.Outlined.KeyboardArrowDown, "Move $name down") }
            }
        } else if (quit) items(bad, { it.row.id }) { h -> BadLine(app, h, day, today, Modifier.animateItem()) { form = h.row.id } }
        else items(good, { it.id }) { h -> HabitLine(app, h, today, wso, Modifier.animateItem(), { open(h.id) }) { menu = h.id } }

        if (archived.isNotEmpty()) {
            item("archived") { TextButton({ showArchived = !showArchived }) { Text(if (showArchived) "Hide archived" else "Archived (${archived.size})") } }
            if (showArchived) items(archived, { it.id }) { r ->
                Bar(Modifier.animateItem()) {
                    Text(r.str("name").orEmpty(), Modifier.weight(1f).padding(start = 16.dp))
                    TextButton({ app.edit { update(table, r.id, "archived" to false) } }) { Text("Restore") }
                }
            }
        }
    }
    menu?.let { id -> habits.firstOrNull { it.id == id } }?.let { h ->
        FormSheet(h.name, { menu = null }) { HabitMenu(app, h, today, it) { menu = null; form = h.id } }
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

@Composable
fun Bar(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) = Surface(
    modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
) { Row(Modifier.heightIn(min = 60.dp), verticalAlignment = Alignment.CenterVertically, content = content) }

@Composable
private fun HabitLine(app: DailyApp, h: Habit, today: DateKey, wso: Int, modifier: Modifier, onOpen: () -> Unit, onMenu: () -> Unit) {
    val view = LocalView.current
    val done = h.doneOn(today)
    val count = h.countOn(today)
    Bar(modifier) {
        Box(
            Modifier.toggleable(done, role = Role.Checkbox) { view.tick(!done); app.edit { tapHabit(h, today) } }
                .semantics { contentDescription = h.name; h.target?.let { stateDescription = "$count of $it" } }.padding(14.dp),
        ) { Tick(done, categoryColor(h.color, isDarkNow())) }
        Column(
            Modifier.weight(1f).clickable(onClickLabel = "Statistics", onClick = onOpen).heightIn(min = 60.dp).padding(vertical = 8.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(HABIT_ICONS[h.icon] ?: Icons.Outlined.Repeat, null, Modifier.padding(end = 8.dp).size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(h.name)
            }
            val week = h.perWeek?.let {
                val (n, of) = h.weekProgress(today, wso)
                if (of == 0) "Paused this week" else if (n >= of) "Done for the week" else "$n of $of this week"
            }
            val line = listOfNotNull(
                h.target?.let { "${grouped(count.toLong())} / ${grouped(it.toLong())} ${h.unit.orEmpty()}".trim() }, week,
                "Rest day".takeIf { h.restsOn(today) },
                h.streak(today, wso).takeIf { it > 0 }?.let { "$it ${if (h.perWeek == null) "day" else "week"} streak" },
            )
            if (line.isNotEmpty()) Muted(line.joinToString(" · "))
        }
        IconButton(onMenu) { Icon(Icons.Outlined.MoreVert, "Options for ${h.name}") }
    }
}

@Composable
private fun HabitMenu(app: DailyApp, h: Habit, today: DateKey, sheet: SheetActions, onEdit: () -> Unit) {
    val target = h.target
    if (target != null) {
        var typed by rememberSaveable { mutableStateOf("${h.countOn(today)}") }
        val n = typed.toIntOrNull()?.takeIf { it in 0..1_000_000 }
        Input("Today's count, of $target ${h.unit.orEmpty()}".trim(), typed, 7, "Enter a whole number.".takeIf { n == null }, type = KeyboardType.Number) { typed = it }
        Button({ if (n != null) { app.edit { setHabitCount(h, today, n) }; sheet.close() } }, enabled = n != null && !sheet.closing) { Text("Set count") }
    }
    if (h.restsOn(today)) {
        // A planned weekday off is changed in the form, not here.
        if (today.weekday() !in h.restDays) OutlinedButton({ app.edit { setRest(h, today, false) }; sheet.close() }, enabled = !sheet.closing) { Text("Undo rest day") }
    } else if (!h.doneOn(today)) {
        OutlinedButton({ app.edit { setRest(h, today, true) }; sheet.close() }, enabled = !sheet.closing) { Text("Take a rest day today") }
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
    Bar(modifier) {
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
