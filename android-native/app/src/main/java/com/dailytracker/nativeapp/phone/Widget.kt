package com.dailytracker.nativeapp.phone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import com.dailytracker.nativeapp.DailyApp
import com.dailytracker.nativeapp.R
import com.dailytracker.nativeapp.core.Snapshot
import com.dailytracker.nativeapp.core.todayKey
import com.dailytracker.nativeapp.logic.Day
import com.dailytracker.nativeapp.logic.addWater
import com.dailytracker.nativeapp.logic.habitsOf
import com.dailytracker.nativeapp.logic.tapHabit
import kotlinx.coroutines.launch

private const val WATER = "com.dailytracker.nativeapp.WIDGET_WATER"
private const val HABIT = "com.dailytracker.nativeapp.WIDGET_HABIT"
private val ROWS = intArrayOf(R.id.habit1, R.id.habit2, R.id.habit3, R.id.habit4)

/** The home-screen widget: the day at a glance, water +1, and the next habits to tick. */
class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = work(context) { updateWidgets(it, it.store.open()) }

    override fun onReceive(context: Context, intent: Intent) {
        val habit = intent.getStringExtra("habit")
        when (intent.action) {
            WATER -> work(context) { app -> app.store.edit { addWater(todayKey(), 1) }; updateWidgets(app, app.store.open()); app.syncSoon() }
            HABIT -> work(context) { app ->
                val h = habitsOf(app.store.open()).firstOrNull { it.id == habit }
                if (h != null) app.store.edit { tapHabit(h, todayKey()) }
                updateWidgets(app, app.store.open())
                app.syncSoon()
            }
            else -> super.onReceive(context, intent)
        }
    }

    private fun work(context: Context, block: suspend (DailyApp) -> Unit) {
        val app = context.applicationContext as DailyApp
        val done = goAsync()
        app.scope.launch { try { block(app) } catch (e: Exception) { /* It draws again on the next change. */ } finally { done.finish() } }
    }
}

fun updateWidgets(app: DailyApp, data: Snapshot) {
    val manager = AppWidgetManager.getInstance(app) ?: return
    val ids = manager.getAppWidgetIds(ComponentName(app, TodayWidget::class.java))
    if (ids.isEmpty()) return
    val day = Day(data, todayKey())
    val views = RemoteViews(app.packageName, R.layout.widget_today)
    fun tap(action: String, habit: String? = null) = PendingIntent.getBroadcast(
        app, (action + habit).hashCode(), Intent(app, TodayWidget::class.java).setAction(action).putExtra("habit", habit),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    views.setOnClickPendingIntent(R.id.widget, app.openIntent("Today"))
    // With an app lock on, the widget says nothing about the day.
    val locked = data.settings.appLock != null
    views.setTextViewText(R.id.title, if (locked) "Daily is locked" else "Today · ${Math.round(day.progress * 100)}%")
    views.setViewVisibility(R.id.water, if (locked) View.GONE else View.VISIBLE)
    views.setTextViewText(R.id.water_text, "Water ${day.glasses} of ${day.waterGoal}")
    views.setOnClickPendingIntent(R.id.water_add, tap(WATER))
    val todo = if (locked) emptyList() else day.habits.filter { !it.done && !it.resting }
    ROWS.forEachIndexed { i, id ->
        val h = todo.getOrNull(i)
        views.setViewVisibility(id, if (h == null) View.GONE else View.VISIBLE)
        if (h != null) {
            views.setTextViewText(id, "○  ${h.habit.name}" + (h.habit.target?.let { "  ${h.count}/$it" } ?: ""))
            views.setContentDescription(id, "Tick ${h.habit.name}")
            views.setOnClickPendingIntent(id, tap(HABIT, h.habit.id))
        }
    }
    views.setViewVisibility(R.id.done, if (!locked && todo.isEmpty()) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.done, if (day.habitsDue > 0) "All habits done" else "Nothing due today")
    manager.updateAppWidget(ids, views)
}
