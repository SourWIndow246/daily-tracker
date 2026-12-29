@file:OptIn(ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlin.math.abs
import kotlinx.coroutines.delay

private enum class Quick(val label: String, val icon: ImageVector) {
    Line("Type it", Lines.Pencil),
    Water("Water +1", Lines.Drops), Expense("Spent money", Lines.Wallet), Income("Got money", Lines.Banknote),
    Task("New task", Lines.Tasks), Dose("Log a dose", Lines.Pill), Weight("Log weight", Lines.Scale),
    Workout("Log workout", Lines.Dumbbell), Sleep("Log sleep", Lines.Moon), Nap("Log nap", Lines.Bed), Period("Log period", Lines.Calendar),
    Journal("Journal", Lines.Journal), Focus("Start focus", Lines.Timer),
}

/** What the + grows into: one tap for water, a dose or a focus timer; the rest open a short form. */
@Composable
fun QuickGrid(app: DailyApp, data: Snapshot, onForm: (String) -> Unit, onFocus: () -> Unit, onJournal: () -> Unit, onDone: () -> Unit) {
    val today = todayKey()
    val dose = nextDose(dosesFor(data, today, today, 0), minutesNow())
    val shown = Quick.entries.filter { (it != Quick.Period || data.settings.cycleOn) && (it != Quick.Dose || dose != null) }
    val across = if (LocalDensity.current.fontScale > 1.2f) 3 else 4
    val rows = (shown.size + across - 1) / across
    // A second tap while it closes must not add twice.
    var used by remember { mutableStateOf(false) }
    FlowRow(
        Modifier.fillMaxWidth().heightIn(max = (LocalConfiguration.current.screenHeightDp - 170).coerceAtLeast(150).dp).verticalScroll(rememberScrollState()).semantics { paneTitle = "Quick add" }.padding(start = 10.dp, end = 10.dp, top = 14.dp, bottom = 4.dp),
        maxItemsInEachRow = across,
    ) {
        shown.forEachIndexed { i, q ->
            // They spring out of the + button: the nearest first.
            val order = (rows - 1 - i / across) * 2f + abs(i % across - (across - 1) / 2f)
            Tile(q, order, Modifier.weight(1f)) {
                if (used) return@Tile
                used = true
                onDone()
                when (q) {
                    Quick.Water -> { app.edit { addWater(today, 1) }; app.say("Water: ${(data.on("waterLogs", today).firstOrNull()?.int("glasses") ?: 0) + 1} of ${data.settings.waterGoal}") }
                    Quick.Dose -> if (dose != null) { app.edit { setTaken(dose.med.id, today, dose.slot, true) }; app.say("${dose.med.medTitle}, ${dose.time}: taken") { setTaken(dose.med.id, today, dose.slot, false) } }
                    Quick.Focus -> { if (app.focus.value == null) app.beginFocus(data.settings.focusMinutes); onFocus() }
                    Quick.Journal -> onJournal()
                    else -> onForm(q.name)
                }
            }
        }
        repeat((across - shown.size % across) % across) { Spacer(Modifier.weight(1f)) }
    }
}

@Composable
private fun Tile(q: Quick, order: Float, modifier: Modifier, onClick: () -> Unit) {
    val c = MaterialTheme.colorScheme
    val out = remember { Animatable(0f) }
    LaunchedEffect(Unit) { delay((order * 24).toLong()); out.animateTo(1f, spring(dampingRatio = 0.62f, stiffness = 380f)) }
    Column(
        modifier.graphicsLayer { val left = 1f - out.value; alpha = (out.value * 1.5f).coerceIn(0f, 1f); translationY = left * 44.dp.toPx(); scaleX = 1f - 0.35f * left; scaleY = scaleX }
            .clip(MaterialTheme.shapes.medium).clickable(role = Role.Button, onClick = onClick).heightIn(min = 84.dp).padding(horizontal = 2.dp, vertical = 7.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(Modifier.size(46.dp).background(c.secondaryContainer, CircleShape), contentAlignment = Alignment.Center) { Icon(q.icon, null, Modifier.size(22.dp), tint = c.primary) }
        Text(q.label, color = c.onSurface, textAlign = TextAlign.Center, style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium))
    }
}

/** The short form for one of them. */
@Composable
fun QuickForm(app: DailyApp, data: Snapshot, name: String, onClosed: () -> Unit) {
    val today = todayKey()
    val q = Quick.entries.firstOrNull { it.name == name } ?: return
    FormSheet(q.label, onClosed) { sheet ->
        when (q) {
            Quick.Line -> LineForm(app, data, today, sheet)
            Quick.Expense -> EntryForm(app, data, "expenses", null, today, sheet)
            Quick.Income -> EntryForm(app, data, "incomes", null, today, sheet)
            Quick.Task -> TaskForm(app, null, today, sheet)
            Quick.Weight -> WeightForm(app, data, null, today, sheet)
            Quick.Workout -> WorkoutForm(app, null, today, sheet)
            Quick.Period -> PeriodForm(app, data.on("periodLogs", today).firstOrNull(), today, sheet)
            Quick.Sleep -> SleepForm(app, remember(data) { Day(data, today) })
            Quick.Nap -> NapPicker(!sheet.closing) { m -> app.add("naps", "${fmtMinutes(m)} nap added") { create("naps", "date" to today, "minutes" to m) }; sheet.close() }
            else -> Unit
        }
    }
}

/** Type a task or an amount in one line. What it was read as is on the buttons, before anything is saved. */
@Composable
private fun LineForm(app: DailyApp, data: Snapshot, today: DateKey, sheet: SheetActions) {
    var text by rememberSaveable { mutableStateOf("") }
    val known = remember(data) { lineWords(data) }
    val read = remember(text, known) { readLine(text, today, known) }
    val m = read?.money
    fun day(d: DateKey) = if (d == today) "today" else d.long()
    fun addMoney() {
        if (m == null || sheet.closing) return
        val said = "${money(m.amount)} ${if (m.income) "from" else "on"} ${m.name} added"
        val fields = arrayOf("date" to m.date, "amount" to m.amount, "note" to noteOf(m.note))
        if (m.income) app.add("incomes", said) { create("incomes", *fields, "source" to m.name) } else app.add("expenses", said) { create("expenses", *fields, "category" to m.name) }
        sheet.close()
    }
    fun addTask() {
        if (read == null || sheet.closing) return
        app.add("tasks", "Task added") { create("tasks", "title" to read.title, "dueDate" to read.due, "priority" to 2, "doneAt" to null) }
        sheet.close()
    }
    Input("A task or an amount", text, 140, hint = "Like “chai 20” or “call mum tomorrow”.", focus = true, onDone = { if (m?.sure == true) addMoney() else addTask() }) { text = it }
    if (read == null) return
    val asTask = "Task: ${read.title} (${day(read.due)})"
    val asMoney = m?.let { "${if (it.income) "Got" else "Spent"} ${money(it.amount)}: ${listOf(it.name, it.note).filter(String::isNotEmpty).joinToString()} (${day(it.date)})" }
    // The likelier one is first, and is what the keyboard's tick saves.
    val both = listOfNotNull(asMoney?.let { it to ::addMoney }, asTask to ::addTask).let { if (m?.sure == false) it.reversed() else it }
    both.forEachIndexed { i, (label, save) ->
        if (i == 0) Button(save, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(label, textAlign = TextAlign.Center) }
        else OutlinedButton(save, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(label, textAlign = TextAlign.Center) }
    }
}
