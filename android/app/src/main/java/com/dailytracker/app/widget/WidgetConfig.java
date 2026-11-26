package com.dailytracker.app.widget;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * What each placed "Daily" widget shows: an ordered list of section keys, stored per appWidgetId.
 * parse and encode are pure; the rest is one small SharedPreferences file. A widget that was never
 * configured (the person skipped the screen on Android 12 and later) gets the defaults.
 */
final class WidgetConfig {
    static final String HABITS = "habits";
    static final String WATER = "water";
    static final String SPENT = "spent";
    static final String MEDS = "meds";
    static final String STEPS = "steps";
    static final String FOCUS = "focus";

    /** Every section, in the order the configure screen lists the ones that are off. */
    static final String[] ALL = {HABITS, WATER, SPENT, MEDS, STEPS, FOCUS};

    private static final String[] DEFAULT = {HABITS, WATER, SPENT};
    private static final String PREFS = "daily_widget_config";
    private static final String KEY_PREFIX = "sections_";

    private WidgetConfig() {}

    static boolean isKnown(String key) {
        for (String k : ALL) if (k.equals(key)) return true;
        return false;
    }

    /** Known keys of a comma separated list, in order, without repeats. Never null. */
    static List<String> parse(String raw) {
        List<String> out = new ArrayList<>();
        if (raw == null) return out;
        for (String part : raw.split(",")) {
            String key = part.trim();
            if (isKnown(key) && !out.contains(key)) out.add(key);
        }
        return out;
    }

    static String encode(List<String> keys) {
        StringBuilder sb = new StringBuilder();
        for (String key : keys) {
            if (sb.length() > 0) sb.append(',');
            sb.append(key);
        }
        return sb.toString();
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The saved sections of this widget, or the defaults if none were saved. Never empty. */
    static List<String> load(Context context, int appWidgetId) {
        List<String> saved = parse(prefs(context).getString(KEY_PREFIX + appWidgetId, null));
        return saved.isEmpty() ? new ArrayList<>(Arrays.asList(DEFAULT)) : saved;
    }

    static void save(Context context, int appWidgetId, List<String> keys) {
        prefs(context).edit().putString(KEY_PREFIX + appWidgetId, encode(keys)).apply();
    }

    static void remove(Context context, int appWidgetId) {
        prefs(context).edit().remove(KEY_PREFIX + appWidgetId).apply();
    }
}
