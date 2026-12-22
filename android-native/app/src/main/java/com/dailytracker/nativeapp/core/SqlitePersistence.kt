package com.dailytracker.nativeapp.core

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

class SqlitePersistence(context: Context) : SQLiteOpenHelper(context, "daily.db", null, 1), Persistence {
    override fun onConfigure(db: SQLiteDatabase) { db.enableWriteAheadLogging() }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("create table records (tbl text not null, id text not null, json text not null, primary key (tbl, id)) without rowid")
        db.execSQL("create table meta (key text primary key, json text not null) without rowid")
    }

    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) = Unit

    override fun load(): Map<String, List<Row>> {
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
    }
}
