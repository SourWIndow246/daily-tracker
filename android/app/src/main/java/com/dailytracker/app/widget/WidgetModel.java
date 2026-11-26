package com.dailytracker.app.widget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * What the widgets show right now: the app's last snapshot with the not-yet-applied widget taps
 * replayed on top. Pure data, built fresh on every render, so nothing optimistic is ever stored and
 * there is no state to get out of step with the app.
 *
 * Snapshot v1 has habits and water; v2 adds spent, meds, steps and focus (see src/app/widgetSync.ts).
 * A v1 snapshot (the app has not run since the widget was updated) leaves those at zero and
 * hasV2() false, so a widget can ask the person to open the app instead of showing a wrong 0.
 */
final class WidgetModel {
    /** The rupee sign (U+20B9) followed by 0, written as an escape so the file stays plain ASCII. */
    static final String NO_SPENT = "₹0";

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

    /** One medicine dose due today. Read-only on the widget. */
    static final class Med {
        final String name;
        final String time; // HH:mm
        final boolean taken;

        Med(String name, String time, boolean taken) {
            this.name = name;
            this.time = time;
            this.taken = taken;
        }
    }

    final boolean hasSnapshot;
    final int version;
    final List<Habit> habits;
    final int glasses;
    final int goal;
    final String spentText;
    final List<Med> meds;
    final int steps;
    final int stepsGoal;
    final int focusMinutes;

    private WidgetModel(
            boolean hasSnapshot,
            int version,
            List<Habit> habits,
            int glasses,
            int goal,
            String spentText,
            List<Med> meds,
            int steps,
            int stepsGoal,
            int focusMinutes) {
        this.hasSnapshot = hasSnapshot;
        this.version = version;
        this.habits = habits;
        this.glasses = glasses;
        this.goal = goal;
        this.spentText = spentText;
        this.meds = meds;
        this.steps = steps;
        this.stepsGoal = stepsGoal;
        this.focusMinutes = focusMinutes;
    }

    int doneCount() {
        int n = 0;
        for (Habit h : habits) if (h.done) n++;
        return n;
    }

    /** True when the snapshot carries spent, meds, steps and focus. */
    boolean hasV2() {
        return hasSnapshot && version >= 2;
    }

    /**
     * @param snapshot the app's last snapshot, or null
     * @param actions  taps queued since, oldest first
     * @param today    the real local date, YYYY-MM-DD
     *
     * A snapshot from an earlier day still lists the right habits and doses, but its ticks, water,
     * spending, steps and focus belong to that day, so they show as unticked and 0. Taps are
     * replayed only when they are for today.
     */
    static WidgetModel build(JSONObject snapshot, JSONArray actions, String today) {
        List<Habit> habits = new ArrayList<>();
        List<Med> meds = new ArrayList<>();
        int glasses = 0;
        int goal = 8;
        int version = 0;
        String spentText = NO_SPENT;
        int steps = 0;
        int stepsGoal = 0;
        int focusMinutes = 0;
        boolean has = snapshot != null;
        if (has) {
            version = snapshot.optInt("v", 1);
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
            JSONObject spent = snapshot.optJSONObject("spent");
            if (spent != null && sameDay) {
                String text = spent.optString("text");
                if (!text.isEmpty()) spentText = text;
            }
            JSONArray doses = snapshot.optJSONArray("meds");
            if (doses != null) {
                for (int i = 0; i < doses.length(); i++) {
                    JSONObject m = doses.optJSONObject(i);
                    if (m == null) continue;
                    String name = m.optString("name");
                    if (name.isEmpty()) continue;
                    meds.add(new Med(name, m.optString("time"), sameDay && m.optBoolean("taken", false)));
                }
            }
            JSONObject stepsObj = snapshot.optJSONObject("steps");
            if (stepsObj != null) {
                if (sameDay) steps = Math.max(0, stepsObj.optInt("count", 0));
                stepsGoal = Math.max(0, stepsObj.optInt("goal", 0));
            }
            JSONObject focus = snapshot.optJSONObject("focus");
            if (focus != null && sameDay) focusMinutes = Math.max(0, focus.optInt("minutes", 0));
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
        return new WidgetModel(
            has, version, habits, glasses, goal, spentText, meds, steps, stepsGoal, focusMinutes);
    }
}
