package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.util.Locale
import kotlin.math.roundToInt

// Suggestions, each from a plain rule about the person's own last 30 days. A rule needs enough days
// to speak, says the numbers it went by, and stays quiet when things are fine.

/** `open` is the screen that helps with it; `spending` marks advice about one category of it. The heaviest come first. */
class Tip(val area: Area, val title: String, val why: String, val weight: Int, val open: String = area.screen, val spending: Boolean = false)

private const val LOOK_BACK = 30
private const val ENOUGH_DAYS = 10
/** 500 rupees: smaller changes in spending are not worth a word. */
private const val NOTABLE_RISE = 50_000L
private const val STEADY_PACE = 10
const val TIPS_EXPLAINED = "Worked out on your phone from your last 30 days. They point things out; they are not medical or financial advice."

private fun tidy(n: Double) = "%.1f".format(Locale.ROOT, n).removeSuffix(".0")

fun suggestions(s: Snapshot, today: DateKey, findings: List<Finding> = emptyList()): List<Tip> {
    val a = Areas(s, today.plusDays(1 - LOOK_BACK), today, today)
    return buildList {
        sleepTips(a, s.settings)
        moneyTips(a.money)
        habitTips(a)
        bodyTips(a, s.settings)
        workTips(a)
        moodTips(a, findings)
    }.sortedByDescending { it.weight }
}

private fun MutableList<Tip>.sleepTips(a: Areas, set: Settings) {
    val mean = a.sleep.average ?: return
    val (bed, off) = a.bedtime ?: return
    if (a.sleep.days.size < ENOUGH_DAYS) return
    val short = set.sleepGoalHours - mean
    if (short >= 0.5) add(Tip(
        Area.Sleep, "Try going to bed around ${clockTime(((bed - 30) / 5.0).roundToInt() * 5)}",
        "You sleep ${tidy(mean)} h against a goal of ${tidy(set.sleepGoalHours)} h, and usually go to bed at ${clockTime(bed)}. Half an hour earlier is a good first step.", 60 + (short * 5).toInt(),
    )) else if (off >= 60) add(Tip(Area.Sleep, "Keep a steadier bedtime", "It moves by about ${fmtMinutes(off)} either side of ${clockTime(bed)}.", 38))
}

private fun MutableList<Tip>.moneyTips(m: MoneyStudy) {
    // Pay that falls just outside these days is not a shortfall, so the last month has to have been short too.
    val last = m.months.dropLast(1).lastOrNull()
    if (m.income.total > 0 && m.net < 0 && m.rhythms.none { it.last < m.from } && (last == null || last.received > 0 && last.kept < 0)) m.spending.slices.first().let {
        add(Tip(Area.Money, "More went out than came in", "By ${money(-m.net)} in the last ${m.span} days. The biggest part was ${it.name}, ${money(it.total)}.", 80))
    }
    m.budgets.filter { it.over }.maxByOrNull { maxOf(it.spent, it.projected ?: 0) - it.limit }?.let {
        if (it.spent > it.limit) add(Tip(Area.Money, "${it.category} is over its limit", "${money(it.spent)} of ${money(it.limit)} this month.", 65, spending = true))
        // One shopping trip in the first days says little about a month.
        else if (m.to.takeLast(2).toInt() >= STEADY_PACE) add(Tip(Area.Money, "Slow down on ${it.category}", "At this pace it ends the month at ${roundMoney((it.projected ?: 0).toDouble())}, over its ${money(it.limit)} limit.", 62, spending = true))
    }
    m.spending.riser?.let { r ->
        val by = r.total - r.before
        // A quarter more than before, and no limit yet.
        if (r.before > 0 && by >= NOTABLE_RISE && by * 4 >= r.before && m.budgets.none { it.category == r.name })
            add(Tip(Area.Money, "Set a limit for ${r.name}", "It rose by ${money(by)} on the ${m.span} days before.", 48, spending = true))
    }
    m.rhythms.firstOrNull { it.next <= m.to.plusDays(-3) }?.let {
        add(Tip(Area.Money, "${it.source} has not come in yet", "It usually comes around ${dayMonth(it.next)}. If it has arrived, add it.", 58))
    }
    if (m.usualIncome != null && m.usualIncome > 0 && m.repeatingTotal * 2 > m.usualIncome)
        add(Tip(Area.Money, "Check your repeating payments", "They cost ${money(m.repeatingTotal)} a month, more than half of what usually comes in.", 55))
}

private fun MutableList<Tip>.habitTips(a: Areas) {
    // Only habits that have had time to settle.
    val known = a.habitRates.filter { it.now != null && it.habit.created <= a.to.plusDays(-14) }.map { it.habit.name to (it.now ?: 0) }
    val slipping = known.lastOrNull { it.second in 1..40 }
    if (slipping != null) add(Tip(Area.Habits, "Make ${slipping.first} easier to keep", "You did it ${slipping.second}% of the time. Fewer days a week, a rest day or a smaller target may fit better.", 42))
    else known.lastOrNull()?.takeIf { it.second == 0 }?.let { add(Tip(Area.Habits, "Make ${it.first} smaller, or archive it", "It was not done in the last $LOOK_BACK days.", 36)) }
    if (known.size in 1..5 && known.all { it.second >= 90 }) add(Tip(Area.Habits, "Ready for one more habit", "You keep every habit you have at 90% or better.", 15))
}

private fun MutableList<Tip>.bodyTips(a: Areas, set: Settings) {
    val water = a.water
    val met = water.met ?: 0
    val reminded = reminderRows(set).any { it.int("id") == WATER_REMINDER && it.bool("enabled") == true }
    if (!reminded && water.days.size >= ENOUGH_DAYS && met * 2 < water.days.size) add(Tip(
        Area.Water, "Turn on water reminders",
        "You reached ${set.waterGoal} glasses on $met of ${water.days.size} days.${water.worst?.let { " ${weekdayName(it)}s are the lowest." }.orEmpty()}", 30, "Reminders",
    ))
    val walked = a.steps.average ?: 0.0
    if (a.steps.days.size >= ENOUGH_DAYS && walked > 0 && walked < set.stepsGoal * 0.7) {
        val aim = maxOf(1, (walked * 1.15 / 500).roundToInt()) * 500
        add(Tip(Area.Steps, "Aim for ${grouped(aim.toLong())} steps first", "You walk ${grouped(walked.toLong())} a day against a goal of ${grouped(set.stepsGoal.toLong())}. A nearer goal is easier to build on.", 32, "Goals"))
    }
    if (a.workouts.days.size >= 28 && a.workouts.drift == Drift.Down) add(Tip(Area.Workouts, "Plan one short workout this week", "You moved less in the last two weeks than in the two before.", 28))
    a.meds.flatMap { m -> m.times.map { m to it } }.filter { (m, t) -> m.due / m.times.size >= ENOUGH_DAYS && t.second < 80 }.minByOrNull { it.second.second }?.let { (m, t) ->
        val why = "${m.title} was ticked on ${t.second}% of days at that time."
        add(if (set.medicineReminders) Tip(Area.Medicines, "The ${t.first} dose is often missed", why, 70) else Tip(Area.Medicines, "Set a reminder for the ${t.first} dose", why, 70, "Reminders"))
    }
}

private fun MutableList<Tip>.workTips(a: Areas) {
    val t = a.taskFacts
    if (t.overdue >= 3) add(Tip(Area.Tasks, "Sort out ${t.overdue} late tasks", "Give each a new day, or delete the ones that no longer matter.", 45))
    else if (t.dated >= 8 && t.onTime * 2 < t.dated) add(Tip(Area.Tasks, "Give tasks a later due date", "${t.onTime} of ${t.dated} were done by their day.", 35))
    val focused = a.focusMinutes
    a.focusParts.maxBy { it.second }.let { (part, n) ->
        if (a.focusSessions >= 8 && n * 2 > focused) add(Tip(Area.Focus, "Keep your ${part.lowercase()}s for hard work", "${(n * 100.0 / focused).roundToInt()}% of your focus time is then.", 20))
    }
}

private fun MutableList<Tip>.moodTips(a: Areas, findings: List<Finding>) {
    if (a.mood.days.size >= ENOUGH_DAYS) tagImpacts(a.base.moods).lastOrNull()?.takeIf { it.diff <= -0.7 }?.let {
        add(Tip(Area.Mood, "Look closer at days tagged ${it.tag}", "${it.text} A line in the journal on those days may show why.", 40, "Journal"))
    }
    // Something the person does that already goes with better days.
    for (f in findings) {
        val (what, on) = f.id.split(':').let { it.first() to it.last() }
        if (!f.more || on !in setOf("mood", "energy")) continue
        val title = when (what) { "sleep-7" -> "Protect your 7 hours of sleep"; "workout" -> "Keep making time to move"; "water-goal" -> "Keep reaching your water goal"; else -> continue }
        add(Tip(Area.Mood, title, "${f.sentence} A pattern, not proof.", 50))
        break
    }
}
