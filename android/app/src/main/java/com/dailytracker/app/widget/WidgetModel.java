package com.dailytracker.app.widget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * What the widget shows right now: the app's last snapshot with the not-yet-applied widget taps
 * replayed on top. Pure data, built fresh on every render, so nothing optimistic is ever stored and
 * there is no state to get out of step with the app.
 */
final class WidgetModel {
    static final class Habit {
        final String id;
        final String name;
        boolean done;

        Habit(String id, String name, boolean done) {
            this.id = id;
            this.name = name;
            this.done = done;
        }
    }

    final boolean hasSnapshot;
    final List<Habit> habits;
    final int glasses;
    final int goal;

    private WidgetModel(boolean hasSnapshot, List<Habit> habits, int glasses, int goal) {
        this.hasSnapshot = hasSnapshot;
        this.habits = habits;
        this.glasses = glasses;
        this.goal = goal;
    }

    int doneCount() {
        int n = 0;
        for (Habit h : habits) if (h.done) n++;
        return n;
    }

    /**
     * @param snapshot the app's last snapshot, or null
     * @param actions  taps queued since, oldest first
     * @param today    the real local date, YYYY-MM-DD
     *
     * A snapshot from an earlier day still lists the right habits, but its ticks and water belong to
     * that day, so they show as unticked and 0. Taps are replayed only when they are for today.
     */
    static WidgetModel build(JSONObject snapshot, JSONArray actions, String today) {
        List<Habit> habits = new ArrayList<>();
        int glasses = 0;
        int goal = 8;
        boolean has = snapshot != null;
        if (has) {
            boolean sameDay = today.equals(snapshot.optString("date"));
            JSONArray list = snapshot.optJSONArray("habits");
            if (list != null) {
                for (int i = 0; i < list.length(); i++) {
                    JSONObject h = list.optJSONObject(i);
                    if (h == null) continue;
                    String id = h.optString("id");
                    String name = h.optString("name");
                    if (id.isEmpty() || name.isEmpty()) continue;
                    habits.add(new Habit(id, name, sameDay && h.optBoolean("done", false)));
                }
            }
            JSONObject water = snapshot.optJSONObject("water");
            if (water != null) {
                if (sameDay) glasses = Math.max(0, water.optInt("glasses", 0));
                goal = Math.max(1, water.optInt("goal", 8));
            }
        }
        if (actions != null) {
            for (int i = 0; i < actions.length(); i++) {
                JSONObject a = actions.optJSONObject(i);
                if (a == null || !today.equals(a.optString("date"))) continue;
                String type = a.optString("type");
                if (WidgetStore.TYPE_TOGGLE.equals(type)) {
                    String id = a.optString("habitId");
                    for (Habit h : habits) {
                        if (h.id.equals(id)) h.done = a.optBoolean("done", false);
                    }
                } else if (WidgetStore.TYPE_WATER.equals(type)) {
                    glasses = Math.max(0, glasses + a.optInt("delta", 0));
                }
            }
        }
        return new WidgetModel(has, habits, glasses, goal);
    }
}
