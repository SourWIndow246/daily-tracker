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
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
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
import androidx.activity.compose.BackHandler
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.nativeapp.ui.DailyTheme
import com.dailytracker.nativeapp.ui.MeScreen
import com.dailytracker.nativeapp.ui.TodayScreen
import com.dailytracker.nativeapp.ui.isDark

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
                var tab by rememberSaveable { mutableStateOf("today") }
                val screens = rememberSaveableStateHolder()
                val snackbar = remember { SnackbarHostState() }
                LaunchedEffect(Unit) { for (m in app.messages) snackbar.showSnackbar(m) }
                BackHandler(tab != "today") { tab = "today" }
                Scaffold(
                    containerColor = MaterialTheme.colorScheme.background,
                    snackbarHost = { SnackbarHost(snackbar) },
                    bottomBar = {
                        NavigationBar {
                            NavigationBarItem(tab == "today", { tab = "today" }, { Icon(Icons.Outlined.WbSunny, null) }, label = { Text("Today") })
                            NavigationBarItem(tab == "me", { tab = "me" }, { Icon(Icons.Outlined.AccountCircle, null) }, label = { Text("Me") })
                        }
                    },
                ) { inner ->
                    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(inner)) {
                        Crossfade(tab, label = "tab") { t ->
                            screens.SaveableStateProvider(t) { if (t == "today") TodayScreen(app, data) else MeScreen(app, data) }
                        }
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        (application as DailyApp).syncSoon(0)
    }
}
