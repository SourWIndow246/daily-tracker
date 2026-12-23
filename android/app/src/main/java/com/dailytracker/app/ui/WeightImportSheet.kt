package com.dailytracker.app.ui

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val MOST = 20 * 1024 * 1024
private const val PREVIEW = 5
private fun n(count: Int, one: String, many: String = one + "s") = "${grouped(count.toLong())} ${if (count == 1) one else many}"

/** Weights from a file another app saved. Nothing is written until what was found has been looked at. */
@Composable
fun WeightImport(app: DailyApp, data: Snapshot, chosen: String?, choose: (String?) -> Unit, sheet: SheetActions) {
    val own = data.settings.weightUnit
    var name by remember { mutableStateOf("") }
    var text by remember { mutableStateOf<String?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var unit by remember { mutableStateOf<String?>(null) }
    var order by remember { mutableStateOf<String?>(null) }
    var found by remember { mutableStateOf<Pair<WeightFile, List<WeightRow>>?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? -> if (uri != null) { problem = null; choose(uri.toString()) } }
    LaunchedEffect(chosen) {
        val uri = Uri.parse(chosen ?: return@LaunchedEffect)
        text = null; found = null; problem = null; unit = null; order = null
        try {
            val (title, body) = withContext(Dispatchers.IO) {
                val bytes = checkNotNull(app.contentResolver.openInputStream(uri)).use { it.readNBytesCompat(MOST + 1) }
                if (bytes.size > MOST) throw BadFile("That file is bigger than 20 MB, so it was not read.")
                val title = app.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
                (title ?: "Your file") to bytes.decodeToString()
            }
            name = title
            text = body
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            problem = (e as? BadFile)?.message ?: "That file could not be read."
            choose(null)
        }
    }
    LaunchedEffect(text, unit, order) {
        val body = text ?: return@LaunchedEffect
        try {
            found = withContext(Dispatchers.Default) { parseWeightFile(body, todayKey(), own, unit, order).let { it to newWeights(it.rows, data.live("weightLogs")) } }
            problem = null
        } catch (e: BadFile) { found = null; problem = e.message }
    }

    Muted("Bring in your history from another app. You will see what it contains before anything is saved.")
    OutlinedButton({ pick.launch(arrayOf("text/*", "application/json", "application/csv", "application/vnd.ms-excel", "application/octet-stream")) }) { Label(Lines.Upload, if (text == null) "Choose a CSV or JSON file" else "Choose another file") }
    if (found == null) Muted("Works with exports from Samsung Health, Google Fit and Health Connect, Renpho, Zepp (Mi Fit), Withings and Fitbit, or any file with a date column and a weight column.")
    problem?.let { Text(it, color = MaterialTheme.colorScheme.error) }

    found?.let { (file, fresh) ->
        val c = MaterialTheme.colorScheme
        Column(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(c.surfaceVariant).padding(12.dp)) {
            Text("$name (${file.format})", fontWeight = FontWeight.Medium)
            val old = file.rows.size - fresh.size
            Muted(
                if (file.rows.isEmpty()) "No usable rows were found in that file."
                else "${n(file.rows.size, "entry", "entries")}, ${file.rows.first().date.long()} to ${file.rows.last().date.long()}." + if (old > 0) " ${grouped(old.toLong())} already in your log will be skipped." else "",
            )
        }
        Choices("Weights in this file are in", listOf("kg" to "Kilograms", "lb" to "Pounds"), file.unit) { unit = it }
        val word = if (file.unit == "kg") "kilograms" else "pounds"
        Muted(if (file.unitSource == "assumed") "The file does not say, so we assumed $word (your weight unit). Switch it if the weights below look wrong." else if (unit != null) "Using the unit you chose." else "Found $word in the file.")
        if (file.datesAmbiguous) {
            Choices("Dates like 03/04/2024 mean", listOf("dmy" to "Day first", "mdy" to "Month first"), file.dateOrder ?: "dmy") { order = it }
            Muted("These dates can be read both ways. Check the first rows below.")
        }
        if (file.rows.isNotEmpty()) Column(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).border(1.dp, c.outlineVariant, MaterialTheme.shapes.medium)) {
            file.rows.take(PREVIEW).forEachIndexed { i, r ->
                if (i > 0) Hairline()
                Row(Modifier.padding(horizontal = 12.dp, vertical = 9.dp)) {
                    Text(r.date.long(), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                    Muted(r.time.orEmpty(), Modifier.width(60.dp))
                    Text(weightText(r.kg, own), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
        if (file.skipped.isNotEmpty()) Column {
            Text("${n(file.skipped.sumOf { it.count }, "row")} skipped", fontWeight = FontWeight.Medium)
            file.skipped.forEach { s -> Muted("${s.reason}: ${s.count} (line${if (s.lines.size > 1) "s" else ""} ${s.lines.joinToString(", ")}${if (s.count > s.lines.size) ", …" else ""})") }
        }
        Button({
            app.scope.launch {
                try {
                    // Against what is stored now, all or nothing.
                    val added = app.store.edit {
                        newWeights(file.rows, live("weightLogs")).map { r -> create("weightLogs", "date" to r.date, "weightKg" to r.kg, "time" to (r.time ?: Unset), "source" to "import").id }
                    }
                    if (added.isEmpty()) app.say("Nothing new to import.") else app.say("Imported ${n(added.size, "weight")}") { added.forEach { remove("weightLogs", it) } }
                    app.syncSoon()
                } catch (e: Exception) { app.say("The import failed and nothing was changed.") }
            }
            sheet.close()
        }, Modifier.fillMaxWidth(), enabled = fresh.isNotEmpty() && !sheet.closing) { Text(if (fresh.isEmpty()) "Nothing new to import" else "Import ${n(fresh.size, "entry", "entries")}") }
    }
}
