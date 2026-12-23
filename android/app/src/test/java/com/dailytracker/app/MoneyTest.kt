package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class MoneyTest {
    private var now = at(DAY)
    private val store = Store(MemoryPersistence()) { now }
    private val snap get() = store.snapshot.value!!
    private suspend fun spend(date: DateKey, amount: Int, category: String = "Food", vararg extra: Pair<String, Any?>) =
        run { now++; store.edit { create("expenses", "date" to date, "amount" to amount, "category" to category, *extra) } }
    private suspend fun rent(day: Int, start: String, active: Boolean = true) =
        store.edit { create("recurringExpenses", "amount" to 500_00, "category" to "Bills", "note" to "Rent", "dayOfMonth" to day, "startMonth" to start, "active" to active) }
    private fun postedDates() = snap.live("expenses").mapNotNull { it.str("date") }.sorted()

    @Test fun `amounts are read from their digits`() {
        assertEquals(1250L, parseAmount("12.5"))
        assertEquals(1_00_000_00L, parseAmount(" 1,00,000 "))
        assertEquals(29L, parseAmount("0.29"))
        assertEquals(1_000_000_000L, parseAmount("10000000"))
    }

    @Test fun `bad amounts are refused`() {
        for (bad in listOf("", "0", "0.00", "-5", "1.234", "abc", ".5", "1e3", "10000000.01", "99999999999999999999")) assertNull(bad, parseAmount(bad))
    }

    @Test fun `money shows Indian grouping`() {
        assertEquals("₹0", money(0))
        assertEquals("₹999", money(999_00))
        assertEquals("₹1,20,000", money(1_20_000_00))
        assertEquals("₹1,00,00,000", money(1_000_000_000))
        assertEquals("₹12.05", money(12_05))
    }

    @Test fun `an amount goes back into its field unchanged`() {
        assertEquals("12", amountInput(1200))
        assertEquals("12.05", amountInput(1205))
    }

    @Test fun `a net figure carries its sign`() {
        assertEquals("+₹5", signedNet(500))
        assertEquals("−₹5", signedNet(-500))
        assertEquals("₹0", signedNet(0))
    }

    @Test fun `ordinals`() = assertEquals(listOf("1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "31st"), listOf(1, 2, 3, 4, 11, 12, 13, 21, 31).map(::ordinal))

    @Test fun `months roll over the year`() {
        assertEquals("2027-01", plusMonths("2026-12", 1))
        assertEquals("2025-12", plusMonths("2026-12", -12))
    }

    @Test fun `the 31st lands on a short month's last day`() {
        assertEquals("2027-02-28", postingDate("2027-02", 31))
        assertEquals("2028-02-29", postingDate("2028-02", 31))
    }

    @Test fun `a month totals only its own days`() = runBlocking {
        spend("2026-11-30", 100); spend("2026-12-01", 200); spend("2026-12-31", 300, "Fun"); spend("2027-01-01", 400)
        store.edit { create("incomes", "date" to "2026-12-05", "amount" to 1000, "source" to "Salary") }
        val m = MoneyMonth(snap, "2026-12")
        assertEquals(500L, m.spent)
        assertEquals(1000L, m.received)
        assertEquals(listOf("2026-12-31", "2026-12-01"), m.spending.map { it.date })
    }

    @Test fun `flow runs up from the oldest day`() = runBlocking {
        spend("2026-12-01", 200); spend("2026-12-03", 300)
        store.edit { create("incomes", "date" to "2026-12-02", "amount" to 1000, "source" to "Salary") }
        val flow = MoneyMonth(snap, "2026-12").flow
        assertEquals(listOf("2026-12-03", "2026-12-02", "2026-12-01"), flow.map { it.date })
        assertEquals(listOf(-300L, 1000L, -200L), flow.map { it.net })
        assertEquals(listOf(500L, 800L, -200L), flow.map { it.running })
    }

    @Test fun `a day lists its newest entry first`() = runBlocking {
        spend(DAY, 100); spend(DAY, 200)
        assertEquals(listOf(200L, 100L), MoneyMonth(snap, "2026-12").spending.single().entries.map { it.long("amount") })
    }

    @Test fun `budgets warn from 80 percent and past the limit`() = runBlocking {
        store.edit { for (c in listOf("Food", "Fun", "Bills", "Health")) create("budgets", "category" to c, "monthlyLimit" to 1000) }
        spend(DAY, 799, "Food"); spend(DAY, 800, "Fun"); spend(DAY, 1000, "Bills"); spend(DAY, 1001, "Health")
        val state = MoneyMonth(snap, "2026-12").budgets.associate { it.category to it.state }
        assertEquals(mapOf("Food" to BudgetState.Ok, "Fun" to BudgetState.Near, "Bills" to BudgetState.Near, "Health" to BudgetState.Over), state)
    }

    @Test fun `own categories follow the usual ones`() = runBlocking {
        spend(DAY, 100, "Pets"); spend(DAY, 100, "Food")
        assertEquals(listOf("Food", "Groceries", "Transport", "Bills", "Shopping", "Health", "Fun", "Other", "Pets"), categoriesOf(snap))
    }

    @Test fun `category colours match the web app`() {
        assertEquals("teal", colorOfCategory("Food"))
        assertEquals(colorOfCategory("Pets"), colorOfCategory(" pets "))
        assertEquals("lime", colorOfCategory("Pets"))
    }

    @Test fun `a recurring expense posts each month once its day arrives`() = runBlocking {
        rent(22, "2026-10"); rent(23, "2026-11")
        assertEquals(4, store.edit { postRecurring(DAY) })
        assertEquals(listOf("2026-10-22", "2026-11-22", "2026-11-23", "2026-12-22"), postedDates())
        assertEquals("nothing twice", 0, store.edit { postRecurring(DAY) })
    }

    @Test fun `a deleted post stays deleted`() = runBlocking {
        rent(1, "2026-12")
        store.edit { postRecurring(DAY) }
        store.edit { remove("expenses", live("expenses").single().id) }
        assertEquals(0, store.edit { postRecurring(DAY) })
        assertTrue(snap.live("expenses").isEmpty())
    }

    @Test fun `a paused or removed one posts nothing`() = runBlocking {
        rent(1, "2026-12", active = false)
        val gone = rent(1, "2026-12")
        store.edit { remove("recurringExpenses", gone.id) }
        assertEquals(0, store.edit { postRecurring(DAY) })
    }

    @Test fun `resuming skips the gap before the last post but not after it`() = runBlocking {
        val r = rent(1, "2026-08")
        spend("2026-10-01", 500, "Bills", "recurringId" to r.id)
        store.edit { postRecurring(DAY) }
        assertEquals(listOf("2026-10-01", "2026-11-01", "2026-12-01"), postedDates())
    }

    @Test fun `catch-up stops at twelve months and says so`() = runBlocking {
        val r = rent(1, "2024-01")
        store.edit { postRecurring(DAY) }
        assertEquals(13, postedDates().size)
        assertEquals("2025-12-01", postedDates().first())
        assertEquals("2025-12", cappedBefore(r, snap.all("expenses").values, DAY))
    }

    @Test fun `two devices posting the same month leave one`() = runBlocking {
        val r = rent(1, "2026-12")
        spend("2026-12-01", 500, "Bills", "recurringId" to r.id); spend("2026-12-01", 501, "Bills", "recurringId" to r.id)
        store.edit { postRecurring(DAY) }
        assertEquals("the first one stays", 500L, snap.live("expenses").single().long("amount"))
    }

    @Test fun `a month deleted on one device is not posted again by the other`() = runBlocking {
        val r = rent(1, "2026-12")
        val gone = spend("2026-12-01", 500, "Bills", "recurringId" to r.id)
        store.edit { remove("expenses", gone.id) }
        // The other device had not heard of it when it posted the month itself.
        now += 1000
        spend("2026-12-01", 500, "Bills", "recurringId" to r.id)
        assertEquals(0, store.edit { postRecurring(DAY) })
        assertTrue(snap.live("expenses").isEmpty())
    }

    @Test fun `the copy kept when someone deletes a double by hand stays`() = runBlocking {
        val r = rent(1, "2026-12")
        val a = spend("2026-12-01", 500, "Bills", "recurringId" to r.id)
        val b = spend("2026-12-01", 500, "Bills", "recurringId" to r.id)
        now += 1000
        store.edit { remove("expenses", a.id) }
        store.edit { postRecurring(DAY) }
        assertEquals(b.id, snap.live("expenses").single().id)
    }

    @Test fun `the next posting skips months already logged`() = runBlocking {
        val r = rent(25, "2026-01")
        assertEquals("2026-12-25", nextPosting(r, emptyList(), DAY))
        spend("2026-12-25", 500, "Bills", "recurringId" to r.id)
        assertEquals("2027-01-25", nextPosting(r, snap.all("expenses").values, DAY))
        assertNull(nextPosting(r.with("active" to false), emptyList(), DAY))
    }

    @Test fun `repeat monthly links the first expense so it is not posted again`() = runBlocking {
        store.edit { addExpense("2026-12-20", 500, "Bills", " Rent ", repeat = true) }
        assertEquals(0, store.edit { postRecurring(DAY) })
        val r = snap.live("recurringExpenses").single()
        assertEquals(20, r.int("dayOfMonth"))
        assertEquals(r.id, snap.live("expenses").single().str("recurringId"))
        assertEquals("Rent", snap.live("expenses").single().str("note"))
    }

    @Test fun `budgets are added, changed and cleared together`() = runBlocking {
        store.edit { saveBudgets(mapOf("Food" to 100L, "Fun" to 200L, "Bills" to null)) }
        store.edit { saveBudgets(mapOf("Food" to 150L, "Fun" to null)) }
        assertEquals(listOf("Food" to 150L), snap.live("budgets").map { it.str("category") to it.long("monthlyLimit") })
    }
}
