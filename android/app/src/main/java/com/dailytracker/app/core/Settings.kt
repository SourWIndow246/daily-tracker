package com.dailytracker.app.core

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
    val weightUnit: String get() = if (raw.str("weightUnit") == "lb") "lb" else "kg"
    val goalWeightKg: Double? get() = raw.num("goalWeightKg")
    val habitsCollapsed: Boolean get() = raw.bool("habitsCollapsed") ?: false
    val stepsGoal: Int get() = raw.int("stepsGoal")?.takeIf { it in 100..200_000 } ?: 10_000

    /** An explicit choice wins, otherwise on for women. */
    val cycleOn: Boolean get() = raw.bool("cycleTracking") ?: (raw.str("gender") == "female")
    private val focus: JsonObject? get() = raw["focus"] as? JsonObject
    val focusMinutes: Int get() = focus?.int("minutes")?.takeIf { it in 1..180 } ?: 25
    val breakMinutes: Int get() = focus?.int("breakMinutes")?.takeIf { it in 1..60 } ?: 5
    val medicineReminders: Boolean get() = raw.bool("medicineReminders") ?: true
    val skipIfLogged: Boolean get() = raw.bool("skipIfLogged") ?: true
    val appLock: JsonObject? get() = raw["appLock"] as? JsonObject

    /** What the person turned off for Health Connect stays off, whatever Android would still allow. `type` as in HEALTH_TYPES. */
    fun readsHealth(type: String): Boolean = healthOn && (raw["healthConnect"] as? JsonObject)?.bool(type.lowercase()) != false
    val healthOn: Boolean get() = (raw["healthConnect"] as? JsonObject)?.bool("enabled") != false
    fun withHealth(vararg fields: Pair<String, Any?>) = with("healthConnect" to ((raw["healthConnect"] as? JsonObject) ?: rowOf()).with(*fields))

    val weatherLocation: JsonObject? get() = raw["weatherLocation"] as? JsonObject
    private fun cards(key: String): List<String>? =
        ((raw["todayCards"] as? JsonObject)?.get(key) as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }

    /** The spend card starts hidden, as on the web. */
    val hiddenCards: Set<String> get() = cards("hidden")?.toSet() ?: setOf("money-spend-today")
    val cardOrder: List<String> get() = cards("order").orEmpty()

    fun with(vararg fields: Pair<String, Any?>) = Settings(raw.with(*fields))
    fun merge(other: JsonObject) = Settings(JsonObject(raw + other))

    companion object {
        fun from(raw: JsonObject?) = Settings(raw ?: JsonObject(emptyMap()))
    }
}
