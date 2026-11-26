package com.dailytracker.app.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StrikethroughSpan;
import android.util.SizeF;
import android.widget.RemoteViews;

import com.dailytracker.app.MainActivity;
import com.dailytracker.app.R;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Shared widget plumbing plus the Habits ("Today") widget: builds RemoteViews from the stored snapshot
 * plus pending taps, and works out how many whole habit rows fit. A habit name wraps over as many
 * lines as it needs and is never shortened; when the rows do not all fit, the ones that do are shown
 * in full followed by "+N more".
 *
 * Sizes: on Android 12 and later a widget hands the launcher one RemoteViews per size (see sized), and
 * the launcher picks the one that fits. Before that, the sizes the launcher reports are used.
 *
 * The other widgets are DailyRenderer (the configurable one) and SmallWidgetRenderer (water, spent).
 */
final class WidgetRenderer {
    static final String ACTION_TOGGLE = "com.dailytracker.app.widget.TOGGLE";
    static final String ACTION_WATER = "com.dailytracker.app.widget.WATER";
    static final String ACTION_REFRESH = "com.dailytracker.app.widget.REFRESH";
    static final String EXTRA_HABIT_ID = "habitId";
    static final String EXTRA_DONE = "done";

    /** Which widget an appWidgetId belongs to: the index into PROVIDERS. */
    static final int KIND_HABITS = 0;
    static final int KIND_DAILY = 1;
    static final int KIND_WATER = 2;
    static final int KIND_SPENT = 3;

    /** Every provider class, in KIND order. Add new widgets here so they are all redrawn together. */
    private static final Class<?>[] PROVIDERS = {
        TodayWidgetProvider.class,
        DailyWidgetProvider.class,
        WaterWidgetProvider.class,
        SpentWidgetProvider.class
    };

    /** Where a tap opens the app. Routes are handled in src/app/shortcuts.ts. */
    static final String URL_TODAY = "dailytracker://open/today";
    static final String URL_MONEY = "dailytracker://open/money";
    static final String URL_MEDS = "dailytracker://open/meds";

    // Sizes (dp) of the RemoteViews offered to the launcher on Android 12 and later: the launcher uses
    // the biggest one that fits the widget. Habits needs at least 110 x 110 (its minimum size).
    private static final int[] HABIT_WIDTHS = {110, 200, 300};
    private static final int[] HABIT_HEIGHTS = {110, 180, 300};

    // Metrics in dp. They mirror res/layout/widget_today.xml and widget_row_*.xml: keep in step.
    private static final int PAD_H = 12;
    private static final int PAD_V = 8;
    private static final int HEADER = 26;
    private static final int WATER = 40;
    private static final int MORE = 28;
    private static final int ROW_MIN = 40;
    private static final int ROW_PAD = 12; // 6 above + 6 below
    private static final int ICON_AND_GAP = 24 + 10;
    // Estimates for 14sp text. Deliberately a little pessimistic: too few rows costs a "+N more",
    // too many would clip a row, which is worse.
    static final float LINE_DP = 18f;
    static final float CHAR_DP = 7.8f;
    private static final int NARROW_BELOW_DP = 200;

    private WidgetRenderer() {}

    /** Builds a widget's RemoteViews for one size. */
    interface SizedBuilder {
        RemoteViews build(int widthDp, int heightDp);
    }

    /**
     * Android 12 and later: one RemoteViews per size in widths x heights, so the launcher always
     * shows the layout made for the size the widget really has. Earlier versions: one RemoteViews
     * for the size the launcher reports (the narrower width; the shorter height whenever unsure).
     */
    static RemoteViews sized(
            Context context,
            Bundle options,
            int[] widths,
            int[] heights,
            int defaultWidthDp,
            int defaultHeightDp,
            SizedBuilder builder) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> map = new HashMap<>();
            for (int w : widths) {
                for (int h : heights) {
                    map.put(new SizeF(w, h), builder.build(w, h));
                }
            }
            return new RemoteViews(map);
        }
        int widthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, defaultWidthDp);
        boolean portrait =
            context.getResources().getConfiguration().orientation == Configuration.ORIENTATION_PORTRAIT;
        int heightDp =
            portrait
                ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, defaultHeightDp)
                : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, defaultHeightDp);
        return builder.build(widthDp, heightDp);
    }

    static float fontScale(Context context) {
        return Math.max(1f, context.getResources().getConfiguration().fontScale);
    }

    static WidgetModel readModel(Context context) {
        return WidgetModel.build(
            WidgetStore.readSnapshot(context), WidgetStore.readActions(context), WidgetStore.todayKey());
    }

    /** Re-renders every placed instance of every widget. */
    static void updateAll(Context context) {
        Context app = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        int total = 0;
        for (int kind = 0; kind < PROVIDERS.length; kind++) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(app, PROVIDERS[kind]));
            total += ids.length;
            for (int id : ids) update(app, manager, id, kind);
        }
        if (total > 0) scheduleMidnightRefresh(app);
    }

    /** True while at least one widget of any kind is on a home screen. */
    static boolean anyPlaced(Context context) {
        Context app = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        for (Class<?> provider : PROVIDERS) {
            if (manager.getAppWidgetIds(new ComponentName(app, provider)).length > 0) return true;
        }
        return false;
    }

    static void update(Context context, AppWidgetManager manager, int widgetId, int kind) {
        try {
            Bundle options = manager.getAppWidgetOptions(widgetId);
            if (options == null) options = new Bundle();
            RemoteViews views;
            if (kind == KIND_DAILY) {
                views = DailyRenderer.build(context, widgetId, options);
            } else if (kind == KIND_WATER) {
                views = SmallWidgetRenderer.buildWater(context, options);
            } else if (kind == KIND_SPENT) {
                views = SmallWidgetRenderer.buildSpent(context, options);
            } else {
                views = buildHabits(context, options);
            }
            manager.updateAppWidget(widgetId, views);
        } catch (RuntimeException e) {
            // One widget that cannot be drawn must not stop the others (or crash the app).
        }
    }

    // ---- Habits ("Today") widget ------------------------------------------------------------------

    static RemoteViews buildHabits(Context context, Bundle options) {
        final WidgetModel model = readModel(context);
        return sized(
            context,
            options,
            HABIT_WIDTHS,
            HABIT_HEIGHTS,
            250,
            180,
            (w, h) -> renderHabits(context, model, w, h));
    }

    private static RemoteViews renderHabits(
            Context context, WidgetModel model, int widthDp, int heightDp) {
        float fontScale = fontScale(context);
        boolean narrow = widthDp < NARROW_BELOW_DP;

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        PendingIntent open = openApp(context, URL_TODAY);
        views.setOnClickPendingIntent(R.id.widget_header, open);

        // Header: today's real date (not the snapshot's) and the count.
        views.setTextViewText(
            R.id.widget_date,
            new SimpleDateFormat(narrow ? "EEE d" : "EEE, d MMM", Locale.getDefault()).format(new Date()));
        int total = model.habits.size();
        views.setTextViewText(
            R.id.widget_count,
            total == 0
                ? ""
                : context.getString(
                    narrow ? R.string.widget_count_narrow : R.string.widget_count_wide,
                    model.doneCount(),
                    total));

        views.removeAllViews(R.id.widget_rows);
        boolean showWater = model.hasSnapshot;
        views.setViewVisibility(R.id.widget_water, showWater ? android.view.View.VISIBLE : android.view.View.GONE);

        if (!model.hasSnapshot) {
            addMessage(context, views, R.string.widget_empty_nodata, null, open);
        } else if (model.habits.isEmpty()) {
            addMessage(context, views, R.string.widget_empty_nohabits, null, open);
        } else {
            addHabitRows(context, views, model, open, widthDp, heightDp, fontScale, showWater);
        }

        if (showWater) {
            String text =
                context.getString(
                    narrow ? R.string.widget_water_narrow : R.string.widget_water_wide,
                    model.glasses,
                    model.goal);
            views.setTextViewText(R.id.widget_water_text, text);
            views.setContentDescription(
                R.id.widget_water,
                context.getString(R.string.widget_water_cd, model.glasses, model.goal));
            views.setOnClickPendingIntent(R.id.widget_water_add, waterIntent(context));
        }
        return views;
    }

    private static void addHabitRows(
            Context context,
            RemoteViews views,
            WidgetModel model,
            PendingIntent open,
            int widthDp,
            int heightDp,
            float fontScale,
            boolean showWater) {
        // Open habits first, so the ones still to do are the last to be pushed into "+N more".
        List<WidgetModel.Habit> ordered = new ArrayList<>();
        for (WidgetModel.Habit h : model.habits) if (!h.done) ordered.add(h);
        for (WidgetModel.Habit h : model.habits) if (h.done) ordered.add(h);

        int budget = heightDp - 2 * PAD_V - HEADER - (showWater ? WATER : 0);
        int textWidth = widthDp - 2 * PAD_H - ICON_AND_GAP;
        int charsPerLine = Math.max(8, (int) (textWidth / (CHAR_DP * fontScale)));
        List<String> names = new ArrayList<>();
        for (WidgetModel.Habit h : ordered) names.add(h.name);
        int shown = visibleCount(names, charsPerLine, fontScale, budget);

        for (int i = 0; i < shown; i++) {
            WidgetModel.Habit h = ordered.get(i);
            views.addView(R.id.widget_rows, habitRow(context, h));
        }
        int hidden = ordered.size() - shown;
        if (hidden > 0 && budget >= MORE) {
            addMessage(context, views, R.string.widget_more, hidden, open);
        }
    }

    /** One tickable habit row (shared with the Daily widget). */
    static RemoteViews habitRow(Context context, WidgetModel.Habit h) {
        RemoteViews row =
            new RemoteViews(
                context.getPackageName(), h.done ? R.layout.widget_row_done : R.layout.widget_row_todo);
        row.setTextViewText(R.id.widget_row_name, h.done ? struck(h.name) : h.name);
        row.setContentDescription(
            R.id.widget_row,
            context.getString(h.done ? R.string.widget_row_cd_done : R.string.widget_row_cd_todo, h.name));
        row.setOnClickPendingIntent(R.id.widget_row, toggleIntent(context, h.id, !h.done));
        return row;
    }

    /** The "+N more" row and the empty messages: one line of accent text that opens the app. */
    private static void addMessage(
            Context context, RemoteViews views, int stringId, Integer count, PendingIntent open) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row_more);
        row.setTextViewText(
            R.id.widget_row_more, count == null ? context.getString(stringId) : context.getString(stringId, count));
        row.setOnClickPendingIntent(R.id.widget_row_more, open);
        views.addView(R.id.widget_rows, row);
    }

    /**
     * How many of the rows, in order, fit whole into budgetDp. If all of them fit, all; otherwise as
     * many as fit alongside the "+N more" row.
     */
    static int visibleCount(List<String> names, int charsPerLine, float fontScale, int budgetDp) {
        int[] heights = new int[names.size()];
        int total = 0;
        for (int i = 0; i < heights.length; i++) {
            heights[i] = habitRowHeight(names.get(i), charsPerLine, fontScale);
            total += heights[i];
        }
        if (total <= budgetDp) return heights.length;
        int room = budgetDp - MORE;
        int used = 0;
        int count = 0;
        for (int h : heights) {
            if (used + h > room) break;
            used += h;
            count++;
        }
        return count;
    }

    /** Height in dp of one habit row whose name wraps over as many lines as it needs. */
    static int habitRowHeight(String name, int charsPerLine, float fontScale) {
        int lines = estimateLines(name, charsPerLine);
        return Math.max(ROW_MIN, Math.round(lines * LINE_DP * fontScale) + ROW_PAD);
    }

    /** Greedy word wrap into lines of at most charsPerLine characters; over-long words are broken. */
    static int estimateLines(String text, int charsPerLine) {
        int lines = 1;
        int col = 0;
        for (String word : text.trim().split("\\s+")) {
            int len = word.length();
            if (len > charsPerLine) {
                if (col > 0) lines++;
                int extra = (len - 1) / charsPerLine;
                lines += extra;
                col = len - extra * charsPerLine;
                continue;
            }
            int need = col == 0 ? len : col + 1 + len;
            if (need <= charsPerLine) {
                col = need;
            } else {
                lines++;
                col = len;
            }
        }
        return lines;
    }

    static CharSequence struck(String text) {
        SpannableString s = new SpannableString(text);
        s.setSpan(new StrikethroughSpan(), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return s;
    }

    // ---- PendingIntents -------------------------------------------------------------------------

    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    /** Opens the app on the route of `url` (see src/app/shortcuts.ts; unknown routes mean Today). */
    static PendingIntent openApp(Context context, String url) {
        Intent intent =
            new Intent(Intent.ACTION_VIEW, Uri.parse(url))
                .setClass(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        // Each url is its own PendingIntent because the data differs (extras do not count).
        return PendingIntent.getActivity(context, 0, intent, FLAGS);
    }

    /** Sets the habit to `done` (an absolute target, so a double tap cannot flip it back). */
    static PendingIntent toggleIntent(Context context, String habitId, boolean done) {
        Intent intent =
            new Intent(context, WidgetActionReceiver.class)
                .setAction(ACTION_TOGGLE)
                // Different data makes each habit and target its own PendingIntent (extras do not count).
                .setData(Uri.parse("dailywidget://toggle/" + Uri.encode(habitId) + "/" + done))
                .putExtra(EXTRA_HABIT_ID, habitId)
                .putExtra(EXTRA_DONE, done);
        return PendingIntent.getBroadcast(context, 0, intent, FLAGS);
    }

    static PendingIntent waterIntent(Context context) {
        Intent intent =
            new Intent(context, WidgetActionReceiver.class)
                .setAction(ACTION_WATER)
                .setData(Uri.parse("dailywidget://water"));
        return PendingIntent.getBroadcast(context, 0, intent, FLAGS);
    }

    // ---- Midnight -------------------------------------------------------------------------------

    private static PendingIntent refreshIntent(Context context) {
        Intent intent =
            new Intent(context, WidgetActionReceiver.class)
                .setAction(ACTION_REFRESH)
                .setData(Uri.parse("dailywidget://refresh"));
        return PendingIntent.getBroadcast(context, 1, intent, FLAGS);
    }

    /**
     * One inexact alarm just after the next local midnight so the date and the "today" state roll over
     * even if the phone has not been touched. The refresh re-arms the next one. Inexact needs no
     * special permission; the hourly updatePeriodMillis is the backstop if an alarm is lost.
     */
    static void scheduleMidnightRefresh(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar next = Calendar.getInstance();
        next.add(Calendar.DAY_OF_YEAR, 1);
        next.set(Calendar.HOUR_OF_DAY, 0);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 5);
        next.set(Calendar.MILLISECOND, 0);
        alarms.set(AlarmManager.RTC, next.getTimeInMillis(), refreshIntent(context));
    }

    static void cancelMidnightRefresh(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(refreshIntent(context));
    }
}
