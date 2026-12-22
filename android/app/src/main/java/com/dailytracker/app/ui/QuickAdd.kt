@file:OptIn(ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*

private enum class Quick(val label: String, val icon: ImageVector) {
    Water("Water +1", Lines.Drops), Expense("Spent money", Lines.Wallet), Income("Got money", Lines.Banknote),
    Task("New task", Lines.Tasks), Dose("Log a dose", Lines.Pill), Weight("Log weight", Lines.Scale),
    Workout("Log workout", Lines.Dumbbell), Nap("Log nap", Lines.Bed), Period("Log period", Lines.Calendar),
    Journal("Journal", Lines.Journal), Focus("Start focus", Lines.Timer),
}

/** The + button: one tap for water, a dose or a focus timer, a short form for the rest. */
@Composable
fun QuickAdd(app: DailyApp, data: Snapshot, startWith: String?, onClosed: () -> Unit, onFocus: () -> Unit, onJournal: () -> Unit) {
    val today = todayKey()
    var form by rememberSaveable { mutableStateOf(Quick.entries.firstOrNull { it.name == startWith }) }
    val dose = dosesFor(data, today, today, 0).firstOrNull { !it.taken }
    FormSheet(form?.label ?: "Quick add", onClosed) { sheet ->
        AnimatedContent(form, label = "quick") { f ->
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                when (f) {
                    Quick.Expense -> EntryForm(app, data, "expenses", null, today, sheet)
                    Quick.Income -> EntryForm(app, data, "incomes", null, today, sheet)
                    Quick.Task -> TaskForm(app, null, today, sheet)
                    Quick.Weight -> WeightForm(app, data, null, today, sheet)
                    Quick.Workout -> WorkoutForm(app, null, today, sheet)
                    Quick.Period -> PeriodForm(app, data.on("periodLogs", today).firstOrNull(), today, sheet)
                    Quick.Nap -> FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        NAP_PRESETS.forEach { m ->
                            AssistChip({ app.edit { create("naps", "date" to today, "minutes" to m) }; app.say("${fmtMinutes(m)} nap added"); sheet.close() }, { Text(fmtMinutes(m)) }, enabled = !sheet.closing)
                        }
                    }
                    else -> FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp), maxItemsInEachRow = 3) {
                        val shown = Quick.entries.filter { (it != Quick.Period || data.settings.cycleOn) && (it != Quick.Dose || dose != null) }
                        shown.forEach { q ->
                            Surface(
                                {
                                    when (q) {
                                        Quick.Water -> { app.edit { addWater(today, 1) }; app.say("Water: ${(data.on("waterLogs", today).firstOrNull()?.int("glasses") ?: 0) + 1} of ${data.settings.waterGoal}"); sheet.close() }
                                        Quick.Dose -> if (dose != null) { app.edit { setTaken(dose.med.id, today, dose.slot, true) }; app.say("${dose.med.medTitle} taken") { setTaken(dose.med.id, today, dose.slot, false) }; sheet.close() }
                                        Quick.Focus -> { if (app.focus.value == null) app.beginFocus(data.settings.focusMinutes); onFocus(); sheet.close() }
                                        Quick.Journal -> { onJournal(); sheet.close() }
                                        else -> form = q
                                    }
                                },
                                Modifier.weight(1f), enabled = !sheet.closing, shape = MaterialTheme.shapes.large, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            ) {
                                Column(Modifier.heightIn(min = 84.dp).padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically)) {
                                    Icon(q.icon, null, Modifier.size(22.dp), tint = MaterialTheme.colorScheme.primary)
                                    Text(q.label, style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        }
                        repeat((3 - shown.size % 3) % 3) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }
    }
}
