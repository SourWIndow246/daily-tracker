package com.dailytracker.app

import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.os.Bundle
import android.view.MotionEvent
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.PredictiveBackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalAccessibilityManager
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.core.Settings
import com.dailytracker.app.core.Snapshot
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.dailytracker.app.core.int
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.addWater
import com.dailytracker.app.logic.lockDue
import com.dailytracker.app.logic.opening
import com.dailytracker.app.logic.shortcutTarget
import com.dailytracker.app.phone.SCREEN
import com.dailytracker.app.phone.saveSteps
import com.dailytracker.app.phone.syncWhenConnected
import com.dailytracker.app.sync.Supabase
import com.dailytracker.app.ui.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch

enum class Tab(val icon: ImageVector) { Today(Lines.Sun), Habits(Lines.Repeat), Trends(Lines.Trend), Me(Lines.Person) }

class MainActivity : ComponentActivity() {
    private val app get() = application as DailyApp

    /** Where a notification or the widget asked to go. */
    private val wanted = MutableStateFlow<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) follow(intent)
        // While the app is in front, what is logged elsewhere arrives within a minute.
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.RESUMED) {
                val network = getSystemService(ConnectivityManager::class.java)
                val back = object : ConnectivityManager.NetworkCallback() {
                    override fun onAvailable(n: Network) { if ((app.sync.value as? SyncState.Failed)?.retry == true) app.syncSoon(0) }
                }
                network.registerDefaultNetworkCallback(back)
                try { while (true) { delay(60_000); app.syncSoon(0) } } finally { network.unregisterNetworkCallback(back) }
            }
        }
        setContent {
            val snapshot by app.store.snapshot.collectAsStateWithLifecycle()
            val locked by app.locked.collectAsStateWithLifecycle()
            val data = snapshot ?: return@setContent Opening()
            val dark = isDark(data.settings)
            val lock = data.settings.appLock
            LaunchedEffect(dark) {
                val clear = android.graphics.Color.TRANSPARENT
                val bars = if (dark) SystemBarStyle.dark(clear) else SystemBarStyle.light(clear, clear)
                enableEdgeToEdge(bars, bars)
            }
            // With a lock on, the app is blank in the list of recent apps and in screenshots.
            LaunchedEffect(lock != null) {
                if (lock != null) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
            Reveal(window, dark, data.settings.accent, { touched }) { nowDark, accent ->
                DailyTheme(nowDark, accent) {
                    CompositionLocalProvider(LocalIndication provides Press) {
                        val state = rememberSaveableStateHolder()
                        // While locked nothing of the app is on screen, open sheets included.
                        if (locked && lock != null) LockScreen(this@MainActivity, app, lock)
                        else state.SaveableStateProvider("app") { Shell(data) }
                    }
                }
            }
        }
    }

    /** Where the finger was last. */
    private var touched = Offset.Zero

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        touched = Offset(event.x, event.y)
        return super.dispatchTouchEvent(event)
    }

    @Composable
    private fun Shell(data: Snapshot) {
        var tab by rememberSaveable { mutableStateOf(Tab.Today) }
        var page by rememberSaveable { mutableStateOf<String?>(null) }
        var adding by rememberSaveable { mutableStateOf(false) }
        /** Which of the things to add has its form open. */
        var form by rememberSaveable { mutableStateOf<String?>(null) }
        var focusing by rememberSaveable { mutableStateOf(false) }
        var recap by rememberSaveable { mutableStateOf<String?>(null) }
        var message by remember { mutableStateOf<Message?>(null) }
        val timer by app.focus.collectAsStateWithLifecycle()
        val ended by app.focusEnded.collectAsStateWithLifecycle()
        val going by wanted.collectAsStateWithLifecycle()
        val screens = rememberSaveableStateHolder()
        // A page starts fresh each time; the tabs keep their place.
        // Letting go of the text field first stops the next screen's from taking the keyboard.
        val focus = LocalFocusManager.current
        fun leave(to: String?) { focus.clearFocus(); page?.let(screens::removeState); page = to }
        // An entry found by the search leads back to what was found.
        fun back() = leave("Search".takeIf { page?.startsWith("Journal:") == true })
        val open = { to: String ->
            val t = Tab.entries.firstOrNull { it.name == to }
            if (to == "Focus") focusing = true else if (to.startsWith("Recap:")) recap = to.removePrefix("Recap:") else if (to == "add:Water") { app.edit { addWater(todayKey(), 1) }; app.say("Water +1") } else if (to.startsWith("add:")) form = to.removePrefix("add:") else if (t != null) { leave(null); tab = t } else page = to
        }
        LaunchedEffect(going) { going?.let { open(it); wanted.value = null } }
        LaunchedEffect(ended) { if (ended != null) focusing = true }
        val patience = LocalAccessibilityManager.current
        LaunchedEffect(Unit) {
            // A newer message replaces the one showing.
            app.messages.receiveAsFlow().collectLatest { m ->
                message = m
                val long = if (m.undo == null) 3_500L else 8_000L
                delay(patience?.calculateRecommendedTimeoutMillis(long, containsText = true, containsControls = m.undo != null) ?: long)
                message = null
            }
        }
        val answer = { undo: Boolean -> if (undo) message?.undo?.let(app::edit); message = null }
        BackHandler(tab != Tab.Today && page == null) { tab = Tab.Today }
        // The page gives way under the finger as a back swipe goes on.
        val scope = rememberCoroutineScope()
        val pull = remember { Animatable(0f) }
        PredictiveBackHandler(page != null) { swipe ->
            try { swipe.collect { pull.snapTo(it.progress) }; back() } finally { scope.launch { pull.animateTo(0f, spring(dampingRatio = 0.9f, stiffness = 400f)) } }
        }
        BackHandler(adding) { adding = false }

        val move = mayMove()
        val visited = remember { HashSet<String>() }
        val sunk = animateFloatAsState(if (adding) 1f else 0f, spring(dampingRatio = 0.85f, stiffness = 380f), label = "sunk")
        // A running timer makes the island taller, and the end of a page must stay clear of it.
        val space by animateDpAsState(ISLAND_SPACE + if (timer != null) 54.dp else 0.dp, label = "space")
        // Under the full-screen timer, the recap or the open island, a screen reader should not find the app behind it.
        val behind = recap != null || adding || focusing && (timer != null || ended != null)
        Backdrop(place = tab.ordinal / 3f) {
            AnimatedContent(
                page ?: tab.name,
                (if (behind) Modifier.clearAndSetSemantics {} else Modifier).graphicsLayer {
                    val s = 1f - 0.05f * sunk.value - 0.09f * pull.value
                    scaleX = s; scaleY = s
                    translationX = pull.value * 26.dp.toPx()
                    alpha = 1f - 0.25f * pull.value
                }.fillMaxSize().windowInsetsPadding(WindowInsets.systemBars).padding(bottom = space).consumeWindowInsets(PaddingValues(bottom = space)),
                transitionSpec = { travel(Tab.entries.indexOfFirst { it.name == initialState }, Tab.entries.indexOfFirst { it.name == targetState }) },
                label = "screen",
            ) { to ->
                CompositionLocalProvider(LocalEntrance provides remember { if (move) Entrance(big = visited.add(to)) else null }) {
                    // Today fades its own list; the sky above it needs no such layer.
                    Box(if (to == Tab.Today.name) Modifier else Modifier.fadeEdges(bottom = true)) { screens.SaveableStateProvider(to) { Screen(to, data, open, ::back) } }
                }
            }
            if (adding || sunk.value > 0.01f) Box(
                Modifier.fillMaxSize().graphicsLayer { alpha = sunk.value.coerceIn(0f, 1f) }.background(Color(0xFF0B0D1A).copy(alpha = 0.42f))
                    .then(if (adding) Modifier.pointerInput(Unit) { detectTapGestures { adding = false } } else Modifier),
            )
            IslandBar(
                tab, adding, message, timer, fresh = !app.arrived, modifier = Modifier.align(Alignment.BottomCenter),
                onTab = { adding = false; leave(null); tab = it }, onAdd = { focus.clearFocus(); adding = !adding }, onAnswer = answer, onFocus = { focusing = true },
            ) { QuickGrid(app, data, { form = it }, { focusing = true }, { page = "Journal" }) { adding = false } }
            RecapOverlay(app, data, recap) { recap = null }
            message?.takeIf { recap != null }?.let { Box(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(16.dp).widthIn(max = 520.dp).floating(MaterialTheme.shapes.large)) { Saying(it, answer) } }
            val cheers by app.cheers.collectAsStateWithLifecycle()
            Confetti(cheers)
            val medal by app.medal.collectAsStateWithLifecycle()
            MedalDrop(medal) { app.medal.value = null }
            FocusOverlay(app, data, focusing, timer, ended) { focusing = false }
        }
        form?.let { QuickForm(app, data, it) { form = null } }
        // It waits for whatever the app was opened for.
        if (going == null && form == null && !behind) UpdatePopup(app)
    }

    /** Tabs pass sideways, the way they lie on the island; a page comes in over the one it was opened from. -1 is a page. */
    private fun travel(from: Int, to: Int): ContentTransform {
        val glide = tween<IntOffset>(380, easing = EaseOut)
        val settle = tween<Float>(380, easing = EaseOut)
        return if (from >= 0 && to >= 0) {
            val way = if (to > from) 1 else -1
            (fadeIn(tween(200)) + slideInHorizontally(glide) { it / 4 * way } + scaleIn(settle, 0.94f)) togetherWith (fadeOut(tween(110)) + slideOutHorizontally(glide) { -it / 6 * way } + scaleOut(settle, 0.94f))
        } else if (to < 0) (fadeIn(tween(160)) + slideInHorizontally(glide) { it / 3 }) togetherWith (fadeOut(tween(140)) + scaleOut(settle, 0.9f))
        else (fadeIn(tween(200)) + scaleIn(settle, 0.9f)) togetherWith (fadeOut(tween(130)) + slideOutHorizontally(glide) { it / 3 })
    }

    @Composable
    private fun Screen(to: String, data: Snapshot, open: (String) -> Unit, back: () -> Unit) {
        if (to.startsWith("Journal:")) return JournalScreen(app, data, back, to.removePrefix("Journal:"))
        when (to) {
            "Search" -> SearchScreen(app, data, back, open)
            "Habits" -> HabitsScreen(app, data)
            "Trends" -> TrendsScreen(app, data, open)
            "Me" -> MeScreen(app, data, open)
            "Tasks" -> TasksScreen(app, data, back) { open("Focus") }
            "Money" -> MoneyScreen(app, data, open, back)
            "Journal" -> JournalScreen(app, data, back)
            "Weight" -> WeightScreen(app, data, back)
            "Medicines" -> MedsScreen(app, data, back)
            "Cycle" -> CycleScreen(app, data, back)
            "Weather" -> WeatherPage(app, data, back)
            "Cards" -> CardsPage(app, data, back)
            "Appearance" -> AppearancePage(app, data, back)
            "Goals" -> GoalsPage(app, data, back)
            "Reminders" -> RemindersPage(app, data, back)
            "Steps" -> StepsPage(app, data, back)
            "Lock" -> LockPage(app, data, back)
            "Sync" -> SettingsPage("Sync and account", back) { SyncPanel(app) }
            "Backup" -> SettingsPage("Backup and data", back) { BackupPanel(app) }
            else -> TodayScreen(app, data, open)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        follow(intent)
    }

    /** A notification, a widget, a shortcut on the icon, or Google's answer. */
    private fun follow(intent: Intent) {
        // Opened again from the list of recent apps, Android hands over the intent it once started with.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        val link = intent.dataString
        if (link != null && link.startsWith(Supabase.CALLBACK)) app.finishGoogle(link)
        else (intent.getStringExtra(SCREEN) ?: shortcutTarget(link))?.let { wanted.value = it }
        // Once is enough: turning the phone must not do it again.
        intent.data = null
    }

    /** Only seen on the first start after updating from the old version, while it brings the data over. */
    @Composable
    private fun Opening() {
        val moving by app.moving.collectAsStateWithLifecycle()
        val problem by app.moveProblem.collectAsStateWithLifecycle()
        if (moving || problem != null) DailyTheme(Settings.from(null)) {
            Backdrop {
                Column(Modifier.fillMaxSize().safeDrawingPadding().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
                    Text(if (problem == null) "Welcome to the new Daily" else "Your data is still safe", style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
                    if (problem == null) { CircularProgressIndicator(); Muted("Bringing over everything you have logged. This happens once.") }
                    else {
                        Text("It could not be brought over just now. Nothing was changed or deleted.", textAlign = TextAlign.Center)
                        Muted(problem.orEmpty())
                        Button({ app.start() }) { Text("Try again") }
                        TextButton({ app.startWithoutOld() }) { Text("Open without it for now") }
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        app.onScreen = true
        if (opening(!app.started, app.leftAt, app.errand)) app.scope.launch { app.updates.opened() }
        app.started = true
        val lock = app.store.snapshot.value?.settings?.appLock
        if (lock == null) { app.leftAt = 0; return }
        if (app.leftAt > 0 && lockDue(lock.int("lockAfterMinutes") ?: 0, app.leftAt, System.currentTimeMillis())) app.locked.value = true
        app.leftAt = 0
    }

    // Every screen a page opens passes through here, file pickers included. Only requests for permissions do not.
    @Deprecated("Android's own way in, kept for what calls it")
    override fun startActivityForResult(intent: Intent, requestCode: Int, options: Bundle?) {
        @Suppress("DEPRECATION") super.startActivityForResult(intent, requestCode, options)
        // Not reached when there is nothing to open.
        app.errand = true
    }

    override fun onStop() {
        super.onStop()
        app.onScreen = false
        // Turning the phone is not leaving.
        if (!isChangingConfigurations) app.leftAt = System.currentTimeMillis()
        // The last entries may still be waiting to go out when Android closes the app.
        app.scope.launch { if (app.account.value != null && (app.store.snapshot.value?.waiting() ?: 0) > 0) app.syncWhenConnected() }
    }

    override fun onResume() {
        super.onResume()
        // Here and not in onStart: what covers only part of the app, as the installer does, never stops it.
        app.errand = false
        app.syncSoon(0)
        app.postRecurring()
        app.endFocusIfDue()
        app.readHealth()
        app.readMockset()
        // Notifications or exact alarms may just have been allowed in the phone's settings.
        app.lookAgain()
        app.scope.launch { runCatching { app.saveSteps() } }
    }
}
