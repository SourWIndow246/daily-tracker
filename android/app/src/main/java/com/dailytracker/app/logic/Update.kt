package com.dailytracker.app.logic

import com.dailytracker.app.core.bool
import com.dailytracker.app.core.num
import com.dailytracker.app.core.str
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Where the app's own releases are kept. An update is taken from nowhere else. */
const val RELEASES = "https://github.com/SourWIndow246/daily-tracker/releases/download/"

/** A version that can be downloaded, with the checksum its file must have. */
data class Release(val version: String, val url: String, val size: Long, val sha256: String)

private fun parts(version: String): List<Int>? = version.split('.').map { it.toIntOrNull() ?: return null }

fun newer(version: String, than: String): Boolean {
    val a = parts(version) ?: return false
    val b = parts(than) ?: return false
    for (i in 0 until maxOf(a.size, b.size)) { val d = a.getOrElse(i) { 0 } - b.getOrElse(i) { 0 }; if (d != 0) return d > 0 }
    return false
}

/** What GitHub says about the latest release; null when it holds no APK that can be checked. */
fun releaseFrom(answer: JsonElement): Release? {
    val o = answer as? JsonObject ?: return null
    if (o.bool("prerelease") == true || o.bool("draft") == true) return null
    val version = o.str("tag_name")?.removePrefix("v")?.takeIf { parts(it) != null } ?: return null
    val apk = (o["assets"] as? JsonArray)?.filterIsInstance<JsonObject>()?.firstOrNull { it.str("name")?.endsWith(".apk") == true } ?: return null
    val url = apk.str("browser_download_url")?.takeIf { it.startsWith(RELEASES) } ?: return null
    val sum = apk.str("digest")?.removePrefix("sha256:")?.lowercase()?.takeIf { Regex("[0-9a-f]{64}").matches(it) } ?: return null
    val size = apk.num("size")?.toLong()?.takeIf { it > 0 } ?: return null
    return Release(version, url, size, sum)
}

/** GitHub answers only so many questions an hour, so opening the app again and again asks once. */
fun updateDue(at: Long, now: Long) = now - at !in 0 until 10 * 60_000L

/** Turning the phone is not opening the app, and neither is coming back from a screen the app itself sent the person to. */
fun opening(started: Boolean, leftAt: Long, errand: Boolean) = started || leftAt > 0 && !errand
