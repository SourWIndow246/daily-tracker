@file:OptIn(ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.ui.draw.drawWithContent
import androidx.compose.foundation.shape.RoundedCornerShape
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.tween
import androidx.compose.ui.graphics.graphicsLayer
import com.dailytracker.app.logic.milestone
import kotlin.math.PI
import kotlin.math.sin
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

fun View.tick(success: Boolean = false) {
    performHapticFeedback(
        if (success && Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY,
    )
}

/** A card that grows and shrinks smoothly as its content changes. `side` is the quiet line under its title. */
@Composable
fun Panel(title: String?, modifier: Modifier = Modifier, side: String? = null, action: @Composable () -> Unit = {}, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().paper().padding(16.dp).animateContentSize(spring(stiffness = Spring.StiffnessMediumLow))) {
        if (title != null) Row(Modifier.padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
                if (side != null) Muted(side)
            }
            action()
        }
        content()
    }
}

/** Rows in one card with hairlines between them. */
@Composable
fun <T> Sheaf(rows: List<T>, modifier: Modifier = Modifier, row: @Composable (T) -> Unit) = Column(modifier.fillMaxWidth().paper()) {
    rows.forEachIndexed { i, r -> if (i > 0) Hairline(); row(r) }
}

@Composable
fun Hairline(modifier: Modifier = Modifier) = HorizontalDivider(modifier, color = MaterialTheme.colorScheme.outlineVariant)

/** A small heading above a card. */
@Composable
fun Above(text: String, modifier: Modifier = Modifier, count: Int? = null) = Row(modifier.padding(start = 2.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
    count?.let { Muted("$it", Modifier.padding(start = 8.dp)) }
}

@Composable
fun Muted(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)

/** The round tick. Purely visual: the row around it carries the role and state. */
@Composable
fun Tick(done: Boolean, color: Color) {
    val scale by animateFloatAsState(if (done) 1f else 0f, spring(dampingRatio = 0.55f, stiffness = 500f), label = "tick")
    Box(Modifier.size(30.dp).border(1.8.dp, if (done) color else MaterialTheme.colorScheme.onSurfaceVariant, CircleShape), contentAlignment = Alignment.Center) {
        Box(Modifier.size(30.dp).scale(scale).clip(CircleShape).background(color), contentAlignment = Alignment.Center) {
            Icon(Lines.Check, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onPrimary)
        }
    }
}

/** How long it has been kept up. The flame pops when it grows onto a milestone while you watch. */
@Composable
fun Streak(n: Int, unit: String = "d") = Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
    val pop = remember { Animatable(1f) }
    var seen by remember { mutableIntStateOf(n) }
    val move = mayMove()
    LaunchedEffect(n) {
        val grew = milestone(seen, n) != null
        seen = n
        if (grew && move) { pop.snapTo(0f); pop.animateTo(1f, tween(520, easing = EaseOut)) }
    }
    Box(contentAlignment = Alignment.Center) {
        Icon(Lines.Flame, null, Modifier.size(15.dp).graphicsLayer { scaleX = 1f + 0.35f * sin(pop.value * PI).toFloat(); scaleY = scaleX }, tint = warm())
        Burst({ pop.value }, listOf(warm(), MaterialTheme.colorScheme.primary), 16.dp, 30.dp, Modifier.size(15.dp))
    }
    Text("$n$unit", color = warm(), style = MaterialTheme.typography.labelMedium)
}

/** A choice that can be on or off: raised when off, pressed in and ticked when on. */
@Composable
fun FilterChip(selected: Boolean, onClick: () -> Unit, label: @Composable () -> Unit, modifier: Modifier = Modifier) {
    val c = MaterialTheme.colorScheme
    val fill by animateColorAsState(if (selected) c.primary.copy(alpha = 0.13f) else c.surface, label = "chip")
    Row(
        modifier.padding(vertical = 4.dp).then(if (selected) Modifier.clip(MaterialTheme.shapes.medium).background(fill).border(1.2.dp, c.primary, MaterialTheme.shapes.medium) else Modifier.paper(MaterialTheme.shapes.medium, 1.dp, fill))
            .selectable(selected, role = Role.Checkbox, onClick = onClick).heightIn(min = 40.dp).padding(horizontal = 13.dp).animateContentSize(),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        if (selected) Icon(Lines.Check, null, Modifier.size(15.dp), tint = c.primary)
        CompositionLocalProvider(LocalContentColor provides if (selected) c.onSurface else c.onSurfaceVariant) { ProvideTextStyle(MaterialTheme.typography.bodyMedium) { label() } }
    }
}

/** Tabs in a sunken tray; the raised one slides to where you tap. `scroll` lets many of them run off the side. */
@Composable
fun Segments(names: List<String>, selected: Int, modifier: Modifier = Modifier, scroll: Boolean = false, onPick: (Int) -> Unit) {
    val c = MaterialTheme.colorScheme
    val places = remember(names) { mutableStateMapOf<Int, Pair<Float, Float>>() }
    val here = places[selected]
    val slide = spring<Float>(dampingRatio = 0.8f, stiffness = 460f)
    val x by animateFloatAsState(here?.first ?: 0f, slide, label = "x")
    val wide by animateFloatAsState(here?.second ?: 0f, slide, label = "wide")
    val at = rememberScrollState()
    LaunchedEffect(selected, here) { if (scroll && here != null) at.animateScrollTo((here.first - 60f).toInt().coerceAtLeast(0)) }
    Box(modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(c.surfaceVariant).border(1.dp, c.outlineVariant, MaterialTheme.shapes.medium)) {
        Row(
            (if (scroll) Modifier.horizontalScroll(at) else Modifier).padding(4.dp).selectableGroup().drawBehind {
                if (here == null) return@drawBehind
                val round = CornerRadius(8.dp.toPx())
                drawRoundRect(Color.Black, Offset(x, 1.5.dp.toPx()), Size(wide, size.height), round, alpha = 0.07f)
                drawRoundRect(c.surface, Offset(x, 0f), Size(wide, size.height), round)
                drawRoundRect(c.outlineVariant, Offset(x, 0f), Size(wide, size.height), round, style = Stroke(1.dp.toPx()))
            },
        ) {
            names.forEachIndexed { i, name ->
                val ink by animateColorAsState(if (i == selected) c.onSurface else c.onSurfaceVariant, label = "ink")
                Box(
                    (if (scroll) Modifier else Modifier.weight(1f)).onPlaced { places[i] = it.positionInParent().x to it.size.width.toFloat() }
                        .clip(MaterialTheme.shapes.small).selectable(i == selected, role = Role.Tab) { onPick(i) }.heightIn(min = 42.dp).padding(horizontal = if (scroll) 14.dp else 4.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(name, color = ink, style = MaterialTheme.typography.labelLarge, maxLines = 1) }
            }
        }
    }
}

/** A line that can be pressed anywhere along it. */
@Composable
fun PressRow(onClick: () -> Unit, modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) = Row(
    modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).clickable(role = Role.Button, onClick = onClick).heightIn(min = 52.dp),
    verticalAlignment = Alignment.CenterVertically,
) { content() }

/** A line in a list that opens something: icon, name, what it is set to, and an arrow. */
@Composable
fun GoRow(label: String, icon: ImageVector? = null, value: String? = null, under: String? = null, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 54.dp).padding(horizontal = 14.dp, vertical = 8.dp),
    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
) {
    icon?.let { Icon(it, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary) }
    Column(Modifier.weight(1f)) { Text(label, fontWeight = FontWeight.Medium); under?.let { Muted(it) } }
    value?.let { Muted(it) }
    Arrow()
}

@Composable
fun Arrow() = Icon(Lines.Right, null, Modifier.size(19.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)

/** A quick thing to add with one tap. */
@Composable
fun AssistChip(onClick: () -> Unit, label: @Composable () -> Unit, enabled: Boolean = true) = Box(
    Modifier.padding(vertical = 4.dp).paper(MaterialTheme.shapes.medium, 1.dp).clickable(enabled, role = Role.Button, onClick = onClick).heightIn(min = 40.dp).padding(horizontal = 14.dp),
    contentAlignment = Alignment.Center,
) { ProvideTextStyle(MaterialTheme.typography.bodyMedium) { label() } }

/** One row of a long card whose rows are drawn one by one: rounded where the card starts and ends. */
@Composable
fun Modifier.slice(first: Boolean, last: Boolean): Modifier {
    val c = MaterialTheme.colorScheme
    val top = if (first) 16.dp else 0.dp
    val bottom = if (last) 16.dp else 0.dp
    return clip(RoundedCornerShape(top, top, bottom, bottom)).background(c.surface).drawWithContent {
        drawContent()
        val line = 1.dp.toPx()
        val r = 16.dp.toPx()
        val from = if (first) line / 2 else -r * 2
        val to = if (last) size.height - line / 2 else size.height + r * 2
        drawRoundRect(c.outlineVariant, Offset(line / 2, from), Size(size.width - line, to - from), CornerRadius(r), style = Stroke(line))
        if (!first) drawRect(c.outlineVariant, Offset.Zero, Size(size.width, line))
    }
}
