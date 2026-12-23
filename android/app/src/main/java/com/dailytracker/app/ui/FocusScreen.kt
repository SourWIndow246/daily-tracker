package com.dailytracker.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.delay

/** The time now, refreshed often enough for a countdown. */
@Composable
private fun ticking(): Long = produceState(System.currentTimeMillis()) { while (true) { value = System.currentTimeMillis(); delay(250) } }.value

/** Full screen over everything while open. Hiding it leaves the timer running. */
@Composable
fun FocusOverlay(app: DailyApp, data: Snapshot, open: Boolean, timer: FocusTimer?, ended: FocusTimer?, onHide: () -> Unit) {
    AnimatedVisibility(open && (timer != null || ended != null), enter = fadeIn(tween(200)) + scaleIn(tween(240), 0.94f), exit = fadeOut(tween(160)) + scaleOut(tween(200), 0.96f)) {
        // Kept while the screen fades out, so it does not go blank on the way.
        var shown by remember { mutableStateOf(timer to ended) }
        if (timer != null || ended != null) shown = timer to ended
        BackHandler { app.focusEnded.value = null; onHide() }
        Backdrop {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                val (t, done) = shown
                if (t != null) Running(app, t, onHide) else if (done != null) Finished(app, data, done, onHide)
            }
        }
    }
}

@Composable
private fun Running(app: DailyApp, t: FocusTimer, onHide: () -> Unit) {
    val now = ticking()
    val left = t.remaining(now)
    LaunchedEffect(left <= 0) { if (left <= 0) app.endFocusIfDue() }
    Text(if (t.onBreak) "Break" else "Focus", style = MaterialTheme.typography.headlineMedium)
    if (t.title.isNotBlank()) Muted(t.title, Modifier.padding(top = 4.dp))
    Box(Modifier.padding(vertical = 36.dp).size(260.dp), contentAlignment = Alignment.Center) {
        val p by animateFloatAsState(1f - left.toFloat() / t.durationMs, tween(260), label = "focus")
        CircularProgressIndicator({ p }, Modifier.fillMaxSize().clearAndSetSemantics {}, strokeWidth = 10.dp, trackColor = MaterialTheme.colorScheme.surfaceVariant)
        val minutes = ((left + 59_999) / 60_000).toInt()
        // Read out in five-minute steps, not every second.
        Text(
            clock(left), fontSize = 52.sp, style = MaterialTheme.typography.displaySmall,
            modifier = Modifier.clearAndSetSemantics { liveRegion = LiveRegionMode.Polite; contentDescription = if (minutes <= 1) "Less than a minute left" else "About ${(minutes + 4) / 5 * 5} minutes left" },
        )
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (t.runningSince != null) Button({ app.setFocus(t.pause(System.currentTimeMillis())) }) { Text("Pause") }
        else Button({ app.setFocus(t.resume(System.currentTimeMillis())) }) { Text("Resume") }
        OutlinedButton({ app.setFocus(t.addFive()) }) { Text("+5 min") }
        OutlinedButton({ app.stopFocus(); onHide() }) { Text(if (t.onBreak) "End break" else "Stop") }
    }
    TextButton(onHide, Modifier.padding(top = 12.dp)) { Text("Hide, keep it running") }
}

@Composable
private fun Finished(app: DailyApp, data: Snapshot, t: FocusTimer, onHide: () -> Unit) {
    val s = data.settings
    val task = t.taskId?.takeIf { !t.onBreak }?.let { data.all("tasks")[it] }?.takeIf { it.live && it.long("doneAt") == null }
    Text(if (t.onBreak) "Break over" else "Well done", style = MaterialTheme.typography.headlineMedium)
    Text(if (t.onBreak) "Ready for another round?" else "${fmtMinutes(t.minutes(Long.MAX_VALUE / 2))} of focus logged.", Modifier.padding(vertical = 16.dp), textAlign = TextAlign.Center)
    if (!t.onBreak && t.title.isNotBlank()) Muted(t.title, Modifier.padding(bottom = 16.dp))
    fun close() { app.focusEnded.value = null; onHide() }
    if (task != null) Button({ app.edit { update("tasks", task.id, "doneAt" to System.currentTimeMillis()) }; close() }, Modifier.padding(bottom = 12.dp)) { Text("Mark task done") }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (t.onBreak) Button({ app.beginFocus(s.focusMinutes, t.taskId, t.title) }) { Text("Focus again") }
        else {
            val rest = { app.beginFocus(s.breakMinutes, t.taskId, t.title, onBreak = true) }
            val label = "Take a ${s.breakMinutes} min break"
            if (task == null) Button(rest) { Text(label) } else OutlinedButton(rest) { Text(label) }
        }
        OutlinedButton(::close) { Text("Done") }
    }
}

/** A running timer out of sight, on the island. */
@Composable
fun FocusLine(t: FocusTimer, onOpen: () -> Unit) {
    val left = t.remaining(ticking())
    val c = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().clickable(onClickLabel = "Open the timer", role = Role.Button, onClick = onOpen).heightIn(min = 54.dp).padding(start = 22.dp, end = 22.dp, top = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        CircularProgressIndicator({ 1f - left.toFloat() / t.durationMs }, Modifier.size(22.dp).clearAndSetSemantics {}, strokeWidth = 3.dp, trackColor = c.outlineVariant, gapSize = 0.dp)
        Text(if (t.onBreak) "Break" else t.title.ifBlank { "Focus" }, Modifier.weight(1f), color = c.onSurface, fontWeight = FontWeight.Medium, maxLines = 1)
        Text(if (t.runningSince == null) "Paused · ${clock(left)}" else clock(left), color = c.primary, fontWeight = FontWeight.SemiBold, style = LocalTextStyle.current.copy(fontFeatureSettings = "tnum"))
    }
}
