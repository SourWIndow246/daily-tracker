@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.dailytracker.nativeapp.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimeInput
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.hoursBetween
import com.dailytracker.nativeapp.core.id
import com.dailytracker.nativeapp.core.int
import com.dailytracker.nativeapp.core.str
import com.dailytracker.nativeapp.logic.Day
import com.dailytracker.nativeapp.logic.NAP_PRESETS
import com.dailytracker.nativeapp.logic.SLEEP_QUALITIES
import com.dailytracker.nativeapp.logic.fmtMinutes

@Composable
fun SleepCard(app: DailyApp, day: Day) = Panel(null) {
    var open by rememberSaveable { mutableStateOf(false) }
    PressRow({ open = true }) {
        Column(Modifier.weight(1f)) {
            Text("Sleep", style = MaterialTheme.typography.titleMedium)
            Text(day.sleepLine, style = MaterialTheme.typography.bodyMedium)
            day.napLine?.let { Muted(it) }
        }
        Text(if (day.sleep == null) "Log" else "Edit", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
    }
    if (open) ModalBottomSheet({ open = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        SleepForm(app, day)
    }
}

@Composable
private fun SleepForm(app: DailyApp, day: Day) {
    val view = LocalView.current
    var bed by remember { mutableStateOf(day.sleep?.str("bedTime") ?: "23:00") }
    var wake by remember { mutableStateOf(day.sleep?.str("wakeTime") ?: "07:00") }
    var quality by remember { mutableStateOf(day.sleep?.int("quality")) }
    val hours = hoursBetween(bed, wake)
    // The times are only a suggestion until a quality is picked: that is what saves the night.
    fun save() {
        val q = quality ?: return
        val fields = arrayOf<Pair<String, Any?>>("bedTime" to bed, "wakeTime" to wake, "hours" to hoursBetween(bed, wake), "quality" to q, "source" to "manual")
        app.edit { upsertForDate("sleepLogs", day.date, *fields) }
    }
    Column(
        Modifier.verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text("Sleep", style = MaterialTheme.typography.titleLarge)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            TimeField("Bed time", bed, Modifier.weight(1f)) { bed = it; save() }
            TimeField("Wake time", wake, Modifier.weight(1f)) { wake = it; save() }
        }
        Text(fmtMinutes(Math.round(hours * 60).toInt()), style = MaterialTheme.typography.titleLarge)
        FivePicker("Quality", SLEEP_QUALITIES, quality) { view.tick(true); quality = it; save() }
        if (quality == null) Muted("Pick a quality to save the night.")
        Text("Naps", style = MaterialTheme.typography.titleMedium)
        day.naps.forEach { nap ->
            val length = fmtMinutes(nap.int("minutes") ?: 0)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(length, Modifier.weight(1f))
                IconButton({ view.tick(); app.edit { remove("naps", nap.id) } }) { Icon(Icons.Outlined.Delete, "Delete $length nap") }
            }
        }
        Muted("Tap a length to add a nap to this day's sleep.")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            NAP_PRESETS.forEach { m ->
                AssistChip({ view.tick(true); app.edit { create("naps", "date" to day.date, "minutes" to m) } }, { Text("+ " + fmtMinutes(m)) })
            }
        }
    }
}

@Composable
private fun TimeField(label: String, value: String, modifier: Modifier, onChange: (String) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    Column(modifier) {
        Muted(label)
        OutlinedButton({ picking = true }, Modifier.fillMaxWidth()) { Text(value) }
    }
    if (picking) {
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
