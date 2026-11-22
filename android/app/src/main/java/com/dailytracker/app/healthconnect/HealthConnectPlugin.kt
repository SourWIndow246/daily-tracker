package com.dailytracker.app.healthconnect

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.annotation.ChecksSdkIntAtLeast
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.DateTimeException
import java.time.LocalDate
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Capacitor bridge to Android Health Connect, read-only: steps, sleep and weight.
 *
 * JS name "HealthConnect" (see src/features/healthConnect/hc.plugin.ts for the typed wrapper).
 * Registered by hand in MainActivity (this is an app-local plugin, not an npm package).
 *
 * Health Connect's client is a Kotlin suspend API, so each method launches a coroutine on the main
 * dispatcher (the client does its IPC off the main thread itself) and always settles the call.
 */
// Every Health Connect call sits behind supported() (Android 9+); lint cannot see through that helper.
@SuppressLint("NewApi")
@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        scope.cancel()
    }

    /** True when the phone is new enough for the Health Connect client at all (Android 9+). */
    @ChecksSdkIntAtLeast(api = Build.VERSION_CODES.P)
    private fun supported(): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

    /** Runs [block] and turns any failure into a rejected call, so the app never crashes on one. */
    private fun launchSafely(call: PluginCall, block: suspend () -> Unit) {
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: SecurityException) {
                Log.w(TAG, "Health Connect permission missing", e)
                call.reject(e.message ?: "Permission denied", "permission-denied", e)
            } catch (e: Throwable) {
                Log.w(TAG, "Health Connect call failed", e)
                val cause = e as? Exception ?: Exception(e)
                call.reject(e.message ?: "Health Connect call failed", "failed", cause)
            }
        }
    }

    /** A ready reader, or null after rejecting the call because Health Connect is not usable. */
    private fun readerOrReject(call: PluginCall): HealthConnectReader? {
        if (!supported()) {
            call.reject("Health Connect needs Android 9 or newer", "unsupported")
            return null
        }
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available", "unavailable")
            return null
        }
        return HealthConnectReader(HealthConnectClient.getOrCreate(context))
    }

    private fun typesArg(call: PluginCall): List<String> {
        val raw = call.getArray("types") ?: return DEFAULT_TYPES
        val out = ArrayList<String>()
        for (i in 0 until raw.length()) {
            val t = raw.optString(i)
            if (t in DEFAULT_TYPES && t !in out) out.add(t)
        }
        return out
    }

    private fun toJson(values: Collection<String>): JSArray {
        val arr = JSArray()
        for (v in values) arr.put(v)
        return arr
    }

    private fun statusPayload(status: String, granted: Collection<String>): JSObject =
        JSObject().put("status", status).put("granted", toJson(granted))

    /** "available", "update-required" (not installed, or too old) or "unsupported", plus granted types. */
    @PluginMethod
    fun getStatus(call: PluginCall) {
        if (!supported()) {
            call.resolve(statusPayload("unsupported", emptyList()))
            return
        }
        launchSafely(call) {
            when (HealthConnectClient.getSdkStatus(context)) {
                HealthConnectClient.SDK_AVAILABLE -> {
                    val reader = HealthConnectReader(HealthConnectClient.getOrCreate(context))
                    call.resolve(statusPayload("available", reader.grantedTypes()))
                }
                HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                    call.resolve(statusPayload("update-required", emptyList()))
                else -> call.resolve(statusPayload("unsupported", emptyList()))
            }
        }
    }

    /**
     * Shows Health Connect's permission screen for the wanted types (resolves at once when they are
     * all granted already). Resolves with { granted, denied }. After two refusals Android stops
     * showing the screen and answers "denied" immediately.
     */
    @PluginMethod
    fun requestHealthPermissions(call: PluginCall) {
        val reader = readerOrReject(call) ?: return
        val wanted = typesArg(call)
        launchSafely(call) {
            val permissions = wanted.mapNotNull { reader.permissionFor(it) }.toSet()
            val granted = reader.grantedTypes()
            if (granted.containsAll(wanted)) {
                call.resolve(permissionPayload(wanted, granted))
                return@launchSafely
            }
            val contract = PermissionController.createRequestPermissionResultContract()
            startActivityForResult(
                call,
                contract.createIntent(context, permissions),
                "handlePermissionResult",
            )
        }
    }

    @ActivityCallback
    private fun handlePermissionResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val reader = readerOrReject(call) ?: return
        val wanted = typesArg(call)
        Log.d(TAG, "Permission screen closed with result code ${result.resultCode}")
        launchSafely(call) {
            call.resolve(permissionPayload(wanted, reader.grantedTypes()))
        }
    }

    private fun permissionPayload(wanted: List<String>, granted: List<String>): JSObject =
        JSObject()
            .put("granted", toJson(wanted.filter { it in granted }))
            .put("denied", toJson(wanted.filter { it !in granted }))

    /** Steps per local day: { days: [{ date: "YYYY-MM-DD", steps }] }. */
    @PluginMethod
    fun readSteps(call: PluginCall) {
        val range = rangeOrReject(call) ?: return
        val reader = readerOrReject(call) ?: return
        launchSafely(call) {
            call.resolve(JSObject().put("days", reader.steps(range.first, range.second)))
        }
    }

    /** Sleep sessions: { sessions: [{ startMs, endMs, startOffsetSec, endOffsetSec, awakeMs }] }. */
    @PluginMethod
    fun readSleep(call: PluginCall) {
        val range = rangeOrReject(call) ?: return
        val reader = readerOrReject(call) ?: return
        launchSafely(call) {
            call.resolve(JSObject().put("sessions", reader.sleep(range.first, range.second)))
        }
    }

    /** Weigh-ins: { records: [{ timeMs, offsetSec, kg }] }. */
    @PluginMethod
    fun readWeight(call: PluginCall) {
        val range = rangeOrReject(call) ?: return
        val reader = readerOrReject(call) ?: return
        launchSafely(call) {
            call.resolve(JSObject().put("records", reader.weight(range.first, range.second)))
        }
    }

    /** startDate and endDate as "YYYY-MM-DD" (local days, inclusive). */
    private fun rangeOrReject(call: PluginCall): Pair<LocalDate, LocalDate>? {
        if (!supported()) {
            call.reject("Health Connect needs Android 9 or newer", "unsupported")
            return null
        }
        val startText = call.getString("startDate")
        val endText = call.getString("endDate")
        if (startText == null || endText == null) {
            call.reject("startDate and endDate are required", "bad-range")
            return null
        }
        return try {
            val start = LocalDate.parse(startText)
            val end = LocalDate.parse(endText)
            if (end.isBefore(start)) {
                call.reject("endDate is before startDate", "bad-range")
                null
            } else {
                Pair(start, end)
            }
        } catch (e: DateTimeException) {
            call.reject("startDate and endDate must be YYYY-MM-DD", "bad-range", e)
            null
        }
    }

    /** Opens Health Connect's own screen where the person can change what this app may read. */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        if (!supported()) {
            call.reject("Health Connect needs Android 9 or newer", "unsupported")
            return
        }
        try {
            val intent = HealthConnectClient.getHealthConnectManageDataIntent(context)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            call.resolve()
        } catch (e: ActivityNotFoundException) {
            call.reject("Health Connect settings could not be opened", "failed", e)
        }
    }

    /** Opens Health Connect's Google Play page, to install or update it. */
    @PluginMethod
    fun openPlayStore(call: PluginCall) {
        val market = Uri.parse(
            "market://details?id=$PROVIDER_PACKAGE&url=healthconnect%3A%2F%2Fonboarding",
        )
        val web = Uri.parse("https://play.google.com/store/apps/details?id=$PROVIDER_PACKAGE")
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, market).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            call.resolve()
        } catch (e: ActivityNotFoundException) {
            try {
                context.startActivity(Intent(Intent.ACTION_VIEW, web).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                call.resolve()
            } catch (e2: ActivityNotFoundException) {
                call.reject("Google Play could not be opened", "failed", e2)
            }
        }
    }

    private companion object {
        const val TAG = "HealthConnect"
        const val PROVIDER_PACKAGE = "com.google.android.apps.healthdata"
        val DEFAULT_TYPES = listOf("steps", "sleep", "weight")
    }
}
