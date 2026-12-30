package com.dailytracker.app

import com.dailytracker.app.logic.*
import kotlinx.serialization.json.Json
import org.junit.Assert.*
import org.junit.Test

class UpdateTest {
    private val sum = "4777ffed0ff4db8f3775f49e2ec3e643d4a9891730602a009bb08e5375590516"
    private fun answer(tag: String = "v1.3.0", name: String = "daily-tracker-1.3.0.apk", url: String = "${RELEASES}v1.3.0/daily-tracker-1.3.0.apk", digest: String = "sha256:$sum", early: Boolean = false) =
        releaseFrom(Json.parseToJsonElement("""{"tag_name":"$tag","draft":false,"prerelease":$early,"assets":[{"name":"notes.txt","size":3,"digest":"sha256:$sum","browser_download_url":"${RELEASES}v1.3.0/notes.txt"},{"name":"$name","size":2661577,"digest":"$digest","browser_download_url":"$url"}]}"""))

    @Test fun `versions are compared by number, not by letter`() {
        assertTrue(newer("1.2.10", "1.2.9")); assertTrue(newer("1.3", "1.2.9")); assertTrue(newer("2.0.0", "1.9.9"))
        assertFalse(newer("1.2.1", "1.2.1")); assertFalse(newer("1.2", "1.2.0")); assertFalse(newer("1.1.9", "1.2.0")); assertFalse(newer("soon", "1.2.0"))
    }

    @Test fun `the APK is found among a release's files`() {
        assertEquals(Release("1.3.0", "${RELEASES}v1.3.0/daily-tracker-1.3.0.apk", 2661577, sum), answer())
    }

    @Test fun `nothing is offered that cannot be checked or comes from elsewhere`() {
        assertNull(answer(digest = "")); assertNull(answer(digest = "sha256:abc"))
        assertNull(answer(url = "https://example.com/daily-tracker-1.3.0.apk")); assertNull(answer(url = "http://github.com/SourWIndow246/daily-tracker/releases/download/v1.3.0/daily-tracker-1.3.0.apk"))
        assertNull(answer(name = "daily-tracker-1.3.0.aab")); assertNull(answer(tag = "nightly")); assertNull(answer(early = true))
        assertNull(releaseFrom(Json.parseToJsonElement("""{"message":"Not Found"}"""))); assertNull(releaseFrom(Json.parseToJsonElement("[]")))
    }

    @Test fun `it looks once a day, and Later keeps quiet for three`() {
        val day = 24 * 60 * 60_000L
        assertFalse(updateDue(day, 2 * day - 1)); assertTrue(updateDue(day, 2 * day)); assertTrue("clock moved back", updateDue(5 * day, day))
        assertTrue(putOff("1.3.0", "1.3.0", 0, 3 * day - 1)); assertFalse(putOff("1.3.0", "1.3.0", 0, 3 * day)); assertFalse("a newer one is told at once", putOff("1.4.0", "1.3.0", 0, 1))
        assertFalse("clock moved back", putOff("1.3.0", "1.3.0", 5 * day, day))
    }
}
