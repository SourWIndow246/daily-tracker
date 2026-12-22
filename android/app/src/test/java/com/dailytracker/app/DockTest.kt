package com.dailytracker.app

import com.dailytracker.app.logic.dockSlot
import com.dailytracker.app.logic.dockTabAt
import com.dailytracker.app.logic.settled
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Where things are on the floating bar: two tabs, the + in the middle, two tabs. */
class DockTest {
    @Test fun `the middle place is kept for the plus`() = assertEquals(listOf(0, 1, 3, 4), (0..3).map(::dockSlot))

    @Test fun `a finger on a tab finds that tab`() = assertEquals(listOf(0, 1, 2, 3), listOf(50f, 150f, 350f, 450f).map { dockTabAt(it, 500f) })

    @Test fun `a finger on the plus finds no tab`() = assertNull(dockTabAt(250f, 500f))

    @Test fun `past either end is the last tab there`() {
        assertEquals(0, dockTabAt(-80f, 500f))
        assertEquals(3, dockTabAt(900f, 500f))
    }

    @Test fun `a bar that has not been measured has no tabs`() = assertNull(dockTabAt(10f, 0f))

    @Test fun `a header left half folded goes to the nearer end, or where it was thrown`() {
        assertEquals(0f, settled(20f, 100f, 0f), 0f)
        assertEquals(100f, settled(60f, 100f, 0f), 0f)
        assertEquals(100f, settled(20f, 100f, -900f), 0f)
        assertEquals(0f, settled(80f, 100f, 900f), 0f)
    }
}
