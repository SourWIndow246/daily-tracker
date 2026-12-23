package com.dailytracker.app.phone

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.provider.Settings
import com.dailytracker.app.DailyApp
import com.dailytracker.app.R
import com.dailytracker.app.core.dateKeyOf
import com.dailytracker.app.core.plusDays
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.addSteps
import com.dailytracker.app.logic.countedSteps
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private fun Context.stepPrefs() = getSharedPreferences("steps", Context.MODE_PRIVATE)
fun Context.hasStepCounter(): Boolean = getSystemService(SensorManager::class.java).getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
var Context.countingSteps: Boolean
    get() = stepPrefs().getBoolean("on", false)
    set(on) {
        stepPrefs().edit().putBoolean("on", on).remove("last").apply()
        val service = Intent(this, StepService::class.java)
        if (on) startForegroundService(service) else stopService(service)
    }

/** Starts the counter again after the app was closed or updated. */
fun Context.keepCountingSteps() {
    if (!countingSteps) return
    // Asked before starting: Android closes an app that starts such a service and then may not show it.
    if (Build.VERSION.SDK_INT >= 29 && checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED) stepPrefs().edit().putBoolean("on", false).remove("last").apply()
    else runCatching { startForegroundService(Intent(this, StepService::class.java)) }
}

private const val SOON = 5_000L
private const val LATER = 10 * 60_000L

/**
 * Saves what the counter has for today and yesterday. The entries keep the higher number, so it can
 * be done at any time. It does not start a sync: the count goes along with the next one.
 */
suspend fun DailyApp.saveSteps() {
    ready()
    val counted = stepPrefs()
    val today = todayKey()
    store.edit { for (day in listOf(today.plusDays(-1), today)) addSteps(day, counted.getInt(day, 0), fromPhone = true) }
}

/** Counts with the phone's own step counter while its quiet notification shows. */
class StepService : Service(), SensorEventListener {
    private val prefs by lazy { stepPrefs() }
    private val boot by lazy { Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT, -1) }
    private var listening = false
    private var saving: Job? = null
    private var savingAt = 0L

    /** Soon while someone may be looking at the number, otherwise now and then: a walk is not a reason to keep the phone busy. */
    private fun saveSoon() {
        val app = application as DailyApp
        val wait = if (app.onScreen) SOON else LATER
        val at = SystemClock.elapsedRealtime() + wait
        if (saving?.isActive == true && savingAt <= at) return
        saving?.cancel()
        savingAt = at
        // What was counted stays in the preferences, so a save that fails is made up for by the next.
        saving = app.scope.launch { delay(wait); runCatching { app.saveSteps() } }
    }

    /** The switch goes off too, so the page does not claim to be counting. */
    private fun giveUp(): Int {
        prefs.edit().putBoolean("on", false).remove("last").apply()
        stopSelf()
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (listening) return START_STICKY
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("steps", "Step counting", NotificationManager.IMPORTANCE_LOW))
        val notice = Notification.Builder(this, "steps").setSmallIcon(R.drawable.ic_notice).setContentTitle("Counting your steps").setContentIntent(openIntent("Steps")).setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(9, notice, ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH) else startForeground(9, notice)
        } catch (e: SecurityException) {
            // The permission was taken back.
            return giveUp()
        } catch (e: IllegalStateException) {
            // Android did not allow it from the background just now. Opening the app starts it again.
            stopSelf()
            return START_NOT_STICKY
        }
        val sensors = getSystemService(SensorManager::class.java)
        listening = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)?.let { sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL) } == true
        if (!listening) return giveUp()
        // What was counted before the app was last closed, in case it had not been saved.
        (application as DailyApp).let { it.scope.launch { runCatching { it.saveSteps() } } }
        return START_STICKY
    }

    override fun onSensorChanged(event: SensorEvent) {
        val total = event.values.firstOrNull()?.takeIf { it.isFinite() && it >= 0 }?.toInt() ?: return
        // The counter runs since the phone started, so only what it gained since last time counts.
        val before = prefs.getInt("last", -1).takeIf { it >= 0 && prefs.getInt("boot", -2) == boot }
        val gained = countedSteps(before, total)
        val day = dateKeyOf(System.currentTimeMillis() - (SystemClock.elapsedRealtimeNanos() - event.timestamp) / 1_000_000)
        val sum = prefs.getInt(day, 0) + gained
        prefs.edit().putInt("last", total).putInt("boot", boot).putInt(day, sum).apply()
        if (sum > 0) saveSoon()
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    override fun onDestroy() { getSystemService(SensorManager::class.java).unregisterListener(this); super.onDestroy() }
}
