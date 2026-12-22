package com.dailytracker.app.ui

import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay

/** Layered paper: a solid sheet, a hairline around it and a soft, warm shadow under it. */
@Composable
fun Modifier.paper(shape: Shape = MaterialTheme.shapes.large, lift: Dp = 2.dp, color: Color = MaterialTheme.colorScheme.surface): Modifier {
    val shade = if (isDarkNow()) Color.Black else Color(0xFF6B5236)
    return shadow(lift, shape, clip = false, ambientColor = shade, spotColor = shade).clip(shape).background(color).border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
}

/** False when the person has turned animations off in the phone's settings. */
@Composable
fun mayMove(): Boolean {
    val context = LocalContext.current
    return remember { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
}

/** Seconds since it came on screen, a tick every `every` milliseconds, and only while the app is in front. */
@Composable
fun gentleClock(every: Long = 33): State<Float> {
    val time = remember { mutableFloatStateOf(0f) }
    val owner = LocalLifecycleOwner.current
    if (mayMove()) LaunchedEffect(owner, every) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val start = System.nanoTime() - (time.floatValue * 1e9).toLong()
            while (true) { time.floatValue = (System.nanoTime() - start) / 1e9f; delay(every) }
        }
    }
    return time
}
