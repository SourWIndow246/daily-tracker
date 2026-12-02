package com.dailytracker.app.steps

import android.app.*
import android.content.Context
import android.content.Intent
import android.hardware.*
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.provider.Settings
import androidx.core.app.NotificationCompat
import com.dailytracker.app.MainActivity
import com.dailytracker.app.R
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

internal fun Context.stepPrefs() = getSharedPreferences("phone_pedometer", Context.MODE_PRIVATE)
private fun Context.sensorManager() = getSystemService(Context.SENSOR_SERVICE) as SensorManager

internal fun Context.stepSensor(): Sensor? {
    val manager = sensorManager()
    return manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        ?: manager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)
}

class PhoneStepService : Service(), SensorEventListener {
    private var listening = false
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = stepPrefs()
        if (!prefs.getBoolean("enabled", false)) {
            stopSelf()
            return START_NOT_STICKY
        }
        try {
            val channel = "phone_steps"
            if (Build.VERSION.SDK_INT >= 26) {
                (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(
                    NotificationChannel(channel, "Step tracking", NotificationManager.IMPORTANCE_LOW)
                )
            }
            val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val notification = NotificationCompat.Builder(this, channel)
                .setSmallIcon(R.drawable.ic_widget_steps).setContentTitle("Counting phone steps")
                .setContentText("Manage step tracking in Goals and units.")
                .setOngoing(true).setContentIntent(open).build()
            startForeground(9104, notification)
            if (!listening) {
                val sensor = stepSensor()
                listening = sensor != null && sensorManager()
                    .registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
            }
            if (listening) return START_STICKY
        } catch (_: SecurityException) {
            // Permission may have changed after the user enabled tracking.
        }
        prefs.edit().putBoolean("enabled", false).remove("last").apply()
        stopSelf()
        return START_NOT_STICKY
    }

    override fun onSensorChanged(event: SensorEvent) {
        val prefs = stepPrefs()
        if (!prefs.getBoolean("enabled", false)) return
        val time = System.currentTimeMillis() - (SystemClock.elapsedRealtimeNanos() - event.timestamp) / 1_000_000
        val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(time))
        val edit = prefs.edit()
        val delta = if (event.sensor.type == Sensor.TYPE_STEP_DETECTOR) 1 else {
            val raw = event.values[0].toInt()
            val boot = Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT, -1)
            val previous = prefs.getInt("last", -1)
            edit.putInt("boot", boot).putInt("last", raw).putString("sampleDay", day)
            when {
                previous < 0 || prefs.getInt("boot", -2) != boot || raw < previous -> 0
                prefs.getString("sampleDay", null) != day -> (raw - previous).coerceIn(0, 1)
                else -> raw - previous
            }
        }
        if (delta > 0) {
            val total = (prefs.getInt("day:" + day, 0).toLong() + delta).coerceAtMost(200000).toInt()
            edit.putInt("day:" + day, total).putInt("pending:" + day, total)
        }
        edit.apply()
    }
    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    override fun onDestroy() {
        sensorManager().unregisterListener(this)
        super.onDestroy()
    }
}
