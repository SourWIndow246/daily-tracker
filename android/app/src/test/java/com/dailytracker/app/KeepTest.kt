package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import com.dailytracker.app.sync.*
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.*
import org.junit.Test

/** Nothing the person logged may quietly disappear. */
class KeepTest {
    private val me = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    private var now = at(DAY)
    private val disk = MemoryPersistence()
    private val store = Store(disk) { now }
    private val snap get() = store.snapshot.value!!
    private val remote = FakeRemote()
    private fun wire(updated: Long, vararg f: Pair<String, Any?>) =
        rowOf("id" to newId(), "user_id" to me, "created_at" to 1, "updated_at" to updated, "deleted_at" to null, "date" to DAY, *f)
    private suspend fun sync(version: Int = 1) = SyncEngine(store, remote, version) { now }.syncOnce()
    private suspend fun habit(vararg f: Pair<String, Any?>) = store.edit {
        create("habits", "name" to "Read", "icon" to "Sun", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0, *f)
    }

    @Test fun `an edit wins over what it was made on, even when the other device's clock is ahead`() = runBlocking {
        val theirs = wire(now + 180_000, "minutes" to 10)
        remote.put("naps", theirs); sync()
        store.edit { update("naps", theirs.id, "minutes" to 25) }
        assertTrue(snap.all("naps").getValue(theirs.id).updatedAt > now + 180_000)
        sync()
        assertEquals(25, snap.all("naps").getValue(theirs.id).int("minutes"))
        assertEquals(25, remote.rows["naps/${theirs.id}"]!!.int("minutes"))
    }

    @Test fun `a day brought back after a deletion is newer than the deletion`() = runBlocking {
        val theirs = wire(now + 180_000, "glasses" to 3).with("deleted_at" to now)
        remote.put("waterLogs", theirs); sync()
        val back = store.edit { upsertForDate("waterLogs", DAY, "glasses" to 1) }
        assertEquals(theirs.id, back.id)
        assertTrue(back.updatedAt > now + 180_000)
    }

    @Test fun `a night typed on the laptop beats one Health Connect added here later`() = runBlocking {
        remote.put("sleepLogs", wire(now - 60_000, "bed_time" to "22:00", "wake_time" to "06:00", "hours" to 8, "quality" to 5, "source" to "manual"))
        store.edit { upsertForDate("sleepLogs", DAY, "bedTime" to "23:00", "wakeTime" to "06:30", "hours" to 7.5, "quality" to 3, "source" to "health-connect") }
        sync()
        assertEquals("22:00", snap.on("sleepLogs", DAY).single().str("bedTime"))
    }

    @Test fun `two journal entries for one day become one with both texts`() = runBlocking {
        store.edit { upsertForDate("journal", DAY, "body" to "A long morning entry.") }
        remote.put("journal", wire(now + 5, "body" to "One line in the evening.").with("created_at" to now + 1))
        sync()
        assertEquals("A long morning entry.\n\nOne line in the evening.", snap.on("journal", DAY).single().str("body"))
        assertTrue("and both devices get it", remote.rows.values.any { it.str("body").orEmpty().startsWith("A long") && it.long("deleted_at") == null })
        now += 10; sync()
        assertEquals("joined once", 1, Regex("One line").findAll(snap.on("journal", DAY).single().str("body")!!).count())
    }

    @Test fun `text that is already in the other entry is not doubled`() = runBlocking {
        store.edit { upsertForDate("journal", DAY, "body" to "Hello") }
        remote.put("journal", wire(now + 5, "body" to "Hello again").with("created_at" to now + 1))
        sync()
        assertEquals("Hello again", snap.on("journal", DAY).single().str("body"))
    }

    @Test fun `after an app update everything is read once more`() = runBlocking {
        remote.put("naps", wire(5, "minutes" to 10)); sync()
        remote.sinces.clear(); sync()
        assertTrue("normally only what is new", remote.sinces.any { it > 0 })
        remote.sinces.clear(); sync(version = 2)
        assertTrue(remote.sinces.all { it == 0L })
        remote.sinces.clear(); sync(version = 2)
        assertTrue(remote.sinces.any { it > 0 })
    }

    @Test fun `a pass with nothing new changes nothing here`() = runBlocking {
        remote.put("naps", wire(5, "minutes" to 10)); sync()
        val before = snap.all("naps")
        sync()
        assertSame(before, snap.all("naps"))
    }

    @Test fun `what is asked for first is read first`() = runBlocking {
        val order = ArrayList<String>()
        val r = object : Remote by remote { override suspend fun pull(table: Table, since: Long) = remote.pull(table, since).also { order += table.name } }
        SyncEngine(store, r, 1) { now }.syncOnce(first = listOf("medLogs", "habitLogs"))
        assertEquals(listOf("medLogs", "habitLogs"), order.take(2))
        assertEquals("each table once", TABLES.size, order.toSet().size)
        assertEquals(TABLES.size, order.size)
    }

    @Test fun `entries of another account are noticed before they are removed`() = runBlocking {
        store.edit { create("naps", "date" to DAY, "minutes" to 10) }
        assertFalse("not signed in yet, so they are still nobody's", snap.hasOthers(me))
        sync()
        assertFalse(snap.hasOthers(me))
        assertTrue(snap.hasOthers("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"))
        assertEquals("all of it is on the server", 0, snap.waiting())
        store.edit { create("naps", "date" to DAY, "minutes" to 20) }
        assertEquals(1, snap.waiting())
    }

    @Test fun `after a damaged file the next save stores everything again`() = runBlocking {
        val a = store.edit { setMeta("x", json(1)); create("naps", "date" to DAY, "minutes" to 10) }
        val replaced = object : Persistence by disk {
            override var lost = false
            override fun write(changes: List<Change>, meta: Map<String, JsonElement>) { disk.write(changes, meta); lost = false }
        }
        val s = Store(replaced) { now }
        s.open()
        disk.rows.clear(); disk.meta.clear(); replaced.lost = true
        val b = s.edit { create("naps", "date" to DAY, "minutes" to 20) }
        assertEquals(setOf(a.id, b.id), disk.rows.keys.map { it.second }.toSet())
        assertEquals(json(1), disk.meta["x"])
    }

    // The widget of the old version kept taps until the app was next opened.

    private fun tap(n: Int, type: String, vararg f: Pair<String, Any?>) = rowOf("id" to "t$n", "ts" to now + n, "type" to type, "date" to DAY, *f)
    private fun queue(vararg t: JsonObject) = json(t.toList()).toString()
    private fun done(h: Row) = snap.on("habitLogs", DAY).any { it.str("habitId") == h.id && it.bool("done") == true }

    @Test fun `taps waiting on the old widget are saved, once`() = runBlocking {
        val h = habit(); val gone = habit(); val old = habit("archived" to true)
        store.edit { remove("habits", gone.id) }
        val q = queue(
            tap(3, "addWater", "delta" to 2), tap(1, "toggleHabit", "habitId" to h.id, "done" to true), tap(2, "addWater", "delta" to 1), tap(4, "addWater", "delta" to 5),
            tap(5, "toggleHabit", "habitId" to gone.id, "done" to true), tap(6, "toggleHabit", "habitId" to old.id, "done" to true),
            tap(7, "addWater", "delta" to 900), rowOf("id" to "t8"), rowOf("id" to "t9", "ts" to 1, "type" to "addWater", "date" to "junk", "delta" to 1),
        )
        repeat(2) { store.edit { takeOverTaps(q, setOf("t4"), water = true) } }
        assertTrue(done(h))
        assertEquals(1, snap.live("habitLogs").size)
        assertEquals("the one the old version had already saved is left out", 3, snap.on("waterLogs", DAY).single().int("glasses"))
    }

    @Test fun `a later change of the same habit wins over an old tap`() = runBlocking {
        val h = habit()
        val q = queue(tap(1, "toggleHabit", "habitId" to h.id, "done" to true), tap(2, "addWater", "delta" to 1))
        now += 60_000
        store.edit { create("habitLogs", "habitId" to h.id, "date" to DAY, "done" to false) }
        store.edit { takeOverTaps(q, emptySet(), water = false) }
        assertFalse(done(h))
        assertTrue("water is left out where it may have been added again by hand", snap.live("waterLogs").isEmpty())
    }

    @Test fun `no queue or a damaged one is fine`() = runBlocking {
        store.edit { takeOverTaps(null, emptySet(), true); takeOverTaps("junk", emptySet(), true); takeOverTaps("{}", emptySet(), true) }
        assertTrue(snap.live("waterLogs").isEmpty())
    }
}
