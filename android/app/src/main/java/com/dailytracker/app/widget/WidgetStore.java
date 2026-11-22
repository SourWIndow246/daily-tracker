package com.dailytracker.app.widget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Everything the widget keeps between runs, in one SharedPreferences file:
 * the last snapshot the app sent (today's habits and water) and the queue of taps made on the
 * widget that the app has not applied yet. All access goes through one lock because the widget
 * receivers, the Capacitor plugin thread and the main thread can touch it at the same time.
 */
final class WidgetStore {
    private static final String PREFS = "daily_widget";
    private static final String KEY_SNAPSHOT = "snapshot";
    private static final String KEY_ACTIONS = "actions";
    private static final int MAX_ACTIONS = 1000;
    private static final Object LOCK = new Object();

    static final String TYPE_TOGGLE = "toggleHabit";
    static final String TYPE_WATER = "addWater";

    private WidgetStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Local calendar date as YYYY-MM-DD, the same format as the app's date keys. */
    static String todayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /** The last snapshot the app pushed, or null if the app has never run since install. */
    static JSONObject readSnapshot(Context context) {
        synchronized (LOCK) {
            String raw = prefs(context).getString(KEY_SNAPSHOT, null);
            if (raw == null) return null;
            try {
                return new JSONObject(raw);
            } catch (JSONException e) {
                return null;
            }
        }
    }

    /** Pending widget taps, oldest first. Never null. */
    static JSONArray readActions(Context context) {
        synchronized (LOCK) {
            return readActionsLocked(context);
        }
    }

    private static JSONArray readActionsLocked(Context context) {
        String raw = prefs(context).getString(KEY_ACTIONS, null);
        if (raw == null) return new JSONArray();
        try {
            return new JSONArray(raw);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /**
     * Stores the app's snapshot and, in the same write, removes the queued taps the app has applied
     * (their ids are in ackIds). One write, so the widget never shows a tap twice or not at all.
     */
    static void setSnapshot(Context context, String json, Set<String> ackIds) throws JSONException {
        JSONObject parsed = new JSONObject(json); // rejects malformed input before anything is stored
        synchronized (LOCK) {
            SharedPreferences.Editor editor = prefs(context).edit();
            editor.putString(KEY_SNAPSHOT, parsed.toString());
            if (ackIds != null && !ackIds.isEmpty()) {
                JSONArray current = readActionsLocked(context);
                JSONArray kept = new JSONArray();
                for (int i = 0; i < current.length(); i++) {
                    JSONObject action = current.optJSONObject(i);
                    if (action != null && !ackIds.contains(action.optString("id"))) kept.put(action);
                }
                editor.putString(KEY_ACTIONS, kept.toString());
            }
            editor.commit();
        }
    }

    /** Queues "set this habit to done / not done on this date". A newer tap replaces an older one. */
    static void enqueueToggle(Context context, String habitId, String date, boolean done)
            throws JSONException {
        JSONObject action = newAction(TYPE_TOGGLE, date);
        action.put("habitId", habitId);
        action.put("done", done);
        enqueue(context, action);
    }

    /** Queues "add delta glasses on this date". */
    static void enqueueWater(Context context, String date, int delta) throws JSONException {
        JSONObject action = newAction(TYPE_WATER, date);
        action.put("delta", delta);
        enqueue(context, action);
    }

    private static JSONObject newAction(String type, String date) throws JSONException {
        JSONObject action = new JSONObject();
        action.put("id", UUID.randomUUID().toString());
        action.put("ts", System.currentTimeMillis());
        action.put("type", type);
        action.put("date", date);
        return action;
    }

    private static void enqueue(Context context, JSONObject action) {
        synchronized (LOCK) {
            JSONArray current = readActionsLocked(context);
            boolean toggle = TYPE_TOGGLE.equals(action.optString("type"));
            JSONArray next = new JSONArray();
            for (int i = 0; i < current.length(); i++) {
                JSONObject old = current.optJSONObject(i);
                if (old == null) continue;
                // Toggles are absolute ("set done"), so only the latest per habit and day matters.
                boolean superseded =
                    toggle
                        && TYPE_TOGGLE.equals(old.optString("type"))
                        && old.optString("habitId").equals(action.optString("habitId"))
                        && old.optString("date").equals(action.optString("date"));
                if (!superseded) next.put(old);
            }
            next.put(action);
            JSONArray capped = next;
            if (next.length() > MAX_ACTIONS) {
                capped = new JSONArray();
                for (int i = next.length() - MAX_ACTIONS; i < next.length(); i++) {
                    capped.put(next.opt(i));
                }
            }
            prefs(context).edit().putString(KEY_ACTIONS, capped.toString()).commit();
        }
    }
}
