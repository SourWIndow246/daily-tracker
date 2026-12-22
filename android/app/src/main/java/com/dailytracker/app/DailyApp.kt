package com.dailytracker.app

import android.app.Application
import android.content.Context
import com.dailytracker.app.core.Edit
import com.dailytracker.app.core.SqlitePersistence
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.Store
import com.dailytracker.app.core.oldFocus
import com.dailytracker.app.core.oldSession
import com.dailytracker.app.core.takeOver
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.*
import com.dailytracker.app.phone.*
import com.dailytracker.app.sync.SessionStore
import com.dailytracker.app.sync.Supabase
import com.dailytracker.app.sync.SyncEngine
import com.dailytracker.app.ui.Medal
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

sealed interface SyncState {
    data object Idle : SyncState
    data object Running : SyncState
    data class Done(val at: Long) : SyncState
    data class Failed(val why: String) : SyncState
}

class Message(val text: String, val undo: (Edit.() -> Unit)?)

class DailyApp : Application() {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    lateinit var store: Store private set
    lateinit var server: Supabase private set
    val weather by lazy { WeatherFeed(this) }
    val sync = MutableStateFlow<SyncState>(SyncState.Idle)

    /** Kept here, not on the screen, so finishing the day from another screen or far down the page still counts. */
    val dayMoment = DayMoment()
    var arrived = false

    /** Counts up each time there is something to cheer. */
    val cheers = MutableStateFlow(0)

    /** The medal dropping in right now, for a streak of 30 or more. */
    val medal = MutableStateFlow<Medal?>(null)
    private val celebrated = HashSet<String>()

    /** Logs a habit and says so when that carries its streak onto a milestone; once a day for each. */
    fun log(habit: Habit, block: Edit.() -> Unit) {
        fun streak(): Int? = store.snapshot.value?.let { s -> habitsOf(s).firstOrNull { it.id == habit.id }?.streak(todayKey(), s.settings.weekStartsOn) }
        scope.launch {
            val before = streak() ?: return@launch
            edit(block).join()
            val n = milestone(before, streak() ?: return@launch) ?: return@launch
            if (!celebrated.add("${habit.id} $n ${todayKey()}")) return@launch
            say("${habit.name}: $n-${if (habit.perWeek == null) "day" else "week"} streak")
            if (n >= 30) medal.value = Medal(n)
        }
    }

    /** Short messages for the person, shown once at the bottom of the screen. */
    val messages = Channel<Message>(Channel.UNLIMITED)

    fun say(text: String, undo: (Edit.() -> Unit)? = null) { messages.trySend(Message(text, undo)) }

    private val syncing = Mutex()
    private var queued: Job? = null

    // Opening

    private val opening = Mutex()
    private val moves by lazy { getSharedPreferences("move", Context.MODE_PRIVATE) }

    /** Null while all is well; otherwise why the old version's data could not be brought over. */
    val moveProblem = MutableStateFlow<String?>(null)
    val moving = MutableStateFlow(false)
    val moveSkipped: Boolean get() = moves.getString("state", null) == "skipped"

    /**
     * The data, once it is all here. On the first start after updating from the old version this
     * brings everything over before anything can show or change. Everyone opens the store through this.
     */
    suspend fun ready(): Snapshot = opening.withLock {
        if (moves.getString("state", null) == null) {
            if (hasOldVersion()) bringOver()
            moves.edit().putString("state", "done").commit()
        }
        store.open()
    }

    private suspend fun bringOver() {
        moving.value = true
        try {
            val old = readOldVersion()
            val damaged = store.edit { takeOver(old.stores) }
            // The rest only once the entries are safely saved.
            if (server.userId() == null) oldSession(old.localStorage)?.let(sessions::write)
            oldFocus(old.localStorage)?.let { loadFocus(it) }?.let { if (!it.finished(System.currentTimeMillis())) setFocus(it) }
            takeOverSteps()
            moveProblem.value = null
            if (damaged > 0) say("$damaged damaged entries could not be brought over. The rest is here.")
        } catch (e: Exception) {
            moveProblem.value = if (e is TimeoutCancellationException) "It took too long." else e.message ?: "Something went wrong."
            throw e
        } finally {
            moving.value = false
        }
    }

    fun start() = scope.launch {
        try {
            if (ready().settings.appLock == null) locked.value = false
        } catch (e: Exception) {
            if (moveProblem.value == null) say("Your data could not be opened: ${e.message}")
            return@launch
        }
        keepCountingSteps()
        scope.launch { store.snapshot.filterNotNull().collectLatest { delay(700); lookAgain() } }
        scope.launch { store.snapshot.filterNotNull().distinctUntilChanged { a, b -> a.settings.weatherLocation == b.settings.weatherLocation }.collect { weather.refresh(it.settings.weatherLocation) } }
        // Now, and whenever a recurring expense or one of its posts changes, here or through sync.
        store.snapshot.filterNotNull()
            .distinctUntilChanged { a, b -> a.all("recurringExpenses") === b.all("recurringExpenses") && a.all("expenses") === b.all("expenses") }
            .collect { postRecurring() }
    }

    /** Opens without the old data; it stays on the phone and can be fetched later from Backup and data. */
    fun startWithoutOld() {
        moves.edit().putString("state", "skipped").commit()
        moveProblem.value = null
        start()
    }

    fun bringOverNow() = scope.launch {
        try {
            opening.withLock { bringOver(); moves.edit().putString("state", "done").commit() }
            say("Your data from the previous version is here")
        } catch (e: Exception) {
            say("That did not work: ${moveProblem.value}")
            moveProblem.value = null
        }
    }

    /** True until the PIN is given. It only matters while a lock is set. */
    val locked = MutableStateFlow(true)
    var leftAt = 0L

    // The focus timer lives outside the synced data, so it survives the app being closed.

    private val timerPrefs by lazy { getSharedPreferences("focus", Context.MODE_PRIVATE) }
    val focus by lazy { MutableStateFlow(loadFocus(timerPrefs.getString("timer", null))) }

    /** The timer that just ran out, until the person has seen it. */
    val focusEnded = MutableStateFlow<FocusTimer?>(null)

    @Synchronized
    fun setFocus(t: FocusTimer?) {
        timerPrefs.edit().putString("timer", t?.save()).commit()
        focus.value = t
        alarmForFocus(t?.endsAt)
    }

    fun beginFocus(minutes: Int, taskId: String? = null, title: String = "", onBreak: Boolean = false) {
        focusEnded.value = null
        setFocus(startFocus(minutes, System.currentTimeMillis(), taskId, title, onBreak))
    }

    /** Stopping early still logs the whole minutes done. */
    @Synchronized
    fun stopFocus() {
        val t = focus.value ?: return
        val minutes = t.minutes(System.currentTimeMillis())
        setFocus(null)
        if (minutes > 0) { edit { logFocus(t, minutes) }; say("${fmtMinutes(minutes)} of focus logged") }
    }

    /** Called by the screen and by the alarm; whichever comes first logs it, once. */
    @Synchronized
    fun endFocusIfDue() {
        val now = System.currentTimeMillis()
        val t = focus.value?.takeIf { it.finished(now) } ?: return
        setFocus(null)
        focusEnded.value = t
        edit { logFocus(t, t.minutes(now)) }
        noticeFocusEnd(t.onBreak, t.title)
    }

    private var healthReadAt = 0L

    /** At most every 15 minutes on its own. Does nothing until the person has connected it. */
    fun readHealth(force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (!force && now - healthReadAt in 0 until 15 * 60_000) return
        healthReadAt = now
        scope.launch {
            try {
                ready()
                val client = healthClient() ?: return@launch
                if (client.allowed().isEmpty()) return@launch
                readFromHealth(client)
                syncSoon()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                healthReadAt = 0
                if (force) say("Health Connect could not be read. Try again in a moment.")
            }
        }
    }

    /** Reminders and widgets follow the data; also call it when notifications are allowed. */
    fun lookAgain() = scope.launch {
        val data = ready()
        lookAtReminders(data)
        updateWidgets(this@DailyApp, data)
    }

    override fun onCreate() {
        super.onCreate()
        store = Store(SqlitePersistence(this))
        server = Supabase(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_ANON_KEY, sessions, Kept("google"))
        start()
    }

    private inner class Kept(private val key: String) : SessionStore {
        private val prefs = getSharedPreferences("session", Context.MODE_PRIVATE)
        override fun read() = prefs.getString(key, null)
        override fun write(session: String?) { prefs.edit().putString(key, session).commit() }
    }
    private val sessions by lazy { Kept("session") }

    /** Google's answer, back from the browser. */
    fun finishGoogle(callback: String) = scope.launch {
        try {
            ready()
            server.finishGoogle(callback)
            account.value = server.email()
            say("Signed in with Google")
            syncSoon(0)
        } catch (e: IOException) {
            say("Google sign-in did not finish: ${e.message}")
        }
    }

    /** The signed-in email, for the screens. */
    val account = MutableStateFlow<String?>(null)

    /** Deletes a row and offers to take that back. */
    fun delete(table: String, id: String, text: String) =
        edit { remove(table, id) }.invokeOnCompletion { say(text) { restore(table, id) } }

    /** Adds monthly expenses that have come due. Safe to run as often as you like. */
    fun postRecurring() = scope.launch {
        try {
            ready()
            if (store.edit { postRecurring(todayKey()) } > 0) syncSoon()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            say("Monthly expenses could not be added. Will try again.")
        }
    }

    /** Saves in the background, says so if it fails, then syncs once things are quiet. */
    fun edit(block: Edit.() -> Unit): Job = scope.launch {
        try {
            ready()
            store.edit(block)
            syncSoon()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            say("That could not be saved.")
        }
    }

    fun syncSoon(waitMs: Long = 2_000) {
        queued?.cancel()
        queued = scope.launch {
            delay(waitMs)
            // Its own job: a newer edit may cancel the wait, never a pass that is under way.
            scope.launch { syncNow() }
        }
    }

    suspend fun syncNow() = syncing.withLock {
        try { ready() } catch (e: Exception) { return@withLock }
        account.value = server.email()
        if (server.userId() == null) { sync.value = SyncState.Idle; return@withLock }
        sync.value = SyncState.Running
        sync.value = try {
            val r = SyncEngine(store, server).syncOnce()
            if (r.rejected > 0) SyncState.Failed("${r.rejected} entries were refused by the server. They stay safe on this phone.")
            else if (r.missing.isNotEmpty()) SyncState.Failed("Synced, except ${r.missing.joinToString()}: the server needs its latest update first. Those entries stay safe on this phone.")
            else SyncState.Done(System.currentTimeMillis())
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            SyncState.Failed(e.message ?: "No connection. Will try again.")
        } catch (e: Exception) {
            SyncState.Failed("Sync stopped: ${e.message}")
        }
    }
}
