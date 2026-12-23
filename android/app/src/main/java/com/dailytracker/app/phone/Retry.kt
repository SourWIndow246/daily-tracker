package com.dailytracker.app.phone

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import com.dailytracker.app.DailyApp
import com.dailytracker.app.SyncState
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

private const val RETRY = 1

/** Syncs again once there is a connection, also when the app has been closed since. */
class RetrySync : JobService() {
    private var pass: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        val app = application as DailyApp
        // Android waits longer after each try that fails.
        pass = app.scope.launch { app.syncNow(); jobFinished(params, (app.sync.value as? SyncState.Failed)?.retry == true) }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean { pass?.cancel(); return true }
}

/** For after a pass that failed because of the connection or the server, never because of the entries. */
fun Context.syncWhenConnected() {
    val job = JobInfo.Builder(RETRY, ComponentName(this, RetrySync::class.java))
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setBackoffCriteria(60_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).setMinimumLatency(60_000).setPersisted(true).build()
    runCatching { getSystemService(JobScheduler::class.java).schedule(job) }
}
