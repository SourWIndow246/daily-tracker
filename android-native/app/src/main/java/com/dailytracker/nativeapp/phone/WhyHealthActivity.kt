package com.dailytracker.nativeapp.phone

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

/** The plain answer Health Connect links to when it asks for access. */
class WhyHealthActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (24 * resources.displayMetrics.density).toInt()
        setContentView(TextView(this).apply {
            setPadding(pad, pad * 3, pad, pad)
            textSize = 17f
            text = "Daily reads your steps, sleep and weight so you do not have to type them. It only reads, never writes back. The data stays on this phone unless you sign in to sync, and then goes only to your own account."
        })
    }
}
