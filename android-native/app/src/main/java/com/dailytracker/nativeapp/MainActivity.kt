package com.dailytracker.nativeapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material.icons.outlined.TaskAlt
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.activity.compose.BackHandler
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.nativeapp.ui.DailyTheme
import com.dailytracker.nativeapp.ui.HabitsScreen
import com.dailytracker.nativeapp.ui.MeScreen
import com.dailytracker.nativeapp.ui.MoneyScreen
import com.dailytracker.nativeapp.ui.TasksScreen
import com.dailytracker.nativeapp.ui.TodayScreen
import com.dailytracker.nativeapp.ui.isDark
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.receiveAsFlow

enum class Tab(val icon: ImageVector) {
    Today(Icons.Outlined.WbSunny), Habits(Icons.Outlined.Repeat), Tasks(Icons.Outlined.TaskAlt),
    Money(Icons.Outlined.AccountBalanceWallet), Me(Icons.Outlined.AccountCircle),
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val app = application as DailyApp
        setContent {
            val snapshot by app.store.snapshot.collectAsStateWithLifecycle()
            val data = snapshot ?: return@setContent
            val dark = isDark(data.settings)
            LaunchedEffect(dark) {
                val clear = android.graphics.Color.TRANSPARENT
                val bars = if (dark) SystemBarStyle.dark(clear) else SystemBarStyle.light(clear, clear)
                enableEdgeToEdge(bars, bars)
            }
            DailyTheme(data.settings) {
                var tab by rememberSaveable { mutableStateOf(Tab.Today) }
                val screens = rememberSaveableStateHolder()
                val snackbar = remember { SnackbarHostState() }
                LaunchedEffect(Unit) {
                    // A newer message replaces the one showing.
                    app.messages.receiveAsFlow().collectLatest { m ->
                        val pressed = snackbar.showSnackbar(m.text, if (m.undo == null) null else "Undo", duration = if (m.undo == null) SnackbarDuration.Short else SnackbarDuration.Long)
                        if (pressed == SnackbarResult.ActionPerformed) m.undo?.let(app::edit)
                    }
                }
                BackHandler(tab != Tab.Today) { tab = Tab.Today }
                Scaffold(
                    containerColor = MaterialTheme.colorScheme.background,
                    snackbarHost = { SnackbarHost(snackbar) },
                    bottomBar = {
                        NavigationBar {
                            for (t in Tab.entries) NavigationBarItem(tab == t, { tab = t }, { Icon(t.icon, null) }, label = { Text(t.name) })
                        }
                    },
                ) { inner ->
                    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(inner)) {
                        Crossfade(tab, label = "tab") { t ->
                            screens.SaveableStateProvider(t) { 
                                when (t) {
                                    Tab.Today -> TodayScreen(app, data)
                                    Tab.Habits -> HabitsScreen(app, data)
                                    Tab.Tasks -> TasksScreen(app, data)
                                    Tab.Money -> MoneyScreen(app, data)
                                    Tab.Me -> MeScreen(app, data)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        (application as DailyApp).run { syncSoon(0); postRecurring() }
    }
}
