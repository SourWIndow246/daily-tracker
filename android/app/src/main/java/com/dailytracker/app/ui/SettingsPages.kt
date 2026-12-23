package com.dailytracker.app.ui

import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.KeyboardActions
import android.Manifest
import android.content.Intent
import android.net.Uri
import android.content.Context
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import com.dailytracker.app.phone.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject

/** A setting with a switch anywhere along its line. */
@Composable
fun SwitchRow(label: String, on: Boolean, hint: String? = null, onChange: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().toggleable(on, role = Role.Switch, onValueChange = onChange).heightIn(min = 52.dp).padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically,
) {
    Column(Modifier.weight(1f).padding(end = 12.dp)) { Text(label, fontWeight = FontWeight.Medium); hint?.let { Muted(it) } }
    Switch(on, null)
}

@Composable
internal fun Stepper(label: String, value: Int, range: IntRange, step: Int = 1, show: (Int) -> String = { "$it" }, onChange: (Int) -> Unit) =
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Column(Modifier.weight(1f)) { Text(label, fontWeight = FontWeight.Medium); Muted(show(value)) }
        RoundButton(Lines.Minus, "$label, less", value > range.first) { onChange((value - step).coerceIn(range)) }
        RoundButton(Lines.Plus, "$label, more", value < range.last) { onChange((value + step).coerceIn(range)) }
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
}

/** What Today shows, and in which order. */
@Composable
fun CardsPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("Edit Today", onBack) {
    val s = data.settings
    val ids = orderedCards(s.cardOrder).filter { it != "cycle-today" || s.cycleOn }
    fun save(order: List<String>, hidden: Set<String>) = app.edit { setSettings(settings.with("todayCards" to rowOf("order" to order, "hidden" to hidden.toList()))) }
    Muted("Choose what shows on Today and in which order.")
    Sheaf(ids) { id ->
        val label = TODAY_CARDS.first { it.first == id }.second
        val on = id !in s.hiddenCards
        Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).toggleable(on, role = Role.Switch) { save(s.cardOrder, if (it) s.hiddenCards - id else s.hiddenCards + id) }.heightIn(min = 54.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Switch(on, null)
                Text(label, color = if (on) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Medium)
            }
            IconButton({ save(movedCard(orderedCards(s.cardOrder), ids, id, -1), s.hiddenCards) }, enabled = id != ids.first()) { Icon(Lines.Up, "Move $label up", Modifier.size(20.dp)) }
            IconButton({ save(movedCard(orderedCards(s.cardOrder), ids, id, 1), s.hiddenCards) }, enabled = id != ids.last()) { Icon(Lines.Down, "Move $label down", Modifier.size(20.dp)) }
        }
    }
}

/** Where the weather on Today is for. Off until a place is chosen. */
@Composable
fun WeatherPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("Weather", onBack) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val focus = androidx.compose.ui.platform.LocalFocusManager.current
    val here = data.settings.weatherLocation
    var name by rememberSaveable { mutableStateOf("") }
    var found by remember { mutableStateOf<List<Place>?>(null) }
    var busy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    fun use(p: Place) {
        found = null; name = ""; problem = null
        app.edit { setSettings(settings.with("weatherLocation" to rowOf("lat" to roundCoord(p.lat), "lon" to roundCoord(p.lon), "name" to p.name))) }
    }
    fun locate() {
        busy = true; problem = null
        scope.launch {
            val at = context.roughLocation()
            busy = false
            if (at == null) problem = "Your location could not be found. Check that location is on, or search for your city." else use(Place("Current location", at.first, at.second))
        }
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) locate() else problem = "Location is not allowed for Daily. Search for your city instead." }
    fun search() {
        if (name.isBlank() || busy) return
        focus.clearFocus()
        busy = true; problem = null; found = null
        scope.launch {
            try { found = app.weather.search(name) } catch (_: java.io.IOException) { problem = "Could not search just now. Check your connection and try again." } finally { busy = false }
        }
    }
    Muted("Show today's weather on the Today screen and let the sky follow it.")
    Panel(null) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text(if (here == null) "Weather is off." else "Showing weather for ${here.str("name")}.", fontWeight = FontWeight.Medium)
            Button({ if (context.mayLocate()) locate() else ask.launch(Manifest.permission.ACCESS_COARSE_LOCATION) }, enabled = !busy) { Label(Lines.Pin, "Use my location") }
            Field(
                "Or search for a city", name, { name = it.take(80) }, keys = KeyboardOptions(KeyboardCapitalization.Words, imeAction = ImeAction.Search), actions = KeyboardActions(onSearch = { search() }),
                side = { IconButton(::search, enabled = name.isNotBlank() && !busy) { Icon(Lines.Search, "Search", Modifier.size(20.dp)) } },
            )
            if (busy) Muted("One moment…")
            problem?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
            found?.let { list -> if (list.isEmpty()) Muted("No place found for “${name.trim()}”.") else Column { list.forEachIndexed { i, p -> if (i > 0) Hairline(); PressRow({ use(p) }) { Text(p.name, Modifier.weight(1f)); Arrow() } } } }
            if (here != null) TextButton({ app.edit { setSettings(settings.with("weatherLocation" to null)) } }) { Text("Turn off weather", color = MaterialTheme.colorScheme.error) }
        }
    }
    Muted("Only your location, rounded to about 1 km, is sent to Open-Meteo to get the forecast. A city search sends just the name you type.")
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

/** What the phone allows, read again each time the app comes back to the front: it is changed elsewhere. */
@Composable
fun <T> phoneAllows(read: Context.() -> T): T {
    val context = LocalContext.current
    var now by remember { mutableStateOf(context.read()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { now = context.read() }
    return now
}

/** Asks for notifications, only when they are needed and not allowed yet. */
@Composable
fun askToNotify(app: DailyApp): () -> Unit {
    val context = LocalContext.current
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) app.lookAgain() else app.say("Notifications are off for Daily. Turn them on in your phone's settings.")
    }
    return { if (!context.mayNotify() && Build.VERSION.SDK_INT >= 33) ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
}

/** Says so when reminders cannot ring. */
@Composable
fun NotifyLine(app: DailyApp) {
    val need = askToNotify(app)
    if (!phoneAllows { mayNotify() }) Panel(null) { Muted("Daily needs your OK to show notifications. Until then no reminder rings."); Button(need, Modifier.padding(top = 8.dp)) { Text("Allow notifications") } }
}

@Composable
fun RemindersPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) = SettingsPage("Reminders", onBack) {
    val context = LocalContext.current
    val s = data.settings
    val need = askToNotify(app)
    NotifyLine(app)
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
    if (Build.VERSION.SDK_INT >= 31 && !phoneAllows { mayBeExact() }) Panel("On the minute") {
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
