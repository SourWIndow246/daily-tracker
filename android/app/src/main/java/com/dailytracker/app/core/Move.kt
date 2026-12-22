package com.dailytracker.app.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

// The update from the old version, whose data sat in the storage of the web page it showed.
// phone/OldVersion.kt reads that storage; these rules decide what becomes of it.

/**
 * Takes over the old version's tables and this phone's settings. A row already here wins when it is
 * as new, so doing it twice is harmless. Returns how many rows could not be understood.
 */
fun Edit.takeOver(stores: Map<String, List<JsonObject>>): Int {
    var damaged = 0
    for (t in TABLES) for (raw in stores[t.name].orEmpty()) {
        val row = t.clean(raw, raw.str("userId"), dirty = raw.int("dirty") == 1)
        val here = row?.let { get(t.name, it.id) }
        if (row == null) damaged++ else if (here == null || here.updatedAt < row.updatedAt) put(t.name, row)
    }
    // Sync positions stay behind on purpose: the first sync reads everything once more, in case.
    val old = stores["meta"].orEmpty().firstOrNull { it.str("key") == SETTINGS_KEY }?.get("value") as? JsonObject
    if (old != null) setSettings(Settings.from(old).merge(settings.raw))
    return damaged
}

private fun parse(text: String?): JsonObject? = text?.let { runCatching { Json.parseToJsonElement(it) as JsonObject }.getOrNull() }

/** The signed-in session in this app's own form, or null when nobody was signed in. */
fun oldSession(localStorage: Map<String, String>): String? {
    val s = parse(localStorage.entries.firstOrNull { (k, _) -> k.startsWith("sb-") && k.endsWith("-auth-token") }?.value) ?: return null
    if (s.str("access_token") == null || s.str("refresh_token") == null || (s["user"] as? JsonObject)?.str("id") == null) return null
    return s.with("expires_at_ms" to (s.long("expires_at") ?: 0) * 1000).toString()
}

/** The running focus timer in this app's own form, if there was one. */
fun oldFocus(localStorage: Map<String, String>): String? {
    val t = parse(localStorage["daily.focus.timer.v1"]) ?: return null
    return rowOf(
        "onBreak" to (t.str("phase") == "break"), "taskId" to t.str("taskId"), "title" to t.str("title").orEmpty(), "startedAt" to t.long("startedAt"),
        "durationMs" to t.long("durationMs"), "usedMs" to t.num("accruedMs")?.toLong(), "runningSince" to t.long("segmentStartedAt"),
    ).toString()
}
