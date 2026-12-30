package com.dailytracker.app.phone

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.drawable.Icon
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.VectorPath
import androidx.compose.ui.graphics.vector.toPath
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.dailytracker.app.R
import com.dailytracker.app.logic.Phase
import com.dailytracker.app.logic.Sky
import com.dailytracker.app.ui.Flower
import com.dailytracker.app.ui.Lines
import com.dailytracker.app.ui.bed
import com.dailytracker.app.ui.land
import com.dailytracker.app.ui.paint
import java.io.ByteArrayOutputStream
import kotlin.math.ceil

/** Words in one of the app's own fonts, which a home screen will not use by itself. */
class Words(val text: String, val sp: Float, val serif: Boolean = true, val weight: Int = 600, val alpha: Float = 1f)

/**
 * Pictures for the widgets. All but the sky are plain white: the widget gives each one its colour, so
 * it changes with the phone when that turns dark. Sizes are in dp.
 */
class WidgetArt(private val context: Context) {
    private val metrics = context.resources.displayMetrics
    /** Letters grow with the phone's own setting, up to what the widgets have room for. */
    val letters = context.resources.configuration.fontScale.coerceIn(0.85f, 1.3f)
    private val serif by lazy { context.resources.getFont(R.font.fraunces) }
    private val plain by lazy { context.resources.getFont(R.font.inter_tight) }

    private fun picture(wide: Float, tall: Float, draw: DrawScope.() -> Unit): Bitmap {
        val size = Size(ceil(wide * metrics.density).coerceAtLeast(1f), ceil(tall * metrics.density).coerceAtLeast(1f))
        val image = ImageBitmap(size.width.toInt(), size.height.toInt())
        CanvasDrawScope().draw(Density(metrics.density), LayoutDirection.Ltr, Canvas(image), size, draw)
        return image.asAndroidBitmap().also { it.density = metrics.densityDpi }
    }

    private fun DrawScope.lines(icon: ImageVector, side: Float, at: Offset, thick: Float = 1.6f, alpha: Float = 1f, blend: BlendMode = BlendMode.SrcOver) = translate(at.x, at.y) {
        scale(side / icon.viewportWidth, Offset.Zero) {
            for (part in icon.root) if (part is VectorPath) drawPath(part.pathData.toPath(), Color.White, alpha, Stroke(thick, cap = StrokeCap.Round, join = StrokeJoin.Round), blendMode = blend)
        }
    }

    private fun DrawScope.middle(side: Float) = Offset((size.width - side) / 2, (size.height - side) / 2)

    fun icon(of: ImageVector, side: Float, alpha: Float = 1f): Bitmap = picture(side, side) { lines(of, size.width, Offset.Zero, alpha = alpha) }

    /** The icon on a soft disc, or cut out of a full one. */
    fun disc(of: ImageVector, side: Float, full: Boolean = false, soft: Float = 0.15f, icon: Float = side * 0.52f): Bitmap = picture(side, side) {
        drawCircle(Color.White, alpha = if (full) 1f else soft)
        lines(of, icon.dp.toPx(), middle(icon.dp.toPx()), if (full) 2f else 1.7f, blend = if (full) BlendMode.Clear else BlendMode.SrcOver)
    }

    /** A habit as a button: its icon in a ring that fills with the count, and a full disc once it is done. */
    fun habit(of: ImageVector, side: Float, share: Float, done: Boolean): Bitmap = if (done) disc(of, side, full = true, icon = side * 0.46f) else picture(side, side) {
        val thick = 2.5.dp.toPx()
        val box = Size(size.width - thick, size.height - thick)
        drawCircle(Color.White, size.width / 2 - thick * 2, alpha = 0.13f)
        drawArc(Color.White, 0f, 360f, false, Offset(thick / 2, thick / 2), box, 0.28f, Stroke(thick))
        if (share > 0f) drawArc(Color.White, -90f, 360f * share.coerceAtMost(1f), false, Offset(thick / 2, thick / 2), box, style = Stroke(thick, cap = StrokeCap.Round))
        val icon = size.width * 0.46f
        lines(of, icon, middle(icon), 1.8f)
    }

    /** An open ring, or a full disc with the tick cut out of it. */
    fun tick(done: Boolean, side: Float = 26f): Bitmap = picture(side, side) {
        if (!done) drawCircle(Color.White, size.width / 2 - 1.dp.toPx(), alpha = 0.6f, style = Stroke(1.8.dp.toPx()))
        else { drawCircle(Color.White); (size.width * 0.58f).let { lines(Lines.Check, it, middle(it), 3f, blend = BlendMode.Clear) } }
    }

    fun plus(side: Float): Bitmap = picture(side, side) {
        drawCircle(Color.White)
        (size.width * 0.5f).let { lines(Lines.Plus, it, middle(it), 2.6f, blend = BlendMode.Clear) }
    }

    /** The day's ring, a piece for each area, as on Today. */
    fun ring(parts: List<Float>, side: Float, thick: Float): Bitmap = picture(side, side) {
        val n = maxOf(1, parts.size)
        val gap = if (n > 1) 15f + (62f - side).coerceAtLeast(0f) * 0.25f else 0f
        val slot = 360f / n
        val line = thick.dp.toPx()
        val box = Size(size.width - line, size.height - line)
        val stroke = Stroke(line, cap = if (n > 1) StrokeCap.Round else StrokeCap.Butt)
        for (i in 0 until n) {
            val from = -90 + i * slot + gap / 2
            drawArc(Color.White, from, slot - gap, false, Offset(line / 2, line / 2), box, 0.22f, stroke)
            val share = parts.getOrNull(i) ?: 0f
            if (share > 0.01f) drawArc(Color.White, from, (slot - gap) * share.coerceAtMost(1f), false, Offset(line / 2, line / 2), box, style = stroke)
        }
    }

    private fun DrawScope.pill(x: Float, y: Float, wide: Float, tall: Float, alpha: Float) =
        drawRoundRect(Color.White, Offset(x, y), Size(wide, tall), CornerRadius(minOf(wide, tall) / 2), alpha = alpha)

    fun bar(share: Float, wide: Float, tall: Float = 5f): Bitmap = picture(wide, tall) {
        pill(0f, 0f, size.width, size.height, 0.18f)
        if (share > 0f) pill(0f, 0f, maxOf(size.height, size.width * share.coerceAtMost(1f)), size.height, 1f)
    }

    /** A pill for each glass. A goal too big for that gets a plain bar. */
    fun glasses(had: Int, goal: Int, wide: Float, tall: Float = 8f): Bitmap {
        val gap = 4f
        val each = (wide - gap * (goal - 1)) / goal.coerceAtLeast(1)
        if (each < 5f) return bar(if (goal > 0) had.toFloat() / goal else 0f, wide, tall)
        return picture(wide, tall) { for (i in 0 until goal) pill(i * (each + gap).dp.toPx(), 0f, each.dp.toPx(), size.height, if (i < had) 1f else 0.18f) }
    }

    /** Seven days, today last and strongest, with a fine line where the goal lies. */
    fun week(days: List<Float>, goal: Float?, wide: Float, tall: Float): Bitmap = picture(wide, tall) {
        val slot = size.width / days.size
        val bar = minOf(slot * 0.52f, 16.dp.toPx())
        val dot = 4.dp.toPx()
        days.forEachIndexed { i, v ->
            val high = maxOf(dot, size.height * v)
            val round = minOf(bar / 2, high / 2, 5.dp.toPx())
            val box = Rect(slot * i + (slot - bar) / 2, size.height - high, slot * i + (slot + bar) / 2, size.height)
            drawPath(Path().apply { addRoundRect(RoundRect(box, CornerRadius(round))) }, Color.White, if (v <= 0f) 0.18f else if (i == days.lastIndex) 1f else 0.36f)
        }
        if (goal != null && goal > 0f) {
            val y = (size.height * (1 - goal)).coerceAtLeast(0.5.dp.toPx())
            drawLine(Color.White, Offset(0f, y), Offset(size.width, y), 1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 4.dp.toPx())), alpha = 0.5f)
        }
    }

    /** The first letters of the seven days up to `today` (0 = Sunday), under the bars of `week`. */
    fun weekdays(today: Int, wide: Float): Bitmap = picture(wide, 13f * letters) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = plain; textSize = 11f * letters * metrics.density; color = android.graphics.Color.WHITE; textAlign = Paint.Align.CENTER }
        for (i in 0..6) {
            p.fontVariationSettings = if (i == 6) "'wght' 700" else "'wght' 500"
            drawContext.canvas.nativeCanvas.drawText("SMTWTFS".substring((today + 1 + i) % 7).take(1), size.width * (i + 0.5f) / 7, size.height - 2.dp.toPx(), p)
        }
    }

    /** The last seven days of a habit; today is the last dot. */
    fun dots(week: List<Boolean>): Bitmap = picture(week.size * 11f - 3f, 8f) {
        week.forEachIndexed { i, on -> drawCircle(Color.White, (if (i == week.lastIndex) 4.dp else 3.5.dp).toPx(), Offset((i * 11 + 4).dp.toPx(), size.height / 2), alpha = if (on) 1f else 0.22f) }
    }

    /** On one line, and no wider than `room`: too long a line is set smaller, then loses its last part, and only a single part is cut short. */
    fun words(room: Float, vararg all: Words): Bitmap {
        var parts = all.toList()
        var shrink = letters
        fun brush(w: Words) = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
            typeface = if (w.serif) serif else plain
            fontVariationSettings = "'wght' ${w.weight}"
            textSize = w.sp * shrink * metrics.density
            color = android.graphics.Color.WHITE
            alpha = (w.alpha * 255).toInt()
        }
        val most = room.coerceAtLeast(24f) * metrics.density
        fun wide() = parts.sumOf { brush(it).measureText(it.text).toDouble() }.toFloat()
        while (wide() > most) if (shrink > letters * 0.8f || parts.size == 1 && shrink > 0.62f) shrink -= 0.04f else if (parts.size > 1) { parts = parts.dropLast(1); shrink = letters } else break
        val top = parts.maxOf { -brush(it).fontMetrics.ascent }
        val low = parts.maxOf { brush(it).fontMetrics.descent }
        val image = Bitmap.createBitmap(ceil(minOf(wide(), most)).toInt().coerceAtLeast(1) + 2, ceil(top + low).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        image.density = metrics.densityDpi
        val canvas = android.graphics.Canvas(image)
        var x = 0f
        for (w in parts) {
            val p = brush(w)
            val short = if (x + p.measureText(w.text) <= most + 1) w.text else p.breakText(w.text, true, most - x - p.measureText("…"), null).let { w.text.take(it).trimEnd() + "…" }
            canvas.drawText(short, x, top, p)
            x += p.measureText(short)
        }
        return image
    }

    /** The landscape of Today as it is at `minute`, with its flowers, and a soft wash under the words at the top. */
    fun scene(sky: Sky, minute: Float, weather: String, flowers: List<Flower>, bright: Boolean, wide: Float, tall: Float): Bitmap {
        // Big widgets get a picture a little coarser than the screen: a home screen takes only so much.
        val fine = minOf(1f, 900f / (wide * metrics.density), 900f / (tall * metrics.density))
        return picture(wide * fine, tall * fine) {
            scale(fine, Offset.Zero) {
                val whole = Size(size.width / fine, size.height / fine)
                val corner = Path().apply { addRoundRect(RoundRect(Rect(Offset.Zero, whole), CornerRadius(24.dp.toPx()))) }
                fun all() {
                    drawRect(Brush.verticalGradient(listOf(paint(sky.top), paint(sky.bottom)), endY = whole.height), size = whole)
                    // A low picture would be all hills: it slides down until some sky shows.
                    inside(whole.copy(height = maxOf(whole.height, 130.dp.toPx()))) { land(sky, minute, weather, 20f) }
                    val wash = if (bright) Color.White else Color(0xFF10122E)
                    val strong = if (bright) 1f else 0.7f
                    val reach = minOf(whole.height, 130.dp.toPx())
                    drawRect(Brush.verticalGradient(0f to wash.copy(alpha = 0.55f * strong), 0.6f to wash.copy(alpha = 0.34f * strong), 1f to wash.copy(alpha = 0f), endY = reach), size = Size(whole.width, reach))
                    if (tall >= 100) inside(whole) { bed(flowers, sky.phase == Phase.day, 0f, (tall * 0.28f).coerceIn(34f, 64f).dp.toPx()) { if (flowers[it].open) 1f else 0f } }
                }
                // From Android 12 the home screen rounds the corners itself, each phone in its own way.
                if (Build.VERSION.SDK_INT >= 31) all() else clipPath(corner) { all() }
            }
        }.also { it.density = (metrics.densityDpi * fine).toInt() }
    }

    /** A picture without see-through parts, as a small file that the home screen opens itself. */
    @RequiresApi(30)
    fun packed(image: Bitmap): Icon {
        val file = ByteArrayOutputStream().also { image.compress(Bitmap.CompressFormat.WEBP_LOSSY, 92, it) }.toByteArray()
        image.recycle()
        return Icon.createWithData(file, 0, file.size)
    }

    /** Draws as if the picture were `whole` in size. */
    private fun DrawScope.inside(whole: Size, draw: DrawScope.() -> Unit) {
        val had = drawContext.size
        drawContext.size = whole
        try { draw() } finally { drawContext.size = had }
    }
}
