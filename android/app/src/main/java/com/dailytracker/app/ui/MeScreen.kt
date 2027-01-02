package com.dailytracker.app.ui

import android.content.Intent
import android.net.Uri
import android.text.format.DateUtils
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.DailyApp
import com.dailytracker.app.SyncState
import com.dailytracker.app.core.Backup
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.TABLE_LABELS
import com.dailytracker.app.core.bool
import com.dailytracker.app.core.str
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.reminderRows
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private class Go(val label: String, val icon: ImageVector, val value: String? = null, val to: String = label)

@Composable
private fun Group(title: String, rows: List<Go>, open: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Text(title, Modifier.padding(start = 2.dp).semantics { heading() }, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleMedium.copy(fontSize = 14.sp))
    Sheaf(rows) { GoRow(it.label, it.icon, it.value) { open(it.to) } }
}

@Composable
fun MeScreen(app: DailyApp, data: Snapshot, open: (String) -> Unit) = Column(
    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(18.dp),
) {
    val s = data.settings
    val c = MaterialTheme.colorScheme
    var naming by rememberSaveable { mutableStateOf(false) }
    val newest by app.updates.newest.collectAsStateWithLifecycle()
    val account by app.account.collectAsStateWithLifecycle()
    val sync by app.sync.collectAsStateWithLifecycle()
    Text("Me", Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
    Row(Modifier.fillMaxWidth().rising().glass().clickable(onClickLabel = "Change your name", role = Role.Button) { naming = true }.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(46.dp).clip(CircleShape).background(c.primary), contentAlignment = Alignment.Center) {
            val letter = s.name.trim().take(1).uppercase()
            if (letter.isEmpty()) Icon(Lines.User, null, tint = c.onPrimary) else Text(letter, color = c.onPrimary, style = MaterialTheme.typography.titleMedium)
        }
        Column(Modifier.weight(1f)) { Text(s.name.ifBlank { "Add your name" }, fontWeight = FontWeight.SemiBold); Muted(account ?: "On this device") }
        Arrow()
    }
    newest?.let { UpdateCard(app, it) }
    Group("Your logs", listOfNotNull(
        Go("Search", Lines.Search), Go("Tasks", Lines.Tasks), Go("Money", Lines.Wallet), Go("Journal", Lines.Journal), Go("Weight", Lines.Scale), Go("Medicines", Lines.Pill),
        Go("Cycle", Lines.Calendar).takeIf { s.cycleOn }, Go("Steps and health", Lines.Pulse, to = "Steps"),
    ), open)
    val on = reminderRows(s).count { it.bool("enabled") == true }
    Group("Settings", listOf(
        Go("Appearance", Lines.Palette, listOf(when (s.theme) { "light" -> "Light"; "dark" -> "Dark"; else -> "System" }, s.accent.replaceFirstChar { it.uppercase() }).joinToString()),
        Go("Edit Today", Lines.Sliders, to = "Cards"),
        Go("Goals and units", Lines.Target, "${s.waterGoal} glasses", "Goals"),
        Go("Weather", Lines.CloudSun, s.weatherLocation?.str("name")?.substringBefore(',') ?: "Off"),
        Go("Reminders", Lines.Bell, if (on > 0) "$on on" else "Off"),
        Go("App lock", Lines.Lock, if (s.appLock != null) "On" else "Off", "Lock"),
        if (sync is SyncState.Failed) Go("Sync and account", Lines.CloudAlert, "Problem", "Sync") else Go("Sync and account", Lines.Cloud, if (account != null) "On" else "Off", "Sync"),
        Go("Backup and data", Lines.Data, to = "Backup"),
    ), open)
    VersionLine(app, Modifier.align(Alignment.CenterHorizontally))
    if (naming) FormSheet("Your name", { naming = false }) { sheet ->
        var name by rememberSaveable { mutableStateOf(s.name) }
        Input("First name", name, 80, hint = "Used in the greeting on Today.") { name = it }
        Button({ app.edit { setSettings(settings.with("name" to name.trim())) }; sheet.close() }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text("Save") }
    }
}

@Composable
fun SyncPanel(app: DailyApp) = Panel("Sync") {
    val state by app.sync.collectAsStateWithLifecycle()
    val account by app.account.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { app.account.value = app.server.email() }
    val context = LocalContext.current
    var email by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var sent by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    var waiting by remember { mutableStateOf<Int?>(null) }
    val scope = rememberCoroutineScope()
    suspend fun leave() { app.server.signOut(); app.account.value = null; app.sync.value = SyncState.Idle }
    fun attempt(block: suspend () -> Unit) {
        busy = true
        problem = null
        scope.launch {
            try { block() } catch (e: IOException) { problem = e.message ?: "That didn't work. Check your connection." } finally { busy = false }
        }
    }

    if (!app.server.configured) {
        Muted("Everything stays on this phone. This build has no server address, so sync is off.")
        return@Panel
    }
    if (account == null) {
        (state as? SyncState.Failed)?.let { Text(it.why, Modifier.padding(bottom = 8.dp), color = MaterialTheme.colorScheme.error) }
        Muted("Sign in the same way as on the web to share your data.", Modifier.padding(bottom = 8.dp))
        Button({
            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(app.server.googleUrl()))) }.onFailure { problem = "No browser was found to sign in with." }
        }, Modifier.fillMaxWidth()) { Text("Continue with Google") }
        Muted("Or use a code by email", Modifier.padding(vertical = 8.dp))
        Field("Email", email, { email = it.trim() }, enabled = !sent, keys = KeyboardOptions(keyboardType = KeyboardType.Email))
        if (sent) Field("Code from the email", code, { code = it.filter(Char::isDigit).take(10) }, Modifier.padding(top = 10.dp), keys = KeyboardOptions(keyboardType = KeyboardType.Number))
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!sent) Button({ attempt { app.server.sendCode(email); sent = true } }, enabled = !busy && '@' in email) { Text("Email me a code") }
            else {
                Button({ attempt { app.server.verifyCode(email, code); app.account.value = app.server.email(); code = ""; sent = false; app.syncSoon(0) } }, enabled = !busy && code.length >= 6) { Text("Sign in") }
                TextButton({ sent = false; code = "" }) { Text("Change email") }
            }
        }
    } else {
        Muted("Signed in as $account")
        Muted(
            when (val s = state) {
                SyncState.Idle -> "Not synced yet"
                SyncState.Running -> "Syncing…"
                is SyncState.Done -> "Synced " + DateUtils.getRelativeTimeSpanString(s.at, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS)
                is SyncState.Failed -> s.why
            },
        )
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button({ app.syncByHand() }, enabled = state != SyncState.Running) { Text("Sync now") }
            OutlinedButton({
                attempt {
                    // What is still only here goes first.
                    app.syncNow()
                    app.ready().waiting().let { if (it > 0) waiting = it else leave() }
                }
            }, enabled = !busy) { Text("Sign out") }
        }
    }
    waiting?.let { n ->
        Busy()
        AlertDialog(
            onDismissRequest = { waiting = null },
            title = { Text(if (n == 1) "One change is only on this phone" else "$n changes are only on this phone") },
            text = { Text("They could not be uploaded just now. They stay here and go up when you sign in to this account again.") },
            confirmButton = { TextButton({ waiting = null; attempt { leave() } }) { Text("Sign out anyway") } },
            dismissButton = { TextButton({ waiting = null }) { Text("Stay signed in") } },
        )
    }
    problem?.let { Text(it, Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.error) }
}

@Composable
fun BackupPanel(app: DailyApp) = Panel("Backup and data") {
    // The chosen file outlives this page: with an app lock, coming back from choosing it asks for the PIN first.
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    var found by remember { mutableStateOf<Backup.Parsed?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    val open = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? -> if (uri != null) { problem = null; chosen = uri.toString() } }
    LaunchedEffect(chosen) {
        val uri = Uri.parse(chosen ?: return@LaunchedEffect)
        try {
            found = withContext(Dispatchers.IO) {
                val bytes = app.contentResolver.openInputStream(uri)?.use { it.readNBytesCompat(Backup.MAX_BYTES + 1) }
                    ?: throw Backup.Problem("That file could not be opened.")
                if (bytes.size > Backup.MAX_BYTES) throw Backup.Problem("That file is bigger than 20 MB, so it was not read.")
                Backup.parse(bytes.decodeToString())
            }
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            problem = (e as? Backup.Problem)?.message ?: "That file could not be read."
            chosen = null
        }
    }
    fun done() { found = null; chosen = null }
    var aside by remember { mutableStateOf(app.aside) }
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri: Uri? ->
        if (uri != null) app.scope.launch {
            try {
                val text = Backup.export(app.ready())
                checkNotNull(app.contentResolver.openOutputStream(uri, "wt")).use { it.write(text.toByteArray()) }
                app.say("Backup saved")
            } catch (e: Exception) { problem = "The backup could not be saved." }
        }
    }
    var choosing by rememberSaveable { mutableStateOf(false) }
    var table by rememberSaveable { mutableStateOf<String?>(null) }
    val saveTable = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri: Uri? ->
        val name = table
        if (uri != null && name != null) app.scope.launch {
            try {
                val text = withContext(Dispatchers.Default) { Backup.csv(app.ready(), name) }
                withContext(Dispatchers.IO) { checkNotNull(app.contentResolver.openOutputStream(uri, "wt")).use { it.write(text.toByteArray()) } }
                app.say("${TABLE_LABELS[name]} saved")
            } catch (e: CancellationException) { throw e } catch (e: Exception) { problem = "The spreadsheet could not be saved." }
        }
    }
    if (app.moveSkipped) {
        Text("Your data from the previous version has not been brought over yet.")
        Button({ app.bringOverNow() }, Modifier.padding(vertical = 8.dp)) { Text("Bring it over now") }
    }
    aside.lastOrNull()?.let { file ->
        Text("Entries from another account are kept on this phone.")
        Muted("They were put aside when a different account signed in. Sign in to the account they belong to before you bring them back.")
        Button({ problem = null; chosen = Uri.fromFile(file).toString() }, Modifier.padding(vertical = 8.dp)) { Text("Bring them back") }
    }
    Muted("A backup is one file with everything you have logged. It also opens in the web app.")
    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button({ open.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }) { Text("Import backup") }
        OutlinedButton({ save.launch("daily-tracker-${todayKey()}.json") }) { Text("Save backup") }
    }
    TextButton({ choosing = true }) { Text("Save as a spreadsheet") }
    if (choosing) FormSheet("Save as a spreadsheet", { choosing = false }) { sheet ->
        val data = remember { app.store.snapshot.value }
        val filled = TABLE_LABELS.keys.filter { data?.live(it)?.isNotEmpty() == true }
        Muted(if (filled.isEmpty()) "There is nothing to save yet." else "Choose what to save. It becomes a CSV file, which Excel and Google Sheets open.")
        Column { filled.forEach { t -> GoRow(TABLE_LABELS.getValue(t), value = "${data?.live(t)?.size}") { table = t; sheet.close(); saveTable.launch("daily-tracker-${TABLE_LABELS.getValue(t).lowercase().replace(' ', '-')}-${todayKey()}.csv") } } }
    }
    problem?.let { Text(it, Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.error) }
    found?.let { file ->
        Busy()
        AlertDialog(
            onDismissRequest = ::done,
            title = { Text("Import ${file.total} entries?") },
            text = { Text("They are added to what is already here. If both have the same entry, the newer one is kept.") },
            confirmButton = {
                TextButton({
                    val own = app.aside.firstOrNull { Uri.fromFile(it).toString() == chosen }
                    done()
                    app.scope.launch {
                        try {
                            val r = Backup.restore(app.store, file)
                            own?.delete()
                            aside = app.aside
                            app.say("Imported: ${r.added} new, ${r.updated} updated, ${r.kept} already newer here")
                            app.syncSoon()
                        } catch (e: Exception) { problem = "Nothing was imported: ${e.message}" }
                    }
                }) { Text("Import") }
            },
            dismissButton = { TextButton(::done) { Text("Cancel") } },
        )
    }
}

/** At most `max` bytes, so a huge file is refused without being loaded. */
internal fun java.io.InputStream.readNBytesCompat(max: Int): ByteArray {
    val out = java.io.ByteArrayOutputStream()
    val buffer = ByteArray(64 * 1024)
    while (out.size() < max) {
        val n = read(buffer, 0, minOf(buffer.size, max - out.size()))
        if (n < 0) break
        out.write(buffer, 0, n)
    }
    return out.toByteArray()
}
