package com.dailytracker.nativeapp

import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Rules behind Weight, Medicines, Cycle, Trends and Focus. */
class TrackersTest {
    private var now = at("2026-12-01")
    private val store = Store(MemoryPersistence()) { now }
    private val snap get() = store.snapshot.value!!
    private suspend fun add(table: String, vararg f: Pair<String, Any?>): Row { now++; return store.edit { create(table, *f) } }
    private suspend fun weigh(date: DateKey, kg: Double, vararg f: Pair<String, Any?>) = add("weightLogs", "date" to date, "weightKg" to kg, *f)
    private val weights get() = dailyWeights(snap.live("weightLogs"))

    // Weight

    @Test fun `the latest weigh-in of a day is the day's weight`() = runBlocking {
        weigh(DAY, 72.0, "time" to "20:00"); weigh(DAY, 71.0, "time" to "08:00"); weigh("2026-12-20", 73.0); weigh("2026-12-20", 74.0)
        assertEquals(listOf("2026-12-20" to 74.0, DAY to 72.0), weights.map { it.date to it.kg })
    }

    @Test fun `the average covers seven calendar days, not seven entries`() {
        val days = listOf(DayWeight("2026-12-01", 70.0), DayWeight("2026-12-07", 72.0), DayWeight("2026-12-08", 74.0))
        assertEquals(listOf(70.0, 71.0, 73.0), movingAverage(days))
    }

    @Test fun `change compares with about a week ago, never a stale entry`() {
        val today = DayWeight(DAY, 70.0)
        assertEquals(-2.0, weekChange(listOf(DayWeight("2026-12-13", 72.0), today), DAY)!!, 1e-9)
        assertNull(weekChange(listOf(DayWeight("2026-12-07", 72.0), today), DAY))
        assertNull(weekChange(listOf(DayWeight("2026-12-18", 72.0), today), DAY))
        assertNull(weekChange(emptyList(), DAY))
    }

    @Test fun `weigh-ins can be changed for two days`() {
        assertEquals(listOf(false, true, true, false), listOf("2026-12-19", "2026-12-20", DAY, "2026-12-23").map { canEditWeight(it, DAY) })
    }

    @Test fun `weights are read in the chosen unit and typos refused`() {
        assertEquals(72.5, parseWeight("72,5", "kg")!!, 0.0)
        assertEquals(72.5, parseWeight(" 72.5 kg", "kg")!!, 0.0)
        assertEquals(72.575, parseWeight("160", "lb")!!, 0.0)
        for (bad in listOf("", "abc", "-70", "7.25", "725", "1,234.5")) assertNull(bad, parseWeight(bad, "kg"))
    }

    @Test fun `a weight typed in pounds shows back the same`() {
        assertEquals("160.0 lb", weightText(parseWeight("160", "lb")!!, "lb"))
        assertEquals("+0.4 kg", weightDelta(0.4, "kg"))
        assertEquals("-1.2 kg", weightDelta(-1.2, "kg"))
        assertEquals("0.0 kg", weightDelta(-0.04, "kg"))
    }

    // Medicines

    private suspend fun med(name: String = "Iron", vararg times: String = arrayOf("09:00", "21:00")): Row {
        store.edit { saveMed(null, name, " 5 mg ", times.toList(), "") }
        return snap.live("medications").last()
    }
    private fun doses(date: DateKey = DAY, minutes: Int = 12 * 60) = dosesFor(snap, date, DAY, minutes)

    @Test fun `medicine times are sorted and unique`() = runBlocking {
        val m = med("Iron", "21:00", "09:00", "21:00")
        assertEquals(listOf("09:00", "21:00"), doses().map { it.time })
        assertEquals("5 mg", m.str("dose"))
        assertNull(m["note"])
    }

    @Test fun `a dose is late once its time has passed`() = runBlocking {
        med()
        assertEquals(listOf(true, false), doses().map { it.overdue })
        assertEquals(listOf(true, true), doses("2026-12-21").map { it.overdue })
        assertEquals("not before it was added", emptyList<Dose>(), doses("2026-11-30"))
    }

    @Test fun `ticking a dose off and on keeps one log`() = runBlocking {
        val m = med()
        store.edit { setTaken(m.id, DAY, 0, true) }
        assertEquals(listOf(true, false), doses().map { it.taken })
        assertFalse(doses()[0].overdue)
        store.edit { setTaken(m.id, DAY, 0, false); setTaken(m.id, DAY, 1, false) }
        assertEquals(1, snap.live("medLogs").size)
    }

    @Test fun `logs follow their time when times change`() = runBlocking {
        val m = med()
        store.edit { setTaken(m.id, DAY, 0, true) }
        store.edit { saveMed(m.id, "Iron", "", listOf("07:00", "09:00", "21:00"), "") }
        assertEquals("09:00", doses().single { it.taken }.time)
        assertNull("dose cleared", snap.live("medications").single()["dose"])
        store.edit { saveMed(m.id, "Iron", "", listOf("07:00", "09:30", "21:00"), "") }
        assertEquals("09:30", doses().single { it.taken }.time)
        store.edit { saveMed(m.id, "Iron", "", listOf("07:00", "21:00"), "") }
        assertTrue("a removed time counts for no other", doses().none { it.taken })
    }

    @Test fun `the strip counts doses that have come due or were taken early`() = runBlocking {
        now = at("2026-12-21")
        val m = med()
        store.edit { setTaken(m.id, "2026-12-21", 0, true); setTaken(m.id, DAY, 1, true) }
        val strip = medStrip(snap, snap.live("medications").single(), DAY, 12 * 60)
        assertEquals(30, strip.size)
        assertEquals(listOf(0 to 0, 1 to 2, 1 to 2), strip.takeLast(3).map { it.taken to it.due })
    }

    @Test fun `another dose is offered a free time`() {
        assertEquals("13:00", nextTimeIdea(listOf("09:00")))
        assertEquals("09:00", nextTimeIdea(emptyList()))
    }

    // Cycle

    private suspend fun bleed(vararg days: DateKey, flow: String = "medium") =
        days.forEach { add("periodLogs", "date" to it, "flow" to flow, "symptoms" to emptyList<String>()) }
    private fun cycle(today: DateKey = DAY) = Cycle(snap.live("periodLogs"), today)

    @Test fun `one empty day does not split a period, two do`() = runBlocking {
        bleed("2026-12-01", "2026-12-03", "2026-12-06")
        assertEquals(listOf(3, 1), cycle().periods.map { it.length })
    }

    @Test fun `spotting alone is not a period`() = runBlocking {
        bleed("2026-12-10", flow = "spotting")
        assertTrue(cycle().periods.isEmpty())
        assertNull(cycle().next)
        assertNull(cycle().phrase)
    }

    @Test fun `a typical cycle is assumed until two are logged`() = runBlocking {
        bleed("2026-12-01", "2026-12-02")
        val c = cycle()
        assertEquals(28, c.length); assertEquals(0, c.used); assertEquals(22, c.day)
        assertEquals("2026-12-29", c.next); assertEquals(3, c.spread)
        assertEquals("Next period in ~7 days", c.phrase)
    }

    @Test fun `own cycles set the length and how sure the guess is`() = runBlocking {
        bleed("2026-10-01", "2026-10-31", "2026-12-04") // 30 and 34 days
        val c = cycle()
        assertEquals(32, c.length); assertEquals(2, c.used); assertEquals(2, c.spread)
        assertEquals("2027-01-05", c.next)
    }

    @Test fun `a missed log is not taken for a long cycle`() = runBlocking {
        bleed("2026-06-01", "2026-10-06", "2026-11-05", "2026-12-05")
        assertEquals(30, cycle().length)
    }

    @Test fun `late, due and out of date are said plainly`() = runBlocking {
        bleed("2026-12-01")
        assertEquals("Next period expected today", cycle("2026-12-29").phrase)
        assertEquals("Period may be ~1 day late", cycle("2026-12-30").phrase)
        val old = cycle("2027-03-15")
        assertTrue(old.stale); assertNull(old.day); assertNull(old.next); assertTrue(old.periodDays.isEmpty())
    }

    @Test fun `the calendar estimates three cycles from today on`() = runBlocking {
        bleed("2026-12-01", "2026-12-02", "2026-12-03")
        val c = cycle()
        assertEquals(9, c.periodDays.size)
        assertTrue("2026-12-29" in c.periodDays && "2026-12-31" in c.periodDays && "2027-01-01" !in c.periodDays)
        assertEquals(setOf("2027-01-12", "2027-02-09"), c.ovulationDays)
        assertTrue("2027-01-07" in c.fertileDays && "2027-01-13" in c.fertileDays && "2027-01-14" !in c.fertileDays)
    }

    // Trends

    private fun trends(from: DateKey = "2026-12-16", to: DateKey = DAY) = Trends(snap, from, to)

    @Test fun `averages use only the days logged in range`() = runBlocking {
        add("moodLogs", "date" to DAY, "mood" to 4, "energy" to 3, "tags" to emptyList<String>())
        add("moodLogs", "date" to "2026-12-20", "mood" to 2, "energy" to 3, "tags" to emptyList<String>())
        add("moodLogs", "date" to "2026-12-15", "mood" to 1, "energy" to 3, "tags" to emptyList<String>())
        assertEquals(3.0, trends().mood!!, 0.0)
        assertEquals(1.0, trends().before().mood!!, 0.0)
        assertNull(trends().sleep)
    }

    @Test fun `the previous period is as long and ends the day before`() = runBlocking {
        store.open()
        assertEquals("2026-12-09" to "2026-12-15", trends().before().let { it.from to it.to })
    }

    @Test fun `a night counts its naps`() = runBlocking {
        add("sleepLogs", "date" to DAY, "bedTime" to "23:00", "wakeTime" to "06:00", "hours" to 7, "quality" to 3)
        add("naps", "date" to DAY, "minutes" to 30); add("naps", "date" to "2026-12-20", "minutes" to 30)
        assertEquals("a nap alone is not a night", 7.5, trends().sleep!!, 0.0)
    }

    @Test fun `a day's score is the mean of what was logged`() = runBlocking {
        val h = add("habits", "name" to "A", "icon" to "Sun", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0)
        add("habits", "name" to "B", "icon" to "Sun", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 1)
        add("habitLogs", "habitId" to h.id, "date" to DAY, "done" to true)
        add("waterLogs", "date" to DAY, "glasses" to 12)
        assertEquals(0.75, trends().score(DAY)!!, 1e-9)
        assertEquals(0.5, trends().habitShare(DAY)!!, 0.0)
        add("pauses", "from" to "2026-12-01", "until" to "2026-12-21")
        assertNull("a paused day is not a zero", trends().score("2026-12-21"))
    }

    @Test fun `the review reads plainly`() = runBlocking {
        store.open()
        assertEquals(1, trends().review().size)
        add("sleepLogs", "date" to DAY, "bedTime" to "23:00", "wakeTime" to "06:30", "hours" to 7.5, "quality" to 3)
        add("workouts", "date" to DAY, "type" to "Run", "minutes" to 30, "intensity" to 2)
        add("expenses", "date" to DAY, "amount" to 1250, "category" to "Food")
        assertEquals(listOf("You slept 7.5 h on average, 0.5 h under your goal.", "You logged 1 workout.", "You spent ₹12.50."), trends().review())
    }

    @Test fun `tags need three days with and one without`() = runBlocking {
        for ((d, m) in listOf("01" to 5, "02" to 5, "03" to 4)) add("moodLogs", "date" to "2026-12-$d", "mood" to m, "energy" to 3, "tags" to listOf("outdoors"))
        assertTrue(tagImpacts(snap.live("moodLogs")).isEmpty())
        add("moodLogs", "date" to "2026-12-04", "mood" to 2, "energy" to 3, "tags" to listOf("work"))
        val t = tagImpacts(snap.live("moodLogs")).single()
        assertEquals("outdoors", t.tag); assertEquals(14 / 3.0 - 2, t.diff, 1e-9)
    }

    @Test fun `a water streak survives an unfinished today`() = runBlocking {
        for ((d, g) in listOf("2026-12-19" to 3, "2026-12-20" to 8, "2026-12-21" to 9, DAY to 2)) add("waterLogs", "date" to d, "glasses" to g)
        assertEquals(2, waterStreak(snap.live("waterLogs"), 8, DAY))
    }

    @Test fun `workout minutes add up by week`() = runBlocking {
        for ((d, m) in listOf("2026-12-20" to 10, "2026-12-21" to 20, DAY to 30)) add("workouts", "date" to d, "type" to "Run", "minutes" to m, "intensity" to 2)
        assertEquals(mapOf("2026-12-14" to 10, "2026-12-21" to 50), workoutWeeks(snap.live("workouts"), 1))
    }

    @Test fun `change is put in words`() {
        val one = { d: Double -> "%.1f".format(d) }
        assertEquals("Up 0.5 vs previous", change(3.5, 3.0, one))
        assertEquals("No change vs previous", change(3.01, 3.0, one))
        assertEquals("First this period", change(2.0, 0.0, one))
        assertNull(change(null, 3.0, one)); assertNull(change(3.0, null, one)); assertNull(change(0.0, 0.0, one))
    }

    // Focus

    private val min = 60_000L

    @Test fun `pausing stops the clock and resuming goes on`() {
        val t = startFocus(25, 0).pause(10 * min)
        assertEquals(15 * min, t.remaining(100 * min))
        assertNull(t.endsAt)
        val r = t.resume(100 * min)
        assertEquals(115 * min, r.endsAt)
        assertFalse(r.finished(114 * min)); assertTrue(r.finished(115 * min))
        assertEquals(0L, r.remaining(500 * min))
    }

    @Test fun `stopping early logs whole minutes, breaks log none`() {
        assertEquals(0, startFocus(25, 0).minutes(59_000))
        assertEquals(7, startFocus(25, 0).minutes(7 * min + 59_000))
        assertEquals(0, startFocus(5, 0, onBreak = true).minutes(3 * min))
    }

    @Test fun `five more minutes, up to ten hours`() {
        assertEquals(30 * min, startFocus(25, 0).addFive().remaining(0))
        assertEquals(600 * min, startFocus(598, 0).addFive().remaining(0))
    }

    @Test fun `a timer survives the app being closed, and junk does not crash it`() {
        val t = startFocus(25, 1000, "id", "Write").pause(5000)
        assertEquals(t, loadFocus(t.save()))
        for (bad in listOf(null, "", "{}", "nonsense", "[1]")) assertNull(loadFocus(bad))
    }

    @Test fun `the clock rounds up`() {
        assertEquals("25:00", clock(25 * min)); assertEquals("00:01", clock(1)); assertEquals("00:00", clock(0)); assertEquals("1:00:00", clock(60 * min))
    }

    @Test fun `a session is logged on the day it began`() = runBlocking {
        val t = startFocus(25, at("2026-12-21"), title = "Reading")
        store.edit { logFocus(t, 25); logFocus(t, 0); logFocus(t.copy(onBreak = true), 5) }
        val row = snap.live("focusSessions").single()
        assertEquals("2026-12-21", row.str("date")); assertEquals("Reading", row.str("label")); assertEquals(25, row.int("minutes"))
    }
}
