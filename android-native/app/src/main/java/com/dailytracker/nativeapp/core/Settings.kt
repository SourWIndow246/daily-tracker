package com.dailytracker.nativeapp.core

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Typed view of the web app's settings object. Keys with no native screen yet are kept in `raw`. */
class Settings private constructor(val raw: JsonObject) {
    val name: String get() = raw.str("name").orEmpty()
    val theme: String get() = raw.str("theme")?.takeIf { it == "light" || it == "dark" } ?: "system"
    val accent: String get() = raw.str("accent") ?: "teal"
    val weekStartsOn: Int get() = if (raw.int("weekStartsOn") == 0) 0 else 1
    val waterGoal: Int get() = raw.int("waterGoal")?.takeIf { it in 1..50 } ?: 8
    val sleepGoalHours: Double get() = raw.num("sleepGoalHours")?.takeIf { it in 1.0..24.0 } ?: 8.0
    val hiddenCards: Set<String>
        get() = ((raw["todayCards"] as? JsonObject)?.get("hidden") as? JsonArray).orEmpty()
            .mapNotNull { (it as? JsonPrimitive)?.content }.toSet()

    fun with(vararg fields: Pair<String, Any?>) = Settings(raw.with(*fields))
    fun merge(other: JsonObject) = Settings(JsonObject(raw + other))

    companion object {
        fun from(raw: JsonObject?) = Settings(raw ?: JsonObject(emptyMap()))
    }
}
