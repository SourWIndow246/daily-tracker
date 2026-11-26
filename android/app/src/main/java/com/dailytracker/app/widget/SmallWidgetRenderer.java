package com.dailytracker.app.widget;

import android.app.PendingIntent;
import android.content.Context;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.RemoteViews;

import com.dailytracker.app.R;

/**
 * The single-purpose widgets: Water (count and a big +1) and Spent today (the amount). Each has a
 * compact, a wide and a large layout; which one is used depends on the size, and on Android 12 and
 * later the launcher picks it from the sizes offered here (WidgetRenderer.sized).
 *
 * Text is never cut: the amount shrinks (down to a floor) to fit its width, and anything longer
 * wraps rather than being clipped.
 */
final class SmallWidgetRenderer {
    // Sizes (dp) offered on Android 12 and later. Water goes down to one cell (compact layout).
    private static final int[] WATER_WIDTHS = {50, 110};
    private static final int[] WATER_HEIGHTS = {50, 160};
    private static final int[] SPENT_WIDTHS = {110, 180, 300};
    private static final int[] SPENT_HEIGHTS = {50, 160};

    /** Below this width the water widget is one cell: a vertical count with a small +1 under it. */
    private static final int WATER_COMPACT_BELOW_DP = 110;
    /** From this height both widgets use their large layout. */
    private static final int LARGE_FROM_DP = 150;

    /** Horizontal padding of the spent layouts (10dp each side). */
    private static final int SPENT_PAD_H = 10;

    private SmallWidgetRenderer() {}

    // ---- Water ------------------------------------------------------------------------------------

    static RemoteViews buildWater(Context context, Bundle options) {
        final WidgetModel model = WidgetRenderer.readModel(context);
        return WidgetRenderer.sized(
            context,
            options,
            WATER_WIDTHS,
            WATER_HEIGHTS,
            110,
            57,
            (w, h) -> renderWater(context, model, w, h));
    }

    private static RemoteViews renderWater(Context context, WidgetModel model, int widthDp, int heightDp) {
        PendingIntent open = WidgetRenderer.openApp(context, WidgetRenderer.URL_TODAY);
        RemoteViews views;
        if (widthDp < WATER_COMPACT_BELOW_DP) {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_water_compact);
            views.setTextViewText(
                R.id.widget_water_value,
                context.getString(R.string.widget_water_narrow, model.glasses, model.goal));
        } else if (heightDp >= LARGE_FROM_DP) {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_water_large);
            views.setTextViewText(R.id.widget_water_value, String.valueOf(model.glasses));
            views.setTextViewText(
                R.id.widget_water_sub, context.getString(R.string.widget_water_of, model.goal));
        } else {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_water_wide);
            views.setTextViewText(
                R.id.widget_water_value,
                context.getString(R.string.widget_water_wide, model.glasses, model.goal));
        }
        views.setOnClickPendingIntent(android.R.id.background, open);
        views.setContentDescription(
            R.id.widget_water_value, context.getString(R.string.widget_water_cd, model.glasses, model.goal));
        views.setOnClickPendingIntent(R.id.widget_water_add, WidgetRenderer.waterIntent(context));
        return views;
    }

    // ---- Spent today ------------------------------------------------------------------------------

    static RemoteViews buildSpent(Context context, Bundle options) {
        final WidgetModel model = WidgetRenderer.readModel(context);
        return WidgetRenderer.sized(
            context,
            options,
            SPENT_WIDTHS,
            SPENT_HEIGHTS,
            110,
            57,
            (w, h) -> renderSpent(context, model, w, h));
    }

    private static RemoteViews renderSpent(Context context, WidgetModel model, int widthDp, int heightDp) {
        boolean large = heightDp >= LARGE_FROM_DP;
        RemoteViews views =
            new RemoteViews(context.getPackageName(), large ? R.layout.widget_spent_large : R.layout.widget_spent_wide);
        // Until the app has sent a v2 snapshot the amount is unknown: a dash, not a wrong zero.
        String amount = model.hasV2() ? model.spentText : "—";
        views.setTextViewText(R.id.widget_spent_value, amount);
        views.setTextViewTextSize(
            R.id.widget_spent_value,
            TypedValue.COMPLEX_UNIT_SP,
            fitSp(amount, widthDp - 2 * SPENT_PAD_H, large ? 36f : 22f, 14f, WidgetRenderer.fontScale(context)));
        views.setContentDescription(
            android.R.id.background, context.getString(R.string.widget_spent_cd, amount));
        views.setOnClickPendingIntent(
            android.R.id.background, WidgetRenderer.openApp(context, WidgetRenderer.URL_MONEY));
        return views;
    }

    /**
     * The largest text size, at most maxSp and at least minSp, at which `text` should fit in
     * widthDp on one line. Digits and the rupee sign average a little over half an em.
     */
    static float fitSp(String text, int widthDp, float maxSp, float minSp, float fontScale) {
        int length = Math.max(1, text.length());
        float fit = widthDp / (length * 0.62f * fontScale);
        return Math.max(minSp, Math.min(maxSp, fit));
    }
}
