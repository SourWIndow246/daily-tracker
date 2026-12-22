package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

private const val NOW: DateKey = "2026-12-22" // a Tuesday

class StudyTest {
    private val store = Store(MemoryPersistence()) { at("2026-06-01") }
    private val snap get() = store.snapshot.value!!
    private suspend fun add(table: String, vararg f: Pair<String, Any?>): Row { store.open(); return store.edit { create(table, *f) } }
    private suspend fun got(date: DateKey, rupees: Int, source: String) = add("incomes", "date" to date, "amount" to rupees * 100L, "source" to source)
    private suspend fun paid(date: DateKey, rupees: Int, category: String, recurring: String? = null) =
        add("expenses", "date" to date, "amount" to rupees * 100L, "category" to category, "recurringId" to (recurring ?: Unset))
    private fun money(days: Int = 30) = MoneyStudy(snap, NOW.plusDays(1 - days), NOW)

    // Any run of days

    private fun run(vararg v: Int, from: DateKey = "2026-12-01") = v.mapIndexed { i, n -> from.plusDays(i) to n.toDouble() }

    @Test fun `a study finds the average, the ends and the days at the goal`() {
        val s = Study(run(4, 8, 6, 8), goal = 8.0)
        assertEquals(6.5, s.average!!, 0.0)
        assertEquals("the newest wins a tie", "2026-12-04", s.high!!.first)
        assertEquals("2026-12-01", s.low!!.first)
        assertEquals(2, s.met)
        assertNull(Study(emptyList()).average)
        assertNull(Study(run(1)).met)
    }

    @Test fun `a direction needs enough days and more than noise`() {
        assertNull(Study(run(1, 9, 9)).drift)
        assertEquals(Drift.Up, Study(run(4, 5, 4, 5, 8, 9, 8, 9)).drift)
        assertEquals(Drift.Down, Study(run(8, 9, 8, 9, 4, 5, 4, 5)).drift)
        assertEquals(Drift.Steady, Study(run(4, 9, 5, 8, 9, 4, 8, 6)).drift)
    }

    @Test fun `weekdays are compared only once each has been seen three times`() {
        assertTrue(Study(run(1, 2, 3, 4, 5, 6, 7)).weekdays.isEmpty())
        // Three weeks from a Tuesday, low on every Monday (the 7th day).
        val s = Study((0 until 21).map { "2026-12-01".plusDays(it) to if (it % 7 == 6) 2.0 else 6.0 })
        assertEquals(1, s.worst)
        assertEquals(2.0, s.weekdays.getValue(1), 0.0)
        assertNull("nothing to choose between", Study((0 until 21).map { "2026-12-01".plusDays(it) to 5.0 }).worst)
    }

    @Test fun `bedtimes either side of midnight average to midnight`() {
        val (usual, off) = usualTime(listOf("23:30", "00:30"))!!
        assertEquals(0, usual)
        assertEquals(30, off)
        assertNull(usualTime(emptyList()))
    }

    // Income

    @Test fun `income is split by source and set against the period before`() = runBlocking {
        got("2026-10-01", 10, "Salary") // logging began before both periods
        got("2026-12-01", 800, "Salary"); got("2026-12-10", 200, "Freelance")
        got("2026-11-01", 500, "Salary"); got("2026-11-05", 100, "Gift")
        val i = money().income
        assertEquals(100_000L, i.total)
        assertEquals(60_000L, i.before)
        assertEquals(listOf(Triple("Salary", 80, 50_000L), Triple("Freelance", 20, 0L), Triple("Gift", 0, 10_000L)), i.slices.map { Triple(it.name, it.share, it.before) })
        assertEquals("Salary", i.riser!!.name)
        assertEquals("Gift", i.faller!!.name)
        assertEquals("2026-12-01", i.top.first().str("date"))
    }

    @Test fun `months show what came in, went out and stayed`() = runBlocking {
        got("2026-10-01", 1000, "Salary"); paid("2026-10-09", 400, "Food")
        got("2026-12-01", 1000, "Salary"); paid("2026-12-02", 1200, "Food")
        val m = money().months
        assertEquals(listOf("2026-10", "2026-11", "2026-12"), m.map { it.month })
        assertEquals(listOf(60_000L, 0L, -20_000L), m.map { it.kept })
        assertEquals(60, m[0].rate)
        assertNull("no income, no rate", m[1].rate)
    }

    @Test fun `a monthly payer is recognised and its next day guessed`() = runBlocking {
        for (d in listOf("2026-09-01", "2026-10-01", "2026-11-02", "2026-12-01")) got(d, 1000, "Salary")
        got("2026-12-03", 50, "Gift")
        val r = money().rhythms
        assertEquals(listOf("Salary"), r.map { it.source })
        assertEquals("2027-01-01", r[0].next)
        assertEquals(100_000L, r[0].usual)
    }

    @Test fun `pay at the end of the month stays there`() = runBlocking {
        for (d in listOf("2026-09-30", "2026-10-31", "2026-11-30")) got(d, 1000, "Salary")
        assertEquals("2026-12-30", money().rhythms[0].next)
    }

    @Test fun `irregular income gets no guess`() = runBlocking {
        for (d in listOf("2026-09-01", "2026-09-20", "2026-11-28", "2026-12-01")) got(d, 1000, "Freelance")
        assertTrue(money().rhythms.isEmpty())
    }

    @Test fun `the usual month leaves out the one still running`() = runBlocking {
        got("2026-10-01", 1000, "Salary"); got("2026-11-01", 1200, "Salary"); got("2026-12-01", 5000, "Salary")
        val m = money()
        assertEquals(110_000L, m.usualIncome)
        assertEquals(100_000L to 120_000L, m.incomeRange)
    }

    // Spending

    @Test fun `the daily average starts with the first entry ever`() = runBlocking {
        paid("2026-12-13", 100, "Food")
        assertEquals(1000L, money().spending.perDay)
        assertEquals(10, money().spending.days)
    }

    @Test fun `repeating payments are not part of the pace`() = runBlocking {
        add("budgets", "category" to "Bills", "monthlyLimit" to 200_000L)
        paid("2026-12-01", 1000, "Bills", newId()); paid("2026-12-05", 220, "Bills")
        // 1000 fixed + 220 in 22 days, so 310 over 31.
        val b = money().budgets.single()
        assertEquals(131_000L, b.projected)
        assertFalse(b.over)
    }

    @Test fun `savings are the share of income kept`() = runBlocking {
        got("2026-12-01", 1000, "Salary"); paid("2026-12-02", 250, "Food")
        assertEquals(75, money().savingsRate)
        assertEquals(75_000L, money().net)
    }

    // The other areas

    @Test fun `an unfinished today does not count against you`() = runBlocking {
        add("waterLogs", "date" to "2026-12-21", "glasses" to 8); add("waterLogs", "date" to NOW, "glasses" to 1)
        assertEquals(8.0, Areas(snap, NOW.plusDays(-6), NOW, NOW).water.average!!, 0.0)
        assertEquals("unless it is all there is", 1.0, Areas(snap, NOW, NOW, NOW).water.average!!, 0.0)
    }

    @Test fun `days without a workout or focus count as zero since the first one`() = runBlocking {
        add("workouts", "date" to "2026-12-20", "type" to "Run", "minutes" to 60, "intensity" to 2)
        assertEquals(30.0, Areas(snap, NOW.plusDays(-6), NOW, NOW).workouts.average!!, 0.0)
    }

    @Test fun `tasks count as on time by their due date`() = runBlocking {
        add("tasks", "title" to "a", "priority" to 1, "dueDate" to "2026-12-20", "doneAt" to at("2026-12-20"))
        add("tasks", "title" to "b", "priority" to 1, "dueDate" to "2026-12-18", "doneAt" to at("2026-12-20"))
        add("tasks", "title" to "c", "priority" to 1, "dueDate" to null, "doneAt" to at("2026-12-20"))
        add("tasks", "title" to "d", "priority" to 1, "dueDate" to "2026-12-01", "doneAt" to null)
        val t = Areas(snap, NOW.plusDays(-6), NOW, NOW).taskFacts
        assertEquals(listOf(3, 2, 1, 1), listOf(t.done, t.dated, t.onTime, t.overdue))
    }

    @Test fun `medicines count the doses that were due`() = runBlocking {
        store.open()
        store.edit { saveMed(null, "D", "", listOf("08:00", "20:00"), "") }
        val id = snap.live("medications").single().id
        store.edit { setTaken(id, "2026-12-21", 0, true); setTaken(id, "2026-12-21", 1, true); setTaken(id, "2026-12-20", 0, true) }
        val m = Areas(snap, "2026-12-20", NOW, NOW).meds.single()
        assertEquals(3 to 4, m.taken to m.due)
        assertEquals(listOf("08:00" to 100, "20:00" to 50), m.times.map { it.first to it.second })
    }

    // Suggestions

    private suspend fun nights(hours: Double, n: Int = 14) =
        repeat(n) { add("sleepLogs", "date" to NOW.plusDays(-1 - it), "bedTime" to "00:30", "wakeTime" to "06:30", "hours" to hours, "quality" to 3) }

    @Test fun `short nights suggest an earlier bedtime`() = runBlocking {
        nights(6.0)
        val t = suggestions(snap, NOW).single { it.area == Area.Sleep }
        assertEquals("Try going to bed around 22:30", t.title)
        assertTrue(t.why, "6 h" in t.why && "8 h" in t.why)
    }

    @Test fun `nothing is suggested from a few days or when all is well`() = runBlocking {
        nights(6.0, 5)
        assertTrue(suggestions(snap, NOW).isEmpty())
        val fine = Store(MemoryPersistence()) { at("2026-06-01") }.also { it.open() }
        fine.edit { repeat(14) { create("sleepLogs", "date" to NOW.plusDays(-1 - it), "bedTime" to "22:30", "wakeTime" to "06:30", "hours" to 8.0, "quality" to 4) } }
        assertTrue(suggestions(fine.snapshot.value!!, NOW).isEmpty())
    }

    @Test fun `a jump in one category without a limit suggests a budget`() = runBlocking {
        paid("2026-10-01", 10, "Food") // logging began before both periods
        repeat(6) { paid("2026-12-0${it + 2}", 500, "Food"); paid("2026-11-0${it + 2}", 200, "Food") }
        assertEquals("Set a limit for Food", suggestions(snap, NOW).single { it.area == Area.Money }.title)
        add("budgets", "category" to "Food", "monthlyLimit" to 900_000L)
        assertTrue(suggestions(snap, NOW).none { it.area == Area.Money })
    }

    @Test fun `spending more than came in is said first`() = runBlocking {
        got("2026-12-01", 1000, "Salary"); paid("2026-12-02", 1500, "Food")
        val t = suggestions(snap, NOW).first()
        assertEquals("More went out than came in", t.title)
        assertTrue(t.why, "₹500" in t.why)
    }

    @Test fun `a pile of late tasks suggests sorting it`() = runBlocking {
        repeat(4) { add("tasks", "title" to "t$it", "priority" to 1, "dueDate" to "2026-12-0${it + 1}", "doneAt" to null) }
        val t = suggestions(snap, NOW).single()
        assertEquals("Tasks", t.open)
        assertTrue(t.title, "4" in t.title)
    }

    @Test fun `a habit that keeps being missed is named`() = runBlocking {
        val h = add("habits", "name" to "Read", "icon" to "Book", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0)
        repeat(6) { add("habitLogs", "habitId" to h.id, "date" to NOW.plusDays(-1 - it * 4), "done" to true) }
        assertEquals("Make Read easier to keep", suggestions(snap, NOW).single { it.area == Area.Habits }.title)
    }

    // Comparing periods

    @Test fun `a period from before the first entry is not compared`() = runBlocking {
        paid("2026-12-10", 100, "Food"); paid("2026-11-20", 100, "Food")
        assertFalse("the first entry is weeks into the earlier period", money().spending.fair)
        paid("2026-10-25", 100, "Food")
        assertTrue(money().spending.fair)
    }

    @Test fun `a rise against a half recorded period suggests nothing`() = runBlocking {
        paid("2026-12-10", 5000, "Food"); paid("2026-11-20", 100, "Food")
        assertTrue(suggestions(snap, NOW).none { it.title == "Set a limit for Food" })
    }

    // The overview

    private fun heads(): Map<Area, Headline> = Areas(snap, NOW.plusDays(-6), NOW, NOW).let { a -> headlines(a, a.before()).associateBy { it.area } }

    @Test fun `each area leads with its key figure`() = runBlocking {
        add("moodLogs", "date" to "2026-12-20", "mood" to 4, "energy" to 3, "tags" to emptyList<String>())
        add("moodLogs", "date" to "2026-12-12", "mood" to 3, "energy" to 3, "tags" to emptyList<String>())
        paid("2026-12-20", 300, "Food"); got("2026-12-20", 1000, "Salary")
        val h = heads()
        assertEquals("4.0 / 5", h.getValue(Area.Mood).value)
        assertEquals("Up 1.0 vs previous", h.getValue(Area.Mood).note)
        assertEquals("₹300 out", h.getValue(Area.Money).value)
        assertEquals("₹1,000 in", h.getValue(Area.Money).note)
        assertEquals("Nothing yet", h.getValue(Area.Sleep).value)
        assertFalse("not used, so not listed", Area.Medicines in h)
    }

    @Test fun `counts are compared only with a period that was fully logged`() = runBlocking {
        add("workouts", "date" to "2026-12-20", "type" to "Run", "minutes" to 60, "intensity" to 2)
        assertEquals("1 h", heads().getValue(Area.Workouts).value)
        assertEquals("1 workout", heads().getValue(Area.Workouts).note)
        add("workouts", "date" to "2026-12-01", "type" to "Run", "minutes" to 30, "intensity" to 2)
        add("workouts", "date" to "2026-12-12", "type" to "Run", "minutes" to 30, "intensity" to 2)
        assertEquals("1 workout. Up 30 m vs previous", heads().getValue(Area.Workouts).note)
    }

    @Test fun `last year is compared only when it was logged from its start`() = runBlocking {
        got("2025-10-01", 1000, "Salary"); got("2026-02-01", 1000, "Salary")
        assertNull(money().lastYearSoFar)
        got("2025-01-15", 500, "Salary")
        assertEquals(150_000L, money().lastYearSoFar)
    }

    @Test fun `rent does not make its day the day you spend most`() = runBlocking {
        paid("2026-12-03", 18000, "Bills", newId()); paid("2026-12-03", 50, "Food"); paid("2026-12-10", 200, "Food")
        val s = money().spending
        assertEquals("2026-12-10" to 20_000L, s.biggestDay)
        assertEquals(20_000.0, s.study.high!!.second, 0.0)
        assertEquals("the total still has it", 1_825_000L, s.total)
    }

    @Test fun `weekdays that tie are not singled out`() {
        // Three weeks from a Tuesday: only the first day of each has anything.
        val s = Study((0 until 21).map { "2026-12-01".plusDays(it) to if (it % 7 == 0) 5.0 else 0.0 })
        assertEquals(2, s.best)
        assertNull("six days share the lowest", s.worst)
    }

    @Test fun `the overview leaves out an unfinished today, as the habits page does`() = runBlocking {
        val h = add("habits", "name" to "Read", "icon" to "BookOpen", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0)
        for (i in 1..6) add("habitLogs", "habitId" to h.id, "date" to NOW.plusDays(-i), "done" to true)
        assertEquals("100% done", heads().getValue(Area.Habits).value)
    }

    @Test fun `a day is marked complete once, and only when it was seen unfinished`() {
        val m = DayMoment()
        assertFalse("opened already finished", m.seen("2026-12-20", true))
        assertFalse(m.seen("2026-12-21", false))
        assertTrue(m.seen("2026-12-21", true))
        assertFalse(m.seen("2026-12-21", false))
        assertFalse("un-ticked and ticked again", m.seen("2026-12-21", true))
        assertFalse(m.seen("2026-12-22", false))
        assertTrue("the next day has its own", m.seen("2026-12-22", true))
    }

    @Test fun `a small share is not called nothing`() {
        assertEquals("under 1%", shareText(0, 2700))
        assertEquals("0%", shareText(0, 0))
        assertEquals("13%", shareText(13, 88200))
    }
}
