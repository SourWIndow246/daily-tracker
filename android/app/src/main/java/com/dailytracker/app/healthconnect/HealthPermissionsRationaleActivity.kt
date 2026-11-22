package com.dailytracker.app.healthconnect

import android.app.Activity
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.dailytracker.app.R

/**
 * Health Connect opens this screen from its "Why does this app want my data?" link (the
 * androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE intent, and on Android 14+ the
 * VIEW_PERMISSION_USAGE activity-alias in the manifest). Plain native views, no WebView, so it
 * works offline and needs no network permission of its own.
 */
class HealthPermissionsRationaleActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (24 * resources.displayMetrics.density).toInt()
        val gap = (12 * resources.displayMetrics.density).toInt()

        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        column.addView(
            TextView(this).apply {
                text = getString(R.string.hc_rationale_title)
                textSize = 24f
                setPadding(0, 0, 0, gap)
            },
        )
        for (id in intArrayOf(R.string.hc_rationale_what, R.string.hc_rationale_where, R.string.hc_rationale_control)) {
            column.addView(
                TextView(this).apply {
                    text = getString(id)
                    textSize = 16f
                    setLineSpacing(0f, 1.2f)
                    setPadding(0, 0, 0, gap)
                },
            )
        }
        column.addView(
            Button(this).apply {
                text = getString(R.string.hc_rationale_close)
                minHeight = (48 * resources.displayMetrics.density).toInt()
                setOnClickListener { finish() }
            },
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { gravity = Gravity.END },
        )

        val scroll = ScrollView(this).apply { addView(column) }
        // Edge-to-edge on Android 15+: keep the text clear of the status and navigation bars.
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(scroll)
    }
}
