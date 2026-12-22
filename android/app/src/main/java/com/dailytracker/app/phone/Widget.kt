package com.dailytracker.app.phone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import com.dailytracker.app.DailyApp
import com.dailytracker.app.R
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.Day
import com.dailytracker.app.logic.addWater
import com.dailytracker.app.logic.habitsOf
import com.dailytracker.app.logic.money
import com.dailytracker.app.logic.tapHabit
import com.dailytracker.app.widget.*
import kotlinx.coroutines.launch

private const val WATER = "com.dailytracker.app.TAP_WATER"
private const val HABIT = "com.dailytracker.app.TAP_HABIT"
private val ROWS = intArrayOf(R.id.habit1, R.id.habit2, R.id.habit3, R.id.habit4)

/** Runs a little work on the data from a receiver, off the main thread. */
private fun BroadcastReceiver.work(context: Context, block: suspend (DailyApp) -> Unit) {
    val app = context.applicationContext as DailyApp
    val done = goAsync()
    app.scope.launch { try { block(app) } catch (e: Exception) { /* It draws again on the next change. */ } finally { done.finish() } }
}

/** All the widgets: they only ask to be drawn. */
open class HomeWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = work(context) { updateWidgets(it, it.ready()) }
}

/** Taps on a widget. Not open to other apps. */
class WidgetTaps : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = work(context) { app ->
        val data = app.ready()
        val habit = habitsOf(data).firstOrNull { it.id == intent.getStringExtra("habit") }
        if (intent.action == WATER) app.store.edit { addWater(todayKey(), 1) }
        else if (intent.action == HABIT && habit != null) app.store.edit { tapHabit(habit, todayKey()) }
        updateWidgets(app, app.ready())
        app.syncSoon()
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
    val big = ids(TodayWidgetProvider::class.java) + ids(DailyWidgetProvider::class.java)
    val water = ids(WaterWidgetProvider::class.java)
    val spent = ids(SpentWidgetProvider::class.java)
    if (big.isEmpty() && water.isEmpty() && spent.isEmpty()) return
    val day = Day(data, todayKey())
    val locked = data.settings.appLock != null
    if (big.isNotEmpty()) manager.updateAppWidget(big, dayViews(app, day, locked))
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

private fun dayViews(app: DailyApp, day: Day, locked: Boolean): RemoteViews {
    val views = RemoteViews(app.packageName, R.layout.widget_today)
    views.setOnClickPendingIntent(R.id.widget, app.openIntent("Today"))
    views.setTextViewText(R.id.title, if (locked) "Daily is locked" else "Today · ${Math.round(day.progress * 100)}%")
    views.setViewVisibility(R.id.water, if (locked) View.GONE else View.VISIBLE)
    views.setTextViewText(R.id.water_text, "Water ${day.glasses} of ${day.waterGoal}")
    views.setOnClickPendingIntent(R.id.water_add, app.tap(WATER))
    val todo = if (locked) emptyList() else day.habits.filter { !it.done && !it.resting }
    ROWS.forEachIndexed { i, id ->
        val h = todo.getOrNull(i)
        views.setViewVisibility(id, if (h == null) View.GONE else View.VISIBLE)
        if (h != null) {
            views.setTextViewText(id, "○  ${h.habit.name}" + (h.habit.target?.let { "  ${h.count}/$it" } ?: ""))
            views.setContentDescription(id, "Tick ${h.habit.name}")
            views.setOnClickPendingIntent(id, app.tap(HABIT, h.habit.id))
        }
    }
    views.setViewVisibility(R.id.done, if (!locked && todo.isEmpty()) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.done, if (day.habitsDue > 0) "All habits done" else "Nothing due today")
    return views
}
