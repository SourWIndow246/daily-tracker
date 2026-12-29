package com.dailytracker.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import kotlinx.coroutines.launch

@Composable
fun JournalScreen(app: DailyApp, data: Snapshot, onBack: () -> Unit, first: DateKey? = null) {
    val today = rememberToday(hold = true)
    // An earlier day opened from the list; null is today.
    var picked by rememberSaveable { mutableStateOf(first?.takeIf { it != today }) }
    val date = picked ?: today
    val list = rememberLazyListState()
    val scope = rememberCoroutineScope()
    fun show(d: DateKey) { picked = d.takeIf { it != today }; scope.launch { list.animateScrollToItem(0) } }
    var query by rememberSaveable { mutableStateOf("") }
    val entries = remember(data) { data.live("journal").filter { !it.str("body").isNullOrBlank() }.sortedByDescending { it.str("date") } }
    val past = entries.filter { it.str("date") != date && it.str("body").orEmpty().contains(query.trim(), ignoreCase = true) }
    // The same day and month in earlier years.
    val years = entries.filter { it.str("date").orEmpty().let { d -> d.drop(4) == date.drop(4) && d < date } }
    LazyColumn(Modifier.fillMaxSize().imePadding(), list, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item("title") {
            ScreenTitle("Journal", if (date == today) "Today" else date.long(), onBack) {
                if (date != today) TextButton({ show(today) }) { Text("Today") }
            }
        }
        item("edit-$date") { JournalCard(app, date, remember(data, date) { data.on("journal", date).firstOrNull()?.str("body").orEmpty() }) }
        if (years.isNotEmpty()) item("years") {
            Panel("On this day") {
                years.forEach { e ->
                    PressRow({ show(e.str("date").orEmpty()) }) {
                        Column(Modifier.padding(vertical = 4.dp)) { Muted(e.str("date").orEmpty().take(4)); Text(e.str("body").orEmpty(), maxLines = 4, overflow = TextOverflow.Ellipsis) }
                    }
                }
            }
        }
        item("search") {
            Column {
                Text("Past entries", Modifier.padding(bottom = 8.dp).semantics { heading() }, style = MaterialTheme.typography.titleMedium)
                Input("Search your entries", query, 100) { query = it }
            }
        }
        if (past.isEmpty()) item("none") { Muted(if (query.isBlank()) "Days you write will be listed here." else "Nothing found for “${query.trim()}”.") }
        items(past, { it.id }) { e ->
            Panel(null, Modifier.animateItem()) {
                PressRow({ show(e.str("date").orEmpty()) }) {
                    Column {
                        Muted(e.str("date").orEmpty().long())
                        Text(e.str("body").orEmpty(), maxLines = 3, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}
