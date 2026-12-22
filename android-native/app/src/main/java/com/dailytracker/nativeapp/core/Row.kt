package com.dailytracker.nativeapp.core

import java.security.SecureRandom
import java.util.UUID
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull

/**
 * A stored row, exactly as the web app shapes it. Keeping one JSON shape for all 22 tables means
 * every table can be stored, synced and restored now, including those with no native screen yet.
 */
typealias Row = JsonObject

private fun JsonObject.prim(k: String): JsonPrimitive? = (this[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }

fun JsonObject.str(k: String): String? = prim(k)?.takeIf { it.isString }?.content
fun JsonObject.long(k: String): Long? = prim(k)?.takeIf { !it.isString }?.longOrNull
fun JsonObject.int(k: String): Int? = prim(k)?.takeIf { !it.isString }?.intOrNull
fun JsonObject.num(k: String): Double? = prim(k)?.takeIf { !it.isString }?.doubleOrNull
fun JsonObject.bool(k: String): Boolean? = prim(k)?.takeIf { !it.isString }?.booleanOrNull

val Row.id: String get() = str("id").orEmpty()
val Row.updatedAt: Long get() = long("updatedAt") ?: 0
val Row.live: Boolean get() = long("deletedAt") == null
val Row.dirty: Boolean get() = int("dirty") == 1

fun json(v: Any?): JsonElement = when (v) {
    null -> JsonNull
    is JsonElement -> v
    is String -> JsonPrimitive(v)
    is Number -> JsonPrimitive(v)
    is Boolean -> JsonPrimitive(v)
    is List<*> -> JsonArray(v.map(::json))
    else -> error("Not a JSON value: ${v::class}")
}

fun rowOf(vararg fields: Pair<String, Any?>): Row = JsonObject(emptyMap()).with(*fields)

/** Written to an optional field to clear it: optional fields are absent when empty, never null. */
object Unset

fun Row.with(vararg fields: Pair<String, Any?>): Row {
    // The last value given for a field wins, whether it sets or clears it.
    val last = fields.toMap()
    return JsonObject(this - last.keys + last.filterValues { it !== Unset }.mapValues { json(it.value) })
}

private val random = SecureRandom()

/** uuid v7: time-ordered, like the web app's ids. */
fun newId(now: Long = System.currentTimeMillis()): String {
    val msb = (now shl 16) or 0x7000L or random.nextInt(0x1000).toLong()
    val lsb = (random.nextLong() and 0x3fffffffffffffffL) or Long.MIN_VALUE
    return UUID(msb, lsb).toString()
}
