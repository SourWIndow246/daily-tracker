package com.dailytracker.app.widget;

import android.app.PendingIntent;
import android.content.Context;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import com.dailytracker.app.R;

import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * The configurable "Daily" widget. Each placed instance shows the sections its owner chose, in the
 * order they chose (WidgetConfig). Habits and Water can be tapped; Spent, Medicines, Steps and Focus
 * are read-only and open the app.
 *
 * Every section is built into rows with a known height (in dp, a little pessimistic like the Habits
 * widget), and WidgetPlanner decides which rows fit the size, so a row is never cut: what does not fit
 * becomes "+N more" or a final "More" row. The numbers below mirror res/layout/widget_daily.xml and
 * widget_row_*.xml: keep them in step.
 */
final class DailyRenderer {
    // Sizes (dp) offered to the launcher on Android 12 and later. 110 is the smallest width and 50 the
    // smallest height the widget can be resized to.
    private static final int[] WIDTHS = {110, 200, 300};
    private static final int[] HEIGHTS = {50, 110, 180, 300};

    private static final int PAD_H = 12;
    private static final int PAD_V = 6;
    private static final int HEADER = 26;
    private static final int HEADER_MIN_HEIGHT = 120; // below this the date header makes way for content
    private static final int NARROW_BELOW_DP = 200;

    private static final int WATER_MIN = 36;
    private static final int HEADING = 22;
    private static final int NOTE_MIN = 28;
    private static final int MED_MIN = 32;
    private static final int STAT_MIN = 36;
    private static final int STAT_NARROW_MIN = 40;
    private static final int ROW_PAD = 8; // 4 above + 4 below, for rows that are not habit rows
    private static final int HABIT_ICON_AND_GAP = 24 + 10;
    private static final int MED_ICON_AND_GAPS = 20 + 8 + 8;
    private static final int MED_TIME_DP = 36;
    private static final int STAT_ICON_AND_GAPS = 20 + 8 + 8;
    private static final int WATER_BUTTON_NARROW = 36 + 4;
    private static final int WATER_BUTTON = 44 + 8 + 20 + 8;

    private DailyRenderer() {}

    /** A row (or heading) ready to add, with the height it needs. */
    private static final class Part {
        final RemoteViews view;
        final int heightDp;

        Part(RemoteViews view, int heightDp) {
            this.view = view;
            this.heightDp = heightDp;
        }
    }

    /** One section: an optional heading and its rows; `flexible` ones may be cut short. */
    private static final class Block {
        final Part heading;
        final boolean flexible;
        final List<Part> items = new ArrayList<>();

        Block(Part heading, boolean flexible) {
            this.heading = heading;
            this.flexible = flexible;
        }
    }

    static RemoteViews build(Context context, int widgetId, Bundle options) {
        final List<String> sections = WidgetConfig.load(context, widgetId);
        final WidgetModel model = WidgetRenderer.readModel(context);
        return WidgetRenderer.sized(
            context,
            options,
            WIDTHS,
            HEIGHTS,
            250,
            180,
            (w, h) -> render(context, sections, model, w, h));
    }

    private static RemoteViews render(
            Context context, List<String> sections, WidgetModel model, int widthDp, int heightDp) {
        float fs = WidgetRenderer.fontScale(context);
        boolean narrow = widthDp < NARROW_BELOW_DP;
        boolean showHeader = heightDp >= HEADER_MIN_HEIGHT;
        int textWidth = widthDp - 2 * PAD_H;
        PendingIntent open = WidgetRenderer.openApp(context, WidgetRenderer.URL_TODAY);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_daily);
        views.setOnClickPendingIntent(R.id.widget_header, open);
        views.setViewVisibility(R.id.widget_header, showHeader ? View.VISIBLE : View.GONE);
        if (showHeader) {
            views.setTextViewText(
                R.id.widget_date,
                new SimpleDateFormat(narrow ? "EEE d" : "EEE, d MMM", Locale.getDefault()).format(new Date()));
            int total = model.habits.size();
            boolean count = sections.contains(WidgetConfig.HABITS) && total > 0;
            views.setTextViewText(
                R.id.widget_count,
                count
                    ? context.getString(
                        narrow ? R.string.widget_count_narrow : R.string.widget_count_wide,
                        model.doneCount(),
                        total)
                    : "");
        }
        views.removeAllViews(R.id.widget_rows);

        if (!model.hasSnapshot) {
            views.addView(
                R.id.widget_rows,
                note(context, context.getString(R.string.widget_empty_nodata), textWidth, fs, open).view);
            return views;
        }

        List<Block> blocks = new ArrayList<>();
        for (String key : sections) {
            Block block = block(context, key, model, textWidth, narrow, fs, open);
            if (block != null) blocks.add(block);
        }

        int budget = heightDp - 2 * PAD_V - (showHeader ? HEADER : 0);
        int n = blocks.size();
        int[] heading = new int[n];
        int[][] items = new int[n][];
        boolean[] flexible = new boolean[n];
        for (int i = 0; i < n; i++) {
            Block b = blocks.get(i);
            heading[i] = b.heading == null ? 0 : b.heading.heightDp;
            items[i] = new int[b.items.size()];
            for (int k = 0; k < items[i].length; k++) items[i][k] = b.items.get(k).heightDp;
            flexible[i] = b.flexible;
        }
        int[] shown = WidgetPlanner.plan(heading, items, flexible, budget);

        for (int i = 0; i < n; i++) {
            if (shown[i] == WidgetPlanner.LEFT_OUT) continue;
            Block b = blocks.get(i);
            if (b.heading != null) views.addView(R.id.widget_rows, b.heading.view);
            for (int k = 0; k < shown[i]; k++) views.addView(R.id.widget_rows, b.items.get(k).view);
            int hidden = b.items.size() - shown[i];
            if (hidden > 0) {
                views.addView(
                    R.id.widget_rows,
                    note(context, context.getString(R.string.widget_more, hidden), textWidth, fs, open).view);
            }
        }
        if (WidgetPlanner.needsFooter(shown, budget)) {
            views.addView(
                R.id.widget_rows,
                note(context, context.getString(R.string.widget_more_footer), textWidth, fs, open).view);
        }
        return views;
    }

    private static Block block(
            Context context,
            String key,
            WidgetModel model,
            int textWidth,
            boolean narrow,
            float fs,
            PendingIntent open) {
        switch (key) {
            case WidgetConfig.HABITS:
                return habitsBlock(context, model, textWidth, fs, open);
            case WidgetConfig.WATER:
                return waterBlock(context, model, textWidth, narrow, fs, open);
            case WidgetConfig.SPENT:
                if (!model.hasV2()) return updateBlock(context, textWidth, fs, open);
                return statBlock(
                    context,
                    context.getString(R.string.widget_spent_label),
                    model.spentText,
                    context.getString(R.string.widget_spent_cd, model.spentText),
                    R.drawable.ic_widget_spent,
                    WidgetRenderer.URL_MONEY,
                    textWidth,
                    narrow,
                    fs);
            case WidgetConfig.MEDS:
                return medsBlock(context, model, textWidth, fs, open);
            case WidgetConfig.STEPS:
                if (!model.hasV2()) return updateBlock(context, textWidth, fs, open);
                String steps = stepsText(context, model);
                return statBlock(
                    context,
                    context.getString(R.string.widget_steps_label),
                    steps,
                    context.getString(R.string.widget_steps_cd, steps),
                    R.drawable.ic_widget_steps,
                    WidgetRenderer.URL_TODAY,
                    textWidth,
                    narrow,
                    fs);
            case WidgetConfig.FOCUS:
                if (!model.hasV2()) return updateBlock(context, textWidth, fs, open);
                String focus = focusText(context, model.focusMinutes);
                return statBlock(
                    context,
                    context.getString(R.string.widget_focus_label),
                    focus,
                    context.getString(R.string.widget_focus_cd, focus),
                    R.drawable.ic_widget_focus,
                    WidgetRenderer.URL_TODAY,
                    textWidth,
                    narrow,
                    fs);
            default:
                return null;
        }
    }

    // ---- Sections ---------------------------------------------------------------------------------

    private static Block habitsBlock(
            Context context, WidgetModel model, int textWidth, float fs, PendingIntent open) {
        if (model.habits.isEmpty()) {
            Block block = new Block(null, false);
            block.items.add(note(context, context.getString(R.string.widget_empty_nohabits), textWidth, fs, open));
            return block;
        }
        // Open habits first, so the ones still to do are the last to be pushed into "+N more".
        List<WidgetModel.Habit> ordered = new ArrayList<>();
        for (WidgetModel.Habit h : model.habits) if (!h.done) ordered.add(h);
        for (WidgetModel.Habit h : model.habits) if (h.done) ordered.add(h);
        int charsPerLine = Math.max(8, (int) ((textWidth - HABIT_ICON_AND_GAP) / (WidgetRenderer.CHAR_DP * fs)));
        Block block = new Block(null, true);
        for (WidgetModel.Habit h : ordered) {
            block.items.add(
                new Part(
                    WidgetRenderer.habitRow(context, h),
                    WidgetRenderer.habitRowHeight(h.name, charsPerLine, fs)));
        }
        return block;
    }

    private static Block waterBlock(
            Context context,
            WidgetModel model,
            int textWidth,
            boolean narrow,
            float fs,
            PendingIntent open) {
        RemoteViews row =
            new RemoteViews(
                context.getPackageName(), narrow ? R.layout.widget_row_water_narrow : R.layout.widget_row_water);
        String text =
            context.getString(
                narrow ? R.string.widget_water_narrow : R.string.widget_water_wide, model.glasses, model.goal);
        row.setTextViewText(R.id.widget_water_text, text);
        row.setContentDescription(
            R.id.widget_row_water, context.getString(R.string.widget_water_cd, model.glasses, model.goal));
        row.setOnClickPendingIntent(R.id.widget_row_water, open);
        row.setOnClickPendingIntent(R.id.widget_water_add, WidgetRenderer.waterIntent(context));
        int free = textWidth - (narrow ? WATER_BUTTON_NARROW : WATER_BUTTON);
        int height = rowHeight(text, free, WidgetRenderer.CHAR_DP, WidgetRenderer.LINE_DP, fs, WATER_MIN);
        Block block = new Block(null, false);
        block.items.add(new Part(row, height));
        return block;
    }

    /** Spent, Steps and Focus: a label and a value. Opens the app at `url`. */
    private static Block statBlock(
            Context context,
            String label,
            String value,
            String description,
            int iconRes,
            String url,
            int textWidth,
            boolean narrow,
            float fs) {
        RemoteViews row =
            new RemoteViews(
                context.getPackageName(), narrow ? R.layout.widget_row_stat_narrow : R.layout.widget_row_stat);
        row.setTextViewText(R.id.widget_stat_label, label);
        row.setTextViewText(R.id.widget_stat_value, value);
        row.setContentDescription(R.id.widget_row_stat, description);
        row.setOnClickPendingIntent(R.id.widget_row_stat, WidgetRenderer.openApp(context, url));
        int height;
        if (narrow) {
            // Label above value, no icon: 11sp label lines (about 14dp) and 15sp bold value lines (20dp).
            int labelLines = WidgetRenderer.estimateLines(label, charsFor(textWidth, 6.2f, fs));
            int valueLines = WidgetRenderer.estimateLines(value, charsFor(textWidth, 8.4f, fs));
            height = Math.max(STAT_NARROW_MIN, Math.round((labelLines * 14f + valueLines * 20f) * fs) + ROW_PAD);
        } else {
            row.setImageViewResource(R.id.widget_stat_icon, iconRes);
            // Icon, label (takes what the value leaves), value on the right.
            float valueDp = value.length() * 8.6f * fs + 8;
            int free = textWidth - STAT_ICON_AND_GAPS - (int) valueDp;
            height = rowHeight(label, free, WidgetRenderer.CHAR_DP, WidgetRenderer.LINE_DP, fs, STAT_MIN);
        }
        Block block = new Block(null, false);
        block.items.add(new Part(row, height));
        return block;
    }

    private static Block medsBlock(
            Context context, WidgetModel model, int textWidth, float fs, PendingIntent open) {
        RemoteViews headingView =
            new RemoteViews(context.getPackageName(), R.layout.widget_row_heading);
        headingView.setTextViewText(R.id.widget_row_heading, context.getString(R.string.widget_meds_heading));
        headingView.setOnClickPendingIntent(R.id.widget_row_heading, WidgetRenderer.openApp(context, WidgetRenderer.URL_MEDS));
        Part heading = new Part(headingView, HEADING);

        if (!model.hasV2() || model.meds.isEmpty()) {
            Block block = new Block(heading, false);
            int message = model.hasV2() ? R.string.widget_empty_nomeds : R.string.widget_empty_update;
            block.items.add(note(context, context.getString(message), textWidth, fs, open));
            return block;
        }
        PendingIntent openMeds = WidgetRenderer.openApp(context, WidgetRenderer.URL_MEDS);
        int free = textWidth - MED_ICON_AND_GAPS - Math.round(MED_TIME_DP * fs);
        Block block = new Block(heading, true);
        for (WidgetModel.Med m : model.meds) {
            RemoteViews row =
                new RemoteViews(
                    context.getPackageName(), m.taken ? R.layout.widget_row_med_done : R.layout.widget_row_med_todo);
            String time = shortTime(m.time);
            row.setTextViewText(R.id.widget_med_name, m.taken ? WidgetRenderer.struck(m.name) : m.name);
            row.setTextViewText(R.id.widget_med_time, time);
            row.setContentDescription(
                R.id.widget_row_med,
                context.getString(m.taken ? R.string.widget_med_cd_taken : R.string.widget_med_cd_due, m.name, time));
            row.setOnClickPendingIntent(R.id.widget_row_med, openMeds);
            block.items.add(
                new Part(row, rowHeight(m.name, free, WidgetRenderer.CHAR_DP, WidgetRenderer.LINE_DP, fs, MED_MIN)));
        }
        return block;
    }

    /** Shown in place of a read-only section while the snapshot is from an older version of the app. */
    private static Block updateBlock(Context context, int textWidth, float fs, PendingIntent open) {
        Block block = new Block(null, false);
        block.items.add(note(context, context.getString(R.string.widget_empty_update), textWidth, fs, open));
        return block;
    }

    // ---- Helpers ----------------------------------------------------------------------------------

    /** A line of accent text that opens the app: "+N more", "More" and the empty messages. */
    private static Part note(Context context, String text, int textWidth, float fs, PendingIntent open) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row_note);
        row.setTextViewText(R.id.widget_row_note, text);
        row.setOnClickPendingIntent(R.id.widget_row_note, open);
        return new Part(
            row, rowHeight(text, textWidth, WidgetRenderer.CHAR_DP, 17f, fs, NOTE_MIN));
    }

    /** Characters of a given width (dp) that fit one line. */
    private static int charsFor(int widthDp, float charDp, float fs) {
        return Math.max(4, (int) (widthDp / (charDp * fs)));
    }

    /** Height of a row whose text wraps in widthDp: its lines, plus padding, never under minDp. */
    private static int rowHeight(String text, int widthDp, float charDp, float lineDp, float fs, int minDp) {
        int lines = WidgetRenderer.estimateLines(text, charsFor(widthDp, charDp, fs));
        return Math.max(minDp, Math.round(lines * lineDp * fs) + ROW_PAD);
    }

    /** "09:00" becomes "9:00", as the app shows dose times. */
    static String shortTime(String time) {
        if (time.length() > 1 && time.charAt(0) == '0') return time.substring(1);
        return time;
    }

    private static String stepsText(Context context, WidgetModel model) {
        NumberFormat nf = NumberFormat.getIntegerInstance(new Locale("en", "IN"));
        String count = nf.format(model.steps);
        if (model.stepsGoal <= 0) return count;
        return context.getString(R.string.widget_steps_value, count, nf.format(model.stepsGoal));
    }

    private static String focusText(Context context, int minutes) {
        int hours = minutes / 60;
        int rest = minutes % 60;
        if (hours == 0) return context.getString(R.string.widget_focus_min, rest);
        if (rest == 0) return context.getString(R.string.widget_focus_h, hours);
        return context.getString(R.string.widget_focus_hm, hours, rest);
    }
}
