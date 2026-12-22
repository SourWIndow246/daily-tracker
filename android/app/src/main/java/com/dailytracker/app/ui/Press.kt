package com.dailytracker.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button as MaterialButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.TextButton as MaterialTextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DrawModifierNode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

/**
 * The app's press: things ease down a little under the finger and spring back. It only changes how
 * they are drawn, so layout never moves, and it follows the phone's "remove animations" setting.
 */
object Press : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode = PressNode(interactionSource, tint = true)
    override fun hashCode() = 1
    override fun equals(other: Any?) = other === this
}

private class PressNode(private val source: InteractionSource, private val tint: Boolean) : Modifier.Node(), DrawModifierNode {
    private val down = Animatable(0f)

    override fun onAttach() {
        coroutineScope.launch {
            source.interactions.collect {
                when (it) {
                    is PressInteraction.Press -> launch { down.animateTo(1f, tween(110)) }
                    is PressInteraction.Release, is PressInteraction.Cancel -> launch { down.animateTo(0f, spring(dampingRatio = 0.7f, stiffness = 500f)) }
                }
            }
        }
    }

    override fun ContentDrawScope.draw() {
        scale(1f - 0.03f * down.value) { this@draw.drawContent() }
        if (tint && down.value > 0.01f) drawRect(Color.Gray, alpha = 0.08f * down.value.coerceAtMost(1f))
    }
}

/** The same press for Material's own buttons, which bring their own touch effect. */
private data class PressElement(val source: InteractionSource) : androidx.compose.ui.node.ModifierNodeElement<PressNode>() {
    override fun create() = PressNode(source, tint = false)
    override fun update(node: PressNode) = Unit
}

// These take the place of Material's buttons in this package, so every button looks and presses the same way.

private val WIDE = PaddingValues(horizontal = 16.dp)

/** The one main thing to do. */
@Composable
fun Button(onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, content: @Composable RowScope.() -> Unit) {
    val source = remember { MutableInteractionSource() }
    MaterialButton(onClick, modifier.heightIn(min = 44.dp).then(PressElement(source)), enabled, MaterialTheme.shapes.medium, contentPadding = WIDE, interactionSource = source, content = content)
}

/** Anything beside it. */
@Composable
fun OutlinedButton(onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, content: @Composable RowScope.() -> Unit) {
    val source = remember { MutableInteractionSource() }
    val c = MaterialTheme.colorScheme
    MaterialButton(
        onClick, modifier.heightIn(min = 44.dp).then(PressElement(source)), enabled, MaterialTheme.shapes.medium,
        ButtonDefaults.buttonColors(c.surfaceVariant, c.onSurface, c.surfaceVariant, c.onSurface.copy(alpha = 0.45f)), border = BorderStroke(1.dp, c.outlineVariant),
        contentPadding = WIDE, interactionSource = source, content = content,
    )
}

/** Quiet: words only. */
@Composable
fun TextButton(onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, content: @Composable RowScope.() -> Unit) {
    val source = remember { MutableInteractionSource() }
    MaterialTextButton(onClick, modifier.heightIn(min = 44.dp).then(PressElement(source)), enabled, MaterialTheme.shapes.medium, ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurface), interactionSource = source, content = content)
}

/** A round button for one step, such as + and −. */
@Composable
fun RoundButton(icon: ImageVector, label: String, enabled: Boolean = true, onClick: () -> Unit) = Box(
    Modifier.size(44.dp).alpha(if (enabled) 1f else 0.5f).clip(CircleShape).background(MaterialTheme.colorScheme.secondaryContainer).clickable(enabled, onClickLabel = null, role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
) { Icon(icon, label, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurface) }
