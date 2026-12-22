package com.dailytracker.app.ui

import androidx.compose.animation.core.animate
import androidx.compose.animation.core.spring
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.unit.Velocity
import com.dailytracker.app.logic.settled

/** How far a header is folded away, in pixels. Scrolling down folds it first; it opens again once the list is back at its top. */
class Fold(start: Float = 0f) : NestedScrollConnection {
    private var rolled by mutableFloatStateOf(start)
    var most by mutableFloatStateOf(0f)

    /** Kept folded, where there is no height to spare. */
    var shut by mutableStateOf(false)
    val by: Float get() = if (shut) most else rolled
    val share: Float get() = if (most > 0f) (by / most).coerceIn(0f, 1f) else 0f
    private var speed = 0f

    private fun move(y: Float): Offset {
        if (shut) return Offset.Zero
        val to = (rolled - y).coerceIn(0f, most)
        val used = rolled - to
        rolled = to
        return Offset(0f, used)
    }

    override fun onPreScroll(available: Offset, source: NestedScrollSource) = if (available.y < 0f) move(available.y) else Offset.Zero
    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource) = if (available.y > 0f) move(available.y) else Offset.Zero
    override suspend fun onPreFling(available: Velocity): Velocity { speed = available.y; return Velocity.Zero }
    override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity { rest(settled(by, most, speed)); return Velocity.Zero }

    suspend fun rest(to: Float) { if (!shut && rolled != to) animate(rolled, to, animationSpec = spring(dampingRatio = 0.9f, stiffness = 380f)) { v, _ -> rolled = v.coerceIn(0f, most) } }

    companion object { val Saver = Saver<Fold, Float>({ it.rolled }, { Fold(it) }) }
}
