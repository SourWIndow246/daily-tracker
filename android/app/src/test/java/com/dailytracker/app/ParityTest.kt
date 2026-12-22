package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.ZoneId
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

/** The answers in golden.json were written by the web app (src/parity.test.ts). Both apps must agree. */
class ParityTest {
    private val golden = Json.parseToJsonElement(javaClass.getResource("/golden.json")!!.readText()).jsonObject
    private val today = golden.str("today")!!
    private fun JsonObject.list(k: String) = getValue(k).jsonArray
    private val snap = Snapshot(golden.getValue("tables").jsonObject.mapValues { (_, rows) -> rows.jsonArray.map { it.jsonObject }.associateBy { it.id } }, emptyMap())

    @Test fun `every weight file reads the same`() {
        for (sample in golden.list("weights").map { it.jsonObject }) {
            val name = sample.str("name")!!
            val opts = sample.getValue("opts").jsonObject
            val out = sample.getValue("out").jsonObject
            fun read() = parseWeightFile(sample.str("text")!!, opts.str("today") ?: today, opts.str("defaultUnit") ?: "kg", opts.str("unit"), opts.str("dateOrder"), ZoneId.of("Asia/Kolkata"))
            if (out.bool("ok") != true) {
                assertEquals(name, out.str("message"), (runCatching { read() }.exceptionOrNull() as? BadFile)?.message)
                continue
            }
            val got = read()
            assertEquals(name, out.list("rows").map { it.jsonObject }.map { listOf(it.str("date"), it.str("time"), it.num("weightKg"), it.int("line")) }, got.rows.map { listOf(it.date, it.time, it.kg, it.line) })
            assertEquals(name, listOf(out.str("format"), out.str("unit"), out.str("unitSource"), out.str("dateOrder"), out.bool("datesAmbiguous"), out.int("totalRows")), listOf(got.format, got.unit, got.unitSource, got.dateOrder, got.datesAmbiguous, got.total))
            assertEquals(name, out.list("skipped").map { it.jsonObject }.map { Triple(it.str("reason"), it.int("count"), it.list("lines").map { l -> l.jsonPrimitive.int }) }.toSet(), got.skipped.map { Triple(it.reason, it.count, it.lines) }.toSet())
            assertEquals(name, sample.int("added"), newWeights(got.rows, emptyList()).size)
        }
    }

    @Test fun `weight cells read the same`() {
        for (c in golden.list("cells").map { it.jsonArray }) assertEquals(c[0].jsonPrimitive.content, c[1].jsonPrimitive.doubleOrNull, weightCell(c[0].jsonPrimitive.content))
    }

    @Test fun `what is already logged is not imported twice`() {
        val rows = listOf(WeightRow("2024-03-05", null, 72.43, 1), WeightRow("2024-03-06", null, 72.4, 2))
        assertEquals(listOf(2), newWeights(rows, listOf(rowOf("date" to "2024-03-05", "weightKg" to 72.4, "deletedAt" to null))).map { it.line })
    }

    @Test fun `the same patterns are found, in the same words`() {
        val want = golden.getValue("affects").jsonObject
        val got = affectsOf(snap, today.plusDays(-89), today)
        assertEquals(want.int("trackedDays"), got.trackedDays)
        fun JsonObject.group(k: String) = getValue(k).jsonObject.let { listOf(it.str("label"), it.int("n"), it.str("text")) }
        assertEquals(want.list("findings").map { it.jsonObject }.map { listOf(it.str("id"), it.str("sentence"), it.group("yes"), it.group("no")) }, got.findings.map { f -> listOf(f.id, f.sentence, listOf(f.yes.label, f.yes.n, f.yes.text), listOf(f.no.label, f.no.n, f.no.text)) })
    }

    @Test fun `too few days find nothing`() = assertEquals(emptyList<Finding>(), affectsOf(snap, today.plusDays(-8), today).findings)

    @Test fun `each month is told the same way`() {
        val finding = affectsOf(snap, today.plusDays(-89), today).findings.first()
        for (want in golden.list("recaps").map { it.jsonObject }) {
            val got = recapOf(snap, want.str("month")!!, today, finding)
            assertEquals(want.list("slides").map { it.jsonObject }.map { listOf(it.str("id"), it.str("big"), it.str("caption"), it.str("detail")) }, got.slides.map { listOf(it.id, it.big, it.caption, it.detail) })
            assertEquals(want.long("underBudget"), got.underBudget)
        }
    }

    @Test fun `early in a month the last one is offered`() {
        assertEquals("2026-12", recapMonth(snap, today))
        val then = Snapshot(golden.getValue("tables").jsonObject.keys.associateWith { t -> snap.all(t).filterValues { it.str("date").orEmpty() < "2026-12-02" } }, emptyMap())
        assertEquals("2026-11", recapMonth(then, "2026-12-01"))
        assertNull(recapMonth(Snapshot(emptyMap(), emptyMap()), today))
    }

    @Test fun `weather codes and places read the same`() {
        for (w in golden.list("weather").map { it.jsonArray }) assertEquals(w.drop(1).map { it.jsonPrimitive.content }, w[0].jsonPrimitive.int.let { listOf(weatherKind(it), weatherLabel(it)) })
        val reply = Json.parseToJsonElement("""{"results":[{"name":"Pune","latitude":18.51957,"longitude":73.85535,"admin1":"Maharashtra","country":"India"},{"name":"Singapore","latitude":1.28967,"longitude":103.85007,"country":"Singapore"}]}""")
        assertEquals(golden.list("places").map { it.jsonObject }.map { Triple(it.str("name"), it.num("lat"), it.num("lon")) }, placesFrom(reply).map { Triple(it.name, it.lat, it.lon) })
        assertTrue(placesFrom(Json.parseToJsonElement("[]")).isEmpty())
    }

    @Test fun `a forecast is refreshed after half an hour and hidden after twelve`() {
        val h = 3_600_000L
        assertFalse(weatherDue(0, h / 2 - 1)); assertTrue(weatherDue(0, h / 2)); assertTrue("clock moved back", weatherDue(h, 0))
        assertTrue(weatherShown(0, 12 * h)); assertFalse(weatherShown(0, 12 * h + 1))
        val w = weatherFrom(Json.parseToJsonElement("""{"current":{"temperature_2m":24.4,"apparent_temperature":26,"weather_code":61}}"""))!!
        assertEquals(listOf(61, 24.4, 26.0), listOf(w.code, w.tempC, w.feelsC)); assertNull(weatherFrom(Json.parseToJsonElement("{}")))
    }

    @Test fun `medals come only from stepping onto a milestone`() {
        assertEquals(listOf(7, 30, null, null, null), listOf(milestone(6, 7), milestone(29, 30), milestone(0, 30), milestone(8, 7), milestone(7, 8)))
    }

    @Test fun `the sky looks the same at every hour and in every weather`() {
        for (want in golden.list("sky").map { it.jsonObject }) {
            val minute = want.int("minute")!!
            val kind = want.str("kind")!!
            val name = "$minute $kind"
            val got = skyAt(minute.toFloat()).under(kind)
            val look = want.getValue("look").jsonObject
            fun same(key: String, color: Int) = assertEquals("$name $key", look.str(key), "#%06x".format(color))
            same("skyTop", got.top); same("skyBottom", got.bottom); same("body", got.body); same("halo", got.halo)
            got.ridges.forEachIndexed { i, c -> same("ridge${i + 1}", c) }
            same("tree", got.tree); same("cloud", got.cloud); same("scrim", got.scrim); same("text", got.text); same("textMuted", got.muted)
            assertEquals(name, look.num("cloudOpacity")!!, got.clouds.toDouble(), 1e-4)
            assertEquals(name, look.num("starOpacity")!!, got.stars.toDouble(), 1e-4)
            assertEquals(name, look.str("phase"), got.phase.name)
            assertEquals(name, want.num("dim")!!, seenThrough(kind).toDouble(), 1e-4)
            val at = want.getValue("at").jsonObject
            val body = bodyAt(minute.toFloat())
            assertEquals(name, at.str("body") == "sun", body.sun)
            assertEquals(name, at.num("x")!!, body.x.toDouble(), 1e-4)
            assertEquals(name, at.num("y")!!, body.y.toDouble(), 1e-4)
            assertEquals(name, want.num("fireflies")!!, fireflies(minute.toFloat()).toDouble(), 1e-4)
            assertEquals(name, want.int("boundary"), partOfDay(minute.toFloat()))
        }
    }

    @Test fun `dragging the sky moves time the same way`() {
        val s = golden.getValue("scrub").jsonObject
        fun rows(k: String) = s.list(k).map { it.jsonArray }
        fun JsonArray.at(i: Int) = this[i].jsonPrimitive.float
        for (r in rows("labels")) assertEquals(r[1].jsonPrimitive.content, clockText(r.at(0)))
        for (r in rows("drags")) assertEquals(r.at(3), draggedTo(r.at(0), r.at(1), r.at(2)), 0.01f)
        assertEquals(s.list("steps").map { it.jsonPrimitive.float }, listOf(wrapMinute(10f - KEY_STEP), wrapMinute(1430f + KEY_STEP)))
        for (r in rows("back")) assertEquals(r.at(2), shortWay(r.at(0), r.at(1)), 0.01f)
    }
}
