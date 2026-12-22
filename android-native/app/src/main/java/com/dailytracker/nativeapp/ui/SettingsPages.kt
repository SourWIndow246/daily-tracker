package com.dailytracker.nativeapp.ui

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM
import androidx.activity.ComponentActivity
import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import com.dailytracker.nativeapp.phone.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject

/** A setting with a switch anywhere along its line. */
@Composable
fun SwitchRow(label: String, on: Boolean, hint: String? = null, onChange: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().toggleable(on, role = Role.Switch, onValueChange = onChange).heightIn(min = 52.dp).padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically,
) {
    Column(Modifier.weight(1f).padding(end = 12.dp)) { Text(label); hint?.let { Muted(it) } }
    Switch(on, null)
}

@Composable
private fun Stepper(label: String, value: Int, range: IntRange, step: Int = 1, show: (Int) -> String = { "$it" }, onChange: (Int) -> Unit) =
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Text(label); Muted(show(value)) }
        FilledTonalIconButton({ onChange((value - step).coerceIn(range)) }, enabled = value > range.first) { Icon(Icons.Outlined.Remove, "$label, less") }
        FilledTonalIconButton({ onChange((value + step).coerceIn(range)) }, enabled = value < range.last) { Icon(Icons.Outlined.Add, "$label, more") }
    }

@Composable
fun SettingsPage(title: String, onBack: () -> Unit, content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle(title, onBack = onBack)
        content()
    }

private fun DailyApp.set(vararg fields: Pair<String, Any?>) = edit { setSettings(settings.with(*fields)) }

@Composable
fun AppearancePage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("Appearance", onBack) {
    val s = data.settings
    val dark = isDarkNow()
    Panel(null) { Choices("Theme", listOf("system" to "Phone's theme", "light" to "Light", "dark" to "Dark"), s.theme) { app.set("theme" to it) } }
    Panel("Accent colour") {
        @OptIn(ExperimentalLayoutApi::class)
        FlowRow {
            HABIT_COLORS.take(8).forEach { c ->
                Box(
                    Modifier.size(52.dp).selectable(s.accent == c, role = Role.RadioButton) { app.set("accent" to c) }.semantics { contentDescription = c }.padding(6.dp)
                        .border(2.dp, if (s.accent == c) MaterialTheme.colorScheme.onSurface else Color.Transparent, CircleShape).padding(5.dp).clip(CircleShape).background(categoryColor(c, dark)),
                )
            }
        }
    }
    Panel("Cards on Today") {
        TODAY_CARDS.filter { (id, _) -> id != "cycle-today" || s.cycleOn }.forEach { (id, label) ->
            SwitchRow(label, id !in s.hiddenCards) { on ->
                app.edit { setSettings(settings.with("todayCards" to rowOf("order" to settings.cardOrder, "hidden" to (if (on) settings.hiddenCards - id else settings.hiddenCards + id).toList()))) }
            }
        }
    }
}

@Composable
fun GoalsPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("Goals and units", onBack) {
    val s = data.settings
    Panel("Each day") {
        Stepper("Water", s.waterGoal, 1..50, show = { "$it glasses" }) { app.set("waterGoal" to it) }
        Stepper("Sleep", (s.sleepGoalHours * 4).toInt(), 4..96, show = { fmtMinutes(it * 15) }) { app.set("sleepGoalHours" to it / 4.0) }
        Stepper("Steps", s.stepsGoal, 500..200_000, 500, { grouped(it.toLong()) }) { app.set("stepsGoal" to it) }
    }
    Panel("Weight") {
        Choices("Unit", listOf("kg" to "Kilograms", "lb" to "Pounds"), s.weightUnit) { app.set("weightUnit" to it) }
        var text by remember(s.weightUnit) { mutableStateOf(s.goalWeightKg?.let { weightNumber(it, s.weightUnit) }.orEmpty()) }
        val bad = text.isNotBlank() && parseWeight(text, s.weightUnit) == null
        Input("Goal weight (${s.weightUnit})", text, 8, "Enter a weight, or leave it blank.".takeIf { bad }, "Leave blank for none.", KeyboardType.Decimal) {
            text = it
            if (it.isBlank()) app.set("goalWeightKg" to null) else parseWeight(it, s.weightUnit)?.let { kg -> app.set("goalWeightKg" to kg) }
        }
    }
    Panel("Focus timer") {
        fun save(m: Int, b: Int) = app.set("focus" to rowOf("minutes" to m, "breakMinutes" to b))
        Stepper("Focus", s.focusMinutes, 5..180, 5, { "$it minutes" }) { save(it, s.breakMinutes) }
        Stepper("Break", s.breakMinutes, 1..60, show = { "$it minutes" }) { save(s.focusMinutes, it) }
    }
    Panel("Calendar") {
        Choices("Weeks start on", listOf(1 to "Monday", 0 to "Sunday"), s.weekStartsOn) { app.set("weekStartsOn" to it) }
        SwitchRow("Cycle tracker", s.cycleOn, "Adds Cycle to Me, and a card on Today.") { app.set("cycleTracking" to it) }
    }
}

@Composable
fun RemindersPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("Reminders", onBack) {
    val context = LocalContext.current
    val s = data.settings
    var allowed by remember { mutableStateOf(context.mayNotify()) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        allowed = ok
        if (ok) app.lookAgain() else app.say("Notifications are off for Daily. Turn them on in your phone's settings.")
    }
    fun need() { if (!context.mayNotify() && Build.VERSION.SDK_INT >= 33) ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
    if (!allowed) Panel(null) { Muted("Daily needs your OK to show notifications."); Button(::need, Modifier.padding(top = 8.dp)) { Text("Allow notifications") } }
    reminderRows(s).forEach { r ->
        val id = r.int("id") ?: 0
        val on = r.bool("enabled") == true
        fun change(vararg f: Pair<String, Any?>) = app.edit { setSettings(settings.withReminder(id, *f)) }
        Panel(null) {
            SwitchRow(r.str("label").orEmpty(), on, r.str("body")) { change("enabled" to it); if (it) need() }
            if (on) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    TimeField(if (id == WATER_REMINDER) "From" else "Time", r.str("time").orEmpty(), Modifier.weight(1f)) { change("time" to it) }
                    if (id == WATER_REMINDER) TimeField("Until", r.str("until").orEmpty(), Modifier.weight(1f)) { change("until" to it) }
                }
                if (id == WATER_REMINDER) Choices("Every", listOf(60 to "1 h", 90 to "1½ h", 120 to "2 h", 180 to "3 h"), r.int("everyMinutes") ?: 90) { change("everyMinutes" to it) }
            }
        }
    }
    Panel(null) {
        SwitchRow("Medicine doses", s.medicineReminders, "One at each dose's time.") { app.set("medicineReminders" to it); if (it) need() }
        SwitchRow("Stay quiet when it is already logged", s.skipIfLogged) { app.set("skipIfLogged" to it) }
        Muted("A habit's own reminder is set when you edit the habit.")
    }
    if (Build.VERSION.SDK_INT >= 31 && !context.mayBeExact()) Panel("On the minute") {
        Muted("Android may delay reminders by some minutes to save battery. Allow exact alarms to get them on time.")
        Button({ context.startActivity(Intent(ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}"))) }, Modifier.padding(top = 8.dp)) { Text("Allow exact alarms") }
    }
}

@Composable
fun LockPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("App lock", onBack) {
    val lock = data.settings.appLock
    val scope = rememberCoroutineScope()
    var old by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var again by remember { mutableStateOf("") }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val activity = LocalActivityResultRegistryOwner.current as? ComponentActivity
    fun change(vararg f: Pair<String, Any?>) = app.edit { settings.appLock?.let { setSettings(settings.with("appLock" to it.with(*f))) } }
    if (lock == null) Panel("Set a PIN") {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Muted("Asked for when you open the app. It stays on this phone and cannot be recovered, so keep a backup.")
            PinInput("New PIN, 4 to 6 digits", pin, null, !busy, {}) { pin = it; problem = null }
            PinInput("The same PIN again", again, problem, !busy, {}) { again = it; problem = null }
            Button({
                if (!validPin(pin)) problem = "A PIN is 4 to 6 digits." else if (pin != again) problem = "The two PINs differ."
                else { busy = true; scope.launch { val made = withContext(Dispatchers.Default) { newLock(pin) }; app.set("appLock" to made).join(); pin = ""; again = ""; busy = false; app.say("App lock is on") } }
            }, enabled = !busy) { Text("Turn on") }
        }
    } else {
        Panel(null) {
            Choices("Ask again after", listOf(0 to "At once", 1 to "1 minute", 5 to "5 minutes"), lock.int("lockAfterMinutes") ?: 0) { change("lockAfterMinutes" to it) }
            if (activity?.hasBiometric() == true) SwitchRow("Fingerprint or face", lock.bool("biometric") == true) { on -> if (on) activity.askBiometric { change("biometric" to true) } else change("biometric" to false) }
        }
        Panel("Turn off") {
            PinInput("Your PIN", old, problem, !busy, {}) { old = it; problem = null }
            Button({
                val wait = lockWait(lock, System.currentTimeMillis())
                if (wait > 0) problem = "Too many tries. Wait ${clock(wait)}."
                else { busy = true; scope.launch { if (withContext(Dispatchers.Default) { pinMatches(old, lock) }) { app.set("appLock" to null); app.say("App lock is off") } else { app.edit { settings.appLock?.let { setSettings(settings.with("appLock" to wrongPin(it, System.currentTimeMillis()))) } }.join(); problem = "That PIN is not right." }; old = ""; busy = false } }
            }, enabled = !busy && validPin(old)) { Text("Turn off app lock") }
        }
    }
}
