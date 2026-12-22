package com.dailytracker.app.logic

private val OPEN = Regex("(?i)dailytracker://open/([a-z]+)/?")

/**
 * Where a shortcut on the app's icon leads: a screen, or "add:" and what to add. Only the listed
 * ones do anything; an unknown one of ours opens Today and any other link is ignored.
 */
fun shortcutTarget(link: String?): String? = OPEN.matchEntire(link.orEmpty())?.let {
    when (it.groupValues[1].lowercase()) {
        "water" -> "add:Water"
        "task" -> "add:Task"
        "weight" -> "add:Weight"
        "money" -> "Money"
        "meds" -> "Medicines"
        else -> "Today"
    }
}
