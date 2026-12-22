package com.dailytracker.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// Money studied both ways: what went out, what came in, and what stayed.

private val MONTH_SHORT = DateTimeFormatter.ofPattern("MMM", Locale.UK)

enum class MoneySide { Spending, Income, Saving }

/** Money in is blue and money out orange: easy to tell apart for colour-blind readers too. */
@Composable
private fun inColor() = categoryColor("sky", isDarkNow())
@Composable
private fun outColor() = categoryColor("orange", isDarkNow())
@Composable
private fun named(name: String) = categoryColor(colorOfCategory(name), isDarkNow())

/** The analysis as a page of its own, opened from Money. */
@Composable
fun MoneyStudyPage(data: Snapshot, start: MoneySide, open: (String) -> Unit, onBack: () -> Unit) {
    val today = todayKey()
    var span by rememberSaveable { mutableIntStateOf(30) }
    val m by produceState<MoneyStudy?>(null, data, span, today) { value = withContext(Dispatchers.Default) { studyMoney(data, span, today) } }
    val tips by produceState(emptyList<Tip>(), data, today) { value = withContext(Dispatchers.Default) { suggestions(data, today).filter { it.area == Area.Money } } }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("Money analysis", onBack = onBack)
        SpanChips(span) { span = it }
        m?.let { MoneyStudyView(it, data.settings.weekStartsOn, start, tips, open) }
    }
}

/** Everything worked out here, so nothing is left for the screen to do. */
fun studyMoney(data: Snapshot, span: Int, today: DateKey) = MoneyStudy(data, today.plusDays(1 - span), today).also { it.incomeNotes; it.spendingNotes }

@Composable
fun ColumnScope.MoneyStudyView(m: MoneyStudy, weekStartsOn: Int, start: MoneySide, tips: List<Tip>, open: (String) -> Unit) {
    var side by rememberSaveable { mutableStateOf(start) }
    Segments(MoneySide.entries.map { it.name }, side.ordinal) { side = MoneySide.entries[it] }
    when (side) {
        MoneySide.Spending -> Spending(m, weekStartsOn, tips, open)
        MoneySide.Income -> Income(m, tips, open)
        MoneySide.Saving -> Saving(m, tips, open)
    }
}

private fun compared(s: Side, days: Int): String? = if (!s.fair) null else moneyChange(s.total, s.before, days)

/** Each source or category with its share, and how it moved. */
@Composable
private fun Slices(s: Side) {
    var all by rememberSaveable { mutableStateOf(false) }
    (if (all) s.slices else s.slices.take(8)).forEach { x ->
        val by = x.total - x.before
        val note = if (!s.fair) shareText(x.share, x.total) else shareText(x.share, x.total) + " · " + if (x.before == 0L) "none before" else if (by == 0L) "same as before" else "${if (by > 0) "up" else "down"} ${money(Math.abs(by))}"
        ShareRow(x.name, money(x.total), if (s.total > 0) x.total.toFloat() / s.total else 0f, named(x.name), note)
    }
    if (s.slices.size > 8) TextButton({ all = !all }) { Text(if (all) "Show fewer" else "Show all ${s.slices.size}") }
}

@Composable
private fun Biggest(title: String, s: Side, key: String) = Panel(title) {
    s.top.forEach { r -> r.str(key).orEmpty().let { kind -> Fact(r.str("note")?.ifBlank { null } ?: kind, money(r.amount), listOfNotNull(kind.takeIf { !r.str("note").isNullOrBlank() }, r.str("date")?.long()).joinToString(" · "), named(kind)) } }
}

/** What came in beside what went out, month by month. */
@Composable
private fun MonthsPanel(m: MoneyStudy) {
    if (m.months.size < 2) return
    Panel("Month by month", side = "In and out over ${m.months.size} months; this one is still going") {
        Columns(
            m.months.map { YearMonth.parse(it.month).format(MONTH_SHORT) },
            listOf(Series("In", inColor(), m.months.map { it.received / 100.0 }), Series("Out", outColor(), m.months.map { it.spent / 100.0 })),
            "Money in and out for ${m.months.size} months",
        ) { i -> m.months[i].let { "${monthName(it.month)}: ${money(it.received)} in, ${money(it.spent)} out" } }
    }
}

@Composable
private fun Income(m: MoneyStudy, tips: List<Tip>, open: (String) -> Unit) {
    val s = m.income
    if (m.months.all { it.received == 0L }) return Empty("No income logged yet", "Add what you receive under Money, Income. Your sources, your months and what you keep will show here.", "Open Money") { open("Money") }
    Panel(null) {
        Figures(
            { Noted("Received", money(s.total), compared(s, m.span), it) },
            { Noted("A usual month", m.usualIncome?.let { n -> roundMoney(n.toDouble()) } ?: "–", m.incomeRange?.let { (a, b) -> if (a == b) "The same each month" else "${money(a)} to ${money(b)}" } ?: "Needs 2 full months", it) },
            { Noted("This year so far", money(m.yearSoFar), m.lastYearSoFar?.let { n -> "${money(n)} by now last year" }, it) },
            { Noted(if (m.net >= 0) "Kept" else "Short", signedNet(m.net), m.savingsRate?.let { r -> "$r% of what came in" }, it) },
        )
    }
    Says("What stands out", m.incomeNotes)
    if (s.total == 0L) Empty("Nothing came in during this period", "Choose a longer one above to see where your income comes from.")
    else Panel("Where it came from") { Slices(s) }
    MonthsPanel(m)
    if (m.rhythms.isNotEmpty()) Panel("Expected next", side = "Guessed from when it came before") {
        m.rhythms.forEach { Fact(it.source, money(it.usual), "Around ${it.next.long()}", named(it.source)) }
    }
    if (s.total > 0) {
        Panel("When it arrives", side = "Part of the month") {
            listOf("1st to 10th", "11th to 20th", "21st to the end").forEachIndexed { i, name -> ShareRow(name, "${m.thirds[i]}%", m.thirds[i] / 100f, inColor()) }
        }
        if (m.spending.total > 0) Panel("Where your income went", side = "As a share of what came in") {
            m.spending.slices.filter { it.total > 0 }.take(6).forEach { x -> ShareRow(x.name, shareText(m.ofIncome(x), x.total), m.ofIncome(x) / 100f, named(x.name), money(x.total)) }
            Hairline(Modifier.padding(vertical = 6.dp))
            Fact(if (m.net >= 0) "Kept" else "Spent beyond it", money(Math.abs(m.net)), m.savingsRate?.let { "${Math.abs(it)}% of income" })
        }
        Biggest("Biggest receipts", s, "source")
    }
    TipsPanel("Suggestions", tips, 3, open)
}

@Composable
private fun Spending(m: MoneyStudy, weekStartsOn: Int, tips: List<Tip>, open: (String) -> Unit) {
    val s = m.spending
    if (s.total == 0L) return Empty("Nothing spent in this period", "Expenses you log will add up here.")
    Panel(null) {
        Figures(
            { Noted("Spent", money(s.total), compared(s, m.span), it) }, { Noted("A day, on average", roundMoney(s.perDay.toDouble()), "Over ${plural(s.days, "day")}", it) },
            { f -> s.biggestDay?.let { (d, n) -> Noted("Biggest day", money(n), d.long() + if (m.repeatedSpend > 0) ", without repeating payments" else "", f) } }, { Noted("Days without spending", "${s.days - s.byDay.size}", "of ${s.days}", it) },
        )
    }
    Says("What stands out", m.spendingNotes)
    val show = { n: Double -> roundMoney(n) }
    DaysPanel("Spent each day", s.study, outColor(), show, bars = true, side = if (m.repeatedSpend > 0) "Without repeating payments" else null)
    Panel("By category") { Slices(s) }
    if (m.budgets.isNotEmpty()) Panel("Budgets this month", side = "Where each is heading") {
        m.budgets.forEach { b ->
            ShareRow(
                b.category, "${money(b.spent)} of ${money(b.limit)}", b.spent.toFloat() / b.limit, if (b.over) MaterialTheme.colorScheme.error else named(b.category),
                if (b.spent > b.limit) "Over by ${money(b.spent - b.limit)}" else b.projected?.let { "Heading for ${roundMoney(it.toDouble())}${if (b.over) ", over the limit" else ""}" } ?: "Too early in the month to say",
            )
        }
    }
    if (m.repeatedSpend > 0) Panel("Repeating or one-off") {
        ShareRow("Repeating", money(m.repeatedSpend), m.repeatedSpend.toFloat() / s.total, outColor())
        ShareRow("One-off", money(s.total - m.repeatedSpend), 1f - m.repeatedSpend.toFloat() / s.total, outColor())
    }
    WeekdaysPanel(s.study, outColor(), weekStartsOn, show)
    Biggest("Biggest expenses", s, "category")
    TipsPanel("Suggestions", tips, 3, open)
}

@Composable
private fun Saving(m: MoneyStudy, tips: List<Tip>, open: (String) -> Unit) {
    if (m.months.none { it.received > 0 }) return Empty("Nothing to compare yet", "Log your income as well as your spending to see what you keep.", "Open Money") { open("Money") }
    val whole = m.months.dropLast(1).filter { it.received > 0 }
    Panel(null) {
        val bad = MaterialTheme.colorScheme.error
        val plain = MaterialTheme.colorScheme.onSurface
        Figures(
            { Noted(if (m.net >= 0) "Kept" else "Short", signedNet(m.net), "${money(m.income.total)} in, ${money(m.spending.total)} out", it, if (m.net < 0) bad else plain) },
            { Noted("Share of income kept", m.savingsRate?.let { r -> "$r%" } ?: "–", null, it) },
            { f -> if (whole.isNotEmpty()) Noted("A full month keeps", signedNet(whole.map { it.kept }.average().toLong() / 100 * 100), "On average", f) },
            { f -> whole.maxByOrNull { it.kept }?.let { Noted("Best month", signedNet(it.kept), monthName(it.month), f) } },
        )
    }
    MonthsPanel(m)
    Panel("Kept each month") {
        m.months.reversed().forEach { x -> ShareRow(monthName(x.month), signedNet(x.kept), (x.rate ?: 0).coerceIn(0, 100) / 100f, inColor(), x.rate?.let { if (it < 0) "Spent more than came in" else "$it% of income" } ?: "No income logged") }
    }
    if (m.repeating.isNotEmpty()) Panel("Repeating payments", side = "${money(m.repeatingTotal)} every month") {
        m.repeating.forEach { r -> r.str("category").orEmpty().let { Fact(r.str("note")?.ifBlank { null } ?: it, money(r.amount), "On the ${ordinal(r.int("dayOfMonth") ?: 1)}", named(it)) } }
    }
    TipsPanel("Suggestions", tips, 3, open)
}

/** This month's sources or categories, under the month's total. */
@Composable
fun MonthSplit(title: String, data: Snapshot, table: String, key: String, month: String) {
    val s = remember(data, month) { Side(data.live(table), key, "$month-01", YearMonth.parse(month).atEndOfMonth().toString()) }
    if (s.total > 0) Panel(title) { s.slices.filter { it.total > 0 }.take(5).forEach { ShareRow(it.name, money(it.total), it.total.toFloat() / s.total, named(it.name), shareText(it.share, it.total)) } }
}
