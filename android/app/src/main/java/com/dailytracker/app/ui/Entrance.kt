package com.dailytracker.app.ui

import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

private const val OPENING_MS = 350
private const val MOST = 9

/**
 * Lets the cards of a screen come in one after another as it opens. Whatever appears later, by
 * scrolling or by a change, is simply there. `big` is for the first visit; after that it is brief.
 */
class Entrance(val big: Boolean) {
    private var began = 0L
    private var given = 0

    fun turn(now: Long = SystemClock.uptimeMillis()): Int? {
        if (began == 0L) began = now
        return if (now - began > OPENING_MS || given >= MOST) null else given++
    }
}

/** Null where nothing should come in: animations off, or a page that is not the one being opened. */
val LocalEntrance = staticCompositionLocalOf<Entrance?> { null }

/** The card tips up out of the page into its place. Only how it is drawn changes, so nothing is laid out again. */
@Composable
fun Modifier.rising(): Modifier {
    val entrance = LocalEntrance.current
    val turn = remember { entrance?.turn() }
    if (entrance == null || turn == null) return this
    val up = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        delay((if (entrance.big) 45L else 22L) * turn)
        up.animateTo(1f, if (entrance.big) spring(dampingRatio = 0.72f, stiffness = 210f) else spring(dampingRatio = 0.9f, stiffness = 520f))
    }
    return graphicsLayer {
        val left = 1f - up.value
        alpha = (up.value * 1.4f).coerceIn(0f, 1f)
        translationY = left * (if (entrance.big) 64 else 18).dp.toPx()
        if (entrance.big) { rotationX = -16f * left; scaleX = 1f - 0.07f * left; scaleY = scaleX; cameraDistance = 14f; transformOrigin = TransformOrigin(0.5f, 0f) }
    }
}
