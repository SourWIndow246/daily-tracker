package com.dailytracker.app.phone

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import com.dailytracker.app.core.num
import com.dailytracker.app.core.str
import com.dailytracker.app.logic.*
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Today's weather for the saved place, from Open-Meteo. Nothing is asked for until a place is chosen. */
class WeatherFeed(context: Context) {
    private val prefs = context.getSharedPreferences("weather", Context.MODE_PRIVATE)
    private val one = Mutex()
    val now = MutableStateFlow<Weather?>(null)

    /** Whether the island may still offer to show the weather. */
    val offer = MutableStateFlow(!prefs.getBoolean("dismissed", false))
    fun dismiss() { prefs.edit().putBoolean("dismissed", true).apply(); offer.value = false }

    /** Shows the last forecast at once, then asks for a newer one if it is due. Offline, the last one stays. */
    suspend fun refresh(place: JsonObject?) = one.withLock {
        val lat = place?.num("lat")?.let(::roundCoord)
        val lon = place?.num("lon")?.let(::roundCoord)
        if (lat == null || lon == null) { now.value = null; prefs.edit().remove("place").remove("answer").remove("at").apply(); return@withLock }
        val here = "$lat,$lon"
        val at = if (prefs.getString("place", null) == here) prefs.getLong("at", 0) else 0
        val time = System.currentTimeMillis()
        now.value = prefs.getString("answer", null)?.takeIf { at > 0 && weatherShown(at, time) }?.let { weatherFrom(Json.parseToJsonElement(it)) }
        if (!weatherDue(at, time)) return@withLock
        try {
            val json = ask("https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon&current=temperature_2m,apparent_temperature,weather_code&timezone=auto")
            val fresh = weatherFrom(json) ?: return@withLock
            prefs.edit().putString("place", here).putString("answer", json.toString()).putLong("at", time).apply()
            now.value = fresh
        } catch (_: IOException) {
            // Offline or the service is down: keep what is showing.
        }
    }

    suspend fun search(name: String): List<Place> = placesFrom(ask("https://geocoding-api.open-meteo.com/v1/search?name=${URLEncoder.encode(name.trim(), "UTF-8")}&count=5&language=en&format=json"))

    private suspend fun ask(url: String): JsonElement = withContext(Dispatchers.IO) {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 10_000
            c.readTimeout = 10_000
            if (c.responseCode != 200) throw IOException("The weather service answered ${c.responseCode}")
            try { Json.parseToJsonElement(c.inputStream.use { it.readBytes().decodeToString() }) } catch (e: IllegalArgumentException) { throw IOException("The weather service sent something unreadable", e) }
        } finally { c.disconnect() }
    }
}

fun Context.mayLocate() = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

/** Roughly where the phone is, or null if it can't tell within 15 seconds. */
@SuppressLint("MissingPermission")
suspend fun Context.roughLocation(): Pair<Double, Double>? {
    if (!mayLocate()) return null
    val manager = getSystemService(LocationManager::class.java)
    val known = manager.allProviders.mapNotNull { runCatching { manager.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time }
    // Weather does not change within a few streets or an hour.
    if (known != null && System.currentTimeMillis() - known.time < 60 * 60_000) return known.latitude to known.longitude
    // Every source is asked and the first answer wins: on some phones the network one never replies.
    val fresh = withTimeoutOrNull(15_000) {
        suspendCancellableCoroutine<Location?> { go ->
            val listener = object : LocationListener {
                override fun onLocationChanged(l: Location) { manager.removeUpdates(this); if (go.isActive) go.resume(l) }
                override fun onProviderDisabled(provider: String) = Unit
                override fun onProviderEnabled(provider: String) = Unit
                @Deprecated("Called by Android 9 and older") override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
            }
            go.invokeOnCancellation { manager.removeUpdates(listener) }
            val asked = manager.getProviders(true).filter { it != LocationManager.PASSIVE_PROVIDER }
                .count { runCatching { manager.requestLocationUpdates(it, 0L, 0f, listener, Looper.getMainLooper()) }.isSuccess }
            if (asked == 0 && go.isActive) go.resume(null)
        }
    }
    return (fresh ?: known)?.let { it.latitude to it.longitude }
}
