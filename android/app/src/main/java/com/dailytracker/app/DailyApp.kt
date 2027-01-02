package com.dailytracker.app

import android.app.Application
import android.content.Context
import android.content.res.Configuration
import com.dailytracker.app.core.Backup
import com.dailytracker.app.core.Edit
import com.dailytracker.app.core.OLD_TAPS
import com.dailytracker.app.core.Row
import com.dailytracker.app.core.id
import com.dailytracker.app.core.SqlitePersistence
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.Store
import com.dailytracker.app.core.oldFocus
import com.dailytracker.app.core.oldSession
import com.dailytracker.app.core.savedTaps
import com.dailytracker.app.core.takeOver
import com.dailytracker.app.core.takeOverTaps
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.*
import com.dailytracker.app.phone.*
import com.dailytracker.app.sync.ServerError
import com.dailytracker.app.sync.SessionStore
import com.dailytracker.app.sync.Supabase
import com.dailytracker.app.sync.SyncEngine
import com.dailytracker.app.ui.Medal
import java.io.File
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean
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
    /** `retry`: the connection or the server was the problem, so trying again later may be enough. */
    data class Failed(val why: String, val retry: Boolean = false) : SyncState
}

class Message(val text: String, val undo: (Edit.() -> Unit)?)

class DailyApp : Application() {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    lateinit var store: Store private set
    lateinit var server: Supabase private set
    val weather by lazy { WeatherFeed(this) }
    val updates by lazy { Updates(this) }
    var updating: Job? = null
    val sync = MutableStateFlow<SyncState>(SyncState.Idle)

    /** Kept here, not on the screen, so finishing the day from another screen or far down the page still counts. */
    val dayMoment = DayMoment()
    var arrived = false

    /** Counts up each time there is something to cheer. */
    val cheers = MutableStateFlow(0)

    /** Whether the app is in front, for work that only matters while someone looks. */
    @Volatile var onScreen = false

    /** The app itself opened what is in front of it now: a file picker, a browser, Android's installer. */
    @Volatile var errand = false

    /** While a due reminder waits to hear whether it was already logged on the web. */
    @Volatile var askingFirst = false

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
            // Only "Try again" repeats a move that failed, not everyone waiting for the data.
            moveProblem.value?.let { error(it) }
            if (hasOldVersion()) bringOver()
            moves.edit().putString("state", "done").commit()
        }
        val data = store.open()
        // Version 1.0.0 left these behind on phones it had already moved.
        if (data.meta[OLD_TAPS] == null && moves.getString("state", null) == "done") runCatching { store.edit { takeOverUnsaved(emptySet(), water = false) } }
        store.open()
    }

    /** What the old version had been told or had counted, but not put among its entries yet. */
    private fun Edit.takeOverUnsaved(saved: Set<String>, water: Boolean) {
        takeOverTaps(oldTaps(), saved, water)
        oldStepDays().forEach { (day, steps) -> addSteps(day, steps, fromPhone = true) }
    }

    private suspend fun bringOver() {
        moving.value = true
        try {
            val old = readOldVersion()
            val damaged = store.edit { takeOver(old.stores).also { takeOverUnsaved(savedTaps(old.stores), water = true) } }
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
        moveProblem.value = null
        try {
            if (ready().settings.appLock == null) locked.value = false
        } catch (e: Exception) {
            if (moveProblem.value == null) say("Your data could not be opened: ${e.message}")
            return@launch
        }
        if (file.lost) say("Your data file was damaged and has been put aside. Sign in, or import a backup, to get your entries back.")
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

    /** Whether the app has been in front since Android started it. */
    var started = false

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
                val settings = ready().settings
                val client = healthClient() ?: return@launch
                if (client.allowed().none(settings::readsHealth)) return@launch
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

    /** Finished tests and exam dates, when Mockset is on this phone and shares them. */
    fun readMockset() = scope.launch {
        try {
            ready()
            val (tests, exams) = fromMockset() ?: return@launch
            if (store.edit { addFromMockset(tests, exams, todayKey()) }) syncSoon()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // Mockset may be updating or just removed. The next time the app is opened tries again.
            android.util.Log.w("Mockset", "could not be read", e)
        }
    }

    /** Reminders and widgets follow the data; also call it when notifications are allowed. */
    fun lookAgain() = scope.launch {
        try {
            val data = ready()
            if (!askingFirst) lookAtReminders(data)
            updateWidgets(this@DailyApp, data)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // The data is not here yet; the first change after it arrives looks again.
        }
    }

    private val file by lazy { SqlitePersistence(this) }

    override fun onCreate() {
        super.onCreate()
        store = Store(file)
        server = Supabase(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_ANON_KEY, sessions, Kept("google"), Kept("refused"))
        start()
    }

    /** Before Android 12 the widgets' colours are fixed when they are drawn, so a phone that turns dark needs them again. */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        lookAgain()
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
            if (moveProblem.value == null) say("Monthly expenses could not be added. Will try again.")
        }
    }

    /** Saves in the background, says so if it fails, then syncs once things are quiet. */
    fun edit(block: Edit.() -> Unit): Job = scope.launch { saved(block) }

    /** Adds something, then says so with a way back. Nothing is claimed when it could not be saved. */
    fun add(table: String, text: String, undo: Edit.(Row) -> Unit = { remove(table, it.id) }, block: Edit.() -> Row): Job =
        scope.launch { saved(block)?.let { row -> say(text) { undo(row) } } }

    private suspend fun <T : Any> saved(block: Edit.() -> T): T? =
        try {
            ready()
            store.edit(block).also { syncSoon() }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            say("That could not be saved.")
            null
        }

    fun syncSoon(waitMs: Long = 2_000) {
        queued?.cancel()
        queued = scope.launch {
            delay(waitMs)
            // Its own job: a newer edit may cancel the wait, never a pass that is under way.
            scope.launch { syncNow(); if ((sync.value as? SyncState.Failed)?.retry == true) syncWhenConnected() }
        }
    }

    /** The person asked for it, so it shows at once that something happens. */
    fun syncByHand() { sync.value = SyncState.Running; syncSoon(0) }

    /** Files with the entries of an account that was signed in here before. */
    val aside: List<File> get() = filesDir.listFiles { f -> f.name.startsWith(ASIDE) }.orEmpty().sortedBy { it.name }

    /** Signing in to another account removes the entries of the last one. They are written to a file first. */
    private fun putAside(data: Snapshot) {
        val part = File(filesDir, "part-$ASIDE")
        part.writeText(Backup.export(data))
        check(part.renameTo(File(filesDir, "$ASIDE${System.currentTimeMillis()}.json")))
    }

    private val waiting = AtomicBoolean()

    /** One pass at a time, and never more than one in line: it does whatever the others would have done. */
    suspend fun syncNow(first: List<String> = emptyList()) {
        if (!waiting.compareAndSet(false, true)) return syncing.withLock { }
        try { syncing.lock() } finally { waiting.set(false) }
        try { pass(first) } finally { syncing.unlock() }
    }

    private suspend fun pass(first: List<String>) {
        val data = try { ready() } catch (e: CancellationException) { throw e } catch (e: Exception) { return }
        account.value = server.email()
        val user = server.userId()
        if (user == null) {
            sync.value = if (server.ended) SyncState.Failed("You were signed out. Sign in again to keep syncing.") else SyncState.Idle
            return
        }
        if (data.hasOthers(user)) try { putAside(data) } catch (e: Exception) {
            sync.value = SyncState.Failed("Nothing was synced: the entries of the account that was here before could not be put aside.")
            return
        }
        // A problem stays on screen until it is solved, rather than blinking with every new try.
        if (sync.value !is SyncState.Failed) sync.value = SyncState.Running
        sync.value = try {
            val r = SyncEngine(store, server, BuildConfig.VERSION_CODE).syncOnce(first)
            if (r.rejected > 0) SyncState.Failed("${r.rejected} entries were refused by the server. They stay safe on this phone.")
            else if (r.missing.isNotEmpty()) SyncState.Failed("Synced, except ${r.missing.joinToString()}: the server needs its latest update first. Those entries stay safe on this phone.")
            else SyncState.Done(System.currentTimeMillis())
        } catch (e: CancellationException) {
            throw e
        } catch (e: ServerError) {
            SyncState.Failed(e.message.orEmpty(), retry = e.status >= 500)
        } catch (e: IOException) {
            SyncState.Failed("No connection. Will try again.", retry = true)
        } catch (e: Exception) {
            SyncState.Failed("Sync stopped: ${e.message}")
        }
    }

    private companion object { const val ASIDE = "other-account-" }
}
