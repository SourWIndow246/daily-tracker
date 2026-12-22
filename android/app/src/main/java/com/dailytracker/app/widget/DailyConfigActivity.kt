package com.dailytracker.app.widget

import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.Settings
import com.dailytracker.app.logic.WIDGET_SECTIONS
import com.dailytracker.app.logic.movedCard
import com.dailytracker.app.phone.sectionsOf
import com.dailytracker.app.phone.setSections
import com.dailytracker.app.ui.*

/**
 * What a "Your day" widget shows, and in which order. The home screen opens this when the widget is
 * placed and, from Android 12, when it is changed. Leaving without Save changes nothing.
 * Its name must never change: widgets already placed are tied to it.
 */
class DailyConfigActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val answer = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
        setResult(RESULT_CANCELED, answer)
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()
        val app = application as DailyApp
        setContent {
            val settings by produceState(app.store.snapshot.value?.settings) { value = app.ready().settings }
            DailyTheme(settings ?: Settings.from(null)) {
                CompositionLocalProvider(LocalIndication provides Press) {
                    val saved = remember { sectionsOf(id) }
                    var order by remember { mutableStateOf(saved + WIDGET_SECTIONS.map { it.first }.filter { it !in saved }) }
                    var on by remember { mutableStateOf(saved.toSet()) }
                    Column(
                        Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding().verticalScroll(rememberScrollState()).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        ScreenTitle("Choose what to show", "On this home screen widget, from the top down. A taller widget fits more.")
                        Sheaf(order) { key ->
                            val label = WIDGET_SECTIONS.first { it.first == key }.second
                            Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Row(
                                    Modifier.weight(1f).toggleable(key in on, role = Role.Switch) { on = if (it) on + key else on - key }.heightIn(min = 54.dp),
                                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
                                ) { Switch(key in on, null); Text(label, fontWeight = FontWeight.Medium) }
                                IconButton({ order = movedCard(order, order, key, -1) }, enabled = key != order.first()) { Icon(Lines.Up, "Move $label up", Modifier.size(20.dp)) }
                                IconButton({ order = movedCard(order, order, key, 1) }, enabled = key != order.last()) { Icon(Lines.Down, "Move $label down", Modifier.size(20.dp)) }
                            }
                        }
                        if (on.isEmpty()) Muted("Pick at least one.")
                        Button({
                            setSections(id, order.filter { it in on })
                            app.lookAgain()
                            setResult(RESULT_OK, answer)
                            finish()
                        }, Modifier.fillMaxWidth(), enabled = on.isNotEmpty()) { Text("Save") }
                    }
                }
            }
        }
    }
}
