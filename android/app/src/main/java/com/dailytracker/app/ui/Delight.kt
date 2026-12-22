package com.dailytracker.app.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** The old app's ease-out. */
val EaseOut = CubicBezierEasing(0.16f, 1f, 0.3f, 1f)

/**
 * One choice out of a few, side by side (src/ui/Scale.tsx). Nothing is filled until one is chosen;
 * then the fill slides between them. Shows `icons`, or numbers without them; `names` are read out.
 */
@Composable
fun Scale(label: String, names: List<String>, value: Int?, modifier: Modifier = Modifier, icons: List<ImageVector>? = null, onPick: (Int) -> Unit) {
    val c = MaterialTheme.colorScheme
    val at = remember { Animatable(((value ?: 1) - 1).toFloat()) }
    var was by remember { mutableStateOf(value) }
    LaunchedEffect(value) {
        val to = (value ?: return@LaunchedEffect run { was = null }) - 1f
        // The first choice appears in place; later ones slide.
        if (was == null) at.snapTo(to) else at.animateTo(to, spring(dampingRatio = 0.8f, stiffness = 460f))
        was = value
    }
    val filled by animateFloatAsState(if (value == null) 0f else 1f, tween(150), label = "filled")
    val gap = 8.dp
    Row(
        modifier.fillMaxWidth().drawBehind {
            val each = (size.width - gap.toPx() * (names.size - 1)) / names.size
            val round = CornerRadius(12.dp.toPx())
            val line = 1.dp.toPx()
            fun left(i: Float) = i * (each + gap.toPx())
            names.indices.forEach { i ->
                drawRoundRect(c.surface, Offset(left(i.toFloat()), 0f), Size(each, size.height), round)
                drawRoundRect(c.outline, Offset(left(i.toFloat()) + line / 2, line / 2), Size(each - line, size.height - line), round, alpha = 0.6f, style = Stroke(line))
            }
            if (filled > 0f) drawRoundRect(c.primary, Offset(left(at.value), 0f), Size(each, size.height), round, alpha = filled)
        }.selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(gap),
    ) {
        names.forEachIndexed { i, name ->
            val on = value == i + 1
            val ink by animateColorAsState(if (on) c.onPrimary else c.onSurface, tween(150), label = "ink")
            Box(
                Modifier.weight(1f).height(46.dp).clip(MaterialTheme.shapes.medium).selectable(on, role = Role.RadioButton) { onPick(i + 1) }.semantics { contentDescription = "$label: $name" },
                contentAlignment = Alignment.Center,
            ) {
                if (icons != null) Icon(icons[i], null, Modifier.size(24.dp), tint = ink)
                else Text("${i + 1}", Modifier.clearAndSetSemantics {}, color = ink, fontWeight = FontWeight.Medium)
            }
        }
    }
}

private fun noise(n: Int) = (sin(n * 12.9898) * 43758.5453).let { it - kotlin.math.floor(it) }.toFloat()

/** A ring of dots that flies out once from the middle (src/ui/Burst.tsx). `done` runs from 0 to 1. */
@Composable
fun Burst(done: () -> Float, colors: List<Color>, from: Dp, to: Dp, modifier: Modifier = Modifier, count: Int = 12) = Canvas(modifier.clearAndSetSemantics {}) {
    val t = done()
    if (t <= 0f || t >= 1f) return@Canvas
    for (i in 0 until count) {
        val angle = i * 2 * PI / count + (noise(i + 1) - 0.5) * 16 * PI / 180
        val far = (from.toPx() + noise(i + 101) * (to - from).toPx()) * t
        drawCircle(colors[i % colors.size], 3.dp.toPx() * (1f - 0.6f * t), center + Offset((cos(angle) * far).toFloat(), (sin(angle) * far).toFloat()), alpha = 1f - t)
    }
}
