package com.dailytracker.app.phone

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import androidx.core.content.FileProvider
import com.dailytracker.app.R
import com.dailytracker.app.logic.Recap
import com.dailytracker.app.logic.tiles
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.YearMonth

private const val WIDE = 1080
private const val TALL = 1920
private const val SIDE = 88f

// Always the light paper colours, so a shared picture looks the same whatever theme the app is in.
private const val PAPER = 0xFFFAF7F2.toInt()
private const val INK = 0xFF1F2321.toInt()
private const val QUIET = 0xFF5A605B.toInt()
private const val LINE = 0xFFE3DCD0.toInt()
private const val TEAL = 0xFF0F766E.toInt()

/** The month's totals as a PNG to share: the same card the web app draws. */
fun recapPicture(context: Context, recap: Recap, title: String): ByteArray {
    val bitmap = Bitmap.createBitmap(WIDE, TALL, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val display = context.resources.getFont(R.font.fraunces)
    val plain = context.resources.getFont(R.font.inter_tight)
    /** Shrinks until it fits `room`; returns its width. */
    fun write(text: String, x: Float, y: Float, px: Float, color: Int, big: Boolean = false, weight: Int = 500, room: Float = WIDE.toFloat(), end: Boolean = false): Float {
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.typeface = if (big) display else plain
        p.fontVariationSettings = "'wght' $weight"
        p.color = color
        p.textSize = px
        while (p.measureText(text) > room && p.textSize > 20) p.textSize -= 2
        val w = p.measureText(text)
        canvas.drawText(text, if (end) x - w else x, y, p)
        return w
    }
    canvas.drawColor(PAPER)
    canvas.drawRect(0f, 0f, WIDE.toFloat(), 700f, Paint().apply { shader = LinearGradient(0f, 0f, 0f, 700f, 0x290F766E, 0x000F766E, Shader.TileMode.CLAMP) })
    val inner = WIDE - SIDE * 2
    write("DAILY", SIDE, 150f, 40f, TEAL, weight = 600)
    write(recap.month.take(4), WIDE - SIDE, 150f, 40f, QUIET, end = true)
    write(title, SIDE, 330f, 112f, INK, big = true, weight = 600, room = inner)
    val w = write("${recap.daysLogged}", SIDE - 8, 650f, 300f, TEAL, big = true, weight = 600)
    write(if (recap.daysLogged == 1) "day logged" else "days logged", SIDE + w + 24, 560f, 52f, INK)
    write("out of ${YearMonth.parse(recap.month).lengthOfMonth()}", SIDE + w + 24, 616f, 40f, QUIET)

    val gap = 32f
    val each = (inner - gap) / 2
    recap.tiles.take(8).forEachIndexed { i, (label, value) ->
        val x = SIDE + i % 2 * (each + gap)
        val y = 760f + i / 2 * (232 + gap)
        canvas.drawRoundRect(x, y, x + each, y + 232, 32f, 32f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE })
        canvas.drawRoundRect(x, y, x + each, y + 232, 32f, 32f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = LINE; style = Paint.Style.STROKE; strokeWidth = 3f })
        write(label, x + 36, y + 76, 34f, QUIET, room = each - 72)
        write(value, x + 36, y + 176, 84f, INK, big = true, weight = 600, room = each - 72)
    }
    canvas.drawRect(SIDE, TALL - 210f, SIDE + 72, TALL - 204f, Paint().apply { color = TEAL })
    write("Your day, in your pocket.", SIDE, TALL - 130f, 52f, INK, big = true, weight = 600)
    return ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it); bitmap.recycle() }.toByteArray()
}

/** Puts the picture where the app it is shared with may read it, and only it. */
fun sharedPicture(context: Context, name: String, png: ByteArray): Uri {
    val folder = File(context.cacheDir, "shared").apply { mkdirs() }
    val file = File(folder, name).apply { writeBytes(png) }
    return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
}
