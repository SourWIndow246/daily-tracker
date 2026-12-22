package com.dailytracker.app.logic

/** Places on the floating bar, left to right: two tabs, the + button, two tabs. */
const val DOCK_SLOTS = 5
private const val PLUS = 2

fun dockSlot(tab: Int): Int = if (tab >= PLUS) tab + 1 else tab

/** The tab under a finger, or null over the +. */
fun dockTabAt(x: Float, width: Float): Int? {
    if (width <= 0f) return null
    val slot = (x / width * DOCK_SLOTS).toInt().coerceIn(0, DOCK_SLOTS - 1)
    return if (slot == PLUS) null else if (slot > PLUS) slot - 1 else slot
}

/** Where a header folded by `by` out of `most` comes to rest when let go. `speed` is in pixels a second, up is negative. */
fun settled(by: Float, most: Float, speed: Float): Float =
    if (speed < -400f) most else if (speed > 400f) 0f else if (by > most / 2) most else 0f
