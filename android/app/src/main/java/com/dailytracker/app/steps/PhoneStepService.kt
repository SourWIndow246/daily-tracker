package com.dailytracker.app.steps

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.IBinder
import android.os.ResultReceiver
import android.os.SystemClock
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.IntentCompat
import com.dailytracker.app.MainActivity
import com.dailytracker.app.R
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

internal fun Context.stepPrefs() = getSharedPreferences("phone_pedometer", Context.MODE_PRIVATE)
private fun Context.sensorManager() = getSystemService(Context.SENSOR_SERVICE) as SensorManager

internal fun Context.hasStepSensor(): Boolean {
    val manager = sensorManager()
    return manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null ||
        manager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) != null
}

class PhoneStepService : Service(), SensorEventListener {
    private val sensors by lazy { sensorManager() }
    private val prefs by lazy { stepPrefs() }
    private val boot by lazy {
        Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT, -1)
    }
    private var registeredSensor: Sensor? = null
    private var previousCounter: StepCounterSample? = null
    private var lastTimestamp = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val result = intent?.let { IntentCompat.getParcelableExtra(it, START_RESULT, ResultReceiver::class.java) }
        if (prefs.getBoolean("enabled", false)) {
            try {
                if (registeredSensor == null) {
                    startForeground(NOTIFICATION_ID, createNotification())
                    registeredSensor = register(Sensor.TYPE_STEP_COUNTER) ?: register(Sensor.TYPE_STEP_DETECTOR)
                    if (registeredSensor?.type == Sensor.TYPE_STEP_COUNTER) {
                        val raw = prefs.getInt("last", -1)
                        val day = prefs.getString("sampleDay", null)
                        if (boot >= 0 && raw >= 0 && day != null && prefs.getInt("boot", -1) == boot) {
                            previousCounter = StepCounterSample(raw, boot, day)
                        }
                    } else {
                        // A later return to the counter must exclude steps recorded by the detector.
                        prefs.edit().remove("last").apply()
                    }
                }
                if (registeredSensor != null) {
                    result?.send(STARTED, null)
                    return START_STICKY
                }
            } catch (_: SecurityException) {
                // Permission may change after the app requested service startup.
            }
        }
        prefs.edit().putBoolean("enabled", false).remove("last").apply()
        result?.send(FAILED, null)
        stopSelf(startId)
        return START_NOT_STICKY
    }

    private fun register(type: Int): Sensor? {
        val sensor = sensors.getDefaultSensor(type) ?: return null
        return sensor.takeIf { sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL) }
    }

    private fun createNotification(): Notification {
        if (Build.VERSION.SDK_INT >= 26) {
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(
                NotificationChannel(CHANNEL, "Step tracking", NotificationManager.IMPORTANCE_LOW)
            )
        }
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_widget_steps)
            .setContentTitle("Counting phone steps")
            .setContentText("Manage step tracking in Goals and units.")
            .setOngoing(true)
            .setContentIntent(open)
            .build()
    }

    override fun onSensorChanged(event: SensorEvent) {
        if (event.sensor != registeredSensor || !prefs.getBoolean("enabled", false)) return
        val elapsed = SystemClock.elapsedRealtimeNanos()
        if (event.timestamp <= lastTimestamp || event.timestamp > elapsed) return
        val time = System.currentTimeMillis() - (elapsed - event.timestamp) / 1_000_000
        val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(time))
        val edit = prefs.edit()
        val delta = if (event.sensor.type == Sensor.TYPE_STEP_DETECTOR) {
            1
        } else {
            val reading = event.values.firstOrNull() ?: return
            if (!reading.isFinite() || reading < 0) return
            val sample = StepCounterSample(reading.toInt(), boot, day)
            val steps = sample.deltaFrom(previousCounter)
            previousCounter = sample
            edit.putInt("boot", boot).putInt("last", sample.raw).putString("sampleDay", day)
            steps
        }
        lastTimestamp = event.timestamp
        if (delta > 0) {
            val previousTotal = prefs.getInt("day:" + day, 0)
            val total = (previousTotal.toLong() + delta).coerceAtMost(MAX_DAILY_PHONE_STEPS.toLong()).toInt()
            if (total > previousTotal) {
                edit.putInt("day:" + day, total).putInt("pending:" + day, total)
            }
        }
        edit.apply()
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun onDestroy() {
        sensors.unregisterListener(this)
        super.onDestroy()
    }

    companion object {
        internal const val START_RESULT = "phone_steps_start_result"
        internal const val STARTED = 1
        private const val FAILED = 0
        private const val CHANNEL = "phone_steps"
        private const val NOTIFICATION_ID = 9104
        private const val MAX_DAILY_PHONE_STEPS = 200_000
    }
}
