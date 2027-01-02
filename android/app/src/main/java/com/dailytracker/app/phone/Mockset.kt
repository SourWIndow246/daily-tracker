package com.dailytracker.app.phone

import android.content.Context
import android.database.Cursor
import android.net.Uri
import com.dailytracker.app.BuildConfig
import com.dailytracker.app.logic.ExamDay
import com.dailytracker.app.logic.DoneTest

private val MOCKSET = if (BuildConfig.DEBUG) "com.mockset.app.debug.shared" else "com.mockset.app.shared"

private fun <T> Context.readMockset(what: String, row: (Cursor) -> T): List<T>? =
    contentResolver.query(Uri.parse("content://$MOCKSET/$what"), null, null, null, null)?.use { c ->
        buildList { while (c.moveToNext()) add(row(c)) }
    }

private fun Cursor.text(name: String): String = getString(getColumnIndexOrThrow(name)).orEmpty()

/** Null when Mockset is not on this phone, or the person has not switched sharing on there. */
fun Context.fromMockset(): Pair<List<DoneTest>, List<ExamDay>>? {
    val tests = readMockset("tests") {
        DoneTest(it.text("id"), it.getLong(it.getColumnIndexOrThrow("startedAt")), it.getInt(it.getColumnIndexOrThrow("minutes")), it.text("label"))
    } ?: return null
    val exams = readMockset("exams") { ExamDay(it.text("id"), it.text("title"), it.text("date")) } ?: return null
    return tests to exams
}
