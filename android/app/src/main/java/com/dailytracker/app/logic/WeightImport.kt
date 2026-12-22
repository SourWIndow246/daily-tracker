package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/*
 * Reads a weight export from another app: Samsung Health, Google Fit, Health Connect, Renpho, Zepp,
 * Withings, Fitbit, or any file with a date and a weight column. Mirrors
 * src/features/weight/weight.import.ts, and ParityTest runs both over the same files. It works out
 * the columns, unit and date order by itself and says which rows it could not use, and why.
 */

class WeightRow(val date: DateKey, val time: String?, val kg: Double, val line: Int)
class Skipped(val reason: String, val count: Int, val lines: List<Int>)

/** The file cannot be used; the message is for the person. */
class BadFile(message: String) : Exception(message)

/** `unitSource` is "assumed" when the file did not say. `dateOrder` is "dmy" or "mdy" when it mattered. */
class WeightFile(
    val format: String, val unit: String, val unitSource: String, val dateOrder: String?, val datesAmbiguous: Boolean,
    val rows: List<WeightRow>, val skipped: List<Skipped>, val total: Int,
)

// Cells

private class Sheet(val records: List<List<String>>, val lines: List<Int>)

/** The separator that splits the most lines into equally many parts: decimal commas would win a plain count. */
private fun separatorOf(text: String): Char {
    val lines = text.split(Regex("\r\n|\n|\r")).filter { it.isNotBlank() }.take(12)
    fun parts(line: String, sep: Char): Int { var quoted = false; return line.count { c -> if (c == '"') quoted = !quoted; c == sep && !quoted } }
    var best = ','
    var score = 0
    for (sep in listOf(',', ';', '\t', '|')) {
        val same = lines.map { parts(it, sep) }.filter { it > 0 }.groupingBy { it }.eachCount().values.maxOrNull() ?: 0
        if (same > score) { best = sep; score = same }
    }
    return best
}

/** Quoted fields may hold separators, line breaks and doubled quotes. Blank lines are not records. */
private fun readCsv(text: String, sep: Char): Sheet {
    val records = ArrayList<List<String>>()
    val lines = ArrayList<Int>()
    var row = ArrayList<String>()
    val field = StringBuilder()
    var quoted = false
    var line = 1
    var start = 1
    var any = false
    fun endField() { row += field.toString(); field.clear() }
    fun endRecord() { endField(); if (row.size > 1 || row[0].isNotBlank()) { records += row; lines += start }; row = ArrayList(); any = false }
    var i = 0
    while (i < text.length) {
        val c = text[i]
        if (!any) { start = line; any = true }
        if (quoted) {
            if (c != '"') { if (c == '\n') line++; field.append(c) } else if (text.getOrNull(i + 1) == '"') { field.append('"'); i++ } else quoted = false
        } else if (c == '"' && field.isEmpty()) quoted = true
        else if (c == sep) endField()
        else if (c == '\n' || c == '\r') { if (c == '\r' && text.getOrNull(i + 1) == '\n') i++; endRecord(); line++ }
        else field.append(c)
        i++
    }
    if (any || field.isNotEmpty() || row.isNotEmpty()) endRecord()
    return Sheet(records, lines)
}

private fun objects(e: JsonElement): List<JsonObject>? = (e as? JsonArray)?.takeIf { a -> a.isNotEmpty() && a.all { it is JsonObject } }?.map { it as JsonObject }
private fun entriesIn(e: JsonElement): List<JsonObject>? = objects(e) ?: (e as? JsonObject)?.let { o -> o.values.firstNotNullOfOrNull(::objects) ?: o.values.filterIsInstance<JsonObject>().firstNotNullOfOrNull(::entriesIn) }

private fun flat(o: JsonObject, prefix: String = "", out: MutableMap<String, String> = LinkedHashMap()): Map<String, String> {
    for ((k, v) in o) { val key = if (prefix.isEmpty()) k else "$prefix.$k"; if (v is JsonObject) flat(v, key, out) else out[key] = if (v is JsonPrimitive && v !is JsonNull) v.content else "" }
    return out
}

private fun readJson(text: String): Sheet {
    val json = runCatching { Json.parseToJsonElement(text) }.getOrNull() ?: throw BadFile("That file isn't valid JSON.")
    val rows = (entriesIn(json) ?: throw BadFile("No weight entries found in that JSON file.")).map { flat(it) }
    val headers = rows.take(200).flatMap { it.keys }.distinct()
    val records = listOf(headers) + rows.map { r -> headers.map { r[it].orEmpty() } }
    return Sheet(records, records.indices.toList())
}

// Columns

/** "com.samsung.health.weight.start_time" -> "start time"; "Weight(kg)" -> "weight kg". */
private fun headerKey(name: String): String {
    val n = name.trim().removePrefix("\"").removeSuffix("\"").lowercase()
    return (Regex("com\\.[a-z0-9_.]+\\.([a-z0-9_]+)").matchEntire(n)?.groupValues?.get(1) ?: n).replace(Regex("[^a-z0-9]+"), " ").trim()
}

private val NOT_WEIGHT = Regex("goal|target|ideal|\\bmax\\b|\\bmin\\b|lean|fat|muscle|bone|water|hydration|visceral|height|bmi|bmr|metabolic|protein|mass index")
private fun weightScore(key: String): Int = when {
    key.isEmpty() || NOT_WEIGHT.containsMatchIn(key) -> 0
    key.matches(Regex("(body )?weight( (kg|kgs|lb|lbs|pounds|in kilograms|in pounds))?")) -> 5
    Regex("^(average|avg|mean|latest|last) weight").containsMatchIn(key) -> 4
    Regex("\\bweight\\b").containsMatchIn(key) -> 3
    key.matches(Regex("value|kg|kgs|lb|lbs|mass")) -> 2
    else -> 0
}

private val DATE_NAMES = listOf(
    "date time", "datetime", "time of measurement", "measured at", "measurement date", "measurement time", "timestamp", "date", "day",
    "start time", "recorded at", "record time", "time", "created at", "created", "end time",
)
private fun dateRank(key: String): Int? = DATE_NAMES.indexOf(key).takeIf { it >= 0 } ?: DATE_NAMES.size.takeIf { Regex("^date\\b|\\bdate$|\\btimestamp\\b").containsMatchIn(key) }

private fun unitIn(text: String): String? = when {
    Regex("(?i)\\b(lbs?|pounds?|inpounds)\\b|inpounds").containsMatchIn(text) -> "lb"
    Regex("(?i)\\b(kgs?|kilograms?|inkilograms)\\b|inkilograms").containsMatchIn(text) -> "kg"
    else -> null
}

private class Columns(val date: Int, val time: Int, val weight: Int, val unit: Int, val offset: Int)

private fun columnsOf(headers: List<String>): Columns? {
    val keys = headers.map(::headerKey)
    val weight = keys.indices.filter { weightScore(keys[it]) > 0 }.maxByOrNull { weightScore(keys[it]) } ?: return null
    val date = keys.indices.filter { it != weight && dateRank(keys[it]) != null }.minByOrNull { dateRank(keys[it])!! } ?: return null
    val time = if (keys[date] == "date" || keys[date] == "day") keys.indices.firstOrNull { it != date && it != weight && (keys[it] == "time" || keys[it] == "time of day") } ?: -1 else -1
    return Columns(date, time, weight, keys.indexOfFirst { it.matches(Regex("(weight )?units?( of measure)?")) }, keys.indexOf("time offset"))
}

/** "72.5", "72,5", "72.5 kg", "1,234.5" or "1.234,5" as a number. */
fun weightCell(cell: String): Double? {
    var t = cell.replace(Regex("[\\u00a0\\u202f\\u2009 ]+"), " ").trim().removePrefix("\"").removeSuffix("\"").replace(Regex("(?i)\\s*(kgs?|lbs?|pounds?|kilograms?)\\.?$"), "").trim()
    if (!t.matches(Regex("[\\d.,]+"))) return null
    val dot = t.lastIndexOf('.')
    val comma = t.lastIndexOf(',')
    if (dot >= 0 && comma >= 0) t = if (comma > dot) t.replace(".", "").replaceFirst(",", ".") else t.replace(",", "")
    else if (comma >= 0) t = if (t.indexOf(',') == comma) t.replace(',', '.') else t.replace(",", "")
    else if (t.count { it == '.' } > 1) return null
    return t.toDoubleOrNull()
}

// Dates

/** A date as written. Either a moment, or day parts; `slash` parts still need their order. */
private class Cell(val a: Int, val b: Int, val year: Int, val clock: LocalTime?, val slash: Boolean = false, val moment: Instant? = null)

private const val CLOCK = "(\\d{1,2}):(\\d{2})(?::(\\d{2})(?:[.,]\\d+)?)?\\s*([AaPp][Mm])?"
private const val ZONE = "\\s*(Z|UTC|GMT)?([+-]\\d{2}(?::?\\d{2})?)?"
private val ISO = Regex("(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})(?:[T\\s]+$CLOCK$ZONE)?")
private val SLASH = Regex("(\\d{1,2})[/.\\-](\\d{1,2})[/.\\-](\\d{4}|\\d{2})(?:[,T\\s]+$CLOCK$ZONE)?")
private val DAY_MONTH = Regex("(\\d{1,2})[\\s\\-]([A-Za-z]{3,9})\\.?,?[\\s\\-]+(\\d{4})(?:[,T\\s]+$CLOCK$ZONE)?")
private val MONTH_DAY = Regex("([A-Za-z]{3,9})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})(?:[,T\\s]+$CLOCK$ZONE)?")
private val MONTHS = listOf("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")

private fun clockOf(h: String, m: String, half: String): LocalTime? {
    var hour = h.toIntOrNull() ?: return null
    if (half.isNotEmpty()) { if (hour !in 1..12) return null; hour = hour % 12 + if (half.lowercase() == "pm") 12 else 0 }
    return runCatching { LocalTime.of(hour, m.toInt()) }.getOrNull()
}

private fun offsetMinutes(text: String): Int? = Regex("([+-])(\\d{2}):?(\\d{2})?").matchEntire(text)?.destructured?.let { (sign, h, m) -> (if (sign == "-") -1 else 1) * (h.toInt() * 60 + (m.toIntOrNull() ?: 0)) }
private fun moment(y: Int, m: Int, d: Int, t: LocalTime): Instant? = runCatching { LocalDateTime.of(LocalDate.of(y, m, d), t).toInstant(ZoneOffset.UTC) }.getOrNull()

private fun dateCell(raw: String): Cell? {
    val s = raw.replace(Regex("[\\u00a0\\u202f]"), " ").trim().trim { it == '"' || it == '\'' }.trim()
    if (s.matches(Regex("\\d{9,13}"))) return Cell(0, 0, 0, null, moment = Instant.ofEpochMilli(if (s.length >= 12) s.toLong() else s.toLong() * 1000))
    fun month(word: String) = MONTHS.indexOf(word.take(3).lowercase()).takeIf { it >= 0 }?.plus(1)
    ISO.matchEntire(s)?.groupValues?.let { g ->
        val clock = clockOf(g[4], g[5], g[7])
        val offset = offsetMinutes(g[9]) ?: if (g[8].isNotEmpty()) 0 else null
        if (clock != null && offset != null) return moment(g[1].toInt(), g[2].toInt(), g[3].toInt(), clock)?.let { Cell(0, 0, 0, null, moment = it.minusSeconds(offset * 60L)) }
        return Cell(g[3].toInt(), g[2].toInt(), g[1].toInt(), clock)
    }
    SLASH.matchEntire(s)?.groupValues?.let { g ->
        val y = g[3].toInt()
        return Cell(g[1].toInt(), g[2].toInt(), if (g[3].length == 2) y + (if (y <= 69) 2000 else 1900) else y, clockOf(g[4], g[5], g[7]), slash = true)
    }
    DAY_MONTH.matchEntire(s)?.groupValues?.let { g -> return month(g[2])?.let { Cell(g[1].toInt(), it, g[3].toInt(), clockOf(g[4], g[5], g[7])) } }
    MONTH_DAY.matchEntire(s)?.groupValues?.let { g -> return month(g[1])?.let { Cell(g[2].toInt(), it, g[3].toInt(), clockOf(g[4], g[5], g[7])) } }
    return null
}

private fun Cell.on(order: String, zone: ZoneId): Pair<DateKey, String?>? {
    if (moment != null) return moment.atZone(zone).let { it.toLocalDate().key() to it.toLocalTime().toString().take(5) }
    val (d, m) = if (slash && order == "mdy") b to a else a to b
    if (year !in 1990..2100) return null
    return runCatching { LocalDate.of(year, m, d).key() to clock?.toString()?.take(5) }.getOrNull()
}

private fun appOf(headers: List<String>, json: Boolean, title: String?): String {
    val keys = headers.map(::headerKey)
    return when {
        headers.any { it.lowercase().startsWith("com.samsung.health") } -> "Samsung Health"
        "time of measurement" in keys -> "Renpho"
        keys.any { it.startsWith("fat mass") } && "date" in keys -> "Withings"
        keys.any { it.startsWith("average weight") } -> "Google Fit"
        keys.any { it in setOf("fatrate", "fat rate", "body water rate", "visceral fat") } -> "Mi Fit / Zepp"
        json && ("logid" in keys || keys.containsAll(listOf("date", "time", "bmi"))) -> "Fitbit"
        title?.trim()?.lowercase() == "body" -> "Fitbit"
        keys.any { it.matches(Regex("weight (in )?(kilograms|pounds)")) } || "weight kg" in keys -> if (json) "Health Connect" else "Health Connect / Google Fit"
        else -> if (json) "JSON" else "CSV"
    }
}

private class Pending(val line: Int, val cell: Cell?, val noDate: Boolean, val value: Double?, val noValue: Boolean, val unit: String?)

/** `unit` and `dateOrder` are the person's own choice, when the file left it open. */
fun parseWeightFile(input: String, today: DateKey, defaultUnit: String = "kg", unit: String? = null, dateOrder: String? = null, zone: ZoneId = ZoneId.systemDefault()): WeightFile {
    val text = input.removePrefix("\uFEFF")
    if (text.isBlank()) throw BadFile("That file is empty.")
    val json = text.trimStart()[0] in "[{"
    val sheet = if (json) readJson(text) else readCsv(text, separatorOf(text))

    // Some apps put a line of their own above the headers.
    val at = (0 until minOf(sheet.records.size, 10)).firstOrNull { columnsOf(sheet.records[it]) != null } ?: -1
    val bare = at < 0 && sheet.records.firstOrNull()?.let { it.size >= 2 && dateCell(it[0]) != null && weightCell(it[1]) != null } == true
    if (at < 0 && !bare) throw BadFile("Couldn't find a date column and a weight column. The file needs headers such as Date and Weight (kg).")
    val headers = if (bare) emptyList() else sheet.records[at]
    val cols = if (bare) Columns(0, -1, 1, -1, -1) else columnsOf(headers)!!
    val title = if (at > 0) sheet.records[0].firstOrNull() else null
    val format = appOf(headers, json, title)

    // Samsung writes the time in UTC with the offset in a column of its own.
    val shifts = cols.offset >= 0 && headerKey(headers[cols.date]).matches(Regex("(start|create|update|end) time"))
    val pending = ArrayList<Pending>()
    for (i in at + 1 until sheet.records.size) {
        val cells = sheet.records[i]
        // Under a title line, another title starts another table.
        if (title != null && cells.count { it.isNotBlank() } == 1) break
        if (cells.all { it.isBlank() }) continue
        fun cell(k: Int) = if (k >= 0) cells.getOrNull(k).orEmpty() else ""
        var date = dateCell(cell(cols.date))
        val by = if (shifts) Regex("(?i)(?:UTC|GMT)?\\s*([+-]\\d{2}:?\\d{2})").matchEntire(cell(cols.offset).trim())?.let { offsetMinutes(it.groupValues[1]) } else null
        if (date != null && by != null && !date.slash && date.clock != null) {
            moment(date.year, date.b, date.a, date.clock)?.plusSeconds(by * 60L)?.atOffset(ZoneOffset.UTC)?.let { date = Cell(it.dayOfMonth, it.monthValue, it.year, it.toLocalTime()) }
        }
        val own = date
        if (own != null && own.moment == null && own.clock == null) Regex(CLOCK).matchEntire(cell(cols.time).trim())?.groupValues?.let { g -> clockOf(g[1], g[2], g[4]) }?.let { date = Cell(own.a, own.b, own.year, it, own.slash) }
        pending += Pending(sheet.lines[i], date, cell(cols.date).isBlank(), weightCell(cell(cols.weight)), cell(cols.weight).isBlank(), unitIn(cell(cols.unit)))
    }

    // Day first or month first: whichever every row allows, none of them in the future.
    val slashes = pending.mapNotNull { it.cell }.filter { it.slash }
    fun wrong(order: String) = slashes.count { c -> c.on(order, zone).let { it == null || it.first > today } }
    var order: String? = null
    var ambiguous = false
    if (slashes.isNotEmpty()) {
        val dmy = wrong("dmy")
        val mdy = wrong("mdy")
        if (dateOrder != null) order = dateOrder
        else if (dmy == 0 && mdy == 0) {
            order = if (format == "Fitbit") "mdy" else "dmy"
            ambiguous = format != "Fitbit" && slashes.any { it.a <= 12 && it.b <= 12 && it.a != it.b }
        } else {
            order = if (mdy < dmy) "mdy" else "dmy"
            ambiguous = mdy == dmy
        }
    }

    val said = headers.getOrNull(cols.weight)?.let(::unitIn)
    val perRow = pending.mapNotNull { it.unit }
    val (theUnit, source) = when {
        unit != null -> unit to "override"
        said != null -> said to "header"
        perRow.isNotEmpty() -> (if (perRow.count { it == "lb" } * 2 > perRow.size) "lb" else "kg") to "column"
        format in setOf("Samsung Health", "Mi Fit / Zepp", "Renpho") -> "kg" to "format"
        // Never guessed from the size of the numbers.
        else -> defaultUnit to "assumed"
    }

    val rows = ArrayList<WeightRow>()
    val skipped = LinkedHashMap<String, ArrayList<Int>>()
    for (p in pending) {
        val day = p.cell?.on(order ?: "dmy", zone)
        val kg = p.value?.let { Math.round((if ((unit ?: p.unit ?: theUnit) == "lb") it * 0.45359237 else it) * 1000) / 1000.0 }
        val why = when {
            p.noValue -> "No weight recorded"
            kg == null -> "Weight is not a number"
            p.noDate -> "No date"
            p.cell == null -> "Date not recognised"
            day == null -> "Date not valid"
            day.first > today -> "Date is in the future"
            kg !in 20.0..500.0 -> "Weight out of range"
            else -> null
        }
        if (why == null) rows += WeightRow(day!!.first, day.second, kg!!, p.line) else skipped.getOrPut(why) { ArrayList() } += p.line
    }
    rows.sortWith(compareBy({ it.date }, { it.time.orEmpty() }, { it.line }))
    return WeightFile(format, theUnit, source, order, ambiguous, rows, skipped.map { (why, l) -> Skipped(why, l.size, l.take(5)) }.sortedByDescending { it.count }, pending.size)
}

/** Without what is already logged: the same day and the same weight to 0.1 kg is the same weigh-in. */
fun newWeights(rows: List<WeightRow>, existing: List<Row>): List<WeightRow> {
    fun key(date: String?, kg: Double) = "$date|${Math.round(kg * 10)}"
    val seen = existing.filter { it.live }.map { key(it.str("date"), it.num("weightKg") ?: 0.0) }.toHashSet()
    return rows.filter { seen.add(key(it.date, it.kg)) }
}
