package com.dailytracker.app.core

import android.content.ContentValues
import android.content.Context
import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteDatabaseCorruptException
import android.database.sqlite.SQLiteOpenHelper
import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Android would delete a damaged file. This puts it aside, and an empty one takes its place. */
private class Damage : DatabaseErrorHandler {
    @Volatile var found = false

    override fun onCorruption(db: SQLiteDatabase) {
        found = true
        val path = db.path
        runCatching { db.close() }
        val aside = "$path-damaged-${System.currentTimeMillis()}"
        for (end in listOf("", "-wal", "-shm")) File(path + end).renameTo(File(aside + end))
    }
}

class SqlitePersistence private constructor(context: Context, private val damage: Damage) : SQLiteOpenHelper(context, "daily.db", null, 1, damage), Persistence {
    constructor(context: Context) : this(context, Damage())

    override val lost: Boolean get() = damage.found

    override fun onConfigure(db: SQLiteDatabase) { db.enableWriteAheadLogging() }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("create table records (tbl text not null, id text not null, json text not null, primary key (tbl, id)) without rowid")
        db.execSQL("create table meta (key text primary key, json text not null) without rowid")
    }

    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) = Unit

    // A damaged file is only noticed while reading; the second try reads the new one.
    override fun load() = try { read() } catch (e: SQLiteDatabaseCorruptException) { read() }

    private fun read(): Map<String, List<Row>> {
        val out = HashMap<String, MutableList<Row>>()
        readableDatabase.rawQuery("select tbl, json from records", null).use { c ->
            while (c.moveToNext()) {
                out.getOrPut(c.getString(0)) { ArrayList() } += Json.parseToJsonElement(c.getString(1)) as JsonObject
            }
        }
        return out
    }

    override fun loadMeta(): Map<String, JsonElement> = buildMap {
        readableDatabase.rawQuery("select key, json from meta", null).use { c ->
            while (c.moveToNext()) put(c.getString(0), Json.parseToJsonElement(c.getString(1)))
        }
    }

    private fun SQLiteDatabase.replace(table: String, vararg values: Pair<String, String>) {
        val cv = ContentValues().apply { values.forEach { (k, v) -> put(k, v) } }
        insertWithOnConflict(table, null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    override fun write(changes: List<Change>, meta: Map<String, JsonElement>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            for (c in changes) {
                if (c.row == null) db.delete("records", "tbl = ? and id = ?", arrayOf(c.table, c.id))
                else db.replace("records", "tbl" to c.table, "id" to c.id, "json" to c.row.toString())
            }
            for ((k, v) in meta) db.replace("meta", "key" to k, "json" to v.toString())
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        damage.found = false
    }
}
