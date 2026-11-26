package com.dailytracker.app.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/**
 * What every Daily home-screen widget does the same way. The system calls this for placing, resizing
 * and periodic updates (onUpdate), and for the clock changes registered in the manifest. Taps inside
 * the widgets go to WidgetActionReceiver instead, which is not exported.
 */
public abstract class BaseWidgetProvider extends AppWidgetProvider {
    /** Which widget this is: one of WidgetRenderer.KIND_*. */
    abstract int kind();

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            WidgetRenderer.updateAll(context); // the clock was set, so the day may have changed
            return;
        }
        super.onReceive(context, intent); // APPWIDGET_UPDATE, OPTIONS_CHANGED, DELETED, ...
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) WidgetRenderer.update(context, manager, id, kind());
        WidgetRenderer.scheduleMidnightRefresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(
            Context context, AppWidgetManager manager, int appWidgetId, Bundle newOptions) {
        // Resized: the layout and the number of rows that fit change.
        WidgetRenderer.update(context, manager, appWidgetId, kind());
    }

    @Override
    public void onDisabled(Context context) {
        // The last widget of this kind was removed; the alarm is only needed while any widget is left.
        if (!WidgetRenderer.anyPlaced(context)) WidgetRenderer.cancelMidnightRefresh(context);
    }
}
