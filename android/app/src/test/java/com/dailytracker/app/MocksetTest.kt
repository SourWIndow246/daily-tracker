package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class MocksetTest {
    private var now = at("2027-01-02")
    private val store = Store(MemoryPersistence()) { now }
    private val snap get() = store.snapshot.value!!
    private val tasks get() = snap.live("tasks")
    private val test = DoneTest("t1", at("2027-01-01"), 25, "Physics: Laws of Motion")
    private val exam = ExamDay("e1", "Finals (Physics)", "2027-01-20")

    private fun read(tests: List<DoneTest> = emptyList(), exams: List<ExamDay> = emptyList(), today: DateKey = "2027-01-02"): Boolean =
        runBlocking { now++; store.edit { addFromMockset(tests, exams, today) } }
    private fun change(block: Edit.() -> Unit) = runBlocking { now++; store.edit(block) }

    @Test fun `a test becomes a focus session once`() {
        assertTrue(read(listOf(test)))
        assertFalse(read(listOf(test)))
        val row = snap.live("focusSessions").single()
        assertEquals("2027-01-01", row.str("date"))
        assertEquals(25, row.int("minutes"))
        assertEquals("Physics: Laws of Motion", row.str("label"))
        assertTrue("goes out with the next sync", row.dirty)
    }

    @Test fun `long names and times still fit, and a wrong one does not stop the rest`() {
        read(
            listOf(test.copy(minutes = 5000, label = "x".repeat(200)), test.copy(id = "t2", minutes = 0)),
            listOf(ExamDay("bad", "Broken", "2027-02-31"), ExamDay("blank", " ", "2027-02-01"), exam),
        )
        assertEquals(600, snap.live("focusSessions").single().int("minutes"))
        assertEquals(listOf("Finals (Physics)"), tasks.map { it.str("title") })
    }

    @Test fun `an exam becomes a task due that day`() {
        read(exams = listOf(exam, ExamDay("old", "Unit test", "2026-12-01")))
        val row = tasks.single()
        assertEquals("Finals (Physics)" to "2027-01-20", row.str("title") to row.str("dueDate"))
        assertNull(row.long("doneAt"))
    }

    @Test fun `what was deleted here does not come back`() {
        read(listOf(test), listOf(exam))
        change { remove("tasks", tasks.single().id); remove("focusSessions", snap.live("focusSessions").single().id) }
        assertFalse(read(listOf(test), listOf(exam)))
        read(listOf(test), listOf(exam.copy(date = "2027-01-25")))
        assertTrue(tasks.isEmpty() && snap.live("focusSessions").isEmpty())
    }

    @Test fun `a new date in Mockset moves the task, and a change made here is kept until then`() {
        read(exams = listOf(exam))
        change { update("tasks", tasks.single().id, "title" to "Physics!") }
        assertFalse(read(exams = listOf(exam)))
        assertEquals("Physics!", tasks.single().str("title"))
        assertTrue(read(exams = listOf(exam.copy(date = "2027-01-25"))))
        assertEquals("2027-01-25", tasks.single().str("dueDate"))
    }

    @Test fun `an exam taken off the list takes its task with it, but not once it is done or over`() {
        read(exams = listOf(exam))
        assertTrue(read())
        assertTrue(tasks.isEmpty())
        val other = exam.copy(id = "e2")
        read(exams = listOf(other))
        change { update("tasks", tasks.single().id, "doneAt" to now) }
        assertFalse(read())
        assertEquals(1, tasks.size)
        read(exams = listOf(exam.copy(id = "e3")))
        assertFalse(read(today = "2027-02-01"))
        assertEquals(2, tasks.size)
    }
}
