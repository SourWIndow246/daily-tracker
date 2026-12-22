package com.dailytracker.app

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import com.dailytracker.app.ui.Fold
import org.junit.Assert.assertEquals
import org.junit.Test

class FoldTest {
    private val finger = NestedScrollSource.UserInput

    @Test fun `scrolling down folds the header before the list moves`() = Fold().run {
        most = 100f
        assertEquals(Offset(0f, -60f), onPreScroll(Offset(0f, -60f), finger))
        assertEquals(Offset(0f, -40f), onPreScroll(Offset(0f, -60f), finger))
        assertEquals(1f, share)
    }

    @Test fun `scrolling up opens it only with what the list leaves over`() = Fold(100f).run {
        most = 100f
        assertEquals(Offset.Zero, onPreScroll(Offset(0f, 30f), finger))
        assertEquals(Offset(0f, 30f), onPostScroll(Offset.Zero, Offset(0f, 30f), finger))
        assertEquals(70f, by)
    }

    @Test fun `on a short screen it stays folded and leaves the scrolling to the list`() = Fold().run {
        most = 100f
        shut = true
        assertEquals(1f, share)
        assertEquals(Offset.Zero, onPreScroll(Offset(0f, -60f), finger))
        assertEquals(Offset.Zero, onPostScroll(Offset.Zero, Offset(0f, 60f), finger))
        assertEquals(100f, by)
    }
}
