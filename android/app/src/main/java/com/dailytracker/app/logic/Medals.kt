package com.dailytracker.app.logic

/** Streaks worth a cheer. From 30 up there is a medal too. */
val MILESTONES = listOf(7, 30, 100, 365)

/** The milestone just stepped onto, or null. Loading a long streak, or losing one, is not a step. */
fun milestone(before: Int, now: Int): Int? = now.takeIf { it == before + 1 && it in MILESTONES }

/** The best medal a streak has earned, or null below 30. */
fun medalFor(best: Int): Int? = MILESTONES.lastOrNull { it in 30..best }
