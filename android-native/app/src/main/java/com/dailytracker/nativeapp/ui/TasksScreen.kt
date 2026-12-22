@file:OptIn(ExperimentalMaterial3Api::class)

package com.dailytracker.nativeapp.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val PRIORITIES = listOf(1 to "Low", 2 to "Medium", 3 to "High")

@Composable
fun TasksScreen(app: DailyApp, data: Snapshot, onBack: () -> Unit, onFocus: () -> Unit) {
    val today = todayKey()
    val tasks = remember(data) { data.live("tasks") }
    // A ticked task stays put for a moment, so the tick is seen before the row moves to Done.
    val held = remember { mutableStateMapOf<String, Bucket>() }
    val scope = rememberCoroutineScope()
    val groups = groupTasks(tasks, today, held)
    val focused = remember(data) { data.live("focusSessions").groupBy { it.str("taskId") }.mapValues { (_, l) -> l.sumOf { it.int("minutes") ?: 0 } } }
    val old = remember(tasks) { tasks.filter { clearable(it, System.currentTimeMillis()) } }
    // "" adds a task; an id edits one.
    var open by rememberSaveable { mutableStateOf<String?>(null) }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp)) {
        item("title") { ScreenTitle("Tasks", onBack = onBack) { Button({ open = "" }) { Text("Add task") } } }
        if (tasks.isEmpty()) item("empty") {
            Empty("No tasks yet", "Capture what needs doing. Anything unfinished carries over as overdue.", "Add your first task") { open = "" }
        }
        groups.forEach { (bucket, list) ->
            item(bucket.name) {
                Row(Modifier.animateItem().padding(top = 16.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(bucket.name, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
                    Muted("${list.size}", Modifier.padding(start = 8.dp))
                }
            }
            items(list, { it.id }) { t -> TaskLine(app, t, bucket, focused[t.id] ?: 0, Modifier.animateItem(), { held[t.id] = bucket; scope.launch { delay(420); held.remove(t.id) } }) { open = t.id } }
            if (bucket == Bucket.Done && old.isNotEmpty()) item("clear") {
                TextButton({
                    val ids = old.map { it.id }
                    app.edit { ids.forEach { remove("tasks", it) } }
                    app.say("Cleared ${ids.size} old ${if (ids.size == 1) "task" else "tasks"}") { ids.forEach { restore("tasks", it) } }
                }) { Text("Clear done older than 30 days (${old.size})") }
            }
        }
    }
    open?.let { id ->
        val task = data.all("tasks")[id]
        FormSheet(if (task == null) "Add task" else "Edit task", { open = null }) { sheet ->
            TaskForm(app, task, today, sheet)
            if (task != null && task.long("doneAt") == null) OutlinedButton({
                if (app.focus.value == null) app.beginFocus(data.settings.focusMinutes, task.id, task.str("title").orEmpty())
                onFocus()
                sheet.close()
            }, enabled = !sheet.closing) { Text("Start focus on this") }
        }
    }
}

@Composable
private fun TaskLine(app: DailyApp, t: Row, bucket: Bucket, focused: Int, modifier: Modifier, onDone: () -> Unit, onEdit: () -> Unit) {
    val view = LocalView.current
    val done = t.long("doneAt") != null
    val title = t.str("title").orEmpty()
    fun toggle(on: Boolean) { view.tick(on); if (on) onDone(); app.edit { update("tasks", t.id, "doneAt" to if (on) now else null) } }
    val latest by rememberUpdatedState(::toggle)
    // Swiping right completes it; the row then springs back and moves to its new group.
    val swipe = rememberSwipeToDismissBoxState(confirmValueChange = { if (it == SwipeToDismissBoxValue.StartToEnd) latest(true); false })
    SwipeToDismissBox(
        swipe, modifier = modifier.padding(vertical = 3.dp), enableDismissFromEndToStart = false, gesturesEnabled = !done,
        backgroundContent = {
            Row(Modifier.fillMaxSize().padding(start = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                if (swipe.dismissDirection == SwipeToDismissBoxValue.StartToEnd) Icon(Icons.Rounded.Check, null, tint = MaterialTheme.colorScheme.primary)
            }
        },
    ) {
        Surface(shape = MaterialTheme.shapes.medium, border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.toggleable(done, role = Role.Checkbox) { toggle(it) }.semantics { contentDescription = title }.padding(12.dp),
                ) { Tick(done, MaterialTheme.colorScheme.primary) }
                Column(Modifier.weight(1f).clickable(onClickLabel = "Edit", onClick = onEdit).heightIn(min = 52.dp).padding(end = 12.dp, top = 6.dp, bottom = 6.dp), verticalArrangement = Arrangement.Center) {
                    Text(
                        title, textDecoration = if (done) TextDecoration.LineThrough else null,
                        color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                    )
                    val due = t.str("dueDate")?.takeIf { bucket == Bucket.Overdue || bucket == Bucket.Upcoming }?.let { "Due ${it.short()}" }
                    val line = listOfNotNull(due, "High priority".takeIf { !done && t.int("priority") == 3 }, "${fmtMinutes(focused)} focused".takeIf { focused > 0 }).joinToString(" · ")
                    if (line.isNotEmpty()) Text(
                        line, style = MaterialTheme.typography.bodySmall,
                        color = if (bucket == Bucket.Overdue) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

private enum class Due(val label: String) { Today("Today"), Tomorrow("Tomorrow"), Pick("Pick a date"), None("No date") }

@Composable
fun TaskForm(app: DailyApp, task: Row?, today: DateKey, sheet: SheetActions) {
    val due = task?.str("dueDate")
    var title by rememberSaveable { mutableStateOf(task?.str("title").orEmpty()) }
    var choice by rememberSaveable { mutableStateOf(if (task == null || due == today) Due.Today else if (due == null) Due.None else Due.Pick) }
    var picked by rememberSaveable { mutableStateOf(due.takeIf { it != today }) }
    var priority by rememberSaveable { mutableIntStateOf(task?.int("priority") ?: 2) }
    var tried by rememberSaveable { mutableStateOf(false) }

    Input("Task", title, 200, "Give the task a title.".takeIf { tried && title.isBlank() }) { title = it }
    Choices("Due", Due.entries.map { it to it.label }, choice) { choice = it }
    if (choice == Due.Pick) DateField("Due date", picked, error = "Pick a date, or choose another option.".takeIf { tried && picked == null }) { picked = it }
    Choices("Priority", PRIORITIES, priority) { priority = it }
    Button({
        tried = true
        if (title.isNotBlank() && (choice != Due.Pick || picked != null)) {
            val date = when (choice) { Due.Today -> today; Due.Tomorrow -> today.plusDays(1); Due.Pick -> picked; Due.None -> null }
            val fields = arrayOf("title" to title.trim(), "dueDate" to date, "priority" to priority)
            app.edit { if (task == null) create("tasks", *fields, "doneAt" to null) else update("tasks", task.id, *fields) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (task == null) "Add task" else "Save changes") }
    if (task != null) TextButton({ app.delete("tasks", task.id, "Task deleted"); sheet.close() }, enabled = !sheet.closing) {
        Text("Delete task", color = MaterialTheme.colorScheme.error)
    }
}
