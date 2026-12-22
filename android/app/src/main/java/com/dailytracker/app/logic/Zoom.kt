package com.dailytracker.app.logic

private const val CLOSEST = 7f

/**
 * The days a chart shows after a pinch or a drag. `anchor` is the day under the fingers, which stays
 * where it is; `moved` shifts to later days. Never closer than a week, never past the data.
 */
fun zoomed(view: ClosedFloatingPointRange<Float>, whole: ClosedFloatingPointRange<Float>, anchor: Float, factor: Float, moved: Float): ClosedFloatingPointRange<Float> {
    val span = view.endInclusive - view.start
    val all = whole.endInclusive - whole.start
    val wide = (span / factor).coerceIn(minOf(CLOSEST, all), all)
    val part = if (span > 0) ((anchor - view.start) / span).coerceIn(0f, 1f) else 0.5f
    val from = (anchor - part * wide + moved).coerceIn(whole.start, whole.endInclusive - wide)
    return from..from + wide
}
