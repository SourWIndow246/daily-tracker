@file:OptIn(ExperimentalLayoutApi::class)

package com.dailytracker.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import java.time.DayOfWeek
import java.time.YearMonth
import java.time.format.TextStyle
import java.util.Locale
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive

private val Row.symptoms: List<String> get() = (this["symptoms"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.content }

@Composable
fun CycleScreen(app: DailyApp, data: Snapshot, onBack: () -> Unit) {
    val today = todayKey()
    val rows = data.live("periodLogs")
    val c = remember(data, today) { Cycle(rows, today) }
    var logging by rememberSaveable { mutableStateOf<DateKey?>(null) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("Cycle", onBack = onBack) { Button({ logging = today }) { Text("Log today") } }
        val next = c.next
        if (c.day != null && next != null) Panel("Day ${c.day} of your cycle") {
            Text("${c.phrase} (${next.plusDays(-c.spread).short()} to ${next.plusDays(c.spread).short()})")
            Muted(
                if (c.used >= 2) "Based on your last ${c.used} cycles, about ${c.length} days each."
                else "Using a typical ${c.length}-day cycle until you have logged two full cycles.",
                Modifier.padding(top = 6.dp),
            )
        } else Panel(null) {
            Text(if (c.stale) "Your last logged period was a while ago. Log your latest one to see predictions again." else "Log your period to see predictions. One day is enough to start.")
        }
        Panel(null) { Calendar(rows.associateBy { it.str("date").orEmpty() }, c, today, data.settings.weekStartsOn) { logging = it } }
        if (c.periods.isNotEmpty()) Panel("Recent cycles") {
            c.periods.indices.reversed().take(6).forEach { i ->
                val p = c.periods[i]
                val length = c.periods.getOrNull(i + 1)?.let { "Cycle ${daysBetween(p.start, it.start)} days" } ?: "Current cycle"
                Column(Modifier.padding(vertical = 6.dp)) { Text(p.start.long()); Muted("$length · Period ${p.length} ${if (p.length == 1) "day" else "days"}") }
            }
        }
        Panel("About these estimates") { Muted(CYCLE_NOTICE) }
    }
    logging?.let { date ->
        FormSheet(date.long(), { logging = null }) { PeriodForm(app, data.on("periodLogs", date).firstOrNull(), date, it) }
    }
}

@Composable
private fun Calendar(logged: Map<DateKey, Row>, c: Cycle, today: DateKey, wso: Int, onPick: (DateKey) -> Unit) {
    var month by rememberSaveable { mutableStateOf(today.month) }
    val rose = categoryColor("rose", isDarkNow())
    val sky = categoryColor("sky", isDarkNow())
    val ym = YearMonth.parse(month)
    val start = ym.atDay(1).key().weekStart(wso)
    Row(verticalAlignment = Alignment.CenterVertically) {
        IconButton({ month = plusMonths(month, -1) }) { Icon(Icons.AutoMirrored.Outlined.KeyboardArrowLeft, "Previous month") }
        Text(monthName(month), Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium)
        IconButton({ month = plusMonths(month, 1) }) { Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, "Next month") }
    }
    Row {
        for (i in 0..6) {
            val d = (i + wso) % 7
            Text(DayOfWeek.of(if (d == 0) 7 else d).getDisplayName(TextStyle.NARROW, Locale.UK), Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.labelSmall)
        }
    }
    generateSequence(start) { it.plusDays(7) }.takeWhile { it.month <= month }.forEach { week ->
        Row {
            for (i in 0..6) {
                val d = week.plusDays(i)
                if (d.month != month) { Spacer(Modifier.weight(1f)); continue }
                val flow = logged[d]?.str("flow")
                val guess = when (d) { in c.periodDays -> "estimated period"; in c.ovulationDays -> "estimated ovulation"; in c.fertileDays -> "estimated fertile window"; else -> null }
                val label = listOfNotNull(d.long(), flow?.let { f -> FLOWS.first { it.first == f }.second + " flow" }, guess.takeIf { flow == null }).joinToString(", ")
                Column(
                    Modifier.weight(1f).clip(MaterialTheme.shapes.small).clickable(enabled = d <= today) { onPick(d) }.padding(vertical = 3.dp)
                        .clearAndSetSemantics { contentDescription = label; if (d <= today) onClick("Log this day") { onPick(d); true } },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    val ring = when { flow != null -> rose; guess == "estimated period" -> rose; guess == "estimated ovulation" -> sky; else -> Color.Transparent }
                    Box(
                        Modifier.size(36.dp).clip(CircleShape)
                            .background(if (flow != null) rose else if (guess == "estimated fertile window") sky.copy(alpha = 0.16f) else Color.Transparent)
                            .border(if (d == today) 2.dp else 1.5.dp, if (d == today && flow == null) MaterialTheme.colorScheme.onSurface else ring, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            "${d.date().dayOfMonth}", style = MaterialTheme.typography.bodyMedium,
                            color = if (flow != null) MaterialTheme.colorScheme.onPrimary else if (d > today) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                    // Dots show the flow without relying on colour.
                    Text("•".repeat(FLOWS.indexOfFirst { it.first == flow } + 1).ifEmpty { " " }, color = rose, style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
    Muted("Filled: logged. Pink ring: estimated period. Blue tint: estimated fertile window; blue ring: estimated ovulation.")
}

@Composable
fun PeriodForm(app: DailyApp, row: Row?, date: DateKey, sheet: SheetActions) {
    var flow by rememberSaveable { mutableStateOf(row?.str("flow")) }
    var symptoms by rememberSaveable { mutableStateOf(row?.symptoms.orEmpty()) }
    var note by rememberSaveable { mutableStateOf(row?.str("note").orEmpty()) }
    var tried by rememberSaveable { mutableStateOf(false) }
    Choices("Flow", FLOWS.map { it.first as String? to it.second }, flow) { flow = it }
    if (tried && flow == null) Text("Choose a flow first.", color = MaterialTheme.colorScheme.error)
    Column {
        Muted("Symptoms (optional)")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SYMPTOMS.forEach { (id, label) -> FilterChip(id in symptoms, { symptoms = if (id in symptoms) symptoms - id else symptoms + id }, { Text(label) }) }
        }
    }
    Input("Note (optional)", note, 5000) { note = it }
    Button({
        tried = true
        if (flow != null) {
            val fields = arrayOf("flow" to flow, "symptoms" to SYMPTOMS.map { it.first }.filter { it in symptoms }, "note" to noteOf(note))
            app.edit { upsertForDate("periodLogs", date, *fields) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (row == null) "Save" else "Save changes") }
    if (row != null) TextButton({ app.delete("periodLogs", row.id, "Day deleted"); sheet.close() }, enabled = !sheet.closing) { Text("Delete", color = MaterialTheme.colorScheme.error) }
}
