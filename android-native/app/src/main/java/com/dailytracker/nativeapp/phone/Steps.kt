package com.dailytracker.nativeapp.phone

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.provider.Settings
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.R
import com.dailytracker.nativeapp.core.dateKeyOf
import com.dailytracker.nativeapp.logic.addSteps
import com.dailytracker.nativeapp.logic.countedSteps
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
fun Context.keepCountingSteps() { if (countingSteps) runCatching { startForegroundService(Intent(this, StepService::class.java)) } }

/** Counts with the phone's own step counter while its quiet notification shows. */
class StepService : Service(), SensorEventListener {
    private val prefs by lazy { stepPrefs() }
    private val boot by lazy { Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT, -1) }
    private var listening = false
    private var saving: Job? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (listening) return START_STICKY
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("steps", "Step counting", NotificationManager.IMPORTANCE_LOW))
        val notice = Notification.Builder(this, "steps").setSmallIcon(R.drawable.ic_notice).setContentTitle("Counting your steps").setContentIntent(openIntent("Steps")).setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(9, notice, ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH) else startForeground(9, notice)
        } catch (e: SecurityException) {
            // The permission was taken back.
            stopSelf()
            return START_NOT_STICKY
        }
        val sensors = getSystemService(SensorManager::class.java)
        listening = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)?.let { sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL) } == true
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
        if (sum == 0) return
        val app = application as DailyApp
        // Saved a little later, not once per step.
        if (saving?.isActive != true) saving = app.scope.launch { delay(5_000); val now = prefs.getInt(day, 0); app.edit { addSteps(day, now, fromPhone = true) } }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    override fun onDestroy() { getSystemService(SensorManager::class.java).unregisterListener(this); super.onDestroy() }
}
