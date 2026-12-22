package com.dailytracker.nativeapp.phone

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.MainActivity
import com.dailytracker.nativeapp.R
import com.dailytracker.nativeapp.core.Snapshot
import com.dailytracker.nativeapp.logic.remindersFrom
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import kotlinx.coroutines.launch

const val SCREEN = "screen"
private const val CHANNEL = "reminders"
private const val FOCUS_CHANNEL = "focus"

/** A reminder this late is no longer worth showing (the phone was off). */
private const val TOO_LATE = 3 * 3_600_000L

fun Context.mayNotify(): Boolean =
    Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

private fun Context.notices() = getSystemService(NotificationManager::class.java)
private fun Context.alarms() = getSystemService(AlarmManager::class.java)
fun Context.mayBeExact(): Boolean = Build.VERSION.SDK_INT < 31 || alarms().canScheduleExactAlarms()

fun Context.openIntent(screen: String): PendingIntent = PendingIntent.getActivity(
    this, screen.hashCode(), Intent(this, MainActivity::class.java).putExtra(SCREEN, screen).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
)

fun Context.notice(channel: String, tag: String, title: String, body: String, screen: String) {
    if (!mayNotify()) return
    val name = if (channel == FOCUS_CHANNEL) "Focus timer" else "Reminders"
    notices().createNotificationChannel(NotificationChannel(channel, name, NotificationManager.IMPORTANCE_HIGH))
    notices().notify(
        tag, 1,
        Notification.Builder(this, channel).setSmallIcon(R.drawable.ic_notice).setContentTitle(title).setContentText(body)
            .setContentIntent(openIntent(screen)).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build(),
    )
}

private fun Context.setAlarm(action: String, at: Long?) {
    val intent = PendingIntent.getBroadcast(this, action.hashCode(), Intent(this, AlarmReceiver::class.java).setAction(action), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    if (at == null) alarms().cancel(intent)
    else if (mayBeExact()) alarms().setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    else alarms().setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
}

private const val REMIND = "com.dailytracker.nativeapp.REMIND"
private const val FOCUS_END = "com.dailytracker.nativeapp.FOCUS_END"

fun Context.alarmForFocus(at: Long?) = setAlarm(FOCUS_END, at)
fun Context.noticeFocusEnd(onBreak: Boolean, title: String) =
    notice(FOCUS_CHANNEL, "focus", if (onBreak) "Break over" else "Focus finished", title.ifBlank { if (onBreak) "Ready for another round?" else "Time for a break." }, "Focus")

/**
 * Shows what has come due since the last look, then sets the one alarm for whatever is next.
 * Safe to call at any time: after a change, after a restart, or when the alarm rings late.
 */
@Synchronized
fun Context.lookAtReminders(data: Snapshot) {
    val prefs = getSharedPreferences("alarms", Context.MODE_PRIVATE)
    val zone = ZoneId.systemDefault()
    fun local(ms: Long) = LocalDateTime.ofInstant(Instant.ofEpochMilli(ms), zone)
    val now = System.currentTimeMillis()
    val due = prefs.getLong("next", 0)
    if (due in (now - TOO_LATE)..now) {
        for (r in remindersFrom(data, local(due - 1000)).takeWhile { !it.at.isAfter(local(now)) }) notice(CHANNEL, r.key, r.title, r.body, r.screen)
    }
    val next = if (mayNotify()) remindersFrom(data, local(now)).firstOrNull()?.at?.atZone(zone)?.toInstant()?.toEpochMilli() else null
    prefs.edit().putLong("next", next ?: 0).apply()
    setAlarm(REMIND, next)
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext as DailyApp
        val done = goAsync()
        app.scope.launch {
            try {
                if (intent.action == FOCUS_END) app.endFocusIfDue()
                // A restart or a changed clock drops alarms, so set them again whatever woke us.
                else { app.lookAtReminders(app.store.open()); app.focus.value?.let { app.alarmForFocus(it.endsAt) }; app.keepCountingSteps() }
                updateWidgets(app, app.store.open())
            } catch (e: Exception) {
                // The next change or opening the app looks again.
            } finally {
                done.finish()
            }
        }
    }
}
