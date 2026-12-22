package com.dailytracker.app.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.dailytracker.app.Message
import com.dailytracker.app.Tab
import com.dailytracker.app.logic.DOCK_SLOTS
import com.dailytracker.app.logic.FocusTimer
import com.dailytracker.app.logic.dockSlot
import com.dailytracker.app.logic.dockTabAt
import kotlin.math.PI
import kotlin.math.sin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** What a screen leaves free at its foot for the island. */
val ISLAND_SPACE = 84.dp
private val ROUND = RoundedCornerShape(34.dp)
private val TALL = 68.dp

/** What the island has grown to hold above the tabs, the most pressing thing first. */
private sealed interface Shelf {
    val key: Any
    data object Nothing : Shelf { override val key = 0 }
    data object Adding : Shelf { override val key = 1 }
    class Saying(val message: Message) : Shelf { override val key get() = message }
    class Timing(val timer: FocusTimer) : Shelf { override val key = 2 }
}

/**
 * The floating island. The tabs live in it; messages, a running timer and the things to add grow out
 * of it and are drawn back in. A finger can also slide along it to choose a tab.
 */
@Composable
fun IslandBar(
    tab: Tab, adding: Boolean, message: Message?, timer: FocusTimer?, fresh: Boolean, modifier: Modifier = Modifier,
    onTab: (Tab) -> Unit, onAdd: () -> Unit, onAnswer: (undo: Boolean) -> Unit, onFocus: () -> Unit, grid: @Composable () -> Unit,
) {
    // It drops in when the app opens.
    val away = remember { Animatable(if (fresh) 1f else 0f) }
    LaunchedEffect(Unit) { delay(180); away.animateTo(0f, spring(dampingRatio = 0.62f, stiffness = 230f)) }
    val shelf = if (adding) Shelf.Adding else if (message != null) Shelf.Saying(message) else if (timer != null) Shelf.Timing(timer) else Shelf.Nothing
    Column(modifier.navigationBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp).widthIn(max = 520.dp).graphicsLayer { translationY = away.value * 150.dp.toPx() }.floating(ROUND)) {
        AnimatedContent(
            shelf, Modifier.fillMaxWidth(), contentKey = { it.key }, contentAlignment = Alignment.BottomCenter, label = "shelf",
            transitionSpec = {
                (fadeIn(tween(170, 50)) + scaleIn(spring(dampingRatio = 0.75f, stiffness = 420f), 0.88f, TransformOrigin(0.5f, 1f))) togetherWith fadeOut(tween(90)) using
                    SizeTransform(clip = true) { from, to -> spring(if (to.height > from.height) 0.7f else 0.86f, if (to.height > from.height) 420f else 620f, IntSize(1, 1)) }
            },
        ) { s ->
            when (s) {
                Shelf.Nothing -> Spacer(Modifier.fillMaxWidth())
                Shelf.Adding -> grid()
                is Shelf.Saying -> Saying(s.message, onAnswer)
                is Shelf.Timing -> FocusLine(s.timer, onFocus)
            }
        }
        Tabs(tab, adding, onTab, onAdd)
    }
}

/** A short message, with Undo when it can be taken back. */
@Composable
fun Saying(m: Message, onAnswer: (undo: Boolean) -> Unit) = Row(Modifier.fillMaxWidth().heightIn(min = 54.dp).padding(start = 22.dp, end = 10.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(
        m.text, Modifier.weight(1f).clickable(onClickLabel = "Dismiss", indication = null, interactionSource = null) { onAnswer(false) }.padding(vertical = 10.dp).semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyMedium, maxLines = 4, overflow = TextOverflow.Ellipsis,
    )
    if (m.undo != null) TextButton({ onAnswer(true) }) { Text("Undo", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold) }
}

/** The light behind the chosen tab: its front edge leads and its back edge catches up, so it stretches like a drop. */
@Composable
private fun Tabs(tab: Tab, adding: Boolean, onTab: (Tab) -> Unit, onAdd: () -> Unit) {
    val c = MaterialTheme.colorScheme
    val view = LocalView.current
    val pick by rememberUpdatedState(onTab)
    val slot = dockSlot(tab.ordinal).toFloat()
    // In places along the bar, while a finger is sliding.
    var held by remember { mutableStateOf<Float?>(null) }
    val aim = held?.let { (it - 0.5f).coerceIn(0f, DOCK_SLOTS - 1f) } ?: slot
    val left = remember { Animatable(slot) }
    val right = remember { Animatable(slot + 1) }
    LaunchedEffect(aim) {
        val lead = spring<Float>(dampingRatio = 0.8f, stiffness = 900f)
        val follow = spring<Float>(dampingRatio = 0.68f, stiffness = 230f)
        val onward = aim > left.value
        launch { left.animateTo(aim, if (onward) follow else lead) }
        right.animateTo(aim + 1, if (onward) lead else follow)
    }
    Row(
        Modifier.fillMaxWidth().height(TALL)
            .pointerInput(Unit) {
                var x = 0f
                var over: Int? = null
                detectHorizontalDragGestures(
                    onDragStart = { x = it.x; over = null }, onDragCancel = { held = null },
                    onDragEnd = { held = null; dockTabAt(x, size.width.toFloat())?.let { pick(Tab.entries[it]) } },
                ) { change, by ->
                    change.consume()
                    x += by
                    held = x / size.width * DOCK_SLOTS
                    val now = dockTabAt(x, size.width.toFloat())
                    if (now != over) { if (over != null || now != null) view.tick(); over = now }
                }
            }
            .drawBehind {
                val each = size.width / DOCK_SLOTS
                val gap = 6.dp.toPx()
                val stretch = (right.value - left.value - 1f).coerceIn(0f, 3f)
                val tall = (size.height - 2 * gap) * (1f - 0.09f * stretch)
                val from = left.value * each + gap
                drawRoundRect(c.primary, Offset(from, (size.height - tall) / 2), Size((right.value * each - gap - from).coerceAtLeast(tall * 0.6f), tall), CornerRadius(tall / 2), alpha = 0.22f)
            }.selectableGroup(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Tab.entries.forEachIndexed { i, t ->
            if (i == 2) Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { Plus(adding, onAdd) }
            val on = tab == t
            val ink by animateColorAsState(if (on) c.onSurface else c.onSurfaceVariant, label = "tab")
            Column(
                Modifier.weight(1f).fillMaxHeight().clip(ROUND).selectable(on, role = Role.Tab) { if (!on) view.tick(); onTab(t) },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically),
            ) {
                TabIcon(t, on, ink)
                Text(t.name, color = ink, maxLines = 1, style = MaterialTheme.typography.labelSmall.copy(fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal))
            }
        }
    }
}

@Composable
private fun Plus(adding: Boolean, onAdd: () -> Unit) {
    val turn by animateFloatAsState(if (adding) 135f else 0f, spring(dampingRatio = 0.55f, stiffness = 380f), label = "turn")
    Box(
        Modifier.size(50.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary).clickable(role = Role.Button, onClick = onAdd),
        contentAlignment = Alignment.Center,
    ) { Icon(Lines.Plus, if (adding) "Close quick add" else "Quick add", Modifier.size(25.dp).graphicsLayer { rotationZ = turn }, tint = MaterialTheme.colorScheme.onPrimary) }
}

/** Each icon does its own small thing when its tab is opened: the sun turns, the arrows go round, the line is drawn, the person looks round. */
@Composable
private fun TabIcon(t: Tab, on: Boolean, ink: Color) {
    val play = remember { Animatable(1f) }
    var was by remember { mutableStateOf(on) }
    LaunchedEffect(on) {
        if (on && !was) { was = true; play.snapTo(0f); play.animateTo(1f, tween(620, easing = EaseOut)) }
        was = on
    }
    Icon(
        t.icon, null,
        Modifier.size(23.dp).graphicsLayer {
            val hop = 1f + 0.16f * sin(play.value * PI).toFloat()
            scaleX = hop; scaleY = hop
            when (t) { Tab.Today -> rotationZ = 135f * play.value - 135f; Tab.Habits -> rotationZ = 360f * play.value; Tab.Me -> { rotationY = 360f * play.value; cameraDistance = 12f }; Tab.Trends -> Unit }
        }.drawWithContent { if (t == Tab.Trends && play.value < 1f) clipRect(right = size.width * play.value) { this@drawWithContent.drawContent() } else drawContent() },
        tint = ink,
    )
}
