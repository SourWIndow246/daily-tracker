package com.dailytracker.app.steps

import android.Manifest
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import com.getcapacitor.*
import com.getcapacitor.annotation.*
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@CapacitorPlugin(name = "PhoneSteps", permissions = [
    Permission(alias = "activity", strings = [Manifest.permission.ACTIVITY_RECOGNITION])
])
class PhoneStepsPlugin : Plugin() {
    private fun permitted() = Build.VERSION.SDK_INT < 29 ||
        getPermissionState("activity") == PermissionState.GRANTED

    private fun service() = Intent(context, PhoneStepService::class.java)
    private fun launch() = ContextCompat.startForegroundService(context, service())

    override fun handleOnResume() {
        if (context.stepPrefs().getBoolean("enabled", false)) {
            try {
                if (permitted()) { launch(); return }
            } catch (_: RuntimeException) { /* Android refused the foreground start. */ }
            context.stepPrefs().edit().putBoolean("enabled", false).remove("last").apply()
        }
    }

    @PluginMethod fun start(call: PluginCall) {
        if (context.stepSensor() == null) { call.reject("This phone has no step sensor."); return }
        if (!permitted()) requestPermissionForAlias("activity", call, "activityResult")
        else activityResult(call)
    }
    @PermissionCallback private fun activityResult(call: PluginCall) {
        if (!permitted()) { call.reject("Allow Physical activity in Android settings to count steps."); return }
        activity.runOnUiThread {
            val prefs = context.stepPrefs()
            try {
                if (!prefs.getBoolean("enabled", false)) prefs.edit().remove("last").putBoolean("enabled", true).apply()
                launch()
                call.resolve()
            } catch (_: RuntimeException) {
                prefs.edit().putBoolean("enabled", false).apply()
                call.reject("Android could not start step tracking. Reopen the app and try again.")
            }
        }
    }

    @PluginMethod fun stop(call: PluginCall) = activity.runOnUiThread {
        context.stepPrefs().edit().putBoolean("enabled", false).remove("last").apply()
        context.stopService(service())
        call.resolve()
    }

    @PluginMethod fun clear(call: PluginCall) = activity.runOnUiThread {
        context.stepPrefs().edit().clear().apply()
        context.stopService(service())
        call.resolve()
    }

    @PluginMethod fun status(call: PluginCall) {
        val prefs = context.stepPrefs()
        val pending = JSObject()
        for ((key, value) in prefs.all) if (key.startsWith("pending:")) pending.put(key.substring(8), value)
        val result = JSObject()
        result.put("available", context.stepSensor() != null)
        result.put("enabled", prefs.getBoolean("enabled", false) && permitted())
        result.put("pending", pending)
        call.resolve(result)
    }

    @PluginMethod fun acknowledge(call: PluginCall) = activity.runOnUiThread {
        val prefs = context.stepPrefs()
        val day = call.getString("day")
        val total = call.getInt("steps")
        val key = "pending:" + day
        if (prefs.getInt(key, -1) == total) {
            val edit = prefs.edit().remove(key)
            val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            if (day != today) edit.remove("day:" + day)
            edit.apply()
        }
        call.resolve()
    }
}
