package com.dailytracker.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.BuildConfig
import com.dailytracker.app.DailyApp
import com.dailytracker.app.logic.Release
import com.dailytracker.app.phone.UpdateStep
import java.io.IOException
import java.util.Locale
import kotlinx.coroutines.launch

private fun DailyApp.install() { if (updates.install()) errand = true }

/** Fetches the new version and hands it to Android's installer. The work goes on if the screen is left; the installer opens only over the app itself. */
private fun DailyApp.update() {
    if (updating?.isActive == true) return
    if (updates.step.value == UpdateStep.Ready) return install()
    updating = scope.launch { if (updates.fetch() && onScreen) install() }
}

private fun DailyApp.cancelUpdate() {
    updates.asking.value = false
    updating?.takeIf { it.isActive }?.let { it.cancel(); scope.launch { updates.hangUp() } }
}

@Composable
private fun Progress(step: UpdateStep, release: Release) {
    when (step) {
        is UpdateStep.Getting -> {
            Muted("Downloading, ${(step.part * 100).toInt()}%")
            LinearProgressIndicator({ step.part }, Modifier.fillMaxWidth(), trackColor = MaterialTheme.colorScheme.surfaceVariant)
        }
        is UpdateStep.Failed -> Text(step.why, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        UpdateStep.Ready -> Muted("Downloaded. Android will ask you before it installs.")
        UpdateStep.Offered -> Muted(String.format(Locale.UK, "A %.1f MB download. Your entries are kept.", release.size / 1_000_000.0))
    }
}

private fun word(step: UpdateStep) = if (step is UpdateStep.Failed) "Try again" else "Install"

/** Asks at each opening of the app, for as long as there is a newer version. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UpdatePopup(app: DailyApp) {
    val asking by app.updates.asking.collectAsStateWithLifecycle()
    val release = app.updates.newest.collectAsStateWithLifecycle().value ?: return
    val step by app.updates.step.collectAsStateWithLifecycle()
    // It does not come between the person and what they are writing.
    if (!asking || openForms > 0 || WindowInsets.isImeVisible) return
    val cancel = app::cancelUpdate
    AlertDialog(
        onDismissRequest = cancel,
        title = { Text("Update available") },
        text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Text("Version ${release.version} of Daily is ready."); Progress(step, release) } },
        confirmButton = { if (step !is UpdateStep.Getting) Button({ app.update() }) { Text(word(step)) } },
        dismissButton = { TextButton(cancel) { Text("Cancel") } },
        // A tap beside it, meant for the app that was just opening, must not answer.
        properties = DialogProperties(dismissOnClickOutside = false),
    )
}

/** The same offer on Me, for whoever cancelled it. */
@Composable
fun UpdateCard(app: DailyApp, release: Release) {
    val step by app.updates.step.collectAsStateWithLifecycle()
    Panel("Version ${release.version} is ready") {
        Progress(step, release)
        if (step !is UpdateStep.Getting) Button({ app.update() }, Modifier.padding(top = 6.dp)) { Text(word(step)) }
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
