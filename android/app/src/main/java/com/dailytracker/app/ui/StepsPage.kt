package com.dailytracker.app.ui

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.grouped
import com.dailytracker.app.phone.*
import kotlinx.coroutines.launch

@Composable
fun StepsPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("Steps and Health Connect", onBack) {
    val context = LocalContext.current
    Panel("Today") {
        val steps = data.on("stepLogs", todayKey()).firstOrNull()?.int("steps")
        Figure("Steps", steps?.let { grouped(it.toLong()) } ?: "Nothing recorded yet")
        Muted("Your goal is ${grouped(data.settings.stepsGoal.toLong())}.")
    }
    Panel("This phone") {
        if (!context.hasStepCounter()) Muted("This phone has no step counter.")
        else {
            var on by remember { mutableStateOf(context.countingSteps) }
            val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { got ->
                if (got[Manifest.permission.ACTIVITY_RECOGNITION] != false) { context.countingSteps = true; on = true } else app.say("Allow physical activity in your phone's settings to count steps.")
            }
            SwitchRow("Count steps with this phone", on, "A small notification stays while it counts.") { want ->
                if (!want) { context.countingSteps = false; on = false }
                else ask.launch(buildList { if (Build.VERSION.SDK_INT >= 29) add(Manifest.permission.ACTIVITY_RECOGNITION); if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS) }.toTypedArray())
            }
        }
    }
    Panel("Health Connect") {
        val status = if (Build.VERSION.SDK_INT >= 28) HealthConnectClient.getSdkStatus(context) else HealthConnectClient.SDK_UNAVAILABLE
        if (status == HealthConnectClient.SDK_UNAVAILABLE) Muted("This phone does not support Health Connect.")
        else if (status != HealthConnectClient.SDK_AVAILABLE) {
            Muted("Install or update Health Connect first.")
            Button({ runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata"))) } }, Modifier.padding(top = 8.dp)) { Text("Open Google Play") }
        } else {
            var allowed by remember { mutableStateOf<List<String>?>(null) }
            var look by remember { mutableIntStateOf(0) }
            LaunchedEffect(look) { allowed = runCatching { context.healthClient()?.allowed() }.getOrNull().orEmpty() }
            val s = data.settings
            val scope = rememberCoroutineScope()
            /** Turns on the types that were just allowed; what was switched off here stays off. */
            fun connect(before: List<String>) = scope.launch {
                val now = runCatching { context.healthClient()?.allowed() }.getOrNull().orEmpty()
                look++
                if (now.isEmpty()) return@launch
                app.edit { setSettings(settings.withHealth("enabled" to true, *(now - before.toSet()).map { it.lowercase() to true }.toTypedArray())) }.join()
                app.readHealth(force = true)
            }
            val ask = rememberLauncherForActivityResult(PermissionController.createRequestPermissionResultContract()) { connect(if (s.healthOn) allowed.orEmpty() else emptyList()) }
            Muted("Brings in steps, sleep and weight from your watch and other apps. It only reads, and what you typed yourself is never changed.")
            allowed?.let { ok ->
                val all = ok.size == HEALTH_TYPES.size
                if (ok.isEmpty() || !s.healthOn) {
                    Muted("Not connected", Modifier.padding(top = 8.dp))
                    Button({ if (all) connect(emptyList()) else { app.errand = true; ask.launch(HEALTH_PERMISSIONS) } }, Modifier.padding(top = 8.dp)) { Text("Connect") }
                } else {
                    ok.forEach { type -> SwitchRow("Read ${type.lowercase()}", s.readsHealth(type)) { on -> app.edit { setSettings(settings.withHealth(type.lowercase() to on)) }.invokeOnCompletion { if (on) app.readHealth(force = true) } } }
                    if (!all) Button({ app.errand = true; ask.launch(HEALTH_PERMISSIONS) }, Modifier.padding(top = 8.dp)) { Text("Allow more") }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton({ app.readHealth(force = true); app.say("Reading from Health Connect") }) { Text("Read now") }
                        TextButton({ app.edit { setSettings(settings.withHealth("enabled" to false)) }; app.say("Disconnected. What was already brought in stays.") }) { Text("Disconnect") }
                    }
                }
            }
        }
    }
}
