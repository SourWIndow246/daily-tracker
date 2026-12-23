package com.dailytracker.app.phone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import com.dailytracker.app.DailyApp
import com.dailytracker.app.R
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.bool
import com.dailytracker.app.core.date
import com.dailytracker.app.core.id
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.*
import com.dailytracker.app.widget.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.launch

private val WEEKDAY = DateTimeFormatter.ofPattern("EEE d MMM", Locale.UK)
private const val WATER = "com.dailytracker.app.TAP_WATER"
private const val HABIT = "com.dailytracker.app.TAP_HABIT"
private val ICONS = mapOf(
    "habits" to R.drawable.ic_widget_open, "done" to R.drawable.ic_widget_done, "water" to R.drawable.ic_widget_water, "spent" to R.drawable.ic_widget_spent,
    "meds" to R.drawable.ic_widget_meds, "steps" to R.drawable.ic_widget_steps, "focus" to R.drawable.ic_widget_focus,
)

// What each big widget shows, in the file and under the names the old version used, so placed widgets keep their choice.
private val Context.chosen get() = getSharedPreferences("daily_widget_config", Context.MODE_PRIVATE)
fun Context.sectionsOf(widget: Int): List<String> = widgetSections(chosen.getString("sections_$widget", null))
fun Context.setSections(widget: Int, sections: List<String>) = chosen.edit().putString("sections_$widget", sections.joinToString(",")).apply()

/** Runs a little work on the data from a receiver, off the main thread. */
private fun BroadcastReceiver.work(context: Context, block: suspend (DailyApp) -> Unit) {
    val app = context.applicationContext as DailyApp
    val done = goAsync()
    app.scope.launch { try { block(app) } catch (e: Exception) { /* It draws again on the next change. */ } finally { done.finish() } }
}

/** All the widgets: they only ask to be drawn. */
open class HomeWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = work(context) { updateWidgets(it, it.ready()) }

    // A taller widget has room for more.
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = work(context) { updateWidgets(it, it.ready()) }
    override fun onDeleted(context: Context, ids: IntArray) = ids.forEach { context.chosen.edit().remove("sections_$it").apply() }
}

/** Taps on a widget. Not open to other apps. */
class WidgetTaps : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = work(context) { app ->
        val data = app.ready()
        val habit = habitsOf(data).firstOrNull { it.id == intent.getStringExtra("habit") }
        if (intent.action == WATER) app.store.edit { addWater(todayKey(), 1) }
        // Only habits still to do are listed, so a second tap while it is being saved must not take the first one back.
        else if (intent.action == HABIT && habit != null) app.store.edit { if (logsOn(habit.id, todayKey()).none { it.bool("done") == true }) tapHabit(habit, todayKey()) }
        updateWidgets(app, app.ready())
        app.syncSoon()
        // This process may be gone before that.
        app.syncWhenConnected()
    }
}

private fun DailyApp.tap(action: String, habit: String? = null) = PendingIntent.getBroadcast(
    this, (action + habit).hashCode(), Intent(this, WidgetTaps::class.java).setAction(action).putExtra("habit", habit),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
)

/** Draws every widget on the home screen. With an app lock on, they say nothing about the day. */
fun updateWidgets(app: DailyApp, data: Snapshot) {
    val manager = AppWidgetManager.getInstance(app) ?: return
    fun ids(type: Class<out HomeWidget>) = manager.getAppWidgetIds(ComponentName(app, type))
    val habits = ids(TodayWidgetProvider::class.java)
    val own = ids(DailyWidgetProvider::class.java)
    val water = ids(WaterWidgetProvider::class.java)
    val spent = ids(SpentWidgetProvider::class.java)
    if (habits.isEmpty() && own.isEmpty() && water.isEmpty() && spent.isEmpty()) return
    app.alarmForNewDay()
    val day = Day(data, todayKey())
    val locked = data.settings.appLock != null
    fun big(id: Int, sections: List<String>) {
        val rows = widgetRows(data, day, sections, day.date)
        val size = manager.getAppWidgetOptions(id)
        fun tall(key: String) = dayViews(app, day, rows, size.getInt(key), locked)
        // Lying down a widget is lower, so it shows less.
        manager.updateAppWidget(id, RemoteViews(tall(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT), tall(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)))
    }
    habits.forEach { big(it, listOf("habits", "water")) }
    own.forEach { big(it, app.sectionsOf(it)) }
    if (water.isNotEmpty()) manager.updateAppWidget(water, smallViews(app, "Water", "${day.glasses} of ${day.waterGoal}", "Today", locked, addsWater = true))
    if (spent.isNotEmpty()) manager.updateAppWidget(spent, smallViews(app, "Spent today", money(day.spent), "Money", locked, addsWater = false))
}

private fun smallViews(app: DailyApp, title: String, value: String, screen: String, locked: Boolean, addsWater: Boolean) = RemoteViews(app.packageName, R.layout.widget_small).apply {
    setOnClickPendingIntent(R.id.widget, app.openIntent(screen))
    setTextViewText(R.id.title, if (locked) "Locked" else title)
    setTextViewText(R.id.value, if (locked) "–" else value)
    setViewVisibility(R.id.water_add, if (addsWater && !locked) View.VISIBLE else View.GONE)
    if (addsWater) setOnClickPendingIntent(R.id.water_add, app.tap(WATER))
}

private const val HEAD = 30
private const val ROW = 40

private fun dayViews(app: DailyApp, day: Day, blocks: List<List<WidgetRow>>, height: Int, locked: Boolean): RemoteViews {
    val views = RemoteViews(app.packageName, R.layout.widget_today)
    views.setOnClickPendingIntent(R.id.widget, app.openIntent("Today"))
    views.setTextViewText(R.id.title, if (locked) "Daily is locked" else WEEKDAY.format(day.date.date()))
    views.setTextViewText(R.id.share, if (locked) "" else "${Math.round(day.progress * 100)}%")
    views.removeAllViews(R.id.rows)
    if (locked) return views
    // Bigger letters need taller lines. A home screen that does not say how tall it is gets the usual size.
    val each = maxOf(ROW, (ROW * app.resources.configuration.fontScale).toInt())
    val room = ((if (height > 0) height else 180) - 24 - HEAD) / each
    fitRows(blocks, maxOf(1, room)).forEach { r ->
        val line = RemoteViews(app.packageName, R.layout.widget_row)
        line.setImageViewResource(R.id.icon, ICONS.getValue(r.icon))
        line.setTextViewText(R.id.text, r.text)
        line.setTextViewText(R.id.side, r.side)
        line.setOnClickPendingIntent(R.id.row, if (r.habit != null) app.tap(HABIT, r.habit) else app.openIntent(r.screen))
        if (r.habit != null) line.setContentDescription(R.id.icon, "Tick")
        line.setViewVisibility(R.id.add, if (r.water) View.VISIBLE else View.GONE)
        if (r.water) line.setOnClickPendingIntent(R.id.add, app.tap(WATER))
        views.addView(R.id.rows, line)
    }
    return views
}
