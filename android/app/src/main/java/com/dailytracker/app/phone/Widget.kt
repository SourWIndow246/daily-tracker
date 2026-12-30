package com.dailytracker.app.phone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.toArgb
import com.dailytracker.app.DailyApp
import com.dailytracker.app.R
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import com.dailytracker.app.ui.Flower
import com.dailytracker.app.ui.HABIT_ICONS
import com.dailytracker.app.ui.Lines
import com.dailytracker.app.ui.WEATHER
import com.dailytracker.app.ui.WEATHER_COLORS
import com.dailytracker.app.ui.categoryColor
import com.dailytracker.app.ui.paint
import com.dailytracker.app.widget.*
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.launch

private val WEEKDAY = DateTimeFormatter.ofPattern("EEEE", Locale.UK)
private val DATE = DateTimeFormatter.ofPattern("d MMMM", Locale.UK)
private val SHORT = DateTimeFormatter.ofPattern("EEE d MMM", Locale.UK)
private const val WATER = "com.dailytracker.app.TAP_WATER"
private const val HABIT = "com.dailytracker.app.TAP_HABIT"
private const val TASK = "com.dailytracker.app.TAP_TASK"
private const val MOOD = "com.dailytracker.app.TAP_MOOD"

// What each big widget shows, in the file and under the names the old version used, so placed widgets keep their choice.
private val Context.chosen get() = getSharedPreferences("daily_widget_config", Context.MODE_PRIVATE)
fun Context.sectionsOf(widget: Int): List<String> = widgetSections(chosen.getString("sections_$widget", null))
fun Context.setSections(widget: Int, sections: List<String>) = chosen.edit().putString("sections_$widget", sections.joinToString(",")).apply()

/** Runs a little work on the data from a receiver, off the main thread. */
private fun BroadcastReceiver.work(context: Context, block: suspend (DailyApp) -> Unit) {
    val app = context.applicationContext as DailyApp
    val done = goAsync()
    app.scope.launch { try { block(app) } catch (e: Exception) { /* It draws again on the next change. */ } finally { done.finish() } }
}

/** All the widgets: they only ask to be drawn. */
open class HomeWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = work(context) { updateWidgets(it, it.ready()) }

    // Another size has room for something else.
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = work(context) { updateWidgets(it, it.ready()) }
    override fun onDeleted(context: Context, ids: IntArray) = ids.forEach { context.chosen.edit().remove("sections_$it").apply() }
}

/** Taps on a widget. Not open to other apps. */
class WidgetTaps : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = work(context) { app ->
        val data = app.ready()
        val today = todayKey()
        val id = intent.getStringExtra("id")
        val seen = intent.getIntExtra("seen", 0)
        // One that still shows yesterday is only drawn again.
        if (intent.getStringExtra("day") == today) when (intent.action) {
            WATER -> app.store.edit { addWater(today, 1) }
            HABIT -> habitsOf(data).firstOrNull { it.id == id }?.let { h -> app.store.edit { tapSeen(h, today, seen) } }
            TASK -> if (id != null) app.store.edit { finishTask(id, System.currentTimeMillis()) }
            MOOD -> if (seen in 1..5) app.store.edit { saveMood(today, seen, null) }
        }
        updateWidgets(app, app.ready())
        app.syncSoon()
        // This process may be gone before that.
        app.syncWhenConnected()
    }
}

/** Draws every widget on the home screen. With an app lock on, they say nothing about the day. */
fun updateWidgets(app: DailyApp, data: Snapshot) {
    val manager = AppWidgetManager.getInstance(app) ?: return
    var painter: Painter? = null
    fun each(type: Class<out HomeWidget>, draw: Painter.(id: Int, wide: Int, tall: Int) -> RemoteViews) {
        val ids = manager.getAppWidgetIds(ComponentName(app, type))
        if (ids.isEmpty()) return
        val p = painter ?: Painter(app, data).also { painter = it; app.alarmForNewDay() }
        // One that cannot be drawn must not keep the others from being.
        for (id in ids) try { manager.fit(id) { wide, tall -> p.draw(id, wide, tall) } } catch (e: Exception) { /* It keeps its last picture. */ }
    }
    each(SkyWidgetProvider::class.java) { _, w, h -> sky(w, h) }
    each(TodayWidgetProvider::class.java) { _, w, h -> habits(w, h) }
    each(DailyWidgetProvider::class.java) { id, w, h -> yourDay(w, h, app.sectionsOf(id)) }
    each(WaterWidgetProvider::class.java) { _, w, h -> number("water", w, h) }
    each(SpentWidgetProvider::class.java) { _, w, h -> number("spent", w, h) }
    each(StepsWidgetProvider::class.java) { _, w, h -> number("steps", w, h) }
    each(MoodWidgetProvider::class.java) { _, w, h -> mood(w, h) }
    each(QuickWidgetProvider::class.java) { _, w, h -> quick(w, h) }
}

/** Draws it for each size the home screen may show it in: usually one for upright and one for lying down. */
private fun AppWidgetManager.fit(id: Int, draw: (wide: Int, tall: Int) -> RemoteViews) {
    val o = getAppWidgetOptions(id)
    if (Build.VERSION.SDK_INT >= 31) {
        @Suppress("DEPRECATION") val sizes = o.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES).orEmpty().distinct().take(4)
        if (sizes.isNotEmpty()) return updateAppWidget(id, RemoteViews(sizes.associateWith { draw(it.width.toInt(), it.height.toInt()) }))
    }
    val upright = draw(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT))
    val lying = draw(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT))
    updateAppWidget(id, RemoteViews(lying, upright))
}

/** A colour for the light and for the dark phone. */
private class Tone(val day: Int, val night: Int)
private fun tone(name: String) = Tone(categoryColor(name, false).toArgb(), categoryColor(name, true).toArgb())

private const val EDGE = 32
private const val HEAD = 40

/** What the widgets look like, drawn from one moment's data. Sizes are in dp; 0 is a home screen that does not say. */
class Painter(private val app: DailyApp, private val data: Snapshot) {
    private val day = Day(data, todayKey())
    private val art = WidgetArt(app)
    private val locked = data.settings.appLock != null
    private val accent = tone(data.settings.accent)
    private val ink = Tone(0xFF1F2333.toInt(), 0xFFF1EFEA.toInt())
    private val quiet = Tone(0xFF555C70.toInt(), 0xFFA9AFB9.toInt())
    private val dark = app.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    // Letters in the lists follow the phone's setting all the way, so their lines grow with it.
    private val scale = maxOf(1f, app.resources.configuration.fontScale)

    private fun views(layout: Int) = RemoteViews(app.packageName, layout)

    /** From Android 12 the home screen swaps the colour itself when the phone turns dark; before that, the next drawing does. */
    private fun RemoteViews.picture(id: Int, image: android.graphics.Bitmap, tone: Tone, says: String? = null) {
        setImageViewBitmap(id, image)
        setViewVisibility(id, View.VISIBLE)
        if (Build.VERSION.SDK_INT >= 31) setColorInt(id, "setColorFilter", tone.day, tone.night) else setInt(id, "setColorFilter", if (dark) tone.night else tone.day)
        if (says != null) setContentDescription(id, says)
    }

    private fun RemoteViews.ink(id: Int, tone: Tone) = if (Build.VERSION.SDK_INT >= 31) setColorInt(id, "setTextColor", tone.day, tone.night) else setTextColor(id, if (dark) tone.night else tone.day)

    private fun RemoteViews.say(id: Int, text: String) { setTextViewText(id, text); setViewVisibility(id, if (text.isEmpty()) View.GONE else View.VISIBLE) }

    private fun tap(action: String, id: String = "", seen: Int = 0): PendingIntent = PendingIntent.getBroadcast(
        app, (action + id + seen).hashCode(),
        Intent(app, WidgetTaps::class.java).setAction(action).putExtra("id", id).putExtra("seen", seen).putExtra("day", day.date).addFlags(Intent.FLAG_RECEIVER_FOREGROUND),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    /** The card, with `body` on it. A tap anywhere that is not a button opens `screen`. */
    private fun card(screen: String, body: RemoteViews): RemoteViews = views(R.layout.widget_panel).apply {
        removeAllViews(R.id.body)
        addView(R.id.body, body)
        setOnClickPendingIntent(android.R.id.background, app.openIntent(screen))
    }

    private fun lockedCard() = card("Today", views(R.layout.widget_locked).apply { picture(R.id.icon, art.icon(Lines.Lock, 18f), quiet) })

    // Today: the landscape

    fun sky(wide: Int, tall: Int): RemoteViews {
        val w = if (wide > 0) wide else 340
        val h = if (tall > 0) tall else 170
        val shape = shapeFor(w, h)
        val minute = LocalTime.now().toSecondOfDay() / 60f
        val weather = app.weather.now.value?.kind ?: "clear"
        val light = skyAt(minute).under(weather)
        val evening = light.inEvening()
        fun bright(sky: Sky) = paint(sky.top).luminance() > 0.22f
        fun letters(sky: Sky) = (if (bright(sky)) 0xFF16213C else 0xFFFFFFFF).toInt()
        val words = Tone(letters(light), letters(evening))
        val flowers = if (locked) emptyList() else day.habits.filter { !it.resting }.take(if (w < 220) 5 else 9).map { Flower(it.habit.id, categoryColor(it.habit.color, true), it.done) }
        val date = day.date.date()
        val small = shape != Shape.Wide && w < 250
        return views(R.layout.widget_sky).apply {
            fun scene(sky: Sky) = art.scene(sky, minute, weather, flowers, bright(sky), w.toFloat(), h.toFloat())
            // Both go along, so that the home screen can swap them with the app closed. Packed small: two plain bitmaps could be more than it takes.
            if (Build.VERSION.SDK_INT >= 31) setIcon(R.id.scene, "setImageIcon", art.packed(scene(light)), art.packed(scene(evening)))
            else setImageViewBitmap(R.id.scene, scene(if (dark) evening else light))
            setOnClickPendingIntent(android.R.id.background, app.openIntent("Today"))
            val round = if (shape == Shape.Low) 44f else if (small) 46f else 60f
            val title = if (small) WEEKDAY.format(date).take(if (w in 150..169) 3 else 9) else if (shape == Shape.Low) SHORT.format(date) else greeting(LocalTime.now().hour, if (locked) "" else data.settings.name)
            say(R.id.side, if (shape == Shape.Low) "" else if (small) (if (scale > 1.1f) SHORT.format(date).drop(4) else DATE.format(date)) else "${WEEKDAY.format(date)} ${DATE.format(date)}")
            picture(R.id.title, art.words(w - 38f - if (w < 150) 0f else round, Words(title, if (small) 21f else if (shape == Shape.Low) 19f else 23f)), words, title)
            val said = day.progressLine
            say(R.id.line, if (locked) "Locked" else if (small) said.substringBefore(" areas").substringBefore(". ").let { if (it == said) it else "$it done" } else said)
            for (id in listOf(R.id.side, R.id.line, R.id.percent)) ink(id, words)
            setViewVisibility(R.id.round, if (locked || w < 150) View.GONE else View.VISIBLE)
            picture(R.id.ring, art.ring(day.parts.map { it.done.toFloat() }, round, if (round > 50) 5.5f else 4.5f), words)
            say(R.id.percent, "${Math.round(day.progress * 100)}%")
        }
    }

    // Lists

    private fun head(title: String, side: String, room: Float) = views(R.layout.widget_list).apply {
        picture(R.id.title, art.words(room, Words(title, 19f)), ink, title)
        say(R.id.side, side)
        removeAllViews(R.id.rows)
    }

    /** How many lines fit under the title, and how high each may be so that they share the room. */
    private fun lines(tall: Int, want: Int): Pair<Int, Int> {
        val each = 44 * scale
        val room = (if (tall > 0) tall else 230) - 28 - HEAD
        val n = (room / each).toInt().coerceAtLeast(1)
        return n to (room / minOf(n, maxOf(1, want))).coerceIn(each.toInt(), (64 * scale).toInt())
    }

    private fun line(row: WidgetRow, wide: Int, tall: Int): RemoteViews = views(R.layout.widget_line).apply {
        val r = if (wide in 1..249) row.brief() else row
        val h = r.of
        val color = if (h != null) tone(h.habit.color) else accent
        picture(R.id.icon, art.disc(if (h != null) HABIT_ICONS.getValue(iconFor(h.habit.icon, h.habit.name)) else ICONS.getValue(r.icon), 32f, icon = 17f), color)
        say(R.id.text, r.text)
        say(R.id.side, r.side)
        if (r.water) setContentDescription(R.id.text, "${row.text}, ${row.side}")
        ((tall - 44 * scale) / 2).toInt().coerceAtLeast(0).let { (it * app.resources.displayMetrics.density).toInt() }.let { setViewPadding(R.id.row, 0, it, 0, it) }
        r.share?.let { picture(R.id.bar, art.bar(it, wide - EDGE - 44f - if (r.water) 40f else 0f), accent) }
        if (h != null && wide >= 330 && h.habit.perWeek == null) picture(R.id.week, art.dots(h.week), color)
        setOnClickPendingIntent(R.id.row, app.openIntent(r.screen))
        if (h != null) {
            picture(R.id.mark, art.tick(h.done), if (h.done) color else quiet, if (h.done) "${r.text}, done" else "Tick ${r.text}")
            // The whole line ticks: a small ring is easily missed.
            tap(HABIT, h.habit.id, r.seen).let { setOnClickPendingIntent(R.id.row, it); setOnClickPendingIntent(R.id.mark, it) }
        } else if (r.task != null) {
            picture(R.id.mark, art.tick(false), quiet, "Tick ${r.text}")
            setOnClickPendingIntent(R.id.mark, tap(TASK, r.task))
        } else if (r.water) {
            picture(R.id.mark, art.plus(30f), accent, "Add a glass of water")
            setOnClickPendingIntent(R.id.mark, tap(WATER))
        }
    }

    fun habits(wide: Int, tall: Int): RemoteViews {
        if (locked) return lockedCard()
        if (shapeFor(wide, tall) == Shape.Low) return habitButtons(wide, tall)
        // It has always had the water under the habits.
        val (room, high) = lines(tall, day.habitsDue + 1)
        val rows = if (room < 2) habitRows(day, room) else habitRows(day, room - 1) + widgetRows(data, day, listOf("water"), day.date).flatten()
        return card("Habits", head("Habits", if (day.habitsDue > 0) "${day.habitsDone} of ${day.habitsDue}" else "", wide - EDGE - 60f).apply { rows.forEach { addView(R.id.rows, line(it, wide, high)) } })
    }

    /** One line of habits: only their icons, each a button. */
    private fun habitButtons(wide: Int, tall: Int): RemoteViews {
        val rows = habitRows(day, (wide - 16) / 58)
        if (rows.first().of == null) return card("Habits", line(rows.first(), wide, 44))
        return card("Habits", views(R.layout.widget_cells).apply {
            setViewVisibility(R.id.head, View.GONE)
            removeAllViews(R.id.cells)
            for (r in rows) {
                val h = r.of ?: continue
                addView(R.id.cells, cell(
                    art.habit(HABIT_ICONS.getValue(iconFor(h.habit.icon, h.habit.name)), 44f, h.habit.target?.let { h.count.toFloat() / it } ?: 0f, h.done), tone(h.habit.color),
                    if (tall >= 92 * scale) r.text else "", if (h.done) "${r.text}, done" else "Tick ${r.text}", tap(HABIT, h.habit.id, r.seen),
                ))
            }
        })
    }

    fun yourDay(wide: Int, tall: Int, sections: List<String>): RemoteViews {
        if (locked) return lockedCard()
        val date = day.date.date()
        val title = WEEKDAY.format(date)
        val blocks = widgetRows(data, day, sections, day.date)
        val (room, high) = lines(tall, blocks.sumOf { it.size })
        val body = head(title, "", wide - EDGE - 50f).apply {
            say(R.id.line, if (shapeFor(wide, tall) == Shape.Low) day.progressLine else DATE.format(date))
            setViewVisibility(R.id.round, View.VISIBLE)
            picture(R.id.ring, art.ring(day.parts.map { it.done.toFloat() }, 40f, 4f), accent)
            say(R.id.percent, "${Math.round(day.progress * 100)}%")
            setContentDescription(R.id.round, "${Math.round(day.progress * 100)}% of the day done")
            if (shapeFor(wide, tall) == Shape.Low) setViewVisibility(R.id.rows, View.GONE) else fitRows(blocks, room).forEach { addView(R.id.rows, line(it, wide, high)) }
        }
        return card("Today", body)
    }

    // One number

    fun number(kind: String, wide: Int, tall: Int): RemoteViews {
        if (locked) return lockedCard()
        val f = figure(kind, data, day)
        val w = if (wide > 0) wide else 170
        val h = if (tall > 0) tall else 170
        val shape = shapeFor(w, h)
        val color = if (kind == "water") tone("sky") else if (kind == "steps") tone("emerald") else accent
        val icon = ICONS.getValue(kind)
        // One cell wide there is room for the button or for the number.
        val acts = kind == "water" || kind == "spent" && w >= 110
        val inner = w - EDGE.toFloat()
        // On one line the number needs the room more than its icon does.
        val iconed = shape != Shape.Low || w >= if (acts) 230 else 170
        val week = minOf(inner * 0.5f, 190f)
        // A small square holds the number and nothing under it.
        val roomy = shape == Shape.Low || h >= 116 * scale
        val room = when (shape) { Shape.Low -> inner - (if (iconed) 52f else 0f) - if (acts) 50f else 0f; Shape.Wide -> inner - week - 22f; Shape.Small -> inner }
        val body = views(if (shape == Shape.Low) R.layout.widget_figure_low else R.layout.widget_figure)
        body.apply {
            if (!iconed) setViewVisibility(R.id.icon, View.GONE) else picture(R.id.icon, art.disc(icon, if (shape == Shape.Low) 40f else 32f), color)
            val says = "${f.label}: ${f.value} ${f.unit}"
            val unit = if (w < 150) f.unit.removeSuffix(" glasses") else f.unit
            if (shape == Shape.Low) {
                picture(R.id.value, art.words(room, Words(f.value, 23f), Words("  $unit", 13f, serif = false, weight = 500, alpha = 0.7f)), ink, says)
                // Beside a button there may be room for the number alone.
                if (f.share == null) say(R.id.line, if (h >= 66 * scale && room >= 130 * scale) f.note else "")
            } else {
                say(R.id.text, f.label)
                // Money can be long; the others keep one big size.
                picture(R.id.value, art.words(room, Words(f.value, if (inner < 70f) 24f else if (f.value.length > 7) 28f else 36f), Words("  $unit", 14f, serif = false, weight = 500, alpha = 0.7f)), ink, says)
                if (roomy) say(R.id.line, f.note)
            }
            val thick = if (shape == Shape.Low) 6f else 8f
            if (roomy) f.share?.let { picture(R.id.bar, if (kind == "water") art.glasses(day.glasses, day.waterGoal, room, thick) else art.bar(it, room, thick), color) }
            if (acts) {
                picture(R.id.mark, art.plus(36f), color, if (kind == "water") "Add a glass of water" else "Add what you spent")
                setOnClickPendingIntent(R.id.mark, if (kind == "water") tap(WATER) else app.openIntent("add:Expense"))
            }
            if (shape == Shape.Wide) {
                setViewVisibility(R.id.right, View.VISIBLE)
                picture(R.id.week, art.week(f.week, f.goal, week, (h - 28f - 24f * art.letters).coerceIn(40f, 170f)), color, "The last seven days")
                picture(R.id.letters, art.weekdays(day.date.weekday(), week), quiet)
            }
        }
        return card(f.screen, body)
    }

    // Buttons

    private fun cell(image: android.graphics.Bitmap, tone: Tone, label: String, says: String, onTap: PendingIntent?) = views(R.layout.widget_cell).apply {
        picture(R.id.icon, image, tone)
        say(R.id.text, label)
        setContentDescription(R.id.row, says)
        if (onTap != null) setOnClickPendingIntent(R.id.row, onTap)
    }

    fun mood(wide: Int, tall: Int): RemoteViews {
        if (locked) return lockedCard()
        val w = if (wide > 0) wide else 340
        val h = if (tall > 0) tall else 90
        val mood = day.mood?.int("mood")
        val titled = h >= 116 * scale
        val more = h >= 168 * scale
        val room = (h - 28f - if (titled) 28 * scale else 0f) / if (more) 2 else 1
        val labels = w >= 250 && room >= 54 * scale
        val side = minOf(42f, (w - 18) / 5f, room - if (labels) 20 * scale else 0f)
        return card("Today", views(R.layout.widget_cells).apply {
            setViewVisibility(R.id.head, if (titled) View.VISIBLE else View.GONE)
            if (titled) {
                val title = if (mood == null) "How are you today?" else MOODS[mood - 1]
                picture(R.id.title, art.words(w - EDGE - if (mood == null) 0f else 50f, Words(title, 19f)), ink, title)
                say(R.id.side, if (mood == null) "" else "Today")
            }
            removeAllViews(R.id.cells)
            MOODS.forEachIndexed { i, name ->
                val on = mood == i + 1
                addView(R.id.cells, cell(
                    if (on) art.disc(WEATHER[i], side, full = true, icon = side * 0.6f) else art.disc(WEATHER[i], side, soft = 0f, icon = side * 0.64f),
                    if (on) tone(WEATHER_COLORS[i]) else quiet, if (labels) name else "", "Mood: $name" + if (on) ", chosen" else "", tap(MOOD, seen = i + 1),
                ))
            }
            // The days behind it, when there is room for a second line.
            if (more) {
                val small = if (w >= 250) 24f else 18f
                setViewVisibility(R.id.more, View.VISIBLE)
                removeAllViews(R.id.more)
                moodWeek(data, day.date).forEachIndexed { i, m ->
                    val on = day.date.plusDays(i - 6)
                    addView(R.id.more, cell(
                        if (m == null) art.disc(Lines.Minus, small, soft = 0f, icon = 10f) else art.icon(WEATHER[m - 1], small), if (m == null) quiet else tone(WEATHER_COLORS[m - 1]),
                        WEEKDAY.format(on.date()).take(if (w >= 250) 3 else 1), "${WEEKDAY.format(on.date())}: ${if (m == null) "no mood" else MOODS[m - 1]}", null,
                    ))
                }
            }
        })
    }

    fun quick(wide: Int, tall: Int): RemoteViews {
        val w = if (wide > 0) wide else 340
        val h = if (tall > 0) tall else 90
        val two = h >= 170 * scale
        val room = (h - 28f) / if (two) 2 else 1
        val labels = room >= 52 * scale
        val side = minOf(46f, room - if (labels) 20 * scale else 0f)
        val each = ((w - 16) / if (labels) 62 else 50).coerceIn(2, 6)
        val shown = QUICK.take(if (two) minOf(QUICK.size, each * 2) else each)
        return card("Today", views(R.layout.widget_cells).apply {
            setViewVisibility(R.id.head, View.GONE)
            for ((i, box) in listOf(R.id.cells, R.id.more).withIndex()) {
                val part = if (!two) shown.takeIf { i == 0 }.orEmpty() else shown.chunked((shown.size + 1) / 2).getOrNull(i).orEmpty()
                removeAllViews(box)
                setViewVisibility(box, if (part.isEmpty()) View.GONE else View.VISIBLE)
                for ((label, icon, to) in part) {
                    val water = to == "add:Water"
                    // Water is logged right here, so its count is what shows that it was.
                    val count = if (water && !locked) "${day.glasses} of ${day.waterGoal}" else label
                    addView(box, cell(art.disc(icon, side), accent, if (labels) count else "", if (water) "Add a glass of water, $count" else label, if (water && !locked) tap(WATER) else app.openIntent(to)))
                }
            }
        })
    }
}

private val QUICK = listOf(
    Triple("Water", Lines.Drops, "add:Water"), Triple("Spent", Lines.Wallet, "add:Expense"), Triple("Task", Lines.Tasks, "add:Task"), Triple("Sleep", Lines.Moon, "add:Sleep"),
    Triple("Journal", Lines.Journal, "Journal"), Triple("Focus", Lines.Timer, "Focus"), Triple("Weight", Lines.Scale, "add:Weight"), Triple("Workout", Lines.Dumbbell, "add:Workout"),
)
private val ICONS = mapOf(
    "habits" to Lines.Target, "tasks" to Lines.Tasks, "done" to Lines.Check, "water" to Lines.Drops, "spent" to Lines.Wallet,
    "meds" to Lines.Pill, "steps" to HABIT_ICONS.getValue("Footprints"), "focus" to Lines.Timer,
)
