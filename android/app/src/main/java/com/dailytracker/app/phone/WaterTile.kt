package com.dailytracker.app.phone

import android.annotation.SuppressLint
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.dailytracker.app.DailyApp
import com.dailytracker.app.MainActivity
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.int
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.addWater
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** A glass of water from the quick settings. With an app lock on it shows nothing and opens the app. */
class WaterTile : TileService() {
    private val app get() = application as DailyApp

    override fun onStartListening() { app.scope.launch { runCatching { show(app.ready()) } } }

    override fun onClick() {
        app.scope.launch {
            runCatching {
                if (app.ready().settings.appLock != null) return@runCatching withContext(Dispatchers.Main) { openApp() }
                app.store.edit { addWater(todayKey(), 1) }
                val now = app.ready()
                show(now)
                updateWidgets(app, now)
                app.syncSoon()
                app.syncWhenConnected()
            }
        }
    }

    private suspend fun show(s: Snapshot) = withContext(Dispatchers.Main) {
        val tile = qsTile ?: return@withContext
        val glasses = s.on("waterLogs", todayKey()).firstOrNull()?.int("glasses") ?: 0
        val goal = s.settings.waterGoal
        val locked = s.settings.appLock != null
        val count = "$glasses of $goal"
        tile.state = if (!locked && glasses >= goal) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        // Before Android 10 a tile has a single line.
        tile.label = if (locked || Build.VERSION.SDK_INT >= 29) "Water +1" else "Water $count"
        if (Build.VERSION.SDK_INT >= 29) tile.subtitle = if (locked) "Locked" else count
        tile.updateTile()
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    private fun openApp() {
        @Suppress("DEPRECATION")
        if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(openIntent("Today"))
        else startActivityAndCollapse(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
