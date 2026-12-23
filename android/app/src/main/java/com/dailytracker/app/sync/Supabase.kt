package com.dailytracker.app.sync

import com.dailytracker.app.core.Table
import com.dailytracker.app.core.id
import com.dailytracker.app.core.long
import com.dailytracker.app.core.rowOf
import com.dailytracker.app.core.str
import com.dailytracker.app.core.with
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

class ServerError(val status: Int, val code: String, message: String) : IOException(message)

/** Where the signed-in session is kept (app-private storage). Null text means signed out. */
interface SessionStore {
    fun read(): String?
    fun write(session: String?)
}

/** Talks to the same self-hosted Supabase as the web app, with only the public key and the user's own session. */
class Supabase(
    private val url: String,
    private val key: String,
    private val sessions: SessionStore,
    private val secret: SessionStore? = null,
    private val refused: SessionStore? = null,
    private val clock: () -> Long = System::currentTimeMillis,
) : Remote {
    private val refreshing = Mutex()

    /** True when the server ended the session itself, until the person signs in or out. */
    val ended: Boolean get() = refused?.read() != null

    val configured: Boolean
        get() = key.isNotBlank() && (url.startsWith("https://") || url.startsWith("http://127.0.0.1"))

    private fun session(): JsonObject? =
        sessions.read()?.let { runCatching { Json.parseToJsonElement(it) as JsonObject }.getOrNull() }

    fun email(): String? = (session()?.get("user") as? JsonObject)?.str("email")

    override suspend fun userId(): String? = withContext(Dispatchers.IO) {
        if (configured) (session()?.get("user") as? JsonObject)?.str("id") else null
    }

    /** Emails a one-time code. */
    suspend fun sendCode(email: String) {
        call("POST", "/auth/v1/otp", rowOf("email" to email, "create_user" to true).toString(), token = key)
    }

    suspend fun verifyCode(email: String, code: String) {
        keep(call("POST", "/auth/v1/verify", rowOf("type" to "email", "email" to email, "token" to code).toString(), token = key))
    }

    /**
     * Where to send the browser for Google. It comes back through a dailytracker:// link that any app
     * could claim, so the link only carries a one-time code, useless without the secret kept here.
     */
    fun googleUrl(): String {
        val b64 = Base64.getUrlEncoder().withoutPadding()
        val verifier = b64.encodeToString(ByteArray(48).also(SecureRandom()::nextBytes))
        checkNotNull(secret).write(verifier)
        val challenge = b64.encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))
        return url.trimEnd('/') + "/auth/v1/authorize?provider=google&redirect_to=" + enc(CALLBACK) + "&code_challenge=$challenge&code_challenge_method=s256"
    }

    suspend fun finishGoogle(callback: String) {
        val q = callback.substringAfter('?', "").substringBefore('#').split('&').associate { it.substringBefore('=') to URLDecoder.decode(it.substringAfter('=', ""), "UTF-8") }
        (q["error_description"] ?: q["error"])?.let { throw IOException(it) }
        val verifier = secret?.read() ?: throw IOException("This sign-in was not started here. Try again.")
        val code = q["code"] ?: throw IOException("Google did not send a sign-in code back.")
        secret.write(null) // it works once
        keep(call("POST", "/auth/v1/token?grant_type=pkce", rowOf("auth_code" to code, "code_verifier" to verifier).toString(), token = key))
    }

    /** Forgets the session here even when the server cannot be told. */
    suspend fun signOut() {
        val token = session()?.str("access_token")
        withContext(Dispatchers.IO) { sessions.write(null); refused?.write(null) }
        if (token != null) try { call("POST", "/auth/v1/logout?scope=local", "", token) } catch (_: IOException) { }
    }

    private suspend fun keep(body: String) = withContext(Dispatchers.IO) {
        val s = Json.parseToJsonElement(body) as JsonObject
        if (s.str("access_token") == null || s.str("refresh_token") == null) throw IOException("The server sent no session back.")
        sessions.write(s.with("expires_at_ms" to clock() + (s.long("expires_in") ?: 3600) * 1000).toString())
        refused?.write(null)
    }

    /** A token good for at least another minute. */
    private suspend fun token(): String = refreshing.withLock {
        val s = session() ?: throw IOException("Not signed in")
        if ((s.long("expires_at_ms") ?: 0) < clock() + 60_000) {
            try {
                keep(call("POST", "/auth/v1/token?grant_type=refresh_token", rowOf("refresh_token" to s.str("refresh_token")).toString(), key))
            } catch (e: ServerError) {
                // The session itself was refused (not a bad connection): the person has to sign in again.
                if (e.status in 400..403) { refused?.write("yes"); sessions.write(null) }
                throw e
            }
        }
        checkNotNull(session()?.str("access_token"))
    }

    override suspend fun pull(table: Table, since: Long): Page {
        val rows = ArrayList<JsonObject>()
        var cursor = since
        var after: Pair<Long, String>? = null
        while (true) {
            // Paging by (synced_at, id): offsets shift when rows change mid-pull and would skip some.
            val filter = after?.let { (at, id) -> "or=" + enc("(synced_at.gt.$at,and(synced_at.eq.$at,id.gt.$id))") }
                ?: "synced_at=gte.$since"
            val body = try {
                call("GET", "/rest/v1/${table.pg}?select=*&$filter&order=synced_at.asc,id.asc&limit=$PAGE", null, token())
            } catch (e: ServerError) {
                throw if (e.code in NO_TABLE) TableMissing(table.name) else e
            }
            val page = (Json.parseToJsonElement(body) as JsonArray).filterIsInstance<JsonObject>()
            // The server may cap pages below PAGE, so only an empty page proves we are done.
            val last = page.lastOrNull() ?: break
            rows += page
            page.forEach { r -> r.long("synced_at")?.let { cursor = maxOf(cursor, it) } }
            val next = (last.long("synced_at") ?: break) to last.id
            if (!UUID.matches(next.second) || next == after) break
            after = next
        }
        return Page(rows, cursor)
    }

    override suspend fun push(table: Table, rows: List<JsonObject>) {
        try {
            call("POST", "/rest/v1/${table.pg}?on_conflict=id", JsonArray(rows).toString(), token(), "resolution=merge-duplicates,return=minimal")
        } catch (e: ServerError) {
            if (e.code in NO_TABLE) throw TableMissing(table.name)
            // A database code means "no" to the data. PGRST3xx is an expired session: try again later.
            if (e.code.isNotEmpty() && !e.code.startsWith("PGRST3")) throw RowRejected(e.code, e.message.orEmpty())
            throw e
        }
    }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

    private suspend fun call(method: String, path: String, body: String?, token: String, prefer: String? = null): String =
        withContext(Dispatchers.IO) {
            if (!configured) throw IOException("Sync is not set up in this build.")
            val c = URL(url.trimEnd('/') + path).openConnection() as HttpURLConnection
            try {
                c.requestMethod = method
                c.connectTimeout = 15_000
                c.readTimeout = 30_000
                c.instanceFollowRedirects = false // never hand the session to another address
                c.setRequestProperty("apikey", key)
                c.setRequestProperty("Authorization", "Bearer $token")
                if (prefer != null) c.setRequestProperty("Prefer", prefer)
                if (body != null) {
                    c.setRequestProperty("Content-Type", "application/json")
                    c.doOutput = true
                    c.outputStream.use { it.write(body.toByteArray()) }
                }
                val status = c.responseCode
                val text = (if (status < 400) c.inputStream else c.errorStream)?.use { it.readBytes().decodeToString() }.orEmpty()
                if (status !in 200..299) {
                    val o = runCatching { Json.parseToJsonElement(text) as JsonObject }.getOrNull()
                    val why = o?.let { it.str("message") ?: it.str("msg") ?: it.str("error_description") }
                    throw ServerError(status, o?.str("code").orEmpty(), why ?: "The server answered with an error ($status).")
                }
                text
            } finally {
                c.disconnect()
            }
        }

    companion object {
        /** Where Google sends the person back to. Must be listed in Supabase's Redirect URLs. */
        const val CALLBACK = "dailytracker://auth-callback"
        private val NO_TABLE = setOf("PGRST205", "42P01")
        private const val PAGE = 1000
        private val UUID = Regex("(?i)[0-9a-f-]{36}")
    }
}
