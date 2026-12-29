package com.dailytracker.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*

private class Look(val what: String, val title: String, val side: String? = null)

private fun lookOf(h: Hit, query: String): Look {
    val r = h.row
    val note = r.str("note").orEmpty()
    return when (h.table) {
        "tasks" -> Look("Task", r.str("title").orEmpty(), "Done".takeIf { r.long("doneAt") != null })
        "expenses" -> Look("Spent", note.ifBlank { r.str("category").orEmpty() }, money(r.amount))
        "incomes" -> Look("Received", note.ifBlank { r.str("source").orEmpty() }, money(r.amount))
        "journal" -> Look("Journal", snippet(r.str("body").orEmpty(), query))
        "workouts" -> Look("Workout", listOf(r.str("type").orEmpty(), note).filter { it.isNotBlank() }.joinToString(": "))
        else -> Look("Mood note", snippet(note, query))
    }
}

private fun iconOf(table: String) = when (table) {
    "tasks" -> Lines.Tasks; "expenses" -> Lines.Wallet; "incomes" -> Lines.Banknote; "journal" -> Lines.Journal; "workouts" -> Lines.Dumbbell; else -> Lines.Pulse
}

/** Everything that was ever typed in, in one place. All but a mood note opens from here. */
@Composable
fun SearchScreen(app: DailyApp, data: Snapshot, onBack: () -> Unit, open: (String) -> Unit) {
    val today = rememberToday()
    var query by rememberSaveable { mutableStateOf("") }
    // The table and id of the row whose form is open.
    var editing by rememberSaveable { mutableStateOf<Pair<String, String>?>(null) }
    val hits = remember(data, query) { search(data, query) }
    LazyColumn(Modifier.fillMaxSize().imePadding(), contentPadding = PaddingValues(16.dp)) {
        item("title") {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                ScreenTitle("Search", onBack = onBack)
                Field(null, query, { query = it.take(100) }, placeholder = "Tasks, money, journal and notes", focus = true)
                Muted(
                    if (query.isBlank()) "Finds tasks, spending, income, journal entries, workouts and mood notes."
                    else if (hits.isEmpty()) "Nothing found for “${query.trim()}”."
                    else if (hits.size > MAX_HITS) "${hits.size} found. The newest $MAX_HITS are shown." else "${hits.size} found",
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite }.padding(bottom = 12.dp),
                )
            }
        }
        val shown = hits.take(MAX_HITS)
        itemsIndexed(shown, { _, h -> h.row.id }) { i, h ->
            val tap: (() -> Unit)? = when (h.table) {
                "moodLogs" -> null
                "journal" -> ({ open("Journal:${h.day}") })
                else -> ({ editing = h.table to h.row.id })
            }
            Found(h, lookOf(h, query), Modifier.slice(i == 0, i == shown.lastIndex).then(if (tap == null) Modifier else Modifier.clickable(onClickLabel = "Open", onClick = tap)))
        }
    }
    editing?.let { (table, id) ->
        val row = data.all(table)[id]?.takeIf { it.live }
        FormSheet(if (table == "tasks") "Edit task" else if (table == "workouts") "Edit workout" else if (table == "incomes") "Edit income" else "Edit expense", { editing = null }) { sheet ->
            // Deleted from here: the sheet is on its way out.
            val kept = remember { row } ?: return@FormSheet
            when (table) {
                "tasks" -> TaskForm(app, kept, today, sheet)
                "workouts" -> WorkoutForm(app, kept, today, sheet)
                else -> EntryForm(app, data, table, kept, today, sheet)
            }
        }
    }
}

@Composable
private fun Found(h: Hit, look: Look, modifier: Modifier) = Row(
    modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
) {
    Icon(iconOf(h.table), null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary)
    Column(Modifier.weight(1f)) {
        Text(look.title, fontWeight = FontWeight.Medium)
        Muted(listOfNotNull(look.what, h.day.ifEmpty { null }?.let { it.long() }).joinToString(", "))
    }
    look.side?.let { Muted(it) }
}
