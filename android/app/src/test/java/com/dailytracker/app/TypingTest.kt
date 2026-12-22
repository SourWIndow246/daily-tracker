package com.dailytracker.app

import com.dailytracker.app.ui.Typing
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TypingTest {
    @Test fun `text already saved is never written again over newer text from another device`() = Typing().run {
        type("Phone", stored = "")
        assertEquals("Phone", toSave())
        changed()
        assertNull(text)
        // The laptop adds more, then the phone is locked.
        changed()
        assertNull(toSave())
    }

    @Test fun `newer text arriving before our own save is seen shows, and is left alone`() = Typing().run {
        type("Phone", stored = "")
        toSave()
        changed()
        assertNull(text)
        assertNull(toSave())
    }

    @Test fun `text still being typed stays and is saved`() = Typing().run {
        type("a", stored = "")
        toSave()
        type("ab", stored = "")
        changed()
        assertEquals("ab", text)
        assertEquals("ab", toSave())
        assertNull(toSave())
    }

    @Test fun `typing and taking it back writes nothing`() = Typing().run {
        type("x", stored = "Before")
        type("Before", stored = "Before")
        assertNull(toSave())
    }
}
