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

    @Test fun `a first month that began late is not a full month`() = runBlocking {
        got("2026-10-31", 50_000, "Salary"); paid("2026-10-25", 3_000, "Food")
        got("2026-11-30", 50_000, "Salary"); paid("2026-11-10", 45_000, "Food")
        val m = money()
        assertEquals(listOf("2026-11"), m.finished.map { it.month })
        assertNull("one full month is not enough to call usual", m.usualIncome)
        assertEquals("it is still shown", "2026-10", m.months.first().month)
    }

    @Test fun `a full month without income counts in what a month keeps`() = runBlocking {
        got("2026-09-01", 1000, "Salary"); got("2026-11-01", 1000, "Salary"); paid("2026-10-05", 300, "Food")
        assertEquals(listOf(100_000L, -30_000L, 100_000L), money().finished.map { it.kept })
    }

    @Test fun `all of it is said only when it is`() = runBlocking {
        got("2026-12-01", 50_000, "Salary")
        assertTrue("All of it came from Salary." in money().incomeNotes)
        got("2026-12-05", 100, "Interest")
        assertTrue(money().incomeNotes.toString(), "Almost all of it came from Salary." in money().incomeNotes)
    }

    // Spending

    @Test fun `one odd purchase does not name a weekday`() = runBlocking {
        for (i in 0..29) paid(NOW.plusDays(-i), 200, "Food")
        paid("2026-12-11", 6000, "Phone") // a Friday
        assertNull(money().spending.study.best)
    }

    @Test fun `rent still to come this month is part of where a budget is heading`() = runBlocking {
        add("budgets", "category" to "Bills", "monthlyLimit" to 1_200_000L)
        val r = add("recurringExpenses", "amount" to 1_000_000L, "category" to "Bills", "note" to "Rent", "dayOfMonth" to 25, "startMonth" to "2026-12", "active" to true)
        repeat(10) { paid("2026-12-${"%02d".format(it + 1)}", 300, "Bills") }
        fun pace() = MoneyStudy(snap, "2026-11-11", "2026-12-10").budgets.single()
        assertEquals(1_930_000L, pace().projected)
        assertTrue(pace().over)
        store.edit { update("recurringExpenses", r.id, "active" to false) }
        assertEquals(930_000L, pace().projected)
    }

    @Test fun `one big payment is not a daily pace`() = runBlocking {
        add("budgets", "category" to "Bills", "monthlyLimit" to 2_000_000L)
        paid("2026-12-02", 18_000, "Bills")
        assertEquals(1_800_000L, MoneyStudy(snap, "2026-11-04", "2026-12-03").budgets.single().projected)
    }

    @Test fun `slowing down is not advised in the first days of a month`() = runBlocking {
        add("budgets", "category" to "Food", "monthlyLimit" to 800_000L)
        paid("2026-12-03", 2_500, "Food"); paid("2026-12-04", 1_000, "Food")
        fun tips(day: DateKey) = suggestions(snap, day).map { it.title }
        assertTrue("Slow down on Food" !in tips("2026-12-05"))
        paid("2026-12-09", 1_500, "Food")
        assertTrue("Slow down on Food" in tips("2026-12-10"))
    }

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

    @Test fun `the usual cycle is the one the Cycle screen goes by`() = runBlocking {
        var start = NOW.plusDays(-6 * 35 - 6 * 28 - 5)
        val starts = buildList { add(start); repeat(6) { start = start.plusDays(35); add(start) }; repeat(6) { start = start.plusDays(28); add(start) } }
        for (d in starts) for (i in 0..3) add("periodLogs", "date" to d.plusDays(i), "flow" to "medium", "symptoms" to emptyList<String>())
        store.edit { setSettings(settings.with("cycleTracking" to true)) }
        val a = Areas(snap, NOW.plusDays(-6), NOW, NOW)
        assertEquals(12, a.cycles.size)
        assertEquals(28, a.usualCycle)
    }

    @Test fun `the best weekday needs more than one good day`() {
        val days = (1..90).associate { NOW.plusDays(-it) to (if (NOW.plusDays(-it).weekday() == 3) 0.9 else 0.5) as Double? }
        assertEquals(3, bestWeekday(days, NOW))
        assertNull(bestWeekday(days.filterKeys { it >= NOW.plusDays(-7) }, NOW))
        assertNull("today is not over", bestWeekday(mapOf(NOW to 1.0), NOW))
    }

    @Test fun `a night and its naps add up as they do on the web`() = runBlocking {
        add("sleepLogs", "date" to "2026-12-21", "bedTime" to "23:00", "wakeTime" to "05:20", "hours" to 6.33, "quality" to 3)
        repeat(2) { add("naps", "date" to "2026-12-21", "minutes" to 20) }
        assertEquals(7.0, Areas(snap, NOW.plusDays(-6), NOW, NOW).sleep.average!!, 0.0)
        assertEquals(7.0, dayFacts(snap, NOW.plusDays(-6), NOW).single().sleepHours!!, 0.0)
    }

    @Test fun `a habit counts once a day, however many devices ticked it`() = runBlocking {
        val (read, walk) = listOf("Read", "Walk").map { add("habits", "name" to it, "icon" to "BookOpen", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0) }
        for ((h, date) in listOf(read to "2026-12-20", read to "2026-12-20", walk to "2026-12-20", read to "2026-12-21")) add("habitLogs", "habitId" to h.id, "date" to date, "done" to true)
        assertEquals(listOf(2, 1), dayFacts(snap, NOW.plusDays(-6), NOW).map { it.habitsDone })
    }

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
        assertEquals(listOf("08:00" to 100, "20:00" to 50), m.times.map { it.time to it.percent })
    }

    // Suggestions

    private suspend fun nights(hours: Double, n: Int = 14) =
        repeat(n) { add("sleepLogs", "date" to NOW.plusDays(-1 - it), "bedTime" to "00:30", "wakeTime" to "06:30", "hours" to hours, "quality" to 3) }

    @Test fun `short nights suggest an earlier bedtime`() = runBlocking {
        nights(6.0)
        val t = suggestions(snap, NOW).single { it.area == Area.Sleep }
        assertEquals("a first step, not the whole way", "Try going to bed around 00:00", t.title)
        assertTrue(t.why, "6 h" in t.why && "8 h" in t.why)
        assertEquals("6 h, goal 8 h", t.fact)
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
        val t = suggestions(snap, NOW).single { it.area == Area.Money }
        assertEquals("Set a limit for Food", t.title)
        assertEquals("₹1,800 more", t.fact)
        assertTrue(t.why, "₹1,800 more" in t.why && "no limit" in t.why)
        add("budgets", "category" to "Food", "monthlyLimit" to 900_000L)
        assertTrue(suggestions(snap, NOW).none { it.area == Area.Money })
    }

    @Test fun `spending more than came in is said first`() = runBlocking {
        got("2026-12-01", 1000, "Salary"); paid("2026-12-02", 1500, "Food")
        val t = suggestions(snap, NOW).first()
        assertEquals("More went out than came in", t.title)
        assertTrue(t.why, "₹500" in t.why)
        assertEquals("₹500 short", t.fact)
    }

    @Test fun `a salary just outside the last thirty days is not a shortfall`() = runBlocking {
        for (m in 9..12) got("2026-${"%02d".format(m)}-01", 50_000, "Salary")
        for (m in 9..12) paid("2026-${"%02d".format(m)}-05", 45_000, "Food")
        got("2026-12-15", 120, "Interest")
        fun short(day: DateKey) = suggestions(snap, day).any { it.title == "More went out than came in" }
        assertFalse(short("2026-12-31"))
    }

    @Test fun `one slow month end after a good month is not a shortfall`() = runBlocking {
        got("2026-11-01", 50_000, "Salary"); paid("2026-11-05", 45_000, "Food")
        got("2026-12-01", 50_000, "Salary"); paid("2026-12-05", 45_000, "Food")
        got("2026-12-15", 3_800, "Freelance")
        assertTrue(suggestions(snap, "2026-12-31").none { it.title == "More went out than came in" })
        // Two short months running are one.
        paid("2026-11-06", 20_000, "Travel"); paid("2026-12-06", 20_000, "Travel")
        assertTrue(suggestions(snap, NOW).any { it.title == "More went out than came in" })
    }

    @Test fun `tips do not ask for reminders that are already on`() = runBlocking {
        store.open()
        store.edit {
            saveMed(null, "D", "", listOf("09:00"), "")
            val id = live("medications").single().id
            // Added long ago, ticked on every second day.
            for (i in 1..28 step 2) setTaken(id, NOW.plusDays(-i), 0, true)
            for (i in 1..14) create("waterLogs", "date" to NOW.plusDays(-i), "glasses" to 2)
        }
        fun tip(a: Area) = suggestions(snap, NOW).singleOrNull { it.area == a }
        assertEquals("what is known is ticks, not doses taken", "Remember the 09:00 dose", tip(Area.Medicines)!!.title)
        assertTrue(tip(Area.Medicines)!!.fact, Regex("\\d+% ticked").matches(tip(Area.Medicines)!!.fact))
        assertEquals("Medicines", tip(Area.Medicines)!!.open)
        assertEquals("Turn on water reminders", tip(Area.Water)!!.title)
        assertEquals("0 days at goal", tip(Area.Water)!!.fact)
        store.edit { setSettings(settings.with("medicineReminders" to false).withReminder(WATER_REMINDER, "enabled" to true)) }
        assertEquals("there is one switch for every dose", "Turn on medicine reminders", tip(Area.Medicines)!!.title)
        assertNull(tip(Area.Water))
    }

    @Test fun `two weeks of workouts are not compared with two before them`() = runBlocking {
        for (i in listOf(14, 13, 12, 11, 10)) add("workouts", "date" to NOW.plusDays(-i), "type" to "Run", "minutes" to 40, "intensity" to 2)
        add("workouts", "date" to NOW.plusDays(-3), "type" to "Run", "minutes" to 30, "intensity" to 2)
        assertTrue(suggestions(snap, NOW).none { it.area == Area.Workouts })
    }

    @Test fun `a late payer is asked about, and the advice on spending is marked`() = runBlocking {
        for (d in listOf("2026-09-15", "2026-10-15", "2026-11-15")) got(d, 1000, "Rent received")
        val t = suggestions(snap, NOW).single { it.area == Area.Money }
        assertEquals("Rent received has not come in yet", t.title)
        assertFalse(t.spending)
        assertTrue(t.why, "15 December" in t.why)
        assertEquals("Expected 15 Dec", t.fact)
        add("budgets", "category" to "Food", "monthlyLimit" to 1000L); paid("2026-12-10", 100, "Food")
        val over = suggestions(snap, NOW).single { "over its limit" in it.title }
        assertTrue(over.spending)
        assertEquals("₹90 over", over.fact)
    }

    @Test fun `a pile of late tasks suggests sorting it`() = runBlocking {
        repeat(4) { add("tasks", "title" to "t$it", "priority" to 1, "dueDate" to "2026-12-0${it + 1}", "doneAt" to null) }
        val t = suggestions(snap, NOW).single()
        assertEquals("Tasks", t.open)
        assertTrue(t.title, "4" in t.title)
        assertEquals("the number is in the title already", "", t.fact)
    }

    @Test fun `a budget says what is spent, and only the reason says where it is heading`() = runBlocking {
        add("budgets", "category" to "Food", "monthlyLimit" to 800_000L)
        for (d in 1..22) paid("2026-12-${"%02d".format(d)}", 300, "Food")
        val t = suggestions(snap, NOW).single { it.area == Area.Money }
        assertEquals("Slow down on Food", t.title)
        assertEquals("82% of limit", t.fact)
        assertTrue(t.why, "₹6,600 of ₹8,000" in t.why && "₹9,300" in t.why)
    }

    @Test fun `a limit that only a coming payment passes is not blamed on the pace`() = runBlocking {
        add("budgets", "category" to "Bills", "monthlyLimit" to 1_000_000L)
        paid("2026-12-05", 1000, "Bills"); paid("2026-12-09", 1000, "Bills")
        add("recurringExpenses", "amount" to 900_000L, "category" to "Bills", "note" to "Rent", "dayOfMonth" to 28, "startMonth" to "2026-12", "active" to true)
        val t = suggestions(snap, NOW).single { it.spending }
        assertEquals("Bills is heading over its limit", t.title)
        assertEquals("₹9,000 still to come", t.fact)
        assertEquals("₹2,000 of ₹10,000 spent so far, and ₹9,000 of repeating payments still to come.", t.why)
        paid("2026-12-10", 2000, "Food"); paid("2026-12-15", 2000, "Food"); paid("2026-12-20", 3400, "Food")
        add("budgets", "category" to "Food", "monthlyLimit" to 1_050_000L)
        add("recurringExpenses", "amount" to 20_000L, "category" to "Food", "note" to "Milk", "dayOfMonth" to 28, "startMonth" to "2026-12", "active" to true)
        store.edit { remove("budgets", live("budgets").single { it.str("category") == "Bills" }.id) }
        val slow = suggestions(snap, NOW).single { it.spending }
        assertEquals("a small payment is not blamed for the pace", "Slow down on Food", slow.title)
        assertEquals("₹7,400 of ₹10,500 spent so far. At this pace, with ₹200 of repeating payments still to come, the month ends near ₹10,627.", slow.why)
    }

    @Test fun `a gap of a few paise is not called nothing`() = runBlocking {
        add("budgets", "category" to "Food", "monthlyLimit" to 10_000L)
        add("expenses", "date" to "2026-12-10", "amount" to 10_040L, "category" to "Food")
        assertEquals("₹0.40 over", suggestions(snap, NOW).single { it.spending }.fact)
    }

    @Test fun `repeating payments take the same share here as on the income page`() = runBlocking {
        for (m in 9..11) got("2026-${"%02d".format(m)}-01", 30_000, "Salary")
        add("recurringExpenses", "amount" to 2_000_000L, "category" to "Bills", "note" to "Rent", "dayOfMonth" to 5, "startMonth" to "2026-09", "active" to true)
        val t = suggestions(snap, NOW).single { it.title == "Check your repeating payments" }
        assertEquals("67% of income", t.fact)
        assertTrue(money().incomeNotes.any { "67%" in it })
    }

    @Test fun `the first aim for steps is always above what is walked`() = runBlocking {
        for (i in 1..14) add("stepLogs", "date" to NOW.plusDays(-i), "steps" to 1000, "source" to "manual")
        assertEquals("Aim for 1,500 steps first", suggestions(snap, NOW).single { it.area == Area.Steps }.title)
        store.edit { setSettings(settings.with("stepsGoal" to 1500)) }
        assertTrue("the goal itself is no nearer goal", suggestions(snap, NOW).none { it.area == Area.Steps })
    }

    @Test fun `a habit picked up again today is not called undone`() = runBlocking {
        val h = add("habits", "name" to "Draw", "icon" to "Book", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0)
        fun tip() = suggestions(snap, NOW).singleOrNull { it.area == Area.Habits }?.title
        assertEquals("Make Draw smaller, or archive it", tip())
        add("habitLogs", "habitId" to h.id, "date" to NOW, "done" to true)
        assertNull(tip())
    }

    @Test fun `one task on time is said in the singular`() = runBlocking {
        fun at(day: DateKey) = day.date().atTime(12, 0).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
        for (i in 1..8) add("tasks", "title" to "t$i", "priority" to 1, "dueDate" to "2026-12-05", "doneAt" to at(if (i == 1) "2026-12-04" else "2026-12-08"))
        val t = suggestions(snap, NOW).single { it.area == Area.Tasks }
        assertEquals("1 of 8 on time", t.fact)
        assertTrue(t.why, "1 was done by its day" in t.why)
    }

    @Test fun `a dose time added later is due from then on`() = runBlocking {
        var now: DateKey = "2026-06-01"
        val s = Store(MemoryPersistence()) { at(now) }.also { it.open() }
        s.edit { saveMed(null, "D", "", listOf("09:00"), "") }
        val id = s.snapshot.value!!.live("medications").single().id
        s.edit { for (i in 1..40) setTaken(id, NOW.plusDays(-i), 0, true) }
        fun doses() = Areas(s.snapshot.value!!, NOW.plusDays(-29), NOW, NOW).meds.single().times.map { Triple(it.time, it.taken, it.due) }
        fun tip() = suggestions(s.snapshot.value!!, NOW).singleOrNull { it.area == Area.Medicines }
        now = NOW.plusDays(-15)
        s.edit { saveMed(id, "D", "", listOf("09:00", "21:00"), "") }
        assertEquals("never ticked, so due from the day it was added", listOf(Triple("09:00", 29, 29), Triple("21:00", 0, 15)), doses())
        assertEquals("The 21:00 dose of D was ticked on 0 of 15 days.", tip()!!.why)
        s.edit { for (i in 1..15) setTaken(id, NOW.plusDays(-i), 1, true) }
        assertEquals(Triple("21:00", 15, 15), doses().last())
        assertNull(tip())
        now = NOW
        s.edit { saveMed(id, "D", "", listOf("09:00", "15:00", "21:00"), "") }
        assertEquals("added today, so not due before", listOf("09:00", "21:00"), doses().map { it.first })
        assertNull(tip())
        val strip = medStrip(s.snapshot.value!!, s.snapshot.value!!.live("medications").single(), NOW, 12 * 60)
        assertEquals("the strip on Medicines counts the same doses", 29 + 15, strip.dropLast(1).sumOf { it.due })
    }

    @Test fun `only its times change what a medicine was due`() = runBlocking {
        var now: DateKey = "2026-06-01"
        val s = Store(MemoryPersistence()) { at(now) }.also { it.open() }
        s.edit { saveMed(null, "D", "", listOf("08:00", "20:00"), "") }
        val id = s.snapshot.value!!.live("medications").single().id
        s.edit { for (i in 1..40) setTaken(id, NOW.plusDays(-i), 0, true) }
        fun doses() = Areas(s.snapshot.value!!, NOW.plusDays(-29), NOW, NOW).meds.singleOrNull()?.times.orEmpty().map { Triple(it.time, it.taken, it.due) }
        val missed = listOf(Triple("08:00", 29, 29), Triple("20:00", 0, 29))
        assertEquals(missed, doses())
        now = NOW
        s.edit { update("medications", id, "order" to 7) }
        s.edit { saveMed(id, "D3", "", listOf("08:00", "20:00"), "With food") }
        assertEquals("a new name or place hides no missed dose", missed, doses())
        s.edit { saveMed(id, "D3", "", listOf("08:00", "20:30"), "") }
        assertEquals("a moved time is the same dose", listOf(missed[0], Triple("20:30", 0, 29)), doses())
        s.edit { saveMed(id, "D3", "", listOf("07:00", "12:00", "21:00"), "") }
        assertEquals("all new today, so none was missed", emptyList<Any>(), doses())
    }

    @Test fun `a pattern shows the number of its own sentence`() = runBlocking {
        val found = Finding("workout:mood", "On days you worked out, your mood was 1.0 higher.", 2.0, Group("", 5, ""), Group("", 5, ""), more = true, by = 1.0)
        store.open()
        val t = suggestions(snap, NOW, listOf(found)).single()
        assertEquals("Mood 1.0 higher", t.fact)
        assertTrue(t.why, "90 days" in t.why)
    }

    @Test fun `a habit that keeps being missed is named`() = runBlocking {
        val h = add("habits", "name" to "Read", "icon" to "Book", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0)
        repeat(6) { add("habitLogs", "habitId" to h.id, "date" to NOW.plusDays(-1 - it * 4), "done" to true) }
        assertEquals("Make Read easier to keep", suggestions(snap, NOW).single { it.area == Area.Habits }.title)
        // One given up altogether does not hide it.
        val gone = add("habits", "name" to "Draw", "icon" to "Book", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 1)
        assertEquals("Make Read easier to keep", suggestions(snap, NOW).single { it.area == Area.Habits }.title)
        store.edit { remove("habits", h.id) }
        assertEquals("Make Draw smaller, or archive it", suggestions(snap, NOW).single { it.area == Area.Habits }.title)
        assertEquals(0, Areas(snap, NOW.plusDays(-29), NOW, NOW).habitRates.single { it.habit.id == gone.id }.now)
    }

    @Test fun `a paused habit stays listed, last, without a rate`() = runBlocking {
        val h = add("habits", "name" to "Read", "icon" to "Book", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0)
        for (i in 8..13) add("habitLogs", "habitId" to h.id, "date" to NOW.plusDays(-i), "done" to true)
        add("pauses", "from" to NOW.plusDays(-6), "until" to NOW)
        val r = Areas(snap, NOW.plusDays(-6), NOW, NOW).habitRates.single()
        assertNull(r.now)
        assertNotNull(r.before)
    }

    // Comparing periods

    @Test fun `a period from before the first entry is not compared`() = runBlocking {
        paid("2026-12-10", 100, "Food"); paid("2026-11-20", 100, "Food")
        assertFalse("the first entry is weeks into the earlier period", money().spending.fair)
        paid("2026-10-25", 100, "Food")
        assertTrue(money().spending.fair)
    }

    @Test fun `a steady spender who began within the earlier period is not told of a rise`() = runBlocking {
        for (i in 0..53) paid(NOW.plusDays(-i), 500, "Food")
        assertFalse(money().spending.fair)
        assertTrue(suggestions(snap, NOW).none { it.area == Area.Money })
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
