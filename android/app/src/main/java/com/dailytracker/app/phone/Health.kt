package com.dailytracker.app.phone

import android.content.Context
import android.os.Build
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.Instant
import java.time.Period
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.reflect.KClass

// Read only: steps, sleep and weight, each allowed by the person in Health Connect's own screen.

val HEALTH_TYPES: Map<String, KClass<out Record>> = linkedMapOf("Steps" to StepsRecord::class, "Sleep" to SleepSessionRecord::class, "Weight" to WeightRecord::class)
val HEALTH_PERMISSIONS: Set<String> = HEALTH_TYPES.values.map { HealthPermission.getReadPermission(it) }.toSet()

/** Health Connect only lends the last 30 days. */
private const val DAYS = 30

fun Context.healthClient(): HealthConnectClient? =
    if (Build.VERSION.SDK_INT >= 28 && HealthConnectClient.getSdkStatus(this) == HealthConnectClient.SDK_AVAILABLE) HealthConnectClient.getOrCreate(this) else null

suspend fun HealthConnectClient.allowed(): List<String> =
    permissionController.getGrantedPermissions().let { ok -> HEALTH_TYPES.filterValues { HealthPermission.getReadPermission(it) in ok }.keys.toList() }

private suspend fun <T : Record> HealthConnectClient.all(type: KClass<T>, from: Instant, to: Instant): List<T> {
    val out = ArrayList<T>()
    var page: String? = null
    // Thirty days is a handful of pages; the limit only stops a runaway loop.
    repeat(50) {
        val r = readRecords(ReadRecordsRequest(type, timeRangeFilter = TimeRangeFilter.between(from, to), pageToken = page))
        out += r.records
        page = r.pageToken ?: return out
    }
    return out
}

/** Reads what is allowed and saves what is new. Entries typed by hand are never touched. */
suspend fun DailyApp.readFromHealth(client: HealthConnectClient) {
    val zone = ZoneId.systemDefault()
    val today = todayKey()
    val first = today.plusDays(1 - DAYS)
    val from = first.plusDays(-1).date().atStartOfDay(zone).toInstant()
    val to = today.plusDays(1).date().atStartOfDay(zone).toInstant()
    fun offset(recorded: ZoneOffset?, at: Instant) = (recorded ?: zone.rules.getOffset(at)).totalSeconds
    val settings = ready().settings
    val allowed = client.allowed().filter(settings::readsHealth)
    if ("Steps" in allowed) {
        // Health Connect's own daily sum, so a phone and a watch are not counted twice.
        val days = client.aggregateGroupByPeriod(
            AggregateGroupByPeriodRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(first.date().atStartOfDay(), today.plusDays(1).date().atStartOfDay()), Period.ofDays(1)),
        ).mapNotNull { r -> r.result[StepsRecord.COUNT_TOTAL]?.let { r.startTime.toLocalDate().key() to it.coerceAtMost(Int.MAX_VALUE.toLong()).toInt() } }
        store.edit { days.forEach { (d, n) -> addSteps(d, n, fromPhone = false) } }
    }
    if ("Sleep" in allowed) {
        val awake = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED)
        val nights = client.all(SleepSessionRecord::class, from, to).map { r ->
            SleepSession(
                r.startTime.toEpochMilli(), r.endTime.toEpochMilli(), offset(r.startZoneOffset, r.startTime), offset(r.endZoneOffset, r.endTime),
                r.stages.filter { it.stage in awake }.sumOf { it.endTime.toEpochMilli() - it.startTime.toEpochMilli() },
            )
        }
        store.edit { addNights(nights, first, today) }
    }
    if ("Weight" in allowed) {
        val records = client.all(WeightRecord::class, from, to).map { WeighIn(it.time.toEpochMilli(), offset(it.zoneOffset, it.time), it.weight.inKilograms) }
        store.edit { addWeighIns(records) }
    }
}
