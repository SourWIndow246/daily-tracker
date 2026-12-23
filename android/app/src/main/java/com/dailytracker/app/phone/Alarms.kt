package com.dailytracker.app.phone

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
import com.dailytracker.app.DailyApp
import com.dailytracker.app.MainActivity
import com.dailytracker.app.R
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.date
import com.dailytracker.app.core.plusDays
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.missedReminders
import com.dailytracker.app.logic.remindersFrom
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

const val SCREEN = "screen"
private const val CHANNEL = "reminders"
private const val FOCUS_CHANNEL = "focus"

/** How long to wait before looking again when nothing is due: reminders are only planned a week ahead. */
private const val LOOK_AGAIN = 7 * 86_400_000L

/** How long a due reminder waits for the server to say it was already logged elsewhere. */
private const val ASK_FOR = 6_000L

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

private fun Context.alarmIntent(action: String): PendingIntent =
    PendingIntent.getBroadcast(this, action.hashCode(), Intent(this, AlarmReceiver::class.java).setAction(action), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

private fun Context.setAlarm(action: String, at: Long?) {
    val intent = alarmIntent(action)
    if (at == null) alarms().cancel(intent)
    else if (mayBeExact()) alarms().setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    else alarms().setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
}

private const val REMIND = "com.dailytracker.app.REMIND"
private const val FOCUS_END = "com.dailytracker.app.FOCUS_END"
private const val NEW_DAY = "com.dailytracker.app.NEW_DAY"

/** Widgets show the new day soon after midnight. It does not wake the phone for that. */
fun Context.alarmForNewDay() {
    val at = todayKey().plusDays(1).date().atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 5_000
    alarms().set(AlarmManager.RTC, at, alarmIntent(NEW_DAY))
}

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
    if (due in 1..now) for (r in missedReminders(data, local(due), local(now))) notice(CHANNEL, r.key, r.title, r.body, r.screen)
    val next = if (mayNotify()) remindersFrom(data, local(now)).firstOrNull()?.at?.atZone(zone)?.toInstant()?.toEpochMilli() else null
    prefs.edit().putLong("next", next ?: 0).apply()
    // With nothing in the coming days, a long pause for example, look again before the plan runs out.
    setAlarm(REMIND, next ?: if (mayNotify()) now + LOOK_AGAIN else null)
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext as DailyApp
        val done = goAsync()
        // It may have been ticked on the web since this phone last looked. Set before anything else runs, or
        // the look that every start of the app takes would show it first.
        val ask = intent.action == REMIND
        if (ask) app.askingFirst = true
        app.scope.launch {
            try {
                if (ask) try {
                    val pass = app.scope.launch { app.syncNow(first = listOf("medLogs", "habitLogs", "medications", "habits")) }
                    withTimeoutOrNull(ASK_FOR) { pass.join() }
                } finally {
                    app.askingFirst = false
                }
                if (intent.action == FOCUS_END) app.endFocusIfDue()
                // A restart or a changed clock drops alarms, so set them again whatever woke us.
                else { app.lookAtReminders(app.ready()); app.focus.value?.let { app.alarmForFocus(it.endsAt) }; app.keepCountingSteps() }
                updateWidgets(app, app.ready())
            } catch (e: Exception) {
                // The next change or opening the app looks again.
            } finally {
                done.finish()
            }
        }
    }
}
