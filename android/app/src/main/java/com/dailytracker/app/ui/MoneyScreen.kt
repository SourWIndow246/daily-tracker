@file:OptIn(ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

private enum class MoneyTab { Expenses, Income, Flow, Recurring }

private val MONTH = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.UK)
fun monthName(month: String): String = YearMonth.parse(month).format(MONTH)

@Composable
private fun netColor(n: Long) = when {
    n > 0 -> categoryColor("emerald", isDarkNow())
    n < 0 -> MaterialTheme.colorScheme.error
    else -> MaterialTheme.colorScheme.onSurface
}

@Composable
private fun Dot(category: String) =
    Box(Modifier.size(10.dp).clip(CircleShape).background(categoryColor(colorOfCategory(category), isDarkNow())))

@Composable
fun MoneyScreen(app: DailyApp, data: Snapshot, open: (String) -> Unit, onBack: () -> Unit) {
    // "" for the home page, "Budgets", or the side of the analysis to open.
    var page by rememberSaveable { mutableStateOf("") }
    val back = { page = "" }
    BackHandler(page.isNotEmpty(), back)
    val kept = rememberSaveableStateHolder()
    AnimatedContent(page, label = "money") { p ->
        if (p == "") kept.SaveableStateProvider("home") { MoneyHome(app, data, onBack) { page = it } }
        else if (p == "Budgets") BudgetsPage(app, data, back)
        else MoneyStudyPage(data, MoneySide.valueOf(p), { if (it == "Money") back() else open(it) }, back)
    }
}

@Composable
private fun MoneyHome(app: DailyApp, data: Snapshot, onBack: () -> Unit, onPage: (String) -> Unit) {
    val today = todayKey()
    var tab by rememberSaveable { mutableStateOf(MoneyTab.Expenses) }
    var month by rememberSaveable { mutableStateOf(today.month) }
    // What the sheet shows: a table, and the id of the row to edit ("" for a new one).
    var sheet by rememberSaveable { mutableStateOf<Pair<String, String>?>(null) }
    val m = remember(data, month) { MoneyMonth(data, month) }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item("title") {
            ScreenTitle("Money", onBack = onBack) {
                when (tab) {
                    MoneyTab.Income -> Button({ sheet = "incomes" to "" }) { Label(Lines.Plus, "Add income") }
                    MoneyTab.Recurring -> Button({ sheet = "recurringExpenses" to "" }) { Label(Lines.Plus, "Add recurring") }
                    else -> Button({ sheet = "expenses" to "" }) { Label(Lines.Plus, "Add expense") }
                }
            }
        }
        item("tabs") {
            Segments(MoneyTab.entries.map { it.name }, tab.ordinal) { tab = MoneyTab.entries[it] }
        }
        if (tab != MoneyTab.Recurring) item("month") {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                IconButton({ month = plusMonths(month, -1) }) { Icon(Lines.Left, "Previous month") }
                Text(
                    monthName(month), Modifier.weight(1f).semantics { heading() },
                    style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center,
                )
                IconButton({ month = plusMonths(month, 1) }) { Icon(Lines.Right, "Next month") }
            }
        }
        val edit = { r: Row -> sheet = (if (r.isIncome) "incomes" else "expenses") to r.id }
        when (tab) {
            MoneyTab.Expenses -> {
                item("spent") { Panel(null) { Figure("Spent this month", money(m.spent)) } }
                item("study") { Study("What it goes on, your pace and what changed") { onPage("Spending") } }
                item("split") { MonthSplit("By category", data, "expenses", "category", month) }
                item("budgets") {
                    Panel("Budgets", action = { OutlinedButton({ onPage("Budgets") }) { Text("Set budgets") } }) {
                        if (m.budgets.isEmpty()) Muted("No category limits yet. Budgets show how close each category is to its monthly limit.")
                        m.budgets.forEach { BudgetBar(it, today.takeIf { month == today.month }) }
                    }
                }
                if (m.spending.isEmpty()) item("none") { Empty("Nothing spent this month", "Log an expense and it will show up here, grouped by day.") }
                days(m.spending, edit) { Muted(money(-it.net)) }
            }
            MoneyTab.Income -> {
                item("received") { Panel(null) { Figure("Received this month", money(m.received)) } }
                item("study") { Study("Where it comes from, your usual month and what you keep") { onPage("Income") } }
                item("split") { MonthSplit("Where it came from", data, "incomes", "source", month) }
                if (m.income.isEmpty()) item("none") {
                    Empty("No income this month", "Log money you receive. It is tracked on its own and never reduces what you have spent.")
                }
                days(m.income, edit) { Muted(money(it.net)) }
            }
            MoneyTab.Flow -> {
                item("totals") {
                    Panel(null) {
                        Row {
                            Figure("Money in", money(m.received), Modifier.weight(1f), netColor(m.received))
                            Figure("Money out", money(m.spent), Modifier.weight(1f), netColor(-m.spent))
                        }
                        Figure("Net this month", signedNet(m.net), Modifier.padding(top = 12.dp), netColor(m.net))
                    }
                }
                if (m.flow.isEmpty()) item("none") { Empty("No money moved this month", "Add an expense or income and each day will show up here.") }
                days(m.flow, edit) {
                    Column(horizontalAlignment = Alignment.End) {
                        Text(signedNet(it.net), color = netColor(it.net), style = MaterialTheme.typography.bodyMedium)
                        Muted("Running ${signedNet(it.running)}")
                    }
                }
            }
            MoneyTab.Recurring -> recurring(app, data, today, { sheet = "recurringExpenses" to "" }) { sheet = "recurringExpenses" to it.id }
        }
    }
    sheet?.let { (table, id) ->
        val row = data.all(table)[id]
        val what = when (table) { "incomes" -> "income"; "expenses" -> "expense"; else -> "recurring" }
        FormSheet(if (row == null) "Add $what" else "Edit $what", { sheet = null }) { actions ->
            if (table == "recurringExpenses") RecurringForm(app, data, row, today, actions)
            else EntryForm(app, data, table, row, today, actions)
        }
    }
}

/** The way to the detailed look. */
@Composable
private fun Study(under: String, onClick: () -> Unit) = Sheaf(listOf(under)) { GoRow("Analysis", Lines.Trend, under = it, onClick = onClick) }

private fun LazyListScope.days(days: List<MoneyDay>, onEdit: (Row) -> Unit, side: @Composable (MoneyDay) -> Unit) =
    items(days, { it.date }) { d ->
        Column(Modifier.animateItem()) {
            Row(Modifier.fillMaxWidth().padding(start = 2.dp, end = 2.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(d.date.long(), Modifier.weight(1f).semantics { heading() }, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleMedium.copy(fontSize = 14.sp))
                side(d)
            }
            Sheaf(d.entries) { e -> Entry(e) { onEdit(e) } }
        }
    }

@Composable
private fun Entry(e: Row, onClick: () -> Unit) {
    val kind = (e.str("source") ?: e.str("category")).orEmpty()
    val note = e.str("note").orEmpty()
    Row(
        Modifier.fillMaxWidth().clickable(onClickLabel = "Edit", onClick = onClick).heightIn(min = 52.dp).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Dot(kind)
        Column(Modifier.weight(1f)) {
            Text(note.ifBlank { kind }, fontWeight = FontWeight.Medium)
            val line = listOfNotNull(kind.takeIf { note.isNotBlank() }, "Monthly".takeIf { e.str("recurringId") != null })
            if (line.isNotEmpty()) Muted(line.joinToString(" · "))
        }
        if (e.isIncome) Text(signedNet(e.amount), color = netColor(1), fontWeight = FontWeight.SemiBold) else Text(money(e.amount), fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun BudgetBar(b: BudgetLine, today: DateKey?) = Column(Modifier.padding(vertical = 6.dp)) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Dot(b.category)
        Text(b.category, Modifier.weight(1f))
        Muted("${money(b.spent)} of ${money(b.limit)}")
    }
    val share = if (b.limit > 0) (b.spent.toFloat() / b.limit).coerceIn(0f, 1f) else if (b.spent > 0) 1f else 0f
    val shown by animateFloatAsState(share, label = "budget")
    val over = b.state == BudgetState.Over
    Bar(shown, if (over) MaterialTheme.colorScheme.error else categoryColor(colorOfCategory(b.category), isDarkNow()), Modifier.padding(vertical = 6.dp))
    val aDay = today?.let { leftPerDay(b.limit, b.spent, it) }?.takeIf { it > 0 }?.let { ", ${money(it)} a day" }.orEmpty()
    when (b.state) {
        BudgetState.Ok -> Muted("${money(b.limit - b.spent)} left$aDay")
        BudgetState.Near -> Muted("Close to the limit: ${money(b.limit - b.spent)} left$aDay")
        BudgetState.Over -> Text("Over by ${money(b.spent - b.limit)}", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
    }
}

private fun LazyListScope.recurring(app: DailyApp, data: Snapshot, today: DateKey, onAdd: () -> Unit, onEdit: (Row) -> Unit) {
    val rows = data.live("recurringExpenses").sortedWith(compareBy({ it.int("dayOfMonth") }, { it.long("createdAt") }))
    val linked = data.all("expenses").values.filter { it.str("recurringId") != null }
    if (rows.isEmpty()) {
        item("none") { Empty("Nothing recurring yet", "Add rent or a subscription and it is logged for you every month.", "Add recurring", onAdd) }
        return
    }
    item("sum") {
        Panel(null) { Figure("Every month, active ones only", money(rows.filter { it.bool("active") == true }.sumOf { it.amount })) }
    }
    items(rows, { it.id }) { r ->
        val active = r.bool("active") == true
        val category = r.str("category").orEmpty()
        Panel(null, Modifier.animateItem().alpha(if (active) 1f else 0.75f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Dot(category)
                Column(Modifier.weight(1f)) {
                    Text(r.str("note").orEmpty().ifBlank { category })
                    Muted("${money(r.amount)} on the ${ordinal(r.int("dayOfMonth") ?: 1)}")
                    Muted(if (active) nextPosting(r, linked, today)?.let { "Next: ${it.short()}" } ?: "Up to date" else "Paused")
                    cappedBefore(r, linked, today)?.let { Muted("Only the last 12 months were added; nothing before ${monthName(it)}.") }
                }
            }
            Row {
                TextButton({ onEdit(r) }) { Text("Edit") }
                TextButton({ app.edit { setRecurring(r, !active, today) } }) { Text(if (active) "Pause" else "Resume") }
            }
        }
    }
}

private const val AMOUNT_ERROR = "Enter an amount above zero (up to 1,00,00,000) with at most 2 decimals."

@Composable
fun EntryForm(app: DailyApp, data: Snapshot, table: String, row: Row?, today: DateKey, sheet: SheetActions) {
    val income = table == "incomes"
    val key = if (income) "source" else "category"
    val names = remember { if (income) sourcesOf(data) else categoriesOf(data) }
    var amount by rememberSaveable { mutableStateOf(row?.amount?.let(::amountInput).orEmpty()) }
    var name by rememberSaveable { mutableStateOf(row?.str(key) ?: names.first()) }
    var note by rememberSaveable { mutableStateOf(row?.str("note").orEmpty()) }
    var date by rememberSaveable { mutableStateOf(row?.str("date") ?: today) }
    var repeat by rememberSaveable { mutableStateOf(false) }
    var tried by rememberSaveable { mutableStateOf(false) }
    val paise = parseAmount(amount)
    // An automatic expense stands for its month, so it stays in it.
    val month = date.month.takeIf { row?.str("recurringId") != null }

    val usual = remember { if (income || row != null) emptyList() else usualExpenses(data, today) }
    if (usual.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        usual.forEach { u -> AssistChip({ amount = amountInput(u.amount); name = u.category; note = u.note }, { Text("${u.note.ifEmpty { u.category }} ${money(u.amount)}") }) }
    }
    Input(
        if (income) "Amount received (₹)" else "Amount (₹)", amount, 20,
        AMOUNT_ERROR.takeIf { tried && paise == null }, type = KeyboardType.Decimal, focus = row == null,
    ) { amount = it }
    NamePicker(
        if (income) "Source" else "Category", if (income) "New source" else "New category", names, name,
        "Give it a name.".takeIf { tried && name.isBlank() },
    ) { name = it }
    Input("Note", note, 120) { note = it }
    DateField(if (month == null) "Date" else "Date (added for ${monthName(month)})", date, month) { date = it }
    if (!income && row == null) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text("Repeat monthly", Modifier.weight(1f))
        Switch(repeat, { repeat = it })
    }
    Button({
        tried = true
        if (paise != null && name.isNotBlank()) {
            val fields = arrayOf("date" to date, "amount" to paise, key to name.trim(), "note" to noteOf(note))
            val said = "${money(paise)} ${if (income) "from" else "on"} ${name.trim()} added"
            if (row != null) app.edit { update(table, row.id, *fields) }
            else if (income) app.add(table, said) { create(table, *fields) }
            else app.add(table, if (repeat) "$said, and every month" else said, { made -> remove(table, made.id); made.str("recurringId")?.let { remove("recurringExpenses", it) } }) { addExpense(date, paise, name.trim(), note, repeat) }
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) {
        Text(if (row != null) "Save changes" else if (income) "Add income" else "Add expense")
    }
    if (row != null) TextButton(
        { app.delete(table, row.id, if (income) "Income deleted" else "Expense deleted"); sheet.close() }, enabled = !sheet.closing,
    ) { Text("Delete", color = MaterialTheme.colorScheme.error) }
}

@Composable
private fun RecurringForm(app: DailyApp, data: Snapshot, row: Row?, today: DateKey, sheet: SheetActions) {
    val names = remember { categoriesOf(data) }
    var note by rememberSaveable { mutableStateOf(row?.str("note").orEmpty()) }
    var amount by rememberSaveable { mutableStateOf(row?.amount?.let(::amountInput).orEmpty()) }
    var day by rememberSaveable { mutableStateOf("${row?.int("dayOfMonth") ?: today.takeLast(2).toInt()}") }
    var name by rememberSaveable { mutableStateOf(row?.str("category") ?: names.first()) }
    var tried by rememberSaveable { mutableStateOf(false) }
    val paise = parseAmount(amount)
    val dayNumber = day.toIntOrNull()?.takeIf { it in 1..31 }

    Input("Name or note", note, 120, hint = "For example Rent or Netflix.") { note = it }
    Input("Amount per month (₹)", amount, 20, AMOUNT_ERROR.takeIf { tried && paise == null }, type = KeyboardType.Decimal) { amount = it }
    Input(
        "Day of the month", day, 2, "Pick a day from 1 to 31.".takeIf { tried && dayNumber == null },
        "Shorter months use their last day.", KeyboardType.Number,
    ) { day = it }
    NamePicker("Category", "New category", names, name, "Give it a name.".takeIf { tried && name.isBlank() }) { name = it }
    Button({
        tried = true
        if (paise != null && dayNumber != null && name.isNotBlank()) {
            val fields = arrayOf("amount" to paise, "category" to name.trim(), "note" to noteOf(note), "dayOfMonth" to dayNumber)
            app.edit {
                if (row == null) create("recurringExpenses", *fields, "startMonth" to today.month, "active" to true)
                else update("recurringExpenses", row.id, *fields)
            }
            app.say(if (row == null) "Added. It will be logged every month." else "Saved. Applies to future months only.")
            sheet.close()
        }
    }, Modifier.fillMaxWidth(), enabled = !sheet.closing) { Text(if (row == null) "Add recurring" else "Save changes") }
    if (row != null) TextButton(
        { app.delete("recurringExpenses", row.id, "Stopped. Past expenses stay."); sheet.close() }, enabled = !sheet.closing,
    ) { Text("Delete", color = MaterialTheme.colorScheme.error) }
}

@Composable
private fun BudgetsPage(app: DailyApp, data: Snapshot, onBack: () -> Unit) {
    // The list is saved with what was typed, so the two stay in step if new categories sync in.
    val names = rememberSaveable { ArrayList(categoriesOf(data)) }
    val typed = rememberSaveable(saver = listSaver({ it.toList() }, { it.toMutableStateList() })) {
        val saved = data.live("budgets").associate { it.str("category") to amountInput(it.long("monthlyLimit") ?: 0) }
        names.map { saved[it].orEmpty() }.toMutableStateList()
    }
    var tried by rememberSaveable { mutableStateOf(false) }
    fun bad(i: Int) = typed[i].isNotBlank() && parseAmount(typed[i]) == null
    Column(
        Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        ScreenTitle("Budgets", "Monthly limits. Leave a category blank for no limit.", onBack)
        names.forEachIndexed { i, name ->
            Input("$name (₹)", typed[i], 20, "Enter an amount above zero, or leave it blank.".takeIf { tried && bad(i) }, type = KeyboardType.Decimal) { typed[i] = it }
        }
        Muted("Total monthly budget: ${money(typed.sumOf { parseAmount(it) ?: 0L })}")
        Button({
            tried = true
            if (names.indices.none(::bad)) {
                val limits = names.mapIndexed { i, n -> n to parseAmount(typed[i]) }.toMap()
                app.edit { saveBudgets(limits) }
                app.say("Budgets saved")
                onBack()
            }
        }, Modifier.fillMaxWidth()) { Text("Save budgets") }
    }
}
