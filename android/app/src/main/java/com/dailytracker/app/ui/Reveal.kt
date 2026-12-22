package com.dailytracker.app.ui

import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.Window
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.clipPath
import kotlin.coroutines.resume
import kotlin.math.hypot
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

/**
 * When the theme or accent changes, the new look opens in a circle from where the finger was, over a
 * picture of the old one. `content` gets the look to draw, which is a moment behind the one asked for.
 */
@Composable
fun Reveal(window: Window, dark: Boolean, accent: String, touched: () -> Offset, content: @Composable (dark: Boolean, accent: String) -> Unit) {
    val wanted = dark to accent
    var shown by remember { mutableStateOf(wanted) }
    var old by remember { mutableStateOf<ImageBitmap?>(null) }
    val open = remember { Animatable(1f) }
    var from by remember { mutableStateOf(Offset.Zero) }
    val move = mayMove()
    LaunchedEffect(wanted) {
        if (wanted == shown) return@LaunchedEffect
        val picture = if (move) withTimeoutOrNull(400) { window.picture() } else null
        if (picture != null) { from = touched(); open.snapTo(0f); old = picture }
        shown = wanted
        try { if (picture != null) open.animateTo(1f, tween(620, easing = FastOutSlowInEasing)) } finally { old = null }
    }
    Box(Modifier.fillMaxSize().drawWithContent {
        drawContent()
        old?.let { picture ->
            val far = hypot(maxOf(from.x, size.width - from.x), maxOf(from.y, size.height - from.y))
            clipPath(Path().apply { addOval(Rect(from, far * open.value)) }, ClipOp.Difference) { drawImage(picture) }
        }
    }) { content(shown.first, shown.second) }
}

/** What the window shows now, or null when it cannot be copied. */
private suspend fun Window.picture(): ImageBitmap? = suspendCancellableCoroutine { go ->
    val view = decorView
    runCatching {
        val into = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        PixelCopy.request(this, into, { if (go.isActive) go.resume(into.asImageBitmap().takeIf { _ -> it == PixelCopy.SUCCESS }) }, Handler(Looper.getMainLooper()))
    }.onFailure { if (go.isActive) go.resume(null) }
}
