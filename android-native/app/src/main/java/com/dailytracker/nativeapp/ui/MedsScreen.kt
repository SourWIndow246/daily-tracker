package com.dailytracker.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import java.time.LocalTime
import kotlinx.coroutines.delay

/** Minutes since midnight, kept up to date while shown. */
@Composable
fun minutesNow(): Int = produceState(LocalTime.now().toSecondOfDay() / 60) {
    while (true) { delay(20_000); value = LocalTime.now().toSecondOfDay() / 60 }
}.value

/** The day's doses, each with its tick. */
@Composable
fun DoseList(app: DailyApp, doses: List<Dose>, date: DateKey) {
    val view = LocalView.current
    doses.forEach { d ->
        Row(
            Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium)
                .toggleable(d.taken, role = Role.Checkbox) { on -> view.tick(on); app.edit { setTaken(d.med.id, date, d.slot, on) } }
                .heightIn(min = 52.dp).padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Tick(d.taken, MaterialTheme.colorScheme.primary)
            Column(Modifier.padding(start = 12.dp)) {
                Text(d.med.medTitle)
                if (d.overdue) Text("${d.time} · not taken yet", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                else Muted(d.time)
            }
        }
    }
}

@Composable
fun MedsScreen(app: DailyApp, data: Snapshot, onBack: () -> Unit) {
    val today = todayKey()
    val now = minutesNow()
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var ordering by rememberSaveable { mutableStateOf(false) }
    var showArchived by rememberSaveable { mutableStateOf(false) }
    val (archived, active) = medsOf(data).partition { it.bool("archived") == true }
    val doses = dosesFor(data, today, today, now)
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item("title") { ScreenTitle("Medicines", onBack = onBack) { Button({ open = "" }) { Text("Add") } } }
        if (active.isEmpty()) item("empty") {
            Empty("Keep track of your doses", "Add a medicine or supplement and the times you take it, then tick each dose off.", "Add medicine") { open = "" }
        }
        if (doses.isNotEmpty() && !ordering) item("today") { Panel("Today", side = "${doses.count { it.taken }} of ${doses.size} taken") { DoseList(app, doses, today) } }
        if (active.size > 1) item("order") { TextButton({ ordering = !ordering }) { Text(if (ordering) "Done" else "Edit order") } }
        items(active, { it.id }) { m ->
            val i = active.indexOf(m)
            val name = m.str("name").orEmpty()
            if (ordering) Bar(Modifier.animateItem()) {
                Text(name, Modifier.weight(1f).padding(start = 16.dp))
                val ids = active.map { it.id }
                IconButton({ app.edit { move("medications", ids, i, -1) } }, enabled = i > 0) { Icon(Icons.Outlined.KeyboardArrowUp, "Move $name up") }
                IconButton({ app.edit { move("medications", ids, i, 1) } }, enabled = i < active.lastIndex) { Icon(Icons.Outlined.KeyboardArrowDown, "Move $name down") }
            } else Panel(null, Modifier.animateItem()) {
                PressRow({ open = m.id }) {
                    Column(Modifier.weight(1f)) {
                        Text(m.medTitle, style = MaterialTheme.typography.titleMedium)
                        Muted(m.times.joinToString(", "))
                        m.str("note")?.let { Muted(it) }
                    }
                    Text("Edit", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
                }
                Strip(medStrip(data, m, today, now))
            }
        }
        if (archived.isNotEmpty()) {
            item("archived") { TextButton({ showArchived = !showArchived }) { Text(if (showArchived) "Hide archived" else "Archived (${archived.size})") } }
            if (showArchived) items(archived, { it.id }) { m ->
                Bar(Modifier.animateItem()) {
                    Text(m.str("name").orEmpty(), Modifier.weight(1f).padding(start = 16.dp))
                    TextButton({ app.edit { update("medications", m.id, "archived" to false) } }) { Text("Restore") }
                }
            }
        }
    }
    open?.let { id ->
        val med = remember(id) { data.all("medications")[id] }
        FormSheet(if (med == null) "Add medicine" else "Edit medicine", { open = null }) { MedForm(app, med, it) }
    }
}

/** Thirty dots, one a day: full, half, or empty. */
@Composable
private fun Strip(days: List<MedDay>) {
    val taken = days.sumOf { it.taken }
    val due = days.sumOf { it.due }
    val line = if (due == 0) "No doses due yet" else "Taken $taken of $due ${if (due == 1) "dose" else "doses"} in the last 30 days"
    Row(Modifier.fillMaxWidth().padding(top = 8.dp).clearAndSetSemantics { contentDescription = line }, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        days.forEach { d ->
            val color = if (d.due == 0) MaterialTheme.colorScheme.surfaceVariant else if (d.taken == 0) MaterialTheme.colorScheme.error.copy(alpha = 0.55f)
            else MaterialTheme.colorScheme.primary.copy(alpha = if (d.taken == d.due) 1f else 0.45f)
            Box(Modifier.weight(1f).aspectRatio(1f).clip(CircleShape).background(color))
        }
    }
    Muted(line, Modifier.padding(top = 6.dp))
}

@Composable
private fun MedForm(app: DailyApp, med: Row?, sheet: SheetActions) {
    var name by rememberSaveable { mutableStateOf(med?.str("name").orEmpty()) }
    var dose by rememberSaveable { mutableStateOf(med?.str("dose").orEmpty()) }
    var note by rememberSaveable { mutableStateOf(med?.str("note").orEmpty()) }
    val times = rememberSaveable(saver = listSaver({ it.toList() }, { it.toMutableStateList() })) { (med?.times ?: listOf("09:00")).toMutableStateList() }
    var tried by rememberSaveable { mutableStateOf(false) }
    Input("Medicine or supplement", name, 80, "Give it a name.".takeIf { tried && name.isBlank() }) { name = it }
    Input("Dose (optional)", dose, 40, hint = "For example 500 mg.") { dose = it }
    times.forEachIndexed { i, t ->
        Row(verticalAlignment = Alignment.Bottom) {
            TimeField(if (times.size == 1) "Time each day" else "Dose ${i + 1}", t, Modifier.weight(1f)) { times[i] = it }
            if (times.size > 1) IconButton({ times.removeAt(i) }) { Icon(Icons.Outlined.Close, "Remove dose ${i + 1}") }
        }
    }
    if (times.size < MAX_MED_TIMES) OutlinedButton({ times += nextTimeIdea(times) }) { Text("Add a time") }
    Input("Note (optional)", note, 300, hint = "For example with food.") { note = it }
    Button({
        tried = true
        if (name.isNotBlank()) {
            val all = times.toList()
            app.edit { saveMed(med?.id, name, dose, all, note) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (med == null) "Add medicine" else "Save") }
    if (med != null) Row {
        TextButton({
            app.edit { update("medications", med.id, "archived" to true) }
            app.say("Medicine archived") { update("medications", med.id, "archived" to false) }
            sheet.close()
        }, enabled = !sheet.closing) { Text("Archive") }
        TextButton({ app.delete("medications", med.id, "Medicine deleted"); sheet.close() }, enabled = !sheet.closing) { Text("Delete", color = MaterialTheme.colorScheme.error) }
    }
}
