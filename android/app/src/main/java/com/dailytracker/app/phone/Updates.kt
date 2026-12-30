package com.dailytracker.app.phone

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import com.dailytracker.app.BuildConfig
import com.dailytracker.app.logic.*
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json

sealed interface UpdateStep {
    data object Offered : UpdateStep
    data class Getting(val part: Float) : UpdateStep
    /** Downloaded and checked: Android's installer can have it. */
    data object Ready : UpdateStep
    data class Failed(val why: String) : UpdateStep
}

/** Looks for a newer version among the app's releases, fetches it and hands it to Android, which asks the person. */
class Updates(private val context: Context) {
    private val prefs = context.getSharedPreferences("update", Context.MODE_PRIVATE)
    private val folder = File(context.cacheDir, "update")
    private val looking = Mutex()
    private val fetching = Mutex()

    /** The newer version, if there is one. */
    val newest = MutableStateFlow(saved())

    /** Whether "Later" was chosen for it not long ago. */
    val later = MutableStateFlow(isLater())
    val step = MutableStateFlow<UpdateStep>(UpdateStep.Offered)

    private fun saved(): Release? {
        val version = prefs.getString("version", null)?.takeIf { newer(it, BuildConfig.VERSION_NAME) } ?: return null
        return Release(version, prefs.getString("url", null) ?: return null, prefs.getLong("size", 0), prefs.getString("sha256", null) ?: return null)
    }

    private fun isLater() = newest.value?.let { putOff(it.version, prefs.getString("later", null), prefs.getLong("laterAt", 0), System.currentTimeMillis()) } == true

    fun putOff() { prefs.edit().putString("later", newest.value?.version).putLong("laterAt", System.currentTimeMillis()).apply(); later.value = isLater() }

    /** Asks once a day, or at once with `now`. Throws only when it was asked for and could not be done. */
    suspend fun look(now: Boolean = false) = looking.withLock {
        later.value = isLater()
        val time = System.currentTimeMillis()
        if (!now && !updateDue(prefs.getLong("at", 0), time)) return@withLock
        try {
            val found = withContext(Dispatchers.IO) {
                // What an earlier update left behind.
                if (newest.value == null) folder.deleteRecursively()
                open("https://api.github.com/repos/SourWIndow246/daily-tracker/releases/latest") { c ->
                    try { releaseFrom(Json.parseToJsonElement(c.inputStream.use { it.readBytes().decodeToString() })) } catch (e: IllegalArgumentException) { throw IOException("The answer could not be read", e) }
                }
            }?.takeIf { newer(it.version, BuildConfig.VERSION_NAME) }
            prefs.edit().putLong("at", time).putString("version", found?.version).putString("url", found?.url).putLong("size", found?.size ?: 0).putString("sha256", found?.sha256).apply()
            if (found != newest.value && step.value !is UpdateStep.Getting) step.value = UpdateStep.Offered
            newest.value = found
            later.value = isLater()
        } catch (e: IOException) {
            if (now) throw e
        }
    }

    /** Fetches the new version. True once its file is here and is exactly the one that was published. */
    suspend fun fetch(): Boolean {
        // After a file that did not match, what was published is asked for again.
        if (step.value is UpdateStep.Failed) look()
        val release = newest.value ?: return false
        if (!fetching.tryLock()) return false
        try {
            step.value = UpdateStep.Getting(0f)
            withContext(Dispatchers.IO) {
                val file = apk(release)
                if (file.exists() && sum(file) == release.sha256) return@withContext
                folder.deleteRecursively(); folder.mkdirs()
                val part = File(folder, "part")
                open(release.url) { c ->
                    c.inputStream.use { from ->
                        part.outputStream().use { to ->
                            val some = ByteArray(64 * 1024)
                            var got = 0L
                            while (true) {
                                ensureActive()
                                val n = from.read(some)
                                if (n < 0) break
                                got += n
                                if (got > release.size) throw changed()
                                to.write(some, 0, n)
                                step.value = UpdateStep.Getting(got.toFloat() / release.size)
                            }
                        }
                    }
                }
                if (sum(part) != release.sha256) { part.delete(); throw changed() }
                if (!part.renameTo(file)) throw IOException("The file could not be kept")
            }
            step.value = UpdateStep.Ready
            return true
        } catch (_: IOException) {
            step.value = UpdateStep.Failed("The update could not be downloaded. Check your connection and try again.")
            return false
        } finally {
            if (step.value is UpdateStep.Getting) step.value = UpdateStep.Offered
            fetching.unlock()
        }
    }

    /** The file is not the one last heard of: it may have been replaced, so the next look asks at once. */
    private fun changed(): IOException { prefs.edit().putLong("at", 0).apply(); return IOException("The file is not the one that was published") }

    /** Opens Android's installer. It asks before it changes anything, and refuses a file signed by anyone else. */
    fun install() {
        val file = newest.value?.let(::apk)
        // The phone may have cleared it away to make room.
        if (file == null || !file.exists()) { step.value = UpdateStep.Offered; return }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
            step.value = UpdateStep.Failed("This phone does not let apps open its installer.")
        }
    }

    private fun apk(release: Release) = File(folder, "daily-tracker-${release.version}.apk")

    private fun sum(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { from -> val some = ByteArray(64 * 1024); while (true) { val n = from.read(some); if (n < 0) break; digest.update(some, 0, n) } }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private inline fun <T> open(url: String, block: (HttpURLConnection) -> T): T {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 10_000
            c.readTimeout = 20_000
            // Otherwise the phone's make and model would be sent along.
            c.setRequestProperty("User-Agent", "daily-tracker")
            if (c.responseCode != 200) throw IOException("The server answered ${c.responseCode}")
            return block(c)
        } finally { c.disconnect() }
    }
}
