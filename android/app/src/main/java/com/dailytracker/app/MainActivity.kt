package com.dailytracker.app

import android.content.Intent
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.dailytracker.app.core.Settings
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.int
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.addWater
import com.dailytracker.app.logic.lockDue
import com.dailytracker.app.logic.shortcutTarget
import com.dailytracker.app.phone.SCREEN
import com.dailytracker.app.sync.Supabase
import com.dailytracker.app.ui.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.receiveAsFlow

enum class Tab(val icon: ImageVector) { Today(Lines.Sun), Habits(Lines.Repeat), Trends(Lines.Trend), Me(Lines.Person) }

class MainActivity : ComponentActivity() {
    private val app get() = application as DailyApp

    /** Where a notification or the widget asked to go. */
    private val wanted = MutableStateFlow<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) follow(intent)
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
            DailyTheme(data.settings) {
                CompositionLocalProvider(LocalIndication provides Press) {
                    val state = rememberSaveableStateHolder()
                    // While locked nothing of the app is on screen, open sheets included.
                    if (locked && lock != null) LockScreen(this@MainActivity, app, lock)
                    else state.SaveableStateProvider("app") { Shell(data) }
                }
            }
        }
    }

    @Composable
    private fun Shell(data: Snapshot) {
        var tab by rememberSaveable { mutableStateOf(Tab.Today) }
        var page by rememberSaveable { mutableStateOf<String?>(null) }
        var adding by rememberSaveable { mutableStateOf(false) }
        var startWith by rememberSaveable { mutableStateOf<String?>(null) }
        var focusing by rememberSaveable { mutableStateOf(false) }
        var recap by rememberSaveable { mutableStateOf<String?>(null) }
        val timer by app.focus.collectAsStateWithLifecycle()
        val ended by app.focusEnded.collectAsStateWithLifecycle()
        val cheers by app.cheers.collectAsStateWithLifecycle()
        val going by wanted.collectAsStateWithLifecycle()
        val screens = rememberSaveableStateHolder()
        val snackbar = remember { SnackbarHostState() }
        // A page starts fresh each time; the tabs keep their place.
        // Letting go of the text field first stops the next screen's from taking the keyboard.
        val focus = LocalFocusManager.current
        fun back() { focus.clearFocus(); page?.let(screens::removeState); page = null }
        val open = { to: String ->
            val t = Tab.entries.firstOrNull { it.name == to }
            if (to == "Focus") focusing = true else if (to.startsWith("Recap:")) recap = to.removePrefix("Recap:") else if (to == "add:Water") { app.edit { addWater(todayKey(), 1) }; app.say("Water +1") } else if (to.startsWith("add:")) { startWith = to.removePrefix("add:"); adding = true } else if (t != null) { back(); tab = t } else page = to
        }
        LaunchedEffect(going) { going?.let { open(it); wanted.value = null } }
        LaunchedEffect(ended) { if (ended != null) focusing = true }
        LaunchedEffect(Unit) {
            // A newer message replaces the one showing.
            app.messages.receiveAsFlow().collectLatest { m ->
                val pressed = snackbar.showSnackbar(m.text, if (m.undo == null) null else "Undo", duration = if (m.undo == null) SnackbarDuration.Short else SnackbarDuration.Long)
                if (pressed == SnackbarResult.ActionPerformed) m.undo?.let(app::edit)
            }
        }
        BackHandler(tab != Tab.Today && page == null) { tab = Tab.Today }
        BackHandler(page != null) { back() }

        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
            Scaffold(
                // Under the full-screen timer or recap, a screen reader should not find the app behind it.
                modifier = if (recap != null || focusing && (timer != null || ended != null)) Modifier.clearAndSetSemantics {} else Modifier,
                containerColor = Color.Transparent,
                contentColor = MaterialTheme.colorScheme.onBackground,
                snackbarHost = { if (recap == null) SnackbarHost(snackbar) },
                topBar = { TopLine { open("Sync") } },
                bottomBar = {
                    Column {
                        timer?.let { FocusPill(it) { focusing = true } }
                        Menu(tab, adding, { back(); tab = it }) { adding = true }
                    }
                },
            ) { inner ->
                AnimatedContent(
                    page ?: tab.name, Modifier.fillMaxSize().padding(inner).consumeWindowInsets(inner),
                    transitionSpec = {
                        val deeper = Tab.entries.none { it.name == targetState }
                        val shallower = Tab.entries.none { it.name == initialState }
                        val shift = if (deeper == shallower) 0 else if (deeper) 1 else -1
                        (fadeIn(tween(200)) + slideInHorizontally(tween(240)) { it / 8 * shift }) togetherWith (fadeOut(tween(120)) + slideOutHorizontally(tween(240)) { -it / 8 * shift })
                    },
                    label = "screen",
                ) { to -> screens.SaveableStateProvider(to) { Screen(to, data, open, ::back) } }
            }
            RecapOverlay(app, data, recap) { recap = null }
            if (recap != null) SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).navigationBarsPadding())
            Confetti(cheers)
            val medal by app.medal.collectAsStateWithLifecycle()
            MedalDrop(medal) { app.medal.value = null }
            FocusOverlay(app, data, focusing, timer, ended) { focusing = false }
        }
        if (adding) QuickAdd(app, data, startWith, { adding = false; startWith = null }, { focusing = true }, { page = "Journal" })
    }

    /** The app's name, and in a word where the data stands. */
    @Composable
    private fun TopLine(onSync: () -> Unit) = Row(Modifier.statusBarsPadding().fillMaxWidth().heightIn(min = 48.dp).padding(start = 16.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("Daily", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
        val sync by app.sync.collectAsStateWithLifecycle()
        val account by app.account.collectAsStateWithLifecycle()
        val (icon, word) = when {
            account == null -> Lines.Cloud to "On this device"
            sync is SyncState.Failed -> Lines.CloudAlert to "Sync problem"
            sync == SyncState.Running -> Lines.Refresh to "Syncing"
            else -> Lines.CloudCheck to "Synced"
        }
        val ink = if (account != null && sync is SyncState.Failed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
        Row(Modifier.clip(MaterialTheme.shapes.medium).clickable(onClickLabel = "Sync details", onClick = onSync).heightIn(min = 44.dp).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(icon, null, Modifier.size(17.dp), tint = ink)
            Text(word, color = ink, style = MaterialTheme.typography.bodyMedium)
        }
    }

    /** The bar along the bottom; a line at its top edge slides to the open tab. */
    @Composable
    private fun Menu(tab: Tab, adding: Boolean, onTab: (Tab) -> Unit, onAdd: () -> Unit) = Box {
        val c = MaterialTheme.colorScheme
        Column(Modifier.background(c.surface)) {
            Hairline()
            BoxWithConstraints(Modifier.navigationBarsPadding().fillMaxWidth().height(58.dp)) {
                val wide = maxWidth / 5
                val at by animateDpAsState(wide * (tab.ordinal + if (tab.ordinal >= 2) 1 else 0), spring(dampingRatio = 0.8f, stiffness = 460f), label = "menu")
                Box(Modifier.offset { IntOffset(at.roundToPx(), 0) }.width(wide).padding(horizontal = 14.dp).height(2.dp).background(c.primary, CircleShape))
                Row(Modifier.fillMaxSize().selectableGroup(), verticalAlignment = Alignment.CenterVertically) {
                    Tab.entries.forEachIndexed { i, t ->
                        if (i == 2) Spacer(Modifier.width(wide))
                        val ink by animateColorAsState(if (tab == t) c.primary else c.onSurfaceVariant, label = "tab")
                        val up by animateDpAsState(if (tab == t) (-2).dp else 0.dp, spring(dampingRatio = 0.6f, stiffness = 460f), label = "up")
                        Column(
                            Modifier.width(wide).fillMaxHeight().selectable(tab == t, role = Role.Tab) { onTab(t) },
                            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically),
                        ) {
                            Icon(t.icon, null, Modifier.offset { IntOffset(0, up.roundToPx()) }.size(21.dp), tint = ink)
                            Text(t.name, color = ink, style = MaterialTheme.typography.labelSmall.copy(fontWeight = if (tab == t) FontWeight.SemiBold else FontWeight.Normal))
                        }
                    }
                }
            }
        }
        val turn by animateFloatAsState(if (adding) 135f else 0f, spring(dampingRatio = 0.7f, stiffness = 460f), label = "turn")
        Box(
            Modifier.align(Alignment.TopCenter).offset(y = (-16).dp).size(56.dp).shadow(6.dp, CircleShape).clip(CircleShape).background(c.primary).clickable(role = Role.Button, onClick = onAdd),
            contentAlignment = Alignment.Center,
        ) { Icon(Lines.Plus, "Quick add", Modifier.size(25.dp).rotate(turn), tint = c.onPrimary) }
    }

    @Composable
    private fun Screen(to: String, data: Snapshot, open: (String) -> Unit, back: () -> Unit) {
        when (to) {
            "Habits" -> HabitsScreen(app, data)
            "Trends" -> TrendsScreen(app, data, open)
            "Me" -> MeScreen(app, data, open)
            "Tasks" -> TasksScreen(app, data, back) { open("Focus") }
            "Money" -> MoneyScreen(app, data, back)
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
            Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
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
        val lock = app.store.snapshot.value?.settings?.appLock ?: return
        if (app.leftAt > 0 && lockDue(lock.int("lockAfterMinutes") ?: 0, app.leftAt, System.currentTimeMillis())) app.locked.value = true
        app.leftAt = 0
    }

    override fun onStop() {
        super.onStop()
        // Turning the phone is not leaving.
        if (!isChangingConfigurations) app.leftAt = System.currentTimeMillis()
    }

    override fun onResume() {
        super.onResume()
        app.syncSoon(0)
        app.postRecurring()
        app.endFocusIfDue()
        app.readHealth()
    }
}
