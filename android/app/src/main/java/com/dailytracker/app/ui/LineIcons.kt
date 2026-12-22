package com.dailytracker.app.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

// Thin line icons from Lucide (ISC licence, https://lucide.dev/license), the set the web app uses.

internal fun line(vararg paths: String): ImageVector = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f).apply {
    for (d in paths) addPath(addPathNodes(d), stroke = SolidColor(Color.Black), strokeLineWidth = 1.6f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
}.build()

/** The icons a habit can have, by the name both apps store. */
val HABIT_ICONS: Map<String, ImageVector> = linkedMapOf(
    "BookOpen" to line(
        "M12 5v16",
        "M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0 -1.999 -2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0 -4 -2H4a2 2 0 0 0 -2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2a5 5 0 0 1 4 -2z",
    ),
    "Dumbbell" to line(
        "M17.596 12.768a2 2 0 1 0 2.829 -2.829l-1.768-1.767a2 2 0 0 0 2.828 -2.829l-2.828-2.828a2 2 0 0 0 -2.829 2.828l-1.767-1.768a2 2 0 1 0 -2.829 2.829z",
        "m2.5 21.5 1.4-1.4",
        "m20.1 3.9 1.4-1.4",
        "M5.343 21.485a2 2 0 1 0 2.829 -2.828l1.767 1.768a2 2 0 1 0 2.829 -2.829l-6.364-6.364a2 2 0 1 0 -2.829 2.829l1.768 1.767a2 2 0 0 0 -2.828 2.829z",
        "m9.6 14.4 4.8-4.8",
    ),
    "Droplets" to line(
        "M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z",
        "M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1 -11.91 4.97",
    ),
    "Moon" to line(
        "M20.985 12.486a9 9 0 1 1 -9.473 -9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401",
    ),
    "Sun" to line(
        "M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
        "M12 2v2",
        "M12 20v2",
        "m4.93 4.93 1.41 1.41",
        "m17.66 17.66 1.41 1.41",
        "M2 12h2",
        "M20 12h2",
        "m6.34 17.66-1.41 1.41",
        "m19.07 4.93-1.41 1.41",
    ),
    "Apple" to line(
        "M12 6.528V3a1 1 0 0 1 1 -1h0",
        "M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0 -10 -4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10a3 3 0 0 0 3.648 .648a5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21",
    ),
    "Brain" to line(
        "M12 18V5",
        "M15 13a4.17 4.17 0 0 1 -3 -4a4.17 4.17 0 0 1 -3 4",
        "M17.707 6.294A3 3 0 1 0 12 5a3 3 0 1 0 -5.707 1.294",
        "M17.996 5.125a4 4 0 0 1 2.526 5.77",
        "M18 18a4 4 0 0 0 2 -7.465",
        "M19.967 17.482a4 4 0 1 1 -7.967 .517a4 4 0 1 1 -7.967 -.517",
        "M6 18a4 4 0 0 1 -2 -7.465",
        "M6.004 5.125a4 4 0 0 0 -2.526 5.77",
    ),
    "Heart" to line(
        "M2 9.5a5.5 5.5 0 0 1 9.591 -3.676a.56 .56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1 -3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
    ),
    "Footprints" to line(
        "M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1 -4 0Z",
        "M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z",
        "M16 17h4",
        "M4 13h4",
    ),
    "Bike" to line(
        "M15 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0",
        "M2 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0",
        "M14 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
        "M12 17.5V14l-3-3 4-3 2 3h2",
    ),
    "Coffee" to line(
        "M10 2v2",
        "M14 2v2",
        "M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1 -4 4H7a4 4 0 0 1 -4 -4V9a1 1 0 0 1 1 -1h14a4 4 0 1 1 0 8h-1",
        "M6 2v2",
    ),
    "Pencil" to line(
        "M21.174 6.812a1 1 0 0 0 -3.986 -3.987L3.842 16.174a2 2 0 0 0 -.5 .83l-1.321 4.352a.5 .5 0 0 0 .623 .622l4.353-1.32a2 2 0 0 0 .83 -.497z",
        "m15 5 4 4",
    ),
    "Music" to line(
        "M21 16V3a1 1 0 0 0 -1.28 -.96l-10 2.917a1 1 0 0 0 -.72 .96V19",
        "M15 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
        "M3 19a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
    ),
    "Leaf" to line(
        "M11 20a10 10 0 0 0 10 -10a25.9 25.9 0 0 0 -1.04 -7.281a1 1 0 0 0 -1.755 -.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20",
        "M2 21a5 5 0 0 1 2.911 -4.544C7.613 15.212 8.351 15.24 11 13",
    ),
    "Languages" to line(
        "m5 8 6 6",
        "m4 14 6-6 2-3",
        "M2 5h12",
        "M7 2h1",
        "m22 22-5-10-5 10",
        "M14 18h6",
    ),
    "Code" to line(
        "m16 18 6-6-6-6",
        "m8 6-6 6 6 6",
    ),
    "Smile" to line(
        "M15 10V9",
        "M16.472 15a6 6 0 0 1 -8.943 0",
        "M9 10V9",
        "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0",
    ),
    "Wind" to line(
        "M12.8 19.6A2 2 0 1 0 14 16H2",
        "M17.5 8a2.5 2.5 0 1 1 2 4H2",
        "M9.8 4.4A2 2 0 1 1 11 8H2",
    ),
    "Flame" to line(
        "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1 -14 0a5 5 0 0 1 1 -3a1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4",
    ),
    "Utensils" to line(
        "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2 -2V2",
        "M7 2v20",
        "M21 15V2a5 5 0 0 0 -5 5v6c0 1.1.9 2 2 2h3Zm0 0v7",
    ),
    "Bed" to line(
        "M2 4v16",
        "M2 8h18a2 2 0 0 1 2 2v10",
        "M2 17h20",
        "M6 8v9",
    ),
    "Sparkles" to line(
        "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0 -1.594 1.594l-1.051 5.558a1 1 0 0 1 -1.966 0l-1.051-5.558a2 2 0 0 0 -1.594 -1.594l-5.558-1.051a1 1 0 0 1 0 -1.966l5.558-1.051a2 2 0 0 0 1.594 -1.594z",
        "M20 2v4",
        "M22 4h-4",
        "M2 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
    ),
    "Target" to line(
        "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0",
        "M6 12a6 6 0 1 0 12 0a6 6 0 1 0 -12 0",
        "M10 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
    ),
    "Pill" to line(
        "m10.5 20.5 10-10a4.95 4.95 0 1 0 -7 -7l-10 10a4.95 4.95 0 1 0 7 7Z",
        "m8.5 8.5 7 7",
    ),
)

/** Mood as weather, from rough to great. */
val WEATHER: List<ImageVector> = listOf(
    line(
        "M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973",
        "m13 12-3 5h4l-3 5",
    ),
    line(
        "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242",
        "M16 14v6",
        "M8 14v6",
        "M12 16v6",
    ),
    line(
        "M17.5 19H9a7 7 0 1 1 6.71 -9h1.79a4.5 4.5 0 1 1 0 9Z",
    ),
    HABIT_ICONS.getValue("Sun"),
    HABIT_ICONS.getValue("Sparkles"),
)
