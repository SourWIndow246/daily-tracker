package com.dailytracker.app.phone

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.File
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

/** What the old version kept: its tables by name, and its small settings store. */
class OldData(val stores: Map<String, List<JsonObject>>, val localStorage: Map<String, String>)

/** Whether an earlier version, which was a web page in an app, has ever run on this phone. */
fun Context.hasOldVersion(): Boolean = File(dataDir, "app_webview").exists()

// Read only: nothing in the old storage is changed or removed, so it stays as a safety copy.
private const val PAGE = "<!doctype html><title>Moving</title>"
private const val SCRIPT = """
(async () => {
  try {
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); Mover.setting(k, localStorage.getItem(k)) }
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('daily-tracker')
      r.onupgradeneeded = () => { r.transaction.abort() }
      r.onsuccess = () => ok(r.result)
      r.onerror = (e) => { e.preventDefault(); r.error && r.error.name === 'AbortError' ? ok(null) : no(r.error) }
    })
    let total = 0
    if (db) {
      for (const name of db.objectStoreNames) {
        const rows = await new Promise((ok, no) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
        total += rows.length
        for (let i = 0; i < rows.length; i += 400) Mover.rows(name, JSON.stringify(rows.slice(i, i + 400)))
      }
      db.close()
    }
    Mover.done(total)
  } catch (e) { Mover.failed(String(e)) }
})()
"""

/** Collects what the page hands over. Its functions are called on the web view's own thread. */
private class Mover(private val result: CompletableDeferred<OldData>) {
    private val stores = LinkedHashMap<String, ArrayList<JsonObject>>()
    private val settings = LinkedHashMap<String, String>()

    @JavascriptInterface fun setting(key: String, value: String?) { if (value != null) settings[key] = value }

    @JavascriptInterface fun rows(store: String, json: String) {
        stores.getOrPut(store) { ArrayList() } += (Json.parseToJsonElement(json) as JsonArray).filterIsInstance<JsonObject>()
    }

    @JavascriptInterface fun done(total: Int) {
        val got = stores.values.sumOf { it.size }
        if (got == total) result.complete(OldData(stores, settings)) else failed("Only $got of $total entries could be read.")
    }

    @JavascriptInterface fun failed(why: String) { result.completeExceptionally(IllegalStateException(why)) }
}

/**
 * Reads the old version's storage by opening a blank page at the address it used. The page never
 * touches the network: every request is answered here.
 */
@SuppressLint("SetJavaScriptEnabled")
suspend fun Context.readOldVersion(): OldData = withContext(Dispatchers.Main) {
    val result = CompletableDeferred<OldData>()
    val web = WebView(this@readOldVersion)
    try {
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.addJavascriptInterface(Mover(result), "Mover")
        web.webViewClient = object : WebViewClient() {
            private var asked = false
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                WebResourceResponse("text/html", "utf-8", (if (request.isForMainFrame) PAGE else "").byteInputStream())
            override fun onPageFinished(view: WebView, url: String) { if (!asked) { asked = true; view.evaluateJavascript(SCRIPT, null) } }
        }
        web.loadUrl("https://localhost/")
        withTimeout(60_000) { result.await() }
    } finally {
        web.destroy()
    }
}

/** Steps counted by the old version today, and whether it was counting. */
fun Context.takeOverSteps() {
    val old = getSharedPreferences("phone_pedometer", Context.MODE_PRIVATE)
    val edit = getSharedPreferences("steps", Context.MODE_PRIVATE).edit()
    for ((key, value) in old.all) if (key.startsWith("day:") && value is Int) edit.putInt(key.removePrefix("day:"), value)
    edit.putBoolean("on", old.getBoolean("enabled", false)).commit()
}
