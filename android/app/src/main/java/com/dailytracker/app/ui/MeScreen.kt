package com.dailytracker.app.ui

import android.content.Intent
import android.net.Uri
import android.text.format.DateUtils
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.DailyApp
import com.dailytracker.app.SyncState
import com.dailytracker.app.core.Backup
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.bool
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.reminderRows
import java.io.IOException
import kotlinx.coroutines.launch

@Composable
fun MeScreen(app: DailyApp, data: Snapshot, open: (String) -> Unit) = Column(
    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp),
) {
    val s = data.settings
    Text("Me", Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
    Panel(null) {
        // What is being typed, until the field is left; otherwise the saved name (an import can change it).
        var draft by remember { mutableStateOf<String?>(null) }
        OutlinedTextField(
            draft ?: s.name,
            { v -> val text = v.take(80); draft = text; app.edit { setSettings(settings.with("name" to text.trim())) } },
            Modifier.fillMaxWidth().onFocusChanged { if (!it.isFocused) draft = null }, label = { Text("First name") }, singleLine = true,
        )
    }
    Panel("Your logs") {
        Line("Tasks", Icons.Outlined.TaskAlt) { open("Tasks") }
        Line("Money", Icons.Outlined.AccountBalanceWallet) { open("Money") }
        Line("Journal", Icons.AutoMirrored.Outlined.MenuBook) { open("Journal") }
        Line("Weight", Icons.Outlined.MonitorWeight) { open("Weight") }
        Line("Medicines", Icons.Outlined.Medication) { open("Medicines") }
        if (s.cycleOn) Line("Cycle", Icons.Outlined.CalendarMonth) { open("Cycle") }
    }
    Panel("Settings") {
        Line("Appearance", Icons.Outlined.Palette) { open("Appearance") }
        Line("Goals and units", Icons.Outlined.TrackChanges) { open("Goals") }
        val on = reminderRows(s).count { it.bool("enabled") == true }
        Line("Reminders", Icons.Outlined.Notifications, if (on > 0) "$on on" else null) { open("Reminders") }
        Line("Steps and Health Connect", Icons.Outlined.MonitorHeart) { open("Steps") }
        Line("App lock", Icons.Outlined.Lock, if (s.appLock != null) "On" else "Off") { open("Lock") }
        Line("Sync and account", Icons.Outlined.Sync, app.server.email()) { open("Sync") }
        Line("Backup and data", Icons.Outlined.Storage) { open("Backup") }
    }
    Muted("Daily ${com.dailytracker.app.BuildConfig.VERSION_NAME}")
}

@Composable
private fun Line(label: String, icon: ImageVector, value: String? = null, onClick: () -> Unit) = PressRow(onClick) {
    Icon(icon, null, tint = MaterialTheme.colorScheme.primary)
    Text(label, Modifier.weight(1f).padding(horizontal = 14.dp))
    value?.let { Muted(it) }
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
    val scope = rememberCoroutineScope()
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
        Muted("Sign in the same way as on the web to share your data.", Modifier.padding(bottom = 8.dp))
        Button({
            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(app.server.googleUrl()))) }.onFailure { problem = "No browser was found to sign in with." }
        }, Modifier.fillMaxWidth()) { Text("Continue with Google") }
        Muted("Or use a code by email", Modifier.padding(vertical = 8.dp))
        OutlinedTextField(
            email, { email = it.trim() }, Modifier.fillMaxWidth(), enabled = !sent, label = { Text("Email") }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
        )
        if (sent) OutlinedTextField(
            code, { code = it.filter(Char::isDigit).take(10) }, Modifier.fillMaxWidth().padding(top = 8.dp), label = { Text("Code from the email") },
            singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        )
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
            Button({ app.syncSoon(0) }, enabled = state != SyncState.Running) { Text("Sync now") }
            OutlinedButton({ attempt { app.server.signOut(); app.account.value = null } }, enabled = !busy) { Text("Sign out") }
        }
    }
    problem?.let { Text(it, Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.error) }
}

@Composable
fun BackupPanel(app: DailyApp) = Panel("Backup and data") {
    var found by remember { mutableStateOf<Backup.Parsed?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    val open = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri != null) app.scope.launch {
            problem = null
            try {
                val bytes = app.contentResolver.openInputStream(uri)?.use { it.readNBytesCompat(Backup.MAX_BYTES + 1) }
                    ?: throw Backup.Problem("That file could not be opened.")
                if (bytes.size > Backup.MAX_BYTES) throw Backup.Problem("That file is bigger than 20 MB, so it was not read.")
                found = Backup.parse(bytes.decodeToString())
            } catch (e: Backup.Problem) { problem = e.message } catch (e: Exception) { problem = "That file could not be read." }
        }
    }
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri: Uri? ->
        if (uri != null) app.scope.launch {
            try {
                val text = Backup.export(app.ready())
                checkNotNull(app.contentResolver.openOutputStream(uri, "wt")).use { it.write(text.toByteArray()) }
                app.say("Backup saved")
            } catch (e: Exception) { problem = "The backup could not be saved." }
        }
    }
    if (app.moveSkipped) {
        Text("Your data from the previous version has not been brought over yet.")
        Button({ app.bringOverNow() }, Modifier.padding(vertical = 8.dp)) { Text("Bring it over now") }
    }
    Muted("A backup is one file with everything you have logged. It also opens in the web app.")
    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button({ open.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }) { Text("Import backup") }
        OutlinedButton({ save.launch("daily-tracker-${todayKey()}.json") }) { Text("Save backup") }
    }
    problem?.let { Text(it, Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.error) }
    found?.let { file ->
        AlertDialog(
            onDismissRequest = { found = null },
            title = { Text("Import ${file.total} entries?") },
            text = { Text("They are added to what is already here. If both have the same entry, the newer one is kept.") },
            confirmButton = {
                TextButton({
                    found = null
                    app.scope.launch {
                        try {
                            val r = Backup.restore(app.store, file)
                            app.say("Imported: ${r.added} new, ${r.updated} updated, ${r.kept} already newer here")
                            app.syncSoon()
                        } catch (e: Exception) { problem = "Nothing was imported: ${e.message}" }
                    }
                }) { Text("Import") }
            },
            dismissButton = { TextButton({ found = null }) { Text("Cancel") } },
        )
    }
}

/** At most `max` bytes, so a huge file is refused without being loaded. */
private fun java.io.InputStream.readNBytesCompat(max: Int): ByteArray {
    val out = java.io.ByteArrayOutputStream()
    val buffer = ByteArray(64 * 1024)
    while (out.size() < max) {
        val n = read(buffer, 0, minOf(buffer.size, max - out.size()))
        if (n < 0) break
        out.write(buffer, 0, n)
    }
    return out.toByteArray()
}
