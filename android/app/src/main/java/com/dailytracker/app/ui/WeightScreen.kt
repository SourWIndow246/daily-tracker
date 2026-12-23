package com.dailytracker.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import java.time.LocalTime
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*

private val RANGES = listOf(30 to "30 days", 90 to "90 days", 365 to "1 year", 0 to "All")

/** The trend with its seven-day average. Shared by the Weight and Trends screens. */
@Composable
fun WeightTrend(data: Snapshot, days: Int) {
    val unit = data.settings.weightUnit
    val today = todayKey()
    val daily = remember(data) { dailyWeights(data.live("weightLogs")) }
    // Averaged over everything, so the first days shown are not skewed.
    val average = remember(daily) { movingAverage(daily) }
    val from = if (days == 0) "" else today.plusDays(1 - days)
    val shown = daily.indices.filter { daily[it].date >= from }
    if (shown.isEmpty()) return Muted("No weigh-ins in this period.")
    Chart(
        shown.map { Point(daily[it].date, inUnit(daily[it].kg, unit)) }, MaterialTheme.colorScheme.primary,
        "Weight on ${shown.size} days, from ${weightText(daily[shown.first()].kg, unit)} to ${weightText(daily[shown.last()].kg, unit)}",
        { "%.1f $unit".format(it) }, smooth = shown.map { inUnit(average[it], unit) }, goal = data.settings.goalWeightKg?.let { inUnit(it, unit) },
    )
    Muted("The strong line is the 7-day average; the faint one is each day.", Modifier.padding(top = 8.dp))
}

@Composable
fun WeightScreen(app: DailyApp, data: Snapshot, onBack: () -> Unit) {
    val today = todayKey()
    val unit = data.settings.weightUnit
    var days by rememberSaveable { mutableIntStateOf(90) }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var importing by rememberSaveable { mutableStateOf(false) }
    // Kept here and not in the sheet: with an app lock, coming back from choosing the file asks for the PIN first.
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    val rows = data.live("weightLogs")
    val daily = remember(data) { dailyWeights(rows) }
    val latest = daily.lastOrNull()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("Weight", onBack = onBack) { Button({ open = "" }) { Label(Lines.Plus, "Log weight") } }
        if (latest == null) Empty("No weight logged yet", "Log today's weight, or bring your history over from another app.", "Log weight") { open = "" }
        else {
            Panel(null) {
                Row {
                    Figure("Latest", weightText(latest.kg, unit), Modifier.weight(1f))
                    Figure("Against 7 days ago", weekChange(daily, today)?.let { weightDelta(it, unit) } ?: "Not enough data", Modifier.weight(1f))
                }
                data.settings.goalWeightKg?.let { goal ->
                    Figure("To your goal of ${weightText(goal, unit)}", weightDelta(latest.kg - goal, unit), Modifier.padding(top = 12.dp))
                }
            }
            Panel("Trend") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { RANGES.forEach { (n, label) -> FilterChip(days == n, { days = n }, { Text(label) }) } }
                key(days) { WeightTrend(data, days) }
            }
            val recent = rows.filter { canEditWeight(it.str("date").orEmpty(), today) }.sortedWith(compareByDescending<Row> { it.str("date") }.thenByDescending { it.str("time") }.thenByDescending { it.long("createdAt") })
            if (recent.isNotEmpty()) Panel("Recent") {
                recent.forEach { r ->
                    PressRow({ open = r.id }) {
                        Column(Modifier.weight(1f)) {
                            Text(weightText(r.num("weightKg") ?: 0.0, unit))
                            Muted(listOfNotNull(r.str("date")?.long(), r.str("time"), r.str("note")).joinToString(" · "))
                        }
                        Icon(Lines.Pencil, "Edit", Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Muted("Weigh-ins can be changed for two days.")
            }
        }
        OutlinedButton({ importing = true }, Modifier.fillMaxWidth()) { Label(Lines.Upload, "Import from another app") }
    }
    if (importing) FormSheet("Import weight", { importing = false; chosen = null }) { WeightImport(app, data, chosen, { chosen = it }, it) }
    open?.let { id ->
        val row = data.all("weightLogs")[id]
        FormSheet(if (row == null) "Log weight" else "Edit weight", { open = null }) { WeightForm(app, data, row, today, it) }
    }
}

@Composable
fun WeightForm(app: DailyApp, data: Snapshot, row: Row?, date: DateKey, sheet: SheetActions) {
    val unit = data.settings.weightUnit
    val start = row?.num("weightKg") ?: remember { dailyWeights(data.live("weightLogs")).lastOrNull()?.kg }
    val startText = start?.let { weightNumber(it, unit) }.orEmpty()
    var text by rememberSaveable { mutableStateOf(startText) }
    var day by rememberSaveable { mutableStateOf(row?.str("date") ?: date) }
    var note by rememberSaveable { mutableStateOf(row?.str("note").orEmpty()) }
    var tried by rememberSaveable { mutableStateOf(false) }
    // Left as it was, it keeps the exact stored value: rounding to pounds and back would drift.
    val kg = if (row != null && text.trim() == startText) start else parseWeight(text, unit)
    fun nudge(by: Double) { text.replace(',', '.').toDoubleOrNull()?.let { text = "%.1f".format(java.util.Locale.ROOT, maxOf(0.1, it + by)) } }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.padding(top = 26.dp)) { RoundButton(Lines.Minus, "0.1 $unit less") { nudge(-0.1) } }
        Box(Modifier.weight(1f)) {
            val limits = if (unit == "lb") "45 and 1102 lb" else "20 and 500 kg"
            Input("Weight ($unit)", text, 8, "Enter a weight between $limits.".takeIf { tried && kg == null }, type = KeyboardType.Decimal) { text = it }
        }
        Box(Modifier.padding(top = 26.dp)) { RoundButton(Lines.Plus, "0.1 $unit more") { nudge(0.1) } }
    }
    DateField("Date", day, until = todayKey(), from = if (row == null) null else todayKey().plusDays(-WEIGHT_EDIT_DAYS)) { day = it }
    Input("Note (optional)", note, 200) { note = it }
    Button({
        tried = true
        if (kg != null) {
            if (row != null) app.edit { changeWeight(row, kg, day, note) }
            else app.add("weightLogs", "${weightText(kg, unit)} logged") { logWeight(kg, day, note, if (day == todayKey()) LocalTime.now().toString().take(5) else null) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (row == null) "Log weight" else "Save changes") }
    if (row != null) TextButton({ app.delete("weightLogs", row.id, "Weight deleted"); sheet.close() }, enabled = !sheet.closing) { Text("Delete", color = MaterialTheme.colorScheme.error) }
}
