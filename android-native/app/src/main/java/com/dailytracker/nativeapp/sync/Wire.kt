package com.dailytracker.nativeapp.sync

import com.dailytracker.nativeapp.core.Row
import com.dailytracker.nativeapp.core.Table
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject

// `order` and `from` are reserved words in SQL. Mirrors src/core/sync/wire.ts.
private val RENAMED = mapOf("order" to "sort_order", "from" to "from_date")
private val RENAMED_BACK = RENAMED.entries.associate { (a, b) -> b to a }

private fun snake(k: String) = RENAMED[k] ?: k.replace(Regex("[A-Z]")) { "_" + it.value.lowercase() }
private fun camel(k: String) = RENAMED_BACK[k] ?: k.replace(Regex("_([a-z])")) { it.groupValues[1].uppercase() }

/** App row to database row. Cleared optional columns go as NULL so the server forgets the old value. */
fun Table.toWire(row: Row): JsonObject {
    val out = LinkedHashMap<String, JsonElement>()
    for ((k, f) in fields) if (f.optional) out[snake(k)] = JsonNull
    for ((k, v) in row) if (k != "dirty") out[snake(k)] = v
    return JsonObject(out)
}

/** Database row to app row. NULL means "absent" only for optional fields; every other null is a value. */
fun Table.fromWire(raw: JsonObject): JsonObject = JsonObject(
    raw.entries.mapNotNull { (column, v) ->
        val k = camel(column)
        if (v is JsonNull && fields[k]?.optional == true) null else k to v
    }.toMap(),
)
