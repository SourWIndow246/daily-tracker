package com.dailytracker.nativeapp.core

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** 'YYYY-MM-DD' in local time: the same keys the web app uses, so they sort and compare as text. */
typealias DateKey = String

fun LocalDate.key(): DateKey = toString()
fun DateKey.date(): LocalDate = LocalDate.parse(this)
fun todayKey(): DateKey = LocalDate.now().key()
fun DateKey.plusDays(n: Int): DateKey = date().plusDays(n.toLong()).key()

fun dateKeyOf(epochMs: Long, zone: ZoneId = ZoneId.systemDefault()): DateKey =
    Instant.ofEpochMilli(epochMs).atZone(zone).toLocalDate().key()

/** 0 = Sunday .. 6 = Saturday, as stored in `restDays` and `weekStartsOn`. */
fun DateKey.weekday(): Int = date().dayOfWeek.value % 7

fun DateKey.weekStart(weekStartsOn: Int): DateKey = plusDays(-((weekday() - weekStartsOn + 7) % 7))

/** Hours from bed time to wake time ("HH:mm"), wrapping past midnight. Equal times count as 0. */
fun hoursBetween(bed: String, wake: String): Double {
    fun minutes(t: String) = t.substringBefore(':').toInt() * 60 + t.substringAfter(':').toInt()
    val diff = minutes(wake) - minutes(bed)
    return Math.round((if (diff >= 0) diff else diff + 24 * 60) / 60.0 * 100) / 100.0
}
