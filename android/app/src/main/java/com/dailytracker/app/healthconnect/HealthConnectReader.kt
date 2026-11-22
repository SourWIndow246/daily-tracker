package com.dailytracker.app.healthconnect

import android.os.Build
import androidx.annotation.RequiresApi
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.reflect.KClass

/**
 * Read-only access to Health Connect for the three things Daily Tracker shows: steps, sleep and
 * weight. Everything here is plain data in, plain data out (JSON for the web layer); the mapping to
 * Daily Tracker's own rows happens in TypeScript where it is unit tested.
 *
 * Health Connect's client needs Android 9 (API 28) for the provider check and java.time (API 26),
 * while the app itself supports API 24, so every entry point is guarded by the plugin class.
 */
@RequiresApi(Build.VERSION_CODES.P)
internal class HealthConnectReader(private val client: HealthConnectClient) {

    /** Plugin-level names mapped to the Health Connect record classes. */
    private val recordTypes: Map<String, KClass<out Record>> = mapOf(
        "steps" to StepsRecord::class,
        "sleep" to SleepSessionRecord::class,
        "weight" to WeightRecord::class,
    )

    fun permissionFor(type: String): String? =
        recordTypes[type]?.let { HealthPermission.getReadPermission(it) }

    /** Which of the three types may be read right now. */
    suspend fun grantedTypes(): List<String> {
        val granted = client.permissionController.getGrantedPermissions()
        return recordTypes.keys.filter { type ->
            val permission = permissionFor(type)
            permission != null && granted.contains(permission)
        }
    }

    /**
     * Steps per local calendar day from [start] to [end] inclusive. Uses Health Connect's own
     * aggregation, which merges overlapping sources (phone and watch) instead of double counting.
     */
    suspend fun steps(start: LocalDate, end: LocalDate): JSArray {
        val rows = client.aggregateGroupByPeriod(
            AggregateGroupByPeriodRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(
                    start.atStartOfDay(),
                    end.plusDays(1).atStartOfDay(),
                ),
                timeRangeSlicer = Period.ofDays(1),
            ),
        )
        val out = JSArray()
        for (row in rows) {
            val count = row.result[StepsRecord.COUNT_TOTAL] ?: continue
            out.put(
                JSObject()
                    .put("date", row.startTime.toLocalDate().toString())
                    .put("steps", count),
            )
        }
        return out
    }

    /**
     * Sleep sessions that overlap [start]..[end] (a day either side, so a night that crosses
     * midnight is whole). Times are epoch milliseconds plus the UTC offset the session was
     * recorded in, so the web layer can work out local bed and wake times without a time zone.
     * "awakeMs" is the time inside the session spent awake or out of bed (0 without stages).
     */
    suspend fun sleep(start: LocalDate, end: LocalDate): JSArray {
        val zone = ZoneId.systemDefault()
        val from = start.minusDays(1).atStartOfDay(zone).toInstant()
        val to = end.plusDays(2).atStartOfDay(zone).toInstant()
        val out = JSArray()
        for (record in readAll(SleepSessionRecord::class, from, to)) {
            var awakeMs = 0L
            for (stage in record.stages) {
                if (stage.stage == SleepSessionRecord.STAGE_TYPE_AWAKE ||
                    stage.stage == SleepSessionRecord.STAGE_TYPE_OUT_OF_BED ||
                    stage.stage == SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED
                ) {
                    awakeMs += stage.endTime.toEpochMilli() - stage.startTime.toEpochMilli()
                }
            }
            out.put(
                JSObject()
                    .put("startMs", record.startTime.toEpochMilli())
                    .put("endMs", record.endTime.toEpochMilli())
                    .put("startOffsetSec", offsetSeconds(record.startZoneOffset, record.startTime, zone))
                    .put("endOffsetSec", offsetSeconds(record.endZoneOffset, record.endTime, zone))
                    .put("awakeMs", awakeMs),
            )
        }
        return out
    }

    /** Weigh-ins between [start] and [end] inclusive, in kilograms. */
    suspend fun weight(start: LocalDate, end: LocalDate): JSArray {
        val zone = ZoneId.systemDefault()
        val from = start.minusDays(1).atStartOfDay(zone).toInstant()
        val to = end.plusDays(2).atStartOfDay(zone).toInstant()
        val out = JSArray()
        for (record in readAll(WeightRecord::class, from, to)) {
            out.put(
                JSObject()
                    .put("timeMs", record.time.toEpochMilli())
                    .put("offsetSec", offsetSeconds(record.zoneOffset, record.time, zone))
                    .put("kg", record.weight.inKilograms),
            )
        }
        return out
    }

    /** Every record of one type in [from, to), following Health Connect's page tokens. */
    private suspend fun <T : Record> readAll(
        type: KClass<T>,
        from: Instant,
        to: Instant,
    ): List<T> {
        val all = ArrayList<T>()
        var token: String? = null
        var pages = 0
        do {
            val response = client.readRecords(
                ReadRecordsRequest(
                    type,
                    timeRangeFilter = TimeRangeFilter.between(from, to),
                    pageToken = token,
                ),
            )
            all.addAll(response.records)
            token = response.pageToken
            pages++
        } while (token != null && pages < MAX_PAGES)
        return all
    }

    /** The offset a record was written with, else the phone's offset at that moment. */
    private fun offsetSeconds(recorded: ZoneOffset?, at: Instant, zone: ZoneId): Int =
        (recorded ?: zone.rules.getOffset(at)).totalSeconds

    private companion object {
        /** 30 days of records is a handful of pages; this only stops a runaway loop. */
        const val MAX_PAGES = 50
    }
}
