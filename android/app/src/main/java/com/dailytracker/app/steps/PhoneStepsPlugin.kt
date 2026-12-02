package com.dailytracker.app.steps

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ResultReceiver
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(name = "PhoneSteps", permissions = [
    Permission(alias = "activity", strings = [Manifest.permission.ACTIVITY_RECOGNITION])
])
class PhoneStepsPlugin : Plugin() {
    private var pendingStart: PluginCall? = null

    private fun permitted() = Build.VERSION.SDK_INT < 29 ||
        getPermissionState("activity") == PermissionState.GRANTED

    private fun service() = Intent(context, PhoneStepService::class.java)

    override fun handleOnResume() {
        val prefs = context.stepPrefs()
        if (pendingStart != null || !prefs.getBoolean("enabled", false)) return
        if (permitted()) {
            try {
                ContextCompat.startForegroundService(context, service())
                return
            } catch (_: IllegalStateException) {
                // The activity may not yet be visible. Retry on the next resume.
                return
            } catch (_: SecurityException) {
                // Permission may have changed during resume.
            }
        }
        prefs.edit().putBoolean("enabled", false).remove("last").apply()
        context.stopService(service())
    }

    @PluginMethod
    fun start(call: PluginCall) = activity.runOnUiThread {
        if (pendingStart != null) {
            call.reject("Phone step tracking is already starting.")
        } else if (!context.hasStepSensor()) {
            call.reject("This phone has no step sensor.")
        } else {
            pendingStart = call
            if (permitted()) startService(call)
            else requestPermissionForAlias("activity", call, "activityResult")
        }
    }

    @PermissionCallback
    private fun activityResult(call: PluginCall?) = activity.runOnUiThread {
        if (call == null || pendingStart !== call) return@runOnUiThread
        if (permitted()) {
            startService(call)
        } else {
            pendingStart = null
            call.reject("Allow Physical activity in Android settings to count steps.")
        }
    }

    private fun startService(call: PluginCall) {
        val prefs = context.stepPrefs()
        val wasEnabled = prefs.getBoolean("enabled", false)
        if (!wasEnabled) prefs.edit().remove("last").putBoolean("enabled", true).apply()
        val result = object : ResultReceiver(Handler(Looper.getMainLooper())) {
            override fun onReceiveResult(resultCode: Int, resultData: Bundle?) {
                if (pendingStart !== call) return
                pendingStart = null
                if (resultCode == PhoneStepService.STARTED) call.resolve()
                else call.reject("Android could not register a phone step sensor.")
            }
        }
        try {
            ContextCompat.startForegroundService(
                context, service().putExtra(PhoneStepService.START_RESULT, result)
            )
        } catch (_: RuntimeException) {
            pendingStart = null
            if (!wasEnabled) prefs.edit().putBoolean("enabled", false).remove("last").apply()
            call.reject("Android could not start step tracking. Reopen the app and try again.")
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) = activity.runOnUiThread {
        context.stepPrefs().edit().putBoolean("enabled", false).remove("last").apply()
        stopService()
        call.resolve()
    }

    @PluginMethod
    fun clear(call: PluginCall) = activity.runOnUiThread {
        context.stepPrefs().edit().clear().apply()
        stopService()
        call.resolve()
    }

    private fun stopService() {
        pendingStart?.reject("Phone step tracking was stopped before it could start.")
        pendingStart = null
        context.stopService(service())
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val prefs = context.stepPrefs()
        val snapshot = prefs.all
        val pending = JSObject()
        for ((key, value) in snapshot) if (key.startsWith("pending:")) pending.put(key.substring(8), value)
        val result = JSObject()
        result.put("available", context.hasStepSensor())
        result.put("enabled", snapshot["enabled"] == true && permitted())
        result.put("pending", pending)
        call.resolve(result)
    }

    @PluginMethod
    fun acknowledge(call: PluginCall) = activity.runOnUiThread {
        val prefs = context.stepPrefs()
        val day = call.getString("day")
        val steps = call.getInt("steps")
        if (day != null && steps != null) {
            val key = "pending:" + day
            // Keep the day total so a later sample for this day is still cumulative.
            if (prefs.getInt(key, -1) == steps) prefs.edit().remove(key).apply()
        }
        call.resolve()
    }
}
