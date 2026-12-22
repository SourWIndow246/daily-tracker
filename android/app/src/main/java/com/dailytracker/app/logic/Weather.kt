package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// Mirrors src/features/today/weather. The numbers are WMO weather codes, as Open-Meteo sends them.

private val LABELS = mapOf(
    0 to "Clear", 1 to "Mostly clear", 2 to "Partly cloudy", 3 to "Overcast", 45 to "Fog", 48 to "Freezing fog", 51 to "Light drizzle",
    53 to "Drizzle", 55 to "Heavy drizzle", 56 to "Freezing drizzle", 57 to "Freezing drizzle", 61 to "Light rain", 63 to "Rain", 65 to "Heavy rain",
    66 to "Freezing rain", 67 to "Freezing rain", 71 to "Light snow", 73 to "Snow", 75 to "Heavy snow", 77 to "Snow grains", 80 to "Light showers",
    81 to "Showers", 82 to "Heavy showers", 85 to "Snow showers", 86 to "Heavy snow showers", 95 to "Thunderstorm", 96 to "Thunderstorm, hail", 99 to "Thunderstorm, hail",
)

fun weatherKind(code: Int): String = when (code) {
    0, 1 -> "clear"
    2 -> "partly-cloudy"
    45, 48 -> "fog"
    in 51..57 -> "drizzle"
    in 61..67, in 80..82 -> "rain"
    in 71..77, 85, 86 -> "snow"
    in 95..99 -> "thunder"
    else -> "cloudy"
}

fun weatherLabel(code: Int): String = LABELS[code] ?: when (val k = weatherKind(code)) {
    "partly-cloudy" -> "Partly cloudy"
    "thunder" -> "Thunderstorm"
    else -> k.replaceFirstChar(Char::uppercase)
}

class Weather(val code: Int, val tempC: Double, val feelsC: Double) {
    val kind = weatherKind(code)

    /** "24° · Light rain" */
    val line = "${Math.round(tempC)}° · ${weatherLabel(code)}"
}

class Place(val name: String, val lat: Double, val lon: Double)

/** About one kilometre: all that ever leaves the phone. */
fun roundCoord(n: Double): Double = Math.round(n * 100) / 100.0

fun placesFrom(json: JsonElement): List<Place> = ((json as? JsonObject)?.get("results") as? JsonArray).orEmpty().filterIsInstance<JsonObject>().mapNotNull { r ->
    val lat = r.num("latitude")
    val lon = r.num("longitude")
    if (r.str("name") == null || lat == null || lon == null) return@mapNotNull null
    // A part that only repeats the one before is left out: "Singapore", not "Singapore, Singapore".
    val name = listOf("name", "admin1", "country").mapNotNull { r.str(it)?.trim()?.ifEmpty { null } }.fold(emptyList<String>()) { all, p -> if (all.lastOrNull() == p) all else all + p }
    Place(name.joinToString(", "), roundCoord(lat), roundCoord(lon))
}

fun weatherFrom(json: JsonElement): Weather? {
    val now = (json as? JsonObject)?.get("current") as? JsonObject ?: return null
    return Weather(now.num("weather_code")?.toInt() ?: return null, now.num("temperature_2m") ?: return null, now.num("apparent_temperature") ?: return null)
}

fun weatherDue(fetchedAt: Long, now: Long): Boolean = now < fetchedAt || now - fetchedAt >= 30 * 60_000

/** After half a day a saved forecast is hidden rather than plainly wrong. */
fun weatherShown(fetchedAt: Long, now: Long): Boolean = now - fetchedAt <= 12 * 3_600_000
