package com.dailytracker.nativeapp

import android.app.Application
import android.content.Context
import com.dailytracker.nativeapp.core.Edit
import com.dailytracker.nativeapp.core.SqlitePersistence
import com.dailytracker.nativeapp.core.Store
import com.dailytracker.nativeapp.sync.SessionStore
import com.dailytracker.nativeapp.sync.Supabase
import com.dailytracker.nativeapp.sync.SyncEngine
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

sealed interface SyncState {
    data object Idle : SyncState
    data object Running : SyncState
    data class Done(val at: Long) : SyncState
    data class Failed(val why: String) : SyncState
}

class DailyApp : Application() {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    lateinit var store: Store private set
    lateinit var server: Supabase private set
    val sync = MutableStateFlow<SyncState>(SyncState.Idle)

    /** Short messages for the person, shown once at the bottom of the screen. */
    val messages = Channel<String>(Channel.BUFFERED)
    private val syncing = Mutex()
    private var queued: Job? = null

    override fun onCreate() {
        super.onCreate()
        store = Store(SqlitePersistence(this))
        val prefs = getSharedPreferences("session", Context.MODE_PRIVATE)
        server = Supabase(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_ANON_KEY, object : SessionStore {
            override fun read() = prefs.getString("session", null)
            override fun write(session: String?) { prefs.edit().putString("session", session).commit() }
        })
        scope.launch {
            try { store.open() } catch (e: Exception) { messages.send("Your data could not be opened: ${e.message}") }
        }
    }

    /** Saves in the background, says so if it fails, then syncs once things are quiet. */
    fun edit(block: Edit.() -> Unit): Job = scope.launch {
        try {
            store.edit(block)
            syncSoon()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            messages.send("That could not be saved.")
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
        if (server.userId() == null) { sync.value = SyncState.Idle; return@withLock }
        sync.value = SyncState.Running
        sync.value = try {
            val r = SyncEngine(store, server).syncOnce()
            if (r.rejected > 0) SyncState.Failed("${r.rejected} entries were refused by the server. They stay safe on this phone.")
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
