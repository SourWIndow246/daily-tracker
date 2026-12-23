package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.sync.*
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URLDecoder
import java.util.Collections
import kotlin.concurrent.thread
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.After
import org.junit.Assert.*
import org.junit.Test

private const val ME = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
private const val OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"

/** Behaves like the real tables: stamps synced_at, refuses an older edit and bad data. */
class FakeRemote(var user: String? = ME) : Remote {
    val rows = HashMap<String, JsonObject>()
    val sinces = ArrayList<Long>()
    var stamp = 1_000_000L
    var refuse: (JsonObject) -> Boolean = { false }
    var duringPush: suspend () -> Unit = {}
    override suspend fun userId() = user
    var missing: String? = null
    override suspend fun pull(table: Table, since: Long): Page {
        if (table.name == missing) throw TableMissing(table.name)
        sinces += since
        val mine = rows.filterKeys { it.startsWith(table.name + "/") }.values.filter { it.long("synced_at")!! >= since }
        return Page(mine, mine.maxOfOrNull { it.long("synced_at")!! } ?: since)
    }
    override suspend fun push(table: Table, rows: List<JsonObject>) {
        duringPush()
        if (table.name == missing) throw TableMissing(table.name)
        if (rows.any(refuse)) throw RowRejected("23514", "check")
        rows.forEach { put(table.name, it) }
    }
    fun put(table: String, wire: JsonObject) { rows["$table/${wire.id}"] = wire.with("synced_at" to stamp++) }
}

class SyncTest {
    private var now = at(DAY)
    private val store = Store(MemoryPersistence()) { now }
    private val remote = FakeRemote()
    private val engine = SyncEngine(store, remote) { now }
    private suspend fun nap(minutes: Int) = store.edit { create("naps", "date" to DAY, "minutes" to minutes) }
    private fun local(id: String) = store.snapshot.value!!.all("naps")[id]
    private fun wireNap(id: String, minutes: Int, updated: Long, user: String = ME) = rowOf(
        "id" to id, "user_id" to user, "created_at" to 1, "updated_at" to updated, "deleted_at" to null, "date" to DAY, "minutes" to minutes,
    )

    @Test fun `column names and nulls match the web app`() = runBlocking {
        val h = store.edit { create("habits", "name" to "A", "icon" to "x", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 3, "restDays" to listOf(1)) }
        val t = TABLE.getValue("habits")
        val wire = t.toWire(h)
        assertEquals(3, wire.int("sort_order"))
        assertEquals(JsonNull, wire["reminder_time"])
        assertTrue("rest_days" in wire && "dirty" !in wire && "order" !in wire)
        assertEquals(h - "dirty", t.fromWire(wire).toMap())
        val p = TABLE.getValue("pauses").fromWire(rowOf("from_date" to DAY, "until" to null, "note" to null))
        assertEquals(rowOf("from" to DAY, "until" to null), p)
    }

    @Test fun `signed out does nothing`() = runBlocking {
        remote.user = null; nap(10)
        assertFalse(engine.syncOnce().signedIn)
        assertTrue(remote.rows.isEmpty())
    }

    @Test fun `rows made before sign in are claimed and uploaded once`() = runBlocking {
        val n = nap(10)
        assertEquals(1, engine.syncOnce().pushed)
        assertEquals(ME, remote.rows["naps/${n.id}"]!!.str("user_id"))
        assertFalse(local(n.id)!!.dirty)
        assertEquals(0, engine.syncOnce().pushed)
    }

    @Test fun `the newest edit wins either way`() = runBlocking {
        val a = nap(10); val b = nap(20); engine.syncOnce()
        remote.put("naps", wireNap(a.id, 99, now + 5))
        remote.put("naps", wireNap(b.id, 99, now + 5))
        now += 10
        store.edit { update("naps", b.id, "minutes" to 25) }
        engine.syncOnce()
        assertEquals(99, local(a.id)!!.int("minutes"))
        assertEquals(25, remote.rows["naps/${b.id}"]!!.int("minutes"))
    }

    @Test fun `deletions travel`() = runBlocking {
        val a = nap(10); engine.syncOnce(); now += 1
        store.edit { remove("naps", a.id) }; engine.syncOnce()
        assertNotNull(remote.rows["naps/${a.id}"]!!.long("deleted_at"))
    }

    @Test fun `another account's rows are dropped and pulling restarts`() = runBlocking {
        val a = nap(10); engine.syncOnce(); remote.user = OTHER; remote.rows.clear(); remote.sinces.clear()
        engine.syncOnce()
        assertNull(local(a.id))
        assertTrue(remote.rows.isEmpty())
        assertTrue(remote.sinces.all { it == 0L })
    }

    @Test fun `one refused row does not block the rest`() = runBlocking {
        val bad = nap(13); val good = nap(20)
        remote.refuse = { it.int("minutes") == 13 }
        val r = engine.syncOnce()
        assertEquals(listOf(1, 1), listOf(r.pushed, r.rejected))
        assertTrue(local(bad.id)!!.dirty)
        assertFalse(local(good.id)!!.dirty)
    }

    @Test fun `a table the server does not have yet waits, and the rest still syncs`() = runBlocking {
        val remote = FakeRemote().apply { missing = "naps" }
        store.edit { create("naps", "date" to DAY, "minutes" to 20); create("waterLogs", "date" to DAY, "glasses" to 3) }
        val r = SyncEngine(store, remote) { now }.syncOnce()
        assertEquals(listOf("naps"), r.missing); assertEquals(1, r.pushed)
        assertTrue("still queued", store.open().live("naps").single().dirty)
        remote.missing = null
        assertEquals(1, SyncEngine(store, remote) { now }.syncOnce().pushed)
    }

    @Test fun `the server's words for a missing table are understood`() = runBlocking {
        val session = """{"access_token":"a","refresh_token":"r","expires_at_ms":${now + 9_999_999},"user":{"id":"$ME"}}"""
        val api = client(Box(session)) { _, _ -> 404 to """{"code":"PGRST205","message":"Could not find the table"}""" }
        for (go in listOf<suspend () -> Unit>({ api.pull(TABLE.getValue("naps"), 0) }, { api.push(TABLE.getValue("naps"), emptyList()) }))
            assertTrue(runCatching { go() }.exceptionOrNull() is TableMissing)
    }

    @Test fun `an edit made while uploading stays queued`() = runBlocking {
        val a = nap(10)
        var once = true
        remote.duringPush = { if (once) { once = false; now += 5; store.edit { update("naps", a.id, "minutes" to 11) } } }
        engine.syncOnce()
        assertTrue(local(a.id)!!.dirty)
        engine.syncOnce()
        assertEquals(11, remote.rows["naps/${a.id}"]!!.int("minutes"))
    }

    @Test fun `broken and far future rows are ignored`() = runBlocking {
        remote.put("naps", wireNap(newId(), 5000, 5))
        remote.put("naps", wireNap(newId(), 20, now + 48 * 3_600_000))
        assertEquals(2, engine.syncOnce().invalid)
        assertTrue(store.open().live("naps").isEmpty())
    }

    @Test fun `two rows for one day become the newest`() = runBlocking {
        store.edit { upsertForDate("waterLogs", DAY, "glasses" to 2) }
        remote.put("waterLogs", rowOf("id" to newId(), "user_id" to ME, "created_at" to 1, "updated_at" to now + 1, "deleted_at" to null, "date" to DAY, "glasses" to 7))
        engine.syncOnce()
        assertEquals(listOf(7), store.open().on("waterLogs", DAY).map { it.int("glasses") })
        assertEquals(1, remote.rows.values.count { it.long("deleted_at") != null })
    }

    // ---- the real client against a local stand-in server

    private val socket = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    @After fun stop() = socket.close()

    private class Box(var text: String? = null) : SessionStore {
        override fun read() = text
        override fun write(session: String?) { text = session }
    }
    private val seen = Collections.synchronizedList(ArrayList<String>())

    /** One request per connection is all these tests need. */
    private fun client(box: Box, answer: (String, String) -> Pair<Int, String>): Supabase {
        thread(isDaemon = true) {
            while (!socket.isClosed) runCatching { socket.accept() }.getOrNull()?.use { s ->
                val input = s.getInputStream()
                fun line() = buildString { while (true) { val c = input.read(); if (c < 0 || c == '\n'.code) break; if (c != '\r'.code) append(c.toChar()) } }
                val (method, target) = line().split(' ')
                val headers = generateSequence { line().ifEmpty { null } }.associate { it.substringBefore(':').lowercase() to it.substringAfter(": ") }
                val body = input.readNBytes(headers["content-length"]?.toInt() ?: 0).decodeToString()
                val q = "$method " + URLDecoder.decode(target, "UTF-8")
                seen += "$q auth=${headers["authorization"]}"
                val (status, text) = answer(q, body)
                val bytes = text.toByteArray()
                s.getOutputStream().run { write("HTTP/1.1 $status X\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray() + bytes); flush() }
            }
        }
        return Supabase("http://127.0.0.1:${socket.localPort}", "public", box, refused = Box()) { now }
    }
    private fun session(token: String) =
        rowOf("access_token" to token, "refresh_token" to "r-$token", "expires_in" to 3600, "user" to rowOf("id" to ME, "email" to "sam@example.com")).toString()

    @Test fun `signs in with a code, refreshes, and signs out`() = runBlocking {
        val box = Box()
        val c = client(box) { q, _ -> if ("verify" in q) 200 to session("one") else if ("refresh" in q) 200 to session("two") else 200 to "[]" }
        c.verifyCode("sam@example.com", "123456")
        assertEquals(ME, c.userId())
        c.pull(TABLE.getValue("naps"), 0)
        assertTrue(seen.last().endsWith("auth=Bearer one"))
        now += 3_600_000
        c.pull(TABLE.getValue("naps"), 0)
        assertTrue(seen.last().endsWith("auth=Bearer two"))
        c.signOut()
        assertNull(c.userId())
    }

    @Test fun `a refused refresh signs out, a server fault does not`() = runBlocking {
        val box = Box(); var status = 503
        val c = client(box) { q, _ -> if ("verify" in q) 200 to session("one") else status to """{"message":"no"}""" }
        c.verifyCode("a", "1"); now += 3_600_000
        assertTrue(runCatching { c.pull(TABLE.getValue("naps"), 0) }.isFailure)
        assertNotNull(box.text)
        assertFalse(c.ended)
        status = 400
        assertTrue(runCatching { c.pull(TABLE.getValue("naps"), 0) }.isFailure)
        assertNull(box.text)
        assertTrue("so the person can be told", c.ended)
        c.signOut()
        assertFalse("their own doing", c.ended)
    }

    @Test fun `pulls every page by position, and tells refusals from faults`() = runBlocking {
        val ids = List(3) { newId() }
        var pushStatus = 400 to """{"code":"23514","message":"check"}"""
        val c = client(Box(session("one").replace("}}", "},\"expires_at_ms\":${now + 9_000_000}}"))) { q, _ ->
            when {
                q.startsWith("POST") -> pushStatus
                "gte.0" in q -> 200 to JsonArray(ids.take(2).map { wireNap(it, 5, 5).with("synced_at" to 7) }).toString()
                "id.gt.${ids[1]}" in q -> 200 to JsonArray(listOf(wireNap(ids[2], 5, 5).with("synced_at" to 9))).toString()
                else -> 200 to "[]"
            }
        }
        val page = c.pull(TABLE.getValue("naps"), 0)
        assertEquals(ids, page.rows.map { it.id })
        assertEquals(9L, page.cursor)
        val naps = TABLE.getValue("naps")
        assertTrue(runCatching { c.push(naps, page.rows) }.exceptionOrNull() is RowRejected)
        pushStatus = 401 to """{"code":"PGRST301","message":"expired"}"""
        assertTrue(runCatching { c.push(naps, page.rows) }.exceptionOrNull() is ServerError)
    }

    @Test fun `without a server address it stays on this phone`() = runBlocking {
        assertNull(Supabase("", "", Box(session("one"))).userId())
        assertFalse(Supabase("http://example.com", "k", Box()).configured)
    }
}
