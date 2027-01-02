@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TimeInput
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.hoursBetween
import com.dailytracker.app.core.id
import com.dailytracker.app.core.int
import com.dailytracker.app.core.str
import com.dailytracker.app.logic.Day
import com.dailytracker.app.logic.NAP_PRESETS
import com.dailytracker.app.logic.SLEEP_QUALITIES
import com.dailytracker.app.logic.fmtMinutes

@Composable
fun SleepCard(app: DailyApp, day: Day) = Panel(null) {
    var open by rememberSaveable { mutableStateOf(false) }
    PressRow({ open = true }) {
        Column(Modifier.weight(1f)) {
            Text("Sleep", style = MaterialTheme.typography.titleMedium)
            Muted(day.sleepLine)
            day.napLine?.let { Muted(it) }
        }
        Icon(if (day.sleep == null) Lines.Plus else Lines.Pencil, if (day.sleep == null) "Log" else "Edit", Modifier.size(19.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    if (open) FormSheet("Sleep", { open = false }) { SleepForm(app, day) }
}

@Composable
internal fun SleepForm(app: DailyApp, day: Day) {
    val view = LocalView.current
    var bed by remember { mutableStateOf(day.sleep?.str("bedTime") ?: day.lastNight.first) }
    var wake by remember { mutableStateOf(day.sleep?.str("wakeTime") ?: day.lastNight.second) }
    var quality by remember { mutableStateOf(day.sleep?.int("quality")) }
    val hours = hoursBetween(bed, wake)
    // The times are only a suggestion until a quality is picked: that is what saves the night.
    fun save() {
        val q = quality ?: return
        val fields = arrayOf<Pair<String, Any?>>("bedTime" to bed, "wakeTime" to wake, "hours" to hoursBetween(bed, wake), "quality" to q, "source" to "manual")
        app.edit { upsertForDate("sleepLogs", day.date, *fields) }
    }
    Column(
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            TimeField("Bed time", bed, Modifier.weight(1f)) { bed = it; save() }
            TimeField("Wake time", wake, Modifier.weight(1f)) { wake = it; save() }
        }
        Text(fmtMinutes(Math.round(hours * 60).toInt()), style = MaterialTheme.typography.titleLarge)
        Muted("Sleep quality")
        Scale("Sleep quality", SLEEP_QUALITIES, quality) { view.tick(true); quality = it; save() }
        if (quality == null) Muted("Pick a quality to save the night.")
        Text("Naps", style = MaterialTheme.typography.titleMedium)
        // The message at the foot of the app is behind this sheet, so the way back is here.
        var gone by remember { mutableStateOf<String?>(null) }
        day.naps.forEach { nap ->
            val length = fmtMinutes(nap.int("minutes") ?: 0)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(length, Modifier.weight(1f))
                IconButton({ view.tick(); app.edit { remove("naps", nap.id) }; gone = nap.id }) { Icon(Lines.Trash, "Delete $length nap") }
            }
        }
        gone?.let { id ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Muted("Nap deleted", Modifier.weight(1f))
                TextButton({ app.edit { restore("naps", id) }; gone = null }) { Text("Undo") }
            }
        }
        Muted("Naps count toward this day's sleep. Tap a length to add one.")
        NapPicker { m -> view.tick(true); app.edit { create("naps", "date" to day.date, "minutes" to m) } }
    }
}

/** The usual lengths in one tap, or any other in steps of five minutes. */
@Composable
internal fun NapPicker(enabled: Boolean = true, onAdd: (Int) -> Unit) = Column {
    var other by rememberSaveable { mutableIntStateOf(30) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        NAP_PRESETS.forEach { m -> AssistChip({ onAdd(m) }, { Text("+ " + fmtMinutes(m)) }, enabled = enabled) }
    }
    Stepper("Another length", other, 5..360, 5, ::fmtMinutes) { other = it }
    OutlinedButton({ onAdd(other) }, enabled = enabled) { Text("Add ${fmtMinutes(other)} nap") }
}

@Composable
fun TimeField(label: String, value: String, modifier: Modifier, onChange: (String) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    Column(modifier) {
        Text(label, Modifier.padding(bottom = 6.dp), style = MaterialTheme.typography.labelLarge)
        PickBox(value, Lines.Timer) { picking = true }
    }
    if (picking) {
        Busy()
        val state = rememberTimePickerState(value.substringBefore(':').toInt(), value.substringAfter(':').toInt())
        AlertDialog(
            onDismissRequest = { picking = false },
            title = { Text(label) },
            text = { TimeInput(state) },
            confirmButton = { TextButton({ picking = false; onChange("%02d:%02d".format(java.util.Locale.ROOT, state.hour, state.minute)) }) { Text("Set") } },
            dismissButton = { TextButton({ picking = false }) { Text("Cancel") } },
        )
    }
}
