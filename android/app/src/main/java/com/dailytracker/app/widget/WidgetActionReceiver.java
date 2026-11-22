package com.dailytracker.app.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Receives the widget's own taps (habit row, +1 water) and the midnight refresh. Not exported: only
 * PendingIntents this app created can reach it, so other apps cannot queue changes.
 *
 * A tap is queued for the app to apply (see WidgetBridgePlugin and src/app/widgetSync.ts) and the
 * widget is redrawn at once from snapshot plus queue, so it responds instantly even when the app is
 * not running. The date is read here, at tap time, never baked into the PendingIntent.
 */
public class WidgetActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        try {
            if (WidgetRenderer.ACTION_TOGGLE.equals(action)) {
                String habitId = intent.getStringExtra(WidgetRenderer.EXTRA_HABIT_ID);
                if (habitId == null || !habitIsInSnapshot(context, habitId)) return;
                boolean done = intent.getBooleanExtra(WidgetRenderer.EXTRA_DONE, true);
                WidgetStore.enqueueToggle(context, habitId, WidgetStore.todayKey(), done);
                afterQueued(context);
            } else if (WidgetRenderer.ACTION_WATER.equals(action)) {
                WidgetStore.enqueueWater(context, WidgetStore.todayKey(), 1);
                afterQueued(context);
            } else if (WidgetRenderer.ACTION_REFRESH.equals(action)) {
                WidgetRenderer.updateAll(context);
            }
        } catch (JSONException e) {
            // Could not build the action; leave the widget as it is.
        }
    }

    private static void afterQueued(Context context) {
        WidgetRenderer.updateAll(context);
        WidgetBridgePlugin.notifyActionQueued(); // no-op unless the app is running
    }

    /** Only habits the app listed can be toggled, whatever an intent claims. */
    private static boolean habitIsInSnapshot(Context context, String habitId) {
        JSONObject snapshot = WidgetStore.readSnapshot(context);
        if (snapshot == null) return false;
        JSONArray habits = snapshot.optJSONArray("habits");
        if (habits == null) return false;
        for (int i = 0; i < habits.length(); i++) {
            JSONObject h = habits.optJSONObject(i);
            if (h != null && habitId.equals(h.optString("id"))) return true;
        }
        return false;
    }
}
