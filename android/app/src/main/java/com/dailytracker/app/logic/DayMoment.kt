package com.dailytracker.app.logic

import com.dailytracker.app.core.DateKey

/** Tells when today goes from unfinished to finished: once a day, and never for merely opening a finished one. */
class DayMoment {
    private var unfinished: DateKey? = null
    private val marked = HashSet<DateKey>()

    fun seen(date: DateKey, full: Boolean): Boolean {
        if (!full) unfinished = date
        return full && unfinished == date && marked.add(date)
    }
}
