package com.dailytracker.app

import com.dailytracker.app.ui.Entrance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EntranceTest {
    @Test fun `cards take turns as the screen opens`() = Entrance(true).run { assertEquals(listOf(0, 1, 2), listOf(turn(1000), turn(1000), turn(1010))) }

    @Test fun `a card that appears later is simply there`() = Entrance(true).run { turn(1000); assertNull(turn(1400)) }

    @Test fun `the clock starts with the first card, however long the screen took to work out`() = Entrance(true).run { assertEquals(0, turn(9000)) }

    @Test fun `far down the page nothing waits for its turn`() = Entrance(true).run { repeat(9) { turn(1000) }; assertNull(turn(1000)) }
}
