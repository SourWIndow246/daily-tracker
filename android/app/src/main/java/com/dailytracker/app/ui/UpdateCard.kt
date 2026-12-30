package com.dailytracker.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.BuildConfig
import com.dailytracker.app.DailyApp
import com.dailytracker.app.logic.Release
import com.dailytracker.app.phone.UpdateStep
import java.io.IOException
import java.util.Locale
import kotlinx.coroutines.launch

/** A newer version, offered: fetched with one tap, then handed to Android's installer. */
@Composable
fun UpdateCard(app: DailyApp, release: Release, onLater: (() -> Unit)? = null) {
    val step by app.updates.step.collectAsStateWithLifecycle()
    // Work goes on if this screen is left; the installer opens only over the app itself.
    fun fetch() { app.scope.launch { if (app.updates.fetch() && app.onScreen) app.updates.install() } }
    Panel("Version ${release.version} is ready") {
        when (val s = step) {
            is UpdateStep.Getting -> {
                Muted("Downloading, ${(s.part * 100).toInt()}%")
                LinearProgressIndicator({ s.part }, Modifier.fillMaxWidth(), trackColor = MaterialTheme.colorScheme.surfaceVariant)
            }
            is UpdateStep.Failed -> Text(s.why, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
            UpdateStep.Ready -> Muted("Downloaded. Android will ask you before it installs.")
            UpdateStep.Offered -> Muted(String.format(Locale.UK, "A %.1f MB download. Your entries stay as they are.", release.size / 1_000_000.0))
        }
        if (step !is UpdateStep.Getting) Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Button({ if (step == UpdateStep.Ready) app.updates.install() else fetch() }) { Text(when (step) { UpdateStep.Ready -> "Install"; is UpdateStep.Failed -> "Try again"; else -> "Update" }) }
            onLater?.let { TextButton(it) { Text("Later") } }
        }
    }
}

/** The version at the foot of Me; a tap looks for a newer one. */
@Composable
fun VersionLine(app: DailyApp, modifier: Modifier = Modifier) {
    val newest by app.updates.newest.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var said by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    TextButton({
        busy = true
        scope.launch {
            said = try { app.updates.look(now = true); "This is the newest version" } catch (_: IOException) { "Could not check just now" } finally { busy = false }
        }
    }, modifier, enabled = !busy) {
        Muted("Daily ${BuildConfig.VERSION_NAME} · " + if (busy) "Checking" else if (newest != null) "${newest?.version} is ready" else said ?: "Check for updates")
    }
}
