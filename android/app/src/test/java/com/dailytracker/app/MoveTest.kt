package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.loadFocus
import com.dailytracker.app.logic.shortcutTarget
import com.dailytracker.app.sync.*
import java.net.URI
import java.net.URLDecoder
import java.security.MessageDigest
import java.util.Base64
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

/** The update from the old version: nothing of the person's may be lost on the way. */
class MoveTest {
    private val store = Store(MemoryPersistence()) { at(DAY) }
    private val snap get() = store.snapshot.value!!
    private val id = "0190a5c2-7b1e-7000-8000-000000000001"
    private fun habit(updated: Long, name: String, vararg f: Pair<String, Any?>) = rowOf(
        "id" to id, "userId" to "me", "createdAt" to 1, "updatedAt" to updated, "deletedAt" to null, "dirty" to 1, "name" to name, "icon" to "Sun",
        "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0, *f,
    )
    private suspend fun move(vararg stores: Pair<String, List<JsonObject>>) = store.edit { takeOver(mapOf(*stores)) }

    @Test fun `rows arrive as they were, unsent changes and deletions included`() = runBlocking {
        val gone = habit(5, "Old").with("id" to id.replace("01", "02"), "deletedAt" to 5, "dirty" to 0)
        assertEquals("nothing left behind", 0, move("habits" to listOf(habit(7, "Read"), gone)))
        val r = snap.all("habits").getValue(id)
        assertEquals(listOf("Read", "me", 7L, 1), listOf(r.str("name"), r.str("userId"), r.long("updatedAt"), r.int("dirty")))
        assertEquals(2, snap.all("habits").size)
        assertEquals("the deleted one stays deleted", 1, snap.live("habits").size)
    }

    @Test fun `settings of this phone come along, the lock and reminders too`() = runBlocking {
        val lock = rowOf("salt" to "a", "hash" to "b", "iterations" to 1)
        move("meta" to listOf(rowOf("key" to "settings", "value" to rowOf("name" to "Sam", "waterGoal" to 10, "appLock" to lock, "cycleTracking" to true)), rowOf("key" to "sync.cursors", "value" to rowOf("habits" to 9))))
        assertEquals("Sam", snap.settings.name); assertEquals(10, snap.settings.waterGoal); assertEquals(lock, snap.settings.appLock); assertTrue(snap.settings.cycleOn)
        assertNull("everything is pulled afresh once, in case", snap.meta["sync.cursors"])
    }

    @Test fun `a damaged row is counted and does not stop the rest`() = runBlocking {
        assertEquals(1, move("habits" to listOf(habit(7, "Read"), habit(7, "").with("id" to "nope")), "someday" to listOf(rowOf("x" to 1))))
        assertEquals(1, snap.live("habits").size)
    }

    @Test fun `moving again never undoes newer work`() = runBlocking {
        move("habits" to listOf(habit(7, "Read")))
        store.edit { update("habits", id, "name" to "Read more") }
        move("habits" to listOf(habit(7, "Read")))
        assertEquals("Read more", snap.live("habits").single().str("name"))
    }

    @Test fun `the sign-in carries over`() {
        val auth = """{"access_token":"a","refresh_token":"r","expires_at":1700,"token_type":"bearer","user":{"id":"me","email":"x@y.z"}}"""
        val s = Json.parseToJsonElement(oldSession(mapOf("sb-host-auth-token" to auth, "sb-host-auth-token-code-verifier" to "\"v\"", "other" to "1"))!!).jsonObject
        assertEquals(1_700_000L, s.long("expires_at_ms")); assertEquals("r", s.str("refresh_token")); assertEquals("me", s["user"]!!.jsonObject.str("id"))
        assertNull(oldSession(emptyMap())); assertNull(oldSession(mapOf("sb-host-auth-token" to "{}"))); assertNull(oldSession(mapOf("sb-host-auth-token" to "junk")))
    }

    @Test fun `a running focus timer keeps running`() {
        val old = """{"phase":"focus","taskId":null,"title":"Write","startedAt":1000,"durationMs":1500000,"accruedMs":60000,"segmentStartedAt":5000}"""
        val t = loadFocus(oldFocus(mapOf("daily.focus.timer.v1" to old)))!!
        assertEquals("Write", t.title); assertEquals(5000L + 1_500_000 - 60_000, t.endsAt); assertFalse(t.onBreak)
        assertNull(oldFocus(emptyMap())); assertNull(oldFocus(mapOf("daily.focus.timer.v1" to "junk")))
    }

    @Test fun `the icon's shortcuts keep working, and nothing else gets in`() {
        assertEquals(listOf("Today", "add:Water", "add:Task", "add:Weight", "Money", "Medicines"), listOf("checkin", "water", "task", "weight", "money", "meds").map { shortcutTarget("dailytracker://open/$it") })
        assertEquals("Today", shortcutTarget("dailytracker://open/erase"))
        for (no in listOf(null, "https://x.y/open/water", "dailytracker://auth-callback?code=1")) assertNull(shortcutTarget(no))
    }

    // Google

    private class Box(var text: String? = null) : SessionStore { override fun read() = text; override fun write(session: String?) { text = session } }

    @Test fun `Google sign-in asks with a challenge only this phone can answer`() {
        val secret = Box()
        val url = URI(Supabase("https://example.test", "public", Box(), secret).googleUrl())
        val q = url.rawQuery.split('&').associate { it.substringBefore('=') to URLDecoder.decode(it.substringAfter('='), "UTF-8") }
        assertEquals("/auth/v1/authorize", url.path)
        assertEquals(listOf("google", "dailytracker://auth-callback", "s256"), listOf(q["provider"], q["redirect_to"], q["code_challenge_method"]))
        assertEquals(q["code_challenge"], Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(secret.text!!.toByteArray())))
        assertTrue(secret.text!!.length in 43..128); assertFalse(secret.text!! in url.toString())
    }

    @Test fun `a sign-in nobody here asked for is refused`() = runBlocking {
        val e = runCatching { Supabase("https://example.test", "public", Box(), Box()).finishGoogle("dailytracker://auth-callback?code=abc") }.exceptionOrNull()
        assertEquals("This sign-in was not started here. Try again.", e?.message)
        val no = runCatching { Supabase("https://example.test", "public", Box(), Box("v")).finishGoogle("dailytracker://auth-callback?error=access_denied&error_description=You+said+no") }.exceptionOrNull()
        assertEquals("You said no", no?.message)
    }
}
